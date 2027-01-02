/**
 * #2226: Tool progress counter text ("X of Y complete" / "Making X of Y") lagged far behind the
 * progress bar on verb batches, transmogrifiers, and pack machines because craftUnitDurations()
 * loaded the base wait / sliding scale onto early units while makeProgressView() tracked linear time.
 * Distributing the exact GSJS total duration uniformly across all n units keeps exact total batch
 * time and puts the unit counter in 1:1 lockstep with the progress bar.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, describe, it } from 'node:test';
import { join } from 'node:path';
import {
  MACHINE_EXTRA_WAIT_MS,
  RECIPE_CATALOG,
  advanceCraftSession,
  craftDurationFor,
  craftUnitDurations,
  createCraftSession,
  makeProgressView,
  setRecipeCatalog,
} from '../public/js/making.js?v=fa88ae54';

const root = join(import.meta.dirname, '..');

before(() => {
  setRecipeCatalog(JSON.parse(readFileSync(join(root, 'public/assets/content/recipes.json'), 'utf8')));
});

function walkBatch(recipe, qty, learned = [], upgrades = []) {
  const durationMs = craftDurationFor(recipe, learned, upgrades);
  const durations = craftUnitDurations(recipe, qty, learned, upgrades);
  const total = durations ? durations.reduce((a, b) => a + b, 0) : durationMs * qty;
  let s = createCraftSession({ qty, durationMs, durations });
  const samples = [];
  let t = 0;
  while (s.status === 'running') {
    s = advanceCraftSession(s, 1000 / 60).session;
    t += 1000 / 60;
    samples.push({ t, completed: s.completed, batch: makeProgressView(s).batch });
  }
  return { durations, total, samples, final: s };
}

describe('#2226 uniform per-unit craft durations match progress bar 1:1', () => {
  it('preserves exact GSJS total batch time while distributing uniformly across verb batches, transmogrifiers, and machines', () => {
    // 1. Verb batch: Ore Grinder crush (n = 20, with & without Refined Speed II)
    const crush = RECIPE_CATALOG.crush_beryl;
    const crushBase = craftDurationFor(crush, ['refining_1']);
    const crushDurs = craftUnitDurations(crush, 20, ['refining_1']);
    assert.equal(crushDurs.length, 20);
    assert.equal(crushDurs.reduce((a, b) => a + b, 0), crushBase + 10 * 200 + 10 * 100);
    assert.ok(Math.max(...crushDurs) - Math.min(...crushDurs) <= 1);

    const crushFastBase = craftDurationFor(crush, ['refining_1'], ['refining_time_2']);
    const crushFast = craftUnitDurations(crush, 20, ['refining_1'], ['refining_time_2']);
    assert.equal(crushFast.reduce((a, b) => a + b, 0), crushFastBase + Math.round((10 * 200 + 10 * 100) * 0.6));
    assert.ok(Math.max(...crushFast) - Math.min(...crushFast) <= 1);

    // 2. Verb batch: Smelter (n = 10) and Spindle (n = 293)
    const smelt = craftUnitDurations(RECIPE_CATALOG.plain_metal, 10, ['smelting_1']);
    assert.equal(smelt.reduce((a, b) => a + b, 0), craftDurationFor(RECIPE_CATALOG.plain_metal, ['smelting_1']) + 6000 + 5 * 400);
    assert.ok(Math.max(...smelt) - Math.min(...smelt) <= 1);

    const spin = craftUnitDurations(RECIPE_CATALOG.spin_thread, 293, ['fiber_arts_1']);
    assert.equal(spin.reduce((a, b) => a + b, 0), craftDurationFor(RECIPE_CATALOG.spin_thread, ['fiber_arts_1']) + 10 * 200 + 283 * 100);
    assert.ok(Math.max(...spin) - Math.min(...spin) <= 1);

    // 3. Transmogrification: Fruit Changing Machine (n = 20, skilled & unskilled)
    // Sliding scale (making_get_transmogrification_time): 5*2000 + 5*1000 + 10*500 = 20000 ms (skilled), 40000 ms (unskilled)
    const fruit = RECIPE_CATALOG.change_plum;
    const fruitSkilled = craftUnitDurations(fruit, 20, ['fruitchanging_1']);
    assert.equal(fruitSkilled.reduce((a, b) => a + b, 0), 20000);
    assert.ok(Math.max(...fruitSkilled) - Math.min(...fruitSkilled) <= 1);

    const fruitUnskilled = craftUnitDurations(fruit, 20, []);
    assert.equal(fruitUnskilled.reduce((a, b) => a + b, 0), 40000);
    assert.ok(Math.max(...fruitUnskilled) - Math.min(...fruitUnskilled) <= 1);

    // 4. Pack machine: Woodworker board (n = 20)
    const board = RECIPE_CATALOG.board;
    const boardEach = craftDurationFor(board, ['woodworking_1']);
    const boardDurs = craftUnitDurations(board, 20, ['woodworking_1']);
    assert.equal(boardDurs.reduce((a, b) => a + b, 0), boardEach * 20 + MACHINE_EXTRA_WAIT_MS);
    assert.ok(Math.max(...boardDurs) - Math.min(...boardDurs) <= 1);
  });

  it('keeps completed/qty in 1:1 lockstep with the progress bar across all checkpoints for N=20', () => {
    const cases = [
      ['crush_beryl', ['refining_1']],
      ['plain_metal', ['smelting_1']],
      ['spin_thread', ['fiber_arts_1']],
      ['change_plum', ['fruitchanging_1']],
      ['board', ['woodworking_1']],
    ];
    for (const [key, learned] of cases) {
      const recipe = RECIPE_CATALOG[key];
      assert.ok(recipe, `recipe ${key}`);
      const { samples, total, final } = walkBatch(recipe, 20, learned);
      assert.equal(final.completed, 20);
      for (const pct of [0.1, 0.25, 0.5, 0.75, 0.9]) {
        const at = samples.find((s) => s.t >= pct * total);
        const expectedMin = Math.floor(pct * 20);
        assert.ok(
          Math.abs(at.completed - Math.floor(at.batch * 20)) <= 1 && at.completed >= expectedMin - 1,
          `${key} at ${pct * 100}%: bar=${Math.round(at.batch * 100)}%, completed=${at.completed}/20`,
        );
      }
    }
  });
});
