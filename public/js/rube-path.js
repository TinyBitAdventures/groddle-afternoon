/**
 * Where the Rube may stand and how he walks to you (#836), in screen space on
 * the street's platforms, by the item floor rule (walk-surface.js).
 *
 * Source (Tiny Speck GameServerJS, CC0):
 *   locations/inc_npcs.js spawn_rube 76-93: a random x across the street at
 *     the player's height; spawn_npc 48-74: the closest platform line below
 *     that point, else above; then pc.apiPlayerCanReach(x, y), and with no
 *     reachable spot he does not come at all. "The Rube is here to trade with
 *     you!" is sent only after he was created there.
 *   items/npc_rube.js onPathing 548-570 / pathToPlayer 596-616: when a walk
 *     ends he makes his offer if within 300 px of the player, else he paths
 *     to the player again.
 *
 * The remake's walker goes along one floor (a gentle step up or a short step
 * down, as every street walker), so "can reach" here means: walking from the
 * spot toward the player along the floor ends beside the player, on the
 * player's own floor.
 */

import { landingY, walkSurfaceY } from './walk-surface.js?v=ba5ef893';

/** He stops and calls out this close to the player (px, horizontal). */
export const RUBE_NEAR_PX = 100;
/** onPathing: he makes his offer within 300 px; past that he walks to the player again. */
export const RUBE_OFFER_RANGE_PX = 300;
/** His walk's reach per step: a gentle step up, a short step down (npc walk rule). */
export const RUBE_STEP = Object.freeze({ up: 46, down: 80 });
/** Sub-step for a walk (px): long frames walk in small steps, so a frame never jumps a gap. */
export const RUBE_SUBSTEP_PX = 2;
/** At the end of a walk, his floor and the player's may differ by at most this (px). */
export const RUBE_SAME_FLOOR_PX = 60;
/** Random spots tried across the street before spots along the player's own floor. */
export const RUBE_SPAWN_TRIES = 12;
/** A spot is at most this far from the player (px): the remake keeps him within a short walk. */
export const RUBE_SPAWN_RANGE_PX = 900;

/**
 * One advance of his walk: up to `dist` px toward `dir` (-1 or 1), in sub-steps along
 * the floor. `blocked` when the floor ends (a gap or a step too high) before `dist`.
 */
export function rubeStep(platforms, x, y, dir, dist) {
  const sign = dir < 0 ? -1 : 1;
  let left = Math.max(0, Number(dist) || 0);
  let cx = x;
  let cy = y;
  while (left > 1e-6) {
    const d = Math.min(RUBE_SUBSTEP_PX, left);
    const ny = walkSurfaceY(platforms, cx + sign * d, cy, RUBE_STEP);
    if (ny == null) return { x: cx, y: cy, blocked: true };
    cx += sign * d;
    cy = ny;
    left -= d;
  }
  return { x: cx, y: cy, blocked: false };
}

/** Walk from `from` toward x `toX` until within `near`; where he ends and whether he got there. */
export function rubeWalkTo(platforms, from, toX, { near = RUBE_NEAR_PX, maxPx = 20000 } = {}) {
  let x = Number(from?.x) || 0;
  let y = Number(from?.y) || 0;
  const dir = toX >= x ? 1 : -1;
  const want = Math.max(0, Math.abs(toX - x) - near);
  if (!want) return { x, y, reached: true };
  const out = rubeStep(platforms, x, y, dir, Math.min(want, maxPx));
  return { x: out.x, y: out.y, reached: !out.blocked && want <= maxPx };
}

/**
 * The floor the player stands on (or lands on): the first item floor at or below the feet, else
 * the nearest within 400 px (an arrival point set just under its floor stands on that floor).
 */
export function playerFloorY(platforms, player) {
  const x = Number(player?.x);
  const y = Number(player?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return landingY(platforms, x, y - 10) ?? walkSurfaceY(platforms, x, y, { up: 400, down: 400 });
}

/** spawn_npc: the closest floor below the player's height at x, else the closest above. */
export function rubeFloorAt(platforms, x, playerY) {
  return landingY(platforms, x, playerY - 60) ?? walkSurfaceY(platforms, x, playerY, { up: 400, down: 400 });
}

/** apiPlayerCanReach for the remake's walker: from `spot` his walk ends beside the player, on the player's floor. */
export function rubeReaches(platforms, spot, player) {
  if (!spot || !player) return false;
  const floor = playerFloorY(platforms, player);
  if (floor == null) return false;
  const end = rubeWalkTo(platforms, spot, Number(player.x) || 0);
  return end.reached && Math.abs(end.y - floor) <= RUBE_SAME_FLOOR_PX;
}

/** Points along the player's own floor, walked out to each side (farther first), for when no random spot works. */
function floorSpots(platforms, player, rng) {
  const floor = playerFloorY(platforms, player);
  if (floor == null) return [];
  const first = rng() < 0.5 ? -1 : 1;
  const out = [];
  for (const dist of [600, 450, 300, 200, 120]) {
    for (const dir of [first, -first]) {
      const end = rubeStep(platforms, Number(player.x) || 0, floor, dir, dist);
      out.push({ x: end.x, y: end.y });
    }
  }
  return out;
}

/**
 * spawn_rube + spawn_npc + apiPlayerCanReach: a spot on a floor from which he walks
 * to the player, or null (then he does not come, and no notice goes out).
 * Tries random x's across the street (pulled within RUBE_SPAWN_RANGE_PX of the
 * player), then spots along the player's own floor. `near` (QA) tries 260 px
 * right of the player first.
 */
export function rubeSpawnSpot(platforms, worldW, player, rng = Math.random, { near = false, tries = RUBE_SPAWN_TRIES } = {}) {
  if (!player || !platforms?.length) return null;
  const px = Number(player.x) || 0;
  const py = Number(player.y) || 0;
  const w = Math.max(160, Number(worldW) || 2000);
  const clampX = (x) => Math.max(60, Math.min(w - 60, x));
  const at = (x) => {
    const y = rubeFloorAt(platforms, x, py);
    return y == null ? null : { x, y };
  };
  const ok = (s) => s && rubeReaches(platforms, s, player);
  if (near) {
    const s = at(clampX(px + 260));
    if (ok(s)) return s;
  }
  for (let i = 0; i < tries; i += 1) {
    let x = 80 + rng() * Math.max(1, w - 160);
    if (Math.abs(x - px) > RUBE_SPAWN_RANGE_PX) x = px + Math.sign(x - px) * (500 + rng() * 300);
    const s = at(clampX(x));
    if (ok(s)) return s;
  }
  for (const s of floorSpots(platforms, player, rng)) {
    if (ok(s)) return s;
  }
  return null;
}
