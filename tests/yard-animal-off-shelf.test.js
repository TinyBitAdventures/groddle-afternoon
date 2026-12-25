/**
 * A Piggy let out on a high shelf walked on in the air at the shelf's height (live chat 2026-12-21;
 * v0.118.0, #1321's reach cap): with no line within 120 px it kept its own y for good.
 *
 * Run: node --test tests/yard-animal-off-shelf.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { animalFloorY } from '../public/js/walk-surface.js?v=a5f17b4c';
import { followYardPath } from '../public/js/yard-wander.js?v=7e6c0a82';

const FLOOR = 600;
const line = (id, x1, x2, y) => ({ id, x1, x2, y1: y, y2: y, pc_perm: -1, item_perm: -1 });
const floor = line('floor', 0, 3000, FLOOR);

/** Four minutes of the yard walk from `y`: how often it stood where, by x on or off the shelf. */
function walk(platforms, classId, y) {
  const animal = { id: 'a1', classId, homeX: 1000, worldLeft: 0, worldW: 3000, wall: null };
  const spr = { x: 1000, y, baseScale: 1, scale: { x: 1 } };
  const drive = { holdUntil: 0 };
  const seen = { on: new Set(), off: new Set() };
  for (let i = 0; i < 60 * 240; i++) {
    followYardPath(spr, drive, { animal, nowMs: 1.8e12 + i * 16.67, dtMs: 16.67, groundAt: (x, fy) => animalFloorY(platforms, x, fy) ?? fy });
    seen[spr.x >= 950 && spr.x <= 1050 ? 'on' : 'off'].add(spr.y);
  }
  return seen;
}

describe('a walking yard animal always has a floor under it', () => {
  for (const classId of ['npc_piggy', 'npc_chicken']) {
    it(`${classId}: off a high shelf it comes down to the floor`, () => {
      const seen = walk([floor, line('shelf', 950, 1050, 300)], classId, 300);
      assert.deepEqual([...seen.off], [FLOOR]);
    });
    it(`${classId}: its shelf taken away under it, it comes down too`, () => {
      const seen = walk([floor], classId, 300);
      assert.deepEqual([...new Set([...seen.on, ...seen.off])], [FLOOR]);
    });
  }

  it('it lands on the first thing under it, takes a step up, and is never lifted a story (#1321)', () => {
    const lines = [line('floor', 0, 1000, FLOOR), line('table', 0, 200, 450), line('deck', 400, 900, 260), line('step', 1001, 1200, 540)];
    assert.equal(animalFloorY(lines, 100, 200), 450);
    assert.equal(animalFloorY(lines, 1100, FLOOR), 540);
    assert.equal(animalFloorY(lines, 500, FLOOR), FLOOR);
    assert.equal(animalFloorY([lines[2]], 500, FLOOR), null, 'only a deck far over it: no floor to give');
  });

  it("the owner's page, a visitor's and the walk to food use the one rule", () => {
    for (const f of ['animal-husbandry', 'yard-verbs-mp', 'animal-mood']) {
      const src = readFileSync(join(import.meta.dirname, `../public/js/features/${f}-feature.js`), 'utf8');
      assert.match(src, /animalFloorY\(engine\.platforms, /, f);
      assert.doesNotMatch(src, /ANIMAL_SURFACE_REACH_PX/, f);
    }
  });
});
