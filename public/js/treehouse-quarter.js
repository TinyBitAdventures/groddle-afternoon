/**
 * Doon Way Treehouses: the treehouse quarter, up in the trees (Austin 2026-12-05, round 2: "Looks like the
 * tree house is on the ground. Shouldn't it be up in the trees? Or maybe a quarter entrance from the public
 * street to a level with a bunch of houses in trees." and "Can we walk out of the treehouse and fall down?").
 * A solo test only, like the treehouse itself (features/treehouse-feature.js: the street is registered and
 * its signpost drawn on a solo page with a treehouse link or a test treehouse, never online). PURE.
 *
 * What Glitch had: treehouses stood on Groddle Forest's quarter streets, made at run time from templates
 * (groups/quarter.js; inc_data_pols_prod.js gf01-gf09 "GF Quarter LHang/RHang/Ground"), and Realty listed
 * them by quarter (Doon Way's among them, 2011-10-01); no quarter street's or template's file survives (two
 * players' pictures do: Pasha's Quarter's 3100 and 3300 blocks, js/treehouse-tall.js). The
 * editor's two treehouse markers (groddle1 treehouse_marker_1.swf and _2.swf, outlines only) mark a lot
 * as a hanging house with its branch going into a trunk on one side, or a house on its own roots.
 *
 * Ours (inventions: treehouse-quarter-street, treehouse-canopy-platforms): the street and its layout. Doon
 * Way's own sky, hills and forest floor (CC0, locations-xml.zip) with its tall trees left out of the
 * middleground and foreground, and at each lot one of Tiny Speck's tall pines (tree_coniferous_fg_1) whose
 * trunk runs through the hanging house's own trunk piece, the house on a porch of branch boards
 * (platform_branch_boards_01_g1) high in it, the walk line along the boards' top, and a vine
 * (ladder_vine_1) from the forest floor up to the porch's open end. Walk off a porch's end and you drop
 * to the forest floor (Glitch had no fall damage). A signpost at each end leads back to Doon Way, and Doon
 * Way's own, beside where the test door stood, leads here.
 */

import { TREEHOUSE_BLOCKS, TREEHOUSE_BOARDS_NATIVE_H as BOARDS_NATIVE_H, TREEHOUSE_PORCH_LINE, TREEHOUSE_QUARTER, TREEHOUSE_STYLES, treehouseBlockOf } from './treehouse.js?v=da61bcbe';

export { TREEHOUSE_QUARTER, TREEHOUSE_BLOCKS };
export { TREEHOUSE_QUARTERS } from './treehouse.js?v=da61bcbe';

/**
 * Where each hanging house's door and trunk stand in its own art (fractions of its asset_w x asset_h,
 * measured on the 2x renders): `doorX` the door's middle, `sill` the door's foot (the porch is laid
 * there), `trunkX` the middle of the trunk piece drawn into the art (LHang: on its right; RHang: left).
 */
export const HANG_ART = Object.freeze({
  gf01: Object.freeze({ doorX: 0.32, sill: 0.88, trunkX: 0.93 }),
  gf02: Object.freeze({ doorX: 0.35, sill: 0.66, trunkX: 0.93 }),
  gf03: Object.freeze({ doorX: 0.33, sill: 0.92, trunkX: 0.93 }),
  gf04: Object.freeze({ doorX: 0.57, sill: 0.90, trunkX: 0.06 }),
  gf05: Object.freeze({ doorX: 0.60, sill: 0.96, trunkX: 0.06 }),
  gf06: Object.freeze({ doorX: 0.52, sill: 0.90, trunkX: 0.06 }),
});

/**
 * Lane treeq: where each Ground treehouse's door stands in its art (`doorX`, the door's middle as a fraction of
 * asset_w, measured on the 1.5x renders): a ground lot's door is at the lot's x, the house's roots `GROUND_ROOTS`
 * px into the floor (as js/treehouse.js treehouseDoor stood round 1's test door, ROUND1_SPOT gf07, on Doon Way).
 */
export const GROUND_ART = Object.freeze({
  gf07: Object.freeze({ doorX: 0.43 }),
  gf08: Object.freeze({ doorX: 0.40 }),
  gf09: Object.freeze({ doorX: 0.40 }),
});
export const GROUND_ROOTS = 6;

/** The pieces (Tiny Speck's, CC0) and their drawn sizes (world px). */
export const QUARTER_ART = Object.freeze({
  pine: Object.freeze({ sprite: 'tree_coniferous_fg_1', w: 633, h: 1406, trunkX: 0.47 }),
  porch: Object.freeze({ sprite: 'platform_branch_boards_01_g1', w: 596, h: 184 }),
  vine: Object.freeze({ sprite: 'ladder_vine_1', w: 72, h: 477 }),
});

/**
 * The porch's walk line over its boards (js/treehouse.js TREEHOUSE_PORCH_LINE, shared with the treehouse's
 * back ledge): [fx, px above the deco's foot]. Its middle is the highest, where the door stands; both ends
 * fall away, the open one to a drop.
 */
export const PORCH_LINE = TREEHOUSE_PORCH_LINE;

/**
 * How far the drawn door's foot stands under the house art's sill (`HANG_ART` sill; Austin 2026-12-06: "he walks
 * too high" at the door, when feet stood on the sill): px. #1060 follow-up: the porch's boards are placed so their
 * walk line (Glitch's, over the boards' top face) meets the door there, so feet are on the boards all along the
 * porch and at the door's foot in front of it; no dip in the line.
 */
export const PORCH_DOOR_FOOT = 14;

/** Where on the porch's width the door stands (the boards' high middle). */
export const PORCH_DOOR_FX = 0.45;

/** How high the porches stand over the forest floor (the door's sill, world px). */
export const PORCH_RISE = 400;

/** The tall trees the street's middleground and foreground leave out (the lots' pines stand there instead). */
export const DROPPED_TREES = Object.freeze(['tree_coniferous_fg_1', 'tree_coniferous_fg_2', 'tree_bare_tall_1', 'tree_bare_thin_1', 'tree_coniferous_bare_1', 'pinecluster_mask_1']);

const r = Math.round;

/** The floor's y under street x (the lowest walk line there: the ground), or null. PURE. */
export function floorYAt(platforms, x) {
  let best = null;
  for (const p of platforms || []) {
    const a = Math.min(p.x1, p.x2);
    const b = Math.max(p.x1, p.x2);
    if (x < a || x > b) continue;
    const y = b === a ? (p.y1 + p.y2) / 2 : p.y1 + ((x - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1);
    if (best == null || y > best) best = y;
  }
  return best == null ? null : r(best);
}

/**
 * One lot laid out (street px): the house (bottom-centre x, y), its door, its porch deco and walk line,
 * the pine through its trunk piece and the vine up to the porch's open end (away from the trunk).
 * `floorY` the forest floor under the lot. PURE.
 */
export function lotLayout({ lot, x, style }, floorY) {
  const st = TREEHOUSE_STYLES[style];
  const art = HANG_ART[style];
  if (!st || !art || !Number.isFinite(floorY)) return null;
  const sill = floorY - PORCH_RISE;
  // The house: its door's middle at the lot's x, its sill on the porch's highest point.
  const houseX = r(x + (0.5 - art.doorX) * st.w);
  const houseY = r(sill + (1 - art.sill) * st.h);
  const trunkX = r(houseX + (art.trunkX - 0.5) * st.w);
  const trunkRight = trunkX > x;
  // The porch: its high middle (fx 0.45) under the door, running out away from the trunk; its boards set so
  // their walk line there is the door's foot (PORCH_DOOR_FOOT under the sill).
  const P = QUARTER_ART.porch;
  const atDoor = PORCH_LINE.find(([f]) => f === PORCH_DOOR_FX)[1] * (P.h / BOARDS_NATIVE_H);
  const porchX = r(x - (PORCH_DOOR_FX - 0.5) * P.w);
  const porchY = r(sill + PORCH_DOOR_FOOT + atDoor);
  const line = PORCH_LINE.map(([fx, up]) => ({ x: r(porchX + (fx - 0.5) * P.w), y: r(porchY - up * (P.h / BOARDS_NATIVE_H)) }));
  // The open end: the end away from the trunk; the vine hangs just inside it. Lane treestyle: both ends' vines
  // (`vines`, left and right), since a lot whose owner picks a style hanging the other way has its open end there.
  const vines = {
    left: { x: line[1].x, top: line[1].y - 6, bottom: floorY },
    right: { x: line[line.length - 2].x, top: line[line.length - 2].y - 6, bottom: floorY },
  };
  const side = trunkRight ? 'left' : 'right';
  const pine = QUARTER_ART.pine;
  return {
    lot,
    style,
    sprite: st.sprite,
    w: st.w,
    h: st.h,
    x: houseX,
    y: houseY,
    door: { x: r(x), y: sill + PORCH_DOOR_FOOT },
    trunkX,
    trunkSide: trunkRight ? 'right' : 'left',
    floorY,
    porch: { sprite: P.sprite, x: porchX, y: porchY, w: P.w, h: P.h, line },
    pine: { sprite: pine.sprite, x: r(trunkX + (0.5 - pine.trunkX) * pine.w), y: floorY + 8, w: pine.w, h: pine.h },
    vine: { ...vines[side], side },
    vines,
  };
}

/**
 * Lane treeq: one lot of a ground quarter (street px): the house standing on its own roots on the forest floor,
 * its door's middle at the lot's x and its foot on the floor (`floorY` there), the art's bottom GROUND_ROOTS px
 * into the floor where it is lowest under the house (a sloping floor: neither side floats). No pine, porch or
 * vine. `floorAt(x)` the floor's y at a street x. PURE.
 */
export function groundLotLayout({ lot, x, style }, floorY, floorAt = () => floorY) {
  const st = TREEHOUSE_STYLES[style];
  const art = GROUND_ART[style];
  if (!st || !art || !Number.isFinite(floorY)) return null;
  const houseX = r(x + (0.5 - art.doorX) * st.w);
  const under = [houseX - st.w * 0.35, houseX + st.w * 0.35].map((sx) => floorAt(sx)).filter(Number.isFinite);
  const low = Math.max(floorY, ...under);
  return {
    lot,
    style,
    sprite: st.sprite,
    w: st.w,
    h: st.h,
    x: houseX,
    y: r(low + GROUND_ROOTS),
    door: { x: r(x), y: floorY },
    trunkSide: null,
    floorY,
    ground: true,
  };
}

/** How far a tall block's trunk's middle stands from a house's own trunk piece, which meets the trunk's near edge. */
const TALL_TRUNK_EDGE = 26;

/** I1649: where a hanging style's house stands on a tall block (`trunkSide` the side of the house its trunk is on, `trunkX` the trunk's middle): its x, its door's x, and whether it is mirrored. PURE. */
export function tallHouseAt(style, trunkSide, trunkX) {
  const st = TREEHOUSE_STYLES[style];
  const art = HANG_ART[style];
  const flip = (art.trunkX > 0.5 ? 'right' : 'left') !== trunkSide;
  const at = (fx) => (flip ? 1 - fx : fx) - 0.5;
  const x = r(trunkX + (trunkSide === 'right' ? -TALL_TRUNK_EDGE : TALL_TRUNK_EDGE) - at(art.trunkX) * st.w);
  return { x, doorX: r(x + at(art.doorX) * st.w), flip };
}

/** Lane treestyle: the side a style's vine hangs on (its porch's open end, away from its trunk), or null. PURE. */
export function vineSideOf(style) {
  const art = HANG_ART[style];
  return art ? (art.trunkX > 0.5 ? 'left' : 'right') : null;
}

/**
 * Lane treestyle: a lot of the street (`street.treehouses.lots`, as built for its own style) drawn as `style`
 * (one of the six hanging ones; anything else, or its own, gives the lot as built): the house's place and size
 * (its door's middle on the lot's door, its sill on the porch, as lotLayout lays every lot), the trunk's side,
 * the vine (`vine`: the porch's open end on that side, from the lot's `vines`) and the pine's x (`pineX`, its
 * trunk through the house's own trunk piece). The porch and its walk line do not change: every hanging style's
 * door stands on the same boards at the same place. PURE.
 */
export function lotStyled(lot, style) {
  if (!lot) return null;
  const own = { ...lot, pineX: lot.pine?.x ?? null };
  // I1649: a house up a tall block's tree: another style hangs from the same trunk, over the same branch, mirrored
  // when its art hangs the other way.
  if (lot.tall && !lot.ground) {
    const st = TREEHOUSE_STYLES[style];
    const art = HANG_ART[style];
    if (!style || style === lot.style || !art || !st) return own;
    const at = tallHouseAt(style, lot.trunkSide, lot.trunkX);
    return { ...own, style, sprite: st.sprite, w: st.w, h: st.h, x: at.x, y: r(lot.door.y - PORCH_DOOR_FOOT + (1 - art.sill) * st.h), flip: at.flip };
  }
  // Lane treeq: a ground lot drawn as another Ground style: the same place, its door on the lot's door.
  if (lot.ground) {
    const st = TREEHOUSE_STYLES[style];
    if (!style || style === lot.style || !GROUND_ART[style] || !st || !lot.door) return own;
    return { ...own, style, sprite: st.sprite, w: st.w, h: st.h, x: r(lot.door.x + (0.5 - GROUND_ART[style].doorX) * st.w) };
  }
  if (!style || style === lot.style || !HANG_ART[style] || !lot.door || !Number.isFinite(lot.floorY)) return own;
  const lay = lotLayout({ lot: lot.lot, x: lot.door.x, style }, lot.floorY);
  if (!lay) return own;
  const v = lot.vines?.[lay.trunkSide === 'right' ? 'left' : 'right'] || lay.vine;
  return {
    ...lot,
    style,
    sprite: lay.sprite,
    x: lay.x,
    y: lay.y,
    w: lay.w,
    h: lay.h,
    trunkSide: lay.trunkSide,
    vine: { x: v.x, top: v.top },
    pineX: lay.pine.x,
  };
}

/**
 * #1107 (Dr Flavius: to stand on top of the Plank Roof treehouse, as on a flat lot house's roof; Austin 2026-12-08:
 * "Plank Roof only"; ours, inventions flat-roof-lines): Glitch had no walkable treehouse roofs. Only the Plank Roof
 * (gf02, door_asset_treehouse_02) has a flat top, its plank slab; the other styles' tops are nests, thatch, a chimney
 * and a hive, and stay scenery. Read off the art as lot-houses.js LOT_HOUSE_ROOFS are (the 2x deco, 643 x 761,
 * column by column): the slab's back edge runs from y 45 at its left end (x 29) up to y 2 (x 270) and down to y 33
 * (x 569), its front edge (where the top meets the plank's thickness) from y 50 at the left to about y 88 in the
 * middle and y 50 at the right, so halfway back is y 47 to 50 all along: the feet at y 48.7 (0.064), from the slab's
 * left end (0.045) to the trunk piece that rises past its right end (0.885). [x1, x2, y] as LOT_HOUSE_ROOFS: shares
 * of the house's width from its left and of its height from its top.
 */
export const TREEHOUSE_ROOFS = Object.freeze({
  gf02: Object.freeze([Object.freeze([0.045, 0.885, 0.064])]),
});

/** The roof lines' ids: `treehouse-roof-<lot>-<i>` (features/treehouse-feature.js swaps them on every draw). */
export const TREEHOUSE_ROOF_LINE_PREFIX = 'treehouse-roof-';

/** A style whose top a player stands on (TREEHOUSE_ROOFS)? PURE. */
export const treehouseHasRoof = (style) => Object.prototype.hasOwnProperty.call(TREEHOUSE_ROOFS, style);

/**
 * PURE (#1107): the roof lines of a lot as drawn (`lot`: lotStyled's, or a lotLayout: { lot, style, x, y (the house's
 * foot, street px), w, h }), shifted by (`dx`, `dy`) into the street's screen px: [] unless it is drawn as a style
 * with a flat top. As a flat lot house's (lot-houses.js lotHouseRoofLines): { id, x1, y1, x2, y2, pc_perm: -1,
 * item_perm: 0, reachOpen: true, roof: true }, a floor a jump lands on from below (from the porch under it: the
 * Baby Triple Jump, as a lot house's from the street), walked off at either end to the porch; players only (a stack
 * let go up there drops to the porch); never between a player and what they reach for. The line goes with the style:
 * a lot drawn as another has none.
 */
export function treehouseRoofLines(lot, { dx = 0, dy = 0, prefix = TREEHOUSE_ROOF_LINE_PREFIX } = {}) {
  const rows = lot && TREEHOUSE_ROOFS[lot.style];
  const W = Number(lot?.w) || 0;
  const H = Number(lot?.h) || 0;
  if (!rows || W <= 0 || H <= 0 || !Number.isFinite(lot.x) || !Number.isFinite(lot.y)) return [];
  const fx = lot.x + (Number(dx) || 0);
  const fy = lot.y + (Number(dy) || 0);
  return rows.map(([a0, b0, top], i) => {
    const [a, b] = lot.flip ? [1 - b0, 1 - a0] : [a0, b0];
    const ly = r(fy - (1 - top) * H);
    return { id: `${prefix}${lot.lot}-${i}`, x1: r(fx + (a - 0.5) * W), y1: ly, x2: r(fx + (b - 0.5) * W), y2: ly, pc_perm: -1, item_perm: 0, reachOpen: true, roof: true };
  });
}

/** Lane treestyle: the vine decos' ids of a lot on `side` (the side it was built with keeps round 2's ids). PURE. */
export function vineDecoIds(lot, side) {
  return lot?.vines?.[side]?.ids || [];
}

/** Every lot of a block laid out on the street's floor (`platforms`: the floor's walk lines). PURE. */
export function quarterLotLayouts(platforms, block = TREEHOUSE_BLOCKS[0], quarter = null) {
  if (quarter?.layout === 'ground') return block.lots.map((l) => groundLotLayout(l, floorYAt(platforms, l.x), (x) => floorYAt(platforms, x)));
  return block.lots.map((l) => {
    const lay = lotLayout(l, floorYAt(platforms, l.x));
    // The vine stands on the floor where it hangs, a few hundred px from the lot's middle (both ends' vines).
    if (lay) {
      for (const v of Object.values(lay.vines)) v.bottom = floorYAt(platforms, v.x) ?? lay.floorY;
      lay.vine.bottom = lay.vines[lay.vine.side].bottom;
    }
    return lay;
  });
}

/** The vine's decos, from its top down to the floor (a vine's art repeated, each its own height). PURE. */
export function vineDecos(vine, id, z, hidden = false) {
  const V = QUARTER_ART.vine;
  const out = [];
  let y = vine.bottom + 6;
  let i = 0;
  while (y > vine.top && i < 8) {
    const h = Math.min(V.h, y - vine.top + 24);
    out.push({ sprite: V.sprite, id: `${id}_${i}`, x: vine.x, y, w: V.w, h: r(h), z: z + i, r: 0, ...(hidden ? { hidden: true } : {}) });
    y -= h - 20;
    i += 1;
  }
  return out;
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const dropped = new Set(DROPPED_TREES);
const layerId = (l) => l.id || l.name;

/**
 * Lane treeq: the decos a quarter's blocks leave out of the parent's middleground and foreground: the tall trees
 * (DROPPED_TREES), and the quarter's own `dropSprites` (name prefixes: Pasha's Place's climbing trees) but those its
 * `keepDecos` names one by one (Vuos Bosca's ledges, which the kept walk lines run along). PURE.
 */
export function quarterDropped(quarter = TREEHOUSE_QUARTER) {
  const prefixes = quarter?.dropSprites || [];
  const kept = new Set((quarter?.keepDecos || []).map(([sprite, x]) => `${sprite}@${x}`));
  return (sprite, d = null) => dropped.has(sprite) || (prefixes.some((p) => String(sprite || '').startsWith(p)) && !kept.has(`${sprite}@${d?.x}`));
}

/**
 * Lane treeq: the parent's walk lines a quarter's blocks keep: all of them (Doon Way, Fairgower Lane, Tii Street),
 * or with `floorOnly` those within that many px of the forest floor under their middle (Pasha's Place keeps its
 * hill and leaves its climbing trees' branches). PURE.
 */
export function quarterFloorLines(parent, quarter = TREEHOUSE_QUARTER) {
  const all = clone(parent.platforms);
  const up = Number(quarter?.floorOnly);
  if (!(up > 0)) return all;
  const keepIds = new Set(quarter?.keepPlatforms || []);
  const keepBeforeX = Number(quarter?.keepPlatformsBeforeX);
  return all.filter((p) => {
    if (keepIds.has(p.id)) return true;
    if (Number.isFinite(keepBeforeX) && Math.max(p.x1, p.x2) <= keepBeforeX) return true;
    const mx = (p.x1 + p.x2) / 2;
    const floor = floorYAt(all, mx);
    return floor == null || floor - (p.y1 + p.y2) / 2 <= up;
  });
}

/**
 * One block's street (street JSON, as the loader takes it) from Doon Way's (`doon`, its archived JSON): its
 * sky, layers and forest floor with its tall trees left out, the lots' pines, porches, vines and walk lines
 * added, its signposts swapped for the one back to Doon Way, `treehouses` (the lots: lot, style, the house's
 * place and size, its door, its porch) for features/treehouse-feature.js, and `quarter` (style "treehouse",
 * the price, the lot numbers), the block as the realtime server (tools/build-realtime-quarters.mjs) and the
 * site (src/Quarter.php lotsOf, kindOf, priceOf) read every quarter block. PURE.
 */
export function treehouseQuarterStreet(doon, block = TREEHOUSE_BLOCKS[0], quarter = TREEHOUSE_QUARTER) {
  // Lane treeq: the layout is the quarter's setting: 'hanging' (porches up the pines) or 'ground' (houses on the floor).
  const ground = quarter.layout === 'ground';
  if (!ground && (quarter.layout || 'hanging') !== 'hanging') throw new Error(`${quarter.label}: no ${quarter.layout} layout`);
  const floorLines = quarterFloorLines(doon, quarter);
  const lots = quarterLotLayouts(floorLines, block, quarter);
  if (lots.some((l) => !l)) throw new Error('a treehouse lot has no forest floor under it');
  // A ground quarter keeps the parent's tall trees but those standing where a house does (its art's width, and a margin).
  const dropAll = quarterDropped(quarter);
  const drop = ground
    ? (sprite, d) => dropAll(sprite) && lots.some((l) => Math.abs(Number(d?.x) - l.x) < l.w / 2 + 160)
    : dropAll;
  const layers = clone(doon.layers).map((l) => {
    const keep = layerId(l) === 'middleground' || layerId(l) === 'foreground'
      ? l.decos.filter((d) => !drop(d.sprite, d))
      : l.decos;
    return { ...l, decos: keep };
  });
  const mg = layers.find((l) => layerId(l) === 'middleground');
  let z = Math.max(0, ...mg.decos.map((d) => Number(d.z) || 0)) + 1;
  const platforms = [...floorLines];
  // The parent's own ladders stay where they reach a kept walk line (Pasha's Place's one climbs its trees: left out).
  const ladders = quarter.floorOnly ? [] : clone(doon.ladders || []);
  for (const l of ground ? [] : lots) {
    // Behind the house: its pine; in front of the house's lower bulb: the porch boards; the vine over them.
    mg.decos.push({ sprite: l.pine.sprite, id: `treehouse_pine_${l.lot}`, x: l.pine.x, y: l.pine.y, w: l.pine.w, h: l.pine.h, z: z++, r: 0 });
    mg.decos.push({ sprite: l.porch.sprite, id: `treehouse_porch_${l.lot}`, x: l.porch.x, y: l.porch.y, w: l.porch.w, h: l.porch.h, z: z + 40, r: 0 });
    const vine = vineDecos(l.vine, `treehouse_vine_${l.lot}`, z + 41);
    mg.decos.push(...vine);
    // Lane treestyle: the other end's vine too, hidden until its owner picks a style hanging the other way.
    const other = l.vine.side === 'left' ? 'right' : 'left';
    const alt = vineDecos(l.vines[other], `treehouse_vine_${l.lot}_alt`, z + 41, true);
    mg.decos.push(...alt);
    l.vines[l.vine.side].ids = vine.map((d) => d.id);
    l.vines[other].ids = alt.map((d) => d.id);
    z += 1;
    for (let i = 1; i < l.porch.line.length; i += 1) {
      const a = l.porch.line[i - 1];
      const b = l.porch.line[i];
      platforms.push({ id: `plat_treehouse_${l.lot}_${i}`, x1: a.x, y1: a.y, x2: b.x, y2: b.y, pc_perm: -1, item_perm: -1 });
    }
    ladders.push({ id: `ladder_treehouse_${l.lot}`, x: l.vine.x, y: l.vine.bottom, w: 50, h: l.vine.bottom - l.vine.top });
  }
  const B = doon.bounds;
  const signposts = treehouseBlockSignposts(doon, block, quarter);
  return {
    source: ground
      ? `reconstruction: ${block.label} (not in tinyspeck/glitch-locations: ${quarter.hubName}'s treehouse quarters were made at run time and their templates are lost); ${quarter.parentLabel}'s sky, layers and forest floor (${quarter.parent}, tinyspeck/glitch-locations locations-xml.zip, CC0), the tall trees where a house stands left out, with Tiny Speck's Ground treehouse decos (door_asset_treehouse_07..09, pol_ext_forest, CC0) as the lots`
      : `reconstruction: ${block.label} (not in tinyspeck/glitch-locations: ${quarter.hubName}'s treehouse quarters were made at run time and their templates are lost); ${quarter.parentLabel}'s sky, layers and forest floor (${quarter.parent}, tinyspeck/glitch-locations locations-xml.zip, CC0), its tall trees left out, with Tiny Speck's pines, branch boards, vines and hanging treehouse decos (pol_ext_forest, CC0) as the lots`,
    reconstructed: true,
    tsid: block.tsid,
    label: block.label,
    hubId: quarter.hubId,
    hubName: quarter.hubName,
    swf_file: doon.swf_file,
    bounds: { ...B },
    gradient: { ...doon.gradient },
    platforms,
    ladders,
    barriers: clone(doon.barriers || []),
    layers,
    signposts,
    quarter: {
      style: 'treehouse',
      label: quarter.label,
      block: { x: block.x, y: block.y },
      parent: quarter.parent,
      price: quarter.price,
      pol: quarter.pol.uid,
      lots: lots.map((l) => ({ lot: l.lot, style: l.style, sprite: l.sprite, x: l.door.x, y: l.door.y })),
    },
    treehouses: {
      label: quarter.label,
      parent: quarter.parent,
      ...(ground ? { layout: 'ground' } : {}),
      lots: lots.map((l) => (l.ground
        ? { lot: l.lot, style: l.style, sprite: l.sprite, x: l.x, y: l.y, w: l.w, h: l.h, door: l.door, trunkSide: null, floorY: l.floorY, ground: true }
        : { lot: l.lot, style: l.style, sprite: l.sprite, x: l.x, y: l.y, w: l.w, h: l.h, door: l.door, trunkSide: l.trunkSide, floorY: l.floorY, vine: { x: l.vine.x, top: l.vine.top }, pine: { x: l.pine.x }, vines: l.vines })),
    },
    stats: {
      platformCount: platforms.length,
      layerCount: layers.length,
      decoCount: layers.reduce((k, l) => k + (l.decos?.length || 0), 0),
      signpostCount: signposts.length,
      doorCount: 0,
      ladderCount: ladders.length,
      barrierCount: (doon.barriers || []).length,
    },
    why: {
      street: quarter.hubId === '56'
        ? 'groups/quarter.js and locations/quarter.js: quarter streets were cloned from templates at run time; no Groddle Forest treehouse quarter or template survives.'
        : `groups/quarter.js and locations/quarter.js: quarter streets were cloned from templates at run time; no ${quarter.hubName} treehouse quarter or template survives.`,
      geometry: quarter.id === 'DW'
        ? `Doon Way (hub 56, Groddle Forest), the street the 2011 treehouse listings named: its sky, hills and forest floor as they are, its tall trees (${DROPPED_TREES.join(', ')}) left out of the middleground and foreground (ours).`
        : ground
          ? `${quarter.parentLabel} (hub ${quarter.hubId}, ${quarter.hubName}), one of the four streets the 2011 treehouse listings named: its sky, light, hills and forest floor as they are, its tall trees (${DROPPED_TREES.join(', ')}) left out only where a house stands (ours).`
          : `${quarter.parentLabel} (hub ${quarter.hubId}, ${quarter.hubName}), ${quarter.hubId === '56' ? 'one of the four streets the 2011 treehouse listings named' : 'a Bortola street with a quarter in Glitch'}: its sky, hills and forest floor as they are, its tall trees (${[...DROPPED_TREES, ...(quarter.dropSprites || []).map((p) => `${p}*`)].join(', ')}) left out of the middleground and foreground${quarter.floorOnly ? `, and every walk line more than ${quarter.floorOnly} px over the forest floor with them` : ''} (ours, as Doon Way's blocks).`,
      lots: ground
        ? `${lots.length} of Tiny Speck's three Ground treehouses (GF Quarter Ground 01-03, door_asset_treehouse_07..09) in turn, each standing on its own roots on the forest floor (${GROUND_ROOTS} px into it, as round 1's test door stood on Doon Way), its door at the lot; numbered x5 as the quarters are (ours; Austin 2026-12-08: "Tii Street on the ground").`
        : `${lots.length} of Tiny Speck's six hanging treehouses (GF Quarter LHang and RHang, door_asset_treehouse_01..06), each on a porch of branch boards ${PORCH_RISE} px up a tall pine whose trunk runs through the house's own trunk piece, a vine from the floor to the porch's open end; numbered x5 as the quarters are (ours).`,
      wayOut: quarter.blocks.length > 1
        ? `Its signpost at the left end leads back to ${quarter.parentLabel}, beside the signpost there that leads here, and to the block before; one at the right end leads on to the next block and back to ${quarter.parentLabel} (ours: the blocks in a row, Austin 2026-12-07, #1139).`
        : `A signpost at each end leads back to ${quarter.parentLabel}, beside the signpost there that leads here (ours, as Doon Way's blocks; the right end's Austin 2026-12-22).`,
    },
  };
}

/**
 * A block's signposts (ours; Austin 2026-12-07, the blocks in a row 1100, 1200, 1300; #1139 Austin 2026-12-10:
 * keep the row and add the missing posts so every block end has a way out): at its left end (`signX`) the way
 * back to the parent street, landing beside the parent's signpost here, and to the block before, landing beside
 * that block's right-end signpost; at its right end (`nextSignX`) the way on to the next block, where there is one
 * (landing beside its left signpost), and back to the parent street, so every block end leads out: a one-block
 * quarter's too (Austin 2026-12-22: "an exit sign or a sign to go to the next block if there is one"). Every block shares its parent's floor and bounds, so each lands on the same
 * spot of every block. PURE.
 */
export function treehouseBlockSignposts(doon, block = TREEHOUSE_BLOCKS[0], quarter = TREEHOUSE_QUARTER) {
  const floor = doon.platforms;
  const B = doon.bounds;
  // Beside a signpost: `dx` from it, on the floor's height at the signpost (as Doon Way's own arrivals here).
  const at = (signX, dx) => ({ x: signX + dx - B.l, y: arriveY(floor, signX, dx) - B.t });
  const i = quarter.blocks.findIndex((b) => b.tsid === block.tsid);
  const before = i > 0 ? quarter.blocks[i - 1] : null;
  const after = i >= 0 && i < quarter.blocks.length - 1 ? quarter.blocks[i + 1] : null;
  const arm = (b, arrive) => ({ tsid: `L${b.tsid.slice(1)}`, label: b.label, hub_id: quarter.hubId, arrive });
  const parentArm = () => ({ tsid: `L${quarter.parent.slice(1)}`, label: quarter.parentLabel, hub_id: quarter.hubId, arrive: at(quarter.parentSignX, 90) });
  const out = [{
    id: 'signpost_treehouses_exit',
    x: quarter.signX,
    y: floorYAt(floor, quarter.signX),
    w: 150,
    h: 200,
    connects: [
      parentArm(),
      ...(before ? [arm(before, at(quarter.nextSignX, -110))] : []),
    ],
  }];
  out.push({
    id: 'signpost_treehouses_next',
    x: quarter.nextSignX,
    y: floorYAt(floor, quarter.nextSignX),
    w: 150,
    h: 200,
    connects: [
      ...(after ? [arm(after, after.arrive || at(quarter.signX, 110))] : []),
      parentArm(),
    ],
  });
  return out;
}

/** I1649: a tall block's one signpost's ways: back to the parent street, and to the block before (beside its right-end signpost). PURE. */
export function tallWaysOut(doon, block, quarter) {
  const floor = doon.platforms;
  const B = doon.bounds;
  const at = (signX, dx) => ({ x: signX + dx - B.l, y: arriveY(floor, signX, dx) - B.t });
  const before = quarter.blocks[quarter.blocks.findIndex((b) => b.tsid === block.tsid) - 1];
  return [
    { tsid: `L${quarter.parent.slice(1)}`, label: quarter.parentLabel, hub_id: quarter.hubId, arrive: at(quarter.parentSignX, 90) },
    ...(before ? [{ tsid: `L${before.tsid.slice(1)}`, label: before.label, hub_id: quarter.hubId, arrive: at(quarter.nextSignX, -110) }] : []),
  ];
}

/**
 * How high to land `dx` beside the signpost at `signX`: the floor at the signpost, or the floor under the landing where
 * the ground slopes away (Vuos Bosca's: 3 px under its floor one way, 110 px over it the other; a pixel or two is a step you never see). PURE.
 */
export function arriveY(floor, signX, dx) {
  const sign = floorYAt(floor, signX);
  const land = floorYAt(floor, signX + dx);
  return land == null || (land >= sign - 2 && land <= sign + 30) ? sign : land;
}

/**
 * Doon Way's signpost to the quarter (features/treehouse-feature.js adds it to Doon Way as it loads): a QUARTER
 * board (SignpostView.as 211-238, as the Quarters' signposts: street-render addQuarterBoard) whose blocks open
 * as a menu (LocationSelectorDialog showQuarters). Every block is laid out alike, so each arrives where its
 * own signpost back stands (each block is Doon Way's floor). PURE.
 */
export function treehouseQuarterSignpost(doon, quarter = TREEHOUSE_QUARTER) {
  const y = floorYAt(doon.platforms, quarter.parentSignX);
  // Every block is Doon Way's floor and bounds (treehouseQuarterStreet), so its signpost back stands at
  // signX on that floor, and you arrive just right of it.
  const B = doon.bounds;
  const signY = arriveY(doon.platforms, quarter.signX, 110);
  return {
    id: 'signpost_treehouses',
    x: quarter.parentSignX,
    y,
    w: 150,
    h: 200,
    quarter: { style: 'normal', label: quarter.label, cols: quarter.cols, rows: quarter.rows + (quarter.tall ? 1 : 0) },
    connects: quarter.blocks.map((b) => ({ tsid: `L${b.tsid.slice(1)}`, label: b.label, hub_id: quarter.hubId, arrive: b.arrive || { x: quarter.signX + 110 - B.l, y: signY - B.t } })),
  };
}

/** A lot of the street (`street.treehouses.lots`), or null. PURE. */
export function quarterLot(street, lot) {
  return (street?.treehouses?.lots || []).find((l) => l.lot === Number(lot)) || null;
}

/** Where you stand at a lot's door (screen px): beside its middle, on the porch. PURE. */
export function lotDoorSpot(street, lot) {
  const l = quarterLot(street, lot);
  if (!l || !street.bounds) return null;
  return { spawnX: r(l.door.x + 30 - street.bounds.l), spawnY: r(l.door.y - street.bounds.t) };
}

/** The lot's label: "1135 Doon Way Treehouses". PURE. */
export function lotLabelOf(lot, quarter = TREEHOUSE_QUARTER) {
  return `${lot} ${quarter.label}`;
}

/** The block a street is (js/treehouse.js treehouseBlockOf), re-exported for the feature. */
export { treehouseBlockOf };
