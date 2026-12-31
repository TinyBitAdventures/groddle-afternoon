/** #2107: Smelt, Crush and Grind on the material itself, as Glitch's stacks had (js/material-verbs.js). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { MATERIAL_BUSY, MATERIAL_VERBS, materialVerb, materialVerbOpens } from '../public/js/material-verbs.js?v=f482bd92';
import { packToolVerbsFeature } from '../public/js/features/pack-tool-verbs-feature.js?v=39fe192f';
import { sortPackRows } from '../public/js/pack-verb-order.js?v=19809155';

const recipes = JSON.parse(readFileSync(new URL('../public/assets/content/recipes.json', import.meta.url), 'utf8'));
const book = recipes.recipes || recipes;
const all = { have: 9, knows: () => true, working: () => true, making: false };

describe('#2107 a tool\'s work on the material itself', () => {
  it('each opens a real recipe of that tool, made from that material', () => {
    for (const [cls, row] of Object.entries(MATERIAL_VERBS)) {
      if (!row.recipe) continue;
      const recipe = book[row.recipe];
      assert.ok(recipe, row.recipe);
      assert.ok(row.verb.tools.includes(recipe.tool), `${cls}: ${recipe.tool}`);
      assert.deepEqual(recipe.inputs.map((i) => i.classTsid), [cls]);
      assert.equal(row.verb.skill, recipe.skill || (cls === 'barnacle' ? 'refining_1' : ''), cls);
    }
    assert.deepEqual(materialVerbOpens('all_spice', 'material_grind'), { tool: 'spice_mill' });
    assert.equal(materialVerbOpens('all_spice', 'material_crush'), null);
    assert.equal(materialVerbOpens('constructor', 'material_crush'), null);
  });
  it('a Cherry, a Plain Bean, a Plain Egg, a Plain Bubble and General Vapour open their own tool, which makes things of them', () => {
    const rows = { cherry: ['Change', 'fruit_changing_machine', ''], bean_plain: ['Season', 'bean_seasoner', 'botany_1'], egg_plain: ['Season', 'egg_seasoner', 'animalhusbandry_1'], plain_bubble: ['Tune', 'bubble_tuner', ''], general_vapour: ['Gassify', 'gassifier', ''] };
    for (const [cls, [label, tool, skill]] of Object.entries(rows)) {
      const verb = materialVerb(cls, all);
      assert.equal(verb.label, label);
      assert.equal(verb.enabled, true);
      assert.deepEqual(materialVerbOpens(cls, verb.id), { tool });
      assert.equal(MATERIAL_VERBS[cls].verb.skill, skill);
      assert.equal(materialVerb(cls, { ...all, knows: () => false }) === null, Boolean(skill), cls);
      assert.match(materialVerb(cls, { ...all, working: () => false }).reason, /^You could \w+ this with a working /);
      assert.ok(Object.values(book).some((r) => r.tool === tool && r.inputs.some((i) => i.classTsid === cls)), `${tool} makes something of ${cls}`);
    }
  });
  it('hidden without the skill, greyed out with Glitch\'s words, in the source\'s order', () => {
    assert.equal(materialVerb('metal_rock', { ...all, knows: () => false }), null);
    assert.equal(materialVerb('metal_rock', { ...all, have: 4, working: () => false }).reason, 'You need at least five Metal Rocks to smelt.');
    assert.equal(materialVerb('beryl', { ...all, working: () => false }).reason, 'You could crush this with a working Grinder.');
    assert.equal(materialVerb('beryl', { ...all, working: (t) => t === 'grand_ol_grinder' }).enabled, true);
    assert.equal(materialVerb('all_spice', { ...all, knows: () => false, making: true }).reason, MATERIAL_BUSY);
    assert.equal(materialVerb('apple', all), null);
  });
  it('the feature offers it, and opens Make on it only when it can', () => {
    const opened = [];
    const engine = (tools) => ({ inv: { sparkly: 3, ...Object.fromEntries(tools.map((t) => [t, 1])) }, learnedSkills: ['refining_1'], openMakeFor: (k) => opened.push(k), openMakeWith: (t) => opened.push(t) });
    const has = engine(['ore_grinder']);
    const rows = packToolVerbsFeature.packVerbs('sparkly', has);
    assert.equal(rows.length, 1, JSON.stringify(rows));
    assert.equal(rows[0].enabled, true, rows[0].reason);
    assert.equal(packToolVerbsFeature.runPackVerb('sparkly', 'material_crush', has), true);
    assert.equal(packToolVerbsFeature.runPackVerb('sparkly', 'material_crush', engine([])), true);
    assert.deepEqual(opened, ['crush_sparkly']);
  });
  it('sits where Glitch had it, just after Give and Drop\'s own numbers', () => {
    const order = sortPackRows('metal_rock', [{ label: 'Find Sellers' }, { label: 'Smelt' }, { label: 'Give to…', sortOn: 52 }]).map((r) => r.label);
    assert.deepEqual(order, ['Give to…', 'Smelt', 'Find Sellers']);
  });
});
