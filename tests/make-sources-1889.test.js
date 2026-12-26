/**
 * #1889: an ingredient more than one thing makes offers every way to make it. A Red Sno Cone's Red Elements offered
 * only Crush Dullite; Beryl and Sparkly give them too (glitch-GameServerJS items/ore_grinder.js onCrushComplete 569-583).
 * Run: node --test tests/make-sources-1889.test.js
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ingredientRecipes, ingredientSources, pickIngredientRecipe, sourceName } from '../public/js/make-ingredients.js?v=229e3d8c';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const recipes = JSON.parse(read('public/assets/content/recipes.json'));
/** canCraft's answer with every tool and skill, holding `held`. */
const holding = (...held) => (r) => (r.inputs.every((i) => held.includes(i.classTsid)) ? { ok: true } : { ok: false, reason: 'ingredients' });
const keys = (cls, check) => ingredientSources(ingredientRecipes(cls, recipes), check, cls).map((s) => s.key);

test('Red Elements offer all three rocks: the ones you hold first, then the one that gives the most', () => {
  assert.deepEqual(keys('element_red', holding()), ['crush_beryl', 'crush_dullite', 'crush_sparkly']);
  assert.deepEqual(keys('element_red', holding('sparkly')), ['crush_sparkly', 'crush_beryl', 'crush_dullite']);
  assert.deepEqual(keys('element_green', holding('dullite', 'beryl')), ['crush_dullite', 'crush_beryl', 'crush_sparkly']);
  assert.deepEqual(keys('element_shiny', holding()), ['crush_sparkly'], 'only Sparkly gives Shiny');
  assert.equal(pickIngredientRecipe(ingredientRecipes('element_red', recipes), holding('dullite'), 'element_red').key, 'crush_dullite');
});

test('a way you have no tool, skill or recipe for is not offered', () => {
  const check = (r) => (r.tool === 'splendid_spindle' ? { ok: false, reason: 'tool' } : { ok: true });
  assert.deepEqual(keys('thread', check), ['spin_thread']);
  assert.deepEqual(keys('diabolic_acid', (r) => (r.name === 'Abbasidose' ? { ok: false, reason: 'undiscovered' } : { ok: true })), ['diabolic_acid']);
});

test('two ways of one name are told apart by their tool', () => {
  const both = ingredientSources(ingredientRecipes('thread', recipes), () => ({ ok: true }), 'thread');
  assert.equal(both.length, 2);
  assert.deepEqual(both.map((s) => sourceName(s.recipe, both, (id) => id)).sort(), ['Thread (spindle)', 'Thread (splendid_spindle)']);
  assert.equal(sourceName(recipes.crush_beryl, ingredientSources(ingredientRecipes('element_red', recipes), () => ({ ok: true }), 'element_red')), 'Crush Beryl');
});

test('every ingredient of every recipe with more than one maker offers them all', () => {
  const used = new Set(Object.values(recipes).flatMap((r) => (r.inputs || []).map((i) => i.classTsid)));
  let many = 0;
  for (const cls of used) {
    const all = ingredientRecipes(cls, recipes).filter((c) => c.recipe.tool);
    const offered = ingredientSources(all, () => ({ ok: true }), cls);
    assert.equal(offered.length, all.length, cls);
    many += Number(all.length > 1);
  }
  assert.ok(many >= 5, `${many}`);
});

test('the grinder gives what ore_grinder.js gave', () => {
  const src = readFileSync(new URL('../../glitch-GameServerJS/items/ore_grinder.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf("this.class_crushing == 'beryl'"));
  for (const rock of ['beryl', 'dullite', 'sparkly']) {
    const at = body.indexOf(`this.class_crushing == '${rock}'`);
    const part = body.slice(at, body.indexOf('else if', at + 10));
    const want = [...part.matchAll(/class_tsid: '(element_\w+)', count: '(\d+)'/g)].map((m) => ({ classTsid: m[1], qty: Number(m[2]) }));
    assert.deepEqual(recipes[`crush_${rock}`].outputs, want, rock);
  }
});

test('the Make window and a street project draw a button for each', () => {
  const game = read('public/game.js');
  assert.match(game, /offer\?\.sources\.length > 1 \? makeIngredientSourcesHtml\(input\.classTsid, offer\)/);
  assert.match(read('public/js/features/street-jobs-feature.js'), /if \(offer\?\.sources\?\.length > 1\)/);
});
