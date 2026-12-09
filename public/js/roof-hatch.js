/**
 * The roof hatch (#1008 / #1009; ours, inventions roof-hatch). Austin 2026-12-05: "The escape hatch might be
 * useful for large buildings, like towers that are too high to jump up to. But I want it to be very small, not a
 * ladder to the escape hatch, but just a small little escape hatch up top that they can access"; then, inside a
 * one-floor flat house: no way up (a hatch on every flat-roofed house's top floor too).
 *
 * PURE: which homes have one (a flat-roofed house style, lot-houses.js LOT_HOUSE_ROOFS, on its top floor
 * whatever its floor count; a flat Tower top, home-tower.js TOWER_FLAT_TOPS, standing higher than the best
 * triple jump reaches: the reach runs' own jump, tools/ecology/build-unreached-floors.mjs UNREACHED_JUMP,
 * measured with js/builder/reach-graph.js runArc in tests/roof-hatch.test.js), where it sits on the top floor's
 * ceiling, and where on the building's roof line a climb out stands you (on the street it stands on, placed
 * there before the street is drawn: no frame at the door). The pictures and the trips are
 * features/home-tower-feature.js (drawRoofHatch), features/homes-feature.js and neighbours-mp-feature.js.
 */
import { TOWER_FLAT_TOPS, extraFloors, towerRoofLines } from './home-tower.js?v=f281de6b';
import { LOT_HOUSE_CHASSIS, lotHouseHasRoof } from './lot-houses.js?v=4554588b';

/** The best triple jump's rise from a standstill (px; reach-graph runArc at UNREACHED_JUMP 1.8). */
export const TRIPLE_JUMP_RISE = 500;
/** The reach runs' tight-jump margin (js/builder/reach-graph.js REACH_LIMITS: the 8 px margin). */
export const REACH_SPARE = 8;

/**
 * The hatch: Tiny Speck's ceiling hole (ladder_int_hole_cover, Firebog), small, no ladder, on the top floor's
 * ceiling, its bottom `y` px down the floor's world (the ceiling tiles end at 255). The reach box runs down to
 * `reachTo` px over the floor, so a player standing under it has it in reach (game.js interactReach: Enter
 * takes what is under 100 px off). In a house it keeps `clear` px from a Door, the front door and a ceiling
 * piece, and `endGap` from the room's ends.
 */
export const ROOF_HATCH = Object.freeze({
  sprite: 'ladder_int_hole_cover',
  w: 96,
  h: 47,
  y: 262,
  reachTo: 100,
  /** The way out lands this far in from a roof line's ends. */
  edge: 30,
  clear: 110,
  endGap: 150,
});

export const ROOF_HATCH_TEXT = Object.freeze({
  label: 'Roof Hatch',
  verb: 'Climb out onto the roof',
  house: 'Out onto the roof',
  tower: 'Out onto the top of the Tower',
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
 * PURE: the hatch's x on a Tower floor `width` px wide, or null: only on the top built floor (`floor` ===
 * floors - 1; the floor under construction is not a top) of a Tower that needs one, in the floor's middle
 * (clear of the elevator at x 90 and the exit).
 */
export function towerHatchX(tower, { floor = 0, width = 1178, construction = false } = {}) {
  if (construction || !towerNeedsHatch(tower)) return null;
  if (floor !== tower.floors - 1) return null;
  return Math.round(width / 2);
}

/**
 * PURE (#1063, ours, Austin 2026-12-07): entering a Tower from its roof lands on the top finished floor
 * (floors - 1, never the floor under construction), where the hatch is; the street door still goes to floor 0.
 */
export function towerRoofEntryFloor(tower) {
  return Math.max(0, Math.floor(Number(tower?.floors) || 1) - 1);
}

/** PURE (#1063): where on that floor: under the hatch (its x), or the floor's middle where it would stand when the Tower has none. */
export function towerRoofEntryX(tower, { floor = towerRoofEntryFloor(tower), width = 1178 } = {}) {
  return towerHatchX(tower, { floor, width }) ?? Math.round(width / 2);
}

/** PURE: true for a house (home-house.js { chassis, config }) whose style has a flat roof. */
export function houseHasFlatRoof(house) {
  return house?.chassis === LOT_HOUSE_CHASSIS && lotHouseHasRoof(house.config?.sprite);
}

/**
 * PURE (#1081, ours, inventions house-roof-walk; Austin 2026-12-08: "One-floor houses first, every style; hatch
 * on the top floor; visitors as on any floor"): true when a house of `floors` floors stands a roof line in its
 * own top floor (home-wallpaper.js roofY): a one-floor house, every style. Its hatch climbs out onto that roof
 * (interiorRoofExit) unless the house is flat-roofed (houseHatchLeadsInside); a flat house's goes to the street.
 */
export function houseHasRoofWalk(floors) {
  return Math.floor(Number(floors) || 1) === 1;
}

/**
 * PURE (#1081): true when the hatch of a house (`house`, `floors` floors) climbs onto its own interior roof:
 * a one-floor house that is not flat-roofed. A flat lot house's hatch (the Alakol and small meadow houses) keeps
 * leading to its roof on the home street, as on live (players come for its shooting-star view; #1008).
 */
export function houseHatchLeadsInside(house, floors) {
  return houseHasRoofWalk(floors) && !houseHasFlatRoof(house);
}

/**
 * PURE (#1081): where the hatch at world x `hatchX` stands you on the room's own roof among `lines` (the scene's,
 * the roof marked `roof: true`): straight over the hatch (roofHatchExit at that share of the line), or null when
 * the room stands no roof (a two- or three-floor house's top floor: its hatch leads to the street).
 */
export function interiorRoofExit(lines, hatchX) {
  const roofs = (lines || []).filter((l) => l?.roof === true);
  if (!roofs.length) return null;
  const line = roofs.reduce((a, b) => (Math.max(b.y1, b.y2) > Math.max(a.y1, a.y2) ? b : a));
  const lo = Math.min(line.x1, line.x2) + ROOF_HATCH.edge;
  const hi = Math.max(line.x1, line.x2) - ROOF_HATCH.edge;
  const share = hi > lo && Number.isFinite(hatchX) ? (hatchX - lo) / (hi - lo) : 0.5;
  return roofHatchExit([line], share);
}

/**
 * PURE: the hatch's x in a house room `width` px wide (room px), or null: only in a one-floor house (#1081, any
 * style) or under a flat roof, only on the top floor (`floor` === `floors` - 1: a one-floor house's ground floor),
 * nearest the room's middle, `clear` px from everything in `avoidX` (its Doors, its front door, its ceiling pieces) and `endGap` from the ends.
 */
export function houseHatchX({ house = null, floor = 0, floors = 1, width = 1050, avoidX = [] } = {}) {
  if (floor !== floors - 1 || !(houseHasRoofWalk(floors) || houseHasFlatRoof(house))) return null;
  const lo = ROOF_HATCH.endGap;
  const hi = width - ROOF_HATCH.endGap;
  if (hi < lo) return null;
  const mid = Math.round(width / 2);
  const clear = (x) => (avoidX || []).every((a) => !Number.isFinite(a) || Math.abs(x - a) >= ROOF_HATCH.clear);
  for (let step = 0; step <= width; step += 20) {
    for (const x of step ? [mid + step, mid - step] : [mid]) {
      if (x >= lo && x <= hi && clear(x)) return x;
    }
  }
  return null;
}

/**
 * PURE: where a climb out stands you: on the building's roof among `lines` (its lines on the street, those
 * marked `roof: true`; a house's lowest, its terrace, when it has two), `share` (0..1) of the way across it,
 * kept ROOF_HATCH.edge in from its ends. { x, y } or null when there is no roof line.
 */
export function roofHatchExit(lines, share = 0.5) {
  const roofs = (lines || []).filter((l) => l?.roof === true);
  if (!roofs.length) return null;
  const line = roofs.reduce((a, b) => (Math.max(b.y1, b.y2) > Math.max(a.y1, a.y2) ? b : a));
  const lo = Math.min(line.x1, line.x2) + ROOF_HATCH.edge;
  const hi = Math.max(line.x1, line.x2) - ROOF_HATCH.edge;
  const s = Math.max(0, Math.min(1, Number(share) || 0));
  const x = Math.round(hi > lo ? lo + (hi - lo) * s : (lo + hi) / 2);
  const y = line.x2 === line.x1 ? line.y1 : line.y1 + ((line.y2 - line.y1) * (x - line.x1)) / (line.x2 - line.x1);
  return { x, y: Math.round(y) };
}
