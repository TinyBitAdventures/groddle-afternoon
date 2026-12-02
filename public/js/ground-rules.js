/**
 * Glitch's own pickup and drop rules for a few classes (root R64; Austin 2026-12-01: "Owner only, like
 * Glitch" and "Close the seven smaller drop and pickup differences now"), pure. The scan
 * tools/items/drop-pickup-rules.mjs holds each to its GameServerJS item file.
 *
 * Pickup (features/ground-rules-feature.js greys Pick up on the stack's menu, decorateVerbs, and refuses
 * any other way up, groundPickupRefused; features/drops-mp-feature.js does the rare items' on the shared
 * ground):
 * - Rare items (parent rare_item: antique_spigot.js 326-334 canPickup): only the owner picks one up,
 *   "This does not belong to you!". The owner is whoever last carried it (onContainerChanged 345-357
 *   sets owner_id to the player whose pack it enters), so on the ground that is its dropper. Online the
 *   realtime server (drops.go) and the site (LedgerDrop::give) refuse the take too.
 * - Notes (note.js 200-207 canPickup, the same in note_hint, glitchmas_card, the cracker's joke and
 *   factoid and both Teleportation Scripts): none comes up off a greeting location's street
 *   (location.js 3837-3846 isGreetingLocation: the newbie_island instance, Gentle Island here, and
 *   config_prod.js:916 greeting_locations). Glitch hid the verb; here it is greyed with our line.
 * - Cup of Water (cup_of_water.js 29-43 verbs.pickup conditions {state: null}): a cup set down is never
 *   picked back up. Glitch also made it unselectable and deleted it after 5 minutes (192-198); here it
 *   stays where it is.
 * - Faded Heart (faded_heart.js 39-43 verbs.pickup: houses_is_at_home): picked up at your own home only.
 * - Conch (conch.js verbs.pickup 66-73 and verbs.drop 116-123): neither after The Last Pilgrimage of
 *   Esquibeth is done until the Conch has been blown (has_blown_conch); js/conch.js conchVerbsOpen.
 * Where Glitch hid a verb ({state: null}) the remake greys it with a line saying why, as the Hog-tied
 * Piggy's and the Icons' Drop are (R64, #867).
 */

import { GREETING_LOCATIONS } from './exploration.js?v=ec37615e';
import { GENTLE_ISLAND_TSIDS } from './newxp.js?v=88d2c5ad';
import { CONCH_CLASS, conchVerbsOpen } from './conch.js?v=846ffad2';

/** The rare_item classes (parent_classes ["<class>", "rare_item", "takeable"]). */
export const RARE_ITEM_CLASSES = Object.freeze([
  'antique_spigot',
  'limited_edition_imitation_grichmas_yeti',
  'million_currant_trophy',
  'npc_cubimal_factorydefect_chick',
  'pareidolic_cosma_toast',
  'rube_potato',
  'stoot_barfield_pullstring_doll',
]);
const RARE = new Set(RARE_ITEM_CLASSES);
export const isRareItem = (classTsid) => RARE.has(String(classTsid || ''));

/** The classes with note.js's canPickup (note and the classes built on it). */
export const NOTE_PICKUP_CLASSES = Object.freeze([
  'note',
  'note_hint',
  'glitchmas_card',
  'glitchmas_cracker_factoid',
  'glitchmas_cracker_joke',
  'teleportation_script',
  'teleportation_script_imbued',
]);
const NOTES = new Set(NOTE_PICKUP_CLASSES);

export const CUP_OF_WATER_CLASS = 'cup_of_water';
export const FADED_HEART_CLASS = 'faded_heart';

export const GROUND_RULE_TEXT = Object.freeze({
  rare: 'This does not belong to you!', // rare_item canPickup (antique_spigot.js:332)
  pigBait: "You can't do that here.", // pig_bait.js canDrop:94
  note: 'Notes left on this street stay here for new players.', // note.js canPickup hid the verb; the line says why
  cup: "A Cup of Water set down can't be picked back up.", // cup_of_water.js pickup {state: null} hid it; the line says why
  heart: 'You can only pick up the Faded Heart at home.', // faded_heart.js pickup: hidden away from home
  conchPickup: 'You can pick up a Conch once you have blown yours.', // conch.js pickup {state: null} hid it
  conchDrop: 'Blow the Conch before you set it down.', // conch.js drop {state: null} hid it
});

/** location.js isGreetingLocation: Gentle Island (the newbie_island instance) or a Start street. */
export function isGreetingStreet(tsid) {
  const t = String(tsid || '');
  return GENTLE_ISLAND_TSIDS.includes(t) || GREETING_LOCATIONS.has(t.replace(/^L/, 'G'));
}

/**
 * Why a stack of `classTsid` on the ground can't come up into this player's pack, '' when it can.
 * ctx: { street (where it lies), atHome (the player stands at their own home), conchOpen
 * (conchVerbsOpen for this player) }.
 */
export function groundPickupRule(classTsid, { street = '', atHome = false, conchOpen = true } = {}) {
  const c = String(classTsid || '');
  if (NOTES.has(c) && isGreetingStreet(street)) return GROUND_RULE_TEXT.note;
  if (c === CUP_OF_WATER_CLASS) return GROUND_RULE_TEXT.cup;
  if (c === FADED_HEART_CLASS && !atHome) return GROUND_RULE_TEXT.heart;
  if (c === CONCH_CLASS && !conchOpen) return GROUND_RULE_TEXT.conchPickup;
  return '';
}

/** conch.js verbs.drop: why the Conch can't be dropped now, '' when it can. */
export function conchDropRule(classTsid, conchOpen) {
  return String(classTsid || '') === CONCH_CLASS && !conchOpen ? GROUND_RULE_TEXT.conchDrop : '';
}

/** The player's conch.js gate: { done: The Last Pilgrimage of Esquibeth done, blown: has_blown_conch }. */
export const conchOpenFor = ({ done = false, blown = false } = {}) => conchVerbsOpen({ done, blown });

/**
 * rare_item canPickup on the shared ground: a rare stack someone else dropped is theirs. byId: the
 * stack's dropper, me: this player (ids as numbers). '' when it may come up.
 */
export function rarePickupRule(classTsid, byId, me) {
  if (!isRareItem(classTsid)) return '';
  const by = Number(byId) || 0;
  const mine = Number(me) || 0;
  return by > 0 && by !== mine ? GROUND_RULE_TEXT.rare : '';
}

/** A verb list with its Pick up rows (pickup, pickup:<n>) greyed with `reason`. */
export function greyPickup(verbs, reason) {
  if (!Array.isArray(verbs) || !reason) return verbs;
  return verbs.map((v) => (String(v?.id || '').split(':')[0] === 'pickup' ? { ...v, enabled: false, reason } : v));
}
