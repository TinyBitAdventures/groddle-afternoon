/**
 * #981: the Make window caps the count at the recipe's per-make limit (Glitch's task_limit: Tin 20 a make,
 * catalog_recipes.js recipe 174), but said "You can make up to 20." and the count stopped there with no word.
 * Glitch (MakingDetailsUI.as 168-177): "You can make 20 at a time" when the limit set the most, else
 * "You can make up to N". Now the window says so, and a line under the count says it when the count stops
 * at the limit. The limits are unchanged.
 * Run: node --test tests/make-at-a-time-981.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recipeTaskLimit } from '../public/js/making.js?v=fa88ae54';
import { makeAtATimeLine, makeCountAtLimit, makeHowManyLine } from '../public/js/make-ingredients.js?v=bcbf4899';

const recipes = JSON.parse(readFileSync(new URL('../public/assets/content/recipes.json', import.meta.url), 'utf8'));
const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');

describe('#981 the Make window says the per-make limit', () => {
  it('Tin takes 20 a make, as Glitch (task_limit 20; tongs take no batch-size card)', () => {
    assert.equal(recipes.tin.taskLimit, 20);
    assert.equal(recipeTaskLimit(recipes.tin, ['recipe_task_limit_machines_2', 'recipe_task_limit_transmog_2']), 20);
  });

  it('"at a time" when the limit sets the most, "up to" otherwise', () => {
    assert.equal(makeHowManyLine(20, 20), 'You can make 20 at a time.');
    assert.equal(makeHowManyLine(7, 20), 'You can make up to 7.');
    assert.equal(makeHowManyLine(0, 20), 'You can make up to 0.');
    // A verb batch has no limit (Infinity): never "at a time".
    assert.equal(makeHowManyLine(150, Infinity), 'You can make up to 150.');
    assert.equal(makeAtATimeLine(20), 'You can make 20 at a time.');
    assert.equal(makeAtATimeLine(Infinity), '');
  });

  it('the count held at the limit is known, and only for a real limit', () => {
    assert.equal(makeCountAtLimit(20, 20), true);
    assert.equal(makeCountAtLimit(19, 20), false);
    assert.equal(makeCountAtLimit(99, Infinity), false);
  });

  it('the Make detail uses them: the line above the count and the line under it', () => {
    const i = game.indexOf('const calcMaxMake = () => {');
    const detail = game.slice(i, game.indexOf("detail.querySelector('[data-make-go]')?.addEventListener('click'", i));
    assert.match(detail, /const howMany = makeHowManyLine\(maxMake, taskLimit\);/);
    assert.doesNotMatch(detail, /You can make up to \$\{maxMake\}/);
    assert.match(detail, /data-make-limit\$\{limitLineShown\(\) \? '' : ' hidden'\}>\$\{escapeHtml\(makeAtATimeLine\(taskLimit\)\)\}<\/p>/);
    assert.match(detail, /if \(limitLine\) limitLine\.hidden = !limitLineShown\(\);/);
  });
});
