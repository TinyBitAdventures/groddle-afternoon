/**
 * Austin 2026-12-19, Explainer dec-19-crafty-bot-polish (all ours, marked as additions):
 *  call 1: "To make this I'll need to..." names the rock it crushes and what it makes, and says what is left
 *          over, from the planner's own numbers (Glitch's crushing order unchanged).
 *  call 2: a job that cannot go on says what it waits for and where the bot looks.
 *  call 5: the footer says what a Plain Crystal does, until the bot has one past the three it came with.
 *  call 3: two Crafty Bot quests (js/crafty-bot-quests.js), offered by the bot, rewards once.
 * Run: node --test tests/crafty-bot-polish-dec19.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as C from '../public/js/craftybot.js?v=1c7d02ff';
import {
  CRAFTY_QUESTS,
  CRAFTY_QUEST_EVENTS,
  CRAFTY_QUEST_ONE,
  CRAFTY_QUEST_TWO,
  craftyQuestToOffer,
  withCraftyBotQuests,
} from '../public/js/crafty-bot-quests.js?v=4a2d44ea';
// The hashed URLs the quest modules share their catalog through (as tests/vine-radio.test.js imports them).
import { getQuestCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=4c2e9681';
import { createQuestState } from '../public/js/quests.js?v=7316c8df';
import { acceptOffer, classifyQuests, routeQuestEvent, turnInQuest } from '../public/js/quest-offers.js?v=b6e84ee8';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const FEATURE = readFileSync(join(PUBLIC, 'js/features/craftybot-feature.js'), 'utf8');
const CATALOGS = readFileSync(join(PUBLIC, 'js/content-catalogs.js'), 'utf8');

before(async () => {
  C.setCraftybotSpecs(JSON.parse(readFileSync(join(PUBLIC, 'assets/content/craftybot-specs.json'), 'utf8')).specs);
  await loadContentCatalogsFromDir(join(PUBLIC, 'assets/content'));
});

const NAMES = {
  beryl: ['Beryl', 'Beryls'],
  dullite: ['Dullite', 'Dullites'],
  sparkly: ['Sparkly', 'Sparklies'],
  element_red: ['Red Element', 'Red Elements'],
  element_blue: ['Blue Element', 'Blue Elements'],
  element_green: ['Green Element', 'Green Elements'],
  element_shiny: ['Shiny Element', 'Shiny Elements'],
  ore_grinder: ['Grinder', 'Grinders'],
  grand_ol_grinder: ["Grand Ol' Grinder", "Grand Ol' Grinders"],
  fruit_changing_machine: ['Fruit Changing Machine', 'Fruit Changing Machines'],
  cherry: ['Cherry', 'Cherries'],
  woodworker: ['Woodworker', 'Woodworkers'],
  firefly_jar: ['Firefly Jar', 'Firefly Jars'],
};
const L = (c) => ({ single: NAMES[c]?.[0] || c, plural: NAMES[c]?.[1] || `${c}s`, article: 'a' });

/** A pack (the bot's source while carried): counts, takes, wear by class. */
function packWorld(inv, { worn = {} } = {}) {
  const usable = (c, toolWear) => (toolWear && worn[c] ? 0 : inv[c] || 0);
  return {
    inLocation: false,
    count: (cls, { toolWear } = {}) => String(cls).split('|').reduce((a, c) => a + usable(c, toolWear), 0),
    find: (cls, { toolWear } = {}) => {
      for (const c of String(cls).split('|')) if (usable(c, toolWear) > 0) return { id: c, cls: c, x: 0 };
      return null;
    },
    take: (id, cls, n) => {
      const k = Math.min(inv[id] || 0, n);
      inv[id] = (inv[id] || 0) - k;
      return k;
    },
    wear: () => ({ broke: false }),
    drop: (c, n) => { inv[c] = (inv[c] || 0) + n; },
    give: (c, n) => { inv[c] = (inv[c] || 0) + n; },
    imagination() {},
  };
}

function botIn(where) {
  const bot = C.createCraftybotState();
  C.createBot(bot, 0, where, 1000);
  return bot;
}

describe('call 1: the crush line and what is left over', () => {
  it('names the rock and its yield, and the leftovers, for a job that crushes a Beryl', () => {
    const inv = { beryl: 1, ore_grinder: 1, test_tube: 1 };
    const cost = C.costCheck(packWorld(inv), 'diabolic_acid', 1);
    const crush = cost.components.find((c) => c.crush);
    assert.deepEqual(crush.crush, { rock: 'beryl', rocks: 1, makes: { element_red: 20, element_blue: 4, element_green: 2 } });
    assert.equal(C.crushText(crush.crush, L), 'Crush 1 Beryl (makes 20 Red, 4 Blue, 2 Green)');
    assert.deepEqual(cost.crush_left, { element_red: 19, element_blue: 3, element_green: 1 });
    assert.equal(C.leftOverText(cost.crush_left, 'pack', L), 'Left over: 19 Red, 3 Blue, 1 Green. They go back in your pack.');
    assert.equal(C.leftOverText(cost.crush_left, 'interior', L), 'Left over: 19 Red, 3 Blue, 1 Green. In your house I turn them into iMG.');
    // The crush line's counts are the craft step's own (the numbers the crushing grants).
    assert.deepEqual(crush.counts, [20, 4, 2]);
    assert.deepEqual(inv, { beryl: 1, ore_grinder: 1, test_tube: 1 }, 'the preview takes nothing');
  });

  it('the preview is what the job really does: the same rock, the same leftovers handed back', () => {
    const inv = { beryl: 1, ore_grinder: 1, test_tube: 1 };
    const world = packWorld(inv);
    const preview = C.costCheck(world, 'diabolic_acid', 1);
    const bot = botIn('pack');
    C.setJobTotal(bot, world, 'diabolic_acid', 1);
    C.advanceCraftybot(bot, 1000 + 10 * 60_000, world);
    assert.equal(bot.queue[0].crafted, 1);
    const held = Object.fromEntries(Object.entries(bot.queue[0].holder.general).map(([k, v]) => [k, v.count]));
    assert.deepEqual(held, preview.crush_left);
    assert.equal(C.collectJob(bot, world, 'diabolic_acid', 1), 1);
    assert.equal(inv.beryl, 0);
    for (const [el, n] of Object.entries(preview.crush_left)) assert.equal(inv[el], n, el);
  });

  it('Glitch\'s order stays: loose elements in the source do not stop the rock being crushed first', () => {
    const inv = { beryl: 1, ore_grinder: 1, test_tube: 1, element_red: 5, element_blue: 5, element_green: 5 };
    const cost = C.costCheck(packWorld(inv), 'diabolic_acid', 1);
    assert.ok(cost.components.some((c) => c.crush?.rock === 'beryl'));
    assert.deepEqual(cost.crush_left, { element_red: 19, element_blue: 3, element_green: 1 });
  });

  it('the job panel draws the crush line and the leftover line', () => {
    assert.match(FEATURE, /text\.textContent = crushText\(c\.crush, labelFor\)/);
    assert.match(FEATURE, /function appendLeftOver\(body, left\)[\s\S]*?leftOverText\(left, bot\.where, labelFor\)/);
  });
});

describe('call 2: what a stuck job waits for', () => {
  it('a missing tool, in the house or in the pack', () => {
    const house = botIn('interior');
    const world = { ...packWorld({ cherry: 9 }), inLocation: true };
    C.setJobTotal(house, world, 'apple', 3);
    // #1628 (call 198 B): set down it reads the house and the pack, and says so.
    assert.equal(C.jobWaiting(house, 0, L, world), 'Waiting: needs a Fruit Changing Machine in your house or pack');
    assert.equal(C.craftybotView(house, L, world).jobs[0].status.txt, 'Waiting: needs a Fruit Changing Machine in your house or pack');
    const pack = botIn('pack');
    const pw = packWorld({ cherry: 9 });
    C.setJobTotal(pack, pw, 'apple', 3);
    assert.equal(C.jobWaiting(pack, 0, L, pw), 'Waiting: needs a Fruit Changing Machine in your pack');
  });

  it('a worn-out tool says "working"; a missing grinder names both kinds', () => {
    const inv = { barnacle: 3, ore_grinder: 1 };
    const pw = packWorld(inv, { worn: { ore_grinder: true } });
    const bot = botIn('pack');
    C.setJobTotal(bot, pw, 'barnacle_talc', 3);
    assert.equal(C.jobWaiting(bot, 0, L, pw), 'Waiting: needs a working Grinder in your pack');
    assert.equal(C.jobWaiting(bot, 0, L), "Waiting: needs a Grinder or Grand Ol' Grinder in your pack", 'without the world: not told apart');
    const crush = botIn('pack');
    const cw = packWorld({ beryl: 1, test_tube: 1 });
    C.setJobTotal(crush, cw, 'diabolic_acid', 1);
    assert.equal(C.jobWaiting(crush, 0, L, cw), "Waiting: needs a Grinder or Grand Ol' Grinder in your pack");
  });

  it('a missing ingredient, a fuel halt and a pause', () => {
    const inv = { cherry: 2, fruit_changing_machine: 1 };
    const pw = packWorld(inv);
    const bot = botIn('pack');
    C.setJobTotal(bot, pw, 'apple', 3);
    assert.match(C.jobWaiting(bot, 0, L, pw), /^Waiting: needs \d+ more Cherries in your pack$/);
    bot.queue[0].paused = true;
    assert.equal(C.jobWaiting(bot, 0, L, pw), 'Paused');
    bot.queue[0].paused = false;
    bot.queue[0].halted = true;
    bot.queue[0].activeSeq = bot.queue[0].seq.findIndex((s) => s.type === 'craft');
    bot.queue[0].seq[bot.queue[0].activeSeq].data.fuel_cost = 600;
    assert.equal(C.jobWaiting(bot, 0, L, pw), 'Job Halted: needs 600 fuel');
  });

  it('a machine job while the bot rides in the pack', () => {
    const bot = botIn('pack');
    bot.queue.push({ item: 'plank', count: 1, crafted: 0, paused: false, locked: false, halted: false, holder: {},
      seq: [{ type: 'fetch_machine', can_step: true, data: { class_id: 'woodworker', count: 1, source_count: 1 } },
        { type: 'use_machine', can_step: true, data: { class_id: ['plank'], count: [1], machine: 'woodworker' } },
        { type: 'craft_complete', can_step: true, data: { class_id: 'plank', count: 1 } }] });
    assert.equal(C.jobWaiting(bot, 0, L), 'Waiting: set me down in your house to use a Woodworker');
  });

  it('a job that can run, or is done, waits for nothing', () => {
    const pw = packWorld({ cherry: 9, fruit_changing_machine: 1 });
    const bot = botIn('pack');
    C.setJobTotal(bot, pw, 'apple', 3);
    bot.queue[0].iterator = -1;
    assert.equal(C.jobWaiting(bot, 0, L, pw), '');
  });
});

describe('call 5: the queue hint', () => {
  it('uses the real cap and hides once a crystal is added past the three, or the slots are full', () => {
    const bot = botIn('interior');
    assert.equal(C.queueSizeMax(bot), 40);
    assert.equal(C.queueHint(bot), 'Queue: 40 items. Install a Plain Crystal to double it.');
    bot.crystals = 4;
    assert.equal(C.queueHint(bot), '');
    bot.crystals = 0;
    assert.equal(C.queueHint(bot), 'Queue: 0 items. Install a Plain Crystal to make room for 10.');
    bot.crystals = 1;
    assert.equal(C.queueSizeMax(bot), 10);
    assert.equal(C.queueHint(bot), 'Queue: 10 items. Install a Plain Crystal to double it.');
    bot.crystals = bot.slots;
    assert.equal(C.queueHint(bot), '');
    assert.equal(C.craftybotView(botIn('pack'), L).queue_hint, 'Queue: 40 items. Install a Plain Crystal to double it.');
    assert.match(FEATURE, /if \(v\.queue_hint\) foot\.append\(el\('div', \{ class: 'cb-hint'/);
  });
});

describe('call 3: the Crafty Bot quests', () => {
  it('are in the quest catalog, ours and custom (the familiar never offers them)', () => {
    assert.match(CATALOGS, /withCraftyBotQuests\(withRefrigeratorQuest\(/);
    const cat = getQuestCatalog();
    for (const id of [CRAFTY_QUEST_ONE, CRAFTY_QUEST_TWO]) {
      assert.equal(cat[id]?.title, CRAFTY_QUESTS[id].title);
      assert.equal(cat[id].ours, true);
      assert.equal(cat[id].custom, true);
      assert.equal(cat[id].isRepeatable, false);
    }
    assert.ok(classifyQuests(cat).custom.some((r) => r.classTsid === CRAFTY_QUEST_ONE));
    assert.equal(withCraftyBotQuests(cat), cat, 'merging twice changes nothing');
  });

  it('words in the playful voice, no em or en dashes; modest rewards, no currants or items', () => {
    for (const def of Object.values(CRAFTY_QUESTS)) {
      const text = [def.title, def.desc, def.offer, def.completion, def.acceptLabel, ...def.requirements.map((r) => r.desc)].join(' ');
      assert.doesNotMatch(text, /[–—]/, def.classTsid);
      assert.ok(!def.rewards.currants && !def.rewards.items, 'the ledger credits currants and items only for its own table');
      assert.ok(def.rewards.xp <= 150 && def.rewards.mood <= 30 && def.rewards.energy <= 30);
    }
  });

  it('offered to an owner only, one at a time, the second after the first, never again once done', () => {
    const qs = createQuestState();
    assert.equal(craftyQuestToOffer(qs, { owned: false }), null);
    assert.equal(craftyQuestToOffer(qs, { owned: true }), CRAFTY_QUEST_ONE);
    acceptOffer(qs, CRAFTY_QUEST_ONE, { inv: {} });
    assert.equal(craftyQuestToOffer(qs, { owned: true }), null);
    qs.completed.push(CRAFTY_QUEST_ONE);
    delete qs.active[CRAFTY_QUEST_ONE];
    assert.equal(craftyQuestToOffer(qs, { owned: true }), CRAFTY_QUEST_TWO);
    qs.completed.push(CRAFTY_QUEST_TWO);
    assert.equal(craftyQuestToOffer(qs, { owned: true }), null);
  });

  it('the feature\'s events count the steps, and the quest pays once', () => {
    const qs = createQuestState();
    assert.equal(acceptOffer(qs, CRAFTY_QUEST_ONE, { inv: {} }).ok, true);
    const pc = { xp: 0, imagination: 0, mood: 10, energy: 10, giantFavor: { alph: 0 } };
    let r = routeQuestEvent(qs, CRAFTY_QUEST_EVENTS.setDownHome, 1, { inv: {} });
    assert.equal(r.completable.length, 0);
    routeQuestEvent(qs, CRAFTY_QUEST_EVENTS.jobReady, 1, { inv: {} });
    r = routeQuestEvent(qs, CRAFTY_QUEST_EVENTS.collected, 1, { inv: {} });
    assert.equal(r.completable[0]?.classTsid, CRAFTY_QUEST_ONE);
    assert.equal(r.completable[0].turnIn, 'auto');
    const done = turnInQuest(qs, CRAFTY_QUEST_ONE, pc, { inv: {} });
    assert.equal(done.ok, true);
    assert.equal(pc.xp, 100);
    assert.equal(pc.giantFavor.alph, 10);
    // Once: a second turn-in pays nothing, and the done quest cannot be taken again.
    assert.equal(turnInQuest(qs, CRAFTY_QUEST_ONE, pc, { inv: {} }).ok, false);
    assert.equal(acceptOffer(qs, CRAFTY_QUEST_ONE, { inv: {} }).reason, 'already_completed');
    assert.equal(pc.xp, 100);
    // More collects after the quest count for nothing.
    routeQuestEvent(qs, CRAFTY_QUEST_EVENTS.collected, 1, { inv: {} });
    assert.equal(pc.xp, 100);
  });

  it('the feature passes each step only while a Crafty Bot quest runs, and offers through the quest card', () => {
    assert.match(FEATURE, /event\(engine, name\) \{[\s\S]*?some\(\(id\) => active\[id\]\)\) return;[\s\S]*?engine\.achievement\?\.\(name, 1\);/);
    for (const ev of ['setDownHome', 'jobReady', 'collected', 'madeInPack', 'rockCrushed']) {
      assert.match(FEATURE, new RegExp(`craftyQuests\\.event\\(engine, CRAFTY_QUEST_EVENTS\\.${ev}\\)`), ev);
    }
    assert.match(FEATURE, /engine\.offerQuestDialogue\(\{\s*title: def\.title,\s*kicker: 'Crafty Bot'/);
    assert.match(FEATURE, /engine\.param\?\.\('questoffer'\) === 'off'/);
  });

  it('the crush hook fires from the rules when a rock is crushed', () => {
    const inv = { beryl: 1, ore_grinder: 1, test_tube: 1 };
    const world = packWorld(inv);
    const seen = [];
    world.crushed = (rock, n) => seen.push([rock, n]);
    const bot = botIn('pack');
    C.setJobTotal(bot, world, 'diabolic_acid', 1);
    C.advanceCraftybot(bot, 1000 + 10 * 60_000, world);
    assert.deepEqual(seen, [['beryl', 1]]);
  });
});
