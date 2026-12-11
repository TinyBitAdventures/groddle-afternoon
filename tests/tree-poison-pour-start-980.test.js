/**
 * #980 (online): carrying Tree Poison, petting or watering a tree played the poison pour (the bottle over
 * the tree and POTION_GENERIC). The Pour row's durationMs was a getter that began the pour on its first
 * read, and the online menu copies its rows (street-objects greyWaitingVerbs, game.js playHereVerbs).
 * Glitch played the bottle only for Pour (potion_tree_poison.js 331-413). Now durationMs is plain and the
 * pour begins in verbStarted (game.js beginVerbAction), as resource-nodes does; Patches' tool rows the same.
 * Run: node --test tests/tree-poison-pour-start-980.test.js
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { readFileSync } from 'node:fs';
import { TREE_POISON, TREE_ANTIDOTE, BOTANY_SKILL } from '../public/js/tree-poison.js?v=c27031ff';
import { treeDeathFeature } from '../public/js/features/tree-death-feature.js?v=ab4e0f57';
import { greyWaitingVerbs, POUR_VERBS } from '../public/js/street-objects.js?v=d9e5d94e';

function setup() {
  const sounds = [];
  const tree = { classId: 'trant_fruit', label: 'Fruit Tree', state: { classTsid: 'trant_fruit', maturity: 7, health: 8 }, sprite: { x: 500, y: 902, height: 200 } };
  const engine = {
    interactables: [tree],
    inv: { [TREE_POISON]: 1, [TREE_ANTIDOTE]: 0 },
    pc: { mood: 100, energy: 100, energyMax: 100 },
    learnedSkills: [BOTANY_SKILL],
    player: { x: 450, y: 902 },
    activeBuffIds: () => [],
    buffRow: () => null,
    homeContext: () => ({ inHome: false }),
    param: () => null,
    setData: () => {},
    playSound: (key) => sounds.push(key),
  };
  const verbs = [
    { id: 'pet', label: 'pet', enabled: true, sort: 10 },
    { id: 'water', label: 'water', enabled: true, sort: 20 },
  ];
  return { engine, tree, verbs, sounds };
}

describe('#980 tree verbs while carrying Tree Poison', () => {
  beforeEach(() => treeDeathFeature._reset());

  it('the menu offers the poison row (precondition)', () => {
    const { engine, tree, verbs } = setup();
    const rows = treeDeathFeature.decorateVerbs(tree, verbs, engine);
    assert.ok(rows.some((r) => r.id === 'treepoison:poison' && r.enabled));
  });

  it('copying the menu rows (street-objects greyWaitingVerbs, online while a pet/water waits) starts no pour', () => {
    const { engine, tree, verbs, sounds } = setup();
    const rows = treeDeathFeature.decorateVerbs(tree, verbs, engine);
    // street-objects-feature decorateVerbs: every row sharedVerbOn knows on a street tree is greyed with { ...v }.
    greyWaitingVerbs(rows, (v) => v.id === 'pet' || v.id === 'water' || Boolean(POUR_VERBS[v.id]));
    assert.equal(treeDeathFeature._state().pouring, null, 'a pour began though Pour was never chosen');
    assert.deepEqual(sounds, [], 'POTION_GENERIC played though Pour was never chosen');
  });

  it('any plain copy of the rows starts no pour', () => {
    const { engine, tree, verbs, sounds } = setup();
    const rows = treeDeathFeature.decorateVerbs(tree, verbs, engine);
    rows.map((v) => ({ ...v }));
    assert.equal(treeDeathFeature._state().pouring, null);
    assert.deepEqual(sounds, []);
  });

  it('Pour itself, as its timed action starts, shows the bottle and plays POTION_GENERIC once', () => {
    const { engine, tree, verbs, sounds } = setup();
    engine.PIXI = null;
    const rows = treeDeathFeature.decorateVerbs(tree, verbs, engine);
    const pour = rows.find((r) => r.id === 'treepoison:poison');
    assert.equal(Object.getOwnPropertyDescriptor(pour, 'durationMs').get, undefined, 'a plain durationMs');
    assert.ok(pour.durationMs > 0);
    for (const v of rows.filter((r) => r.id === 'pet' || r.id === 'water')) treeDeathFeature.verbStarted(tree, v, engine);
    assert.equal(treeDeathFeature._state().pouring, null, 'pet and water start no pour');
    treeDeathFeature.verbStarted(tree, pour, engine);
    assert.equal(treeDeathFeature._state().pouring?.kind, 'poison');
    assert.deepEqual(sounds, ['POTION_GENERIC']);
  });

  it('Patches give a plain durationMs and start their tool in verbStarted', () => {
    const src = readFileSync(new URL('../public/js/features/patches-feature.js', import.meta.url), 'utf8');
    assert.doesNotMatch(src, /defineProperty\(row, 'durationMs'/);
    assert.match(src, /verbStarted\(target, verb, engine\) \{\n    const entity = entities\.find\(\(row\) => row\.target === target\);\n    const base = String\(verb\?\.id \|\| ''\)\.split\(':'\)\[0\];\n    if \(entity && verb\?\.durationMs > 0 && VERB_TOOL\[base\]\) startToolFx\(engine, entity, base\);/);
  });
});
