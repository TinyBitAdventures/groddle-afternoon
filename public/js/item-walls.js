/**
 * One-way walls for animals. A street's source walls say what stops a player (`pc_perm`) and, apart from
 * that, what stops an item (`item_perm`); every animal is an item in the original (Wall.as 35-41):
 * item_perm 1 is solid only to an item on its right going left, -1 only to one on its left going right,
 * 0 to none, null to both. The Herb and Community Gardens' animal pens are such walls: players walk
 * through (pc_perm 0) and the Piggies and Chickens inside stay inside.
 *
 * build-street-navigation.mjs keeps `item_perm` on a street's `barriers` only where it differs from
 * pc_perm, and only those walls count here: walls that stop everyone never moved a planned animal.
 *
 * Pure: no DOM, no Pixi. street-ecology.js seats the animals by it, tools/build-realtime-objects.mjs
 * gives the realtime server each Piggy's side, and the food walks, flights and wandering of the
 * animals a page moves itself keep to it.
 */

import { worldToScreen } from './street-model.js?v=4ded635c';
import { walkSurfaceY } from './walk-surface.js?v=a5f17b4c';

/** The part of an animal over its feet that a wall stops (px): a wall ending over its back or at its feet does not. */
export const ANIMAL_WALL_BODY = Object.freeze({ feet: 4, back: 40 });
/** The floor step a walk follows while looking for walls (px), and its reach up and down (a Heli Kitty's). */
const STEP = 8;
const REACH = Object.freeze({ up: 40, down: 70 });

const NONE = Object.freeze([]);
const OPEN = Object.freeze({ lo: -Infinity, hi: Infinity });
const wallCache = new WeakMap();
/** A street's stretches worked out so far, by its walls and floor lines: an animal's own spot is asked every frame. */
const stretchCache = new WeakMap();
const STRETCHES_KEPT = 200;

/**
 * PURE: a street's walls that stop animals and not players the same way, in screen space:
 * { x, yTop, yBot, fromLeft, fromRight } (fromLeft: solid to an animal on its left going right).
 * A placed piece of furniture's barrier (home-decor.js, `furnitureId`) is not one.
 */
export function itemWalls(street) {
  const raw = street?.barriers;
  if (!street?.bounds || !Array.isArray(raw) || !raw.length) return NONE;
  const hit = wallCache.get(raw);
  if (hit && hit.n === raw.length) return hit.list;
  const list = [];
  for (const w of raw) {
    if (!w || w.item_perm === undefined || w.item_perm === (w.pc_perm ?? null) || w.furnitureId || !Number.isFinite(w.h) || w.h === 0 || w.item_perm === 0) continue;
    const a = worldToScreen(street, w.x, w.y);
    const b = worldToScreen(street, w.x, w.y + w.h);
    list.push(Object.freeze({ x: a.x, yTop: Math.min(a.y, b.y), yBot: Math.max(a.y, b.y), fromLeft: w.item_perm !== 1, fromRight: w.item_perm !== -1 }));
  }
  const out = list.length ? Object.freeze(list) : NONE;
  wallCache.set(raw, { n: raw.length, list: out });
  return out;
}

/** PURE: whether a wall stands across an animal's body with its feet at y. */
export function wallMeets(wall, y) {
  return Math.min(y - ANIMAL_WALL_BODY.feet, wall.yBot) - Math.max(y - ANIMAL_WALL_BODY.back, wall.yTop) > 0;
}

/**
 * PURE: the stretch { lo, hi } an animal at (x, y) keeps to: from the nearest wall on its left to the
 * nearest on its right, along the floor it walks (over a gap it is looked for at the last height).
 * -Infinity and Infinity where there is none. Ours: a wall it could go through but not come back
 * through bounds it too, since a remake animal always walks back to its own spot.
 */
export function animalStretch(platforms, walls, x, y) {
  if (!walls?.length || !Number.isFinite(x) || !Number.isFinite(y)) return OPEN;
  let kept = stretchCache.get(walls);
  if (!kept || kept.platforms !== platforms || kept.byPlace.size >= STRETCHES_KEPT) {
    kept = { platforms, byPlace: new Map() };
    stretchCache.set(walls, kept);
  }
  const place = `${x}|${y}`;
  if (!kept.byPlace.has(place)) kept.byPlace.set(place, Object.freeze(findStretch(platforms, walls, x, y)));
  return kept.byPlace.get(place);
}

function findStretch(platforms, walls, x, y) {
  const out = { lo: -Infinity, hi: Infinity };
  for (const sign of [-1, 1]) {
    const ahead = walls.filter((w) => (sign < 0 ? w.x < x : w.x >= x)).sort((a, b) => sign * (a.x - b.x));
    let px = x;
    let py = walkSurfaceY(platforms, x, y, REACH) ?? y;
    for (const wall of ahead) {
      while ((wall.x - px) * sign > 0) {
        px = sign < 0 ? Math.max(wall.x, px - STEP) : Math.min(wall.x, px + STEP);
        py = walkSurfaceY(platforms, px, py, REACH) ?? py;
      }
      if (!wallMeets(wall, py)) continue;
      if (sign < 0) out.lo = wall.x;
      else out.hi = wall.x;
      break;
    }
  }
  return out;
}

/** PURE: a place inside a stretch, `pad` px off its walls (its middle when it is too short for that). */
export function insideStretch(stretch, x, pad = 0) {
  const lo = (stretch?.lo ?? -Infinity) + pad;
  const hi = (stretch?.hi ?? Infinity) - pad;
  if (lo > hi) return (lo + hi) / 2;
  return Math.min(hi, Math.max(lo, x));
}

/** PURE: whether x lies on an animal's own side of the walls. */
export function onStretch(stretch, x) {
  return !stretch || (x > stretch.lo && x < stretch.hi);
}
