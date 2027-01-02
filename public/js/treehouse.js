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
 *   the store (js/treehouse-store.js, I883), down a hatch. The right-hand door is the way out; the left one, round, opens onto the landing over the yard.
 * - Behind the room: the sky and the forest's pines, and the trunk it stands on (Tiny Speck's own
 *   pieces, as the render shows them).
 * - The garden yard (lane treeyard, inventions treehouse-yard): GF_POL's forest yard, laid out off the render
 *   (TREEHOUSE.yard), one place with the room: steps down a tree from the landing, a plain fall off its end;
 *   cultivated as the house's back yard, starting with the render's garden and three Patches.
 * - The Back Gate (#1060, inventions treehouse-back-gate): a signpost at the yard's far end that leaves as the
 *   front door does (TREEHOUSE.yard.gate).
 * - Its door stands on a lot of Doon Way Treehouses, a quarter street up in the pines entered from
 *   Doon Way (js/treehouse-quarter.js; the street the 2011 Realty listed most treehouses from); the
 *   other lots show their For Sale boards and nothing sells them yet: no price, no familiar, no
 *   Realty. A QA link grants one in a solo save and takes it away again; online never.
 */

import { cleanRoomNo } from './home-rooms.js?v=6bb87bd6';
import { HOME_TREEHOUSE_TSID } from './homes.js?v=25fc3f8b';
import { currantsText, sellBack, sellBackWords } from './quarter.js?v=73dca239';
import { TREEHOUSE_STORE, treehouseStoreLine, treehouseStoreNight, treehouseStoreWalls } from './treehouse-store.js?v=f6203f08';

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

/**
 * Lane treestyle (Austin 2026-12-07, a player on lot 1135 asking why theirs looks bigger: "can we allow folks to
 * customize their treehouse to pick one of the different styles?"; ours, inventions treehouse-change-style).
 * Glitch never let an owner change one: a lot's style was set by the street's builder (lot_marker.js
 * pol_chassis, inc_pols_write.js pols_setDoorUid), and the only way to another was to sell back for 80% and buy
 * another lot. Here the owner of a treehouse picks any of the six hanging ones (the quarter's lots all hang on a
 * pine's trunk; the three Ground ones stand on their own roots and are not offered), free, as Customize your
 * house is. The names are ours (Glitch's are its editor's "GF Quarter LHang 01" and so on).
 */
export const TREEHOUSE_PICKS = Object.freeze(['gf01', 'gf02', 'gf03', 'gf04', 'gf05', 'gf06']);

/**
 * Lane treeq (Austin 2026-12-08: "Tii Street on the ground"): a ground quarter's owners pick among Glitch's three
 * Ground treehouses (gf07 .. gf09, standing on their own roots); a hanging quarter's keep the six hanging ones.
 */
export const TREEHOUSE_GROUND_PICKS = Object.freeze(['gf07', 'gf08', 'gf09']);

/**
 * The picks' names (ours, from the art: what each one's roof or door has). Lane treeq: the Ground ones by what
 * stands at the door: Ground 01 two stone steps, Ground 02 two sawn stump rounds, Ground 03 a door of green
 * leaves over a dirt mound.
 */
export const TREEHOUSE_STYLE_NAMES = Object.freeze({
  gf01: 'Twig Nest',
  gf02: 'Plank Roof',
  gf03: 'Thatch',
  gf04: 'Mossy Nest',
  gf05: 'Chimney',
  gf06: 'Beehive',
  gf07: 'Stone Step',
  gf08: 'Stump Step',
  gf09: 'Leaf Door',
});

/** A Ground treehouse style (gf07 .. gf09)? PURE. */
export const isGroundTreehouse = (style) => TREEHOUSE_GROUND_PICKS.includes(style);

/** The styles an owner may pick for a lot whose own style is `own`: the Ground three for a ground lot, else the six hanging. PURE. */
export const treehousePicksFor = (own) => (isGroundTreehouse(own) ? TREEHOUSE_GROUND_PICKS : TREEHOUSE_PICKS);

/** A style an owner may pick (for a lot whose own style is `own`; without one, a hanging lot's)? PURE. */
export const isTreehousePick = (style, own = null) => treehousePicksFor(own).includes(style);

/** Glitch's price (inc_data_pols_prod.js "cost": "4000"): kept as a fact, read by nothing yet. */
export const GLITCH_TREEHOUSE_COST = 4000;

/**
 * The price (Austin 2026-12-06: "A price around 2,000 currants"; ours, Glitch's was 4,000), written into every
 * block's street JSON as `quarter.price`, the one place the game, the realtime server and the site read it.
 * Selling it back pays its share of what was paid (js/home-kinds.js `sellBack`, 80%: pols_sellHouse 126-158).
 */
export const TREEHOUSE_PRICE = 2000;

/** Glitch's 4,000 (inc_data_pols_prod.js gf01..gf09), cited by the blocks' `quarter.pol`. */
export const TREEHOUSE_POL = Object.freeze({ uid: 'gf02', label: 'GF Quarter LHang 02', price: GLITCH_TREEHOUSE_COST });

/**
 * Where a block's seven lots stand (street px, the door's middle), left to right, and their number's last two
 * digits (x5, as the quarters number their lots).
 */
const LOT_SLOTS = Object.freeze([
  Object.freeze({ n: 5, x: -2050 }),
  Object.freeze({ n: 15, x: -1350 }),
  Object.freeze({ n: 25, x: -650 }),
  Object.freeze({ n: 35, x: 50 }),
  Object.freeze({ n: 45, x: 750 }),
  Object.freeze({ n: 55, x: 1450 }),
  Object.freeze({ n: 65, x: 2150 }),
]);

/**
 * The six hanging treehouses, LHang and RHang alternating; each block starts two further along, so blocks differ:
 * lot j of block i is STYLE_CYCLE[(j + 2i) % 6] (the 1100 from gf01, the 1200 from gf02, the 1300 from gf03).
 */
const STYLE_CYCLE = Object.freeze(['gf01', 'gf04', 'gf02', 'gf05', 'gf03', 'gf06']);

/**
 * Lane treeq: a quarter's layout, a per-quarter setting (`layout`). 'hanging' (every quarter now): the six
 * hanging treehouses up the pines on branch-board porches, js/treehouse-quarter.js. 'ground' (Austin 2026-12-08:
 * "Tii Street on the ground"): Glitch's three Ground treehouses gf07 .. gf09 standing on their own roots on the
 * forest floor, the lots' styles in turn (as the hanging lots' are). Switching a quarter is this one setting and
 * node tools/build-treehouse-quarter.mjs.
 */
export const TREEHOUSE_LAYOUTS = Object.freeze({ hanging: STYLE_CYCLE, ground: Object.freeze(['gf07', 'gf08', 'gf09']) });
export const TREEHOUSE_LAYOUT_NAMES = Object.freeze(['hanging', 'ground']);
const layoutOf = (q) => q?.layout || 'hanging';
const cycleOf = (q) => TREEHOUSE_LAYOUTS[layoutOf(q)] || STYLE_CYCLE;

/**
 * The treehouse quarter (ours; js/treehouse-quarter.js lays it out): Doon Way Treehouses, streets of
 * hanging treehouses up in the pines, entered by a signpost on Doon Way (GLIF37ASJFE1AVQ, Groddle Forest),
 * the street whose quarter Realty listed 65 of the forest's 613 treehouses for sale from on 2011-10-01.
 * Blocks as the Quarters have them (groups/quarter.js: a grid of block streets, "<x><y>00 block"): `cols` x
 * `rows` blocks, each seven lots of the six hanging styles, numbered "<x><y>##". Austin 2026-12-06: "Let's add
 * Doon Way Treehouses with 7 lots": one block, the 1100, its lots 1105 .. 1165. Austin 2026-12-07: "Let's expand
 * the treehouses. Maybe 2 more blocks of 7 each?": the 1200 (1205 .. 1265) and the 1300 (1305 .. 1365), in a row
 * after the 1100 (each block's signposts lead to the one before and the one after). Another block is `rows` one
 * more and node tools/build-treehouse-quarter.mjs (then tools/build-realtime-quarters.mjs). `parentSignX`
 * where Doon Way's signpost to it stands (the open run right of its clearing); `signX` each block's own
 * signpost back (and to the block before), at its left end; `nextSignX` its signpost on to the next block, at its
 * right end. `styleStart`: where on STYLE_CYCLE its first block's first lot starts.
 */
const QUARTER_BASE = Object.freeze({
  id: 'DW',
  label: 'Doon Way Treehouses',
  parent: 'GLIF37ASJFE1AVQ',
  parentLabel: 'Doon Way',
  hubId: '56',
  hubName: 'Groddle Forest',
  parentSignX: 760,
  signX: -2620,
  nextSignX: 2620,
  price: TREEHOUSE_PRICE,
  pol: TREEHOUSE_POL,
  cols: 1,
  // Austin 2026-12-30 (dec-30-evening-check): a fourth block.
  rows: 4,
  styleStart: 0,
  layout: 'hanging',
});

/**
 * Lane treeq (Austin 2026-12-08: "open the other three"): Groddle Forest's other three treehouse quarters,
 * one block each (Tii Street three since #1687, 2026-12-23, and four since 2026-12-30), laid out as Doon Way's are (the same seven lots, porches, styles, price and rules), each
 * block's street made from its own parent street's sky, layers and forest floor as Doon Way's blocks are from
 * Doon Way's (js/treehouse-quarter.js treehouseQuarterStreet).
 * What Glitch's sources say:
 * - Doon Way, Pasha's Place, Fairgower Lane and Tii Street had the forest's treehouse quarters (Realty
 *   2011-10-01). Glitch's own page for Fairgower Lane (research/wayback/raw/glitchcom-locations-live/
 *   pages-2011-10/GCR103UREMK11MT-20111008183056.html) lists "Fairgower Lane Quarter, 1100 block" to "5400
 *   block" among its landmarks: a 5 x 4 grid, so its first block was the 1100, as here.
 * - Pasha's Place's QUARTER signpost (a board reading "Pasha's Quarter") stood left of its middle, just past
 *   the vendor's spot: Kristel Ottis's 2011-09-14 panorama (research/community-2026-11-22/flickr/krist3l/
 *   6148837557_pasha-s-place.jpg, at 749 of 2046 px) and Tiny Speck's 2011-11 render (research/wayback/raw/
 *   street-images/groddle-forest/LLI2HVHUM4F16B0_main_1321828123.jpg, gone from the 2012-05 one): x -800.
 *   The archived street keeps signpost_1, _2 and _4: the quarter's was signpost_3, dropped with the quarters
 *   (as Doon Way's: its 2011-10 render has a fourth signpost at about x 1520 that the 2012 XML lacks).
 * - Tii Street's 2011-01 picture (glitchen File:Tii_Street.png, 960 x 160) shows a third signpost in the
 *   street's middle (x about 0) that the 2012 XML lacks; taken as its quarter's, at x -110 so the street's
 *   Mailbox (placed by the furniture planner) stands clear of its board.
 * - No picture of Fairgower Lane from before 2012 shows its signposts, so its signpost stands in the open run
 *   left of the middle, before the red rocks (ours, as Doon Way's was placed; at x 300 a foreground tree hid it).
 * Tii Street is a ground quarter (Austin 2026-12-08: "Tii Street on the ground. Keep Doon Way as-is with hanging
 * trees."): its lots are Glitch's three Ground treehouses on the forest floor, no pines, porches or vines.
 * Ours, following Doon Way's (inventions treehouse-quarter-street): the names ("<Street> Treehouses": Glitch's
 * were "<Street> Quarter", and Pasha's Place's "Pasha's Quarter"), one block each, the block's layout, porches
 * and price. `styleStart`: each starts the hanging styles at a different place, so no two first blocks match.
 * Pasha's Place is a street of climbing trees round a hill: its block leaves out the trees' branch platforms, ladder
 * and climbing pieces with its tall trees (`dropSprites`: sprite name prefixes; `floorOnly`: only walk lines within
 * that many px of the forest floor are kept, so the hill stays), and its seven lots stand off the hill (`slotX`, the
 * lots' x in place of LOT_SLOTS'), four left of it and three right.
 */
/**
 * Lane treeq (Austin 2026-12-08: "cap them to 7 each"): a one-block quarter's seven lots spread across the street,
 * 767 px apart from x -2050 (clear of the way-back signpost at -2620), the last at 2480 (Doon Way's are 700 apart to
 * 2150). Austin 2026-12-22 ("at the end of the new treehouse blocks we should provide an exit sign or a sign to go to
 * the next block"): the last stood at 2550; it moved 70 px in so a signpost stands at the right end too, WIDE_NEXT_X.
 */
const WIDE_SLOTS = Object.freeze([-2050, -1283, -517, 250, 1017, 1783, 2480]);
/** The right-end signpost of a one-block quarter: past the last lot's porch and trunk (either side), its arms inside the street. */
const WIDE_NEXT_X = 2890;

/**
 * The tall block (I1649, Austin 2027-01-01): Pasha's Quarter's 3100 block as a player's picture shows it, twelve lots up
 * three climbing trees (js/treehouse-tall.js). Each lot: the tree it hangs from, the side its branch grows to, its
 * branch's walk line (street px) and its style; the two on the ground have their door's `x` instead. Numbers, trees,
 * heights and styles are the picture's. `arrive` where its signpost lands you (px from the street's top left).
 * `soon`: open to walk round, none for sale yet (Austin 2027-01-01: "I'm open if folks visits Pasha's 3100 block however they
 * shouldn't be able to buy one yet"). Take it out, then rebuild the street and the server's quarters, to sell them.
 */
const PASHA_TALL = Object.freeze({
  x: 3,
  y: 1,
  soon: true,
  arrive: Object.freeze({ x: 850, y: 2370 }),
  lots: Object.freeze([
    { lot: 3127, x: -504, style: 'gf09' },
    { lot: 3134, tree: 'left', side: 'right', y: -1854, style: 'gf04' },
    { lot: 3146, tree: 'middle', side: 'left', y: -1854, style: 'gf02' },
    { lot: 3147, tree: 'middle', side: 'left', y: -1431, style: 'gf03' },
    { lot: 3148, tree: 'middle', side: 'left', y: -998, style: 'gf02' },
    { lot: 3149, tree: 'middle', side: 'left', y: -546, style: 'gf01' },
    { lot: 3162, tree: 'middle', side: 'right', y: -1685, style: 'gf06' },
    { lot: 3163, tree: 'middle', side: 'right', y: -1248, style: 'gf05' },
    { lot: 3166, tree: 'middle', side: 'right', y: -646, style: 'gf04' },
    { lot: 3175, tree: 'right', side: 'left', y: -2041, style: 'gf01' },
    { lot: 3177, tree: 'right', side: 'left', y: -1262, style: 'gf03' },
    { lot: 3179, x: 396, style: 'gf07' },
  ].map((l) => Object.freeze(l))),
});

const MORE_QUARTERS = Object.freeze([
  Object.freeze({
    id: 'PP',
    label: "Pasha's Place Treehouses",
    parent: 'GLI2HVHUM4F16B0',
    parentLabel: "Pasha's Place",
    parentSignX: -800,
    // Austin 2026-12-28: 1100 block full (7/7), open 1200 block.
    rows: 2,
    tall: PASHA_TALL,
    styleStart: 1,
    dropSprites: Object.freeze(['trunk_ladder_', 'platform_branch_', 'tree_stack_']),
    floorOnly: 280,
    nextSignX: 2800, // left of WIDE_NEXT_X: a tree past the street's end hid its board there
    slotX: Object.freeze([-2050, -1450, -850, -250, 1340, 1915, 2490]),
  }),
  Object.freeze({
    id: 'FL',
    label: 'Fairgower Lane Treehouses',
    parent: 'GCR103UREMK11MT',
    parentLabel: 'Fairgower Lane',
    // Austin 2026-12-09: Fairgower Lane is street project 43, so this quarter is closed with its road until it is
    // built (js/home-quarter-road.js).
    parentSignX: -600,
    styleStart: 3,
    nextSignX: WIDE_NEXT_X,
    slotX: WIDE_SLOTS,
  }),
  Object.freeze({
    id: 'TS',
    label: 'Tii Street Treehouses',
    parent: 'GLI23TBNDHD19F2',
    parentLabel: 'Tii Street',
    parentSignX: -110,
    // Austin 2026-12-23 (#1687, I748: its seven were all taken): two more blocks, as Doon Way has three.
    // Austin 2026-12-30 (W316): a fourth.
    rows: 4,
    styleStart: 0,
    layout: 'ground',
    nextSignX: WIDE_NEXT_X - 40, // the quarter's board hangs right of its post, inside the street
    slotX: WIDE_SLOTS,
  }),
  // Bortola Forest treehouses (Austin 2026-12-21, I208): Vuos Bosca had a quarter in Glitch (bortola_forest_01..02);
  // bounds are -2500..2500 (5000 px wide), and a cave wall stands over the left end to about -1600, so its seven hanging
  // treehouses stand 574 px apart from -1370 to 2074: every porch end's vine hangs in the open, whichever way the
  // house faces, and the last trunk leaves room for the right end's signpost. The way back stands outside the cave's
  // mouth, not in its dark.
  Object.freeze({
    id: 'VB',
    label: 'Vuos Bosca Treehouses',
    parent: 'GIFU7EN0HN12ETM',
    parentLabel: 'Vuos Bosca',
    hubId: '75',
    hubName: 'Bortola',
    parentSignX: 500,
    // Austin 2026-12-28: 1100 block full (7/7), open 1200 block.
    rows: 2,
    signX: -1690,
    nextSignX: 2355, // room for the board on its right, inside the street
    styleStart: 2,
    dropSprites: Object.freeze([
      'floating_platform_',
      'ground_forest_terrain_plat_',
      'heights_ladder_',
      'heights_ladderbed_',
      'heights_mound_1',
      'heights_mound_2',
      'heights_platform_',
      'platform_branch_',
      'tree_stack_',
    ]),
    floorOnly: 120,
    // #1912: keep the parent's left-end cave roof, ceiling and upper ledge platforms (whose rock art stays),
    // plus the right half of the kept mid-street mound `ground_forest_terrain_plat_02`.
    keepPlatformsBeforeX: -1700,
    keepPlatforms: Object.freeze(['plat_1305257586086', 'plat_1305257586085']),
    // The ledges and mounds the kept walk lines run along: they stay ([name, x] in the parent's street file).
    keepDecos: Object.freeze([
      Object.freeze(['heights_mound_2', -1727]),
      Object.freeze(['heights_mound_2', -1689]),
      Object.freeze(['ground_forest_terrain_plat_02', -106]),
      Object.freeze(['heights_mound_2', 1383]),
      Object.freeze(['heights_mound_2', 1472]),
      Object.freeze(['heights_mound_2', 1580]),
      Object.freeze(['heights_platform_4', 1688]),
      Object.freeze(['heights_platform_2', 2032]),
      Object.freeze(['heights_platform_4', 2431]),
    ]),
    slotX: Object.freeze([-1370, -796, -222, 352, 926, 1500, 2074]),
  }),
].map((q) => Object.freeze({ hubId: '56', hubName: 'Groddle Forest', layout: 'hanging', signX: -2620, nextSignX: 2620, price: TREEHOUSE_PRICE, pol: TREEHOUSE_POL, cols: 1, rows: 1, ...q })));

/** A block's tsid: GTR<quarter id><x><y>00BLOCK1 (15 letters, as the Quarters' GQRMM1100BLOCK1): GTRDW1100BLOCK1. */
export const treehouseBlockTsid = (x, y, id = QUARTER_BASE.id) => `GTR${id}${x}${y}00BLOCK1`;

function treehouseBlocks(q) {
  const out = [];
  for (let x = 1; x <= q.cols; x += 1) {
    for (let y = 1; y <= q.rows; y += 1) {
      const i = out.length;
      out.push(Object.freeze({
        tsid: treehouseBlockTsid(x, y, q.id),
        quarter: q.id,
        x,
        y,
        index: i,
        label: `${q.label}, ${x}${y}00 block`,
        lots: Object.freeze(LOT_SLOTS.map((s, j) => Object.freeze({ lot: x * 1000 + y * 100 + s.n, x: q.slotX?.[j] ?? s.x, style: cycleOf(q)[(j + 2 * i + (q.styleStart || 0)) % cycleOf(q).length] }))),
      }));
    }
  }
  if (q.tall) {
    const { x, y, arrive, lots, soon = false } = q.tall;
    out.push(Object.freeze({ tsid: treehouseBlockTsid(x, y, q.id), quarter: q.id, x, y, index: out.length, label: `${q.label}, ${x}${y}00 block`, layout: 'tall', arrive, lots, ...(soon ? { soon: true } : {}) }));
  }
  return Object.freeze(out);
}

/** Every treehouse quarter, Doon Way's first (then Pasha's Place, Fairgower Lane, Tii Street), each with its blocks. */
export const TREEHOUSE_QUARTERS = Object.freeze([QUARTER_BASE, ...MORE_QUARTERS].map((q) => Object.freeze({ ...q, blocks: treehouseBlocks(q) })));

/** Doon Way Treehouses (the first quarter, and the QA's). */
export const TREEHOUSE_QUARTER = TREEHOUSE_QUARTERS[0];

/** Every treehouse block of every quarter, in quarter order (Doon Way's three first), and every lot of every block. */
export const TREEHOUSE_BLOCKS = Object.freeze(TREEHOUSE_QUARTERS.flatMap((q) => q.blocks));
export const TREEHOUSE_LOTS = Object.freeze(TREEHOUSE_BLOCKS.flatMap((b) => b.lots.map((l) => Object.freeze({ street: b.tsid, ...l }))));

/** The QA test treehouse (?qa=treehouse): the 1100 block's third lot, a gf02. */
export const TREEHOUSE_SPOT = Object.freeze({ street: TREEHOUSE_BLOCKS[0].tsid, lot: 1125, style: 'gf02' });

/**
 * Lane treeq QA (solo): ?qa=treehouse-ground and -ground-inside grant a Ground treehouse instead, Tii Street's
 * 1115 (a Stump Step), to see a ground lot's porch and its floor-level yard. PURE.
 */
export const TREEHOUSE_GROUND_SPOT = Object.freeze({ street: 'GTRTS1100BLOCK1', lot: 1115, style: 'gf08' });
export function treehouseQaSpot(qa) {
  return /^treehouse-ground/.test(String(qa || '')) ? TREEHOUSE_GROUND_SPOT : TREEHOUSE_SPOT;
}

/** Round 2's one street (solo saves from before the blocks): its lots are the 1100 block's. */
export const LEGACY_TREEHOUSE_TSID = 'GTRDOONWAYTREES';

const tsidBody = (t) => String(t || '').slice(1);

/** The block a street is (either tsid prefix; round 2's one street as the 1100 block), or null. PURE. */
export function treehouseBlockOf(tsid) {
  const body = tsidBody(tsid);
  if (!body) return null;
  if (body === tsidBody(LEGACY_TREEHOUSE_TSID)) return TREEHOUSE_BLOCKS[0];
  return TREEHOUSE_BLOCKS.find((b) => tsidBody(b.tsid) === body) || null;
}

/** A block that sells none of its treehouses yet (its `soon`), though its street is open. PURE. */
export const isSoonTreehouseBlock = (tsid) => treehouseBlockOf(tsid)?.soon === true;

/** A treehouse block street? PURE. */
export const isTreehouseBlock = (tsid) => Boolean(treehouseBlockOf(tsid));

/** The quarter a block street is in (lane treeq), or null. PURE. */
export function treehouseQuarterOf(tsid) {
  const b = treehouseBlockOf(tsid);
  return b ? TREEHOUSE_QUARTERS.find((q) => q.id === b.quarter) || null : null;
}

/** The quarter whose parent street this is (lane treeq: Doon Way, Pasha's Place, Fairgower Lane or Tii Street), or null. PURE. */
export function treehouseQuarterFrom(tsid) {
  const body = tsidBody(tsid);
  return body ? TREEHOUSE_QUARTERS.find((q) => tsidBody(q.parent) === body) || null : null;
}

/** A lot of a block ({ lot, x, style }), or null. PURE. */
export function treehouseLot(tsid, lot) {
  return treehouseBlockOf(tsid)?.lots.find((l) => l.lot === Number(lot)) || null;
}

/**
 * "1125 Doon Way Treehouses" (generate_pol_label's "<x><y>## <Name>"). Lane treeq: every quarter numbers its lots
 * alike (each first block 1105 .. 1165, as Glitch's quarters did), so `street` (the lot's block) names the quarter;
 * without one, Doon Way's. PURE.
 */
export const treehouseLotName = (lot, street = null) => `${lot} ${(street && treehouseQuarterOf(street)) ? treehouseQuarterOf(street).label : TREEHOUSE_QUARTER.label}`;

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const nth = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

/**
 * How to get to a lot in words (Austin 2026-12-06: "Doon Way Treehouses, 2nd block, the third tree"): the
 * block's place on the signpost's list (when there is more than one) and the tree counted from the block's
 * signpost, at its left end. PURE: null for no such lot.
 */
export function treehouseWayThere(tsid, lot) {
  const b = treehouseBlockOf(tsid);
  const j = b ? b.lots.findIndex((l) => l.lot === Number(lot)) : -1;
  if (j < 0) return null;
  // One block (the 1100) needs no block named (lane treeq: counted in its own quarter).
  const q = treehouseQuarterOf(tsid) || TREEHOUSE_QUARTER;
  const block = q.blocks.length > 1 ? `, ${nth(b.index + 1)} block` : '';
  // A tall block (I1649): the tree to climb, or the ground.
  const l = b.lots[j];
  if (b.layout === 'tall') return `${q.label}${block}, ${l.tree ? `up the ${l.tree} tree` : 'on the ground'}`;
  return `${q.label}${block}, the ${ORDINALS[j]} tree from the signpost`;
}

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
  /** The art's low shelf under the deck: the store (js/treehouse-store.js, down its hatch). */
  shelf: Object.freeze({ x1: 420, x2: 1175, y: TREEHOUSE_STORE.y }),
  /** From the left door (art, the lost yard's) to the way out: where you arrive and furniture stands. */
  walkLeft: 150,
  /**
   * The open back (round 3, Austin 2026-12-05: "The backside of the treehouse isn't exitable. I'm thinking
   * this should be like the apartment balcony which allows player to walk/jump out of the tree."; ours,
   * inventions treehouse-back-ledge): no wall at the left. Past the round door (art, at x 20-115) a ledge
   * of the rope-tied branch boards the quarter's porches stand on (round 4, Austin: "Use the branch
   * boards"; `ledge`, drawn `scale` times its size behind the room, its high middle at the deck's end, its
   * ragged end out over the yard; its walk line TREEHOUSE_PORCH_LINE's outer half), the round wall's edge at
   * `wallX`. Since lane treeyard (Austin 2026-12-07: "give every treehouse home Glitch's garden yard") the
   * ledge is the landing at the top of the steps down to the yard (TREEHOUSE.yard). `door`: the round door
   * answers Enter (out onto the ledge, `stepX`).
   */
  back: Object.freeze({
    wallX: 60,
    ledge: Object.freeze({ sprite: 'platform_branch_boards_01_g1', w: 596, h: 184, scale: 1.3, joinX: 0, joinFx: 0.45 }),
    stepX: -40,
    door: Object.freeze({ x: 68, y: 656, w: 110, h: 200 }),
    /** Doorway porch dip below floorY: the art's left porch slab spans y 638..664 (mid 650) across the arched door. */
    doorDip: 30,
    /** World x where the flat doorway porch ends and ramps smoothly up onto the wider main deck. */
    porchEnd: 220,
    /** World x where the doorway ramp rejoins the main deck at floorY. */
    rampEnd: 350,
    /** Ground treehouse: world x where the yard floor begins sloping down into the doorway porch. */
    groundRampStart: -40,
  }),
  /**
   * The far forest behind the yard (round 3's open air, kept as the backdrop): the sky fades into a haze,
   * rows of Tiny Speck's pines (forestShape_pine) going down, far to near, a `veil` of the haze laid over
   * the far ones before each nearer row. The yard's forest floor stands in front of the lower rows.
   */
  forest: Object.freeze({
    haze: 0xa9c4b4,
    veil: 0.14,
    pineRows: Object.freeze([420, 500, 580, 660, 740].map((y, i) => Object.freeze({ y, tint: [0xffffff, 0xf2f2f2, 0xe4e4e4, 0xd6d6d6, 0xc8c8c8][i] }))),
  }),
  /**
   * The garden yard (lane treeyard, Austin 2026-12-07: "give every treehouse home Glitch's garden yard").
   * Glitch's: every treehouse (gf01-gf09) had one inside, the template LLI1811ADFH1232 "GF_POL"
   * (inc_data_pols_prod.js 178-274, inc_data_maps_prod.js 16053), whose layout file is lost; Tiny Speck's
   * 2011 render of it (research/wayback/raw/street-images/june-2010-pols/LLI1811ADFH1232_main_1304981344.jpg,
   * 720 x 233, reference only) shows one location: a forest yard on the left, about 57% of the width, a tree
   * with steps up its trunk to a landing by the room's left door, then the room on its trunk. In the yard
   * three Patches (the soil mounds trees are grown in, items/patch.js) and a garden of 12 bare plots, four
   * across and three deep (garden_new with no bed: GardenView.as style "none").
   * Ours (inventions treehouse-yard): its layout measured off the render (k = 0.232 render px per world
   * px; world x = (render x - 432) / k, the room's left edge at render x 432; world y = 620 + (render y -
   * 117) / k, the deck's walk line at render y 117), the pieces Tiny Speck's own Groddle Forest decos as
   * Doon Way (GLIF37ASJFE1AVQ) places them, at its layers' brightness. `floorY` the yard's walk line,
   * from `left` (the forest's edge, a wall) to `right` (the room's trunk, a wall under the deck); `bottom`
   * the scene's foot. `steps`: a ladder (Glitch's trunk_ladder_1 planks, as Baqala's streets stack them on
   * a trunk) down the step tree at `x` from the landing to the floor. The room, the landing, the steps and
   * the yard are one place (GF_POL was one location): off the landing's ragged end you simply fall to the
   * floor (Austin 2026-12-07: "a plain jump"). The way back to the street: the front door, or the Back Gate
   * at the yard's far end (`gate`, #1060).
   */
  yard: Object.freeze({
    floorY: 960,
    left: -1860,
    right: 390,
    bottom: 1260,
    /** The forest floor: its colour (sampled off the render) from `groundTop` down (its top edge hidden behind the far bushes). */
    ground: 0x63521a,
    groundTop: 712,
    steps: Object.freeze({
      x: -150,
      tree: Object.freeze({ sprite: 'tree_coniferous_fg_2', w: 679, h: 1457, scale: 1.05, trunkX: 0.47, footY: 985 }),
      plank: Object.freeze({ sprite: 'trunk_ladder_1', w: 75, h: 86, step: 84 }),
    }),
    /** The garden (12 bare plots, 4 x 3, no bed) and the three Patches, world x of their middles, on the floor. */
    garden: Object.freeze({ x: -800, cols: 4, rows: 3, style: 'none', gardenType: 'default' }),
    patches: Object.freeze([-1517, -1207, -474]),
    /**
     * #1060 (Austin 2026-12-09, idea I395; ours, inventions treehouse-back-gate): the Back Gate at the yard's far end,
     * `dx` px in from its left edge (`left`), on its floor (`floorY`), so any yard with a left edge and a floor gets
     * one there (treehouseBackGate). Glitch's GF_POL had no gate (its 2011 render shows forest to the left edge; you
     * left by the door or the iMG menu's Back to world). Through it you leave as by the front door, onto the porch
     * of your lot. Tiny Speck's pieces, no new art: a street signpost (assets/ui/signpost, SignpostView.as) whose one
     * arm reads Back Gate and points out to the left, and behind it `fence`, the stake-and-rail fence of The Next
     * Step (fence_wood1, GIF101PQNFD27KG), standing where the yard meets the forest. `half`: what Cultivate keeps
     * clear each side of the post.
     */
    gate: Object.freeze({
      dx: 160,
      half: 50,
      fence: Object.freeze({ s: 'fence_wood1', w: 262, h: 360, scale: 0.56, dx: -84 }),
    }),
    /**
     * The pieces, back to front: `layer` 'far' (behind the floor's top, tinted with the far forest by the
     * clock), 'floor' (on the forest floor), 'front' (in front of the walk line, below the feet). Each { s, x,
     * y (its foot), w, h (Doon Way's placed size), scale, flip?, tint? }.
     */
    pieces: Object.freeze([
      // Far: the forest's back rows (Doon Way bg_2 / bg_1), feet just under the floor's top edge.
      ...[[-1780, 0.9], [-1360, 1], [-930, 0.85], [-520, 1], [-110, 0.9], [300, 1]].map(([x, sc], i) => ({ layer: 'far', s: 'tree_group_bg2_1', x, y: 736, w: 487, h: 638, scale: sc, flip: i % 2 === 1, tint: 0x8e9c86 })),
      ...[-1560, -1120, -700, -300, 180].map((x, i) => ({ layer: 'far', s: 'pinecluster_2', x, y: 740, w: 789, h: 461, scale: 0.8, flip: i % 2 === 0, tint: 0x8e9c86 })),
      { layer: 'far', s: 'tree_coniferous_fg_1', x: -1452, y: 752, w: 559, h: 1231, scale: 1, tint: 0xa3ab9c },
      { layer: 'far', s: 'tree_bare_tall_1', x: -1172, y: 748, w: 394, h: 1848, scale: 0.7, tint: 0xa3ab9c },
      { layer: 'far', s: 'tree_coniferous_fg_2', x: -892, y: 752, w: 611, h: 1313, scale: 1, flip: true, tint: 0xa3ab9c },
      { layer: 'far', s: 'tree_bare_tall_1', x: -547, y: 748, w: 394, h: 1848, scale: 0.72, flip: true, tint: 0xa3ab9c },
      { layer: 'far', s: 'tree_coniferous_fg_1', x: -330, y: 752, w: 559, h: 1231, scale: 0.95, tint: 0xa3ab9c },
      ...[-1700, -1080, -460, 160].map((x, i) => ({ layer: 'far', s: i % 2 ? 'bush_patch_2' : 'bush_patch_1', x, y: 760, w: i % 2 ? 757 : 952, h: i % 2 ? 118 : 131, scale: 1, tint: 0xb8c0b0 })),
      // The floor: the nearer trees (as the render's: tall pines and a bare trunk), bushes, moss and plants.
      { layer: 'floor', s: 'tree_coniferous_fg_2', x: -1638, y: 836, w: 679, h: 1457, scale: 1, tint: 0xd6d6d6 },
      { layer: 'floor', s: 'tree_bare_tall_1', x: -1345, y: 800, w: 263, h: 1234, scale: 1.2, flip: true, tint: 0xd6d6d6 },
      { layer: 'floor', s: 'tree_coniferous_fg_1', x: -1086, y: 780, w: 633, h: 1394, scale: 0.95, tint: 0xd6d6d6 },
      { layer: 'floor', s: 'tree_coniferous_fg_2', x: -784, y: 806, w: 679, h: 1457, scale: 0.95, flip: true, tint: 0xd6d6d6 },
      { layer: 'floor', s: 'groddle_bush7', x: -1500, y: 830, w: 583, h: 138, scale: 1, tint: 0xd6d6d6 },
      { layer: 'floor', s: 'bush_3', x: -1700, y: 852, w: 283, h: 100, scale: 1.1 },
      { layer: 'floor', s: 'groddle_bush1', x: -1020, y: 838, w: 228, h: 119, scale: 1 },
      { layer: 'floor', s: 'bush_3', x: -870, y: 820, w: 283, h: 100, scale: 1 },
      { layer: 'floor', s: 'groddle_bush4', x: -560, y: 830, w: 175, h: 84, scale: 1.1 },
      { layer: 'floor', s: 'bush_2', x: -330, y: 822, w: 196, h: 76, scale: 1 },
      { layer: 'floor', s: 'patch_mossy_1', x: -1180, y: 900, w: 680, h: 164, scale: 0.9 },
      { layer: 'floor', s: 'patch_mossy_3', x: -1620, y: 930, w: 196, h: 37, scale: 1.3 },
      { layer: 'floor', s: 'patch_mossy_2', x: -640, y: 905, w: 196, h: 37, scale: 1.5 },
      { layer: 'floor', s: 'patch_mossy_3', x: -300, y: 940, w: 196, h: 37, scale: 1.2 },
      { layer: 'floor', s: 'groddle_grass_2', x: -1400, y: 870, w: 81, h: 67, scale: 1 },
      { layer: 'floor', s: 'groddle_plant_1', x: -1290, y: 852, w: 100, h: 105, scale: 0.9 },
      { layer: 'floor', s: 'groddle_fern_1', x: -680, y: 846, w: 127, h: 74, scale: 1 },
      { layer: 'floor', s: 'groddle_grass_2', x: -260, y: 868, w: 81, h: 67, scale: 1 },
      // The near tree at the yard's left edge (the render's big trunk), standing in front of the floor's end.
      { layer: 'floor', s: 'tree_coniferous_fg_1', x: -1810, y: 1004, w: 633, h: 1394, scale: 1.15, tint: 0xd0d0d0 },
      // Front: the bushes along the bottom (Doon Way's foreground, darker).
      ...[[-1760, 1.5], [-1380, 1.3], [-980, 1.5], [-560, 1.3], [-150, 1.5], [260, 1.3], [680, 1.5], [1100, 1.3], [1500, 1.5], [1900, 1.3]].map(([x, sc], i) => ({ layer: 'front', s: 'bush_3', x, y: 1150 + (i % 3) * 22, w: 283, h: 100, scale: sc, flip: i % 2 === 1, tint: 0x8c8c8c })),
      ...[-1560, -760, 40, 860, 1660].map((x, i) => ({ layer: 'front', s: 'groddle_bush7', x, y: 1262, w: 583, h: 138, scale: 1.6, flip: i % 2 === 0, tint: 0x8c8c8c })),
    ].map((p) => Object.freeze(p))),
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
   * behind the art from `lowStart` (its underside curves in there). Lane treetop1206: the wall's strip starts
   * at `topY` (the roof's eave line, roof.eave.y), so the cut log end is not drawn out flat above it.
   * W311 (a player's snap, 2026-12-29): one column drawn out read as flat streaks beside the door on a wide
   * window. The wall and deck are the art's own last piece now, `pieceX` (past the ivy) to the cut, turned over
   * and over (treehouseEdgePieces); the dark room under the deck is still its column.
   */
  edge: Object.freeze({ w: 900, splitY: 532, lowX: 1145, lowStart: 1240, topY: 149, pieceX: 1217 }),
  /**
   * The roof (lane treetop1206, G1376; Austin 2026-12-06: "Can we finish the artwork on the top of the
   * treehouse?"; ours, inventions treehouse-room). The art is cut flat at its top (the SWF's one shape is the
   * stage's size and the FLA has no hidden layer; the 2011 render ends at the same line), so a tall window
   * showed the sky over the wall. The round wall closes over the top instead: its log ends go on along the
   * curve they lie on (`cx`, `cy`, `rx`, `ry`: an ellipse fitted to the art's top log ends, art px), from
   * the half-cut one at the art's top left (`from`, degrees) to the one at its top right (`to`), `count` of
   * them; the wall under them is the art's own plain wall (`wall`: art x, w, h from its top), mirrored up
   * from the cut. `ends`: five of the art's log ends cut from the SWF's shape by tools/treehouse-roof/build.py
   * (`box` art px; the file is box + 1 px each side), drawn in turn. `eave`: past the art's straight right
   * end the wall goes on (`edge`), and its top was the cut log end's column drawn out flat under the sky; a
   * row of log ends now tops it at art y `y`, `step` apart, from the cut one at `x` to the edge's end.
   */
  roof: Object.freeze({
    cx: 752,
    cy: 299,
    rx: 647,
    ry: 376,
    from: 127,
    to: 48.4,
    count: 14,
    wall: Object.freeze({ x: 445, w: 275, h: 100 }),
    eave: Object.freeze({ x: 1323, y: 149, step: 66 }),
    dir: 'assets/homes/treehouse/',
    ends: Object.freeze([
      Object.freeze({ name: 'treehouse_log_end_1', box: Object.freeze([254, 5, 341, 64]) }),
      Object.freeze({ name: 'treehouse_log_end_2', box: Object.freeze([1254, 70, 1337, 126]) }),
      Object.freeze({ name: 'treehouse_log_end_3', box: Object.freeze([222, 530, 315, 595]) }),
      Object.freeze({ name: 'treehouse_log_end_4', box: Object.freeze([284, 579, 384, 640]) }),
      Object.freeze({ name: 'treehouse_log_end_5', box: Object.freeze([341, 623, 429, 684]) }),
    ]),
  }),
  /** Behind the room (guessed pieces, as the render): the sky and the trunk under the room, its foot on the yard's forest floor (lane treeyard). */
  sky: Object.freeze({ top: 0xb9dbe8, x0: -2100, x1: 2400, y0: -400, y1: 1300 }),
  trunk: Object.freeze({ sprite: 'treehouse_trunk_base', x: 800, y: 1010, w: 814, h: 658 }),
  /** The scene's height: the room and the top of its trunk under it. */
  height: 158 + 737 + 120,
});

/**
 * The roof laid out (world px): `logs`, each log end's middle (x, y), its file and size (w x h, the
 * file's px) in drawing order (the two ends first, the top last, so each overlaps the one before it as
 * the art's do going up); `curve`, the log ends' ellipse; `top`, the highest world y the roof's art
 * covers (the top log end's top edge); `wall`, the plain wall band mirrored up from the art's top. PURE.
 */
export function treehouseRoof() {
  const T = TREEHOUSE;
  const R = T.roof;
  const rad = (d) => (d * Math.PI) / 180;
  // Even steps along the curve's length, not its angle (the ellipse is flatter at the top).
  const N = 400;
  const pts = [];
  for (let i = 0; i <= N; i += 1) {
    const t = rad(R.from + ((R.to - R.from) * i) / N);
    pts.push({ x: R.cx + R.rx * Math.cos(t), y: R.cy - R.ry * Math.sin(t) });
  }
  const run = [0];
  for (let i = 1; i < pts.length; i += 1) run.push(run[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = run[run.length - 1];
  const at = (len) => {
    let i = 1;
    while (i < run.length - 1 && run[i] < len) i += 1;
    const f = (len - run[i - 1]) / (run[i] - run[i - 1] || 1);
    return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f };
  };
  const placed = [];
  for (let k = 0; k < R.count; k += 1) {
    const p = at((total * k) / (R.count - 1));
    const end = R.ends[k % R.ends.length];
    const [x0, y0, x1, y1] = end.box;
    placed.push({ k, name: end.name, url: `${R.dir}${end.name}.svg`, x: Math.round(p.x), y: Math.round(p.y + T.artTop), w: x1 - x0 + 2, h: y1 - y0 + 2 });
  }
  // From both ends in to the top: the art's log ends overlap going up the wall.
  const mid = (R.count - 1) / 2;
  const logs = [...placed].sort((a, b) => Math.abs(b.k - mid) - Math.abs(a.k - mid) || a.k - b.k);
  // The eave over the wall past the art's right end (TREEHOUSE.edge), right to left so each overlaps the next out.
  const eave = [];
  const far = T.artW + T.edge.w;
  for (let x = R.eave.x, k = 0; x - R.eave.step / 2 < far; x += R.eave.step, k += 1) {
    const end = R.ends[(k + 1) % R.ends.length];
    const [x0, y0, x1, y1] = end.box;
    eave.push({ k: R.count + k, name: end.name, url: `${R.dir}${end.name}.svg`, x: Math.round(x), y: R.eave.y + T.artTop, w: x1 - x0 + 2, h: y1 - y0 + 2 });
  }
  logs.unshift(...eave.reverse());
  const top = Math.min(...placed.map((l) => l.y - l.h / 2));
  return {
    logs,
    curve: { cx: R.cx, cy: R.cy + T.artTop, rx: R.rx, ry: R.ry },
    top: Math.floor(top),
    wall: { ...R.wall, y: T.artTop },
    length: Math.round(total),
  };
}

const SOFT_END = 3;
/** W311: the wall and deck past the art's cut: its last piece, turned over so each meets the one before it. [{ x, flip }], x its left. PURE. */
export function treehouseEdgePieces(T = TREEHOUSE) {
  // Clear of the art's soft last pixels, which showed as a line down each join.
  const w = T.artW - SOFT_END - T.edge.pieceX;
  return Array.from({ length: Math.ceil((T.edge.w + SOFT_END) / w) }, (_, i) => ({ x: T.artW - SOFT_END + i * w, w, flip: i % 2 === 0 }));
}

/**
 * Lane treeq (Austin 2026-12-08, Tii Street's Ground treehouses; ours): a Ground treehouse's room stands on the
 * forest floor, so its yard is the same yard reached at floor level: the round door at the back opens straight
 * onto it. TREEHOUSE.yard raised by GROUND_YARD_DY (its floor at the deck's walk line, 620, every piece and the
 * far pine rows with it), no steps down a tree and no landing, no trunk wall under the deck (the yard's floor
 * runs on into the room's). The garden, the Patches and everything grown in them keep their x.
 */
export const GROUND_YARD_DY = 620 - TREEHOUSE.yard.floorY;
export const TREEHOUSE_GROUND_YARD = Object.freeze({
  ...TREEHOUSE.yard,
  floorY: TREEHOUSE.yard.floorY + GROUND_YARD_DY,
  bottom: TREEHOUSE.yard.bottom + GROUND_YARD_DY,
  groundTop: TREEHOUSE.yard.groundTop + GROUND_YARD_DY,
  right: 0,
  steps: null,
  floorLevel: true,
  pieces: Object.freeze(TREEHOUSE.yard.pieces.map((p) => Object.freeze({ ...p, y: p.y + GROUND_YARD_DY }))),
  pineRows: Object.freeze(TREEHOUSE.forest.pineRows.map((r) => Object.freeze({ ...r, y: r.y + GROUND_YARD_DY }))),
});

// The treehouse shown now is a Ground one (yours or one you visit; features/homes-feature.js sets it on the way in).
let groundHere = false;

/** Lane treeq: say whether the treehouse shown now is a Ground one (its style gf07 .. gf09). */
export function setTreehouseGround(on) {
  groundHere = on === true;
  return groundHere;
}

/** Lane treeq: the treehouse shown now is a Ground one? */
export const treehouseGroundHere = () => groundHere;

/** Lane treeq: a Ground treehouse's forest floor starts this far under the room's floor, in front of the room's underside. */
export const TREEHOUSE_GROUND_FOOT_DY = 24;

/** Lane treeq: where a Ground treehouse's deck shows past the yard in front of it, room x: its rounded end, 38 at the walk line, 27 at the forest floor (read at 1440 x 900). */
export const TREEHOUSE_GROUND_DECK = Object.freeze({ top: 38, foot: 27 });

/**
 * Homes at night (js/home-night.js homeNightScope): the treehouse room's inside (treehouseInside) for a room whose
 * floor is `floorY`. A Ground treehouse's (`ground`) stops at the forest floor's top, which stands in front of the
 * room's underside and is the yard's open air (integ1210: else a dark slab with a hard edge under the floor). I883:
 * the store under the deck is inside in both, in a Ground one the hollow in that earth. PURE.
 */
export function treehouseNightInside(floorY = 620, ground = groundHere) {
  const inside = treehouseInside(floorY);
  const store = treehouseStoreNight(ground, floorY + TREEHOUSE_GROUND_FOOT_DY);
  const b = Math.max(...store.filter((_, i) => i % 2));
  if (!ground) return { polys: [...inside.polys, store], area: { ...inside.area, b: Math.max(inside.area.b, b) } };
  // The deck's left end: a hanging treehouse's plank is cut at x 0 over its ledge; a Ground one's yard runs in
  // front of it there, so its dark starts where the deck's rounded end shows (TREEHOUSE_GROUND_DECK).
  const D = TREEHOUSE_GROUND_DECK;
  const foot = floorY + TREEHOUSE_GROUND_FOOT_DY;
  // The deck's outline (a rect from x 0): its left side follows the rounded end, then straight down.
  const deck = (p) => (p.length === 8 && p[0] === 0 && p[6] === 0 ? [D.top, p[1], p[2], p[3], p[4], p[5], D.foot, p[7], D.foot, foot] : p);
  // Nothing of the room's own under the earth's top; the hollow is the store's outline.
  const polys = inside.polys.map((p) => deck(p).map((v, i) => (i % 2 ? Math.min(v, foot) : v)));
  return { polys: [...polys, store], area: { ...inside.area, l: D.foot, b } };
}

/**
 * #1240 (Austin 2026-12-12: "the button draws every room of the treehouse or apartment"): the whole treehouse as one
 * picture (js/home-shot-render.js), world px: the yard's far end to the room's right end, the roof's top (with a
 * little sky over it) down to the yard's foot. The treehouse is one place (room, landing, steps and yard), so the
 * picture is one frame of the live scene. PURE.
 */
export function treehouseShotFrame(ground = groundHere) {
  const Y = treehouseYard(ground);
  const R = TREEHOUSE.roof;
  const y = Math.min(0, Math.floor(R.cy - R.ry)) - 24;
  const x = Math.min(0, Y.left);
  return { x, y, w: TREEHOUSE.width - x, h: Math.max(Y.bottom, TREEHOUSE.height || 0) - y };
}

/** Lane treeq: the yard of the treehouse shown now (or of a Ground one, `ground`): TREEHOUSE.yard or TREEHOUSE_GROUND_YARD. */
export function treehouseYard(ground = groundHere) {
  return ground ? TREEHOUSE_GROUND_YARD : TREEHOUSE.yard;
}

/**
 * PURE: the round room's inside for homes at night (js/home-night.js homeNightScope; Austin 2026-12-09: "I'd
 * like the roofs to also stay light as the outdoors"), world px: the treehouse's log ring, its roof logs and
 * the eave's row past the art's right end are its outside and keep the world's night. `polys`, each a flat
 * [x, y, ...] outline (filled together): the room within the ring (the roof's ellipse, `roof.cx` .. `ry`,
 * moved in along its normal by a log end's half size, the mean of `roof.ends`), the deck from the art's
 * left end (x 0, where the plank is cut) to the middle from its walk line (`floorY`) to its underside (`edge.splitY`),
 * the wall past the art's straight cut from under the eave's logs to the deck's underside, and the room
 * under the deck past the cut down to the ring's foot. `area` the box round it all (the avatar lift, the
 * lamps). `steps` points round the ring.
 */
export function treehouseInside(floorY = 620, steps = 96) {
  const T = TREEHOUSE;
  const R = T.roof;
  // A log end's file is its box and 1 px each side (treehouseRoof's w, h).
  const size = (e) => ({ w: e.box[2] - e.box[0] + 2, h: e.box[3] - e.box[1] + 2 });
  const inset = R.ends.reduce((sum, e) => sum + (size(e).w + size(e).h) / 4, 0) / R.ends.length;
  const cy = R.cy + T.artTop;
  const ring = [];
  for (let i = 0; i < steps; i += 1) {
    const t = (2 * Math.PI * i) / steps;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const nx = c / R.rx;
    const ny = -s / R.ry;
    const n = Math.hypot(nx, ny) || 1;
    ring.push(Math.round((R.cx + R.rx * c - (inset * nx) / n) * 10) / 10, Math.round((cy - R.ry * s - (inset * ny) / n) * 10) / 10);
  }
  const ringTop = Math.round((cy - R.ry + inset) * 10) / 10;
  const ringFoot = Math.round((cy + R.ry - inset) * 10) / 10;
  const under = T.artTop + T.edge.splitY;
  const far = T.artW + T.edge.w;
  const eaveFoot = T.artTop + R.eave.y + Math.max(...R.ends.map((e) => size(e).h)) / 2;
  const rect = (l, t, r, b) => [l, t, r, t, r, b, l, b];
  return {
    polys: [
      ring,
      rect(0, floorY, R.cx, under),
      rect(R.cx, eaveFoot, far, under),
      rect(T.artW, under, far, ringFoot),
    ],
    area: { l: 0, t: ringTop, r: far, b: Math.max(under, ringFoot) },
  };
}

/**
 * The walk lines (screen = world): the deck at the room's floor y, end to end; the landing (the back ledge)
 * out past the round door; the yard's forest floor (lane treeyard) from the forest's edge to the room's trunk; the
 * store under the deck (I883).
 * PURE.
 */
export function treehouseFloorLines(floorY = 620, ground = groundHere) {
  const B = TREEHOUSE.back;
  const doorY = floorY + B.doorDip;
  const L = treehouseLedge(floorY);
  const Y = treehouseYard(ground);
  const ledge = [];
  // Lane treeq: a Ground treehouse has no landing: the yard's floor runs on into the room's, dipping onto the left door porch.
  if (ground) {
    return [
      { id: 'treehouse-door-porch', x1: 0, y1: doorY, x2: B.porchEnd, y2: doorY, pc_perm: -1 },
      { id: 'treehouse-door-ramp', x1: B.porchEnd, y1: doorY, x2: B.rampEnd, y2: floorY, pc_perm: -1 },
      // I883: solid from below too, now that the store is under it.
      { id: 'home-floor', x1: B.rampEnd, y1: floorY, x2: TREEHOUSE.width, y2: floorY, pc_perm: null, pcPerm: null },
      treehouseStoreLine(),
      { id: 'treehouse-yard-ramp', x1: B.groundRampStart, y1: Y.floorY, x2: 0, y2: doorY, pc_perm: -1, item_perm: -1 },
      { id: 'treehouse-yard-floor', x1: Y.left, y1: Y.floorY, x2: B.groundRampStart, y2: Y.floorY, pc_perm: -1, item_perm: -1 },
    ];
  }
  // Round 3/4: the back ledge along the branch boards' top, out past the round door; since lane treeyard
  // the landing at the top of the steps (its ragged end open over the yard: off it you fall to the floor).
  for (let i = 1; i < L.line.length; i += 1) {
    const a = L.line[i - 1];
    const b = L.line[i];
    ledge.push({ id: `treehouse-back-ledge-${i}`, x1: a.x, y1: a.y, x2: b.x, y2: b.y, pc_perm: -1, item_perm: -1 });
  }
  // #1163 (Austin 2026-12-10: "Solid from below"): the deck holds from below too, as a house's attic floor,
  // so a jump from the yard under it stops at its underside: the way in is the landing and its round door.
  // Across the left arched door (0..porchEnd) the walk line dips onto the doorway porch slab (doorY), then
  // ramps smoothly up (porchEnd..rampEnd) onto the main deck at floorY.
  return [
    ...ledge,
    { id: 'treehouse-door-porch', x1: 0, y1: doorY, x2: B.porchEnd, y2: doorY, pc_perm: null, pcPerm: null },
    { id: 'treehouse-door-ramp', x1: B.porchEnd, y1: doorY, x2: B.rampEnd, y2: floorY, pc_perm: null, pcPerm: null },
    { id: 'home-floor', x1: B.rampEnd, y1: floorY, x2: TREEHOUSE.width, y2: floorY, pc_perm: null, pcPerm: null },
    treehouseStoreLine(),
    { id: 'treehouse-yard-floor', x1: Y.left, y1: Y.floorY, x2: Y.right, y2: Y.floorY, pc_perm: -1, item_perm: -1 },
  ];
}

/**
 * The steps down the step tree (lane treeyard): one ladder (game.js climb walls: { id, x, yTop, yBot }) from
 * the landing's walk line where the tree stands to the yard's floor, and the trunk_ladder_1 planks drawn
 * down it (each { x, y: its foot }, top first), as Baqala's streets stack them. PURE.
 */
export function treehouseSteps(floorY = 620) {
  const S = TREEHOUSE.yard.steps;
  const top = treehouseLedgeY(S.x, floorY) ?? floorY;
  const bottom = TREEHOUSE.yard.floorY;
  const planks = [];
  for (let y = top + S.plank.h - 6; y - S.plank.h < bottom - 10; y += S.plank.step) planks.push({ x: S.x, y: Math.round(y) });
  return { wall: { id: 'treehouse-steps', x: S.x, yTop: top, yBot: bottom }, planks, top, bottom };
}

/**
 * #1060: the Back Gate: the signpost's foot { x, y } at the yard's far (left) end, `half` (Cultivate's clearance each
 * side), and its fence { s, w, h, scale, x, y } (the fence's foot). Off the yard's floor as the scene walks it
 * (treehouseFloorLines' treehouse-yard-floor: its left end and height), so whichever yard the room has now (a Ground
 * treehouse's, at another height) has its gate on its own floor; or off `yard` ({ left, floorY, gate? }) when given.
 * PURE.
 */
export function treehouseBackGate(yard = null) {
  const floor = yard ? { x1: yard.left, y1: yard.floorY } : treehouseFloorLines().find((l) => l.id === 'treehouse-yard-floor');
  const G = yard?.gate || TREEHOUSE.yard.gate;
  const x = Math.min(floor.x1, floor.x2 ?? floor.x1) + G.dx;
  const y = floor.y1;
  const F = G.fence;
  return { x, y, half: G.half, fence: { s: F.s, w: F.w, h: F.h, scale: F.scale, x: x + F.dx, y } };
}

/**
 * The yard's walls (barriers as a street's: { id, x, y, h }, solid both ways): the forest's edge at its left
 * and the room's trunk at its right, from the deck's walk line down to the scene's foot (the deck walks over
 * its top). #1163: it ran only from 60 px under the deck to the yard floor, so a triple jump slid up the
 * trunk over its top into the floorless space under the room. I883: that space has the store's floor now, its left
 * end open over the yard, so the trunk's wall starts at the shelf and the store has a wall at its right end. PURE.
 */
export function treehouseYardWalls(floorY = 620, ground = groundHere) {
  const Y = treehouseYard(ground);
  // Lane treeq: a Ground treehouse's yard has the forest's edge only (no trunk under the deck).
  // #1271: the room's right end (walkRight, by its door) for owner and guest alike: homes-feature's
  // keepInsideWalls holds only the owner in their own room. From the art's top down to the floor.
  const right = { id: 'treehouse-right-wall', x: TREEHOUSE.walkRight + 1, y: TREEHOUSE.artTop, h: floorY - TREEHOUSE.artTop, pc_perm: null, item_perm: null };
  const store = treehouseStoreWalls(floorY, Y.bottom, ground);
  if (ground) return [{ id: 'treehouse-yard-left', x: Y.left, y: TREEHOUSE.sky.y0, h: Y.floorY - TREEHOUSE.sky.y0, pc_perm: null, item_perm: null }, right, ...store];
  return [
    { id: 'treehouse-yard-left', x: Y.left, y: TREEHOUSE.sky.y0, h: Y.floorY - TREEHOUSE.sky.y0, pc_perm: null, item_perm: null },
    { id: 'treehouse-yard-trunk', x: Y.right, y: TREEHOUSE_STORE.y, h: Y.bottom - TREEHOUSE_STORE.y, pc_perm: null, item_perm: null },
    right,
    ...store,
  ];
}

/** Lane treeyard: down in the yard (on its floor or below the landing, out past the round wall). PURE: `p` the avatar's { x, y }. */
export function treehouseInYard(p) {
  return treehouseOutside(p) && p.y > treehouseYard().floorY - 200;
}

/**
 * The porch boards' walk line (platform_branch_boards_01_g1), as Tiny Speck ran it: along the middle of the
 * boards' top face (#1060 follow-up: it sat 46 px under the top edge and players walked under the boards).
 * The medians over every placed copy of the boards in the 2012 street files, measured by
 * tools/build-treehouse-porch-line.mjs (--check keeps this current): [fx of its width, px above the deco's
 * foot in the sprite's own TREEHOUSE_BOARDS_NATIVE_H]. js/treehouse-quarter.js's porches and the treehouse's
 * back ledge. PURE data.
 */
export const TREEHOUSE_PORCH_LINE = Object.freeze([[0.06, 108], [0.15, 126], [0.25, 148], [0.35, 165], [0.45, 164], [0.55, 156], [0.65, 123], [0.75, 89], [0.85, 67], [0.94, 67]]);

/** The boards' sprite's own height (its deco manifest's), the unit TREEHOUSE_PORCH_LINE is in. */
export const TREEHOUSE_BOARDS_NATIVE_H = 184.2;

/**
 * Round 4: the back ledge laid out (world px): the boards' deco (bottom-centre x, y, drawn w x h) with its
 * high point (`joinFx`) at the deck's end at `floorY`, and its walk line from the ragged outer end in to
 * x 0 (the deck's own floor from there). PURE.
 */
export function treehouseLedge(floorY = 620) {
  const L = TREEHOUSE.back.ledge;
  const doorY = floorY + TREEHOUSE.back.doorDip;
  const w = Math.round(L.w * L.scale);
  const h = Math.round(L.h * L.scale);
  const k = (L.h / TREEHOUSE_BOARDS_NATIVE_H) * L.scale;
  const up = (fx) => Math.round((TREEHOUSE_PORCH_LINE.find(([f]) => f === fx)?.[1] || 0) * k);
  const x = Math.round(L.joinX - (L.joinFx - 0.5) * w);
  const y = doorY + up(L.joinFx);
  const line = TREEHOUSE_PORCH_LINE.filter(([fx]) => fx <= L.joinFx).map(([fx, u]) => ({ x: Math.round(x + (fx - 0.5) * w), y: y - Math.round(u * k) }));
  if (line[line.length - 1].x !== 0) line.push({ x: 0, y: doorY });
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

/** Round 3: out the back, past the round wall's edge (on the landing, the steps or in the yard). PURE: `p` the avatar's { x, y }. */
export function treehouseOutside(p) {
  return Boolean(p) && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x < TREEHOUSE.back.wallX;
}

/** Where the camera may look on its left (lane treeyard): the yard's edge, from anywhere (one location, as the render). PURE. */
export function treehouseCameraLeft() {
  return TREEHOUSE.yard.left;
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
  /** Lane treehome1206 (three homes): the Home window's and the Map's treehouse card. */
  yourTreehouse: 'Your treehouse',
  shortcutTip: (label) => `Teleport to the porch of ${label}`,
  enterVerb: 'Enter your treehouse',
  enterTip: 'Into your treehouse',
  doorLabel: 'Door',
  leaveVerb: 'Leave',
  leaveTip: (street) => `Back to ${street}`,
  backDoorLabel: 'Back door',
  backVerb: 'Step out back',
  backTip: 'Out onto the landing over your yard',
  /** Lane treeq: a Ground treehouse's round door opens straight onto its yard. */
  backTipGround: 'Out into your yard',
  /** #1060: the Back Gate at the yard's far end (its signpost's one arm); Leave, as the front door. */
  gateLabel: 'Back Gate',
  /** Lane treeyard: the yard's restore projects (homes-feature registerRestore). */
  yardKicker: 'Your treehouse yard',
  yardPlace: 'in your treehouse yard',
  forSale: 'Treehouse',
  forSaleTip: 'Nobody lives here yet',
  emptyLine: 'An empty treehouse. Nobody lives here yet.',
  // Online and for sale (2026-12-06; ours unless cited).
  saleTip: 'This location is for sale!', // inc_houses.js:336
  notTodayLine: "An empty treehouse. Nobody lives here yet, and it isn't for sale right now.",
  checking: 'Checking which treehouses are for sale.',
  buyVerb: 'Buy this treehouse',
  buyTip: (price) => `Purchase location for ${Math.max(0, Math.floor(Number(price) || 0)).toLocaleString('en-US')} currants`, // inc_houses.js:339
  buyAsk: (price) => `Buy this treehouse for ${Math.max(0, Math.floor(Number(price) || 0)).toLocaleString('en-US')} currants?`,
  /** #1749: a further treehouse's own set, given when you go in. */
  furnished: 'A Treehouse Cabinet and a Trophy Case came with this treehouse. They are in Furniture storage.',
  bought: (label, paid) => `${label} is yours!${paid > 0 ? ` You paid ${Math.floor(paid).toLocaleString('en-US')} currants.` : ''}`,
  // A block open to walk round before its homes are sold (`soon`, Austin 2027-01-01). Ours.
  soonTip: 'Coming soon',
  soonLine: 'Coming soon. This treehouse is not for sale yet, but you can climb up and look around.',
  unlisted: "That treehouse isn't for sale.", // since 2026-12-07 every free lot is listed: only an older server or a stale listing says it
  hasOther: "This location is for sale. You already own a treehouse, which you'll need to sell before you can buy a new one.", // inc_houses.js:344, the kind named
  none: "You don't have a treehouse.",
  sellVerb: 'Sell this treehouse',
  sellTip: (paid) => (paid > 0 ? `Sell it back for ${currantsText(sellBack(paid, 'treehouse'))} currants, ${sellBackWords('treehouse')} of the ${currantsText(paid)} you paid.` : 'It was a test one, so giving it up brings nothing back.'),
  sellAsk: (label, paid) => (paid > 0 ? `Sell ${label} back for ${currantsText(sellBack(paid, 'treehouse'))} currants?` : `Give up ${label}?`),
  sold: (label, back) => (back > 0 ? `You sold ${label} for ${Math.floor(back).toLocaleString('en-US')} currants.` : `You gave up ${label}.`),
  owned: (name) => `Owned by ${name}`, // doors.js doorTooltip
  // #1060: the name is on a plank under the porch (js/treehouse-name-plank.js), not the door.
  hideName: 'Hide my name on the porch',
  showName: 'Show my name on the porch',
  nameHidden: 'Your name is off your porch now.',
  nameShown: 'Your name is on a plank under your porch now.',
  // Lane treestyle (ours): picking another of the six.
  styleVerb: 'Change your treehouse',
  styleTip: 'Pick another style of treehouse for this lot. It is free.',
  styleTitle: 'Change your treehouse',
  styleNote: 'Every style is free here. In the original a treehouse kept the style of its lot.',
  styleOwn: "This lot's own",
  styleChanged: (name) => `Your treehouse is a ${name} now.`,
  knockVerb: 'Knock on the door',
  insideVerb: 'Go inside',
  visitTip: (name) => `${name}'s treehouse`,
  granted: 'A treehouse in Doon Way Treehouses is yours, for testing.',
  cleared: 'Your test treehouse is gone. Its furniture is back in your Furniture tab.',
  clearRefused: "Not everything in your treehouse could be packed safely, so it's still yours. Everything is where it was.",
  noTreehouse: "You don't have a treehouse!",
  decorateNote: 'Set out your furniture on the deck.',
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
    case 'treehouse':
    case 'treehouse-ground': return 'grant';
    case 'treehouse-inside':
    case 'treehouse-ground-inside': return 'inside';
    case 'treehouse-furnished': return 'furnished';
    case 'treehouse-quarter':
    case 'treehouse-sale': return 'quarter';
    case 'treehouse-clear': return 'clear';
    default: return null;
  }
}

/** The slice's version (bump with a migration in normalizeTreehouseSlice when its shape changes). v2: a lot of the quarter. */
export const TREEHOUSE_SLICE_VERSION = 2;

/** A held treehouse ({ street, lot, style, treeStyle? }: a lot of the quarter), or null. PURE. */
export function normalizeTreehouseHeld(row) {
  if (!row || typeof row !== 'object') return null;
  const block = typeof row.street === 'string' ? treehouseBlockOf(row.street) : null;
  const lot = Math.round(Number(row.lot));
  const spot = block?.lots.find((l) => l.lot === lot);
  if (!spot) return null;
  // The lot's own style (each lot stands as one treehouse); round 2's one street is the 1100 block.
  // `paid` (what it cost: selling back brings 80%), `day` (the Groddle day it was bought: the solo listing keeps
  // it listed as sold that day) and `showName` false (your name hidden on its door; solo, the site keeps it online).
  const paid = Math.floor(Number(row.paid));
  const day = Math.floor(Number(row.day));
  // Lane treestyle: `treeStyle` the style its owner picked (none: the lot's own), and `style` the one it draws.
  // Lane treeq: a pick of the lot's own kind (a ground lot's from the Ground three, a hanging lot's from the six).
  const picked = isTreehousePick(row.treeStyle, spot.style) && row.treeStyle !== spot.style ? row.treeStyle : '';
  return {
    street: block.tsid,
    lot,
    style: picked || spot.style,
    ...(picked ? { treeStyle: picked } : {}),
    ...(Number.isFinite(paid) && paid > 0 ? { paid: Math.min(paid, 50000) } : {}),
    ...(Number.isFinite(day) && day > 0 ? { day } : {}),
    ...(row.showName === false ? { showName: false } : {}),
    // R99: which of your treehouses' rooms is up it (js/homes.js); left out for the first.
    ...(cleanRoomNo(row.room) ? { room: cleanRoomNo(row.room) } : {}),
    ...(row.qa === true ? { qa: true } : {}),
  };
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
