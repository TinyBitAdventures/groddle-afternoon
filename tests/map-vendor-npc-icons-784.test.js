/**
 * #784: the hub map drew no vendor icon for a vendor that is not a Street Spirit. Level 4 East's
 * Tool Vendor stands on the street (street-ecology.json `vendors`) and the vendor finder sends
 * players there, but tools/build-map-icons.mjs only counted counts.street_spirit, so the
 * Ilmenskie Caverns map showed nothing. Glitch's map did: inc_data_mapextras_prod.js:1561
 * "LLI1D2QFT571VQT" : "Tool", put on the street by location.js:3007
 * (o.store = config.map_stores[o.tsid]). The map and the finder now read one answer,
 * js/street-vendors.js streetVendors, and the icon says what Glitch's map_stores said.
 * Run: node --test tests/map-vendor-npc-icons-784.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FOX_RANGER_STORE, iconFields, readMapExtras, VENDOR_OVERRIDES } from '../tools/build-map-icons.mjs';
import { streetVendors } from '../public/js/street-vendors.js?v=dd6cbcb2';
import { vendorKinds } from '../public/js/vendor-finder.js?v=64ca8409';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GSJS = join(root, '..', 'glitch-GameServerJS');
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const eco = read('public/assets/content/street-ecology.json');
const index = read('public/assets/streets/index.json');
const hubDir = join(root, 'public/assets/maps/hubs');
const mapStreets = new Map();
for (const f of readdirSync(hubDir).filter((n) => /^hub-\d+\.json$/.test(n))) {
  for (const s of JSON.parse(readFileSync(join(hubDir, f), 'utf8')).streets || []) mapStreets.set(s.tsid, s);
}
const L = (g) => `L${g.slice(1)}`;

describe('#784: the map shows a vendor icon for every vendor, not only Street Spirits', () => {
  it('Level 4 East (Ilmenskie Caverns) shows its Tool Vendor', () => {
    assert.deepEqual(eco.vendors.GLI1D2QFT571VQT, { npc_tool_vendor: 1 }, 'the remake has the vendor on the street');
    assert.equal(mapStreets.get('LLI1D2QFT571VQT')?.store, 'Tool', 'hub-50 Level 4 East has its store icon');
  });

  it('the eight vendor NPC streets carry the store Glitch\'s map named', () => {
    const want = {
      'Level 4 East': 'Tool', 'Level 2 East': 'Meal', Cebarkul: 'Tool', 'West Spice': 'Liquor',
      'Middle Arbor': 'Gardening Tools', 'Kipacre Greens': 'Gardening Tools', 'Mmumawwa Wala': 'Gardening Goods', 'Veldt Balm': 'Gardening Tools',
    };
    const got = {};
    for (const g of Object.keys(eco.vendors)) {
      const s = mapStreets.get(L(g));
      if (s?.store) got[s.name] = s.store;
    }
    assert.deepEqual(got, want);
  });

  it('every vendor NPC street that Glitch\'s map marked gets the icon, with map_stores\' name', { skip: !existsSync(join(GSJS, 'inc_data_mapextras_prod.js')) && 'no glitch-GameServerJS beside the game' }, () => {
    const { stores } = readMapExtras(GSJS);
    assert.equal(stores.LLI1D2QFT571VQT, 'Tool', 'inc_data_mapextras_prod.js:1561');
    const wrong = [];
    for (const g of Object.keys(eco.vendors)) {
      const s = mapStreets.get(L(g));
      if (s && (s.store || '') !== (stores[L(g)] || '')) wrong.push(`${s.name}: map ${s.store} vs map_stores ${stores[L(g)]}`);
    }
    assert.deepEqual(wrong, []);
    // Every store icon on the map is Glitch's own name for that street (or the remake's Hechey override, or a
    // fox preserve's Ranger, the remake's own icon: I655).
    for (const [tsid, s] of mapStreets) if (s.store && s.store !== FOX_RANGER_STORE) assert.equal(s.store, VENDOR_OVERRIDES[tsid] || stores[tsid], s.name);
  });

  it('the map and the vendor finder read one answer: every street with an icon is one the finder sends you to', () => {
    const vendors = streetVendors(eco, index);
    const finder = new Set(vendorKinds(eco, index).flatMap((k) => k.streets));
    for (const [tsid, s] of mapStreets) {
      if (!s.store) continue;
      const g = `G${tsid.slice(1)}`;
      if (s.store === FOX_RANGER_STORE) {
        assert.ok(eco.wildlife[g]?.npc_fox_ranger > 0, `${s.name}: its Fox Ranger stands there`);
        continue;
      }
      assert.ok(vendors.has(g), `${s.name}: the map's vendor stands there`);
      assert.ok(finder.has(g), `${s.name}: the finder knows it`);
    }
    assert.deepEqual(vendors.get('GLI1D2QFT571VQT'), [{ who: 'npc_tool_vendor', storeId: 11 }]);
  });

  it('iconFields gives a vendor NPC street its icon', () => {
    const ecology = { GAAA: { counts: {} }, GBBB: { counts: {} } };
    const vendors = streetVendors({ streets: ecology, vendors: { GAAA: { npc_cooking_vendor: 1 } } }, { streets: {} });
    const src = { stores: { LAAA: 'Meal', LBBB: 'Toys' }, ecology, subway: new Set(), vendors };
    assert.deepEqual(iconFields('LAAA', src), { store: 'Meal' });
    assert.deepEqual(iconFields('LBBB', src), {}, 'no vendor there, no icon');
  });
});
