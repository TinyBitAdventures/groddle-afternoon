/**
 * What growing a house costs, and what un-expanding it gives back (pure rules: no Pixi, no DOM).
 * The one source for the price: js/home-floors.js charges it, js/home-decor.js refunds by it, and
 * tools/build-home-machines.mjs writes the same table into the site's data/home-machines.json
 * (houseCosts), which the site's ledger banks by (groddle-afternoon-site LedgerMath built).
 *
 * Source (glitch-GameServerJS, CC0): locations/inc_homes.js homes_get_expand_costs (2511-2622),
 * `num_walls` cfg.floors[0].length (the segments between the end caps), `num_floors` the floors
 * the house has:
 *  - wall (2545-2563, players/inc_houses.js houses_extend 1401-1450 takes it at once, no project):
 *    num_floors Wall Segments; on two floors one Urth Block and, when the new segment is every
 *    fourth, a Girder; on three floors three Urth Blocks and two Girders every fourth (three every
 *    eighth). Widening a house that has upper floors costs per floor: that is this.
 *  - floor (2570-2593): one Wall Segment and one Urth Block per segment of width, floor(w/4)
 *    Girders, and 10 units of Construction Tool work (WORK_FOR_FLOOR_TWO); the third floor two Urth
 *    Blocks per segment, floor(w/4) + floor(w/8) Girders and 15 units (WORK_FOR_FLOOR_THREE).
 *    quests/quest.js onJobStart (1245-1290) writes these over job_proto_door's 100 Planks when the
 *    Door's project starts (UPGRADES_ARE_FREE is false in config_base.js 228). Report #766: the
 *    remake had kept the 100 Planks, so a house cost far more built floors first.
 *  Glitch's two prices fit: a segment's wall price on n floors is its ground price plus its share
 *  of each upper floor's price (floorColumnShare), so a house costs the same whichever order it
 *  was built in.
 *
 * Un-expand (Austin 2026-11-28, #766: "refund what was paid", as G1334's "refund only what the
 * player spent"): un-expanding gives back what that segment cost, its share of each upper floor
 * included, at the price that floor was built at. The ground part is what that expansion took (the
 * house's `paid` record, js/home-decor.js; a record from a house of m floors holds floors 2..m),
 * one Wall Segment for a segment past the starting seven with no record, nothing for a segment the
 * house came with. Each upper floor keeps the price it was built at and the house's width then
 * (js/home-floors.js `built`): a floor built for Glitch's price gives back the segment's share of
 * it (floorColumnShare), one built for the old 100 Planks the segment's share of those Planks
 * (plankColumnShare). Floors built before #766 count as Planks floors (floorPrices). Glitch
 * refunded a fixed parts set instead (2600-2621).
 */

import { HOME_LIMITS } from './homes-catalog.js?v=2121e6e8';

/** The classes a house's walls and floors are paid in. */
export const HOUSE_COST_CLASSES = Object.freeze(['wall_segment', 'grade_aa_earth_block', 'girder']);

/** What a floor cost before #766: job_proto_door's own requirement (quests/job_proto_door.js). */
export const LEGACY_FLOOR_PLANKS = 100;
/** How a floor was paid for: Glitch's price (floorBuildCost) or the old 100 Planks. */
export const FLOOR_PRICE_GLITCH = 'glitch';
export const FLOOR_PRICE_PLANKS = 'planks';

/** inc_homes.js 2527-2528: WORK_FOR_FLOOR_TWO, WORK_FOR_FLOOR_THREE (Construction Tool units). */
export const FLOOR_WORK = Object.freeze({ 2: 10, 3: 15 });
export const FLOOR_WORK_TOOL = 'construction_tool';

const whole = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);

/**
 * homes_get_expand_costs `wall`: the next segment on `floors` floors, `innerWalls` the segments
 * between the end caps before it.
 */
export function wallExpandItems(floors, innerWalls) {
  const items = { wall_segment: floors };
  const next = innerWalls + 1;
  if (floors === 2) {
    items.grade_aa_earth_block = 1;
    if (next % 4 === 0) items.girder = 1;
  }
  if (floors === 3) {
    items.grade_aa_earth_block = 3;
    if (next % 4 === 0) items.girder = 2;
    if (next % 8 === 0) items.girder = 3;
  }
  return items;
}

/**
 * homes_get_expand_costs `floor`: what the next floor of a house of `floors` floors (1 or 2) and
 * `innerWalls` segments between the end caps takes: { items, work: { construction_tool: units } }.
 * A count of 0 is left out.
 */
export function floorBuildCost(floors, innerWalls) {
  const w = whole(innerWalls);
  const items = { wall_segment: w, grade_aa_earth_block: w, girder: Math.floor(w / 4) };
  let work = FLOOR_WORK[2];
  if (floors === 2) {
    items.grade_aa_earth_block *= 2;
    items.girder += Math.floor(w / 8);
    work = FLOOR_WORK[3];
  }
  for (const cls of HOUSE_COST_CLASSES) if (!items[cls]) delete items[cls];
  return { items, work: { [FLOOR_WORK_TOOL]: work } };
}

/** a - b, class by class, the positive counts. */
function less(a, b) {
  const out = {};
  for (const cls of HOUSE_COST_CLASSES) {
    const n = (a[cls] || 0) - (b[cls] || 0);
    if (n > 0) out[cls] = n;
  }
  return out;
}

function addTo(out, items) {
  for (const [cls, n] of Object.entries(items)) out[cls] = (out[cls] || 0) + n;
  return out;
}

/**
 * Segment `column`'s share (1 is the first segment between the end caps) of floor `floor`'s price
 * (2 or 3): what that floor costs on a house `column` segments wide more than on one a segment
 * narrower. The shares of a floor's segments add up to its price.
 */
export function floorColumnShare(floor, column) {
  if (floor < 2 || floor > HOME_LIMITS.MAX_FLOORS || column < 1) return {};
  return less(floorBuildCost(floor - 1, column).items, floorBuildCost(floor - 1, column - 1).items);
}

/**
 * Segment `column`'s share of a floor built for the old 100 Planks on a house `inner` segments
 * wide: the Planks split over those segments, whole, adding up to 100 (0 past them).
 */
export function plankColumnShare(column, inner) {
  const w = whole(inner);
  if (column < 1 || column > w) return 0;
  return Math.floor((LEGACY_FLOOR_PLANKS * column) / w) - Math.floor((LEGACY_FLOOR_PLANKS * (column - 1)) / w);
}

/**
 * What floor `floor` (2 or 3) gives back for segment `column`, by how it was paid for (`rec`:
 * { price, inner }, the house's width when it was built): Glitch's price, that segment's share
 * of it; the old Planks, that segment's share of them. A segment past the floor's width then came
 * later, and its own expansion paid for this floor (its record), so the floor gives nothing for it.
 */
export function floorPaidShare(floor, column, rec) {
  const inner = whole(rec?.inner);
  if (column < 1 || column > inner) return {};
  if (rec?.price === FLOOR_PRICE_GLITCH) return floorColumnShare(floor, column);
  const n = plankColumnShare(column, inner);
  return n > 0 ? { plank: n } : {};
}

/**
 * The upper floors' price records (one per upper floor, floor 2 first): each { price, inner }.
 * A floor with none was built before #766, for the old 100 Planks, on a house as wide as now
 * less the segments at its right end whose expansion records hold that floor (they came after).
 */
export function floorPrices(raw, upperCount, wallSegments, paid = null) {
  const out = [];
  const list = Array.isArray(raw) ? raw : [];
  const now = Math.max(0, whole(wallSegments) - 2);
  for (let i = 0; i < upperCount; i += 1) {
    const row = list[i];
    if (row && typeof row === 'object' && (row.price === FLOOR_PRICE_GLITCH || row.price === FLOOR_PRICE_PLANKS) && Number.isFinite(Number(row.inner))) {
      out.push({ price: row.price, inner: Math.min(HOME_LIMITS.MAX_WALL_SEGMENTS - 2, whole(row.inner)) });
      continue;
    }
    const floor = i + 2;
    let inner = now;
    while (inner > 0 && whole(paid?.[inner + 2]?.wall_segment) >= floor) inner -= 1;
    out.push({ price: FLOOR_PRICE_PLANKS, inner });
  }
  return out;
}

/**
 * Un-expanding a house of `wallSegments` (end caps included) on `floors` floors: what its last
 * segment gives back. `paid` is what its expansion took (the ground floor's record, or null): a
 * record from a house of m floors (its m Wall Segments) already holds the shares of floors 2..m.
 * `built` is the upper floors' price records (floorPrices), for the floors the record does not hold.
 */
export function unexpandItems(wallSegments, floors, paid = null, built = []) {
  const w = whole(wallSegments);
  const column = w - 2;
  const out = {};
  let paidFloors = 1;
  const row = paid && typeof paid === 'object' ? paid : null;
  if (row && HOUSE_COST_CLASSES.some((cls) => whole(row[cls]) > 0)) {
    for (const cls of HOUSE_COST_CLASSES) if (whole(row[cls]) > 0) out[cls] = whole(row[cls]);
    paidFloors = Math.max(1, Math.min(HOME_LIMITS.MAX_FLOORS, whole(row.wall_segment) || 1));
  } else if (w > HOME_LIMITS.START_WALL_SEGMENTS) {
    out.wall_segment = 1;
  }
  const n = Math.max(1, Math.min(HOME_LIMITS.MAX_FLOORS, whole(floors) || 1));
  for (let f = paidFloors + 1; f <= n; f += 1) addTo(out, floorPaidShare(f, column, built?.[f - 2] || null));
  return out;
}

/**
 * The table the site's ledger reads (tools/build-home-machines.mjs houseCosts): for each floor
 * count and width (inner segments, minimum to maximum) the wall price, for one
 * and two floors the next floor's items, and each segment's share of floors 2 and 3.
 */
export function houseCostTable() {
  const lo = HOME_LIMITS.MIN_WALL_SEGMENTS - 2;
  const hi = HOME_LIMITS.MAX_WALL_SEGMENTS - 2;
  const wall = {};
  const floor = {};
  const share = {};
  for (let f = 1; f <= HOME_LIMITS.MAX_FLOORS; f += 1) {
    wall[f] = {};
    for (let inner = lo; inner <= hi; inner += 1) wall[f][inner] = wallExpandItems(f, inner);
    if (f < HOME_LIMITS.MAX_FLOORS) {
      floor[f] = {};
      for (let inner = lo; inner <= hi; inner += 1) floor[f][inner] = floorBuildCost(f, inner).items;
    }
    if (f > 1) {
      share[f] = {};
      for (let column = 1; column <= hi; column += 1) share[f][column] = floorColumnShare(f, column);
    }
  }
  return { wall, floor, share };
}
