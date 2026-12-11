/**
 * #1192: Urth Block at a Blockmaker with Betterer Blockmaker (blockmaking_save_fuel_2). The Make window
 * said "Uses 3 units of fuel" and the job charged 3 (home-machines.js jobFuel), but canCraft and
 * toolRunsLeft checked each block against the recipe's raw 5: tank 7 said "make up to 1" (should be 2),
 * tank 4 said "You need more fuel to make this" (should make 1).
 * Glitch (players/inc_making.js 359-377 check, 763-777 burn): tool_uses = fuel * count, less
 * Math.round(tool_uses * 0.40) (or 0.20 with Better Blockmaker), rounded once on the batch total.
 * Placed machines and machine-room Blockmakers share the window and these checks (their tank is the
 * station's toolState); a room machine's job runs unit by unit through craftRecipe on its own tank.
 * Run: node --test tests/blockmaker-fuel-card-1192.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import * as M from '../public/js/making.js?v=b0a63faa';
import { createInventory } from '../public/js/inventory.js?v=a765eb41';
import { jobFuel, makeFuelView, tankOf } from '../public/js/home-machines.js?v=e0b009f2';
import { machineTank, tankFuel } from '../public/js/machine-rooms.js?v=20b7047a';

const { canCraft, craftRecipe, ensureMakingItems, loadRecipeCatalogFromFile, toolRunsLeft, recipeBlockedLine } = M;
await loadRecipeCatalogFromFile(join(import.meta.dirname, '..', 'public/assets/content/recipes.json'));
ensureMakingItems();

const urth = M.RECIPE_CATALOG.grade_aa_earth_block;
const BETTERER = ['blockmaking_save_fuel_2'];
const BETTER = ['blockmaking_save_fuel_1'];
const inv = () => createInventory({ earth: 194, loam: 5, heavy_gas: 4 });
const opts = (fuel, upgrades = BETTERER, tank = tankOf({ classTsid: 'blockmaker', fuel })) => ({
  learned: ['blockmaking_1'], requireSkill: true, requireTool: true, upgrades, toolState: tank, stationTool: 'blockmaker',
});
const fuelMax = (fuel, upgrades, perUnit = urth.toolWear, cap = 10) =>
  makeFuelView({ classTsid: 'blockmaker', perUnit, qty: 1, upgrades, toolState: tankOf({ classTsid: 'blockmaker', fuel }) }).max(cap);

describe('#1192 Blockmaker fuel with the Blockmaker cards', () => {
  it('the panel shows 3 per block (5 less 40%)', () => {
    assert.equal(urth.toolWear, 5);
    const v = makeFuelView({ classTsid: 'blockmaker', perUnit: urth.toolWear, qty: 1, upgrades: BETTERER, toolState: tankOf({ classTsid: 'blockmaker', fuel: 7 }) });
    assert.equal(v.text, 'Uses 3 units of fuel. The tank has 7.');
    assert.equal(v.max(10), 2, 'the fuel view alone allows 2 (6 <= 7)');
  });

  it('tank 7: the tool count allows 2, as the fuel line and the job do', () => {
    assert.equal(toolRunsLeft(inv(), urth, opts(7), 2), 2);
    assert.equal(toolRunsLeft(inv(), urth, opts(7), 10), fuelMax(7, BETTERER));
  });

  it('tank 4: one block can be made', () => {
    const check = canCraft(inv(), urth, opts(4));
    assert.equal(recipeBlockedLine(urth, check, { inv: inv() }), '');
    assert.equal(check.ok, true);
    assert.equal(toolRunsLeft(inv(), urth, opts(4), 10), 1);
  });

  it('without a card the raw 5 still holds', () => {
    assert.equal(canCraft(inv(), urth, opts(4, [])).ok, false);
    assert.equal(toolRunsLeft(inv(), urth, opts(7, []), 10), 1);
  });

  it('Better Blockmaker (20%): 4 per block, the check and the count agree with the job', () => {
    assert.equal(canCraft(inv(), urth, opts(4, BETTER)).ok, true);
    assert.equal(canCraft(inv(), urth, opts(3, BETTER)).ok, false);
    for (const tank of [3, 7, 8, 13, 40]) {
      assert.equal(toolRunsLeft(inv(), urth, opts(tank, BETTER), 10), fuelMax(tank, BETTER), `tank ${tank}`);
    }
  });

  it('the count rounds the card on the batch total, as Glitch and jobFuel do', () => {
    // A 1-fuel recipe shows the rounding: 3 units = 3 - round(1.2) = 2, not 1 + 1 + 1.
    const one = { ...urth, toolWear: 1, fuel: 1 };
    assert.equal(jobFuel('blockmaker', 1, 3, BETTERER), 2);
    assert.deepEqual([1, 2, 3].map((i) => M.machineUnitFuel(one, i, BETTERER)), [1, 0, 1]);
    for (const tank of [1, 2, 3, 5]) {
      assert.equal(toolRunsLeft(inv(), one, opts(tank), 10), fuelMax(tank, BETTERER, 1), `tank ${tank}`);
    }
    for (let n = 1; n <= 10; n++) {
      let sum = 0;
      for (let i = 1; i <= n; i++) sum += M.machineUnitFuel(urth, i, BETTERER);
      assert.equal(sum, jobFuel('blockmaker', urth.toolWear, n, BETTERER), `${n} blocks`);
    }
  });

  it('a machine-room Blockmaker with 7 fuel makes 2 blocks on its own tank and burns 6', () => {
    const tank = machineTank({ condition: { blockmaker: { remaining: 7 } } }, 'blockmaker');
    assert.equal(toolRunsLeft(inv(), urth, opts(0, BETTERER, tank), 10), 2);
    const hold = inv();
    const pc = { energy: 100, mood: 100, imagination: 0, xp: 0, imaginationUpgrades: BETTERER };
    const o = { ...opts(0, BETTERER, tank), batchQty: 2 };
    for (let i = 1; i <= 2; i++) assert.equal(craftRecipe(hold, pc, 'grade_aa_earth_block', { ...o, unitIndex: i }).ok, true, `unit ${i}`);
    assert.equal(tankFuel(tank, 'blockmaker'), 1);
  });
});
