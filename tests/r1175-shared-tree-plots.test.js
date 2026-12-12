/**
 * #1175 (root R3): on Xhola Mades one player saw the street's Bubble Tree, a friend something else.
 * In Glitch a dead trant and the Patch it clears into were items in the street (include/trants.js die
 * replaceWith, patch.js plantBean): one for everyone. Here the plot a dead shared street tree left was
 * shared only on the 100 streets with soil (the server's patches.go adopt), each save kept its own
 * elsewhere, and a save's old death note hid the server's living tree (tree-death-feature
 * hideReplacedTrees). Austin 2026-12-11: shared Patches on every street.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { treeDeathFeature } from '../public/js/features/tree-death-feature.js?v=1fcb9b17';
import { stripSharedPlots } from '../public/js/shared-patches.js?v=71e8b206';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';
import { treeStreets } from '../tools/build-realtime-patches.mjs';

process.on('unhandledRejection', () => {});
const XHOLA = 'GIFU9C04IE72O8K';
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));

describe('#1175 the server shares a dead street tree\'s plot on every street with shared trees', { skip: skipWithoutServer }, () => {
  it('Xhola Mades: its trees are the server\'s, and so is the plot a dead one leaves', () => {
    const objects = json(serverPath('data', 'objects.json')).streets;
    const patches = json(serverPath('data', 'patches.json')).streets;
    assert.ok(objects[XHOLA]?.trees?.some((t) => t[1] === 'trant_bubble'), 'the street Bubble Tree is a shared server tree');
    assert.ok(patches[XHOLA], `${XHOLA} is not in data/patches.json: a dead tree's plot here is each player's own`);
  });

  it('every street with shared trees (its own or a built upgrade\'s) shares the plot a dead one leaves', () => {
    const objects = json(serverPath('data', 'objects.json'));
    const patches = json(serverPath('data', 'patches.json')).streets;
    const withTrees = [...treeStreets(objects)];
    assert.ok(withTrees.length > 700);
    const missing = withTrees.filter((t) => !patches[t]);
    assert.equal(missing.length, 0, `${missing.length} of ${withTrees.length} shared-tree streets keep dead trees' plots per save`);
  });
});

/** A page on Xhola Mades: online (a realtime client) or solo. */
function page(save, { online = true } = {}) {
  let interactables = [];
  return {
    mode: online ? 'multiplayer' : 'solo',
    streetTsid: XHOLA,
    street: { tsid: XHOLA, hubId: '92' },
    data: {},
    saves: 0,
    get interactables() { return interactables; },
    setData(k, v) { this.data[k] = String(v); },
    streetSlot: (id) => ((save.features ||= {})[id] ||= {}),
    streetWorld: () => save.world,
    unregister(t) { interactables = interactables.filter((e) => e !== t); t.sprite.destroyed = true; },
    register(t) { interactables.push(t); return t; },
    param: () => null,
    save() { this.saves += 1; },
    pushActivity() {},
    query(hook) {
      if (hook === 'realtimeClient' && online) return { state: 'online', me: { id: 7 } };
      return null;
    },
  };
}

/** A save whose tree-death notes say the street Bubble Tree (index 1) died, before deaths were shared. */
function staleSave() {
  const state = { maturity: 7, health: 8 };
  return {
    state,
    save: { features: { 'tree-death': { replaced: { 1: { classId: 'trant_bubble', soilClass: 'trant_bubble_dead', at: 1 } } } }, world: { trees: [{ state: {} }, { state }] } },
  };
}

describe('#1175 a save\'s old tree-death note never hides the server\'s living tree', () => {
  it('online the note only holds the tree until the server\'s word: living, the tree is back and the note goes', () => {
    treeDeathFeature._reset();
    const { state, save } = staleSave();
    const engine = page(save);
    const tree = engine.register({ classId: 'trant_bubble', state, treeIndex: 1, sprite: { x: 3106, y: 887, visible: true }, verbs: [] });
    treeDeathFeature.onStreetEnter(engine.street, engine);
    assert.ok(!tree.sprite.destroyed, 'the note destroyed the server\'s tree before it could say');
    assert.deepEqual(treeDeathFeature.sharedHeldTrees(), [tree], 'held for the server\'s word (street-objects-feature reconciles it)');
    // street-objects-feature: the server's snapshot has tree:1 living.
    assert.equal(treeDeathFeature.sharedTreeAlive(tree, engine), true);
    assert.ok(engine.interactables.includes(tree), 'the living tree is on the street again');
    assert.equal(tree.sprite.visible, true);
    assert.deepEqual(save.features['tree-death'].replaced, {}, 'the stale note went (once: the next visit holds nothing)');
    assert.equal(treeDeathFeature.sharedHeldTrees(), null);
    treeDeathFeature.onStreetEnter(engine.street, engine);
    assert.ok(engine.interactables.includes(tree));
  });

  it('online, when the server agrees the tree died, it goes as before', () => {
    treeDeathFeature._reset();
    const { state, save } = staleSave();
    const engine = page(save);
    const tree = engine.register({ classId: 'trant_bubble', state, treeIndex: 1, sprite: { x: 3106, y: 887, visible: true }, verbs: [] });
    treeDeathFeature.onStreetEnter(engine.street, engine);
    assert.equal(treeDeathFeature.sharedTreeDied(tree, { by: 0 }, engine), true);
    assert.ok(tree.sprite.destroyed && !engine.interactables.includes(tree));
    assert.ok(save.features['tree-death'].replaced[1], 'the note stays: it is true');
    assert.equal(treeDeathFeature.sharedHeldTrees(), null);
  });

  it('solo keeps its own world: its note hides its tree at once', () => {
    treeDeathFeature._reset();
    const { state, save } = staleSave();
    const engine = page(save, { online: false });
    const tree = engine.register({ classId: 'trant_bubble', state, treeIndex: 1, sprite: { x: 3106, y: 887, visible: true }, verbs: [] });
    treeDeathFeature.onStreetEnter(engine.street, engine);
    assert.ok(tree.sprite.destroyed && !engine.interactables.includes(tree));
    assert.equal(treeDeathFeature.sharedTreeAlive(tree, engine), null);
  });
});

describe('#1175 a player\'s own Seedling in a dead tree\'s plot never vanishes unseen', () => {
  it('the street becoming shared keeps it in the save for the site\'s hand-over (PatchPayout "round":"trees")', () => {
    const plot = { classTsid: 'patch', stage: 'seedling', seedling: { trantClass: 'trant_bubble', petted: 1 } };
    const slot = { plots: { 'tree:1': plot, 'tree:2': { classTsid: 'trant_bean_dead', stage: 'dead' } }, adopted: { 'tree:1': { x: 3106, y: 883 }, 'tree:2': { x: 994, y: 889 } } };
    assert.equal(stripSharedPlots(slot), 1);
    assert.equal(slot.plots['tree:1'], plot);
    assert.deepEqual(Object.keys(slot.adopted), ['tree:1']);
  });
});
