/**
 * Nudgery II, Fine Touch, and arranging finely (Austin 2026-12-12: the simplified Nudgery plan).
 *
 * Free for everyone: undo and redo of the last 20 moves in Decorate and Cultivate, putting back
 * exactly what a move changed (position, flip, layer), and the position readout. With Nudgery II
 * (ours: js/nudgery.js; Glitch's GSJS checks a nudgery_2 it never defined): the placement grid, the
 * alignment guides, nudging and swapping, all inside today's placement rules.
 *
 * Run: node --test tests/nudgery2.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

import { getSkillCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=b36fc6a0';
import { canLearnSkill, createSkillState, grantSkill, studySecondsForSkill } from '../public/js/skills.js?v=ff78dc5e';
import { skillRemakeNote, skillTitle, unlocksAfter } from '../public/js/skill-tree.js?v=1797d6f3';
import { skillArtFor } from '../public/js/familiar.js?v=3e8b85a8';
import { FINE_TOUCH_LEARNED, FINE_TOUCH_RULING, NUDGERY_2, NUDGERY_2_SKILL, hasFineTouch, withNudgery } from '../public/js/nudgery.js?v=b7bb9b40';
import {
  ARRANGE_HISTORY_LIMIT,
  ARRANGE_TEXT,
  CULTIVATION_FIELDS,
  FURNITURE_FIELDS,
  GRID_SIZES,
  NUDGE_FAST,
  WALL_BASE_Y,
  alignGuide,
  applySnapshot,
  createArrangeHistory,
  cultivationGuide,
  cultivationReadout,
  cultivationUnder,
  diffSnapshots,
  furnitureReadout,
  furnitureSwapRefusal,
  gridFurnitureSpot,
  gridLines,
  gridStep,
  loadArrangePrefs,
  nextGridSize,
  normalizeArrangePrefs,
  nudgeDistance,
  nudgeFurniture,
  pieceBox,
  saveArrangePrefs,
  snapToGrid,
  snapshotRows,
  swapCultivations,
  swapFurniture,
  swapTargetAt,
  toggleGrid,
} from '../public/js/home-arrange.js?v=1d345c4b';
import { INTERIOR, createHomeDecorState, flipFurniture, moveFurniture, placeFurniture, placedItem, placementRoom, restackFurniture } from '../public/js/home-decor.js?v=a4df433b';
import { HALL_ARRANGE_TEXT, createHallArrange, hallDiff, hallSnapshot, nudgeHallTarget } from '../public/js/hall-arrange.js?v=a63299f7';
import { HALL_FIXTURE_GAP, hallFixtureHalf, hallFixtureSpots, hallRoomDecor, moveHallFixture } from '../public/js/group-hall-social.js?v=36deb20d';
import { createCultivationState, footprint, nearestFreeRx, nudgeCultivation, placementCheck } from '../public/js/home-cultivation.js?v=cbb07cc1';

const root = join(import.meta.dirname, '..');
await loadContentCatalogsFromDir(join(root, 'public/assets/content'));

/** A room with pieces set down at x (room px), from storage. */
function room(pieces) {
  const state = createHomeDecorState({});
  state.storage = Object.fromEntries(pieces.map(([cls]) => [cls, 5]));
  const rows = pieces.map(([cls, x, y]) => placeFurniture(state, {}, cls, { x, ...(y != null ? { y } : {}) }).item);
  return { state, rows };
}

/** A street yard whose items stand at rx. */
function yard(items) {
  const st = createCultivationState({});
  st.items = items.map(([protoClass, rx], i) => ({ id: i + 1, protoClass, endClass: protoClass, rx, placedAt: 0, wear: 0 }));
  st.nextId = items.length + 1;
  return st;
}

const BOTH = ['nudgery_1', 'nudgery_2'];

describe('Nudgery II, Fine Touch: the skill (ours)', () => {
  it('is in the catalog as Nudgery II: about 2 h (72,000 points), level 12, after Nudgery I, Growing, Mab', () => {
    const def = getSkillCatalog()[NUDGERY_2];
    assert.ok(def, 'nudgery_2 in the skill catalog');
    assert.equal(def.name, 'Nudgery');
    assert.equal(def.level, 2);
    assert.equal(def.pointCost, 72000);
    assert.equal(studySecondsForSkill(def), 7200, 'two hours at the base rate');
    assert.equal(def.requiresLevel, 12);
    assert.deepEqual(def.reqSkills, ['nudgery_1']);
    assert.equal(def.categoryId, getSkillCatalog().nudgery_1.categoryId);
    assert.deepEqual(Object.keys(def.giants), ['mab']);
    assert.equal(def.learned, 'You can see them now: the quiet lines that hold a room together.');
    assert.equal(def.learned, FINE_TOUCH_LEARNED);
    assert.equal(def.groddle, true, 'marked as Groddle’s own');
    assert.equal(skillTitle(def), 'Nudgery II');
    assert.equal(skillTitle(getSkillCatalog().nudgery_1), 'Nudgery I');
    assert.deepEqual(unlocksAfter('nudgery_1'), ['nudgery_2']);
    assert.ok(getSkillCatalog().nudgery_1.postSkills.includes('nudgery_2'));
  });

  it('keeps Glitch’s Nudgery I as it was (28,800 points, level 8, Soil Appreciation III and Eyeballery)', () => {
    const one = getSkillCatalog().nudgery_1;
    assert.equal(one.pointCost, 28800);
    assert.equal(one.requiresLevel, 8);
    assert.deepEqual(one.reqSkills, ['soil_appreciation_3', 'eyeballery_1']);
    assert.equal(one.groddle, undefined);
    const skills = JSON.parse(readFileSync(join(root, 'public/assets/content/skills.json'), 'utf8'));
    assert.equal(skills.nudgery_2, undefined, 'skills.json keeps Tiny Speck’s only');
  });

  it('needs Nudgery I and level 12 to learn', () => {
    const state = createSkillState({});
    assert.equal(canLearnSkill(state, NUDGERY_2, { level: 20 }).reason, 'req_skill');
    grantSkill(state, 'nudgery_1', true);
    assert.equal(canLearnSkill(state, NUDGERY_2, { level: 11 }).reason, 'level');
    assert.equal(canLearnSkill(state, NUDGERY_2, { level: 12 }).ok, true);
  });

  it('wears the Nudgery card art and says what it does in this remake', () => {
    assert.equal(skillArtFor(NUDGERY_2, ['art_skill_nudgery']), 'assets/imagination/cards/art_skill_nudgery.svg');
    const note = skillRemakeNote(NUDGERY_2);
    assert.equal(note.status, 'live');
    assert.match(note.note, /Groddle's own/);
    assert.match(note.note, /grid/);
  });

  it('withNudgery adds it once and keeps a row already there', () => {
    const cat = { nudgery_1: { classTsid: 'nudgery_1', postSkills: [] } };
    withNudgery(cat);
    withNudgery(cat);
    assert.deepEqual(cat.nudgery_1.postSkills, ['nudgery_2']);
    assert.equal(cat.nudgery_2.pointCost, NUDGERY_2_SKILL.pointCost);
    assert.equal(hasFineTouch(['nudgery_2']), true);
    assert.equal(hasFineTouch(['nudgery_1']), false);
  });

  it('is in the inventions register with Austin’s ruling', () => {
    const reg = JSON.parse(readFileSync(join(root, 'tools/inventions/inventions.json'), 'utf8'));
    const e = reg.entries.find((x) => x.id === 'nudgery-2-fine-touch');
    assert.ok(e, 'inventions entry');
    assert.equal(e.status, 'kept');
    assert.match(e.ruling, new RegExp(FINE_TOUCH_RULING));
  });
});

describe('undo and redo (free for everyone)', () => {
  const capture = (state) => ({ furniture: snapshotRows(state.placed, FURNITURE_FIELDS) });
  const entryOf = (state, before) => ({ scope: state, kind: 'furniture', parts: { furniture: diffSnapshots(before.furniture, capture(state).furniture) } });

  it('puts back exactly what a move changed, and redo puts the move back', () => {
    const { state, rows } = room([['furniture_chair', 300], ['furniture_armchair', 600]]);
    const [chair, arm] = rows;
    const untouched = JSON.stringify(arm);
    const was = JSON.stringify(chair);
    const before = capture(state);
    moveFurniture(state, chair.id, { x: 800, y: INTERIOR.floorY + 20 });
    const moved = JSON.stringify(chair);
    assert.notEqual(moved, was);
    const e = entryOf(state, before);
    assert.deepEqual(Object.keys(e.parts.furniture.before), [String(chair.id)], 'only the moved piece is kept');
    const h = createArrangeHistory();
    h.record(e);
    applySnapshot(state.placed, h.undo(state).parts.furniture.before, FURNITURE_FIELDS);
    assert.equal(JSON.stringify(chair), was, 'position and plat back as they were');
    assert.equal(JSON.stringify(arm), untouched);
    applySnapshot(state.placed, h.redo(state).parts.furniture.after, FURNITURE_FIELDS);
    assert.equal(JSON.stringify(chair), moved);
  });

  it('undoes a flip and a change of layer too', () => {
    const { state, rows } = room([['furniture_chair', 300], ['furniture_armchair', 320]]);
    const [chair] = rows;
    const was = { facingRight: chair.facingRight, z: chair.z };
    const before = capture(state);
    flipFurniture(state, chair.id);
    restackFurniture(state, chair.id, false);
    assert.notDeepEqual({ facingRight: chair.facingRight, z: chair.z }, was);
    applySnapshot(state.placed, entryOf(state, before).parts.furniture.before, FURNITURE_FIELDS);
    assert.deepEqual({ facingRight: chair.facingRight, z: chair.z }, was);
  });

  it('takes away a field the move added (a plat), and skips a piece picked up since', () => {
    const rows = [{ id: 1, x: 10 }, { id: 2, x: 20, plat: 'front' }];
    assert.equal(applySnapshot(rows, { 1: { x: 5 }, 2: { x: 7 }, 9: { x: 1 } }, ['x', 'plat']), 2);
    assert.deepEqual(rows, [{ id: 1, x: 5 }, { id: 2, x: 7 }]);
  });

  it('remembers the last 20 moves; a new move forgets what could be redone; another room’s moves never undo here', () => {
    const h = createArrangeHistory();
    const scope = {};
    for (let i = 0; i < 25; i += 1) h.record({ scope, kind: 'furniture', parts: { furniture: { before: { 1: { x: i } }, after: { 1: { x: i + 1 } } } } }, { now: i * 10_000 });
    assert.equal(ARRANGE_HISTORY_LIMIT, 20);
    assert.equal(h.size, 20);
    assert.equal(h.entries()[0].parts.furniture.before[1].x, 5, 'the oldest five are gone');
    h.undo(scope);
    assert.equal(h.redoSize, 1);
    h.record({ scope, kind: 'furniture', parts: { furniture: { before: { 1: { x: 0 } }, after: { 1: { x: 1 } } } } });
    assert.equal(h.redoSize, 0);
    assert.equal(h.canUndo({}), false, 'not from another room');
    assert.equal(h.undo({}), null);
  });

  it('a run of nudges of one piece is one undo, keeping the first before and the newest after', () => {
    const h = createArrangeHistory();
    const scope = {};
    const nudge = (x, now) => h.record({ scope, kind: 'furniture', key: 'nudge:f:1', parts: { furniture: { before: { 1: { x } }, after: { 1: { x: x + 1 } } } } }, { now });
    nudge(100, 1000);
    nudge(101, 1300);
    nudge(102, 1500);
    assert.equal(h.size, 1);
    assert.deepEqual(h.entries()[0].parts.furniture, { before: { 1: { x: 100 } }, after: { 1: { x: 103 } } });
    nudge(103, 9000);
    assert.equal(h.size, 2, 'a nudge after a pause is its own move');
  });

  it('a cultivation nudged is undone the same way (its rx)', () => {
    const st = yard([['proto_patch', 600]]);
    const before = snapshotRows(st.items, CULTIVATION_FIELDS);
    assert.equal(nudgeCultivation(st, 1, 680, BOTH).ok, true);
    const d = diffSnapshots(before, snapshotRows(st.items, CULTIVATION_FIELDS));
    applySnapshot(st.items, d.before, CULTIVATION_FIELDS);
    assert.equal(st.items[0].rx, 600);
  });
});

describe('the placement grid (Nudgery II)', () => {
  it('snaps to the nearest line from its origin; sizes are fine 10, medium 25, coarse 50', () => {
    assert.deepEqual(GRID_SIZES, { fine: 10, medium: 25, coarse: 50 });
    assert.equal(snapToGrid(37, 25, 150), 25);
    assert.equal(snapToGrid(163, 25, 150), 175);
    assert.equal(snapToGrid(162, 25, 150), 150);
    assert.equal(snapToGrid(-13, 10), -10);
    assert.equal(snapToGrid(42, 0), 42, 'no grid, no snap');
    assert.deepEqual(gridLines(150, 260, 50, 150), [150, 200, 250]);
  });

  it('moves a piece’s x from the room’s left wall, a wall piece’s height too, never a floor piece’s plat', () => {
    const state = createHomeDecorState({});
    const start = placementRoom(state).start;
    assert.deepEqual(gridFurnitureSpot(state, 'furniture_chair', { x: start + 61, y: 600, plat: 'chair' }, 25), { x: start + 50, y: 600, plat: 'chair' });
    const wall = gridFurnitureSpot(state, 'furniture_shelf', { x: start + 12, y: WALL_BASE_Y - 118 }, 25);
    assert.deepEqual(wall, { x: start + 10 - 10, y: WALL_BASE_Y - 125 });
  });

  it('Shift+G and the buttons: off to the size used last and back; the size goes round; kept on this device', () => {
    let p = normalizeArrangePrefs({});
    assert.deepEqual(p, { grid: 'off', lastGrid: 'medium', guides: true });
    p = toggleGrid(p);
    assert.equal(p.grid, 'medium');
    assert.equal(gridStep(p), 25);
    p = nextGridSize(p);
    assert.equal(p.grid, 'coarse');
    p = nextGridSize(p);
    assert.equal(p.grid, 'fine');
    p = toggleGrid(p);
    assert.equal(p.grid, 'off');
    assert.equal(toggleGrid(p).grid, 'fine', 'comes back at the last size');
    const store = new Map();
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    saveArrangePrefs(storage, { grid: 'coarse', guides: false });
    assert.deepEqual(loadArrangePrefs(storage), { grid: 'coarse', lastGrid: 'coarse', guides: false });
    assert.equal(loadArrangePrefs({ getItem: () => '{bad' }).grid, 'off');
  });
});

describe('alignment guides (Nudgery II)', () => {
  const box = (l, w, t, h) => ({ l, c: l + w / 2, r: l + w, t, b: t + h, m: t + h / 2 });

  it('lines an edge, centre or bottom up with another within 6 px, and draws the line', () => {
    const other = box(400, 100, 500, 100);
    const g = alignGuide(box(404, 60, 520, 80), [other]);
    assert.equal(g.dx, -4, 'left edges line up');
    assert.equal(g.lines[0].axis, 'x');
    assert.equal(g.lines[0].at, 400);
    assert.equal(g.lines[0].kind, 'left');
    const c = alignGuide(box(422, 60, 520, 80), [other]);
    assert.equal(c.dx, -2, 'centres (452 to 450)');
    assert.equal(c.lines[0].kind, 'centre');
    assert.deepEqual(alignGuide(box(415, 20, 520, 80), [other]).lines, [], 'nothing within 6 px');
    const y = alignGuide(box(700, 50, 303, 100), [box(900, 50, 300, 100)], { yFree: true });
    assert.equal(y.dy, -3, 'bottoms line up (a wall piece)');
    assert.equal(y.lines.find((l) => l.axis === 'y').kind, 'bottom');
    assert.equal(alignGuide(box(700, 50, 303, 100), [box(900, 50, 300, 100)]).lines.length, 0, 'a floor piece’s y is its plat’s');
  });

  it('a pieceBox is its art round its foot (a ceiling piece hangs from its y)', () => {
    const b = pieceBox({ x: 500, y: 600, slot: 'floor' }, { w: 100, h: 80 });
    assert.deepEqual(b, { l: 450, c: 500, r: 550, t: 520, b: 600, m: 560 });
    assert.equal(pieceBox({ x: 500, y: 207, slot: 'ceiling' }, { w: 40, h: 90 }).t, 207);
  });

  it('along a yard: centre on centre, or edges touching', () => {
    const others = [{ rx: 0, half: 100 }];
    assert.deepEqual(cultivationGuide(203, 100, others), { rx: 200, line: { at: 100, kind: 'edge' } });
    assert.deepEqual(cultivationGuide(-4, 50, others), { rx: 0, line: { at: 0, kind: 'centre' } });
    assert.equal(cultivationGuide(260, 100, others).line, null);
  });
});

describe('nudging (Nudgery II)', () => {
  it('1 px, with Shift a grid step (10 px with the grid off)', () => {
    assert.equal(nudgeDistance(false, { grid: 'coarse' }), 1);
    assert.equal(nudgeDistance(true, { grid: 'off' }), NUDGE_FAST);
    assert.equal(NUDGE_FAST, 10);
    assert.equal(nudgeDistance(true, { grid: 'coarse' }), 50);
  });

  it('moves a floor piece along its plat and a wall piece up and down, inside the room', () => {
    const { state, rows } = room([['furniture_chair', 400], ['furniture_shelf', 600, 400]]);
    const [chair, shelf] = rows;
    const plat = chair.plat;
    assert.equal(nudgeFurniture(state, chair.id, [1, 0], 1).ok, true);
    assert.equal(chair.x, 401);
    assert.equal(chair.plat, plat, 'stays on its plat');
    assert.equal(nudgeFurniture(state, chair.id, [0, -1], 1).reason, 'axis', 'a floor piece does not go up');
    const y = shelf.y;
    assert.equal(nudgeFurniture(state, shelf.id, [0, -1], 10).ok, true);
    assert.equal(shelf.y, y - 10);
    assert.equal(shelf.x, 600, 'its x kept');
  });

  it('refuses a nudge past the wall (it would not move): where things may go never changes', () => {
    const { state, rows } = room([['furniture_chair', 0]]);
    const [chair] = rows;
    const x = chair.x;
    const res = nudgeFurniture(state, chair.id, [-1, 0], 1);
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'edge');
    assert.equal(chair.x, x);
  });

  it('a cultivation nudged into another is refused with the usual words', () => {
    const st = yard([['proto_patch', 600], ['proto_patch', 830]]);
    const res = nudgeCultivation(st, 1, 601, BOTH);
    assert.equal(res.ok, true);
    const no = nudgeCultivation(st, 1, 800, BOTH);
    assert.equal(no.ok, false);
    assert.equal(no.msg, 'Too close to your Patch.');
  });
});

describe('swapping two pieces (Nudgery II)', () => {
  it('two floor pieces trade places, each on the other’s plat, and what rests on one goes with it', () => {
    const { state, rows } = room([['furniture_chair', 350], ['furniture_coffeetable', 700]]);
    const [chair, table] = rows;
    state.storage.furniture_tablelamp = 1;
    const lamp = placeFurniture(state, {}, 'furniture_tablelamp', { x: 700 }).item;
    assert.equal(lamp.on, table.id, 'the lamp is on the table');
    const was = { chair: { x: chair.x, plat: chair.plat }, table: { x: table.x, plat: table.plat } };
    const res = swapFurniture(state, chair.id, table.id);
    assert.equal(res.ok, true);
    assert.equal(chair.x, was.table.x);
    assert.equal(table.x, was.chair.x);
    assert.equal(lamp.on, table.id);
    assert.equal(lamp.x, table.x, 'the lamp went with the table');
    assert.equal(res.moves.length, 2);
  });

  it('only pieces of the same kind swap; a Door and a piece out in the yard never do', () => {
    const { state, rows } = room([['furniture_chair', 300], ['furniture_shelf', 600, 400]]);
    const [chair, shelf] = rows;
    const res = swapFurniture(state, chair.id, shelf.id);
    assert.equal(res.ok, false);
    assert.equal(res.msg, ARRANGE_TEXT.swapKind);
    assert.equal(furnitureSwapRefusal({ id: 99, classTsid: 'furniture_door', slot: 'floor' }, chair), ARRANGE_TEXT.swapDoor);
    assert.equal(furnitureSwapRefusal({ ...chair, id: 99, yard: true, classTsid: 'furniture_chair' }, chair), ARRANGE_TEXT.swapYard);
  });

  it('a drop over the middle of a piece of the same kind is a swap; over its edge, an ordinary move', () => {
    const carried = { id: 1, classTsid: 'furniture_chair', slot: 'floor', x: 300, y: 600 };
    const target = { id: 2, classTsid: 'furniture_armchair', slot: 'floor', x: 800, y: 600 };
    const boxes = [{ row: target, box: pieceBox(target, { w: 120, h: 90 }) }];
    assert.equal(swapTargetAt(carried, { x: 800, y: 560 }, boxes), target);
    assert.equal(swapTargetAt(carried, { x: 745, y: 560 }, boxes), null, 'the outer quarter moves as before');
    assert.equal(swapTargetAt({ ...carried, classTsid: 'furniture_shelf', slot: 'wall' }, { x: 800, y: 560 }, boxes), null);
  });

  it('two cultivations in a full yard: a move finds no room, a swap trades their places', () => {
    // Fill the street with Patches until no more fit anywhere.
    const st = yard([]);
    for (let i = 0; i < 80; i += 1) {
      const rx = nearestFreeRx(st, 'proto_patch', -750);
      if (rx == null) break;
      st.items.push({ id: st.nextId++, protoClass: i % 2 ? 'proto_metal_rock' : 'proto_patch', endClass: 'x', rx, placedAt: 0, wear: 0 });
    }
    assert.equal(nearestFreeRx(st, 'proto_patch', 0), null, 'the yard is full');
    const [a, b] = st.items.filter((r) => r.protoClass === 'proto_patch');
    assert.equal(nudgeCultivation(st, a.id, b.rx, BOTH).ok, false, 'moving it fails for lack of room');
    const was = [a.rx, b.rx];
    const res = swapCultivations(st, a.id, b.id, BOTH);
    assert.equal(res.ok, true);
    assert.deepEqual([a.rx, b.rx], [was[1], was[0]]);
    for (const row of [a, b]) assert.equal(placementCheck(st, row.protoClass, row.rx, row.id).ok, true);
  });

  it('a wider one that would not fit the other’s place is refused with the usual words, and nothing moves', () => {
    const st = yard([['proto_crop_garden_large', 1250], ['proto_patch', 700], ['proto_patch', 928]]);
    const [garden, patch] = st.items;
    for (const row of st.items) assert.equal(placementCheck(st, row.protoClass, row.rx, row.id).ok, true, 'all three stand');
    const res = swapCultivations(st, garden.id, patch.id, BOTH);
    assert.equal(res.ok, false);
    assert.equal(res.msg, 'Too close to your Patch.');
    assert.deepEqual([garden.rx, patch.rx], [1250, 700]);
  });

  it('needs Nudgery I and Nudgery II', () => {
    const st = yard([['proto_patch', 600], ['proto_patch', 1000]]);
    assert.equal(swapCultivations(st, 1, 2, ['nudgery_1']).msg, ARRANGE_TEXT.needsNudgery);
    assert.equal(swapCultivations(st, 1, 2, ['nudgery_2']).reason, 'skill');
    assert.deepEqual(st.items.map((r) => r.rx), [600, 1000]);
  });

  it('finds the cultivation under a point', () => {
    const st = yard([['proto_patch', -500], ['proto_metal_rock', 400]]);
    assert.equal(cultivationUnder(st, 380)?.id, 2);
    assert.equal(cultivationUnder(st, 380, 2), null);
    assert.equal(cultivationUnder(st, 100), null);
    assert.equal(footprint('proto_patch'), 114);
  });
});

describe('the position readout (free for everyone)', () => {
  it('says where a piece stands and how high it sits', () => {
    const { state, rows } = room([['furniture_chair', 300], ['furniture_shelf', 600, 400], ['furniture_coffeetable', 700]]);
    const [chair, shelf, table] = rows;
    const start = placementRoom(state).start;
    assert.match(furnitureReadout(state, chair).text, new RegExp(`^${chair.x - start} px along, on the floor`));
    const r = furnitureReadout(state, shelf);
    assert.equal(r.up, WALL_BASE_Y - shelf.y);
    assert.equal(r.text, `${shelf.x - start} px along, ${WALL_BASE_Y - shelf.y} px up the wall`);
    state.storage.furniture_tabledeco = 1;
    const deco = placeFurniture(state, {}, 'furniture_tabledeco', { x: 700 }).item;
    assert.equal(deco.on, table.id);
    assert.match(furnitureReadout(state, deco, table, 'Coffee Table').text, /px up, on the Coffee Table$/);
    assert.equal(cultivationReadout({ rx: -300 }, -750).text, '450 px along the yard, on the ground');
  });
});

describe('in a group hall’s Decorate (lane nudgery2 on hallfixtures)', () => {
  const fresh = () => hallRoomDecor({ placed: [] });
  /** decorEdit's shape: fn changes a copy, saved when ok. */
  function hall(decor, learned = BOTH) {
    const box = { decor, said: [] };
    box.arr = createHallArrange({
      edit: async (fn) => {
        const copy = JSON.parse(JSON.stringify(box.decor));
        const res = fn(copy);
        if (!res?.ok) {
          if (res?.msg) box.said.push(res.msg);
          return false;
        }
        box.decor = copy;
        return true;
      },
      decor: () => box.decor,
      scope: () => 'hall:692',
      learned: () => learned,
      say: (m) => box.said.push(m),
      delay: 0,
    });
    return box;
  }

  it('undoes and redoes a vault drag, through the fixtures’ own rule', async () => {
    const h = hall(fresh());
    const was = hallFixtureSpots(h.decor);
    await h.arr.tracked((s) => moveHallFixture(s, 'vault', was.vault + 200), ['fx:vault']);
    const moved = hallFixtureSpots(h.decor).vault;
    assert.notEqual(moved, was.vault);
    assert.equal(h.arr.state().undo, 1);
    assert.equal(await h.arr.undo(), true);
    assert.equal(hallFixtureSpots(h.decor).vault, was.vault);
    assert.equal(hallFixtureSpots(h.decor).cabinet, was.cabinet, 'the cabinet unmoved');
    assert.equal(await h.arr.redo(), true);
    assert.equal(hallFixtureSpots(h.decor).vault, moved);
  });

  it('nudges the vault along the back wall a pixel, or ten with Shift (left: the cabinet is 8 px off on its right), and one undo takes the run back', async () => {
    const h = hall(fresh());
    const was = hallFixtureSpots(h.decor).vault;
    h.arr.select('fx:vault');
    await h.arr.nudge([-1, 0]);
    await h.arr.nudge([-1, 0], true);
    assert.equal(hallFixtureSpots(h.decor).vault, was - 11);
    assert.equal(h.arr.state().undo, 1, 'one move');
    assert.equal(await h.arr.nudge([0, -1]), false, 'along the wall only');
    assert.equal(h.said.at(-1), HALL_ARRANGE_TEXT.fixtureAlong);
    await h.arr.undo();
    assert.equal(hallFixtureSpots(h.decor).vault, was);
  });

  it('refuses a fixture nudge into the other fixture or a door, and nothing moves', () => {
    const d = fresh();
    const { cabinet } = hallFixtureSpots(d);
    const reach = hallFixtureHalf('vault') + HALL_FIXTURE_GAP.keep + hallFixtureHalf('cabinet');
    moveHallFixture(d, 'vault', cabinet - reach);
    const at = { ...d.fixtures };
    const res = nudgeHallTarget(d, 'fx:vault', [1, 0], 1);
    assert.equal(res.ok, false);
    assert.equal(res.msg, HALL_ARRANGE_TEXT.fixtureClear);
    assert.deepEqual(d.fixtures, at);
    assert.equal(nudgeHallTarget(d, 'fx:vault', [-1, 0], 1).ok, true);
  });

  it('a piece nudged and undone in the hall like in a house; only its own move is kept', async () => {
    const decor = fresh();
    decor.storage = { furniture_chair: 1 };
    const chair = placeFurniture(decor, {}, 'furniture_chair', { x: 900 }).item;
    const h = hall(decor);
    h.arr.select(chair.id);
    await h.arr.nudge([-1, 0]);
    const row = () => h.decor.placed.find((p) => p.id === chair.id);
    assert.equal(row().x, chair.x - 1);
    const before = hallSnapshot(h.decor);
    const after = hallSnapshot({ ...h.decor, placed: h.decor.placed.map((p) => ({ ...p, x: p.x + 5 })) });
    assert.deepEqual(Object.keys(hallDiff(before, after, [999]).furniture || {}), [], 'another piece’s change is not this move’s');
    await h.arr.undo();
    assert.equal(row().x, chair.x);
  });

  it('without Nudgery II the arrows do nothing; undo is still there', async () => {
    const h = hall(fresh(), ['nudgery_1']);
    h.arr.select('fx:vault');
    assert.equal(h.arr.nudge([1, 0]), false);
    const was = hallFixtureSpots(h.decor).vault;
    await h.arr.tracked((s) => moveHallFixture(s, 'vault', was + 150), ['fx:vault']);
    await h.arr.undo();
    assert.equal(hallFixtureSpots(h.decor).vault, was);
  });

  it('an undo the room no longer allows is refused and kept to try again', async () => {
    const decor = fresh();
    decor.storage = { furniture_chair: 1 };
    const chair = placeFurniture(decor, {}, 'furniture_chair', { x: 900 }).item;
    const h = hall(decor);
    await h.arr.tracked((s) => ({ ok: true, ...(placedItem(s, chair.id).x = 950, {}) }), [chair.id]);
    h.decor.placed = [];
    assert.equal(await h.arr.undo(), false);
    assert.equal(h.said.at(-1), ARRANGE_TEXT.gone);
    assert.equal(h.arr.state().undo, 0, 'a piece picked up since: dropped from the list');
  });
});
