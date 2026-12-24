/**
 * #1235: Stickless animals roam across most of the street, as in Glitch.
 *
 * Original Glitch (glitch-GameServerJS/items/npc_piggy.js parent_startMoving 2623-2627): without
 * move_limits (no Magic Stick), an animal roams from geo.l + 200 to geo.r - 200 instead of staying
 * tethered to its release spot. With a Magic Stick, it keeps the stick's tether window (x +/- distance).
 *
 * Run: node --test tests/stickless-animal-roam-1235.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  YARD_EDGE,
  YARD_RANGE,
  YARD_ROAM_EDGE,
  YARD_WALL_DX,
  YARD_WALL_GAP,
  yardWanderAt,
  yardWindow,
} from '../public/js/yard-wander.js?v=d6e08f59';

const WORLD_W = 3000;
const STICK = { classTsid: 'magic_pig_stick', x: 1500, distance: 250 };

describe('#1235: stickless animals roam across most of the street', () => {
  it('stickless Piggy, Chicken and Butterfly on a home street roam from l + 200 to r - 200', () => {
    assert.equal(YARD_ROAM_EDGE, 200);
    for (const classId of ['npc_piggy', 'npc_chicken', 'npc_butterfly']) {
      const w = yardWindow({ id: 'a1', classId, homeX: 1400, stick: null, worldW: WORLD_W });
      assert.deepEqual(w, { left: 200, right: WORLD_W - 200 }, `${classId} spans [200, ${WORLD_W - 200}]`);
    }
  });

  it('a stickless animal actually visits far beyond its old 110 px tether across a round', () => {
    const a = { id: 'a1', classId: 'npc_piggy', homeX: 1400, stick: null, worldW: WORLD_W };
    let minX = Infinity;
    let maxX = -Infinity;
    for (let t = 0; t < 1_200_000; t += 1000) {
      const { x } = yardWanderAt(a, t);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
    assert.ok(maxX - minX > 1500, `expected wide street roam (>1500 px), got ${Math.round(maxX - minX)} px (${Math.round(minX)}..${Math.round(maxX)})`);
    assert.ok(minX >= 200 && maxX <= WORLD_W - 200, `stayed within [200, ${WORLD_W - 200}]`);
  });

  it('with a Magic Stick, the animal keeps its exact stick tether radius', () => {
    const w = yardWindow({ id: 'a1', classId: 'npc_piggy', homeX: 400, stick: STICK, worldW: WORLD_W });
    assert.deepEqual(w, { left: 1250, right: 1750 });
  });

  it('clamps cleanly on narrow streets and rooms without inverting', () => {
    for (const worldW of [500, 400, 300, 200, 120]) {
      const w = yardWindow({ id: 'a1', classId: 'npc_piggy', homeX: Math.round(worldW / 2), stick: null, worldW });
      assert.ok(w.left >= YARD_EDGE, `worldW ${worldW}: left ${w.left} >= ${YARD_EDGE}`);
      assert.ok(w.right <= worldW - YARD_EDGE, `worldW ${worldW}: right ${w.right} <= ${worldW - YARD_EDGE}`);
      assert.ok(w.right > w.left, `worldW ${worldW}: non-empty (${w.left}..${w.right})`);
    }
    // Unknown width (worldW <= 2 * YARD_EDGE): falls back to local homeX window rather than Infinity.
    const unknown = yardWindow({ id: 'a1', classId: 'npc_piggy', homeX: 500, stick: null, worldW: 0 });
    assert.equal(unknown.right - unknown.left, 2 * YARD_RANGE);
  });

  it('in a back yard (with house wall), stickless animals roam the yard and stay behind the wall', () => {
    const wall = 750 + YARD_WALL_DX;
    const w = yardWindow({ id: 'a1', classId: 'npc_piggy', homeX: 500, stick: null, worldW: 2000, wall });
    assert.equal(w.left, YARD_EDGE);
    assert.equal(w.right, wall - YARD_WALL_GAP);
  });
});
