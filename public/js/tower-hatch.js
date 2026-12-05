/**
 * The Tower's roof hatch (#1009; ours, inventions tower-roof-hatch). Austin 2026-12-05: "The escape hatch might
 * be useful for large buildings, like towers that are too high to jump up to. But I want it to be very small,
 * not a ladder to the escape hatch, but just a small little escape hatch up top that they can access."
 *
 * PURE: which Towers have one (a flat top, home-tower.js TOWER_FLAT_TOPS, standing higher than the best triple
 * jump reaches: the reach runs' own jump, tools/ecology/build-unreached-floors.mjs UNREACHED_JUMP, measured
 * with js/builder/reach-graph.js runArc in tests/tower-roof-hatch.test.js), where it sits on the top floor's
 * ceiling, and where on the Tower's top line a climb out stands you (on the home street, the same street the
 * Tower stands on). The house roofs are all within a jump and have none. The picture and the trip are
 * features/home-tower-feature.js.
 */
import { TOWER_FLAT_TOPS, TOWER_ROOF_PREFIX, extraFloors, towerRoofLines } from './home-tower.js?v=2a1baf3c';

/** The best triple jump's rise from a standstill (px; reach-graph runArc at UNREACHED_JUMP 1.8). */
export const TRIPLE_JUMP_RISE = 500;
/** The reach runs' tight-jump margin (js/builder/reach-graph.js REACH_LIMITS: the 8 px margin). */
export const REACH_SPARE = 8;

/**
 * The hatch: Tiny Speck's ceiling hole (ladder_int_hole_cover, Firebog), small, no ladder, on the top
 * floor's ceiling over the middle of the floor (clear of the elevator at x 90 and the exit), its bottom
 * `y` px down the floor's world (the ceiling tiles end at 255). The reach box runs down to `reachTo` px over
 * the floor, so a player standing under it has it in reach (game.js interactReach: Enter takes what is under 100 px off).
 */
export const TOWER_HATCH = Object.freeze({
  sprite: 'ladder_int_hole_cover',
  w: 96,
  h: 47,
  y: 262,
  reachTo: 100,
  /** The way out lands this far in from a top line's ends. */
  edge: 30,
});

export const TOWER_HATCH_TEXT = Object.freeze({
  label: 'Roof Hatch',
  subtitle: 'Out onto the top of the Tower',
  verb: 'Climb out onto the roof',
});

/** PURE: how high a Tower's flat top stands over its foot (px), or null for no flat top / no built Tower. */
export function towerTopRise(tower) {
  if (!tower?.built || !TOWER_FLAT_TOPS[tower.style]) return null;
  const lines = towerRoofLines(tower.style, extraFloors(tower), tower.config, tower.facingRight !== false, 0, 0);
  if (!lines.length) return null;
  return -Math.min(...lines.map((l) => Math.min(l.y1, l.y2)));
}

/** PURE: true when a Tower's flat top is out of a triple jump's reach (its rise over TRIPLE_JUMP_RISE - REACH_SPARE). */
export function towerNeedsHatch(tower) {
  const rise = towerTopRise(tower);
  return rise != null && rise > TRIPLE_JUMP_RISE - REACH_SPARE;
}

/**
 * PURE: the hatch's x on a floor `width` px wide, or null: only on the top built floor (`floor` ===
 * floors - 1; the floor under construction is not a top) of a Tower that needs one.
 */
export function towerHatchX(tower, { floor = 0, width = 1178, construction = false } = {}) {
  if (construction || !towerNeedsHatch(tower)) return null;
  if (floor !== tower.floors - 1) return null;
  return Math.round(width / 2);
}

/**
 * PURE: where a climb out stands you: on the Tower's top line among `platforms` (the home street's lines; ids
 * from home-tower.js towerRoofLines), the same share across it as the hatch is across the floor (`share`,
 * 0..1), kept TOWER_HATCH.edge in from its ends. { x, y } or null when the street has no top line.
 */
export function towerHatchExit(platforms, share = 0.5, prefix = TOWER_ROOF_PREFIX) {
  const line = (platforms || []).find((l) => String(l?.id || '').startsWith(prefix));
  if (!line) return null;
  const lo = Math.min(line.x1, line.x2) + TOWER_HATCH.edge;
  const hi = Math.max(line.x1, line.x2) - TOWER_HATCH.edge;
  const s = Math.max(0, Math.min(1, Number(share) || 0));
  const x = Math.round(hi > lo ? lo + (hi - lo) * s : (lo + hi) / 2);
  const y = line.x2 === line.x1 ? line.y1 : line.y1 + ((line.y2 - line.y1) * (x - line.x1)) / (line.x2 - line.x1);
  return { x, y: Math.round(y) };
}
