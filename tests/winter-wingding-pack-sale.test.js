/**
 * Austin 2026-12-09 (ours, inventions winter-wingding-pack-sale): the Toy Vendor sells the full Winter
 * Wingding Party Pack during Glitchmas only, at 1,000 currants, its base_cost
 * (items/party_pack_winter_wingding.js 16). No Glitch store sold it: catalog_stores.js has the Toy
 * Vendor's seven other full packs (store 19, 1391-1443, cost 1100) and no row for this one. It is
 * Glitchmas stock as the Crackers are (js/seasons.js SEASONAL_STOCK.glitchmas.toys, the
 * seasons-feature vendorProfile), shelved after the full packs, and it opens the Winter Wingding
 * space for an hour as the taster opens it for ten minutes (party_pack activate()).
 * Online it is a vendor buy the site's ledger has to accept: the economy table must not gate the
 * class as "credit" (nothing grants it), or the ledger takes a bought pack back.
 * Run: node --test tests/winter-wingding-pack-sale.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SEASONAL_STOCK } from '../public/js/seasons.js?v=3d9220d4';
import { seasonsFeature } from '../public/js/features/seasons-feature.js?v=c5bdb008';
import { STORE_CATALOG } from '../public/js/store-catalog.js?v=77427d57';
import { VENDOR_PROFILES, vendorBuy } from '../public/js/vendor.js?v=39e37cbc';
import { createInventory, countItem } from '../public/js/inventory.js?v=a765eb41';
import { PARTY_PACKS, PARTY_FULL_SECONDS, startParty } from '../public/js/party-spaces.js?v=3d12825f';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';

const PACK = 'party_pack_winter_wingding';
const root = join(import.meta.dirname, '..');
const GSJS = join(root, '..', 'glitch-GameServerJS', 'items');

/** The Toy Vendor's stock on `date` (?seasondate=), as a street load gives it. */
function toysOn(date) {
  seasonsFeature._reset();
  const engine = { param: (k) => (k === 'seasondate' ? date : null) };
  seasonsFeature.seasonOn('glitchmas', engine);
  const profile = VENDOR_PROFILES.toys;
  return seasonsFeature.vendorProfile(profile, engine) || profile;
}

describe('the full Winter Wingding pack at the Toy Vendor, Glitchmas only', () => {
  it('is Glitch\'s item at its base_cost, which no Glitch store sold', { skip: !existsSync(join(GSJS, `${PACK}.js`)) && 'needs ../glitch-GameServerJS' }, () => {
    const item = readFileSync(join(GSJS, `${PACK}.js`), 'utf8');
    assert.match(item, /var base_cost = 1000;/);
    assert.doesNotMatch(readFileSync(join(GSJS, 'catalog_stores.js'), 'utf8'), new RegExp(`"${PACK}"`));
    const row = SEASONAL_STOCK.glitchmas.toys.find((o) => o.classTsid === PACK);
    assert.equal(row.cost, 1000);
    assert.equal(row.label, 'Winter Wingding Party Pack');
    assert.equal(PARTY_PACKS[PACK].storePrice, 1000);
  });

  it('is on the shelf at 1,000 in Glitchmas, after the full packs', () => {
    for (const date of ['2026-12-12', '2026-12-25', '2027-01-03']) {
      const offers = toysOn(date).offers;
      const i = offers.findIndex((o) => o.classTsid === PACK);
      assert.ok(i > 0, `${date}: not on sale`);
      assert.equal(offers[i].buyPrice, 1000);
      assert.equal(offers[i].label, 'Winter Wingding Party Pack');
      assert.equal(offers[i - 1].classTsid, 'party_pack_mazzala_gala', 'beside the other full packs');
      assert.equal(offers.filter((o) => o.classTsid === PACK).length, 1);
    }
  });

  it('is not on sale outside Glitchmas, and the plain catalog never lists it', () => {
    for (const date of ['2026-12-11', '2027-01-04', '2026-07-01']) {
      assert.ok(!toysOn(date).offers.some((o) => o.classTsid === PACK), `${date}: on sale`);
    }
    assert.ok(!STORE_CATALOG.find((s) => s.key === 'toys').offers.some((o) => o.classTsid === PACK));
    seasonsFeature._reset();
  });

  it('a buy takes 1,000 currants and puts the pack in the pack', () => {
    const offers = toysOn('2026-12-12').offers;
    const pc = { currants: 1500 };
    const inv = createInventory();
    const r = vendorBuy(pc, inv, offers, PACK, 1);
    assert.equal(r.ok, true);
    assert.equal(r.cost, 1000);
    assert.equal(pc.currants, 500);
    assert.equal(countItem(inv, PACK), 1);
    assert.equal(r.msgs[0], 'You bought a Winter Wingding Party Pack.');
    const broke = vendorBuy(pc, inv, offers, PACK, 1);
    assert.equal(broke.ok, false);
    assert.equal(countItem(inv, PACK), 1);
    seasonsFeature._reset();
  });

  it('opens the Winter Wingding space for an hour (solo)', () => {
    const now = 1_765_500_000_000;
    const res = startParty(null, PACK, { now });
    assert.equal(res.ok, true);
    assert.equal(res.party.template, 'glitchmas');
    assert.equal(res.party.taster, false);
    assert.equal(res.party.expiresAt - now, PARTY_FULL_SECONDS * 1000);
    assert.equal(PARTY_FULL_SECONDS, 3600);
  });

  it('the site\'s ledger takes a bought pack as paid for (economy table: no credit gate, worth at most its price)', { skip: skipWithoutSite }, () => {
    const table = JSON.parse(readFileSync(join(SITE_DIR, 'data', 'economy.json'), 'utf8'));
    const row = table.items[PACK];
    assert.ok(row, 'tradeable');
    assert.notEqual(row.g, 'credit', 'gated: the ledger would take a bought pack back');
    assert.ok(row.v <= 1000 * 0.9, `worth ${row.v}, more than the best haggled price`);
  });
});
