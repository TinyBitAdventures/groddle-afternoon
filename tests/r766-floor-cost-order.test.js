/**
 * Report #766: what a house costs depended on the order it was built in. A new floor took a flat
 * 100 Planks (job_proto_door's own requirement), widening took more on more floors, so floors first
 * cost far more than width first.
 *
 * Glitch: quests/quest.js onJobStart (1245-1290) wrote locations/inc_homes.js homes_get_expand_costs
 * `floor` (2570-2593) over job_proto_door's 100 Planks when the Door's project started: one Wall
 * Segment and one Urth Block per segment of width, floor(w/4) Girders and 10 units of Construction
 * Tool work; the third floor two Urth Blocks a segment, floor(w/4) + floor(w/8) Girders and 15
 * units. Widening (2545-2563) costs per floor. Whichever order, the house costs the same.
 *
 * Austin 2026-11-28: Glitch's price; floors already built stay as they are; refund what was paid:
 * un-expanding gives back the segment's share of each upper floor at the price that floor was built
 * at (Glitch's items, or the old 100 Planks for a floor from before).
 *
 * Run: node --test tests/r766-floor-cost-order.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHomeDecorState } from '../public/js/home-decor.js?v=7f10064b';
import * as floorsMod from '../public/js/home-floors.js?v=7f5dfce7';
import { HOME_LIMITS } from '../public/js/homes-catalog.js?v=2121e6e8';

const { addFloor, createFloorsState, expandHouseFloors, floorCount, noteDoorPlaced, quoteHouseUnexpand, unexpandHouseFloors, wallExpandItems } = floorsMod;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const gsjs = (rel) => {
  try {
    return readFileSync(join(root, '..', 'glitch-GameServerJS', rel), 'utf8');
  } catch {
    return null;
  }
};
const jobs = JSON.parse(readFileSync(join(root, 'public/assets/content/street-jobs.json'), 'utf8'));
const add = (t, items) => {
  for (const [k, n] of Object.entries(items)) t[k] = (t[k] || 0) + n;
  return t;
};

/** What the Door's project asks for on this house: the class the game registers for it. */
function floorProjectItems(fs, ground) {
  const phases = floorsMod.doorJobPhases?.(fs, ground) || [{ classTsid: 'job_proto_door' }];
  const cls = phases[0].classTsid === 'job_proto_door'
    ? jobs.classes.job_proto_door
    : floorsMod.floorJobClass(floorCount(fs), ground.wallSegments - 2, jobs.classes.job_proto_door);
  return Object.fromEntries(cls.requirements.filter((r) => r.type === 'item').map((r) => [r.classId, r.num]));
}

/** Build a house from 7 segments and one floor to `toWalls` and `toFloors` in `order`, paying the game's price. */
function build(order, toWalls = HOME_LIMITS.MAX_WALL_SEGMENTS, toFloors = 3) {
  const fs = createFloorsState();
  const ground = createHomeDecorState({});
  const paid = {};
  const widen = () => {
    while (ground.wallSegments < toWalls) {
      const inv = { wall_segment: 99, grade_aa_earth_block: 99, girder: 99 };
      const res = expandHouseFloors(fs, ground, inv);
      assert.equal(res.ok, true);
      add(paid, res.items);
    }
  };
  const raise = () => {
    while (floorCount(fs) < toFloors) {
      const top = floorCount(fs) - 1;
      const decor = top ? fs.upper[top - 1] : ground;
      const door = { id: decor.nextId++, classTsid: 'furniture_door', slot: 'floor', x: 600, y: 0, facingRight: true, z: 1, on: null };
      decor.placed.push(door);
      assert.equal(noteDoorPlaced(fs, top, door.id).ok, true);
      add(paid, floorProjectItems(fs, ground));
      assert.equal(addFloor(fs, ground).ok, true);
    }
  };
  if (order === 'floors-first') { raise(); widen(); } else if (order === 'width-first') { widen(); raise(); } else { raise(); widen(); }
  return { fs, ground, paid };
}

describe('#766 a house costs the same in any order (as Glitch)', () => {
  it('floors first costs the same as width first (FAILED before: 200 Planks vs Wall Segments, Urth Blocks and Girders)', () => {
    const a = build('floors-first').paid;
    const b = build('width-first').paid;
    assert.deepEqual(a, b);
    // 7 -> 20 segments and 3 floors: Glitch's total (inner 18: 3 x 18 - 5 Wall Segments, 3 x 18 Urth Blocks, 2 x 4 + 2 Girders).
    assert.deepEqual(b, { wall_segment: 49, grade_aa_earth_block: 54, girder: 10 });
  });

  it('a mixed order (second floor, some width, third floor, the rest) costs the same too', () => {
    const fs = createFloorsState();
    const ground = createHomeDecorState({});
    const paid = {};
    const step = (fn) => fn();
    const raiseOne = () => {
      const top = floorCount(fs) - 1;
      const decor = top ? fs.upper[top - 1] : ground;
      const door = { id: decor.nextId++, classTsid: 'furniture_door', slot: 'floor', x: 600, y: 0, facingRight: true, z: 1, on: null };
      decor.placed.push(door);
      noteDoorPlaced(fs, top, door.id);
      add(paid, floorProjectItems(fs, ground));
      addFloor(fs, ground);
    };
    const widenTo = (w) => {
      while (ground.wallSegments < w) add(paid, expandHouseFloors(fs, ground, { wall_segment: 99, grade_aa_earth_block: 99, girder: 99 }).items);
    };
    step(raiseOne);
    widenTo(13);
    step(raiseOne);
    widenTo(20);
    assert.deepEqual(paid, build('width-first').paid);
  });

  it('the Door\'s project is homes_get_expand_costs `floor`, with its Construction Tool work (quest.js onJobStart)', () => {
    const fs = createFloorsState();
    const ground = createHomeDecorState({});
    const reqs = (floors, inner) => floorsMod.floorJobClass(floors, inner, jobs.classes.job_proto_door).requirements.map((r) => [r.type, r.classId, r.num]);
    assert.deepEqual(reqs(1, 5), [['item', 'wall_segment', 5], ['item', 'grade_aa_earth_block', 5], ['item', 'girder', 1], ['work', 'construction_tool', 10]]);
    assert.deepEqual(reqs(2, 18), [['item', 'wall_segment', 18], ['item', 'grade_aa_earth_block', 36], ['item', 'girder', 6], ['work', 'construction_tool', 15]]);
    const cls = floorsMod.floorJobClass(1, 5, jobs.classes.job_proto_door);
    assert.equal(cls.title, 'Build a New Floor');
    assert.equal(cls.requirements[0].desc, 'Contribute Wall Segments - 5 needed!');
    assert.equal(cls.requirements[3].desc, 'Contribute work - 10 units needed with a Construction Tool');
    assert.deepEqual([cls.requirements[3].energy, cls.requirements[3].wear, cls.requirements[3].verb], [5, 3, 'construct']);
    assert.equal(floorsMod.doorJobPhases(fs, ground)[0].classTsid, 'job_proto_door_f2_w5');
    assert.equal(floorsMod.doorJobPhases(fs, ground, { legacy: true })[0].classTsid, 'job_proto_door', 'a project already paid into in Planks keeps them');
    // Base costs and names are the items' own (making-items.json, from items/*.js).
    const items = JSON.parse(readFileSync(join(root, 'public/assets/content/making-items.json'), 'utf8')).items;
    for (const r of cls.requirements) assert.equal(r.baseCost, items[r.classId].baseCost, r.classId);
    const src = gsjs('locations/inc_homes.js');
    if (src) {
      assert.match(src, /out\.floor\.items\[CLASS_WALL\] = num_walls;/);
      assert.match(src, /out\.floor\.items\[CLASS_EARTH\] =\s+num_walls;/);
      assert.match(src, /out\.floor\.items\[CLASS_GIRDER\] = Math\.floor\(num_walls \/ 4\);/);
      assert.match(src, /out\.floor\.items\[CLASS_EARTH\] \*= 2;/);
      assert.match(src, /out\.floor\.items\[CLASS_GIRDER\] \+= Math\.floor\(num_walls \/ 8\);/);
      assert.match(src, /WORK_FOR_FLOOR_TWO\s*= 10;/);
      assert.match(src, /WORK_FOR_FLOOR_THREE = 15;/);
      assert.match(gsjs('quests/quest.js'), /var costs = location\.homes_get_expand_costs\(\);/);
      assert.match(gsjs('config_base.js'), /UPGRADES_ARE_FREE\s*: false,/);
    }
  });

  it('widening a house with upper floors costs per floor (homes_get_expand_costs `wall`)', () => {
    assert.deepEqual(wallExpandItems(1, 5), { wall_segment: 1 });
    assert.deepEqual(wallExpandItems(2, 7), { wall_segment: 2, grade_aa_earth_block: 1, girder: 1 });
    assert.deepEqual(wallExpandItems(3, 11), { wall_segment: 3, grade_aa_earth_block: 3, girder: 2 });
    assert.deepEqual(wallExpandItems(3, 15), { wall_segment: 3, grade_aa_earth_block: 3, girder: 3 });
  });
});

describe('#766 un-expanding gives back what the segment really cost, the upper floors\' share included', () => {
  it('a house built in any order and un-expanded to six gets back exactly what its width cost', () => {
    for (const order of ['floors-first', 'width-first']) {
      const { fs, ground, paid } = build(order);
      const back = {};
      while (quoteHouseUnexpand(fs, ground).ok) unexpandHouseFloors(fs, ground, back);
      assert.equal(ground.wallSegments, HOME_LIMITS.MIN_WALL_SEGMENTS);
      // What stays: the two floors over the four segments that never come off (and the one the house came with on the ground).
      const kept = {};
      for (let c = 1; c <= HOME_LIMITS.MIN_WALL_SEGMENTS - 2; c += 1) add(kept, { wall_segment: 2, grade_aa_earth_block: 3, ...(c % 4 === 0 ? { girder: 2 } : {}) });
      assert.deepEqual(add({ ...back }, kept), paid, order);
    }
  });

  /** An existing house: expanded on one floor to `walls` (records of one Wall Segment each, or none), then two floors built for Planks before #766 (no price records). */
  function oldHouse(walls, { records = true } = {}) {
    const ground = createHomeDecorState({});
    const one = createFloorsState();
    while (ground.wallSegments < walls) expandHouseFloors(one, ground, { wall_segment: 1 });
    if (!records) delete ground.paid;
    const saved = { upper: [createHomeDecorState({ wallSegments: walls }), createHomeDecorState({ wallSegments: walls })], links: [] };
    return { fs: createFloorsState(JSON.parse(JSON.stringify(saved)), ground), ground };
  }

  it('an old three-floor house (floors built for Planks): a segment gives back its share of the Planks, not Glitch\'s items', () => {
    const { fs, ground } = oldHouse(12);
    assert.deepEqual(fs.built, [{ price: 'planks', inner: 10 }, { price: 'planks', inner: 10 }], 'floors from before are Planks floors, as wide as the house');
    // Column 10 of 10: its Wall Segment and a tenth of each floor's 100 Planks.
    assert.deepEqual(quoteHouseUnexpand(fs, ground).items, { wall_segment: 1, plank: 20 });
    // Down to six: 5 Wall Segments (segments 8 to 12) and 60 of each floor's 100 Planks (segments 5 to 10).
    const back = {};
    while (quoteHouseUnexpand(fs, ground).ok) unexpandHouseFloors(fs, ground, back);
    assert.deepEqual(back, { wall_segment: 5, plank: 120 });
    assert.deepEqual(fs.built, [{ price: 'planks', inner: 10 }, { price: 'planks', inner: 10 }], 'the record keeps the width it was built at');
  });

  it('a new-price floor gives back its Glitch share; the house that built it at seven segments and widened after', () => {
    const { fs, ground, paid } = build('floors-first', 12);
    assert.deepEqual(fs.built, [{ price: 'glitch', inner: 5 }, { price: 'glitch', inner: 5 }]);
    const back = {};
    while (quoteHouseUnexpand(fs, ground).ok) unexpandHouseFloors(fs, ground, back);
    // Everything but the four segments that never come off: paid less their share of both floors.
    const kept = {};
    for (let c = 1; c <= 4; c += 1) add(kept, { wall_segment: 2, grade_aa_earth_block: 3, ...(c % 4 === 0 ? { girder: 2 } : {}) });
    assert.deepEqual(add({ ...back }, kept), paid);
  });

  it('a mixed house: second floor for Planks, third for Glitch\'s price', () => {
    const fs = createFloorsState();
    const ground = createHomeDecorState({});
    const paid = {};
    // The second floor for 100 Planks at 7 segments (a project started on the old price).
    let door = { id: ground.nextId++, classTsid: 'furniture_door', slot: 'floor', x: 600, y: 0, facingRight: true, z: 1, on: null };
    ground.placed.push(door);
    noteDoorPlaced(fs, 0, door.id);
    addFloor(fs, ground, { price: 'planks' });
    add(paid, { plank: 100 });
    // Widened on two floors to 12, then the third floor for Glitch's price.
    while (ground.wallSegments < 12) add(paid, expandHouseFloors(fs, ground, { wall_segment: 9, grade_aa_earth_block: 9, girder: 9 }).items);
    door = { id: fs.upper[0].nextId++, classTsid: 'furniture_door', slot: 'floor', x: 300, y: 0, facingRight: true, z: 1, on: null };
    fs.upper[0].placed.push(door);
    noteDoorPlaced(fs, 1, door.id);
    add(paid, floorProjectItems(fs, ground));
    addFloor(fs, ground);
    assert.deepEqual(fs.built, [{ price: 'planks', inner: 5 }, { price: 'glitch', inner: 10 }]);
    // Segment 10: its two-floor expansion and its share of the third floor.
    assert.deepEqual(quoteHouseUnexpand(fs, ground).items, { wall_segment: 3, grade_aa_earth_block: 3 });
    const back = {};
    while (quoteHouseUnexpand(fs, ground).ok) unexpandHouseFloors(fs, ground, back);
    // Segment 5 (the house came with it) gives its fifth of the second floor's Planks and its third-floor share.
    assert.equal(back.plank, 20);
    const kept = { plank: 80 };
    for (let c = 1; c <= 4; c += 1) add(kept, { wall_segment: 1, grade_aa_earth_block: 2, ...(c % 4 === 0 ? { girder: 1 } : {}) });
    assert.deepEqual(add({ ...back }, kept), paid);
  });

  it('a full-width three-floor house un-expanded to six: old Planks floors vs Glitch-price floors', () => {
    // Old, widened before G1334 (no records): 13 Wall Segments and 78 of each floor's 100 Planks.
    const old = oldHouse(20, { records: false });
    const a = {};
    while (quoteHouseUnexpand(old.fs, old.ground).ok) unexpandHouseFloors(old.fs, old.ground, a);
    assert.deepEqual(a, { wall_segment: 13, plank: 156 });
    // Old floors built at seven segments, widened on three floors since G1334 (records): those segments' full price and segment 5's Planks.
    const ground = createHomeDecorState({});
    const saved = { upper: [createHomeDecorState({}), createHomeDecorState({})], links: [] };
    let fs = createFloorsState(saved, ground);
    while (ground.wallSegments < 20) expandHouseFloors(fs, ground, { wall_segment: 9, grade_aa_earth_block: 9, girder: 9 });
    fs = createFloorsState({ upper: saved.upper, links: [] }, ground);
    assert.deepEqual(fs.built, [{ price: 'planks', inner: 5 }, { price: 'planks', inner: 5 }]);
    const b = {};
    while (quoteHouseUnexpand(fs, ground).ok) unexpandHouseFloors(fs, ground, b);
    assert.deepEqual(b, { wall_segment: 39, grade_aa_earth_block: 39, girder: 8, plank: 40 });
    // Glitch-price floors, any order: 41 Wall Segments, 42 Urth Blocks, 8 Girders.
    for (const order of ['floors-first', 'width-first']) {
      const n = build(order);
      const c = {};
      while (quoteHouseUnexpand(n.fs, n.ground).ok) unexpandHouseFloors(n.fs, n.ground, c);
      assert.deepEqual(c, { wall_segment: 41, grade_aa_earth_block: 42, girder: 8 }, order);
    }
  });

  it('floor price records survive a save and reload', () => {
    const { fs, ground } = build('width-first', 12);
    const again = createFloorsState(JSON.parse(JSON.stringify(fs)), ground);
    assert.deepEqual(again.built, [{ price: 'glitch', inner: 10 }, { price: 'glitch', inner: 10 }]);
  });

  it('a segment expanded on three floors gives back what it took, no more', () => {
    const { fs, ground } = build('floors-first', 9);
    const inv = { wall_segment: 3, grade_aa_earth_block: 3, girder: 3 };
    assert.equal(expandHouseFloors(fs, ground, inv).ok, true);
    // The eighth segment: three Girders.
    assert.deepEqual(inv, { wall_segment: 0, grade_aa_earth_block: 0, girder: 0 });
    const back = {};
    unexpandHouseFloors(fs, ground, back);
    assert.deepEqual(back, { wall_segment: 3, grade_aa_earth_block: 3, girder: 3 });
  });
});
