/**
 * The Quarter blocks' own houses (pure data and rules: no Pixi, no DOM). Each block lays one of Tiny
 * Speck's POL house decos on every lot (CC0): the meadow houses (pol_ext_meadow, the archived lot
 * streets' and Mien Evoke Quarter's) and the Alakol houses (pol_ext_alakol, Isalan Interval Quarter's).
 * js/quarter.js lays them on the blocks; js/home-house.js lets a lot holder pick their lot's house as
 * their house style, shown on their home street and their lot alike (the `lot` house: Austin 2026-12-04,
 * "They can only have it look like this style of house if they select the quarter style"; 2026-12-05).
 */

/**
 * Tiny Speck's fifteen meadow house decos (pol_ext_meadow, CC0) at the size the archived lot
 * streets draw them.
 */
export const MEADOW_HOUSES = Object.freeze({
  door_asset_house_large_01: [415, 334], door_asset_house_large_02: [415, 334], door_asset_house_large_03: [393, 343],
  door_asset_house_large_04: [415, 334], door_asset_house_large_05: [415, 334],
  door_asset_house_medium_01: [382, 293], door_asset_house_medium_02: [383, 310], door_asset_house_medium_03: [382, 293],
  door_asset_house_medium_04: [371, 301], door_asset_house_medium_05: [382, 293],
  door_asset_house_small_01: [342, 285], door_asset_house_small_02: [339, 251], door_asset_house_small_03: [341, 234],
  door_asset_house_small_04: [341, 234], door_asset_house_small_05: [341, 234],
});

/**
 * Tiny Speck's five Alakol house decos (pol_ext_alakol, CC0) at their SWF stage size (inc_data_pols_prod.js
 * pol_types 41-50 give the same asset_w x asset_h, to the pixel, for the Alakol and Kajuu houses):
 * the white modern houses of Alakol's quarters.
 */
export const ALAKOL_HOUSES = Object.freeze({
  door_asset_alakol_1: [754, 392], door_asset_alakol_2: [658, 370], door_asset_alakol_3: [660, 347],
  door_asset_alakol_4: [648, 406], door_asset_alakol_5: [674, 343],
});

/** Every house deco a block may lay, at its size. */
export const QUARTER_HOUSES = Object.freeze({ ...MEADOW_HOUSES, ...ALAKOL_HOUSES });

/**
 * Where each house's door is, measured on its art: [the door's middle, across from the left edge, and
 * its top, up from the foot], each a share of the house's width or height (lane alakolq1204, read off
 * the 2x source art against a grid). The home street keeps its plants out of the doorway and opens the
 * house from it, as it does for a chassis's door piece (home-house.js houseLot).
 */
export const LOT_HOUSE_DOORS = Object.freeze({
  door_asset_alakol_1: [0.73, 0.36], door_asset_alakol_2: [0.30, 0.40], door_asset_alakol_3: [0.645, 0.40],
  door_asset_alakol_4: [0.315, 0.38], door_asset_alakol_5: [0.70, 0.40],
  door_asset_house_large_01: [0.51, 0.48], door_asset_house_large_02: [0.47, 0.44], door_asset_house_large_03: [0.485, 0.48],
  door_asset_house_large_04: [0.46, 0.42], door_asset_house_large_05: [0.495, 0.46],
  door_asset_house_medium_01: [0.455, 0.49], door_asset_house_medium_02: [0.485, 0.48], door_asset_house_medium_03: [0.475, 0.50],
  door_asset_house_medium_04: [0.495, 0.48], door_asset_house_medium_05: [0.51, 0.50],
  door_asset_house_small_01: [0.395, 0.51], door_asset_house_small_02: [0.495, 0.54], door_asset_house_small_03: [0.50, 0.57],
  door_asset_house_small_04: [0.50, 0.57], door_asset_house_small_05: [0.49, 0.59],
});

/** The widest a lot's house stands on a home street (Glitch's widest chassis, the Shipwreck: home-house.js houseLot). */
export const LOT_HOUSE_MAX_W = 560;

/** The home street's chassis id for a lot's house (home-house.js): its config is { sprite }. */
export const LOT_HOUSE_CHASSIS = 'lot';

/** The deco file a lot's house is drawn from: the deco without its For Sale sign (door-signs.py). */
export const LOT_HOUSE_DIR = 'assets/decos/groddle/';

/** True for a house deco a block lays. */
export function isLotHouseSprite(sprite) {
  return typeof sprite === 'string' && Object.prototype.hasOwnProperty.call(QUARTER_HOUSES, sprite);
}

/** The name a lot's house goes by (ours: the style the decos come in, as Glitch named its house styles). */
export function lotHouseName(sprite) {
  if (Object.prototype.hasOwnProperty.call(ALAKOL_HOUSES, sprite)) return 'Alakol House';
  return 'Meadow House';
}

/**
 * A lot's house as the home street draws it, foot-relative: { sprite, url, img, w, h, door: { x, top } },
 * or null for a sprite no block lays. `url` is the deco's name as the street renderer asks for it
 * (js/deco-hires.js picks its 2x or 3x file); `img` its shipped 2x file, for a picture on a page.
 */
export function lotHouseArt(sprite) {
  if (!isLotHouseSprite(sprite)) return null;
  // On a home street a house stands on the 720 px house lot between the signpost and the Mailbox, as wide
  // as Glitch's widest chassis at most (the Shipwreck, 562): the Alakol houses (648-754) are drawn smaller.
  const [w0, h0] = QUARTER_HOUSES[sprite];
  const k = Math.min(1, LOT_HOUSE_MAX_W / w0);
  const w = Math.round(w0 * k);
  const h = Math.round(h0 * k);
  const [dx, dt] = LOT_HOUSE_DOORS[sprite] || [0.5, 0.45];
  return { sprite, url: `${LOT_HOUSE_DIR}${sprite}.png`, img: `${LOT_HOUSE_DIR}${sprite}.webp`, w, h, door: { x: Math.round((dx - 0.5) * w), top: -Math.round(dt * h) } };
}

/**
 * #1008 / #1009 (compostghost, Dr Flavius; ours, inventions: flat-roof-lines): the flat roofs a player can
 * stand on, read off each house's own art. Austin 2026-12-05: "Similar to the apartments, I like the idea of
 * being able to jump off of houses/towers roofs. Maybe we extend houses/towers to be able to go up on the
 * roof but only if it's a flat design, like the new house styles recently added. Most houses do not have a
 * flat roof and shouldn't have an option to go up top." Glitch's POL houses stood no lines at all.
 *
 * Classed from the art (the 2x decos, measured column by column for the silhouette's top and down each
 * column for the roof's front edge): the five Alakol houses are flat (white modern boxes, a parapet round a
 * sunken roof; Alakol 1 has a canopy slab over its roof terrace, Alakol 4 a capped upper storey on a
 * terrace) and so are the five small meadow houses (a flat wooden slab, thatch mat, snow slab, laid logs
 * and a plank lid over each box); the ten large and medium meadow houses have pitched gables and stand
 * none. Each line is [x1, x2, y]: shares of the deco's width from its left and of its height from its top,
 * where the feet stand on the roof (halfway back on a top seen from above, just under a thin lid's edge),
 * from the roof's left end to its right or to the stone pillar that rises past it. Each house holds its
 * lines with its picture, on its block and on a home street (home-house.js houseLines), mirrored with it.
 */
export const LOT_HOUSE_ROOFS = Object.freeze({
  // Roof terrace behind the parapet (front edge 0.242), and the canopy slab over it (top 0.052, face to 0.103).
  door_asset_alakol_1: Object.freeze([Object.freeze([0.04, 0.885, 0.225]), Object.freeze([0.215, 0.885, 0.065])]),
  // Back edge 0.100, front edge 0.195, its left end slanting back from x 0 to 0.2.
  door_asset_alakol_2: Object.freeze([Object.freeze([0.1, 0.865, 0.15])]),
  // Back edge 0.04, front edge 0.141.
  door_asset_alakol_3: Object.freeze([Object.freeze([0.165, 0.88, 0.09])]),
  // The terrace on the black storey (its edge 0.283), and the black cap on the white storey (0.084 to 0.116), right of the pillar.
  door_asset_alakol_4: Object.freeze([Object.freeze([0.01, 0.99, 0.272]), Object.freeze([0.18, 0.93, 0.1])]),
  // Back edge 0.029, front edge 0.134.
  door_asset_alakol_5: Object.freeze([Object.freeze([0.11, 0.875, 0.08])]),
  // The wooden lid's edge (0.177 to 0.186), the chimney's foot at its left end.
  door_asset_house_small_01: Object.freeze([Object.freeze([0.2, 0.975, 0.19])]),
  // The thatch mat (0.006 to 0.04).
  door_asset_house_small_02: Object.freeze([Object.freeze([0.25, 0.95, 0.035])]),
  // The snow slab (0.004 to 0.03).
  door_asset_house_small_03: Object.freeze([Object.freeze([0.24, 0.975, 0.035])]),
  // The laid logs (0 to 0.028).
  door_asset_house_small_04: Object.freeze([Object.freeze([0.17, 0.98, 0.025])]),
  // The plank lid (0.009 to 0.03).
  door_asset_house_small_05: Object.freeze([Object.freeze([0.33, 0.965, 0.035])]),
});

/** True for a lot house whose art has a flat roof (LOT_HOUSE_ROOFS). */
export function lotHouseHasRoof(sprite) {
  return Object.prototype.hasOwnProperty.call(LOT_HOUSE_ROOFS, sprite);
}

/**
 * PURE: a flat-roofed lot house's roof lines, drawn `w` x `h` with its foot (bottom middle) at (x, y),
 * mirrored about its middle when `mirrored`: [{ id, x1, y1, x2, y2, pc_perm: -1, item_perm: 0, reachOpen:
 * true, roof: true }] (js/rooftop.js reads `roof`), x1 <= x2, `prefix` + index for ids. As the apartment balcony's ledge (#854, apartment.js
 * apartmentLedgeLines) they are floors a jump lands on from below, and walking off an end is a fall to the
 * street; players only (a stack let go up there drops to the street, never left out of reach), and like the
 * house's other lines (#805) they never stand between a player and what they reach for. [] for a house
 * with a pitched roof.
 */
export function lotHouseRoofLines(sprite, w, h, { x = 0, y = 0, mirrored = false, prefix = 'lot-roof-' } = {}) {
  const rows = LOT_HOUSE_ROOFS[sprite];
  const W = Number(w) || 0;
  const H = Number(h) || 0;
  if (!rows || W <= 0 || H <= 0) return [];
  const fx = Number(x) || 0;
  const fy = Number(y) || 0;
  return rows.map(([a, b, top], i) => {
    const s1 = mirrored ? 1 - b : a;
    const s2 = mirrored ? 1 - a : b;
    const ly = Math.round(fy - (1 - top) * H);
    return { id: `${prefix}${i}`, x1: Math.round(fx + (s1 - 0.5) * W), y1: ly, x2: Math.round(fx + (s2 - 0.5) * W), y2: ly, pc_perm: -1, item_perm: 0, reachOpen: true, roof: true };
  });
}
