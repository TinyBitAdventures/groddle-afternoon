/**
 * #884 (root R5): the Make panel's Max stopped at the ingredients, the energy and the fuel (#675), not
 * at the tool's uses left, so Max on a worn Grinder offered a crush that verbBatchWornLine then refused.
 * Austin (2026-12-01): cap Max at the uses left. One shared count, making.js toolRunsLeft, is read by
 * Max (game.js maxMake) and by the worn-tool refusal, for every tool that wears.
 * Glitch's own Max did not look at wear (InteractionMenuController.as 1319, MakingDetailsUI.as 168).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  RECIPE_CATALOG,
  VERB_WORN_LINES,
  craftRecipeBatch,
  recipeTaskLimit,
  setRecipeCatalog,
  toolRunsLeft,
  verbBatchWornLine,
} from '../public/js/making.js?v=d608a92f';
import { TOOL_CONDITION_CATALOG, bindToolInventory, createToolConditionState, getToolCondition, isWearTool, setToolRemaining, toolCopies } from '../public/js/tools.js?v=de68495a';

const root = join(import.meta.dirname, '..');
setRecipeCatalog(JSON.parse(readFileSync(join(root, 'public/assets/content/recipes.json'), 'utf8')));

const rich = () => ({ energy: 1e6, maxEnergy: 1e6, mood: 100, maxMood: 100, imagination: 0, xp: 0, level: 60, imaginationUpgrades: [] });

describe('#884 Max stops at the tool\'s uses left', () => {
  it('a fresh Grinder: Max is what it can crush, and the refusal starts one past it', () => {
    const inv = { dullite: 200, ore_grinder: 1, bag_elemental_pouch: 1 };
    const toolState = createToolConditionState();
    const opts = { learned: ['refining_1'], upgrades: [], toolState };
    const recipe = RECIPE_CATALOG.crush_dullite;
    // game.js maxMake: task limit, inputs, then the tool.
    let max = recipeTaskLimit(recipe);
    for (const inp of recipe.inputs) max = Math.min(max, Math.floor((inv[inp.classTsid] || 0) / inp.qty));
    assert.equal(max, 200);
    max = Math.min(max, toolRunsLeft(inv, recipe, opts, max));
    const left = getToolCondition(toolState, 'ore_grinder').remaining;
    assert.ok(max < 200, `${left} uses can't crush 200`);
    assert.equal(verbBatchWornLine(inv, recipe, max, opts), null, `Max ${max} is refused`);
    assert.equal(verbBatchWornLine(inv, recipe, max + 1, opts), VERB_WORN_LINES.ore_grinder);
  });

  it('game.js maxMake reads the same count', () => {
    const src = readFileSync(join(root, 'public/game.js'), 'utf8');
    const block = src.slice(src.indexOf('const maxMake = (() => {'), src.indexOf('makeQty = Math.max(1, Math.min(makeQty, Math.max(1, maxMake || 1)));'));
    assert.match(block, /toolRunsLeft\(inv, recipe, craftOpts\(recipe\), m\)/);
  });

  it('every tool that wears: a batch of Max makes them all, and no more fit', () => {
    const byTool = {};
    for (const [key, r] of Object.entries(RECIPE_CATALOG)) {
      if (r.tool && isWearTool(r.tool) && !r.inputs?.some((i) => i.full)) (byTool[r.tool] ||= []).push(key);
    }
    const tools = Object.keys(byTool);
    assert.ok(tools.length >= 20, `${tools.length} wearing tools`);
    for (const tool of tools) {
      const key = byTool[tool][0];
      const recipe = RECIPE_CATALOG[key];
      const inv = { [tool]: 1, bag_elemental_pouch: 1 };
      for (const i of recipe.inputs || []) inv[i.classTsid] = (inv[i.classTsid] || 0) + i.qty * 400;
      const toolState = bindToolInventory(createToolConditionState(), inv);
      setToolRemaining(toolState, tool, Math.min(TOOL_CONDITION_CATALOG[tool].capacity, 9));
      const opts = { toolState, requireSkill: false, learned: [], upgrades: [], rng: () => 0.99, now: 0 };
      const max = toolRunsLeft(inv, recipe, opts, 300);
      assert.ok(Number.isFinite(max), `${tool}: a count`);
      const run = craftRecipeBatch(inv, rich(), key, max + 3, opts);
      assert.equal(run.made, max, `${tool} (${key}): Max ${max}, made ${run.made}`);
    }
  });

  it('a second copy carries on, and a half-wear card doubles the count', () => {
    const recipe = RECIPE_CATALOG.simple_slaw;
    assert.equal(recipe.tool, 'knife_and_board');
    const inv = { knife_and_board: 2 };
    for (const i of recipe.inputs) inv[i.classTsid] = i.qty * 400;
    const toolState = bindToolInventory(createToolConditionState(), inv);
    setToolRemaining(toolState, 'knife_and_board', 3, { copy: 0 });
    setToolRemaining(toolState, 'knife_and_board', 4, { copy: 1 });
    assert.deepEqual(toolCopies(toolState, 'knife_and_board').map((c) => c.remaining), [3, 4]);
    const opts = { toolState, requireSkill: false, learned: [], upgrades: [], rng: () => 0.99, now: 0 };
    const plain = toolRunsLeft(inv, recipe, opts, 99);
    assert.equal(plain, 7);
    const half = toolRunsLeft(inv, recipe, { ...opts, upgrades: ['ezcooking_tool_wear'] }, 99);
    assert.ok(half > plain, `half wear: ${half}`);
    // Nothing real was spent counting.
    assert.deepEqual(toolCopies(toolState, 'knife_and_board').map((c) => c.remaining), [3, 4]);
    const run = craftRecipeBatch(inv, { ...rich(), imaginationUpgrades: ['ezcooking_tool_wear'] }, 'simple_slaw', 99, { ...opts, upgrades: ['ezcooking_tool_wear'] });
    assert.equal(run.made, half);
  });

  it('a tool that does not wear has no cap', () => {
    const r = Object.values(RECIPE_CATALOG).find((x) => x.tool === 'spice_mill');
    assert.equal(toolRunsLeft({ spice_mill: 1 }, r, { toolState: createToolConditionState() }), Infinity);
  });
});
