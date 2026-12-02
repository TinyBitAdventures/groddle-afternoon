/**
 * Spice stacks lying on their streets again (#777). Pure data and rules (no DOM/Pixi).
 *
 * The 2012-12 location files list spice stacks on the ground of a few streets (East Spice's three
 * Camphor, Allspice and Old(er) Spice; Flipside's two Turmeric), on streets that also list a
 * `spawner` (items/spawner.js 22-32), so they came back after a pickup. Which stacks, and why the
 * other archived ones are left out (Party Space goods already, or a player's drop), is
 * js/spice-stacks-data.js, written by tools/build-spice-stacks.mjs.
 *
 * Remake rules, after the door keys (G610, js/door-key-spawns.js):
 * - one stack of 1 on each spot, back one game day (4 real hours, js/game-day.js GAME_DAY_MS) after
 *   it is picked up; it never piles up while nobody is there. The spawners' timers were lost, so
 *   the game day is ours (inventions spice-stack-spots), and so are the spots: positions were not
 *   archived, so each stack lies at the foot of one of its street's plants (the builder's rule);
 * - solo: an ordinary ground stack (game.js dropWorldStack), counted from Date.now();
 * - multiplayer: one stack per spot shared by everyone on the street, held by the realtime server
 *   (groddle-afternoon-server spices.go, data/spice-stacks.json from
 *   tools/build-realtime-spice-stacks.mjs): the first to pick it up has it, back a game day later.
 */

import { GAME_DAY_MS } from './game-day.js?v=2a244305';
import { keyBackIn, soloKeyStep } from './door-key-spawns.js?v=8e6b40bb';
import { SPICE_LEFT_OUT, SPICE_STACKS } from './spice-stacks-data.js?v=a5ebc8d1';

export { SPICE_LEFT_OUT, SPICE_STACKS };

/** One game day (ours: the spawners' intervals were lost, register G44b). */
export const SPICE_RESPAWN_MS = GAME_DAY_MS;

/** The spots on a street, each with its index in SPICE_STACKS (the id the server shares). */
export function spiceStacksOn(street) {
  const out = [];
  SPICE_STACKS.forEach((row, i) => {
    if (row.street === street) out.push({ ...row, i });
  });
  return out;
}

export function spiceSpotId(i) {
  return `spice-${Number(i)}`;
}

const SPOT_ID = /^spice-(\d{1,3})$/;
export function spiceSpotIndex(id) {
  const m = SPOT_ID.exec(String(id || ''));
  if (!m) return -1;
  const i = Number(m[1]);
  return i < SPICE_STACKS.length ? i : -1;
}

/** Solo state: per spot index, the ground stack lying there now and when the last one was taken. */
export function normalizeSpiceState(raw = {}) {
  const spots = {};
  const src = raw && typeof raw === 'object' && raw.spots && typeof raw.spots === 'object' ? raw.spots : {};
  for (const [k, v] of Object.entries(src)) {
    const i = Number(k);
    if (!Number.isInteger(i) || i < 0 || i >= SPICE_STACKS.length || !v || typeof v !== 'object') continue;
    const stack = typeof v.stack === 'string' ? v.stack.slice(0, 64) : '';
    const takenAt = Number.isFinite(v.takenAt) && v.takenAt > 0 ? Math.floor(v.takenAt) : 0;
    if (stack || takenAt) spots[i] = { stack, takenAt };
  }
  return { spots };
}

/** What a solo spot needs now: lie | taken | drop | wait (the door keys' rule, a game day). */
export function soloSpiceStep(spot, { present, now, respawnMs = SPICE_RESPAWN_MS }) {
  return soloKeyStep(spot, { present, now, respawnMs });
}

/** Milliseconds until a taken spot's stack is back (0 when it is due). */
export function spiceBackIn(spot, now, respawnMs = SPICE_RESPAWN_MS) {
  return keyBackIn(spot, now, respawnMs);
}
