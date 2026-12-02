/**
 * Austin 2026-12-02: the Toy Vendor sells the Wrappable Gift Box online, as Glitch's did
 * (catalog_stores.js store 19, the Toy Vendor, 1430-1433: bag_gift_box at 440). Online stock came
 * only with the Camera (snaps-feature vendorProfile, js/snaps.js withCamera); now gifts-feature adds
 * the box the same way (js/gifts.js withGiftBox). Solo keeps the stock it had (no Gift Boxes solo).
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GIFT_BOX_OFFER, withGiftBox } from '../public/js/gifts.js?v=65ef285b';
import { giftsFeature } from '../public/js/features/gifts-feature.js?v=54ad7608';
import { STORE_CATALOG } from '../public/js/store-catalog.js?v=77427d57';

const root = join(import.meta.dirname, '..');
const stores = join(root, '..', 'glitch-GameServerJS', 'items', 'catalog_stores.js');
const toys = () => ({ key: 'toys', label: 'Toy Vendor', buyMultiplier: 0.66, offers: [{ classTsid: 'dice', label: 'Pair of Dice', buyPrice: 550, sellPrice: 363 }] });

it('Glitch\'s Toy Vendor listed the Wrappable Gift Box at 440', { skip: !existsSync(stores) && 'no glitch-GameServerJS' }, () => {
  const lines = readFileSync(stores, 'utf8').split('\n');
  assert.match(lines[1342], /^\s*name : "Toy Vendor",/);
  assert.match(lines[1430], /class_tsid: "bag_gift_box",/);
  assert.match(lines[1431], /cost: 440,/);
  assert.deepEqual(GIFT_BOX_OFFER, { store: 'toys', classTsid: 'bag_gift_box', label: 'Wrappable Gift Box', cost: 440 });
});

it('the Toy Vendor gains the Wrappable Gift Box once', () => {
  const profile = toys();
  const out = withGiftBox(profile);
  assert.deepEqual(out.offers.at(-1), { classTsid: 'bag_gift_box', label: 'Wrappable Gift Box', buyPrice: 440, sellPrice: 290 });
  assert.equal(profile.offers.length, 1, 'the profile itself is not changed');
  assert.equal(withGiftBox(out), null);
  assert.equal(withGiftBox({ key: 'produce', offers: [] }), null);
});

it('online the Toy Vendor sells it; solo it does not', () => {
  const online = { mode: 'multiplayer', query: (k) => (k === 'realtimeClient' ? {} : undefined) };
  const solo = { mode: 'solo', query: () => undefined };
  assert.ok(giftsFeature.vendorProfile(toys(), online).offers.some((o) => o.classTsid === 'bag_gift_box'));
  assert.equal(giftsFeature.vendorProfile(toys(), solo), null);
  const soloToys = STORE_CATALOG.find((s) => s.key === 'toys');
  assert.ok(!soloToys.offers.some((o) => o.classTsid === 'bag_gift_box'), 'the solo stock leaves it out');
});
