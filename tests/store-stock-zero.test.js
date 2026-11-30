/**
 * A store row with `total_quantity: 0` sells without limit, as in Glitch. players/inc_stores.js
 * getStoreItems 527-537 caps a sale only `if (it.total_quantity)`, and storeAdjustInventory 572
 * keeps a sold count only for such rows, so 0 (falsy) is unlimited stock, never sold out. The
 * Million Currant Trophy (catalog_stores.js 1458-1462, Toy Vendor; 1617-1621, Extremely Rare Items
 * Vendor) is the only such row; the remake read it as sold out and left it off both vendors.
 * Run: node --test tests/store-stock-zero.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createInventory, countItem, ITEM_CATALOG } from '../public/js/inventory.js?v=3be7988a';
import { STORE_CATALOG } from '../public/js/store-catalog.js?v=77427d57';
import { VENDOR_PROFILES, vendorBuy } from '../public/js/vendor.js?v=15d30664';
import { rareStoreProfile, ensureRareItems } from '../public/js/quest-rooms/penalty.js?v=cb1ff747';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GSJS = join(ROOT, '..', 'glitch-GameServerJS');
const HAS_GSJS = existsSync(join(GSJS, 'items/catalog_stores.js'));

function gsjsStores() {
  const sandbox = {};
  vm.runInNewContext(`${readFileSync(join(GSJS, 'items/catalog_stores.js'), 'utf8')}\nthis.stores = stores;`, sandbox);
  return sandbox.stores;
}

/** The offers of every store the remake runs, by GSJS store id. */
function remakeStores() {
  const out = {};
  for (const store of STORE_CATALOG) out[store.storeId] = VENDOR_PROFILES[store.key].offers;
  const rare = rareStoreProfile();
  out[rare.storeId] = rare.offers;
  return out;
}

describe('store stock: total_quantity 0 is unlimited (inc_stores.js 527-537)', () => {
  it('reads a row the way getStoreItems does', async () => {
    const { storeRowLimit, storeRowCount } = await import('../tools/store-stock.mjs');
    assert.equal(storeRowLimit({ class_tsid: 'x', cost: 1 }), null, 'no total_quantity: unlimited');
    assert.equal(storeRowLimit({ class_tsid: 'x', cost: 1, total_quantity: 0 }), null, '0: unlimited');
    assert.equal(storeRowLimit({ class_tsid: 'x', cost: 1, total_quantity: 331 }), 331);
    assert.equal(storeRowCount({ total_quantity: 0 }, 5_000, 3), 3, 'nothing counts an unlimited row down');
    assert.equal(storeRowCount({ total_quantity: 10 }, 8, 3), 2, 'a capped row sells what is left');
    assert.equal(storeRowCount({ total_quantity: 10 }, 10, 3), 0, 'and nothing once it is gone');
  });

  it('sells every total_quantity 0 row at its store, at its price, as often as it is bought', { skip: !HAS_GSJS && 'needs ../glitch-GameServerJS' }, () => {
    ensureRareItems();
    const stores = gsjsStores();
    const remake = remakeStores();
    const rows = [];
    for (const [id, store] of Object.entries(stores)) {
      for (const row of store?.items || []) if (row && row.total_quantity === 0) rows.push({ storeId: Number(id), ...row });
    }
    assert.deepEqual(
      rows.map((r) => `${r.storeId}:${r.class_tsid}:${r.cost}`),
      ['19:million_currant_trophy:1000000', '25:million_currant_trophy:1000000'],
      'the rows a 0 stock covers in Tiny Speck\'s catalog',
    );
    for (const row of rows) {
      const offers = remake[row.storeId];
      assert.ok(offers, `the remake runs store ${row.storeId}`);
      const offer = offers.find((o) => o.classTsid === row.class_tsid);
      assert.ok(offer, `store ${row.storeId} sells ${row.class_tsid}`);
      assert.equal(offer.buyPrice, row.cost);
      // Unlimited: buying one never takes it off sale for the next buyer, or the same one.
      const inv = createInventory({});
      for (let n = 1; n <= 2; n += 1) {
        const pc = { currants: row.cost };
        const bought = vendorBuy(pc, inv, offers, row.class_tsid, 1);
        assert.equal(bought.ok, true, `${row.storeId}: buy ${n}`);
        assert.equal(pc.currants, 0);
        assert.equal(countItem(inv, row.class_tsid), n);
      }
    }
  });

  it('gives the Million Currant Trophy its Tiny Speck label, one to a stack and its own icon', () => {
    ensureRareItems();
    const trophy = VENDOR_PROFILES.toys.offers.find((o) => o.classTsid === 'million_currant_trophy');
    assert.ok(trophy, 'the Toy Vendor sells it');
    assert.equal(trophy.label, 'Million Currant Trophy');
    assert.equal(trophy.buyPrice, 1_000_000);
    assert.equal(ITEM_CATALOG.million_currant_trophy.label, 'Million Currant Trophy');
    assert.ok(existsSync(join(ROOT, 'public/assets/sprites/icons/million_currant_trophy.webp')));
    assert.ok(existsSync(join(ROOT, 'public/assets/sprites/icons/million_currant_trophy@3x.webp')));
  });
});
