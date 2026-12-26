/**
 * #1527: tools you are given go into a free toolbox slot (Austin's pick A, 2026-12-18).
 *
 * In Glitch a toolbox is not a limited bag (items/bag.js addItemStack 113-188: only the spice rack,
 * alchemy kit and the like take their items first), so a tool went to the pack first. The remake's
 * own (ours): with Internal Sortitude a toolbox counts as sorted for tools, so a tool goes into a
 * toolbox before the pack. Without the card it stays Glitch's way. A full toolbox falls back to the
 * pack as before.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { layoutPack } from '../public/js/pack-slots.js?v=6fbee0de';
import { ITEM_CATALOG, isToolItem } from '../public/js/inventory.js?v=f2b875a0';

const OPTS = { catalog: ITEM_CATALOG, isTool: isToolItem, order: Object.keys(ITEM_CATALOG) };
const CARD = { ...OPTS, sortitude: true };

/** A pack holding a Red Toolbox (empty) and an apple. */
function start() {
  const inv = { bag_toolbox_red: 1, apple: 1 };
  const prefs = layoutPack(inv, null, OPTS).prefs;
  const key = prefs.bags[0].key;
  return { inv, prefs, key };
}

describe('#1527 tools go into a toolbox first with Internal Sortitude', () => {
  it('without the card a new tool goes to the pack (Glitch: a toolbox is not limited)', () => {
    const { inv, prefs, key } = start();
    const place = layoutPack({ ...inv, hoe: 1 }, prefs, OPTS).prefs.place;
    assert.ok(place.pack.includes('hoe'));
    assert.deepEqual(place[key], []);
  });

  it('with the card a new tool goes into the toolbox', () => {
    const { inv, prefs, key } = start();
    const place = layoutPack({ ...inv, hoe: 1, pick: 1 }, prefs, CARD).prefs.place;
    assert.deepEqual(place[key], ['hoe', 'pick']);
    assert.ok(!place.pack.includes('hoe'));
    assert.ok(!place.pack.includes('pick'));
  });

  it('with the card what is not a tool still goes to the pack', () => {
    const { inv, prefs, key } = start();
    const place = layoutPack({ ...inv, cherry: 5 }, prefs, CARD).prefs.place;
    assert.ok(place.pack.includes('cherry'));
    assert.deepEqual(place[key], []);
  });

  it('with the card a full toolbox falls back to the pack', () => {
    const { inv, prefs, key } = start();
    // 16 different tools fill the toolbox's 16 slots (tools stack to 1).
    const tools = ['hoe', 'pick', 'shovel', 'watering_can', 'hatchet', 'scraper', 'spindle', 'saucepan', 'frying_pan', 'knife_and_board', 'blender', 'cocktail_shaker', 'beaker', 'test_tube', 'tinkertool', 'smelter'];
    const full = { ...inv, ...Object.fromEntries(tools.map((t) => [t, 1])) };
    const filled = layoutPack(full, prefs, CARD).prefs;
    assert.equal(filled.place[key].filter(Boolean).length, 16);
    const place = layoutPack({ ...full, fancy_pick: 1 }, filled, CARD).prefs.place;
    assert.ok(place.pack.includes('fancy_pick'));
    assert.ok(!place[key].includes('fancy_pick'));
  });

  it('with the card the toolbox comes before an unsorted bag too', () => {
    const inv = { bag_bigger: 1, bag_toolbox_red: 1, apple: 1 };
    const prefs = layoutPack(inv, null, OPTS).prefs;
    const box = prefs.bags.find((b) => b.cls === 'bag_toolbox_red').key;
    const place = layoutPack({ ...inv, hoe: 1 }, prefs, CARD).prefs.place;
    assert.deepEqual(place[box], ['hoe']);
  });
});
