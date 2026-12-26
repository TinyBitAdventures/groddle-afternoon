/**
 * #1533: furniture reaches toward the wall at the yard-door end of the house's ground floor.
 *
 * Glitch's placement plats run from the room's first segment line (150 px in) less PLACEMENT_INSET
 * (inc_homes.js homes_rebuild_floor 1497-1563): back row 150, mid (chair) 140, front 130, rug 108.
 * HandOfDecorator.as 1153-1158 clamps a piece's middle to the plat's ends less half its width. The
 * ground floor's left end is the open doorway to the back yard (inc_homes.js 446 'left-open', its
 * floor from x 56, 922), and the pieces stop well short of it. Austin's pick B (2026-12-18): only at
 * the yard-door end, the mid, front and rug rows reach on to about 100 / 70 / 56 px; the back row,
 * the far end and every closed wall keep Glitch's bounds.
 *
 * Run: node --test tests/yard-door-reach-1533.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import {
  YARD_DOOR_REACH,
  createHomeDecorState,
  furnitureBarriers,
  furniturePlatforms,
  furnitureSize,
  hasYardDoor,
  moveFurniture,
  normalizeHomeDecorState,
  placeFurniture,
  placementRoom,
  placementSpan,
  stackSurfaceAt,
  restLines,
} from '../public/js/home-decor.js?v=11e29278';
import { addFloor, createFloorsState, DOOR_CLASS } from '../public/js/home-floors.js?v=dd04e265';
import { roomPieces } from '../public/js/home-wallpaper.js?v=060cf920';
import { overYard } from '../public/js/home-campfire.js?v=a181dd48';

const GLITCH = join(homedir(), 'Documents/glitch-audit');
const read = (f) => (existsSync(join(GLITCH, f)) ? readFileSync(join(GLITCH, f), 'utf8') : null);

const SEED = { starterKit: true, wall: 'creamy_stripes', floor: 'woodpanel', ceiling: 'whitewood_ceiling' };
const ground = (extra = {}) => createHomeDecorState({ ...SEED, yardDoor: true, ...extra });
const half = (cls) => Math.ceil(furnitureSize(cls).w / 2);

/** Put one of `cls` in storage and place it at `at`. */
function put(state, cls, at) {
  state.storage[cls] = (state.storage[cls] || 0) + 1;
  const res = placeFurniture(state, {}, cls, at, { from: 'storage' });
  assert.ok(res.item, `${cls} placed`);
  return res.item;
}

describe('#1533 the source', () => {
  it('only the ground floor is left-open; the plats are 150 px in less their insets', () => {
    const homes = read('glitch-GameServerJS/locations/inc_homes.js');
    if (homes) {
      assert.match(homes, /if \(cfg\.layout == 'house-right'\) floors_cfg\[0\]\[0\] = 'left-open';/);
      assert.match(homes, /if \(segments\[0\] == 'left-open'\) floor_start = 56;/);
      assert.match(homes, /'start'\s+: \{'x': start_x-10, 'y': 0 - \(73 \+ cfg\.frame_height\)\}/);
      assert.match(homes, /'start'\s+: \{'x': start_x-42, 'y': 0 - \(43 \+ cfg\.frame_height\)\}/);
      assert.match(homes, /'start'\s+: \{'x': start_x-20, 'y': 0 - \(23 \+ cfg\.frame_height\)\}/);
    }
    const hod = read('glitch-client/com/tinyspeck/engine/control/HandOfDecorator.as');
    if (hod) assert.ok(hod.includes('var half_width_it_takes:int = (width_it_takes) ? Math.ceil(width_it_takes/2) : 0;'));
  });
});

describe('#1533 the yard-door end reaches the doorway', () => {
  it('closed walls keep Glitch\'s bounds (no yard door)', () => {
    const s = createHomeDecorState(SEED);
    assert.equal(hasYardDoor(s), false);
    assert.equal(placementSpan(s, 'furniture_stool', 'bookshelf').left, 150);
    assert.equal(placementSpan(s, 'furniture_stool', 'chair').left, 140);
    assert.equal(placementSpan(s, 'furniture_roomdeco', 'front').left, 130);
    assert.equal(placementSpan(s, 'furniture_rug', 'rug').left, 108);
  });

  it('the ground floor: mid, front and rug rows reach 100 / 70 / 56; the back row, wall and ceiling stay', () => {
    const s = ground();
    const plain = createHomeDecorState(SEED);
    assert.equal(hasYardDoor(s), true);
    assert.deepEqual({ ...YARD_DOOR_REACH }, { chair: 100, front: 70, rug: 56 });
    assert.equal(placementSpan(s, 'furniture_stool', 'chair').left, 100);
    assert.equal(placementSpan(s, 'furniture_roomdeco', 'front').left, 70);
    assert.equal(placementSpan(s, 'furniture_rug', 'rug').left, 56);
    assert.equal(placementSpan(s, 'furniture_stool', 'bookshelf').left, 150, 'the back row keeps its margin');
    assert.equal(placementSpan(s, 'furniture_painting', 'wall').left, 160);
    assert.equal(placementSpan(s, 'furniture_lamp', 'ceiling').left, 160);
    // The far (right) end is a closed wall: every row as before.
    for (const [cls, set] of [['furniture_stool', 'chair'], ['furniture_roomdeco', 'front'], ['furniture_rug', 'rug'], ['furniture_stool', 'bookshelf']]) {
      assert.equal(placementSpan(s, cls, set).right, placementSpan(plain, cls, set).right, `${set} right end`);
    }
    // The room's grid start (placementRoom) is unchanged.
    assert.deepEqual(placementRoom(s), placementRoom(plain));
  });

  it('a piece pushed left stops at the new edge (its middle half its width in)', () => {
    const s = ground();
    const stool = put(s, 'furniture_stool', { x: 0, plat: 'chair' });
    assert.equal(stool.x, 100 + half('furniture_stool'));
    const deco = put(s, 'furniture_largefrontfloordeco', { x: -50, plat: 'front' });
    assert.equal(deco.plat, 'front');
    assert.equal(deco.x, 70 + half('furniture_largefrontfloordeco'));
    const rug = put(s, 'furniture_rug', { x: 0 });
    assert.equal(rug.x, 56 + half('furniture_rug'));
    // The back row keeps Glitch's 150.
    const shelf = put(s, 'furniture_bookcase', { x: 0 });
    assert.equal(shelf.x, 150 + half('furniture_bookcase'));
    // Moving one along keeps the same edge.
    moveFurniture(s, stool.id, { x: 20, plat: 'chair' });
    assert.equal(stool.x, 100 + half('furniture_stool'));
  });

  it('upper floors, Towers and apartments keep their bounds even when the flag is set', () => {
    const g = ground();
    g.storage[DOOR_CLASS] = 1;
    const door = placeFurniture(g, {}, DOOR_CLASS, { x: 600 }).item;
    const fs = createFloorsState();
    fs.pending = { floor: 0, id: door.id };
    assert.equal(addFloor(fs, g).ok, true);
    assert.equal(hasYardDoor(fs.upper[0]), false, 'a new upper floor has closed walls');
    assert.equal(placementSpan(fs.upper[0], 'furniture_stool', 'chair').left, 140);
    const tower = createHomeDecorState({ ...SEED, layout: 'tower', yardDoor: true });
    assert.equal(hasYardDoor(tower), false);
    const apt = createHomeDecorState({ place: 'apartment', yardDoor: true });
    assert.equal(hasYardDoor(apt), false);
  });

  it('a piece by the doorway is kept through a save and a reload (and a visitor\'s copy)', () => {
    const s = ground();
    put(s, 'furniture_stool', { x: 0, plat: 'chair' });
    put(s, 'furniture_largefrontfloordeco', { x: 0, plat: 'front' });
    put(s, 'furniture_rug', { x: 0 });
    const saved = JSON.parse(JSON.stringify(s));
    assert.equal(saved.yardDoor, true, 'the flag is saved with the ground floor');
    const back = normalizeHomeDecorState(saved);
    assert.deepEqual(back.placed, s.placed);
    assert.equal(back.yardDoor, true);
  });

  it('an existing saved layout loads unchanged, with or without the yard door', () => {
    const before = createHomeDecorState(SEED);
    put(before, 'furniture_stool', { x: 0, plat: 'chair' });
    put(before, 'furniture_largefrontfloordeco', { x: 0, plat: 'front' });
    put(before, 'furniture_rug', { x: 0 });
    put(before, 'furniture_bookcase', { x: 0 });
    put(before, 'furniture_table', { x: 600 });
    put(before, 'furniture_painting', { x: 0, y: 400 });
    const saved = JSON.parse(JSON.stringify(before));
    assert.equal('yardDoor' in saved, false);
    assert.deepEqual(normalizeHomeDecorState(saved).placed, before.placed);
    const marked = normalizeHomeDecorState({ ...saved, yardDoor: true });
    assert.deepEqual(marked.placed, before.placed, 'the wider span moves nothing already placed');
  });

  it('a thing set on a piece by the doorway rests on it where it was let go', () => {
    const s = ground();
    const stool = put(s, 'furniture_stool', { x: 0, plat: 'chair' });
    const line = restLines(stool)[0];
    assert.ok(line, 'a stool has a top');
    const x = Math.round((line.left + line.right) / 2);
    const hit = stackSurfaceAt(s, x, line.top - 10);
    assert.equal(hit.on, stool.id);
    assert.equal(hit.x, x);
    // Over the bare floor there the floor's own clamp stays as before.
    const floor = stackSurfaceAt(s, 60, 620);
    assert.equal(floor.on, null);
    assert.equal(floor.x, stackSurfaceAt(createHomeDecorState(SEED), 60, 620).x);
  });
});

describe('#1533 the yard door stays clear', () => {
  const room = roomPieces(createHomeDecorState(SEED), { floorY: 620, leftOpen: true });

  it('no piece reaches the ramp, the post or the yard (the walk and a drop over the yard)', () => {
    assert.equal(room.floorStart, 56);
    const s = ground();
    const pieces = [
      put(s, 'furniture_stool', { x: 0, plat: 'chair' }),
      put(s, 'furniture_roomdeco', { x: 0, plat: 'front', upgradeId: '' }),
      put(s, 'furniture_largefrontfloordeco', { x: 0, plat: 'front' }),
      put(s, 'furniture_rug', { x: 0 }),
      put(s, 'furniture_chair', { x: 0, plat: 'chair' }),
    ];
    for (const row of pieces) {
      const left = row.x - furnitureSize(row.classTsid, row.upgradeId).w / 2;
      assert.ok(left >= room.floorStart, `${row.classTsid} left edge ${left} on the floor, past the ramp`);
      // A drop over the yard (x < 0 in room px) never lands on a piece: none is over the yard.
      assert.equal(overYard({ left: -500, right: -1, y: 680 }, left), false);
    }
    const x0 = 700;
    for (const line of furniturePlatforms(s, x0)) assert.ok(line.x1 >= x0 + room.floorStart, `${line.id} clear of the ramp`);
    for (const wall of furnitureBarriers(s, x0)) assert.ok(wall.x >= x0 + room.floorStart, `${wall.id} clear of the doorway`);
  });

  it('a Floor Hurdle by the doorway keeps its barriers on the room\'s floor', () => {
    const s = ground();
    s.storage.furniture_roomdeco = 1;
    s.styles = { furniture_roomdeco: [{ upgradeId: '402' }] };
    const res = placeFurniture(s, {}, 'furniture_roomdeco', { x: 0, plat: 'front' }, { from: 'storage', style: 0 });
    const row = res.item;
    if (row?.upgradeId !== '402') return; // the hurdle style is not in this build's catalog
    for (const wall of furnitureBarriers(s, 0)) assert.ok(wall.x >= room.floorStart, `${wall.id} at ${wall.x}`);
  });
});
