/**
 * Your apartment's walls, floor and ceiling (Austin 2026-12-01, player request #854: "Will we be
 * able to remodel (fully decorate) them?"; inventions: apartment-room-styles, ours). Pure: no Pixi,
 * no DOM. homes-feature apartmentBackground draws what apartmentRoom lists; home-decor.js keeps the
 * choice with the apartment's decor (`place: 'apartment'`), never the house's.
 *
 * What Glitch had: no Decorate in an apartment at all (location.js 2699-2707 turns it on for
 * new-style homes only), and the Apt Suite template's room (bldg_int_apt.swf, the one CC0 deco
 * apartment_room) is a single picture: plaster walls in a timber frame, a stone-flag floor, a
 * plaster ceiling, the balcony beside it.
 *
 * The remake's own:
 * - The room is rebuilt from segments the way a house room is (home-wallpaper.js housePieces: seven
 *   150 px segments, the two end walls, floor and ceiling tiles and their shadows), at x 600 in the
 *   apartment (js/apartment.js APARTMENT.x0), where the art's room starts.
 * - The art's room is taller than a house room (its back wall 360 px against 300, its floor 145 px
 *   against 108), so each band of a house piece is stretched onto the art's band: a house paper
 *   lines up with the art's corners, and the furniture and the walk line (laid out in house geometry,
 *   home-decor.js) stay where they were. APT_BANDS is that map, measured on the art (2x export,
 *   assets-src/decos/groddle/apartment_room.png, halved): the top frame's foot at art y 67, the back
 *   wall from 138 (its timber beam) to 498, the floor's front edge at 643; art y + 65 = world y.
 * - The default look, Apt Suite, is the art's own segments: tools/apartment-style/build.mjs cuts each
 *   segment of the art into a piece (the end walls in a house end wall's shape), so the default room
 *   is the picture it was, and one segment can be papered while the rest stay plaster.
 * - The balcony, the art's frames and the door out to the balcony stay the art's: the door (and the
 *   stone step into the room) is drawn again over the pieces (APT_DOOR).
 * - Swatches cost nothing, as in the house (home-decor.js), and every swatch the house offers is
 *   offered here; Apt Suite's three are the apartment's only.
 */

import { END_SEAM, SEG, ceilingSprite, floorSprite, houseWallField, textureHash } from './home-wallpaper.js?v=95782d61';
import { WALLPAPER_PIECES } from './home-wallpaper-art.js?v=a8b5d165';
import { GREENHOUSE_PIECES, greenhouseRows } from './greenhouse-wall.js?v=085af5c9';

/** The apartment's own swatches: the art's plaster walls, stone floor and plaster ceiling. */
export const APT_STYLE = Object.freeze({ wall: 'apt_suite', floor: 'apt_suite_floor', ceiling: 'apt_suite_ceiling' });

/** Their configs, shaped like homes-catalog.js HOME_TEXTURE_CONFIGS rows (free: no costCredits). */
export const APT_TEXTURES = Object.freeze({
  walls: Object.freeze({ apt_suite: Object.freeze({ key: 'apt_suite', name: 'Apartment Plaster', category: 'Apartment', isDefault: true }) }),
  floors: Object.freeze({ apt_suite_floor: Object.freeze({ key: 'apt_suite_floor', name: 'Apartment Flagstones', category: 'Apartment', isDefault: true }) }),
  ceilings: Object.freeze({ apt_suite_ceiling: Object.freeze({ key: 'apt_suite_ceiling', name: 'Apartment Plaster Ceiling', category: 'Apartment', isDefault: true }) }),
});

/**
 * The apartment decor's look version. A save without it is from before styles: its wall, floor and
 * ceiling were the house's starter keys the old seed wrote (never shown, the art painted the room),
 * so it reads as Apt Suite.
 */
export const APT_LOOK = 1;

const KIND_KEY = { wall: 'walls', floor: 'floors', ceiling: 'ceilings' };

/** Whether `key` is one of the apartment's own swatches of `kind`. PURE. */
export function isAptTexture(kind, key) {
  return Boolean(APT_TEXTURES[KIND_KEY[kind]]?.[key]);
}

/** Where the room starts in the apartment (js/apartment.js APARTMENT.x0) and how many segments it has. */
export const APT_ROOM = Object.freeze({ x0: 600, segments: 7, artTop: 65 });

/**
 * House room y (home-wallpaper.js housePieces, walk line 620) to apartment world y: the top frame's
 * foot, the ceiling's foot (the back wall's top), the back wall's foot, the floor's front edge.
 */
export const APT_BANDS = Object.freeze([[205, 132], [255, 203], [555, 563], [663, 708]]);
/** The frames' outer edges (the top frame's top, the floor frame's foot): an end post runs between them. */
export const APT_FRAME_BANDS = Object.freeze([[188, 97], [205, 132], [663, 708], [680, 741]]);

function lerpBands(bands, y) {
  let i = 0;
  while (i < bands.length - 2 && y > bands[i + 1][0]) i += 1;
  const [a, A] = bands[i];
  const [b, B] = bands[i + 1];
  return A + ((y - a) * (B - A)) / (b - a);
}

/** A house room y in the apartment. PURE. */
export function aptY(y) {
  return lerpBands(APT_BANDS, y);
}

/**
 * A house piece `y`..`y + h` drawn onto the apartment's bands: one strip per band it crosses, each
 * { sy0, sy1 } the part of the piece (0 top, 1 bottom) and { y, h } where it goes. Inside the frames
 * only (the art draws them), unless `frames` (an end post, which runs over them). PURE.
 */
export function aptStrips(y, h, { frames = false } = {}) {
  const bands = frames ? APT_FRAME_BANDS : APT_BANDS;
  const top = Math.max(y, bands[0][0]);
  const bottom = Math.min(y + h, bands[bands.length - 1][0]);
  if (bottom <= top) return [];
  const cuts = [top, ...bands.map(([b]) => b).filter((b) => b > top && b < bottom), bottom];
  const out = [];
  for (let i = 0; i < cuts.length - 1; i += 1) {
    const y0 = lerpBands(bands, cuts[i]);
    const y1 = lerpBands(bands, cuts[i + 1]);
    out.push({ sy0: (cuts[i] - y) / h, sy1: (cuts[i + 1] - y) / h, y: y0, h: y1 - y0 });
  }
  return out;
}

/** Where Apt Suite's pieces and swatches live (tools/apartment-style/build.mjs). */
export const APT_PIECE_DIR = 'assets/homes/apartment/';

/** A piece's file: 3x where the screen wants it (every Apt Suite piece has one; swatches are 2x). */
export function aptPieceUrl(piece, hires = false) {
  return `${APT_PIECE_DIR}${piece}@${hires && !/_swatch$/.test(piece) ? 3 : 2}x.webp`;
}

/** The swatch tile of one of the apartment's own swatches, else ''. */
export function aptSwatchUrl(kind, key) {
  return isAptTexture(kind, key) ? aptPieceUrl(`apt_suite_${kind}_swatch`) : '';
}

/**
 * Every Apt Suite piece, cut from the art (world px; art px = (x, y - artTop) x scale): the five back
 * wall segments, the two end walls (in a house end wall's shape, `mask`), the seven floor and seven
 * ceiling tiles, and the three swatches. tools/apartment-style/build.mjs reads this.
 */
export function aptPieceCrops() {
  const { x0, segments: n } = APT_ROOM;
  const wallTop = aptY(255);
  const wallFoot = aptY(555);
  const frameFoot = aptY(205);
  const floorFront = aptY(663);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const x = x0 + SEG * i;
    if (i === 0 || i === n - 1) out.push({ piece: `apt_suite_wall_${i}`, x, y: frameFoot, w: SEG, h: floorFront - frameFoot, mask: i === 0 ? 'left' : 'right' });
    else out.push({ piece: `apt_suite_wall_${i}`, x, y: wallTop, w: SEG, h: wallFoot - wallTop });
    out.push({ piece: `apt_suite_floor_${i}`, x, y: wallFoot, w: SEG, h: floorFront - wallFoot });
    out.push({ piece: `apt_suite_ceiling_${i}`, x, y: frameFoot, w: SEG, h: wallTop - frameFoot });
  }
  // The swatch tiles: 50 x 50 of plaster, stone and ceiling plaster.
  out.push({ piece: 'apt_suite_wall_swatch', x: 860, y: 300, w: 50, h: 50, swatch: true });
  out.push({ piece: 'apt_suite_floor_swatch', x: 1000, y: 610, w: 50, h: 50, swatch: true });
  out.push({ piece: 'apt_suite_ceiling_swatch', x: 1000, y: 145, w: 50, h: 50, swatch: true });
  return out;
}

/**
 * The door out to the balcony and the stone step through it, drawn again over the room's pieces
 * (the left end wall's segment covers its right half): the art's own pixels inside `poly` (world px),
 * cut from the art's `src` rectangle (art px at 1x). Measured on the art: the door's reveal ends at
 * x 684, its arch meets the wall at y 359 (art 294), the step reaches x 686 on the floor.
 */
export const APT_DOOR = Object.freeze({
  src: Object.freeze({ x: 590, y: 280, w: 110, h: 380 }),
  poly: Object.freeze([
    590, 359, 600, 359, 624, 368, 642, 375, 656, 384, 666, 395, 674, 407, 680, 421, 684, 443,
    685, 621, 672, 636, 657, 652, 641, 665, 624, 680, 610, 692, 596, 705, 590, 708,
  ]),
});

/**
 * #1350: Room-coordinate clip polygon for the left end wall (segment 0) and its shadow so a custom
 * wallpaper's lower-left diagonal baseboard never protrudes across the open doorway floor below the
 * stone door reveal (room x < 85, world y > 621).
 */
export const APT_LEFT_WALL_CLIP = Object.freeze([
  0, 132, 167, 132, 167, 708, 85, 708, 85, 621, 0, 621,
]);

function split(value) {
  const [piece, flag] = String(value || '').split(',');
  return { piece, flip: flag === 'FLIP' };
}

/**
 * The apartment's room for decor `state` (walls, floor, ceiling as home-decor.js keeps them), back to
 * front, in room px (x from the room's start, APT_ROOM.x0; y world): each piece { piece, apt, x, w,
 * flip, layer, strips } (aptStrips), the stamping targets (`walls`, `floor`, `ceiling`, as
 * home-wallpaper.js roomPieces gives them, on the apartment's bands), and `rightClosed` when the
 * right end wall is a house paper (the art's plaster then stops at the room's end). PURE.
 */
export function apartmentRoom(state) {
  const n = APT_ROOM.segments;
  const width = n * SEG;
  const walls = Array.isArray(state?.walls) && state.walls.length === n ? state.walls : Array(n).fill(state?.wall || APT_STYLE.wall);
  const floorKey = state?.floor || APT_STYLE.floor;
  const ceilKey = state?.ceiling || APT_STYLE.ceiling;
  const aptFloor = isAptTexture('floor', floorKey);
  const aptCeil = isAptTexture('ceiling', ceilKey);
  const floorHash = aptFloor ? null : textureHash('floor', floorKey);
  const ceilHash = aptCeil ? null : textureHash('ceiling', ceilKey);
  const rows = [];
  const fullStrip = (y0, y1) => [{ sy0: 0, sy1: 1, y: y0, h: y1 - y0 }];
  const aptPiece = (layer, piece, x, w, y0, y1, extra = {}) => rows.push({ layer, piece, apt: true, x, w, srcW: w, srcH: y1 - y0, flip: false, strips: fullStrip(y0, y1), ...extra });
  const housePiece = (layer, value, x, w, y, h, extra = {}) => {
    const { piece, flip } = split(value);
    if (!piece) return;
    const strips = aptStrips(y, h, { frames: Boolean(extra.frames) });
    // srcW / srcH: the piece's own size (its file's logical size), which the strips' parts are of.
    const [srcW, srcH] = WALLPAPER_PIECES[piece] || GREENHOUSE_PIECES[piece] || [w, h];
    if (strips.length) rows.push(...greenhouseRows({ layer, piece, apt: false, x, w, srcW, srcH, flip: Boolean(extra.flip ?? flip), strips, ...(extra.segment != null ? { segment: extra.segment } : {}), ...(extra.target ? { target: extra.target } : {}) }));
  };
  const wallTop = aptY(255);
  const wallFoot = aptY(555);
  const frameFoot = aptY(205);
  const floorFront = aptY(663);
  // base: floor and ceiling tiles, then their shadows (housePieces' order and sizes)
  for (let i = 0; i < n; i += 1) {
    if (aptFloor) aptPiece('base', `apt_suite_floor_${i}`, SEG * i, SEG, wallFoot, floorFront, { target: 'floor' });
    else housePiece('base', floorSprite(i, floorHash), SEG * i, SEG, 555, 108);
    if (aptCeil) aptPiece('base', `apt_suite_ceiling_${i}`, SEG * i, SEG, frameFoot, wallTop, { target: 'ceiling' });
    // #1619: a house ceiling's tiles are the ceiling too (homes-feature.js drawApartmentRoom finds the
    // greenhouse ceiling's tiles by it to draw its glass and sky behind the rafters).
    else housePiece('base', ceilingSprite(i, ceilHash), SEG * i, SEG, 192, 63, { target: 'ceiling' });
  }
  if (!aptCeil) {
    housePiece('base', 'ceiling_shadow_left', 0, 300, 205, 50);
    housePiece('base', 'ceiling_shadow_left', width - 300, 300, 205, 50, { flip: true });
  }
  if (!aptFloor) {
    housePiece('base', 'floor_shadow_left_open', 0, 300, 555, 108);
    housePiece('base', 'floor_shadow_right', width - 300, 300, 555, 108);
  }
  // wall: the papers and end walls; shadow: theirs; post: the end frame over a papered end
  let leftPapered = false;
  let rightPapered = false;
  for (let i = 0; i < n; i += 1) {
    const x = SEG * i;
    const end = i === 0 || i === n - 1;
    if (isAptTexture('wall', walls[i])) {
      if (end) aptPiece('wall', `apt_suite_wall_${i}`, x, SEG, frameFoot, floorFront, { segment: i });
      else aptPiece('wall', `apt_suite_wall_${i}`, x, SEG, wallTop, wallFoot, { segment: i });
      continue;
    }
    // A house paper next to Apt Suite plaster meets it as it would another paper (houseWallField).
    const field = houseWallField(walls, i);
    const hash = textureHash('wall', walls[i]);
    if (end) {
      const right = i === n - 1;
      if (right) rightPapered = true;
      else leftPapered = true;
      housePiece('wall', hash[field], right ? x - END_SEAM : x, SEG + END_SEAM, 205, 458, { segment: i });
      housePiece('shadow', 'wallpaper_end_shadow', right ? x + 1 : x + 17, 133, 205, 458, { flip: !right, segment: i });
      continue;
    }
    housePiece('wall', hash[field], x, SEG, 255, 300, { segment: i });
    housePiece('shadow', 'wallpaper_back_shadow_tile', x, SEG, 255, 300);
    if (i === 1) housePiece('shadow', 'wallpaper_back_shadow_left', x, SEG, 255, 300);
    if (i === n - 2) housePiece('shadow', 'wallpaper_back_shadow_right', x, SEG, 255, 300);
  }
  // The right end frame (inc_data_homes.js crosssection_endwall_groddle1) where the right end is papered.
  // #1311: no left end timber post at x=600 — the stone doorway arch already frames the left wall, and a
  // post at x=600 sat 28 px inside the outer wall and was chopped awkwardly by the door arch.
  if (rightPapered) housePiece('frame_v', 'crosssection_endwall_groddle1', width + 1 - 17, 17, 188, 492, { frames: true });
  const order = ['base', 'wall', 'shadow', 'frame_v'];
  const pieces = rows.map((row, i) => ({ row, i })).sort((a, b) => order.indexOf(a.row.layer) - order.indexOf(b.row.layer) || a.i - b.i).map(({ row }) => row);
  const wallTargets = [];
  for (let i = 0; i < n; i += 1) {
    const end = i === 0 || i === n - 1;
    wallTargets.push(end ? { segment: i, x: SEG * i, y: frameFoot, w: SEG, h: floorFront - frameFoot } : { segment: i, x: SEG * i, y: wallTop, w: SEG, h: wallFoot - wallTop });
  }
  return {
    width,
    pieces,
    walls: wallTargets,
    floor: { x: 0, y: wallFoot, w: width, h: floorFront - wallFoot },
    ceiling: { x: 0, y: frameFoot, w: width, h: wallTop - frameFoot },
    rightClosed: rightPapered,
    // QA: what the room is made of, segment by segment (canvas data homeAptStyle).
    summary: `${walls.join(',')}|${floorKey}|${ceilKey}`,
  };
}
