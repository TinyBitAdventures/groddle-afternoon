/**
 * #1887: a Seed-Dibber Libation offers every kind of seed you carry (glitch-GameServerJS items/potion_garden_plant.js
 * valid_items 414-458). It showed six, so with all seven herb seeds the Yellow Crumb Flower's was missing.
 * Run: node --test tests/seed-dibber-all-seeds-1887.test.js
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SEED_CATALOG, createGarden, listPlantableSeeds } from '../public/js/garden.js?v=cea5e99e';
import { masterGardenFeature } from '../public/js/features/master-garden-feature.js?v=52073070';

for (const type of ['herb', 'default']) {
  test(`every ${type} seed in the pack has its Pour row`, () => {
    const inv = Object.fromEntries(Object.keys(SEED_CATALOG).map((id) => [id, 15]));
    inv.potion_garden_plant = 1;
    const garden = createGarden({ gardenType: type, cols: 3, rows: 2 });
    const target = { classId: 'garden_new', sprite: { x: 100, y: 0 }, state: { garden } };
    const engine = { inv, pc: { energy: 500, level: 20 }, player: { x: 100, y: 0 }, interactables: [target], learnedSkills: ['mastergardener_1'], toolState: null, query: () => null, setData() {}, param: () => null };
    const want = listPlantableSeeds(inv, type).map((s) => `plant:${s.seedId}`);
    assert.ok(want.length >= 7, `${want.length}`);
    const rows = masterGardenFeature.packVerbs('potion_garden_plant', engine).map((v) => v.id);
    assert.deepEqual(rows, want);
    if (type === 'herb') assert.ok(rows.includes('plant:herb_seed_yellow_crumb_flower'));
  });
}

test('no pack menu cuts its choices short without a row for the rest', () => {
  const dir = new URL('../public/js/features/', import.meta.url);
  const found = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.js'))) {
    const src = readFileSync(new URL(file, dir), 'utf8');
    for (const m of src.matchAll(/^( +)packVerbs\([^\n]*\{\n([\s\S]*?)^\1\},?$/gm)) {
      for (const cut of m[2].matchAll(/^.*\.slice\(0, ?[\w.]+\).*$/gm)) if (!/MoreRow\(/.test(cut[0])) found.push(`${file}: ${cut[0].trim()}`);
    }
  }
  assert.deepEqual(found, []);
});
