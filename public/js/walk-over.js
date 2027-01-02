/**
 * Walk-over: a verb chosen on a thing more than reach away walks the avatar over to it
 * first, then runs (pure: no Pixi, no DOM). game.js requestVerb plans it with these and
 * steers the walk with js/user-path.js (MAPWALK).
 *
 * The original (Tiny Speck, CC0):
 * - The server measured every itemstack verb from the player's feet to the thing's
 *   (eleven-gsjs main.js doVerb 2939-2967): over 300 px (the verb's "proximity_override"
 *   if it has one) it answered error 101
 *   "Get closer:<range>". No check for "give" (bugs.tinyspeck.com 9235), a pickup at
 *   home, a Fox (npc_fox) or a verb with "disable_proximity" (js/verb-ranges-data.js).
 * - On 101 the client said 'Moving you in order to "<verb>"' and walked you over
 *   (TSFrontController.as moveCloserForVerbOrAction 438-452, moveAvatarToLIVandDoVerbOrAction
 *   1887-1900): a walk to one x on your side of the thing, short of it by half the way
 *   there but at most min(half its width + 30, range - 20) (AvatarController.beginPath
 *   230-263). Left or right only, no jumps or ladders (user-path.js).
 * - Whatever ended the walk (arriving within 20 px, an arrow key, Space, a wall) the client
 *   measured again, to where the thing is now: in range, it sent the verb (after its
 *   position, maybeSendMoveXY); out of range, "Could not get close enough :(" (endPath
 *   127-224 -> doVerbOrActionAfterPath 591-652). A new street dropped it.
 *
 * The remake's differences, kept small:
 * - Distance is to the nearest edge of the thing's box (game.js interactDistance), not its
 *   middle: the remake's vendors, gardens and houses are drawn wider than the original's
 *   one point, and you never walk up to something you already touch.
 * - A thing the walk can never reach (behind a floor from wherever the walk stops: a plant in
 *   the cave under you, a tree up on a ledge) is refused at once with the client's line,
 *   instead of walking under it first (game.js simulates the walk with js/avatar-step.js).
 *   When the stop on your side is behind a floor, the walk goes round to the thing's other
 *   side instead, if that one reaches it (walkOverGoals, report #232).
 * - Online, the realtime server's own reach (street-objects.js inObjectReach) must hold
 *   too when the verb runs; a walk-over always ends well inside it.
 */

import { VERB_RANGES } from './verb-ranges-data.js?v=4d0a4515';

/** main.js doVerb 2955 required_range. */
export const DEFAULT_VERB_RANGE = 300;
/*
 * No range of its own in Naraka (#965, Austin 2026-12-04): Tiny Speck's doVerb has no Hell rule
 * (glitch-GameServerJS main.js 2939-2967: 300 px or the verb's proximity_override, 800 for a
 * pickup). The 150 px "Manual override if dead in hell" is Eleven Giants' (eleven-gsjs main.js
 * 2962-2965), and footage shows the dead picking things up 250-310 px over their heads
 * (KFjgqf9hTIM ~384 s and ~534 s).
 */
/** 810 of the 936 pickup verbs set proximity_override 800 (tools/build-verb-ranges.mjs). */
export const PICKUP_RANGE = 800;
/** PhysicsModel.path_end_allowance, taken off the range for the walk's stop (TSFrontController.as 1892). */
export const PATH_END_ALLOWANCE = 20;
/** "30 is about half of ava size" (TSFrontController.as 1891). */
export const HALF_AVATAR = 30;

/** TSFrontController.as 451. */
export const movingLine = (label) => `Moving you in order to "${String(label || 'use').toLowerCase()}"`;
/** TSFrontController.as 633. */
export const FAILED_LINE = 'Could not get close enough :(';

/** The verb's own id ("feed:apple:2" is feed). */
export const baseVerb = (verbId) => String(verbId || '').split(':')[0];

/**
 * PURE: how near the verb needs you, in px, or null when it never checked (main.js doVerb
 * 2939-2967). `classId` is the thing's class, as GameServerJS names it.
 */
export function verbRange(classId, verbId, { atHome = false } = {}) {
  const cls = String(classId || '');
  const verb = baseVerb(verbId);
  if (!verb || /^pc_/.test(cls) || cls === 'npc_fox') return null;
  if (verb === 'give') return null;
  if (atHome && verb === 'pickup') return null;
  const own = VERB_RANGES[cls]?.[verb];
  if (own === 0) return null;
  return Number.isFinite(own) ? own : verb === 'pickup' ? PICKUP_RANGE : DEFAULT_VERB_RANGE;
}

/**
 * PURE: the x the walk heads for (moveAvatarToLIVandDoVerbOrAction 1892, beginPath 245-251):
 * on your side of the thing, short of it by half the way, at most min(half its width + 30,
 * range - 20).
 */
export function walkOverGoalX({ targetX, targetW = 0, fromX, range = DEFAULT_VERB_RANGE }) {
  const x = Number(targetX);
  if (!Number.isFinite(x)) return null;
  const from = Number(fromX) || 0;
  const most = Math.max(0, Math.min((Math.max(0, Number(targetW) || 0) / 2) + HALF_AVATAR, range - PATH_END_ALLOWANCE));
  const offset = Math.min(Math.abs(from - x) * 0.5, most);
  return from < x ? x - offset : x + offset;
}

/**
 * PURE: the stops a walk-over tries, in order: walkOverGoalX's on your side, then the thing's
 * other side, as far past its middle as walkOverGoalX would stop short of it (half its width + 30,
 * inside the range). Player report #232 (Hechey Track): the herb bed's front left plot lies under
 * the hump you stand on, behind that floor from every stop on your side and in reach from its
 * other side, so "Could not get close enough :(" came while the avatar stood on it. The original
 * had no floor test and walked to one stop only.
 */
export function walkOverGoals({ targetX, targetW = 0, fromX, range = DEFAULT_VERB_RANGE }) {
  const near = walkOverGoalX({ targetX, targetW, fromX, range });
  if (near == null) return [];
  const x = Number(targetX);
  const most = Math.max(0, Math.min((Math.max(0, Number(targetW) || 0) / 2) + HALF_AVATAR, range - PATH_END_ALLOWANCE));
  const far = (Number(fromX) || 0) < x ? x + most : x - most;
  return Math.abs(far - near) < 1 ? [near] : [near, far];
}

/** The furthest anyone stands off from a map's animal to do something with it, and the nearest, as a share of its width. */
const BESIDE_MOST = 170;
const BESIDE_LEAST = 0.3;
/** What reaches for you overlaps you by this much. */
const BESIDE_TOUCH = 18;

/**
 * PURE (Austin 2026-12-23, a giraffe that licked the air: a verb's 300 px reach let you pet her from across the
 * street): where to stand to do something WITH a community map's animal, or null where you are is fine: on your
 * side, clear of it and close enough to touch. `reach`: how far in front of its middle what it is about to do gets
 * (js/map-creatures.js clipReach): a tongue has to land on you, not beside you. For player maps only.
 */
export function besideStandX({ targetX, targetW = 0, fromX, reach = 0 }) {
  const x = Number(targetX);
  const from = Number(fromX);
  if (!Number.isFinite(x) || !Number.isFinite(from)) return null;
  const w = Math.max(0, Number(targetW) || 0);
  const clear = (w / 2) + HALF_AVATAR;
  const far = (Number(reach) || 0) - BESIDE_TOUCH;
  const stand = Math.min(Math.max(clear, far), BESIDE_MOST);
  const off = Math.abs(from - x);
  if (off <= stand + 20 && off >= (far > clear ? stand - 20 : Math.min(w * BESIDE_LEAST, stand - 20))) return null;
  return from < x ? x - stand : x + stand;
}

/**
 * PURE: in reach for the verb now. `dist` is to the thing, `range` verbRange's (null: any
 * distance), `behind` a floor between you and it, `serverFar` the realtime server would refuse.
 */
export function inVerbReach({ dist, range, behind = false, serverFar = false }) {
  if (serverFar || behind) return false;
  return range == null || (Number.isFinite(dist) && dist <= range);
}

/**
 * PURE (I1652): how far a garden plot is for its verb. Glitch measured a plot's act from your feet to the
 * middle of the whole garden, 300 px, and never looked at the plot (main.js doGardenAction 6522-6531:
 * garden.x and garden.y). Here a plot is a thing of its own, so the far end of a large bed was further off
 * than Glitch ever made it. In reach of the plot itself it is the plot's distance, as before; past that,
 * the nearer of the plot and the bed's middle (`bed`: its bottom centre), so no reach is lost.
 */
export function gardenPlotDist({ dist, range, x, y, bed = null }) {
  if (range == null || dist <= range || !Number.isFinite(bed?.x) || !Number.isFinite(bed?.y)) return dist;
  return Math.min(dist, Math.hypot(bed.x - x, bed.y - y));
}

/**
 * PURE: what ends a walk-over does (AvatarController endPath: every end but a new street
 * measures again). 'measure' runs the verb if in reach, else says FAILED_LINE; 'drop' forgets it.
 */
export function walkOverEnd(reason) {
  return ['arrived', 'key', 'jump', 'wall'].includes(reason) ? 'measure' : 'drop';
}
