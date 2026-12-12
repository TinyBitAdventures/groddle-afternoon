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

import { TROPHY_DECOR, isTrophyDecor, trophyHoldings } from './home-trophies.js?v=956b9429';
import { HOUSE_RADIO_CLASS, HOUSE_RADIO_DECOR, normalizeHouseRadio } from './house-radio.js?v=d9cb3c50';
import { KEEPSAKE_CLASS, KEEPSAKE_DECOR } from './glitchmas-keepsake.js?v=a141706a';
import { HALL_FURNITURE_DECOR, LIBRARY_FURNITURE_DECOR } from './group-hall-furniture.js?v=79a83af8';
import { HALL_STYLE, HALL_TEXTURES, LIBRARY_STYLE, LIBRARY_TEXTURES, isHallTexture, isLibraryTexture } from './group-hall-style.js?v=d0fdbcb9';
import {
  FURNITURE_CATALOG,
  FURNITURE_STARTER_KIT,
  HOME_LIMITS,
  HOME_TEXTURE_CONFIGS,
} from './homes-catalog.js?v=021ff424';
import { cleanHistory, cleanUpgradeId, upgradeArt, upgradeRow } from './furniture-upgrades.js?v=a54721fb';
import { FURNITURE_PLATS } from './furniture-plats-data.js?v=c15fdb7d';
import { HEARTH_LEDGES } from './hearth-ledges-data.js?v=eee087db';
import { SHELF_LINES } from './shelf-lines-data.js?v=2300f440';
import { SDB_COUNT_MAX, SDB_PRICE_MAX, addDisplayCopies, addDisplayTags, displayCopies, displayTags, isCabinetClass, isSdbClass, normalizeContents, sdbSells, storagePickupLock, takeDisplayStack } from './home-storage.js?v=22de6cb0';
import { TOOL_CONDITION_CATALOG, copyTagKind } from './tools.js?v=a4443966';
import { NO_BAG_CLASSES } from './pack-slots-data.js?v=800f664c';
import { OLD_STORAGE_DECOR, isOldStorageDecor, isTrophyCaseClass, normalizeCaseTrophies } from './old-house-storage.js?v=0ad9180e';
import { isBagClass, stackMaxOf } from './pack-slots.js?v=be7cf866';
import { SOURCE_RENAMABLE_BAGS } from './bag-names.js?v=a93d53c4';
import { HOUSE_COST_CLASSES, unexpandItems } from './home-costs.js?v=d35651dc';
import { APT_LOOK, APT_STYLE, APT_TEXTURES, isAptTexture } from './apartment-style.js?v=36b460a3';
import { SNAP_FRAME_CLASS, cleanFit, cleanSnapId } from './snap-frame.js?v=74b8dfd1';
import { copyLightSettings } from './home-lights.js?v=c1d62b31';
import { copyFireSetting } from './home-fireplace.js?v=d9ea6272';
import { YARD_PIECE_DEPTH, YARD_PIECE_TEXT, goesOutdoors, isYardPiece, overYard, yardX } from './home-campfire.js?v=e44c6973';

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
/** HandOfDecorator.as 102 plat_under_allowance: a plat this far over the pointer still counts as under it. */
export const PLAT_UNDER_ALLOWANCE = 10;

/** A standing set's plat line (world y). */
export function platLineY(set) {
  return INTERIOR.floorY + PLAT_DEPTH[set];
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
  if (classTsid === KEEPSAKE_CLASS) return KEEPSAKE_DECOR; // G1375: the Glitchmas Tree keepsake (js/glitchmas-keepsake.js)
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
export function furnitureSize(classTsid, upgradeId = '') {
  const def = furnitureDef(classTsid);
  if (!def) return { w: 0, h: 0 };
  const art = upgradeArt(classTsid, upgradeId);
  if (art) {
    // #1060: the Rook Claw Ceiling Lamp's art is its half-size iconic picture, drawn at Glitch's placed size.
    const k = placedScale(art);
    return k === 1 ? { w: art.w, h: art.h } : { w: Math.round(art.w * k), h: Math.round(art.h * k) };
  }
  const s = furnitureScale(classTsid);
  return { w: Math.round(def.art.w * s), h: Math.round(def.art.h * s) };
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
  'furniture_tabledeco:373': 'TEST Blocko Blue: a test style',
  'furniture_tabledeco:374': 'TEST Blocko Red: a test style',
  'furniture_tabledeco:375': 'TEST Blocko Yellow: a test style',
  'furniture_tabledeco:376': 'TEST Blocko Wide Red: a test style',
  'furniture_tabledeco:377': 'TEST Blocko Wide Blue: a test style',
  'furniture_tabledeco:378': 'TEST Blocko Green: a test style',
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

/** One placed piece's lines, [x1, y1, x2, y2] from its art's bottom centre facing right (data rows). */
export function piecePlatRows(classTsid, upgradeId = '') {
  const rows = FURNITURE_PLATS[classTsid];
  if (!rows) return [];
  const id = cleanUpgradeId(classTsid, upgradeId);
  return (id ? rows.upgrades?.[id] : rows.base) || [];
}

/**
 * PURE: every placed piece's lines in `state` (a room's decor) in world px, the room starting at
 * world x `x0`: { id, x1, y1, x2, y2, pc_perm: -1, item_perm, furnitureId, reachOpen: true }, x1 <= x2.
 */
export function furniturePlatforms(state, x0 = 0) {
  const out = [];
  const minY = INTERIOR.ceilingY + FURNITURE_HEADROOM;
  for (const item of Array.isArray(state?.placed) ? state.placed : []) {
    const rows = piecePlatRows(item.classTsid, item.upgradeId);
    if (!rows.length) continue;
    const s = pieceScale(item.classTsid, item.upgradeId);
    const dir = item.facingRight === false ? -1 : 1;
    const x = x0 + finite(item.x);
    const y = finite(item.y, INTERIOR.floorY);
    rows.forEach(([ax1, ay1, ax2, ay2, itemPerm = -1], i) => {
      let a = { x: Math.round(x + dir * ax1 * s), y: Math.round(y + ay1 * s) };
      let b = { x: Math.round(x + dir * ax2 * s), y: Math.round(y + ay2 * s) };
      if (a.x > b.x) [a, b] = [b, a];
      if (a.x === b.x || Math.min(a.y, b.y) < minY) return;
      out.push({ id: `${FURNITURE_LINE_PREFIX}${item.id}-${i}`, x1: a.x, y1: a.y, x2: b.x, y2: b.y, pc_perm: -1, item_perm: itemPerm === -1 ? -1 : 0, furnitureId: item.id, reachOpen: true });
    });
  }
  return out;
}

/** A line furniturePlatforms made. */
export function isFurnitureLine(line) {
  return String(line?.id || '').startsWith(FURNITURE_LINE_PREFIX);
}

function finite(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function cleanKey(value) {
  return String(value || '').replace(/[^a-z0-9_]/gi, '').slice(0, 64);
}

/**
 * Whether `key` is a swatch of `kind` for a room in `place`: the house's swatches anywhere, and in
 * your apartment ('apartment') its own Apt Suite ones too (js/apartment-style.js; inventions:
 * apartment-room-styles). A house never takes the apartment's.
 */
function textureOk(kind, key, place = '') {
  if (place === 'apartment' && isAptTexture(kind, key)) return true;
  if (place === 'hall' && isHallTexture(kind, key)) return true;
  // The Library's room (lane library408): its own wall and ceiling only; its floor, its own or the homes'.
  if (place === 'library') return isLibraryTexture(kind, key) || (kind === 'floor' && Boolean(HOME_TEXTURE_CONFIGS[TEXTURE_CONFIG_KEY[kind]]?.[key]));
  return Boolean(HOME_TEXTURE_CONFIGS[TEXTURE_CONFIG_KEY[kind]]?.[key]);
}

export function textureConfig(kind, key) {
  return HOME_TEXTURE_CONFIGS[TEXTURE_CONFIG_KEY[kind]]?.[key] || APT_TEXTURES[TEXTURE_CONFIG_KEY[kind]]?.[key] || HALL_TEXTURES[TEXTURE_CONFIG_KEY[kind]]?.[key] || LIBRARY_TEXTURES[TEXTURE_CONFIG_KEY[kind]]?.[key] || null;
}

/**
 * A swatch's category heading. Some configs have none (the Rook Forest floor and ceiling, G400):
 * SwatchBagUI sorted them under CATEGORY_OTHER, "swatches have a null category need to be shown too!".
 */
export function textureCategory(row) {
  return String(row?.category || '').trim() || 'Other';
}

/** The swatches of `kind` in a room in `place`: in your apartment its own Apt Suite one first, then the house's. */
export function listTextures(kind, { place = '' } = {}) {
  const all = Object.values(HOME_TEXTURE_CONFIGS[TEXTURE_CONFIG_KEY[kind]] || {});
  const sorted = all.sort((a, b) => textureCategory(a).localeCompare(textureCategory(b)) || a.name.localeCompare(b.name));
  if (place === 'hall') return [...Object.values(HALL_TEXTURES[TEXTURE_CONFIG_KEY[kind]] || {}), ...sorted];
  if (place === 'library') return [...Object.values(LIBRARY_TEXTURES[TEXTURE_CONFIG_KEY[kind]] || {}), ...(kind === 'floor' ? sorted : [])];
  return place === 'apartment' ? [...Object.values(APT_TEXTURES[TEXTURE_CONFIG_KEY[kind]] || {}), ...sorted] : sorted;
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
  // G1136: the plat a floor piece stands on (fitPlacements puts it there, or on the nearest plat).
  if (out.slot === 'floor' && !out.on && standingSets(classTsid).includes(row?.plat)) out.plat = row.plat;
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
  }
  if (isCabinetClass(classTsid) && Array.isArray(row?.contents) && row.contents.some(Boolean)) {
    out.contents = normalizeContents(classTsid, row.contents, (c) => stackMaxOf(c));
    if (!out.contents.some(Boolean)) delete out.contents;
  }
  // #897: the Snap a Snap Frame shows (its id at the site; js/snap-frame.js), kept with the house.
  if (classTsid === SNAP_FRAME_CLASS) {
    const snap = cleanSnapId(row?.snap);
    if (snap) out.snap = snap;
    // I342: which part of the Snap it shows (Fit in the frame), kept with the house so visitors see the same.
    const fit = cleanFit(row?.fit);
    if (fit) out.fit = fit;
  }
  // G1375: a Glitchmas Tree keepsake's lights (js/glitchmas-keepsake.js), kept with the house.
  if (classTsid === KEEPSAKE_CLASS && row?.lit === true) out.lit = true;
  if (classTsid === KEEPSAKE_CLASS && row?.strung === true) out.strung = true;
  // #1152 (ours, js/home-lights.js): a light's dimmer level and a shelf's under-shelf light, kept with the house.
  copyLightSettings(row, out);
  // #1173 (ours, js/home-fireplace.js): a Fireplace's fire, lit or out, kept with the house.
  copyFireSetting(row, out);
  // #1189 (ours, js/home-campfire.js): a Camp Fire Pit out in the yard keeps its spot there (room x, the yard's
  // ground); anything else marked so (a style changed by hand) comes back into the room (fitPlacements).
  if (row?.yard === true && out.slot === 'floor' && goesOutdoors(classTsid, out.upgradeId)) {
    out.yard = true;
    out.on = null;
    delete out.plat;
  }
  // G683: a 2011 trophy case's trophies on show (js/old-house-storage.js).
  if (isTrophyCaseClass(classTsid) && Array.isArray(row?.trophies)) {
    const trophies = normalizeCaseTrophies(classTsid, row.trophies);
    if (trophies.some(Boolean)) out.trophies = trophies;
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

export function normalizeHomeDecorState(seed = {}) {
  const storage = {};
  for (const [cls, n] of Object.entries(seed?.storage || {})) {
    const key = cleanKey(cls);
    const count = Math.max(0, Math.min(MAX_STORAGE_STACK, Math.floor(finite(n, 0))));
    if (isFurniture(key) && count > 0) storage[key] = count;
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
    layout: seed?.layout === 'tower' ? 'tower' : 'house',
    starterKit: seed?.starterKit === true,
    storage,
    placed,
    nextId: Math.max(maxId + 1, Math.floor(finite(seed?.nextId, 1))),
    wallSegments,
  };
  // #782: the House Radio's state, kept with the house's ground floor (homes-feature).
  if (seed?.houseRadio && out.layout === 'house') out.houseRadio = normalizeHouseRadio(seed.houseRadio);
  const paid = normalizePaid(seed?.paid, wallSegments);
  if (Object.keys(paid).length) out.paid = paid;
  const styles = normalizeStyles(seed?.styles, storage);
  if (Object.keys(styles).length) out.styles = styles;
  // Your apartment (js/apartment-style.js): its style is its own. An apartment saved before styles
  // (no `look`) carries the house's starter keys its old seed wrote, never shown: it reads as Apt Suite.
  // A Group Hall's room (js/group-hall-style.js): its own look first, a swatch among the homes' after.
  const place = ['apartment', 'hall', 'library'].includes(seed?.place) ? seed.place : '';
  const fresh = place === 'apartment' && Number(seed?.look) !== APT_LOOK;
  if (place) out.place = place;
  if (place === 'apartment') out.look = APT_LOOK;
  for (const kind of TEXTURE_KINDS) {
    const key = fresh ? '' : cleanKey(seed?.[kind]);
    out[kind] = textureOk(kind, key, place) ? key : defaultTexture(kind, place);
  }
  const slots = wallSlots(out);
  let walls = (Array.isArray(seed?.walls) && !fresh ? seed.walls : []).slice(0, 64).map((key) => (textureOk('wall', cleanKey(key), place) ? cleanKey(key) : out.wall));
  if (!walls.length) walls = Array(slots).fill(out.wall);
  // Like homes_extend / homes_unexpand: segments come and go before the right end cap.
  while (walls.length < slots) walls.splice(walls.length - 1, 0, walls[Math.max(0, walls.length - 2)]);
  if (walls.length > slots) walls = [...walls.slice(0, slots - 1), walls[walls.length - 1]];
  out.walls = walls;
  fitPlacements(out, Number(seed?.geo) === DECOR_GEO ? null : seed);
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
    const sets = standingSets(row.classTsid);
    const set = sets.length ? (sets.includes(row.plat) ? row.plat : nearestStandSet(row.classTsid, row.y, row.upgradeId)) : null;
    if (row.slot === 'floor' && row.on && !byId.has(row.on)) row.on = null;
    if (row.slot === 'floor' && set) row.plat = set;
    else delete row.plat;
    row.x = horizontalClamp(state, row.classTsid, mapX(row.x), row.upgradeId, set);
    if (row.slot === 'ceiling') row.y = INTERIOR.ceilingY;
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
  // Tabletop decor follows its host.
  for (let pass = 0; pass < 4; pass += 1) {
    for (const row of state.placed) {
      if (!row.on || moved.has(row.id) || !moved.has(row.on)) continue;
      const d = moved.get(row.on);
      row.x += d.dx;
      row.y += d.dy;
      moved.set(row.id, d);
    }
  }
  return width;
}

export function createHomeDecorState(seed = {}) {
  return normalizeHomeDecorState(seed);
}

export function interiorWidth(state) {
  if (state?.layout === 'tower') return TOWER_ROOM.width;
  return Math.max(HOME_LIMITS.MIN_WALL_SEGMENTS, state?.wallSegments || HOME_LIMITS.START_WALL_SEGMENTS) * SEGMENT_W;
}

/** Inner floor span (between the side walls; the tower's left side is the elevator). */
export function interiorBounds(state) {
  const width = interiorWidth(state);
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
  for (const def of [...Object.values(FURNITURE_CATALOG), ...Object.values(TROPHY_DECOR), ...Object.values(OLD_STORAGE_DECOR), HOUSE_RADIO_DECOR, KEEPSAKE_DECOR, ...Object.values(HALL_FURNITURE_DECOR), ...Object.values(LIBRARY_FURNITURE_DECOR)]) {
    const styles = storedStyles(state, def.classTsid);
    const trophy = isTrophyDecor(def.classTsid) ? trophies[def.classTsid] || { stored: 0, packed: 0 } : null;
    const stored = trophy ? trophy.stored : Math.max(0, (state.storage[def.classTsid] || 0) - styles.length);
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
export function placementRoom(state) {
  if (state?.layout === 'tower') {
    return { start: TOWER_ROOM.leftOffset + 32, end: TOWER_ROOM.leftOffset + TOWER_ROOM.wallSegments * SEGMENT_W };
  }
  return { start: SEGMENT_W, end: interiorWidth(state) - SEGMENT_W };
}

/**
 * Where a piece may stand: on `set`, that plat's ends (HandOfDecorator clamps to the plat it
 * chose); else the widest of the plats its placement_set names.
 */
export function placementSpan(state, classTsid, set = null) {
  const room = placementRoom(state);
  const def = furnitureDef(classTsid);
  const sets = set in PLACEMENT_INSET ? [set] : (def?.placementSet || []).filter((name) => name in PLACEMENT_INSET);
  if (!sets.length) sets.push(SLOT_PLAT[def?.slot] || 'bookshelf');
  return {
    left: Math.min(...sets.map((set) => room.start + PLACEMENT_INSET[set])),
    right: Math.max(...sets.map((set) => room.end - PLACEMENT_INSET[set])),
  };
}

function horizontalClamp(state, classTsid, x, upgradeId = '', set = null) {
  const { left, right } = placementSpan(state, classTsid, set);
  // HandOfDecorator: half_width_it_takes = Math.ceil(width / 2).
  const half = Math.ceil(furnitureSize(classTsid, upgradeId).w / 2);
  return Math.round(Math.max(left + half, Math.min(right - half, finite(x, left + half))));
}

/** The surface-bearing piece under x (for tabletop decor), topmost first. */
export function surfaceUnder(state, x, excludeId = null) {
  let best = null;
  for (const row of state.placed) {
    if (row.id === excludeId || row.slot === 'wall' || row.slot === 'ceiling' || row.slot === 'rug' || isYardPiece(row)) continue;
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
export function stackSurfaceAt(state, x, y, { give = 24, exclude = null, wallPieces = true, innerShelves = true } = {}) {
  const room = placementRoom(state);
  const px = Math.round(Math.max(room.start + 12, Math.min(room.end - 12, finite(x, room.start))));
  const py = finite(y, INTERIOR.floorY);
  // A piece being moved never lands on itself or on what rests on it.
  const skip = exclude != null ? new Set([Number(exclude), ...riders(state, exclude).map((row) => row.id)]) : null;
  const pieces = state.placed.filter((row) => !skip?.has(row.id) && (wallPieces || row.slot !== 'wall'));
  let best = null;
  let inside = null;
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
      if (c && py >= c.top && py <= c.bottom && (!inside || row.z > inside.z)) inside = { x: px, y: line.top, on: row.id, z: row.z, shelf: true };
      if (line.top < py - give) continue;
      if (!best || line.top < best.y || (line.top === best.y && row.z > best.z)) best = { x: px, y: line.top, on: row.id, z: row.z, shelf: Boolean(line.shelf) };
    }
  }
  // #1185: a shelf behind (inside its opening, or its line just over the point) gives way to a piece
  // drawn in front of it whose line is just under the point: a chair's seat before a Bookcase's low shelf.
  const behind = inside || (best?.shelf && best.y < py ? best : null);
  if (behind) {
    const order = renderOrder(state).map((row) => row.id);
    const at = order.indexOf(behind.on);
    let front = null;
    for (const row of pieces) {
      if (order.indexOf(row.id) <= at) continue;
      for (const line of restLines(row)) {
        if (line.clip || px < line.left || px > line.right || line.top < py || line.top - py > give) continue;
        if (!front || line.top < front.y) front = { x: px, y: line.top, on: row.id };
      }
    }
    if (front) return front;
  }
  const hit = inside || best;
  if (hit) return { x: hit.x, y: hit.y, on: hit.on };
  return { x: px, y: INTERIOR.floorY, on: null };
}

/**
 * #1161: the Drop key over a piece's top in your own room (game.js packDropPoint): the top under the
 * drop point (room x `rx`, world `y`: the feet's drop point, as landingSurface reads it) when it is
 * higher than the line the stack would land on (`lineY`, world y, or null with none), else null. A
 * cabinet's top has no line (its plats hold players only, or it has none), so without this a stack let
 * go over one fell past it to the floor. { y, on } (on: the piece's id).
 */
export function dropSurfaceAt(state, rx, y, lineY = null) {
  if (!state || !Number.isFinite(Number(rx)) || !Number.isFinite(Number(y))) return null;
  if (rx < 0 || rx > interiorWidth(state)) return null;
  const hit = stackSurfaceAt(state, rx, y, { give: DROP_SURFACE_GIVE });
  if (hit.on == null) return null;
  if (lineY != null && Number.isFinite(Number(lineY)) && hit.y >= Number(lineY)) return null;
  return { y: hit.y, on: hit.on };
}

/** How far over the drop point a piece's top still counts (walk-surface.js landingSurface's 4 px). */
export const DROP_SURFACE_GIVE = 4;

/** How far over a piece's surface a stack set down before a surface fix may sit and still be on that piece. */
export const STALE_REST_GIVE = 40;

/** The piece's resting line: { top, left, right } in room px, or null when it holds nothing. */
function restLine(row) {
  // A rug holds things only in a style Glitch gave a plat for them (#1200: styleHoldsItems).
  if (!row || row.slot === 'ceiling' || (row.slot === 'rug' && !styleHoldsItems(row.classTsid, row.upgradeId))) return null;
  const h = surfaceHeight(row.classTsid, row.upgradeId);
  if (!h) return null;
  // #1200: a style surface keeps its plat's ends (a rug is not a table top end to end).
  const span = !furnitureDef(row.classTsid)?.surface ? styleSurfaceSpan(row.classTsid, row.upgradeId) : null;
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
export function settleStacks(state, rows, x0 = 0) {
  if (!state || !Array.isArray(rows)) return 0;
  let moved = 0;
  const lines = new Map();
  for (const row of state.placed || []) {
    const got = restLines(row);
    if (got.length) lines.set(row.id, got);
  }
  for (const stack of rows) {
    if (!stack) continue;
    const rx = Number(stack.x) - x0;
    const y = Number(stack.y);
    if (!Number.isFinite(rx) || !Number.isFinite(y)) continue;
    let on = Number.isInteger(stack.on) && lines.has(stack.on) ? stack.on : null;
    if (on == null && stack.on == null) {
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
    } else if (stack.on != null) {
      // Its piece is gone: it falls to whatever is under it.
      const hit = stackSurfaceAt(state, rx, y, { give: 0 });
      next = { x: hit.x, y: hit.y, on: hit.on };
    } else continue;
    const nx = next.x + x0;
    if (nx !== stack.x || next.y !== stack.y || (next.on ?? null) !== (stack.on ?? null)) {
      stack.x = nx;
      stack.y = next.y;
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
export const PLACED_NORMALLY = Object.freeze(['furniture_tabledeco', 'furniture_tablelamp']);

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
  // #1189 (ours, js/home-campfire.js): a piece that may stand outdoors, let go over the yard (`at.yard`, the
  // scene's yard in room x: yardSpan), stands on the yard's ground.
  if (at?.yard && goesOutdoors(classTsid, upgradeId) && overYard(at.yard, at.x)) {
    const x = yardX(at.yard, at.x, Math.ceil(furnitureSize(classTsid, upgradeId).w / 2));
    if (x != null) return { x, y: yardRestY(at.yard, classTsid, upgradeId), slot: 'floor', on: null, yard: true };
  }
  const sets = standingSets(classTsid);
  const set = sets.includes(at.plat) ? at.plat : standSetAt(classTsid, at.y, upgradeId);
  const x = horizontalClamp(state, classTsid, at.x, upgradeId, set);
  const { h } = furnitureSize(classTsid, upgradeId);
  if (def.slot === 'wall') {
    const top = wallTopY(h);
    const bottom = INTERIOR.floorY - INTERIOR.wallMarginBottom;
    const y = Math.round(Math.max(top, Math.min(bottom, finite(at.y, (top + bottom) / 2))));
    return { x, y, slot: 'wall', on: null };
  }
  if (def.slot === 'ceiling') return { x, y: INTERIOR.ceilingY, slot: 'ceiling', on: null };
  if (def.slot === 'rug') return { x, y: restY(classTsid, set || 'rug', upgradeId), slot: 'rug', on: null };
  if (def.tabletop) {
    // Report #203: a trophy is an ordinary item (items/trophy_gem.js 179 is_trophy, 186-189 tags
    // trophy/no_trade, no no_shelf), set down by HandOfDecorator.as 2222-2223
    // calculateTargetPlatformLineForRegStackFromPt on getPlatsSolidFromTopForItems (960-965), which
    // keeps a wall shelf's item plat (items/furniture_shelf.js 387 platform_item_perm -1). So it takes
    // the stack rule: the nearest surface under the pointer, wall shelves too, else the floor.
    // With no pointer y (a scripted place) it keeps the floor-standing host under x below.
    if (isTrophyDecor(classTsid) && Number.isFinite(Number(at.y))) {
      const rest = stackSurfaceAt(state, x, Number(at.y), { exclude: excludeId, innerShelves: false });
      return { x, y: rest.y, slot: 'floor', on: rest.on };
    }
    // #815: a Tabletop Decoration or Table Lamp takes the same rule (PLACED_NORMALLY): the surface under
    // the pointer, a Fireplace's hearth too; with none under it, it stands on the floor as before.
    if (PLACED_NORMALLY.includes(classTsid) && Number.isFinite(Number(at.y))) {
      const rest = stackSurfaceAt(state, x, Number(at.y), { exclude: excludeId, wallPieces: PLACED_NORMALLY_ON_WALL_SHELVES, innerShelves: false });
      if (rest.on != null) return { x, y: rest.y, slot: 'floor', on: rest.on };
      if (!set) return { x, y: INTERIOR.floorY, slot: 'floor', on: null };
      return { x, y: restY(classTsid, set, upgradeId), slot: 'floor', on: null, plat: set };
    }
    const host = surfaceUnder(state, x, excludeId);
    if (host && host.id !== excludeId) {
      return { x, y: host.y - surfaceHeight(host.classTsid, host.upgradeId), slot: 'floor', on: host.id };
    }
  }
  if (!set) return { x, y: INTERIOR.floorY, slot: 'floor', on: null };
  return { x, y: restY(classTsid, set, upgradeId), slot: 'floor', on: null, plat: set };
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
  for (const row of Array.isArray(state?.placed) ? state.placed : []) {
    if (!isYardPiece(row)) continue;
    const was = `${row.x},${row.y}`;
    if (!goesOutdoors(row.classTsid, row.upgradeId)) {
      delete row.yard;
      Object.assign(row, snapPlacement(state, row.classTsid, { x: row.x }, row.id, row.upgradeId));
      delete row.yard;
    } else if (yard) {
      row.x = yardX(yard, row.x, Math.ceil(furnitureSize(row.classTsid, row.upgradeId).w / 2)) ?? row.x;
      row.y = yardRestY(yard, row.classTsid, row.upgradeId);
    }
    if (`${row.x},${row.y}` !== was) moved += 1;
  }
  return moved;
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
  if (snapped.yard) item.yard = true;
  if (style) copyStyle(style, item);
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
  // #1148: an x-only move keeps the piece's chosen depth (and wall height) instead of snapping back to the wall line.
  const target = at && typeof at === 'object' ? { ...at } : {};
  if (target.y == null && target.plat == null) {
    if (item.plat) target.plat = item.plat;
    if (item.slot === 'wall' && Number.isFinite(item.y)) target.y = item.y;
  }
  const snapped = snapPlacement(state, item.classTsid, target, item.id, item.upgradeId);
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
  if (snapped.yard) item.yard = true;
  else delete item.yard;
  for (const rider of riders(state, item.id)) {
    rider.x += dx;
    rider.y += dy;
  }
  return { ok: true, item };
}

export function flipFurniture(state, id) {
  const item = itemById(state, id);
  if (!item) return { ok: false, reason: 'missing' };
  if (!furnitureDef(item.classTsid).canFlip) {
    return { ok: false, reason: 'cannot_flip', msg: `A ${furnitureDef(item.classTsid).label} only faces one way.` };
  }
  item.facingRight = !item.facingRight;
  return { ok: true, item };
}

/** Bring a piece in front of everything else (or behind, with `back`). */
export function restackFurniture(state, id, back = false) {
  const item = itemById(state, id);
  if (!item) return { ok: false, reason: 'missing' };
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
  const lifted = [item, ...riders(state, item.id)];
  // canPickup (bag_furniture_cabinet.js 446-450, bag_furniture_sdb.js 878-883): storage must be empty first.
  const full = lifted.map((row) => storagePickupLock(row)).find(Boolean);
  if (full) {
    return { ok: false, reason: 'not_empty', msg: full };
  }
  const ids = new Set(lifted.map((row) => row.id));
  state.placed = state.placed.filter((row) => !ids.has(row.id));
  for (const row of lifted) {
    // G358: an upgraded piece keeps its upgrade in storage (furniture_pickup moves the stack, props and all).
    const styles = storedStyles(state, row.classTsid);
    state.storage[row.classTsid] = (state.storage[row.classTsid] || 0) + 1;
    if (isStyled(row)) {
      const { classTsid, ...style } = copyStyle(row, { classTsid: row.classTsid });
      styles.push(style);
      state.styles[row.classTsid] = styles;
    }
  }
  return { ok: true, lifted: lifted.map((row) => row.classTsid), pieces: lifted.map((row) => ({ classTsid: row.classTsid, upgradeId: row.upgradeId || '' })) };
}

/**
 * Apply a swatch. Floors and ceilings take one per floor (homes_set_floor /
 * homes_set_ceiling). Wallpaper goes on the whole room, or with `segment` on one
 * wall segment (the client's HandOfDecorator: dropping a swatch in the middle of
 * a segment papers that segment, anywhere else on the wall papers the room).
 */
export function setHomeTexture(state, kind, key, { segment = null } = {}) {
  if (!TEXTURE_KINDS.includes(kind)) return { ok: false, reason: 'bad_kind' };
  if (!textureOk(kind, key, state?.place)) return { ok: false, reason: 'unknown', msg: 'That swatch is not available.' };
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
 * locations/inc_homes.js homes_get_expand_costs (one floor): each new wall
 * segment takes `num_floors` Wall Segments, and the room stops at
 * MAX_WALL_SEGMENTS.
 */
export function quoteInteriorExpansion(state, inv = {}) {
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
  if (item.slot === 'wall') return 'wall';
  if (item.slot === 'rug') return 'rug';
  if (item.classTsid === 'furniture_door') return 'chassis';
  return item.plat in PLAT_DEPTH ? item.plat : 'chair';
}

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
  const add = (row) => {
    if (seen.has(row.id)) return;
    seen.add(row.id);
    out.push(row);
    for (const rider of rows.filter((r) => r.on === row.id).sort(byZ)) add(rider);
  };
  hosts.forEach(add);
  // A loop of riders (no host on the floor) still draws.
  rows.filter((row) => !seen.has(row.id)).sort(byZ).forEach(add);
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

/** True when a placed piece draws over the avatars (FG_FURN): a ceiling piece, or one on the front plat. */
export function furnitureDrawsInFront(item) {
  if (FRONT_FURNITURE_SLOTS.includes(item?.slot)) return true;
  return item?.slot === 'floor' && !item.on && item.plat === 'front';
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
