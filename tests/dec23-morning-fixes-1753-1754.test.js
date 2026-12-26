/**
 * Dec 23 morning Neon bug fixes:
 * - #1753: Community machine room online refuel updates row.copies via setToolRemaining()
 *   so toolRunsLeft() never stays capped at the pre-refuel fuel (e.g. 17 after refilling to 167).
 * - #1754: LedgerMath::holdings() and clamping count placed Animal Husbandry sticks, collectors,
 *   and feeders across world.streets[*].features['animal-husbandry'] (including nested tower),
 *   so picking them up from a yard/house is a zero-budget move and never gets clamped as
 *   "not accounted for".
 *
 * Run: node --test tests/dec23-morning-fixes-1753-1754.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { machineTank, tankFuel } from '../public/js/machine-rooms.js?v=d90343e6';
import { makeFuelView } from '../public/js/home-machines.js?v=f6939a32';
import { RECIPE_CATALOG, toolRunsLeft } from '../public/js/making.js?v=a1bd2472';
import { setToolRemaining } from '../public/js/tools.js?v=db30273a';

const root = join(import.meta.dirname, '..');
const skipSite = skipWithoutSite || !HAS_PHP;
const boardRecipe = JSON.parse(readFileSync(join(root, 'public/assets/content/recipes.json'), 'utf8')).board;

function php(op, args) {
  const code = `
    foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
    use Groddle\\Minn\\{Economy, LedgerMath};
    $in = json_decode(stream_get_contents(STDIN), true);
    $a = $in['args'];
    echo json_encode(match ($in['op']) {
      'holdings' => LedgerMath::holdings($a[0], Economy::shared()),
      'husbandryPlaced' => LedgerMath::husbandryPlaced($a[0], Economy::shared()),
      'check' => LedgerMath::check($a[0], $a[1], [], $a[2], (float) $a[3], 50000.0, Economy::shared(), null, fn (): int => 0, 1798016000),
      'remove' => LedgerMath::remove($a[0], $a[1]),
    });`;
  const out = execFileSync(PHP, ['-r', code], { input: JSON.stringify({ op, args }) });
  return JSON.parse(String(out), (k, v) => (Array.isArray(v) && !v.length && ['items', 'made', 'runs', 'capped', 'detail', 'held', 'spent'].includes(k) ? {} : v));
}

describe('#1753: community machine refuel keeps toolRunsLeft() in sync with fuel', () => {
  it('after reading a tank at 17 fuel, setToolRemaining(167) lets toolRunsLeft() reach the full recipe batch cap', () => {
    const board = RECIPE_CATALOG.board || boardRecipe;
    assert.ok(board, 'board recipe should exist');
    const tank = machineTank({ condition: { woodworker: { remaining: 17 } } }, 'woodworker');
    const inv = { plank: 525 };
    const opts = {
      toolState: tank,
      stationTool: 'woodworker',
      learned: ['woodworking_1'],
      upgrades: ['recipe_task_limit_machines_1', 'recipe_task_limit_machines_2'],
    };

    // Opening the Make panel before refuel initializes row.copies = [17] and caps at 17.
    assert.equal(toolRunsLeft(inv, board, opts, 60), 17);
    assert.equal(makeFuelView({ classTsid: 'woodworker', perUnit: board.toolWear, qty: 1, toolState: tank }).max(60), 17);

    // Online refuel adds 3 Fuel Cells -> 167 fuel.
    setToolRemaining(tank, 'woodworker', 167);
    assert.equal(tankFuel(tank, 'woodworker'), 167);
    assert.equal(toolRunsLeft(inv, board, opts, 60), 60);
    assert.equal(makeFuelView({ classTsid: 'woodworker', perUnit: board.toolWear, qty: 1, toolState: tank }).max(60), 60);
  });

  it('machine-rooms-feature.js and machine-art-feature.js never bypass setToolRemaining()', () => {
    const mr = readFileSync(join(root, 'public/js/features/machine-rooms-feature.js'), 'utf8');
    const ma = readFileSync(join(root, 'public/js/features/machine-art-feature.js'), 'utf8');
    assert.doesNotMatch(mr, /\brow\.remaining\s*=/);
    assert.doesNotMatch(ma, /\brow\.remaining\s*=/);
    assert.match(mr, /setToolRemaining\(m\.tank,\s*m\.def\.classTsid,\s*rm\.fuel\)/);
    assert.match(ma, /setToolRemaining\(engine\.toolState,\s*machine,/);
  });
});

describe('#1754: LedgerMath accounts for placed Animal Husbandry sticks, collectors, and feeders', { skip: skipSite }, () => {
  const makeEntries = ({ inv = {}, streets = {} } = {}) => ({
    playerState: JSON.stringify({
      version: 1,
      inventory: inv,
      player: { currants: 1000, xp: 0, level: 1 },
      systems: { features: {} },
      world: { streets },
    }),
  });

  it('counts sticks and machines in yards, houses, apartments, and nested tower slots', () => {
    const entries = makeEntries({
      inv: { butterfly_milker: 1 },
      streets: {
        RH_HOME_EXT: {
          features: {
            'animal-husbandry': {
              sticks: [{ classTsid: 'magic_pig_stick', x: 1155, distance: 300 }],
              machines: [
                { classTsid: 'meat_collector', x: 2599, inside: 0 },
                { classTsid: 'butterfly_milker', x: 1978, inside: 19 },
                { classTsid: 'piggy_feeder', x: 2349, inside: 76 },
              ],
            },
          },
        },
        RH_HOME_INT: {
          features: {
            'animal-husbandry': {
              sticks: [{ classTsid: 'magic_chicken_stick', x: 400 }],
              machines: [{ classTsid: 'meat_collector', x: 500 }],
              tower: {
                sticks: [{ classTsid: 'magic_butterfly_stick', x: 300 }],
                machines: [{ classTsid: 'piggy_feeder', x: 350 }],
              },
            },
          },
        },
      },
    });
    const placed = php('husbandryPlaced', [entries]);
    assert.deepEqual(placed, {
      butterfly_milker: 1,
      magic_butterfly_stick: 1,
      magic_chicken_stick: 1,
      magic_pig_stick: 1,
      meat_collector: 2,
      piggy_feeder: 2,
    });
    const held = php('holdings', [entries]);
    assert.equal(held.items.butterfly_milker, 2); // 1 in pack + 1 placed
    assert.equal(held.items.meat_collector, 2);
    assert.equal(held.items.magic_pig_stick, 1);
    assert.equal(held.items.piggy_feeder, 2);
  });

  it('picking up a placed meat_collector and butterfly_milker costs 0 budget and is never clamped', () => {
    const before = makeEntries({
      inv: {},
      streets: {
        RH_HOME_EXT: {
          features: {
            'animal-husbandry': {
              sticks: [{ classTsid: 'magic_pig_stick', x: 1155 }],
              machines: [
                { classTsid: 'meat_collector', x: 2599 },
                { classTsid: 'butterfly_milker', x: 1978 },
              ],
            },
          },
        },
      },
    });
    const after = makeEntries({
      inv: { magic_pig_stick: 1, meat_collector: 1, butterfly_milker: 1 },
      streets: {
        RH_HOME_EXT: {
          features: {
            'animal-husbandry': { sticks: [], machines: [] },
          },
        },
      },
    });
    const ledger = php('holdings', [before]);
    const res = php('check', [ledger, {}, after, 0]);
    assert.deepEqual(res.reconciled.clamped.items, {});
    assert.equal(res.reconciled.budget, 0);
  });

  it('clamps forged placed collectors when budget is 0 so players cannot spawn devices via world.streets', () => {
    const emptyLedger = { items: {}, currants: 1000 };
    const forged = makeEntries({
      inv: {},
      streets: {
        RH_HOME_EXT: {
          features: {
            'animal-husbandry': {
              sticks: [{ classTsid: 'magic_pig_stick', x: 100 }],
              machines: [{ classTsid: 'meat_collector', x: 200 }],
            },
          },
        },
      },
    });
    const res = php('check', [emptyLedger, {}, forged, 0]);
    assert.equal(res.reconciled.clamped.items.meat_collector, 1);
    assert.equal(res.reconciled.clamped.items.magic_pig_stick, 1);
    const stripped = php('remove', [forged, res.reconciled.clamped]);
    const cleaned = JSON.parse(stripped.playerState);
    assert.deepEqual(cleaned.world.streets.RH_HOME_EXT.features['animal-husbandry'].sticks, []);
    assert.deepEqual(cleaned.world.streets.RH_HOME_EXT.features['animal-husbandry'].machines, []);
  });
});
