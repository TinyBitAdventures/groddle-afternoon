/**
 * R62 (sibling of #920): a Rug woven on the Loomer never counted toward Domestic Completist (27
 * distinct furniture made). Only the Construction Tool fed furniture_made; Glitch's loomer.js
 * onMakingComplete (314-316) counts recipe 296 as furniture_made:furniture_rug. The Construction
 * Tool and the Loomer are the only makers of furniture in the recipes (checked below).
 *
 * Run: node --test tests/rug-furniture-made-920.test.js
 */
import assert from 'node:assert/strict';
import { before, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyAchievementProgress,
  createAchievementState,
  groupLabelCount,
  makingOutputAchievementCounters,
} from '../public/js/achievements.js?v=2399f37c';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=b4cdcc48';

before(async () => { await loadContentCatalogsFromDir(join(import.meta.dirname, '../public/assets/content')); });

const recipes = JSON.parse(readFileSync(join(import.meta.dirname, '../public/assets/content/recipes.json'), 'utf8'));
const list = Array.isArray(recipes) ? recipes : recipes.recipes || Object.values(recipes);
const outputsOf = (tool) => list.filter((r) => r.tool === tool).flatMap((r) => r.outputs || []);

it('a Rug made on the Loomer counts as furniture made', () => {
  const rug = list.find((r) => (r.outputs || []).some((o) => o.classTsid === 'furniture_rug'));
  assert.equal(rug?.tool, 'loomer');
  const rows = makingOutputAchievementCounters('loomer', rug.outputs);
  assert.deepEqual(rows, [{ counter: 'furniture_made:furniture_rug', amount: 1 }]);
  // Fabric off the same Loomer counts nothing toward furniture.
  assert.deepEqual(makingOutputAchievementCounters('loomer', [{ classTsid: 'general_fabric', qty: 1 }]), []);
});

it('Domestic Completist (27 distinct): the Rug can be the 27th piece', () => {
  const state = createAchievementState();
  const made = [...new Set(outputsOf('construction_tool').map((o) => o.classTsid))].slice(0, 26);
  assert.equal(made.length, 26);
  for (const cls of made) {
    for (const row of makingOutputAchievementCounters('construction_tool', [{ classTsid: cls, qty: 1 }])) {
      assert.deepEqual(applyAchievementProgress(state, row.counter, row.amount).filter((u) => u.classTsid === 'domestic_completist' && u.unlocked), []);
    }
  }
  assert.equal(groupLabelCount(state, 'furniture_made'), 26);
  for (const row of makingOutputAchievementCounters('loomer', [{ classTsid: 'furniture_rug', qty: 1 }])) {
    applyAchievementProgress(state, row.counter, row.amount);
  }
  assert.ok(state.unlocked.includes('domestic_completist'), 'the Rug made it 27');
});

it('no other tool makes furniture (the same gap would hide there)', () => {
  const tools = new Set(list.filter((r) => (r.outputs || []).some((o) => /^(bag_)?furniture_/.test(o.classTsid))).map((r) => r.tool));
  assert.deepEqual([...tools].sort(), ['construction_tool', 'loomer']);
});
