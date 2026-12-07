/**
 * Chat 12-02: Sparkle Powder not unlocked after 35 Beaker uses. Its tip, "The recipe for this will
 * become available after you use the Beaker a bit more" (items/sparkle_powder.js 505), is Glitch's own
 * line, but uses never count: the recipe comes from finishing Master the Beaker
 * (quests/intermediateadmixing_make_more_powders.js onComplete making_try_learn_recipe(169); remake
 * recipes.json taughtBy, making.js recipeKnown). Austin (12-03): the hint names the quest instead.
 * tools/item-info/fixes.mjs does it for every quest-taught recipe's tip, in the Get Info window
 * (item-info.json) and the encyclopedia (tools/catalog/build.mjs).
 * Run: node --test tests/beaker-quest-hint-1202.test.js
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { recipeKnown } from '../public/js/making.js?v=b8999dcc';

const root = join(import.meta.dirname, '..');
const content = (f) => JSON.parse(readFileSync(join(root, 'public/assets/content', f), 'utf8'));

it('Sparkle Powder comes from Master the Beaker, not from uses (the rule, as GSJS)', () => {
  const recipes = content('recipes.json');
  const quests = content('quests.json');
  const r = (recipes.recipes || recipes).sparkle_powder;
  assert.equal(r.taughtBy, 'intermediateadmixing_make_more_powders');
  assert.equal(quests.intermediateadmixing_make_more_powders.title, 'Master the Beaker');
  assert.equal(recipeKnown(r, ['intermediateadmixing_make_powder'], []), false, 'Begin with The Beaker alone: not yet');
  assert.equal(recipeKnown(r, ['intermediateadmixing_make_powder', 'intermediateadmixing_make_more_powders'], []), true);
});

it("Sparkle Powder's tip names the quest that teaches it", () => {
  const tips = content('item-info.json').items.sparkle_powder.map((row) => row[1]);
  assert.ok(tips.includes('You learn this recipe by finishing the quest <b>Master the Beaker</b>.'), tips.join(' | '));
  assert.ok(!tips.some((t) => /a bit more/.test(t)), 'no "use the Beaker a bit more"');
  const page = readFileSync(join(root, 'public/encyclopedia/items/sparkle_powder/index.html'), 'utf8');
  assert.match(page, /You learn this recipe by finishing the quest <strong>Master the Beaker<\/strong>\./);
});

it('no quest-taught recipe says "use it a bit more"', () => {
  const recipes = content('recipes.json');
  const items = content('item-info.json').items;
  const bad = [];
  for (const r of Object.values(recipes.recipes || recipes)) {
    if (!r?.taughtBy) continue;
    for (const out of r.outputs || []) {
      for (const row of items[out.classTsid] || []) {
        if (/a bit more/.test(row[1]) && JSON.stringify(row[2] || []).includes(`"recipe","${r.id}"`)) bad.push(out.classTsid);
      }
    }
  }
  assert.deepEqual(bad, []);
});
