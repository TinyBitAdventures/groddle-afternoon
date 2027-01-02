/**
 * Regression tests for the 5-fix batch:
 * - #2168: A Summer's Day doubled sign text (deco-sign.js SIGN_WORDS_ELSEWHERE)
 * - #2175: An Old Fashioned B&E avatar too large for 116px maze cells (tile-puzzle.js PC_SCALE)
 * - #2179: Chat thread replies collapse line breaks to spaces (chat-threads.js replyFrame -> chatLines)
 * - #2180: Floating green leaves / soil clods / async tool sprites stuck in fxLayer on street leave (patches-feature.js)
 * - #2187 part 1: Dirty/garbled pooled PIXI.Text canvas labels in Canvas 2D mode (canvas-colour-matrix.js)
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { SIGN_WORDS_ELSEWHERE, signWords, signWordsElsewhere } from '../public/js/deco-sign.js?v=457c4e93';
import * as tilePuzzle from '../public/js/quest-rooms/tile-puzzle.js?v=21bb76d1';
import { roomPcScale } from '../public/js/features/quest-instances-feature.js?v=98765e2e';
import { buildReachGraph, runArc } from '../public/js/builder/reach-graph.js?v=22c18aff';
import { NORMAL_BUFF } from '../public/js/avatar-step.js?v=d8fed002';
import { avatarHeadReach } from '../public/js/street-model.js?v=baab7932';
import { replyFrame, threadTarget } from '../public/js/chat-threads.js?v=6357fce1';
import { CHAT_MAX_LINES } from '../public/js/chat-lines.js?v=1b7abda1';
import { installCanvasColourTint } from '../public/js/canvas-colour-matrix.js?v=7d97eb14';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));

describe('#2168: A Summer\'s Day signs are not double-drawn by street-render', () => {
  it('excludes all 7 GNVV9IM8PL4301V firebog_sign_blank decos via SIGN_WORDS_ELSEWHERE', () => {
    const triggers = readJson('public/assets/content/puzzle-triggers.json');
    const summerIds = Object.keys(triggers.streets.GNVV9IM8PL4301V.signs || {});
    assert.equal(summerIds.length, 7);
    for (const id of summerIds) {
      assert.ok(SIGN_WORDS_ELSEWHERE.has(id), `missing ${id}`);
    }
    const street = readJson('public/assets/streets/GNVV9IM8PL4301V.json');
    const signed = (street.layers || []).flatMap((l) => (l.decos || []).filter((d) => d.signText));
    assert.equal(signed.length, 7);
    for (const deco of signed) {
      assert.equal(signWordsElsewhere(deco), true, deco.id);
      assert.equal(signWords(deco), null, deco.id);
    }
  });

  it('still prints regular street signs that no feature owns', () => {
    const garden = readJson('public/assets/streets/GA95U14319524O9.json');
    const signed = (garden.layers || []).flatMap((l) => (l.decos || []).filter((d) => d.signText));
    assert.ok(signed.length > 0);
    for (const deco of signed) {
      assert.equal(signWordsElsewhere(deco), false, deco.id);
      assert.ok(signWords(deco)?.text, deco.id);
    }
  });
});

describe('#2175: An Old Fashioned B&E uses Glitch\'s 0.7 player scale', () => {
  it('exports PC_SCALE = 0.7 and declares room.pcScale', () => {
    assert.equal(tilePuzzle.PC_SCALE, 0.7);
    assert.equal(tilePuzzle.room.pcScale, 0.7);
    assert.equal(roomPcScale(tilePuzzle.room, 'main'), 0.7);
    // Scaled avatar height (~88 px) and head reach fit comfortably inside the 116 px shaft cells.
    const cellH = tilePuzzle.Y[1] - tilePuzzle.Y[0];
    assert.equal(cellH, 116);
    assert.ok(126 * tilePuzzle.PC_SCALE < cellH - 20);
    assert.ok(avatarHeadReach(tilePuzzle.PC_SCALE).reach < cellH);
  });

  it('stays playable and trap-free in the reach graph at PC_SCALE = 0.7', () => {
    const sweep = (states, gate) => {
      const street = {
        tsid: 'ROOM',
        bounds: { l: 0, r: tilePuzzle.W, t: 0, b: tilePuzzle.H },
        platforms: tilePuzzle.allPlatforms(states),
        barriers: tilePuzzle.syncBarriers(tilePuzzle.makeBarriers(), states, gate),
        walls: [{ id: 'ladder', x: tilePuzzle.LADDER.x, y: tilePuzzle.LADDER.top - 24, h: tilePuzzle.LADDER.bottom - tilePuzzle.LADDER.top + 24 }],
        signposts: [],
        doors: [],
      };
      const { world, graph: g, landingNode } = buildReachGraph(street, { buff: NORMAL_BUFF, scale: tilePuzzle.PC_SCALE, wallLandings: true, maxFrames: 400 });
      const r = runArc(world, { x: tilePuzzle.SPAWN.x, y: tilePuzzle.SPAWN.y - 2, vx: 0, vy: 0, onGround: false });
      const start = landingNode(r.landed.x, r.landed.y);
      const fwd = g.bfs([start]);
      const back = g.bfs([start], 'rev');
      const lines = new Set();
      const traps = [];
      for (let n = 0; n < g.x.length; n += 1) {
        if (!fwd[n] || g.kind[n] !== 's') continue;
        const line = world.graphLines[g.line[n]];
        lines.add(line.id);
        if (!back[n]) traps.push(`${line.id} ${Math.round(g.x[n])}`);
      }
      return { lines, traps };
    };
    const solved = Object.fromEntries(tilePuzzle.TILES.map((t) => [t.id, t.open]));
    const start = sweep(tilePuzzle.startStates(), false);
    assert.deepEqual(start.traps, []);
    assert.equal(start.lines.has('tp_end'), false);
    const done = sweep(solved, true);
    assert.deepEqual(done.traps, []);
    for (const id of ['tp_end', 'tp_room_floor', 'tp_room_r1', 'tp_room_r4']) {
      assert.ok(done.lines.has(id), `expected ${id} reachable at PC_SCALE`);
    }
  });
});

describe('#2179: Chat thread replies keep line breaks via chatLines', () => {
  it('preserves line breaks and a single blank paragraph line for channels and IMs', () => {
    const ch = threadTarget('global', 'l:42');
    const im = threadTarget('im:9', 'im:9:7');
    assert.deepEqual(replyFrame(ch, '  first   line \n second line  '), {
      t: 'thread_say',
      payload: { channel: 'global', parent: 42, text: 'first line\nsecond line' },
    });
    assert.deepEqual(replyFrame(im, 'para 1\r\n\r\n\r\npara 2'), {
      t: 'im_send',
      payload: { to: 9, text: 'para 1\n\npara 2', parent: 7 },
    });
    assert.deepEqual(replyFrame(ch, 'alpha\u2028beta'), {
      t: 'thread_say',
      payload: { channel: 'global', parent: 42, text: 'alpha\nbeta' },
    });
  });

  it('caps at CHAT_MAX_LINES and rejects whitespace/newline-only replies', () => {
    const ch = threadTarget('help', 'l:5');
    const ten = Array.from({ length: CHAT_MAX_LINES + 2 }, (_, i) => `L${i + 1}`).join('\n');
    const frame = replyFrame(ch, ten);
    assert.equal(frame.payload.text, 'L1\nL2\nL3\nL4\nL5\nL6\nL7\nL8 L9 L10');
    assert.equal(replyFrame(ch, ' \n\r\n\t '), null);
    assert.equal(replyFrame(null, 'a\nb'), null);
  });
});

describe('#2180: patches-feature cleans up fxLayer particles and cancels async tool fx on street clear', () => {
  const savedDoc = globalThis.document;
  const savedPixi = globalThis.PIXI;
  const savedImage = globalThis.Image;
  let pendingLoads = [];
  const tick = () => new Promise((res) => setTimeout(res, 15));

  class Obj {
    constructor(texture) {
      this.texture = texture || FakeTexture.EMPTY;
      this.x = 0;
      this.y = 0;
      this.rotation = 0;
      this.alpha = 1;
      this.destroyed = false;
      this.children = [];
      this.anchor = { set() {} };
      const scale = { x: 1, y: 1, set(a, b = a) { scale.x = a; scale.y = b; } };
      this.scale = scale;
    }
    addChild(c) { this.children.push(c); c.parent = this; return c; }
    removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parent = null; }
    destroy() { this.destroyed = true; }
    play() { this.playing = true; }
  }
  class Gfx extends Obj {
    ellipse() { return this; }
    circle() { return this; }
    fill() { return this; }
    stroke() { return this; }
    poly() { return this; }
  }
  class FakeSource {
    constructor(o = {}) {
      this.resource = o.resource || null;
      this.width = o.width || 64;
      this.height = o.height || 64;
      this.destroyed = false;
      this._listeners = {};
    }
    on(e, fn) { (this._listeners[e] ||= []).push(fn); }
    once(e, fn) { this.on(e, fn); }
    off() {}
    emit(e, ...a) { for (const fn of this._listeners[e] || []) fn(...a); }
    resize(w, h) { this.width = w; this.height = h; return true; }
    update() {}
  }
  class FakeTexture {
    constructor(o = {}) {
      this.source = o.source || new FakeSource();
      this.width = o.frame?.w || this.source.width || 64;
      this.height = o.frame?.h || this.source.height || 64;
      this.frame = o.frame || { width: this.width, height: this.height };
      this.orig = { width: this.width, height: this.height };
    }
  }
  FakeTexture.EMPTY = new FakeTexture();
  const testPixi = {
    Sprite: Obj,
    Container: Obj,
    Graphics: Gfx,
    AnimatedSprite: Obj,
    ImageSource: FakeSource,
    Texture: FakeTexture,
    Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } },
  };

  class FakeImage {
    constructor() {
      this.naturalWidth = 64;
      this.naturalHeight = 64;
      this.width = 64;
      this.height = 64;
      this.complete = false;
      this._src = '';
    }
    set src(url) {
      this._src = String(url);
      const finish = () => {
        this.complete = true;
        this.onload?.();
      };
      if (this._src.includes('shovel-tool')) {
        pendingLoads.push(finish);
      } else {
        queueMicrotask(finish);
      }
    }
    get src() { return this._src; }
    decode() { return Promise.resolve(); }
  }

  after(() => {
    if (savedDoc === undefined) delete globalThis.document; else globalThis.document = savedDoc;
    if (savedPixi === undefined) delete globalThis.PIXI; else globalThis.PIXI = savedPixi;
    if (savedImage === undefined) delete globalThis.Image; else globalThis.Image = savedImage;
  });

  function makePatchEngine(initialPlots = null) {
    const slots = {};
    if (initialPlots) slots['patches:TEST_PATCH_2180'] = { plots: initialPlots };
    const targets = [];
    const data = {};
    const fxLayer = new Obj();
    const entityLayer = new Obj();
    return new Proxy({
      mode: 'solo',
      PIXI: testPixi,
      streetTsid: 'TEST_PATCH_2180',
      street: { tsid: 'TEST_PATCH_2180', hubId: '58', soilCounts: { patch: 1 } },
      fxLayer,
      entityLayer,
      player: { x: 200, y: 400 },
      inv: { hoe: 1, shovel: 1, bean_bean: 2 },
      toolState: {},
      learnedSkills: [],
      pc: { imaginationUpgrades: [], energy: 500, maxEnergy: 500, mood: 500, maxMood: 500 },
      param: () => null,
      activeBuffIds: () => [],
      placement: () => [{ x: 220, y: 400 }],
      streetSlot: (id) => (slots[`${id}:TEST_PATCH_2180`] ||= {}),
      register: (t) => { targets.push(t); return t; },
      unregister: (t) => { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); },
      setData: (k, v) => { data[k] = v; },
      busy: () => true,
      save() {},
      toast() {},
      playSound() {},
      pushActivity() {},
      say() {},
      floatText() {},
      refreshPack() {},
      query: () => null,
      takeItem: () => true,
      giveItem: () => true,
      applyEffects() {},
      recordActivity() {},
      emit() {},
      targets,
      data,
    }, {
      get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain),
    });
  }

  it('destroys and removes in-flight soil clods and growth leaves from fxLayer on street clear', async () => {
    globalThis.PIXI = testPixi;
    globalThis.Image = FakeImage;
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
    const { patchesFeature } = await import('../public/js/features/patches-feature.js?v=9d0c5b8b');
    patchesFeature.onStreetClear();

    // 1. Dig spawns 10 soil clod Graphics into fxLayer; leaving mid-animation cleans them all up.
    const engine = makePatchEngine();
    patchesFeature.onStreetEnter(engine.street, engine);
    await tick();
    await tick();
    assert.equal(engine.targets.length, 1, 'patch spawned');
    const target = engine.targets[0];

    patchesFeature.runVerb(target, 'dig', engine);
    assert.ok(engine.fxLayer.children.length >= 10, `expected soil clods in fxLayer, got ${engine.fxLayer.children.length}`);
    const clods = [...engine.fxLayer.children];
    patchesFeature.onTick(100, Date.now(), engine);
    assert.ok(engine.fxLayer.children.length >= 10, 'clods still alive mid-animation');
    patchesFeature.onStreetClear();
    assert.equal(engine.fxLayer.children.length, 0, 'all soil clods removed from fxLayer on street clear');
    assert.ok(clods.every((c) => c.destroyed), 'all soil clods destroyed on street clear');

    // 2. Seedling matures into a tree (spawns 14 green leaf Graphics via growFx); leaving mid-animation cleans them all up.
    const now = Date.now();
    const engine2 = makePatchEngine({
      'patch:0': {
        classTsid: 'patch',
        kind: 'patch',
        stage: 'seedling',
        since: now - 10_000,
        seedling: {
          trantClass: 'wood_tree',
          beanClass: 'bean_wood',
          petted: 3,
          minAt: now + 5000,
          thirdPetAt: now + 5000,
          maxAt: now + 5000,
        },
      },
    });
    patchesFeature.onStreetEnter(engine2.street, engine2);
    await tick();
    await tick();
    assert.equal(engine2.targets.length, 1, 'seedling spawned');
    // Tick past seedling minAt/maxAt so it sprouts into a tree and runs growFx (14 green leaves).
    patchesFeature.onTick(16, now + 10_000, engine2);
    await tick();
    await tick();
    assert.equal(engine2.fxLayer.children.length, 14, `expected 14 green leaves in fxLayer, got ${engine2.fxLayer.children.length}`);
    const leaves = [...engine2.fxLayer.children];
    patchesFeature.onTick(100, now + 10_100, engine2);
    assert.equal(engine2.fxLayer.children.length, 14, 'leaves still floating mid-animation');
    patchesFeature.onStreetClear();
    assert.equal(engine2.fxLayer.children.length, 0, 'all 14 green leaves removed from fxLayer on street clear');
    assert.ok(leaves.every((l) => l.destroyed), 'all 14 green leaves destroyed on street clear');
  });

  it('drops stale async startToolFx sprites if the street clears before loadBase resolves', async () => {
    pendingLoads = [];
    globalThis.PIXI = testPixi;
    globalThis.Image = FakeImage;
    const { patchesFeature } = await import('../public/js/features/patches-feature.js?v=9d0c5b8b');
    patchesFeature.onStreetClear();
    const engine = makePatchEngine();
    patchesFeature.onStreetEnter(engine.street, engine);
    await tick();
    await tick();
    assert.equal(engine.targets.length, 1);

    // Begin timed dig verb -> kicks off async startToolFx awaiting shovel-tool.webp.
    patchesFeature.verbStarted(engine.targets[0], { id: 'dig', durationMs: 2500 }, engine);
    await tick();
    assert.equal(pendingLoads.length, 1, 'tool sheet load is in flight');
    // Leave street before the sheet finishes loading.
    patchesFeature.onStreetClear();
    // Now the stale sheet load resolves.
    pendingLoads.shift()();
    await tick();
    await tick();
    assert.equal(engine.fxLayer.children.length, 0, 'stale tool animation was NOT added to fxLayer after street clear');
  });
});

describe('#2187 part 1: Canvas 2D tint cache invalidates pooled PIXI.Text canvases', () => {
  const HALF = [0.5, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 1, 0];

  function fakeDoc() {
    const made = [];
    return {
      made,
      createElement: () => {
        const canvas = { width: 0, height: 0, data: null };
        canvas.getContext = () => ({
          drawImage: (img) => { canvas.data = Uint8ClampedArray.from(img.data); },
          getImageData: () => ({ data: Uint8ClampedArray.from(canvas.data) }),
          putImageData: (p) => { canvas.data = p.data; },
        });
        made.push(canvas);
        return canvas;
      },
    };
  }

  function makePooledRig() {
    const bucket = [];
    const CanvasPool = {
      getOptimalCanvasAndContext() {
        return bucket.pop() || { canvas: { width: 2, height: 1, data: [0, 0, 0, 0, 0, 0, 0, 0], getContext: () => ({}) }, context: {} };
      },
      returnCanvasAndContext(item) {
        item.canvas.data = [0, 0, 0, 0, 0, 0, 0, 0];
        bucket.push(item);
      },
    };
    const canvasText = {
      returnTexture(tex) {
        const res = tex.source.resource;
        if (res) CanvasPool.returnCanvasAndContext({ canvas: res, context: {} });
        tex.source.resource = null;
      },
    };
    const PIXI = {
      CanvasPool,
      canvasUtils: { getCanvasSource: (tex) => tex.source.resource },
    };
    const renderer = { tick: 1, filter: { push() {}, pop() {} }, canvasText };
    const doc = fakeDoc();
    const tint = installCanvasColourTint(PIXI, renderer, { doc });
    return { PIXI, renderer, doc, tint, CanvasPool, canvasText };
  }

  function makeSource(resource, uid) {
    const handlers = {};
    return {
      uid,
      resource,
      on(ev, fn) { (handlers[ev] ||= []).push(fn); },
      emit(ev) { for (const fn of handlers[ev] || []) fn(this); },
    };
  }

  it('invalidates cached tinted pixels when CanvasPool / canvasText returns and reuses a canvas for "Garden"', () => {
    const { PIXI, renderer, tint, CanvasPool, canvasText } = makePooledRig();
    renderer.filter.push({ filterEffect: { filters: [{ flashColorMatrix: true, matrix: HALF }] } });

    // Earlier text renders red pixels into pooled canvas C1.
    const item1 = CanvasPool.getOptimalCanvasAndContext();
    item1.canvas.data = [200, 40, 20, 255, 200, 40, 20, 255];
    const tex1 = { source: makeSource(item1.canvas, 1) };
    const tinted1 = PIXI.canvasUtils.getCanvasSource(tex1);
    assert.deepEqual([...tinted1.data.slice(0, 4)], [100, 20, 10, 255]);
    assert.equal(tint.stats().bytes, 8);

    // Earlier text is returned to pool (no source update/destroy emitted, just like Pixi 8.23!).
    canvasText.returnTexture(tex1);
    assert.equal(tint.stats().bytes, 0, 'tinted copy freed on pool return');
    assert.equal(tinted1.width, 0, 'backing canvas released on forget');

    // "Garden" checks out the SAME pooled <canvas> element and renders bright green/white text.
    const item2 = CanvasPool.getOptimalCanvasAndContext();
    assert.equal(item2.canvas, item1.canvas, 'CanvasPool handed back the exact same <canvas>');
    item2.canvas.data = [40, 220, 160, 255, 40, 220, 160, 255];
    const tex2 = { source: makeSource(item2.canvas, 2) };
    const tinted2 = PIXI.canvasUtils.getCanvasSource(tex2);
    assert.notEqual(tinted2, tinted1);
    assert.deepEqual([...tinted2.data.slice(0, 4)], [20, 110, 80, 255], '"Garden" gets its own freshly tinted pixels, not stale pixels');
    renderer.filter.pop();
  });

  it('invalidates via canvasText.returnTexture even without PIXI.CanvasPool, and via source.uid mismatch on canvas reuse', () => {
    const doc = fakeDoc();
    const canvasText = {
      returnTexture(tex) { tex.source.resource = null; },
    };
    const PIXI = { canvasUtils: { getCanvasSource: (tex) => tex.source.resource } };
    const renderer = { tick: 1, filter: { push() {}, pop() {} }, canvasText };
    installCanvasColourTint(PIXI, renderer, { doc });
    renderer.filter.push({ filterEffect: { filters: [{ flashColorMatrix: true, matrix: HALF }] } });

    const sharedCanvas = { width: 1, height: 1, data: [180, 0, 0, 255], getContext: () => ({}) };
    const t1 = { source: makeSource(sharedCanvas, 10) };
    assert.deepEqual([...PIXI.canvasUtils.getCanvasSource(t1).data], [90, 0, 0, 255]);
    canvasText.returnTexture(t1);
    sharedCanvas.data = [0, 180, 0, 255];
    const t2 = { source: makeSource(sharedCanvas, 10) };
    assert.deepEqual([...PIXI.canvasUtils.getCanvasSource(t2).data], [0, 90, 0, 255]);

    // Even if a canvas is silently reassigned to a different TextureSource uid without returnTexture:
    sharedCanvas.data = [0, 0, 180, 255];
    const t3 = { source: makeSource(sharedCanvas, 11) };
    assert.deepEqual([...PIXI.canvasUtils.getCanvasSource(t3).data], [0, 0, 90, 255]);
    renderer.filter.pop();
  });

  it('updates watched TextureSource resource on reuse so update forgets the current canvas, while static images keep sharing copies', () => {
    const doc = fakeDoc();
    const PIXI = { canvasUtils: { getCanvasSource: (tex) => tex.source.resource } };
    const renderer = { tick: 1, filter: { push() {}, pop() {} } };
    const tint = installCanvasColourTint(PIXI, renderer, { doc });
    renderer.filter.push({ filterEffect: { filters: [{ flashColorMatrix: true, matrix: HALF }] } });

    // Pooled TextureSource switches from canvasA to canvasB, then updates canvasB.
    const cA = { width: 1, height: 1, data: [100, 0, 0, 255], getContext: () => ({}) };
    const cB = { width: 1, height: 1, data: [0, 100, 0, 255], getContext: () => ({}) };
    const pooledSource = makeSource(cA, 20);
    const tex = { source: pooledSource };
    assert.deepEqual([...PIXI.canvasUtils.getCanvasSource(tex).data], [50, 0, 0, 255]);
    pooledSource.resource = cB;
    pooledSource.emit('update');
    assert.deepEqual([...PIXI.canvasUtils.getCanvasSource(tex).data], [0, 50, 0, 255]);
    cB.data = [0, 200, 0, 255];
    pooledSource.emit('update');
    assert.deepEqual([...PIXI.canvasUtils.getCanvasSource(tex).data], [0, 100, 0, 255], 'update forgets canvasB, not just stale cA');

    // Static HTMLImageElement (no getContext) shared across two sources keeps one copy.
    const beforeMade = tint.stats().made;
    const img = { width: 1, height: 1, data: [200, 200, 200, 255] };
    const s1 = { source: makeSource(img, 30) };
    const s2 = { source: makeSource(img, 31) };
    const out1 = PIXI.canvasUtils.getCanvasSource(s1);
    const out2 = PIXI.canvasUtils.getCanvasSource(s2);
    assert.equal(out1, out2);
    assert.equal(tint.stats().made, beforeMade + 1);
    renderer.filter.pop();
  });
});
