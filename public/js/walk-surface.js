/**
 * Ground following for things that are items in the original (animals, NPCs,
 * dropped and placed things) on the imported street platforms, all in screen
 * space. They go by the item rule (street-model.js isItemSolid, the client's
 * item_solid_from_top): a shelf the avatar walks through holds them, an underside
 * or a line soft to items does not. A caller placing the avatar passes
 * `isStandable` instead.
 */

import { isItemSolid, isSolidFromBelow, platformYAt } from './street-model.js?v=d92cdb5d';

/**
 * The surface at x closest to the creature's current feet y, accepting only a
 * gentle step up or a short step down. Null over a gap (the creature turns).
 */
export function walkSurfaceY(platforms, x, y, { up = 40, down = 70 } = {}, solid = isItemSolid) {
  let best = null;
  for (const p of platforms || []) {
    if (!solid(p)) continue;
    const py = platformYAt(p, x, 0);
    if (py == null || py < y - up || py > y + down) continue;
    if (best == null || Math.abs(py - y) < Math.abs(best - y)) best = py;
  }
  return best;
}

/**
 * #1112: the room over a floor at x: from floorY up to the lowest line above it that stops a rising
 * head (street-model.js isSolidFromBelow: pc_perm 1 or null, the lines the avatar's head stops
 * under). Infinity under open sky. A walker taller than this would put its head through the line
 * (the Tool Vendor in Cebarkul's hollow log: 228 px of art under 129-173 px of roof). `step`: lines
 * less than this far above the floor are floors to step up onto (a walker's `up`), not a roof.
 */
export function headroomAt(platforms, x, floorY, step = 1) {
  let room = Infinity;
  const above = Math.max(1, Number(step) || 0);
  for (const p of platforms || []) {
    if (!isSolidFromBelow(p)) continue;
    const py = platformYAt(p, x, 0);
    if (py == null || py > floorY - above) continue;
    if (floorY - py < room) room = floorY - py;
  }
  return room;
}

/** How far a walker's floor is followed in one step (px), as street-creatures.js walkerSpan walks it. */
export const FOLLOW_STEP_PX = 2;

/**
 * #494: the floor a walker stands on at toX, followed along its own line from where it stood
 * (fromX, feet at fromY) by its walk's small step (walkSurfaceY's up and down), as
 * street-creatures.js walkerSpan finds the run of floor it may walk. A walk set by a clock, or
 * a shared path that snaps, can move a walker far in one frame (a page's first frame, a clock
 * offset arriving); the plain lookup from its old height then finds no floor within reach and
 * the walker stays at that height in the air (the Meal Vendor on Level 2 East). Null when the
 * line breaks before toX (a gap: the walker's own rule decides).
 */
export function followFloorY(platforms, fromX, fromY, toX, { up = 40, down = 70, step = FOLLOW_STEP_PX } = {}, solid = isItemSolid) {
  const reach = { up, down };
  let y = walkSurfaceY(platforms, fromX, fromY, reach, solid);
  if (y == null || !Number.isFinite(toX)) return y;
  const sign = toX >= fromX ? 1 : -1;
  const s = Math.max(0.5, Number(step) || FOLLOW_STEP_PX);
  for (let x = fromX + sign * s; (toX - x) * sign > 0; x += sign * s) {
    const ny = walkSurfaceY(platforms, x, y, reach, solid);
    if (ny == null) return null;
    y = ny;
  }
  return walkSurfaceY(platforms, toX, y, reach, solid);
}

/** First surface line at or below y (where something dropped at y lands): { y, line }, or null. */
export function landingSurface(platforms, x, y, solid = isItemSolid) {
  let best = null;
  for (const p of platforms || []) {
    if (!solid(p)) continue;
    const py = platformYAt(p, x, 0);
    if (py == null || py < y - 4) continue;
    if (!best || py < best.y) best = { y: py, line: p };
  }
  return best;
}

/** First surface at or below y (where something dropped at y lands), or null. */
export function landingY(platforms, x, y, solid = isItemSolid) {
  return landingSurface(platforms, x, y, solid)?.y ?? null;
}

/**
 * How far under a line a stack's point may sit and still be on it (a point the
 * game rounded, or set a couple of px into the floor as trees and animals are).
 */
export const STACK_SINK_PX = 8;

/**
 * Where a stack set down at (x, y) comes to rest: the first line that holds
 * items at or below its point (a point up to STACK_SINK_PX under a line is on
 * that line), or null with no line under it. In the original a dropped or
 * created stack obeys physics (item obey_physics, true for takeables): it goes
 * in at the point the server gives it (takeable.js takeable_drop 164-167, pc.y
 * - 20; createItemStackWithPoof at the caller's y) and falls to the first line
 * that holds items (PlatformLine.as 127 getPlatsSolidFromTopForItems), where
 * the client draws it with its art's bottom centre on that point
 * (LocationItemstackView.as _positionViewDO 853-854).
 */
export function stackRestY(platforms, x, y, solid = isItemSolid) {
  return landingY(platforms, x, y - STACK_SINK_PX, solid);
}

/**
 * #728: where a stack lying under every line at x comes back up to, or null when a line holds it
 * (at its point, a few px over it, or anywhere under it: a shelf or table top over the floor keeps
 * its stack). In the original nothing could lie under a room's floor: a stack set down fell to the
 * plat under it (HandOfDecorator.as calculateTargetPlatformLineForRegStackFromPt), and the floor is
 * the lowest plat. A stack saved under it (set down in the back yard, 60 px under the house's floor,
 * before the house moved over that spot) was drawn in the soil band, out of reach ("Could not get
 * close enough") and under Decoration Mode's tray. It comes up onto the lowest line over it.
 */
export function underFloorRestY(platforms, x, y, solid = isItemSolid) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  let over = null;
  for (const p of platforms || []) {
    if (!solid(p)) continue;
    const py = platformYAt(p, x, 0);
    if (py == null) continue;
    if (py >= y - STACK_SINK_PX) return null;
    // I883: a floor newer than what lies under it (js/treehouse-store.js) lets that come up onto the one over it, as before.
    if (p.keepBelow === true) continue;
    if (over == null || py > over) over = py;
  }
  return over;
}

/**
 * R57 (#728): where a stack saved at (x, y) lies once it has settled onto the floor under it, as a
 * stack obeying physics always did in the original (takeable.js takeable_drop 164-167, item
 * obey_physics; HandOfDecorator.as calculateTargetPlatformLineForRegStackFromPt): it falls to the
 * first line that holds items at or below its point (stackRestY), and one lying under every line at
 * x comes up onto the lowest line over it (underFloorRestY: nothing lay under a floor in Glitch).
 * Null with no line at x at all. A floor line moved between releases (the house's in Oct 2026, the
 * home street's 620 -> 870) so leaves no stack floating over it or buried under it.
 */
export function settleStackY(platforms, x, y, solid = isItemSolid) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return stackRestY(platforms, x, y, solid) ?? underFloorRestY(platforms, x, y, solid);
}

/**
 * True when `platforms` has an item-solid floor line at `x` within `tolerance` px of `floorY`
 * (used by I468 to confirm a floor-band bag or Gift Box stands inside a room rather than a yard).
 */
export function hasFloorLineAt(platforms, x, floorY, tolerance = 2, solid = isItemSolid) {
  if (!Number.isFinite(Number(x)) || !Number.isFinite(Number(floorY))) return false;
  for (const p of platforms || []) {
    if (!solid(p)) continue;
    const py = platformYAt(p, Number(x), 0);
    if (py != null && Math.abs(py - Number(floorY)) <= tolerance) return true;
  }
  return false;
}

/**
 * R57: where game.js draws a stack saved at (x, y) (restingStackY). `place`:
 * - 'room': a house floor (with its back yard) or a Tower floor, the player's own or a visit's. A
 *   stack resting on a piece of furniture (`on`, a piece id: a shelf, a table, a seat) keeps the
 *   height its piece gives it (home-decor.js settleStacks; furniture tops are not lines); a bag or
 *   Gift Box placed on one of the room's four floor depth bands (`floorBand`, I468) keeps its band
 *   height too; every other stack settles onto the floor under it (settleStackY).
 * - 'home-street': a home street (own or visited): settles onto its ground (settleStackY).
 * - anything else (a public street): falls to the line under it (stackRestY), else where it was put.
 * - #764 `floats` (a class with obey_physics false, js/item-floats-data.js): anywhere, it stays where
 *   it was put, mid-air included, as it did in the original (the server's apiPutItemIntoPosition let
 *   only a stack obeying physics fall); one lying under every line at x still comes up onto the lowest
 *   line over it (underFloorRestY), as nothing could be dropped under a floor there.
 */
export function restingStackYAt(platforms, x, y, { place = '', on = null, floats = false, floorBand = false } = {}, solid = isItemSolid) {
  if (place === 'room' && (on != null || floorBand)) return y;
  if (floats) return underFloorRestY(platforms, x, y, solid) ?? y;
  if (place === 'room' || place === 'home-street') return settleStackY(platforms, x, y, solid) ?? y;
  return stackRestY(platforms, x, y, solid) ?? y;
}

/**
 * #1321: maximum vertical snap (px) for a walking animal when following surfaces across frames.
 * Large enough for street slopes and house/back-yard steps (60 px), small enough to stop a yard
 * animal from teleporting vertically onto an elevated deck/story (e.g. Treehouse 960 -> 620).
 */
export const ANIMAL_SURFACE_REACH_PX = 120;

/**
 * The surface at x nearest a reference y in either direction (spawning on the right floor).
 * Optional `maxDelta` (5th arg, or `{ solid, maxDelta }` as 4th arg) rejects surfaces farther than
 * `maxDelta` px vertically from `refY` so walking animals never snap across stories (#1321).
 */
export function nearestSurfaceY(platforms, x, refY, solid = isItemSolid, maxDelta = Infinity) {
  let check = solid;
  let cap = maxDelta;
  if (solid && typeof solid === 'object') {
    check = solid.solid || isItemSolid;
    cap = solid.maxDelta ?? Infinity;
  }
  const limit = Number.isFinite(Number(cap)) ? Math.max(0, Number(cap)) : Infinity;
  let best = null;
  for (const p of platforms || []) {
    if (!check(p)) continue;
    const py = platformYAt(p, x, 0);
    if (py == null) continue;
    const d = Math.abs(py - refY);
    if (d > limit) continue;
    if (best == null || d < Math.abs(best - refY)) best = py;
  }
  return best;
}

/**
 * A walking yard animal's floor at x from its feet at y: the nearest line within ANIMAL_SURFACE_REACH_PX,
 * else the first line under it. An animal that walks off a high shelf, or whose shelf was taken away,
 * comes down to the floor instead of walking on in the air; it is still never lifted a story (#1321).
 * Null with no line at or under it. The one rule for the owner's page, a visitor's and the walk to food.
 */
export function animalFloorY(platforms, x, y, solid = isItemSolid) {
  return nearestSurfaceY(platforms, x, y, solid, ANIMAL_SURFACE_REACH_PX) ?? landingY(platforms, x, y, solid);
}

/** How far a walker looks up or down from its feet for the line it walks on (a step, a slope). */
export const WALKER_REACH_PX = 24;
/** The most a walker's feet move to a new line in one frame (a step where two lines meet). */
export const WALKER_STEP_PX = 1.5;

/**
 * #497: a walking animal's feet y for this frame at x (game.js followWalkFloor: Piggies, Chickens).
 * On its line it follows it: a step where two lines meet is taken over a few frames. A walker whose
 * x jumped (multiplayer: a shared path snaps it to where the server's walk has it after a hidden tab
 * or a reload, js/street-creatures.js followPath SNAP_PX) can land where its line is more than
 * WALKER_REACH_PX above or below its feet; it then stands on the line nearest its feet at once, as
 * the server kept every NPC on its platform line. Before, it kept the old y and walked on inside the
 * ground (the front grass hid its legs) or in the air. Unchanged with no line at x at all.
 */
export function walkerFloorY(platforms, x, y, dt = 1, solid = isItemSolid) {
  const near = walkSurfaceY(platforms, x, y, { up: WALKER_REACH_PX, down: WALKER_REACH_PX }, solid);
  if (!Number.isFinite(near)) {
    const any = nearestSurfaceY(platforms, x, y, solid);
    return Number.isFinite(any) ? any : y;
  }
  const d = near - y;
  const most = WALKER_STEP_PX * Math.max(1, dt);
  return y + (Math.abs(d) <= most ? d : Math.sign(d) * most);
}
