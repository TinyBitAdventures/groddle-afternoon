/**
 * The roof (#1008 / #1009; ours, inventions roof-hatch, roof-scene). Austin 2026-12-05: "what I was
 * envisioning was they go inside the house, go to the top floor of the house, and then above the top floor
 * they can go onto the roof, kind of like an attic hatch or something like that, a door that goes up to the
 * roof"; "the roof would be a separate scene, almost like a zone that you transport to, sort of like the
 * apartment. You would just see a lot of sky and the real top part of the building that you can walk very
 * tightly on, because the building's not an entire zone size, it's a very small map. So kind of like an
 * island point of view, but a good spot to do stargazing, and then also a good place where you can jump off
 * and then get teleported down to your house. That saves you from having to go up and down the floors."
 *
 * PURE: which homes have a roof to go up to (a flat-roofed house style, lot-houses.js LOT_HOUSE_ROOFS; a
 * flat Tower top, home-tower.js TOWER_FLAT_TOPS), where the hatch sits on the top floor, who may use it, the
 * roof scene's layout (the building's real top, its roof lines, the way back down), and where a jump off
 * comes down (outside the house or the Tower on the home street). The pictures and the trips are
 * features/roof-scene-feature.js.
 */
import { LOT_HOUSE_CHASSIS, lotHouseArt, lotHouseHasRoof } from './lot-houses.js?v=db1ede49';
import { TOWER_FLAT_TOPS, extraFloors, towerRoofLines } from './home-tower.js?v=2a1baf3c';
import { houseLines } from './home-house.js?v=236e0f1e';

export const ROOF_TSID = 'RH_HOME_ROOF';

export const ROOF_SCENE = Object.freeze({
  /** The roof scene's world: wide sky round the building, which is all of it there is (tall: a phone sees sky to its top). */
  width: 2400,
  height: 1400,
  /** The roof you stand on, this far down the world (the lowest roof line). */
  roofY: 1050,
  /** Feet this far under the roof have gone over the edge: down to the street. */
  fallBelow: 230,
  /** The street the landscape hints at, this far under the roof (only its far hills and treetops show). */
  streetBelow: 420,
  /** The hatch on the roof, this far in from the roof line's end nearer the middle (px). */
  hatchInset: 70,
});

/** The hatch: Tiny Speck's interior ladder up through a ceiling hole (Firebog art, ladder_int_*). */
export const ROOF_HATCH_ART = Object.freeze({
  ladder: Object.freeze({ sprite: 'ladder_interior_4steps', w: 144, h: 392 }),
  hole: Object.freeze({ sprite: 'ladder_int_hole_cover', w: 288, h: 140 }),
  back: Object.freeze({ sprite: 'ladder_int_hole_back', w: 261, h: 65 }),
  /** On the roof: Glitch's hole-in-the-ground door (door_asset_hole). */
  roof: Object.freeze({ sprite: 'door_asset_hole', w: 124, h: 40 }),
  /** The hatch keeps this far from a Door (room px) and from the room's ends. */
  doorGap: 170,
  endGap: 220,
});

export const ROOF_TEXT = Object.freeze({
  up: 'Go up to the roof',
  upTip: 'Out onto the roof',
  hatch: 'Roof Hatch',
  down: 'Go down',
  downTip: 'Back down into the house',
  downTower: 'Back down into the Tower',
  label: 'The Roof',
  towerLabel: 'The Tower Top',
  // The first jump off says the apartment balcony's quiet line (balcony-jump-feature landedOff).
});

/**
 * PURE: the roof a home has, or null: `house` (home-house.js { chassis, config, facingRight }) when it is a
 * lot house with a flat roof, `tower` (home-tower.js state) when built with a flat top.
 * { kind: 'house', house } | { kind: 'tower', style, extra, config, facingRight } | null.
 */
export function roofOf({ kind = 'house', house = null, tower = null } = {}) {
  if (kind === 'tower') {
    if (!tower?.built) return null;
    const top = Number(tower.config?.floor_top) || 1;
    if (!TOWER_FLAT_TOPS[tower.style]?.[top]) return null;
    return { kind: 'tower', style: tower.style, extra: extraFloors(tower), config: { ...(tower.config || {}) }, facingRight: tower.facingRight !== false };
  }
  if (house?.chassis !== LOT_HOUSE_CHASSIS || !lotHouseHasRoof(house.config?.sprite)) return null;
  return { kind: 'house', house: { chassis: LOT_HOUSE_CHASSIS, config: { sprite: house.config.sprite }, facingRight: house.facingRight === true } };
}

/**
 * PURE: the hatch's x on a floor (room px), or null: only on the top floor (`floor` === `floors` - 1; a
 * Tower's floor being built is not one), only under a flat roof (`roof`), in the room's middle, stepped
 * aside (by doorGap) from any Door (`doorsX`) and kept endGap in from the ends (`width`).
 */
export function roofHatchX({ roof = null, floor = 0, floors = 1, construction = false, width = 1050, doorsX = [] } = {}) {
  if (!roof || construction || floor !== floors - 1) return null;
  const lo = ROOF_HATCH_ART.endGap;
  const hi = width - ROOF_HATCH_ART.endGap;
  if (hi < lo) return null;
  const mid = Math.round(width / 2);
  const clear = (x) => (doorsX || []).every((d) => Math.abs(x - d) >= ROOF_HATCH_ART.doorGap);
  for (let step = 0; step <= width; step += 40) {
    for (const x of step ? [mid + step, mid - step] : [mid]) {
      if (x >= lo && x <= hi && clear(x)) return x;
    }
  }
  return null;
}

/**
 * PURE: who may go up: someone inside the house (`inside`) whose home it is (`own`). Austin wants anyone the
 * house lets in to go up too; a visit lives in the visited home's own scenes (neighbours-mp-feature, a pass
 * the realtime server checks per room), so a visitor's way up and back down is owed (roof-hatch, its row).
 */
export function mayUseRoofHatch({ inside = false, own = false } = {}) {
  return inside === true && own === true;
}

/** The roof's lines with the building's foot at (x, y). */
function roofLinesAt(roof, x, y) {
  if (roof.kind === 'tower') return towerRoofLines(roof.style, roof.extra, roof.config, roof.facingRight, x, y, { prefix: 'roof-scene-' });
  return houseLines(roof.house, x, y, { prefix: 'roof-scene-' }).filter((l) => l.roof === true);
}

/**
 * PURE: the roof scene for `roof` (roofOf): { width, height, groundY, foot: { x, y } (the building's foot,
 * under the world: only its top shows), lines (its roof lines, `roof: true`, standable), spawn (on the
 * hatch), hatch: { x, y } (on the lowest roof, toward the middle), fallY (past it, over the edge) }.
 */
export function roofSceneLayout(roof) {
  if (!roof) return null;
  const S = ROOF_SCENE;
  const cx = Math.round(S.width / 2);
  const at0 = roofLinesAt(roof, cx, 0);
  if (!at0.length) return null;
  const low = at0.reduce((a, b) => (b.y1 > a.y1 ? b : a));
  const footY = S.roofY - low.y1;
  const lines = roofLinesAt(roof, cx, footY);
  const lowNow = lines.reduce((a, b) => (b.y1 > a.y1 ? b : a));
  // The hatch on the lowest roof, toward the house's middle from its nearer end.
  const lo = Math.min(lowNow.x1, lowNow.x2);
  const hi = Math.max(lowNow.x1, lowNow.x2);
  const hx = Math.round(Math.abs(lo - cx) < Math.abs(hi - cx) ? lo + S.hatchInset : hi - S.hatchInset);
  const hatch = { x: Math.max(lo + 30, Math.min(hi - 30, hx)), y: S.roofY };
  return {
    width: S.width,
    height: S.height,
    // Under the world: nothing to stand on below the roof (a fall goes on until fallY).
    groundY: S.height + 600,
    foot: { x: cx, y: footY },
    lines,
    spawn: { x: hatch.x, y: S.roofY },
    hatch,
    fallY: S.roofY + S.fallBelow,
  };
}

/** PURE: over the edge: the feet `p` have fallen past the layout's fallY. */
export function fellOffRoof(layout, p) {
  return Boolean(layout && p && Number(p.y) > layout.fallY);
}

/**
 * PURE: where a jump off comes down: the home street (`tsid`, js/homes.js HOME_STREET_TSID), beside the
 * building on the side the feet went over (`side` -1 left, 1 right), clear of its own roof lines: `house` or
 * `tower` ({ x, l, r }: its foot and edges, world px; homes-feature roofHomeSpots) and `gap` px past its
 * edge, `drop` px over the walk line so the fall finishes there. A Tower's roof with no Tower on the street
 * comes down by the house.
 */
export function roofLanding(kind, { house = null, tower = null, groundY = 870, side = 1, drop = 420, gap = 90, tsid = 'RH_HOME_EXT' } = {}) {
  const b = (kind === 'tower' && tower) || house || { x: 0, l: 0, r: 0 };
  const x = side < 0 ? b.l - gap : b.r + gap;
  return { tsid, x: Math.round(x), y: Math.round(groundY - drop) };
}
