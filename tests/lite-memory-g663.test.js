/**
 * G663 LITE MODE (#767: an iPhone killed leaving Eastern Approach Subway Station; iOS kills a Safari
 * tab near 1.5 to 2 GB). On a phone (game.js LITE_MEMORY, js/lite-memory.js):
 * - sheets few streets draw (a quest's cast, the Spinning Wheel) and the features' sheets (the
 *   Rook's head, foxes and Heli Kitties where none live) load on their first draw, not at boot
 *   (js/textures.js lazy sources and installLazyWake, js/sprite-sheets.js setLazySheets);
 * - a street trip lets go of the art only the street left behind asked for, at once, not 30 s on
 *   (game.js freeLeftStreet, js/textures.js nextAskGeneration and releaseIdleImages askedBefore);
 * - a deco this street draws within its usual file's texels never takes a big sharp copy (the
 *   @6x to @8x WebPs: js/street-render.js liteSharp).
 * Memory walk (tools/qa/street-memory.mjs --route=station767, WebKit at iPhone 13 mini size): see
 * the commit; its --budget flags keep the numbers.
 * Run: node --test tests/lite-memory-g663.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lazySheet, liteMemory } from '../public/js/lite-memory.js?v=5d26e8bc';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

class Emitter {
  constructor() { this.handlers = new Map(); }
  on(ev, fn, ctx) { (this.handlers.get(ev) || this.handlers.set(ev, []).get(ev)).push([fn, ctx]); return this; }
  emit(ev, ...a) { for (const [fn, ctx] of this.handlers.get(ev) || []) fn.apply(ctx, a); return this; }
}
class ImageSource extends Emitter {
  constructor({ resource, label, resolution = 1 }) {
    super();
    Object.assign(this, { resource, label, resolution, width: 1 / resolution, height: 1 / resolution, pixelWidth: 1, pixelHeight: 1 });
  }
  resize(w, h, res) {
    const pw = Math.round(w * res);
    const ph = Math.round(h * res);
    const changed = pw !== this.pixelWidth || ph !== this.pixelHeight;
    Object.assign(this, { width: w, height: h, resolution: res, pixelWidth: pw, pixelHeight: ph });
    return changed;
  }
  update() {}
  unload() {}
}
class Texture {
  constructor({ source, frame, label }) { Object.assign(this, { source, frame, label }); }
}
class Rectangle {
  constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); }
}
const requested = [];
class FakeImage {
  set src(url) {
    this._src = url;
    requested.push(url);
    setTimeout(() => {
      this.naturalWidth = 64;
      this.naturalHeight = 32;
      this.onload?.();
    }, 1);
  }
  get src() { return this._src; }
  decode() { return Promise.resolve(); }
}

let T;
let SS;
const saved = {};
before(async () => {
  for (const k of ['PIXI', 'Image', 'document']) saved[k] = globalThis[k];
  globalThis.PIXI = { ImageSource, Texture, Rectangle };
  globalThis.Image = FakeImage;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {} }) }) };
  T = await import('../public/js/textures.js?v=fd83a729');
  SS = await import('../public/js/sprite-sheets.js?v=c04c67dd');
});
after(() => {
  for (const [k, v] of Object.entries(saved)) globalThis[k] = v;
});
const tick = () => new Promise((r) => setTimeout(r, 15));

describe('G663: lite mode is a phone\'s', () => {
  it('on for a phone, off elsewhere; ?lite=1 and ?lite=0 for QA', () => {
    assert.equal(liteMemory({ phone: true }), true);
    assert.equal(liteMemory({ phone: false }), false);
    assert.equal(liteMemory({ phone: true, param: '0' }), false);
    assert.equal(liteMemory({ phone: false, param: '1' }), true);
  });
  it('lazy game.js sheets: a quest\'s cast and the Spinning Wheel, never the critters, trees or tools', () => {
    assert.equal(lazySheet('assets/sprites/spinning-wheel/appear.webp'), true);
    assert.equal(lazySheet('assets/sprites/quests/legalize/npc_bureaucrat_x1_idle1.webp'), true);
    assert.equal(lazySheet('assets/sprites/quests/phantom-appear.webp'), true);
    for (const url of ['assets/sprites/npc_piggy__x1_walk_png_1354829432.webp', 'assets/sprites/mining/rock_metal.webp', 'assets/sprites/tools/hatchet-tool.webp', 'assets/sprites/trants/frames/trant_fruit_m7.webp']) {
      assert.equal(lazySheet(url), false, url);
    }
  });
});

describe('G663: a lazy source loads on its first draw, or when someone waits for it', () => {
  it('waits on its placeholder until the renderer makes its GPU copy (installLazyWake)', async () => {
    const tex = T.textureFromUrl('assets/sprites/quests/lazy-a.webp', { lazy: true });
    await tick();
    assert.equal(requested.filter((u) => u.includes('lazy-a')).length, 0, 'not fetched at boot');
    assert.equal(T.isLoaded(tex), false);
    const renderer = { texture: { _initSource: () => 'gpu' } };
    assert.equal(T.installLazyWake(renderer), true);
    assert.equal(renderer.texture._initSource(tex.source), 'gpu', 'the draw goes on');
    await T.whenLoaded(tex);
    assert.equal(T.isLoaded(tex), true);
    assert.equal(requested.filter((u) => u.includes('lazy-a')).length, 1);
    assert.equal(tex.source.width, 64, 'the picture landed in the same source (frames cut before then show it)');
  });
  it('whenLoaded and a plain request wake it; a lazy request of a loaded one changes nothing', async () => {
    const a = T.textureFromUrl('assets/sprites/quests/lazy-b.webp', { lazy: true });
    const waiting = T.whenLoaded(a);
    await waiting;
    assert.equal(T.isLoaded(a), true);
    const b = T.textureFromUrl('assets/sprites/quests/lazy-c.webp', { lazy: true });
    T.textureFromUrl('assets/sprites/quests/lazy-c.webp');
    await T.whenLoaded(b);
    assert.equal(T.isLoaded(b), true);
    const before = T.lazyLoadStats().woken;
    T.textureFromUrl('assets/sprites/quests/lazy-c.webp', { lazy: true });
    assert.equal(T.lazyLoadStats().woken, before);
  });
  it('the features\' sheet loader registers a lazy sheet at once in lite mode, loading nothing; ready once loaded (#1006)', async () => {
    SS.setLazySheets(true);
    try {
      const loader = SS.createSheetLoader(globalThis.PIXI);
      const def = { path: 'assets/sprites/rooks/lazy-head.webp', fw: 10, fh: 10, cols: 2, frames: 4 };
      const base = await loader.load(def);
      assert.equal(T.isLoaded(base), false, 'not loaded until drawn');
      assert.equal(loader.has(def), true);
      // #1006: on its placeholder it is not ready, so no clip switch lands on blank frames.
      assert.equal(loader.ready(def), false);
      assert.equal(loader.frames(def).length, 4, 'a sprite being made may start on it');
      assert.equal(requested.filter((u) => u.includes('lazy-head')).length, 0, 'R59/G663: nothing loaded before a draw or a switch asks');
      assert.deepEqual(loader.clip(def), []);
      assert.equal(requested.filter((u) => u.includes('lazy-head')).length, 1, 'a switch asking loads it');
      await tick();
      assert.equal(loader.ready(def), true);
      assert.equal(loader.clip(def).length, 4);
    } finally {
      SS.setLazySheets(false);
    }
  });
});

describe('G663: a street trip lets go of the art only the street left behind asked for', () => {
  it('releaseIdleImages askedBefore forgets at once what the new street did not ask for again', async () => {
    const match = /assets\/decos\//;
    const old = T.textureFromUrl('assets/decos/groddle/left_behind.webp');
    const shared = T.textureFromUrl('assets/decos/groddle/shared_both.webp');
    await Promise.all([T.whenLoaded(old), T.whenLoaded(shared)]);
    const gen = T.nextAskGeneration();
    // The new street's view asks for its art.
    assert.equal(T.textureFromUrl('assets/decos/groddle/shared_both.webp'), shared);
    assert.equal(T.releaseIdleImages({ match, onGpu: new Set(), askedBefore: gen }), 1);
    assert.equal(T.cachedTexture('assets/decos/groddle/left_behind.webp'), null, 'left behind: forgotten');
    assert.equal(T.cachedTexture('assets/decos/groddle/shared_both.webp'), shared, 'asked for again: kept');
  });
  it('one still on the GPU stays, and without askedBefore the 30 s rule is unchanged', async () => {
    const match = /assets\/decos\//;
    // The tests before left art behind: a trip lets it go first.
    T.releaseIdleImages({ match, onGpu: new Set(), askedBefore: T.nextAskGeneration() });
    const drawn = T.textureFromUrl('assets/decos/groddle/still_drawn.webp');
    await T.whenLoaded(drawn);
    const gen = T.nextAskGeneration();
    assert.equal(T.releaseIdleImages({ match, onGpu: new Set([drawn.source]), askedBefore: gen }), 0);
    const idle = T.textureFromUrl('assets/decos/groddle/idle_one.webp');
    await T.whenLoaded(idle);
    assert.equal(T.releaseIdleImages({ match, onGpu: new Set([drawn.source]), now: 1000 }), 0, 'first seen off the GPU: noted only');
  });
});

describe('G663: game.js and street-render.js wiring', () => {
  const game = read('public/game.js');
  const render = read('public/js/street-render.js');
  it('lite mode from the phone gate, lazy sheets and their wake', () => {
    // LITE GRAPHICS (2026-12-06) + #1000 SAFE GRAPHICS: the setting and safe mode join the phone gate.
    assert.match(game, /let LITE_MEMORY = liteMemory\(\{ phone: DEVICE\.lite, param: liteParam, pref: liteGraphicsChoice\(\), safe: SAFE_GRAPHICS(?: \|\| CANVAS_CHOSEN)? \}\);\nsetLazySheets\(LITE_MEMORY\);/);
    assert.match(game, /onLiteGraphicsChange\(\(pref\) => \{\n\s*LITE_MEMORY = liteMemory\(\{ phone: DEVICE\.lite, param: liteParam, pref, safe: SAFE_GRAPHICS(?: \|\| CANVAS_CHOSEN)? \}\);\n\s*setLazySheets\(LITE_MEMORY\);\n\s*if \(LITE_MEMORY && app\?\.renderer\) textureUrls\.installLazyWake\(app\.renderer\);/);
    assert.match(game, /if \(LITE_MEMORY\) textureUrls\.installLazyWake\(app\.renderer\);/);
    assert.match(game, /LITE_MEMORY && lazySheet\(def\.url\) \? Promise\.resolve\(textureFromUrl\(def\.url, \{ lazy: true \}\)\) : loadTexture\(def\.url\)/);
  });
  it('the new street asks for its art in a new generation, and the old street\'s goes right after it is built', () => {
    // #1045: every street asks in a new generation (a computer keeps the last two streets' art).
    const at = game.indexOf('const streetAskedIn = textureUrls.nextAskGeneration();');
    assert.ok(at > 0);
    assert.ok(at < game.indexOf('bgLayer = buildStreetView(data, PIXI, streetViewOpts('), 'before the view asks for its art');
    assert.ok(game.indexOf('if (LITE_MEMORY) freeLeftStreet(streetAskedIn);\n  else freeOldStreets(streetAskedIn);') > game.indexOf('bgLayer = buildStreetView(data, PIXI, streetViewOpts('));
    assert.match(game, /textureUrls\.releaseIdleImages\(\{ match: STREET_ART_URL, onGpu, askedBefore: askedIn \}\)/);
  });
  it('a phone never takes a big sharp copy for a deco drawn within its usual file', () => {
    assert.match(game, /\.\.\.\(LITE_MEMORY \? \{ liteScale: \(\) => app\?\.renderer\?\.resolution \|\| 1 \} : \{\}\),/);
    assert.match(render, /const liteSharp = \(pick, deco, scale = liteScale\) => \(pick && scale > 0 && pick\.kind === 'webp' && !pick\.width && Math\.abs\(Number\(deco\?\.w\) \|\| 0\) \* scale <= \(Number\(pick\.w\) \|\| 0\) \? null : pick\);/);
    assert.match(render, /pick = liteSharp\(pick, deco\);\n\s+let tex = pick \? sharpTexture\(pick\)/);
    assert.match(render, /if \(liteScale > 0\) pick = liteSharp\(pick, view\.deco, Number\(renderer\?\.resolution\) \|\| liteScale\);/);
  });
});
