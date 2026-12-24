/**
 * #1581 (Bunny, 12-19): "I'm losing 3 energy per after drinking a Face Smelter." A smelt batch keeps the
 * price it was given at the press (smelter.js 446-478 and 576; runMakeCraft's batchEnergyCost), but the
 * Make window's footer read the live price, which goes back to 3 when Smelt It, Dealt It ends mid-batch.
 * While a batch runs the footer now says the batch's own price. game.js's functions run here with a fake page.
 * Run: node --test tests/face-smelter-footer-1581.test.js
 */
import { before, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buffTriggersFeature } from '../public/js/features/buff-triggers-feature.js?v=c3000a82';
import { applyBuff, createBuffState, hasBuff, removeBuff } from '../public/js/buffs.js?v=e7374609';
import { RECIPE_CATALOG, ensureMakingItems, makingSkillAdjustments, recipeEnergyCost, setRecipeCatalog } from '../public/js/making.js?v=cb476086';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=c3bb4858';

const pub = join(import.meta.dirname, '..', 'public');
const game = readFileSync(join(pub, 'game.js'), 'utf8');
const fnSrc = (name) => {
  const at = game.indexOf(`function ${name}(`);
  assert.ok(at >= 0, name);
  return game.slice(at, game.indexOf('\n}\n', at) + 2);
};
const T0 = 1_800_000_000_000;
const L = ['smelting_1', 'refining_1'];
const GREEN = ['smelting_energy'];

before(async () => {
  await loadContentCatalogsFromDir(join(pub, 'assets/content'));
  setRecipeCatalog(JSON.parse(readFileSync(join(pub, 'assets/content/recipes.json'), 'utf8')));
  ensureMakingItems();
});
beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: T0 });
  buffTriggersFeature._reset();
});

function makeEngine(pc) {
  const state = createBuffState();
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

/** game.js's footer functions over a fake page: the session, the player and #make-meta. */
function footer(pc) {
  const meta = { textContent: '' };
  const prog = { querySelector: () => null };
  const env = {
    pc,
    activeCraftSession: null,
    RECIPE_CATALOG,
    skillState: { learned: L },
    recipeEnergyCost,
    document: { getElementById: (id) => (id === 'make-meta' ? meta : id === 'make-progress' ? prog : null) },
    makeProgressView: () => ({ batch: 0 }),
    formatCraftProgress: () => '',
    craftSessionElapsedMs: () => 0,
    packMakeState: () => ({ state: 'active', since: 0 }),
    setMachineArtFrame() {},
  };
  const names = Object.keys(env);
  const run = new Function(...names, `${fnSrc('shownEnergyEach')}\n${fnSrc('makeEnergyLine')}\n${fnSrc('updateMakeProgressUi')}\nreturn { makeEnergyLine, updateMakeProgressUi, session: (s) => { activeCraftSession = s; } };`)(...names.map((k) => env[k]));
  return { meta, run };
}

describe('#1581 the Make footer says the smelt batch\'s own price', () => {
  it('a batch pressed with the buff fresh keeps its price in the footer after the buff ends', () => {
    const pc = { energy: 400, mood: 50, energyMax: 742, moodMax: 742, imagination: 0, xp: 0, imaginationUpgrades: GREEN };
    const engine = makeEngine(pc);
    engine.applyBuff('smelt_it_dealt_it');
    // runMakeCraft: the press announces the batch, then prices it once (making_batch, then makingSkillAdjustments).
    buffTriggersFeature.onEvent('making_batch:smelter', 100, engine);
    const locked = makingSkillAdjustments(RECIPE_CATALOG.plain_metal, L, GREEN).energyCost;
    assert.ok(locked > 0 && locked < 3, `a fresh buff makes about half of 100 free (${locked} each)`);
    const { meta, run } = footer(pc);
    const record = { key: 'plain_metal', recipe: RECIPE_CATALOG.plain_metal, made: 0, timer: { qty: 100, completed: 0 }, opts: { batchEnergyCost: locked } };
    run.session(record);
    run.updateMakeProgressUi(record);
    const each = Math.round(locked * 100) / 100;
    assert.equal(meta.textContent, `Uses ${each} energy · energy now 400`, 'the footer at the press');

    // 30 s on the buff is gone and its override cleared: the live price is the card's 3 again.
    mock.timers.tick(31_000);
    buffTriggersFeature.onTick(1000, Date.now(), engine);
    assert.equal(engine.hasBuff('smelt_it_dealt_it'), false);
    assert.equal(makingSkillAdjustments(RECIPE_CATALOG.plain_metal, L, GREEN).energyCost, 3, 'live price after the buff');
    pc.energy = 330;
    record.made = 60;
    run.updateMakeProgressUi(record);
    assert.equal(meta.textContent, `Uses ${each} energy · energy now 330`, 'mid-batch: the batch\'s price, never the live 3');

    // The batch done, the window prices the next one afresh.
    run.session(null);
    buffTriggersFeature.onEvent('making_batch_done:smelter', 100, engine);
    assert.equal(run.makeEnergyLine('plain_metal'), 'Uses 3 energy · energy now 330');
  });

  it('a whole free batch says 0; another recipe, or no batch, the live price', () => {
    const pc = { energy: 50, imaginationUpgrades: GREEN };
    const { run } = footer(pc);
    run.session({ key: 'plain_metal', opts: { batchEnergyCost: 0 } });
    assert.equal(run.makeEnergyLine('plain_metal'), 'Uses 0 energy · energy now 50');
    run.session({ key: 'plain_metal', opts: {} });
    assert.equal(run.makeEnergyLine('plain_metal'), 'Uses 3 energy · energy now 50', 'a batch with no locked price');
    run.session(null);
    assert.equal(run.makeEnergyLine('plain_metal'), 'Uses 3 energy · energy now 50');
  });
});
