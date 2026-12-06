/**
 * Today's treehouse listing (ours; Austin 2026-12-06: "Daily listings that each sell once", "A few lots are
 * listed each day (about 3 to 8, a constant), and a sold lot leaves the listing for everyone. Only a listed lot
 * can be bought."). Glitch listed every house for sale on its Realty web page (no listing item, no daily pick);
 * the daily pick is the remake's own (inventions: treehouse-daily-listing). PURE.
 *
 * The same rule runs in two places, so it is written out exactly (the realtime server's
 * groddle-afternoon-server treehouse_listing.go decides it online with seed "groddle-online"; a solo game here
 * with "groddle-solo", its own world):
 * - the Groddle day D = floor((ms - 1238562000000) / 14400000) (js/game-day.js: four real hours);
 * - fnv(s): FNV-1a 32 over the UTF-8 bytes;
 * - N(D) = LIST_MIN + fnv(seed + "|count|" + D) % (LIST_MAX - LIST_MIN + 1): 3 to 8 lots a day;
 * - every treehouse lot ranked by fnv(seed + "|" + D + "|" + street + "|" + lot), ties by street then lot;
 * - eligible: a lot nobody holds, or one bought during day D (sold today);
 * - the listing: the first N eligible lots in rank order, each "sold" once someone holds it (it has left the
 *   listing) and "listed" (for sale) until then. Only a listed lot may be bought.
 */

import { TREEHOUSE_LOTS } from './treehouse.js?v=556f845f';

/** js/game-day.js GAME_EPOCH_MS and GAME_DAY_MS (the realtime server's objects.go gameEpochMs, gameDayMs). */
export const LISTING_EPOCH_MS = 1_238_562_000_000;
export const LISTING_DAY_MS = 14_400_000;

/** How many lots a day lists, at least and at most (Austin: "about 3 to 8, a constant"). */
export const LIST_MIN = 3;
export const LIST_MAX = 8;

/** Whose world: the realtime server's for everyone online, the solo game's own. */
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

/** How many lots day `day` lists. PURE. */
export function listingCount(day, seed = LISTING_SEEDS.solo) {
  return LIST_MIN + (fnv1a(`${seed}|count|${day}`) % (LIST_MAX - LIST_MIN + 1));
}

const key = (street, lot) => `${String(street).slice(1)}#${lot}`;

/**
 * The day's listing. `held`: Map or object of "street#lot" (street without its first letter) -> the Groddle day it
 * was bought on (any value but a number of today counts as held from before), or use heldKey(). `lots`: every
 * treehouse lot ({ street, lot }). Returns { day, listed: [{ street, lot }], sold: [{ street, lot }], endsAt }.
 * PURE.
 */
export function treehouseListing({ day, seed = LISTING_SEEDS.solo, held = new Map(), lots = TREEHOUSE_LOTS } = {}) {
  const get = (s, l) => (held instanceof Map ? held.get(key(s, l)) : held?.[key(s, l)]);
  const has = (s, l) => (held instanceof Map ? held.has(key(s, l)) : Object.hasOwn(held || {}, key(s, l)));
  const ranked = lots
    .map((l) => ({ street: l.street, lot: l.lot, rank: fnv1a(`${seed}|${day}|${l.street}|${l.lot}`) }))
    .sort((a, b) => a.rank - b.rank || (a.street < b.street ? -1 : a.street > b.street ? 1 : 0) || a.lot - b.lot);
  const n = listingCount(day, seed);
  const listed = [];
  const sold = [];
  for (const l of ranked) {
    if (listed.length + sold.length >= n) break;
    if (!has(l.street, l.lot)) listed.push({ street: l.street, lot: l.lot });
    else if (get(l.street, l.lot) === day) sold.push({ street: l.street, lot: l.lot });
  }
  return { day, listed, sold, endsAt: listingDayEnds(day) };
}

/** The key treehouseListing's `held` uses for a lot. PURE. */
export const heldKey = key;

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
