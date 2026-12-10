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
 * Run: node --test tests/treehouse-gutter-1163.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { TREEHOUSE, setTreehouseGround, treehouseFloorLines, treehouseYardWalls } from '../public/js/treehouse.js?v=864320a4';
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

  it('the trunk wall runs from the deck line to the scene foot; the deck and the yard floor still walk', () => {
    const scene = treehouseScene();
    const trunk = scene.barriers.find((w) => w.id === 'treehouse-yard-trunk');
    assert.equal(trunk.x, Y.right);
    assert.equal(trunk.y, DECK, 'from the deck line');
    assert.equal(trunk.y + trunk.h, Y.bottom, 'to the scene foot');
    const right = walk(scene, { start: { x: 200, y: DECK }, dir: 1 });
    assert.ok(right.x > Y.right + 100 && right.y === DECK, `the deck walks right over the trunk (${right.x},${right.y})`);
    const left = walk(scene, { start: { x: 700, y: DECK }, dir: -1 });
    assert.ok(left.x < Y.right - 100 && left.y === DECK, `and back left (${left.x},${left.y})`);
    const yard = walk(scene, { start: { x: 100, y: Y.floorY }, dir: 1 });
    assert.ok(yard.x < Y.right && yard.x > Y.right - 5 && yard.y === Y.floorY, `the yard floor walks up to the trunk (${yard.x},${yard.y})`);
  });
});
