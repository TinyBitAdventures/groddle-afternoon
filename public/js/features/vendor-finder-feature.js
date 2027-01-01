/**
 * The vendor finder (G774, report #351): the currants in the top bar open a small panel of the
 * vendors near you by what they sell (js/ui/topbar.js installCurrants), and a row sets the nearest
 * one as your destination, as the favor panel's Giants find their closest Shrine (#258). Rules and
 * words: js/vendor-finder.js. The route is the Map's (features/map-routes-feature.js): 'find' for
 * the rows, 'set' for a click, so a street under construction is passed over when an open one has
 * the same vendor (G780).
 *
 * Hooks (game.js passes them to the top bar and, #894, to the item card's vendor links,
 * js/vendor-links.js): query('vendorFinderRows', engine) -> rows with `where` (the street and how
 * far), query('vendorFinderFind', key, engine) -> the route's answer with the `line` it said.
 * #894 (I329, ours): the Make window's Find button asks query('vendorFinderSellers', classTsid,
 * engine) for the kinds whose store sells an ingredient, and passes them all to vendorFinderFind
 * (an array of keys): the route goes to the nearest street with any of them.
 * I407, I355 (ours, map-errand.js): the route carries the vendor it is for, so its card says so ("Buy 5 Oats,
 * Groceries Vendor" from the Make window, which passes `opts` { item, count, name }), and on the last
 * street its arrow goes on to the vendor. A vendor already on your street is led to the same way.
 * QA canvas data: vendorFinder (`<key>@<street>`, `<key>@here`, `<key>:<error>`; several keys
 * joined with `+`).
 */
import { getStreetEcologyCatalog } from '../street-ecology.js?v=70b96171';
import { STREET_INDEX } from '../street-loader.js?v=59ab0eb2';
import { ERRAND_TEXT } from '../map-errand.js?v=8262edbc';
import { storeIconItem } from '../store-icons.js?v=94487095';
import { VENDOR_FINDER_TEXT, kindsSelling, sameStreet, vendorFinderRows, vendorKinds, vendorRowWhere } from '../vendor-finder.js?v=c017c9d0';

export const VENDOR_FINDER_FEATURE_ID = 'vendor-finder';

let kindsCache = null;
let kindsFrom = null;
let kindsHub = '';

function hubForStreet(tsid) {
  const t = String(tsid || '');
  return String((STREET_INDEX.streets?.[t] || STREET_INDEX.streets?.[t.replace(/^L/, 'G')])?.hubId || '');
}

/** The kinds of vendor and their streets, once the street catalog is in (includes the current non-public hub, e.g. Gentle Island's Bag Vendor). */
function kinds(engine = null) {
  const eco = getStreetEcologyCatalog();
  if (!eco?.streets || !Object.keys(eco.streets).length) return [];
  const includeHub = hubForStreet(engine?.streetTsid);
  if (kindsFrom !== eco || kindsHub !== includeHub) {
    kindsCache = vendorKinds(eco, STREET_INDEX, undefined, { includeHub });
    kindsFrom = eco;
    kindsHub = includeHub;
  }
  return kindsCache;
}

function streetLabel(tsid) {
  const t = String(tsid || '');
  return (STREET_INDEX.streets?.[t] || STREET_INDEX.streets?.[t.replace(/^L/, 'G')])?.label || '';
}

export const vendorFinderFeature = {
  id: VENDOR_FINDER_FEATURE_ID,

  vendorFinderRows(engine) {
    const rows = vendorFinderRows(kinds(engine), {
      here: engine?.streetTsid || '',
      find: (streets) => engine?.query?.('mapRoute', 'find', { to: streets }, engine) || null,
    });
    return rows.map((r) => ({ ...r, where: vendorRowWhere(r, streetLabel), tip: VENDOR_FINDER_TEXT.rowTip(r.label) }));
  },

  /** #894: the kinds of vendor that sell this item (the Make window's Find), [] when none stands anywhere. */
  vendorFinderSellers(classTsid, engine = null) {
    return kindsSelling(kinds(engine), classTsid);
  },

  /**
   * `key`: one kind, or (#894, the Make window's Find) several: the nearest of any of them.
   * `opts` (I407): what you want there, { item: its class, count, name: its name for that many }.
   */
  vendorFinderFind(key, engine, opts = {}) {
    const wanted = (Array.isArray(key) ? key : [key]).map((k) => kinds(engine).find((x) => x.key === k)).filter(Boolean);
    if (!wanted.length || !engine) return null;
    const tag = wanted.map((k) => k.key).join('+');
    const say = (line, ms = 4000) => {
      engine.toast?.(line, ms);
      return line;
    };
    const kindAt = (t) => wanted.find((k) => k.streets.some((s) => sameStreet(s, t)));
    // I407 / I355: what the route is for, once it has its street: the kind of these that stands there.
    const goalAt = (street) => {
      const kind = kindAt(street) || wanted[0];
      return {
        findNote: opts?.item && opts.name ? ERRAND_TEXT.buy(Math.max(1, Math.floor(Number(opts.count) || 1)), opts.name, kind.label) : kind.label,
        goal: {
          kind: 'vendor',
          keys: wanted.filter((k) => k.streets.some((s) => sameStreet(s, street))).map((k) => k.key),
          label: kind.label,
          ...(wanted.length > 1 ? { any: wanted.map((k) => k.key) } : {}),
          item: opts?.item || storeIconItem(kind.key),
        },
      };
    };
    const here = kindAt(engine.streetTsid);
    if (here) {
      engine.query?.('mapRoute', 'here', { goalAt }, engine);
      say(VENDOR_FINDER_TEXT.hereLine(here), 3200);
      engine.setData?.('vendorFinder', `${tag}@here`);
      return { ok: true, here: true, key: here.key, line: VENDOR_FINDER_TEXT.hereLine(here) };
    }
    const streets = [...new Set(wanted.flatMap((k) => k.streets))].sort();
    const res = engine.query?.('mapRoute', 'set', { to: streets, source: 'player', goalAt }, engine);
    if (!res || res.ok === false) {
      const line = say(res?.error || (wanted.length === 1 ? VENDOR_FINDER_TEXT.none(wanted[0]) : VENDOR_FINDER_TEXT.noneOf()));
      engine.setData?.('vendorFinder', `${tag}:${res?.error || 'none'}`);
      return { ...(res || { ok: false }), line };
    }
    const to = res.route?.destination || '';
    const street = streetLabel(to);
    // Of several kinds, the one standing on the street the route goes to.
    const kind = kindAt(to) || wanted[0];
    const line = street ? VENDOR_FINDER_TEXT.found(kind, street) : VENDOR_FINDER_TEXT.set(kind);
    say(line);
    engine.pushActivity?.(line);
    engine.setData?.('vendorFinder', `${tag}@${to || 'pending'}`);
    return { ...res, key: kind.key, line };
  },

  /** #1911: every kind of vendor a route's goal would do with, { key, label, streets } each (map-routes-feature nearerOffer). */
  routeGoalKinds(goal) {
    if (goal?.kind !== 'vendor') return null;
    const keys = goal.any?.length ? goal.any : goal.keys || [];
    return kinds().filter((k) => keys.includes(k.key));
  },

  /** Tests: forget the kinds worked out from the catalog. */
  _reset() {
    kindsCache = null;
    kindsFrom = null;
  },
};
