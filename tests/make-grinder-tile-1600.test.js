/**
 * #1600 (T11, 12-19): "even though I have a Grand Ol' Grinder, it doesn't show as an optional tool; only
 * the basic Grinder shows." The Make window keeps one grinder tile (listMakingTools keeps recipe tools), and
 * a make from it uses a Grand Ol' Grinder first (#1352, recipeToolChosen), but the tile always wore the
 * Grinder's name and icon. makePanelIcon now names and pictures the copy the tile makes with, so the tile,
 * the window's title icon and the tool screen's title follow it.
 * Run: node --test tests/make-grinder-tile-1600.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { RECIPE_CATALOG, TOOL_CATALOG, hasTool, listMakingTools, makePanelIcon, recipeToolChosen, setRecipeCatalog } from '../public/js/making.js?v=eca8e5bf';
import { groupMakingTools } from '../public/js/make-tools.js?v=86877c3e';
import { createToolConditionState, setToolRemaining } from '../public/js/tools.js?v=485be1b4';

const root = join(import.meta.dirname, '..');
setRecipeCatalog(JSON.parse(readFileSync(join(root, 'public/assets/content/recipes.json'), 'utf8')));
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const CRUSH = RECIPE_CATALOG.crush_dullite;
const GRAND = "Grand Ol' Grinder";

/** What the tile shows and what a make from it wears. */
function tile(inv, toolState = null) {
  const icon = makePanelIcon('ore_grinder', inv, toolState);
  return { label: icon.label, src: icon.src, broken: icon.broken, wears: recipeToolChosen(inv, CRUSH, { useTool: 'ore_grinder', toolState }) };
}

describe('#1600 the Grinder tile wears the grinder it makes with', () => {
  it('only a Grand Ol\' Grinder: the one tile is named and pictured for it', () => {
    const inv = { grand_ol_grinder: 1 };
    const groups = groupMakingTools(listMakingTools(), (id) => hasTool(inv, id));
    const mining = groups.find((g) => g.id === 'mining')?.tools.map((t) => t.classTsid) || [];
    assert.deepEqual(mining.filter((id) => /grinder/.test(id)), ['ore_grinder'], 'still one grinder tile');
    const t = tile(inv);
    assert.equal(t.wears, 'grand_ol_grinder');
    assert.equal(t.label, GRAND);
    assert.equal(t.src, TOOL_CATALOG.grand_ol_grinder.icon);
    assert.notEqual(t.src, TOOL_CATALOG.ore_grinder.icon);
  });

  it('both: the Grand Ol\' Grinder, which a make uses first; a worn-out one gives way to the Grinder', () => {
    const inv = { ore_grinder: 1, grand_ol_grinder: 1 };
    assert.deepEqual(tile(inv), { label: GRAND, src: TOOL_CATALOG.grand_ol_grinder.icon, broken: false, wears: 'grand_ol_grinder' });
    const worn = createToolConditionState();
    setToolRemaining(worn, 'grand_ol_grinder', 0);
    assert.deepEqual(tile(inv, worn), { label: 'Grinder', src: TOOL_CATALOG.ore_grinder.icon, broken: false, wears: 'ore_grinder' });
  });

  it('only a plain Grinder, or none: the Grinder as before', () => {
    assert.equal(tile({ ore_grinder: 1 }).label, 'Grinder');
    assert.equal(tile({}).label, 'Grinder');
    assert.equal(tile({}).src, TOOL_CATALOG.ore_grinder.icon);
    assert.equal(makePanelIcon('saucepan', { saucepan: 1 }).label, TOOL_CATALOG.saucepan.label, 'a tool with no stand-ins keeps its own');
  });

  it('a lone worn-out Grand Ol\' Grinder: its broken picture and its name', () => {
    const worn = createToolConditionState();
    setToolRemaining(worn, 'grand_ol_grinder', 0);
    const icon = makePanelIcon('ore_grinder', { grand_ol_grinder: 1 }, worn);
    assert.equal(icon.broken, true);
    assert.equal(icon.label, GRAND);
  });

  it('game.js names the tile and the tool screen from makePanelIcon', () => {
    assert.match(game, /<span class="tool-label">\$\{escapeHtml\(icon\.label\)\}<\/span>/);
    assert.match(game, /const toolLabel = \(TOOL_CATALOG\[makeToolFilter\] && makePanelIcon\(makeToolFilter,/);
  });
});
