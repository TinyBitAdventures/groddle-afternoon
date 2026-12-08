/**
 * Report #1048: a shared Patch tree harvested today offered Harvest again, with no padlock, after the
 * page rebuilt its copy of the street's Patches (a reload, leaving and coming back): the plot the
 * server sent had no per-player count, so the rebuilt tree started at 0 harvests today. The server now
 * sends each player their own "harvests" (and a Wood Tree's "petWait" / "waterWait") in every plot
 * (patches.go viewerTree), and the page reads them, so the menu locks the verb with the original's
 * line (trant_bubble.js 490-503, wood_tree.js 486-497, 548, 588).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { getVerbsFor } from '../public/content.js?v=62339faf';
import { localPatchPlot, sharedTreeReady } from '../public/js/shared-patches.js?v=ce5f1234';

const now = Date.now();
const BUBBLE_LINE = 'You can only harvest from each tree 1 time per game day.';
const WOOD_LINE = 'You can only harvest from this tree once per game day.';

function bubble(tree = {}) {
  return {
    class: 'patch', kind: 'patch', stage: 'tree', since: now - 1e6,
    tree: { class: 'trant_bubble', maturity: 10, health: 8, fruit: 240, cap: 288, petted: false, watered: false, grownAt: now - 1e7, cycleAt: now - 1e5, ...tree },
  };
}

function wood(tree = {}) {
  return {
    class: 'patch', kind: 'patch', stage: 'tree', since: now - 1e6,
    tree: { class: 'wood_tree', maturity: 4, count: 0, petted: false, watered: false, grownAt: now - 1e7, woodPetted: 0, woodWatered: 0, ...tree },
  };
}

const ctx = (learned = []) => ({ pc: { energy: 100, mood: 100 }, inv: { hatchet: 1, watering_can: 1 }, tools: {}, skills: { learned }, learned });

function menu(plot, learned = []) {
  const target = { classId: plot.tree.classId, state: plot.tree.state };
  return Object.fromEntries(getVerbsFor(target, ctx(learned)).map((v) => [v.id, v]));
}

describe('#1048 a shared Patch tree keeps its padlock after the page rebuilds its copy', () => {
  it('a Bubble Tree harvested today: Harvest locked with the original line after a reload', () => {
    // The page's copy was dropped (freshCopy): no prev, only the server's plot.
    const plot = localPatchPlot('patch:0', bubble({ harvests: 1 }), 0, now, null);
    assert.equal(plot.tree.state.harvestsToday, 1);
    const harvest = menu(plot).harvest;
    assert.equal(harvest.enabled, false, 'the menu locks Harvest (the server says daily_limit)');
    assert.equal(harvest.reason, BUBBLE_LINE);
    assert.equal(sharedTreeReady(plot.tree.state, 'trant_bubble', 'harvest', ctx()), false, 'and nothing is asked');
  });

  it('another player on the street, with none today, still has Harvest', () => {
    const plot = localPatchPlot('patch:0', bubble({ harvests: 0 }), 0, now, null);
    assert.equal(menu(plot).harvest.enabled, true);
    assert.equal(sharedTreeReady(plot.tree.state, 'trant_bubble', 'harvest', ctx()), true);
  });

  it('Arborology\'s second harvest: open at 1, locked at 2', () => {
    const learned = ['gardening_1', 'gardening_2', 'gardening_3'];
    assert.equal(menu(localPatchPlot('patch:0', bubble({ harvests: 1 }), 0, now, null), learned).harvest.enabled, true);
    const two = menu(localPatchPlot('patch:0', bubble({ harvests: 2 }), 0, now, null), learned).harvest;
    assert.equal(two.enabled, false);
    assert.equal(two.reason, 'You can only harvest from each tree 2 times per game day.');
  });

  it('a later frame sets the count; one without it (an older server) keeps the page\'s own', () => {
    const plot = localPatchPlot('patch:0', bubble({ harvests: 1 }), 0, now, null);
    const next = localPatchPlot('patch:0', bubble({ harvests: 0 }), 0, now, plot);
    assert.equal(next.tree.state.harvestsToday, 0, 'a new game day');
    next.tree.state.harvestsToday = 1;
    const old = localPatchPlot('patch:0', bubble(), 0, now, next);
    assert.equal(old.tree.state.harvestsToday, 1);
  });

  it('a Wood Tree: its harvest today and its 5-minute pet clock come back with the plot', () => {
    const plot = localPatchPlot('patch:0', wood({ harvests: 1, petWait: 120000, waterWait: 0 }), 0, now, null);
    assert.equal(plot.tree.state.harvestedToday, true);
    const verbs = menu(plot);
    assert.equal(verbs.harvest.enabled, false);
    assert.equal(verbs.harvest.reason, WOOD_LINE);
    assert.equal(verbs.pet.enabled, false);
    assert.equal(verbs.pet.reason, "I don't want to be petted right now!");
    assert.equal(verbs.water.enabled, true);
    assert.equal(sharedTreeReady(plot.tree.state, 'wood_tree', 'harvest', ctx()), false);
    assert.equal(sharedTreeReady(plot.tree.state, 'wood_tree', 'pet', ctx()), false);
    assert.equal(sharedTreeReady(plot.tree.state, 'wood_tree', 'water', ctx()), true);
    const other = localPatchPlot('patch:0', wood({ harvests: 0, petWait: 0, waterWait: 0 }), 0, now, null);
    assert.equal(menu(other).harvest.enabled, true, 'another player\'s Harvest stays open');
    assert.equal(menu(other).pet.enabled, true);
  });
});
