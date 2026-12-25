/**
 * Report #1632: "still walk over my chair. when i walk past it, i hop up on the sitting surface and then back
 * down onto the floor." A piece moved to the front row (#1415 Foreground, #1484: onto PLAT_DEPTH.front, 50 px
 * in front of its chair plat) kept its seat lines (js/furniture-plats-data.js), now 50 px lower too: an
 * armchair's seat came down from 44 to 61 px over the walk line to a few px over it, inside the step a walking
 * avatar climbs (avatar-step.js GROUND_SNAP 16, street-model.js resolveGroundY), so walking past it climbed the
 * seat and dropped off the far end.
 *
 * Glitch: an armchair, chair, sofa, stool or bench stood only on its placement_set plats behind the walk line
 * (items/furniture_armchair.js 22 "bookshelf,chair"), so its seat line was always well over the 15 px foot
 * circle that rolls a walker onto a one-way line (glitch-client AvatarPhysicsHandler.as solver 927-967, foot
 * circle centre 15 px over the feet 657): you got onto a seat with a jump or Sit, never by walking past it. A
 * front-row piece keeps that: its lines within a step of the walk line are left out of the room; lines higher
 * up (a table top, a sofa back) still stand as before, and Sit reads the seat itself (sit-lie.js seatLines).
 *
 * Run: node --test tests/foreground-seat-walk-1632.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  FOREGROUND_OPT_IN_CLASSES, FRONT_STEP_CLEAR, INTERIOR, createHomeDecorState, furniturePlatforms, furnitureSize,
  placeFurniture, standingSets, toggleForegroundFurniture,
} from '../public/js/home-decor.js?v=9ca52f04';
import { FURNITURE_PLATS } from '../public/js/furniture-plats-data.js?v=c15fdb7d';
import { NORMAL_BUFF, WALK_MAX, GROUND_SNAP, JUMP_SPEED, avatarGround, stepAvatar, steerBody } from '../public/js/avatar-step.js?v=91deacc2';
import { seatFor, seatVerbs } from '../public/js/sit-lie.js?v=0f1706e3';
import { bogAllPodBounds } from '../public/js/bog-apartment.js?v=0ed0ace6';

const FLOOR = INTERIOR.floorY;
const floorLine = { id: 'home-floor', x1: 0, y1: FLOOR, x2: 1500, y2: FLOOR, pc_perm: -1 };

/** One piece of `classTsid` (upgrade `up`) placed at x 500 on its chair-ish plat, then moved to the front row. */
function frontRow(classTsid, up = '', fg = true) {
  const st = createHomeDecorState({ storage: { [classTsid]: 1 } });
  const sets = standingSets(classTsid);
  const set = sets.includes('chair') ? 'chair' : sets[0];
  const placed = placeFurniture(st, {}, classTsid, { x: 500, ...(set ? { plat: set } : {}) });
  assert.equal(placed.ok, true, classTsid);
  const item = placed.item;
  if (up) item.upgradeId = up;
  if (fg && !toggleForegroundFurniture(st, item.id, true).ok) return null; // too tall for the front row
  return { st, item };
}

/** Walk the avatar from x0 to x1 along the floor of a room holding `st`; the highest the feet got while walking. */
function walkPast(st, x0 = 300, x1 = 700) {
  const lines = [floorLine, ...furniturePlatforms(st, 0)];
  const ground = (x, y, vy) => avatarGround(lines, x, y, vy, { fallback: FLOOR });
  const body = { x: x0, y: FLOOR, vx: WALK_MAX, vy: 0, onGround: true };
  let top = FLOOR;
  for (let i = 0; i < 400 && body.x < x1; i += 1) {
    steerBody(body, 1, NORMAL_BUFF);
    stepAvatar(body, { platforms: lines, worldW: 1500, ground });
    top = Math.min(top, body.y);
  }
  assert.ok(body.x >= x1, 'walked past');
  return FLOOR - top;
}

describe('#1632: walking past a front-row seat stays on the floor, as Glitch', () => {
  it("flask's armchair: walking past it on the front row never climbs its seat", () => {
    for (const up of ['', '47', '482', '506']) {
      const { st, item } = frontRow('furniture_armchair', up);
      assert.equal(item.plat, 'front');
      assert.equal(walkPast(st), 0, `armchair ${up || 'base'}`);
    }
  });

  it('every foreground-eligible seat, table and decor upgrade: no line within a step of the walk line', () => {
    const lifted = [];
    for (const cls of FOREGROUND_OPT_IN_CLASSES) {
      for (const up of ['', ...Object.keys(FURNITURE_PLATS[cls]?.upgrades || {})]) {
        const row = frontRow(cls, up);
        if (!row) continue;
        for (const l of furniturePlatforms(row.st, 0)) {
          if (Math.max(l.y1, l.y2) > FLOOR - FRONT_STEP_CLEAR) lifted.push(`${cls}:${up || 'base'}`);
        }
      }
    }
    assert.deepEqual([...new Set(lifted)], []);
    assert.ok(FRONT_STEP_CLEAR > GROUND_SNAP, 'the clearance is over the walking step');
  });

  it('in a Bog Apartment pod the front-row armchair seat is no step over the pod floor either', () => {
    for (const style of ['twin', 'stacked', 'grand', 'loft', 'den']) {
      for (const pod of bogAllPodBounds(style)) {
        const cx = Math.round((pod.left + pod.right) / 2);
        const st = createHomeDecorState({ place: 'apartment', bogLayout: style, storage: { furniture_armchair: 1 } });
        const arm = placeFurniture(st, {}, 'furniture_armchair', { x: cx, y: pod.floorY - 25 }).item;
        assert.equal(toggleForegroundFurniture(st, arm.id, true).ok, true);
        for (const l of furniturePlatforms(st, 0)) {
          assert.ok(Math.max(l.y1, l.y2) <= pod.floorY - FRONT_STEP_CLEAR, `${style}/${pod.podId}`);
        }
      }
    }
  });

  it('the same pieces behind the walk line keep every line (Glitch plats unchanged)', () => {
    const { st } = frontRow('furniture_armchair', '', false);
    assert.equal(furniturePlatforms(st, 0).length, FURNITURE_PLATS.furniture_armchair.base.length);
    assert.equal(walkPast(st), 0, 'behind the walk line a seat was never in reach of a step');
  });

  it('a front-row table top high enough to need a jump still holds a jumper', () => {
    // A front-row table's top stays a line when it is over the step: jump onto it and stand there.
    let found = null;
    for (const up of ['', ...Object.keys(FURNITURE_PLATS.furniture_table?.upgrades || {})]) {
      const { st, item } = frontRow('furniture_table', up);
      const lines = furniturePlatforms(st, 0);
      if (lines.length) {
        found = { st, item, lines };
        break;
      }
    }
    assert.ok(found, 'some front-row table keeps its top');
    const lines = [floorLine, ...found.lines];
    const top = found.lines.reduce((m, l) => Math.min(m, l.y1, l.y2), Infinity);
    const mid = (found.lines[0].x1 + found.lines[0].x2) / 2;
    const ground = (x, y, vy) => avatarGround(lines, x, y, vy, { fallback: FLOOR });
    const body = { x: mid, y: FLOOR, vx: 0, vy: JUMP_SPEED, onGround: false };
    for (let i = 0; i < 120; i += 1) stepAvatar(body, { platforms: lines, worldW: 1500, ground });
    assert.equal(body.onGround, true);
    assert.ok(body.y < FLOOR - FRONT_STEP_CLEAR && body.y >= top - 1, `stands on the table top (y ${body.y})`);
  });

  it('Sit still finds the front-row armchair seat', () => {
    const { item } = frontRow('furniture_armchair');
    const verb = seatVerbs('furniture_armchair')[0];
    assert.ok(verb, 'armchair has a seat verb');
    const seat = seatFor(item, verb.id, { fromX: item.x - 40, fromY: FLOOR });
    assert.ok(seat && Number.isFinite(seat.y), 'a seat');
    assert.ok(seat.y < item.y, 'on the chair, over its foot');
    assert.ok(furnitureSize('furniture_armchair').h > 0);
  });
});
