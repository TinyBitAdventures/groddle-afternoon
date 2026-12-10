/**
 * #1101: "it's interesting that rocks have an inspect action and dirt piles don't." A rock's Inspect
 * (ours: content.js getVerbsFor / runVerb) says "Metal Rock: 42 chunks left. Yields Chunk of Metal
 * Rock."; Dirt Piles, Peat Bogs, barnacles and the other nodes with a count had none. Glitch's rocks,
 * Peat and barnacles had only a talk_to shown while a conversation was offered (mineable_rock,
 * peat_base, mortar_barnacle.js 109-150: conditions state null otherwise), so both are inventions
 * (tools/inventions/inventions.json inspect-counts).
 *
 * Now every resource node with a count offers Inspect last on its menu, in the rock's words: name, how
 * many left, what it yields. Fireflies, Salmon, the Sloth and Dust Traps have no count and no Inspect.
 *
 * Run: node --test tests/node-inspect-1101.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RESOURCE_NODE_CLASS_IDS, createResourceNode, resourceNodeInspectLine, resourceNodeLeft } from '../public/js/resource-nodes.js?v=04608277';
import { INSPECT_VERB, inspectVerb } from '../public/js/features/resource-nodes-feature.js?v=c687c04d';
import { getVerbsFor, runVerb } from '../public/content.js?v=d706e85e';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const node = (cls, units) => createResourceNode(cls, units == null ? {} : { units });

describe("a rock's Inspect, the model (ours)", () => {
  it('says "Metal Rock: 42 chunks left. Yields Chunk of Metal Rock."', () => {
    const target = { classId: 'rock_metal_1', state: { rock: { chunksRemaining: 42, depleted: false } } };
    const row = getVerbsFor(target, { inv: {}, pc: { energy: 100 }, learned: [] }).find((v) => v.label === 'inspect');
    assert.ok(row, 'Inspect on the rock');
    const r = runVerb(target, row.id, { inv: {}, pc: { energy: 100 } });
    assert.deepEqual(r.msgs, ['Metal Rock: 42 chunks left. Yields Chunk of Metal Rock.']);
  });
});

describe('the same Inspect on every node with a count', () => {
  it('full nodes: name, how many left, what it yields', () => {
    assert.equal(resourceNodeInspectLine(node('dirt_pile')), 'Dirt Pile: 10 digs left. Yields Lump of Earth.');
    assert.equal(resourceNodeInspectLine(node('peat_1')), 'Peat Bog: 4 harvests left. Yields Block of Peat.');
    assert.equal(resourceNodeInspectLine(node('peat_2')), 'Peat Bog: 4 harvests left. Yields Block of Peat.', 'every peat variant');
    assert.equal(resourceNodeInspectLine(node('mortar_barnacle')), 'Mortar Barnacle: 1 scrape left. Yields Mortar Barnacle.');
    assert.equal(resourceNodeInspectLine(node('ice_knob')), 'Ice Nubbin: 1 scrape left. Yields Ice.');
    assert.equal(resourceNodeInspectLine(node('jellisac')), 'Jellisac Growth: 1 scoop left. Yields Clump of Jellisac.');
    assert.equal(resourceNodeInspectLine(node('paper_tree')), 'Paper Tree: 21 paper left. Yields Paper.');
  });

  it('counts down as the node is worked, one at a time in the singular', () => {
    assert.equal(resourceNodeLeft(node('dirt_pile', 2)), 1);
    assert.equal(resourceNodeInspectLine(node('dirt_pile', 2)), 'Dirt Pile: 1 dig left. Yields Lump of Earth.');
    assert.equal(resourceNodeInspectLine(node('peat_1', 1)), 'Peat Bog: 1 harvest left. Yields Block of Peat.');
  });

  it('with none left, says when more come (the node\'s own status words)', () => {
    assert.equal(resourceNodeInspectLine(node('dirt_pile', 1)), 'Dirt Pile: Dug out · refilling. Yields Lump of Earth.');
    assert.equal(resourceNodeInspectLine(node('peat_1', 0)), 'Peat Bog: No more peat · regrowing. Yields Block of Peat.');
    const b = node('mortar_barnacle', 2);
    b.regrowAt = 1000 + 42_000;
    assert.equal(resourceNodeInspectLine(b, 1000), 'Mortar Barnacle: Small · grows in 42s. Yields Mortar Barnacle.');
  });

  it('no count, no Inspect: Fireflies, Salmon, the Sloth, Dust Traps', () => {
    const counted = RESOURCE_NODE_CLASS_IDS.filter((c) => resourceNodeLeft(node(c)) != null).sort();
    assert.deepEqual(counted, ['dirt_pile', 'ice_knob', 'jellisac', 'mortar_barnacle', 'paper_tree', 'peat_1']);
    for (const c of ['npc_firefly', 'npc_salmon', 'npc_sloth', 'dust_trap']) assert.equal(inspectVerb(node(c)), null, c);
  });

  it('the menu row: instant, free, always there, its tooltip the status', () => {
    const row = inspectVerb(node('peat_1', 3));
    assert.deepEqual(row, { id: INSPECT_VERB, label: 'Inspect', enabled: true, tooltip: '3 harvests left', reason: '', durationMs: 0, energy: 0 });
  });

  it('the feature puts it last (Enter still digs) and shows its line as a rock\'s: a notice and the Activity log', () => {
    const src = readFileSync(join(root, 'public/js/features/resource-nodes-feature.js'), 'utf8');
    assert.match(src, /const inspect = target === entity\.knockerTarget \? null : inspectVerb\(entity\.node\);\n    return inspect \? \[\.\.\.rows, inspect\] : rows;/);
    assert.match(src, /if \(verbId === INSPECT_VERB\) return showInspect\(engine, entity\), true;\n    performVerb\(/);
    assert.match(src, /engine\.toast\?\.\(line, 3200\);\n  engine\.pushActivity\?\.\(line\);/);
  });

  it('online it stays the player\'s own (only the catalog\'s verbs are the server\'s)', async () => {
    const { sharedNodeVerb } = await import('../public/js/street-objects.js?v=66765059');
    assert.equal(sharedNodeVerb('dirt_pile', 'dig'), true);
    assert.equal(sharedNodeVerb('dirt_pile', INSPECT_VERB), false);
  });

  it('both are registered inventions', () => {
    const inv = JSON.parse(readFileSync(join(root, 'tools/inventions/inventions.json'), 'utf8'));
    const e = inv.entries.find((x) => x.id === 'inspect-counts');
    assert.ok(e, 'inspect-counts');
    assert.deepEqual(e.where.map((w) => `${w.file}:${w.symbol}`), ['public/content.js:getVerbsFor', 'public/content.js:runVerb', 'public/js/resource-nodes.js:resourceNodeInspectLine', 'public/js/features/resource-nodes-feature.js:inspectVerb']);
  });
});
