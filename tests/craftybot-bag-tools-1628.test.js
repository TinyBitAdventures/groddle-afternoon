/**
 * #1628: a player set the Crafty Bot down in the house, asked for Bananas, and read "Waiting: needs a Fruit
 * Changing Machine in your house" while the machine sat in a bag in the pack ("crafty can't look in my bags
 * and the rest of the house at the same time!").
 *
 * Glitch's bot read one place (items/npc_crafty_bot.js 1947-1953 getIngredientSource: the location when set
 * down, else the container it rides in). Austin 2026-12-20 (Explainer dec-20 call 198, B, ours): it reads the
 * house and the pack together. Set down, the house and the owner's pack (its bags are in its counts); carried,
 * the pack and, while the player stands in their own house, the house. Ingredients come from the house first,
 * the pack last, each unit from one place, taken in the step that holds it. Tools are borrowed: never taken
 * out of the pack, never used up. These run the feature's real world (craftybot-feature makeWorld) on the
 * save's own house and pack.
 * Run: node --test tests/craftybot-bag-tools-1628.test.js
 */
import { before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as C from '../public/js/craftybot.js?v=f710d0e5';
import { getToolCondition } from '../public/js/tools.js?v=0ee68ad3';
import { craftybotFeature } from '../public/js/features/craftybot-feature.js?v=b4e1d2e4';
import { homesFeature } from '../public/js/features/homes-feature.js?v=3ba29e57';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const RULES = readFileSync(join(PUBLIC, 'js/craftybot.js'), 'utf8');

before(() => {
  C.setCraftybotSpecs(JSON.parse(readFileSync(join(PUBLIC, 'assets/content/craftybot-specs.json'), 'utf8')).specs);
});

const NAMES = {
  fruit_changing_machine: ['Fruit Changing Machine', 'Fruit Changing Machines'],
  cherry: ['Cherry', 'Cherries'],
  banana: ['Banana', 'Bananas'],
};
const L = (c) => ({ single: NAMES[c]?.[0] || c, plural: NAMES[c]?.[1] || `${c}s`, article: 'a' });

/** The save's player, in their house (or out on a street: `away`). */
function fakeEngine(inv, { away = false } = {}) {
  return {
    mode: 'solo', started: true,
    streetTsid: away ? 'LA9101' : 'RH_HOME_INT',
    inv,
    pc: { xp: 0, imagination: 0 }, toolState: {}, groundY: 620,
    droppedItems: { version: 1, nextId: 10, streets: {} },
    learnedSkills: [], questState: { completed: [] }, unlockedAchievements: [],
    player: { x: 700, y: 620 },
    param: () => null,
    homeContext: () => ({ inHome: !away, owned: true }),
    query: () => null, collect: () => [],
    save() {}, refreshPack() {}, refreshHomeScene() {}, droppedItemsChanged() {}, redrawDroppedStacks() {},
    setData() {}, toast() {}, pushActivity() {}, playSound() {}, floatText() {}, say() {}, prompt() {}, achievement() {},
  };
}

const bot = () => craftybotFeature._state().bot;
const cabinet = (slots) => {
  const contents = Array(32).fill(null);
  slots.forEach((s, i) => { contents[i] = s; });
  return { id: 9, classTsid: 'bag_furniture_cabinet', x: 900, y: 560, contents };
};
const cabinetCount = (cls) => (homesFeature._state().houseDecor.placed.find((p) => p.id === 9)?.contents || [])
  .reduce((n, s) => n + (s?.classTsid === cls ? s.count : 0), 0);
const floorCount = (engine, cls) => (engine.droppedItems.streets.RH_HOME_INT || []).reduce((n, s) => n + (s.classTsid === cls ? s.count : 0), 0);
const heldLoose = (cls) => bot().queue.reduce((n, row) => n + ['general', 'complete']
  .reduce((m, h) => m + (row.holder?.[h]?.[cls] && !Object.keys(row.holder[h][cls].tsid || {}).length ? row.holder[h][cls].count : 0), 0), 0);

/** Runs the bot as the feature does (a fresh world each step, then its flush), calling `each` after every step. */
function run(engine, from, ms, each = () => {}, stepMs = 500) {
  let t = from;
  for (; t <= from + ms; t += stepMs) {
    const world = craftybotFeature._world(engine);
    C.advanceCraftybot(bot(), t, world);
    world.flush();
    each(t);
  }
  return t;
}

beforeEach(() => homesFeature.restore({}));

describe('#1628: the bot reads the house and the pack together', () => {
  it('set down: a Fruit Changing Machine in the pack makes Bananas from the house\'s Cherries, and stays in the pack', () => {
    homesFeature.restore({ decor: { starterKit: true, placed: [cabinet([{ classTsid: 'cherry', count: 12 }])] } });
    const engine = fakeEngine({ fruit_changing_machine: 1 });
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300, clock: 1000 });
    const world = craftybotFeature._world(engine);
    C.setJobTotal(bot(), world, 'banana', 2);
    assert.equal(C.jobWaiting(bot(), 0, L, world), '', 'nothing to wait for');
    run(engine, 1000, 5 * 60_000);
    assert.equal(bot().queue[0].crafted, 2);
    assert.equal(cabinetCount('cherry'), 0);
    assert.equal(engine.inv.fruit_changing_machine, 1, 'the machine never left the pack');
  });

  it('carried in your own house: the house\'s machine and the pack\'s Cherries; carried away: the pack only', () => {
    homesFeature.restore({ decor: { starterKit: true, placed: [cabinet([{ classTsid: 'fruit_changing_machine', count: 1 }])] } });
    const engine = fakeEngine({ cherry: 6 });
    craftybotFeature.restore({ owned: true, where: 'pack', x: 300, clock: 1000 });
    const away = craftybotFeature._world(fakeEngine({ cherry: 6 }, { away: true }));
    assert.equal(away.count('fruit_changing_machine'), 0, 'out on a street the house is not in reach');
    const world = craftybotFeature._world(engine);
    C.setJobTotal(bot(), world, 'banana', 1);
    run(engine, 1000, 2 * 60_000);
    assert.equal(bot().queue[0].crafted, 1);
    assert.equal(engine.inv.cherry, 0);
    assert.equal(cabinetCount('fruit_changing_machine'), 1, 'the machine stays in its cabinet');
  });

  it('an ingredient split across the house and the pack: the house\'s first, the pack\'s last, every unit once', () => {
    homesFeature.restore({ decor: { starterKit: true, placed: [cabinet([{ classTsid: 'cherry', count: 7 }])] } });
    const engine = fakeEngine({ cherry: 20, fruit_changing_machine: 1 });
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'cherry', count: 5, x: 400, y: 620 }];
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300, clock: 1000 });
    C.setJobTotal(bot(), craftybotFeature._world(engine), 'banana', 3);
    const house = () => cabinetCount('cherry') + floorCount(engine, 'cherry');
    run(engine, 1000, 10 * 60_000, () => {
      if (engine.inv.cherry < 20) assert.equal(house(), 0, 'the pack is reached into only once the house has none');
    });
    assert.equal(bot().queue[0].crafted, 3);
    assert.equal(house(), 0, 'all twelve of the house\'s');
    assert.equal(engine.inv.cherry, 14, 'then six from the pack');
  });

  it('30 minutes of running, a reload in the middle: nothing made twice, nothing lost, the tool never used up', () => {
    homesFeature.restore({ decor: { starterKit: true, placed: [cabinet([{ classTsid: 'cherry', count: 9 }])] } });
    const engine = fakeEngine({ cherry: 40, fruit_changing_machine: 1 });
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'cherry', count: 4, x: 200, y: 620 }];
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300, clock: 1000 });
    C.setJobTotal(bot(), craftybotFeature._world(engine), 'banana', 10);
    const START = 53;
    // Every unit is in one place at every save point: the house, the pack, the bot's holders, or made.
    const check = () => {
      // A batch's Bananas wait in the job's holder (made, not yet counted done) until its craft_complete.
      const made = heldLoose('banana') + (engine.inv.banana || 0);
      const cherries = cabinetCount('cherry') + floorCount(engine, 'cherry') + engine.inv.cherry + heldLoose('cherry');
      assert.equal(cherries + 6 * made, START, 'every Cherry is somewhere, or in a Banana');
      assert.ok(bot().queue.reduce((n, row) => n + row.crafted, 0) <= made, 'none counted done that was not made');
      assert.equal(engine.inv.fruit_changing_machine, 1, 'the pack\'s machine stays in the pack');
      assert.equal(heldLoose('fruit_changing_machine'), 0, 'held as borrowed (by where it lies), never as a loose one');
    };
    let t = run(engine, 1000, 12 * 60_000, check);
    // A reload: the save as one write held it (the pack, the house and the bot side by side), then on again.
    const saved = JSON.parse(JSON.stringify({ bot: craftybotFeature.save(), home: homesFeature.save(), inv: engine.inv, dropped: engine.droppedItems }));
    craftybotFeature.restore(saved.bot);
    homesFeature.restore(saved.home);
    engine.inv = saved.inv;
    engine.droppedItems = saved.dropped;
    check();
    t = run(engine, t, 18 * 60_000, check);
    assert.equal(bot().queue[0].crafted, 8, 'eight Bananas from 53 Cherries (48 used)');
    assert.equal(engine.inv.cherry + cabinetCount('cherry') + floorCount(engine, 'cherry'), 5);
    assert.equal(C.collectJob(bot(), craftybotFeature._world(engine), 'banana', 8), 8);
    assert.equal(engine.inv.banana, 8);
    check();
  });

  it('a Grinder in the pack wears as it would for you and is never used up or moved', () => {
    const engine = fakeEngine({ barnacle: 3, ore_grinder: 1 });
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300, clock: 1000 });
    const before = getToolCondition(engine.toolState, 'ore_grinder').remaining;
    C.setJobTotal(bot(), craftybotFeature._world(engine), 'barnacle_talc', 3);
    run(engine, 1000, 10 * 60_000);
    assert.equal(bot().queue[0].crafted, 3);
    assert.equal(engine.inv.barnacle, 0);
    assert.equal(engine.inv.ore_grinder, 1, 'still in the pack');
    assert.ok(getToolCondition(engine.toolState, 'ore_grinder').remaining < before, 'the pack\'s copy wore');
    assert.equal(heldLoose('ore_grinder'), 0);
  });

  it('a machine works only where it stands: a Woodworker in the pack is not one', () => {
    const engine = fakeEngine({ woodworker: 1 });
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300, clock: 1000 });
    const world = craftybotFeature._world(engine);
    assert.equal(world.count('woodworker'), 0);
    assert.equal(world.find('woodworker'), null);
  });
});

describe('#1628: the lines say the new truth', () => {
  it('nothing anywhere: "in your house or pack"', () => {
    const engine = fakeEngine({});
    homesFeature.restore({ decor: { starterKit: true, placed: [cabinet([{ classTsid: 'cherry', count: 40 }])] } });
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300, clock: 1000 });
    const world = craftybotFeature._world(engine);
    C.setJobTotal(bot(), world, 'banana', 2);
    assert.equal(C.jobWaiting(bot(), 0, L, world), 'Waiting: needs a Fruit Changing Machine in your house or pack');
    craftybotFeature.restore({ owned: true, where: 'pack', x: 300, clock: 1000 });
    const away = craftybotFeature._world(fakeEngine({ cherry: 40 }, { away: true }));
    C.setJobTotal(bot(), away, 'banana', 2);
    assert.equal(C.jobWaiting(bot(), 0, L, away), 'Waiting: needs a Fruit Changing Machine in your pack');
  });

  it('the header: "Looking in your house and pack"; the old "can\'t reach into your pack" line is gone', () => {
    assert.equal(C.craftybotSourceLine('interior').text, 'Looking in your house and pack');
    assert.equal(C.CRAFTYBOT_COPY.waitToolInPack, undefined);
    assert.equal(C.CRAFTYBOT_COPY.waitIngredientInPack, undefined);
    assert.doesNotMatch(RULES, /can't reach into your pack/);
  });
});
