/**
 * #1617 part A: "Pockets and Pebbles" asked the Crafty Bot to "crush a rock into elements", but the bot has no
 * crush-only job (the Grinder lists only Barnacle Talc, as in Glitch). It crushes a rock only inside a job that
 * needs elements. The quest now names such a job: Humbabol, with a Test Tube, a Grinder and a Sparkly.
 * Run: node --test tests/crafty-bot-quest-crush-1617.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as C from '../public/js/craftybot.js?v=6db47606';
import { CRAFTY_QUESTS, CRAFTY_QUEST_TWO } from '../public/js/crafty-bot-quests.js?v=5c718022';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const json = (p) => JSON.parse(readFileSync(join(PUBLIC, p), 'utf8'));
const RECIPES = json('assets/content/recipes.json');
const SPECS = json('assets/content/craftybot-specs.json').specs;

before(() => C.setCraftybotSpecs(SPECS));

/** A pack (the bot's source while carried). */
function packWorld(inv) {
  return {
    inLocation: false,
    count: (cls) => String(cls).split('|').reduce((a, c) => a + (inv[c] || 0), 0),
    find: (cls) => {
      for (const c of String(cls).split('|')) if ((inv[c] || 0) > 0) return { id: c, cls: c, x: 0 };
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

function runJob(inv, cls) {
  const world = packWorld(inv);
  const crushed = [];
  world.crushed = (rock, n) => crushed.push([rock, n]);
  const bot = C.createCraftybotState();
  C.createBot(bot, 0, 'pack', 1000);
  C.setJobTotal(bot, world, cls, 1);
  C.advanceCraftybot(bot, 1000 + 10 * 60_000, world);
  return { crafted: bot.queue[0]?.crafted || 0, crushed };
}

const quest = CRAFTY_QUESTS[CRAFTY_QUEST_TWO];
const cbq5 = quest.requirements.find((r) => r.id === 'cbq5');

describe('#1617 Pockets and Pebbles: how to make the bot crush a rock', () => {
  it('the step, the details and the offer name a job that needs elements, not a crush job', () => {
    assert.match(cbq5.desc, /job that needs elements/);
    assert.match(cbq5.desc, /Humbabol/);
    assert.doesNotMatch(cbq5.desc, /^Have it crush a rock into elements$/);
    for (const text of [quest.desc, quest.offer]) {
      assert.match(text, /only[\s\S]*job that needs (elements|them)/);
      for (const word of ['Humbabol', 'Test Tube', 'Grinder', 'Sparkly']) assert.ok(text.includes(word), word);
    }
  });

  it('player copy has no em or en dashes', () => {
    for (const text of [quest.title, quest.desc, quest.offer, quest.completion, ...quest.requirements.map((r) => r.desc)]) {
      assert.doesNotMatch(text, /[–—]/);
    }
  });

  it('Humbabol is a Test Tube recipe needing only elements (1 Blue, 5 Shiny), with a Crafty Bot spec', () => {
    const r = RECIPES.humbabol;
    assert.equal(r.tool, 'test_tube');
    assert.deepEqual(r.inputs, [{ classTsid: 'element_blue', qty: 1 }, { classTsid: 'element_shiny', qty: 5 }]);
    assert.deepEqual(SPECS.humbabol.required_ingredients, { element_blue: 1, element_shiny: 5 });
  });

  it('the Grinder alone has no element job for the bot (the reason the text changed)', () => {
    const grinderSpecs = Object.values(SPECS).filter((s) => /grinder/.test(s.tool?.class_tsid || ''));
    assert.deepEqual(grinderSpecs.map((s) => s.class_tsid), ['barnacle_talc']);
    for (const el of ['element_red', 'element_blue', 'element_green', 'element_shiny']) assert.equal(SPECS[el], undefined, el);
  });

  it('a Humbabol job with a Test Tube, a Grinder and a Sparkly in the pack crushes the Sparkly and makes one', () => {
    const inv = { sparkly: 1, ore_grinder: 1, test_tube: 1 };
    const cost = C.costCheck(packWorld({ ...inv }), 'humbabol', 1);
    assert.deepEqual(cost.components.find((c) => c.crush)?.crush, {
      rock: 'sparkly', rocks: 1, makes: { element_shiny: 6, element_red: 5, element_blue: 4, element_green: 1 },
    });
    const { crafted, crushed } = runJob(inv, 'humbabol');
    assert.equal(crafted, 1);
    assert.deepEqual(crushed, [['sparkly', 1]], 'the quest event (world.crushed) fires');
    assert.equal(inv.sparkly, 0);
  });

  it('loose elements do not stop the crush (Glitch crushes first), so the text need not ask for none', () => {
    const { crafted, crushed } = runJob({ sparkly: 1, ore_grinder: 1, test_tube: 1, element_blue: 5, element_shiny: 10 }, 'humbabol');
    assert.equal(crafted, 1);
    assert.deepEqual(crushed, [['sparkly', 1]]);
  });

  it('#1620: a Barnacle Talc job counts as a crush (its spec\'s tool verb is crush), so the step names it', () => {
    assert.equal(SPECS.barnacle_talc.tool.verb, 'crush');
    const inv = { barnacle: 1, ore_grinder: 1 };
    const { crafted, crushed } = runJob(inv, 'barnacle_talc');
    assert.equal(crafted, 1);
    assert.deepEqual(crushed, [['barnacle', 1]], 'world.crushed fires: cbq5 counts it');
    assert.match(cbq5.desc, /Barnacle Talc/);
    assert.match(quest.desc, /Barnacle Talc counts too/);
  });

  it('without a Grinder there is no crush', () => {
    assert.deepEqual(runJob({ sparkly: 1, test_tube: 1 }, 'humbabol').crushed, []);
  });
});
