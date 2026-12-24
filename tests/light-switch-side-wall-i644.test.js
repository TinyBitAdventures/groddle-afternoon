import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canFlipPiece, createHomeDecorState, interiorWidth, moveFurniture, normalizeHomeDecorState, placeFurniture, snapPlacement, switchRoundCorner, switchSideWalls, syncSwitchSides,
} from '../public/js/home-decor.js?v=31af6a7f';
import { LIGHT_SWITCH_CLASS, SIDE_WALL_KEEP, setSwitchPlate, shownPlateOf, switchFacesRight, switchPlateOf } from '../public/js/home-light-switch.js?v=6d2f9747';
import { hallRoomDecor } from '../public/js/group-hall-social.js?v=d813a1e3';

const ground = (more = {}) => createHomeDecorState({ wallSegments: 7, yardDoor: true, ...more });
const hang = (s, x, y = 420) => placeFurniture(s, {}, LIGHT_SWITCH_CLASS, { x, y }).item;
/** Where the yard doorway's post ends and the front door's jamb starts, in room x. */
const POST = 95;
const doorFrom = (s) => interiorWidth(s) - 117;

test('past the corner a switch hangs on the side wall, between the corner and the doorway', () => {
  const s = ground();
  for (const x of [149, 130, 110, 100, 60, 0]) {
    const at = snapPlacement(s, LIGHT_SWITCH_CLASS, { x, y: 420 });
    assert.equal(at.side, 'left', String(x));
    assert.ok(at.x - 10 >= POST && at.x + 10 <= 150, String(at.x));
    assert.equal(at.y, 420);
  }
  const w = interiorWidth(s);
  for (const x of [w - 149, w - 120, w - 60, w]) {
    const at = snapPlacement(s, LIGHT_SWITCH_CLASS, { x, y: 420 });
    assert.equal(at.side, 'right');
    assert.ok(at.x - 10 >= w - 150 && at.x + 10 <= doorFrom(s), String(at.x));
  }
  assert.equal(snapPlacement(s, LIGHT_SWITCH_CLASS, { x: 152, y: 420 }).side, undefined);
  assert.equal(snapPlacement(s, 'furniture_walldeco', { x: 100, y: 420 }).side, undefined);
});

test('on a side wall it takes the slanted plate, leaning into that wall, and gets its own look back', () => {
  const s = ground();
  const item = hang(s, 400);
  setSwitchPlate(item, 'fen');
  assert.equal(shownPlateOf(item).id, 'fen');
  moveFurniture(s, item.id, { x: 120, y: 420 });
  assert.deepEqual([item.side, shownPlateOf(item).id, switchFacesRight(item), switchPlateOf(item).id], ['left', 'apartment', false, 'fen']);
  assert.equal(canFlipPiece(item), false);
  moveFurniture(s, item.id, { x: 5000, y: 420 });
  assert.deepEqual([item.side, switchFacesRight(item)], ['right', true]);
  moveFurniture(s, item.id, { x: 500, y: 420 });
  assert.deepEqual([item.side, shownPlateOf(item).id, switchFacesRight(item)], [undefined, 'fen', true]);
});

test('it keeps over the floor of the side wall and under the top of the wall', () => {
  const s = ground();
  const low = snapPlacement(s, LIGHT_SWITCH_CLASS, { x: 138, y: 900 });
  assert.ok(low.y <= 560, String(low.y));
  const out = snapPlacement(s, LIGHT_SWITCH_CLASS, { x: 107, y: 900 });
  assert.ok(out.y > low.y && out.y <= 598);
  assert.ok(snapPlacement(s, LIGHT_SWITCH_CLASS, { x: 110, y: 0 }).y - 56 >= 265);
});

test('upstairs and in a Tower the wall without a door is free to its end; a hall, an apartment and a steep wall have none', () => {
  const up = createHomeDecorState({ wallSegments: 7 });
  assert.deepEqual(switchSideWalls(up).map((w) => w.side), ['left', 'right']);
  assert.ok(switchSideWalls(up)[0].x1 < switchSideWalls(ground())[0].x1);
  const tower = createHomeDecorState({ layout: 'tower' });
  assert.deepEqual(switchSideWalls(tower).map((w) => w.side), ['right']);
  assert.equal(switchSideWalls(tower)[0].x1, 1045 + SIDE_WALL_KEEP);
  // The way out stands on that wall of its ground floor, 30 px past the corner.
  assert.ok(snapPlacement(tower, LIGHT_SWITCH_CLASS, { x: 9999, y: 480 }).x + 11 <= 1045 + 31);
  assert.deepEqual(switchSideWalls(createHomeDecorState({ place: 'apartment', look: 1 })), []);
  assert.deepEqual(switchSideWalls(normalizeHomeDecorState(hallRoomDecor({}))), []);
});

test('the save keeps it, a side made up by hand is put right, and one from before stays where it was', () => {
  const s = ground();
  const item = hang(s, 120);
  item.wires = [7];
  const loaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(s))).placed[0];
  assert.deepEqual([loaded.x, loaded.y, loaded.side, loaded.wires], [item.x, item.y, 'left', [7]]);
  assert.deepEqual(normalizeHomeDecorState(JSON.parse(JSON.stringify(loaded ? { ...s, placed: [loaded] } : s))).placed[0], loaded);
  const fake = JSON.parse(JSON.stringify(s));
  Object.assign(fake.placed[0], { x: 500, side: 'right' });
  assert.equal(normalizeHomeDecorState(fake).placed[0].side, undefined);
  const old = JSON.parse(JSON.stringify(s));
  Object.assign(old.placed[0], { x: 174, y: 598 });
  delete old.placed[0].side;
  const was = normalizeHomeDecorState(old).placed[0];
  assert.deepEqual([was.x, was.y, was.side], [174, 598, undefined]);
  // An undo puts x and y back; its side follows.
  item.x = 500;
  syncSwitchSides(s);
  assert.equal(item.side, undefined);
});

test('the arrow keys take it round the corner and back', () => {
  const s = ground();
  const item = hang(s, 0);
  moveFurniture(s, item.id, { x: 170, y: 420 });
  assert.equal(item.side, undefined);
  const x = switchRoundCorner(s, item, -1);
  assert.equal(switchRoundCorner(s, item, 1), null);
  moveFurniture(s, item.id, { x, y: 420 });
  assert.deepEqual([item.x, item.side], [138, 'left']);
  assert.equal(switchRoundCorner(s, item, -1), null);
  moveFurniture(s, item.id, { x: switchRoundCorner(s, item, 1), y: 420 });
  assert.deepEqual([item.x, item.side], [174, undefined]);
});
