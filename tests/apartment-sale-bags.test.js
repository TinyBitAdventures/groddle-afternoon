/**
 * Report #873 (live v0.88.0, 2026-12-01): selling an apartment that holds bags with things in them gave
 * back empty bags under their class name, and a cabinet's bag came back renamed with what it held loose
 * (R63: a stack copied field by field loses what the path forgets). Modelled on
 * tests/apartment-balcony.test.js (same harness).
 *
 * Glitch: inc_pols.js pack_moving_boxes -> bag_moving_box.js consume 165-210 moved each itemstack object
 * (addItemStack), so a bag went in with its contents and its user_name; unpack 220-239 put the same
 * objects back on the floor.
 *
 * Run: node --test tests/apartment-sale-bags.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const { APARTMENT_TSID } = await import('../public/js/apartment.js?v=a1c76e8c');
const { homesFeature, apartmentGiveBack } = await import('../public/js/features/homes-feature.js?v=843750f2');
const mbMod = await import('../public/js/features/moving-box-feature.js?v=5f6a03dd');
const { normalizeMovingBox, unpackSpots } = await import('../public/js/old-house-storage.js?v=0ad9180e');
const { createDroppedItemState, placeDroppedBag } = await import('../public/js/world-items.js?v=545be03a');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const AT = { street: 'GDOBRNDMU2V2Q34', lot: 180, label: '180 Gregarious Towers', hall: 'Gregarious Towers, floor 2' };

function homeEngine() {
  const slots = new Map();
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    data: {},
    setData(k, v) { this.data[k] = v; },
    toast() {}, playSound() {}, pushActivity() {}, floatText() {}, updateHud() {}, refreshHomeScene() {},
    droppedItemsChanged() {},
    inv: {},
    pc: { level: 60, imagination: 1_000_000 },
    learnedSkills: [],
    player: { x: 0, y: 650 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register(t) { return t; },
    unregister() {},
    query: () => null,
    streetWorld: () => null,
    streetSlot: (id, tsid) => {
      const k = `${id}:${tsid}`;
      if (!slots.has(k)) slots.set(k, {});
      return slots.get(k);
    },
    spawnGarden: () => ({ sprite: new Display(), state: {} }),
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

function enterApartment(engine) {
  const scene = homesFeature.homeScene('interior', engine);
  assert.equal(scene.tsid, APARTMENT_TSID);
  scene.spawnTargets();
  scene.enter();
}

/** Sell -> box saved and restored (a reload between sale and unpack) -> where unpack would put each stack. */
function sellAndUnpack(eng) {
  apartmentGiveBack(eng, { where: AT.label });
  const boxes = mbMod._movingBoxState().boxes;
  assert.equal(boxes.length, 1, 'one Moving Box');
  const saved = JSON.parse(JSON.stringify(mbMod.movingBoxFeature.save()));
  const box = normalizeMovingBox(saved.boxes[0]);
  // unpackSpots' rows are exactly what moving-box-feature unpackBox hands engine.dropWorldStack.
  return { box, spots: unpackSpots(box, { x: 0, rand: () => 0.5 }) };
}

beforeEach(() => {
  mbMod._resetMovingBox();
  homesFeature.restore({ apartmentAt: AT }, homeEngine());
});

describe('#873: selling an apartment keeps each bag whole (contents and name)', () => {
  it('a renamed bag on the apartment floor comes back with its name and its contents', () => {
    const eng = homeEngine();
    eng.droppedItems = createDroppedItemState();
    eng.query = (hook, ...args) => (hook === 'movingBoxPack' ? mbMod.movingBoxFeature.movingBoxPack(args[0], eng) : null);
    enterApartment(eng);
    placeDroppedBag(eng.droppedItems, APARTMENT_TSID, 'bag_bigger_blue', [{ classTsid: 'plain_rock', count: 1 }, { classTsid: 'cherry', count: 7 }], { x: 300, y: 600 }, { name: 'Test Bag' });
    const { box, spots } = sellAndUnpack(eng);
    const bag = spots.find((s) => s.classTsid === 'bag_bigger_blue');
    assert.ok(bag, 'the bag is in the box');
    // Nothing was lost: every unit that lay in the apartment is somewhere in the box (the bag, the rock, 7 cherries).
    const units = box.items.reduce((n, s) => n + s.count + (s.contents || []).reduce((m, c) => m + c.count, 0), 0);
    assert.equal(units, 1 + 1 + 7, 'units in the box');
    assert.equal(eng.droppedItems.streets[APARTMENT_TSID], undefined, 'the apartment floor is cleared either way');
    assert.deepEqual((bag.contents || []).map((c) => [c.classTsid, c.count]), [['plain_rock', 1], ['cherry', 7]], 'the bag keeps what it held');
    assert.equal(bag.name, 'Test Bag', 'the bag keeps the name it was given');
  });

  it('a renamed bag in an apartment cabinet comes back as the same bag, not its contents loose and the bag renamed back', () => {
    const eng = homeEngine();
    eng.droppedItems = createDroppedItemState();
    eng.query = (hook, ...args) => (hook === 'movingBoxPack' ? mbMod.movingBoxFeature.movingBoxPack(args[0], eng) : null);
    enterApartment(eng);
    const apt = homesFeature._state().aptDecor;
    apt.placed.push({ id: 9001, classTsid: 'bag_cabinet_crap_3_3', x: 200, contents: [{ classTsid: 'bag_bigger_blue', count: 1, name: 'Test Bag', contents: [{ classTsid: 'plain_rock', count: 1 }] }] });
    const { spots } = sellAndUnpack(eng);
    const bag = spots.find((s) => s.classTsid === 'bag_bigger_blue');
    assert.ok(bag, 'the bag is in the box');
    assert.equal(bag.name, 'Test Bag', 'the bag keeps the name it was given');
    assert.deepEqual((bag.contents || []).map((c) => [c.classTsid, c.count]), [['plain_rock', 1]], 'the rock is still in the bag');
  });
});

describe('#1123: what the sale question says of the walls is what the sale does', () => {
  it('an apartment sold keeps its walls, floor and ceiling for the next one (js/home-sale.js homeSaleLines)', async () => {
    const { homeSaleLines } = await import('../public/js/home-sale.js?v=c88ad5cb');
    assert.ok(homeSaleLines('apartment').includes('Your walls, floor and ceiling stay as you chose them, for your next apartment.'));
    const eng = homeEngine();
    eng.droppedItems = createDroppedItemState();
    eng.query = (hook, ...args) => (hook === 'movingBoxPack' ? mbMod.movingBoxFeature.movingBoxPack(args[0], eng) : null);
    enterApartment(eng);
    const apt = homesFeature._state().aptDecor;
    const look = (a) => JSON.stringify({ wall: a.wall, floor: a.floor, ceiling: a.ceiling, walls: a.walls });
    const before = look(apt);
    apartmentGiveBack(eng, { where: AT.label });
    assert.equal(look(homesFeature._state().aptDecor), before, 'the same walls, floor and ceiling after the sale');
    const saved = homesFeature.save();
    assert.equal(look(saved.apartment), before, 'and the save keeps them');
  });
});
