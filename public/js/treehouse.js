/**
 * The treehouse, the small home (idea I370; Austin 2026-12-05: "Let's start restoring the treehouse. I'd like
 * to add support for it which we can test in solo mode. We won't unlock it as a thing that is purchasable
 * until a later release."). Pure: the room's geometry, the door on its street, the save slice and the solo
 * QA gate. features/treehouse-feature.js draws the door and runs the QA links; features/homes-feature.js
 * draws the room (treehouseScene) with the house's furniture machinery.
 *
 * What Glitch had (tinyspeck/glitch-GameServerJS and glitch-client, CC0):
 * - Nine treehouses, gf01 to gf09 (inc_data_pols_prod.js 178-274): "GF Quarter LHang 01-03", "RHang
 *   01-03" and "Ground 01-03", door decos door_asset_treehouse_01..09 at their asset_w x asset_h, every
 *   one 4,000 currants, every one the same inside (template_tsid LLI1811ADFH1232, "GF_POL",
 *   inc_data_maps_prod.js 16053). They stood on Groddle Forest's quarter streets (Doon Way, Pasha's
 *   Place, Fairgower Lane and Tii Street quarters, Realty 2011-10-01), which are lost.
 * - Bought from the familiar at the door's For Sale board (locations/inc_pols.js pols_canBuy 15-60,
 *   players/inc_houses.js houses_familiar_no_owner 318-381), sold back for 80% (inc_pols.js
 *   pols_sellHouse 126), never upgraded in place. The board showed only on a house for sale
 *   (glitch-client DoorView.as 228-232).
 * - The room: treehouse_interior_01 (pol_int_forest.swf), a round log room on a deck with a low shelf
 *   under it; the 2011 render of GF_POL (research/wayback/raw/street-images/june-2010-pols/
 *   LLI1811ADFH1232_main_1304981344.jpg, reference only) shows it up on its trunk among the pines, its
 *   Treehouse Cabinet on the deck, its Trophy Case on the back wall, a door at each end of the deck
 *   (the left one drawn into the room's art, the right one door_asset_treehouse_interior), and a
 *   forest yard with three Patches below it.
 *
 * The remake's own (inventions: treehouse-room, treehouse-solo-test):
 * - The room's walk line, walls, ceiling, furniture span and door place (the template's layout file
 *   is lost): laid out on the art and the 2011 render. The deck is the floor; the shelf under it is
 *   art only. The right-hand door is the way out; the left one, which led to the lost yard, is art.
 * - Behind the room: the sky and the forest's pines, and the trunk it stands on (Tiny Speck's own
 *   pieces, as the render shows them).
 * - Its door stands on Doon Way (the street the 2011 Realty listed most treehouses from) as the
 *   Ground 01 style, which stands on its own roots; nothing sells it yet: no price, no familiar,
 *   no Realty. A QA link grants one in a solo save and takes it away again; online never.
 */

import { HOME_TREEHOUSE_TSID } from './homes.js?v=8c42cc3c';

export const TREEHOUSE_TSID = HOME_TREEHOUSE_TSID;

/** inc_data_pols_prod.js 178-274: the nine treehouses (uid, asset_name, asset_w x asset_h, label). */
export const TREEHOUSE_STYLES = Object.freeze({
  gf01: Object.freeze({ id: 'gf01', sprite: 'door_asset_treehouse_01', w: 314, h: 290, label: 'GF Quarter LHang 01', hang: 'left' }),
  gf02: Object.freeze({ id: 'gf02', sprite: 'door_asset_treehouse_02', w: 322, h: 381, label: 'GF Quarter LHang 02', hang: 'left' }),
  gf03: Object.freeze({ id: 'gf03', sprite: 'door_asset_treehouse_03', w: 314, h: 324, label: 'GF Quarter LHang 03', hang: 'left' }),
  gf04: Object.freeze({ id: 'gf04', sprite: 'door_asset_treehouse_04', w: 314, h: 291, label: 'GF Quarter RHang 01', hang: 'right' }),
  gf05: Object.freeze({ id: 'gf05', sprite: 'door_asset_treehouse_05', w: 314, h: 382, label: 'GF Quarter RHang 02', hang: 'right' }),
  gf06: Object.freeze({ id: 'gf06', sprite: 'door_asset_treehouse_06', w: 314, h: 340, label: 'GF Quarter RHang 03', hang: 'right' }),
  gf07: Object.freeze({ id: 'gf07', sprite: 'door_asset_treehouse_07', w: 429, h: 348, label: 'GF Quarter Ground 01', hang: null }),
  gf08: Object.freeze({ id: 'gf08', sprite: 'door_asset_treehouse_08', w: 429, h: 342, label: 'GF Quarter Ground 02', hang: null }),
  gf09: Object.freeze({ id: 'gf09', sprite: 'door_asset_treehouse_09', w: 428, h: 373, label: 'GF Quarter Ground 03', hang: null }),
});

/** Glitch's price (inc_data_pols_prod.js "cost": "4000"): kept as a fact, read by nothing yet. */
export const GLITCH_TREEHOUSE_COST = 4000;

/**
 * Where the test treehouse stands (ours): Doon Way (GLIF37ASJFE1AVQ, Groddle Forest), the street whose
 * quarter Realty listed 65 of the forest's 613 treehouses for sale from on 2011-10-01. A flat forest floor of
 * 6,000 px with its signposts at the ends; `x` is a street px (the archived street's own, -3000..3000),
 * on the open run right of the clearing, clear of its fruit trees, signposts and Patch.
 * `style` the Ground 01 house: the hang styles hung off a big trunk that the lost quarter streets had.
 */
export const TREEHOUSE_SPOT = Object.freeze({ street: 'GLIF37ASJFE1AVQ', streetLabel: 'Doon Way', x: 760, style: 'gf07' });

/**
 * The room, world px (the art's stage, 1352.6 x 736.95, drawn at its own size with its top-left at
 * (0, artTop)). The deck's walk line is the art's y 462, a little in front of the middle of the deck
 * (its back edge at 405, the front plank at 478): the room's 620 (home-decor.js INTERIOR.floorY), as a
 * house room's. Furniture stands on the deck between the two doors: eight 150 px segments from x0, so
 * pieces from 250 to 1150 (home-decor.js placementRoom).
 */
export const TREEHOUSE = Object.freeze({
  art: 'treehouse_interior_01',
  artW: 1353,
  artH: 737,
  artTop: 158,
  width: 1353,
  x0: 100,
  wallSegments: 8,
  /** The art's low shelf under the deck (art only: no way down to it). */
  shelf: Object.freeze({ x1: 420, x2: 1175, y: 158 + 665 }),
  /** From the left door (art, the lost yard's) to the way out. */
  walkLeft: 150,
  walkRight: 1245,
  /** The way out: door_asset_treehouse_interior at the deck's right end, where the 2011 render has it. */
  door: Object.freeze({ sprite: 'door_asset_treehouse_interior', x: 1262, y: 626, w: 151, h: 220 }),
  /** Where you stand coming in: beside that door. */
  arriveX: 1180,
  /** Behind the room (guessed pieces, as the render): the sky, the pines and the trunk under the room. */
  sky: Object.freeze({ top: 0xb9dbe8, bottom: 0x51723f, x0: -900, x1: 2250, y0: -400, y1: 1300 }),
  forestDeep: 0x2c4a1a,
  pines: Object.freeze([
    Object.freeze({ sprite: 'forestShape_pine', x: -260, y: 560, w: 560, h: 230 }),
    Object.freeze({ sprite: 'forestShape_pine', x: 280, y: 520, w: 620, h: 250 }),
    Object.freeze({ sprite: 'forestShape_pine', x: 900, y: 530, w: 600, h: 240 }),
    Object.freeze({ sprite: 'forestShape_pine', x: 1500, y: 560, w: 560, h: 230 }),
  ]),
  trunk: Object.freeze({ sprite: 'treehouse_trunk_base', x: 800, y: 1300, w: 814, h: 658 }),
  /** The scene's height: the room and the top of its trunk under it. */
  height: 158 + 737 + 120,
});

/** The walk lines (screen = world): the deck at the room's floor y, end to end. PURE. */
export function treehouseFloorLines(floorY = 620) {
  return [{ id: 'home-floor', x1: 0, y1: floorY, x2: TREEHOUSE.width, y2: floorY, pc_perm: -1 }];
}

/** The seed of the room's decor (home-decor.js): a house room eight segments wide, no starter kit of its own. */
export function treehouseDecorSeed() {
  return { layout: 'house', wallSegments: TREEHOUSE.wallSegments, starterKit: true, place: 'treehouse' };
}

/** The furniture Glitch's treehouse came with (old-house-storage.js HOUSE_FURNISHINGS ME, the wiki's table). */
export const TREEHOUSE_FURNISHINGS = Object.freeze(['bag_cabinet_treehouse_3_3', 'bag_trophycase_treehouse']);

/** Where those stand for the furnished QA view, room x (the 2011 render: the cabinet mid-deck, the case on the wall right of it). */
export const TREEHOUSE_FURNISHED_AT = Object.freeze({ bag_cabinet_treehouse_3_3: 560, bag_trophycase_treehouse: 860 });

/** The words (ours). */
export const TREEHOUSE_TEXT = Object.freeze({
  label: 'Your Treehouse',
  houseName: 'Treehouse',
  enterVerb: 'Enter your treehouse',
  enterTip: 'Into your treehouse',
  doorLabel: 'Door',
  leaveVerb: 'Leave',
  leaveTip: (street) => `Back to ${street}`,
  forSale: 'Treehouse',
  forSaleTip: 'Nobody lives here yet',
  emptyLine: 'An empty treehouse. Nobody lives here yet.',
  granted: 'A treehouse on Doon Way is yours, for testing.',
  cleared: 'Your test treehouse is gone. Its furniture is back in your Furniture tab.',
  clearRefused: "Not everything in your treehouse could be packed safely, so it's still yours. Everything is where it was.",
  noTreehouse: "You don't have a treehouse!",
  decorateNote: 'Set out your furniture on the deck.',
  online: 'Treehouses are not open yet.',
});

/** The QA links (solo only; game-mode.js: the online page strips every query). */
export const TREEHOUSE_QA = Object.freeze(['treehouse', 'treehouse-inside', 'treehouse-furnished', 'treehouse-sale', 'treehouse-clear']);

/**
 * PURE: which treehouse QA link this page asks for: 'grant' (?qa=treehouse: yours, and you on Doon Way at
 * its door), 'inside' (yours, and you inside), 'furnished' (inside, with its cabinet and trophy case set
 * out), 'sale' (the door with its For Sale board, nobody's, nothing to buy), 'clear' (yours no more), or
 * null. Never online: `mode` the page's (engine.mode), and a multiplayer page answers null whatever it says.
 */
export function treehouseQaAsk(qa, mode = 'solo') {
  if (mode === 'multiplayer') return null;
  switch (String(qa || '')) {
    case 'treehouse': return 'grant';
    case 'treehouse-inside': return 'inside';
    case 'treehouse-furnished': return 'furnished';
    case 'treehouse-sale': return 'sale';
    case 'treehouse-clear': return 'clear';
    default: return null;
  }
}

/** The slice's version (bump with a migration in normalizeTreehouseSlice when its shape changes). */
export const TREEHOUSE_SLICE_VERSION = 1;

/** A held treehouse ({ street, x, style }), or null. PURE. */
export function normalizeTreehouseHeld(row) {
  if (!row || typeof row !== 'object') return null;
  const street = typeof row.street === 'string' && /^G[A-Z0-9]{1,23}$/.test(row.street) ? row.street : '';
  const x = Math.round(Number(row.x));
  const style = TREEHOUSE_STYLES[row.style] ? row.style : '';
  if (!street || !Number.isFinite(x) || Math.abs(x) > 20000 || !style) return null;
  return { street, x, style, ...(row.qa === true ? { qa: true } : {}) };
}

/**
 * The save slice (features/treehouse-feature.js, systems.features.treehouse): { v, held } where `held`
 * is the treehouse you hold, or null. A slice from a newer build keeps what this one can read. PURE.
 */
export function normalizeTreehouseSlice(slice) {
  return { v: TREEHOUSE_SLICE_VERSION, held: normalizeTreehouseHeld(slice?.held) };
}

/** The slice as saved: undefined when nothing is held (no empty slice in the save). PURE. */
export function treehouseSliceSave(slice) {
  const held = normalizeTreehouseHeld(slice?.held);
  return held ? { v: TREEHOUSE_SLICE_VERSION, held } : undefined;
}

/** The QA grant: the test treehouse at TREEHOUSE_SPOT, marked as a test one. PURE. */
export function grantTestTreehouse(slice, spot = TREEHOUSE_SPOT) {
  const now = normalizeTreehouseSlice(slice);
  if (now.held) return { ok: false, reason: 'held', slice: now };
  return { ok: true, slice: { ...now, held: { street: spot.street, x: spot.x, style: spot.style, qa: true } } };
}

/**
 * The door on its street, as door-view.js draws a door ({ sprite, x, y, w, h, for_sale }), in screen px
 * (`bounds` the street's l/t: screen = street px less them), feet on `groundY` (screen) or null when the
 * street has no floor there. `forSale` shows the board (DoorView.as 228-232). PURE.
 */
export function treehouseDoor({ x, style }, { bounds = { l: 0, t: 0 }, groundY = null, forSale = false } = {}) {
  const st = TREEHOUSE_STYLES[style] || TREEHOUSE_STYLES.gf07;
  if (!Number.isFinite(groundY)) return null;
  return {
    sprite: st.sprite,
    x: Math.round(x - (Number(bounds.l) || 0)),
    // A few px into the forest floor, so the roots stand in the ground rather than on its line.
    y: Math.round(groundY + 6),
    w: st.w,
    h: st.h,
    for_sale: forSale === true,
  };
}

/** Where you stand at the door on its street (screen x), a little right of its middle, by its steps. PURE. */
export function treehouseDoorArrivalX(door) {
  return door ? door.x + Math.round(door.w * 0.12) : null;
}
