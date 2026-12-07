// Live chat 2026-12-04 (a player, Kobah Habitat): a fox leaving its preserve ran past the Ranger.
// npc_fox.js 574-578 sends a leaving fox to spawner.x -/+ 500, and our spawner sits 260 px inside the
// Ranger (preserveLayout), so in every preserve it ran 240 px out. Austin: end the run at the Ranger.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createFox, stepFox, foxDestination, preserveLayout } from '../public/js/foxes.js?v=1d2f3de6';

function runOut(lay, worldW) {
  const inside = lay.facing === 'left' ? 1 : -1;
  const bait = { id: 'b1', x: lay.rangerX + inside * 1000 };
  const world = { geo: { l: 0, r: worldW }, baits: [bait], markers: lay.markers, rangerX: lay.rangerX, spawnerX: lay.spawnerX };
  const fox = createFox({ x: lay.spawnerX, dir: inside > 0 ? 'right' : 'left' });
  let ate = false;
  let furthestOut = -Infinity; // how far past the Ranger, toward the entrance
  for (let i = 0; i < 4000 && !fox.gone; i += 1) {
    for (const ev of stepFox(fox, 50, world, () => 0.9)) if (ev.type === 'eat') { ate = true; world.baits = []; }
    furthestOut = Math.max(furthestOut, (lay.rangerX - fox.x) * inside);
  }
  return { ate, fox, furthestOut };
}

describe('a leaving fox stops at the Ranger', () => {
  it('Gyerean Park: eats the last bait, runs back and is gone at the Ranger, never past him', () => {
    const lay = preserveLayout({ worldW: 6000, entranceX: 178, markerCount: 6, seed: 0 });
    const { ate, fox, furthestOut } = runOut(lay, 6000);
    assert.ok(ate && fox.gone, 'it ate and left');
    assert.ok(furthestOut <= 0, `it ran ${furthestOut} px past the Ranger`);
    assert.equal(fox.x, lay.rangerX);
  });

  it('a preserve entered from the right does the same', () => {
    const lay = preserveLayout({ worldW: 6000, entranceX: 5585, markerCount: 6, seed: 3 });
    assert.equal(lay.facing, 'right');
    const { ate, fox, furthestOut } = runOut(lay, 6000);
    assert.ok(ate && fox.gone);
    assert.ok(furthestOut <= 0, `it ran ${furthestOut} px past the Ranger`);
    assert.equal(fox.x, lay.rangerX);
  });

  it('heads for the Ranger from anywhere inside; with no Ranger it keeps the source exit', () => {
    const lay = preserveLayout({ worldW: 6000, entranceX: 200, markerCount: 4 });
    const world = { geo: { l: 0, r: 6000 }, baits: [], markers: lay.markers, rangerX: lay.rangerX, spawnerX: lay.spawnerX };
    for (const x of [lay.rangerX + 40, lay.spawnerX, 3000, 5800]) {
      const fox = createFox({ x });
      fox.leaving = true;
      assert.deepEqual(foxDestination(fox, world), { destX: lay.rangerX, kind: 'exit' });
    }
    const fox = createFox({ x: 2000 });
    fox.leaving = true;
    assert.deepEqual(foxDestination(fox, { ...world, rangerX: null }), { destX: lay.spawnerX - 500, kind: 'exit' });
  });
});
