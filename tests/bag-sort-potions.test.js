/**
 * Potions sort for bags (dec-27-check-calls Call #496, Femke):
 * Every takeable potion (`potion_base` in GameServerJS) sorts into `sort_potions`,
 * sitting right after Drinks in the Sort menu with its own icon (`potion_rainbow_juice`),
 * without affecting any existing sort category.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { BAG_SORTS, bagSort, bagSortIcon, bagSortText, layoutPack, magicSort, sortTakes, specializeBag } from '../public/js/pack-slots.js?v=0b3145e8';
import { SORT_TAG_CLASSES } from '../public/js/pack-slots-data.js?v=f8e7a16b';
import { ITEM_CATALOG, isToolItem } from '../public/js/inventory.js?v=f2b875a0';

const OPTS = { catalog: ITEM_CATALOG, isTool: isToolItem, order: Object.keys(ITEM_CATALOG) };
const POTIONS = [...SORT_TAG_CLASSES.get('potion')];
const others = BAG_SORTS.filter((r) => r.id !== 'sort_potions');

function sorted(inv, sorts, from) {
  let { prefs } = layoutPack(inv, null, OPTS);
  for (const [key, id] of Object.entries(sorts)) prefs = specializeBag(prefs, key, id).prefs;
  const res = magicSort(inv, prefs, from, OPTS);
  assert.equal(res.ok, true);
  const { bags } = layoutPack(inv, res.prefs, OPTS);
  return (key) => bags[key].slots.filter(Boolean).map((s) => s.cls).sort();
}

describe('the Potions sort (Femke)', () => {
  it('takes all 26 potions and excludes non-potion items tagged potion in GSJS', () => {
    assert.equal(POTIONS.length, 26);
    for (const cls of [
      'potion_rainbow_juice', 'potion_xp', 'potion_favor', 'potion_charades',
      'potion_garden_water', 'potion_rocky_regeneration_solution', 'potion_avatar_mixup',
      'potion_tree_poison', 'potion_tree_poison_antidote', 'potion_alphabet_sauce',
      'potion_pocket_size',
    ]) {
      assert.ok(sortTakes('sort_potions', cls, OPTS), cls);
    }
    for (const cls of ['invoking_dirt_pile', 'invoking_patch', 'beer', 'coffee', 'sparkle_powder', 'abbasidose', 'sammich']) {
      assert.equal(sortTakes('sort_potions', cls, OPTS), false, cls);
    }
    assert.deepEqual(
      POTIONS.filter((c) => !existsSync(join(import.meta.dirname, `../public/assets/sprites/icons/${c}.webp`))),
      [],
      'every potion has an icon'
    );
  });

  it('nothing in it belongs to another sort, so no other sort changes', () => {
    for (const cls of POTIONS) {
      assert.deepEqual(others.filter((r) => sortTakes(r.id, cls, OPTS)).map((r) => r.id), [], cls);
    }
  });

  it('sits after Drinks with its own badge icon and words', () => {
    const ids = BAG_SORTS.map((r) => r.id);
    assert.equal(ids.indexOf('sort_potions'), ids.indexOf('sort_drinks') + 1);
    assert.equal(bagSort('sort_potions').name, 'Potions');
    assert.equal(bagSortIcon('sort_potions'), 'potion_rainbow_juice');
    assert.deepEqual(bagSortText('sort_potions'), { words: 'potions', line: 'Sorted for potions', takes: '' });
    assert.doesNotMatch(JSON.stringify(bagSort('sort_potions')), /[\u2013\u2014]/);
  });

  it('Magic sort gathers potions into a Potions bag while Drinks keeps drinks', () => {
    const inv = { bag_bigger: 2, potion_rainbow_juice: 1, potion_xp: 1, potion_charades: 1, beer: 3, coffee: 2, plank: 5 };
    const has = sorted(inv, { b1: 'sort_drinks', b2: 'sort_potions' }, 'b2');
    assert.deepEqual([has('b1'), has('b2')], [['beer', 'coffee'], ['potion_charades', 'potion_rainbow_juice', 'potion_xp']]);
  });
});
