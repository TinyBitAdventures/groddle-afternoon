/**
 * #1230: a player with a broken Grinder and a working Grand Ol' Grinder was told "You need a working
 * Grinder" by the Make window. Its one grinder tile is the Grinder (listMakingTools keeps recipe tools),
 * so craftOpts passed useTool 'ore_grinder' and recipeToolChosen took the broken one. In Glitch any
 * working grinder crushed (dullite.js 108, 124-133: is_working_grinder, findFirst); only a broken
 * one's own Crush refused (grand_ol_grinder.js 320). A tile's tool now gives way to a working one of
 * its family; the pack card of the broken one still refuses (useToolPinned).
 * Run: node --test tests/r1230-broken-grinder-tile.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  RECIPE_CATALOG,
  canCraft,
  craftRecipeBatch,
  listMakingTools,
  recipeBlockedLine,
  recipeToolChosen,
  setRecipeCatalog,
} from '../public/js/making.js?v=e007760f';
import { createToolConditionState, getToolCondition, setToolRemaining } from '../public/js/tools.js?v=0ee68ad3';

const root = join(import.meta.dirname, '..');
setRecipeCatalog(JSON.parse(readFileSync(join(root, 'public/assets/content/recipes.json'), 'utf8')));
const CRUSH = RECIPE_CATALOG.crush_dullite;

/** The reporter's pack: a worn-out Grinder (0 uses) and a working Grand Ol' Grinder. */
function setup() {
  const inv = { dullite: 50, ore_grinder: 1, grand_ol_grinder: 1, bag_elemental_pouch: 1 };
  const toolState = createToolConditionState();
  setToolRemaining(toolState, 'ore_grinder', 0);
  const pc = { energy: 5000, maxEnergy: 5000, mood: 100, maxMood: 100, imagination: 0, xp: 0, level: 20, imaginationUpgrades: [] };
  return { inv, toolState, pc, opts: { learned: ['refining_1'], upgrades: [], toolState, rng: () => 0.99, requireTool: true } };
}

describe('#1230 a broken Grinder does not block the Grinder tile', () => {
  it('the Make window shows one grinder tile, the Grinder', () => {
    const ids = listMakingTools().map((x) => x.classTsid);
    assert.ok(ids.includes('ore_grinder'));
    assert.ok(!ids.includes('grand_ol_grinder'), "no tile for the Grand Ol' Grinder");
  });

  it("from the Grinder tile, the working Grand Ol' Grinder crushes", () => {
    const { inv, opts } = setup();
    const tile = { ...opts, useTool: 'ore_grinder' };
    assert.equal(canCraft(inv, CRUSH, opts).ok, true, 'without a tile it already worked');
    const check = canCraft(inv, CRUSH, tile);
    assert.equal(check.ok, true, `refused: ${check.reason} ${check.tool} -> "${recipeBlockedLine(CRUSH, check)}"`);
    assert.equal(recipeToolChosen(inv, CRUSH, tile, 1), 'grand_ol_grinder');
  });

  it("the crush wears the Grand Ol' Grinder and leaves the broken Grinder alone", () => {
    const { inv, pc, toolState, opts } = setup();
    const out = craftRecipeBatch(inv, pc, 'crush_dullite', 10, { ...opts, useTool: 'ore_grinder' });
    assert.equal(out.ok, true, String(out.msgs));
    assert.equal(out.made, 10);
    assert.equal(getToolCondition(toolState, 'ore_grinder').remaining, 0);
    assert.ok(getToolCondition(toolState, 'grand_ol_grinder').remaining < 500, "the Grand Ol' Grinder took the wear");
  });

  it('#1352: on the family tile, a working Grand Ol\' Grinder is preferred over a working Grinder; pack card still pins Grinder', () => {
    const { inv, toolState, opts } = setup();
    setToolRemaining(toolState, 'ore_grinder', 5);
    assert.equal(recipeToolChosen(inv, CRUSH, { ...opts, useTool: 'ore_grinder' }, 1), 'grand_ol_grinder');
    assert.equal(recipeToolChosen(inv, CRUSH, { ...opts, useTool: 'ore_grinder', useToolPinned: true }, 1), 'ore_grinder');
  });

  it('with both broken, the tile still names the Grinder', () => {
    const { inv, toolState, opts } = setup();
    setToolRemaining(toolState, 'grand_ol_grinder', 0);
    const check = canCraft(inv, CRUSH, { ...opts, useTool: 'ore_grinder' });
    assert.equal(check.ok, false);
    assert.equal(check.reason, 'broken_tool');
    assert.equal(check.tool, 'ore_grinder');
  });

  it("the broken Grinder's own pack card still refuses", () => {
    const { inv, opts } = setup();
    const check = canCraft(inv, CRUSH, { ...opts, useTool: 'ore_grinder', useToolPinned: true });
    assert.equal(check.ok, false);
    assert.equal(check.reason, 'broken_tool');
    assert.equal(check.tool, 'ore_grinder');
  });

  it('game.js pins the tool only from its own pack card', () => {
    const src = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(src, /useTool: makeToolFilter, \.\.\.\(makeToolPinned === makeToolFilter \? \{ useToolPinned: true \} : \{\}\)/);
    assert.match(src, /openMakePanel\(null, \{ tool: slot\.isTool \? classTsid : recipeTarget\.tool, pinned: Boolean\(slot\.isTool\) \}\)/);
    assert.match(src, /makeToolPinned = pinned && !makeStation && openTool && openTool === tool \? openTool : null;/);
    const openTile = src.slice(src.indexOf('function openMakeTool('), src.indexOf('function showMakeTools('));
    assert.match(openTile, /makeToolPinned = null;/, 'a tile clears the pin');
  });
});
