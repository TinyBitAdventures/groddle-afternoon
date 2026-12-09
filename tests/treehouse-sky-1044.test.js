/**
 * #1044 on the treehouse (lane treehome1206; the coordinator, 2026-12-06: "the treehouse back ledge should
 * follow the day/night clock like the apartment balcony"). The treehouse's back ledge and the open air past
 * it drew a day sky at every hour (homePlace 'room'). Now the ledge is a balcony (homePlace 'balcony', the
 * room from its back wall `outsideX` on, indoors): the sky by the hour, stars at night, meteors during a
 * shower, the forest's rows, the tall pines and the trunk tinted by depth; yours and a visitor's alike,
 * drawn with js/sky-clock-view.js clockSkyView as the apartment's (tests/apartment-sky-1044.test.js).
 *
 * Run: node --test tests/treehouse-sky-1044.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
/** A fake Graphics that counts its circles (the stars) and keeps its last fill colours. */
class DotGraphics extends Display {
  constructor() { super(); this.dots = 0; this.fills = []; }
  circle() { this.dots += 1; return this; }
  rect() { return this; }
  poly() { return this; }
  ellipse() { return this; }
  moveTo() { return this; }
  lineTo() { return this; }
  stroke() { return this; }
  clear() { this.dots = 0; this.fills = []; return this; }
  fill(c) { this.fills.push(typeof c === 'object' ? c.color : c); return this; }
}
class FakeColorMatrix { constructor() { this.matrix = []; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Graphics: DotGraphics, ColorMatrixFilter: FakeColorMatrix, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const fetchBefore = globalThis.fetch;
// The street index and the treehouse block's file (street-loader.js), from disk.
globalThis.fetch = async (url) => {
  const path = String(url).split('?')[0].replace(/^.*?assets\//, 'assets/');
  try {
    const body = readFileSync(join(root, 'public', path), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
  } catch {
    return { ok: false, status: 404, json: async () => null, text: async () => '' };
  }
};
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const { HOME_PLACES, homePlaceAt, ownSkyReason, skyFollowsClock, skyLook } = await import('../public/js/sky-clock.js?v=98daf61b');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=372de592');

after(() => {
  globalThis.fetch = fetchBefore;
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const AT = { street: 'GDOBRNDMU2V2Q34', lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' };
const BALCONY_SKY = { top: 'a9d8f0', bottom: 'd8eef6' };

const { TREEHOUSE, TREEHOUSE_TSID } = await import('../public/js/treehouse.js?v=a8a4fe95');
const BLOCK = 'GTRDW1100BLOCK1';
const TREE_SKY = { top: TREEHOUSE.sky.top.toString(16).padStart(6, '0'), bottom: TREEHOUSE.forest.haze.toString(16).padStart(6, '0') };
function homeEngine() {
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    data: {},
    setData(k, v) { this.data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity() {},
    updateHud() {},
    refreshHomeScene() {},
    inv: {},
    pc: { level: 60, imagination: 1_000_000 },
    learnedSkills: [],
    player: { x: 0, y: 650 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    homeTravel: () => Promise.resolve({ ok: true }),
    register(t) { return t; },
    unregister() {},
    query: () => null,
    streetWorld: () => null,
    streetSlot: () => ({}),
    spawnGarden: (opts) => ({ opts, sprite: new Display(), state: {} }),
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

/** The pieces of the apartment's back the clock tints, by label or by kind. */
const backOf = (bg) => bg.children.find((c) => c.zIndex === -10);
const starsIn = (c) => c.children.find((x) => x.label === 'sky-stars');
const night = (g) => skyLook(g.top, g.bottom, 23.5);
const noon = (g) => skyLook(g.top, g.bottom, 12.5);
const dusk = (g) => skyLook(g.top, g.bottom, 19.5);

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

describe('#1044: the treehouse is a ledge with a room', () => {
  beforeEach(() => homesFeature.restore({}, homeEngine()));

  const ownTreehouse = async () => {
    assert.equal(await homesFeature.enterTreehouse({ street: BLOCK, x: -650, label: 'Doon Way Treehouses' }, homeEngine()), true);
    const scene = homesFeature.homeScene('interior', homeEngine());
    assert.equal(scene.tsid, TREEHOUSE_TSID);
    // Wrapped: a scene's background answers any property (the fake scene), `then` too, so it is never awaited bare.
    return { bg: scene.background };
  };
  const visitedTreehouse = async () => ({ bg: visitorHomeScene(homeEngine(), { owner: { id: 7, name: 'Ada' }, home: { owned: true, style: 'meadow' }, homes: { decor: { placed: [] }, cult: { items: [] }, treehouse: { placed: [] } }, key: false, inside: false, insideTreehouse: true }, 'treehouse').background });

  it('where you stand: past the back wall is the ledge (out of doors), the room from the wall on', () => {
    assert.equal(homePlaceAt('balcony', { houseX: TREEHOUSE.x0, outsideX: TREEHOUSE.back.wallX, x: TREEHOUSE.back.wallX - 20 }), 'balcony');
    assert.equal(homePlaceAt('balcony', { houseX: TREEHOUSE.x0, outsideX: TREEHOUSE.back.wallX, x: TREEHOUSE.back.wallX + 20 }), 'room');
    assert.equal(skyFollowsClock({ tsid: TREEHOUSE_TSID, hubId: 'home', homePlace: 'balcony', gradient: TREE_SKY }), true);
  });

  for (const [who, make] of [['yours', ownTreehouse], ["a visitor's", visitedTreehouse]]) {
    it(`${who}: a balcony scene, its sky for the clock`, async () => {
      const { bg } = await make();
      assert.equal(bg.homePlace, 'balcony');
      assert.equal(bg.outsideX, TREEHOUSE.back.wallX);
      assert.deepEqual({ top: bg.skyGradient.top, bottom: bg.skyGradient.bottom }, TREE_SKY);
      assert.equal(bg.skyGradient.ownStars, false);
      assert.equal(typeof bg.setSkyLook, 'function');
      assert.equal(typeof bg.skyLookNow, 'function');
      assert.equal(typeof bg.updateParallax, 'function');
    });

    it(`${who}: at night stars over the sky, the sky dark, the forest, pines and trunk tinted; by day its own again`, async () => {
      const { bg } = await make();
      const back = backOf(bg);
      assert.equal(back.sortableChildren, true);
      const sky = back.children.find((c) => c.label === 'treehouse-sky');
      // Lane treeyard: the yard's forest floor and its step tree stand where the open air's forest and pines were.
      const forest = back.children.find((c) => c.label === 'treehouse-yard-ground');
      const tree = back.children.find((c) => c.label === 'treehouse-step-tree');
      const dayTop = sky.fills[0];
      assert.equal(bg.setSkyLook(night(bg.skyGradient)), true);
      bg.updateParallax(-200, 0, 1280, 700, 800);
      const stars = starsIn(back);
      assert.ok(stars?.visible && stars.dots > 50, 'a star field');
      assert.equal(stars.x, -200, 'pinned to the view');
      assert.ok(stars.zIndex > sky.zIndex && stars.zIndex < forest.zIndex, 'over the sky, behind the forest');
      assert.notEqual(sky.fills[0], dayTop, 'the sky repainted');
      assert.ok(((sky.fills[0] >> 16) & 255) < 0x30, 'a dark top');
      assert.notEqual(forest.tint, 0xffffff, 'the forest tinted');
      assert.notEqual(tree.tint, 0xffffff, 'the step tree tinted');
      assert.equal(bg.skyLookNow().day, false);
      bg.setSkyLook(noon(bg.skyGradient));
      assert.equal(stars.visible, false);
      assert.equal(sky.fills[0], dayTop, 'its own sky by day');
      assert.equal(forest.tint, TREEHOUSE.yard.ground, 'the forest floor its own colour by day');
      assert.equal(tree.tint, 0xffffff);
      assert.equal(bg.skyLookNow(), null);
    });
  }

  it('dusk: the sunset sky and a few stars', async () => {
    const { bg } = await ownTreehouse();
    const look = dusk(bg.skyGradient);
    bg.setSkyLook(look);
    assert.ok(look.stars > 0 && look.stars < 1);
    assert.equal(starsIn(backOf(bg)).alpha, look.stars);
  });

  it('meteors: in front of the far forest rows, behind the tall pines, pinned to the view', async () => {
    const { bg } = await ownTreehouse();
    const layer = bg.meteorLayer();
    assert.equal(layer.label, 'sky-meteors');
    const back = backOf(bg);
    const forest = back.children.find((c) => c.label === 'treehouse-far-pine');
    const tree = back.children.find((c) => c.label === 'treehouse-yard-far');
    assert.ok(back.children.includes(layer));
    assert.ok(layer.zIndex > forest.zIndex && layer.zIndex < tree.zIndex, "in front of the far forest's rows, behind the yard's trees");
    bg.updateParallax(-300, 40, 1100, 600, 760);
    assert.deepEqual([layer.x, layer.y, layer.viewW, layer.viewH], [-300, 40, 1100, 760]);
  });
});
