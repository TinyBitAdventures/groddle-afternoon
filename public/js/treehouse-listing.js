/**
 * The treehouse listing (ours). Austin 2026-12-07: "Let's just remove a limit to how many treehouses are sold": every
 * treehouse lot nobody holds is for sale, in every block, at all times. (2026-12-06 to 12-07 a daily pick listed 3 to 8
 * lots a Groddle day; that pick and its count are gone.) Glitch listed every house for sale on its Realty web page;
 * buying here still takes today's Groddle Gazette (js/gazette.js), which prints this listing. PURE.
 *
 * The same rule runs in two places, so it is written out exactly (the realtime server's
 * groddle-afternoon-server treehouse_listing.go decides it online; a solo game here, its own world):
 * - the Groddle day D = floor((ms - 1238562000000) / 14400000) (js/game-day.js: four real hours);
 * - every treehouse lot in order, street then lot;
 * - "listed" (for sale): every lot nobody holds, but a block's that sells none yet (`soon`, js/treehouse.js);
 * - "sold": every lot claimed during day D (the Gazette prints today's sales), the rest held from before not shown.
 * The frame keeps the daily pick's shape ({ day, listed, sold, endsIn }) so older clients read it unchanged.
 */

import { TREEHOUSE_LOTS, isSoonTreehouseBlock, treehouseQuarterOf } from './treehouse.js?v=fa707e58';

/** js/game-day.js GAME_EPOCH_MS and GAME_DAY_MS (the realtime server's objects.go gameEpochMs, gameDayMs). */
export const LISTING_EPOCH_MS = 1_238_562_000_000;
export const LISTING_DAY_MS = 14_400_000;

/** Whose world: the realtime server's for everyone online, the solo game's own (the Gazette's spot, js/gazette.js). */
export const LISTING_SEEDS = Object.freeze({ online: 'groddle-online', solo: 'groddle-solo' });

/** FNV-1a 32 over a string's UTF-8 bytes, unsigned. PURE. */
export function fnv1a(text) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(String(text))) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** The Groddle day of a time (ms). PURE. */
export const listingDay = (ms = Date.now()) => Math.floor((Number(ms) - LISTING_EPOCH_MS) / LISTING_DAY_MS);

/** When a day ends (ms). PURE. */
export const listingDayEnds = (day) => LISTING_EPOCH_MS + (Number(day) + 1) * LISTING_DAY_MS;

const key = (street, lot) => `${String(street).slice(1)}#${lot}`;

const byStreetLot = (a, b) => (a.street < b.street ? -1 : a.street > b.street ? 1 : 0) || a.lot - b.lot;

/**
 * The day's listing. `held`: Map or object of "street#lot" (street without its first letter) -> the Groddle day it
 * was bought on (any value but a number of today counts as held from before), or use heldKey(). `lots`: every
 * treehouse lot ({ street, lot }). Returns { day, listed: [{ street, lot }], sold: [{ street, lot }], endsAt }:
 * listed every lot nobody holds, sold every lot bought on `day`, both by street then lot. `seed` is accepted and
 * unused (the daily pick's). `closed`: quarters whose lots are not offered (js/home-quarter-road.js closedHomeQuarters: the road to
 * their parent street is still a street project, Austin 2026-12-09). PURE.
 */
export function treehouseListing({ day, held = new Map(), lots = TREEHOUSE_LOTS, closed = [] } = {}) {
  const shut = new Set((closed || []).map((q) => q?.id));
  const get = (s, l) => (held instanceof Map ? held.get(key(s, l)) : held?.[key(s, l)]);
  const has = (s, l) => (held instanceof Map ? held.has(key(s, l)) : Object.hasOwn(held || {}, key(s, l)));
  const listed = [];
  const sold = [];
  for (const l of [...lots].sort(byStreetLot)) {
    if (shut.size && shut.has(treehouseQuarterOf(l.street)?.id)) continue;
    if (!has(l.street, l.lot)) {
      if (!isSoonTreehouseBlock(l.street)) listed.push({ street: l.street, lot: l.lot });
    }
    else if (get(l.street, l.lot) === day) sold.push({ street: l.street, lot: l.lot });
  }
  return { day, listed, sold, endsAt: listingDayEnds(day) };
}

/** The key treehouseListing's `held` uses for a lot. PURE. */
export const heldKey = key;

/**
 * A listing without the lots of `closed` quarters (js/home-quarter-road.js closedHomeQuarters: a parent street still a street
 * project, Austin 2026-12-09), as the realtime server's arrives; the listing itself when none is closed. PURE.
 */
export function openListing(listing, closed = []) {
  const shut = new Set((closed || []).map((q) => q?.id));
  if (!listing || !shut.size) return listing;
  const keep = (rows) => (rows || []).filter((r) => !shut.has(treehouseQuarterOf(r.street)?.id));
  return { ...listing, listed: keep(listing.listed), sold: keep(listing.sold) };
}

/** Whether a lot is for sale in a listing (listed and not sold). PURE. */
export function isListed(listing, street, lot) {
  return Boolean(listing?.listed?.some((l) => key(l.street, l.lot) === key(street, lot)));
}

/** A listing as the realtime server sends it ({ t: 'treehouse_listing', day, listed, sold, endsIn }), checked. PURE. */
export function normalizeListing(msg, now = Date.now()) {
  const rows = (list) => (Array.isArray(list) ? list : [])
    .filter((r) => r && typeof r.street === 'string' && /^[GL][A-Z0-9]{12,14}$/.test(r.street) && Number.isInteger(r.lot))
    .map((r) => ({ street: `G${r.street.slice(1)}`, lot: r.lot }));
  const day = Number.isInteger(msg?.day) ? msg.day : listingDay(now);
  const endsIn = Number(msg?.endsIn);
  return { day, listed: rows(msg?.listed), sold: rows(msg?.sold), endsAt: Number.isFinite(endsIn) && endsIn >= 0 ? now + endsIn : listingDayEnds(day) };
}
