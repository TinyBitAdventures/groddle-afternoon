/**
 * #784: which vendors stand on each street, the one answer the vendor finder (js/vendor-finder.js
 * vendorKinds) and the hub map's vendor icons (tools/build-map-icons.mjs) both read, so the two
 * can't drift apart again (the map counted only the Street Spirits and left out the vendor NPCs:
 * Level 4 East's Tool Vendor stood on the street with no icon on the Ilmenskie Caverns map).
 *
 * Where vendors stand is Glitch's: a Street Spirit on every street whose archived objects hold one
 * (street-ecology.json counts.street_spirit), selling its street's store (production map data,
 * assets/streets/index.json `store`; vendor.js selectVendorProfile), and the vendor NPCs where the
 * archive put them (street-ecology.json `vendors`, js/vendor-npcs.js: the Tool Vendor, the
 * scarecrow, the Meal Vendor, Uncle Friendly, Helga, the Sno Cone machine), each selling its own
 * catalog_stores.js store (store_id).
 *
 * Pure: `ecology` is street-ecology.json, `streetIndex` assets/streets/index.json.
 */
import { VENDOR_NPCS } from './vendor-npcs.js?v=90b0c123';

const G = (t) => String(t || '').replace(/^L/, 'G');

/** A street whose vendor the game picks itself (vendor.js selectVendorProfile: Hechey Track stays the groceries stop). */
export const STORE_OVERRIDES = Object.freeze({ GLI2V0UN7RD1T2J: 'groceries' });

/**
 * Every street with a vendor on it (G-tsids), with who stands there: `{ who: 'street_spirit',
 * storeKey }` (the store-catalog key, '' when the index names none) or `{ who: <npc class>,
 * storeId }` (its catalog_stores.js store_id).
 * @returns {Map<string, ({ who: 'street_spirit', storeKey: string } | { who: string, storeId: number })[]>}
 */
export function streetVendors(ecology, streetIndex) {
  const out = new Map();
  const add = (tsid, entry) => {
    const t = G(tsid);
    if (!out.has(t)) out.set(t, []);
    out.get(t).push(entry);
  };
  const index = streetIndex?.streets || {};
  for (const [tsid, row] of Object.entries(ecology?.streets || {})) {
    if (!(Number(row?.counts?.street_spirit) > 0)) continue;
    add(tsid, { who: 'street_spirit', storeKey: STORE_OVERRIDES[G(tsid)] || (index[G(tsid)] || index[tsid])?.store || '' });
  }
  for (const [tsid, row] of Object.entries(ecology?.vendors || {})) {
    for (const [cls, n] of Object.entries(row || {})) {
      if (VENDOR_NPCS[cls] && Number(n) > 0) add(tsid, { who: cls, storeId: VENDOR_NPCS[cls].storeId });
    }
  }
  return out;
}
