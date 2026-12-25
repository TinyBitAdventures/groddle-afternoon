/**
 * The Apt Tree, rebuilt (report #1203, Austin 2026-12-11): Apt Tree Lobby behind Abbasid Walkway's
 * door and the three Apt Tree streets beyond it, an abandoned apartment tower kept in the Vortex of
 * Random (hub 143) with a living tree growing up through every floor. None of the four has location
 * XML in tinyspeck/glitch-locations, so, like Snowed In (js/rebuilt-rooms.js, register G157), the
 * geometry is new and every deco is Tiny Speck's CC0 street art already in assets/decos/groddle.
 * Pure data and street builders (no Pixi, no DOM); tools/build-rebuilt-rooms.mjs writes the street
 * JSON, the index rows and Abbasid Walkway's door into the Lobby, and
 * features/rebuilt-rooms-feature.js keeps the four empty rooms indoors.
 *
 * How many and how they connect
 * - GSJS names four and only four (inc_data_maps_prod.js 17860-17863, hub 143): Apt Tree Basement
 *   (LA9QE7H9V4F345H), Apt Tree Floor 1 (LA9QFNQAV4F3HM0), Apt Tree Floor 2 (LA9QGB6CV4F3454) and
 *   Apt Tree Lobby (LA9QH59DV4F3MGT); Children of Ur's street data marks all four map_hidden. No
 *   GSJS code names them.
 * - The way in: Abbasid Walkway's door_1353965313742 (GA9R3FG405F3B9P.xml 1736-1752), an unlocked
 *   door_asset_gray, connect 122,-110 in the Lobby, whose swf list is bldg_int_apt, groddle1,
 *   subway1, abbasid1 and zutto1. Abbasid Walkway's geometry `sources` (:1941-1945) list the
 *   Lobby, so the Lobby linked back.
 * - Footage: Lily Linguistic's Vortex of Random walk-through, YouTube 2h7_pXF2iAU (2012-12-03,
 *   reference only), 326-497 s. Every move between the four is by the tree: two trunks with rungs
 *   run up through every floor, and climbing a trunk off its top or bottom loads the floor above or
 *   below, landing at the same trunk ("Entering Apt Tree Floor 1" cards, no lift panel; the lift
 *   was set dressing). Seen: Lobby left trunk up to Floor 1 (333-338 s); Floor 1 left trunk up to
 *   Floor 2 (384-386); Floor 2 right trunk down to Floor 1 (405-407); Floor 1 right trunk down to
 *   the Lobby (412-415); Lobby right trunk down to the Basement (420-422, landing at the Basement's
 *   right trunk); Basement left trunk up to the Lobby (436-445); the Lobby's lift door out to
 *   Abbasid Walkway (488-496). The other legs (each trunk the other way) follow from the same
 *   trunk running through every floor: inferred, not seen.
 * - Pictures: the four full-street stills in GoodnightGroddleArchive's FullStreetTemplates/Vortex of
 *   Random (research/goodnight-groddle-archive, community screenshots, reference only): the Lobby
 *   1500 x 642, the other three 3110 x 642 (the 2012 tower basements' size, Snowed In's), so each
 *   reads at one world px per picture px. They set every x below.
 *
 * Travel by the trunks: a climber gets no interactions (ladder-top-signposts.js), so Glitch's trunk
 * exits were collision teleporters whose boxes were never archived. Here each trunk carries two of
 * the game's existing stand-ins: a signpost at the ladder's top, just above the street (climbing
 * to the top takes it, js/ladder-top-signposts.js), and a buried signpost under the floor (the
 * ladder runs on through the floor; climbing off its bottom drops you into it, street-model.js
 * isBuriedSignpost). Both are drawn out of view. You land on the floor beside the same trunk.
 *
 * Art (the Lobby's swf list: bldg_int_apt, groddle1, subway1, abbasid1; plus firebog's ladder):
 * apartment_lobby (the lobby's whole hall, the picture's own shell), door_asset_elevator_door,
 * apartment_hall_elevator, apartment_hall_wall_piece_2, column_1, window_2, wall_crack_1,
 * crack_building_4, door_asset_abandoned_apt_1, nailed_board_single, crate_1, crate_2, barrel_1,
 * hanging_clothes_line and hanging_clothes_*, tree_stack_trunk, tree_stack_base, trunk_ladder_1/2,
 * tree_stack_branch_1, tree_stack_leafy_1, bling_mushroom_oyster_1, bling_mushroom_tree_2,
 * roots_ug_*, groddle_fern_1, mushroom_amanita_1, mushroom_funnel_1, patch_mossy_*,
 * abandoned_apt_rubble_05, rubble_01b_g1, subway_platform_1, walking_plank_long_1,
 * beam_wood_diagonal_1, groddle_arrow_2, firebog_ladder.
 *
 * Kept plain where nothing shows them (APT_TREE_GUESSES lists each): the dark far ends of the three
 * long floors, the walls past the pictures' lit middle, and the Basement's Qurazy quoin (the
 * footage's "OMG! There's a Qurazy quoin on this street", its spot lost).
 */

export const APT_TREE_HUB = Object.freeze({ hubId: '143', hubName: 'Vortex of Random' });
export const ABBASID_WALKWAY_TSID = 'GA9R3FG405F3B9P';
export const ABBASID_WALKWAY_SOURCE_TSID = 'LA9R3FG405F3B9P';
export const ABBASID_WALKWAY_DOOR = 'door_1353965313742';
/** Abbasid Walkway's door connect x/y: world, in the Lobby. */
export const APT_TREE_LOBBY_ARRIVE = Object.freeze({ x: 122, y: -110 });

export const APT_TREE_LOBBY_TSID = 'GA9QH59DV4F3MGT';
export const APT_TREE_FLOOR_1_TSID = 'GA9QFNQAV4F3HM0';
export const APT_TREE_FLOOR_2_TSID = 'GA9QGB6CV4F3454';
export const APT_TREE_BASEMENT_TSID = 'GA9QE7H9V4F345H';

export const APT_TREE_LIFT_DOOR = 'door_apt_tree_lift';
export const APT_TREE_FOOTAGE = 'YouTube 2h7_pXF2iAU (Lily Linguistic, Vortex of Random, 2012-12-03; reference only)';
export const APT_TREE_PICTURES = 'GoodnightGroddleArchive FullStreetTemplates/Vortex of Random/Apt Tree *.png (reference only)';

const LOBBY_BOUNDS = Object.freeze({ l: -750, r: 750, t: -642, b: 0 });
const FLOOR_BOUNDS = Object.freeze({ l: -1555, r: 1555, t: -642, b: 0 });
/** The walk lines: the Lobby's is Abbasid Walkway's door connect y; the floors' Snowed In's (same plan). */
const LOBBY_FLOOR_Y = -110;
const FLOOR_Y = -115;
const WALL_BASE = -176;
const WALL_TOP = -500;
/** A trunk's ladder runs on this far under the floor (into its buried post) or up to just under the street's top. */
const LADDER_UNDER_Y = -20;
const LADDER_TOP_Y = -612;
/** The trunk posts: just above the street (ladder-top) and under it, its board out of view (buried). */
const POST_TOP_Y = -642;
const POST_BURIED_Y = 240;
/** You land on the floor this far beside the trunk you climbed: past its hole's rim (floorHole). */
const LAND_DX = 136;

/**
 * The four streets, each with its two trunks' x (the pictures': Lobby px 402 and 1179 of 1500,
 * the floors' about 1183 and 1922 of 3110) and the way each trunk leads up and down.
 */
const STREETS = Object.freeze({
  lobby: Object.freeze({ tsid: APT_TREE_LOBBY_TSID, label: 'Apt Tree Lobby', bounds: LOBBY_BOUNDS, floorY: LOBBY_FLOOR_Y, trunks: [-348, 429], up: 'floor1', down: 'basement' }),
  floor1: Object.freeze({ tsid: APT_TREE_FLOOR_1_TSID, label: 'Apt Tree Floor 1', bounds: FLOOR_BOUNDS, floorY: FLOOR_Y, trunks: [-372, 367], up: 'floor2', down: 'lobby' }),
  floor2: Object.freeze({ tsid: APT_TREE_FLOOR_2_TSID, label: 'Apt Tree Floor 2', bounds: FLOOR_BOUNDS, floorY: FLOOR_Y, trunks: [-367, 378], up: null, down: 'floor1' }),
  basement: Object.freeze({ tsid: APT_TREE_BASEMENT_TSID, label: 'Apt Tree Basement', bounds: FLOOR_BOUNDS, floorY: FLOOR_Y, trunks: [-378, 367], up: 'lobby', down: null }),
});
export const APT_TREE_STREETS = STREETS;
export const APT_TREE_TSIDS = Object.freeze(Object.values(STREETS).map((s) => s.tsid));

/** What the footage and pictures do not show, and so is ours (listed in each street's `why.guessed`). */
export const APT_TREE_GUESSES = Object.freeze({
  lobby: [
    'The broken holes the two trunks go down through: Floor 2\'s picture shows one round each of its ladders; this picture hides the trunks\' feet behind the heaps of boards (#1832).',
    'The trunks up to Floor 1 and down to the Basement that the footage does not show taken (left trunk down, right trunk up): inferred from each trunk running through every floor.',
    'Landing on the floor beside the trunk; in the footage a climb down lands at the trunk\'s top, still climbing.',
    'The broken boards along the top edge and the two heaps in front are Tiny Speck\'s planks laid to the picture\'s shapes (no CC0 heap of broken boards).',
  ],
  floor1: [
    'The broken holes the two trunks go down through, as Floor 2\'s picture shows round its ladders (#1832; this picture hides the trunks\' feet behind the boards).',
    'Both trunks up and down: seen left up (to Floor 2) and right down (to the Lobby); the other two inferred.',
    'The dark ends past the picture\'s lit middle (x < -1390 and > 1380) are plain dark wall.',
    'The floor is the subway\'s grey slab (subway_platform_1), the nearest CC0 piece to the picture\'s cracked concrete.',
  ],
  floor2: [
    'Both trunks down to Floor 1 (seen: the right one) and none up: no floor above Floor 2 is named anywhere.',
    'The deck is Tiny Speck\'s long plank over braces, laid to the picture\'s deck; the glowing doors in the footage are players\' Hyperspacetime Portal Doors (items), not placed.',
    'The dark ends past the picture are plain dark wall.',
  ],
  basement: [
    'Both trunks up to the Lobby (seen: the left one) and none down.',
    'The trunks\' rungs are drawn only where the picture shows them (near the top) and bracket fungus below, but the whole trunk climbs (Lily jumps up the shelves).',
    'The Qurazy quoin the footage names (its spot was never archived) is not placed.',
  ],
});

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const deco = (sprite, x, y, w, h, z, extra = {}) => ({ sprite, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), z, r: 0, ...extra });
const countDecos = (layers) => layers.reduce((n, l) => n + (l.decos?.length || 0), 0);
/** World to a non-middleground layer's own space (the layer is the street's size). */
const toLayer = (bounds) => (d) => ({ ...d, x: d.x - bounds.l, y: d.y - bounds.t });
/** Lobby picture px (1500 wide, 642 high) to world; floor picture px (3110) to world. */
const lobbyX = (px) => Math.round(px - 750);
const floorX = (px) => Math.round(px - 1555);
const picY = (py) => Math.round(py - 642);

/** A deterministic 0..1 from an integer (the builder's --check must be stable). */
const rnd = (n) => {
  let h = (n * 2654435761) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177) >>> 0;
  return (h % 10000) / 10000;
};

const L = (tsid) => `L${tsid.slice(1)}`;
const sameTsid = (a, b) => String(a || '').length > 1 && String(a || '').slice(1) === String(b || '').slice(1);

export const isAptTreeTsid = (tsid) => APT_TREE_TSIDS.some((t) => sameTsid(t, tsid));

/** Where you land beside a trunk (world, on the floor): right of it from below, left of it from above. */
export function aptTreeLanding(key, side, { from = 'below' } = {}) {
  const s = STREETS[key];
  const x = s.trunks[side === 'left' ? 0 : 1];
  return { x: x + (from === 'below' ? LAND_DX : -LAND_DX), y: s.floorY };
}

/** Screen space (the street JSON's arrive). */
const screen = (bounds, xy) => ({ x: Math.round(xy.x - bounds.l), y: Math.round(xy.y - bounds.t) });

function trunkLadder(key, side) {
  const s = STREETS[key];
  const x = s.trunks[side === 'left' ? 0 : 1];
  const bottom = s.down ? LADDER_UNDER_Y : s.floorY;
  // Floor 2's trunks hold no rungs: its ladders climb to the deck (the picture), and nothing is above it.
  const top = s.up ? LADDER_TOP_Y : key === 'floor2' ? FLOOR2_DECK_Y : LADDER_TOP_Y;
  return { id: `ladder_apt_tree_${side}`, x, y: bottom, w: 60, h: bottom - top };
}

/** The trunk's posts: up (ladder top) and down (buried), each to the same trunk on the next floor. */
function trunkPosts(key) {
  const s = STREETS[key];
  const out = [];
  for (const [i, side] of ['left', 'right'].entries()) {
    const x = s.trunks[i];
    for (const dir of ['up', 'down']) {
      const to = s[dir];
      if (!to) continue;
      const t = STREETS[to];
      const land = aptTreeLanding(to, side, { from: dir === 'up' ? 'below' : 'above' });
      out.push({
        id: `signpost_apt_tree_${side}_${dir}`,
        x,
        y: dir === 'up' ? POST_TOP_Y : POST_BURIED_Y,
        w: 100,
        h: 200,
        connects: [{ tsid: L(t.tsid), label: t.label, hub_id: APT_TREE_HUB.hubId, arrive: screen(t.bounds, land) }],
      });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* The tree                                                            */
/* ------------------------------------------------------------------ */

/** A trunk from the street's top to its foot, with rungs up it (from `rungsFrom` y up). */
function trunkDecos(x, foot, { z = 60, rungsFrom = foot - 40, rungsTo = -660, base = true, seed = 0 } = {}) {
  const out = [];
  out.push(deco('tree_stack_trunk', x, foot, 84, foot + 660, z, { id: `trunk_${seed}` }));
  if (base) out.push(deco('tree_stack_base', x, foot + 6, 150, 190, z + 1));
  let k = 0;
  for (let y = rungsFrom; y - 110 >= rungsTo - 1; y -= 118) {
    out.push(deco(k % 2 ? 'trunk_ladder_2' : 'trunk_ladder_1', x + (k % 2 ? 4 : -4), y, 118, 136, z + 2, k % 3 === 2 ? { flip: true } : {}));
    k += 1;
  }
  return out;
}

/**
 * #1832: the broken hole a trunk (or Floor 2's ladder) goes down through to the floor below. Floor 2's picture has
 * one round each ladder: a pit with pale broken stone about its rim, the ladder's foot down inside it. The rebuilt one stood on
 * whole floor, so nothing said they went on down. `z` behind the trunk, `zFront` over its foot. Floor 1's and the
 * Lobby's have the same (their pictures hide the trunks' feet behind the heaps of boards).
 */
function floorHole(x, floorY, z, zFront) {
  return [
    deco('cave_gr_hole_1', x, floorY + 44, 236, 84, z, { id: `floor_hole_${x}` }),
    // The soft shadow over it: the pit is a cave's, blue inside; here it is only dark.
    deco('groddle_shadow_spot_1', x, floorY + 56, 250, 104, z + 1),
    deco('groddle_shadow_spot_1', x, floorY + 50, 210, 84, z + 1),
    // Broken slabs round the rim, over the ladder's foot in front.
    deco('abandoned_apt_rubble_07', x - 112, floorY + 14, 66, 46, zFront),
    deco('abandoned_apt_rubble_05', x + 112, floorY + 16, 66, 46, zFront, { flip: true }),
    deco('abandoned_apt_rubble_01', x - 74, floorY + 60, 120, 58, zFront + 1),
    deco('abandoned_apt_rubble_04', x + 70, floorY + 62, 124, 44, zFront + 1),
    deco('abandoned_apt_rubble_09', x - 6, floorY + 62, 58, 32, zFront + 2),
    deco('abandoned_apt_rubble_10', x + 28, floorY + 66, 40, 22, zFront + 2, { flip: true }),
  ];
}
/** How far below the walk line a trunk or ladder shows inside its hole. */
const HOLE_DEPTH = 34;

/** The pictures' dark ends: Tiny Speck's soft shadow, large, over each end of the street. */
function endShade(bounds, z) {
  const out = [];
  for (const [x, flip] of [[bounds.l + 40, false], [bounds.r - 40, true]]) {
    out.push(deco('groddle_shadow_spot_1', x, 140, 620, 980, z, flip ? { flip: true } : {}));
    out.push(deco('groddle_shadow_spot_1', x + (flip ? 60 : -60), 80, 420, 860, z + 1));
  }
  return out;
}

/** Broken boards in a heap (the pictures' front debris), centred on x, base y. */
function boardHeap(x, y, width, seed, z) {
  const out = [];
  const n = Math.max(5, Math.round(width / 34));
  for (let i = 0; i < n; i += 1) {
    const t = (i + 0.5) / n;
    const u = rnd(seed + i * 7);
    const v = rnd(seed + i * 13 + 1);
    const long = u < 0.35;
    out.push(deco(long ? 'walking_plank_straight' : 'nailed_board_single', x - width / 2 + t * width + (v - 0.5) * 30, y - v * 26, long ? 170 : 120, long ? 26 : 24, z + i, { r: Math.round((u - 0.5) * 120) }));
  }
  return out;
}

/** Planks hanging broken along the top edge (the pictures' broken ceiling). */
function ceilingBoards(x0, x1, seed, z) {
  const out = [];
  for (let x = x0, i = 0; x < x1; x += 150 + rnd(seed + i) * 70, i += 1) {
    out.push(deco('nailed_board_single', x, -596 + rnd(seed + i * 5) * 26, 190, 48, z + i, { r: Math.round((rnd(seed + i * 3) - 0.5) * 30) }));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Apt Tree Lobby                                                      */
/* ------------------------------------------------------------------ */

/** The Lobby's lift door: the picture's grey arched double door (px 680-810, bottom 509). */
export const APT_TREE_LOBBY_LIFT = Object.freeze({ x: 48, y: -126, w: 134, h: 186 });

function lobbyDecos() {
  const [tl, tr] = STREETS.lobby.trunks;
  const out = [];
  // The hall itself: apartment_lobby, placed as the tower lobbies place it (its lift at x 48).
  out.push(deco('apartment_lobby', 32, 0, 1563, 643, 1, { id: 'lobby_hall' }));
  // Torn plaster: the hole with the pipes left of the lift, and the dark tear right of it.
  out.push(deco('wall_crack_1', lobbyX(500), picY(442), 128, 86, 20, { id: 'torn_pipes' }));
  out.push(deco('crack_building_4', lobbyX(1013), picY(324), 70, 104, 21));
  // Roots hanging from the broken ceiling (px 200-250, 1185-1240).
  out.push(deco('roots_ug_3', lobbyX(240), picY(230), 70, 230, 22, { flip: true }));
  out.push(deco('roots_ug_1', lobbyX(1300), picY(190), 52, 190, 23));
  // The trunks, with a branch each side of the left one (px 230-330 and 430-520, y 200-240).
  out.push(...floorHole(tl, LOBBY_FLOOR_Y, 38, 46), ...trunkDecos(tl, LOBBY_FLOOR_Y + HOLE_DEPTH, { z: 40, seed: 1, base: false }));
  out.push(deco('tree_stack_branch_1', tl - 72, picY(245), 120, 70, 44, { flip: true }));
  out.push(deco('tree_stack_branch_1', tl + 78, picY(230), 104, 60, 44));
  out.push(...floorHole(tr, LOBBY_FLOOR_Y, 48, 56), ...trunkDecos(tr, LOBBY_FLOOR_Y + HOLE_DEPTH, { z: 50, seed: 2, base: false }));
  // Crates: two stacked left of the lift, three right of it (px 520-625, 895-1058).
  out.push(deco('crate_1', lobbyX(612), picY(490), 112, 92, 70, { id: 'crate_left' }));
  out.push(deco('crate_2', lobbyX(620), picY(408), 104, 86, 71));
  out.push(deco('crate_2', lobbyX(1016), picY(495), 114, 84, 72, { id: 'crate_right' }));
  out.push(deco('crate_1', lobbyX(1010), picY(414), 100, 80, 73));
  out.push(deco('crate_1', lobbyX(1100), picY(482), 64, 68, 74));
  // Ferns at the wall foot (px 95-230, 520-660).
  out.push(deco('groddle_fern_1', lobbyX(170), picY(500), 140, 64, 80));
  out.push(deco('groddle_fern_1', lobbyX(590), picY(510), 96, 50, 81, { flip: true }));
  out.push(deco('groddle_fern_1', lobbyX(670), picY(512), 90, 48, 82));
  out.push(...ceilingBoards(-700, 720, 30, 90));
  // A board leaning on the lift beside the crates (px 625-668), and the dark ends.
  out.push(deco('window_cover_1', lobbyX(646), picY(412), 46, 76, 75));
  out.push(...endShade(LOBBY_BOUNDS, 120));
  return out;
}

function lobbyFrontDecos() {
  // The two heaps of broken boards in front (px 180-690 and 850-1350, the bottom edge).
  return [...boardHeap(lobbyX(440), -12, 470, 200, 300), ...boardHeap(lobbyX(1100), -10, 470, 300, 330)].map(toLayer(LOBBY_BOUNDS));
}

/* ------------------------------------------------------------------ */
/* The three long floors                                               */
/* ------------------------------------------------------------------ */

/** Their shared plan (the three pictures are one template): pilasters, front columns, the lift. */
const BACK_PILASTERS = Object.freeze([floorX(555), floorX(1063), floorX(2385)]);
const FRONT_COLUMNS = Object.freeze([floorX(630), floorX(2496)]);
const FLOOR2_DECK_Y = -420;
const FLOOR2_DECK = Object.freeze({ x1: -600, x2: 600 });

function hallDecos(key, { arrow }) {
  const out = [];
  let z = 2;
  // Floor: the grey slab and its dark edge, wall to front.
  for (const x of [-1170, -390, 390, 1170]) out.push(deco('subway_platform_1', x, 8, 800, 206, z++));
  // The back wall: plaster panels across, darker at the foot.
  for (let x = -1480, i = 0; x <= 1480; x += 210, i += 1) out.push(deco('apartment_hall_wall_piece_2', x, WALL_BASE, 214, WALL_BASE - WALL_TOP + 10, 10 + (i % 2), i % 2 ? { flip: true } : {}));
  for (const x of [-1100, 0, 1100]) out.push(deco('apartment_filler', x, WALL_BASE + 4, 1240, 52, 14));
  for (const x of [-1100, 0, 1100]) out.push(deco('apartment_filler', x, WALL_TOP + 4, 1240, 60, 15));
  // The far ends: the end walls, dark (the pictures fade to black there).
  out.push(deco('apartment_hall_wall_side', -1470, -60, 180, 600, 16));
  out.push(deco('apartment_hall_wall_side', 1474, -60, 180, 600, 16, { flip: true }));
  // Pilasters against the wall, two columns standing nearer.
  for (const x of BACK_PILASTERS) out.push(deco('column_1', x, WALL_BASE + 2, 44, WALL_BASE - WALL_TOP + 4, 30));
  for (const x of FRONT_COLUMNS) out.push(deco('column_1', x, -54, 62, 600, 31));
  // The lift in the middle, its door boarded, an up arrow painted over it.
  out.push(deco('apartment_hall_elevator', 6, -146, 286, 350, 34, { id: 'lift_tower' }));
  out.push(deco('door_asset_elevator_door', 0, -156, 112, 154, 35, { id: 'lift_door' }));
  out.push(deco('nailed_board_single', 0, -226, 150, 26, 36, { r: 22 }));
  if (key !== 'floor1') out.push(deco('nailed_board_single', 4, -196, 150, 26, 37, { r: -18 }));
  if (arrow) out.push(deco('groddle_arrow_2', 0, -330, 64, 38, 38, { r: -90, id: 'lift_arrow' }));
  out.push(...endShade(FLOOR_BOUNDS, 250));
  return out;
}

function boardedDoor(x, z) {
  return [
    deco('door_asset_abandoned_apt_1', x, WALL_BASE + 2, 122, 176, z),
    deco('nailed_board_single', x, -268, 220, 30, z + 1, { r: 24 }),
    deco('nailed_board_single', x, -262, 220, 30, z + 2, { r: -24 }),
  ];
}

function floor1Decos() {
  const [tl, tr] = STREETS.floor1.trunks;
  return [
    ...hallDecos('floor1', { arrow: true }),
    deco('window_2', floorX(356), picY(372), 144, 162, 40, { id: 'window' }),
    deco('wall_crack_1', floorX(560), picY(410), 140, 70, 41),
    deco('wall_crack_1', floorX(2085), picY(405), 220, 84, 41, { flip: true }),
    ...boardedDoor(floorX(844), 42),
    ...boardedDoor(floorX(2645), 45),
    ...floorHole(tl, FLOOR_Y, 58, 101),
    ...trunkDecos(tl, FLOOR_Y + HOLE_DEPTH, { z: 60, seed: 3, base: false }),
    deco('tree_stack_leafy_1', tl + 102, picY(178), 150, 52, 66),
    deco('tree_stack_branch_1', tl - 78, picY(272), 120, 66, 66, { flip: true }),
    deco('tree_stack_branch_1', tl + 74, picY(318), 110, 60, 66),
    ...floorHole(tr, FLOOR_Y, 68, 101),
    ...trunkDecos(tr, FLOOR_Y + HOLE_DEPTH, { z: 70, seed: 4, base: false }),
    deco('tree_stack_branch_1', tr - 70, picY(160), 110, 60, 76, { flip: true }),
    deco('tree_stack_branch_1', tr + 70, picY(380), 110, 64, 76),
    deco('roots_ug_1', floorX(855), picY(200), 50, 200, 80),
    deco('roots_ug_3', floorX(1440), picY(110), 60, 120, 80),
    deco('roots_ug_1', floorX(2160), picY(210), 48, 210, 81, { flip: true }),
    deco('abandoned_apt_rubble_05', floorX(860), picY(492), 120, 46, 90),
    deco('abandoned_apt_rubble_05', floorX(2160), picY(470), 140, 54, 90),
    ...['patch_mossy_1', 'patch_mossy_2', 'patch_mossy_1', 'patch_mossy_2', 'patch_mossy_1'].map((s, i) => deco(s, [-760, -560, -150, 470, 760][i], -132 + (i % 2) * 18, 260, 38, 92 + i)),
    deco('mushroom_aqua_1', floorX(1340), picY(480), 26, 26, 99),
    deco('groddle_fern_1', floorX(680), picY(470), 80, 44, 100),
    deco('groddle_fern_1', floorX(2045), picY(470), 90, 44, 100, { flip: true }),
  ];
}

function floor2Decos() {
  const [tl, tr] = STREETS.floor2.trunks;
  const out = [
    ...hallDecos('floor2', { arrow: false }),
    deco('window_2', floorX(356), picY(372), 144, 162, 40, { id: 'window' }),
    deco('window_2', floorX(1683), picY(380), 134, 158, 40),
    ...boardedDoor(floorX(844), 42),
    ...boardedDoor(floorX(2645), 45),
    // The clothesline across the window (px 60-530).
    deco('hanging_clothes_line', floorX(330), picY(154), 520, 18, 50, { id: 'clothesline' }),
    deco('hanging_clothes_1', floorX(185), picY(268), 54, 104, 51),
    deco('hanging_clothes_4', floorX(272), picY(218), 44, 56, 51),
    deco('hanging_clothes_2', floorX(430), picY(206), 54, 50, 51),
    deco('hanging_clothes_5', floorX(518), picY(236), 40, 74, 51),
    // The trunks, up through the deck to the dark.
    ...floorHole(tl, FLOOR_Y, 54, 99),
    ...floorHole(tr, FLOOR_Y, 55, 99),
    ...trunkDecos(tl, FLOOR_Y + HOLE_DEPTH - 14, { z: 56, seed: 5, rungsFrom: -9999, base: false }),
    ...trunkDecos(tr, FLOOR_Y + HOLE_DEPTH - 14, { z: 57, seed: 6, rungsFrom: -9999, base: false }),
    // The deck across the lift, on braces (px 955-2155, top 222): Tiny Speck's braced board, three wide.
    ...[-400, 0, 400].map((x, i) => deco('platform_wood_board_2', x, FLOOR2_DECK_Y + 150, 430, 178, 70 + i, i === 2 ? { flip: true, id: 'deck_right' } : i === 0 ? { id: 'deck_left' } : {})),
    // Its ladders, in front of the trunks.
    deco('firebog_ladder', tl, FLOOR_Y + HOLE_DEPTH + 10, 66, FLOOR_Y + HOLE_DEPTH + 10 - FLOOR2_DECK_Y, 72, { id: 'ladder_left' }),
    deco('firebog_ladder', tr, FLOOR_Y + HOLE_DEPTH + 10, 66, FLOOR_Y + HOLE_DEPTH + 10 - FLOOR2_DECK_Y, 72, { id: 'ladder_right' }),
    // Barrels and crates on it.
    deco('barrel_1', -470, FLOOR2_DECK_Y + 4, 80, 86, 74),
    deco('barrel_1', -390, FLOOR2_DECK_Y + 4, 80, 74, 75, { r: 82 }),
    deco('crate_1', 334, FLOOR2_DECK_Y + 4, 102, 86, 76),
    deco('crate_2', 420, FLOOR2_DECK_Y + 2, 96, 82, 77),
    // Barrels, a crate and fallen stone along the wall.
    deco('barrel_1', floorX(230), WALL_BASE + 6, 62, 76, 80),
    deco('barrel_1', floorX(1000), WALL_BASE + 6, 62, 76, 80),
    deco('barrel_1', floorX(1810), WALL_BASE + 4, 62, 76, 80),
    deco('barrel_1', floorX(2680), WALL_BASE + 18, 64, 80, 81),
    deco('crate_1', floorX(2770), picY(486), 104, 84, 82),
    deco('rubble_01b_g1', floorX(2960), picY(470), 190, 124, 83),
    deco('barrel_1', floorX(2995), WALL_BASE + 10, 68, 84, 84),
    deco('roots_ug_1', floorX(1925), picY(190), 46, 200, 85),
    ...['patch_mossy_1', 'patch_mossy_2', 'patch_mossy_1', 'patch_mossy_2'].map((s, i) => deco(s, [-860, -580, 120, 620][i], -134 + (i % 2) * 16, 280, 40, 90 + i)),
    deco('groddle_fern_1', floorX(1040), picY(470), 90, 50, 98),
    deco('groddle_fern_1', floorX(2010), picY(470), 90, 50, 98, { flip: true }),
  ];
  return out;
}

function basementDecos() {
  const [tl, tr] = STREETS.basement.trunks;
  return [
    ...hallDecos('basement', { arrow: true }),
    deco('crack_building_4', floorX(415), picY(420), 50, 90, 40),
    deco('wall_crack_1', floorX(560), picY(400), 120, 60, 41),
    deco('wall_crack_1', floorX(1430), picY(380), 150, 64, 41, { flip: true }),
    // Roots hanging from the ceiling at the left (px 130-410).
    deco('roots_ug_3', floorX(185), picY(232), 74, 190, 50),
    deco('roots_ug_3', floorX(400), picY(240), 70, 180, 50, { flip: true }),
    // The left trunk: rungs only near the top, bracket fungus below (red over yellow).
    ...trunkDecos(tl, FLOOR_Y - 6, { z: 60, seed: 7, rungsFrom: -420 }),
    deco('bling_mushroom_tree_2', tl - 6, picY(325), 112, 70, 66, { id: 'fungus_red' }),
    deco('bling_mushroom_oyster_1', tl + 22, picY(415), 130, 76, 67, { id: 'fungus_yellow' }),
    deco('bling_mushroom_oyster_1', tl - 30, picY(450), 116, 64, 68, { flip: true }),
    deco('tree_stack_leafy_1', tl + 70, picY(166), 150, 50, 69, { flip: true }),
    // The right trunk: rungs up it, one shelf, two leafy tufts.
    ...trunkDecos(tr, FLOOR_Y - 6, { z: 70, seed: 8, rungsFrom: -230 }),
    deco('bling_mushroom_oyster_1', tr + 4, picY(395), 110, 58, 76),
    deco('tree_stack_leafy_1', tr - 110, picY(176), 150, 52, 77, { flip: true }),
    deco('tree_stack_leafy_1', tr + 120, picY(242), 186, 64, 77),
    // Mushrooms in the dark corner (px 90-180), stone and rubble by the right trunk.
    deco('mushroom_funnel_1', floorX(120), picY(460), 54, 82, 80),
    deco('mushroom_funnel_1', floorX(160), picY(452), 48, 74, 81, { flip: true }),
    deco('abandoned_apt_rubble_05', floorX(1424), picY(486), 150, 60, 82),
    deco('bling_wildmushrooms_1', floorX(1770), picY(488), 70, 22, 83),
    ...['patch_mossy_1', 'patch_mossy_2', 'patch_mossy_1', 'patch_mossy_2'].map((s, i) => deco(s, [-1140, -620, 120, 640][i], -130 + (i % 2) * 14, 300, 40, 90 + i)),
    deco('groddle_fern_1', floorX(720), picY(470), 80, 44, 98),
    deco('groddle_fern_1', floorX(2140), picY(476), 90, 48, 98),
  ];
}

/** In front of the walk line on the three floors: toadstools, ferns, boards, stones (the pictures' bottom edge). */
function floorFrontDecos(key) {
  const out = [];
  if (key === 'floor1' || key === 'floor2') {
    out.push(deco('mushroom_amanita_1', floorX(65), -26, 62, 74, 300), deco('mushroom_amanita_1', floorX(475), -30, 66, 76, 301));
    out.push(deco('groddle_fern_1', floorX(360), -18, 130, 60, 302));
    out.push(...boardHeap(key === 'floor1' ? floorX(1230) : floorX(1500), -8, 480, key === 'floor1' ? 400 : 500, 310));
  }
  if (key === 'floor1') out.push(...boardHeap(floorX(1700), -8, 330, 450, 330));
  if (key === 'floor2') out.push(deco('groddle_fern_1', floorX(1090), -16, 120, 56, 340));
  if (key === 'basement') {
    out.push(deco('mushroom_amanita_1', floorX(1072), -14, 60, 70, 300), deco('mushroom_amanita_1', floorX(1105), -6, 50, 58, 301, { flip: true }));
    out.push(deco('rubble_01b_g1', floorX(3010), 6, 260, 170, 302), deco('rubble_01b_g1', floorX(2900), 10, 180, 120, 303, { flip: true }));
  }
  return out.map(toLayer(FLOOR_BOUNDS));
}

/* ------------------------------------------------------------------ */
/* Streets                                                             */
/* ------------------------------------------------------------------ */

const SWF = 'bldg_int_apt.swf,groddle1.swf,subway1.swf,abbasid1.swf,zutto1.swf';

function shell(key, { platforms, layers, doors = [], signposts, ladders, why }) {
  const s = STREETS[key];
  return {
    source: `reconstruction: ${s.label} (${L(s.tsid)}, not in tinyspeck/glitch-locations); layout from the ${s.label} still (${APT_TREE_PICTURES}) and the walk-through ${APT_TREE_FOOTAGE}; CC0 apartment hall, groddle tree and abbasid decos`,
    reconstructed: true,
    tsid: s.tsid,
    label: s.label,
    hubId: APT_TREE_HUB.hubId,
    hubName: APT_TREE_HUB.hubName,
    swf_file: key === 'floor2' ? `${SWF},firebog.swf` : SWF,
    bounds: { ...s.bounds },
    platforms,
    layers,
    signposts,
    doors,
    barriers: [],
    stats: {
      platformCount: platforms.length,
      layerCount: layers.length,
      decoCount: countDecos(layers),
      signpostCount: signposts.length,
      doorCount: doors.length,
      ladderCount: ladders.length,
      barrierCount: 0,
    },
    // The dark over the walls and under the floor.
    gradient: { top: '14110D', bottom: '2E2820' },
    ladders,
    why: { ...why, guessed: APT_TREE_GUESSES[key].join(' ') },
  };
}

const whyStreet = (key) => `inc_data_maps_prod.js:${{ basement: 17860, floor1: 17861, floor2: 17862, lobby: 17863 }[key]} (hub 143 Vortex of Random); no location XML, no GSJS code; Children of Ur marks it map_hidden.`;
const whyTrunks = 'The tree: two trunks with rungs through every floor (footage 333-445 s). Climb one to its top for the floor above, or down past the floor for the one below (a ladder-top post and a buried post, both out of view); you land on the floor beside the same trunk.';

export function aptTreeLobbyStreet({ walkwayArrive = null, walkwayXY = null } = {}) {
  const B = LOBBY_BOUNDS;
  const platforms = [{ id: 'plat_apt_tree_lobby_floor', x1: B.l, y1: LOBBY_FLOOR_Y, x2: B.r, y2: LOBBY_FLOOR_Y, pc_perm: -1 }];
  const layers = [
    { id: 'middleground', name: 'middleground', z: 0, w: B.r - B.l, h: B.b - B.t, decos: lobbyDecos(), filters: { saturation: -22, brightness: -28, contrast: 6 } },
    { id: 'T_apt_tree_lobby_front', name: 'middleplus', z: 1, w: B.r - B.l, h: B.b - B.t, decos: lobbyFrontDecos(), filters: { brightness: -22 } },
  ];
  const lift = APT_TREE_LOBBY_LIFT;
  const doors = [
    {
      id: APT_TREE_LIFT_DOOR,
      x: Math.round(lift.x - B.l),
      y: Math.round(lift.y - B.t),
      w: lift.w,
      h: lift.h,
      sprite: 'door_asset_elevator_door',
      key_id: 0,
      requires_level: 0,
      is_locked: false,
      hidden: false,
      connect: {
        tsid: ABBASID_WALKWAY_SOURCE_TSID,
        label: 'Abbasid Walkway',
        street: ABBASID_WALKWAY_TSID,
        ...(walkwayXY ? { x: walkwayXY.x, y: walkwayXY.y } : {}),
        hub_id: APT_TREE_HUB.hubId,
        ...(walkwayArrive ? { arrive: { ...walkwayArrive } } : {}),
      },
    },
  ];
  const ladders = [trunkLadder('lobby', 'left'), trunkLadder('lobby', 'right')];
  return shell('lobby', {
    platforms,
    layers,
    doors,
    signposts: trunkPosts('lobby'),
    ladders,
    why: {
      street: whyStreet('lobby'),
      bounds: 'The Lobby still is 1500 x 642, the five tower lobbies\' size, so it reads at one world px per picture px; it is Tiny Speck\'s apartment_lobby hall, placed as the tower lobbies place it, and its lift lands where the still\'s does.',
      arrival: 'Abbasid Walkway (GA9R3FG405F3B9P.xml:1736) door_1353965313742 connect 122,-110: just right of the lift, on the floor line.',
      layout: 'The still: the round lift with its grey double door at the centre, a trunk with rungs either side of it, two crates stacked left of the lift and three right, torn plaster with pipes, hanging roots, ferns, broken boards along the top and two heaps of them in front.',
      wayOut: 'The lift\'s door, back to Abbasid Walkway in front of its door (footage 488-496 s; Abbasid Walkway\'s sources list the Lobby).',
      trunks: whyTrunks,
    },
  });
}

function floorStreet(key, decos, extraPlatforms = [], extraWhy = {}) {
  const B = FLOOR_BOUNDS;
  const platforms = [{ id: `plat_apt_tree_${key}_floor`, x1: B.l, y1: FLOOR_Y, x2: B.r, y2: FLOOR_Y, pc_perm: -1 }, ...extraPlatforms];
  const layers = [
    { id: 'middleground', name: 'middleground', z: 0, w: B.r - B.l, h: B.b - B.t, decos, filters: { saturation: -30, brightness: key === 'basement' ? -46 : -40, contrast: 8 } },
    { id: `T_apt_tree_${key}_front`, name: 'middleplus', z: 1, w: B.r - B.l, h: B.b - B.t, decos: floorFrontDecos(key), filters: { brightness: -26 } },
  ];
  return shell(key, {
    platforms,
    layers,
    signposts: trunkPosts(key),
    ladders: [trunkLadder(key, 'left'), trunkLadder(key, 'right')],
    why: {
      street: whyStreet(key),
      bounds: `The ${STREETS[key].label} still is 3110 x 642, the 2012 tower basements' and Snowed In's size (-1555..1555 x -642..0), so it reads at one world px per picture px.`,
      trunks: whyTrunks,
      ...extraWhy,
    },
  });
}

export function aptTreeFloor1Street() {
  return floorStreet('floor1', floor1Decos(), [], {
    layout: 'The still: a long plaster hall in the dark, stone pilasters and two nearer columns, a framed window, two arched doors nailed shut with crossed boards, torn plaster with pipes, the lift boarded with a painted up arrow, both trunks with rungs and branches, moss, stones, toadstools and broken boards on the floor.',
  });
}

export function aptTreeFloor2Street() {
  const deck = { id: 'plat_apt_tree_floor2_deck', x1: FLOOR2_DECK.x1, y1: FLOOR2_DECK_Y, x2: FLOOR2_DECK.x2, y2: FLOOR2_DECK_Y, pc_perm: -1 };
  return floorStreet('floor2', floor2Decos(), [deck], {
    layout: 'The still: Floor 1\'s hall with a wooden deck across the lift on braces, a ladder up to it in front of each trunk, barrels and crates on it, two windows, a clothesline with four garments, two boarded doors, barrels, a crate and fallen stone along the wall.',
  });
}

export function aptTreeBasementStreet() {
  return floorStreet('basement', basementDecos(), [], {
    layout: 'The still: the same hall darker and bare, roots hanging from the ceiling, funnel mushrooms in the dark corner, the lift boarded with its up arrow, the left trunk with red and yellow bracket fungus and rungs near the top, the right trunk with rungs, one shelf and leafy tufts, toadstools and a heap of stones in front.',
  });
}

/** Every Apt Tree street, keyed by its TSID (the Lobby needs the walkway's landing). */
export function aptTreeStreets({ walkwayArrive = null, walkwayXY = null } = {}) {
  return [aptTreeLobbyStreet({ walkwayArrive, walkwayXY }), aptTreeFloor1Street(), aptTreeFloor2Street(), aptTreeBasementStreet()];
}

/** The street's row in assets/streets/index.json. */
export function aptTreeIndexEntry(street) {
  return {
    label: street.label,
    file: `assets/streets/${street.tsid}.json`,
    hubId: street.hubId,
    hubName: street.hubName,
    platforms: street.platforms.length,
    decos: street.stats.decoCount,
    reconstructed: true,
  };
}

/** Population: empty rooms indoors (nothing in the footage lives there; no quoins placed). */
export function aptTreeEcology(tsid) {
  const key = Object.keys(STREETS).find((k) => sameTsid(STREETS[k].tsid, tsid));
  if (!key) return null;
  return { label: STREETS[key].label, sourceTsid: L(STREETS[key].tsid), counts: {}, interior: true, interiorWhy: 'an abandoned apartment hall indoors (the Apt Tree stills)', quoins: 0, reconstructed: true };
}
