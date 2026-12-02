// #809: a Spellbound Spindle spin made String, but the Make result card still said "You made 3 Threads!".
// Glitch: splendid_spindle.js 420-447 onSpinComplete names what was spun: "The Giants have favored you and
// instead of spinning thread you spun 21 Fibers into 3 Strings (-3 energy)."
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { buildCraftBatchResult, craftRecipe, loadRecipeCatalogFromFile } from '../public/js/making.js?v=f0aa6208';
import { countItem, createInventory } from '../public/js/inventory.js?v=3be7988a';

before(async () => {
  await loadRecipeCatalogFromFile(fileURLToPath(new URL('../public/assets/content/recipes.json', import.meta.url)));
});

function spin(key, tool, rng) {
  const inv = createInventory({ [tool]: 1, fiber: 7 * 3 });
  const pc = { energy: 1000, imaginationUpgrades: ['fiber_arts_bonus_1'] };
  const opts = { learned: ['fiber_arts_1'], batchQty: 3 };
  for (let u = 1; u <= 3; u++) assert.equal(craftRecipe(inv, pc, key, { ...opts, unitIndex: u, rng }).ok, true);
  return { inv, result: buildCraftBatchResult(inv, pc, key, 3, 3, opts) };
}

describe('#809 the spindle result names what was spun', () => {
  it('a favoured Splendid Spindle batch: String in the headline and the source sentence', () => {
    const { inv, result } = spin('spin_thread_splendid', 'splendid_spindle', () => 0.01);
    assert.equal(countItem(inv, 'string'), 3);
    assert.equal(result.outputs[0].classTsid, 'string');
    assert.equal(result.headline, 'You made 3 Strings!');
    assert.equal(result.activityLine, 'The Giants have favored you and instead of spinning thread you spun 21 Fibers into 3 Strings (-3 energy).');
  });

  it('a plain spin keeps Thread, in the same sentence', () => {
    const { result } = spin('spin_thread', 'spindle', () => 0.9);
    assert.equal(result.headline, 'You made 3 Threads!');
    assert.equal(result.activityLine, 'You spun 21 Fibers into 3 Threads (-3 energy).');
  });
});
