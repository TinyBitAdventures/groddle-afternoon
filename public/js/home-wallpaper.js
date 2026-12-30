/**
 * House and tower rooms built from Tiny Speck's own wallpaper, floor and ceiling
 * pieces (register rows G7 / G6). Pure: no Pixi, no DOM; homes-feature draws the list.
 *
 * Sources (CC0):
 * - glitch-locations home_wallpaper.swf / home_groddle.swf / home_tower.swf, rendered by
 *   tools/home-wallpaper/build.py into assets/homes/wallpaper/<piece>@2x|@3x.webp, with the
 *   piece map of every visible config in js/home-wallpaper-art.js (inc_data_homes.js).
 * - GameServerJS locations/inc_homes.js homes_rebuild_floor (groddle frame style, one floor of
 *   a "house-right" home), homes_get_wallpaper_segment_type, homes_get_floor_sprite,
 *   homes_get_ceiling_sprite, homes_rebuild_attic / _basement, door_pos; locations/tower.js
 *   tower_build_floor, tower_build_expansion, tower_build_elevator; locations/inc_geo_textures.js
 *   geo_textures_get_room_textures (the tower's wallpaper sequence).
 *
 * Coordinates: the source places decos by left edge and bottom (homes_add_deco adds w/2 later);
 * here each piece is { piece, x (left), y (top), w, h, flip, layer }, in room pixels with the
 * floor platform at `floorY`.
 */

import { hallPieceIndex, hallPieceUrl, isHallPiece, lookPiecePrefix } from './group-hall-style.js?v=d0fdbcb9';
import { WALLPAPER_MAPS, WALLPAPER_PIECES } from './home-wallpaper-art.js?v=a8b5d165';
import { GREENHOUSE_WALL, GREENHOUSE_WALL_MAP, greenhousePieceUrl, greenhouseRows, isGreenhousePiece } from './greenhouse-wall.js?v=085af5c9';
import { ROOF_TOP, isRoofTopPiece, roofTopRows, roofTopUrl } from './house-roof-top.js?v=f4dee98d';

export const PIECE_DIR = 'assets/homes/wallpaper/';
export const FRAME_DIR = 'assets/homes/frames/';
export const SEG = 150;
export const HOUSE_FRAME_STYLES = Object.freeze(['groddle', 'andra', 'firebog']);

export const ANDRA_FRAME = Object.freeze({
  id: 'andra',
  frameHeight: 53,
  hzTop: 'crosssection_top_horizontal_150px_andra1',
  hzBtm: 'crosssection_bottom_horizontal_150px_andra1',
  hzW: 150,
  hzH: 56,
  end: 'crosssection_endwall_andra1',
  endW: 150,
  endH: 564,
  openEnd: 'crosssection_divider_end_andra1',
  openEndW: 150,
  openEndH: 281,
});

export const FIREBOG_FRAME = Object.freeze({
  id: 'firebog',
  frameHeight: 56,
  hzTop: 'crosssection_top_horizontal_500px_firebog1',
  hzBtm: 'crosssection_bottom_horizontal_500px_firebog1',
  hzW: 500,
  hzH: 56,
  end: 'crosssection_endwall_firebog1',
  endW: 152,
  endH: 570,
  openEnd: 'crosssection_divider_end_firebog1',
  openEndW: 110,
  openEndH: 284,
});

export const LAB_FRAME_PIECES = Object.freeze({
  crosssection_bottom_horizontal_150px_andra1: 'andra',
  crosssection_bottom_horizontal_500px_andra1: 'andra',
  crosssection_top_horizontal_150px_andra1: 'andra',
  crosssection_top_horizontal_500px_andra1: 'andra',
  crosssection_endwall_andra1: 'andra',
  crosssection_divider_andra1: 'andra',
  crosssection_divider_end_andra1: 'andra',
  crosssection_bottom_horizontal_500px_firebog1: 'firebog',
  crosssection_top_horizontal_500px_firebog1: 'firebog',
  crosssection_endwall_firebog1: 'firebog',
  crosssection_divider_firebog1: 'firebog',
  crosssection_divider_end_firebog1: 'firebog',
});

/**
 * #2087 (ours, inventions greenhouse-ceiling-sides; flask, 2026-12-29: "I don't love the way the ceiling meets the
 * wall here"): the Test Greenhouse Ceiling over a side wall. Glitch tiled a ceiling's main piece
 * straight across the room (inc_homes.js homes_get_ceiling_sprite never used a ceiling's left and right pieces), so
 * the greenhouse ceiling's bottom beam, where it meets the back wall, ran on past the corner while the side wall's top
 * rail climbed away from it: a wedge of beam stuck out over the side wall. Over a side wall this ceiling's tile is
 * GREENHOUSE_CEILING_SIDE, the same tile with its beam's band left open (tools/greenhouse-ceiling-side/build.py), so
 * the beam stops at the corner and the glass goes down to the side wall's rail. On a Tower floor its tiles also line
 * up with the walls (which start at TOWER_FRAME.leftOffset), as a hall's or library's ceiling does, so the last one
 * starts at the corner and the rafters stand over the wall's posts.
 */
export const GREENHOUSE_CEILING = 'test_greenhouse_ceiling';
export const GREENHOUSE_CEILING_SIDE = 'test_greenhouse_ceiling_side';
const GREENHOUSE_CEILING_SIDE_DIR = 'assets/homes/greenhouse/';

const APT_PIECE_DIR = 'assets/homes/apartment/';
const isAptPiece = (piece) => /^apt_suite_(wall|floor|ceiling)_(\d+|swatch)$/.test(String(piece || ''));
const aptPieceIndex = (i, n) => (i <= 0 ? 0 : i >= n - 1 ? 6 : 1 + ((i - 1) % 5));
const crossPlaceLook = (kind, key) => {
  const hall = lookPiecePrefix(kind, key);
  if (hall) return { prefix: hall, apt: false };
  if (key === 'apt_suite' || key === 'apt_suite_floor' || key === 'apt_suite_ceiling') {
    return { prefix: 'apt_suite', apt: true };
  }
  return null;
};
/**
 * #2002, #2003, #2005 (flask): these looks are one picture cut into segments, so a room of another length than the picture's
 * has to join two cuts that were not neighbours, and the right wall is always the picture's last cut. In a Tower's eight
 * segments that join fell through a bookcase, a wall panel and the boards. TOWER_CUTS: the cuts a Tower room shows, joined
 * where the picture matches itself (measured edge to edge). A house keeps its order: what hangs on its walls stays put.
 */
const TOWER_CUTS = Object.freeze({
  hall_room: Object.freeze([0, 1, 2, 3, 4, 5, 8, 9]),
  library_room: Object.freeze([0, 1, 2, 3, 4, 7, 8, 9]),
  // Its beams: one over the wide bookcase, where the wall's own join would show two.
  library_room_ceiling: Object.freeze([0, 1, 2, 3, 4, 5, 8, 9]),
  apt_suite: Object.freeze([0, 1, 2, 2, 3, 4, 5, 6]),
});
/** PURE: which cut of a look's picture segment `i` of `n` shows. */
export function lookCut(look, kind, i, n, { tower = false } = {}) {
  if (tower && n === 8 && i > 0 && i < n - 1) return (TOWER_CUTS[`${look.prefix}_${kind}`] || TOWER_CUTS[look.prefix])[i];
  return look.apt ? aptPieceIndex(i, n) : hallPieceIndex(i, n);
}
/**
 * Apartment Plaster's end wall is cut from a taller room (a ceiling, wall and floor of 71, 360 and 145 px against a house
 * room's 50, 300 and 108), so drawn at a house wall's height its corners missed the back wall's by 7 px at the top and at
 * the foot. This much taller and higher, they meet (what runs past the frame is behind it), and it reaches END_SEAM under
 * the wall beside it and under the frame.
 */
const APT_END = Object.freeze({ h: 480, drop: 13 });
function addLookEnd(out, look, k, x, bottom, segment) {
  const piece = `${look.prefix}_wall_${k}`;
  if (look.apt) add(out, 'wall', piece, x - END_SEAM, bottom + APT_END.drop, SEG + 2 * END_SEAM, APT_END.h, { segment });
  else add(out, 'wall', piece, x, bottom, SEG, 458, { segment });
}
/** inc_data_homes.js homes_interior_frames.groddle (every production interior uses it). */
export const GRODDLE_FRAME = Object.freeze({
  frameHeight: 17,
  hz: 'crosssection_horizontal_1500px_groddle1',
  hzW: 1500,
  end: 'crosssection_endwall_groddle1',
  endW: 17,
  endH: 492,
  atticLeft: 'attic_end_left',
  atticMid: 'attic_tile',
  atticRight: 'attic_end_right',
  atticH: 208,
  // inc_data_homes.js groddle attic_h_visible / attic_platform: the attic shows 65 px over the top
  // frame (the house's height counts that much of it), and its floor is 35 px over that frame.
  atticVisible: 65,
  atticPlatform: 35,
  basementLeft: 'crosssection_ground_end_left_groddle1',
  basementMid: 'crosssection_ground_tile_groddle1',
  basementRight: 'crosssection_ground_end_right_groddle1',
  basementH: 58,
  door: 'door_asset_entry_basic',
  doorW: 75,
  doorH: 236,
  // homes_interior_frames.groddle frame_open_*: the post over a "left-open" end (17 x 245, 230 up).
  openEnd: 'crosssection_divider_end_groddle1',
  openEndW: 17,
  openEndH: 245,
  openEndY: 230,
  // frame_div_y: the left-open end's walls start this far over the frame bottom (inc_homes.js 627-633, 1409-1415).
  divY: 231,
});
/** tower.js tower_get_geo_config. */
export const TOWER_FRAME = Object.freeze({
  frameHeight: 28,
  hz: 'crosssection_tower_horizontal_1200px',
  hzW: 1200,
  baseHz: 'crosssection_tower_base_horizontal_1177px',
  wallSegments: 6,
  leftOffset: 145,
  elevator: 'signpost_asset_elevator_tower',
  elevatorW: 180,
  elevatorH: 514,
  elevatorX: 90,
});
/** #1081: the roof line sits this far down into the attic art's flat top frame band (px). */
export const HOUSE_ROOF_INSET = 4;
// #1081: `roof`, a one-floor house's roof top (js/house-roof-top.js), over everything else.
export const LAYERS = Object.freeze(['base', 'wall', 'shadow', 'frame_h', 'frame_v', 'roof']);
const KIND_KEY = { wall: 'walls', floor: 'floors', ceiling: 'ceilings' };

export function hasPiece(piece) {
  return Boolean(WALLPAPER_PIECES[piece] || LAB_FRAME_PIECES[piece] || isAptPiece(piece) || isGreenhousePiece(piece) || piece === GREENHOUSE_CEILING_SIDE);
}

/** File for a piece: the 3x render where one ships and the screen wants it, else 2x (a roof top's: js/house-roof-top.js). */
export function pieceUrl(piece, hires = false) {
  // A Group Hall room's own pieces (js/group-hall-style.js), cut from its backdrop at 2x.
  if (isHallPiece(piece)) return hallPieceUrl(piece);
  if (isAptPiece(piece)) return `${APT_PIECE_DIR}${piece}@${hires && !/_swatch$/.test(piece) ? 3 : 2}x.webp`;
  if (isRoofTopPiece(piece)) return roofTopUrl(piece, hires);
  if (isGreenhousePiece(piece)) return greenhousePieceUrl(piece, hires);
  if (piece === GREENHOUSE_CEILING_SIDE) return `${GREENHOUSE_CEILING_SIDE_DIR}${piece}@${hires ? 3 : 2}x.webp`;
  if (LAB_FRAME_PIECES[piece]) return `${FRAME_DIR}${LAB_FRAME_PIECES[piece]}/${piece}@2x.webp`;
  const has3x = WALLPAPER_PIECES[piece]?.[2] === 1;
  return `${PIECE_DIR}${piece}@${hires && has3x ? 3 : 2}x.webp`;
}

/** geo_textures_fetch_hash: the config, or the first one when the key is unknown. */
export function textureHash(kind, key) {
  // I887: our own Greenhouse Wall (js/greenhouse-wall.js), beside Tiny Speck's.
  if (kind === 'wall' && key === GREENHOUSE_WALL) return GREENHOUSE_WALL_MAP;
  const all = WALLPAPER_MAPS[KIND_KEY[kind]] || {};
  return all[key] || Object.values(all)[0] || {};
}

export function swatchPiece(kind, key) {
  return String(textureHash(kind, key).swatch || '').split(',')[0];
}

function split(value) {
  const [piece, flag] = String(value || '').split(',');
  return { piece, flip: flag === 'FLIP' };
}

function multiSeg(hash, field, index) {
  let n = 1;
  for (let k = 2; k <= 6 && hash[`${field}_${k}`]; k += 1) n = k;
  const use = (index % n) + 1;
  return use === 1 ? field : `${field}_${use}`;
}

/** homes_get_floor_sprite: the left piece at index 0, then main / main_2.. in turn. */
export function floorSprite(index, hash) {
  if (index === 0 && hash.left) return hash.left;
  return hash[multiSeg(hash, 'main', index)];
}

/** homes_get_ceiling_sprite. */
export function ceilingSprite(index, hash) {
  return hash[multiSeg(hash, 'main', index)];
}

/**
 * homes_get_wallpaper_segment_type for one floor: segment `i` of
 * ['left', 'wall' x (n - 2), 'right'] with per-segment wallpaper `walls`.
 */
export function houseWallField(walls, i) {
  const n = walls.length;
  const type = (j) => (j === 0 ? 'left' : j === n - 1 ? 'right' : j > 0 && j < n ? 'wall' : null);
  if (type(i) !== 'wall') return type(i);
  const hash = textureHash('wall', walls[i]);
  const left = type(i - 1) === 'wall' && walls[i - 1] === walls[i];
  const right = type(i + 1) === 'wall' && walls[i + 1] === walls[i];
  let seg = 'wall';
  if (left && !right) seg = 'wall_right';
  if (!left && right) seg = 'wall_left';
  if (!left && !right) seg = 'wall_single';
  if (hash[seg] === hash.wall) seg = 'wall';
  if (seg === 'wall') seg = multiSeg(hash, 'wall', i);
  return seg;
}

/** geo_textures_get_room_textures (tower walls; the last slot is the right end). */
export function towerWallField(walls, i) {
  const n = walls.length;
  if (i === n - 1) return 'right';
  const hash = textureHash('wall', walls[i]);
  const left = i > 0 && walls[i - 1] === walls[i];
  const right = i < n - 2 && walls[i + 1] === walls[i];
  let seg = 'wall';
  if (left && !right) seg = 'wall_right';
  if (!left && right) seg = 'wall_left';
  if (!left && !right) seg = 'wall_single';
  if (hash[seg] === hash.wall) seg = 'wall';
  if (seg === 'wall') seg = multiSeg(hash, 'wall', i);
  return seg;
}

/**
 * Ticket 51: the side walls' art stops 1 px short of its inner edge (the SWF shape ends inside its
 * 150 px stage), so with nothing behind it the sky showed in a thin line where a side wall met
 * the back wall. Each end piece is drawn this much wider, its outer edge where it was, so its
 * inner edge reaches under the back wall. Wall targets (stamping) keep the source's 150 px.
 */
export const END_SEAM = 2;

function add(out, layer, piece, x, bottom, w, h, extra = {}) {
  if (!piece) return;
  // I887: a greenhouse frame has its view's rows behind it.
  out.push(...greenhouseRows({ layer, piece, x, y: bottom - h, w, h, flip: false, ...extra }));
}

/**
 * Every piece of one room, back to front.
 * @param {{ layout?: 'house'|'tower', wallSegments?: number, walls: string[], floor: string, ceiling: string }} state
 * @param {{ floorY?: number, construction?: boolean, leftOpen?: boolean, above?: object|null }} [opts]
 *   leftOpen: the ground floor of a "house-right" home (inc_homes.js homes_get_floor_config 446),
 *   whose left end opens onto the back yard.
 *   above: (a house floor) the decor of the floor over this one, or null on the top floor. #762:
 *   Glitch built one attic, over the top floor (inc_homes.js homes_rebuild_rooms 588-590); over a
 *   lower floor stood the next floor, so its floor tiles are drawn there instead.
 *   #826: on a Tower floor, the decor of the built floor over it (towerPieces).
 *   cap: (a Tower floor with no built floor over it) a plain dark ceiling over its top frame.
 *   roof: (#1081) the house style whose roof top a one-floor house wears (js/house-roof-top.js roofTopStyle), or
 *   null: the attic's plain beam frame.
 *   roofWalk: (I745) the top floor of a house with more floors, which stands that roof over its attic too.
 * @returns {{ width: number, pieces: object[], walls: object[], floor: object, ceiling: object,
 *             door: object|null, elevator: object|null, top: number, bottom: number }}
 */
export function roomPieces(state, { floorY = 620, construction = false, leftOpen = false, above = null, cap = false, roof = null, roofWalk = false } = {}) {
  return state?.layout === 'tower'
    ? towerPieces(state, floorY, construction, above, cap)
    : housePieces(state, floorY, leftOpen, above, roof, roofWalk);
}

function housePieces(state, W, leftOpen = false, above = null, roof = null, roofWalk = false) {
  const F = GRODDLE_FRAME;
  const customFrame = state?.frameStyle === 'andra' ? ANDRA_FRAME : state?.frameStyle === 'firebog' ? FIREBOG_FRAME : null;
  const walls = state.walls?.length ? state.walls : Array(state.wallSegments || 7).fill(state.wall);
  const n = walls.length;
  const width = n * SEG;
  const B = W + 43 + F.frameHeight; // the floor's bottom bound (frame bottom)
  const floorBottom = W + 43;
  const wallBottom = W - 65;
  const ceilBottom = W - 365;
  const ceilTop = ceilBottom - 63;
  const out = [];
  const floorHash = textureHash('floor', state.floor);
  const ceilHash = textureHash('ceiling', state.ceiling);
  // A Group Hall room's own look (js/group-hall-style.js): each segment its cut of the backdrop, which
  // has its own light and shade (no shadow pieces over it).
  // The Library's room (lane library408) has its own cut pieces the same way (lookPiecePrefix).
  const floorLook = crossPlaceLook('floor', state.floor);
  const ceilLook = crossPlaceLook('ceiling', state.ceiling);
  // base: floor and ceiling pieces, then their shadows
  const lookEnd = Boolean(crossPlaceLook('wall', walls[0])) && !leftOpen;
  for (let i = 0; i < n; i += 1) {
    const fk = floorLook ? lookCut(floorLook, 'floor', i, n) : 0;
    const ck = ceilLook ? lookCut(ceilLook, 'ceiling', i, n) : 0;
    // A floor's left piece leaves the corner a house wall covers; a hall's corner is nearer the end, so its floor goes on under it.
    const wholeFloor = i === 0 && lookEnd;
    add(out, 'base', floorLook ? `${floorLook.prefix}_floor_${fk}` : split(wholeFloor ? floorHash[multiSeg(floorHash, 'main', 0)] : floorSprite(i, floorHash)).piece, SEG * i, floorBottom, SEG, 108, { target: 'floor' });
    const ceilPiece = ceilLook ? `${ceilLook.prefix}_ceiling_${ck}` : split(ceilingSprite(i, ceilHash)).piece;
    // #2087: over the side walls at both ends (a hall's or library's own end wall keeps Glitch's tile).
    const side = ceilPiece === GREENHOUSE_CEILING && (i === 0 || i === n - 1) && !crossPlaceLook('wall', walls[i]);
    add(out, 'base', side ? GREENHOUSE_CEILING_SIDE : ceilPiece, SEG * i, ceilBottom, SEG, 63, { target: 'ceiling', ...(side && i === 0 ? { flip: true } : {}) });
  }
  if (!ceilLook) {
    add(out, 'base', 'ceiling_shadow_left', 0, ceilBottom, 300, 50);
    add(out, 'base', 'ceiling_shadow_left', width - 300, ceilBottom, 300, 50, { flip: true });
  }
  if (!floorLook) {
    if (lookEnd) add(out, 'base', 'floor_shadow_right', 0, floorBottom, 300, 108, { flip: true });
    else add(out, 'base', 'floor_shadow_left_open', 0, floorBottom, 300, 108);
    add(out, 'base', 'floor_shadow_right', width - 300, floorBottom, 300, 108);
  }
  // wall: wallpaper and end caps; shadow: their shadows; frame_v: the end frames
  const wallTargets = [];
  for (let i = 0; i < n; i += 1) {
    const x = SEG * i;
    const field = houseWallField(walls, i);
    const look = crossPlaceLook('wall', walls[i]);
    if (look) {
      const k = lookCut(look, 'wall', i, n);
      if (field === 'left' || field === 'right') {
        addLookEnd(out, look, k, x, floorBottom, i);
        wallTargets.push({ segment: i, x, y: floorBottom - 458, w: SEG, h: 458 });
        if (customFrame) {
          add(out, 'frame_v', customFrame.end, field === 'left' ? 0 : width - customFrame.endW, floorBottom + customFrame.frameHeight, customFrame.endW, customFrame.endH, { flip: field === 'left' });
        } else {
          add(out, 'frame_v', F.end, field === 'left' ? x : x + 151 - F.endW, B, F.endW, F.endH, { flip: field === 'left' });
        }
      } else {
        add(out, 'wall', `${look.prefix}_wall_${k}`, x, wallBottom, SEG, 300, { segment: i });
        wallTargets.push({ segment: i, x, y: wallBottom - 300, w: SEG, h: 300 });
      }
      continue;
    }
    const hash = textureHash('wall', walls[i]);
    if (leftOpen && field === 'left' && hash.left_open) {
      // homes_rebuild_floor 'left-open' (1369-1431): the wallpaper's left_open piece and the
      // divider shadow 82 px over the frame bottom, and the frame_open post over the way out.
      const open = split(hash.left_open);
      const bottom = B - 82;
      add(out, 'wall', open.piece, x, bottom, SEG + END_SEAM, 393, { flip: open.flip, segment: i });
      wallTargets.push({ segment: i, x, y: bottom - 393, w: SEG, h: 393 });
      add(out, 'shadow', 'wallpaper_divider_shadow', x + 18, bottom, 133, 393);
      if (customFrame) {
        add(out, 'frame_v', customFrame.openEnd, 0, ceilTop - customFrame.frameHeight + customFrame.openEndH, customFrame.openEndW, customFrame.openEndH);
      } else {
        add(out, 'frame_v', F.openEnd, x + 1, B - (F.frameHeight + F.openEndY), F.openEndW, F.openEndH);
      }
      continue;
    }
    const { piece, flip } = split(hash[field]);
    if (field === 'left' || field === 'right') {
      add(out, 'wall', piece, field === 'right' ? x - END_SEAM : x, floorBottom, SEG + END_SEAM, 458, { flip, segment: i });
      wallTargets.push({ segment: i, x, y: floorBottom - 458, w: SEG, h: 458 });
      if (field === 'left') {
        add(out, 'shadow', 'wallpaper_end_shadow', x + 17, floorBottom, 133, 458, { flip: true });
        if (customFrame) {
          add(out, 'frame_v', customFrame.end, 0, floorBottom + customFrame.frameHeight, customFrame.endW, customFrame.endH, { flip: true });
        } else {
          add(out, 'frame_v', F.end, x, B, F.endW, F.endH, { flip: true });
        }
      } else {
        add(out, 'shadow', 'wallpaper_end_shadow', x + 1, floorBottom, 133, 458);
        if (customFrame) {
          add(out, 'frame_v', customFrame.end, width - customFrame.endW, floorBottom + customFrame.frameHeight, customFrame.endW, customFrame.endH);
        } else {
          add(out, 'frame_v', F.end, x + 151 - F.endW, B, F.endW, F.endH);
        }
      }
      continue;
    }
    add(out, 'wall', piece, x, wallBottom, SEG, 300, { flip, segment: i });
    wallTargets.push({ segment: i, x, y: wallBottom - 300, w: SEG, h: 300 });
    add(out, 'shadow', 'wallpaper_back_shadow_tile', x, wallBottom, SEG, 300);
    if (i === 1) add(out, 'shadow', 'wallpaper_back_shadow_left', x, wallBottom, SEG, 300);
    if (i === n - 2) add(out, 'shadow', 'wallpaper_back_shadow_right', x, wallBottom, SEG, 300);
  }
  // frame_h: the cross-section under the floor and over the ceiling (one floor = the top floor)
  if (customFrame) {
    const overlap = Math.max(0, customFrame.hzH - customFrame.frameHeight);
    add(out, 'frame_h', customFrame.hzBtm, 0, floorBottom + customFrame.frameHeight, width, customFrame.hzH, { tile: customFrame.hzW });
    add(out, 'frame_h', customFrame.hzTop, 0, ceilTop + overlap, width, customFrame.hzH, { tile: customFrame.hzW });
  } else {
    add(out, 'frame_h', F.hz, 0, B, width, F.frameHeight, { tile: F.hzW });
    add(out, 'frame_h', F.hz, 0, B - 458 - F.frameHeight, width, F.frameHeight, { tile: F.hzW });
  }
  // The attic over the top frame of the top floor only (homes_rebuild_attic, called once over
  // bounds[bounds.length-1], inc_homes.js 588-590); the basement under the floor (_basement).
  // #762: over a lower floor, the floor above as the stacked house showed it (homes_get_floor_bounds:
  // the next floor's bound is one storey up, its floor tiles ending on the frame between the two):
  // its pieces from its floor up, without its attic, without the frame both floors share and its
  // basement (which would fall in this room); its end frames stand on that shared frame.
  const atticBottom = B - 458 - 2 * F.frameHeight;
  const attic = !above;
  const pitch = 458 + F.frameHeight;
  if (above) {
    const upper = housePieces({ ...above, walls: above.walls?.length ? above.walls : Array(n).fill(above.wall) }, W - pitch, false, null);
    for (const row of upper.pieces) {
      if (/^attic_/.test(row.piece)) continue;
      if (row.layer !== 'frame_v' && row.y + row.h > atticBottom) continue;
      const { segment, target, ...piece } = row;
      out.push({ ...piece, outside: true, above: true });
    }
  }
  for (let i = 0; i < n; i += 1) {
    const atticPiece = i === 0 ? F.atticLeft : i === n - 1 ? F.atticRight : F.atticMid;
    const basePiece = i === 0 ? F.basementLeft : i === n - 1 ? F.basementRight : F.basementMid;
    if (attic) add(out, 'wall', atticPiece, SEG * i, atticBottom, SEG, F.atticH, { outside: true });
    add(out, 'wall', basePiece, SEG * i, B + F.basementH, SEG, F.basementH, { outside: true });
  }
  // #1081: a one-floor house's roof top (Grok Bot's job 16, js/house-roof-top.js) along the attic's top, its lower
  // part over the attic's top rail; the roof line runs on its flat top instead of on the beam frame.
  const stands = (leftOpen || roofWalk) && attic;
  const roofTop = stands ? roofTopRows(roof, n, atticBottom - F.atticH) : null;
  for (const row of roofTop?.rows || []) out.push({ layer: 'roof', flip: false, outside: true, ...row });
  const roofY = roofTop ? roofTop.walkY : atticBottom - F.atticH + HOUSE_ROOF_INSET;
  const order = new Map(LAYERS.map((name, i) => [name, i]));
  const pieces = out.map((row, i) => ({ row, i })).sort((a, b) => order.get(a.row.layer) - order.get(b.row.layer) || a.i - b.i).map(({ row }) => row);
  return {
    width,
    pieces,
    walls: wallTargets,
    floor: { x: 0, y: floorBottom - 108, w: width, h: 108 },
    ceiling: { x: 0, y: ceilBottom - 63, w: width, h: 63 },
    // door_pos: [r - 84, b - (frame_height + 25)], drawn bottom-centre.
    door: { piece: F.door, x: width - 84, y: B - (F.frameHeight + 25), w: F.doorW, h: F.doorH },
    elevator: null,
    top: attic ? atticBottom - F.atticH : atticBottom - pitch,
    bottom: B + F.basementH,
    // Homes at night (js/home-night.js homeNightScope; Austin 2026-12-09: "I'd like the roofs to also stay light
    // as the outdoors"): the room's inside, the attic's included, from under the roof (a roof top's pieces'
    // foot; with none, the attic art's top rail, the beam a roof top's foot covers, js/house-roof-top.js
    // ROOF_TOP.rail) or from the floor above's top frame, down to the floor frame's foot (the basement under
    // it is outside).
    insideTop: !attic ? atticBottom - pitch
      : roofTop?.rows.length ? Math.max(atticBottom - F.atticH + ROOF_TOP.rail, ...roofTop.rows.map((r) => r.y + r.h))
        : atticBottom - F.atticH + ROOF_TOP.rail,
    insideBottom: B,
    // G1289: the top frame's top (the attic stands on it), where the whole-house picture starts.
    frameTop: atticBottom,
    // G1284: the floor frame's foot and one storey (the wall and a frame), for the stacked whole-house picture.
    bound: B,
    pitch: 458 + F.frameHeight,
    innerLeft: SEG - 74,
    innerRight: width - 76,
    // #762: the room's shell lines (homes-feature.js housePlatforms): the ceiling plat 413 px over the
    // walk line (inc_homes.js homes_rebuild_floor 934-939, platform_pc_perm 1) and, on the top floor,
    // the attic's floor, hard both ways, 35 px over the top frame (homes_rebuild_attic 1605-1611).
    ceilingY: W - 413,
    // The attic as far up as the house showed it (house_h counts attic_h_visible, inc_homes.js 514).
    ...(attic ? { atticFloorY: atticBottom - F.atticPlatform, atticTop: atticBottom - F.atticVisible } : {}),
    // homes_rebuild_floor left-open: the floor starts at 56 and a ramp runs down to the yard
    // (x -20 at the frame bottom); the post's foot, which the way out passes under.
    // #762: the left-open end's two walls start wallFoot up, over the way out: the frame post's at x 8
    // (postX) up to the ceiling (inc_homes.js 1409-1415), and the house's outer wall at x 0 up past the
    // attic, house_h + attic_h over the ground (627-633).
    // #1081 (ours, inventions house-roof-walk; Austin 2026-12-08: "One-floor houses first, every style"): a
    // one-floor house (the left-open floor that has the attic) stands a roof line along the attic's flat top
    // frame (`roofY`), and its outer wall stops there, so a step off the roof's left end drops into the yard.
    // With its style's roof top (`roofTop`: the style, its flat top and its closing feature's face, where the
    // walk stops) the line runs along that instead. I745: the top floor of a taller house stands the same line
    // (`roofWalk`); its left end is over the yard two rooms down (js/roof-hatch.js offUpperRoof).
    ...(leftOpen ? {
      leftOpen: true, floorStart: 56, rampX: -20, groundY: B, openTop: B - (F.frameHeight + F.openEndY),
      postX: 8,
      wallFoot: B - (F.frameHeight + F.divY + 1),
      wallTop: attic ? roofY : B + F.basementH - (458 + 2 * F.frameHeight + F.basementH + F.atticVisible + F.atticH),
    } : {}),
    ...(stands ? { roofY } : {}),
    ...(roofTop ? { roofTop: { style: roofTop.style, top: roofTop.top, end: roofTop.end } } : {}),
  };
}

function towerPieces(state, W, construction, above = null, cap = false) {
  const T = TOWER_FRAME;
  const fh = T.frameHeight;
  const width = T.leftOffset + (T.wallSegments + 1) * SEG - 17;
  const B = W + 43 + fh;
  const floorBottom = W + 43;
  const wallBottom = W - 65;
  const ceilBottom = W - 365;
  const out = [];
  const wallTargets = [];
  if (construction) {
    // tower_build_expansion: the bare tower base, open to the sky.
    add(out, 'base', 'towerbase_floor', 0, floorBottom, 1177, 108);
    add(out, 'base', 'towerbase_ceiling', 0, ceilBottom, 1177, 50);
    for (let i = 0; i <= T.wallSegments; i += 1) {
      const x = T.leftOffset + i * SEG;
      if (i === T.wallSegments) add(out, 'wall', 'towerbase_wallpaper_right', x, floorBottom, SEG, 458);
      else add(out, 'wall', i % 2 ? 'towerbase_wallpaper_wall_2' : 'towerbase_wallpaper_wall', x, wallBottom, SEG, 300);
    }
    add(out, 'frame_h', T.baseHz, 0, W + 43 - 458, 1177, fh);
  } else {
    const n = T.wallSegments + 2;
    const walls = state.walls?.length ? state.walls : Array(T.wallSegments + 1).fill(state.wall);
    const floorHash = textureHash('floor', state.floor);
    const ceilHash = textureHash('ceiling', state.ceiling);
    // #1519: mirror housePieces's crossPlaceLook handling so Apartment, Group Hall, and Library swatches
    // render their cut-piece textures on Tower floors instead of falling back to bacon_floor / 8bit.
    const floorLook = crossPlaceLook('floor', state.floor);
    const ceilLook = crossPlaceLook('ceiling', state.ceiling);
    for (let i = 0; i < n; i += 1) {
      // #508 (G1028), ours: the tower's tile 0 is the floor's main piece, not its left one. The left
      // pieces' last pixel column is part transparent (woodpanel_1_floor_left 57% at 2x), a hairline at
      // x 150 the elevator does not hide; the elevator stands over that end, so the left edge never shows.
      const fk = floorLook ? lookCut(floorLook, 'floor', i, n, { tower: true }) : 0;
      const ck = ceilLook ? lookCut(ceilLook, 'ceiling', i, n, { tower: true }) : 0;
      // Such a floor or ceiling lines up with its own walls, which start at the wall's offset, not the room's edge.
      const lookX = SEG * (i - 1) + T.leftOffset;
      const floorPiece = floorLook
        ? `${floorLook.prefix}_floor_${fk}`
        : split(i === 0 ? floorHash[multiSeg(floorHash, 'main', 0)] : floorSprite(i, floorHash)).piece;
      const ceilPiece = ceilLook
        ? `${ceilLook.prefix}_ceiling_${ck}`
        : split(ceilingSprite(i, ceilHash)).piece;
      // #2087: the greenhouse ceiling lines up with the walls too; its last tile, over the right side wall, has no beam.
      const glass = ceilPiece === GREENHOUSE_CEILING;
      const side = glass && i === n - 1 && !crossPlaceLook('wall', walls[T.wallSegments]);
      add(out, 'base', floorPiece, floorLook ? lookX : SEG * i, floorBottom, SEG, 108, { target: 'floor' });
      add(out, 'base', side ? GREENHOUSE_CEILING_SIDE : ceilPiece, ceilLook || glass ? lookX : SEG * i, ceilBottom, SEG, 63, { target: 'ceiling' });
    }
    if (!ceilLook) add(out, 'base', 'ceiling_shadow_left', width + 17 - 300, ceilBottom, 300, 50, { flip: true });
    if (!floorLook) add(out, 'base', 'floor_shadow_right', width + 17 - 300, floorBottom, 300, 108);
    for (let i = 0; i <= T.wallSegments; i += 1) {
      const x = T.leftOffset + i * SEG;
      const look = crossPlaceLook('wall', walls[i]);
      if (look) {
        const k = lookCut(look, 'wall', i + 1, n, { tower: true });
        if (i === T.wallSegments) {
          addLookEnd(out, look, k, x, floorBottom, i);
          wallTargets.push({ segment: i, x, y: floorBottom - 458, w: SEG, h: 458 });
        } else {
          add(out, 'wall', `${look.prefix}_wall_${k}`, x, wallBottom, SEG, 300, { segment: i });
          wallTargets.push({ segment: i, x, y: wallBottom - 300, w: SEG, h: 300 });
        }
        continue;
      }
      const field = towerWallField(walls, i);
      const { piece, flip } = split(textureHash('wall', walls[i])[field]);
      if (i === T.wallSegments) {
        add(out, 'wall', piece, x - END_SEAM, floorBottom, SEG + END_SEAM, 458, { flip, segment: i });
        add(out, 'shadow', 'wallpaper_end_shadow', x + 1, floorBottom, 133, 458);
        wallTargets.push({ segment: i, x, y: floorBottom - 458, w: SEG, h: 458 });
      } else {
        add(out, 'wall', piece, x, wallBottom, SEG, 300, { flip, segment: i });
        add(out, 'shadow', 'wallpaper_back_shadow_tile', x, wallBottom, SEG, 300);
        if (i === 0) add(out, 'shadow', 'wallpaper_back_shadow_left', x, wallBottom, SEG, 300);
        if (i === T.wallSegments - 1) add(out, 'shadow', 'wallpaper_back_shadow_right', x, wallBottom, SEG, 300);
        wallTargets.push({ segment: i, x, y: wallBottom - 300, w: SEG, h: 300 });
      }
    }
  }
  // The floor's own frame below, and the next floor's (or the roof's) above.
  // tower_build_expansion (tower.js 1050-1056) gives the construction floor
  // only the base frame over its open top; the frame under it is the top
  // frame of the finished floor below (tower_build_floor is_top).
  add(out, 'frame_h', T.hz, 0, B, width, fh, { tile: T.hzW });
  if (!construction) add(out, 'frame_h', T.hz, 0, B - 458 - fh, width, fh, { tile: T.hzW });
  // #826 (Austin's ruling, 2026-11-30): Glitch's Tower was one location, its floors a storey apart
  // (tower.js tower_get_bounds 537-556), so from a floor the camera saw the floor over it. Over a
  // floor with a built floor above, that floor's pieces from its boards up (without the frame both
  // share, which is this floor's top frame); over the top floor (and while a new floor is going up,
  // until it is built) a plain dark ceiling, never the sky (`cap`, drawn by homes-feature drawRoomShell).
  const pitch = 458 + fh;
  const frameTop = B - 458 - 2 * fh;
  const upper = above && !construction ? towerPieces({ ...above, layout: 'tower' }, W - pitch, false, null, false) : null;
  if (upper) {
    for (const row of upper.pieces) {
      if (row.y + row.h > frameTop) continue;
      const { segment, target, ...piece } = row;
      out.push({ ...piece, above: true });
    }
  }
  const order = new Map(LAYERS.map((name, i) => [name, i]));
  const pieces = out.map((row, i) => ({ row, i })).sort((a, b) => order.get(a.row.layer) - order.get(b.row.layer) || a.i - b.i).map(({ row }) => row);
  return {
    width,
    pieces,
    walls: wallTargets,
    floor: { x: 0, y: floorBottom - 108, w: width, h: 108 },
    ceiling: { x: 0, y: ceilBottom - 63, w: width, h: 63 },
    door: null,
    // tower_build_elevator: the signpost deco at x 90 (centre), standing on the floor's bound.
    elevator: { piece: T.elevator, x: T.elevatorX, y: B, w: T.elevatorW, h: T.elevatorH },
    top: upper ? frameTop - pitch : frameTop,
    bottom: B,
    // Homes at night (js/home-night.js homeNightScope): the room's inside, its top frame (or the floor
    // above's) down to its floor frame's foot; the dark cap over a top floor stays out.
    insideTop: upper ? frameTop - pitch : frameTop,
    insideBottom: B,
    frameTop,
    // #826: the plain dark ceiling over a top floor: from the top frame up as far as a camera reaches.
    ...(cap && !upper ? { cap: { x: 0, w: width, bottom: frameTop } } : {}),
    bound: B,
    pitch,
    innerLeft: 130,
    innerRight: width - 76,
    // #762: tower.js tower_build_floor 283-288: the ceiling plat 413 px over the walk line (the floor
    // being built, tower_build_expansion 1006-1011: 415). No attic over a Tower floor (tower.js 524).
    ceilingY: construction ? W - 415 : W - 413,
    // #508: the floor and ceiling tiles run to 1200 and the right side wall (with its shadows) to
    // 1195, past the room's 1178. Glitch's tower floor ended at the location's edge, so nothing
    // past it ever showed; here the camera looks past it onto the timber wall, where that overhang
    // drew a dark strip with a light line along the right-hand wall. The room is drawn clipped to it.
    clip: { x: 0, w: width },
  };
}

/**
 * HandOfDecorator stamping: which wall a point hits, and whether it is inside the
 * segment's centre (SwatchTarget inset 45 px on every side) - centre papers one
 * segment, anywhere else on the wall papers the whole room.
 */
export function wallTargetAt(room, x, y, inset = 45) {
  for (const t of room.walls) {
    if (x < t.x || x >= t.x + t.w || y < t.y || y >= t.y + t.h) continue;
    const center = x >= t.x + inset && x < t.x + t.w - inset && y >= t.y + inset && y < t.y + t.h - inset;
    return { segment: t.segment, center, target: t };
  }
  return null;
}

/** Floor / ceiling / wall under a point, for the stamping cursor. */
export function surfaceAt(room, x, y) {
  const inRect = (r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  if (inRect(room.floor)) return 'floor';
  if (inRect(room.ceiling)) return 'ceiling';
  return wallTargetAt(room, x, y) ? 'wall' : null;
}

/**
 * I1282 (ours; Glitch had only the middle and edge rule): Decorate's Paint choice in the Walls tab. With
 * 'section' any spot on a wall papers its own section, with 'room' the whole room; '' (nothing pressed) keeps
 * wallTargetAt's rule. A Bog apartment has its own two choices and this 'section' as a third.
 */
export const WALL_PAINT_TEXT = Object.freeze({
  label: 'Paint',
  room: 'Whole room',
  section: 'One section',
  // What a click does, for each choice ('' is the middle and edge rule). bogAll, bogRoom: a Bog apartment's own two.
  how: Object.freeze({
    '': 'the middle of a section changes just that section, its edges the whole room',
    room: 'the whole room changes',
    section: 'only that section changes',
    bogAll: 'the middle of a section changes just that section, its edges the whole apartment',
    bogRoom: 'only that room changes',
  }),
});

/** A wall stamp's `center` (one section) as the Paint choice has it. PURE. */
export function wallPaintCenter(choice, center) {
  return choice === 'section' ? true : choice === 'room' ? false : Boolean(center);
}
