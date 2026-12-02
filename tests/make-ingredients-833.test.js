/**
 * #833: clicking an ingredient in Make, as Glitch did (glitch-client CC0):
 *   MakingComponentUI.as  each ingredient's name opens Get Info (77, 312-324); when a recipe makes it
 *     and its tool works, a Make button, "Make More" once you carry some (159-217), else the reason
 *     why not (getToolString 222-286);
 *   MakingDialog.as  Make opens that recipe as a new pane, "Making X for Y" under the title
 *     (startWithRecipeId 224-262, onRecipeClick 499-511); Back goes to the recipe it came from
 *     (onBackClick 566+); the finished pane's Done reads "Back to making <parent>" (380-388).
 * Ours before: ingredient rows were plain text and Back went one level, to the list.
 * Run: node --test tests/make-ingredients-833.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  aOrAn,
  backToMakingLabel,
  haveLine,
  ingredientAction,
  ingredientRecipes,
  makingForLine,
  pickIngredientRecipe,
  pluralName,
} from '../public/js/make-ingredients.js?v=a9123960';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
const recipes = JSON.parse(readFileSync(join(ROOT, 'public/assets/content/recipes.json'), 'utf8'));
const client = join(ROOT, '../glitch-client/com/tinyspeck/engine');

describe('#833 an ingredient row (MakingComponentUI.as)', () => {
  it('finds the recipe that makes an ingredient, never the one it is for (Sammich needs a Bun from the Frying Pan)', () => {
    const subs = ingredientRecipes('bun', recipes, ['sammich']);
    assert.ok(subs.length >= 1);
    assert.equal(subs[0].recipe.tool, 'frying_pan');
    assert.deepEqual(ingredientRecipes('sammich', recipes, ['sammich', 'deluxe_sammich']).filter((s) => s.key === 'sammich'), []);
    assert.deepEqual(ingredientRecipes('meat', recipes, []).filter((s) => s.recipe.outputs.some((o) => o.classTsid === 'meat') === false), []);
  });

  it('of several recipes, one you can make wins, then one whose tool you carry', () => {
    const a = { key: 'a', recipe: { tool: 'x' } };
    const b = { key: 'b', recipe: { tool: 'y' } };
    const c = { key: 'c', recipe: { tool: 'z' } };
    const checks = { a: { ok: false, reason: 'tool' }, b: { ok: false, reason: 'skill' }, c: { ok: false, reason: 'ingredients' } };
    assert.equal(pickIngredientRecipe([a, b, c], (r) => checks[{ x: 'a', y: 'b', z: 'c' }[r.tool]]).key, 'c');
    checks.c = { ok: false, reason: 'tool' };
    assert.equal(pickIngredientRecipe([a, b, c], (r) => checks[{ x: 'a', y: 'b', z: 'c' }[r.tool]]).key, 'b');
    assert.equal(pickIngredientRecipe([], () => null), null);
  });

  it('Make, or Make More once you carry some (215); missing ingredients of its own still show Make', () => {
    assert.deepEqual(ingredientAction({ ok: true }, { have: 0 }), { make: 'Make' });
    assert.deepEqual(ingredientAction({ ok: false, reason: 'ingredients' }, { have: 3 }), { make: 'Make More' });
  });

  it('the reasons, in getToolString\'s words', () => {
    const label = (id) => ({ frying_pan: 'Frying Pan', awesome_pot: 'Awesome Pot', construction_tool: 'Construction Tool' })[id] || id;
    const text = (a) => a.reason.map((p) => (typeof p === 'string' ? p : p.text)).join('');
    assert.equal(text(ingredientAction({ ok: false, reason: 'tool', tool: 'frying_pan' }, { toolLabel: label })), 'You need a Frying Pan to make this');
    assert.equal(text(ingredientAction({ ok: false, reason: 'tool', tool: 'awesome_pot' }, { have: 2, toolLabel: label })), 'You need an Awesome Pot to make more of this');
    assert.equal(text(ingredientAction({ ok: false, reason: 'tool', tool: 'construction_tool' }, { toolLabel: label })), 'Use a Construction Tool to make this');
    assert.deepEqual(ingredientAction({ ok: false, reason: 'tool', tool: 'frying_pan' }, { toolLabel: label }).reason[1], { item: 'frying_pan', text: 'Frying Pan' });
    assert.equal(text(ingredientAction({ ok: false, reason: 'broken_tool', tool: 'frying_pan' }, { toolLabel: label })), 'You need a working Frying Pan to make this');
    const skill = ingredientAction({ ok: false, reason: 'skill', skill: 'cheffery_1' }, { skillName: () => 'Cheffery I' });
    assert.equal(text(skill), 'You need Cheffery I to make this');
    assert.deepEqual(skill.reason[1], { skill: 'cheffery_1', text: 'Cheffery I' });
    assert.equal(text(ingredientAction({ ok: false, reason: 'undiscovered' })), "You haven't discovered this yet!");
    assert.equal(text(ingredientAction({ ok: false, reason: 'quest', quest: 'q' })), "You don't know how to make this");
    assert.equal(text(ingredientAction({ ok: false, reason: 'season', msg: 'Only on Pi Day.' })), 'Only on Pi Day.');
    assert.equal(aOrAn('Egg Plant'), 'an');
  });

  it('what you carry, in getHasString\'s words', () => {
    assert.deepEqual(haveLine(4, 1), { text: 'You have 4', short: false });
    assert.deepEqual(haveLine(1, 3), { text: 'You only have 1!', short: true });
    assert.deepEqual(haveLine(0, 1), { text: "You don't have any!", short: true });
  });

  it('"Making Buns for Sammiches" and "Back to making Sammiches"', () => {
    assert.equal(makingForLine(pluralName({ label: 'Bun', namePlural: 'Buns' }, 'bun'), pluralName({ label: 'Sammich', namePlural: 'Sammiches' }, 'sammich')), 'Making Buns for Sammiches');
    assert.equal(backToMakingLabel('Sammiches'), 'Back to making Sammiches');
    const dialog = readFileSync(join(client, 'port/MakingDialog.as'), 'utf8');
    assert.ok(dialog.includes("'Making '+item.label_plural+' for '+item_parent.label_plural"));
    assert.ok(dialog.includes("'Back to making '+item_parent.label_plural"));
  });
});

describe('#833 the Make window (game.js)', () => {
  it('each ingredient row is a Get Info name, what you carry, and its Make or reason, with the tool', () => {
    const row = game.slice(game.indexOf('function makeIngredientRowHtml('), game.indexOf('function makeNavBack('));
    assert.match(row, /class="make-ing-name" data-item-info-open="\$\{escapeHtml\(input\.classTsid\)\}"/);
    assert.match(row, /data-make-ingredient-make="\$\{escapeHtml\(sub\.key\)\}"/);
    assert.match(row, /data-make-ingredient-why/);
    assert.match(row, /class="make-ing-tool"/);
    // #894: the rows are drawn for the count chosen (and again when it changes).
    assert.match(game, /const ingredientsHtml = \(\) => \(recipe\.inputs \|\| \[\]\)\.map\(\(i\) => makeIngredientRowHtml\(recipe, i, recipeOpts, makeQty\)\)\.join\(''\);/);
    assert.doesNotMatch(game, /<div class="q-req">\$\{makeRowIconHtml\(i\.classTsid\)\} <strong>\$\{i\.qty\} \$\{lab\}<\/strong> · you have \$\{have\}<\/div>/, 'the inert row is gone');
  });

  it('Make keeps a stack of recipes; another tool you carry takes over the screen', () => {
    const fn = game.slice(game.indexOf('function makeIngredient('), game.indexOf('function makeBackToParent('));
    assert.match(fn, /makeStack\.push\(\{ key: makeSelected, view: makeView, tool: makeToolFilter, query: makeSearchQuery, qty: makeQty \}\)/);
    assert.match(fn, /if \(tool && tool !== makeToolFilter && TOOL_CATALOG\[tool\]\) \{\s*makeView = 'tool';\s*makeToolFilter = tool;/);
    const back = game.slice(game.indexOf('function makeBackToParent('), game.indexOf('function recipeOutputPlural('));
    assert.match(back, /const back = makeStack\.pop\(\);/);
    assert.match(back, /makeSelected = back\.key;/);
  });

  it('Back and Backspace go to the recipe it was made for, the pill naming it', () => {
    const nav = game.slice(game.indexOf('function makeNavBack('), game.indexOf('function makeGridKey('));
    assert.match(nav, /if \(makeSelected && makeStack\.length\) \{\s*makeBackToParent\(event\);/);
    // A recipe opened from a street project's ask names the project (project-make-833.test.js).
    assert.match(game, /const to = parent \? parent\.name : project \|\| \(makeSelected && inTool/);
  });

  it('the pane says "Making X for Y"; the finished pane offers only "Back to making ..."', () => {
    assert.match(game, /const forLine = makeStack\.length \? makingForLine\(recipeOutputPlural\(key\), recipeOutputPlural\(makeStack\[makeStack\.length - 1\]\.key\)\) : makeReturn \? makingForLine\(recipeOutputPlural\(key\), makeReturn\.label\) : '';/);
    assert.match(game, /<p class="make-for" data-make-for>/);
    const result = game.slice(game.indexOf('function showMakeResult('), game.indexOf('function makeBlockedLine('));
    // Glitch hid make_more_bt here (MakingDialog.as 380-388): the branch is the one button, and Enter presses it (ENTERKEY).
    assert.match(result, /\? `\s*<button type="button" class="btn-glitch-primary" data-mr-parent data-enter-primary>\$\{escapeHtml\(backToMakingLabel\(recipeOutputPlural\(parentKey\)\)\)\}<\/button>`\s*:/);
    assert.match(result, /\[data-mr-parent\]'\)\?\.addEventListener\('click', \(e\) => makeBackToParent\(e\)\)/);
  });

  it('a recipe opened any other way starts a new stack', () => {
    // resetMakeStack(): the stack and a street project's way back (project-make-833.test.js).
    const resets = game.match(/resetMakeStack\(\);/g) || [];
    assert.ok(resets.length >= 7, `${resets.length} resets`);
  });
});
