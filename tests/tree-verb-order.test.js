/**
 * #765 (Austin 2026-11-28, Groddle Calls 28 Nov): the Paper Tree's menu lists Pet, Water, Harvest, as every
 * other tree does (content.js trees: pet sort 10, water 20, harvest 30). Its verbs came from
 * js/resource-nodes.js in the def's own order (Harvest first), and the first row is the default
 * (Enter / key 1), so a Paper Tree harvested when the player meant to pet it.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { getVerbsFor } from '../public/content.js?v=a7b315a6';
import { RESOURCE_NODE_CATALOG, resourceNodeVerbs } from '../public/js/resource-nodes.js?v=ef0570d0';

const care = (ids) => ids.filter((id) => ['harvest', 'pet', 'water'].includes(id));
const ctx = { pc: { energy: 100, mood: 100 }, inv: { watering_can: 1 }, tools: {}, skills: { learned: [] }, learned: [] };

it('a Paper Tree, a fruit tree and a Wood Tree list Pet, Water and Harvest in the same order', () => {
  const trant = care(getVerbsFor({ classId: 'trant_fruit', state: {} }, ctx).map((v) => v.id));
  const paper = care(resourceNodeVerbs({ classTsid: 'paper_tree', units: 21 }, ctx.inv, ctx.pc, {}).map((v) => v.id));
  const wood = care(getVerbsFor({ classId: 'wood_tree', state: {} }, ctx).map((v) => v.id));
  assert.deepEqual(trant, ['pet', 'water', 'harvest']);
  assert.deepEqual(paper, trant);
  assert.deepEqual(wood, trant);
});

it('every resource node lists its verbs by sort order (sort 50 when unset, then the def order)', () => {
  for (const [classTsid, def] of Object.entries(RESOURCE_NODE_CATALOG)) {
    const rows = resourceNodeVerbs({ classTsid, units: def.stock?.max ?? 1 }, ctx.inv, ctx.pc, { includeAuto: true });
    const sorts = rows.map((r) => def.verbs.find((v) => v.id === r.id)?.sort ?? 50);
    assert.deepEqual(sorts, [...sorts].sort((a, b) => a - b), classTsid);
  }
});
