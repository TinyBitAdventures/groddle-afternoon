// #972 (Austin 2026-12-04): a tool that wears is used most worn first. With no copy named, a verb
// takes the most worn copy that has any wear left; a use that costs more than that copy has left
// still happens and breaks it. A copy the player names (a drag, its own pack verb) is that copy,
// with the same free last use. Fuel tanks and charges keep Glitch's rule.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  bindToolInventory,
  canUseTool,
  createToolConditionState,
  getToolCondition,
  setToolRemaining,
  toolCopies,
  toolCopyInUse,
  useToolCondition,
} from '../public/js/tools.js?v=8e4a8635';
import { createResourceNode, harvestResourceNode } from '../public/js/resource-nodes.js?v=bcc18c95';
import { findWorkingPick } from '../public/js/mining.js?v=4267acf5';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RECIPE_CATALOG, setRecipeCatalog, toolRunsLeft } from '../public/js/making.js?v=23152d32';

setRecipeCatalog(JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public/assets/content/recipes.json'), 'utf8')));

const ctx = (extra = {}) => ({ now: 1_700_000_000_000, dayKey: 'd1', rng: () => 0.5, ...extra });

function held(cls, ...remaining) {
  const inv = { [cls]: remaining.length };
  const tools = bindToolInventory(createToolConditionState(), inv);
  remaining.forEach((r, i) => setToolRemaining(tools, cls, r, { copy: i }));
  return { inv, tools };
}

describe('#972 the shared rule (tools.js)', () => {
  it('the copy in use is the most worn one with wear left, whatever the pack order', () => {
    const { tools } = held('scraper', 50, 1, 20);
    assert.equal(toolCopyInUse(tools, 'scraper'), 1);
    assert.equal(getToolCondition(tools, 'scraper').copy, 1);
    setToolRemaining(tools, 'scraper', 0, { copy: 1 });
    assert.equal(toolCopyInUse(tools, 'scraper'), 2, 'a broken copy is skipped');
  });

  it('a use that costs more than the copy has left still happens and breaks it', () => {
    const { tools } = held('scraper', 1, 50);
    assert.equal(canUseTool(tools, 'scraper', 2).ok, true);
    const use = useToolCondition(tools, 'scraper', 2);
    assert.equal(use.ok, true);
    assert.equal(use.copy, 0);
    assert.equal(use.broke, true);
    assert.deepEqual(toolCopies(tools, 'scraper').map((c) => c.remaining), [0, 50]);
    assert.equal(useToolCondition(tools, 'scraper', 2).copy, 1, 'then the next one');
  });

  it('a named copy is used, with the same free last use', () => {
    const { tools } = held('shovel', 30, 1);
    const use = useToolCondition(tools, 'shovel', 5, { copy: 1 });
    assert.equal(use.ok, true);
    assert.equal(use.copy, 1);
    assert.equal(use.broke, true);
    assert.deepEqual(toolCopies(tools, 'shovel').map((c) => c.remaining), [30, 0]);
  });

  it('a broken copy still refuses; exact asks whether one copy holds it all', () => {
    const { tools } = held('pick', 0);
    assert.equal(canUseTool(tools, 'pick', 1).ok, false);
    const two = held('pick', 3);
    assert.equal(canUseTool(two.tools, 'pick', 5, { exact: true }).ok, false);
    assert.equal(canUseTool(two.tools, 'pick', 5).ok, true);
  });

  it('fuel tanks keep the old rule (a machine needs the fuel)', () => {
    const { tools } = held('metalmaker', 1);
    assert.equal(canUseTool(tools, 'metalmaker', 6).ok, false);
  });
});

describe('#972 the tools that refused or skipped a worn copy', () => {
  it('ice nubbin: a 1/50 scraper first scrapes once and breaks (it used to refuse)', () => {
    const { inv, tools } = held('scraper', 1, 50);
    const r = harvestResourceNode(createResourceNode('ice_knob'), inv, { energy: 50 }, ctx({ toolState: tools }));
    assert.equal(r.ok, true, `refused: ${r.message}`);
    assert.deepEqual(toolCopies(tools, 'scraper').map((c) => c.remaining), [0, 50]);
  });

  it('ice nubbin: a 50/50 scraper first and a 1/50 second takes the worn one', () => {
    const { inv, tools } = held('scraper', 50, 1);
    const r = harvestResourceNode(createResourceNode('ice_knob'), inv, { energy: 50 }, ctx({ toolState: tools }));
    assert.equal(r.ok, true, `refused: ${r.message}`);
    assert.deepEqual(toolCopies(tools, 'scraper').map((c) => c.remaining), [50, 0]);
  });

  it('dirt pile: a shovel with 1 point left digs and breaks', () => {
    const { inv, tools } = held('shovel', 1);
    const r = harvestResourceNode(createResourceNode('dirt_pile'), inv, { energy: 80 }, ctx({ toolState: tools }));
    assert.equal(r.ok, true, `refused: ${r.message}`);
    assert.equal(toolCopies(tools, 'shovel')[0].remaining, 0);
  });

  it('dirt pile: shovels in pack order take the most worn working copy, not the first', () => {
    const { inv, tools } = held('shovel', 90, 10);
    const order = [{ cls: 'shovel', copy: 0 }, { cls: 'shovel', copy: 1 }];
    harvestResourceNode(createResourceNode('dirt_pile'), inv, { energy: 80 }, ctx({ toolState: tools, toolOrder: order }));
    const left = toolCopies(tools, 'shovel').map((c) => c.remaining);
    assert.equal(left[0], 90);
    assert.ok(left[1] < 10, `the worn shovel dug: ${left}`);
  });

  it('mining: a 1-point Pick is swung (free last use) rather than refused', () => {
    const { inv, tools } = held('pick', 1);
    assert.equal(findWorkingPick(inv, tools, 2), 'pick');
  });

  it('a verb batch: the worn copy takes the batch, its last unit may break it', () => {
    const recipe = RECIPE_CATALOG.plain_metal;
    const { inv, tools } = held('smelter', 4, 100);
    inv.metal_rock = 500;
    const opts = { toolState: tools, learned: ['smelting_1'], upgrades: [] };
    // Smelting wears 3 an ingot: the 4-point copy takes one, and a second that breaks it.
    assert.equal(toolRunsLeft(inv, recipe, opts, 50), 2);
    setToolRemaining(tools, 'smelter', 0, { copy: 0 });
    assert.equal(toolRunsLeft(inv, recipe, opts, 50), 34, 'then the full one: 33 ingots and a 34th that breaks it');
  });
});
