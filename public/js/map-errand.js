/**
 * What a route is for (I407) and the vendor or Shrine it ends at (I355), beside the street route of
 * js/map-routes.js.
 *
 * Ours: Glitch's route card named the destination and the next street only (glitch-client GpsUI.as
 * 71, 201, 265), and its arrow stopped at the last signpost or door, "You Have Arrived!" (154-179).
 *
 * - The errand is one short line on the route card: "Buy 5 Oats, Groceries Vendor". The vendor
 *   finder, the favor panel's Shrines and the Resource Finder write it, a quest's route reads the
 *   quest's name, and the pencil lets the player write their own. It is the route's `findNote`
 *   (one a stop, map-routes.js), so it goes when the route goes and an older game keeps it.
 * - The goal is what stands on the last street: { street, kind: 'vendor'|'shrine', keys, label, item,
 *   met }. `keys`: the store-catalog kinds that would do, or the Giant. `item`: the errand's icon.
 *   `met`: you have stood beside it, so the card says "You Have Arrived!" until you leave.
 *   `any` (#1911): every kind asked for when only some stand on this street, so a nearer one can be
 *   offered after a teleport.
 *
 * Pure: no DOM, no engine.
 */
import { VENDOR_NPCS } from './vendor-npcs.js?v=90b0c123';
import { STORE_CATALOG } from './store-catalog.js?v=0f856000';

/** The most the player may type, and the most a line written by the game keeps. */
export const ERRAND_MAX = 40;
export const ERRAND_KEEP = 80;

export const ERRAND_TEXT = Object.freeze({
  edit: 'Change this note',
  add: 'Add a note',
  field: 'What this route is for',
  placeholder: 'What is this trip for?',
  save: 'Save',
  /** On the last street, with the vendor or Shrine still some way off. */
  onStreet: 'On this street',
  walk: 'Click to walk there',
  walkTap: 'Tap to walk there',
  walkTip: (label) => `Walk to the ${label}`,
  shrine: (giant) => `Shrine to ${giant}`,
  /** #1911 (ours, Austin 2026-12-27): a teleport put you closer to another one; the route changes only when asked. */
  nearer: (street, hops) => (hops ? `There is one nearer: ${street}, ${hops} ${hops === 1 ? 'street' : 'streets'} away` : 'There is one on this street'),
  nearerGo: 'Go there instead',
  buy: (count, item, vendor) => `Buy ${count} ${item}, ${vendor}`,
});

/** One plain line: no control characters, no long dashes, single spaces. */
export function cleanErrand(text, max = ERRAND_MAX) {
  const line = String(text ?? '')
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return [...line].slice(0, max).join('').trim();
}

const G = (t) => String(t || '').replace(/^L/, 'G');
const sameStreet = (a, b) => Boolean(a) && Boolean(b) && G(a) === G(b);
const KEY = /^[a-z0-9_]{1,60}$/i;

/** A clean goal, or null. `streets`: the route's stops; a goal on none of them is dropped. */
export function normalizeGoal(goal, streets = null) {
  if (!goal || typeof goal !== 'object') return null;
  const street = String(goal.street || '');
  if (!/^[GL][A-Z0-9]{1,24}$/i.test(street)) return null;
  if (streets && !streets.some((t) => sameStreet(t, street))) return null;
  const kind = goal.kind === 'vendor' || goal.kind === 'shrine' ? goal.kind : '';
  const keys = (Array.isArray(goal.keys) ? goal.keys : []).map(String).filter((k) => KEY.test(k)).slice(0, 12);
  if (!kind || !keys.length) return null;
  const any = (Array.isArray(goal.any) ? goal.any : []).map(String).filter((k) => KEY.test(k)).slice(0, 12);
  const item = KEY.test(String(goal.item || '')) ? String(goal.item) : '';
  return { street, kind, keys, label: cleanErrand(goal.label, ERRAND_KEEP), ...(any.length ? { any } : {}), ...(item ? { item } : {}), ...(goal.met ? { met: true } : {}) };
}

/** The goal of the leg the route is on now: only when it stands on the street the leg ends at. */
export function goalOf(route) {
  const goal = route?.goal;
  return goal && sameStreet(goal.street, route.destination) ? goal : null;
}

const KIND_BY_STORE = new Map(STORE_CATALOG.map((s) => [s.storeId, s.key]));

/** The store-catalog kind a thing on the street sells as ('' for anything else): a Street Spirit's own, a vendor NPC's store. */
export function vendorKindOf(target) {
  if (target?.state?.vendorKey) return String(target.state.vendorKey);
  const npc = VENDOR_NPCS[target?.classId];
  return npc ? KIND_BY_STORE.get(npc.storeId) || '' : '';
}

/** Whether this thing on the street is what the route was set for. */
export function isGoalTarget(goal, target) {
  if (!goal || !target?.sprite || target.sprite.destroyed) return false;
  if (goal.kind === 'shrine') return goal.keys.some((giant) => target.classId === `npc_shrine_${giant}`);
  const kind = vendorKindOf(target);
  return Boolean(kind) && goal.keys.includes(kind);
}

/** The nearest thing on the street the route was set for, or null (it has not come yet, or has gone). */
export function findGoal(goal, targets, at = null) {
  const found = (targets || []).filter((t) => isGoalTarget(goal, t));
  if (found.length < 2 || !at) return found[0] || null;
  const far = (t) => Math.hypot(t.sprite.x - at.x, t.sprite.y - at.y);
  return found.reduce((a, b) => (far(b) < far(a) ? b : a));
}

/** Beside it: this near across, and on its floor or a step from it. */
export const GOAL_NEAR_X = 110;
export const GOAL_NEAR_Y = 160;

export function besideGoal(sprite, player) {
  if (!sprite || !player) return false;
  return Math.abs(sprite.x - player.x) <= GOAL_NEAR_X && Math.abs(sprite.y - player.y) <= GOAL_NEAR_Y;
}

/**
 * PURE (#1911): what a route to the goal at `from` becomes when it goes to `street` instead. `kinds`:
 * [{ key, label, streets }], every kind that would do. The note keeps its words with the new vendor's
 * name in place of the old one's; a note the player wrote is left alone.
 * @returns {{ findNote: string, goal: object }|null}
 */
export function goalElsewhere(goal, note, kinds, street) {
  const there = (kinds || []).filter((k) => k.streets.some((t) => sameStreet(t, street)));
  if (!goal || !there.length) return null;
  const { met, ...rest } = goal;
  const label = there[0].label;
  const line = String(note || '');
  const findNote = goal.label && line.endsWith(goal.label) ? line.slice(0, line.length - goal.label.length) + label : line;
  return { findNote, goal: { ...rest, street, keys: there.map((k) => k.key), label } };
}

/**
 * The errand line of a route: the note it carries, else its quest's name.
 * @param {(id: string) => string} questName
 */
export function errandOf(route, questName = () => '') {
  if (!route) return '';
  return cleanErrand(route.findNote, ERRAND_KEEP) || (route.quest ? cleanErrand(questName(route.quest), ERRAND_KEEP) : '');
}

/**
 * The route with the player's own words on the leg it is on (blank: none). The icon goes with the
 * line it was drawn for, so a changed line has none.
 */
export function withErrand(route, text) {
  if (!route) return route;
  const note = cleanErrand(text);
  const next = { ...route };
  if (note) next.findNote = note;
  else delete next.findNote;
  if (Array.isArray(next.stops) && next.stops.length > 1) {
    const notes = { ...(next.stopNotes || {}) };
    if (note) notes[next.stopIndex] = note;
    else delete notes[next.stopIndex];
    next.stopNotes = notes;
  }
  if (next.goal?.item) {
    next.goal = { ...next.goal };
    delete next.goal.item;
  }
  return next;
}
