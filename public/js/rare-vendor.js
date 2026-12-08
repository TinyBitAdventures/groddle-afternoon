/**
 * The Extremely Rare Items Vendor out in the world (#949, Austin 2026-12-04, ours; inventions
 * rare-vendor-night).
 *
 * Glitch's staff set these vendors down on streets by hand for a limited sale, until the Glitchlog of
 * 2012-09-24: "Having unloaded their wares, the Extremely Rare Item Vendors have decamped to hidey
 * spots." GSJS spawns npc_rare_item_vendor nowhere (only the Smuggle the Smuggler quests' end_npcs,
 * the remake's penalty cell). A player's Flickr photo (8411906520) shows him on Haqiq Cedony.
 * Austin: "spawn at a consistent spot, maybe this same one but tied to something else to make it feel
 * random, like only around during Glitch's night time."
 *
 * So he stands at one spot of Haqiq Cedony while it is night on Ur's clock (game-day.js
 * daylightState's own night: before 5:00 or from 21:00 Dametime, 80 real minutes of every four
 * hours) and is gone by day, for every player alike: solo from the clock, online from the realtime
 * server's (rare_vendor.go). He sells store 25 as GSJS's npc_rare_item_vendor verbs.buy did
 * (quest-rooms/penalty.js RARE_STORE); the Smuggle the Smuggler quests stay the cell's, one time each.
 */

import { daylightState } from './game-day.js?v=1d62b128';
import { STOOT_DOLL_ID, STOOT_DOLL_LABEL } from './stoot-doll.js?v=caf76200';

/** Haqiq Cedony (Folivoria), the street in the photo. */
export const RARE_VENDOR_STREET = 'GDORIA62TLQ2HOH';

/**
 * Where he stands, in the street's screen pixels (world + 3000): on the rise right of the two
 * pampas tufts at the step (asset middleground pampas_2 at 3766 and 3804), under the upper ledge's
 * pampas (3950) and its bare tree (tree_plane_trunk_01c at 3760), as the photo frames him; facing
 * left, toward the step where the photographer stood.
 */
export const RARE_VENDOR_SPOT = Object.freeze({ x: 3990, y: 772, facing: -1 });

/** npc_rare_item_vendor.js: label, its description and verbs.buy's tooltip. */
export const RARE_VENDOR_LABEL = 'Extremely Rare Items Vendor';
export const RARE_VENDOR_SUBTITLE = 'Only about at night';
export const RARE_VENDOR_BUY_TOOLTIP = 'Buy extremely rare items';

/**
 * What he sells at night beyond store 25 (Austin 2026-12-08, ours; inventions stoot-doll-rare-vendor).
 * The Stoot Barfield Pullstring Doll: neither Glitch nor the remake ever gave it (GSJS has no store
 * row, drop, quest or Rube trade for it; its only placed copy was on a location-dump street), so it
 * goes on sale here at its catalog base_cost (items/stoot_barfield_pullstring_doll.js 16), as rare
 * stock beside store 25's five rows. `stock` null: unlimited, as store 25's rows are not counted down.
 * The Smuggler in the Smuggle the Smuggler cell keeps store 25 as Glitch had it, without the doll.
 */
export const RARE_VENDOR_OFFERS = Object.freeze([
  Object.freeze({ classTsid: STOOT_DOLL_ID, label: STOOT_DOLL_LABEL, cost: 1_333_100, stock: null }),
]);

/** Whether it is night on Ur's clock at `now` (game-day.js daylightState). */
export function rareVendorNight(now = Date.now()) {
  return daylightState(now).phase === 'night';
}

/**
 * Whether he stands on `streetTsid` now. Online the server's word (`server`: true, false, or
 * null before it has spoken: then he is not there); solo the clock's.
 */
export function rareVendorHere(streetTsid, { now = Date.now(), online = false, server = null } = {}) {
  if (streetTsid !== RARE_VENDOR_STREET) return false;
  if (online) return server === true;
  return rareVendorNight(now);
}

/** The server's frame for this street, as { here, until } (null when it is for another street or malformed). */
export function readRareVendorFrame(m) {
  if (!m || m.street !== RARE_VENDOR_STREET || typeof m.here !== 'boolean') return null;
  const until = Number(m.until);
  return { here: m.here, until: Number.isFinite(until) ? until : 0 };
}
