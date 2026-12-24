/**
 * I728 (Global chat; Austin 2026-12-22 "Build all three"): an Ingredients sort for bags. Glitch's sorts take
 * meals, drinks, crops and staples, but buns, sauces, honey and mushrooms fit none, so Magic sort left them loose.
 * - The list comes from the recipes: what the kitchen tools take (items/catalog_recipes.js), food only, less what
 *   any other sort takes (tools/build-pack-slots.mjs), so every other sort holds what it did.
 * - With a Spice Rack beside it, the rack still gets the spices.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { BAG_SORTS, bagSort, bagSortText, layoutPack, magicSort, sortTakes, specializeBag } from '../public/js/pack-slots.js?v=e6d9c845';
import { FRIDGE_FOOD_CLASSES, SORT_TAG_CLASSES, SPICE_CLASSES } from '../public/js/pack-slots-data.js?v=27047263';
import { ITEM_CATALOG, isToolItem } from '../public/js/inventory.js?v=f2b875a0';
import { GSJS, kitchenInputs } from '../tools/build-pack-slots.mjs';

const OPTS = { catalog: ITEM_CATALOG, isTool: isToolItem, order: Object.keys(ITEM_CATALOG) };
const INGREDIENTS = [...SORT_TAG_CLASSES.get('ingredient')];
const others = BAG_SORTS.filter((r) => r.id !== 'sort_ingredients');

/** What bag `key` holds after Magic sort on `from`, each sort given to its bag first. */
function sorted(inv, sorts, from) {
  let { prefs } = layoutPack(inv, null, OPTS);
  for (const [key, id] of Object.entries(sorts)) prefs = specializeBag(prefs, key, id).prefs;
  const res = magicSort(inv, prefs, from, OPTS);
  assert.equal(res.ok, true);
  const { bags } = layoutPack(inv, res.prefs, OPTS);
  return (key) => bags[key].slots.filter(Boolean).map((s) => s.cls).sort();
}

describe('the Ingredients sort (I728)', () => {
  it('takes buns, sauces, honey, mushrooms, spices, cheese and fruit', () => {
    for (const cls of ['bun', 'secret_sauce', 'honey', 'mushroom', 'cinnamon', 'cheese', 'strawberry', 'flour', 'olive_oil', 'sesame_oil', 'ice']) assert.ok(sortTakes('sort_ingredients', cls, OPTS), cls);
    for (const cls of ['paper', 'guano', 'hard_bubble', 'white_gas', 'element_red', 'sno_cone_blue', 'sammich', 'beer', 'carrot', 'meat', 'plank']) assert.equal(sortTakes('sort_ingredients', cls, OPTS), false, cls);
    assert.deepEqual(INGREDIENTS.filter((c) => !FRIDGE_FOOD_CLASSES.has(c)), [], 'food only');
    assert.deepEqual(INGREDIENTS.filter((c) => !existsSync(join(import.meta.dirname, `../public/assets/sprites/icons/${c}.webp`))), [], 'things the game draws');
  });

  it('nothing in it belongs to another sort, so no other sort changes', () => {
    for (const cls of INGREDIENTS) assert.deepEqual(others.filter((r) => sortTakes(r.id, cls, OPTS)).map((r) => r.id), [], cls);
  });

  it('every food a kitchen recipe takes has a sort now, but Sno Cones', { skip: existsSync(join(GSJS, 'items')) ? false : 'needs glitch-GameServerJS beside the game' }, () => {
    const left = [...kitchenInputs()].filter((c) => FRIDGE_FOOD_CLASSES.has(c) && !BAG_SORTS.some((r) => sortTakes(r.id, c, OPTS)));
    assert.deepEqual(left.filter((c) => !c.startsWith('sno_cone_')), []);
  });

  it('sits after Food in the menu, with words of its own', () => {
    const ids = BAG_SORTS.map((r) => r.id);
    assert.equal(ids.indexOf('sort_ingredients'), ids.indexOf('sort_food') + 1);
    assert.equal(bagSort('sort_ingredients').name, 'Ingredients');
    assert.equal(bagSortText('sort_ingredients').line, 'Sorted for ingredients');
    assert.doesNotMatch(JSON.stringify(bagSort('sort_ingredients')), /[\u2013\u2014]/);
  });

  it('Magic sort gathers them, and Food and Crops keep theirs', () => {
    const inv = { bag_bigger: 3, bun: 3, honey: 2, mushroom: 4, secret_sauce: 1, sammich: 2, carrot: 5, plank: 9 };
    const has = sorted(inv, { b1: 'sort_food', b2: 'sort_ingredients', b3: 'sort_crops' }, 'b2');
    assert.deepEqual([has('b1'), has('b2'), has('b3')], [['sammich'], ['bun', 'honey', 'mushroom', 'secret_sauce'], ['carrot']]);
  });

  it('a Spice Rack gets the spices first, whichever bag was clicked', () => {
    const inv = { bag_bigger: 1, bag_spicerack: 1, cinnamon: 5, saffron: 2, bun: 3 };
    assert.ok(SPICE_CLASSES.has('cinnamon'));
    const keys = Object.values(layoutPack(inv, null, OPTS).bags);
    const [bag, rack] = ['bag_bigger', 'bag_spicerack'].map((c) => keys.find((b) => b.cls === c).key);
    // The spices start loose in the pack, as when they were gathered before the rack was bought.
    const { prefs } = layoutPack(inv, null, OPTS);
    prefs.place = { pack: [`@${bag}`, `@${rack}`, 'cinnamon', 'saffron', 'bun'], [bag]: [], [rack]: [] };
    prefs.n = { pack: [0, 0, 5, 2, 3], [bag]: [], [rack]: [] };
    const set = specializeBag(prefs, bag, 'sort_ingredients').prefs;
    for (const from of [bag, rack]) {
      const { bags } = layoutPack(inv, magicSort(inv, set, from, OPTS).prefs, OPTS);
      const held = (k) => bags[k].slots.filter(Boolean).map((s) => s.cls).sort();
      assert.deepEqual([held(rack), held(bag)], [['cinnamon', 'saffron'], ['bun']], from);
    }
  });
});
