/**
 * R59b (live, 2026-12-01: about seven players in a Rook attack, "big time lag, i couldn't really do
 * anything"): the Rook fight's sharp copies were fetched and uploaded the first time each was
 * drawn, a whole sheet in one texImage2D (re-sizing the 1x texture in place), so a new head clip at
 * a stun, the Rook arriving after the herald and the rooked clips at a wing beat each stopped the
 * game for 50 to 700 ms in Chrome, exactly when players acted.
 *
 * The fight here runs the real rook-attack feature, js/sprite-sheets.js, js/textures.js and
 * js/sprite-hires.js against a small Pixi stand-in whose renderer counts uploads, frame by frame:
 * - from the herald, every sheet the fight can show is uploaded before the Rook comes, and none
 *   once it has (its arrival, the head's clips, the orb, the stun);
 * - no frame uploads more than one frame's share (js/upload-pump.js UPLOAD_FRAME_BYTES), and
 *   nothing is uploaded outside a frame (a promise callback mid-frame).
 * Run: node --test tests/rook-fight-uploads-r59b.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Display, FakeEl, chain, noop } from './fake-scene.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const read = (rel) => readFileSync(join(pub, rel), 'utf8');

/** A WebP file's pixel size (VP8L or VP8X). */
function webpSize(file) {
  const b = readFileSync(file);
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (kind === 'VP8X') return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
  return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
}
const pathOf = (url) => {
  const s = String(url).split('?')[0].split('#')[0];
  const at = s.indexOf('assets/');
  return at < 0 ? s.replace(/^\.?\//, '') : s.slice(at);
};
const sizeOf = (url) => webpSize(join(pub, pathOf(url)));

// --- the renderer: who uploads what, in which frame --------------------------------------------
let frameNo = 0;
let inFrame = false;
/** 'raf' while the frame callbacks run (the upload pump), 'draw' while the sprites draw. */
let part = '';
let stage = 'load';
const uploads = [];
function record(src, how) {
  uploads.push({ bytes: src.pixelWidth * src.pixelHeight * 4, frame: inFrame ? frameNo : -1, part, stage, label: String(src.label || ''), how });
}
class Emitter {
  constructor() { this.handlers = new Map(); }
  on(ev, fn) { (this.handlers.get(ev) || this.handlers.set(ev, []).get(ev)).push(fn); return this; }
  once(ev, fn) { return this.on(ev, fn); }
  off() { return this; }
  emit(ev, ...a) { for (const fn of this.handlers.get(ev) || []) fn(...a); return this; }
}
class ImageSource extends Emitter {
  constructor({ resource = null, label = '', resolution = 1, alphaMode, scaleMode, autoGarbageCollect } = {}) {
    super();
    Object.assign(this, { resource, label, alphaMode, scaleMode, autoGarbageCollect, resolution, destroyed: false });
    this._gpuData = Object.create(null);
    this.pixelWidth = resource?.width || 1;
    this.pixelHeight = resource?.height || 1;
    this.width = this.pixelWidth / resolution;
    this.height = this.pixelHeight / resolution;
  }
  get source() { return this; }
  resize(w, h, res = this.resolution) {
    Object.assign(this, { width: w, height: h, resolution: res, pixelWidth: Math.round(w * res), pixelHeight: Math.round(h * res) });
    // Pixi re-uploads a managed source in place when it changes (GlTextureSystem onSourceUpdate).
    if (this._gpuData[1]) record(this, 'resize');
    return true;
  }
  update() { if (this._gpuData[1]) record(this, 'update'); }
  unload() { delete this._gpuData[1]; }
  destroy() { this.destroyed = true; delete this._gpuData[1]; }
}
class CanvasSource extends ImageSource {}
class Texture extends Emitter {
  constructor({ source, frame, label } = {}) {
    super();
    Object.assign(this, { source, label, destroyed: false });
    this.frame = frame || { x: 0, y: 0, width: source?.width || 1, height: source?.height || 1 };
  }
  update() {}
  destroy() { this.destroyed = true; }
}
Texture.EMPTY = new Texture({ source: new ImageSource({ label: 'EMPTY' }) });
class Rectangle { constructor(x, y, width, height) { Object.assign(this, { x, y, width, height }); } }
const renderer = {
  uid: 1,
  resolution: 2.7,
  gc: { now: 0 },
  texture: {
    _initSource(src) {
      src._gpuData[1] = {};
      record(src, 'init');
      return {};
    },
    initSource(src) {
      if (!src._gpuData[1]) this._initSource(src);
    },
  },
};
/** The animated sprites and sprites the feature makes: they keep their textures, so a frame can draw them. */
class FakeSprite extends Display {
  constructor(texture) {
    super();
    this.texture = texture?.source ? texture : null;
  }
}
class FakeAnim extends Display {
  constructor(textures = []) {
    super();
    this.textures = textures;
    this.currentFrame = 0;
  }
  gotoAndPlay(i) { this.currentFrame = i; }
  gotoAndStop(i) { this.currentFrame = i; }
  play() {}
  stop() {}
}
/** One frame: the frame callbacks (the upload pump, overlays), then every visible sprite drawn. */
let rafQueue = [];
function frame(roots) {
  frameNo += 1;
  inFrame = true;
  renderer.gc.now = frameNo * 16;
  const q = rafQueue;
  rafQueue = [];
  part = 'raf';
  for (const fn of q) fn(frameNo * 16);
  part = 'draw';
  const draw = (node) => {
    if (!node || node.destroyed || node.visible === false) return;
    const tex = node.textures?.length ? node.textures[(node.currentFrame | 0) % node.textures.length] : node.texture;
    const src = tex?.source;
    if (src && src instanceof ImageSource && !src._gpuData[1]) renderer.texture._initSource(src);
    for (const kid of node.children || []) draw(kid);
  };
  for (const r of roots) draw(r);
  inFrame = false;
  part = '';
}
const flush = () => new Promise((r) => setImmediate(r));

describe('R59b: a Rook fight after its herald uploads nothing, a frame at a time', () => {
  const saved = {};
  let feature;
  let engine;
  const data = {};
  let budget = 6 * 1024 * 1024;
  let clock = 1_900_000_000_000;
  const realNow = Date.now;

  before(async () => {
    for (const k of ['PIXI', 'Image', 'document', 'fetch', 'createImageBitmap', 'requestAnimationFrame', 'window', 'location']) saved[k] = globalThis[k];
    Date.now = () => clock;
    globalThis.PIXI = { ImageSource, CanvasSource, Texture, Rectangle };
    globalThis.requestAnimationFrame = (fn) => { rafQueue.push(fn); return rafQueue.length; };
    globalThis.window = { addEventListener() {}, removeEventListener() {}, devicePixelRatio: 2 };
    globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {}, clearRect() {}, fillRect() {} }) }), querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, body: new FakeEl('body'), head: new FakeEl('head'), addEventListener() {} };
    globalThis.Image = class {
      set src(url) {
        this._src = url;
        if (!url) return;
        setTimeout(() => {
          let s = { w: 64, h: 64 };
          try { if (/\.webp/.test(url)) s = sizeOf(url); } catch { /* a blob or missing file */ }
          this.naturalWidth = this.width = s.w;
          this.naturalHeight = this.height = s.h;
          this.complete = true;
          this.onload?.();
        }, 0);
      }
      get src() { return this._src; }
      decode() { return Promise.resolve(); }
      removeAttribute() {}
    };
    globalThis.fetch = async (url) => {
      const rel = pathOf(url);
      if (/\.json$/.test(rel)) return { ok: true, status: 200, json: async () => JSON.parse(read(rel)), text: async () => read(rel) };
      return { ok: true, status: 200, blob: async () => ({ url: rel }) };
    };
    globalThis.createImageBitmap = async (src, ...args) => {
      const close = () => {};
      if (typeof args[0] === 'number') return { width: args[2], height: args[3], close };
      const opts = args[0] || {};
      if (opts.resizeWidth) return { width: opts.resizeWidth, height: opts.resizeHeight, close };
      const s = sizeOf(src.url);
      return { width: s.w, height: s.h, close };
    };
    const textures = await import('../public/js/textures.js?v=8d7a8f4e');
    const hires = await import('../public/js/sprite-hires.js?v=f1632931');
    hires.installHiresSprites(textures, { dpr: 2, viewWidth: 1352 });
    hires.installHiresFirstDraw(renderer, textures.whenLoaded);
    try {
      budget = (await import('../public/js/upload-pump.js?v=d79e2717')).UPLOAD_FRAME_BYTES;
    } catch {
      /* before R59b there was no pump: one frame's share is still about 6 MB */
    }
    ({ rookAttackFeature: feature } = await import('../public/js/features/rook-attack-feature.js?v=155a7392'));
    const slots = {};
    const pixi = new Proxy({ ImageSource, CanvasSource, Texture, Rectangle, Container: Display, Graphics: Display, Text: Display, Sprite: FakeSprite, AnimatedSprite: FakeAnim, Circle: Rectangle }, {
      get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain),
    });
    const base = {
      started: true,
      mode: 'solo',
      PIXI: pixi,
      resolution: 2.7,
      stage: new Display(),
      entityLayer: new Display(),
      fxLayer: new Display(),
      street: { tsid: 'GA99CL11LSA2M35', hubId: '56' },
      streetTsid: 'GA99CL11LSA2M35',
      worldW: 3000,
      groundY: 900,
      interactables: [],
      platforms: [{ x1: 0, y1: 900, x2: 3000, y2: 900 }],
      player: { x: 1200, y: 900 },
      pc: { energy: 100, mood: 80, energyMax: 100, moodMax: 100 },
      inv: {},
      camera: { x: 700, y: 400, w: 960, h: 408 },
      param: (k) => ({ rookdemo: 'herald', rookautoplay: 'stun' })[k] ?? null,
      setData: (k, v) => { data[k] = String(v); },
      streetSlot: (id) => (slots[id] ||= {}),
      register: (t) => t,
      unregister() {},
      inScene: () => false,
      transientInstance: () => false,
      homeContext: () => ({ inHome: false }),
      busy: () => false,
      acting: () => false,
      query: () => null,
      playSound: () => ({ stop() {} }),
      playCue: () => Promise.resolve(() => {}),
      playSoundLoop: () => ({ stop() {} }),
    };
    engine = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : noop) });
    base.stage.addChild(base.entityLayer, base.fxLayer);
    // Hechey-like company: Piggies and Chickens join the orb (and can be rooked).
    for (let i = 0; i < 6; i += 1) {
      const classId = i < 4 ? 'npc_piggy' : 'npc_chicken';
      const sprite = base.entityLayer.addChild(new FakeAnim([]));
      Object.assign(sprite, { x: 900 + i * 90, y: 900, vx: 0.4 });
      base.interactables.push({ classId, classIndex: i, animalKey: `t:${classId}:${i}`, sprite, state: {} });
    }
  });

  after(() => {
    Date.now = realNow;
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('every sheet is up before the Rook comes; its arrival, head clips and the stun upload nothing', async () => {
    feature.init(engine);
    feature.onStreetEnter(engine.street, engine);
    // The 1x sheets load at street entry, before the herald (as before).
    for (let i = 0; i < 40; i += 1) await flush();
    const tick = async (ms = 16) => {
      clock += ms;
      feature.onTick(ms, clock, engine);
      frame([engine.stage]);
      await flush();
      await flush();
    };
    // The herald (10 s at autoplay's 3x pace).
    stage = 'herald';
    for (let i = 0; i < 620; i += 1) await tick();
    // The Rook is over the street now; the fight runs, through a stun (autoplay 'stun').
    stage = 'fight';
    for (let i = 0; i < 900; i += 1) await tick(32);
    // The fight got as far as a stun (autoplay 'stun': the orb, its joiners, the hit on the head).
    assert.match(data.rookStats || '', /stuns=[1-9]/, `a stun landed: ${data.rookStats} ${data.rookLast}`);
    const rook = (u) => /assets\/sprites\/rooks\//.test(u.label);
    const herald = uploads.filter((u) => u.stage === 'herald' && rook(u));
    const fight = uploads.filter((u) => u.stage === 'fight' && rook(u) && u.bytes >= 1024 * 1024);
    assert.ok(herald.length > 0, 'the fight\'s sheets go up during the herald');
    assert.deepEqual(fight.map((u) => `${u.label} ${(u.bytes / 1048576).toFixed(1)} MB (${u.how})`), [], 'nothing of the fight uploads once the Rook is here');
    // No upload outside a frame, and no frame over its share (one upload may be a frame's alone).
    const outside = uploads.filter((u) => u.frame < 0 && u.bytes >= 1024 * 1024 && u.stage !== 'load');
    assert.deepEqual(outside.map((u) => `${u.label} ${u.how}`), [], 'nothing uploaded between frames');
    // The uploads the game schedules (the frame callbacks) stay within one frame's share; a sheet
    // first drawn at 1x (the Forehorseman, as it appears) is the draw's own.
    const perFrame = new Map();
    for (const u of uploads) if (u.part === 'raf' && u.stage !== 'load') perFrame.set(u.frame, [...(perFrame.get(u.frame) || []), u]);
    const over = [...perFrame.values()].filter((list) => list.length > 1 && list.reduce((n, u) => n + u.bytes, 0) > budget);
    assert.deepEqual(over.map((list) => list.map((u) => `${u.label} ${(u.bytes / 1048576).toFixed(1)}`).join(' + ')), [], 'within one frame\'s share');
    const biggest = Math.max(...uploads.filter((u) => rook(u) && u.part === 'raf' && u.stage !== 'load').map((u) => u.bytes));
    assert.ok(biggest <= budget, `the biggest fight sheet upload is ${(biggest / 1048576).toFixed(1)} MB, cut to fit a frame`);
    feature.onStreetClear(engine);
  });
});
