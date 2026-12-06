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
 * - Its door stands on a lot of Doon Way Treehouses, a quarter street up in the pines entered from
 *   Doon Way (js/treehouse-quarter.js; the street the 2011 Realty listed most treehouses from); the
 *   other lots show their For Sale boards and nothing sells them yet: no price, no familiar, no
 *   Realty. A QA link grants one in a solo save and takes it away again; online never.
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
 * The treehouse quarter (ours; js/treehouse-quarter.js lays it out): Doon Way Treehouses, a street of
 * hanging treehouses up in the pines, entered by a signpost on Doon Way (GLIF37ASJFE1AVQ, Groddle Forest),
 * the street whose quarter Realty listed 65 of the forest's 613 treehouses for sale from on 2011-10-01.
 * Seven lots of the six hanging styles (LHang and RHang alternating), numbered x5 as the quarters are;
 * `x` the door's street px. `parentSignX` where Doon Way's signpost to it stands (the open run right of
 * its clearing, where the round-1 test door stood); `signX` its own signpost back, at its left end.
 */
export const TREEHOUSE_QUARTER = Object.freeze({
  tsid: 'GTRDOONWAYTREES',
  label: 'Doon Way Treehouses',
  parent: 'GLIF37ASJFE1AVQ',
  parentLabel: 'Doon Way',
  hubId: '56',
  hubName: 'Groddle Forest',
  parentSignX: 760,
  signX: -2620,
  /** The built street (tools/build-treehouse-quarter.mjs), fetched and registered on a solo page only. */
  file: 'assets/content/treehouse-quarter.json',
  lots: Object.freeze([
    Object.freeze({ lot: 1105, x: -2050, style: 'gf01' }),
    Object.freeze({ lot: 1115, x: -1350, style: 'gf04' }),
    Object.freeze({ lot: 1125, x: -650, style: 'gf02' }),
    Object.freeze({ lot: 1135, x: 50, style: 'gf05' }),
    Object.freeze({ lot: 1145, x: 750, style: 'gf03' }),
    Object.freeze({ lot: 1155, x: 1450, style: 'gf06' }),
    Object.freeze({ lot: 1165, x: 2150, style: 'gf01' }),
  ]),
});

/** The test treehouse (?qa=treehouse): lot 1125 of the quarter, the LHang 02 with its dreamcatcher. */
export const TREEHOUSE_SPOT = Object.freeze({ street: TREEHOUSE_QUARTER.tsid, streetLabel: TREEHOUSE_QUARTER.label, lot: 1125, style: 'gf02' });

/** Round 1's test door on Doon Way's forest floor (slice v1): a save holding it moves to the quarter's test lot. */
export const ROUND1_SPOT = Object.freeze({ street: 'GLIF37ASJFE1AVQ', x: 760, style: 'gf07' });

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
  /** From the left door (art, the lost yard's) to the way out: where you arrive and furniture stands. */
  walkLeft: 150,
  /**
   * The open back (round 3, Austin 2026-12-05: "The backside of the treehouse isn't exitable. I'm thinking
   * this should be like the apartment balcony which allows player to walk/jump out of the tree."; ours,
   * inventions treehouse-back-ledge): no wall at the left. Past the round door (art, at x 20-115) a ledge
   * of the rope-tied branch boards the quarter's porches stand on (round 4, Austin: "Use the branch
   * boards"; `ledge`, drawn `scale` times its size behind the room, its high middle at the deck's end, its
   * ragged end out in the air; its walk line TREEHOUSE_PORCH_LINE's outer half), the round wall's edge at
   * `wallX`. Walk or jump off its end into the open air (`air`, as the apartment's: the camera may look
   * `left` and `depth` below the room once you are out past `wallX`; the forest falls away below in hazy
   * rows of pines, tall pines standing through it) and, `handoffY` down, Doon Way Treehouses takes over
   * under your lot (features/balcony-jump-feature.js). `door`: the round door answers Enter (out onto the
   * ledge, `stepX`); `safe`: where a refused fall puts you back.
   */
  back: Object.freeze({
    wallX: 60,
    ledge: Object.freeze({ sprite: 'platform_branch_boards_01_g1', w: 596, h: 184, scale: 1.3, joinX: 0, joinFx: 0.45 }),
    stepX: -40,
    door: Object.freeze({ x: 68, y: 626, w: 110, h: 200 }),
    safe: Object.freeze({ x: 190, y: 620 }),
    air: Object.freeze({
      left: -900,
      depth: 900,
      handoffY: 1000,
      /** The haze the far forest fades into, and the forest's floor far below. */
      haze: 0xa9c4b4,
      forestDeep: 0x1f3604,
      /** Rows of pines going down, far to near (a `veil` of the haze laid over the far ones before each nearer row). */
      veil: 0.14,
      pineRows: Object.freeze([520, 600, 700, 820, 960, 1120, 1300, 1500, 1720].map((y, i) => Object.freeze({ y, tint: [0xffffff, 0xf2f2f2, 0xe4e4e4, 0xd6d6d6, 0xc8c8c8, 0xbababa, 0xacacac, 0x9e9e9e, 0x909090][i] }))),
      /** Tall pines standing up through the air beside you (Tiny Speck's, as the quarter's), the far one hazier. */
      trees: Object.freeze([
        Object.freeze({ sprite: 'tree_coniferous_fg_1', x: -780, y: 1950, w: 633, h: 1406, scale: 1.25, alpha: 0.7, tint: 0xb8c8b8 }),
        Object.freeze({ sprite: 'tree_coniferous_fg_1', x: -420, y: 2050, w: 633, h: 1406, scale: 1.45, alpha: 1, tint: 0xdddddd }),
      ]),
    }),
  }),
  walkRight: 1245,
  /** The way out: door_asset_treehouse_interior at the deck's right end, where the 2011 render has it. */
  door: Object.freeze({ sprite: 'door_asset_treehouse_interior', x: 1262, y: 626, w: 151, h: 220 }),
  /** Where you stand coming in: beside that door. */
  arriveX: 1180,
  /**
   * Past the art's straight cut at its right end (the camera looks there beside the Social drawer, and on
   * a wide window): its own columns drawn on `w` px, the wall and deck's from the cut down to `splitY`
   * (art y, the deck's underside), the room under the deck and its shelf's from art x `lowX` below,
   * behind the art from `lowStart` (its underside curves in there).
   */
  edge: Object.freeze({ w: 900, splitY: 532, lowX: 1145, lowStart: 1240 }),
  /** Behind the room (guessed pieces, as the render): the sky and the trunk under the room (the pines: back.air). */
  sky: Object.freeze({ top: 0xb9dbe8, x0: -900, x1: 2400, y0: -400, y1: 1300 }),
  trunk: Object.freeze({ sprite: 'treehouse_trunk_base', x: 800, y: 1300, w: 814, h: 658 }),
  /** The scene's height: the room and the top of its trunk under it. */
  height: 158 + 737 + 120,
});

/** The walk lines (screen = world): the deck at the room's floor y, end to end. PURE. */
export function treehouseFloorLines(floorY = 620) {
  const L = treehouseLedge(floorY);
  const ledge = [];
  // Round 3/4: the back ledge along the branch boards' top, out past the round door (nothing under its
  // ragged end: a walk off it falls clear).
  for (let i = 1; i < L.line.length; i += 1) {
    const a = L.line[i - 1];
    const b = L.line[i];
    ledge.push({ id: `treehouse-back-ledge-${i}`, x1: a.x, y1: a.y, x2: b.x, y2: b.y, pc_perm: -1, item_perm: -1 });
  }
  return [...ledge, { id: 'home-floor', x1: 0, y1: floorY, x2: TREEHOUSE.width, y2: floorY, pc_perm: -1 }];
}

/**
 * The porch boards' walk line (platform_branch_boards_01_g1: the boards' top edge measured on the 2x
 * render, 46 px down from it, so the needles' tips stand over the boards): [fx of its width, px above the
 * deco's foot]. js/treehouse-quarter.js's porches and the treehouse's back ledge. PURE data.
 */
export const TREEHOUSE_PORCH_LINE = Object.freeze([[0.06, 58], [0.15, 106], [0.25, 116], [0.35, 132], [0.45, 138], [0.55, 130], [0.65, 96], [0.75, 58], [0.85, 38], [0.94, 12]]);

/**
 * Round 4: the back ledge laid out (world px): the boards' deco (bottom-centre x, y, drawn w x h) with its
 * high point (`joinFx`) at the deck's end at `floorY`, and its walk line from the ragged outer end in to
 * x 0 (the deck's own floor from there). PURE.
 */
export function treehouseLedge(floorY = 620) {
  const L = TREEHOUSE.back.ledge;
  const w = Math.round(L.w * L.scale);
  const h = Math.round(L.h * L.scale);
  const up = (fx) => Math.round((TREEHOUSE_PORCH_LINE.find(([f]) => f === fx)?.[1] || 0) * L.scale);
  const x = Math.round(L.joinX - (L.joinFx - 0.5) * w);
  const y = floorY + up(L.joinFx);
  const line = TREEHOUSE_PORCH_LINE.filter(([fx]) => fx <= L.joinFx).map(([fx, u]) => ({ x: Math.round(x + (fx - 0.5) * w), y: y - Math.round(u * L.scale) }));
  if (line[line.length - 1].x !== 0) line.push({ x: 0, y: floorY });
  return { sprite: L.sprite, x, y, w, h, line, endX: line[0].x };
}

/** Round 4: the ledge's walk line height at world x (null past its ends). PURE. */
export function treehouseLedgeY(x, floorY = 620) {
  const { line } = treehouseLedge(floorY);
  if (!(x >= line[0].x && x <= line[line.length - 1].x)) return null;
  for (let i = 1; i < line.length; i += 1) {
    const a = line[i - 1];
    const b = line[i];
    if (x <= b.x) return Math.round(a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1));
  }
  return null;
}

/** Round 3: out the back, past the round wall's edge (on the ledge or in the open air). PURE: `p` the avatar's { x, y }. */
export function treehouseOutside(p) {
  return Boolean(p) && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x < TREEHOUSE.back.wallX;
}

/** Round 3: where the camera may look on its left: the open air once you are out the back, else the art's edge (0). PURE. */
export function treehouseCameraLeft(p) {
  return treehouseOutside(p) ? TREEHOUSE.back.air.left : 0;
}

/** Round 3: fallen far enough off the back ledge to hand over to the street under your lot. PURE. */
export function fallenOffTreehouse(p) {
  return treehouseOutside(p) && p.y >= TREEHOUSE.back.air.handoffY;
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
  backDoorLabel: 'Back door',
  backVerb: 'Step out back',
  backTip: 'Out onto the ledge behind your treehouse',
  forSale: 'Treehouse',
  forSaleTip: 'Nobody lives here yet',
  emptyLine: 'An empty treehouse. Nobody lives here yet.',
  granted: 'A treehouse in Doon Way Treehouses is yours, for testing.',
  cleared: 'Your test treehouse is gone. Its furniture is back in your Furniture tab.',
  clearRefused: "Not everything in your treehouse could be packed safely, so it's still yours. Everything is where it was.",
  noTreehouse: "You don't have a treehouse!",
  decorateNote: 'Set out your furniture on the deck.',
  online: 'Treehouses are not open yet.',
});

/** The QA links (solo only; game-mode.js: the online page strips every query). */
export const TREEHOUSE_QA = Object.freeze(['treehouse', 'treehouse-inside', 'treehouse-furnished', 'treehouse-quarter', 'treehouse-sale', 'treehouse-clear']);

/**
 * PURE: which treehouse QA link this page asks for: 'grant' (?qa=treehouse: yours, and you on its porch
 * in Doon Way Treehouses), 'inside' (yours, and you inside), 'furnished' (inside, with its cabinet and
 * trophy case set out), 'quarter' (?qa=treehouse-quarter, or -sale: Doon Way by the quarter's signpost,
 * nothing granted; its lots for sale, nothing to buy), 'clear' (yours no more), or
 * null. Never online: `mode` the page's (engine.mode), and a multiplayer page answers null whatever it says.
 */
export function treehouseQaAsk(qa, mode = 'solo') {
  if (mode === 'multiplayer') return null;
  switch (String(qa || '')) {
    case 'treehouse': return 'grant';
    case 'treehouse-inside': return 'inside';
    case 'treehouse-furnished': return 'furnished';
    case 'treehouse-quarter':
    case 'treehouse-sale': return 'quarter';
    case 'treehouse-clear': return 'clear';
    default: return null;
  }
}

/** The slice's version (bump with a migration in normalizeTreehouseSlice when its shape changes). v2: a lot of the quarter. */
export const TREEHOUSE_SLICE_VERSION = 2;

/** A held treehouse ({ street, lot, style }: a lot of the quarter), or null. PURE. */
export function normalizeTreehouseHeld(row) {
  if (!row || typeof row !== 'object') return null;
  const street = typeof row.street === 'string' && /^G[A-Z0-9]{1,23}$/.test(row.street) ? row.street : '';
  const lot = Math.round(Number(row.lot));
  const style = TREEHOUSE_STYLES[row.style] ? row.style : '';
  const spot = TREEHOUSE_QUARTER.lots.find((l) => l.lot === lot);
  if (street !== TREEHOUSE_QUARTER.tsid || !spot || !style) return null;
  return { street, lot, style, ...(row.qa === true ? { qa: true } : {}) };
}

/**
 * The save slice (features/treehouse-feature.js, systems.features.treehouse): { v, held } where `held`
 * is the treehouse you hold, or null. v1 (round 1: a door on Doon Way's floor, { street, x, style })
 * moves to the quarter's test lot. A slice from a newer build keeps what this one can read. PURE.
 */
export function normalizeTreehouseSlice(slice) {
  const old = slice?.held;
  if ((Number(slice?.v) || 1) < 2 && old && old.street === ROUND1_SPOT.street) {
    return { v: TREEHOUSE_SLICE_VERSION, held: normalizeTreehouseHeld({ street: TREEHOUSE_SPOT.street, lot: TREEHOUSE_SPOT.lot, style: TREEHOUSE_SPOT.style, qa: old.qa === true }) };
  }
  return { v: TREEHOUSE_SLICE_VERSION, held: normalizeTreehouseHeld(old) };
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
  return { ok: true, slice: { ...now, held: { street: spot.street, lot: spot.lot, style: spot.style, qa: true } } };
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
