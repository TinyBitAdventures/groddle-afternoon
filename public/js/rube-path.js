/**
 * Where the Rube may stand and his way to you (#836), in screen space on the street's platforms, over
 * the shared walk graph (js/nav-graph.js, the one Game of Crowns' stand-ins run): he walks along a
 * floor, jumps up or across to another, drops off an end and climbs ladders, by the item floor rule
 * (street-model.js isItemSolid: a line soft to items does not hold him).
 *
 * Source (Tiny Speck GameServerJS, CC0):
 *   locations/inc_npcs.js spawn_rube 76-93: a random x across the street at the player's height;
 *     spawn_npc 48-74: the closest platform line below that point, else above; then
 *     pc.apiPlayerCanReach(x, y), and with no reachable spot he does not come at all. "The Rube is here
 *     to trade with you!" is sent only after he was created there.
 *   items/npc_rube.js pathToPlayer 596-616: apiFindPath to 100 px beside the player; onPathing
 *     548-570: when a walk ends he makes his offer within 300 px of the player, else paths again.
 */

import { NAV_AVATAR_JUMP_SCALE, buildNavGraph, findNavPathToward, navReachableTo, nearestNavNode } from './nav-graph.js?v=1b4ad0b8';
import { isItemSolid } from './street-model.js?v=a9a05f9d';
import { landingY, walkSurfaceY } from './walk-surface.js?v=ba5ef893';

/** He stops and calls out this close to the player (px, horizontal, on the player's floor). */
export const RUBE_NEAR_PX = 100;
/** onPathing: he makes his offer within 300 px; past that he paths to the player again. */
export const RUBE_OFFER_RANGE_PX = 300;
/** npc_walk_speed 60 px/s: px per 60 Hz frame on a walk; a jump flies at the Crowns stand-ins' 3.7. */
export const RUBE_PACE = Object.freeze({ walk: 1, jump: 3.7 });
/** At the end of a walk, his floor and the player's may differ by at most this (px). */
export const RUBE_SAME_FLOOR_PX = 60;
/** Random spots tried across the street before any spot the graph says leads to you. */
export const RUBE_SPAWN_TRIES = 12;
/** A spot is at most this far from the player (px): the remake keeps him within a short walk. */
export const RUBE_SPAWN_RANGE_PX = 900;
/** A point stands on a graph node's floor when the node is this near (px; nodes are about 90 apart). */
const NODE_REACH = Object.freeze({ x: 90, y: 40 });

const graphs = new WeakMap();

/** The walk graph for these platforms and ladders (kept per platforms array: one build a street). */
export function rubeNav(platforms = [], walls = []) {
  const kept = graphs.get(platforms);
  if (kept && kept.walls === walls) return kept.graph;
  const graph = buildNavGraph((platforms || []).filter((p) => isItemSolid(p)), walls || [], { jumpScale: NAV_AVATAR_JUMP_SCALE });
  if (platforms && typeof platforms === 'object') graphs.set(platforms, { walls, graph });
  return graph;
}

/** The graph node on the floor at (x, y), or null (no floor with nodes there). */
export function navNodeAt(graph, x, y) {
  return nearestNavNode(graph, x, y, (n) => !n.wall && Math.abs(n.y - y) <= NODE_REACH.y && Math.abs(n.x - x) <= NODE_REACH.x);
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

/** The player's node and every node from which the walk graph leads to it, or null (no floor near the player). */
export function rubeReachSet(graph, platforms, player) {
  const floor = playerFloorY(platforms, player);
  if (floor == null) return null;
  const px = Number(player.x) || 0;
  // A ledge too short to walk (no nodes): the nearest floor within offer range, where he would make his offer.
  const target = navNodeAt(graph, px, floor)
    || nearestNavNode(graph, px, floor, (n) => !n.wall && Math.hypot(n.x - px, n.y - floor) <= RUBE_OFFER_RANGE_PX);
  if (!target) return null;
  return { target, floor, reach: navReachableTo(graph, target) };
}

/** spawn_npc: the closest floor below the player's height at x, else the closest above. */
export function rubeFloorAt(platforms, x, playerY) {
  return landingY(platforms, x, playerY - 60) ?? walkSurfaceY(platforms, x, playerY, { up: 400, down: 400 });
}

/** apiPlayerCanReach for the Rube: from `spot` the walk graph leads to the player's floor. */
export function rubeReaches(platforms, spot, player, { walls = [], graph = rubeNav(platforms, walls), set = rubeReachSet(graph, platforms, player) } = {}) {
  if (!spot || !set) return false;
  const node = navNodeAt(graph, spot.x, spot.y);
  return Boolean(node && set.reach.has(node.id));
}

/**
 * spawn_rube + spawn_npc + apiPlayerCanReach: a spot on a floor from which the walk graph leads to
 * the player, or null (then he does not come, and no notice goes out). Tries random x's across the
 * street (pulled within RUBE_SPAWN_RANGE_PX of the player), then any node that leads to you, 250 to
 * 900 px away first. `near` (QA) tries 260 px right of the player first.
 */
export function rubeSpawnSpot(platforms, worldW, player, rng = Math.random, { near = false, tries = RUBE_SPAWN_TRIES, walls = [], graph = null } = {}) {
  if (!player || !platforms?.length) return null;
  const nav = graph || rubeNav(platforms, walls);
  const set = rubeReachSet(nav, platforms, player);
  if (!set) return null;
  const px = Number(player.x) || 0;
  const py = Number(player.y) || 0;
  const w = Math.max(160, Number(worldW) || 2000);
  const clampX = (x) => Math.max(60, Math.min(w - 60, x));
  const at = (x) => {
    const y = rubeFloorAt(platforms, x, py);
    if (y == null) return null;
    const node = navNodeAt(nav, x, y);
    return node && set.reach.has(node.id) ? { x: node.x, y: node.y } : null;
  };
  if (near) {
    const s = at(clampX(px + 260));
    if (s) return s;
  }
  for (let i = 0; i < tries; i += 1) {
    let x = 80 + rng() * Math.max(1, w - 160);
    if (Math.abs(x - px) > RUBE_SPAWN_RANGE_PX) x = px + Math.sign(x - px) * (500 + rng() * 300);
    const s = at(clampX(x));
    if (s) return s;
  }
  const nodes = [...set.reach].map((id) => nav.nodes[id]).filter((n) => !n.wall);
  const far = nodes.filter((n) => Math.abs(n.x - px) >= 250 && Math.abs(n.x - px) <= RUBE_SPAWN_RANGE_PX);
  const pool = far.length ? far : nodes.filter((n) => n.id !== set.target.id);
  const pick = pool.length ? pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))] : set.target;
  return { x: pick.x, y: pick.y };
}

/**
 * pathToPlayer: his steps ([{ x, y, mode }], mode walk | jump | drop | climb) from where he stands
 * toward the player, the first step being his own spot; [] when no step brings him nearer.
 */
export function rubePath(graph, platforms, from, player) {
  const floor = playerFloorY(platforms, player);
  const start = navNodeAt(graph, from.x, from.y) || nearestNavNode(graph, from.x, from.y, (n) => !n.wall);
  if (!start || floor == null) return [];
  const path = findNavPathToward(graph, start, Number(player.x) || 0, floor);
  if (path.length < 2) return [];
  path[0] = { x: from.x, y: from.y, mode: 'start' };
  return path;
}

/** Where a walk ends: within RUBE_NEAR_PX of the player on the player's floor (he calls out there). */
export function rubeBeside(platforms, at, player) {
  const floor = playerFloorY(platforms, player);
  return floor != null && Math.abs((Number(player?.x) || 0) - at.x) <= RUBE_NEAR_PX && Math.abs(at.y - floor) <= RUBE_SAME_FLOOR_PX;
}
