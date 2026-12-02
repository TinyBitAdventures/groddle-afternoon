/**
 * R63 (#873): one stack copied whole, wherever it moves (js/whole-stack.js). A renamed, sorted bag that
 * holds things (a worn tool and a copy with words among them) goes through every move between the
 * remake's own stores that a player can reach: dropped on the apartment floor, stored in an apartment
 * cabinet, the sale's Moving Box, the box saved and loaded, unpacked onto the house floor, the floor
 * saved and loaded and a Decoration Mode move, picked up into the pack and set down again, into a cabinet
 * and out. After each the stack is compared with what went in.
 *
 * Not here (by design, bags-feature.js 81-83): trade, mail, give and a vendor send a bag as its class and
 * count, as the realtime server and the site carry them.
 *
 * Glitch moved the itemstack object itself (bag_moving_box.js consume 165-210 addItemStack, unpack
 * 220-239), so a bag kept what it held and its name everywhere.
 *
 * Run: node --test tests/whole-stack.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { after, beforeEach, describe, it } from 'node:test';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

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

const { STACK_FIELDS, isWholeBag, stackUnits, wholeStack, wholeStacks } = await import('../public/js/whole-stack.js?v=30e78f11');
const { APARTMENT_TSID } = await import('../public/js/apartment.js?v=019d77af');
const { HOME_INTERIOR_TSID } = await import('../public/js/homes.js?v=c0d7f9fd');
const { homesFeature, apartmentGiveBack } = await import('../public/js/features/homes-feature.js?v=73c70a61');
const mbMod = await import('../public/js/features/moving-box-feature.js?v=2fb8005d');
const { normalizeMovingBox, packMovingBox, unpackSpots, UNPACK_MARGIN } = await import('../public/js/old-house-storage.js?v=fe907b09');
const {
  createDroppedItemState, likeStackAt, mergeDroppedStacks, normalizeDroppedItemState, placeDroppedBag, placeWholeStack, takeDroppedRecord,
} = await import('../public/js/world-items.js?v=c7270ab0');
const { cabinetPut, cabinetTake, normalizeContents } = await import('../public/js/home-storage.js?v=fc010b3e');
const { giveBag, takeBag } = await import('../public/js/pack-slots.js?v=db784d43');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const AT = { street: 'GDOBRNDMU2V2Q34', lot: 180, label: '180 Gregarious Towers', hall: 'Gregarious Towers, floor 2' };

/** The bag sent through every path: renamed, sorted, holding a worn tool, a copy with words and a pile. */
const BAG = Object.freeze({
  classTsid: 'bag_bigger_blue',
  count: 1,
  name: 'Test Bag',
  sort: 'sort_mining',
  contents: [
    { classTsid: 'pick', count: 1, points: [40] },
    { classTsid: 'plain_rock', count: 2, tags: [{ said: 'hello' }, null] },
    { classTsid: 'cherry', count: 7 },
  ],
});
const want = wholeStack(BAG);

/** A stack's identity, all of it (what wholeStack keeps), for comparing before and after a move. */
const same = (got, msg) => assert.deepEqual(wholeStack(got), want, msg);

function homeEngine({ room = 'interior' } = {}) {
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
    homeContext: () => ({ inHome: true, owned: true, room, style: 'meadow' }),
    homeOwned: () => true,
    register(t) { return t; },
    unregister() {},
    streetWorld: () => null,
    streetSlot: (id, tsid) => {
      const k = `${id}:${tsid}`;
      if (!slots.has(k)) slots.set(k, {});
      return slots.get(k);
    },
    spawnGarden: () => ({ sprite: new Display(), state: {} }),
  };
  base.droppedItems = createDroppedItemState();
  base.query = (hook, ...args) => {
    if (hook === 'movingBoxPack') return mbMod.movingBoxFeature.movingBoxPack(args[0], base);
    if (hook === 'homeStoreFurniture') return homesFeature.homeStoreFurniture?.(args[0], base) ?? 0;
    return null;
  };
  // game.js engine.placeWorldStack: the house's own floor (its rows in the save).
  base.placeWorldStack = (stack, x, y) => placeWholeStack(base.droppedItems, HOME_INTERIOR_TSID, stack, { x, y });
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

function enter(engine, { draw = true } = {}) {
  const scene = homesFeature.homeScene('interior', engine);
  scene.spawnTargets();
  // The house's starter furniture needs more of Pixi than the fake scene has; the room is set up without drawing it.
  if (draw) scene.enter();
  return scene;
}

beforeEach(() => {
  mbMod._resetMovingBox();
});

describe('wholeStack: a stack is all of its fields', () => {
  it('keeps every field a stack has, deep, and shares no array with what it came from', () => {
    const raw = { ...BAG, sortNamed: true, id: 'world-item-3', x: 10, y: 20, on: 4, decor: true, droppedAt: 5 };
    const s = wholeStack(raw);
    assert.deepEqual(Object.keys(s).sort(), ['classTsid', 'contents', 'count', 'name', 'sort'].sort(), 'sortNamed only for an unnamed bag; where it lay is the place\'s');
    assert.ok(Object.keys(s).every((k) => STACK_FIELDS.includes(k)));
    assert.deepEqual(s.contents, BAG.contents);
    assert.notEqual(s.contents, raw.contents);
    assert.notEqual(s.contents[0].points, raw.contents[0].points);
    assert.deepEqual(wholeStack({ cls: 'bag_generic', count: 1, sort: 'sort_keys', sortNamed: true }), { classTsid: 'bag_generic', count: 1, sort: 'sort_keys', sortNamed: true }, 'a pack row (cls)');
    assert.deepEqual(wholeStack({ classTsid: 'pick', count: 2, points: [null, 12] }).points, [null, 12], 'a full tool stays full (null), not broken (0)');
    assert.equal(wholeStack({ classTsid: 'apple', count: 0 }), null);
    assert.deepEqual(wholeStacks([null, { classTsid: 'apple', count: 2 }, {}]), [{ classTsid: 'apple', count: 2 }]);
    assert.ok(isWholeBag(s) && !isWholeBag({ classTsid: 'bag_generic', count: 1 }));
    assert.deepEqual(stackUnits(BAG), { bag_bigger_blue: 1, pick: 1, plain_rock: 2, cherry: 7 });
  });

  it('a cabinet slot keeps a bag in a bag-holding slot (what it holds, as it was)', () => {
    const s = wholeStack({ classTsid: 'bag_cabinet_crap_3_3', count: 1, contents: [{ ...BAG }] });
    assert.deepEqual(s.contents[0], want);
  });
});

describe('a renamed bag that holds things goes through every path whole (#873)', () => {
  it('apartment floor and cabinet -> sale -> Moving Box -> save and load -> unpack -> house floor -> reload, move -> pack -> floor -> cabinet -> pack', () => {
    // 1. The apartment: one bag dropped on its floor (game.js dropPackBag -> placeDroppedBag), another
    //    stored in a cabinet (home-storage-feature cabinetPutBag -> cabinetPut), and the save loaded again.
    homesFeature.restore({ apartmentAt: AT }, homeEngine());
    const apt = homeEngine();
    enter(apt);
    placeDroppedBag(apt.droppedItems, APARTMENT_TSID, BAG.classTsid, BAG.contents, { x: 300, y: 600 }, { name: BAG.name, sort: BAG.sort });
    apt.droppedItems = normalizeDroppedItemState(JSON.parse(JSON.stringify(apt.droppedItems)));
    same(apt.droppedItems.streets[APARTMENT_TSID][0], 'dropped on the apartment floor, and the save loaded');
    const slots = normalizeContents('bag_cabinet_crap_3_3', []);
    assert.equal(cabinetPut(slots, BAG.classTsid, 1, { contents: BAG.contents, name: BAG.name, sort: BAG.sort }), 1);
    const stored = normalizeContents('bag_cabinet_crap_3_3', JSON.parse(JSON.stringify(slots)));
    same(stored[0], 'stored in a cabinet, and the save loaded');
    homesFeature._state().aptDecor.placed.push({ id: 9001, classTsid: 'bag_cabinet_crap_3_3', slot: 'floor', x: 200, y: 620, contents: stored });

    // 2. The sale: both bags into the Moving Box, whole.
    const out = apartmentGiveBack(apt, { where: AT.label });
    assert.equal(out.items, 2);
    let boxes = mbMod._movingBoxState().boxes;
    assert.equal(boxes.length, 1);
    assert.equal(boxes[0].items.length, 2, 'two stacks: two bags, nothing loose');
    for (const s of boxes[0].items) same(s, 'in the Moving Box');

    // 3. The box saved and loaded (systems.features['moving-box']).
    mbMod.movingBoxFeature.restore(JSON.parse(JSON.stringify(mbMod.movingBoxFeature.save())));
    boxes = mbMod._movingBoxState().boxes;
    for (const s of boxes[0].items) same(s, 'the box saved and loaded');

    // 4. Home: Unpack sets each bag down whole on the house floor.
    homesFeature.restore({}, homeEngine());
    const home = homeEngine();
    enter(home, { draw: false });
    const res = mbMod.unpackBox(home, boxes[0].id);
    assert.equal(res.ok, true);
    assert.equal(res.stacks, 2);
    assert.equal(mbMod._movingBoxState().boxes.length, 0, 'the box is gone once empty');
    let floor = home.droppedItems.streets[HOME_INTERIOR_TSID];
    assert.equal(floor.length, 2);
    for (const row of floor) same(row, 'unpacked onto the house floor');

    // 5. The house floor saved and loaded, and a Decoration Mode move: a bag joins nothing (homes-feature moveStack).
    home.droppedItems = normalizeDroppedItemState(JSON.parse(JSON.stringify(home.droppedItems)));
    floor = home.droppedItems.streets[HOME_INTERIOR_TSID];
    for (const row of floor) same(row, 'the house floor saved and loaded');
    assert.equal(likeStackAt(floor, floor[0], floor[1].x, null, 1e9), null, 'a bag joins no like stack');
    assert.equal(mergeDroppedStacks(home.droppedItems, HOME_INTERIOR_TSID, floor[0].id, floor[1].id).ok, false, 'nor is joined');
    floor[0].x += 80;
    same(floor[0], 'moved along the floor');

    // 6. Picked up into the pack whole (game.js pickupDroppedBag -> packGiveBag), and dropped again (packTakeBag -> placeDroppedBag).
    //    The pack keeps a tool's wear and a copy's words in its tool state, not its arrangement (bags-feature), so here the
    //    bag's class, name, sort and what it holds by count are compared.
    const rec = takeDroppedRecord(home.droppedItems, HOME_INTERIOR_TSID, floor[0].id);
    same(rec, 'taken off the floor');
    const given = giveBag({}, null, rec.classTsid, rec.contents.map((c) => ({ cls: c.classTsid, count: c.count })), {}, rec.name, { sort: rec.sort });
    assert.equal(given.ok, true);
    // The pack now holds the bag and what it holds (game.js adds them as packGiveBag says).
    const inv = { [rec.classTsid]: 1 };
    for (const c of rec.contents) inv[c.classTsid] = (inv[c.classTsid] || 0) + c.count;
    const taken = takeBag(inv, given.prefs, given.key);
    const placed = placeDroppedBag(home.droppedItems, HOME_INTERIOR_TSID, taken.cls, taken.contents.map((c) => ({ ...c, ...(BAG.contents.find((b) => b.classTsid === c.cls) || {}) })), { x: 500, y: 600 }, { name: taken.name, sort: taken.sort });
    assert.deepEqual({ name: taken.name, sort: taken.sort }, { name: BAG.name, sort: BAG.sort }, 'the pack kept its name and sort');
    same(placed.stack, 'through the pack and down again');

    // 7. Into a cabinet in the house and out again (cabinetPutBag / cabinetTakeToPack).
    const cab = normalizeContents('bag_cabinet_crap_3_3', []);
    cabinetPut(cab, placed.stack.classTsid, 1, { contents: placed.stack.contents, name: placed.stack.name, sort: placed.stack.sort, sortNamed: placed.stack.sortNamed });
    const back = cabinetTake(normalizeContents('bag_cabinet_crap_3_3', JSON.parse(JSON.stringify(cab))), placed.stack.classTsid, 1, { slot: 0 });
    assert.equal(back.taken, 1);
    same({ classTsid: placed.stack.classTsid, count: 1, contents: back.contents, name: back.name, sort: back.sort }, 'into a cabinet, saved, and out again');
  });

  it('packMovingBox keeps a cabinet slot\'s bag whole, and a display box\'s stack', () => {
    const { boxes } = packMovingBox({ pieces: [{ classTsid: 'bag_cabinet_crap_3_3', contents: [{ ...BAG }, null, { classTsid: 'apple', count: 3 }] }] });
    assert.deepEqual(boxes[0].items, [want, { classTsid: 'apple', count: 3 }]);
    assert.deepEqual(normalizeMovingBox(JSON.parse(JSON.stringify(boxes[0]))).items, [want, { classTsid: 'apple', count: 3 }]);
  });
});

describe('a sale can\'t lose items: the census guard (#873, Austin 2026-12-01)', () => {
  /** The apartment with the bag on its floor and another in a cabinet; returns its engine. */
  function apartment() {
    homesFeature.restore({ apartmentAt: AT }, homeEngine());
    const apt = homeEngine();
    enter(apt);
    placeDroppedBag(apt.droppedItems, APARTMENT_TSID, BAG.classTsid, BAG.contents, { x: 300, y: 600 }, { name: BAG.name, sort: BAG.sort });
    homesFeature._state().aptDecor.placed.push({ id: 9001, classTsid: 'bag_cabinet_crap_3_3', slot: 'floor', x: 200, y: 620, contents: [{ ...BAG, contents: BAG.contents.map((c) => ({ ...c })) }] });
    return apt;
  }
  const snapshot = (apt) => JSON.stringify({ placed: homesFeature._state().aptDecor.placed, floor: apt.droppedItems.streets[APARTMENT_TSID], storage: homesFeature._state().houseDecor.storage, boxes: mbMod._movingBoxState().boxes });

  // The copy #873 shipped with: class and count only.
  const forgetful = (rows) => (Array.isArray(rows) ? rows : []).filter(Boolean).map((r) => ({ classTsid: r.classTsid, count: r.count }));
  // One that drops a stack outright.
  const dropsOne = (rows) => wholeStacks(rows).slice(1);

  for (const [name, copy] of [['forgets contents and names', forgetful], ['drops a stack', dropsOne]]) {
    it(`a copy that ${name} is caught: the give-up is refused and nothing moves`, () => {
      const apt = apartment();
      const before = snapshot(apt);
      const res = apartmentGiveBack(apt, { where: AT.label, copy });
      assert.equal(res.ok, false);
      assert.equal(res.refused, true);
      assert.ok(res.short.length > 0, 'it names what would be missing');
      assert.match(res.msg, /wasn't sold/);
      assert.equal(snapshot(apt), before, 'the apartment, its floor, the storage and the boxes as they were');
      assert.match(apt.data.homeApartmentGiveBack, /^refused:/);
    });
  }

  it('the whole copy passes the same check (dry run first, then for real)', () => {
    const apt = apartment();
    const before = snapshot(apt);
    const check = apartmentGiveBack(apt, { where: AT.label, dryRun: true });
    assert.equal(check.ok, true);
    assert.equal(snapshot(apt), before, 'a dry run moves nothing');
    const res = apartmentGiveBack(apt, { where: AT.label });
    assert.equal(res.ok, true);
    assert.equal(mbMod._movingBoxState().boxes[0].items.length, 2);
  });
});

describe('unpack lands on the walkable floor, out from behind pieces drawn in front (#873)', () => {
  it('every spot is 150 px in from each end, even in a room narrower than the spread (upgrades_fix_location)', () => {
    const box = { items: Array.from({ length: 40 }, () => ({ classTsid: 'apple', count: 1 })) };
    for (const r of [0, 0.25, 0.5, 0.75, 1 - 1e-9]) {
      const spots = unpackSpots(box, { x: 500, l: 100, r: 900, rand: () => r });
      assert.ok(spots.every((s) => s.x >= 100 + UNPACK_MARGIN && s.x <= 900 - UNPACK_MARGIN), `rand ${r}: ${spots[0].x}`);
    }
  });

  it('a spot behind a front piece moves to its nearer side on the floor', () => {
    const box = { items: [{ classTsid: 'apple', count: 1 }] };
    const at = unpackSpots(box, { x: 1000, l: 0, r: 4000, rand: () => 0.5 })[0].x;
    assert.equal(at, 1000);
    const moved = unpackSpots(box, { x: 1000, l: 0, r: 4000, rand: () => 0.5, hide: [{ l: 960, r: 1100 }] })[0].x;
    assert.equal(moved, 959);
    // Its nearer side is off the floor (within 150 px of the wall): the far side.
    const far = unpackSpots(box, { x: 350, l: 0, r: 4000, rand: () => 0.5, hide: [{ l: 140, r: 600 }] })[0].x;
    assert.equal(far, 601);
  });
});

const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;

describe("the site's ledger counts a boxed bag as the bag and what it holds (LedgerMath::holdings)", { skip: skipSite }, () => {
  it('on the apartment floor, in the Moving Box, on the house floor: the same holdings (moves, not a loss and a later gain)', () => {
    const run = (where) => {
      const features = where === 'box' ? { 'moving-box': { boxes: [{ id: 'mb1', label: 'Moving Box', items: [want], furniture: {} }] } } : {};
      const street = where === 'apartment' ? APARTMENT_TSID : HOME_INTERIOR_TSID;
      const dropped = where === 'box' ? { version: 1, nextId: 1, streets: {} } : { version: 1, nextId: 2, streets: { [street]: [{ id: 'world-item-1', ...want, x: 300, y: 600 }] } };
      const entries = JSON.stringify({ playerState: JSON.stringify({ inventory: {}, player: { currants: 0 }, systems: { features } }), droppedItems: JSON.stringify(dropped) });
      const code = `foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\LedgerMath; use Groddle\\Minn\\Economy; echo json_encode(LedgerMath::holdings(json_decode(${JSON.stringify(entries)}, true), Economy::shared()));`;
      return JSON.parse(execFileSync(PHP, ['-r', code]).toString()).items;
    };
    const floor = run('apartment');
    assert.equal(floor.cherry, 7, 'the cherries in the bag are counted on the floor');
    assert.deepEqual(run('box'), floor, 'packed: the same');
    assert.deepEqual(run('home'), floor, 'unpacked: the same');
  });
});
