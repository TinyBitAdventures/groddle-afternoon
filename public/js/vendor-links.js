/**
 * #894: the vendors an item card names are links, as in Glitch. An item's "This can be purchased
 * from a Produce Vendor, ..." tip links each vendor by its class (GSJS items/potato.js 211,
 * glitch="item|npc_streetspirit_produce"), and Glitch's card for that vendor said "The nearest X is in
 * <street>" with Set as destination (glitch-client GetInfoDialog.as 1017-1036, 1090-1116). Here the
 * link goes straight to that answer: it sets the route to the nearest vendor of that store through
 * the vendor finder (features/vendor-finder-feature.js vendorFinderFind), and the card shows the line.
 *
 * Which store a class sells is the source's (vendor-links-data.js, tools/vendor-links/build.mjs).
 * Its kind is the store-catalog.js store with that id, the same kinds the vendor finder lists, so a
 * Street Spirit class finds the Street Spirits selling that store (street_spirit.js getSubClass names
 * the sub-class by the store, so the two sets are the same). A store the finder has no kind for
 * (the Fox Ranger's store 22) has no link: its words stay plain.
 *
 * Pure.
 */
import { STORE_CATALOG } from './store-catalog.js?v=77427d57';
import { VENDOR_LINK_STORES } from './vendor-links-data.js?v=5f76d182';
import { VENDOR_FINDER_TEXT } from './vendor-finder.js?v=c6ce46b5';

const KEY_BY_STORE = new Map(STORE_CATALOG.map((s) => [s.storeId, s.key]));

/** The vendor finder's kind (a store-catalog key) a vendor class links to, or ''. */
export function vendorLinkKey(cls) {
  const id = VENDOR_LINK_STORES[String(cls || '')];
  return id == null ? '' : KEY_BY_STORE.get(id) || '';
}

/** The link's tooltip: the vendor finder row's words. */
export const vendorLinkTip = (label) => VENDOR_FINDER_TEXT.rowTip(label);
