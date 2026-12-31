/**
 * Craftybot: the job catalog build, the step planner, fuel, crystals, the
 * queue and the delivery box, against items/npc_crafty_bot.js,
 * utils/craftytasking.js and items/catalog_craftytasking.js numbers.
 * Run: node --test tests/craftybot.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CRAFTYBOT,
  CRAFTYBOT_BOX,
  CRAFTYBOT_COPY,
  advanceCraftybot,
  buildSequence,
  collectJob,
  costCheck,
  craftybotSpec,
  craftybotView,
  createBot,
  createCraftybotState,
  elementSpec,
  installCrystalCheck,
  kick,
  normalizeCraftybotState,
  queueAdd,
  queueRemove,
  queueSizeMax,
  refuelCheck,
  refuelFromCells,
  setCraftybotSpecs,
  setJobTotal,
  setPaused,
  serializeCraftybotState,
} from '../public/js/craftybot.js?v=b6c0ba8b';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const CATALOG = join(PUBLIC, 'assets/content/craftybot-specs.json');

function packWorld(inv, log = []) {
  return {
    inLocation: false,
    count: (cls) => String(cls).split('|').reduce((s, c) => s + (inv[c] || 0), 0),
    find: (cls) => {
      for (const c of String(cls).split('|')) if (inv[c] > 0) return { id: c, cls: c, x: 0 };
      return null;
    },
    take: (id, cls, n) => {
      const k = Math.min(n, inv[id] || 0);
      inv[id] = (inv[id] || 0) - k;
      return k;
    },
    wear: () => ({ broke: false }),
    drop: (cls, n) => {
      inv[cls] = (inv[cls] || 0) + n;
    },
    give: (cls, n) => {
      inv[cls] = (inv[cls] || 0) + n;
    },
    imagination: (n) => log.push(`img ${n}`),
    prompt: (t) => log.push(`prompt ${t}`),
    say: (t) => log.push(`say ${t}`),
    sound: (k) => log.push(`sound ${k}`),
  };
}

function groundWorld(stacks, log = []) {
  return {
    inLocation: true,
    count: (cls) => stacks.filter((s) => String(cls).split('|').includes(s.cls)).reduce((a, s) => a + s.count, 0),
    find: (cls) => stacks.find((s) => String(cls).split('|').includes(s.cls) && s.count > 0) || null,
    take: (id, cls, n) => {
      const s = stacks.find((x) => x.id === id);
      if (!s) return 0;
      const k = Math.min(n, s.count);
      s.count -= k;
      return k;
    },
    wear: () => ({ broke: false }),
    drop: (cls, n, x) => stacks.push({ id: `d${stacks.length}`, cls, count: n, x }),
    give: () => {},
    imagination: (n) => log.push(`img ${n}`),
    prompt: (t) => log.push(`prompt ${t}`),
    say: (t) => log.push(`say ${t}`),
    sound: (k) => log.push(`sound ${k}`),
    stopSound() {},
    fuelCell: () => stacks.find((s) => s.cls === 'fuel_cell' && s.count > 0) || null,
  };
}

/** Run the bot's timers forward in small steps; returns the time at which `until` held. */
function runUntil(bot, world, from, until, { stepMs = 100, maxMs = 600_000 } = {}) {
  for (let t = from; t <= from + maxMs; t += stepMs) {
    advanceCraftybot(bot, t, world);
    if (until(t)) return t;
  }
  return null;
}

before(() => {
  setCraftybotSpecs(JSON.parse(readFileSync(CATALOG, 'utf8')).specs);
});

describe('craftybot catalog build (build-craftybot.mjs)', () => {
  it('is current and keeps the 350 queueable specs (319 GSJS + 29 late-Glitch cooking + Bog Sac Powder + Pocket-Size Potion)', () => {
    execFileSync(process.execPath, [join(ROOT, 'build-craftybot.mjs'), '--check'], { cwd: ROOT });
    const json = JSON.parse(readFileSync(CATALOG, 'utf8'));
    assert.equal(json.coverage.sourceSpecs, 1162);
    assert.equal(json.coverage.queueable, 350);
    assert.equal(Object.keys(json.specs).length, 350);
    assert.ok(json.coverage.menu >= 285, `menu jobs ${json.coverage.menu}`);
  });

  it('keeps catalog_craftytasking.js numbers: Apple is 3 Cherries, 2300 ms, 3 fuel, recipe 112', () => {
    const apple = craftybotSpec('apple');
    assert.equal(apple.recipe_id, '112');
    assert.equal(apple.fuel_cost, 3);
    assert.equal(apple.tool.class_tsid, 'fruit_changing_machine');
    assert.equal(apple.tool.wait_ms, 2300);
    assert.deepEqual(apple.ingredients.map((i) => [i.class_tsid, i.count]), [['cherry', 3]]);
    const blender = craftybotSpec('blender');
    assert.equal(blender.tool.wait_ms, 10300);
    assert.equal(blender.required_ingredients.element_red, 60);
  });
});

describe('npc_crafty_bot.js instance props', () => {
  it('starts with 3000 fuel, 3 of 9 crystals and 1000 crystal hit points', () => {
    const bot = createBot(createCraftybotState(), 300, 'street', 0);
    assert.equal(bot.fuel, 3000);
    assert.equal(bot.crystals, 3);
    assert.equal(bot.slots, 9);
    assert.equal(bot.crystalHp, 1000);
    assert.equal(CRAFTYBOT.MAX_FUEL, 3000);
    assert.equal(CRAFTYBOT.FUEL_PER_CELL, 500);
    assert.equal(CRAFTYBOT.WALK_SPEED, 70);
  });

  it('queueSizeMax doubles 5 per crystal and is 0 with none', () => {
    const bot = createCraftybotState();
    for (const [n, max] of [[0, 0], [1, 10], [3, 40], [9, 2560]]) {
      bot.crystals = n;
      assert.equal(queueSizeMax(bot), max);
    }
  });

  it('refuse refuel at a full tank and crystals past 9 slots, with the source copy', () => {
    const bot = createBot(createCraftybotState(), 0, 'pack', 0);
    assert.deepEqual(refuelCheck(bot, 3), { ok: false, msg: 'No more fuel is needed.' });
    bot.fuel = 10;
    assert.deepEqual(refuelCheck(bot, 0), { ok: false, msg: "You don't have any fuel cells." });
    assert.equal(installCrystalCheck(bot, 0).msg, "You don't have any Crystals.");
    bot.crystals = 9;
    assert.equal(installCrystalCheck(bot, 5).msg, 'No more Crystals can be installed.');
  });

  it('saves and restores the whole bot, queue and timers included', () => {
    const inv = { cherry: 9, fruit_changing_machine: 1 };
    const world = packWorld(inv);
    const bot = createBot(createCraftybotState(), 0, 'pack', 1000);
    advanceCraftybot(bot, 2000, world);
    setJobTotal(bot, world, 'apple', 3);
    const copy = normalizeCraftybotState(serializeCraftybotState(bot));
    assert.equal(copy.queue.length, 1);
    assert.equal(copy.queue[0].item, 'apple');
    assert.deepEqual(Object.keys(copy.timers).sort(), Object.keys(bot.timers).sort());
  });
});

describe('a job in the pack (no walking)', () => {
  it('crafts what the pack allows, burns fuel and crystal points, then Collect hands the items over', () => {
    const inv = { cherry: 10, fruit_changing_machine: 1 };
    const world = packWorld(inv);
    const bot = createBot(createCraftybotState(), 0, 'pack', 1000);
    advanceCraftybot(bot, 2500, world);
    assert.equal(setJobTotal(bot, world, 'apple', 4), 0);
    const seq = bot.queue[0].seq;
    assert.deepEqual(seq.map((s) => s.type), ['fetch_ingredient', 'fetch_tool', 'craft', 'craft_complete']);
    const craft = seq[2].data;
    assert.deepEqual(craft.count, [3]); // floor(10 / 3)
    assert.equal(craft.duration, 3 * 2300);
    assert.equal(craft.fuel_cost, 9);
    const done = runUntil(bot, world, 2500, () => bot.queue[0].crafted === 3);
    assert.ok(done, 'three apples');
    assert.equal(bot.fuel, 3000 - 9);
    assert.equal(bot.crystalHp, 997);
    assert.equal(inv.cherry, 1);
    const v = craftybotView(bot);
    assert.equal(v.jobs[0].done, 3);
    assert.equal(v.jobs[0].total, 4);
    assert.equal(collectJob(bot, world, 'apple', 3), 3);
    assert.equal(inv.apple, 3);
    assert.equal(bot.queue[0].count, 1);
    assert.equal(bot.queue[0].crafted, 0);
  });

  it('pausing stops the job and resuming carries on', () => {
    const inv = { cherry: 3, fruit_changing_machine: 1 };
    const world = packWorld(inv);
    const bot = createBot(createCraftybotState(), 0, 'pack', 0);
    advanceCraftybot(bot, 1500, world);
    setJobTotal(bot, world, 'apple', 1);
    setPaused(bot, world, 'apple', true);
    runUntil(bot, world, 1500, () => false, { maxMs: 30_000, stepMs: 500 });
    assert.equal(bot.queue[0].crafted, 0);
    setPaused(bot, world, 'apple', false);
    assert.ok(runUntil(bot, world, 32_000, () => bot.queue[0].crafted === 1));
  });
});

describe('a job on the home street (walking, collapsing, crafting)', () => {
  it('walks at 70 px/s, folds for 3.4 s, crafts for 2300 ms an Apple, and unfolds', () => {
    const stacks = [{ id: 'c', cls: 'cherry', count: 9, x: 410 }, { id: 'm', cls: 'fruit_changing_machine', count: 1, x: 900 }];
    const log = [];
    const world = groundWorld(stacks, log);
    const bot = createBot(createCraftybotState(), 200, 'street', 0);
    advanceCraftybot(bot, 2000, world);
    setJobTotal(bot, world, 'apple', 3);
    assert.equal(bot.craftState, 'fetch');
    assert.equal(bot.move.toX, 410);
    assert.equal(bot.move.endAt - bot.move.startAt, (210 / 70) * 1000);
    const collapseAt = runUntil(bot, world, 2000, () => bot.anim === 'collapse', { stepMs: 50 });
    // 3 s to the Cherries, 1.5 s after picking them up (onDonePathing), 7 s to the machine.
    assert.ok(Math.abs(collapseAt - (2000 + 3000 + 1500 + 7000)) <= 100, `collapse at ${collapseAt}`);
    const craftAt = runUntil(bot, world, collapseAt, () => bot.anim === 'craft', { stepMs: 50 });
    assert.ok(Math.abs(craftAt - collapseAt - CRAFTYBOT.COLLAPSE_MS) <= 50);
    const doneAt = runUntil(bot, world, craftAt, () => bot.queue[0].crafted === 3, { stepMs: 50 });
    // Craft 6900 ms, craftEnd 2 s, expand 2.6 s.
    assert.ok(Math.abs(doneAt - craftAt - (6900 + 2000 + 2600)) <= 100, `done ${doneAt - craftAt}`);
    assert.deepEqual(log.filter((l) => l.startsWith('sound CRAFTYBOT')).map((l) => l.slice(6)), [
      'CRAFTYBOT_WALK', 'CRAFTYBOT_WALK', 'CRAFTYBOT_COLLAPSE', 'CRAFTYBOT_CRAFT_START', 'CRAFTYBOT_CRAFT_END', 'CRAFTYBOT_EXPAND',
    ]);
    assert.equal(stacks[0].count, 0);
  });

  it('removing the running job drops what it holds back on the ground', () => {
    const stacks = [{ id: 'c', cls: 'cherry', count: 9, x: 300 }, { id: 'm', cls: 'fruit_changing_machine', count: 1, x: 2000 }];
    const world = groundWorld(stacks);
    const bot = createBot(createCraftybotState(), 280, 'street', 0);
    advanceCraftybot(bot, 2000, world);
    setJobTotal(bot, world, 'apple', 3);
    runUntil(bot, world, 2000, () => bot.move && bot.move.toX === 2000);
    queueRemove(bot, world, 'apple', 3);
    assert.equal(bot.queue.length, 0);
    const dropped = stacks.filter((s) => s.id.startsWith('d'));
    assert.deepEqual(dropped.map((s) => [s.cls, s.count]), [['cherry', 9]]);
  });
});

describe('fuel and crystals', () => {
  it('halts with the source prompt when the tank cannot pay a step, and a Fuel Cell (+500) resumes it', () => {
    const inv = { cherry: 9, fruit_changing_machine: 1 };
    const log = [];
    const world = packWorld(inv, log);
    const bot = createBot(createCraftybotState(), 0, 'pack', 0);
    bot.fuel = 6;
    advanceCraftybot(bot, 1500, world);
    setJobTotal(bot, world, 'apple', 3);
    runUntil(bot, world, 1500, () => bot.queue[0].halted);
    assert.ok(log.includes(`prompt ${CRAFTYBOT_COPY.outOfFuel}`));
    assert.equal(CRAFTYBOT_COPY.outOfFuel, 'Your Crafty Bot has run out of fuel. All active jobs have been halted.');
    assert.equal(craftybotView(bot).jobs[0].status.txt, 'Job Halted: needs 9 fuel');
    refuelFromCells(bot, world, 1);
    // +500, and the halted craft step runs again at once and pays its 9.
    assert.equal(bot.fuel, 6 + 500 - 9);
    assert.equal(bot.queue[0].halted, false);
    assert.ok(runUntil(bot, world, 20_000, () => bot.queue[0].crafted === 3));
    assert.equal(bot.fuel, 497);
  });

  it('burns one crystal hit point per item and loses a crystal at zero', () => {
    const inv = { cherry: 9, fruit_changing_machine: 1 };
    const log = [];
    const world = packWorld(inv, log);
    const bot = createBot(createCraftybotState(), 0, 'pack', 0);
    bot.crystalHp = 2;
    advanceCraftybot(bot, 1500, world);
    setJobTotal(bot, world, 'apple', 3);
    runUntil(bot, world, 1500, () => bot.queue[0].crafted === 3);
    assert.equal(bot.crystals, 2);
    assert.equal(bot.crystalHp, 1000);
    assert.ok(log.includes('say A crystal has burnt out.'));
    assert.equal(queueSizeMax(bot), 20);
  });

  it('refuses jobs past the queue size and with no crystals', () => {
    const world = packWorld({});
    const bot = createBot(createCraftybotState(), 0, 'pack', 0);
    bot.crystals = 0;
    assert.equal(queueAdd(bot, world, 'apple', 1), null);
    bot.crystals = 1; // 10
    assert.equal(queueAdd(bot, world, 'apple', 25), 0);
    assert.equal(bot.queue[0].count, 10);
    assert.equal(queueAdd(bot, world, 'orange', 1), null);
  });

  it('a kick clears halts, pauses and locks', () => {
    const world = packWorld({});
    const bot = createBot(createCraftybotState(), 0, 'pack', 0);
    queueAdd(bot, world, 'apple', 1);
    Object.assign(bot.queue[0], { halted: true, paused: true, locked: true });
    kick(bot, world);
    assert.deepEqual([bot.queue[0].halted, bot.queue[0].paused, bot.queue[0].locked], [false, false, false]);
  });
});

describe('the planner (utils/craftytasking.js)', () => {
  it('craftybot_cost: two Apples use 6 fuel; with 2 Cherries it lists 4 missing and costs what it can make (0)', () => {
    const ready = costCheck(packWorld({ cherry: 6, fruit_changing_machine: 1 }), 'apple', 2);
    assert.equal(ready.fuel_cost, 6);
    const short = costCheck(packWorld({ cherry: 2, fruit_changing_machine: 1 }), 'apple', 2);
    assert.equal(short.fuel_cost, 0);
    const fetch = short.components.find((c) => c.item_classes[0] === 'cherry');
    assert.deepEqual([fetch.counts[0], fetch.counts_missing[0], fetch.status], [6, 4, 'missing']);
  });

  it('chains sub-recipes: a Sammich fetches grain and spice and makes its bun first', () => {
    const seq = buildSequence(packWorld({}), craftybotSpec('sammich'), 1, {});
    const crafts = seq.filter((s) => s.type === 'craft').map((s) => s.data.class_id[0]);
    assert.ok(crafts.includes('bun'));
    assert.equal(crafts[crafts.length - 1], 'sammich');
    assert.equal(seq[seq.length - 1].type, 'craft_complete');
  });

  it('crushes the cheapest rocks for elements (beryl gives 4 blue, 20 red, 2 green)', () => {
    const world = packWorld({ beryl: 5, dullite: 0, sparkly: 0 });
    const spec = elementSpec(world, { element_red: 60 });
    assert.deepEqual(spec.ingredients.map((r) => [r.class_tsid, r.count, r.red_elements, r.blue_elements, r.green_elements]), [['beryl', 3, 60, 12, 6]]);
    // duration 2 + 100 + n * 200 (n <= 10)
    assert.equal(spec.ingredients[0].wait_ms, 702);
  });
});

describe('an element job: crushing rocks on the way to Copper', () => {
  it('fetches the cheapest rocks, crushes them with the grinder at its own yield, smelts, and makes Copper', () => {
    const inv = { beryl: 3, dullite: 4, metal_rock: 5, ore_grinder: 1, smelter: 1, alchemical_tongs: 1 };
    const world = packWorld(inv);
    const bot = createBot(createCraftybotState(), 0, 'pack', 0);
    advanceCraftybot(bot, 1500, world);
    setJobTotal(bot, world, 'copper', 1);
    const crush = bot.queue[0].seq.filter((s) => s.type === 'craft' && s.data.tool === 'ore_grinder|grand_ol_grinder');
    assert.deepEqual(crush.map((s) => [s.data.ingredient_class[0], s.data.count]), [['beryl', [60, 12, 6]], ['dullite', [15, 24]]]);
    assert.deepEqual(crush.map((s) => s.data.fuel_cost), [1, 1]);
    assert.ok(runUntil(bot, world, 1500, () => bot.queue[0].crafted === 1, { stepMs: 200 }));
    assert.deepEqual([inv.beryl, inv.dullite, inv.metal_rock], [0, 1, 0]);
  });
});

describe('delivery and wiring', () => {
  it('keeps the read_label_craftybot conversation and the box spot', () => {
    assert.equal(CRAFTYBOT_BOX.beats.length, 5);
    assert.equal(CRAFTYBOT_BOX.beats[0].text, "Special 'End-of-Ur' delivery.");
    assert.equal(CRAFTYBOT_BOX.beats[4].text, 'Just open this box to let him loose.');
    assert.equal(CRAFTYBOT.BOX_OFFSET_X, -124);
    assert.equal(CRAFTYBOT.OPEN_DELAY_MS, 750);
    assert.equal(CRAFTYBOT_COPY.created, 'All hail the Craftybot.');
  });

  it('G232: the box comes in the house, 124 px left of the yard rock, on the yard ground (location.js 128-156)', () => {
    const loc = join(PUBLIC, '../../glitch-GameServerJS/locations/location.js');
    if (existsSync(loc)) {
      const src = readFileSync(loc, 'utf8');
      assert.match(src, /if \(!this\.is_public && pc == this\.owner\)\{\s*\/\/ In their house[\s\S]*?var magic_rock = this\.findFirst\('magic_rock'\);[\s\S]*?createAndReturnItem\('butler_box', 1, point\.x-124, point\.y/);
    }
    const feature = readFileSync(join(PUBLIC, 'js/features/craftybot-feature.js'), 'utf8');
    assert.match(feature, /if \(room === 'interior' && view\.floor === 0 && !bot\.owned && engine\.homeContext\?\.\(\)\.owned\) \{\s*view\.box = spawnBox\(engine\);/);
    assert.match(feature, /createBot\(bot, pendingOpenX, 'interior', t\);/);
    assert.match(feature, /t\.classId === 'magic_rock' && t\.state\?\.room === 'yard'/);
    assert.match(feature, /if \(room === 'interior' && currentFloor\(engine\) === 0 && x < houseLeftX\(\)\) return BACK_YARD_GROUND_Y;/);
  });

  it('G253: the bot, pack and fuel demos start where the box opens the bot, in the house', () => {
    const feature = readFileSync(join(PUBLIC, 'js/features/craftybot-feature.js'), 'utf8');
    const demo = feature.slice(feature.indexOf('function demoSetup('), feature.indexOf('function autoplayStep('));
    assert.match(demo, /createBot\(bot, boxX\(engine\), kind === 'pack' \? 'pack' : 'interior', t\);/);
    assert.match(demo, /state\.streets\[HOME_INTERIOR_TSID\]/);
    assert.match(demo, /y: groundYAt\(engine, x, 'interior'\)/);
    assert.ok(!demo.includes('HOME_STREET_TSID'), 'nothing is dropped on the home street');
    assert.ok(!feature.includes('streetDemoX'));
    const links = readFileSync(join(PUBLIC, '../tools/restoration/play-links.mjs'), 'utf8');
    assert.match(links, /craftybot: `\$\{BASE\}&homedemo=interior&homex=-200&craftybotdemo=bot`/);
  });

  it('registers the feature and ships its art and sounds', () => {
    const index = readFileSync(join(PUBLIC, 'js/features/index.js'), 'utf8');
    assert.match(index, /craftybot-feature\.js\?v=[0-9a-f]{8}'; FEATURES\.push\(craftybotFeature\)/);
    for (const f of ['idle0', 'walk', 'collapse', 'craftStart', 'craftEnd', 'expand', 'sleepMode', 'peek']) {
      assert.ok(existsSync(join(PUBLIC, `assets/sprites/craftybot/craftybot_${f}.webp`)), f);
    }
    assert.ok(existsSync(join(PUBLIC, 'assets/sprites/craftybot/butler_box_craftybot.webp')));
    assert.ok(existsSync(join(PUBLIC, 'assets/sprites/icons/npc_crafty_bot.webp')));
    const keys = JSON.parse(readFileSync(join(PUBLIC, 'assets/content/sound-keys.json'), 'utf8')).keys;
    for (const k of ['CRAFTYBOT_WALK', 'CRAFTYBOT_COLLAPSE', 'CRAFTYBOT_EXPAND', 'CRAFTYBOT_CRAFT_START', 'CRAFTYBOT_CRAFT_END', 'CRAFTYBOT_KICK', 'CRAFTYBOT_PEEK']) {
      assert.ok(keys[k]?.file, k);
    }
  });
});

describe('craftybot feature: the ingredient source and the job menu', async () => {
  // The feature imports these with their browser cache tags; load the same module instances.
  const { craftybotFeature } = await import('../public/js/features/craftybot-feature.js?v=fa8355cf');
  const { homesFeature } = await import('../public/js/features/homes-feature.js?v=e0668788');
  const cbMod = await import('../public/js/craftybot.js?v=b6c0ba8b');
  const making = await import('../public/js/making.js?v=ae0187e4');

  function fakeEngine(extra = {}) {
    return {
      inv: {},
      pc: { xp: 0, imagination: 0 },
      toolState: {},
      groundY: 620,
      droppedItems: { version: 1, nextId: 10, streets: {} },
      learnedSkills: [],
      questState: { completed: [] },
      unlockedAchievements: [],
      param: () => null,
      save() {},
      refreshPack() {},
      refreshHomeScene() {},
      droppedItemsChanged() {},
      ...extra,
    };
  }

  it('fetches from Storage Display Boxes before the floor indoors, and from the floor outdoors', () => {
    cbMod.setCraftybotSpecs(JSON.parse(readFileSync(CATALOG, 'utf8')).specs);
    homesFeature.restore({ decor: { starterKit: true, placed: [{ id: 7, classTsid: 'bag_furniture_sdb', x: 900, y: 560, display: { classTsid: 'cherry', count: 5 } }] } });
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300 });
    const engine = fakeEngine();
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'cherry', count: 4, x: 320, y: 620 }];
    const world = craftybotFeature._world(engine);
    assert.equal(world.inLocation, true);
    assert.equal(world.count('cherry'), 9);
    // findItem: SDBs first even though the floor stack is nearer.
    const sdbX = homesFeature._state().houseDecor.placed[0].x;
    assert.deepEqual(world.find('cherry'), { id: 'sdb:7', cls: 'cherry', x: sdbX });
    assert.equal(world.take('sdb:7', 'cherry', 3), 3);
    assert.equal(homesFeature._state().houseDecor.placed[0].display.count, 2);
    assert.equal(world.take('world-item-3', 'cherry', 9), 4);
    assert.equal(engine.droppedItems.streets.RH_HOME_INT, undefined);
    world.drop('apple', 2, 333);
    assert.deepEqual(engine.droppedItems.streets.RH_HOME_INT.map((r) => [r.classTsid, r.count, r.x]), [['apple', 2, 333]]);
    craftybotFeature.restore({ owned: true, where: 'street', x: 300 });
    const street = craftybotFeature._world(engine);
    assert.equal(street.count('cherry'), 0, 'the street does not see the house');
  });

  it('ticket 85: indoors it also sees what the cabinets hold (find_items_including_bags), tools with their own wear', () => {
    cbMod.setCraftybotSpecs(JSON.parse(readFileSync(CATALOG, 'utf8')).specs);
    const contents = Array(32).fill(null);
    contents[2] = { classTsid: 'milk_butterfly', count: 5 };
    contents[4] = { classTsid: 'knife_and_board', count: 1, points: [0] };
    contents[5] = { classTsid: 'knife_and_board', count: 1, points: [40] };
    homesFeature.restore({ decor: { starterKit: true, placed: [{ id: 9, classTsid: 'bag_furniture_cabinet', x: 700, y: 560, contents }] } });
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300 });
    const engine = fakeEngine();
    const world = craftybotFeature._world(engine);
    assert.equal(world.count('milk_butterfly'), 5);
    assert.equal(world.count('knife_and_board', { toolWear: 1 }), 1, 'the broken copy does not count');
    assert.equal(world.count('knife_and_board', { toolWear: 50 }), 0);
    // The Cheese Plate job of the report: 3 Butterfly Milks and a Knife & Board, nothing missing.
    const seq = buildSequence(world, craftybotSpec('cheese_plate'), 1);
    const last = seq[seq.length - 1].data;
    assert.deepEqual(last.missing_ingredients, {});
    assert.deepEqual(last.missing_tools, {});
    const cab = homesFeature._state().houseDecor.placed[0];
    assert.equal(world.find('milk_butterfly').id, 'cab:9:2');
    assert.equal(world.take('cab:9:2', 'milk_butterfly', 3), 3);
    assert.equal(cab.contents[2].count, 2);
    assert.equal(world.take('cab:9:2', 'milk_butterfly', 9), 2);
    assert.equal(cab.contents[2], null);
    assert.equal(world.find('knife_and_board', { toolWear: 1 }).id, 'cab:9:5');
    assert.deepEqual(world.wear('knife_and_board', 1, 'cab:9:5'), { broke: false });
    assert.deepEqual(cab.contents[5].points, [39], 'the working copy in the cabinet wears, not the pack tool');
    assert.deepEqual(cab.contents[4].points, [0]);
    craftybotFeature.restore({ owned: true, where: 'pack' });
    assert.equal(craftybotFeature._world(fakeEngine()).count('milk_butterfly'), 0, 'from the pack it sees only the pack');
  });

  it('G1249 (#669): from floor 3 it reaches the whole house, as Glitch\'s findItem searched the one location (npc_crafty_bot.js 1885-1932)', () => {
    const src = readFileSync(join(PUBLIC, '../../glitch-GameServerJS/items/npc_crafty_bot.js'), 'utf8').split('\n');
    assert.match(src[1906], /container = this\.getLocation\(\);/);
    assert.match(src[1920], /container\.find_items_including_bags\(find_item, find_args\)/);
    assert.match(src[2210], /this\.apiFindPath\(container\.x, this\.y, 0, 'onPathing'\)/, 'it walks to the x at its own y');
    cbMod.setCraftybotSpecs(JSON.parse(readFileSync(CATALOG, 'utf8')).specs);
    const sdb = (id, x, cls, count) => ({ id, classTsid: 'bag_furniture_sdb', x, y: 560, display: { classTsid: cls, count } });
    homesFeature.restore({
      decor: { starterKit: true, placed: [sdb(7, 900, 'cherry', 5)] },
      floors: { upper: [{ placed: [sdb(7, 500, 'cherry', 2)] }, { placed: [sdb(3, 200, 'apple', 6)] }], links: [] },
    });
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 2, x: 300 });
    const engine = fakeEngine();
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-3', streetTsid: 'RH_HOME_INT', classTsid: 'cherry', count: 4, x: 1320, y: 620 }];
    engine.droppedItems.streets.RH_HOME_FLOOR_1 = [{ id: 'world-item-4', streetTsid: 'RH_HOME_FLOOR_1', classTsid: 'plum', count: 3, x: 640, y: 620 }];
    const world = craftybotFeature._world(engine);
    assert.equal(world.count('cherry'), 11, 'every floor\'s boxes and stacks');
    assert.equal(world.count('apple'), 6);
    assert.equal(world.count('plum'), 3);
    // Each at its room x on the bot's own floor (an upper floor starts at x 0; the ground floor past the back yard).
    const x0 = homesFeature.roomWorldX();
    const appleX = homesFeature._state().floors.upper[1].placed[0].x;
    const cherryUpX = homesFeature._state().floors.upper[0].placed[0].x;
    const cherryGroundX = homesFeature._state().houseDecor.placed[0].x;
    assert.deepEqual(world.find('apple'), { id: 'sdb:3@2', cls: 'apple', x: appleX });
    assert.deepEqual(world.find('plum'), { id: 'world-item-4', cls: 'plum', x: 640 });
    assert.ok(Math.abs(cherryUpX - 300) < Math.abs(cherryGroundX - 300));
    assert.equal(world.find('cherry').id, 'sdb:7@1', 'boxes first, the nearest: the second floor\'s');
    assert.equal(world.take('sdb:7@1', 'cherry', 9), 2);
    assert.equal(homesFeature._state().floors.upper[0].placed[0].display, undefined);
    assert.equal(homesFeature._state().houseDecor.placed[0].display.count, 5, 'the ground floor\'s box with the same id is another box');
    assert.deepEqual(world.find('cherry'), { id: 'sdb:7', cls: 'cherry', x: cherryGroundX });
    assert.equal(world.take('world-item-3', 'cherry', 9), 4, 'a stack on the ground floor');
    assert.equal(engine.droppedItems.streets.RH_HOME_INT, undefined);
    assert.equal(world.take('world-item-4', 'plum', 1), 1, 'a stack on the second floor');
    assert.equal(engine.droppedItems.streets.RH_HOME_FLOOR_1[0].count, 2);
    // What it puts down lands on its own floor.
    world.drop('apple', 2, 333);
    assert.deepEqual(engine.droppedItems.streets.RH_HOME_FLOOR_2.map((r) => [r.classTsid, r.count, r.x]), [['apple', 2, 333]]);
    // The ground floor is as it was: a bot there sees the ground floor's stacks at their own world x.
    craftybotFeature.restore({ owned: true, where: 'interior', x: 300 });
    engine.droppedItems.streets.RH_HOME_INT = [{ id: 'world-item-9', streetTsid: 'RH_HOME_INT', classTsid: 'cherry', count: 1, x: 1320, y: 620 }];
    const ground = craftybotFeature._world(engine);
    assert.deepEqual(ground.find('apple'), { id: 'sdb:3@2', cls: 'apple', x: x0 + appleX });
    assert.ok(ground.count('cherry') >= 6);
    ground.drop('plum', 1, 400);
    assert.equal(engine.droppedItems.streets.RH_HOME_INT.at(-1).classTsid, 'plum');
    homesFeature.restore({});
  });

  it('works from the pack: counts, takes and drops go through the pack', () => {
    craftybotFeature.restore({ owned: true, where: 'pack' });
    const engine = fakeEngine({ inv: { cherry: 6, npc_crafty_bot: 1 } });
    const world = craftybotFeature._world(engine);
    assert.equal(world.inLocation, false);
    assert.equal(world.count('cherry'), 6);
    assert.equal(world.take('cherry', 'cherry', 4), 4);
    world.drop('cherry', 1);
    assert.equal(engine.inv.cherry, 3);
  });

  describe('dropping the bot from the pack (npc_crafty_bot.js verbs.drop 323-342, canDrop 729-735)', () => {
    const inHouse = (extra = {}) => fakeEngine({
      inv: { npc_crafty_bot: 1 },
      streetTsid: 'RH_HOME_INT',
      homeContext: () => ({ inHome: true, owned: true }),
      player: { x: 420 },
      setData() {},
      pushActivity() {},
      ...extra,
    });
    /** Stand on a scene homes-feature would have built (an upper floor, a Tower floor). */
    const withScene = (scene, fn) => {
      const real = homesFeature._state;
      homesFeature._state = () => ({ ...real.call(homesFeature), scene });
      try { return fn(); } finally { homesFeature._state = real; }
    };
    const dropVerb = (engine) => craftybotFeature.packVerbs('npc_crafty_bot', engine).find((v) => v.id === 'drop_bot');

    it('in the house: one "drop" row of its own, and it puts the bot at your feet', () => {
      craftybotFeature.restore({ owned: true, where: 'pack', x: 0 });
      const engine = inHouse();
      const verb = dropVerb(engine);
      assert.deepEqual([verb.label, verb.enabled, verb.reason, verb.tooltip], ['drop', true, '', 'Drop it on the ground']);
      assert.equal(craftybotFeature.packOwnDrop('npc_crafty_bot'), true);
      assert.equal(craftybotFeature.packOwnDrop('cherry'), null);
      assert.equal(craftybotFeature.packDrop('cherry', null, engine), null, 'other classes keep the general drop rules');
      assert.equal(craftybotFeature.runPackVerb('npc_crafty_bot', 'drop_bot', engine), true);
      const { bot } = craftybotFeature._state();
      assert.deepEqual([bot.where, bot.x, engine.inv.npc_crafty_bot || 0], ['interior', 420, 0]);
    });

    it('any other drop of it is the same drop: Decoration Mode\'s drag puts it where it was let go', () => {
      craftybotFeature.restore({ owned: true, where: 'pack', x: 0 });
      const engine = inHouse();
      const res = craftybotFeature.packDrop('npc_crafty_bot', { x: 812.4, y: 300 }, engine);
      assert.deepEqual([res.ok, res.own, res.count], [true, true, 1]);
      const { bot } = craftybotFeature._state();
      assert.deepEqual([bot.where, bot.x, engine.inv.npc_crafty_bot || 0], ['interior', 812, 0]);
      // Already out: nothing to drop, and no second bot.
      assert.equal(craftybotFeature.packDrop('npc_crafty_bot', null, engine).ok, false);
      assert.equal(craftybotFeature._state().bot.x, 812);
    });

    it('stays in the pack on the home street and on a Tower floor, and says where it goes', () => {
      for (const [name, engine, scene] of [
        ['home street', inHouse({ streetTsid: 'RH_HOME_EXT' }), null],
        ['Tower floor', inHouse(), { room: 'interior', tower: 0 }],
        ['another street', inHouse({ streetTsid: 'GA5101HF7F429V5', homeContext: () => ({ inHome: false }) }), null],
      ]) {
        craftybotFeature.restore({ owned: true, where: 'pack', x: 0 });
        withScene(scene, () => {
          const verb = dropVerb(engine);
          assert.deepEqual([verb.label, verb.enabled, verb.reason], ['drop', false, cbMod.CRAFTYBOT_COPY.dropOutside], name);
          assert.deepEqual(craftybotFeature.packDrop('npc_crafty_bot', { x: 500, y: 300 }, engine), { ok: false, reason: 'blocked', msg: cbMod.CRAFTYBOT_COPY.dropOutside }, name);
        });
        assert.deepEqual([craftybotFeature._state().bot.where, engine.inv.npc_crafty_bot], ['pack', 1], name);
      }
    });

    it('G1249 (#669): it goes down on an upper floor too, as Glitch\'s one-location house took it (canDrop 729-735)', () => {
      const gsjs = readFileSync(join(PUBLIC, '../../glitch-GameServerJS/items/npc_crafty_bot.js'), 'utf8').split('\n');
      assert.match(gsjs[729], /pc\.houses_get_interior_street\(\) && pc\.houses_get_interior_street\(\) == pc\.getLocation\(\)/);
      craftybotFeature.restore({ owned: true, where: 'pack', x: 0 });
      const engine = inHouse();
      withScene({ room: 'interior', houseFloor: 2 }, () => {
        const verb = dropVerb(engine);
        assert.deepEqual([verb.enabled, verb.reason], [true, '']);
        assert.equal(craftybotFeature.runPackVerb('npc_crafty_bot', 'drop_bot', engine), true);
      });
      const { bot } = craftybotFeature._state();
      assert.deepEqual([bot.where, bot.floor, bot.x, engine.inv.npc_crafty_bot || 0], ['interior', 2, 420, 0]);
      // A save round trip keeps the floor; the ground floor is floor 0, and only the house has floors.
      assert.equal(cbMod.normalizeCraftybotState(cbMod.serializeCraftybotState(bot)).floor, 2);
      assert.equal(cbMod.normalizeCraftybotState({ owned: true, where: 'interior', x: 5 }).floor, 0);
      assert.equal(cbMod.normalizeCraftybotState({ owned: true, where: 'street', floor: 2 }).floor, 0);
      assert.equal(cbMod.CRAFTYBOT_COPY.dropUpstairs, undefined);
    });
    it('game.js sends every drop of it to the feature, and draws no second Drop row', () => {
      const game = readFileSync(join(PUBLIC, 'game.js'), 'utf8');
      assert.match(game, /if \(!isElementClass\(classTsid\) && !DROP_HIDDEN\.has\(classTsid\) && !features\.query\('packOwnDrop', classTsid, engine\)\) rows\.push\(\{\s*attrs: 'data-pack-drop',/);
      assert.match(game, /dropPackStackAt\(classTsid, count, x, y, \{ beforeRemove = null, floor = false, beforeShare = null, into = null, merge = true, pointer = false, copy = null, on = null, bag = '' \} = \{\}\) \{[\s\S]{0,680}const own = features\.query\('packDrop', classTsid, \{ x, y, [^}]*\} : \{\}\), [^}]*\} : \{\}\) \}, engine\);\s*if \(own\?\.ok\) closePackPopover\(\);\s*if \(own\) return own;\s*if \(blocked\)/);
      // #1086 (bagid): dropPackItem names the bag it drops and answers whether it went (true or false).
      assert.match(game, /function dropPackItem\(classTsid, requested = 1, \{ bag = '', float = false \} = \{\}\) \{[\s\S]{0,620}const own = features\.query\('packDrop', classTsid, null, engine\);\s*if \(own\) \{[\s\S]{0,120}return Boolean\(own\.ok\);\s*\}\s*if \(blocked\) \{/);
      // The item keeps no_drop, so storage boxes, the butler and trades still leave it alone.
      assert.match(readFileSync(join(PUBLIC, 'js/features/craftybot-feature.js'), 'utf8'), /tags: \['no_rube', 'no_trade', 'no_bag', 'no_drop'\]/);
      // The pack hint is for stacks, not for the bot.
      assert.match(readFileSync(join(PUBLIC, 'js/features/homes-feature.js'), 'utf8'), /if \(!stackHintShown && !res\.own\) \{/);
    });
  });

  it('lists only recipes the player can make: transmogrification for everyone, the rest by skill, no furniture or machines', async () => {
    await making.loadRecipeCatalogFromFile(join(PUBLIC, 'assets/content/recipes.json'));
    const none = craftybotFeature._menu(fakeEngine());
    assert.ok(none.length > 0);
    const transmog = ['fruit_changing_machine', 'bubble_tuner', 'spice_mill', 'gassifier'];
    const skilled = (r) => Boolean(r.skill) || (r.skills || []).length > 0;
    assert.ok(none.every((r) => transmog.includes(r.tool) || !skilled(r)));
    assert.ok(none.some((r) => r.outputs[0].classTsid === 'apple'));
    const cook = craftybotFeature._menu(fakeEngine({ learnedSkills: ['ezcooking_1', 'ezcooking_2', 'cheffery_1', 'cheffery_2'] }));
    assert.ok(cook.some((r) => r.tool === 'knife_and_board'));
    assert.ok(cook.every((r) => !r.outputs[0].classTsid.startsWith('furniture_') && !r.fuel));
  });
});

// Ticket 92 follow-up: the quantity box updates as you type, like every other count field
// (js/ui/count-chooser.js typedCount), without redrawing the box (focus and caret stay). Its fuel,
// status and ingredient lines are redrawn in place; leaving the box redraws only when it shows
// something else; Add to Queue and Done read the count at the press.
describe('the quantity box follows the count as it is typed', () => {
  const src = readFileSync(join(PUBLIC, 'js/features/craftybot-feature.js'), 'utf8');
  const fn = (name) => {
    const at = src.indexOf(`\nfunction ${name}(`);
    assert.ok(at >= 0, name);
    return src.slice(at, src.indexOf('\n}\n', at));
  };

  it('input previews the typed count (one to the most, at least what is done) in place; change redraws only when needed', () => {
    const details = fn('renderDetails');
    assert.match(details, /input\.addEventListener\('input', \(\) => \{\n\s+const n = typedCount\(input\.value, hi, min\);\n\s+if \(n == null\) return;\n\s+previewed = n;\n\s+panelState\.qty = n;\n\s+showQtyParts\(engine, body, cls, n\);/);
    assert.match(details, /input\.addEventListener\('change', \(\) => \{\n\s+const n = countFromField\(input\.value, hi, min\);\n\s+if \(n === previewed && String\(input\.value\)\.trim\(\) === String\(n\)\) return;\n\s+setQty\(n\);/);
    assert.doesNotMatch(details, /addEventListener\('change', \(\) => setQty\(input\.value\)\)/, 'the old change-only redraw is gone');
    assert.match(details, /addJob\(engine, cls, pickedQty\(\)\)/);
    assert.match(details, /const total = pickedQty\(\);/);
    assert.match(details, /setQty\(panelState\.qty - 1\)/);
    assert.match(details, /setQty\(panelState\.qty \+ 1\)/);
  });

  it('showQtyParts redraws the fuel, the status and the ingredient lines, never the box, and marks the panel drawn', () => {
    const parts = fn('showQtyParts');
    assert.match(parts, /const cost = costCheck\(world, cls, qty\);/);
    assert.match(parts, /\[data-cb-fuel-use\][\s\S]*?`Uses: \$\{cost \? cost\.fuel_cost : 0\} Fuel`/);
    assert.match(parts, /\[data-cb-status\][\s\S]*?qtyStatus\(qty\)[\s\S]*?appendComponents\(engine, body, cost\?\.components \|\| \[\], world\)/);
    assert.doesNotMatch(parts, /renderPanel|replaceChildren|cbQty|data-cb-qty/);
    assert.match(parts, /lastPanelKey = panelKey\(engine\);/);
    // The panel's own refresh still never rebuilds under a focused box.
    assert.match(fn('renderPanel'), /if \(!force && panel\.contains\(document\.activeElement\) && document\.activeElement\?\.tagName === 'INPUT'\) return;/);
  });
});

// G538 (Austin 2026-11-05): the bot vanished now and then while idle. Each sheet loads the first
// time its clip plays (the first fidget, collapse, sleep, peek), and a sprite given frames of a
// sheet still loading draws nothing until it arrives. The original client had the whole SWF at
// once, so the bot keeps its frame until the next sheet is in.
describe('G538: the bot never draws a sheet that is still loading', async () => {
  const { showClipWhenLoaded } = await import('../public/js/features/craftybot-feature.js?v=fa8355cf');
  const fakeIo = () => {
    const loaded = new Set();
    const waiting = [];
    return {
      loaded,
      load(tex) { loaded.add(tex); for (const [t, fn] of waiting.splice(0)) if (loaded.has(t)) fn(); else waiting.push([t, fn]); },
      isLoaded: (tex) => loaded.has(tex),
      onLoaded: (tex, fn) => (loaded.has(tex) ? fn() : waiting.push([tex, fn])),
    };
  };
  const show = (v, clip) => () => { v.pendingClip = null; v.clip = clip; v.shown.push(clip); };

  it('holds the current frame until the next sheet loads, then shows it', () => {
    const io = fakeIo();
    const v = { clip: 'sleepMode', pendingClip: null, shown: [] };
    const peek = ['peek-0'];
    assert.equal(showClipWhenLoaded(v, 'peek', peek, show(v, 'peek'), io), false);
    assert.equal(v.clip, 'sleepMode', 'still drawing the sleeping bot');
    assert.equal(v.pendingClip, 'peek');
    io.load('peek-0');
    assert.deepEqual(v.shown, ['peek']);
    assert.equal(v.clip, 'peek');
  });

  it('shows at once when the sheet is in, or when nothing is drawn yet', () => {
    const io = fakeIo();
    io.load('idle0-0');
    const v = { clip: 'walk', pendingClip: null, shown: [] };
    assert.equal(showClipWhenLoaded(v, 'idle0', ['idle0-0'], show(v, 'idle0'), io), true);
    const fresh = { clip: null, pendingClip: null, shown: [] };
    assert.equal(showClipWhenLoaded(fresh, 'sleepMode', ['sleep-0'], show(fresh, 'sleepMode'), io), true);
  });

  it('a later clip wins over one still waiting for its sheet', () => {
    const io = fakeIo();
    io.load('sleep-0');
    const v = { clip: 'idle0', pendingClip: null, shown: [] };
    showClipWhenLoaded(v, 'collapse', ['collapse-0'], show(v, 'collapse'), io);
    showClipWhenLoaded(v, 'sleepMode', ['sleep-0'], show(v, 'sleepMode'), io);
    io.load('collapse-0');
    assert.deepEqual(v.shown, ['sleepMode'], 'the late collapse sheet does not replace the sleeping bot');
  });

  it('every clip change goes through it, and a fidget never cancels a waiting clip', () => {
    const src = readFileSync(join(PUBLIC, 'js/features/craftybot-feature.js'), 'utf8');
    const setClip = src.slice(src.indexOf('\nfunction setClip('), src.indexOf('\n}\n', src.indexOf('\nfunction setClip(')));
    assert.match(setClip, /showClipWhenLoaded\(v, clip, frames, show\)/);
    assert.doesNotMatch(setClip, /v\.anim\.textures = clipFrames/, 'no direct swap to a sheet that may be loading');
    assert.equal((src.match(/\.textures = /g) || []).length, 1, 'only show() swaps the frames');
    assert.match(src, /onComplete: \(\) => \{ if \(!v\.pendingClip\) setClip\(engine, 'idle0', true\); \}/);
  });
});

describe('#1817 Splendid Spindle works as a Spindle for Craftybot spinning jobs', () => {
  it('crafts thread and string in the pack with only a Splendid Spindle', () => {
    for (const [cls, inv] of [
      ['thread', { fiber: 20, splendid_spindle: 1 }],
      ['string', { fiber: 35, splendid_spindle: 1, loomer: 1 }],
    ]) {
      const world = packWorld(inv);
      const bot = createBot(createCraftybotState(), 0, 'pack', 1000);
      advanceCraftybot(bot, 2500, world);
      assert.equal(setJobTotal(bot, world, cls, 1), 0, `${cls} queues cleanly`);
      const done = runUntil(bot, world, 2500, () => bot.queue[0]?.crafted >= 1, { maxMs: 30_000 });
      assert.ok(done, `${cls} crafts using splendid_spindle`);
      assert.equal(bot.craftState, 'idle');
    }
  });

  it('lists spindle|splendid_spindle as missing when neither spindle is available', () => {
    const inv = { fiber: 20 };
    const log = [];
    const world = packWorld(inv, log);
    const bot = createBot(createCraftybotState(), 0, 'pack', 1000);
    advanceCraftybot(bot, 2500, world);
    setJobTotal(bot, world, 'thread', 1);
    const fetchTools = bot.queue[0].seq.filter((s) => s.type === 'fetch_tool');
    assert.deepEqual(fetchTools.map((s) => s.data.class_id), ['spindle', 'splendid_spindle']);
    assert.ok(fetchTools.every((s) => s.data.source_count === 0));
    const last = bot.queue[0].seq.at(-1).data;
    assert.equal(last.missing_tools.spindle, 1);
    assert.equal(last.missing_tools.splendid_spindle, 1);
  });
});
