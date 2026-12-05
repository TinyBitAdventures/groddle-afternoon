/**
 * #967: Face Smelter (Smelt It, Dealt It) with The Green Smelt card in the Make window.
 * Glitch set the card's 3 energy before it priced the free smelts (smelter.js 433-439, then 446-478),
 * so the paid smelts cost 3 each; the remake priced them at the package's 5 (the report: 53 ingots,
 * "-14.462499999999991 energy" where Glitch charged 8.68). A late press is refused with the buff's own
 * line (smelter.js 484-486). The Flaming Grinder has no energy card, so its two prices already agree.
 * Run: node --test tests/r967-face-smelter.test.js
 */
import { before, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { flamingGrinderFreeCrushes, smeltItDealtItFreeSmelts } from '../public/js/buff-triggers.js?v=c9d5d1d3';
import { buffTriggersFeature } from '../public/js/features/buff-triggers-feature.js?v=891d18e1';
import { applyBuff, createBuffState, hasBuff, removeBuff } from '../public/js/buffs.js?v=fa5aa157';
import { smeltEnergyEach } from '../public/js/imagination-effects.js?v=0731ad34';
import {
  RECIPE_CATALOG,
  buildCraftBatchResult,
  craftRecipe,
  ensureMakingItems,
  makingSkillAdjustments,
  setRecipeCatalog,
} from '../public/js/making.js?v=4c92a4b1';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=1b5c6e62';

const root = join(dirname(fileURLToPath(import.meta.url)), '../public');
const T0 = 1_800_000_000_000;
const L = ['smelting_1', 'refining_1'];
const GREEN = ['smelting_energy'];

before(async () => {
  await loadContentCatalogsFromDir(join(root, 'assets/content'));
  setRecipeCatalog(JSON.parse(readFileSync(join(root, 'assets/content/recipes.json'), 'utf8')));
  ensureMakingItems();
});

function makeEngine(energy, upgrades) {
  const state = createBuffState();
  const pc = { energy, mood: 50, energyMax: 742, moodMax: 742, imagination: 0, xp: 0, imaginationUpgrades: upgrades };
  return {
    started: true, inv: {}, pc, learnedSkills: L, questState: { active: {}, completed: [] },
    player: { x: 0, y: 0, vx: 0, facing: 'right' }, streetTsid: 'HOME',
    hasBuff: (id) => hasBuff(state, id, Date.now()),
    applyBuff: (id) => applyBuff(state, id, pc, Date.now()),
    removeBuff: (id) => removeBuff(state, id, pc, Date.now()),
    buffRow: (id) => (hasBuff(state, id, Date.now()) ? state.active[id] : null),
    pushActivity() {}, toast() {}, playSound() {}, achievement() {}, accelerateStudy() {},
    metabolicGate: () => ({ ok: true }), setData() {}, param: () => null, refreshPack() {}, updateHud() {}, save() {}, busy: () => false,
  };
}

const smeltPrice = (up) => makingSkillAdjustments(RECIPE_CATALOG.plain_metal, L, up).energyCost;

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: T0 });
  buffTriggersFeature._reset();
});

describe('#967 Face Smelter with The Green Smelt', () => {
  it('one rule for a smelt: the card 3, else the package 5', () => {
    assert.equal(smeltEnergyEach(5, GREEN), 3);
    assert.equal(smeltEnergyEach(5, []), 5);
    assert.equal(smeltPrice(GREEN), 3);
    assert.equal(smeltPrice([]), 5);
  });

  it('the paid smelts cost the card\'s 3, as Glitch (the report: 53 ingots 1.557 s after drinking)', () => {
    const engine = makeEngine(166, GREEN);
    engine.applyBuff('smelt_it_dealt_it');
    mock.timers.tick(1_557);
    buffTriggersFeature.onEvent('making_batch:smelter', 53, engine);
    const free = smeltItDealtItFreeSmelts(30 - 1.557);
    const glitch = (53 - free) * 3; // smelter.js 474: ((count/5) - free) * energy_cost
    assert.ok(Math.abs(smeltPrice(GREEN) * 53 - glitch) < 1e-6, `batch ${smeltPrice(GREEN) * 53}, Glitch ${glitch}`);
    const r = buildCraftBatchResult({}, { energy: 166 }, 'plain_metal', 53, 53, { learned: L, upgrades: GREEN, batchEnergyCost: smeltPrice(GREEN) });
    assert.equal(r.energy, -Math.round(glitch), `result ${r.energy}`);
    const inv = { metal_rock: 265, smelter: 1 };
    const pc = { energy: 166, mood: 50, imagination: 0, xp: 0, imaginationUpgrades: GREEN };
    for (let i = 1; i <= 53; i += 1) {
      assert.equal(craftRecipe(inv, pc, 'plain_metal', { learned: L, upgrades: GREEN, unitIndex: i, batchQty: 53, batchEnergyCost: smeltPrice(GREEN) }).ok, true, `unit ${i}`);
    }
    assert.equal(166 - pc.energy, -r.energy, 'the units add up to what the result says');
    buffTriggersFeature.onEvent('making_batch_done:smelter', 53, engine);
    assert.equal(smeltPrice(GREEN), 3, 'the window shows the card price again after the batch');
  });

  it('without the card the paid smelts stay 5', () => {
    const engine = makeEngine(166, []);
    engine.applyBuff('smelt_it_dealt_it');
    mock.timers.tick(1_557);
    buffTriggersFeature.onEvent('making_batch:smelter', 53, engine);
    const free = smeltItDealtItFreeSmelts(30 - 1.557);
    assert.ok(Math.abs(smeltPrice([]) * 53 - (53 - free) * 5) < 1e-6);
    buffTriggersFeature.onEvent('making_batch_done:smelter', 53, engine);
  });

  it('the Flaming Grinder prices from the same package the window shows (no energy card splits them)', () => {
    const crush = () => makingSkillAdjustments(RECIPE_CATALOG.crush_sparkly, L, GREEN).energyCost;
    const plain = crush();
    const engine = makeEngine(166, GREEN);
    engine.applyBuff('flaming_grinder');
    mock.timers.tick(1_000);
    buffTriggersFeature.onEvent('making_batch:ore_grinder', 200, engine);
    const free = flamingGrinderFreeCrushes(engine.buffRow('flaming_grinder') ? (engine.buffRow('flaming_grinder').expiresAt - Date.now()) / 1000 : 0, GREEN);
    assert.ok(Math.abs(crush() * 200 - Math.max(0, 200 - free) * plain) < 1e-6);
    buffTriggersFeature.onEvent('making_batch_done:ore_grinder', 200, engine);
  });

  it('a late press is refused with Glitch\'s Smelt It, Dealt It line (smelter.js 484-486)', () => {
    const src = readFileSync(join(root, 'game.js'), 'utf8');
    assert.match(src, /freeBuff === 'smelt_it_dealt_it' \? 'After Smelt It, Dealt It wears off, you will not have enough energy!'/);
  });
});
