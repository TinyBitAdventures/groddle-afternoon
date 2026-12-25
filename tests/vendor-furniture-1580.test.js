/**
 * #1580: furniture held in the inventory (unplaced; it takes no pack slot) showed in every vendor's
 * Sell list and sold. Glitch kept furniture and trophies in hidden bags (bag.js 98-105, 438-439) and
 * storeSell found only stacks outside them (inc_stores.js 261-275), so a vendor never bought them.
 * The ledger's side: a lost piece of furniture pays nothing toward currants (economy sv 0).
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createInventory, countItem, ensureItem } from '../public/js/inventory.js?v=f2b875a0';
import { createVendorSellQuote, listSellOffers, storeHides, vendorSell } from '../public/js/vendor.js?v=aaba3578';
import { REFRIGERATOR_CLASS, REFRIGERATOR_ITEM } from '../public/js/refrigerator.js?v=80989f10';
import { takesNoSlot } from '../public/js/pack-slots.js?v=38502498';
import { sellValue } from '../tools/build-economy.mjs';

ensureItem(REFRIGERATOR_CLASS, { ...REFRIGERATOR_ITEM, tags: [...REFRIGERATOR_ITEM.tags], donatable: false });
// As game.js vendorSellOpts: bags-feature packSlotted gives null for a class that takes no slot.
const opts = (inv) => ({ buyMultiplier: 0.75, slotted: (c) => (takesNoSlot(c) ? null : countItem(inv, c)) });
const FURNITURE = [REFRIGERATOR_CLASS, 'furniture_chair', 'bag_furniture_cabinet', 'furniture_painting'];

it('the Sell list leaves out furniture and still lists the rest', () => {
  const inv = createInventory({ [REFRIGERATOR_CLASS]: 1, furniture_chair: 1, bag_furniture_cabinet: 1, apple: 3 });
  const rows = listSellOffers(inv, [], [], opts(inv)).map((o) => o.classTsid);
  for (const cls of FURNITURE) assert.equal(rows.includes(cls), false, cls);
  assert.ok(rows.includes('apple'));
});

it('a vendor refuses to quote or buy furniture, and the piece stays', () => {
  for (const cls of FURNITURE) {
    const inv = createInventory({ [cls]: 1 });
    assert.equal(storeHides(cls), true, cls);
    assert.equal(createVendorSellQuote(inv, [], cls, 1, [], opts(inv)).ok, false, cls);
    const pc = { currants: 0 };
    const r = vendorSell(pc, inv, [], cls, 1, opts(inv));
    assert.equal(r.ok, false, cls);
    assert.equal(r.msgs[0], "I can't find the thing you wanted to sell.");
    assert.equal(pc.currants, 0);
    assert.equal(countItem(inv, cls), 1);
  }
});

it('an ordinary pack item still sells', () => {
  const inv = createInventory({ apple: 3 });
  const pc = { currants: 0 };
  const r = vendorSell(pc, inv, [], 'apple', 2, opts(inv));
  assert.equal(r.ok, true);
  assert.ok(pc.currants > 0);
  assert.equal(countItem(inv, 'apple'), 1);
});

it('the ledger values a lost piece of furniture at no vendor price (economy sv 0)', () => {
  for (const cls of [REFRIGERATOR_CLASS, 'furniture_chair', 'bag_furniture_cabinet']) assert.equal(sellValue(cls), 0, cls);
  assert.ok(sellValue('apple') > 0);
  assert.ok(sellValue('bag_generic') > 0);
});
