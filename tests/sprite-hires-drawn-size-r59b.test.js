/**
 * R59b: sharp copies sized by how big a sheet is drawn, not by the screen, and overlay frames
 * shared instead of redrawn per player.
 * - js/sprite-hires.js picks 1x, 2x or 3x per sheet from its largest drawn scale (the world
 *   transform each sprite of it is batched with, or a caller's hint) so each stored texel covers
 *   at most 1.2 device px (the in-world sharpness audit's yardstick). The Rook's silhouettes (a
 *   0.2 scale, 53 MB at 3x) keep the 1x sheet; the Forehorseman at 0.78 gets 2x; the head 3x.
 * - A copy too big for one frame's upload is cut in bands of rows, or of cells when a row is
 *   already too big (the Rook's 1488 x 900 px cells).
 * - Seven orb players' glows (avatar_power_up) share its SVG frames' textures: after the first
 *   loop no frame redraws or uploads a picture, where each glow redrew and re-uploaded its own
 *   canvas every animation frame.
 * Run: node --test tests/sprite-hires-drawn-size-r59b.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const more = JSON.parse(readFileSync(join(pub, 'assets/sprites/overlays/overlays-more.json'), 'utf8'));

const saved = {};
let rafQueue = [];
const fetched = [];
const bitmaps = [];
before(() => {
  for (const k of ['fetch', 'createImageBitmap', 'document', 'Image', 'requestAnimationFrame', 'PIXI']) saved[k] = globalThis[k];
  globalThis.fetch = async (url) => {
    fetched.push(String(url));
    if (/overlays-more\.json/.test(url)) return { ok: true, json: async () => more };
    if (/\.frames\.json/.test(url)) return { ok: true, json: async () => JSON.parse(readFileSync(join(pub, 'assets/sprites/overlays', String(url).split('/').pop().split('?')[0]), 'utf8')) };
    return { ok: true, blob: async () => ({ url: String(url) }) };
  };
  globalThis.createImageBitmap = async (src, ...args) => {
    const opts = typeof args[0] === 'object' ? args[0] : null;
    const b = { args, opts, width: opts?.resizeWidth || (typeof args[0] === 'number' ? args[2] : 3000), height: opts?.resizeHeight || (typeof args[0] === 'number' ? args[3] : 1500), close() {} };
    bitmaps.push(b);
    return b;
  };
  globalThis.requestAnimationFrame = (fn) => { rafQueue.push(fn); return rafQueue.length; };
});
after(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete globalThis[k];
    else globalThis[k] = v;
  }
});
const frames = async (n = 1) => {
  for (let i = 0; i < n; i += 1) {
    await new Promise((r) => setImmediate(r));
    const q = rafQueue;
    rafQueue = [];
    for (const fn of q) fn(0);
  }
};

/** Await `p` while frames run (the upload pump runs its jobs in frames). */
async function settle(p) {
  let done = false;
  let out;
  p.then((v) => { done = true; out = v; }, () => { done = true; });
  for (let i = 0; i < 200 && !done; i += 1) await frames(1);
  assert.ok(done, 'settled');
  return out;
}

function source(label, w, h) {
  return {
    label, width: w, height: h, resolution: 1, pixelWidth: w, pixelHeight: h, _gpuData: {},
    resize(nw, nh, res) { Object.assign(this, { width: nw, height: nh, resolution: res, pixelWidth: Math.round(nw * res), pixelHeight: Math.round(nh * res) }); return true; },
    update() {},
    unload() { this._gpuData = {}; },
  };
}

describe('js/sprite-hires.js: the copy by drawn size', () => {
  let hires;
  let renderer;
  before(async () => {
    hires = await import('../public/js/sprite-hires.js?v=f1632931');
    hires.installHiresSprites({ addUrlRoute() {} }, { dpr: 2, viewWidth: 1352 });
    // A 1352 px window at DPR 2: 2.7 device px per stage px (render-density.js).
    renderer = { uid: 7, resolution: 2.7, texture: { _initSource: (s) => { s._gpuData[7] = {}; return {}; }, initSource(s) { if (!s._gpuData[7]) this._initSource(s); } }, renderPipes: { sprite: { _updateBatchableSprite() {}, _initGPUSprite: () => ({}) } } };
    hires.installHiresFirstDraw(renderer, (s) => Promise.resolve(s));
  });

  it('densityFor: the smallest of 1x, 2x, 3x whose texels cover 1.2 device px at most', () => {
    const { densityFor } = hires;
    assert.equal(densityFor(0.54), 1, 'the Rook silhouettes (0.2 x 2.7)');
    assert.equal(densityFor(1.2), 1);
    assert.equal(densityFor(1.3), 2);
    assert.equal(densityFor(2.1), 2, 'the Forehorseman (0.78 x 2.7)');
    assert.equal(densityFor(2.4), 2);
    assert.equal(densityFor(2.7), 3, 'the head (1.0 x 2.7)');
    assert.equal(densityFor(undefined), 3, 'never measured: 3x, as before');
  });

  it('a sheet drawn small keeps its 1x pixels; one drawn at 0.78 gets the 3x file decoded at 2x', async () => {
    fetched.length = 0;
    bitmaps.length = 0;
    const side = source('assets/sprites/rooks/rook-side.webp', 1776, 870);
    assert.equal(await settle(hires.upgradeSource(side, side.label, undefined, { drawScale: 0.2 })), false);
    assert.equal(side.resolution, 1);
    assert.deepEqual(fetched, [], 'its 3x file is never fetched');
    const fore = source('assets/sprites/rooks/forehorseman-frantic.webp', 1528, 1212);
    assert.equal(await settle(hires.upgradeSource(fore, fore.label, undefined, { drawScale: 0.78 })), true);
    assert.equal(fore.resolution, 2);
    assert.deepEqual([fore.width, fore.height, fore.pixelWidth, fore.pixelHeight], [1528, 1212, 3056, 2424], 'same logical size, frames still in 1x units');
    assert.deepEqual(bitmaps[0].opts, { resizeWidth: 3056, resizeHeight: 2424, resizeQuality: 'high' }, 'decoded at 2x, from the 3x file');
  });

  it('the draw watcher measures each sprite as Pixi batches it, and the first draw takes that size', async () => {
    fetched.length = 0;
    const side = source('assets/sprites/rooks/rook-side.webp?v=2', 1776, 870);
    const pipe = renderer.renderPipes.sprite;
    const sprite = { _texture: { source: side }, worldTransform: { a: -0.2, b: 0, c: 0, d: 0.2 } };
    pipe._initGPUSprite(sprite);
    renderer.texture._initSource(side);
    await frames(3);
    assert.equal(side.resolution, 1, 'drawn at 0.2: the 1x sheet');
    assert.deepEqual(fetched, []);
    // Drawn bigger later (a swoop up close): the copy follows.
    const big = { _texture: { source: side }, worldTransform: { a: 0.9, b: 0, c: 0, d: 0.9 } };
    pipe._updateBatchableSprite(big, {});
    await settle(side.hiresUpgrade);
    assert.equal(side.resolution, 3, 'then 2.43 device px a texel at 1x: the 3x copy');
  });

  it('cuts a copy in bands that fit a frame: rows of the head, single cells of the Rook', () => {
    const { cutPlan } = hires;
    const head = cutPlan({ widthPx: 2916, cellPx: 324, rowPx: 381, count: 102, cols: 9 });
    assert.equal(head.length, 12, 'one 4.4 MB row a band');
    assert.ok(head.every((p) => p.w * p.h * 4 <= 6 * 1024 * 1024 && p.cols === 9));
    assert.equal(head.at(-1).count, 102 - 11 * 9);
    const rook = cutPlan({ widthPx: 4464, cellPx: 1488, rowPx: 900, from: 12, count: 12, cols: 3 });
    assert.equal(rook.length, 12, 'a 16 MB row: one 5.4 MB cell a piece');
    assert.deepEqual(rook[4], { x: 1488, y: 900, w: 1488, h: 900, from: 16, count: 1, cols: 1 });
  });
});

describe('seven orb glows share one set of frames', () => {
  it('after the first loop no glow redraws or uploads its picture', async () => {
    const { playOverlay } = await import('../public/js/overlays.js?v=b2a88469');
    const counts = { canvases: 0, draws: 0, updates: 0 };
    globalThis.Image = class { constructor() { this.complete = true; } set src(v) { this._src = v; } async decode() {} removeAttribute() {} };
    globalThis.document = { createElement: () => { counts.canvases += 1; return { width: 0, height: 0, getContext: () => ({ clearRect() {}, drawImage() { counts.draws += 1; } }) }; } };
    class CanvasSource { constructor(o) { Object.assign(this, o); } update() { counts.updates += 1; } }
    const pixi = {
      CanvasSource,
      ImageSource: class { constructor(o) { Object.assign(this, o); } resize() { return true; } update() {} emit() {} },
      Texture: class { constructor(o) { Object.assign(this, o); } once() {} destroy() { this.destroyed = true; } },
      Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); } },
      Sprite: class { constructor(t) { this.texture = t; } destroy() { this.destroyed = true; } },
    };
    const layer = { destroyed: false, addChild() {}, worldTransform: { a: 1, b: 0 } };
    const glows = [];
    for (let i = 0; i < 7; i += 1) {
      glows.push(playOverlay(pixi, 'avatar_power_up', { layer, at: () => ({ x: 100 * i, y: 500 }), durationMs: 60_000, state: 'charge', resolution: 2.7 }));
    }
    // The charge state loops 38 frames at 30 fps: a loop is about 1.3 s. Fake frames at 60 fps.
    const realNow = performance.now.bind(performance);
    let t = realNow();
    performance.now = () => t;
    try {
      for (let i = 0; i < 100; i += 1) {
        t += 16.7;
        await frames(1);
      }
      assert.ok(glows.every((g) => g.art === 'vector'), 'drawn from the SVG frames on a dense screen');
      const warm = { ...counts };
      for (let i = 0; i < 120; i += 1) {
        t += 16.7;
        await frames(1);
      }
      assert.equal(counts.draws - warm.draws, 0, 'no picture drawn again');
      assert.equal(counts.updates - warm.updates, 0, 'no picture uploaded again');
      assert.ok(warm.canvases <= 7 + 38, `one canvas a frame of the state, shared: ${warm.canvases}`);
    } finally {
      performance.now = realNow;
      for (const g of glows) g.stop();
      await frames(3);
    }
  });
});
