/**
 * House interior decorating rules (pure: no Pixi, no DOM).
 *
 * Sources (tinyspeck/glitch-GameServerJS, CC0):
 * - players/inc_furniture.js   private furniture storage, furniture_populate starter
 *                              kit, furniture_pickup (storage bags must be empty),
 *                              wall / floor / ceiling swatch ownership
 * - items/furniture_*.js       placement_set (chair / bookshelf / wall / ceiling /
 *                              rug / front), can_flip, facing_right instance prop
 * - items/bag_furniture_sdb.js Storage Display Box: one item class, shown off
 * - locations/inc_homes.js     homes_get_expand_costs: one Wall Segment per floor
 *                              for each extra wall segment, up to MAX_WALL_SEGMENTS
 * - config_base.js             home_limits START/MIN/MAX_WALL_SEGMENTS, start textures
 *
 * - locations/inc_homes.js     homes_rebuild_floor geometry (150 px segments,
 *                              floor / wall / ceiling bands, end walls at 76 px),
 *                              per-segment wallpaper (homes_set_wp), homes_extend
 * - locations/tower.js         tower_build_floor: 145 px elevator offset, six
 *                              wall segments and a right end, 28 px frames
 * - locations/inc_geo_builder.js geo_builder_room_plats (122-182): the placement
 *                              plats per userdeco set (ceiling, wall, bookshelf,
 *                              chair, rug, front), from the room's start_x / end_x
 *                              (tower.js 455-458; inc_homes.js 1497-1563 for houses)
 * - glitch-client HandOfDecorator.as 1144-1149: a piece snaps onto its plat with
 *                              its half width kept inside the plat's ends
 *
 * Remake decisions:
 * - The house interior is one floor. Wall segments are the source 150 px; the
 *   room starts at the source START_WALL_SEGMENTS (7, including end caps) and
 *   grows by one segment per Wall Segment up to MAX_WALL_SEGMENTS (20).
 * - Wallpaper is kept per wall segment like the source (`walls`, end caps
 *   included); `wall` is the paper last applied to the whole room. Floor and
 *   ceiling are one swatch per floor.
 * - Wallpaper, floor and ceiling swatches cost credits (real money) in the
 *   source. The remake has no credits, so every visible swatch is free to apply.
 * - Your apartment's decor (`place: 'apartment'`, js/apartment-style.js) takes every house swatch and
 *   its own Apt Suite ones, kept apart from the house's (Austin 2026-12-01, #854).
 * - A model home's decor (`place: 'model'`, own-a-model-home) has the home's rooms (js/room-pods.js,
 *   js/model-home-rooms.js), its `layout` the home's ("alakol-large"), and no swatches: its walls and floors are
 *   the picture. Its x and y are the home's own px, and nothing in it moves until its rooms are known.
 * - Saves from before the 150 px geometry (no `geo`) have their furniture
 *   spread onto the narrower room in proportion.
 * - Furniture upgrades (G358, js/furniture-upgrades.js): a piece keeps its
 *   `upgradeId` and `upgradeHistory` (the source's upgrade_id and
 *   upgrade_history instance props) when placed, moved, picked up and placed
 *   again. Stored upgraded pieces are listed in `styles[class]`, a part of
 *   `storage[class]` (the count stays per class, so the ledger sees the class).
 *   Sizes and tabletop surfaces follow the upgrade's art.
 * - Glitch furniture never rotated; it faces left or right (`facing_right`).
 */

import { noteCurrants } from './currants-note.js?v=413baa0a';
import { TROPHY_DECOR, isTrophyDecor, trophyHoldings } from './home-trophies.js?v=32b2753f';
import { HOUSE_RADIO_CLASS, HOUSE_RADIO_DECOR, normalizeHouseRadio } from './house-radio.js?v=38b3635f';
import { LIGHT_SWITCH_CLASS, LIGHT_SWITCH_DECOR, SIDE_WALL_KEEP, SIDE_WALL_SLOPE, copyWires, isLightSwitch, switchPlateOf, switchesReady } from './home-light-switch.js?v=de80f563';
import { KEEPSAKE_CLASS, KEEPSAKE_DECOR } from './glitchmas-keepsake.js?v=d540a171';
import { HALL_FURNITURE_DECOR, HALL_FURNITURE_PLATS, LIBRARY_FURNITURE_DECOR } from './group-hall-furniture.js?v=c772d853';
import { HALL_STYLE, HALL_TEXTURES, LIBRARY_STYLE, LIBRARY_TEXTURES, isHallTexture, isLibraryTexture } from './group-hall-style.js?v=d0fdbcb9';
import {
  FURNITURE_CATALOG,
  FURNITURE_STARTER_KIT,
  HOME_LIMITS,
  HOME_TEXTURE_CONFIGS,
} from './homes-catalog.js?v=b0793a8f';
import { cleanHistory, cleanUpgradeId, upgradeArt, upgradeRow } from './furniture-upgrades.js?v=42aaecab';
import { DOOR_CREST, DOOR_WALL, crestGiant, crestLock, doorCrestSpan } from './giant-crests.js?v=9c5ab6f6';
import { FURNITURE_PLATS } from './furniture-plats-data.js?v=c15fdb7d';
import { GALLERY_FURNITURE_PLATS } from './gallery-furniture.js?v=e61f2257';
import { HEARTH_LEDGES } from './hearth-ledges-data.js?v=eee087db';
import { SHELF_LINES } from './shelf-lines-data.js?v=2300f440';
import { SDB_COUNT_MAX, SDB_PRICE_MAX, addDisplayCopies, addDisplayTags, displayCopies, displayTags, sdbSoldOut, isCabinetClass, isFoodOnlyCabinet, isSdbClass, keptSlip, normalizeContents, sdbSells, storagePickupLock, takeDisplayStack } from './home-storage.js?v=d3661ed9';
import { TOOL_CONDITION_CATALOG, copyTagKind } from './tools.js?v=4c56dd02';
import { NO_BAG_CLASSES } from './pack-slots-data.js?v=f8e7a16b';
import { OLD_STORAGE_DECOR, isOldStorageDecor, isTrophyCaseClass, normalizeCaseTrophies } from './old-house-storage.js?v=6b1142ab';
import { REFRIGERATOR_CLASS, REFRIGERATOR_DECOR } from './refrigerator.js?v=80989f10';
import { isBagClass, stackMaxOf } from './pack-slots.js?v=faee49b7';
import { SOURCE_RENAMABLE_BAGS } from './bag-names.js?v=7b298e6d';
import { HOUSE_COST_CLASSES, unexpandItems } from './home-costs.js?v=ad0b5d60';
import { APT_LOOK, APT_STYLE, APT_TEXTURES, isAptTexture } from './apartment-style.js?v=01485fb3';
import { GREENHOUSE_TEXTURES } from './greenhouse-wall.js?v=085af5c9';
import { SNAP_FRAME_CLASS, cleanFit, cleanFrameOrientation, cleanSnapId, frameOrientation, nextFrameOrientation, snapFrameGeometry } from './snap-frame.js?v=6b274150';
import { bulbLevel, bulbSetting, copyLightSettings, hasUnderLight, ownLightOf } from './home-lights.js?v=894acd18';
import { copyFireSetting, isFireplace } from './home-fireplace.js?v=d9ea6272';
import { YARD_PIECE_DEPTH, YARD_PIECE_TEXT, indoorStyleOf, isYardPiece, outdoorStyle, overYard, wearIndoorStyle, wearYardStyle, yardRefusal, yardRefusalText, yardStyleFor, yardX } from './home-campfire.js?v=70227af3';
import { FIXTURE_EXITS, FIXTURE_TEXT, cleanLayoutFixtures, doorSpots, dropFixture, exitOf, fixtureName, putBackBlocker } from './apartment-fixtures.js?v=a7728a7d';
import { bogBuiltInShelves, bogHiddenLightPods, bogLanternPods, bogNearestPod, bogPodAt, bogPodFrameRow, bogPodLook, bogStyleSpec, cleanBogFixtures } from './bog-apartment.js?v=fcbbc9a2';
import { MODEL_PLACE, bogStyleOf, isModelDecor, modelPodX, roomPodsFor } from './room-pods.js?v=e3543600';
import { ESTATE_CLOSET_CLASS, ESTATE_CLOSET_DECOR, ESTATE_CLOSET_TEXT, isEstateCloset, keepEstateCloset } from './estate-closet.js?v=74c92728';
import { cleanModelLayout, modelHomeOf } from './model-home-rooms.js?v=417b734e';
import { cleanRoofBeds } from './roof-beds.js?v=001fd706';
import { decoBase, spotNearest, spotUnder, standOn, topDrop, topFaces, wallShelfFace } from './table-tops.js?v=3c2031f4';

export const SEGMENT_W = 150;
/** Room geometry version stored with the house (2 = source 150 px segments). */
export const DECOR_GEO = 2;
/**
 * Interior geometry in world pixels (inc_homes.js homes_rebuild_floor, relative to
 * the floor platform at floorY): floor band 65 px behind and 43 px in front of the
 * walk line, a 300 px wall above it, the 63 px ceiling band, the ceiling platform
 * 413 px up, and the side walls 76 px inside each end segment.
 */
export const INTERIOR = Object.freeze({
  floorY: 620,
  wallTop: 620 - 365,
  ceilingY: 620 - 413,
  ceilingTop: 620 - 428,
  floorFront: 620 + 43,
  endCapW: 76,
  wallMarginBottom: 22,
});
/**
 * The wall placement plat (inc_homes.js homes_rebuild_floor 1514-1522, inc_geo_builder.js
 * geo_builder_room_plats 134-142): 118 + frame_height up, the walk line being 43 + frame_height
 * up (inc_homes.js 930-931), so 75 px over the walk line, with a placement plane 280 px tall.
 * HandOfDecorator.as 1164-1169 lets a wall piece's point go up the plane as long as the art it
 * takes (height_it_takes, from the point to the art's top, 1144-1149) stays under the plane's top:
 * the art's top no higher than 355 px over the walk line (G1292, report #669).
 */
export const WALL_PLAT = Object.freeze({ rise: 75, planeHeight: 280 });

/** The highest a wall piece `h` px tall may stand (its art's bottom, world y): its top on the wall plane's top. */
export function wallTopY(h) {
  return INTERIOR.floorY - WALL_PLAT.rise - WALL_PLAT.planeHeight + h;
}
/** tower.js tower_get_geo_config / tower_get_bounds: one tower floor. */
export const TOWER_ROOM = Object.freeze({
  wallSegments: 6,
  leftOffset: 145,
  frameHeight: 28,
  width: 145 + (6 + 1) * 150 - 17,
  /** floor_start (the elevator side) and floor_end platforms. */
  innerLeft: 130,
  innerRight: 145 + (6 + 1) * 150 - 17 - 76,
});
/**
 * geo_builder_room_plats: each placement plat runs from start_x + inset to
 * end_x - inset (ceiling / wall pulled in 10 px, bookshelf on the room, chair,
 * front and rug pushed out 10 / 20 / 42 px).
 */
export const PLACEMENT_INSET = Object.freeze({ ceiling: 10, wall: 10, bookshelf: 0, chair: -10, rug: -42, front: -20 });
/**
 * #1533 (ours, Austin 2026-12-18 pick B): the yard-door end of the house's ground floor. That end is
 * the open doorway to the back yard (inc_homes.js 446 'left-open', its floor from x 56, 922), and the
 * plats above stop 140 / 130 / 108 px in. There only, the mid (chair), front and rug rows reach on to
 * these room x, inside the doorway's frame. The back row, the wall and ceiling plats, the far end and
 * every closed wall (upper floors, Towers, apartments, halls) keep the source's bounds. A room has the
 * yard door when its decor says so (`yardDoor`, saved with the ground floor: hasYardDoor).
 */
export const YARD_DOOR_REACH = Object.freeze({ chair: 100, front: 70, rug: 56 });

/** #1533: does this room's left end open onto the back yard (the house's ground floor)? */
export function hasYardDoor(state) {
  return state?.yardDoor === true && state.layout === 'house' && !state.place;
}
/**
 * G1136 (#612): the placement plats a floor or rug piece stands on, px from the walk line
 * (inc_homes.js homes_rebuild_floor 1497-1563, tower.js 452-458 through inc_geo_builder.js
 * geo_builder_room_plats 122-182): bookshelf at b - (108 + frame_height), chair at 73, rug at 43
 * and front at 23, the walk line itself (the avatars' floor platform) at 43 (inc_homes.js 927-931,
 * tower.js 273). Placed Doors go to the bookshelf line too (inc_homes.js 749-750). The original
 * stood a piece's SWF stage bottom centre on its plat; the remake draws the art's own bottom, so a
 * piece stands art.foot under the line (restY).
 */
export const PLAT_DEPTH = Object.freeze({ bookshelf: -65, chair: -30, rug: 0, front: 20 });
/**
 * Lane annexroof (Austin 2026-12-11, of the Library's starter Reading Table: "Maybe we bump the table down a bit so
 * it doesn't cover up the shelf name?"; ours, inventions library-starter-names-clear): a piece on the front plat may stand up to FRONT_SINK_MAX px further
 * forward than the line, to the floor's front edge (INTERIOR.floorFront), by its row's `sink` px. Only a layout
 * sets one (js/group-hall-library.js LIBRARY_STARTER); a piece a player moves stands on its plat again
 * (moveFurniture drops it), and on any other plat it means nothing.
 */
export const FRONT_SINK_MAX = INTERIOR.floorFront - (INTERIOR.floorY + PLAT_DEPTH.front);
/** PURE: how far forward of its plat line a placed row stands (0..FRONT_SINK_MAX px, front plat only). */
export function frontSink(row, set = row?.plat) {
  const n = Math.round(Number(row?.sink));
  return set === 'front' && Number.isFinite(n) && n > 0 ? Math.min(n, FRONT_SINK_MAX) : 0;
}
/** The standing sets back to front: the order the source pushes the plats, which wins a tie. */
const STANDING_ORDER = Object.freeze(['bookshelf', 'chair', 'rug', 'front']);
/** The four floor depth bands, back to front, shared by floor furniture and floor-depth bags (I468). */
export const FLOOR_DEPTH_BANDS = STANDING_ORDER;
/** HandOfDecorator.as 102 plat_under_allowance: a plat this far over the pointer still counts as under it. */
export const PLAT_UNDER_ALLOWANCE = 10;

/** A standing set's plat line (world y). */
export function platLineY(set) {
  return INTERIOR.floorY + PLAT_DEPTH[set];
}

/**
 * Whether a dropped stack class may stand on any of the four floor depth bands (PLAT_DEPTH) in a
 * house room (I468): pack bags (js/pack-slots.js isBagClass) and Gift Boxes (unwrapped and wrapped).
 */
export function isFloorDepthBag(classTsid) {
  const cls = cleanKey(classTsid);
  return isBagClass(cls) || cls === 'bag_gift_box' || cls === 'bag_gift_box_wrapped';
}

/**
 * The floor depth band a pointer at world `y` snaps to (I468), using the same rule as floor
 * furniture (standSetAt: nearest band under the point, PLAT_UNDER_ALLOWANCE above counts, back
 * band on a tie). Non-finite `y` defaults to the walk line (`rug`).
 */
export function floorBandAtY(y, { floorY = INTERIOR.floorY } = {}) {
  const py = Number(y);
  if (y == null || !Number.isFinite(py)) return 'rug';
  const lineOf = (set) => floorY + PLAT_DEPTH[set];
  const nearest = (list) => list.reduce((best, set) => (Math.abs(lineOf(set) - py) < Math.abs(lineOf(best) - py) ? set : best));
  const under = STANDING_ORDER.filter((set) => lineOf(set) > py - PLAT_UNDER_ALLOWANCE);
  return nearest(under.length ? under : STANDING_ORDER);
}

/**
 * The floor depth band a stored stack's `y` rests on (within `tolerance` px of `floorY + PLAT_DEPTH[set]`),
 * or null when it does not lie on one of the four bands.
 */
export function floorBandOfY(y, { floorY = INTERIOR.floorY, tolerance = 2 } = {}) {
  const py = Number(y);
  if (y == null || !Number.isFinite(py)) return null;
  const dy = py - floorY;
  for (const set of STANDING_ORDER) {
    if (Math.abs(dy - PLAT_DEPTH[set]) <= tolerance) return set;
  }
  return null;
}

/**
 * Whether a stack row sits on one of a room's four floor depth bands (I468 / #1413): a bag or Gift Box
 * (`isFloorDepthBag`) or any item carrying an explicit non-walk floor `band` (`FLOOR_DEPTH_BANDS`),
 * with no furniture host (`on == null`), over the room.
 */
export function isFloorBandStack(stack, { floorY = INTERIOR.floorY, x0 = null, roomW = null } = {}) {
  if (!stack || stack.on != null) return false;
  const hasBand = typeof stack.band === 'string' && FLOOR_DEPTH_BANDS.includes(stack.band) && stack.band !== 'rug';
  if (!hasBand && !isFloorDepthBag(stack.classTsid)) return false;
  if (!hasBand && floorBandOfY(stack.y, { floorY }) == null) return false;
  if (hasBand && stack.y != null && Number.isFinite(Number(stack.y))) {
    const bandY = floorY + PLAT_DEPTH[stack.band];
    if (Math.abs(Number(stack.y) - bandY) > 2 && floorBandOfY(stack.y, { floorY }) == null) return false;
  }
  if (x0 != null && roomW != null) {
    const rx = Number(stack.x) - Number(x0);
    if (!Number.isFinite(rx) || rx < 0 || rx > Number(roomW)) return false;
  }
  return true;
}

/**
 * The plats a class may stand on, in its placement_set's order (the first is where a piece goes
 * with no pointer to choose by). Empty for a floor piece with no set (a trophy: an ordinary item
 * on the walk line) and for wall and ceiling pieces.
 */
export function standingSets(classTsid) {
  const def = furnitureDef(classTsid);
  if (!def || (def.slot !== 'floor' && def.slot !== 'rug')) return [];
  return (def.placementSet || []).filter((set) => set in PLAT_DEPTH);
}

/** How far the piece's art reaches under its plat line (art.foot at the piece's scale, 0 unmeasured). */
function footPx(classTsid, upgradeId = '') {
  const foot = Number(pieceArt(classTsid, upgradeId)?.foot);
  return Number.isFinite(foot) ? Math.round(foot * pieceScale(classTsid, upgradeId)) : 0;
}

/** Where a piece on `set` stands: its art's bottom, the plat line less its foot. */
export function restY(classTsid, set, upgradeId = '') {
  if (!(set in PLAT_DEPTH)) return INTERIOR.floorY;
  return platLineY(set) - footPx(classTsid, upgradeId);
}

/**
 * The plat a piece set down at `y` (where its art's bottom would go) stands on, as
 * HandOfDecorator.calculateTargetPlatformLineForFurnitureFromPt chose it (1118-1127): of the
 * class's plats, the nearest under the point (PLAT_UNDER_ALLOWANCE over it counts), else the
 * nearest of all; the back one on a tie. With no y, the first of its placement_set.
 */
export function standSetAt(classTsid, y, upgradeId = '') {
  const sets = standingSets(classTsid);
  if (!sets.length) return null;
  if (sets.length === 1 || y == null || !Number.isFinite(Number(y))) return sets[0];
  const reg = Number(y) + footPx(classTsid, upgradeId);
  const ordered = STANDING_ORDER.filter((set) => sets.includes(set));
  const nearest = (list) => list.reduce((best, set) => (Math.abs(platLineY(set) - reg) < Math.abs(platLineY(best) - reg) ? set : best));
  const under = ordered.filter((set) => platLineY(set) > reg - PLAT_UNDER_ALLOWANCE);
  return nearest(under.length ? under : ordered);
}

/**
 * The plat nearest where a piece's art stood at `y` (G1136 follow-up, Austin 2026-11-22): for a
 * save from before plats, when every floor piece stood its art's bottom on the walk line (and a
 * Door on the back wall's base), so a room changes least. Of the class's plats, the one whose rest
 * line is nearest `y`; the back one on a tie, as a piece drew behind the avatars before.
 */
export function nearestStandSet(classTsid, y, upgradeId = '') {
  const sets = standingSets(classTsid);
  if (!sets.length) return null;
  if (sets.length === 1 || y == null || !Number.isFinite(Number(y))) return sets[0];
  const ordered = STANDING_ORDER.filter((set) => sets.includes(set));
  const off = (set) => Math.abs(restY(classTsid, set, upgradeId) - Number(y));
  return ordered.reduce((best, set) => (off(set) < off(best) ? set : best));
}

/** Where a floor-standing class's foot rests with no pointer to choose by: its first plat (a Door, the back wall's base). */
export function floorRestY(classTsid, upgradeId = '') {
  const set = standingSets(classTsid)[0];
  return set ? restY(classTsid, set, upgradeId) : INTERIOR.floorY;
}
/** A plain Door's foot (the bookshelf line, G1136). */
export const DOOR_FOOT_Y = floorRestY('furniture_door');
/** The plat a slot falls back to when a class names no known set. */
const SLOT_PLAT = Object.freeze({ ceiling: 'ceiling', wall: 'wall', rug: 'rug', floor: 'bookshelf' });
/** The pre-G7 geometry, for migrating old saves. */
const OLD_GEO = Object.freeze({ segmentW: 200, endCapW: 56, towerW: 1200 });

export const TEXTURE_KINDS = Object.freeze(['wall', 'floor', 'ceiling']);
const TEXTURE_CONFIG_KEY = { wall: 'walls', floor: 'floors', ceiling: 'ceilings' };
// No cap on the pieces a room holds, as Glitch: config_base.js home_limits (213-236) limits only
// floors, walls and the yard, and inc_homes.js counts no furniture (Austin 2026-11-25, chat 11-24).
const MAX_STORAGE_STACK = 999;

/** A placeable class's row: furniture, a trophy (js/home-trophies.js) or the House Radio (#782, js/house-radio.js). */
export function furnitureDef(classTsid) {
  if (classTsid === HOUSE_RADIO_CLASS) return HOUSE_RADIO_DECOR;
  if (classTsid === LIGHT_SWITCH_CLASS) return LIGHT_SWITCH_DECOR; // #1539: the Light Switch (js/home-light-switch.js)
  if (classTsid === KEEPSAKE_CLASS) return KEEPSAKE_DECOR; // G1375: the Glitchmas Tree keepsake (js/glitchmas-keepsake.js)
  if (classTsid === ESTATE_CLOSET_CLASS) return ESTATE_CLOSET_DECOR; // an estate's built-in closet (js/estate-closet.js)
  if (classTsid === REFRIGERATOR_CLASS) return REFRIGERATOR_DECOR; // #1329 / I489: Refrigerator (js/refrigerator.js)
  if (HALL_FURNITURE_DECOR[classTsid]) return HALL_FURNITURE_DECOR[classTsid]; // the Group Hall's own pieces (js/group-hall-furniture.js)
  if (LIBRARY_FURNITURE_DECOR[classTsid]) return LIBRARY_FURNITURE_DECOR[classTsid]; // the Library's (lane library408)
  return FURNITURE_CATALOG[classTsid] || (isTrophyDecor(classTsid) ? TROPHY_DECOR[classTsid] : null) || (isOldStorageDecor(classTsid) ? OLD_STORAGE_DECOR[classTsid] : null);
}

export function isFurniture(classTsid) {
  return Boolean(furnitureDef(classTsid));
}

/** Display scale: only ever shrinks an oversized recovered frame (none since the Fireplace draws one cell of its sheet, SEATSELECT). */
export function furnitureScale(classTsid) {
  return Math.min(1, Number(furnitureDef(classTsid)?.scale) || 1);
}

/** Drawn size; an upgraded piece (G358) is its upgrade's frame at 1:1. */
/** #1380 (I507): room divider screen upgrades (Privacy Screens + Firebog Screen) that may be angled diagonally. */
export const ROOM_DIVIDER_SCREEN_UPGRADES = Object.freeze(['173', '174', '175', '176', '205']);
/** #1380 (I507): 2.5D horizontal foreshortening & vertical perspective skew (rad) for angled room divider screens. */
export const SCREEN_ANGLE_SCALE_X = 0.72;
export const SCREEN_ANGLE_SKEW_Y = 0.14;

/** PURE (#1380): whether a furniture piece is a room divider screen that supports diagonal angling. */
export function isRoomDividerScreen(classTsid, upgradeId = '') {
  if (!classTsid) return false;
  if (classTsid === 'furniture_screen') return true;
  if (classTsid !== 'furniture_roomdeco') return false;
  const id = String(upgradeId || '');
  if (ROOM_DIVIDER_SCREEN_UPGRADES.includes(id)) return true;
  const row = upgradeRow(classTsid, id);
  return Boolean(row?.name && /\b(screen|divider)\b/i.test(row.name));
}

/** PURE (#1380): clean a screen angle into -1 (Angled Left), 0 (Flat), or 1 (Angled Right). */
export function cleanScreenAngle(raw) {
  const n = Number(raw);
  if (n < 0) return -1;
  if (n > 0) return 1;
  return 0;
}

/** PURE (#1380): player-facing label for a screen's diagonal angle. */
export function screenAngleLabel(angle) {
  const a = cleanScreenAngle(angle);
  if (a < 0) return 'Angled Left';
  if (a > 0) return 'Angled Right';
  return 'Flat';
}

export function furnitureSize(classTsid, upgradeId = '', opts = null) {
  const def = furnitureDef(classTsid);
  if (!def) return { w: 0, h: 0 };
  if (classTsid === SNAP_FRAME_CLASS && opts && frameOrientation(opts) !== 'landscape') {
    const geo = snapFrameGeometry(upgradeId, frameOrientation(opts));
    return { w: geo.artW, h: geo.artH };
  }
  const art = upgradeArt(classTsid, upgradeId);
  let base;
  if (art) {
    // #1060: the Rook Claw Ceiling Lamp's art is its half-size iconic picture, drawn at Glitch's placed size.
    const k = placedScale(art);
    base = k === 1 ? { w: art.w, h: art.h } : { w: Math.round(art.w * k), h: Math.round(art.h * k) };
  } else {
    const s = furnitureScale(classTsid);
    base = { w: Math.round(def.art.w * s), h: Math.round(def.art.h * s) };
  }
  // #1881: over the Tower's door a Giant's crest is drawn slanted with that wall.
  if (opts?.side && crestGiant({ classTsid, upgradeId })) return { w: Math.round(base.w * DOOR_CREST.w), h: Math.round(base.h * DOOR_CREST.h) };
  if (opts && cleanScreenAngle(opts.angle) !== 0 && isRoomDividerScreen(classTsid, upgradeId)) {
    return { w: Math.max(16, Math.round(base.w * SCREEN_ANGLE_SCALE_X)), h: base.h };
  }
  return base;
}

/**
 * How much larger a room draws an upgrade's art than the picture: 1, but for a lamp whose iconic
 * picture is smaller than Glitch placed it (art.lit.scale, tools/furniture-upgrades/render.py: the
 * Rook Claw Ceiling Lamp, 1.92). PURE.
 */
export function placedScale(art) {
  const k = Number(art?.lit?.scale);
  return Number.isFinite(k) && k > 0 ? k : 1;
}

/** Display scale of a piece: upgrade frames are drawn 1:1 (a lamp's at its placed scale, placedScale). */
export function pieceScale(classTsid, upgradeId = '') {
  const art = upgradeArt(classTsid, upgradeId);
  return art ? placedScale(art) : furnitureScale(classTsid);
}

/** The art a piece draws: { path, w, h } of its upgrade, else the class frame. */
export function pieceArt(classTsid, upgradeId = '') {
  return upgradeArt(classTsid, upgradeId) || furnitureDef(classTsid)?.art || null;
}

/** 1x px a thing rests into a piece's visible top when the catalog gives no plat on the art. */
export const REST_INSET = 2;

/**
 * Height above the foot where tabletop decor rests, or 0 for no surface.
 *
 * An upgrade uses its highest catalog plat over the middle. A catalog plat is
 * measured from the SWF stage's bottom centre (the point the original placed a
 * piece by, LocationItemstackView.as _positionViewDO 853-854); the trimmed art
 * keeps how far its own bottom sits above that point as art.foot
 * (tools/furniture-upgrades/render.py --feet), and the remake draws the art's
 * bottom on the piece's foot, so the plat is `platY - foot` over it:
 * - a piece hung above its point (the wall shelves, foot > 0: the Basic Wooden
 *   Shelf's plat is 52 over a stage bottom 24 px under its 49 px art) rests
 *   things 28 px up, on the plank (HOUSEFIX, Austin 2026-11-01; the foot is
 *   measured from the zoom-3 art, #669: at zoom 1 it read 19 and things stood
 *   at 33, 5 px behind the plat);
 * - a floor piece drawn past its point (foot < 0: legs and front edges in
 *   three-quarter view reach below the line it stands on) rests them that much
 *   higher, on its top: the Dining Table with Striped Runner's plat 52 with a
 *   foot of -23 is 75 up its 90 px art. Before, its plat was taken as it stood,
 *   so things sat on a table's front edge or in front of its legs.
 * Nothing rests above the art's visible top over its middle (art.top, measured
 * by tools/furniture-upgrades/tops.mjs, whose --check sweeps every piece): a
 * plat above it, or a piece with no plat, rests things REST_INSET into that top.
 * With no measurement, the class's surface in proportion to the art's height.
 * A plain piece rests things the same way from its own plat and foot
 * (build-homes.mjs from getFurnitureBaseGeo and the base SWF): the round table
 * at 43 + 25 = 68 up its 85 px art, not the hand-set 80 at the back edge of its
 * top (DECOPOLISH, Austin 2026-11-02).
 */
/**
 * #1200, #1206 (root R74, Austin 2026-12-11): a style of a piece that holds nothing as a class (a rug, a
 * Room Decoration) that Glitch gave a plat things rest on (items/catalog_furniture.js, the plat's
 * platform_item_perm -1: furniture-plats-data.js): the Sunny Side, Yeti and Spikes rugs, the Fish Tank,
 * the Uralia Tree. It holds things on that plat (its platY, its itemLines) as a table does. Hidden and
 * TEST styles are left as they are (STYLE_SURFACE_EXCEPTIONS); standing lines do not change.
 */
export const STYLE_SURFACE_EXCEPTIONS = Object.freeze({
  'furniture_roomdeco:312': 'Pyramid: hidden (visible false), never sold',
  'furniture_roomdeco:402': 'Floor Hurdle: hidden (visible false), never sold',
});

/** Whether Glitch gave this style (not the class) a plat that holds things (platform_item_perm -1). */
export function styleHoldsItems(classTsid, upgradeId = '') {
  const id = cleanUpgradeId(classTsid, upgradeId);
  if (!id || STYLE_SURFACE_EXCEPTIONS[`${classTsid}:${id}`]) return false;
  const lines = FURNITURE_PLATS[classTsid]?.upgrades?.[id];
  return Array.isArray(lines) && lines.some((l) => (l?.[4] ?? -1) === -1) && upgradeRow(classTsid, id)?.platY != null;
}

export function surfaceHeight(classTsid, upgradeId = '') {
  const def = furnitureDef(classTsid);
  if (!def?.surface) {
    if (!def || !styleHoldsItems(classTsid, upgradeId)) return 0;
    const art = upgradeArt(classTsid, upgradeId);
    return (art && restOnArt(art, upgradeRow(classTsid, upgradeId).platY, 1)) || 0;
  }
  const art = upgradeArt(classTsid, upgradeId);
  if (art) {
    const platY = upgradeRow(classTsid, upgradeId)?.platY;
    // A seat (platOnly, SEATSELECT) holds things only on a plat: a style with none holds nothing.
    if (def.platOnly && platY == null) return 0;
    const rest = restOnArt(art, platY, 1);
    return rest ?? Math.round(def.surface * (art.h / def.art.h));
  }
  // The plain piece the same way (DECOPOLISH): its plat from items/<class>.js getFurnitureBaseGeo
  // and its base SWF's foot (build-homes.mjs); its hand-set `surface` only when it has no plat.
  const s = furnitureScale(classTsid);
  if (def.platOnly && def.platY == null) return 0;
  return (def.platY != null ? restOnArt(def.art, def.platY, s) : null) ?? Math.round(def.surface * s);
}

/** plat - foot on `art`, kept under its visible top (or REST_INSET into the top with no plat), at scale s; null with neither. */
function restOnArt(art, platY, s) {
  const foot = Number.isFinite(Number(art.foot)) ? Number(art.foot) : 0;
  const plat = platY != null && Number.isFinite(Number(platY)) ? Math.round((Number(platY) - foot) * s) : 0;
  const top = Number.isFinite(Number(art.top)) ? Math.round((art.h - Number(art.top)) * s) : null;
  if (plat > 0 && plat <= (top ?? Math.round((art.h + 4) * s))) return plat;
  if (top != null) return Math.max(1, top - REST_INSET);
  return null;
}

/**
 * #792: the piece's other lines things are set on, past its top surface: [{ h, x1, x2 }] in px,
 * h above the foot and x1 <= x2 from the piece's x facing right, at its drawn scale. A Fireplace held
 * things on its mantel and its hearth (items/furniture_fireplace.js 387: the firebox floor at y -5,
 * platform_item_perm -1 but platform_pc_perm 0, so players walk through it and only things rest on
 * it); the Fire Pit and the Oven on two lines each (items/catalog_furniture.js). The top surface
 * (surfaceHeight) keeps the piece's width; these keep the source plat's ends (itemLines,
 * tools/furniture-upgrades/build.mjs), each its plat less the art's foot and none above the art's
 * visible top. A line at the top surface's height adds nothing and is left out.
 */
export function extraSurfaceLines(classTsid, upgradeId = '') {
  const def = furnitureDef(classTsid);
  if (!def?.surface && !styleHoldsItems(classTsid, upgradeId)) return [];
  const up = upgradeArt(classTsid, upgradeId);
  const rows = up ? upgradeRow(classTsid, upgradeId)?.itemLines : def.itemLines;
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const art = up || def.art || {};
  const s = up ? 1 : furnitureScale(classTsid);
  const foot = Number.isFinite(Number(art.foot)) ? Number(art.foot) : 0;
  const cap = Math.round((finite(art.h) - (Number.isFinite(Number(art.top)) ? Number(art.top) : 0)) * s);
  const top = surfaceHeight(classTsid, upgradeId);
  const out = [];
  for (const [x1, x2, y] of rows) {
    const h = Math.round((finite(y) - foot) * s);
    if (h <= 0 || h > cap || h === top) continue;
    out.push({ h, x1: Math.round(finite(x1) * s), x2: Math.round(finite(x2) * s) });
  }
  return out;
}

/**
 * Ours (live chat 2026-12-02, a player; Austin 2026-12-04): a Fireplace's hearth takes things across the
 * firebox opening as drawn, not only over the source plat. The plat is 25 to 37 px wide in most styles
 * (the plain one -12 .. 13) while the opening drawn round it is about 60, so the Fire Tabletop
 * Decoration went to the floor when let go over the visible firebox off its middle. Glitch was as strict
 * (HandOfDecorator.as 1003-1008 through PlatformLine getClosestToXYObject: x inside the plat's ends).
 * [x1, x2] in art px from the art's middle, facing right, measured on each style's @3x art at the hearth
 * (the dark run of the firebox, or the pan between the posts on the Steel Fire Pit and the pit between
 * the front stones on the Camp Fire Pit). Keyed by upgrade id, '' for the plain Fireplace; the styles
 * with no hearth plat (395, 715, 721) have none.
 */
export const FIREBOX_OPENING = Object.freeze({
  '': [-27, 30],
  269: [-28, 31],
  413: [-30, 26],
  713: [-33, 35],
  714: [-34, 34],
  716: [-29, 30],
  717: [-69, 71],
  719: [-32, 25],
  720: [-31, 30],
});

/** The firebox line widened to the drawn opening: the lowest of a Fireplace's extra lines. */
function fireboxLines(classTsid, upgradeId, lines) {
  const open = classTsid === 'furniture_fireplace' ? FIREBOX_OPENING[upgradeId || ''] : null;
  if (!open || !lines.length) return lines;
  const s = pieceScale(classTsid, upgradeId);
  const low = lines.reduce((m, l) => (l.h < m.h ? l : m), lines[0]);
  return lines.map((l) => (l === low
    ? { ...l, x1: Math.min(l.x1, Math.round(open[0] * s)), x2: Math.max(l.x2, Math.round(open[1] * s)) }
    : l));
}

/**
 * Ours (#1095, Austin 2026-12-08, "Yes, on all five"): the stone ledge in front of a Fireplace's firebox
 * holds things too. Glitch's Fireplace had two item plats, the mantel and the firebox floor
 * (items/furniture_fireplace.js 387, items/catalog_furniture.js add_furniture_16), so a gift box let go
 * over the slab beside the firebox fell to the floor. The line is measured on each style's drawn art
 * (HEARTH_LEDGES, tools/hearth-ledges/build.mjs): the plain Fireplace, Rustic (269), Solid Stone (413),
 * Cozy Country Oven (716) and Modern (717). [{ h, x1, x2 }] like extraSurfaceLines, [] for the others.
 */
export function hearthLedgeLines(classTsid, upgradeId = '') {
  const ledge = classTsid === 'furniture_fireplace' ? HEARTH_LEDGES[upgradeId || ''] : null;
  if (!ledge) return [];
  const s = pieceScale(classTsid, upgradeId);
  const [h, x1, x2] = ledge;
  return [{ h: Math.round(h * s), x1: Math.round(x1 * s), x2: Math.round(x2 * s) }];
}

/** px a shelf line keeps inside its opening's ends (as a piece's top surface keeps 6 px a side). */
export const SHELF_INSET = 6;

/**
 * Ours (#1185, #1155, idea I348; Austin 2026-12-11): the shelves a piece's art draws hold things, not
 * only its top. Glitch gave the Bookcase no item plats (items/furniture_bookcase.js; HandOfDecorator.as
 * 956-967, 1003 set a stack only on a plat), so nothing rested in it, and a book let go in front of a
 * middle shelf landed on the chair before it or the floor. Measured on each piece's art (SHELF_LINES,
 * tools/shelf-lines/build.mjs): the seven Bookcases' three shelves each, the Wine Cabinet's glass
 * shelf (305), the Danish Modern Side Table's cubby (242) and the Student Glass Desk's riser (68).
 * [{ h, x1, x2, ceil }] at the piece's drawn scale, facing right: h where things rest over the foot,
 * x1..x2 the opening's ends, ceil the opening's top (0: open above, as the desk's riser). [] for others.
 */
export function shelfLines(classTsid, upgradeId = '') {
  const rows = SHELF_LINES[classTsid]?.[cleanUpgradeId(classTsid, upgradeId) || ''];
  return rows ? scaleShelfRows(rows, pieceScale(classTsid, upgradeId)) : [];
}

/** PURE: SHELF_LINES rows ([h, x1, x2, ceil] in art px) at a piece's drawn scale `s`, as shelfLines gives them. */
export function scaleShelfRows(rows, s = 1) {
  return rows.map(([h, x1, x2, ceil]) => ({ h: Math.round(h * s), x1: Math.round(x1 * s), x2: Math.round(x2 * s), ceil: ceil ? Math.round(ceil * s) : 0 }));
}

/**
 * Every line a placed piece holds things on: [{ top, left, right }] in room px (top a world y), its
 * top surface first (the piece's width less 6 px a side, as before #792), then extraSurfaceLines (a
 * Fireplace's hearth across its firebox opening, FIREBOX_OPENING), then a Fireplace's drawn hearth
 * ledge (hearthLedgeLines, #1095), then the shelves its art draws (shelfLines, #1185: `shelf: true`,
 * SHELF_INSET inside the opening; an inner shelf also has `clip`, the opening { left, right, top,
 * bottom } that what stands on it is drawn inside), mirrored for a piece facing left
 * (include/furniture.js flipPlats). Where the ledge runs under the firebox line the higher firebox wins
 * (stackSurfaceAt). [] when it holds nothing.
 */
export function restLines(row) {
  // #1189: a piece out in the yard holds nothing (things set down there rest on the yard's ground).
  if (isYardPiece(row)) return [];
  const first = restLine(row);
  if (!first) return [];
  const dir = row.facingRight === false ? -1 : 1;
  const out = [first];
  const lines = fireboxLines(row.classTsid, row.upgradeId, extraSurfaceLines(row.classTsid, row.upgradeId));
  for (const l of [...lines, ...hearthLedgeLines(row.classTsid, row.upgradeId)]) {
    const a = row.x + dir * l.x1;
    const b = row.x + dir * l.x2;
    out.push({ top: Math.round(row.y - l.h), left: Math.min(a, b), right: Math.max(a, b) });
  }
  for (const l of shelfLines(row.classTsid, row.upgradeId)) {
    if (l.x2 - l.x1 <= 2 * SHELF_INSET) continue;
    const a = row.x + dir * (l.x1 + SHELF_INSET);
    const b = row.x + dir * (l.x2 - SHELF_INSET);
    const top = Math.round(row.y - l.h);
    if (top === first.top) continue;
    const line = { top, left: Math.min(a, b), right: Math.max(a, b), shelf: true };
    if (l.ceil) {
      const ca = row.x + dir * l.x1;
      const cb = row.x + dir * l.x2;
      line.clip = { left: Math.min(ca, cb), right: Math.max(ca, cb), top: Math.round(row.y - l.ceil), bottom: top };
    }
    out.push(line);
  }
  return out;
}

/**
 * #1185: the opening a stack at room x `rx`, world y `y` on `row` is drawn inside (restLines `clip`:
 * an inner shelf's posts and the shelf over it stand in front of it), or null (a top, a hearth, a
 * riser: drawn whole as before). { left, right, top, bottom } in room x and world y.
 */
export function shelfClipAt(row, rx, y) {
  if (!row) return null;
  for (const line of restLines(row)) {
    if (!line.clip || Math.abs(line.top - Number(y)) > 1) continue;
    if (rx < line.left - 1 || rx > line.right + 1) continue;
    return line.clip;
  }
  return null;
}

/**
 * #1891: how far (px) in front of its line a put-down stack `depth` px deep (js/world-art.js) is drawn on piece `row`,
 * its line at room y `y`, so its rear things are on the top too (js/table-tops.js topDrop). 0 off a measured top.
 */
export function stackTopDrop(row, y, depth) {
  if (!row || !(depth > 0) || isYardPiece(row)) return 0;
  const s = pieceScale(row.classTsid, row.upgradeId);
  const faces = topFaces(pieceArt(row.classTsid, row.upgradeId)).map((f) => ({ ...f, back: f.back * s, front: f.front * s }));
  return topDrop(faces, row.y - Number(y), depth);
}

/**
 * #772: the house's lines a placed piece adds, for players to stand on. Glitch put a piece's plats in
 * the room when it was placed (inc_geo.js geo_add_plats_from_item 934-953, main.js doFurnitureDrop
 * 7031), back when the house loaded (inc_homes.js 815-821), and swapped them on a move, an upgrade or
 * a flip (include/furniture.js applyUpgrade, flipPlats); a table's, chair's, bed's or shelf's plat is
 * solid from the top for players (platform_pc_perm -1, PlatformLine.as 341). The lines are
 * js/furniture-plats-data.js's (tools/furniture-plats/build.mjs), from the drawn art's bottom centre,
 * mirrored for a piece facing left as getPlatsAndWalls mirrored them. #1140: each line keeps its
 * source platform_item_perm (-1 holds dropped items, as desks, tables, shelves, chairs and beds did;
 * 0 holds players only, as tall cabinet tops did), so Drop lands onto furniture under the avatar.
 * #805: they never stand between a player and a thing (`reachOpen`, js/reach.js floorBetween), as the
 * room's ceiling and attic floor (#762): the floor test is js/reach.js's alone (the client's reach was
 * distance only), and at home Glitch skipped proximity (main.js doVerb 2958, 2969; a Storage Display
 * Box's verbs are all disable_proximity), so a box hung over a wall Shelf answered a click from under
 * the shelf.
 */
export const FURNITURE_LINE_PREFIX = 'home-furniture-';
export const FURNITURE_BARRIER_PREFIX = 'home-furniture-wall-';
/**
 * The avatar's head reach (street-model.js avatarHeadReach at scale 1). In Glitch a rising head
 * stopped under the room's ceiling plat, 413 px over the walk line (inc_homes.js homes_rebuild_floor
 * 934-939, platform_pc_perm 1), so feet never rose past this far under it and a piece's plat nearer
 * the ceiling (a shelf hung at the top of the wall) was out of reach. #762: the remake's room has
 * that ceiling line now (homes-feature.js shellLines), and such a line is still left out: the floor
 * resolve lifts feet onto a line up to 12 px over them (street-model.js resolveGround's snap), which
 * Glitch's swept collider never did, so a line just under the head's limit would set the head into
 * the ceiling band, and lines stepped up that way would carry it past the ceiling toward the attic.
 */
export const FURNITURE_HEADROOM = 111;

/**
 * #1346 & #1881: clean geometry overrides for furniture styles whose archived Glitch plats are
 * unfinished test slopes or missing altogether.
 * - Floor Hurdle (`furniture_roomdeco:402`, Lab Tier 1): replace sloped test lines with one flat bar.
 * - Octopus Sofa Base (`furniture_sofa:406`, Lab Tier 1): empty plats in catalog; matches `405` shifted 2 px up.
 * - Long Sofa Test (`furniture_sofa:577`, Lab Tier 1): empty plats in catalog; 3-segment U-shaped seat
 *   polyline across the flat middle (`-186..+186`, `y = -73`) and both angled wings (`±186..±264`, `y = -73..-45`).
 */
export const FURNITURE_PLAT_OVERRIDES = Object.freeze({
  'furniture_roomdeco:402': Object.freeze([
    Object.freeze([-18, -72, 58, -72, 0]),
  ]),
  'furniture_sofa:406': Object.freeze([
    Object.freeze([-88, -50, 88, -50, -1]),
  ]),
  'furniture_sofa:577': Object.freeze([
    Object.freeze([-264, -45, -186, -73, -1]),
    Object.freeze([-186, -73, 186, -73, -1]),
    Object.freeze([186, -73, 264, -45, -1]),
  ]),
  // #2183: Small Powder Blue Shelf (9701) matches Powder Blue Shelf (489)'s -27 plat height across its measured top.
  'furniture_shelf:9701': Object.freeze([
    Object.freeze([-61, -27, 60, -27, -1]),
  ]),
  // I825: the bench, footstool and side table cut from the old Large 4 house.
  ...GALLERY_FURNITURE_PLATS,
  // I1286: the Group Hall's table and bench and the Library's table.
  ...HALL_FURNITURE_PLATS,
});

/**
 * #1346: solid vertical barriers for placed furniture styles (art-relative px facing right).
 * Floor Hurdle (`furniture_roomdeco:402`) uses two outward-facing one-way barriers aligned with its
 * outer left and right uprights (`x: -30` blocks walking right into the hurdle, `x: 64` blocks
 * walking left into the hurdle, up to crossbar `yTop: -72`). Outward-facing walls keep the avatar
 * cleanly outside the frame on both sides while still letting an avatar walk out if placed inside
 * or landing short, and flipping mirrors both positions and `pc_perm` signs symmetrically.
 */
export const FURNITURE_BARRIERS = Object.freeze({
  'furniture_roomdeco:402': Object.freeze([
    Object.freeze({ x: -30, yTop: -72, pc_perm: -1 }),
    Object.freeze({ x: 64, yTop: -72, pc_perm: 1 }),
  ]),
});

/**
 * #1346: oblique floor pieces whose depth relative to the avatar flips across their barrier plane.
 * Floor Hurdle (`furniture_roomdeco:402`) leans from front-left to back-right when facing right:
 * approaching from the left (behind the angled bar) draws the hurdle in front of the avatar, while
 * approaching from the right (in front of the angled bar) or standing/jumping over the bar draws
 * the avatar in front of the hurdle. Flipping mirrors the plane cleanly.
 */
export const FURNITURE_DYNAMIC_DEPTH = Object.freeze({
  'furniture_roomdeco:402': Object.freeze({ splitX: 20, topY: -72 }),
});

/**
 * True when a placed piece dynamically switches between back and front furniture layers:
 * oblique pieces in FURNITURE_DYNAMIC_DEPTH (#1346) and standable floor pieces on the front
 * plat (#1362, so standing on their top plat draws the piece behind the avatar's feet).
 */
export function hasDynamicFurnitureDepth(item) {
  if (!item) return false;
  const id = cleanUpgradeId(item.classTsid, item.upgradeId);
  if (FURNITURE_DYNAMIC_DEPTH[id ? `${item.classTsid}:${id}` : item.classTsid]) return true;
  return item.slot === 'floor' && furnitureDrawsInFront(item) && piecePlatRows(item.classTsid, item.upgradeId).length > 0;
}

/**
 * PURE (#1346/#1362): whether a dynamic-depth piece should draw in the front furniture layer (over the
 * avatar) for an avatar at `(playerX, playerY)` in room space (room starting at `x0`).
 * Returns `null` for pieces without dynamic depth (caller falls back to `furnitureDrawsInFront`).
 */
export function furnitureDepthFront(item, playerX, playerY, x0 = 0, floorY = INTERIOR.floorY) {
  if (!item || !Number.isFinite(playerX) || !Number.isFinite(playerY)) return null;
  const id = cleanUpgradeId(item.classTsid, item.upgradeId);
  const spec = FURNITURE_DYNAMIC_DEPTH[id ? `${item.classTsid}:${id}` : item.classTsid];
  const s = pieceScale(item.classTsid, item.upgradeId);
  const dir = item.facingRight === false ? -1 : 1;
  if (spec) {
    const splitX = x0 + finite(item.x) + dir * spec.splitX * s;
    const topY = finite(item.y, floorY) + spec.topY * s;
    if (playerY <= topY + 6) return false;
    return dir === 1 ? playerX <= splitX : playerX >= splitX;
  }
  if (item.slot !== 'floor' || !furnitureDrawsInFront(item)) return null;
  const rows = piecePlatRows(item.classTsid, item.upgradeId);
  if (!rows.length) return null;
  const ix = x0 + finite(item.x);
  const iy = finite(item.y, floorY);
  for (const [ax1, ay1, ax2, ay2] of rows) {
    let x1 = ix + dir * ax1 * s;
    let y1 = iy + ay1 * s;
    let x2 = ix + dir * ax2 * s;
    let y2 = iy + ay2 * s;
    if (x1 > x2) [x1, y1, x2, y2] = [x2, y2, x1, y1];
    if (playerX < x1 - 16 || playerX > x2 + 16) continue;
    const t = x2 > x1 ? Math.max(0, Math.min(1, (playerX - x1) / (x2 - x1))) : 0;
    const platY = y1 + (y2 - y1) * t;
    // #1484: only flip behind the avatar when standing/jumping above the floor on an elevated top plat
    // (never flip low foreground seating behind an avatar walking along the floor line).
    if (platY < floorY - 8 && playerY < floorY - 4 && playerY <= platY + 6) return false;
  }
  return true;
}

/** One placed piece's lines, [x1, y1, x2, y2] from its art's bottom centre facing right (data rows). */
export function piecePlatRows(classTsid, upgradeId = '') {
  const id = cleanUpgradeId(classTsid, upgradeId);
  const override = FURNITURE_PLAT_OVERRIDES[id ? `${classTsid}:${id}` : classTsid];
  if (override) return override;
  const rows = FURNITURE_PLATS[classTsid];
  if (!rows) return [];
  return (id ? rows.upgrades?.[id] : rows.base) || [];
}

/** One placed piece's solid vertical barrier rows, facing right. */
export function pieceBarrierRows(classTsid, upgradeId = '') {
  const id = cleanUpgradeId(classTsid, upgradeId);
  return FURNITURE_BARRIERS[id ? `${classTsid}:${id}` : classTsid] || [];
}

/**
 * #1632: how far over its floor's walk line a front-row (`fg`) piece's lowest line point must be to stay
 * a line. In Glitch a seat stood only on its placement_set plats behind the walk line (an armchair's
 * seat 44 to 61 px over it), out of reach of the 15 px foot circle that rolls a walker onto a one-way
 * line (glitch-client AvatarPhysicsHandler.as solver 927-967, footCircle 657): you got on with a jump
 * or Sit. #1484's front row puts the seat 50 px lower, inside the remake's walking step (avatar-step.js
 * GROUND_SNAP 16, street-model.js resolveGroundY), so walking past climbed it. Lines lower than this
 * are left out; Sit reads the seat itself (sit-lie.js seatLines). The step plus 4 px.
 */
export const FRONT_STEP_CLEAR = 20;

/**
 * PURE: every placed piece's lines in `state` (a room's decor) in world px, the room starting at
 * world x `x0`: { id, x1, y1, x2, y2, pc_perm: -1, item_perm, furnitureId, reachOpen: true }, x1 <= x2.
 */
export function furniturePlatforms(state, x0 = 0, opts = null) {
  const out = [];
  const pods = roomPodsFor(state, opts?.bogStyle ?? null);
  const defaultMinY = INTERIOR.ceilingY + FURNITURE_HEADROOM;
  for (const item of Array.isArray(state?.placed) ? state.placed : []) {
    const rows = piecePlatRows(item.classTsid, item.upgradeId);
    if (!rows.length) continue;
    const s = pieceScale(item.classTsid, item.upgradeId);
    const dir = item.facingRight === false ? -1 : 1;
    const x = x0 + finite(item.x);
    const y = finite(item.y, INTERIOR.floorY);
    const pod = pods ? pods.nearest(item.x, item.y) : null;
    const minY = pod ? pod.ceilingY + FURNITURE_HEADROOM : defaultMinY;
    // #1632: a front-row piece's line within a step of the walk line is walked onto, never jumped to.
    const maxY = item.fg === true ? (pod ? pod.floorY : INTERIOR.floorY) - FRONT_STEP_CLEAR : Infinity;
    rows.forEach(([ax1, ay1, ax2, ay2, itemPerm = -1], i) => {
      let a = { x: Math.round(x + dir * ax1 * s), y: Math.round(y + ay1 * s) };
      let b = { x: Math.round(x + dir * ax2 * s), y: Math.round(y + ay2 * s) };
      if (a.x > b.x) [a, b] = [b, a];
      if (a.x === b.x || Math.min(a.y, b.y) < minY || Math.max(a.y, b.y) > maxY) return;
      out.push({ id: `${FURNITURE_LINE_PREFIX}${item.id}-${i}`, x1: a.x, y1: a.y, x2: b.x, y2: b.y, pc_perm: -1, item_perm: itemPerm === -1 ? -1 : 0, furnitureId: item.id, reachOpen: true });
    });
  }
  return out;
}

/** A line furniturePlatforms made. */
export function isFurnitureLine(line) {
  return String(line?.id || '').startsWith(FURNITURE_LINE_PREFIX);
}

/**
 * PURE (#1346): every placed piece's vertical barriers in `state` (a room's decor) in world px,
 * for `barriersScreen`: { id, x, y, h, pc_perm, item_perm, furnitureId }.
 */
export function furnitureBarriers(state, x0 = 0, floorY = INTERIOR.floorY, opts = null) {
  const out = [];
  const pods = roomPodsFor(state, opts?.bogStyle ?? null);
  const defaultMinY = INTERIOR.ceilingY + FURNITURE_HEADROOM;
  const baseFloor = Number.isFinite(Number(floorY)) ? Number(floorY) : INTERIOR.floorY;
  for (const item of Array.isArray(state?.placed) ? state.placed : []) {
    const rows = pieceBarrierRows(item.classTsid, item.upgradeId);
    if (!rows.length) continue;
    const s = pieceScale(item.classTsid, item.upgradeId);
    const dir = item.facingRight === false ? -1 : 1;
    const x = x0 + finite(item.x);
    const pod = pods ? pods.nearest(item.x, item.y) : null;
    const itemFloor = pod ? pod.floorY : baseFloor;
    const minY = pod ? pod.ceilingY + FURNITURE_HEADROOM : defaultMinY;
    const y = finite(item.y, itemFloor);
    rows.forEach((b, i) => {
      const wx = Math.round(x + dir * finite(b.x) * s);
      const top = Math.round(y + finite(b.yTop) * s);
      if (top < minY) return;
      const bot = b.yBot != null ? Math.round(y + finite(b.yBot) * s) : Math.max(Math.round(y) + 30, Math.round(itemFloor) + 30);
      const h = bot - top;
      if (h <= 0) return;
      out.push({
        id: `${FURNITURE_BARRIER_PREFIX}${item.id}-${i}`,
        x: wx,
        y: top,
        h,
        pc_perm: b.pc_perm == null ? null : dir * b.pc_perm,
        item_perm: b.item_perm ?? null,
        furnitureId: item.id,
      });
    });
  }
  return out;
}

/** A barrier furnitureBarriers made. */
export function isFurnitureBarrier(barrier) {
  return String(barrier?.id || '').startsWith(FURNITURE_BARRIER_PREFIX);
}

function finite(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function cleanKey(value) {
  return String(value || '').replace(/[^a-z0-9_]/gi, '').slice(0, 64);
}

/** Every home's swatches of `kind` by key: Glitch's (js/homes-catalog.js) and our own (js/greenhouse-wall.js, I887). */
const HOME_TEXTURES = new Map();
function homeTextures(kind) {
  if (!HOME_TEXTURES.has(kind)) HOME_TEXTURES.set(kind, Object.freeze(Object.assign(Object.create(null), HOME_TEXTURE_CONFIGS[TEXTURE_CONFIG_KEY[kind]], GREENHOUSE_TEXTURES[TEXTURE_CONFIG_KEY[kind]])));
  return HOME_TEXTURES.get(kind);
}

/**
 * Whether `key` is a swatch of `kind` for a room in `place`: the house's swatches anywhere, and in
 * your apartment ('apartment') its own Apt Suite ones too (js/apartment-style.js; inventions:
 * apartment-room-styles). Tier 4 testers (`labTier >= 4`) may also apply Apartment Suite, Group Hall,
 * and Library swatches inside their own House (`place === ''` or `place === 'house'`).
 */
function textureOk(kind, key, place = '', { includeLab = false, labTier = 0 } = {}) {
  const effTier = Number(labTier) > 0 ? Math.floor(Number(labTier)) : (includeLab ? 1 : 0);
  if (place === 'apartment' && isAptTexture(kind, key)) return true;
  if (place === 'hall' && isHallTexture(kind, key)) return true;
  if ((!place || place === 'house') && effTier >= 4) {
    if (isAptTexture(kind, key) || isHallTexture(kind, key) || isLibraryTexture(kind, key)) return true;
  }
  const row = homeTextures(kind)[key];
  const homeOk = Boolean(row && (effTier >= 1 || !row.labOnly));
  // The Library's room (lane library408): its own wall and ceiling only; its floor, its own or the homes'.
  if (place === 'library') return isLibraryTexture(kind, key) || (kind === 'floor' && homeOk);
  return homeOk;
}

export function textureConfig(kind, key) {
  return homeTextures(kind)[key] || APT_TEXTURES[TEXTURE_CONFIG_KEY[kind]]?.[key] || HALL_TEXTURES[TEXTURE_CONFIG_KEY[kind]]?.[key] || LIBRARY_TEXTURES[TEXTURE_CONFIG_KEY[kind]]?.[key] || null;
}

/**
 * A swatch's category heading. Some configs have none (the Rook Forest floor and ceiling, G400):
 * SwatchBagUI sorted them under CATEGORY_OTHER, "swatches have a null category need to be shown too!".
 */
export function textureCategory(row) {
  return String(row?.category || '').trim() || 'Other';
}

/** The swatches of `kind` in a room in `place`: in your apartment its own Apt Suite one first, then the house's. */
export function listTextures(kind, { place = '', includeLab = false, labTier = 0 } = {}) {
  const effTier = Number(labTier) > 0 ? Math.floor(Number(labTier)) : (includeLab ? 1 : 0);
  const all = Object.values(homeTextures(kind)).filter((row) => effTier >= 1 || !row.labOnly);
  const sorted = all.sort((a, b) => textureCategory(a).localeCompare(textureCategory(b)) || a.name.localeCompare(b.name));
  if (place === 'hall') return [...Object.values(HALL_TEXTURES[TEXTURE_CONFIG_KEY[kind]] || {}), ...sorted];
  if (place === 'library') return [...Object.values(LIBRARY_TEXTURES[TEXTURE_CONFIG_KEY[kind]] || {}), ...(kind === 'floor' ? sorted : [])];
  if (place === 'apartment') return [...Object.values(APT_TEXTURES[TEXTURE_CONFIG_KEY[kind]] || {}), ...sorted];
  if (effTier >= 4) {
    const cross = [
      ...Object.values(APT_TEXTURES[TEXTURE_CONFIG_KEY[kind]] || {}).map((r) => ({ ...r, category: r.category || 'Apartment Suite', labOnly: true, labTier: 4 })),
      ...Object.values(HALL_TEXTURES[TEXTURE_CONFIG_KEY[kind]] || {}).map((r) => ({ ...r, category: r.category || 'Group Hall', labOnly: true, labTier: 4 })),
      ...Object.values(LIBRARY_TEXTURES[TEXTURE_CONFIG_KEY[kind]] || {}).map((r) => ({ ...r, category: r.category || 'Library', labOnly: true, labTier: 4 })),
    ];
    const seen = new Set(sorted.map((r) => r.key));
    return [...sorted, ...cross.filter((r) => !seen.has(r.key))];
  }
  return sorted;
}

/** Valid interior cross-section frame styles on a house room (Tier 3 unlocks andra & firebog). */
export const DECOR_FRAME_STYLES = Object.freeze(['groddle', 'andra', 'firebog']);

/** #1342 (I495): one-time contractor fee (currants) to conceal the apartment's bare dangling bulb & wire. */
export const APT_ELECTRICAL_WORK_COST = 500;

/**
 * #1342 (I495): purchase the one-time "Conceal Bare Bulb (Electrical Work)" contractor upgrade for 500 currants.
 * Immediately hides the bare dangling bulb & wire and unlocks the free hide/show toggle anytime. PURE.
 */
export function buyApartmentElectricalWork(state, pc) {
  if (!state || state.place !== 'apartment') {
    return { ok: false, reason: 'not_apartment', msg: 'Electrical work applies to apartments.' };
  }
  if (state.electricalWorkOwned === true) {
    return { ok: false, reason: 'owned', msg: 'Electrical work is already installed in your apartment.' };
  }
  const purse = Number(pc?.currants) || 0;
  if (purse < APT_ELECTRICAL_WORK_COST) {
    return { ok: false, reason: 'currants', cost: APT_ELECTRICAL_WORK_COST, msg: `You need ${APT_ELECTRICAL_WORK_COST} currants for Conceal Bare Bulb (Electrical Work).` };
  }
  if (pc && typeof pc === 'object') {
    pc.currants = Math.max(0, purse - APT_ELECTRICAL_WORK_COST);
    noteCurrants(pc, -APT_ELECTRICAL_WORK_COST, 'home', { l: 'Electrical work' });
  }
  state.electricalWorkOwned = true;
  state.bareBulbHidden = true;
  return { ok: true, cost: APT_ELECTRICAL_WORK_COST, electricalWorkOwned: true, bareBulbHidden: true };
}

/**
 * #1342 (I495): free toggle to hide or show the bare ceiling lightbulb once electrical work is owned. PURE.
 */
export function toggleApartmentBareBulb(state, hidden = null) {
  if (!state || state.place !== 'apartment') {
    return { ok: false, reason: 'not_apartment', msg: 'Electrical work applies to apartments.' };
  }
  if (state.electricalWorkOwned !== true) {
    return { ok: false, reason: 'locked', cost: APT_ELECTRICAL_WORK_COST, msg: 'Buy Conceal Bare Bulb (Electrical Work) first.' };
  }
  const next = hidden == null ? !state.bareBulbHidden : Boolean(hidden);
  state.bareBulbHidden = next;
  return { ok: true, bareBulbHidden: next };
}

/** #1415 (I518): floor-standing low seating and small indoor decor eligible for opt-in foreground depth. */
export const FOREGROUND_OPT_IN_CLASSES = Object.freeze(new Set([
  'furniture_chair',
  'furniture_stool',
  'furniture_bench',
  'furniture_armchair',
  'furniture_loveseat',
  'furniture_sofa',
  'furniture_coffeetable',
  'furniture_sidetable',
  'furniture_table',
  'furniture_smallfrontfloordeco',
  'furniture_smallbackfloordeco',
  'furniture_tabledeco',
  'furniture_tablelamp',
  'furniture_floorlamp',
  'furniture_roomdeco',
]));

/** #1415 (I518): height cap (px) for generic `furniture_roomdeco` so tall pillars/walls stay behind avatars. */
export const FOREGROUND_ROOMDECO_MAX_H = 135;

/**
 * PURE (#1415 / I518): whether a placed piece may opt into the foreground depth layer (drawn in front
 * of avatars walking behind it). Floor-standing indoor seating and small decor only; never beds,
 * bookcases, cabinets, trophy cases, fireplaces, doors, machines, yard pieces, tabletop riders, or
 * tall room decorations (> 135 px).
 */
export function canForegroundFurniture(item) {
  if (!item || typeof item !== 'object') return false;
  const cls = cleanKey(item.classTsid);
  if (!cls || !FOREGROUND_OPT_IN_CLASSES.has(cls)) return false;
  const def = furnitureDef(cls);
  const slot = item.slot || def?.slot;
  if (slot !== 'floor' || item.on != null || item.builtInShelf === true || isYardPiece(item)) return false;
  if (cls === 'furniture_roomdeco') {
    const { h } = furnitureSize(cls, item.upgradeId || '', item);
    if (!(h > 0 && h <= FOREGROUND_ROOMDECO_MAX_H)) return false;
  }
  return true;
}

/** #1484: max px below a Bog pod's floorY for foreground-opted-in floor pieces (stays within bogPodAt). */
const BOG_FRONT_DEPTH_MAX = 32;

/**
 * PURE (#1484): world/room Y for a floor piece moved onto the `front` plat via opt-in Foreground depth,
 * clamped safely inside the room's front floor edge (`INTERIOR.floorFront`) or Bog pod floor bounds.
 */
export function foregroundFrontY(classTsid, upgradeId = '', pod = null) {
  if (pod) {
    const floorDelta = pod.floorY - INTERIOR.floorY;
    const raw = restY(classTsid, 'front', upgradeId) + floorDelta;
    return Math.round(Math.min(pod.floorY + BOG_FRONT_DEPTH_MAX, raw));
  }
  const raw = restY(classTsid, 'front', upgradeId);
  return Math.round(Math.min(INTERIOR.floorFront, raw));
}

/** PURE (#1484): default back-of-walk floor plat restored when turning opt-in Foreground depth OFF. */
function defaultBackPlat(classTsid) {
  const sets = standingSets(classTsid);
  if (sets.includes('chair')) return 'chair';
  return sets.find((s) => s !== 'front') || sets[0] || null;
}

/**
 * #1415 (I518) / #1484: toggle or set opt-in foreground depth (`fg: true`) on an eligible placed piece.
 * Turning foreground ON physically moves the piece forward onto `plat: 'front'` (clamped within room/pod
 * floor bounds); turning it OFF restores `plat` to `'chair'` (or the piece's default floor plat) and
 * shifts any tabletop riders by the exact delta. PURE.
 */
export function toggleForegroundFurniture(state, id, next = null, opts = null) {
  const item = itemById(state, id);
  if (!item) return { ok: false, reason: 'missing' };
  if (!canForegroundFurniture(item)) {
    return { ok: false, reason: 'not_eligible', msg: 'Only floor-standing seating and small decor can move to the foreground.' };
  }
  if (modelWaiting(state)) return { ok: false, reason: 'loading', msg: MODEL_TEXT.loading };
  const target = next == null ? item.fg !== true : Boolean(next);
  const pods = roomPodsFor(state, opts?.bogStyle ?? null);
  const pod = pods ? (pods.at(item.x, item.y) || pods.nearest(item.x, item.y)) : null;
  const prevX = item.x;
  const prevY = item.y;
  const { w, h } = furnitureSize(item.classTsid, item.upgradeId, item);
  const half = Math.ceil(w / 2);
  delete item.sink;
  if (target) {
    item.fg = true;
    item.plat = 'front';
    item.y = foregroundFrontY(item.classTsid, item.upgradeId, pod);
    item.x = pod
      ? podClearX(pod, item.x, half, item.y - h, item.y, { clearLadder: true })
      : horizontalClamp(state, item.classTsid, item.x, item.upgradeId, 'front', item);
  } else {
    delete item.fg;
    const backPlat = defaultBackPlat(item.classTsid);
    if (pod) {
      const floorDelta = pod.floorY - INTERIOR.floorY;
      const baseY = (backPlat ? restY(item.classTsid, backPlat, item.upgradeId) : INTERIOR.floorY) + floorDelta;
      const fit = podFloorFit(pod, item.classTsid, item.upgradeId, backPlat, baseY, h);
      if (fit.set) item.plat = fit.set;
      else delete item.plat;
      item.y = fit.y;
      item.x = podClearX(pod, item.x, half, item.y - h, item.y, { clearLadder: true });
    } else {
      if (backPlat) item.plat = backPlat;
      else delete item.plat;
      item.y = Math.round(backPlat ? restY(item.classTsid, backPlat, item.upgradeId) : INTERIOR.floorY);
      item.x = horizontalClamp(state, item.classTsid, item.x, item.upgradeId, backPlat, item);
    }
  }
  const dx = item.x - prevX;
  const dy = item.y - prevY;
  if (dx || dy) {
    for (const rider of riders(state, item.id)) {
      rider.x += dx;
      rider.y += dy;
    }
  }
  return { ok: true, item, fg: target };
}

/** #1356 (I500): classes that stay interactive outside Decorate mode even when Quiet Finished Decor is enabled. */
const FUNCTIONAL_DECOR_CLASSES = Object.freeze(new Set([
  'furniture_chair',
  'furniture_armchair',
  'furniture_bench',
  'furniture_stool',
  'furniture_sofa',
  'furniture_loveseat',
  'furniture_bed',
  'furniture_bookcase',
  'furniture_cabinet',
  'furniture_fireplace',
  'furniture_door',
  'furniture_rug',
  'furniture_floorlamp',
  'furniture_tablelamp',
  'furniture_walllamp',
  'furniture_ceilinglamp',
  'furniture_lamp',
  SNAP_FRAME_CLASS,
  HOUSE_RADIO_CLASS,
  REFRIGERATOR_CLASS,
]));

/**
 * PURE (#1356 / I500): whether a placed piece is functional (cabinets, refrigerators, lamps, seats/beds,
 * bookshelves, Snap frames, machines, doors, rugs/exits, fireplaces, display boxes, trophy cases) and
 * therefore stays interactive outside Decorate mode even when "Quiet finished decor" is enabled.
 */
export function isFunctionalDecor(row) {
  if (!row || !row.classTsid) return false;
  const cls = String(row.classTsid);
  if (FUNCTIONAL_DECOR_CLASSES.has(cls)) return true;
  if (isCabinetClass(cls) || isSdbClass(cls) || isTrophyCaseClass(cls)) return true;
  if (cls.startsWith('machine_') || cls.includes('craftybot') || cls.includes('refrigerator')) return true;
  if (isFireplace(row) || Boolean(ownLightOf(row)) || hasUnderLight(row)) return true;
  return false;
}

/** #1356 (I500): toggle or set "Quiet finished decor" on a home/room decor state. PURE. */
export function setQuietDecor(state, on = null) {
  if (!state || typeof state !== 'object') return { ok: false, reason: 'missing' };
  const next = on == null ? !state.quietDecor : Boolean(on);
  if (next) state.quietDecor = true;
  else delete state.quietDecor;
  return { ok: true, quietDecor: next };
}

/** Valid Froughtful Villa Bog Apartment interior layouts (#1324 / I496 / #1423 / I517). */
export const BOG_APARTMENT_LAYOUTS = Object.freeze(['twin', 'stacked', 'grand', 'loft', 'den']);

/** Free hide/show stock fixture keys for Froughtful Villa Bog Apartments. */
export const BOG_STOCK_FIXTURES = Object.freeze({
  rugs: 'bogHideRugs',
  lights: 'bogHideLights',
  logs: 'bogHideLogs',
  sign: 'bogHideSign', // #1780: the Exit sign on a ladder way out; the ladder stays
  shelves: 'bogHideShelves', // I581: the wall shelves (none may be holding anything)
  charms: 'bogHideCharms', // I581: the hanging charms
});

/** I581: the built-in wall shelves of `layout` a thing may stand on in this apartment: none while they are hidden. PURE. */
export function bogShelvesShown(state, layout) {
  return state?.bogHideShelves === true ? [] : bogBuiltInShelves(layout, state?.bogFixtures);
}

/** Free toggle to hide or show stock Bog Apartment fixtures (BOG_STOCK_FIXTURES). I581: the shelves only with nothing of yours on them. PURE but for `state`. */
export function toggleBogStockFixture(state, kind, hidden = null) {
  if (!state || state.place !== 'apartment') {
    return { ok: false, reason: 'not_apartment', msg: 'Stock fixture toggles apply to apartments.' };
  }
  const cleanKind = String(kind || '').trim().toLowerCase();
  const key = BOG_STOCK_FIXTURES[cleanKind];
  if (!key) {
    return { ok: false, reason: 'unknown', msg: 'Unknown Bottletree apartment fixture.' };
  }
  const next = hidden == null ? state[key] !== true : Boolean(hidden);
  if (next && cleanKind === 'shelves' && (state.placed || []).some((row) => row.builtInShelf === true)) {
    return { ok: false, reason: 'holding', msg: FIXTURE_TEXT.shelfHolds };
  }
  if (next) state[key] = true;
  else delete state[key];
  // #1572: the all-at-once lights toggle covers every pod, so no pod keeps its own any more.
  if (cleanKind === 'lights') delete state.bogHideLightPods;
  return { ok: true, kind: cleanKind, key, hidden: next };
}

/**
 * #1572 (Austin 2026-12-19, Explainer dec-19-evening-check call 11 A, ours): the built-in lights of one pod
 * hidden or shown ("This room"), kept as `bogHideLightPods[layout] = [podIds]`. `bogHideLights` stays the
 * all-at-once toggle and means every pod of every layout (so saves that hid all read the same): showing one
 * pod while it is set moves every other lantern pod into the per-pod lists, and hiding the last shown pod
 * turns it back into `bogHideLights` (normalizeBogHideLightPods). PURE but for `state`.
 */
export function toggleBogPodLights(state, layout, podId, hidden = null) {
  if (!state || state.place !== 'apartment') {
    return { ok: false, reason: 'not_apartment', msg: 'Stock fixture toggles apply to apartments.' };
  }
  if (!BOG_APARTMENT_LAYOUTS.includes(layout)) return { ok: false, reason: 'unknown_layout' };
  if (!bogLanternPods(layout).includes(podId)) return { ok: false, reason: 'no_lights', msg: 'This room has no stock lights.' };
  const was = bogHiddenLightPods(state, layout).includes(podId);
  const next = hidden == null ? !was : Boolean(hidden);
  if (next === was) return { ok: true, layout, podId, hidden: next, changed: false };
  if (state.bogHideLights === true) {
    delete state.bogHideLights;
    state.bogHideLightPods = Object.fromEntries(BOG_APARTMENT_LAYOUTS.map((l) => [l, bogLanternPods(l)]));
  }
  const pods = { ...(state.bogHideLightPods || {}) };
  const mine = new Set(pods[layout] || []);
  if (next) mine.add(podId);
  else mine.delete(podId);
  pods[layout] = [...mine];
  const clean = normalizeBogHideLightPods(pods);
  delete state.bogHideLightPods;
  if (clean === true) state.bogHideLights = true;
  else if (clean) state.bogHideLightPods = clean;
  return { ok: true, layout, podId, hidden: next, changed: true };
}

/**
 * #1572: a `bogHideLightPods` value cleaned: known layouts, their lantern pods only, each once, in the layout's
 * order. Returns null for none, or true when every lantern pod of every layout is hidden (that is bogHideLights).
 */
function normalizeBogHideLightPods(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  let full = true;
  for (const layout of BOG_APARTMENT_LAYOUTS) {
    const all = bogLanternPods(layout);
    const mine = Array.isArray(raw[layout]) ? all.filter((id) => raw[layout].includes(id)) : [];
    if (mine.length) out[layout] = mine;
    if (mine.length < all.length) full = false;
  }
  if (full) return true;
  return Object.keys(out).length ? out : null;
}

/** #1715: this layout's row of `state.bogFixtures` set (null or empty: the layout as drawn). */
function keepBogFixtures(state, layout, row) {
  const all = { ...(state.bogFixtures || {}) };
  if (row && Object.keys(row).length) all[layout] = row;
  else delete all[layout];
  if (Object.keys(all).length) state.bogFixtures = all;
  else delete state.bogFixtures;
}

/**
 * #1715: the placed piece a door standing at `door` (world: x, y its foot, w, h, podId, floorY) would push aside
 * in `layout`, or null. It is the test fitBogApartmentFurniture moves pieces by, so a door put only where this
 * says null never moves one, then or when the room loads.
 */
export function bogDoorBlocker(state, layout, door) {
  if (!door || door.ceilingExit) return null;
  const spec = bogStyleSpec(layout);
  const left = door.x - door.w / 2 - spec.x0;
  const right = door.x + door.w / 2 - spec.x0;
  const top = door.y - door.h - spec.y0;
  const bottom = Math.max(door.y, door.floorY) - spec.y0;
  const ids = new Set((state?.placed || []).map((row) => row.id));
  return (state?.placed || []).find((row) => {
    if ((row.on && ids.has(row.on)) || row.builtInShelf === true || isYardPiece(row)) return false;
    if ((bogPodAt(layout, row.x, row.y) || bogNearestPod(layout, row.x, row.y)).podId !== door.podId) return false;
    const { w, h } = furnitureSize(row.classTsid, row.upgradeId, row);
    const half = Math.ceil(w / 2);
    const y1 = row.slot === 'ceiling' ? row.y : row.y - h;
    return row.x + half > left && row.x - half < right && y1 + h > top && y1 < bottom;
  }) || null;
}

/** The built-in shelf (bogBuiltInShelves) a piece at room (x, y) rests on: the nearest one, or null with none. */
function shelfNearest(shelves, { x, y }) {
  let best = null;
  for (const s of shelves) {
    const cx = finite(x, (s.left + s.right) / 2);
    const d = Math.max(s.left - cx, 0, cx - s.right) + Math.abs(finite(y, s.top) - s.top);
    if (!best || d < best.d) best = { s, d };
  }
  return best?.s || null;
}

/** I601: the built-in shelves that differ between two `bogFixtures`: [{ id, shelf (as it was), dx, dy }]. */
function shelvesMoved(layout, before, after) {
  const now = new Map(bogBuiltInShelves(layout, after).map((s) => [s.id, s]));
  return bogBuiltInShelves(layout, before).map((shelf) => {
    const to = now.get(shelf.id);
    return { id: shelf.id, shelf, dx: to.left - shelf.left, dy: to.top - shelf.top };
  }).filter((m) => m.dx || m.dy);
}

/** The furniture standing on built-in shelf `id`, with what rests on it: its rows. */
function shelfPieces(state, shelves, id) {
  const ids = new Set((state.placed || []).map((row) => row.id));
  return (state.placed || [])
    .filter((row) => row.builtInShelf === true && !(row.on && ids.has(row.on)) && shelfNearest(shelves, row)?.id === id)
    .flatMap((row) => [row, ...riders(state, row.id)]);
}

/**
 * I601: the shelves have gone from where `before` had them to where `after` has them (two `bogFixtures`): the
 * furniture on each goes with it, and what rests on that. Returns the moves (shelvesMoved), for the caller to take
 * the items set down on them along (homes-feature.js carryOnShelves).
 */
export function carryBogShelves(state, layout, before, after) {
  const moves = shelvesMoved(layout, before, after);
  if (!moves.length) return moves;
  const shelves = bogBuiltInShelves(layout, before);
  const sets = moves.map((m) => [m, shelfPieces(state, shelves, m.id)]);
  for (const [m, rows] of sets) {
    for (const row of rows) {
      row.x += m.dx;
      row.y += m.dy;
    }
  }
  return moves;
}

/** The first piece on a shelf that would reach through the ceiling with the shelf at `spec`'s place for it, or null. */
function tooTallForShelf(state, layout, id, before, after) {
  const move = shelvesMoved(layout, before, after).find((m) => m.id === id);
  if (!move) return null;
  const spec = bogStyleSpec(layout, after);
  const pod = spec.pods.find((p) => (p.decor || []).some((d) => d.label === id));
  const room = pod.inner.y - spec.y0;
  return shelfPieces(state, bogBuiltInShelves(layout, before), id).find((row) => {
    const top = row.y - furnitureSize(row.classTsid, row.upgradeId, row).h + move.dy;
    // One already through its ceiling may go along level or lower.
    return top < room && move.dy < 0;
  }) || null;
}

const doorInTheWay = (row) => ({ ok: false, reason: 'blocked', id: row.id, msg: FIXTURE_TEXT.inTheWay(furnitureDef(row.classTsid)?.label || 'furniture') });

/**
 * #1715: leave this layout by a 'door' or a 'ladder'. A door goes in where it last stood, or at the nearest
 * spot with no furniture in it; with none, nothing changes. No piece of furniture moves. PURE but for `state`.
 */
export function setBogExit(state, layout, exit) {
  if (!state || state.place !== 'apartment' || !BOG_APARTMENT_LAYOUTS.includes(layout) || !FIXTURE_EXITS.includes(exit)) return { ok: false, reason: 'unknown' };
  const spec = bogStyleSpec(layout);
  const saved = state.bogFixtures?.[layout] || {};
  if (exitOf(spec, saved) === exit) return { ok: false, reason: 'same', exit };
  if (exit === 'ladder') {
    keepBogFixtures(state, layout, cleanLayoutFixtures(spec, { ...saved, exit }, bogPodFrameRow));
    return { ok: true, exit };
  }
  for (const door of doorSpots(spec, saved, bogPodFrameRow)) {
    const row = cleanLayoutFixtures(spec, { ...saved, exit, door }, bogPodFrameRow);
    if (bogDoorBlocker(state, layout, bogStyleSpec(layout, { [layout]: row || {} }).door)) continue;
    keepBogFixtures(state, layout, row);
    return { ok: true, exit };
  }
  return { ok: false, reason: 'no_room', msg: FIXTURE_TEXT.noDoorRoom };
}

/**
 * #1715: built-in `key` ('door', 'switch', 'light:<id>', I601 'shelf:<id>') let go with its middle at world (x, y):
 * it takes the nearest place it may have there. Returns { ok, spec (the layout with it there), msg }, and for a
 * shelf `carry` (carryBogShelves: the furniture on it has gone with it). `dryRun` only looks.
 */
export function moveBogFixture(state, layout, key, x, y, { dryRun = false } = {}) {
  if (!state || state.place !== 'apartment' || !BOG_APARTMENT_LAYOUTS.includes(layout)) return { ok: false, reason: 'unknown' };
  const row = dropFixture(bogStyleSpec(layout), state.bogFixtures?.[layout], key, x, y, bogPodFrameRow);
  if (!row) return { ok: false, reason: 'no_room', msg: FIXTURE_TEXT.noRoom };
  const spec = bogStyleSpec(layout, { [layout]: row });
  const hit = key === 'door' ? bogDoorBlocker(state, layout, spec.door) : null;
  if (hit) return { ...doorInTheWay(hit), spec };
  const before = state.bogFixtures || null;
  const tall = key.startsWith('shelf:') ? tooTallForShelf(state, layout, key.slice(6), before, { [layout]: row }) : null;
  if (tall) return { ok: false, reason: 'too_tall', id: tall.id, msg: FIXTURE_TEXT.tooTall(furnitureDef(tall.classTsid)?.label || 'furniture'), spec };
  if (dryRun) return { ok: true, spec };
  keepBogFixtures(state, layout, row);
  return { ok: true, spec, carry: carryBogShelves(state, layout, before, state.bogFixtures) };
}

/** One layout's saved row without built-in `key`. */
function withoutFixture(saved, key) {
  const next = { ...saved, lights: { ...(saved.lights || {}) }, shelves: { ...(saved.shelves || {}) } };
  if (key.startsWith('light:')) delete next.lights[key.slice(6)];
  else if (key.startsWith('shelf:')) delete next.shelves[key.slice(6)];
  else delete next[key];
  return next;
}

/**
 * #1715: built-in `key`, or with none all of them, back where the layout has it (the way out chosen stays). The
 * door only when nothing stands there now, and nothing where another built-in thing is; the rest go back either way.
 * A shelf takes what stands on it along (`carry`, as moveBogFixture).
 */
export function resetBogFixtures(state, layout, key = null) {
  const before = state?.bogFixtures || null;
  const saved = before?.[layout];
  if (!saved) return { ok: false, reason: 'same', msg: FIXTURE_TEXT.allHome };
  const spec = bogStyleSpec(layout);
  const specOf = (row) => bogStyleSpec(layout, { [layout]: row });
  let next = saved;
  let left = key ? [key] : [
    ...Object.keys(saved.lights || {}).map((id) => `light:${id}`), 'switch', 'door',
    ...Object.keys(saved.shelves || {}).map((id) => `shelf:${id}`),
  ];
  // Round again while one going back makes room for another.
  let hit = null;
  for (let tries = left.length; tries > 0 && left.length; tries -= 1) {
    hit = null;
    left = left.filter((k) => {
      const row = withoutFixture(next, k);
      const blocker = k === 'door' && saved.door && exitOf(spec, saved) === 'door' ? bogDoorBlocker(state, layout, specOf(row).door) : null;
      const other = blocker || k === 'switch' || k.startsWith('light:') ? null : putBackBlocker(specOf(next), specOf(row), k);
      if (!blocker && !other) {
        next = row;
        return false;
      }
      hit = blocker ? doorInTheWay(blocker) : { ok: false, reason: 'blocked', msg: FIXTURE_TEXT.inTheWay(fixtureName(other)) };
      return true;
    });
  }
  const row = cleanLayoutFixtures(spec, next, bogPodFrameRow);
  const changed = JSON.stringify(row || {}) !== JSON.stringify(saved);
  if (changed) keepBogFixtures(state, layout, row);
  const carry = changed ? carryBogShelves(state, layout, before, state.bogFixtures) : [];
  if (hit) return { ...hit, changed, carry };
  return changed ? { ok: true, carry } : { ok: false, reason: 'same', msg: FIXTURE_TEXT.allHome };
}

/**
 * #1395: clamp `x` inside a Bog pod's `[left + half, right - half]` and nudge clear of the pod's
 * exit doorway (`pod.door`) and floor-hole ladder (`pod.ladderX`, when `clearLadder`) when possible.
 * Shared by `snapPlacement` and `fitBogApartmentFurniture` so placements stay 100% idempotent. PURE.
 */
function podClearX(pod, rawX, half, top, bottom, { clearLadder = false, slot = 'floor' } = {}) {
  // A model home's room: on its own floor or walls, off every door and stairs (js/model-home-rooms.js modelRoomX).
  const modelX = modelPodX(pod, rawX, { half, slot, top, bottom });
  if (modelX !== undefined) return modelX;
  // Call 182: where a pod's floor stops short of its wall (bog-apartment.js standLeft / standRight), a piece's
  // middle stays on the floor; its edges may still reach past toward the wall.
  const minX = Math.max(pod.left + half, pod.standLeft ?? -Infinity);
  const maxX = Math.min(pod.right - half, pod.standRight ?? Infinity);
  if (minX > maxX) return Math.round((pod.left + pod.right) / 2);
  const x = Math.round(Math.max(minX, Math.min(maxX, finite(rawX, (pod.left + pod.right) / 2))));
  const pad = 4;
  const doorBlock = pod.door && bottom > pod.door.top && top < pod.door.bottom
    ? { left: pod.door.left, right: pod.door.right, pad }
    : null;
  const ladderBlock = clearLadder && pod.ladderX != null
    ? { left: pod.ladderX - (pod.ladderHalf || 29), right: pod.ladderX + (pod.ladderHalf || 29), pad }
    : null;

  const solve = (blocks) => {
    if (!blocks.length) return x;
    const hit = blocks.some((b) => x + half > b.left && x - half < b.right);
    if (!hit) return x;
    const sorted = blocks
      .map((b) => [b.left - b.pad, b.right + b.pad])
      .sort((a, b) => a[0] - b[0]);
    const free = [];
    let cur = pod.left;
    for (const [bl, br] of sorted) {
      if (bl > cur) free.push([cur, Math.min(bl, pod.right)]);
      cur = Math.max(cur, br);
    }
    if (cur < pod.right) free.push([cur, pod.right]);
    let best = null;
    let bestDist = Infinity;
    for (const [fl, fr] of free) {
      const lo = Math.max(Math.ceil(fl + half), Math.ceil(minX));
      const hi = Math.min(Math.floor(fr - half), Math.floor(maxX));
      if (lo > hi) continue;
      const cand = Math.max(lo, Math.min(hi, x));
      const d = Math.abs(cand - x);
      if (d < bestDist || (d === bestDist && cand < best)) {
        bestDist = d;
        best = cand;
      }
    }
    return best;
  };

  const both = [doorBlock, ladderBlock].filter(Boolean);
  const solvedAll = solve(both);
  if (solvedAll != null) return solvedAll;
  if (doorBlock && ladderBlock) {
    const solvedDoor = solve([doorBlock]);
    if (solvedDoor != null) return solvedDoor;
  }
  if (doorBlock && x + half > doorBlock.left && x - half < doorBlock.right) {
    const roomL = pod.door.left - pod.left;
    const roomR = pod.right - pod.door.right;
    return roomR > roomL ? maxX : minX;
  }
  return x;
}

/**
 * #1395: ensure a floor piece fits cleanly inside a Bog pod's height (including tall pieces like
 * `glitchmas_tree` h=243 and tall cabinets) without poking above the pod ceiling when a forward
 * plat or gentle floor shift keeps its feet on that pod's floor. Shared by `snapPlacement` and
 * `fitBogApartmentFurniture`. PURE.
 */
function podFloorFit(pod, classTsid, upgradeId, set, y, h) {
  const floorDelta = pod.floorY - INTERIOR.floorY;
  if (y - h >= pod.ceilingY) return { set, y: Math.round(y) };
  const sets = standingSets(classTsid);
  const ordered = STANDING_ORDER.filter((s) => sets.includes(s));
  for (const s of ordered) {
    const candY = restY(classTsid, s, upgradeId) + floorDelta;
    if (candY - h >= pod.ceilingY) return { set: s, y: Math.round(candY) };
  }
  if (ordered.includes('front')) {
    return { set: 'front', y: Math.round(restY(classTsid, 'front', upgradeId) + floorDelta) };
  }
  const foot = footPx(classTsid, upgradeId);
  const maxY = pod.floorY + Math.max(PLAT_DEPTH.front, -foot);
  return { set, y: Math.round(Math.max(y, Math.min(pod.ceilingY + h, maxY))) };
}

/** A wall piece's foot in one of a home's rooms: `y` kept over the wall's foot, its art under WALL_PLAT's top and the ceiling. */
function podWallY(pod, h, y, fallback = null) {
  const bottom = pod.floorY - INTERIOR.wallMarginBottom;
  const top = Math.min(bottom, Math.max(pod.floorY - WALL_PLAT.rise - WALL_PLAT.planeHeight + h, pod.ceilingY + h + 6));
  return Math.round(Math.max(top, Math.min(bottom, finite(y, fallback ?? (top + bottom) / 2))));
}

/**
 * What a model home's rooms ask of a piece (js/model-home-rooms.js modelNearestRoom): its half width, its slot, and
 * its picture's top and bottom in a room when let go at `y`, or null in one too low for it.
 */
function podFit(classTsid, upgradeId = '', size = null, y = null) {
  const slot = furnitureDef(classTsid)?.slot || 'floor';
  const { w, h } = furnitureSize(classTsid, upgradeId, size);
  const set = standingSets(classTsid)[0] || null;
  const box = (pod) => {
    if (slot === 'ceiling') return pod.ceilingY + h > pod.floorY ? null : { top: pod.ceilingY, bottom: pod.ceilingY + h };
    if (slot === 'wall') {
      const foot = podWallY(pod, h, y);
      return foot - h < pod.ceilingY ? null : { top: foot - h, bottom: foot };
    }
    const delta = pod.floorY - INTERIOR.floorY;
    const base = (set ? restY(classTsid, set, upgradeId) : INTERIOR.floorY) + delta;
    const foot = slot === 'floor' ? podFloorFit(pod, classTsid, upgradeId, set, base, h).y : Math.round(base);
    return foot - h < pod.ceilingY ? null : { top: foot - h, bottom: foot };
  };
  return { half: Math.ceil(w / 2), slot, box };
}

/**
 * #1375 / #1395 (R57): clamp and re-settle placed pieces across ALL pods of the active Froughtful
 * Villa Bog Apartment layout, preserving pieces that already fit cleanly inside ANY pod while
 * clamping migrated or out-of-bounds pieces into the nearest valid pod and clearing `spec.door`
 * and pod ladder holes when possible. Tabletop/stacked riders move with their host. Mutates
 * `state.placed` in place and returns how many pieces moved. PURE.
 */
export function fitBogApartmentFurniture(state, style = state?.bogLayout) {
  if (!state || !Array.isArray(state.placed) || !state.placed.length) return 0;
  if (isModelDecor(state)) return fitModelHomeFurniture(state);
  return fitPodFurniture(state, roomPodsFor(state, BOG_APARTMENT_LAYOUTS.includes(style) ? style : 'twin'));
}

/**
 * A model home's furniture (`place: 'model'`) kept in its rooms, as a Bog apartment's: each piece on the floor, wall
 * or ceiling of the room it is in, off the doors, and its built-in closet (js/estate-closet.js) in its place. 0, and nothing moves, while its rooms are not known. PURE but for `state`.
 */
export function fitModelHomeFurniture(state) {
  const pods = isModelDecor(state) ? roomPodsFor(state) : null;
  if (!pods) return 0;
  keepEstateCloset(state, modelHomeOf(state.layout)?.closet);
  return fitPodFurniture(state, pods);
}

/**
 * The address decides a model home's layout (its saved row only names it, for a load before the street is known): set
 * it, and fit what stands there to its rooms. Returns { ok, layout, moved }. PURE but for `state`.
 */
export function setModelHomeLayout(state, layout) {
  const name = cleanModelLayout(layout);
  if (!isModelDecor(state) || !name) return { ok: false, reason: 'unknown' };
  state.layout = name;
  const moved = fitModelHomeFurniture(state);
  return { ok: true, layout: name, moved: moved + reseatRiders(state) };
}

/** Every piece in `state` fitted to `pods` (js/room-pods.js), riders with their host. Returns how many moved. */
function fitPodFurniture(state, pods) {
  const byId = new Map(state.placed.map((row) => [row.id, row]));
  const hosts = state.placed.filter((row) => !row.on || !byId.has(row.on));
  const moved = new Map();
  let count = 0;

  for (const row of hosts) {
    if (isYardPiece(row) || isEstateCloset(row)) continue;
    const before = { x: row.x, y: row.y };
    const { w, h } = furnitureSize(row.classTsid, row.upgradeId, row);
    const half = Math.ceil(w / 2);
    const pod = pods.kind === MODEL_PLACE
      ? pods.nearest(row.x, row.y, podFit(row.classTsid, row.upgradeId, row, row.y)) || pods.nearest(row.x, row.y)
      : pods.at(row.x, row.y) || pods.nearest(row.x, row.y);
    const floorDelta = pod.floorY - INTERIOR.floorY;

    // 1. Vertical fit to this pod's ceiling, wall, rug, or floor height.
    if (row.slot === 'ceiling') {
      row.y = pod.ceilingY;
    } else if (row.slot === 'wall') {
      row.y = podWallY(pod, h, row.y, pod.floorY - INTERIOR.wallMarginBottom);
    } else if (row.slot === 'rug') {
      row.y = Math.round(restY(row.classTsid, 'rug', row.upgradeId) + floorDelta);
    } else if (row.slot === 'floor') {
      if (row.builtInShelf === true) {
        const shelf = pods.kind === 'bog' ? shelfNearest(bogShelvesShown(state, pods.style).filter((s) => s.podId === pod.podId), row) : null;
        // I450: a small decoration on it stands on its measured top (one that no longer fits there goes to the floor).
        const deco = smallDecoBase(row.classTsid, row.upgradeId);
        const spot = shelf && deco ? shelfSpot(shelf, deco, row.facingRight === false) : null;
        if (spot) {
          row.x = Math.max(spot.x1, Math.min(spot.x2, Math.round(finite(row.x, spot.x1))));
          row.y = spot.y;
          delete row.plat;
          delete row.sink;
          moved.set(row.id, { dx: row.x - before.x, dy: row.y - before.y });
          if (row.x !== before.x || row.y !== before.y) count += 1;
          continue;
        }
        if (shelf && !deco) {
          row.x = Math.round(Math.max(shelf.left, Math.min(shelf.right, finite(row.x, (shelf.left + shelf.right) / 2))));
          row.y = shelf.top;
          delete row.plat;
          delete row.sink;
          const dx = row.x - before.x;
          const dy = row.y - before.y;
          moved.set(row.id, { dx, dy });
          if (dx || dy) count += 1;
          continue;
        }
        delete row.builtInShelf;
      }
      if (row.fg === true && canForegroundFurniture(row)) {
        row.plat = 'front';
        delete row.sink;
        row.y = foregroundFrontY(row.classTsid, row.upgradeId, pod);
      } else {
        const sets = standingSets(row.classTsid);
        const relY = finite(row.y, pod.floorY) - floorDelta;
        const set = sets.length ? (sets.includes(row.plat) ? row.plat : nearestStandSet(row.classTsid, relY, row.upgradeId)) : null;
        const baseY = (set ? restY(row.classTsid, set, row.upgradeId) + frontSink(row, set) : INTERIOR.floorY) + floorDelta;
        const fit = podFloorFit(pod, row.classTsid, row.upgradeId, set, baseY, h);
        if (fit.set) row.plat = fit.set;
        else delete row.plat;
        if (!frontSink(row, fit.set)) delete row.sink;
        row.y = fit.y;
      }
    }

    // 2. Horizontal clamp inside this pod's inner walls, clearing exit door and ladder hole when possible.
    const top = row.slot === 'ceiling' ? row.y : row.y - h;
    const bottom = row.slot === 'ceiling' ? row.y + h : row.y;
    row.x = podClearX(pod, row.x, half, top, bottom, { clearLadder: row.slot === 'floor', slot: row.slot });

    const dx = row.x - before.x;
    const dy = row.y - before.y;
    moved.set(row.id, { dx, dy });
    if (dx || dy) count += 1;
  }

  // Riders (tabletop decor, stacked blocks) follow their host.
  let progress = true;
  while (progress) {
    progress = false;
    for (const row of state.placed) {
      if (!row.on || moved.has(row.id) || !moved.has(row.on)) continue;
      const d = moved.get(row.on);
      row.x += d.dx;
      row.y += d.dy;
      moved.set(row.id, d);
      if (d.dx || d.dy) count += 1;
      progress = true;
    }
  }
  return count;
}

/** Switch the owner's Froughtful Villa Bog Apartment layout ('twin' | 'stacked' | 'grand' | 'loft' | 'den'). */
export function setBogApartmentLayout(state, layout) {
  if (!state || state.place !== 'apartment') {
    return { ok: false, reason: 'not_apartment', msg: 'Bottletree apartment layouts apply to apartment rooms.' };
  }
  const key = String(layout || '').trim().toLowerCase();
  if (!BOG_APARTMENT_LAYOUTS.includes(key)) {
    return { ok: false, reason: 'unknown', msg: 'Unknown Bottletree apartment layout.' };
  }
  if (state.bogLayout === key) return { ok: false, reason: 'same', bogLayout: key };
  state.bogLayout = key;
  const moved = fitBogApartmentFurniture(state, key);
  return { ok: true, bogLayout: key, moved };
}

export function setHomeFrameStyle(state, style, { labTier = 0 } = {}) {
  if (!state || state.layout === 'tower' || state.place) return { ok: false, reason: 'not_house', msg: 'Interior frame styles apply to house rooms.' };
  const key = String(style || '').trim().toLowerCase();
  if (!DECOR_FRAME_STYLES.includes(key)) return { ok: false, reason: 'unknown', msg: 'Unknown frame style.' };
  if (key !== 'groddle' && (Number(labTier) || 0) < 3) {
    return { ok: false, reason: 'locked', msg: 'Andra and Firebog interior frames unlock at Tester Tier 3 (250+ pts).' };
  }
  const current = state.frameStyle || 'groddle';
  if (current === key) return { ok: false, reason: 'same' };
  if (key === 'groddle') delete state.frameStyle;
  else state.frameStyle = key;
  return { ok: true, frameStyle: key };
}

export function defaultTexture(kind, place = '') {
  if (place === 'apartment') return APT_STYLE[kind];
  if (place === 'hall') return HALL_STYLE[kind];
  if (place === 'library') return LIBRARY_STYLE[kind];
  return {
    wall: HOME_LIMITS.START_TEXTURE_WALL,
    floor: HOME_LIMITS.START_TEXTURE_FLOOR,
    ceiling: HOME_LIMITS.START_TEXTURE_CEILING,
  }[kind];
}

/*
 * Nudgery III, Steward (ours, js/home-steward.js): a small decoration's tilt and a room's saved
 * layouts, kept with the room so visitors see the same.
 */
/** Tilt: degrees a step and the most either way. */
export const TILT_STEP = 2;
export const TILT_MAX = 8;
/** Saved layouts a room keeps, and a layout's name's length. */
export const LAYOUT_SLOTS = 3;
export const LAYOUT_NAME_MAX = 24;

/** A tilt as kept: a whole even number of degrees within TILT_MAX, 0 for none. */
export function cleanTilt(v) {
  const n = Math.round(Number(v) / TILT_STEP) * TILT_STEP;
  if (!Number.isFinite(n)) return 0;
  return Math.max(-TILT_MAX, Math.min(TILT_MAX, n)) || 0;
}

/** A layout's name, cleaned ('' when it has none). */
export function cleanLayoutName(name) {
  return String(name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, LAYOUT_NAME_MAX);
}

/** A room's saved layouts as kept: LAYOUT_SLOTS slots, each null or { name, rows: { id: fields } }; [] for none. */
export function normalizeLayouts(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const out = [];
  for (let i = 0; i < LAYOUT_SLOTS; i++) {
    const slot = list[i];
    if (!slot || typeof slot !== 'object' || !slot.rows || typeof slot.rows !== 'object') {
      out.push(null);
      continue;
    }
    const rows = {};
    for (const [id, v] of Object.entries(slot.rows).slice(0, 400)) {
      if (!/^\d{1,9}$/.test(id) || !v || typeof v !== 'object') continue;
      const x = Math.round(Number(v.x));
      const y = Math.round(Number(v.y));
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const row = { x, y, facingRight: v.facingRight !== false, z: Math.round(Number(v.z)) || 0 };
      if (Number.isFinite(Number(v.on)) && Number(v.on) > 0) row.on = Math.floor(Number(v.on));
      if (typeof v.plat === 'string' && v.plat && v.plat.length <= 64) row.plat = v.plat;
      const tilt = cleanTilt(v.tilt);
      if (tilt) row.tilt = tilt;
      if (v.fg === true) row.fg = true;
      if (cleanOver(v.over)) row.over = v.over;
      rows[id] = row;
    }
    out.push({ name: cleanLayoutName(slot.name) || `Layout ${i + 1}`, rows });
  }
  return out.some(Boolean) ? out : [];
}

function normalizePlaced(row) {
  const classTsid = cleanKey(row?.classTsid);
  const def = furnitureDef(classTsid);
  if (!def) return null;
  const out = {
    id: Math.max(1, Math.floor(finite(row?.id, 0))),
    classTsid,
    slot: def.slot,
    x: Math.round(finite(row?.x, 400)),
    y: Math.round(finite(row?.y, INTERIOR.floorY)),
    facingRight: row?.facingRight !== false,
    z: Math.round(finite(row?.z, 0)),
    on: Number.isFinite(Number(row?.on)) && Number(row.on) > 0 ? Math.floor(Number(row.on)) : null,
  };
  // #1411: piece resting on a built-in Bog Apartment wall_shelf1 keeps its shelf flag (on stays null).
  if (row?.builtInShelf === true && out.slot === 'floor' && !out.on) out.builtInShelf = true;
  // G1136: the plat a floor piece stands on (fitPlacements puts it there, or on the nearest plat).
  if (out.slot === 'floor' && !out.on && !out.builtInShelf && standingSets(classTsid).includes(row?.plat)) out.plat = row.plat;
  // #1984: a wall piece drawn over the floor furniture it hangs across (restackFurniture).
  if (out.slot === 'wall' && cleanOver(row?.over)) out.over = row.over;
  // I1278: the number others knew it by before it was sent to this floor (js/home-piece-floor.js pieceSentOn).
  if (Number.isInteger(row?.was) && row.was > 0 && row.was < 100000000) out.was = row.was;
  // Nudgery III (ours, js/home-steward.js): a small decoration's lean.
  const tilt = cleanTilt(row?.tilt);
  if (tilt) out.tilt = tilt;
  if (out.plat && frontSink(row, out.plat)) out.sink = frontSink(row, out.plat);
  copyStyle(row, out);
  if (isSdbClass(classTsid) && row?.display?.classTsid) {
    const count = Math.max(0, Math.min(SDB_COUNT_MAX, Math.floor(finite(row.display.count, 0))));
    if (count > 0) out.display = { classTsid: cleanKey(row.display.classTsid), count };
    // #922: a tool's box keeps each tool's own wear (js/home-storage.js displayCopies).
    if (out.display && displayKeepsCopies(out.display.classTsid)) out.display.points = displayCopies({ count, points: Array.isArray(row.display.points) ? row.display.points : [] });
    // #1055: and each copy's own words (js/home-storage.js displayTags).
    if (out.display && displayKeepsWords(out.display.classTsid)) {
      const tags = displayTags({ count, tags: Array.isArray(row.display.tags) ? row.display.tags : [] });
      if (tags?.some((t) => t != null)) out.display.tags = tags;
    }
  }
  // Ticket 51 (G404, js/home-storage.js): a box's selling price, and a cabinet's slots. A save from
  // before either has none, and the box is not selling, the cabinet empty.
  if (sdbSells(classTsid)) {
    const price = Math.floor(finite(row?.price, 0));
    if (price > 0 && price <= SDB_PRICE_MAX) out.price = price;
    if (row?.selling === true && out.display && out.price) out.selling = true;
    // I1217: what a sold-out box sold, for its faint picture alone (js/home-storage.js sdbSoldOut).
    if (sdbSoldOut(row)) out.soldOut = sdbSoldOut(row);
    // I845: and the seller's few words with it, while it sells.
    if (out.selling && keptSlip(row?.slip)) out.slip = keptSlip(row.slip);
  }
  if (isCabinetClass(classTsid) && Array.isArray(row?.contents) && row.contents.some(Boolean)) {
    out.contents = normalizeContents(classTsid, row.contents, (c) => stackMaxOf(c));
    if (!out.contents.some(Boolean)) delete out.contents;
  }
  // I1324: its Use for making switch, off unless its owner put it on (js/making-larder.js). A Refrigerator has none.
  if (row?.making === true && isCabinetClass(classTsid) && !isFoodOnlyCabinet(classTsid)) out.making = true;
  // #897: the Snap a Snap Frame shows (its id at the site; js/snap-frame.js), kept with the house.
  if (classTsid === SNAP_FRAME_CLASS) {
    const snap = cleanSnapId(row?.snap);
    if (snap) out.snap = snap;
    // I342: which part of the Snap it shows (Fit in the frame), kept with the house so visitors see the same.
    const fit = cleanFit(row?.fit);
    if (fit) out.fit = fit;
    // I510, #1969: a Snap Frame's shape ('landscape' is the default and keeps nothing; 'portrait' and 'square' are kept).
    const shape = cleanFrameOrientation(row?.orientation);
    if (shape !== 'landscape') out.orientation = shape;
  }
  // #1380 (I507): diagonal angle (-1 Angled Left, 1 Angled Right) on placed room divider screens.
  const screenAngle = cleanScreenAngle(row?.angle);
  if (screenAngle !== 0 && isRoomDividerScreen(classTsid, out.upgradeId)) out.angle = screenAngle;
  // G1375: a Glitchmas Tree keepsake's lights (js/glitchmas-keepsake.js), kept with the house.
  if (classTsid === KEEPSAKE_CLASS && row?.lit === true) out.lit = true;
  if (classTsid === KEEPSAKE_CLASS && row?.strung === true) out.strung = true;
  // #1881 (ours, js/giant-crests.js): a Giant's crest that holds that Giant's Icon.
  if (row?.imbued === true && crestGiant(out)) out.imbued = true;
  // #1152 (ours, js/home-lights.js): a light's dimmer level and a shelf's under-shelf light, kept with the house.
  copyLightSettings(row, out);
  // #1539 (ours, js/home-light-switch.js): a Light Switch's wires (the lamps' ids it works), kept with the house.
  copyWires(row, out);
  // #1173 (ours, js/home-fireplace.js): a Fireplace's fire, lit or out, kept with the house.
  copyFireSetting(row, out);
  // #1189 (ours, js/home-campfire.js): a piece out in the yard keeps its spot there (room x, the yard's ground)
  // and its own style for indoors (`indoorStyle`: a Fireplace out there wears its Camp Fire Pit); a style that
  // may not stand outdoors (changed by hand) comes back into the room in its own style (fitPlacements).
  if (row?.yard === true && out.slot === 'floor') {
    const own = typeof row.indoorStyle === 'string' ? cleanUpgradeId(classTsid, row.indoorStyle) : null;
    if (outdoorStyle(classTsid, out.upgradeId)) {
      out.yard = true;
      out.on = null;
      delete out.plat;
      if (own != null && own !== (out.upgradeId || '')) out.indoorStyle = own;
    } else if (own != null) {
      if (own) out.upgradeId = own;
      else delete out.upgradeId;
    }
  }
  // G683: a 2011 trophy case's trophies on show (js/old-house-storage.js).
  if (isTrophyCaseClass(classTsid) && Array.isArray(row?.trophies)) {
    const trophies = normalizeCaseTrophies(classTsid, row.trophies);
    if (trophies.some(Boolean)) out.trophies = trophies;
  }
  // #1415 (I518) / #1484: opt-in foreground depth layer for eligible indoor floor seating and small decor.
  if (row?.fg === true && canForegroundFurniture(out)) {
    out.fg = true;
    out.plat = 'front';
  }
  return out;
}

/** G358: copy a piece's upgrade (upgrade_id, upgrade_history) onto `to`, cleaned. */
function copyStyle(from, to) {
  const id = cleanUpgradeId(to.classTsid, from?.upgradeId);
  const history = cleanHistory(from?.upgradeHistory);
  if (id) to.upgradeId = id;
  else delete to.upgradeId;
  if (history.length) to.upgradeHistory = history;
  else delete to.upgradeHistory;
  return to;
}

/** A stored piece that carries an upgrade or its history. */
function isStyled(row) {
  return Boolean(row?.upgradeId || row?.upgradeHistory?.length);
}

/**
 * Upgraded pieces in storage for one class (G358), never more than the class's
 * stored count: whatever took pieces out of `storage` without this module
 * takes them from the end of the list.
 */
export function storedStyles(state, classTsid) {
  if (!state.styles || typeof state.styles !== 'object') state.styles = {};
  const list = Array.isArray(state.styles[classTsid]) ? state.styles[classTsid] : [];
  const n = Math.max(0, Math.floor(finite(state.storage?.[classTsid], 0)));
  if (list.length > n) list.length = n;
  if (list.length) state.styles[classTsid] = list;
  else delete state.styles[classTsid];
  return list;
}

/** Kept in furniture storage but never offered from it: the Light Switch is always ready (it comes with the home). */
const NEVER_OFFERED = Object.freeze(new Set([LIGHT_SWITCH_CLASS, HOUSE_RADIO_CLASS, KEEPSAKE_CLASS]));

/**
 * What furniture storage could hand to a trade or a shrine beside the pack: { [class]: { plain, styled } }.
 * Only `plain` pieces leave: a pack piece is a class and a count (nothing in the pack, a trade or the
 * site's ledger carries a style), so an upgraded piece would lose what was paid for it. `styled` is there
 * for the window to say so. Whether a class may go at all is the taker's own pack rule (js/trade.js
 * untradeableReason, js/shrines.js quoteShrineDonation). Ours: offering straight from storage.
 */
export function storedGoods(state) {
  const out = {};
  for (const [cls, n] of Object.entries(state?.storage || {})) {
    const count = Math.max(0, Math.floor(finite(n, 0)));
    if (!count || NEVER_OFFERED.has(cls) || !(FURNITURE_CATALOG[cls] || cls === REFRIGERATOR_CLASS)) continue;
    const styled = storedStyles(state, cls).length;
    out[cls] = { plain: count - styled, styled };
  }
  return out;
}

/** Take `n` plain pieces of a class out of storage: all of them or none. True when taken. */
export function takeStored(state, classTsid, n = 1) {
  const count = Math.floor(finite(n, 0));
  if (count < 1 || !((storedGoods(state)[classTsid]?.plain || 0) >= count)) return false;
  state.storage[classTsid] -= count;
  if (state.storage[classTsid] <= 0) delete state.storage[classTsid];
  return true;
}

function normalizeStyles(seed, storage) {
  const out = {};
  for (const [cls, rows] of Object.entries(seed && typeof seed === 'object' ? seed : {})) {
    const key = cleanKey(cls);
    if (!isFurniture(key) || !Array.isArray(rows)) continue;
    const list = rows.slice(0, storage[key] || 0)
      .map((row) => copyStyle(row, { classTsid: key }))
      .filter(isStyled)
      .map(({ classTsid, ...rest }) => rest);
    if (list.length) out[key] = list;
  }
  return out;
}

export function normalizeHomeDecorState(seed = {}, opts = null) {
  const storage = {};
  for (const [cls, n] of Object.entries(seed?.storage || {})) {
    const key = cleanKey(cls);
    const count = Math.max(0, Math.min(MAX_STORAGE_STACK, Math.floor(finite(n, 0))));
    if (isFurniture(key) && count > 0 && !isEstateCloset(key)) storage[key] = count;
  }
  const placed = [];
  const seen = new Set();
  for (const row of Array.isArray(seed?.placed) ? seed.placed : []) {
    const item = normalizePlaced(row);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    placed.push(item);
  }
  for (const item of placed) if (item.on && !seen.has(item.on)) item.on = null;
  const maxId = placed.reduce((m, p) => Math.max(m, p.id), 0);
  const wallSegments = Math.max(
    HOME_LIMITS.MIN_WALL_SEGMENTS,
    Math.min(HOME_LIMITS.MAX_WALL_SEGMENTS, Math.floor(finite(seed?.wallSegments, HOME_LIMITS.START_WALL_SEGMENTS)))
  );
  const out = {
    geo: DECOR_GEO,
    layout: seed?.place === MODEL_PLACE ? cleanModelLayout(seed?.layout) : seed?.layout === 'tower' ? 'tower' : 'house',
    starterKit: seed?.starterKit === true,
    storage,
    placed,
    nextId: Math.max(maxId + 1, Math.floor(finite(seed?.nextId, 1))),
    wallSegments,
  };
  // #782 / #1923: the House Radio's state, kept with the house's ground floor, Tower ground floor, or model home.
  if (seed?.houseRadio && (out.layout === 'house' || out.layout === 'tower' || seed?.place === MODEL_PLACE)) out.houseRadio = normalizeHouseRadio(seed.houseRadio);
  const paid = normalizePaid(seed?.paid, wallSegments);
  if (Object.keys(paid).length) out.paid = paid;
  const styles = normalizeStyles(seed?.styles, storage);
  if (Object.keys(styles).length) out.styles = styles;
  // Nudgery III (ours, js/home-steward.js): the room's saved layouts.
  const layouts = normalizeLayouts(seed?.layouts);
  if (layouts.length) out.layouts = layouts;
  // Your apartment (js/apartment-style.js): its style is its own. An apartment saved before styles
  // (no `look`) carries the house's starter keys its old seed wrote, never shown: it reads as Apt Suite.
  // A Group Hall's room (js/group-hall-style.js): its own look first, a swatch among the homes' after.
  const place = ['apartment', 'hall', 'library', MODEL_PLACE].includes(seed?.place) ? seed.place : '';
  const fresh = place === 'apartment' && Number(seed?.look) !== APT_LOOK;
  if (place) out.place = place;
  // #1533: the ground floor's yard door, kept with it so a piece by the doorway stays there on a reload.
  if (seed?.yardDoor === true && out.layout === 'house' && !place) out.yardDoor = true;
  if (place === 'apartment') {
    out.look = APT_LOOK;
    // #1315 (I484), #1896: the apartment's own lights as the wall switch left them: on (the default), off or a dimmer step.
    out.bulb = bulbSetting(bulbLevel(seed?.bulb));
    // #1342 (I495): one-time electrical work contractor upgrade to conceal the bare ceiling lightbulb & wire.
    if (seed?.electricalWorkOwned === true) {
      out.electricalWorkOwned = true;
      if (seed?.bareBulbHidden === true) out.bareBulbHidden = true;
    }
    // #1759: confirmed non-Bog (Tower) apartments pass opts.bogStyle === false so stale Bog fields
    // left on room 0 from pre-v0.122.0 shared apartments are stripped instead of shrinking Tower bounds.
    if (opts?.bogStyle !== false) {
      // #1324 (I496) / #1423 (I517) / #1572: Froughtful Villa Bog Apartment interior layout choice ('twin' | 'stacked' | 'grand' | 'loft' | 'den').
      if (BOG_APARTMENT_LAYOUTS.includes(seed?.bogLayout)) out.bogLayout = seed.bogLayout;
      // Free hide/show toggles for Bog Apartment stock fixtures (rugs, lights, cellar logs).
      if (seed?.bogHideRugs === true) out.bogHideRugs = true;
      if (seed?.bogHideLights === true) out.bogHideLights = true;
      else {
        // #1572: per-pod hidden lights (none kept while every one is hidden).
        const lightPods = normalizeBogHideLightPods(seed?.bogHideLightPods);
        if (lightPods === true) out.bogHideLights = true;
        else if (lightPods) out.bogHideLightPods = lightPods;
      }
      if (seed?.bogHideLogs === true) out.bogHideLogs = true;
      if (seed?.bogHideSign === true) out.bogHideSign = true;
      if (seed?.bogHideShelves === true) out.bogHideShelves = true;
      if (seed?.bogHideCharms === true) out.bogHideCharms = true;
      // #1715: the way out and the built-in things as set (js/apartment-fixtures.js); none kept while all are the layout's own.
      const fixtures = cleanBogFixtures(seed?.bogFixtures);
      if (fixtures) out.bogFixtures = fixtures;
    }
  }
  // #1989: where the owner stood the Tower's guestbook (js/tower-guestbook.js); none: it finds its own spot.
  // #1979, #2001: turned round (`flip`), or put away (`hidden`).
  const book = out.layout === 'tower' && seed?.guestbook && typeof seed.guestbook === 'object' ? seed.guestbook : {};
  if (Number.isFinite(book.x) || book.flip === true || book.hidden === true) {
    out.guestbook = {
      ...(Number.isFinite(book.x) ? { x: Math.round(Math.max(0, Math.min(TOWER_ROOM.width, book.x))) } : {}),
      ...(book.flip === true ? { flip: true } : {}),
      ...(book.hidden === true ? { hidden: true } : {}),
    };
  }
  // #1356 (I500): "Quiet finished decor" hides hover highlights & accidental prompts on purely decorative pieces outside Decorate mode.
  if (seed?.quietDecor === true) out.quietDecor = true;
  // I1366: what covers a large estate's roof beds.
  const roofBeds = place === MODEL_PLACE ? cleanRoofBeds(out.layout, seed?.roofBeds) : null;
  if (roofBeds) out.roofBeds = roofBeds;
  if (!place && out.layout === 'house' && (seed?.frameStyle === 'andra' || seed?.frameStyle === 'firebog')) {
    out.frameStyle = seed.frameStyle;
  }
  for (const kind of TEXTURE_KINDS) {
    const key = fresh ? '' : cleanKey(seed?.[kind]);
    out[kind] = textureOk(kind, key, place, { includeLab: true, labTier: 5 }) ? key : defaultTexture(kind, place);
  }
  const slots = wallSlots(out);
  let walls = (Array.isArray(seed?.walls) && !fresh ? seed.walls : []).slice(0, 64).map((key) => (textureOk('wall', cleanKey(key), place, { includeLab: true, labTier: 5 }) ? cleanKey(key) : out.wall));
  if (!walls.length) walls = Array(slots).fill(out.wall);
  // Like homes_extend / homes_unexpand: segments come and go before the right end cap.
  while (walls.length < slots) walls.splice(walls.length - 1, 0, walls[Math.max(0, walls.length - 2)]);
  if (walls.length > slots) walls = [...walls.slice(0, slots - 1), walls[walls.length - 1]];
  out.walls = walls;
  // I571: a Bog apartment's pods' own walls, floors and ceilings (Decorate's "This room"), checked as the room's are.
  if (place === 'apartment' && opts?.bogStyle !== false) {
    const podStyles = normalizeBogPodStyles(seed?.bogPodStyles, out);
    if (podStyles) out.bogPodStyles = podStyles;
  }
  const bogStyle = out.place === 'apartment' && opts?.bogStyle !== false
    ? (out.bogLayout || (BOG_APARTMENT_LAYOUTS.includes(opts?.bogStyle) ? opts.bogStyle : null))
    : null;
  if (place === MODEL_PLACE) {
    // Nothing moves before the home's rooms are known: the scene fits it then (setModelHomeLayout).
    if (modelWaiting(out)) return out;
    fitModelHomeFurniture(out);
  } else if (bogStyle) {
    if (Number(seed?.geo) !== DECOR_GEO) fitPlacements(out, seed);
    fitBogApartmentFurniture(out, bogStyle);
  } else {
    fitPlacements(out, Number(seed?.geo) === DECOR_GEO ? null : seed);
  }
  // I450: a small decoration on a piece stands on its top as measured now.
  reseatRiders(out);
  return out;
}

/** Wallpaper slots: every segment including both end caps (house), or six walls and the right end (tower). */
export function wallSlots(state) {
  return state?.layout === 'tower' ? TOWER_ROOM.wallSegments + 1 : state?.wallSegments || HOME_LIMITS.START_WALL_SEGMENTS;
}

/**
 * Keep placed furniture on its placement plats. Saves from the old 200 px
 * geometry are spread onto the new floor in proportion; ceiling pieces hang
 * from the ceiling platform and wall pieces stay on the wall.
 */
function fitPlacements(state, legacy) {
  const { left, right, width } = interiorBounds(state);
  let mapX = (x) => x;
  if (legacy && state.placed.length) {
    const oldW = state.layout === 'tower' ? OLD_GEO.towerW : state.wallSegments * OLD_GEO.segmentW;
    const oldL = OLD_GEO.endCapW;
    const oldR = oldW - OLD_GEO.endCapW;
    mapX = (x) => left + ((x - oldL) / (oldR - oldL)) * (right - left);
  }
  const byId = new Map(state.placed.map((row) => [row.id, row]));
  const hosts = state.placed.filter((row) => !row.on || !byId.has(row.on));
  const moved = new Map();
  for (const row of hosts) {
    // #1189: a piece out in the yard keeps its own spot (the scene fits it to its yard: fitYardPieces).
    if (isYardPiece(row)) continue;
    const before = { x: row.x, y: row.y };
    // G1136: a floor or rug piece stands on its plat; a save from before plats (every piece's art on
    // the walk line) puts it on the plat nearest where it stood.
    // #1484: opt-in foreground floor pieces stand physically on the front plat.
    const fgFront = row.slot === 'floor' && !row.on && row.fg === true && canForegroundFurniture(row);
    const sets = standingSets(row.classTsid);
    const set = fgFront
      ? 'front'
      : (sets.length ? (sets.includes(row.plat) ? row.plat : nearestStandSet(row.classTsid, row.y, row.upgradeId)) : null);
    if (row.slot === 'floor' && row.on && !byId.has(row.on)) row.on = null;
    if (row.slot === 'floor' && set) row.plat = set;
    else delete row.plat;
    // I644: a Light Switch saved on a side wall stays there while the room still has that wall; #1881: so does a Giant's crest.
    if (row.classTsid === LIGHT_SWITCH_CLASS || crestGiant(row)) {
      const snap = snapPlacement(state, row.classTsid, { x: mapX(row.x), y: row.y }, row.id, row.upgradeId);
      row.x = snap.x;
      row.y = snap.y;
      if (snap.side) row.side = snap.side;
      moved.set(row.id, { dx: row.x - before.x, dy: row.y - before.y });
      continue;
    }
    row.x = horizontalClamp(state, row.classTsid, mapX(row.x), row.upgradeId, set);
    if (row.slot === 'ceiling') row.y = INTERIOR.ceilingY;
    else if (fgFront) row.y = foregroundFrontY(row.classTsid, row.upgradeId);
    else if (set) row.y = restY(row.classTsid, set, row.upgradeId) + frontSink(row, set);
    else if (row.slot === 'wall') {
      const h = furnitureSize(row.classTsid, row.upgradeId).h;
      const top = wallTopY(h);
      const bottom = INTERIOR.floorY - INTERIOR.wallMarginBottom;
      row.y = Math.round(Math.max(top, Math.min(bottom, row.y)));
    }
    if (!frontSink(row, set)) delete row.sink;
    moved.set(row.id, { dx: row.x - before.x, dy: row.y - before.y });
  }
  // Tabletop decor and stacked blocks follow their host (arbitrary stack depth).
  let progress = true;
  while (progress) {
    progress = false;
    for (const row of state.placed) {
      if (!row.on || moved.has(row.id) || !moved.has(row.on)) continue;
      const d = moved.get(row.on);
      row.x += d.dx;
      row.y += d.dy;
      moved.set(row.id, d);
      progress = true;
    }
  }
  return width;
}

/** A model home whose rooms are not here yet (its file is still on its way): nothing in it is placed or moved. */
const modelWaiting = (state) => isModelDecor(state) && !roomPodsFor(state);

/** A model home's words (ours): its look and size are its own. */
export const MODEL_TEXT = Object.freeze({
  loading: 'Your home is still opening. Try again in a moment.',
  locked: "An estate's walls, floors and ceilings are its own. Furniture is yours to choose.",
  size: 'An estate is the size it was built.',
  noWall: 'No wall here is wide enough for that.',
  noPlace: "There's no room here big enough for that.",
});

/** A model home's decor: `layout` its home's ("alakol-large"). It starts empty: what the show home stands with is not part of it. */
export function createModelHomeDecorState(layout, seed = {}) {
  return normalizeHomeDecorState({ ...(seed || {}), place: MODEL_PLACE, layout, starterKit: true });
}

export function createHomeDecorState(seed = {}) {
  return normalizeHomeDecorState(seed);
}

export function interiorWidth(state) {
  if (isModelDecor(state)) return roomPodsFor(state)?.width ?? 0;
  if (state?.layout === 'tower') return TOWER_ROOM.width;
  return Math.max(HOME_LIMITS.MIN_WALL_SEGMENTS, state?.wallSegments || HOME_LIMITS.START_WALL_SEGMENTS) * SEGMENT_W;
}

/** Inner floor span (between the side walls; the tower's left side is the elevator). */
export function interiorBounds(state) {
  const width = interiorWidth(state);
  if (isModelDecor(state)) return { left: 0, right: width, width };
  if (state?.layout === 'tower') return { left: TOWER_ROOM.innerLeft, right: TOWER_ROOM.innerRight, width };
  return { left: INTERIOR.endCapW, right: width - INTERIOR.endCapW, width };
}

/**
 * players/inc_furniture.js furniture_populate: a new owner receives the starter
 * set once, into private furniture storage.
 */
export function grantStarterKit(state) {
  if (state.starterKit) return {};
  const granted = {};
  for (const [cls, qty] of Object.entries(FURNITURE_STARTER_KIT)) {
    if (!isFurniture(cls)) continue;
    state.storage[cls] = (state.storage[cls] || 0) + qty;
    granted[cls] = qty;
  }
  state.starterKit = true;
  return granted;
}

/**
 * Furniture the player can place: private storage plus furniture in the pack.
 * Upgraded pieces in storage (G358) get a row each, with `style` (their index
 * in `styles[class]`), `upgradeId` and the upgrade's name.
 */
export function listPlaceable(state, inv = {}) {
  const out = [];
  // Trophies count from the one place that answers "which trophies do I own" (js/home-trophies.js, #876).
  const trophies = trophyHoldings({ storage: state.storage, inv });
  for (const def of [...Object.values(FURNITURE_CATALOG), ...Object.values(TROPHY_DECOR), ...Object.values(OLD_STORAGE_DECOR), REFRIGERATOR_DECOR, HOUSE_RADIO_DECOR, LIGHT_SWITCH_DECOR, KEEPSAKE_DECOR, ...Object.values(HALL_FURNITURE_DECOR), ...Object.values(LIBRARY_FURNITURE_DECOR)]) {
    const styles = storedStyles(state, def.classTsid);
    const trophy = isTrophyDecor(def.classTsid) ? trophies[def.classTsid] || { stored: 0, packed: 0 } : null;
    const kept = trophy ? trophy.stored : Math.max(0, (state.storage[def.classTsid] || 0) - styles.length);
    // #1539: the Light Switch comes with the home: the tray always has one ready.
    const stored = def.classTsid === LIGHT_SWITCH_CLASS ? switchesReady(kept) : kept;
    const packed = trophy ? trophy.packed : Math.max(0, Math.floor(finite(inv?.[def.classTsid], 0)));
    styles.forEach((row, style) => {
      const upgradeId = cleanUpgradeId(def.classTsid, row.upgradeId);
      const label = upgradeRow(def.classTsid, upgradeId)?.name || def.label;
      out.push({ classTsid: def.classTsid, label, slot: def.slot, stored: 1, packed: 0, total: 1, style, upgradeId });
    });
    if (stored + packed < 1) continue;
    out.push({ classTsid: def.classTsid, label: def.label, slot: def.slot, stored, packed, total: stored + packed });
  }
  return out.sort((a, b) => a.slot.localeCompare(b.slot) || a.label.localeCompare(b.label) || (a.style ?? -1) - (b.style ?? -1));
}

function itemById(state, id) {
  return state.placed.find((row) => row.id === Number(id)) || null;
}

export function placedItem(state, id) {
  return itemById(state, id);
}

/**
 * The room's placement-plat start_x / end_x. Tower: tower.js 455-456
 * (left_offset + 32, left_offset + 6 x 150: 177 and 1045, clear of the
 * elevator column). House: inc_homes.js 1497-1498, the wall segments between
 * the two 150 px end caps (150 and width - 150).
 */
/** #1759: remove Bog Apartment-only fields from a decor state (Tower apartments, Give Back, Showroom). */
export function clearBogApartmentFields(state) {
  if (!state || typeof state !== 'object') return false;
  let removed = false;
  for (const key of ['bogLayout', 'bogFixtures', 'bogPodStyles', 'bogHideRugs', 'bogHideLights', 'bogHideLightPods', 'bogHideLogs', 'bogHideSign', 'bogHideShelves', 'bogHideCharms']) {
    if (key in state) {
      delete state[key];
      removed = true;
    }
  }
  return removed;
}

export function placementRoom(state, bogStyle = null, at = null) {
  if (state?.layout === 'tower') {
    return { start: TOWER_ROOM.leftOffset + 32, end: TOWER_ROOM.leftOffset + TOWER_ROOM.wallSegments * SEGMENT_W };
  }
  const pods = roomPodsFor(state, bogStyle);
  if (pods) {
    const hasAt = at && (
      (at.x != null && Number.isFinite(Number(at.x)))
      || (at.y != null && Number.isFinite(Number(at.y)))
    );
    const b = hasAt ? pods.nearest(at.x, at.y) : pods.main();
    return { start: b.left, end: b.right, ceilingY: b.ceilingY, floorY: b.floorY, podId: b.podId, [pods.kind]: true, pod: b };
  }
  return { start: SEGMENT_W, end: interiorWidth(state) - SEGMENT_W };
}

/**
 * Where a piece may stand: on `set`, that plat's ends (HandOfDecorator clamps to the plat it
 * chose); else the widest of the plats its placement_set names.
 */
export function placementSpan(state, classTsid, set = null, bogStyle = null, at = null) {
  const room = placementRoom(state, bogStyle, at);
  // #1375 / #1395: inside a Bog Apartment pod, never apply negative insets that push furniture out into wormy earth.
  if (room.pod) return { left: room.start, right: room.end };
  const def = furnitureDef(classTsid);
  const sets = set in PLACEMENT_INSET ? [set] : (def?.placementSet || []).filter((name) => name in PLACEMENT_INSET);
  if (!sets.length) sets.push(SLOT_PLAT[def?.slot] || 'bookshelf');
  // #1533: at the yard door the mid, front and rug rows reach on toward the doorway.
  const door = state?.layout !== 'tower' && hasYardDoor(state);
  return {
    left: Math.min(...sets.map((set) => (door && set in YARD_DOOR_REACH ? YARD_DOOR_REACH[set] : room.start + PLACEMENT_INSET[set]))),
    right: Math.max(...sets.map((set) => room.end - PLACEMENT_INSET[set])),
  };
}

/** I644: px in from a room's end where the yard doorway's post and the house's front door stop on their side walls (their art), and the end frame's side on a wall with neither. */
const SIDE_WALL_OUTER = Object.freeze({ yardDoor: 97, frontDoor: 119, closed: INTERIOR.endCapW });

/**
 * I644 (ours): the side walls a Light Switch may hang on: [{ side, corner, x1, x2 }], x1..x2 for its middle, clear
 * of the corner and of the doorway. Both ends of a house's floor (the ground floor has the yard's doorway on the
 * left and the front door on the right), the right end of a Tower floor (its elevator fills the left). None in an
 * apartment, whose own switch hangs there, in a Bog Apartment's round rooms, in a hall, or where a hall's
 * wallpaper draws a steeper, narrower side wall.
 */
export function switchSideWalls(state) {
  if (!state || state.place) return [];
  const walls = Array.isArray(state.walls) && state.walls.length ? state.walls : [state.wall];
  const steep = (key) => isHallTexture('wall', key) || isLibraryTexture('wall', key) || isAptTexture('wall', key);
  const width = interiorWidth(state);
  const k = SIDE_WALL_KEEP;
  if (state.layout === 'tower') {
    const corner = placementRoom(state).end;
    // Its ground floor has the way out on that wall, where the house has its front door: every floor keeps clear of it.
    return steep(walls[walls.length - 1]) ? [] : [{ side: 'right', corner, x1: corner + k, x2: corner + SEGMENT_W - SIDE_WALL_OUTER.frontDoor - k }];
  }
  const ground = hasYardDoor(state);
  const out = [];
  if (!steep(walls[0])) out.push({ side: 'left', corner: SEGMENT_W, x1: (ground ? SIDE_WALL_OUTER.yardDoor : SIDE_WALL_OUTER.closed) + k, x2: SEGMENT_W - k });
  if (!steep(walls[walls.length - 1])) out.push({ side: 'right', corner: width - SEGMENT_W, x1: width - SEGMENT_W + k, x2: width - (ground ? SIDE_WALL_OUTER.frontDoor : SIDE_WALL_OUTER.closed) - k });
  return out;
}

/** I644: the side wall a Light Switch at x hangs on, its x kept on it, or null on the flat wall (up to the corner). */
function switchSideAt(state, x) {
  const px = Number(x);
  if (!Number.isFinite(px)) return null;
  const wall = switchSideWalls(state).find((w) => (w.side === 'left' ? px < w.corner : px > w.corner));
  return wall ? { ...wall, x: Math.round(Math.max(wall.x1, Math.min(wall.x2, px))) } : null;
}

/** #1881 (ours): where a Giant's crest hangs over a Tower's door, a spot on the switches' right side wall: { side, corner, x }, or null. */
export function doorCrestWall(state) {
  if (state?.layout !== 'tower') return null;
  const wall = switchSideWalls(state).find((w) => w.side === 'right');
  return wall ? { side: wall.side, corner: wall.corner, x: wall.corner + DOOR_WALL.mid } : null;
}

/** The back wall's foot in a room (room y): what the side wall's lines start from. */
export const WALL_FOOT_Y = INTERIOR.floorY + PLAT_DEPTH.bookshelf;

/** The side wall a piece at x hangs on: a Light Switch's, or a Giant's crest's over the Tower's door. Null on the flat wall. */
function sideAt(state, piece, x) {
  if (piece?.classTsid === LIGHT_SWITCH_CLASS) return switchSideAt(state, x);
  const wall = crestGiant(piece) ? doorCrestWall(state) : null;
  return wall && Number(x) > wall.corner ? wall : null;
}

/** I644: each Light Switch's (and #1881 each Giant crest's) `side` set from where it stands now (an undo or a saved layout puts back x and y only). */
export function syncSwitchSides(state) {
  for (const row of state?.placed || []) {
    if (!isLightSwitch(row) && !crestGiant(row)) continue;
    const wall = sideAt(state, row, row.x);
    if (wall) row.side = wall.side;
    else delete row.side;
  }
}

/**
 * I644: where an arrow key takes a Light Switch that stands at the end of its wall: round the corner onto the side
 * wall, or back onto the flat one, `dir` -1 or 1. Null when there is no wall that way.
 */
export function switchRoundCorner(state, row, dir) {
  if (!dir) return null;
  // #1881: a Giant's crest has the one spot, over the Tower's door.
  const door = crestGiant(row) ? doorCrestWall(state) : null;
  if (door) {
    const flat = door.corner - PLACEMENT_INSET.wall - Math.ceil(furnitureSize(row.classTsid, row.upgradeId).w / 2);
    if (row.side) return dir < 0 ? flat : null;
    return dir > 0 && row.x === flat ? door.x : null;
  }
  if (!isLightSwitch(row)) return null;
  const half = Math.ceil(furnitureSize(row.classTsid).w / 2);
  for (const w of switchSideWalls(state)) {
    const out = w.side === 'left' ? -1 : 1;
    const flat = w.corner - out * (PLACEMENT_INSET.wall + half);
    const near = w.side === 'left' ? w.x2 : w.x1;
    if (row.side === w.side) {
      if (dir === -out && row.x === near) return flat;
    } else if (!row.side && dir === out && row.x === flat) return near;
  }
  return null;
}

/** I644: how low a switch may hang on a side wall: its art's bottom over the wall's foot there. */
const sideWallBottom = (wall, x) => Math.round(INTERIOR.floorY + PLAT_DEPTH.bookshelf + SIDE_WALL_SLOPE * (Math.abs(x - wall.corner) - 10));

function horizontalClamp(state, classTsid, x, upgradeId = '', set = null, opts = null) {
  if (modelWaiting(state)) return Math.round(finite(x));
  const { left, right } = opts?.pod
    ? { left: opts.pod.left, right: opts.pod.right }
    : placementSpan(state, classTsid, set, opts?.bogStyle ?? null, opts?.y != null || Number.isFinite(Number(x)) ? { x, y: opts?.y } : null);
  // HandOfDecorator: half_width_it_takes = Math.ceil(width / 2).
  const half = Math.ceil(furnitureSize(classTsid, upgradeId, opts).w / 2);
  if (left + half > right - half) return Math.round((left + right) / 2);
  return Math.round(Math.max(left + half, Math.min(right - half, finite(x, left + half))));
}

/** The surface-bearing piece under x (for tabletop decor), topmost first. */
export function surfaceUnder(state, x, excludeId = null, opts = null) {
  const skip = excludeId != null ? new Set([Number(excludeId), ...riders(state, excludeId).map((row) => row.id)]) : null;
  const pod = opts?.bogPod || null;
  let best = null;
  for (const row of state.placed) {
    if (skip?.has(row.id) || row.slot === 'wall' || row.slot === 'ceiling' || row.slot === 'rug' || isYardPiece(row)) continue;
    if (pod && (row.y < pod.ceilingY - 20 || row.y > pod.floorY + 40)) continue;
    const h = surfaceHeight(row.classTsid, row.upgradeId);
    if (!h) continue;
    const half = furnitureSize(row.classTsid, row.upgradeId).w / 2 - 6;
    if (Math.abs(x - row.x) > half) continue;
    if (!best || row.z > best.z) best = row;
  }
  return best;
}

/**
 * Where an ordinary item set down in the room comes to rest (HandOfDecorator
 * calculateTargetPlatformLineForRegStackFromPt: the closest item platform under
 * the point). Any placed piece with a surface (a shelf, table, desk, counter,
 * bookcase, cabinet or mantel) whose top is under the point (`give` px above it
 * still counts) and whose width covers x, the nearest first; a piece's other
 * lines (restLines, #792: a Fireplace's hearth under its mantel; #1185: a
 * Bookcase's shelves under its top) by their own ends; else the floor. A
 * point inside an inner shelf's opening (its `clip`) rests on that shelf.
 * `innerShelves: false` leaves out the shelves inside a piece (a trophy or a
 * Table Lamp, drawn as furniture, is not drawn inside the opening).
 * x stays inside the room's placement span. Positions are room x and world y.
 * @returns {{ x: number, y: number, on: number|null }}
 */
export function stackSurfaceAt(state, x, y, { give = 24, exclude = null, wallPieces = true, innerShelves = true, floorBands = false, bogStyle = null, bogPod = null } = {}) {
  const bog = bogStyleOf(state, bogStyle);
  const pod = bogPod || roomPodsFor(state, bogStyle)?.nearest(x, y) || null;
  const room = pod ? { start: pod.left, end: pod.right } : placementRoom(state);
  const floorY = pod ? pod.floorY : INTERIOR.floorY;
  const floorX = Math.round(Math.max(room.start + 12, Math.min(room.end - 12, finite(x, room.start))));
  let px = floorX;
  const py = finite(y, floorY);
  // A piece being moved never lands on itself or on what rests on it.
  const skip = exclude != null ? new Set([Number(exclude), ...riders(state, exclude).map((row) => row.id)]) : null;
  const pieces = state.placed.filter((row) => {
    if (skip?.has(row.id) || (!wallPieces && row.slot === 'wall')) return false;
    if (pod && (row.y < pod.ceilingY - 20 || row.y > pod.floorY + 40)) return false;
    return true;
  });
  // #1533: by the yard door a point over a piece standing in the doorway's reach keeps its x (the bare
  // floor there keeps the clamp above).
  if (!pod && state.layout !== 'tower' && hasYardDoor(state)) {
    const wide = Math.round(Math.max(Math.min(...Object.values(YARD_DOOR_REACH)), Math.min(px, finite(x, room.start))));
    if (wide < px && pieces.some((row) => restLines(row).some((line) => wide >= line.left && wide <= line.right))) px = wide;
  }
  let best = null;
  let inside = null;
  // #1625: a line a piece drawn in front of it covers there is no resting place (stackHiddenBy).
  let rank = null;
  const hidden = (row, top) => {
    rank ??= renderRank(state);
    return Boolean(stackHiddenBy(state, row, top, px, { rank, pieces }));
  };
  for (const row of pieces) {
    // #792: each line the piece holds things on (a Fireplace's mantel and its hearth), the one under the point.
    for (const line of restLines(row)) {
      // #1185: a piece of furniture set on a surface (a trophy, a Table Lamp) keeps off inner shelves.
      if (!innerShelves && line.clip) continue;
      if (px < line.left || px > line.right) continue;
      // #1185: a point inside an inner shelf's opening rests on that shelf (the front piece's, on a tie),
      // not on the shelf or top just over it, which the give would take (the Danish Modern Side Table's
      // cubby is 14 px under its top; a Bookcase's shelves are about 40 px apart).
      const c = line.clip;
      if (c && py >= c.top && py <= c.bottom && (!inside || row.z > inside.z) && !hidden(row, line.top)) inside = { x: px, y: line.top, on: row.id, z: row.z, shelf: true };
      if (line.top < py - give) continue;
      if ((!best || line.top < best.y || (line.top === best.y && row.z > best.z)) && !hidden(row, line.top)) best = { x: px, y: line.top, on: row.id, z: row.z, shelf: Boolean(line.shelf) };
    }
  }
  // #1411: Built-in Bog Apartment `wall_shelf1` ledges hold items and tabletop decor (`on` stays null).
  if (bog && pod && wallPieces !== false) {
    for (const line of bogShelvesShown(state, bog)) {
      if (line.podId !== pod.podId) continue;
      if (px < line.left || px > line.right) continue;
      if (line.top < py - give) continue;
      if (!best || line.top < best.y) {
        best = { x: px, y: line.top, on: null, z: -1, shelf: true, builtInShelf: line.id };
      }
    }
  }
  // #1185: a shelf behind (inside its opening, or its line just over the point) gives way to a piece
  // drawn in front of it whose line is just under the point: a chair's seat before a Bookcase's low shelf.
  const behind = inside || (best?.shelf && best.y < py ? best : null);
  if (behind) {
    const order = renderOrder(state).map((row) => row.id);
    const at = behind.on != null ? order.indexOf(behind.on) : -1;
    let front = null;
    for (const row of pieces) {
      if (order.indexOf(row.id) <= at) continue;
      for (const line of restLines(row)) {
        if (line.clip || px < line.left || px > line.right || line.top < py || line.top - py > give) continue;
        if ((!front || line.top < front.y) && !hidden(row, line.top)) front = { x: px, y: line.top, on: row.id };
      }
    }
    if (front) return front;
  }
  const hit = inside || best;
  if (hit) {
    return hit.builtInShelf
      ? { x: hit.x, y: hit.y, on: null, builtInShelf: hit.builtInShelf }
      : { x: hit.x, y: hit.y, on: hit.on };
  }
  if (floorBands) {
    const plat = floorBandAtY(py, { floorY });
    return { x: floorX, y: floorY + PLAT_DEPTH[plat], on: null, plat };
  }
  return { x: floorX, y: floorY, on: null };
}

/**
 * #1161: the Drop key over a piece's top in your own room (game.js packDropPoint): the top under the
 * drop point (room x `rx`, world `y`: the feet's drop point, as landingSurface reads it) when it is
 * higher than the line the stack would land on (`lineY`, world y, or null with none), else null. A
 * cabinet's top has no line (its plats hold players only, or it has none), so without this a stack let
 * go over one fell past it to the floor. { y, on } (on: the piece's id).
 */
export function dropSurfaceAt(state, rx, y, lineY = null, opts = null) {
  if (!state || !Number.isFinite(Number(rx)) || !Number.isFinite(Number(y))) return null;
  if (!opts?.bogStyle && (rx < 0 || rx > interiorWidth(state))) return null;
  const hit = stackSurfaceAt(state, rx, y, { give: DROP_SURFACE_GIVE, ...(opts?.bogStyle ? { bogStyle: opts.bogStyle } : {}) });
  if (hit.on == null) return null;
  if (lineY != null && Number.isFinite(Number(lineY)) && hit.y >= Number(lineY)) return null;
  return { y: hit.y, on: hit.on };
}

/** How far over the drop point a piece's top still counts (walk-surface.js landingSurface's 4 px). */
export const DROP_SURFACE_GIVE = 4;

/** How far over a piece's surface a stack set down before a surface fix may sit and still be on that piece. */
export const STALE_REST_GIVE = 40;

/**
 * #1625: how far under the top of a piece drawn in front a stack's line may lie and still show over it
 * (a stack's picture stands 30 to 40 px tall, so more than half of it shows there).
 */
export const STACK_PEEK = 16;

/** Each placed piece's place in the drawing order (renderOrder), by id. */
function renderRank(state) {
  return new Map(renderOrder(state).map((row, i) => [row.id, i]));
}

/**
 * #1625 (ours, inventions hidden-rest-lines): the piece that hides a stack resting on piece `on` (a row
 * or its id) on the line at world y `lineTop`, room x `rx`, or null. It is a piece drawn after `on`
 * (renderOrder) that has a top (restLine: a solid piece, a table, a cabinet, a fridge; not a lamp, a
 * plant or a rug) spanning rx, with the line inside its picture: more than STACK_PEEK under its art's
 * top and over its foot. A wall Shelf hung behind a Refrigerator lower than its top is the case: a
 * stack on its plank there draws with the Shelf, behind the fridge, and a tap reaches the fridge.
 * Glitch chose the closest item plat under the point with no such test (HandOfDecorator.as
 * calculateTargetPlatformLineForRegStackFromPt 972-1004). The floor (`on` null) is not judged here.
 * `rank` (renderRank) and `pieces` (the pieces that count) save a caller that asks often.
 */
export function stackHiddenBy(state, on, lineTop, rx, { rank = null, pieces = null } = {}) {
  if (!state || on == null) return null;
  const id = typeof on === 'object' ? on.id : Number(on);
  const y = Number(lineTop);
  const x = Number(rx);
  if (!Number.isFinite(y) || !Number.isFinite(x)) return null;
  const order = rank || renderRank(state);
  const mine = order.get(id);
  if (mine == null) return null;
  for (const other of pieces || state.placed || []) {
    if (!other || other.id === id || isYardPiece(other) || (order.get(other.id) ?? -1) <= mine) continue;
    const top = restLine(other);
    if (!top || x < top.left || x > top.right) continue;
    const artTop = other.y - furnitureSize(other.classTsid, other.upgradeId, other).h;
    if (y >= Math.min(artTop, top.top) + STACK_PEEK && y < other.y - 2) return other;
  }
  return null;
}

/** The piece's resting line: { top, left, right } in room px, or null when it holds nothing. */
function restLine(row) {
  // A rug holds things only in a style Glitch gave a plat for them (#1200: styleHoldsItems).
  if (!row || row.slot === 'ceiling' || (row.slot === 'rug' && !styleHoldsItems(row.classTsid, row.upgradeId))) return null;
  const h = surfaceHeight(row.classTsid, row.upgradeId);
  if (!h) return null;
  // #1200: a style surface keeps its plat's ends (a rug is not a table top end to end).
  // I825: a style whose top is narrower than its picture says where it ends (`span`).
  const span = !furnitureDef(row.classTsid)?.surface ? styleSurfaceSpan(row.classTsid, row.upgradeId) : upgradeRow(row.classTsid, row.upgradeId)?.span;
  if (span) {
    const dir = row.facingRight === false ? -1 : 1;
    const a = row.x + dir * span[0];
    const b = row.x + dir * span[1];
    return { top: Math.round(row.y - h), left: Math.min(a, b), right: Math.max(a, b) };
  }
  const half = Math.max(0, furnitureSize(row.classTsid, row.upgradeId).w / 2 - 6);
  return { top: Math.round(row.y - h), left: row.x - half, right: row.x + half };
}

/**
 * #1200: the ends of a style surface's top line (styleHoldsItems), facing right: its itemLines rows at
 * its platY (the others are extraSurfaceLines'), else its one item plat's ends. Null when it has none.
 */
function styleSurfaceSpan(classTsid, upgradeId) {
  if (!styleHoldsItems(classTsid, upgradeId)) return null;
  const up = upgradeRow(classTsid, upgradeId);
  const rows = Array.isArray(up?.itemLines) && up.itemLines.length >= 2 ? up.itemLines.filter((r) => finite(r?.[2]) === finite(up.platY)) : [];
  const xs = rows.length
    ? rows.flatMap((r) => [finite(r[0]), finite(r[1])])
    : (FURNITURE_PLATS[classTsid]?.upgrades?.[cleanUpgradeId(classTsid, upgradeId)] || []).filter((l) => (l?.[4] ?? -1) === -1).flatMap((l) => [finite(l[0]), finite(l[2])]);
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
}

/**
 * Stacks set down in a room rest on what holds them, as the original kept them
 * (HandOfDecorator.as dropFromLocationOnTargetPlatform 1500-1575: a moved piece
 * takes the stacks on its plats with it, also_tsids; a stack lands on the plat
 * line under it). `rows` are the room's dropped-stack records (world x, `on`
 * the piece id), `x0` the room's world x. Each comes to rest:
 * - on its piece (`on`), at that piece's surface now: after a move, a new style
 *   or a surface fix (the Basic Wooden Shelf's things were set down at 52 px
 *   before HOUSEFIX made it 33, and floated 19 px over the plank), and inside its
 *   ends;
 * - a stack with no piece yet (set down before stacks kept one) takes the piece
 *   it sits on: its x over the piece, no more than STALE_REST_GIVE over its
 *   surface and above its foot; one on the floor stays on the floor; never a
 *   shelf inside it (#1185: a saved house's stacks stay where they lay);
 * - a stack whose piece is gone (picked up, sold) falls to the first surface
 *   under it, or the floor.
 * Mutates the rows; returns how many moved. Only x, y and `on` change, so the
 * pack and the ledger never see it.
 */
export function settleStacks(state, rows, x0 = 0, y0 = 0) {
  if (!state || !Array.isArray(rows)) return 0;
  let moved = 0;
  let rank = null; // #1625: renderRank, made the first time a stack on a piece is checked
  const bog = bogStyleOf(state);
  const builtIn = bog ? bogShelvesShown(state, bog) : [];
  // A model home's floors are each at a height of their own.
  const model = isModelDecor(state) ? roomPodsFor(state) : null;
  if (modelWaiting(state)) return 0;
  const lines = new Map();
  for (const row of state.placed || []) {
    const got = restLines(row);
    if (got.length) lines.set(row.id, got);
  }
  for (const stack of rows) {
    if (!stack) continue;
    const rx = Number(stack.x) - x0;
    const y = Number(stack.y) - y0;
    if (!Number.isFinite(rx) || !Number.isFinite(y)) continue;
    let on = Number.isInteger(stack.on) && lines.has(stack.on) ? stack.on : null;
    if (on == null && stack.on == null) {
      // I468 / #1413: a bag, Gift Box, or explicitly banded stack stays on its floor depth band
      // instead of being adopted onto a nearby chair or table surface.
      const floorY = (model ? model.nearest(rx, y).floorY : INTERIOR.floorY) + y0;
      if (isFloorBandStack(stack, { floorY, x0, roomW: interiorWidth(state) })) {
        if (typeof stack.band === 'string' && stack.band in PLAT_DEPTH && stack.band !== 'rug') {
          const bandY = floorY + PLAT_DEPTH[stack.band];
          if (stack.y !== bandY) {
            stack.y = bandY;
            moved += 1;
          }
        }
        continue;
      }
      // I601: one on a built-in shelf stays there, whatever stands before the wall under it.
      if (builtIn.some((l) => Math.abs(y - l.top) <= 2 && rx >= l.left - 2 && rx <= l.right + 2)) continue;
      // A stack from before `on`: the piece under it, nearest its surface.
      let best = null;
      for (const row of state.placed || []) {
        for (const line of lines.get(row.id) || []) {
          // #1185: never onto a shelf, so a saved house's old stacks stay where they lay.
          if (line.shelf) continue;
          if (rx < line.left || rx > line.right) continue;
          if (y < line.top - STALE_REST_GIVE || y > row.y - 2) continue;
          const d = Math.abs(y - line.top);
          if (!best || d < best.d) best = { id: row.id, d };
        }
      }
      on = best?.id ?? null;
    }
    let next;
    if (on != null) {
      // #792: on the piece's line under it nearest where it lies (the hearth, not the mantel over it).
      // #1185: a stack from before `on` keeps to the lines it took before shelves held things.
      const own = stack.on == null ? lines.get(on).filter((l) => !l.shelf) : lines.get(on);
      const line = nearestLine(own, rx, y);
      next = { x: Math.round(Math.max(line.left, Math.min(line.right, rx))), y: line.top, on };
      // #1625: set where a piece drawn in front hides it (a Shelf behind a fridge), it comes out onto
      // that piece's top (or whatever shows under it there), where it can be seen and picked up.
      rank ??= renderRank(state);
      const hider = stackHiddenBy(state, on, next.y, next.x, { rank });
      if (hider) {
        const hit = stackSurfaceAt(state, next.x, restLine(hider).top, { give: 0 });
        next = { x: hit.x, y: hit.y, on: hit.on ?? null };
      }
    } else if (stack.on != null) {
      // Its piece is gone: it falls to whatever is under it.
      const hit = stackSurfaceAt(state, rx, y, { give: 0 });
      next = { x: hit.x, y: hit.y, on: hit.on };
    } else continue;
    const nx = next.x + x0;
    const ny = next.y + y0;
    if (nx !== stack.x || ny !== stack.y || (next.on ?? null) !== (stack.on ?? null)) {
      stack.x = nx;
      stack.y = ny;
      if (next.on != null) stack.on = next.on;
      else delete stack.on;
      moved += 1;
    }
  }
  return moved;
}

/** Of a piece's lines (restLines), the one a stack at (rx, y) is on: those spanning rx first, then the nearest in height. */
function nearestLine(list, rx, y) {
  let best = null;
  for (const line of list) {
    const over = rx >= line.left && rx <= line.right ? 0 : 1;
    const d = Math.abs(y - line.top);
    if (!best || over < best.over || (over === best.over && d < best.d)) best = { line, over, d };
  }
  return best.line;
}

/**
 * #815: the pieces GSJS tags furniture_placed_normally (catalog_tags.js 1372-1375; furniture_tabledeco.js
 * 645-648, furniture_tablelamp.js), set down by HandOfDecorator.as 962-965 like an ordinary item: on the
 * surface under the pointer (calculateTargetPlatformLineForRegStackFromPt), so a Fireplace's hearth as well
 * as its mantel. The other tabletop decorations keep the topmost surface under x (surfaceUnder).
 */
export const PLACED_NORMALLY = Object.freeze(['furniture_tabledeco', 'furniture_tablelamp', 'library_furniture_lamp']);

/**
 * Whether a Tabletop Decoration or Table Lamp may also sit on a wall Shelf or wall cabinet. Glitch allowed
 * it (the shelf's item plat, items/furniture_shelf.js 387 platform_item_perm -1, as trophies use, #203),
 * and Austin said yes (2026-11-29, the #815 calls); off, these pieces would take only floor-standing surfaces.
 */
export const PLACED_NORMALLY_ON_WALL_SHELVES = true; // Austin 2026-11-29 (#815 calls): yes, as in Glitch

/**
 * Snap a requested point to the slot rules. Positions are the foot point
 * (bottom-center) for floor, rug, tabletop and wall pieces, and the hanging
 * point (top-center) for ceiling pieces. A floor or rug piece stands on one of
 * its plats (G1136): `at.plat` when it names one of them, else the one
 * standSetAt picks for `at.y`; the result carries it as `plat`.
 */
export function snapPlacement(state, classTsid, at = {}, excludeId = null, upgradeId = '') {
  const def = furnitureDef(classTsid);
  if (!def) return null;
  // #1189 (ours, js/home-campfire.js): a piece let go over the yard (`at.yard`, the scene's yard in room x:
  // yardSpan) stands on the yard's ground in its yard style (`upgradeId` of the result: a Fireplace's Camp Fire
  // Pit), clear of the yard's cultivations and its other pieces. One that stays indoors, or one more than the
  // yard holds, is refused there: the room's spot, with `yardRefused` ('indoor' or 'full') and its words.
  if (at?.yard && overYard(at.yard, at.x, at.y)) {
    let refused = yardRefusal(state?.placed, classTsid, upgradeId, excludeId, at.yard);
    if (!refused) {
      const style = yardStyleFor(classTsid, upgradeId);
      const x = yardX(yardAround(state, at.yard, excludeId), at.x, Math.ceil(furnitureSize(classTsid, style).w / 2));
      if (x != null) return { x, y: yardRestY(at.yard, classTsid, style), slot: 'floor', on: null, yard: true, upgradeId: style };
      // I1311: a balcony has nowhere clear for it.
      if (at.yard.strict === true) refused = 'full';
    }
    if (refused) {
      const room = snapPlacement(state, classTsid, { ...at, yard: null }, excludeId, upgradeId);
      return room && { ...room, yardRefused: refused, msg: yardRefusalText(refused, at.yard) };
    }
  }
  const bog = bogStyleOf(state, at?.bogStyle ?? null);
  const existing = excludeId != null ? itemById(state, excludeId) : null;
  const turned = {
    ...(existing?.angle ? { angle: existing.angle } : {}),
    ...(existing?.orientation ? { orientation: existing.orientation } : {}),
    ...(at?.angle != null ? { angle: at.angle } : {}),
    ...(at?.orientation ? { orientation: at.orientation } : {}),
  };
  // `bogPod`: the room within the home it goes to, a Bog apartment's or a model home's (js/room-pods.js).
  const pods = roomPodsFor(state, at?.bogStyle ?? null);
  if (modelWaiting(state)) return null;
  const bogPod = pods ? pods.nearest(at?.x, at?.y, pods.kind === MODEL_PLACE ? podFit(classTsid, upgradeId, turned, at?.y) : null) : null;
  if (pods && !bogPod) {
    // No room of the model home has a place for it (a long shelf where every wall is short): it is not set down.
    return { ...modelNoPlace(pods, def, at), yardRefused: 'no_place', msg: def.slot === 'wall' ? MODEL_TEXT.noWall : MODEL_TEXT.noPlace };
  }
  const floorDelta = bogPod ? bogPod.floorY - INTERIOR.floorY : 0;
  const sizeOpts = {
    ...turned,
    ...(bog ? { bogStyle: bog } : {}),
    ...(bogPod ? { pod: bogPod } : {}),
  };
  const sets = standingSets(classTsid);
  // #1484: preserve front-plat depth when dragging/nudging/restoring a piece with opt-in foreground (`fg: true`).
  const wantFg = (at?.fg === true || (at?.fg !== false && existing?.fg === true))
    && canForegroundFurniture({
      classTsid,
      slot: def.slot,
      upgradeId,
      on: null,
      ...(existing?.angle ? { angle: existing.angle } : {}),
      ...(at?.angle != null ? { angle: at.angle } : {}),
    });
  const relY = bogPod && at.y != null && Number.isFinite(Number(at.y)) ? Number(at.y) - floorDelta : at.y;
  let set = wantFg ? 'front' : (sets.includes(at.plat) ? at.plat : standSetAt(classTsid, relY, upgradeId));
  let x = horizontalClamp(state, classTsid, at.x, upgradeId, set, sizeOpts);
  const { w, h } = furnitureSize(classTsid, upgradeId, sizeOpts);
  const half = Math.ceil(w / 2);
  if (def.slot === 'wall') {
    // #1881: past the corner of a Tower floor a Giant's crest goes over the door.
    const door = !bogPod && classTsid !== LIGHT_SWITCH_CLASS ? sideAt(state, { classTsid, upgradeId }, at.x) : null;
    if (door) {
      const { low, high } = doorCrestSpan(h, WALL_FOOT_Y);
      return { x: door.x, y: Math.round(Math.max(high, Math.min(low, finite(at.y, (low + high) / 2)))), slot: 'wall', on: null, side: door.side };
    }
    // I644: past the corner a Light Switch goes on the narrow side wall (`side`), clear of the doorway.
    const sideWall = classTsid === LIGHT_SWITCH_CLASS && !bogPod ? switchSideAt(state, at.x) : null;
    if (sideWall) {
      const low = Math.min(INTERIOR.floorY - INTERIOR.wallMarginBottom, sideWallBottom(sideWall, sideWall.x));
      return { x: sideWall.x, y: Math.round(Math.max(wallTopY(h), Math.min(low, finite(at.y, (wallTopY(h) + low) / 2)))), slot: 'wall', on: null, side: sideWall.side };
    }
    if (bogPod) {
      const y = podWallY(bogPod, h, at.y);
      return { x: podClearX(bogPod, x, half, y - h, y, { slot: 'wall' }), y, slot: 'wall', on: null };
    }
    const bottom = INTERIOR.floorY - INTERIOR.wallMarginBottom;
    const top = wallTopY(h);
    return { x, y: Math.round(Math.max(top, Math.min(bottom, finite(at.y, (top + bottom) / 2)))), slot: 'wall', on: null };
  }
  if (def.slot === 'ceiling') {
    const y = bogPod ? bogPod.ceilingY : INTERIOR.ceilingY;
    if (bogPod) x = podClearX(bogPod, x, half, y, y + h, { slot: 'ceiling' });
    return { x, y, slot: 'ceiling', on: null };
  }
  if (def.slot === 'rug') {
    const y = Math.round(restY(classTsid, set || 'rug', upgradeId) + floorDelta);
    if (bogPod) x = podClearX(bogPod, x, half, y - h, y, { clearLadder: false });
    return { x, y, slot: 'rug', on: null };
  }
  if (def.tabletop) {
    // Report #203: a trophy is an ordinary item (items/trophy_gem.js 179 is_trophy, 186-189 tags
    // trophy/no_trade, no no_shelf), set down by HandOfDecorator.as 2222-2223
    // calculateTargetPlatformLineForRegStackFromPt on getPlatsSolidFromTopForItems (960-965), which
    // keeps a wall shelf's item plat (items/furniture_shelf.js 387 platform_item_perm -1). So it takes
    // the stack rule: the nearest surface under the pointer, wall shelves too, else the floor.
    // With no pointer y (a scripted place) it keeps the floor-standing host under x below.
    if (isTrophyDecor(classTsid) && Number.isFinite(Number(at.y))) {
      const rest = stackSurfaceAt(state, x, Number(at.y), { exclude: excludeId, innerShelves: false, bogStyle: bog, bogPod });
      if (rest.on != null) return { x, y: rest.y, slot: 'floor', on: rest.on };
      if (bogPod && rest.builtInShelf) return { x, y: rest.y, slot: 'floor', on: null, builtInShelf: true };
      if (bogPod) x = podClearX(bogPod, x, half, rest.y - h, rest.y, { clearLadder: true });
      return { x, y: rest.y, slot: 'floor', on: null };
    }
    // #815: a Tabletop Decoration or Table Lamp takes the same rule (PLACED_NORMALLY): the surface under
    // the pointer, a Fireplace's hearth too; with none under it, it stands on the floor as before.
    if (PLACED_NORMALLY.includes(classTsid) && Number.isFinite(Number(at.y))) {
      const rest = stackSurfaceAt(state, x, Number(at.y), { exclude: excludeId, wallPieces: PLACED_NORMALLY_ON_WALL_SHELVES, innerShelves: false, bogStyle: bog, bogPod });
      if (rest.on != null) return { x, y: rest.y, slot: 'floor', on: rest.on };
      if (bogPod && rest.builtInShelf) return { x, y: rest.y, slot: 'floor', on: null, builtInShelf: true };
      if (wantFg) {
        set = 'front';
        const y = foregroundFrontY(classTsid, upgradeId, bogPod);
        if (bogPod) x = podClearX(bogPod, x, half, y - h, y, { clearLadder: true });
        return { x, y, slot: 'floor', on: null, plat: 'front' };
      }
      let y = Math.round((set ? restY(classTsid, set, upgradeId) : INTERIOR.floorY) + floorDelta);
      if (bogPod) {
        const fit = podFloorFit(bogPod, classTsid, upgradeId, set, y, h);
        set = fit.set;
        y = fit.y;
        x = podClearX(bogPod, x, half, y - h, y, { clearLadder: true });
      }
      if (!set) return { x, y, slot: 'floor', on: null };
      return { x, y, slot: 'floor', on: null, plat: set };
    }
    if (bogPod && Number.isFinite(Number(at.y))) {
      const rest = stackSurfaceAt(state, x, Number(at.y), { exclude: excludeId, wallPieces: true, innerShelves: false, bogStyle: bog, bogPod });
      if (rest.builtInShelf) return { x, y: rest.y, slot: 'floor', on: null, builtInShelf: true };
    }
    const host = surfaceUnder(state, x, excludeId, bogPod ? { bogPod } : null);
    if (host && host.id !== excludeId) {
      return { x, y: host.y - surfaceHeight(host.classTsid, host.upgradeId), slot: 'floor', on: host.id };
    }
  }
  // I450: a small plant, jar or mushroom held over a table, shelf or cabinet top stands on it (one that names its
  // floor line, `at.plat`, keeps it).
  if (!sets.includes(at.plat) && at.y != null && Number.isFinite(Number(at.y))) {
    const top = decoTopUnder(state, classTsid, at, excludeId, upgradeId, { bog, bogPod, x, h, floorY: restY(classTsid, set, upgradeId) + floorDelta });
    if (top) return top;
  }
  if (wantFg) {
    set = 'front';
    const y = foregroundFrontY(classTsid, upgradeId, bogPod);
    if (bogPod) x = podClearX(bogPod, x, half, y - h, y, { clearLadder: true });
    return { x, y, slot: 'floor', on: null, plat: 'front' };
  }
  let y = Math.round((set ? restY(classTsid, set, upgradeId) : INTERIOR.floorY) + floorDelta);
  if (bogPod) {
    const fit = podFloorFit(bogPod, classTsid, upgradeId, set, y, h);
    set = fit.set;
    y = fit.y;
    x = podClearX(bogPod, x, half, y - h, y, { clearLadder: true });
  }
  if (!set) return { x, y, slot: 'floor', on: null };
  return { x, y, slot: 'floor', on: null, plat: set };
}

/** Where a piece with no place in a model home is shown while it is held: under the pointer, in the room it is over. */
function modelNoPlace(pods, def, at) {
  const pod = pods.nearest(at?.x, at?.y);
  const x = Math.round(finite(at?.x ?? NaN, (pod.standLeft + pod.standRight) / 2));
  const y = Math.round(def.slot === 'ceiling' ? pod.ceilingY : finite(at?.y ?? NaN, pod.floorY));
  return { x, y, slot: def.slot, on: null };
}

/** I450: a Room Decoration's measured base when it is small enough to stand on furniture (js/table-tops.js), else null. */
export function smallDecoBase(classTsid, upgradeId = '') {
  return furnitureDef(classTsid)?.slot === 'floor' ? decoBase(pieceArt(classTsid, upgradeId)) : null;
}

/** I450: where a decoration's `base` may stand on the tops of `row`, in room px: [{ x1, x2, l, r, y, on, row }]. */
function topSpots(row, base, flipDeco) {
  return topFaces(pieceArt(row.classTsid, row.upgradeId)).flatMap((face) => {
    const s = standOn(face, base, { flip: row.facingRight === false, flipDeco });
    return s ? [{ x1: row.x + s.x1, x2: row.x + s.x2, l: row.x + s.l, r: row.x + s.r, y: row.y - s.h, on: row.id, row }] : [];
  });
}

/** I450: whether small decorations can stand on this piece: one let go before it stands on the floor there, and never swaps places with it. */
export function holdsSmallDeco(row) {
  return Boolean(row) && topFaces(pieceArt(row.classTsid, row.upgradeId)).length > 0;
}

/** I450: the same on a Bog Apartment's built-in wall shelf (bogBuiltInShelves row), or null. */
function shelfSpot(shelf, base, flipDeco) {
  const s = standOn(wallShelfFace(shelf.w, shelf.h), base, { flipDeco });
  return s ? { x1: Math.round(shelf.x + s.x1), x2: Math.round(shelf.x + s.x2), l: shelf.x + s.l, r: shelf.x + s.r, y: Math.round(shelf.foot - s.h), on: null, shelf } : null;
}

/**
 * I450: the top a small decoration let go at `at` stands on, as snapPlacement's result, or null for the floor.
 * `x`: at.x kept inside the room; `floorY`: where it would stand on the floor. Seats, hearths and the shelves
 * inside a Bookcase take none (they have no measured top), nor does a piece out in the yard, a top another piece
 * hides there (stackHiddenBy) or one so high the decoration would go through the ceiling.
 */
function decoTopUnder(state, classTsid, at, excludeId, upgradeId, { bog, bogPod, x, h, floorY }) {
  const base = smallDecoBase(classTsid, upgradeId);
  if (!base) return null;
  const mine = excludeId != null ? itemById(state, excludeId) : null;
  const flipDeco = (at.facingRight ?? mine?.facingRight) === false;
  const skip = new Set(mine ? [mine.id, ...riders(state, mine.id).map((row) => row.id)] : []);
  const pieces = state.placed.filter((row) => !skip.has(row.id) && !(bogPod && (row.y < bogPod.ceilingY - 20 || row.y > bogPod.floorY + 40)));
  const ceilingY = bogPod ? bogPod.ceilingY : INTERIOR.ceilingY;
  const spots = pieces.filter((row) => !isYardPiece(row)).flatMap((row) => topSpots(row, base, flipDeco));
  if (bog && bogPod) {
    for (const shelf of bogShelvesShown(state, bog)) {
      const s = shelf.podId === bogPod.podId ? shelfSpot(shelf, base, flipDeco) : null;
      if (s) spots.push(s);
    }
  }
  const rank = spots.length ? renderRank(state) : null;
  const clamp = (s) => Math.max(s.x1, Math.min(s.x2, x));
  const open = spots
    .filter((s) => s.y - h >= ceilingY && !(s.row && stackHiddenBy(state, s.row, s.y - base.pad, clamp(s), { rank, pieces })))
    .map((s) => ({ ...s, z: s.row ? rank.get(s.row.id) : -1 }));
  const hit = spotUnder(open, finite(at.x, x), Number(at.y), floorY);
  if (!hit) return null;
  return { x: clamp(hit), y: hit.y, slot: 'floor', on: hit.on, ...(hit.shelf ? { builtInShelf: true } : {}) };
}

/**
 * I450: what stands on `hostId` (every piece, without it) set on that piece's top as it is now: after a new style
 * or a turn, and as a save loads (a top measured again). A small decoration goes to the top nearest where it
 * stood, and to the floor when none holds it any more; after a new style (`all`) the Tabletop Decorations and
 * other pieces on it go to its new top line too. What rests on those goes along. Returns how many moved.
 */
export function reseatRiders(state, hostId = null, { all = false } = {}) {
  if (modelWaiting(state)) return 0;
  let count = 0;
  for (const row of [...(state?.placed || [])]) {
    if (row.on == null || (hostId != null && row.on !== Number(hostId))) continue;
    const host = itemById(state, row.on);
    if (!host) continue;
    const base = smallDecoBase(row.classTsid, row.upgradeId);
    const was = { x: row.x, y: row.y };
    if (base) {
      const spot = spotNearest(topSpots(host, base, row.facingRight === false), row.x, row.y);
      if (spot) {
        row.x = Math.max(spot.x1, Math.min(spot.x2, row.x));
        row.y = spot.y;
      } else {
        row.on = null;
        const down = snapPlacement(state, row.classTsid, { x: row.x, y: row.y, plat: standingSets(row.classTsid)[0] }, row.id, row.upgradeId);
        row.x = down.x;
        row.y = down.y;
        if (down.plat) row.plat = down.plat;
      }
    } else if (all) {
      const lines = restLines(host).filter((l) => !l.clip);
      if (!lines.length) continue;
      const line = nearestLine(lines, row.x, row.y);
      row.x = Math.round(Math.max(line.left, Math.min(line.right, row.x)));
      row.y = line.top;
    } else continue;
    const dx = row.x - was.x;
    const dy = row.y - was.y;
    if (!dx && !dy) continue;
    count += 1;
    for (const rider of riders(state, row.id)) {
      rider.x += dx;
      rider.y += dy;
    }
  }
  return count;
}

/** #1189: where a piece out in the yard stands: its stage YARD_PIECE_DEPTH behind the yard's walk line, its art's bottom its foot under that. */
export function yardRestY(yard, classTsid, upgradeId = '') {
  return Math.round(finite(yard?.y, INTERIOR.floorY) - YARD_PIECE_DEPTH - footPx(classTsid, upgradeId));
}

/**
 * #1189: the room's pieces out in the yard fitted to the yard the scene shows now (`yard`: yardSpan, room
 * x): each kept on its ground, between its ends. A piece that may no longer stand outdoors comes back into
 * the room (snapPlacement). Returns how many moved.
 */
export function fitYardPieces(state, yard) {
  let moved = 0;
  const fitted = [];
  for (const row of Array.isArray(state?.placed) ? state.placed : []) {
    if (!isYardPiece(row)) continue;
    const was = `${row.x},${row.y}`;
    if (!outdoorStyle(row.classTsid, row.upgradeId)) {
      wearIndoorStyle(row);
      const snap = snapPlacement(state, row.classTsid, { x: row.x }, row.id, row.upgradeId);
      delete snap.upgradeId;
      Object.assign(row, snap);
      delete row.yard;
    } else if (yard) {
      // Each kept clear of the ones fitted before it (pieces keep off each other).
      const half = Math.ceil(furnitureSize(row.classTsid, row.upgradeId).w / 2);
      row.x = yardX(yardAround({ placed: fitted }, yard, row.id), row.x, half) ?? row.x;
      row.y = yardRestY(yard, row.classTsid, row.upgradeId);
      fitted.push(row);
    }
    if (`${row.x},${row.y}` !== was) moved += 1;
  }
  return moved;
}

/**
 * #1189: the yard (yardSpan, room x) with the spans its other pieces stand on added to its blocked spans, so a
 * piece let go there keeps off them as it keeps off the cultivations (yardX). `excludeId`: the piece moved.
 */
export function yardAround(state, yard, excludeId = null) {
  if (!yard) return yard;
  const pieces = (Array.isArray(state?.placed) ? state.placed : [])
    .filter((row) => isYardPiece(row) && row.id !== excludeId)
    .map((row) => {
      const half = furnitureSize(row.classTsid, row.upgradeId).w / 2;
      return { l: Math.round(row.x - half), r: Math.round(row.x + half) };
    });
  return pieces.length ? { ...yard, blocked: [...(Array.isArray(yard.blocked) ? yard.blocked : []), ...pieces] } : yard;
}

function topZ(state) {
  return state.placed.reduce((m, row) => Math.max(m, row.z), 0);
}

/**
 * Place one piece from storage (preferred) or the pack.
 * @returns {{ ok: boolean, reason?: string, msg?: string, item?: object, from?: string }}
 */
export function placeFurniture(state, inv, classTsid, at = {}, opts = {}) {
  const def = furnitureDef(classTsid);
  if (!def) return { ok: false, reason: 'not_furniture', msg: "That isn't furniture." };
  // #1539: a Light Switch is always ready in storage (it comes with the home).
  if (classTsid === LIGHT_SWITCH_CLASS) state.storage[classTsid] = switchesReady(state.storage[classTsid]);
  const stored = state.storage[classTsid] || 0;
  const packed = Math.max(0, Math.floor(finite(inv?.[classTsid], 0)));
  // G358: `opts.style` picks an upgraded piece from storage; otherwise a plain one goes first.
  const styles = storedStyles(state, classTsid);
  const styleAt = Number.isInteger(opts.style) && opts.style >= 0 && opts.style < styles.length ? opts.style : null;
  const plain = stored - styles.length;
  const from = styleAt != null ? 'storage'
    : opts.from === 'pack' ? (packed ? 'pack' : null) : plain > 0 || (stored && !packed) ? 'storage' : packed ? 'pack' : null;
  if (!from) return { ok: false, reason: 'none', msg: `You don't have a ${def.label} to place.` };
  const style = from === 'storage' ? (styleAt != null ? styles[styleAt] : plain > 0 ? null : styles[0]) : null;
  const snapped = snapPlacement(state, classTsid, at, null, cleanUpgradeId(classTsid, style?.upgradeId));
  if (!snapped) return { ok: false, reason: 'loading', msg: MODEL_TEXT.loading };
  // #1189: over the yard, a piece that stays indoors (or one more than the yard holds) is not set down.
  if (snapped.yardRefused) return { ok: false, reason: snapped.yardRefused, msg: snapped.msg };
  if (from === 'storage') {
    if (style) styles.splice(styles.indexOf(style), 1);
    state.storage[classTsid] = stored - 1;
    if (state.storage[classTsid] <= 0) delete state.storage[classTsid];
    storedStyles(state, classTsid);
  } else {
    inv[classTsid] = packed - 1;
  }
  const item = {
    id: state.nextId++,
    classTsid,
    slot: snapped.slot,
    x: snapped.x,
    y: snapped.y,
    facingRight: opts.facingRight !== false,
    z: topZ(state) + 1,
    on: snapped.on,
  };
  if (snapped.plat) item.plat = snapped.plat;
  if (snapped.builtInShelf) item.builtInShelf = true;
  if (snapped.side) item.side = snapped.side;
  if (style) copyStyle(style, item);
  // #1189: out in the yard it wears its yard style (a Fireplace its Camp Fire Pit), keeping its own for indoors.
  if (snapped.yard) wearYardStyle(item, snapped.upgradeId);
  state.placed.push(item);
  return { ok: true, item, from };
}

/** Pieces resting on `id` (tabletop decor), recursively. */
export function riders(state, id) {
  const out = [];
  const walk = (parent) => {
    for (const row of state.placed) {
      if (row.on === parent) {
        out.push(row);
        walk(row.id);
      }
    }
  };
  walk(Number(id));
  return out;
}

export function moveFurniture(state, id, at = {}) {
  const item = itemById(state, id);
  if (!item) return { ok: false, reason: 'missing' };
  if (isEstateCloset(item)) return { ok: false, reason: 'built_in', msg: ESTATE_CLOSET_TEXT.fixed };
  // #1148: an x-only move keeps the piece's chosen depth (and wall height) instead of snapping back to the wall line.
  // #1395: in a multi-pod Bog Apartment, an x-only move also keeps the piece's y so it stays in its pod.
  const target = at && typeof at === 'object' ? { ...at } : {};
  const pods = roomPodsFor(state, target.bogStyle ?? null);
  if (target.y == null && target.plat == null) {
    if (item.plat) target.plat = item.plat;
    if (item.slot === 'wall' && Number.isFinite(item.y)) target.y = item.y;
  }
  // I450: a decoration on a table keeps to that top on an x-only move.
  if (target.y == null && target.plat == null && item.on != null && smallDecoBase(item.classTsid, item.upgradeId)) target.y = item.y;
  if (pods && target.y == null && Number.isFinite(item.y)) target.y = item.y;
  // #1189: snapped in its own style (one out in the yard wears its yard style: indoorStyleOf).
  const snapped = snapPlacement(state, item.classTsid, target, item.id, indoorStyleOf(item));
  if (!snapped) return { ok: false, reason: 'loading', msg: MODEL_TEXT.loading };
  // Over the yard: refused when it stays indoors or the yard is full (the yard's own allowance).
  if (snapped.yardRefused) return { ok: false, reason: snapped.yardRefused, msg: snapped.msg };
  // #1189: out to the yard only with nothing resting on it (its mantel and hearth are the room's).
  if (snapped.yard && !isYardPiece(item) && riders(state, item.id).length) return { ok: false, reason: 'not_empty', msg: YARD_PIECE_TEXT.notEmpty };
  const dx = snapped.x - item.x;
  const dy = snapped.y - item.y;
  item.x = snapped.x;
  item.y = snapped.y;
  item.on = snapped.on;
  // Lane annexroof: moved, it stands on its plat (a layout's sink, frontSink, is the layout's).
  delete item.sink;
  if (snapped.plat) item.plat = snapped.plat;
  else delete item.plat;
  if (snapped.builtInShelf) item.builtInShelf = true;
  else delete item.builtInShelf;
  // I644: which side wall a Light Switch hangs on, for its plate.
  if (snapped.side) item.side = snapped.side;
  else delete item.side;
  // #1189: out there it wears its yard style; brought in, its own again (nothing bought twice, nothing lost).
  if (snapped.yard) wearYardStyle(item, snapped.upgradeId);
  else if (isYardPiece(item) || typeof item.indoorStyle === 'string') wearIndoorStyle(item);
  // #1415 (I518): moving onto a tabletop host, built-in shelf, or out into the yard clears opt-in foreground depth.
  if (snapped.on != null || snapped.yard || snapped.builtInShelf || !canForegroundFurniture(item)) delete item.fg;
  for (const rider of riders(state, item.id)) {
    rider.x += dx;
    rider.y += dy;
  }
  return { ok: true, item };
}

/** PURE: may this placed piece turn round? Its class's say, but a Light Switch by the plate it wears (#1755), and never on a side wall (I644). */
export function canFlipPiece(item) {
  if (item?.side && crestGiant(item)) return false; // #1881: nor a crest over the Tower's door
  return isLightSwitch(item) ? !item.side && switchPlateOf(item).flips : furnitureDef(item?.classTsid)?.canFlip === true;
}

export function flipFurniture(state, id) {
  const item = itemById(state, id);
  if (!item) return { ok: false, reason: 'missing' };
  if (isEstateCloset(item)) return { ok: false, reason: 'built_in', msg: ESTATE_CLOSET_TEXT.fixed };
  if (!canFlipPiece(item)) {
    return { ok: false, reason: 'cannot_flip', msg: `A ${furnitureDef(item.classTsid).label} only faces one way.` };
  }
  item.facingRight = !item.facingRight;
  // I450: a top that isn't the same both ways (the Shelf of leaves, the Cat table) keeps its decorations on it.
  reseatRiders(state, item.id);
  if (item.on != null && smallDecoBase(item.classTsid, item.upgradeId)) reseatRiders(state, item.on);
  return { ok: true, item };
}

/**
 * #1380 (I507): cycle or set the diagonal angle of a placed room divider screen
 * (0 Flat -> -1 Angled Left -> 1 Angled Right -> 0 Flat). PURE.
 */
export function angleFurniture(state, id, next = null, opts = null) {
  const item = itemById(state, id);
  if (!item) return { ok: false, reason: 'missing' };
  if (!isRoomDividerScreen(item.classTsid, item.upgradeId)) {
    return { ok: false, reason: 'not_screen', msg: 'Only room divider screens can be angled.' };
  }
  const cur = cleanScreenAngle(item.angle);
  const target = next == null ? (cur === 0 ? -1 : cur < 0 ? 1 : 0) : cleanScreenAngle(next);
  if (target === 0) delete item.angle;
  else item.angle = target;
  // Re-clamp horizontally to the updated foreshortened/flat width.
  item.x = horizontalClamp(state, item.classTsid, item.x, item.upgradeId || '', item.plat || null, { angle: target, y: item.y, ...(opts?.bogStyle !== undefined ? { bogStyle: opts.bogStyle } : {}) });
  if (isModelDecor(state) && item.on == null) fitModelHomeFurniture(state);
  return { ok: true, item, angle: target, label: screenAngleLabel(target) };
}

/**
 * I510: step to the next shape (Landscape, Portrait, Square: #1969) or set one on a placed Snap Photo Frame.
 * Clamps wall height cleanly so taller frames stay inside the room's ceiling/floor bounds. PURE.
 */
export function toggleSnapFrameOrientation(state, id, next = null, opts = null) {
  const item = itemById(state, id);
  if (!item) return { ok: false, reason: 'missing' };
  if (item.classTsid !== SNAP_FRAME_CLASS) {
    return { ok: false, reason: 'not_snap_frame', msg: 'Only Snap Frames can change shape.' };
  }
  const target = next == null ? nextFrameOrientation(item.orientation) : cleanFrameOrientation(next);
  if (target !== 'landscape') item.orientation = target;
  else delete item.orientation;
  const snapped = snapPlacement(state, item.classTsid, { x: item.x, y: item.y, orientation: target, ...(opts?.bogStyle !== undefined ? { bogStyle: opts.bogStyle } : {}) }, item.id, item.upgradeId || '');
  if (snapped) {
    item.x = snapped.x;
    item.y = snapped.y;
  }
  return { ok: true, item, orientation: target };
}

/**
 * #1984 (ours): the holders a wall piece may draw in instead of its own (`over` on the row), so In front
 * puts a wall lamp over the cabinet it hangs across. Glitch drew every wall piece in WALL_FURN, under all
 * the floor furniture, whatever its z. Never `front`: it stays behind the players.
 */
export const WALL_OVER_HOLDERS = Object.freeze(['rug', 'bookshelf', 'chair']);

/** A row's `over`, or '' for none. */
export function cleanOver(value) {
  return WALL_OVER_HOLDERS.includes(value) ? value : '';
}

/** PURE (#1984): the nearest holder of a piece that wall piece `item` hangs across, or '' when it crosses none. */
function wallOverFor(state, item) {
  const byId = new Map(state.placed.map((row) => [row.id, row]));
  const hostOf = (row) => {
    let cur = row;
    for (let n = 0; cur?.on && byId.has(cur.on) && n < 32; n += 1) cur = byId.get(cur.on);
    return cur;
  };
  const box = (row) => {
    const { w, h } = furnitureSize(row.classTsid, row.upgradeId, row);
    return { l: row.x - w / 2, r: row.x + w / 2, t: row.y - h, b: row.y };
  };
  const a = box(item);
  let best = -1;
  for (const row of state.placed) {
    if (row.id === item.id || isYardPiece(row)) continue;
    const host = hostOf(row);
    if (host.slot === 'wall') continue;
    const at = WALL_OVER_HOLDERS.indexOf(furnitureHolderOf(host));
    if (at <= best) continue;
    const b = box(row);
    if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) best = at;
  }
  return best >= 0 ? WALL_OVER_HOLDERS[best] : '';
}

/**
 * Bring a piece in front of everything else (or behind, with `back`). #1984: a wall piece brought in
 * front draws over the floor pieces it hangs across too (`over`); Behind puts it back on the wall.
 */
export function restackFurniture(state, id, back = false) {
  const item = itemById(state, id);
  if (!item) return { ok: false, reason: 'missing' };
  if (isEstateCloset(item)) return { ok: false, reason: 'built_in', msg: ESTATE_CLOSET_TEXT.fixed };
  if (item.slot === 'wall') {
    const over = back ? '' : wallOverFor(state, item);
    if (over) item.over = over;
    else delete item.over;
  }
  const zs = state.placed.map((row) => row.z);
  item.z = back ? Math.min(...zs) - 1 : Math.max(...zs) + 1;
  return { ok: true, item };
}

/**
 * furniture_pickup: the piece (and anything resting on it) returns to private
 * furniture storage. A storage bag that still holds things cannot be picked up.
 */
export function pickUpFurniture(state, id) {
  const item = itemById(state, id);
  if (!item) return { ok: false, reason: 'missing' };
  if (isEstateCloset(item)) return { ok: false, reason: 'built_in', msg: ESTATE_CLOSET_TEXT.fixed };
  const lifted = [item, ...riders(state, item.id)];
  // canPickup (bag_furniture_cabinet.js 446-450, bag_furniture_sdb.js 878-883): storage must be empty first.
  // #1881: and a Giant's crest without its Icon.
  const full = lifted.map((row) => storagePickupLock(row) || crestLock(row)).find(Boolean);
  if (full) {
    return { ok: false, reason: 'not_empty', msg: full };
  }
  const ids = new Set(lifted.map((row) => row.id));
  state.placed = state.placed.filter((row) => !ids.has(row.id));
  for (const row of lifted) {
    // #1189: one picked up out in the yard goes into storage in its own style (a Fireplace's, not its Camp Fire Pit).
    if (isYardPiece(row)) wearIndoorStyle(row);
    // G358: an upgraded piece keeps its upgrade in storage (furniture_pickup moves the stack, props and all).
    const styles = storedStyles(state, row.classTsid);
    state.storage[row.classTsid] = (state.storage[row.classTsid] || 0) + 1;
    if (isStyled(row)) {
      const { classTsid, ...style } = copyStyle(row, { classTsid: row.classTsid });
      styles.push(style);
      state.styles[row.classTsid] = styles;
    }
  }
  const strings = lifted.filter((row) => row.classTsid === KEEPSAKE_CLASS && row.strung === true).length;
  return {
    ok: true,
    lifted: lifted.map((row) => row.classTsid),
    pieces: lifted.map((row) => ({ classTsid: row.classTsid, upgradeId: row.upgradeId || '', ...(row.strung === true ? { strung: true } : {}) })),
    strings,
  };
}

/**
 * Apply a swatch. Floors and ceilings take one per floor (homes_set_floor /
 * homes_set_ceiling). Wallpaper goes on the whole room, or with `segment` on one
 * wall segment (the client's HandOfDecorator: dropping a swatch in the middle of
 * a segment papers that segment, anywhere else on the wall papers the room).
 */
export function setHomeTexture(state, kind, key, { segment = null, includeLab = false, labTier = 0 } = {}) {
  if (!TEXTURE_KINDS.includes(kind)) return { ok: false, reason: 'bad_kind' };
  if (isModelDecor(state)) return { ok: false, reason: 'locked', msg: MODEL_TEXT.locked };
  if (!textureOk(kind, key, state?.place, { includeLab, labTier })) return { ok: false, reason: 'unknown', msg: 'That swatch is not available.' };
  const name = textureConfig(kind, key).name;
  if (kind === 'wall') {
    const slots = wallSlots(state);
    if (!Array.isArray(state.walls) || state.walls.length !== slots) state.walls = Array(slots).fill(state.wall);
    if (segment != null) {
      const i = Math.floor(Number(segment));
      if (!Number.isFinite(i) || i < 0 || i >= slots) return { ok: false, reason: 'bad_segment' };
      if (state.walls[i] === key) return { ok: false, reason: 'same' };
      state.walls[i] = key;
      if (state.walls.every((row) => row === key)) state.wall = key;
      return { ok: true, key, name, segment: i };
    }
    if (state.wall === key && state.walls.every((row) => row === key)) return { ok: false, reason: 'same' };
    state.wall = key;
    state.walls = Array(slots).fill(key);
    return { ok: true, key, name };
  }
  if (state[kind] === key) return { ok: false, reason: 'same' };
  state[kind] = key;
  return { ok: true, key, name };
}

/**
 * I571 (#1411 / #1572, Osprey; Austin 2026-12-19, Explainer dec-19-afternoon-check call 8, ours: Glitch's
 * apartments had no Decorate at all): each Froughtful Villa Bog apartment pod may have its own walls, floor
 * and ceiling, kept as `state.bogPodStyles[layout][podId] = { wall, walls, floor, ceiling }` (any may be
 * missing: that kind is the apartment's, bog-apartment.js bogPodLook). Only known layouts and their pods,
 * and only swatches the room's own may hold (textureOk, as normalizeHomeDecorState checks the room's). PURE.
 */
function normalizeBogPodStyles(raw, state) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const slots = wallSlots(state);
  const ok = (kind, key) => textureOk(kind, key, 'apartment', { includeLab: true, labTier: 5 });
  const out = {};
  for (const layout of BOG_APARTMENT_LAYOUTS) {
    const byPod = raw[layout];
    if (!byPod || typeof byPod !== 'object' || Array.isArray(byPod)) continue;
    const pods = {};
    for (const pod of bogStyleSpec(layout).pods) {
      const row = byPod[pod.id];
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      const clean = {};
      const wall = cleanKey(row.wall);
      if (wall && ok('wall', wall)) {
        clean.wall = wall;
        const walls = Array.isArray(row.walls) ? row.walls.slice(0, slots).map((k) => (ok('wall', cleanKey(k)) ? cleanKey(k) : wall)) : [];
        if (walls.length === slots && walls.some((k) => k !== wall)) clean.walls = walls;
      }
      for (const kind of ['floor', 'ceiling']) {
        const key = cleanKey(row[kind]);
        if (key && ok(kind, key)) clean[kind] = key;
      }
      if (Object.keys(clean).length) pods[pod.id] = clean;
    }
    if (Object.keys(pods).length) out[layout] = pods;
  }
  return Object.keys(out).length ? out : null;
}

/** I571: drop a pod's override of `kind` where it now matches the apartment's (and empty pods and layouts). */
function pruneBogPodStyle(state, layout, podId) {
  const all = state.bogPodStyles;
  const row = all?.[layout]?.[podId];
  if (!row) return;
  const slots = wallSlots(state);
  const walls = Array.isArray(state.walls) && state.walls.length === slots ? state.walls : Array(slots).fill(state.wall);
  if (row.walls && row.walls.every((k) => k === row.wall)) delete row.walls;
  if (row.wall) {
    const mine = row.walls || Array(slots).fill(row.wall);
    if (mine.length === walls.length && mine.every((k, i) => k === walls[i])) {
      delete row.wall;
      delete row.walls;
    }
  }
  for (const kind of ['floor', 'ceiling']) if (row[kind] && row[kind] === state[kind]) delete row[kind];
  if (!Object.keys(row).length) delete all[layout][podId];
  if (!Object.keys(all[layout] || {}).length) delete all[layout];
  if (!Object.keys(all).length) delete state.bogPodStyles;
}

/**
 * I571: apply a swatch to one pod (`podId`) of Bog `layout` only ("This room"): the same checks as the
 * whole room's (setHomeTexture: a Lab swatch needs its tier, `segment` papers one wall section), kept
 * on the pod. Swatches are free, as the room's are. Returns setHomeTexture's answer with `podId`.
 */
export function setBogPodTexture(state, layout, podId, kind, key, opts = {}) {
  if (!state || state.place !== 'apartment') return { ok: false, reason: 'not_apartment' };
  if (!BOG_APARTMENT_LAYOUTS.includes(layout)) return { ok: false, reason: 'unknown_layout' };
  if (!bogStyleSpec(layout).pods.some((p) => p.id === podId)) return { ok: false, reason: 'unknown_pod' };
  if (!TEXTURE_KINDS.includes(kind)) return { ok: false, reason: 'bad_kind' };
  const look = bogPodLook(state, layout, podId);
  const room = { place: 'apartment', layout: 'house', wallSegments: state.wallSegments, wall: look.wall, walls: Array.isArray(look.walls) ? [...look.walls] : undefined, floor: look.floor, ceiling: look.ceiling };
  const res = setHomeTexture(room, kind, key, opts);
  if (!res.ok) return { ...res, podId };
  state.bogPodStyles ||= {};
  state.bogPodStyles[layout] ||= {};
  const row = (state.bogPodStyles[layout][podId] ||= {});
  if (kind === 'wall') {
    row.wall = room.wall;
    row.walls = [...room.walls];
  } else {
    row[kind] = room[kind];
  }
  pruneBogPodStyle(state, layout, podId);
  return { ...res, podId };
}

/**
 * I571: a swatch on the whole Bog apartment ("Whole apartment"): the room's own (setHomeTexture), and
 * every pod that has its own of that kind takes it too, in every layout, so the whole apartment shows it.
 */
export function setBogTextureEverywhere(state, kind, key, opts = {}) {
  const res = setHomeTexture(state, kind, key, opts);
  if (!res.ok && res.reason !== 'same') return res;
  let pods = 0;
  for (const [layout, byPod] of Object.entries(state?.bogPodStyles || {})) {
    for (const podId of Object.keys(byPod || {})) {
      if (!byPod[podId]?.[kind]) continue;
      const r = setBogPodTexture(state, layout, podId, kind, key, opts);
      if (r.ok) pods += 1;
      else pruneBogPodStyle(state, layout, podId);
    }
  }
  if (res.ok) return { ...res, pods };
  return pods ? { ok: true, key, name: textureConfig(kind, key).name, ...(opts.segment != null ? { segment: Math.floor(Number(opts.segment)) } : {}), pods } : res;
}

/**
 * locations/inc_homes.js homes_get_expand_costs (one floor): each new wall
 * segment takes `num_floors` Wall Segments, and the room stops at
 * MAX_WALL_SEGMENTS.
 */
export function quoteInteriorExpansion(state, inv = {}) {
  if (isModelDecor(state)) return { ok: false, reason: 'locked', remaining: 0, items: {}, msg: MODEL_TEXT.size };
  const remaining = HOME_LIMITS.MAX_WALL_SEGMENTS - state.wallSegments;
  const items = { wall_segment: 1 };
  if (remaining <= 0) return { ok: false, reason: 'max', remaining: 0, items, msg: 'Your house is as wide as a house can be.' };
  const have = Math.max(0, Math.floor(finite(inv?.wall_segment, 0)));
  if (have < items.wall_segment) {
    return { ok: false, reason: 'need_items', remaining, items, msg: 'Expanding a wall takes one Wall Segment.' };
  }
  return { ok: true, remaining, items };
}

export function expandInterior(state, inv = {}) {
  const quote = quoteInteriorExpansion(state, inv);
  if (!quote.ok) return quote;
  inv.wall_segment -= quote.items.wall_segment;
  state.wallSegments += 1;
  // homes_extend: the new segment repeats the last wall before the right end cap.
  if (Array.isArray(state.walls) && state.walls.length >= 2) {
    state.walls.splice(state.walls.length - 1, 0, state.walls[state.walls.length - 2]);
  }
  return { ok: true, wallSegments: state.wallSegments, width: interiorWidth(state) };
}

/**
 * locations/inc_homes.js homes_get_expand_costs `unexpand` (2012-03-30): wall
 * segments past MIN_WALL_SEGMENTS can come off again. Glitch refunded a fixed
 * set of parts for each, num_floors times (2 Wood Posts, 6 Boards, 7 or 8
 * Barnacle Talc, a Beam on even segments, a Girder every fourth), from below
 * the starting width too, worth about 820 more than the Wall Segment it took.
 *
 * G1334, ours (Austin 2026-11-27: "refund only what the player spent"): an
 * un-expand gives back what that expansion took. The house's ground floor keeps
 * it (`paid`, by the width the expansion made: expandHouseFloors records it).
 * A segment past the starting seven with no record (expanded before this) gives
 * one Wall Segment, the least an expansion ever cost; a segment the house came
 * with gives nothing. #766 (Austin 2026-11-28, "refund what was paid"): on a
 * house with upper floors it also gives back that segment's share of each floor
 * its record does not hold, at the price that floor was built at (Glitch's
 * items or the old Planks: js/home-costs.js unexpandItems). The site banks
 * the same (groddle-afternoon-site LedgerMath built), so the refund stands in
 * the ledger.
 */
const PAID_CLASSES = HOUSE_COST_CLASSES;

function normalizePaid(raw, wallSegments) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, items] of Object.entries(raw)) {
    const w = Math.floor(Number(key));
    if (!Number.isFinite(w) || w <= HOME_LIMITS.MIN_WALL_SEGMENTS || w > wallSegments || !items || typeof items !== 'object') continue;
    const row = {};
    for (const cls of PAID_CLASSES) {
      const n = Math.floor(finite(items[cls], 0));
      if (n > 0) row[cls] = Math.min(n, 99);
    }
    if (Object.keys(row).length) out[w] = row;
  }
  return out;
}

/**
 * What un-expanding the house as it stands, on `floors` floors, gives back (see above). `built`:
 * the upper floors' price records (js/home-floors.js `built`, home-costs.js floorPrices).
 */
export function unexpandRefund(state, floors = 1, built = []) {
  const w = Math.floor(finite(state?.wallSegments, HOME_LIMITS.START_WALL_SEGMENTS));
  return unexpandItems(w, floors, state?.paid?.[w] || null, built);
}

/** expandHouseFloors: what this expansion took, kept for its un-expand. */
export function recordExpansionPaid(state, items) {
  const row = {};
  for (const cls of PAID_CLASSES) if (Number(items?.[cls]) > 0) row[cls] = Math.floor(Number(items[cls]));
  state.paid = { ...(state.paid || {}), [state.wallSegments]: row };
}

export const UNEXPAND_TEXT = Object.freeze({
  button: 'Un-expand',
  title: 'Un-expand your house',
  body: 'Un-expanding will remove one expansion from the right side of your house, making your house narrower by one wall segment.',
  refund: 'You’ll be refunded the following materials:',
  confirmTitle: 'Un-expand your house?',
  confirm: "Are you sure you want to un-expand? Your stuff will automatically move over, don't worry.",
  yes: 'Yes. Un-expand it!',
  no: 'Nevermind',
  min: 'Your house is already sooo small!',
  /** G1334, ours: a segment the house came with. */
  noRefund: 'This wall segment came with the house, so nothing is refunded.',
});

/** `floors`: the house's floors (its upper floors' shares come back too, #766). */
export function quoteInteriorUnexpand(state, floors = 1, built = []) {
  if (isModelDecor(state)) return { ok: false, reason: 'locked', count: 0, items: {}, msg: MODEL_TEXT.size };
  const inner = Math.max(0, Math.floor(finite(state?.wallSegments, HOME_LIMITS.START_WALL_SEGMENTS)) - 2);
  const count = state?.layout === 'tower' ? 0 : Math.max(0, inner - (HOME_LIMITS.MIN_WALL_SEGMENTS - 2));
  if (!count) return { ok: false, reason: 'min', count: 0, items: {}, msg: UNEXPAND_TEXT.min };
  return { ok: true, count, items: unexpandRefund(state, floors, built) };
}

/**
 * homes_unexpand: the last wall segment before the right end cap goes (its
 * wallpaper with it: the second-to-last swatch is dropped), and everything
 * standing in the last 300 px moves 150 px left. Returns the refund.
 */
export function unexpandInterior(state, inv = {}, floors = 1, built = []) {
  const quote = quoteInteriorUnexpand(state, floors, built);
  if (!quote.ok) return quote;
  const edge = interiorWidth(state) - 300;
  if (state.paid) {
    delete state.paid[state.wallSegments];
    if (!Object.keys(state.paid).length) delete state.paid;
  }
  state.wallSegments -= 1;
  if (Array.isArray(state.walls) && state.walls.length >= 2) {
    const last = state.walls.pop();
    state.walls[state.walls.length - 1] = last;
  }
  const moved = [];
  for (const row of state.placed) {
    if (row.x >= edge) {
      row.x -= SEGMENT_W;
      moved.push(row.id);
    }
  }
  fitPlacements(state, null);
  for (const [cls, n] of Object.entries(quote.items)) inv[cls] = (Number(inv[cls]) || 0) + n;
  return { ok: true, wallSegments: state.wallSegments, width: interiorWidth(state), items: { ...quote.items }, moved, edge };
}

export const DISPLAY_TEXT = Object.freeze({
  /** bag_furniture_sdb.js verbs.deposit drop_tip. */
  dropTip: 'Deposit',
  badItem: 'That cannot go in a display box.',
  otherClass: 'A Storage Display Box shows off one kind of thing at a time.',
  /** #1055, ours: something a box would take apart from what makes it its own (`what`: "how much it has been fed"). */
  loses: (what) => `That cannot go in a display box: it would lose ${what}.`,
});

/**
 * #922: whether a box keeps each unit of a class as its own copy (display.points): a tool, a potion
 * or powder with uses or charges, a jar's Fireflies, a bear's upgrades (js/tools.js copies). #1055:
 * every class the pack keeps copies of, a copy with words of its own too (its points beside its words).
 */
export function displayKeepsCopies(classTsid) {
  return Boolean(TOOL_CONDITION_CATALOG[classTsid]);
}

/**
 * #1055: whether a box keeps each copy's own words (display.tags): every class whose copies keep words
 * in the pack (js/tools.js copyTagKind: a Cubimal's name and battle level, a note's and a Book's words, a
 * Teleportation Script's destination, the Gazette's day, a lit pumpkin's phrases, a Still, a Draught's
 * Giant, a Piggy Plop's seeds).
 */
export function displayKeepsWords(classTsid) {
  return Boolean(copyTagKind(classTsid));
}

/**
 * #1055: classes whose copies each keep something of their own that is not a copy's words (a pack side
 * table outside js/tools.js), so a box cannot keep it and would lose it: `what` names it for the
 * refusal. The feature that keeps it says whether the copies leaving hold any (engine query
 * `boxLosesOwn`): a Chick never fed loses nothing and goes in. Glitch's box kept them, as the item
 * itself (chick.js fed_count, fortune_cookie.js, hogtied_piggy.js), so this is ours until they travel.
 */
export const DISPLAY_LOSES = Object.freeze({
  chick: 'how much it has been fed',
  piglet: 'how much it has been fed',
  caterpillar: 'how much it has been fed',
  fortune_cookie: 'the note inside it',
  fortune: 'its fortune',
  hogtied_piggy: 'how long it has until it wriggles free',
});

/**
 * #996 (Austin 2026-12-06): a quest item that is also its quest's reward goes in a display box once
 * that quest is done. The Ancestral Paperweight is returned in Carry That Weight II and handed back
 * as its reward (quests/help_juju_bandits_2.js 48 createItemFromFamiliar), but keeps its quest-item
 * tag, so `blocked` refused it. Glitch refused it too (items/juju_paperweight.js canDrop false). It
 * stays untradeable (display only, Not for sale) and still cannot be dropped or given
 * (inventions ours-sdb-display-only).
 */
export const DISPLAY_AFTER_QUEST = Object.freeze({ juju_paperweight: 'help_juju_bandits_2' });

/** PURE: whether `classTsid` is a quest reward a display box takes now, given the completed quest ids. */
export function displayQuestReward(classTsid, completed = []) {
  const quest = DISPLAY_AFTER_QUEST[cleanKey(classTsid)];
  return Boolean(quest && Array.isArray(completed) && completed.includes(quest));
}

/** is_trophy (item.js): a trophy (trophy_<badge>, not one of its pieces) or a trophy set out as decor. */
const isTrophy = (cls) => (/^trophy_/.test(cls) && !/_piece\d+$/.test(cls)) || isTrophyDecor(cls);

/**
 * Whether a Storage Display Box takes a class, as Glitch's did (bag_furniture_sdb.js verbs.deposit
 * drop_ok_code 624-636: `if (!stack.takeable_pickup) return false; takeable_drop_conditions must be
 * enabled; if (stack.is_bag || stack.is_trophy || stack.has_parent('furniture_base') ||
 * stack.hasTag('no_bag')) return false;` then its own kind or an empty box). So: not furniture, a
 * trophy, a bag (`bag`), a no_bag class (the Crafty Bot), or something that may not leave the pack
 * (`blocked`: a quest item, no_drop; what cannot be picked up is never in the pack, and a stack on the
 * floor goes by its own Pick up). Everything else goes in. Returns null, or { reason, msg }. #1091 (Austin
 * 2026-12-08): elements go in too, as before v0.98.0 (ours: Glitch's element_base canDrop refused them).
 * #996: an untradeable item goes in for display only (never for sale).
 *
 * #922 (Austin 2026-12-02): every tool goes in with its own wear. #1055 (Austin 2026-12-07, "Yes, as
 * Glitch"): a copy with words of its own too (a Cubimal's name and battle level, a note, a Book, a
 * script, the Gazette, a lit pumpkin, a Still, a Draught's Giant), with them (displayKeepsWords).
 * `loses`: what the copies going in keep of their own that a box cannot (DISPLAY_LOSES), '' for nothing.
 * #1094: no bag goes in (isDisplayBag), whatever the caller says.
 */
export function displayRefusal(box, classTsid, { bag = false, blocked = false, loses = '' } = {}) {
  if (!box || !isSdbClass(box.classTsid)) return { reason: 'not_box', msg: '' };
  const cls = cleanKey(classTsid);
  // #996 (Austin 2026-12-04, "Allow display-only"): something that may never go to another player
  // (js/tradeable.js: soulbound or no_trade, the Greeter Twig) goes in, shown and kept as Not for sale
  // (js/home-storage.js sdbUntradeable: never selling, only its owner takes it out; the site's
  // LedgerBoxes::buy refuses the class). Ours: Glitch's drop_ok_code (bag_furniture_sdb.js 624-636)
  // refused the soulbound twig through takeable_drop_conditions (#868, inventions ours-sdb-display-only).
  if (!cls || isFurniture(cls) || isTrophy(cls) || bag || isDisplayBag(cls) || NO_BAG_CLASSES.has(cls) || blocked) return { reason: 'bad_item', msg: DISPLAY_TEXT.badItem };
  if (box.display && box.display.classTsid !== cls) return { reason: 'other_class', msg: DISPLAY_TEXT.otherClass };
  if (loses) return { reason: 'loses', msg: DISPLAY_TEXT.loses(loses) };
  return null;
}

/**
 * #1094: a bag never goes in a display box, as in Glitch (bag_furniture_sdb.js drop_ok_code 631 and
 * deposit's valid_items 678-687: stack.is_bag). displayRefusal asks it itself, so every way in refuses
 * one (a drag, the Display picker, deposit, displayDeposit): the pack's bags (js/pack-slots.js
 * isBagClass) and the Gift Boxes, bags in Glitch (bag_gift_box_wrapped.js 18) and pack items here. A
 * wrapped one's contents belong to the box's id (features/gifts-feature.js), which a box's one class and
 * count would lose.
 */
export function isDisplayBag(classTsid) {
  const cls = cleanKey(classTsid);
  return isBagClass(cls) || SOURCE_RENAMABLE_BAGS.includes(cls);
}

/**
 * Storage Display Box: deposit pack items of one class (bag_furniture_sdb). #922: `points`, the
 * copies' own wear for a tool (the caller took them from js/tools.js), go in after the rest. #1055:
 * `tags`, their own words, beside them.
 */
export function displayDeposit(state, inv, id, classTsid, qty = 1, { points = [], tags = null, loses = '' } = {}) {
  const box = itemById(state, id);
  if (!box || !isSdbClass(box.classTsid)) return { ok: false, reason: 'not_box' };
  const cls = cleanKey(classTsid);
  const n = Math.max(1, Math.floor(finite(qty, 1)));
  const refused = displayRefusal(box, cls, { loses });
  if (refused) return { ok: false, ...refused };
  inv[cls] -= n;
  const display = { ...(box.display || {}), classTsid: cls, count: (box.display?.count || 0) + n };
  if (displayKeepsCopies(cls)) addDisplayCopies(display, n, points);
  else delete display.points;
  if (displayKeepsWords(cls)) addDisplayTags(display, n, tags || []);
  else delete display.tags;
  box.display = display;
  // I1217: filled again, it no longer shows what it sold out of.
  delete box.soldOut;
  return { ok: true, display: { ...box.display } };
}

/**
 * #922: `points`, the copies that came out (the newest), for the caller to give their wear back.
 * #1055: `tags`, their words (only when one has any).
 */
export function displayWithdraw(state, inv, id, qty = Infinity) {
  const box = itemById(state, id);
  if (!box?.display) return { ok: false, reason: 'empty' };
  const n = Math.min(box.display.count, Math.max(1, Math.floor(finite(qty, box.display.count))));
  inv[box.display.classTsid] = (inv[box.display.classTsid] || 0) + n;
  const keeps = displayKeepsCopies(box.display.classTsid);
  const out = takeDisplayStack(box.display, n);
  box.display.count -= n;
  const classTsid = box.display.classTsid;
  if (box.display.count <= 0) delete box.display;
  return { ok: true, classTsid, qty: n, ...(keeps ? { points: out.points } : {}), ...(out.tags ? { tags: out.tags } : {}) };
}

/**
 * The holders the client drew room furniture in, back to front (glitch-client
 * MiddleGroundRenderer.setupEndShapes 111-171; LocationRenderer.as 1440-1470 picks one by the
 * plat a piece stands on): CHASSIS (a placed Door), WALL_FURN, RUG_FURN, BOOKSHELF_FURN and
 * CHAIR_FURN under the avatars, then FG_FURN over them (front and ceiling pieces). A piece with no
 * plat (a trophy on the walk line) goes with the chair pieces.
 */
export const FURNITURE_HOLDERS = Object.freeze(['chassis', 'wall', 'rug', 'bookshelf', 'chair', 'front']);

/** The holder a placed piece (not a rider) draws in. */
export function furnitureHolderOf(item) {
  if (!item) return 'chair';
  if (item.slot === 'ceiling') return 'front';
  if (item.slot === 'wall') return cleanOver(item.over) || 'wall';
  if (item.slot === 'rug') return 'rug';
  if (item.classTsid === 'furniture_door') return 'chassis';
  if (item.fg === true && canForegroundFurniture(item)) return 'front';
  return item.plat in PLAT_DEPTH ? item.plat : 'chair';
}

/**
 * #1386: non-serializable tag carried on renderOrder() rider copies whose root host draws in
 * FG_FURN (e.g. a Reading Lamp or Table Lamp sitting on a front-plat table). Object spread
 * preserves own enumerable symbols while JSON.stringify and Object.keys ignore them.
 */
const HOST_FRONT = Symbol('hostFront');

/**
 * Back-to-front render order: by holder (FURNITURE_HOLDERS), then by z in each, as the client
 * sorted a location's furniture (LocationRenderer.as 2254 sortOn z). Tabletop decor draws just
 * above the piece it rests on (addItemJustAboveOtherItem), in that piece's holder.
 */
export function renderOrder(state) {
  const rows = [...state.placed];
  const ids = new Set(rows.map((row) => row.id));
  const byZ = (a, b) => a.z - b.z || a.id - b.id;
  const rank = (row) => FURNITURE_HOLDERS.indexOf(furnitureHolderOf(row));
  const hosts = rows.filter((row) => !row.on || !ids.has(row.on)).sort((a, b) => rank(a) - rank(b) || byZ(a, b));
  const out = [];
  const seen = new Set();
  const add = (row, hostFront = false) => {
    if (seen.has(row.id)) return;
    seen.add(row.id);
    const inFront = hostFront || furnitureDrawsInFront(row);
    out.push(hostFront ? { ...row, [HOST_FRONT]: true } : row);
    for (const rider of rows.filter((r) => r.on === row.id).sort(byZ)) add(rider, inFront);
  };
  hosts.forEach((row) => add(row, false));
  // A loop of riders (no host on the floor) still draws.
  rows.filter((row) => !seen.has(row.id)).sort(byZ).forEach((row) => add(row, false));
  return out;
}

/**
 * The slots whose pieces draw over the avatars. glitch-client LocationRenderer.as 1465-1468 hands a
 * stack on a `front` or `ceiling` placement plat to addForegroundFurnitureItem, the FG_FURN holder
 * that MiddleGroundRenderer.setupEndShapes (111-171) adds after OTHER_AV, YOUR_AVATAR and
 * FOREMOST_ITEMS; every other set (wall, rug, bookshelf, chair) goes in under the item holders.
 * A floor piece stands on the front plat when it is set down in front of the walk line (G1136).
 */
export const FRONT_FURNITURE_SLOTS = Object.freeze(['ceiling', 'front']);

/**
 * True when a placed piece draws over the avatars (FG_FURN): a ceiling piece, a special
 * floor piece on the front plat, or (#1386) a tabletop rider resting on a front-drawing host
 * (resolved via renderOrder's HOST_FRONT tag or an optional `placed` list/state).
 * #1362: PLACED_NORMALLY items standing directly on the floor never draw in FG_FURN over the avatar.
 */
export function furnitureDrawsInFront(item, placed = null) {
  if (!item) return false;
  if (item[HOST_FRONT] === true) return true;
  if (item.on && placed) {
    const list = Array.isArray(placed) ? placed : Array.isArray(placed.placed) ? placed.placed : null;
    if (list) {
      const byId = new Map(list.map((row) => [row.id, row]));
      let cur = item;
      const seen = new Set();
      while (cur?.on && byId.has(cur.on) && !seen.has(cur.id)) {
        seen.add(cur.id);
        cur = byId.get(cur.on);
      }
      if (cur && cur !== item) return furnitureDrawsInFront(cur);
    }
  }
  if (FRONT_FURNITURE_SLOTS.includes(item?.slot)) return true;
  if (item?.fg === true && canForegroundFurniture(item)) return true;
  if (PLACED_NORMALLY.includes(item?.classTsid)) return false;
  return item?.slot === 'floor' && !item.on && item.plat === 'front';
}

/**
 * Band zIndex slots for floor-depth bags and Gift Boxes inside `home-furniture` (bookshelf, chair)
 * and `home-furniture-front` (front), given `ordered = renderOrder(state)` where each piece `i`
 * gets `zIndex = i` (I468). Riders inherit their root host's holder; fractional offsets keep
 * `bookshelf` behind `chair` even with no chair furniture between them, and all under 9999.
 */
export function floorBandSlots(ordered = []) {
  const rows = Array.isArray(ordered) ? ordered : [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  const rootRank = (row) => {
    let cur = row;
    const seen = new Set();
    while (cur?.on && byId.has(cur.on) && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = byId.get(cur.on);
    }
    return FURNITURE_HOLDERS.indexOf(furnitureHolderOf(cur));
  };
  let bookshelf = -1;
  let chair = -1;
  let front = -1;
  rows.forEach((row, i) => {
    const r = rootRank(row);
    if (r <= 3) bookshelf = i;
    if (r <= 4) chair = i;
    if (r <= 5) front = i;
  });
  return { bookshelf: bookshelf + 0.25, chair: chair + 0.5, front: front + 0.75 };
}

/**
 * First visit: lay the furniture_populate starter kit out as a cosy room, so a
 * new house is lived in from the start. Everything stays movable. The blank
 * Room / Tabletop / Wall Decoration frames (their art came from credit
 * upgrades) wait in storage for the player to place.
 */
export function arrangeStarterRoom(state) {
  const plan = [
    ['bag_furniture_smallcabinet', 160],
    ['furniture_floorlamp', 262],
    ['furniture_table', 480],
    ['furniture_chair', 362, null, { facingRight: true }],
    ['furniture_ceilinglamp', 480],
    ['furniture_shelf', 160, 430],
    ['furniture_shelf', 690, 410],
    ['bag_furniture_sdb', 810, 560],
    ['bag_furniture_sdb', 890, 560],
  ];
  for (const [classTsid, x, y, extra] of plan) {
    if (!state.storage[classTsid]) continue;
    placeFurniture(state, {}, classTsid, y == null ? { x } : { x, y }, extra || {});
  }
  return state;
}

/** Seed a furnished, lived-in room (QA demo and the decorate tutorial). */
export function furnishDemoRoom(state) {
  const add = (classTsid, x, y = null, extra = {}) => {
    state.storage[classTsid] = (state.storage[classTsid] || 0) + 1;
    const placed = placeFurniture(state, {}, classTsid, y == null ? { x } : { x, y }, extra);
    return placed.item;
  };
  add('furniture_rug', 420);
  add('furniture_bookcase', 150);
  add('furniture_table', 420);
  add('furniture_chair', 300, null, { facingRight: true });
  add('furniture_chair', 540, null, { facingRight: false });
  add('furniture_tablelamp', 380);
  add('furniture_floorlamp', 640);
  add('furniture_sofa', 790);
  add('furniture_shelf', 790, 420);
  add('furniture_painting', 290, 440);
  add('furniture_largewindow', 560, 440);
  add('bag_furniture_sdb', 920, 500);
  add('furniture_ceilinglamp', 420);
  add('furniture_walllamp', 680, 420);
  return state;
}
