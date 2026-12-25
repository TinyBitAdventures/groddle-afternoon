/**
 * #1111 (R77): peat bogs on a street were drawn on nothing on a phone, while their menu still worked;
 * going home and back did not always bring them back. The bogs' sheet failed its first load, and
 * resource-nodes-feature.js ensureSheet kept that failure for good (`loadTexture(...).catch(() => null)`
 * in a Map): nothing asked for the sheet again, and when another ask did refill the source in place
 * (#662, the report's "loaded later"), the feature never heard it. js/sprite-sheets.js and
 * js/packed-sheets.js kept failures the same way, and so did the game's tree stills.
 *
 * Now a sheet kept in a module's own cache is loaded with textures.js loadKeptTexture: a failed load
 * asks again by itself (RETRY_WAIT_MS, LOAD_ATTEMPTS in all), the cache does not keep the failure,
 * and the module hears the picture land and draws it. Each loader below fails its first request,
 * then gets the art from its own retry or from another caller's refill.
 * Run: node --test tests/r77-late-sheets-1111.test.js
 */
import { after, before, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import * as T from '../public/js/textures.js?v=68c7cf1a';
import { createSheetLoader, setLazySheets } from '../public/js/sprite-sheets.js?v=647521ea';
import { createPackedLoader } from '../public/js/packed-sheets.js?v=177df456';
import { resourceNodeStill } from '../public/js/features/resource-nodes-feature.js?v=a65b2a89';
import { getResourceNodeDef, createResourceNode, resourceNodeFrame } from '../public/js/resource-nodes.js?v=0e54e8ce';
import { hiresSpriteUrl } from '../public/js/sprite-hires.js?v=52145e13';
import { patchesFeature, plotStill } from '../public/js/features/patches-feature.js?v=7a1a3c14';
import { createPlot, soilSpritePaths } from '../public/js/patches.js?v=74bebb06';

const root = join(import.meta.dirname, '..');
const flush = async (n = 12) => {
  for (let i = 0; i < n; i += 1) await new Promise((r) => setImmediate(r));
};

class Emitter {
  constructor() { this.handlers = new Map(); }
  on(ev, fn, ctx) { (this.handlers.get(ev) || this.handlers.set(ev, []).get(ev)).push([fn, ctx]); return this; }
  off(ev, fn) { this.handlers.set(ev, (this.handlers.get(ev) || []).filter(([f]) => f !== fn)); return this; }
  emit(ev, ...a) { for (const [fn, ctx] of [...(this.handlers.get(ev) || [])]) fn.apply(ctx, a); return this; }
}
class ImageSource extends Emitter {
  constructor({ resource, label, resolution = 1 }) {
    super();
    Object.assign(this, { resource, label, resolution, width: 1, height: 1, pixelWidth: 1, pixelHeight: 1 });
  }
  resize(w, h, res) { const c = w !== this.width; Object.assign(this, { width: w, height: h, resolution: res, pixelWidth: w * res, pixelHeight: h * res }); if (c) this.emit('resize', this); return c; }
  update() {}
}
class Texture { constructor({ source, label, dynamic, frame }) { Object.assign(this, { source, label, dynamic, frame }); } }
Texture.EMPTY = new Texture({ label: 'EMPTY' });
class Rectangle { constructor(x, y, width, height) { Object.assign(this, { x, y, width, height }); } }
class Point { constructor() { this.x = 0; this.y = 0; } set(x, y = x) { this.x = x; this.y = y; } }
class Container { constructor() { this.children = []; this.scale = new Point(); this.destroyed = false; } addChild(c) { this.children.push(c); return c; } }
class Sprite extends Container { constructor(texture) { super(); this.texture = texture; this.anchor = new Point(); } }

/** The first request for each of these files fails (a dropped request on a phone); later ones load. */
const failFirst = new Set();
const asked = [];
const bare = (url) => String(url).replace(/[?&]retry=\d+$/, '');
class FakeImage {
  set src(url) {
    this._src = url;
    if (!url) return;
    asked.push(url);
    const file = bare(url);
    if (failFirst.has(file)) {
      failFirst.delete(file);
      setImmediate(() => this.onerror?.(new Error('dropped')));
      return;
    }
    setImmediate(() => { this.naturalWidth = 400; this.naturalHeight = 200; this.onload?.(); });
  }
  get src() { return this._src; }
  decode() { return Promise.resolve(); }
}

const saved = {};
before(() => {
  for (const k of ['PIXI', 'Image', 'document']) saved[k] = globalThis[k];
  globalThis.PIXI = { ImageSource, Texture, Rectangle, Sprite, Container };
  globalThis.Image = FakeImage;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(0) }) }) }) };
});
after(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete globalThis[k];
    else globalThis[k] = v;
  }
});

/** Run the retry timers (RETRY_WAIT_MS[0]) and let the loads settle. */
async function passWait(ms = T.RETRY_WAIT_MS[0]) {
  mock.timers.tick(ms);
  await flush();
}

describe('#1111 (R77): a kept sheet whose first load failed', () => {
  it('textures.js: loadKeptTexture answers null, asks again by itself, and tells the caller when it lands', async () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 2_000_000 });
    try {
      const url = 'assets/sprites/resources/r77-kept.webp';
      failFirst.add(T.routeUrl(url, { raw: true }));
      let late = null;
      const first = await T.loadKeptTexture(url, { raw: true }, (t) => (late = t));
      assert.equal(first, null, 'the failed try answers null, as before');
      assert.equal(late, null);
      await passWait();
      assert.ok(late, 'the source asked again by itself and the caller heard it land');
      assert.equal(T.isLoaded(late), true);
    } finally {
      mock.timers.reset();
    }
  });

  it('js/sprite-sheets.js: the sheet is known once another ask refills it, and load() asks again', async () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 3_000_000 });
    try {
      setLazySheets(false);
      const loader = createSheetLoader(globalThis.PIXI);
      const def = { path: 'assets/sprites/creatures/r77-fox.webp', fw: 100, fh: 100, cols: 4, frames: 8 };
      failFirst.add(T.routeUrl(def.path, { raw: true }));
      assert.equal(await loader.load(def), null);
      assert.equal(loader.has(def), false);
      assert.deepEqual(loader.frames(def), []);
      // Another module asks for the same file after its wait (#662 refills the source in place).
      mock.timers.tick(T.RETRY_WAIT_MS[0] - 1);
      T.textureFromUrl(def.path, { raw: true });
      await passWait(1);
      assert.equal(loader.has(def), true, 'the loader heard the refill');
      assert.equal(loader.ready(def), true);
      assert.equal(loader.frames(def).length, 8);
      assert.ok(await loader.load(def), 'load() answers the sheet now');
    } finally {
      mock.timers.reset();
    }
  });

  it('js/sprite-sheets.js lite mode: a lazy sheet whose load fails asks again by itself', async () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 4_000_000 });
    try {
      setLazySheets(true);
      const loader = createSheetLoader(globalThis.PIXI);
      const def = { path: 'assets/sprites/creatures/r77-kitty.webp', fw: 100, fh: 100, cols: 4, frames: 4 };
      failFirst.add(T.routeUrl(def.path, { raw: true }));
      await loader.load(def);
      const frames = loader.frames(def);
      assert.equal(await loader.want(def), null, 'its first load failed');
      assert.equal(loader.ready(def), false);
      await passWait();
      assert.equal(loader.ready(def), true, 'asked again by itself');
      assert.equal(T.isLoaded(frames[0]), true, 'the frames already cut show it');
    } finally {
      setLazySheets(false);
      mock.timers.reset();
    }
  });

  it('js/packed-sheets.js: the sheet arrives by its own retry and its frames are cut', async () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 5_000_000 });
    try {
      const loader = createPackedLoader(globalThis.PIXI);
      const def = { path: 'assets/sprites/animals/r77-chicken.webp', fw: 50, fh: 50, cols: 4, frames: 4, plays: 4, cell: [60, 60], at: [5, 5], fps: 30, loop: true };
      failFirst.add(T.routeUrl(def.path, { raw: true }));
      assert.equal(await loader.load(def), null);
      assert.equal(loader.ready(def), false);
      await passWait();
      assert.equal(loader.ready(def), true);
      assert.equal(loader.frames(def).length, 4);
    } finally {
      mock.timers.reset();
    }
  });

  it('resource nodes: a peat bog drawn while its sheet failed is drawn when the sheet lands', async () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 6_000_000 });
    try {
      const node = createResourceNode('peat_1', { seed: 'r77', now: Date.now() });
      const sheet = resourceNodeFrame(node).sheet;
      assert.ok(sheet?.path, 'peat has a raster sheet');
      const file = hiresSpriteUrl(sheet.path) || sheet.path;
      failFirst.add(T.routeUrl(file, { raw: true }));
      const engine = { PIXI: globalThis.PIXI, entityLayer: new Container() };
      const bog = resourceNodeStill(engine, { classTsid: 'peat_1', x: 100, y: 200, key: 'r77' });
      assert.ok(bog);
      await flush();
      assert.equal(bog.texture, Texture.EMPTY, 'its first load failed: drawn on nothing');
      await passWait();
      assert.notEqual(bog.texture, Texture.EMPTY, 'the sheet landed and the bog is drawn');
      assert.equal(bog.texture.source, T.textureFromUrl(file, { raw: true }).source);
      // A bog drawn after that has its picture at once.
      const next = resourceNodeStill(engine, { classTsid: 'peat_1', x: 300, y: 200, key: 'r77' });
      assert.notEqual(next.texture, Texture.EMPTY);
    } finally {
      mock.timers.reset();
    }
  });

  it('no cache of that kind keeps a failed load as final', () => {
    for (const file of ['public/js/features/resource-nodes-feature.js', 'public/js/sprite-sheets.js', 'public/js/packed-sheets.js', 'public/js/features/patches-feature.js']) {
      const src = readFileSync(join(root, file), 'utf8');
      assert.doesNotMatch(src, /loadTexture\([^)]*\{ raw: true \}\)\s*\.then\([\s\S]{0,200}?\.catch\(\(\) => null\)/, file);
      assert.match(src, /loadKeptTexture\(/, file);
    }
    // #1284: the Patch art, Wood Tree sheet and tool animations (patches-feature loadBase).
    const patches = readFileSync(join(root, 'public/js/features/patches-feature.js'), 'utf8');
    assert.doesNotMatch(patches, /onFailed\([^)]*\(\) => resolve\(null\)\)/, 'loadBase keeps no failed null');
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /loadKeptTexture\(trantUrl\(key\)/, 'the tree stills');
    assert.equal(typeof getResourceNodeDef('peat_1'), 'object');
  });
});

describe('#1284 (R77): a Patch whose art failed its first load', () => {
  /** A street engine with just what patches-feature draws and registers with. */
  function patchEngine() {
    const targets = new Set();
    const slots = {};
    return {
      mode: 'solo',
      PIXI: globalThis.PIXI,
      entityLayer: new Container(),
      fxLayer: new Container(),
      streetTsid: 'R1284',
      street: {},
      param: () => null,
      setData() {},
      placement: (key) => (key === 'soil:patch' ? [{ x: 400, y: 600 }] : []),
      streetSlot: (id) => (slots[id] ||= {}),
      register: (t) => (targets.add(t), t),
      unregister: (t) => targets.delete(t),
      targets,
    };
  }
  const soilFiles = () => soilSpritePaths().map((path) => T.routeUrl(path));

  it('the yard Patch, drawn on nothing with its menu live, is drawn again when its art lands', async () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 7_000_000 });
    try {
      for (const file of soilFiles()) failFirst.add(file);
      const engine = patchEngine();
      patchesFeature.onStreetEnter({ tsid: 'R1284', soilCounts: { patch: 1 } }, engine);
      await flush(30);
      const [first] = engine.targets;
      assert.ok(first, 'the Patch is tendable');
      assert.equal(first.sprite.texture, Texture.EMPTY, 'its art failed: drawn on nothing');
      await passWait();
      await flush(30);
      const [target] = engine.targets;
      assert.equal(engine.targets.size, 1, 'one Patch, its old target gone');
      assert.notEqual(target.sprite.texture, Texture.EMPTY, 'the art landed and the Patch is drawn');
      assert.equal(T.isLoaded(target.sprite.texture), true);
      // The next street visit draws it at once (the failure was not kept).
      patchesFeature.onStreetClear();
      const again = patchEngine();
      patchesFeature.onStreetEnter({ tsid: 'R1284', soilCounts: { patch: 1 } }, again);
      await flush(30);
      assert.notEqual([...again.targets][0].sprite.texture, Texture.EMPTY);
    } finally {
      patchesFeature.onStreetClear();
      mock.timers.reset();
    }
  });

  it('a Wood Tree on a Patch (its own sheet) is drawn when the sheet lands', async () => {
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 8_000_000 });
    try {
      const wood = 'assets/sprites/wood_tree_maturity_6_variant_2_x6_1_png_1354833445.webp';
      failFirst.add(T.routeUrl(wood));
      const plot = createPlot('patch', { now: Date.now() });
      plot.stage = 'tree';
      plot.tree = { classId: 'wood_tree', state: { maturity: 3 } };
      const engine = patchEngine();
      const still = plotStill(engine, { x: 100, y: 200, plot });
      await flush();
      assert.equal(still.texture, Texture.EMPTY, 'its sheet failed: drawn on nothing');
      await passWait();
      await flush();
      assert.notEqual(still.texture, Texture.EMPTY, 'the sheet landed and the tree is drawn');
      assert.equal(still.texture.source, T.textureFromUrl(wood).source);
    } finally {
      mock.timers.reset();
    }
  });
});
