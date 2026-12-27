/**
 * #1904: a bed of twelve watered first, then picked, hoed and planted, ripens on that one watering.
 * A watering lasted 72 minutes and a potato takes 69, so a bed planted 3 minutes after Water all
 * dried just short. A watering lasts 84 now (Austin 2026-12-26), counted from when it is poured as
 * before; the growing times, the hour before a wet plot takes water again and Guano's 80% are as they were.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  GARDEN_HOUR_MS,
  GARDEN_SPEEDUP,
  GARDEN_WATER_MS,
  SEED_CATALOG,
  clearPlot,
  createGarden,
  harvestPlot,
  plotNeedsWater,
  plotWaterLeftMs,
  sowPlot,
  tickGarden,
  wetPlot,
} from '../public/js/garden.js?v=127d7055';
import { normalizeGardenSnapshot } from '../public/js/player-save.js?v=7462f3ef';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const MIN = 60_000;
const OLD_WATER_MS = 72 * MIN;
const T0 = 1_800_000_000_000;

/** Water all at T0, then pick, hoe and plant the twelve plots, the last `lastS` seconds later. */
function tendBed(seedId, lastS, mod) {
  const herb = SEED_CATALOG[seedId].gardenType === 'herb';
  const bed = createGarden({ cols: 4, rows: 3, gardenType: herb ? 'herb' : 'default', now: T0 });
  const keys = Object.keys(bed.plots);
  for (const k of keys) {
    sowPlot(bed.plots[k], herb ? 'herb_seed_purple_flower' : 'seed_spinach', T0 - 60 * MIN);
    bed.plots[k].state = 'crop';
    wetPlot(bed.plots[k], T0);
  }
  keys.forEach((k, i) => {
    const now = T0 + Math.round((lastS * 1000 * (i + 1)) / keys.length);
    const pc = { energy: 5000, energyMax: 5000, mood: 100, moodMax: 100 };
    const opts = { now, requireTool: false, learned: ['croppery_1', 'herbalism_1'], maxLuck: false, rng: () => 0.9 };
    assert.equal(harvestPlot(bed, k, {}, pc, opts).ok, true);
    assert.equal(clearPlot(bed, k, pc, opts).ok, true);
    sowPlot(bed.plots[k], seedId, now, mod);
    assert.equal(bed.plots[k].wetAt, T0, 'the watering still counts from when it was poured');
  });
  tickGarden(bed, T0 + 24 * 60 * MIN);
  return keys.filter((k) => bed.plots[k].state !== 'crop').length;
}

describe('one watering covers a bed tended after it (#1904)', () => {
  // 98 s: a quick bed; 251 s: the pace the report was measured at; 420 s: three beds in a round; 15 min: the most.
  for (const lastS of [98, 251, 420, 15 * 60]) {
    it(`every seed ripens when the last plot is planted ${lastS} s after Water all`, () => {
      for (const id of Object.keys(SEED_CATALOG)) for (const mod of [1, 0.9, 0.8]) assert.equal(tendBed(id, lastS, mod), 0, `${id} x${mod}`);
    });
  }

  it('a potato planted later than 15 minutes still dries first, and keeps its growth', () => {
    const bed = createGarden({ cols: 1, rows: 1, now: T0 });
    const plot = bed.plots['1-1'];
    wetPlot(plot, T0);
    sowPlot(plot, 'seed_potato', T0 + 16 * MIN);
    tickGarden(bed, T0 + 24 * 60 * MIN);
    assert.deepEqual([plot.state, plot.wet, plot.growthMs], ['shoots', false, 32 * MIN]);
  });

  it('a wet plot takes water again an hour of garden time (6 minutes) into its watering, as before', () => {
    const plot = createGarden({ cols: 1, rows: 1, now: T0 }).plots['1-1'];
    wetPlot(plot, T0);
    assert.equal(GARDEN_HOUR_MS, 6 * MIN);
    assert.equal(plotNeedsWater(plot, T0 + 6 * MIN), false);
    assert.equal(plotNeedsWater(plot, T0 + 6 * MIN + 1), true);
  });
});

describe('gardens in the ground when the update lands (#1904)', () => {
  const potato = (over) => normalizeGardenSnapshot({ cols: 1, rows: 1, gardenType: 'default', plots: { '1-1': {
    state: 'seeds', seed: 'seed_potato', wet: true, wetAt: T0, stageStartedAt: T0 + 4 * MIN, growthMs: 0, growModifier: 1, pace: GARDEN_SPEEDUP, wetPace: GARDEN_SPEEDUP, ...over } } });

  it('watered before the update: the watering runs to 84 minutes from the pour, and the crop ripens', () => {
    const bed = potato({});
    const plot = bed.plots['1-1'];
    tickGarden(bed, T0 + 40 * MIN); // the page loads again on the new game
    assert.equal(plotWaterLeftMs(plot, T0 + 40 * MIN), 44 * MIN);
    tickGarden(bed, T0 + 73 * MIN);
    assert.deepEqual([plot.state, plot.wet], ['crop', true]);
    tickGarden(bed, T0 + GARDEN_WATER_MS);
    assert.deepEqual([plot.state, plot.wet], ['crop', false]);
  });

  it('left closed over the update: the crop is ripe on the next look', () => {
    const bed = potato({});
    tickGarden(bed, T0 + 30 * 60 * MIN);
    assert.equal(bed.plots['1-1'].state, 'crop');
  });

  it('dried at 72 minutes under the old game: its growth is kept and the next watering finishes it', () => {
    const bed = potato({ state: 'shoots', wet: false, wetAt: null, wetPace: undefined, stageStartedAt: T0 + OLD_WATER_MS, growthMs: 32 * MIN });
    const plot = bed.plots['1-1'];
    assert.deepEqual(tickGarden(bed, T0 + 80 * MIN), []);
    wetPlot(plot, T0 + 80 * MIN);
    tickGarden(bed, T0 + 81 * MIN);
    assert.equal(plot.state, 'crop');
  });

  const skip = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;
  it('the site updated, a page still on 72 minutes: whatever that page offers on a neighbour\'s plot, the site takes', { skip }, () => {
    // Every seed, planted 0 to 80 minutes into a watering, looked at each half minute for 100: the old page's
    // rules are the same code with the old length (the site and the game tick alike, tests/gardens.test.js).
    const code = `require ${JSON.stringify(SITE_DIR)} . '/src/HomeTending.php'; use Groddle\\Minn\\HomeTending as H;
      $new = H::seeds(); $old = ['waterMs' => ${OLD_WATER_MS}] + $new; $t0 = ${T0}; $bad = []; $asked = ['water' => 0, 'harvest' => 0, 'guano' => 0];
      foreach ($new['seeds'] as $id => $s) for ($p = 0; $p <= 80; $p += 4) for ($m = $p; $m <= 100; $m += 0.5) {
        $plot = (object) ['state' => 'seeds', 'seed' => $id, 'wet' => true, 'wetAt' => $t0, 'stageStartedAt' => $t0 + $p * 60000, 'growthMs' => 0, 'growModifier' => 1, 'pace' => $new['pace'], 'wetPace' => $new['pace']];
        $now = $t0 + (int) ($m * 60000); $a = clone $plot; $b = clone $plot;
        H::tickPlot($a, $now, $old); H::tickPlot($b, $now, $new);
        foreach (array_keys($asked) as $act) {
          if (H::refuse($a, ['act' => $act, 'seed' => ''], $s['t'], $now, $old) !== null) continue;
          $asked[$act]++;
          if (H::refuse($b, ['act' => $act, 'seed' => ''], $s['t'], $now, $new) !== null) $bad[] = "$act $id planted $p, at $m";
        }
      }
      echo json_encode([$new['waterMs'], $new['rewaterMs'], $asked, array_slice($bad, 0, 5)]);`;
    const [water, rewater, asked, bad] = JSON.parse(execFileSync(PHP, ['-r', code], { encoding: 'utf8' }));
    assert.deepEqual([water, rewater], [GARDEN_WATER_MS, GARDEN_HOUR_MS]);
    assert.ok(asked.water > 0 && asked.harvest > 0 && asked.guano > 0, JSON.stringify(asked));
    assert.deepEqual(bad, []);
  });
});
