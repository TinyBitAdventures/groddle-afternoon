/**
 * #1163 (and #1162): the treehouse yard's gutter. The yard (our own layout, js/treehouse.js TREEHOUSE.yard)
 * has its floor at y 960 ending at the room's trunk (x 390); under the room the scene goes on down to its foot
 * (1260) with no floor. The trunk's wall ran only from 60 px under the deck (680) to the yard floor, so a
 * Jumper III triple jump holding right slid up the trunk, cleared the gap under the deck and fell into that
 * floorless pocket (feet held at the scene foot), and things dropped there were saved under the room.
 *
 * - Max-skill chains (Jumper III, triple jumps x1.0 .. x1.8, a key held left, right or none) from all along the
 *   yard floor near the room and all along the deck never end under every floor line.
 * - The trunk's wall runs from the deck line down to the scene's foot; the deck still walks over it both ways
 *   and the yard floor still walks up to it.
 * - The deck holds from below (Austin 2026-12-10: "Solid from below"): a jump from the yard under it stops at
 *   its underside (it came up through the one-way deck into the room at x1.42 and up); the way in is the
 *   landing and its round door. The deck walks and jumps in the room as before.
 * Run: node --test tests/treehouse-gutter-1163.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { TREEHOUSE, setTreehouseGround, treehouseFloorLines, treehouseYardWalls } from '../public/js/treehouse.js?v=bbb49ca0';
import { strandedRuns, sweepJumps, walk } from './jump-sweep.js';

const DECK = 620;
const Y = TREEHOUSE.yard;

function treehouseScene() {
  setTreehouseGround(false);
  return {
    platforms: treehouseFloorLines(DECK),
    barriers: treehouseYardWalls(DECK),
    // A home's street bounds start at 0 (screen is world); the yard reaches left of it (game.js sceneWorldLeft).
    bounds: { l: 0, t: 0, r: TREEHOUSE.width, b: Y.bottom },
    worldL: Y.left,
  };
}

const range = (a, b, step) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);

describe('#1163 the treehouse yard has no gutter', () => {
  it('max-skill triple jumps from the yard floor and the deck never end under every floor', () => {
    const scene = treehouseScene();
    const starts = [
      ...range(-500, Y.right - 10, 40).map((x) => ({ x, y: Y.floorY })),
      ...range(20, TREEHOUSE.width - 20, 80).map((x) => ({ x, y: DECK })),
    ];
    const runs = sweepJumps(scene, { starts });
    assert.ok(runs.length > 3000, `${runs.length} runs`);
    const stranded = strandedRuns(scene, runs);
    assert.deepEqual(
      stranded.slice(0, 5).map((r) => `from ${r.start.x},${r.start.y} key ${r.dir} x${r.mult}: ended ${r.end.x},${r.end.y}`),
      [],
      `${stranded.length} of ${runs.length} runs ended in the gutter under the room`,
    );
  });

  it('the deck holds from below (Austin: "Solid from below"): no max-skill jump from the yard comes up through it', () => {
    const scene = treehouseScene();
    const starts = range(-500, Y.right - 10, 20).map((x) => ({ x, y: Y.floorY }));
    const runs = sweepJumps(scene, { starts });
    const deckIds = ['treehouse-door-porch', 'treehouse-door-ramp', 'home-floor'];
    const through = runs.filter((r) => r.upThrough.some((id) => deckIds.includes(id)));
    assert.deepEqual(
      through.slice(0, 5).map((r) => `from ${r.start.x} key ${r.dir} x${r.mult}: ended ${r.end.x},${r.end.y}`),
      [],
      `${through.length} of ${runs.length} yard runs came up through the deck into the room`,
    );
    // The way in stays the landing and its round door: off the landing onto the deck, and the deck back out.
    for (const id of deckIds) {
      const seg = scene.platforms.find((p) => p.id === id);
      assert.ok(seg && seg.pcPerm === null && seg.pc_perm === null, `${id}: solid both ways, as a house's attic floor`);
    }
    const doorY = DECK + TREEHOUSE.back.doorDip;
    const inward = walk(scene, { start: { x: -60, y: doorY }, dir: 1 });
    assert.ok(inward.x > 300 && inward.y === DECK, `the landing walks in through the round door (${inward.x},${inward.y})`);
    const out = walk(scene, { start: { x: 300, y: DECK }, dir: -1, frames: 120 });
    assert.ok(out.x < 0, `and the deck walks back out onto the landing (${out.x},${out.y})`);
    // In the room a jump on the deck lands back on the deck.
    for (const mult of [1, 1.8]) {
      const [r] = sweepJumps(scene, { starts: [{ x: 700, y: DECK }], dirs: [0], mults: [mult] });
      assert.equal(r.end.y, DECK, `a x${mult} jump in the room lands on the deck`);
    }
  });

  it("the trunk wall runs from the store's plank (I883) to the scene foot; the deck and the yard floor still walk", () => {
    const scene = treehouseScene();
    const trunk = scene.barriers.find((w) => w.id === 'treehouse-yard-trunk');
    assert.equal(trunk.x, Y.right);
    assert.equal(trunk.y, 823, 'from the store under the deck');
    assert.equal(trunk.y + trunk.h, Y.bottom, 'to the scene foot');
    const doorY = DECK + TREEHOUSE.back.doorDip;
    const right = walk(scene, { start: { x: 80, y: doorY }, dir: 1 });
    assert.ok(right.x > Y.right + 100 && right.y === DECK, `the doorway porch walks right up onto the deck and over the trunk (${right.x},${right.y})`);
    const left = walk(scene, { start: { x: 700, y: DECK }, dir: -1 });
    assert.ok(left.x < TREEHOUSE.back.porchEnd && left.y === doorY, `and back left down onto the doorway porch (${left.x},${left.y})`);
    const yard = walk(scene, { start: { x: 100, y: Y.floorY }, dir: 1 });
    assert.ok(yard.x < Y.right && yard.x > Y.right - 5 && yard.y === Y.floorY, `the yard floor walks up to the trunk (${yard.x},${yard.y})`);
  });

  it('a Ground treehouse walks smoothly both ways across the doorway dip and ramp', () => {
    setTreehouseGround(true);
    try {
      const groundScene = {
        platforms: treehouseFloorLines(DECK, true),
        barriers: treehouseYardWalls(DECK, true),
        bounds: { l: 0, t: 0, r: TREEHOUSE.width, b: Y.bottom },
        worldL: Y.left,
      };
      const intoRoom = walk(groundScene, { start: { x: -120, y: DECK }, dir: 1, frames: 150 });
      assert.ok(intoRoom.x > TREEHOUSE.back.rampEnd && intoRoom.y === DECK, `walks from ground yard through doorway dip into room (${intoRoom.x},${intoRoom.y})`);
      const outToYard = walk(groundScene, { start: { x: 420, y: DECK }, dir: -1, frames: 150 });
      assert.ok(outToYard.x < TREEHOUSE.back.groundRampStart && outToYard.y === DECK, `walks from room down through doorway dip out into yard (${outToYard.x},${outToYard.y})`);
    } finally {
      setTreehouseGround(false);
    }
  });
});
