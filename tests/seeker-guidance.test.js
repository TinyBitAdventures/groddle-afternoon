/**
 * Report #802: Seeker of the Shiny has no start step and no place (as in Glitch), and nothing told
 * players they must make Very Stinky Cheese (Butterfly Milk, shake to butter, compress to Cheese, age
 * twice) and poke it. The quest card now carries a hint of ours, the way It Takes Two's, Multiply Your
 * Meditation's and Machine Shop Pit Stop's do, saying it can be done anywhere; and the Encyclopedia's
 * quest page shows, for a step whose item no vendor sells, how it is made, from the item's own data.
 * Run: node --test tests/seeker-guidance.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SEEKER_SHINY_HINT, SEEKER_SHINY_QUEST, runTransform } from '../public/js/item-transforms.js?v=58764dc1';
import { addItem, countItem, createInventory } from '../public/js/inventory.js?v=3be7988a';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const text = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

describe('Seeker of the Shiny says how (#802)', () => {
  it('the quest card hint names the cheese chain, the poke and that it is done anywhere', () => {
    assert.equal(SEEKER_SHINY_QUEST, 'find_shiny_intrinsic_object');
    for (const w of [/anywhere/i, /Butterfly Milk/, /Shake/, /Butterfly Butter/, /Compress/, /Cheese/, /Age/, /twice/, /Very Stinky Cheese/, /Poke/]) assert.match(SEEKER_SHINY_HINT, w);
    // House style: no em dashes in what players read.
    assert.doesNotMatch(SEEKER_SHINY_HINT, /—/);
    const card = read('public/game.js');
    const fn = card.slice(card.indexOf('\nfunction drawQuestLogCard('), card.indexOf('\n}\n', card.indexOf('\nfunction drawQuestLogCard(')));
    assert.match(fn, /p\.active && p\.def\.classTsid === SEEKER_SHINY_QUEST\) \{[\s\S]*?hint\.className = 'q-req q-hint';[\s\S]*?hint\.textContent = SEEKER_SHINY_HINT;/);
  });

  it('the hint\'s chain is the one the game runs: milk to butter to cheese, aged twice, poked to a shiny object', () => {
    const inv = createInventory();
    addItem(inv, 'milk_butterfly', 1);
    const pc = { energy: 500, energyMax: 500, mood: 100, moodMax: 100 };
    for (const [cls, verb] of [['milk_butterfly', 'shake'], ['butterfly_butter', 'compress'], ['cheese', 'age'], ['cheese_stinky', 'age'], ['cheese_very_stinky', 'poke']]) {
      assert.equal(runTransform(cls, verb, 1, inv, pc).ok, true, `${cls} ${verb}`);
    }
    assert.equal(countItem(inv, 'small_worthless'), 1);
    // The poked cheese is Stinky again: one more Age for the next poke.
    assert.equal(countItem(inv, 'cheese_stinky'), 1);
  });

  it('the Encyclopedia quest page shows how the unsold cheese is made, generated from the items\' own data', () => {
    const page = join(root, 'public/encyclopedia/quests/find_shiny_intrinsic_object/index.html');
    assert.ok(existsSync(page));
    const t = text(readFileSync(page, 'utf8'));
    // The item page's own words, down the chain to the milk.
    assert.match(t, /Made from Stinky Cheese with its age verb/);
    assert.match(t, /Made from Cheese with its age verb/);
    assert.match(t, /Made from Butterfly Butter with its compress verb/);
    assert.match(t, /Made from Butterfly Milk with its shake verb/);
    assert.match(t, /Made from Very Stinky Cheese with its poke verb/);
    // Each line once on the page, even where two steps lead down the same chain.
    assert.equal(t.split('Made from Stinky Cheese with its age verb').length - 1, 1);
    // Generated: the quest page and the item page share one way of saying it.
    const build = read('tools/encyclopedia/build.mjs');
    assert.match(build, /madeFromChain\(/);
    assert.match(read('tools/catalog/build.mjs'), /convWords\(c, /);
  });

  it('the chain stops at what can be had straight away, skips a way back, and says each line once', async () => {
    const { madeFromChain } = await import('../tools/encyclopedia/made-from.mjs');
    const conv = (out, inputs, verb) => ({ source: `transform:${verb}`, inputs, outputs: [out] });
    const made = new Map([
      ['small_worthless', [conv('small_worthless', ['cheese_very_stinky'], 'poke')]],
      ['cheese_very_stinky', [conv('cheese_very_stinky', ['cheese_stinky'], 'age')]],
      ['cheese_stinky', [conv('cheese_stinky', ['cheese'], 'age'), conv('cheese_stinky', ['cheese_very_stinky'], 'poke')]],
      ['cheese', [conv('cheese', ['butterfly_butter'], 'compress')]],
      ['butterfly_butter', [conv('butterfly_butter', ['milk_butterfly'], 'shake')]],
      ['milk_butterfly', [conv('milk_butterfly', ['nothing'], 'never')]],
    ]);
    const opts = (shown) => ({ madeOf: (x) => made.get(x), stop: (x) => x === 'milk_butterfly', shown });
    const shown = new Set();
    const first = madeFromChain('cheese_very_stinky', opts(shown));
    // Down to the butter; the milk a Butterfly gives is where it stops; the poke back to Stinky Cheese is left out.
    assert.deepEqual(first.map((m) => `${m.id}<${m.conv.inputs[0]}`), ['cheese_very_stinky<cheese_stinky', 'cheese_stinky<cheese', 'cheese<butterfly_butter', 'butterfly_butter<milk_butterfly']);
    // The second step's chain says only what is new on the page.
    assert.deepEqual(madeFromChain('small_worthless', opts(shown)).map((m) => m.id), ['small_worthless']);
    // On the page: no line for the milk itself (a Butterfly gives it).
    const page = text(read('public/encyclopedia/quests/find_shiny_intrinsic_object/index.html'));
    assert.doesNotMatch(page, /Butterfly Milk: /);
    assert.match(read('tools/encyclopedia/build.mjs'), /d\.sellers\.get\(/);
  });
});
