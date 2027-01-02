/**
 * The Quarter blocks' own houses (pure data and rules: no Pixi, no DOM). Each block lays one of Tiny
 * Speck's POL house decos on every lot (CC0): the meadow houses (pol_ext_meadow, the archived lot
 * streets' and Mien Evoke Quarter's), the Alakol houses (pol_ext_alakol, Isalan Interval Quarter's) and the
 * snow houses of a block that waits (kukubee_misc, js/winter-block.js).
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

/**
 * The four houses of the block on the snow (js/winter-block.js; Austin 2026-12-30: "buy ice houses using tiny spec
 * artworks not new ones", "just the 4 or so winter house styles"), as Tiny Speck drew them (kukubee_misc, CC0):
 * k03_igloo_01 and k03_logcabin_01 at the size they were drawn, and k03_snowcastle_01, a castle of snow hung with icicles,
 * drawn 835 x 626, brought down to the widest a lot's house stands (LOT_HOUSE_MAX_W); k03_gingerbreadhouse_01, drawn
 * 590 x 639, brought down to stand beside them. They stood on Wintry Place and Winter Wingding as scenery. Nothing is
 * redrawn. They are that block's alone (isBlockOnlyHouse).
 */
export const SNOW_HOUSES = Object.freeze({ k03_igloo_01: [401, 441], k03_snowcastle_01: [560, 419], k03_logcabin_01: [461, 416], k03_gingerbreadhouse_01: [415, 449] });

/**
 * The four by the short word a home there keeps for the one its owner picked (Austin 2026-12-30: "limit these styles to just the
 * 4 or so winter house styles"), as the site stores it (src/Quarter.php SNOW_HOUSES): { sprite, name }.
 */
export const SNOW_HOUSE_PICKS = Object.freeze({
  igloo: Object.freeze({ sprite: 'k03_igloo_01', name: 'Igloo' }),
  castle: Object.freeze({ sprite: 'k03_snowcastle_01', name: 'Snow Castle' }),
  cabin: Object.freeze({ sprite: 'k03_logcabin_01', name: 'Log Cabin' }),
  ginger: Object.freeze({ sprite: 'k03_gingerbreadhouse_01', name: 'Gingerbread House' }),
});

/** The word for a house deco of the four, or ''. */
export const snowHouseId = (sprite) => Object.keys(SNOW_HOUSE_PICKS).find((id) => SNOW_HOUSE_PICKS[id].sprite === sprite) || '';

/** The house deco a word stands for, or '' for no such word. */
export const snowHouseSprite = (id) => (Object.hasOwn(SNOW_HOUSE_PICKS, String(id)) ? SNOW_HOUSE_PICKS[id].sprite : '');

/** Every house deco a block may lay, at its size. */
export const QUARTER_HOUSES = Object.freeze({ ...MEADOW_HOUSES, ...ALAKOL_HOUSES, ...SNOW_HOUSES });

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
  // The igloo's tunnel mouth; the castle's doorway, up its apron of snow; the cabin's and the gingerbread house's front doors.
  k03_igloo_01: [0.145, 0.33], k03_snowcastle_01: [0.435, 0.44], k03_logcabin_01: [0.325, 0.48], k03_gingerbreadhouse_01: [0.325, 0.41],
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

/**
 * True for a house only the block that lays it may have: its lot's owner picks it as any owner picks their lot's
 * house (quarter.js lotHouseOf), and nothing else hands it out (homes.js normalizeLotHouse refuses the Testers' Lab
 * one, home-house.js labQuarterHouseChoices has none, and the site's Neighbours::labLotHouse knows no such name).
 */
export function isBlockOnlyHouse(sprite) {
  return typeof sprite === 'string' && Object.prototype.hasOwnProperty.call(SNOW_HOUSES, sprite);
}

/** The name a lot's house goes by (ours: the style the decos come in, as Glitch named its house styles). */
export function lotHouseName(sprite) {
  if (Object.prototype.hasOwnProperty.call(ALAKOL_HOUSES, sprite)) return 'Alakol House';
  if (isBlockOnlyHouse(sprite)) return SNOW_HOUSE_PICKS[snowHouseId(sprite)].name;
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
  return { sprite, url: `${LOT_HOUSE_DIR}${sprite}.png`, img: `${LOT_HOUSE_DIR}${sprite}.webp`, w, h, artW: w0, artH: h0, door: { x: Math.round((dx - 0.5) * w), top: -Math.round(dt * h) } };
}

/**
 * #1008 / #1009 (ours, inventions: flat-roof-lines): the flat roofs a player can
 * stand on, read off each house's own art. Austin 2026-12-05: "Similar to the apartments, I like the idea of
 * being able to jump off of houses/towers roofs. Maybe we extend houses/towers to be able to go up on the
 * roof but only if it's a flat design, like the new house styles recently added. Most houses do not have a
 * flat roof and shouldn't have an option to go up top." Glitch's POL houses stood no lines at all.
 *
 * Classed from the art (the 2x decos, measured column by column for the silhouette's top and down each
 * column for the roof's front edge): the five Alakol houses are flat (white modern boxes, a parapet round a
 * sunken roof; Alakol 1 has a canopy slab over its roof terrace, Alakol 4 a capped upper storey on a
 * terrace) and so are the five small meadow houses (a flat wooden slab, thatch mat, snow slab, laid logs
 * and a plank lid over each box); the ten large and medium meadow houses have pitched gables and stood
 * none until I367 (LOT_HOUSE_PITCHED_ROOFS). Each line is [x1, x2, y]: shares of the deco's width from its left and of its height from its top,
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
  // The five small ones' tops are seen from above too: the feet stand halfway across (Austin 2026-12-31: on the back edge you float).
  // Back edge 0.18, front edge 0.27, the chimney's foot at its left end.
  door_asset_house_small_01: Object.freeze([Object.freeze([0.14, 0.95, 0.237])]),
  // The thatch mat, its back edge 0.01, its front 0.2.
  door_asset_house_small_02: Object.freeze([Object.freeze([0.14, 0.97, 0.1])]),
  // The snow slab, its back edge 0.01, its front 0.15.
  door_asset_house_small_03: Object.freeze([Object.freeze([0.18, 0.97, 0.085])]),
  // The laid logs, from the back one's top (0) to the front one's (0.09).
  door_asset_house_small_04: Object.freeze([Object.freeze([0.14, 0.95, 0.075])]),
  // The plank lid, its back edge 0.01, its front 0.16.
  door_asset_house_small_05: Object.freeze([Object.freeze([0.23, 0.95, 0.085])]),
  // The ice castle's battlements, where the gaps between the teeth end: the keep's, and the near tower's a little lower.
  // After them the way up for any Triple Jump (Austin 2027-01-01: "don't think I can jump on top of all of the homes"): the near
  // tower's snowy window sill, and the far tower's battlements.
  k03_snowcastle_01: Object.freeze([Object.freeze([0.29, 0.72, 0.07]), Object.freeze([0.725, 0.915, 0.11]), Object.freeze([0.732, 0.792, 0.392]), Object.freeze([0.188, 0.285, 0.19])]),
});

/** Deep-freezes a table of number rows. */
function deepFreeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

/**
 * I367 (ours, inventions pitched-roof-lines; Austin 2026-12-10: "Allow jumping on Quarter house roofs"): the
 * ten large and medium meadow houses' pitched roofs, which #1008 left without lines (four players asked to stand on
 * a Quarter house as on a home street's Frog House). Each roof follows its art: from the left eave's tip up the
 * front gable to the peak, along the ridge running back, and down the back slope to the right eave, behind the
 * chimney where one stands on it. Read off the 2x art's alpha by tools/lot-house-roofs/measure.py (its --check
 * keeps this table in step): each row is the roof's polyline, [x, y] points as shares of the deco's width from its
 * left and of its height from its top, where the feet stand (a few px into the shingles), no segment steeper than
 * 1.5 up for 1 across (street-model.js STEEP_SIDE_RISE 2 would make it a wall). As the flat roofs, one-way floors a
 * jump lands on from below, walked off either eave to the street; turned with the house.
 */
export const LOT_HOUSE_PITCHED_ROOFS = deepFreeze({
  door_asset_house_large_01: [[0.116, 0.434], [0.228, 0.28], [0.495, 0.013], [0.689, 0.042], [0.813, 0.133], [0.935, 0.292], [0.999, 0.343]],
  door_asset_house_large_02: [[0.116, 0.437], [0.463, 0.012], [0.62, 0.016], [0.971, 0.403]],
  door_asset_house_large_03: [[0.085, 0.41], [0.234, 0.208], [0.391, 0.066], [0.508, 0.012], [0.66, 0.038], [0.963, 0.343], [0.999, 0.404]],
  door_asset_house_large_04: [[0.113, 0.413], [0.296, 0.169], [0.502, 0.012], [0.66, 0.012], [0.98, 0.367]],
  door_asset_house_large_05: [[0.093, 0.437], [0.295, 0.179], [0.465, 0.012], [0.643, 0.015], [0.764, 0.123], [0.969, 0.361]],
  door_asset_house_medium_01: [[0.067, 0.43], [0.268, 0.183], [0.44, 0.02], [0.623, 0.034], [0.933, 0.353]],
  door_asset_house_medium_02: [[0.128, 0.371], [0.453, 0.032], [0.487, 0.045], [0.542, 0.021], [0.616, 0.048], [0.957, 0.36]],
  door_asset_house_medium_03: [[0.116, 0.387], [0.326, 0.143], [0.486, 0.029], [0.573, 0.019], [0.662, 0.017], [0.967, 0.329]],
  door_asset_house_medium_04: [[0.108, 0.423], [0.204, 0.282], [0.399, 0.092], [0.518, 0.032], [0.646, 0.039], [0.956, 0.302], [0.983, 0.353]],
  door_asset_house_medium_05: [[0.123, 0.391], [0.228, 0.251], [0.479, 0.014], [0.66, 0.024], [0.984, 0.319]],
  // The igloo's dome, off its alpha by hand (measure.py reads gables), as far down each side as it is not a wall.
  k03_igloo_01: [[0.155, 0.187], [0.2, 0.132], [0.25, 0.093], [0.35, 0.043], [0.45, 0.018], [0.6, 0.01], [0.75, 0.023], [0.85, 0.064], [0.9, 0.095], [0.94, 0.146]],
  // The log cabin's snowy roof, off its art: up the gable, along the ridge behind the chimney and over its far edge.
  k03_logcabin_01: [[0.06, 0.42], [0.1, 0.354], [0.15, 0.273], [0.2, 0.202], [0.24, 0.181], [0.76, 0.178], [0.83, 0.26]],
  // The gingerbread house's: up its left eave, along the ridge and down the iced side of the roof.
  k03_gingerbreadhouse_01: [[0.001, 0.42], [0.271, 0.045], [0.3405, 0.03], [0.6205, 0.012], [0.721, 0.03], [0.9845, 0.385]],
});

/**
 * A second roof, lower down, of a house with a pitched one: the top of the igloo's tunnel, the step up to its dome
 * (Austin 2027-01-01). Points as LOT_HOUSE_PITCHED_ROOFS, its lines numbered on from that roof's.
 */
export const LOT_HOUSE_LOW_ROOFS = deepFreeze({
  k03_igloo_01: [[0.03, 0.66], [0.19, 0.588], [0.29, 0.58], [0.37, 0.61]],
  // #2352: the Gingerbread House's visible front frosting cornice and iced right eave over the window,
  // so jumping up from between the door and right window lands on the eave instead of falling through.
  k03_gingerbreadhouse_01: [[0.08, 0.385], [0.55, 0.385], [0.64, 0.46], [0.9845, 0.385]],
});

/**
 * The two roofs in the snow you can slide down (I1391; ours, inventions roof-slide; js/roof-slide.js): the
 * gingerbread house's iced one and the log cabin's under its snow. The igloo's dome and the castle's battlements are for standing on.
 */
export const SLIDE_ROOFS = Object.freeze(['k03_gingerbreadhouse_01', 'k03_logcabin_01']);

/** A roof laid in its street's own file (the winter model houses): `<this><house>_<n>`, the house a SNOW_HOUSE_PICKS word. */
export const LAID_ROOF_PREFIX = 'plat_snowroof_';

/** PURE: what lotHouseRoofLines would mark such a line with, by its id; null for any other line. */
export function laidRoofMarks(id) {
  const [, word, over] = (String(id || '').startsWith(LAID_ROOF_PREFIX) && /^([a-z]+?)(_over)?_\d+$/.exec(String(id).slice(LAID_ROOF_PREFIX.length))) || [];
  const pick = Object.prototype.hasOwnProperty.call(SNOW_HOUSE_PICKS, word) ? SNOW_HOUSE_PICKS[word] : null;
  // Over a home's own rooms (`_over`, js/snow-homes.js) it is a real ceiling: no bed is sat on through it.
  return pick && { roof: true, ...(over ? {} : { reachOpen: true }), ...(SLIDE_ROOFS.includes(pick.sprite) ? { slide: true } : {}) };
}

/**
 * True for a lot house whose art has a flat roof (LOT_HOUSE_ROOFS): the roof a hatch climbs out onto
 * (roof-hatch.js). A pitched roof (LOT_HOUSE_PITCHED_ROOFS) has lines too, but no hatch.
 */
export function lotHouseHasRoof(sprite) {
  return Object.prototype.hasOwnProperty.call(LOT_HOUSE_ROOFS, sprite);
}

/** True for a lot house a player can stand on top of: a flat roof or a pitched one (I367). */
export function lotHouseHasRoofLines(sprite) {
  return lotHouseHasRoof(sprite) || Object.prototype.hasOwnProperty.call(LOT_HOUSE_PITCHED_ROOFS, sprite);
}

/**
 * PURE: a lot house's roof lines, drawn `w` x `h` with its foot (bottom middle) at (x, y), mirrored about its
 * middle when `mirrored`: [{ id, x1, y1, x2, y2, pc_perm: -1, item_perm: 0, reachOpen: true, roof: true }]
 * (js/rooftop.js reads `roof`), x1 <= x2, `prefix` + index for ids. A flat roof (LOT_HOUSE_ROOFS) is a line per
 * tier; a pitched one (I367, LOT_HOUSE_PITCHED_ROOFS) a line per segment, joined end to end, left to right. As
 * the apartment balcony's ledge (#854, apartment.js apartmentLedgeLines) they are floors a jump lands on from
 * below, and walking off an end is a fall to the street; players only (a stack let go up there drops to the
 * street, never left out of reach), and like the house's other lines (#805) they never stand between a player
 * and what they reach for. [] for a sprite with neither.
 */
export function lotHouseRoofLines(sprite, w, h, { x = 0, y = 0, mirrored = false, prefix = 'lot-roof-' } = {}) {
  const flat = LOT_HOUSE_ROOFS[sprite];
  const pitched = LOT_HOUSE_PITCHED_ROOFS[sprite];
  const W = Number(w) || 0;
  const H = Number(h) || 0;
  if ((!flat && !pitched) || W <= 0 || H <= 0) return [];
  const fx = Number(x) || 0;
  const fy = Number(y) || 0;
  const px = (s) => Math.round(fx + ((mirrored ? 1 - s : s) - 0.5) * W);
  const py = (t) => Math.round(fy - (1 - t) * H);
  const slide = SLIDE_ROOFS.includes(sprite) ? { slide: true } : {};
  const line = (i, x1, y1, x2, y2) => ({ id: `${prefix}${i}`, x1, y1, x2, y2, pc_perm: -1, item_perm: 0, reachOpen: true, roof: true, ...slide });
  if (flat) {
    return flat.map(([a, b, top], i) => {
      const xs = [px(a), px(b)].sort((m, n) => m - n);
      return line(i, xs[0], py(top), xs[1], py(top));
    });
  }
  // Turned, the polyline runs right to left: read it backwards so each segment still runs left to right.
  const out = [];
  for (const roof of [pitched, LOT_HOUSE_LOW_ROOFS[sprite] || []]) {
    const pts = roof.map(([s, t]) => [px(s), py(t)]);
    if (mirrored) pts.reverse();
    for (let i = 1; i < pts.length; i += 1) out.push(line(out.length, ...pts[i - 1], ...pts[i]));
  }
  return out;
}
