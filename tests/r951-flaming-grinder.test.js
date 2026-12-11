/**
 * #951: Flaming Humbaba (Flaming Grinder) and Face Smelter (Smelt It, Dealt It) with the Make window.
 * Glitch priced the free crushes when you pressed crush, with no energy cap on the count
 * (ore_grinder.js 454-482; smelter.js 446-490), and removed the cheaper price at the end of each
 * crush (ore_grinder.js 634-636). The report: the first crush after drinking was capped by full-price
 * energy, later windows said "Uses 1.634896551724138 energy each", the result "-140.664 energy".
 * Run: node --test tests/r951-flaming-grinder.test.js
 */
import { before, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { flamingGrinderFreeCrushes } from '../public/js/buff-triggers.js?v=e3eaf5d1';
import { buffTriggersFeature } from '../public/js/features/buff-triggers-feature.js?v=8058a5f4';
import { applyBuff, createBuffState, hasBuff, removeBuff, tickBuffs } from '../public/js/buffs.js?v=66da9708';
import {
  RECIPE_CATALOG,
  batchEnergyTotal,
  batchUnitEnergy,
  buildCraftBatchResult,
  craftRecipe,
  ensureMakingItems,
  freeUnitBuffFor,
  makeEnergyCap,
  makingSkillAdjustments,
  setRecipeCatalog,
} from '../public/js/making.js?v=baec18f4';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=cf2b304f';

const root = join(dirname(fileURLToPath(import.meta.url)), '../public');
const T0 = 1_800_000_000_000;
const L = ['refining_1'];

before(async () => {
  await loadContentCatalogsFromDir(join(root, 'assets/content'));
  setRecipeCatalog(JSON.parse(readFileSync(join(root, 'assets/content/recipes.json'), 'utf8')));
  ensureMakingItems();
});

function makeEngine(energy = 66) {
  const state = createBuffState();
  const pc = { energy, mood: 50, energyMax: 300, moodMax: 300, imagination: 0, xp: 0, imaginationUpgrades: [] };
  const send = (events) => {
    for (const e of events) buffTriggersFeature.onEvent(`buff_${e.type}:${e.classTsid}`, 1, engine);
  };
  const engine = {
    started: true, inv: {}, pc, player: { x: 0, y: 0, vx: 0, facing: 'right' }, streetTsid: 'GLI101QQRA211SM',
    learnedSkills: [...L, 'smelting_1'], questState: { active: {}, completed: [] },
    hasBuff: (id) => hasBuff(state, id, Date.now()),
    applyBuff(id) {
      const r = applyBuff(state, id, pc, Date.now());
      if (r.ok) send([{ type: 'activated', classTsid: id }]);
      return r;
    },
    removeBuff: (id) => removeBuff(state, id, pc, Date.now()),
    buffRow: (id) => (hasBuff(state, id, Date.now()) ? state.active[id] : null),
    pushActivity() {}, toast() {}, playSound() {}, achievement() {}, accelerateStudy() {},
    metabolicGate: () => ({ ok: true }), setData() {}, param: () => null, refreshPack() {}, updateHud() {}, save() {}, busy: () => false,
  };
  engine.advance = (ms) => {
    mock.timers.tick(ms);
    send(tickBuffs(state, pc, Date.now()));
  };
  let syncAt = 0;
  engine.sync = () => buffTriggersFeature.onTick(16, (syncAt += 1000), engine);
  return engine;
}

const price = () => makingSkillAdjustments(RECIPE_CATALOG.crush_sparkly, L).energyCost;
const gameSrc = () => readFileSync(join(root, 'game.js'), 'utf8');

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: T0 });
  buffTriggersFeature._reset();
});

describe('#951 Flaming Grinder and Smelt It, Dealt It in the Make window', () => {
  it('the free-unit buff of each recipe: crushes and smelts, never barnacles', () => {
    assert.equal(freeUnitBuffFor(RECIPE_CATALOG.crush_sparkly), 'flaming_grinder');
    assert.equal(freeUnitBuffFor(RECIPE_CATALOG.plain_metal), 'smelt_it_dealt_it');
    const barnacle = Object.values(RECIPE_CATALOG).find((r) => (r.inputs || []).some((i) => i.classTsid === 'barnacle'));
    assert.ok(barnacle, 'a barnacle crush exists');
    assert.equal(freeUnitBuffFor(barnacle), null, 'barnacle_refining takes no free crushes');
  });

  it('first crush after drinking: no full-price energy cap on the count (290 free at 30 s)', () => {
    const engine = makeEngine(66);
    buffTriggersFeature.onEvent('flaming_humbaba:drink', 1, engine);
    engine.advance(7_000);
    engine.sync();
    assert.equal(price(), 4, 'the window still shows the plain price before the press');
    const free = flamingGrinderFreeCrushes(23);
    assert.ok(makeEnergyCap(66, price(), { freeBuff: engine.hasBuff('flaming_grinder') }) >= free);
    assert.equal(makeEnergyCap(66, 4), 16, 'without the buff the energy caps it as before');
    const src = gameSrc();
    assert.match(src, /makeEnergyCap\(pc\.energy, energyEach, \{ freeBuff: freeUnitsRunning\(recipe\) \}\)/);
  });

  it('the price ends with the batch: the next window shows the plain whole price (ore_grinder.js 634-636)', () => {
    const engine = makeEngine(200);
    buffTriggersFeature.onEvent('flaming_humbaba:drink', 1, engine);
    engine.advance(26_000);
    engine.sync();
    buffTriggersFeature.onEvent('making_batch:ore_grinder', 99, engine);
    assert.ok(price() < 4, 'priced with the free crushes while the batch runs');
    buffTriggersFeature.onEvent('making_batch_done:ore_grinder', 99, engine);
    engine.advance(500);
    engine.sync();
    assert.ok(engine.hasBuff('flaming_grinder'), 'the buff still runs');
    assert.equal(price(), 4, 'back to the plain price, not the last batch\'s fraction');
  });

  it('Face Smelter: the smelt price clears the same way', () => {
    const engine = makeEngine(200);
    buffTriggersFeature.onEvent('face_smelter:drink', 1, engine);
    const plain = makingSkillAdjustments(RECIPE_CATALOG.plain_metal, ['smelting_1']).energyCost;
    buffTriggersFeature.onEvent('making_batch:smelter', 20, engine);
    assert.equal(makingSkillAdjustments(RECIPE_CATALOG.plain_metal, ['smelting_1']).energyCost, 0);
    buffTriggersFeature.onEvent('making_batch_done:smelter', 20, engine);
    assert.equal(makingSkillAdjustments(RECIPE_CATALOG.plain_metal, ['smelting_1']).energyCost, plain);
  });

  it('what a buff-priced batch charges and says is a whole number (report: -140.664 energy)', () => {
    const engine = makeEngine(300);
    buffTriggersFeature.onEvent('flaming_humbaba:drink', 1, engine);
    engine.advance(24_217);
    engine.sync();
    buffTriggersFeature.onEvent('making_batch:ore_grinder', 83, engine);
    const each = price();
    assert.ok(!Number.isInteger(each), `a fractional per-unit price to round (${each})`);
    const r = buildCraftBatchResult({ sparkly: 10 }, { energy: 100 }, 'crush_sparkly', 83, 83, { learned: L, batchEnergyCost: each });
    assert.ok(Number.isInteger(r.energy), `result energy ${r.energy}`);
    assert.equal(-r.energy, Math.round(each * 83));
    // Each unit pays a whole share; the shares add up to the rounded total.
    let sum = 0;
    for (let i = 1; i <= 83; i += 1) {
      const u = batchUnitEnergy(each, i);
      assert.ok(Number.isInteger(u) && u >= 0, `unit ${i}: ${u}`);
      sum += u;
    }
    assert.equal(sum, batchEnergyTotal(each, 83));
    // craftRecipe charges those shares (pc.energy stays whole).
    const inv = { sparkly: 20, ore_grinder: 1, bag_elemental_pouch: 1 };
    const pc = { energy: 300, mood: 50, imagination: 0, xp: 0, imaginationUpgrades: [] };
    for (let i = 1; i <= 20; i += 1) assert.equal(craftRecipe(inv, pc, 'crush_sparkly', { learned: L, upgrades: [], unitIndex: i, batchQty: 20, batchEnergyCost: each }).ok, true);
    assert.ok(Number.isInteger(pc.energy), `energy left ${pc.energy}`);
    assert.equal(300 - pc.energy, batchEnergyTotal(each, 20));
  });

  it('game.js ends the batch price on finish and on a refusal, and shows whole numbers', () => {
    const src = gameSrc();
    assert.match(src, /features\.event\(`making_batch_done:\$\{record\.recipe\?\.tool\}`, record\.made, engine\)/);
    assert.match(src, /features\.event\(`making_batch_done:\$\{recipe\.tool\}`, 0, engine\)/);
    assert.match(src, /return Math\.round\(recipeEnergyCost\(recipe, skillState\.learned, pc\.imaginationUpgrades\)\);/);
    assert.match(src, /After Flaming Grinder wears off, you will not have enough energy!/);
  });
});
