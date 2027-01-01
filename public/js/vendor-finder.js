/**
 * The vendor finder (G774, report #351, Austin 2026-11-15: "build next, the vendor finder"): a
 * click on the currants in the top bar opens a small panel of the vendors near you, one row for
 * each kind of vendor by what it sells, with the nearest street that has one; a row sets that
 * street as your destination, as the favor panel's Giants find their closest Shrine (#258, game.js
 * findNearestShrine) through the Map's route (map-routes.js findRoute: of several streets an open
 * one wins, G780).
 *
 * The remake's own: Glitch's currants opened nothing (glitch-client YouDisplayManager.as 131-132).
 * Where vendors stand is Glitch's, from js/street-vendors.js (#784: the one answer the map's
 * vendor icons read too): a Street Spirit sells its street's store on every street whose archived
 * objects hold one, and the vendor NPCs (the Tool Vendor, the scarecrow, Uncle Friendly, Helga,
 * the Meal Vendor, the Sno Cone machine) stand where the archive put them. Their names are catalog_stores.js's (store-catalog.js). Each row shows its store's icon, an item
 * it sells (js/store-icons.js, G1074, report #564), as the favor panel shows each Giant's symbol.
 *
 * Pure; the panel is js/ui/topbar.js installCurrants, the game side features/vendor-finder-feature.js.
 */
import { STORE_CATALOG } from './store-catalog.js?v=45414817';
import { STORE_OVERRIDES, streetVendors } from './street-vendors.js?v=dd6cbcb2';
import { storeIconUrl } from './store-icons.js?v=94487095';
import { PUBLIC_HUBS, unlistedStreet } from './map-graph.js?v=271e41d3';
import { isPrivateStreet } from './private-streets.js?v=e0a38930';

/** The panel's words (the remake's own). */
export const VENDOR_FINDER_TEXT = Object.freeze({
  title: 'Vendors near you',
  chipSub: 'Click to find the vendors near you',
  here: 'Here',
  /** No road reaches one from here (the Map's own answer says why when the row is chosen). */
  noWay: 'No road there yet',
  rowTip: (label) => `Set the nearest ${label} as your destination`,
  hops: (n) => `${n} ${n === 1 ? 'street' : 'streets'}`,
  /**
   * One of a kind ("Helga's Liquor Store is in ..."), else the nearest of several. A street named
   * for its vendor (Uncle Friendly's Emporium) is not said twice (polish1202).
   */
  found: (kind, street) => {
    const who = kind.streets.length === 1 ? kind.label : `The nearest ${kind.label}`;
    if (streetNamesVendor(street, kind.label)) return `${who} is set as your destination.`;
    return `${who} is in ${street}. It is set as your destination.`;
  },
  set: (kind) => `Directions to the nearest ${kind.label} are set.`,
  /** The shrine finder's words for "on this street" (game.js findNearestShrine). */
  hereLine: (kind) => `${kind.streets.length === 1 ? kind.label : `The nearest ${kind.label}`} is right here in your location!`,
  none: (kind) => `Can’t find a way to a ${kind.label} from here.`,
  /** #894 (I329): no road to any of the vendors that sell an ingredient. */
  noneOf: () => 'Can’t find a way to a vendor that sells this from here.',
  /** #894 (I329): the Make window's Find button beside an ingredient you are short of. */
  findLabel: 'Find',
  findTip: (item) => `Set the nearest vendor that sells ${item} as your destination`,
});

const G = (t) => String(t || '').replace(/^L/, 'G');

const plainName = (t) => String(t || '').toLowerCase().replace(/[\u2018\u2019`]/g, "'").replace(/\s+/g, ' ').trim();

/**
 * PURE (polish1202): the street's name is the vendor's, or holds it ("Uncle Friendly's Emporium is
 * in Uncle Friendly's Emporium."), so the finder's line names it once.
 */
export function streetNamesVendor(street, label) {
  const s = plainName(street);
  const l = plainName(label);
  return Boolean(s) && Boolean(l) && s.includes(l);
}

export { STORE_OVERRIDES };
export const sameStreet = (a, b) => Boolean(a) && Boolean(b) && G(a) === G(b);

/**
 * Every kind of vendor and the streets it stands on, in catalog_stores.js order; kinds that
 * stand nowhere are left out. `ecology`: street-ecology.json; `streetIndex`: assets/streets/index.json.
 * @returns {{ key: string, label: string, icon: string, streets: string[] }[]}
 */
export function vendorKinds(ecology, streetIndex, stores = STORE_CATALOG, { includeHub = '' } = {}) {
  const byKey = new Map(stores.map((s) => [s.key, new Set()]));
  const byStoreId = new Map(stores.map((s) => [s.storeId, s.key]));
  const streetsMeta = streetIndex?.streets || {};
  const extraHub = String(includeHub || '');
  for (const [tsid, here] of streetVendors(ecology, streetIndex)) {
    const meta = streetsMeta[tsid] || streetsMeta[`L${tsid.slice(1)}`];
    const hubId = String(meta?.hubId || '');
    const inExtraHub = Boolean(extraHub && hubId === extraHub);
    if (!inExtraHub && (meta?.unlisted || !PUBLIC_HUBS.has(hubId) || unlistedStreet(tsid, hubId) || isPrivateStreet(tsid))) continue;
    for (const v of here) {
      const key = v.who === 'street_spirit' ? v.storeKey : byStoreId.get(v.storeId);
      if (byKey.has(key)) byKey.get(key).add(tsid);
    }
  }
  return stores
    .map((s) => ({ key: s.key, label: s.label, icon: storeIconUrl(s.key), streets: [...byKey.get(s.key)].sort() }))
    .filter((k) => k.streets.length);
}

/**
 * #894 (idea I329, Austin 2026-12-02; the remake's own: Glitch's Make window had no Find): the
 * kinds of vendor whose store sells `classTsid`, in catalog_stores.js order. Several can (Potatoes:
 * the Produce Vendor, the Gardening Tools Vendor and Uncle Friendly's Emporium), and the Make
 * window's Find button routes to the nearest of any of them.
 * @returns {string[]} kind keys
 */
export function kindsSelling(kinds, classTsid, stores = STORE_CATALOG) {
  const cls = String(classTsid || '');
  if (!cls) return [];
  const sells = new Set(stores.filter((s) => (s.offers || []).some((o) => o.classTsid === cls)).map((s) => s.key));
  return (kinds || []).filter((k) => sells.has(k.key)).map((k) => k.key);
}

/**
 * The panel's rows: for each kind, where its nearest one is from `here` (`find(streets)` gives
 * { destination, hops } by road, { unknown } while that can't be told (the roads loading, at
 * home), or null when no road gets there).
 * Nearest first (one on this street at the top), the kinds with no answer last, ties in catalog order.
 * @returns {{ key, label, icon, here: boolean, destination: string, hops: number|null }[]}
 */
export function vendorFinderRows(kinds, { here = '', find = () => null } = {}) {
  const rows = (kinds || []).map((k, order) => {
    const icon = k.icon ?? storeIconUrl(k.key);
    if (k.streets.some((t) => sameStreet(t, here))) return { key: k.key, label: k.label, icon, here: true, destination: G(here), hops: 0, order };
    const r = find(k.streets);
    const hops = Number.isFinite(r?.hops) ? r.hops : null;
    return { key: k.key, label: k.label, icon, here: false, destination: hops == null ? '' : String(r.destination || ''), hops, ...(r?.unknown ? { unknown: true } : {}), order };
  });
  const rank = (r) => (r.hops == null ? Infinity : r.hops);
  return rows.sort((a, b) => rank(a) - rank(b) || a.order - b.order).map(({ order, ...r }) => r);
}

/** What a row says on its right: Here, or the street and how far. */
export function vendorRowWhere(row, label = (t) => t) {
  if (row.here) return VENDOR_FINDER_TEXT.here;
  if (row.unknown) return '';
  if (row.hops == null || !row.destination) return VENDOR_FINDER_TEXT.noWay;
  return `${label(row.destination)} · ${VENDOR_FINDER_TEXT.hops(row.hops)}`;
}
