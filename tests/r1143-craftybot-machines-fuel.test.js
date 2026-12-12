/**
 * #1143: Crafty Bot machine steps (Woodworker, Metalmaker, Fuelmaker, Blockmaker),
 * multi-branch ingredient planning, and fuel charged only for a real craft.
 *
 * Before this fix:
 * - doUseMachine was a no-op (matching Glitch's broken machine_base craftytaskingStart),
 *   so Wall Segment from planks and its four menu siblings (Ace of Spades, Class Axe,
 *   Spindle, Splendid Spindle) never finished.
 * - craftStep charged fuel before canCraftStep, burning 2,400 fuel per failed 16-Wall-Segment run.
 * - sequenceStep shrank shared fetch_ingredient counts with Math.min across branches (139/319 specs).
 * - nested specs squared spec.count on tool_wear / fuel_cost, breaking Alchemical Tongs mid-job.
 * - element-crushing held 'ore_grinder' under 'ore_grinder|grand_ol_grinder', so crafting an
 *   Ore Grinder counted the held tool as a second crafted copy.
 *
 * Run: node --test tests/r1143-craftybot-machines-fuel.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CRAFTYBOT,
  CRAFTYBOT_COPY,
  advanceCraftybot,
  buildSequence,
  costCheck,
  craftStep,
  craftybotSpec,
  craftybotView,
  createBot,
  createCraftybotState,
  kick,
  queueRemove,
  refuelFromCells,
  setCraftybotSpecs,
  setJobTotal,
} from '../public/js/craftybot.js?v=66088a11';
import { getToolCondition } from '../public/js/tools.js?v=a4443966';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = join(ROOT, 'public/assets/content/craftybot-specs.json');

let SPECS = {};

before(() => {
  SPECS = JSON.parse(readFileSync(CATALOG, 'utf8')).specs;
  setCraftybotSpecs(SPECS);
});

function groundWorld(stacks, log = []) {
  const usable = (s, opts = {}) => {
    if (s.count <= 0) return 0;
    if (opts.full > 0) return s.full ? s.count : 0;
    if (opts.toolWear > 0 && s.points) return s.points.filter((p) => p >= opts.toolWear).length;
    return s.count;
  };
  return {
    inLocation: true,
    count: (cls, opts = {}) => stacks
      .filter((s) => String(cls).split('|').includes(s.cls))
      .reduce((a, s) => a + usable(s, opts), 0),
    find: (cls, opts = {}) => stacks.find((s) => String(cls).split('|').includes(s.cls) && usable(s, opts) > 0) || null,
    take: (id, cls, n) => {
      const s = stacks.find((x) => x.id === id);
      if (!s || !String(cls).split('|').includes(s.cls)) return 0;
      const k = Math.min(n, s.count);
      s.count -= k;
      return k;
    },
    wear: (cls, n, id) => {
      const s = stacks.find((x) => x.id === id);
      if (!s?.points) return { broke: false };
      const i = s.points.findIndex((p) => p >= Math.max(1, n));
      const idx = i >= 0 ? i : s.points.findIndex((p) => p > 0);
      if (idx < 0) return { broke: false };
      if (s.points[idx] > n) {
        s.points[idx] -= n;
        return { broke: false };
      }
      s.points[idx] = 0;
      return { broke: true };
    },
    empty: () => {},
    drop: (cls, n, x) => stacks.push({ id: `d${stacks.length}`, cls, count: n, x }),
    give: () => {},
    imagination: () => {},
    prompt: (t) => log.push(`prompt:${t}`),
    say: (t) => log.push(`say:${t}`),
    sound() {},
    stopSound() {},
    fuelCell: () => null,
  };
}

function collectLeaves(spec, mult = 1, out = { items: {}, tools: new Set(), machines: new Set(), jars: {} }) {
  if (spec.tool?.class_tsid && spec.tool.class_tsid !== 'self') out.tools.add(spec.tool.class_tsid.split('|')[0]);
  if (spec.machine?.class_tsid) out.machines.add(spec.machine.class_tsid.split('|')[0]);
  for (const j of spec.full || []) {
    out.jars[j.class_tsid] = (out.jars[j.class_tsid] || 0) + Math.max(1, j.count) * (spec.count || 1) * mult;
  }
  if (!spec.ingredients || spec.ingredients.length === 0) {
    out.items[spec.class_tsid] = (out.items[spec.class_tsid] || 0) + (spec.count || 1) * mult;
  } else {
    for (const ing of spec.ingredients) collectLeaves(ing, mult, out);
  }
  return out;
}

function makeStacksForSpec(cls, qty = 1, { realTools = true } = {}) {
  const need = collectLeaves(SPECS[cls], qty);
  const stacks = [];
  let id = 0;
  for (const [c, n] of Object.entries(need.items)) stacks.push({ id: `i${id++}`, cls: c, count: n, x: 400 });
  for (const t of need.tools) {
    const cond = getToolCondition(null, t);
    const cap = realTools ? cond.capacity : 5000;
    stacks.push({ id: `t${id++}`, cls: t, count: 1, x: 450, points: cond.tracked ? [cap] : null });
  }
  for (const m of need.machines) stacks.push({ id: `m${id++}`, cls: m, count: 1, x: 600 });
  for (const [j, n] of Object.entries(need.jars)) stacks.push({ id: `j${id++}`, cls: j, count: n, x: 550, full: true });
  if (!need.tools.has('ore_grinder')) {
    stacks.push({ id: `g${id++}`, cls: 'ore_grinder', count: 1, x: 460, points: [realTools ? 100 : 5000] });
  }
  if (Object.keys(SPECS[cls].required_ingredients || {}).some((k) => k.startsWith('element_'))) {
    stacks.push({ id: 'r1', cls: 'sparkly', count: 500 * qty, x: 470 });
    stacks.push({ id: 'r2', cls: 'beryl', count: 500 * qty, x: 480 });
    stacks.push({ id: 'r3', cls: 'dullite', count: 500 * qty, x: 490 });
  }
  return stacks;
}

function runJob(stacks, cls, qty, { maxRounds = 6, roundMs = 3_600_000, refuel = true } = {}) {
  const log = [];
  const world = groundWorld(stacks, log);
  const bot = createBot(createCraftybotState(), 300, 'interior', 0);
  advanceCraftybot(bot, 2000, world);
  setJobTotal(bot, world, cls, qty);
  let t = 2000;
  for (let round = 0; round < maxRounds; round += 1) {
    const end = 2000 + (round + 1) * roundMs;
    for (; t < end; t += 2000) {
      advanceCraftybot(bot, t, world);
      if (bot.queue[0].crafted >= qty) return { bot, world, log };
    }
    if (refuel && bot.queue[0].halted) {
      refuelFromCells(bot, world, 6);
      kick(bot, world);
    }
  }
  return { bot, world, log };
}

describe('#1143 Crafty Bot machine steps and siblings', () => {
  it('repro: 16 Wall Segments from planks with Woodworker finishes and uses 2,400 fuel', () => {
    const stacks = [
      { id: 'p', cls: 'plank', count: 16 * 176, x: 400 },
      { id: 'b', cls: 'barnacle', count: 16 * 15, x: 450 },
      { id: 't', cls: 'construction_tool', count: 1, x: 500 },
      { id: 'g', cls: 'ore_grinder', count: 1, x: 520 },
      { id: 'w', cls: 'woodworker', count: 1, x: 600 },
    ];
    const { bot } = runJob(stacks, 'wall_segment', 16, { refuel: false });
    assert.equal(bot.queue[0].crafted, 16);
    assert.equal(bot.stats.fuelUsed, 16 * 150);
    assert.equal(bot.fuel, CRAFTYBOT.START_FUEL - 16 * 150);
    assert.equal(stacks[0].count, 0, 'all 2,816 planks consumed');
    assert.equal(stacks[1].count, 0, 'all 240 barnacles consumed');
  });

  it('all 4 menu siblings (Ace of Spades, Class Axe, Spindle, Splendid Spindle) complete from raw leaves with real tool wear', () => {
    for (const cls of ['ace_of_spades', 'class_axe', 'spindle', 'splendid_spindle']) {
      const stacks = makeStacksForSpec(cls, 1, { realTools: true });
      const { bot } = runJob(stacks, cls, 1);
      assert.equal(bot.queue[0].crafted, 1, `${cls} should finish 1/1`);
      assert.ok(bot.stats.fuelUsed > 0, `${cls} should burn its real craft fuel`);
    }
  });

  it('partial stock on a multi-branch job crafts the full batch stock covers (3 of 16 Wall Segments) and leaves 0 wasted', () => {
    const stacks = [
      { id: 'p', cls: 'plank', count: 3 * 176, x: 400 },
      { id: 'b', cls: 'barnacle', count: 16 * 15, x: 450 },
      { id: 't', cls: 'construction_tool', count: 1, x: 500 },
      { id: 'g', cls: 'ore_grinder', count: 1, x: 520 },
      { id: 'w', cls: 'woodworker', count: 1, x: 600 },
    ];
    const { bot } = runJob(stacks, 'wall_segment', 16, { maxRounds: 1, refuel: false });
    assert.equal(bot.queue[0].crafted, 3);
    assert.equal(bot.stats.fuelUsed, 3 * 150);
    assert.equal(stacks[0].count, 0, 'exact planks for 3 Wall Segments used');
    assert.equal(stacks[1].count, 13 * 15, 'only barnacles for 3 Wall Segments used');
    assert.equal(bot.queue[0].missing_ingredients.plank, 13 * 176);
  });

  it('without a Woodworker, Wall Segment from planks marks Woodworker missing, crafts 0, keeps planks and burns 0 fuel', () => {
    const stacks = [
      { id: 'p', cls: 'plank', count: 176, x: 400 },
      { id: 'b', cls: 'barnacle', count: 15, x: 450 },
      { id: 't', cls: 'construction_tool', count: 1, x: 500 },
      { id: 'g', cls: 'ore_grinder', count: 1, x: 520 },
    ];
    const { bot } = runJob(stacks, 'wall_segment', 1, { maxRounds: 1, refuel: false });
    assert.equal(bot.queue[0].crafted, 0);
    assert.equal(bot.stats.fuelUsed, 0);
    assert.equal(bot.fuel, CRAFTYBOT.START_FUEL);
    assert.equal(stacks[0].count, 176, 'planks untouched');
    assert.equal(bot.queue[0].missing_tools.woodworker, 6);
    const v = craftybotView(bot);
    assert.ok(v.jobs[0].components.some((c) => c.item_classes[0] === 'woodworker' && c.status === 'missing'));
  });

  it('with Boards, Wood Posts and Beams already on the floor, Wall Segment finishes without a Woodworker', () => {
    const stacks = [
      { id: 'bm', cls: 'beam', count: 1, x: 400 },
      { id: 'wp', cls: 'wood_post', count: 4, x: 410 },
      { id: 'bd', cls: 'board', count: 12, x: 420 },
      { id: 'b', cls: 'barnacle', count: 15, x: 450 },
      { id: 't', cls: 'construction_tool', count: 1, x: 500 },
      { id: 'g', cls: 'ore_grinder', count: 1, x: 520 },
    ];
    const { bot } = runJob(stacks, 'wall_segment', 1, { maxRounds: 1, refuel: false });
    assert.equal(bot.queue[0].crafted, 1);
    assert.equal(bot.stats.fuelUsed, 150);
  });

  it('in the pack, a machine job refuses with noMachinesInPack and burns 0 fuel', () => {
    const inv = { plank: 176, barnacle: 15, construction_tool: 1, ore_grinder: 1, woodworker: 1 };
    const log = [];
    const world = {
      inLocation: false,
      count: (cls) => String(cls).split('|').reduce((s, c) => s + (inv[c] || 0), 0),
      find: (cls) => {
        for (const c of String(cls).split('|')) if (inv[c] > 0) return { id: c, cls: c, x: 0 };
        return null;
      },
      take: (id, cls, n) => { const k = Math.min(n, inv[id] || 0); inv[id] -= k; return k; },
      wear: () => ({ broke: false }),
      drop: (cls, n) => { inv[cls] = (inv[cls] || 0) + n; },
      give: () => {},
      imagination() {},
      prompt: (t) => log.push(t),
      say: (t) => log.push(t),
      sound() {},
      stopSound() {},
    };
    const bot = createBot(createCraftybotState(), 0, 'pack', 0);
    advanceCraftybot(bot, 2000, world);
    setJobTotal(bot, world, 'wall_segment', 1);
    for (let t = 2000; t <= 30_000; t += 500) advanceCraftybot(bot, t, world);
    assert.equal(bot.queue[0].crafted, 0);
    assert.equal(bot.stats.fuelUsed, 0);
    assert.equal(bot.fuel, CRAFTYBOT.START_FUEL);
    assert.equal(inv.plank, 176, 'planks returned to pack');
    assert.ok(log.includes(CRAFTYBOT_COPY.noMachinesInPack));
  });
});

describe('#1143 fuel is charged only for a real craft', () => {
  it('craftStep skips and burns 0 fuel when a craft step is reached without its parts (even when fuel is low)', () => {
    const stacks = [
      { id: 'c', cls: 'cherry', count: 3, x: 400 },
      { id: 'm', cls: 'fruit_changing_machine', count: 1, x: 500 },
    ];
    const log = [];
    const world = groundWorld(stacks, log);
    const bot = createBot(createCraftybotState(), 300, 'interior', 0);
    bot.fuel = 1; // less than apple's fuel_cost of 3
    advanceCraftybot(bot, 2000, world);
    setJobTotal(bot, world, 'apple', 1);
    // Simulate ingredients vanishing before craftStep reaches the craft step.
    bot.queue[0].holder = {};
    const craftIdx = bot.queue[0].seq.findIndex((s) => s.type === 'craft');
    craftStep(bot, world, craftIdx);
    assert.equal(bot.fuel, 1, 'no fuel burned');
    assert.equal(bot.stats.fuelUsed, 0);
    assert.equal(bot.queue[0].halted, false, 'no false out-of-fuel halt on an uncraftable step');
    assert.equal(log.length, 0);
  });

  it('cancelling during the 3.4 s collapse before doCraft runs burns 0 fuel', () => {
    const stacks = [
      { id: 'c', cls: 'cherry', count: 3, x: 310 },
      { id: 'm', cls: 'fruit_changing_machine', count: 1, x: 320 },
    ];
    const world = groundWorld(stacks);
    const bot = createBot(createCraftybotState(), 300, 'interior', 0);
    advanceCraftybot(bot, 2000, world);
    setJobTotal(bot, world, 'apple', 1);
    for (let t = 2000; t <= 10_000 && bot.anim !== 'collapse'; t += 50) advanceCraftybot(bot, t, world);
    assert.equal(bot.anim, 'collapse');
    assert.equal(bot.fuel, CRAFTYBOT.START_FUEL, 'fuel not deducted yet during collapse');
    queueRemove(bot, world, 'apple', 1);
    assert.equal(bot.fuel, CRAFTYBOT.START_FUEL);
    assert.equal(bot.stats.fuelUsed, 0);
  });

  it('costCheck reports Woodworker fetch and craft steps for Wall Segment from planks', () => {
    const stacks = [
      { id: 'p', cls: 'plank', count: 176, x: 400 },
      { id: 'b', cls: 'barnacle', count: 15, x: 450 },
      { id: 't', cls: 'construction_tool', count: 1, x: 500 },
      { id: 'g', cls: 'ore_grinder', count: 1, x: 520 },
      { id: 'w', cls: 'woodworker', count: 1, x: 600 },
    ];
    const plan = costCheck(groundWorld(stacks), 'wall_segment', 1);
    assert.equal(plan.fuel_cost, 150);
    assert.ok(plan.components.some((c) => c.type === 'fetch' && c.item_classes[0] === 'woodworker'));
    assert.ok(plan.components.some((c) => c.type === 'craft' && c.tool_class === 'woodworker'));
  });
});

describe('#1143 full catalog audit: all 319 Crafty Bot specs', () => {
  it('every spec finishes cleanly from raw leaf ingredients (including multi-branch & Ore Grinder)', () => {
    const failed = [];
    for (const cls of Object.keys(SPECS)) {
      if (!SPECS[cls].ingredients) continue;
      const stacks = makeStacksForSpec(cls, 1, { realTools: true });
      const { bot } = runJob(stacks, cls, 1, { maxRounds: 2, roundMs: 3_600_000, refuel: true });
      if (bot.queue[0].crafted !== 1) failed.push(`${cls}:${bot.queue[0].crafted}`);
    }
    assert.deepEqual(failed, []);
  });

  it('every spec burns 0 fuel and crafts 0 when short one required ingredient', () => {
    const burned = [];
    for (const cls of Object.keys(SPECS)) {
      if (!SPECS[cls].ingredients) continue;
      const stacks = makeStacksForSpec(cls, 1, { realTools: false }).filter((s) => !['r1', 'r2', 'r3'].includes(s.id));
      const firstIng = stacks.find((s) => s.id.startsWith('i'));
      if (firstIng) firstIng.count = Math.max(0, firstIng.count - 1);
      const { bot } = runJob(stacks, cls, 1, { maxRounds: 1, roundMs: 120_000, refuel: false });
      if (bot.stats.fuelUsed > 0 || bot.queue[0].crafted > 0) burned.push(`${cls}:crafted=${bot.queue[0].crafted},fuel=${bot.stats.fuelUsed}`);
    }
    assert.deepEqual(burned, []);
  });
});

describe('#1143 Crafty Bot sees placed home machines (home-machines-feature)', () => {
  it('finds an assembled Woodworker standing in the house, ignores a loose stand, and crafts Wall Segment', async () => {
    const { craftybotFeature } = await import('../public/js/features/craftybot-feature.js?v=6a51f768');
    const { homesFeature } = await import('../public/js/features/homes-feature.js?v=aa2f57ed');
    const { homeMachinesFeature } = await import('../public/js/features/home-machines-feature.js?v=f62578e1');

    homesFeature.restore({ decor: { starterKit: true, placed: [] } });
    homeMachinesFeature._reset();
    homeMachinesFeature.restore({
      machines: [
        { id: 'hm-0000000000000001', classTsid: 'woodworker', place: 'house', rx: 220, fuel: 50, step: 4, loose: false },
        { id: 'hm-0000000000000002', classTsid: 'metalmaker', place: 'house', rx: 500, fuel: 0, step: 2, loose: true },
      ],
    });
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300 });
    const engine = {
      inv: {},
      pc: { xp: 0, imagination: 0 },
      toolState: {},
      groundY: 620,
      droppedItems: {
        version: 1,
        nextId: 20,
        streets: {
          RH_HOME_INT: [
            { id: 'p', streetTsid: 'RH_HOME_INT', classTsid: 'plank', count: 176, x: 350, y: 620 },
            { id: 'b', streetTsid: 'RH_HOME_INT', classTsid: 'barnacle', count: 15, x: 360, y: 620 },
            { id: 't', streetTsid: 'RH_HOME_INT', classTsid: 'construction_tool', count: 1, x: 370, y: 620 },
            { id: 'g', streetTsid: 'RH_HOME_INT', classTsid: 'ore_grinder', count: 1, x: 380, y: 620 },
          ],
        },
      },
      query(name, ...args) {
        if (name === 'craftybotHomeMachines') return homeMachinesFeature.craftybotHomeMachines(...args);
        return null;
      },
      learnedSkills: [],
      questState: { completed: [] },
      unlockedAchievements: [],
      param: () => null,
      save() {}, refreshPack() {}, refreshHomeScene() {}, droppedItemsChanged() {},
      pushActivity() {}, prompt() {}, say() {}, toast() {}, setData() {}, playSound() {},
    };

    const world = craftybotFeature._world(engine);
    assert.equal(world.count('woodworker'), 1, 'assembled placed Woodworker counted');
    assert.equal(world.count('metalmaker'), 0, 'unassembled loose machine ignored');
    const found = world.find('woodworker');
    assert.ok(found && found.id === 'hm:hm-0000000000000001');
    assert.equal(world.take(found.id, 'woodworker', 1), 0, 'placed machine can never be picked up as an ingredient');

    const bot = createBot(createCraftybotState(), 300, 'interior', 0);
    advanceCraftybot(bot, 2000, world);
    setJobTotal(bot, world, 'wall_segment', 1);
    for (let t = 2000; t < 3_600_000 && bot.queue[0].crafted < 1; t += 2000) advanceCraftybot(bot, t, world);
    assert.equal(bot.queue[0].crafted, 1, 'Wall Segment finishes using the placed home Woodworker');
    assert.equal(bot.stats.fuelUsed, 150);
    homeMachinesFeature._reset();
  });
});
