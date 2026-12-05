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
