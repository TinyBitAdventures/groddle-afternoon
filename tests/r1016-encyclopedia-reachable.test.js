/**
 * Report #1016: the Encyclopedia called the Snap Frame "Never finished" though the Furniture Store
 * sells it (#897), and so were the four cabinets a first home comes with (js/old-house-storage.js
 * HOUSE_FURNISHINGS). The inventory pinned the frame to unbuilt_original by hand
 * (tools/inventory/overrides.json) and never read the Furniture Store or the furnishings; the
 * catalog read neither as a way to get anything.
 * Now the inventory counts both (tools/inventory/build.mjs), and the catalog lists the Furniture
 * Store as a store and the furnishings as a way to get each piece (tools/catalog/build.mjs
 * readRemake). The reverse check: every item a store, a starter kit or a first home gives must read
 * as in the game, with a way to get it, in the built catalog (public/encyclopedia/items/data.json).
 * Run: node --test tests/r1016-encyclopedia-reachable.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VENDOR_PROFILES } from '../public/js/vendor.js?v=bbd0153d';
import { FOX_RANGER_STORE } from '../public/js/foxes.js?v=37925328';
import { BUREAUCRACY_ITEMS } from '../public/js/bureaucracy.js?v=669e067a';
import { FURNITURE_STORE, FURNITURE_STARTER_KIT } from '../public/js/homes-catalog.js?v=b0793a8f';
import { SNAP_FRAME_OFFER } from '../public/js/snap-frame.js?v=6b274150';
import { HOUSE_FURNISHINGS } from '../public/js/old-house-storage.js?v=220823ed';

const root = join(import.meta.dirname, '..');
const catalog = JSON.parse(readFileSync(join(root, 'public/encyclopedia/items/data.json'), 'utf8'));
const byId = new Map(catalog.items.map((i) => [i.id, i]));

/** Every item a table in the game sells or hands over: [id, which table]. */
const given = [
  ...Object.values(VENDOR_PROFILES).flatMap((p) => (p.offers || []).map((o) => [o.classTsid, `store ${p.key}`])),
  ...FOX_RANGER_STORE.items.map((o) => [o.classTsid, 'the Fox Ranger']),
  ...Object.keys(BUREAUCRACY_ITEMS).map((id) => [id, 'the Bureaucratic Hall']),
  ...[...FURNITURE_STORE.offers, SNAP_FRAME_OFFER].map((o) => [o.classTsid, 'the Furniture Store']),
  ...Object.keys(FURNITURE_STARTER_KIT).map((id) => [id, 'the furniture starter kit']),
  ...Object.entries(HOUSE_FURNISHINGS).flatMap(([q, ids]) => ids.map((id) => [id, `a first home in ${q}`])),
];

describe('#1016: items the game gives read as in the game', () => {
  it('the Snap Frame and the four first-home cabinets', () => {
    for (const id of ['furniture_snap_frame', 'bag_cabinet_ok_3_3', 'bag_cabinet_treehouse_3_3', 'bag_cabinet_alakol_4_4', 'bag_cabinet_crap_3_3']) {
      const it = byId.get(id);
      assert.ok(it, `${id} is in the catalog`);
      assert.equal(it.status, 'source', `${id} reads as in the remake`);
      assert.ok(it.get.length > 0, `${id} says how to get it`);
    }
    assert.deepEqual(byId.get('furniture_snap_frame').sold, ['furniture'], 'sold by the Furniture Store');
    const page = readFileSync(join(root, 'public/encyclopedia/items/bag_cabinet_crap_3_3/index.html'), 'utf8');
    assert.match(page, /Comes with your first home, when that is an apartment in Sabudana Drama Towers or Gregarious Towers or Egret Taun Towers\./);
  });

  it('no item a store, the starter kit or a first home gives is Never finished or Not yet', () => {
    const wrong = [];
    for (const [id, from] of given) {
      const it = byId.get(id);
      if (!it) continue; // excluded server plumbing or a blank stub has no page
      if (it.status === 'unbuilt_original' || it.status === 'missing') wrong.push(`${id} (${from}) is ${it.status}`);
      else if (it.status === 'source' && !it.get.length) wrong.push(`${id} (${from}) says no way to get it`);
    }
    assert.deepEqual(wrong, []);
    assert.ok(given.length > 100, `${given.length} offers checked`);
  });
});
