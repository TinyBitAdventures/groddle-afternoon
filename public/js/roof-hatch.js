/**
 * The roof hatch (#1008 / #1009; ours, inventions roof-hatch). Austin 2026-12-05: "The escape hatch might be
 * useful for large buildings, like towers that are too high to jump up to. But I want it to be very small, not a
 * ladder to the escape hatch, but just a small little escape hatch up top that they can access"; then, inside a
 * one-floor flat house: no way up (a hatch on every flat-roofed house's top floor too).
 *
 * PURE: which homes have one (a flat-roofed house style, lot-houses.js LOT_HOUSE_ROOFS, on its top floor
 * whatever its floor count; since #1081 and I745 every other house too, onto its own indoor roof; a flat Tower top,
 * home-tower.js TOWER_FLAT_TOPS, at first only where the best triple jump does not reach, since I745 at every
 * height: the reach runs' own jump, tools/ecology/build-unreached-floors.mjs UNREACHED_JUMP,
 * measured with js/builder/reach-graph.js runArc in tests/roof-hatch.test.js), where it sits on the top floor's
 * ceiling, and where on the building's roof line a climb out stands you (on the street it stands on, placed
 * there before the street is drawn: no frame at the door). The pictures and the trips are
 * features/home-tower-feature.js (drawRoofHatch), features/homes-feature.js and neighbours-mp-feature.js.
 */
import { TOWER_FLAT_TOPS, extraFloors, towerRoofLines } from './home-tower.js?v=05a12416';
import { LOT_HOUSE_CHASSIS, lotHouseHasRoof } from './lot-houses.js?v=7c8e1d0e';

/** The best triple jump's rise from a standstill (px; reach-graph runArc at UNREACHED_JUMP 1.8). */
export const TRIPLE_JUMP_RISE = 500;
/** The reach runs' tight-jump margin (js/builder/reach-graph.js REACH_LIMITS: the 8 px margin). */
export const REACH_SPARE = 8;
/** #1288: the ceiling frame's line in a house or Tower room (home-wallpaper.js roomPieces frame_h over the ceiling). */
export const CEILING_FRAME_Y = 205;

/**
 * The hatch (Art Job 34, Austin 2026-12-16): slim flush-mounted wooden ceiling hatch (`roof_hatch_wood`)
 * or conservatory skylight hatch (`roof_hatch_glass` on `test_greenhouse_ceiling`), replacing the chunky
 * Firebog pit cover. Its top edge (`artTop: 0`) sits flush on the ceiling frame line (`CEILING_FRAME_Y = 205`),
 * with `y = 223` and `h = 18` so it stays sleek and unobtrusive inside the 205-255 ceiling strip.
 * The reach box runs down to `reachTo` px over the floor, so a player standing under it has it in reach.
 */
export const ROOF_HATCH = Object.freeze({
  sprite: 'roof_hatch_wood',
  glassSprite: 'roof_hatch_glass',
  assetDir: 'assets/homes',
  w: 100,
  h: 18,
  y: 223,
  artTop: 0,
  reachTo: 100,
  /** The way out lands this far in from a roof line's ends. */
  edge: 30,
  clear: 110,
  endGap: 150,
});

/** Asset URL for the slim roof hatch matching the room's ceiling (`test_greenhouse_ceiling` uses glass skylight). */
export function roofHatchUrl(ceiling = '', hires = false) {
  const name = ceiling === 'test_greenhouse_ceiling' ? ROOF_HATCH.glassSprite : ROOF_HATCH.sprite;
  return `${ROOF_HATCH.assetDir}/${name}${hires ? '@3x' : ''}.webp`;
}

export const ROOF_HATCH_TEXT = Object.freeze({
  label: 'Roof Hatch',
  verb: 'Climb out onto the roof',
  backVerb: 'Climb back inside',
  house: 'Out onto the roof',
  backHouse: 'Back down into the house',
  tower: 'Out onto the top of the Tower',
});

/** PURE: how high a Tower's flat top stands over its foot (px), or null for no flat top / no built Tower. */
export function towerTopRise(tower) {
  if (!tower?.built || !TOWER_FLAT_TOPS[tower.style]) return null;
  const lines = towerRoofLines(tower.style, extraFloors(tower), tower.config, tower.facingRight !== false, 0, 0);
  if (!lines.length) return null;
  return -Math.min(...lines.map((l) => Math.min(l.y1, l.y2)));
}

/** PURE: true when a Tower's flat top is out of a triple jump's reach (its rise over TRIPLE_JUMP_RISE - REACH_SPARE): the hatch is the only way up. */
export function towerNeedsHatch(tower) {
  const rise = towerTopRise(tower);
  return rise != null && rise > TRIPLE_JUMP_RISE - REACH_SPARE;
}

/**
 * PURE: the hatch's x on a Tower floor `width` px wide, or null: only on the top built floor (`floor` ===
 * floors - 1; the floor under construction is not a top) of a Tower with a flat top, in the floor's middle.
 * I745 (Austin 2026-12-23): whatever its height, as a low one's top asks a jump not every player has
 * (clear of the elevator at x 90 and the exit).
 */
export function towerHatchX(tower, { floor = 0, width = 1178, construction = false } = {}) {
  if (construction || towerTopRise(tower) == null) return null;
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

/** PURE (#1063): where on that floor: under the hatch (its x), or the floor's middle when the Tower has none. */
export function towerRoofEntryX(tower, { floor = towerRoofEntryFloor(tower), width = 1178 } = {}) {
  return towerHatchX(tower, { floor, width }) ?? Math.round(width / 2);
}

/** PURE: true for a house (home-house.js { chassis, config }) whose style has a flat roof. */
export function houseHasFlatRoof(house) {
  return house?.chassis === LOT_HOUSE_CHASSIS && lotHouseHasRoof(house.config?.sprite);
}

/**
 * PURE (#1081, ours, inventions house-roof-walk; Austin 2026-12-08: "One-floor houses first, every style; hatch
 * on the top floor; visitors as on any floor"; I745, Austin 2026-12-23: houses with more floors next): true when
 * `house` of `floors` floors stands a roof line in its own top floor (home-wallpaper.js roofY): a one-floor
 * house of every style, and a taller one that is not flat-roofed. Its hatch climbs out onto that roof
 * (interiorRoofExit); a flat house's goes to its roof on the street (houseHatchLeadsInside).
 */
export function houseHasRoofWalk(house, floors) {
  return Math.floor(Number(floors) || 1) === 1 || !houseHasFlatRoof(house);
}

/**
 * PURE (#1081, I745): true when the hatch of a house (`house`) climbs onto its own interior roof, whatever its
 * floors: every house that is not flat-roofed. A flat lot house's hatch (the Alakol and small meadow houses) keeps
 * leading to its roof on the home street, as on live (players come for its shooting-star view; #1008).
 */
export function houseHatchLeadsInside(house) {
  return !houseHasFlatRoof(house);
}

/**
 * PURE (I745): true when a foot at room (`x`, `y`) has come to the left end of a taller house's roof (`room`,
 * home-wallpaper.js roomPieces), whose yard is a floor or two down in a room of its own: time to fall into it.
 * A one-floor house's roof ends over its own yard (`leftOpen`), where the fall needs nothing.
 */
export function offUpperRoof(room, x, y) {
  return Boolean(room) && !room.leftOpen && Number.isFinite(room.roofY) && y <= room.roofY + 4 && x <= ROOF_FALL.edge;
}

/**
 * I745: the fall off a taller house's roof: feet `edge` px from its left end (the world's own edge holds them 24 px in, avatar-step.js EDGE_MARGIN) are off it; they come into the
 * yard's sky `out` px left of the house, `top` px under the scene's top, falling at `vy`.
 */
export const ROOF_FALL = Object.freeze({ edge: 26, out: 70, top: 60, vy: 3 });

/**
 * PURE (#1081): where the hatch at world x `hatchX` stands you on the room's own roof among `lines` (the scene's,
 * the roof marked `roof: true`): straight over the hatch (roofHatchExit at that share of the line), or null when
 * the room stands no roof (a flat-roofed house of two or three floors: its hatch leads to the street).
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
 * PURE (#2089): true while a player at `y` is standing on the room's own interior roof line
 * (`roof: true` in `lines`). Used so clicking the hatch from the roof offers "Climb back inside".
 */
export function onInteriorRoof(lines, y) {
  if (!Number.isFinite(Number(y))) return false;
  const roofs = (lines || []).filter((l) => l?.roof === true);
  if (!roofs.length) return false;
  const maxRoofY = Math.max(...roofs.map((l) => Math.max(Number(l.y1) || 0, Number(l.y2) || 0)));
  return Number(y) <= maxRoofY + 8;
}

/**
 * PURE: the hatch's x in a house room `width` px wide (room px), or null: in every house (#1081, I745: any style,
 * any number of floors), only on the top floor (`floor` === `floors` - 1: a one-floor house's ground floor),
 * nearest the room's middle, `clear` px from everything in `avoidX` (its Doors, its front door, its ceiling pieces) and `endGap` from the ends.
 * #2093: if ceiling pieces saturate the full span, fall back to the spot maximizing distance from avoidX instead of hiding the hatch.
 */
export function houseHatchX({ floor = 0, floors = 1, width = 1050, avoidX = [] } = {}) {
  if (floor !== floors - 1) return null;
  const lo = ROOF_HATCH.endGap;
  const hi = width - ROOF_HATCH.endGap;
  if (hi < lo) return null;
  const mid = Math.round(width / 2);
  const avoid = (avoidX || []).filter(Number.isFinite);
  const clear = (x) => avoid.every((a) => Math.abs(x - a) >= ROOF_HATCH.clear);
  for (let step = 0; step <= width; step += 20) {
    for (const x of step ? [mid + step, mid - step] : [mid]) {
      if (x >= lo && x <= hi && clear(x)) return x;
    }
  }
  // Crowded ceiling fallback (#2093): pick the spot furthest from all avoidX (ties broken toward mid).
  let bestX = mid;
  let bestGap = -1;
  let bestMid = Infinity;
  for (let x = lo; x <= hi; x += 20) {
    const gap = avoid.length ? Math.min(...avoid.map((a) => Math.abs(x - a))) : Infinity;
    const dMid = Math.abs(x - mid);
    if (gap > bestGap || (gap === bestGap && dMid < bestMid)) {
      bestX = x;
      bestGap = gap;
      bestMid = dMid;
    }
  }
  return bestX;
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
