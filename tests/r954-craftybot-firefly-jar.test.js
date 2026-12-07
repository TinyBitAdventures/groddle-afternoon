/**
 * #954: the Crafty Bot planned and made a Plain Crystal with no Firefly Jar, while the Make window
 * (recipes.json plain_crystal, making.js canCraft) wants one full jar, kept and emptied
 * (crystallizer.js crystalmalize 287-294, onCrystalizeComplete 393-401). Glitch's own bot planned from
 * craftytasking_specs, which lists only the talc. Austin (12-03): the bot fetches and empties a full
 * jar, like the Make window. build-craftybot.mjs writes the jar into the spec as `full`.
 * Run: node --test tests/r954-craftybot-firefly-jar.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { advanceCraftybot, costCheck, createBot, createCraftybotState, setCraftybotSpecs, setJobTotal } from '../public/js/craftybot.js?v=88b80b60';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '../public');

/** A pack the bot works from; `jars` is each Firefly Jar's flies (the tool state's copies). */
function packWorld(inv, jars = []) {
  const log = { emptied: 0 };
  const count = (cls, { full } = {}) => {
    if (full > 0) return Math.min(inv[cls] || 0, jars.filter((f) => f >= full).length);
    return String(cls).split('|').reduce((s, c) => s + (inv[c] || 0), 0);
  };
  return {
    log,
    inLocation: false,
    count,
    find: (cls, opts = {}) => {
      for (const c of String(cls).split('|')) if (count(c, opts) > 0) return { id: c, cls: c, x: 0 };
      return null;
    },
    take: (id, cls, n) => {
      const k = Math.min(n, inv[id] || 0);
      inv[id] = (inv[id] || 0) - k;
      return k;
    },
    empty: (cls, full, n) => {
      for (let i = 0; i < jars.length && n > 0; i += 1) {
        if (jars[i] >= full) {
          jars[i] = 0;
          n -= 1;
          log.emptied += 1;
        }
      }
    },
    wear: () => ({ broke: false }),
    drop: (cls, n) => { inv[cls] = (inv[cls] || 0) + n; },
    give: (cls, n) => { inv[cls] = (inv[cls] || 0) + n; },
    imagination() {}, prompt() {}, say() {}, sound() {}, stopSound() {},
  };
}

function makeOne(inv, jars) {
  const world = packWorld(inv, jars);
  const bot = createBot(createCraftybotState(), 0, 'pack', 1000);
  advanceCraftybot(bot, 2000, world);
  setJobTotal(bot, world, 'plain_crystal', 1);
  for (let t = 2000; t <= 120_000; t += 100) advanceCraftybot(bot, t, world);
  return { bot, world };
}

before(() => {
  setCraftybotSpecs(JSON.parse(readFileSync(join(PUBLIC, 'assets/content/craftybot-specs.json'), 'utf8')).specs);
});

describe('#954 Plain Crystal: the Crafty Bot as the Make window', () => {
  it('the Make window recipe wants a full Firefly Jar (control)', () => {
    const recipes = JSON.parse(readFileSync(join(PUBLIC, 'assets/content/recipes.json'), 'utf8'));
    const r = (recipes.recipes || recipes).plain_crystal;
    assert.ok(r.inputs.some((i) => i.classTsid === 'firefly_jar' && i.full === 7));
  });

  it("the bot's plan lists a Firefly Jar step", () => {
    const plan = costCheck(packWorld({ barnacle_talc: 7, crystallizer: 1 }), 'plain_crystal', 1);
    const classes = plan.components.flatMap((c) => c.item_classes || []);
    assert.ok(classes.includes('firefly_jar'), `plan: ${JSON.stringify(classes)}`);
  });

  it('no jar: no crystal, and the talc stays', () => {
    const inv = { barnacle_talc: 7, crystallizer: 1 };
    const { bot } = makeOne(inv, []);
    assert.equal(bot.queue[0]?.crafted || 0, 0);
    assert.equal(inv.barnacle_talc, 7);
  });

  it('an empty or part-full jar does not do', () => {
    const inv = { barnacle_talc: 7, crystallizer: 1, firefly_jar: 2 };
    const { bot } = makeOne(inv, [0, 6]);
    assert.equal(bot.queue[0]?.crafted || 0, 0);
  });

  it('a full jar: one crystal, the jar kept and emptied', () => {
    const inv = { barnacle_talc: 7, crystallizer: 1, firefly_jar: 1 };
    const jars = [7];
    const { bot, world } = makeOne(inv, jars);
    assert.equal(bot.queue[0]?.crafted, 1);
    assert.equal(world.log.emptied, 1);
    assert.deepEqual(jars, [0], 'the jar is empty');
    assert.equal(inv.firefly_jar, 1, 'the jar stays');
  });

  it("the bot's own pack world counts only full jars and empties the one it used (craftybot-feature)", async () => {
    const { craftybotFeature } = await import('../public/js/features/craftybot-feature.js?v=580b65e8');
    const { bindToolInventory, createToolConditionState, setToolRemaining, toolCopies } = await import('../public/js/tools.js?v=4fd24b95');
    const inv = { firefly_jar: 0, barnacle_talc: 7, crystallizer: 1 };
    const toolState = createToolConditionState();
    bindToolInventory(toolState, inv);
    inv.firefly_jar = 2;
    setToolRemaining(toolState, 'firefly_jar', 3, { copy: 0 });
    setToolRemaining(toolState, 'firefly_jar', 7, { copy: 1 });
    craftybotFeature.restore({ owned: true, where: 'pack', clock: 1000 });
    const engine = { inv, toolState, refreshPack() {}, pushActivity() {}, prompt() {}, say() {}, toast() {}, setData() {} };
    const world = craftybotFeature._world(engine);
    assert.equal(world.count('firefly_jar', { full: 7 }), 1, 'one of the two is full');
    assert.ok(world.find('firefly_jar', { full: 7 }));
    world.empty('firefly_jar', 7, 1, 'firefly_jar');
    assert.equal(world.count('firefly_jar', { full: 7 }), 0);
    assert.deepEqual(toolCopies(toolState, 'firefly_jar').map((c) => c.remaining).sort(), [0, 3], 'the full one is empty now, the other untouched');
    assert.equal(inv.firefly_jar, 2, 'both jars stay');
  });

  it('the catalog carries the jar where a job makes a crystal on the way (Beaker, Focusing Orb)', () => {
    const specs = JSON.parse(readFileSync(join(PUBLIC, 'assets/content/craftybot-specs.json'), 'utf8')).specs;
    const fulls = [];
    const walk = (n, top) => {
      if (n.full) fulls.push(`${top}:${n.class_tsid}`);
      for (const i of n.ingredients || []) walk(i, top);
    };
    for (const [k, s] of Object.entries(specs)) walk(s, k);
    assert.deepEqual(fulls.sort(), ['beaker:plain_crystal', 'focusing_orb:plain_crystal', 'plain_crystal:plain_crystal']);
  });
});
