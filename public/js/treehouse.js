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

import { HOME_TREEHOUSE_TSID } from './homes.js?v=696c5dfa';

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

/** The picks' names (ours, from the art: what each one's roof or door has). */
export const TREEHOUSE_STYLE_NAMES = Object.freeze({
  gf01: 'Twig Nest',
  gf02: 'Plank Roof',
  gf03: 'Thatch',
  gf04: 'Mossy Nest',
  gf05: 'Chimney',
  gf06: 'Beehive',
});

/** A style an owner may pick? PURE. */
export const isTreehousePick = (style) => TREEHOUSE_PICKS.includes(style);

/** Glitch's price (inc_data_pols_prod.js "cost": "4000"): kept as a fact, read by nothing yet. */
export const GLITCH_TREEHOUSE_COST = 4000;

/**
 * The price (Austin 2026-12-06: "A price around 2,000 currants"; ours, Glitch's was 4,000), written into every
 * block's street JSON as `quarter.price`, the one place the game, the realtime server and the site read it.
 * Selling it back pays 80% of what was paid (js/quarter.js sellBack: pols_sellHouse 126-158).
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

/** The six hanging treehouses, LHang and RHang alternating; each block starts two further along, so blocks differ. */
const STYLE_CYCLE = Object.freeze(['gf01', 'gf04', 'gf02', 'gf05', 'gf03', 'gf06']);

/**
 * The treehouse quarter (ours; js/treehouse-quarter.js lays it out): Doon Way Treehouses, streets of
 * hanging treehouses up in the pines, entered by a signpost on Doon Way (GLIF37ASJFE1AVQ, Groddle Forest),
 * the street whose quarter Realty listed 65 of the forest's 613 treehouses for sale from on 2011-10-01.
 * Blocks as the Quarters have them (groups/quarter.js: a grid of block streets, "<x><y>00 block"): `cols` x
 * `rows` blocks, each seven lots of the six hanging styles, numbered "<x><y>##". Austin 2026-12-06: "Let's add
 * Doon Way Treehouses with 7 lots": one block, the 1100, its lots 1105 .. 1165; with a few listed a day they
 * sell out, and that scarcity is the point. Another block is `rows` one more and
 * node tools/build-treehouse-quarter.mjs (then tools/build-realtime-quarters.mjs). `parentSignX`
 * where Doon Way's signpost to it stands (the open run right of its clearing); `signX` each block's own
 * signpost back, at its left end. Never on the map (the Groddle Gazette tells the way in words).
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
  price: TREEHOUSE_PRICE,
  pol: TREEHOUSE_POL,
  cols: 1,
  rows: 1,
});

/** A block's tsid: GTRDW<x><y>00BLOCK1 (15 letters, as the Quarters' GQRMM1100BLOCK1). */
export const treehouseBlockTsid = (x, y) => `GTR${QUARTER_BASE.id}${x}${y}00BLOCK1`;

function treehouseBlocks(q) {
  const out = [];
  for (let x = 1; x <= q.cols; x += 1) {
    for (let y = 1; y <= q.rows; y += 1) {
      const i = out.length;
      out.push(Object.freeze({
        tsid: treehouseBlockTsid(x, y),
        quarter: q.id,
        x,
        y,
        index: i,
        label: `${q.label}, ${x}${y}00 block`,
        lots: Object.freeze(LOT_SLOTS.map((s, j) => Object.freeze({ lot: x * 1000 + y * 100 + s.n, x: s.x, style: STYLE_CYCLE[(j + 2 * i) % STYLE_CYCLE.length] }))),
      }));
    }
  }
  return Object.freeze(out);
}

export const TREEHOUSE_QUARTER = Object.freeze({ ...QUARTER_BASE, blocks: treehouseBlocks(QUARTER_BASE) });

/** Every treehouse block, in grid order (column by column), and every lot of every block. */
export const TREEHOUSE_BLOCKS = TREEHOUSE_QUARTER.blocks;
export const TREEHOUSE_LOTS = Object.freeze(TREEHOUSE_BLOCKS.flatMap((b) => b.lots.map((l) => Object.freeze({ street: b.tsid, ...l }))));

/** The QA test treehouse (?qa=treehouse): the 1100 block's third lot, a gf02. */
export const TREEHOUSE_SPOT = Object.freeze({ street: TREEHOUSE_BLOCKS[0].tsid, lot: 1125, style: 'gf02' });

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

/** A treehouse block street? PURE. */
export const isTreehouseBlock = (tsid) => Boolean(treehouseBlockOf(tsid));

/** A lot of a block ({ lot, x, style }), or null. PURE. */
export function treehouseLot(tsid, lot) {
  return treehouseBlockOf(tsid)?.lots.find((l) => l.lot === Number(lot)) || null;
}

/** "1125 Doon Way Treehouses" (generate_pol_label's "<x><y>## <Name>"). PURE. */
export const treehouseLotName = (lot) => `${lot} ${TREEHOUSE_QUARTER.label}`;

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
  // One block (the 1100) needs no block named.
  const block = TREEHOUSE_BLOCKS.length > 1 ? `, ${nth(b.index + 1)} block` : '';
  return `${TREEHOUSE_QUARTER.label}${block}, the ${ORDINALS[j]} tree from the signpost`;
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
   * behind the art from `lowStart` (its underside curves in there). Lane treetop1206: the wall's strip starts
   * at `topY` (the roof's eave line, roof.eave.y), so the cut log end is not drawn out flat above it.
   */
  edge: Object.freeze({ w: 900, splitY: 532, lowX: 1145, lowStart: 1240, topY: 149 }),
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
  /** Behind the room (guessed pieces, as the render): the sky and the trunk under the room (the pines: back.air). */
  sky: Object.freeze({ top: 0xb9dbe8, x0: -900, x1: 2400, y0: -400, y1: 1300 }),
  trunk: Object.freeze({ sprite: 'treehouse_trunk_base', x: 800, y: 1300, w: 814, h: 658 }),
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
  const w = Math.round(L.w * L.scale);
  const h = Math.round(L.h * L.scale);
  const k = (L.h / TREEHOUSE_BOARDS_NATIVE_H) * L.scale;
  const up = (fx) => Math.round((TREEHOUSE_PORCH_LINE.find(([f]) => f === fx)?.[1] || 0) * k);
  const x = Math.round(L.joinX - (L.joinFx - 0.5) * w);
  const y = floorY + up(L.joinFx);
  const line = TREEHOUSE_PORCH_LINE.filter(([fx]) => fx <= L.joinFx).map(([fx, u]) => ({ x: Math.round(x + (fx - 0.5) * w), y: y - Math.round(u * k) }));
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
  backTip: 'Out onto the ledge behind your treehouse',
  forSale: 'Treehouse',
  forSaleTip: 'Nobody lives here yet',
  emptyLine: 'An empty treehouse. Nobody lives here yet.',
  // Online and for sale (2026-12-06; ours unless cited).
  saleTip: 'This location is for sale!', // inc_houses.js:336
  notTodayLine: "An empty treehouse. Nobody lives here yet, and it isn't for sale today.",
  checking: "Checking today's listings.",
  buyVerb: 'Buy this treehouse',
  buyTip: (price) => `Purchase location for ${Math.max(0, Math.floor(Number(price) || 0)).toLocaleString('en-US')} currants`, // inc_houses.js:339
  buyAsk: (price) => `Buy this treehouse for ${Math.max(0, Math.floor(Number(price) || 0)).toLocaleString('en-US')} currants?`,
  bought: (label, paid) => `${label} is yours!${paid > 0 ? ` You paid ${Math.floor(paid).toLocaleString('en-US')} currants.` : ''}`,
  unlisted: "That treehouse isn't for sale today.",
  hasOther: "This location is for sale. You already own a treehouse, which you'll need to sell before you can buy a new one.", // inc_houses.js:344, the kind named
  none: "You don't have a treehouse.",
  sellVerb: 'Sell this treehouse',
  sellTip: (paid) => (paid > 0 ? `Sell it back for ${Math.floor((paid * 4) / 5).toLocaleString('en-US')} currants, 80% of the ${Math.floor(paid).toLocaleString('en-US')} you paid.` : 'It was a test one, so giving it up brings nothing back.'),
  sellAsk: (label, paid) => (paid > 0 ? `Sell ${label} back for ${Math.floor((paid * 4) / 5).toLocaleString('en-US')} currants?` : `Give up ${label}?`),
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
  const picked = isTreehousePick(row.treeStyle) && row.treeStyle !== spot.style ? row.treeStyle : '';
  return {
    street: block.tsid,
    lot,
    style: picked || spot.style,
    ...(picked ? { treeStyle: picked } : {}),
    ...(Number.isFinite(paid) && paid > 0 ? { paid: Math.min(paid, 50000) } : {}),
    ...(Number.isFinite(day) && day > 0 ? { day } : {}),
    ...(row.showName === false ? { showName: false } : {}),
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
