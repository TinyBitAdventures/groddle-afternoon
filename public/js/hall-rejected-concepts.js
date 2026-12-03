/**
 * The Hall of Rejected Concepts (Jethimadh Tower: Mid), rebuilt: pure data
 * and a builder (no Pixi, no DOM). features/mid-tower-feature.js draws the
 * exhibits and runs their buttons; tools/build-tower-rooms.mjs writes the
 * street JSON (through js/tower-mid-rooms.js, which lists the room).
 *
 * Source facts:
 *   inc_data_maps_prod.js: LA9L33D5CNE3I0J "Hall of Rejected Concepts" in hub
 *     96 "Jethimadh Tower: Mid" (line 16979; an earlier copy LA938MQUKHE3522
 *     sits in hub 77, line 16614). Neither is in the public locations dump,
 *     so the template's geometry and objects are lost.
 *   items/wall_button.js (+ wall_switch): the exhibit buttons. Label "Wall
 *     Button", one-click verb "press" (tooltip "Press", key E,
 *     disable_proximity), switch_mode "resetting": press sets the button in
 *     (state "in", then "lockIn" after 500 ms), fires the instance's
 *     on_press_down location events, and after reset_timer (1000 ms) pops it
 *     back out ("out", then "lockOut") and fires on_reset; a press farther
 *     than `distance` (1000 px) does nothing. The Hall's own on_press_down
 *     events were in the lost template.
 *   glitch-client Announcement.as / InWindowAnnouncementOverlay.as: the
 *     in-window announcement with click_to_advance_bottom ("Click
 *     anywhere..."), the overlay the buttons raised.
 *   tinyspeck/glitch-locations source/quests/museum_*.swf (CC0): every
 *     exhibit, and museum_stand_1 the plinth (js/hall-concepts-art.js).
 *     museum_abbasidss_1, museum_flyingkitties_1 and museum_woodtree_1 are in
 *     the same set but in no Snap, no recording and not on the Tribute Blog's
 *     list of the displays (B), so they stay out.
 * Reference only (player content, never shipped as pixels, audio or text):
 *   S  ten player Snaps, research/wayback/raw/snaps/jtower_hall_rejected_concepts/
 *      (2012-11-19 .. 2012-12-09): the warm wooden hall, pointed windows, low
 *      plinths with a red button each, the exhibits in order.
 *   V  two player recordings, reference-videos/raw/-03T3bLY7a0.mp4 (Lily
 *      Linguistic, 3:21) and E6BIN3OfEkI.mp4 (ehrlenmeyerflask, 2:09): the
 *      Mezzanine door and its plaque, the arrival door (a "Mezzanine" plaque
 *      and an arrow sign), the whole walk left to right, each button raising
 *      a big white caption with "Click anywhere...", and the loading-screen
 *      panorama (spotlight per exhibit, window spacing).
 *   F  forum general/29729 (2012-11-21, Kukubee): opened "next to the Rook
 *      Museum in Jethimadh tower"; replies: "accessible from Tower St West".
 *   B  the Glitch Tribute Blog's "Hall of Rejected Concept Displays"
 *      (johnexploresur.tumblr.com/post/58190004351, a player's transcript,
 *      late 2012): the same 14 captions in the same order as V, word for word
 *      but one: "DeImaginators", as the caption also reads in V (-03T3bLY7a0
 *      at 98 s). Its 11 "Note found in Hall of Rejected Concepts" posts are
 *      players' notes from the floor, not exhibit text. Research copy:
 *      research/coverage/round4-people-2026-10-31/hall/.
 * The captions the buttons raised are Tiny Speck's text, surviving only in V
 * and B (GSJS, glitch-items and glitch-client hold none of it; transcribed in
 * research/wayback/README.md section 6, G73); Austin approved
 * shipping them 2026-10-23. Each exhibit keeps its name as `label`.
 *
 * Layout (world px, floor y 0): exhibit order from V; spacing from V and S
 * measured against the CC0 art's own size (a Snap is ~0.7 world scale, a
 * recording frame ~0.55); plinth widths and heights from S; exhibits at
 * their SWF stage size. Remake: the room's height, the wall and floor art
 * (the tower's own jethimadh_int set) and the spotlight sizes.
 */

import { DOOR, barriersFor, flat, plaque } from './tower-challenge-rooms.js?v=01f1c620';
import { HALL_ART, HALL_ART_ROOT } from './hall-concepts-art.js?v=399eb84f';

export const HALL_TSID = 'GA9L33D5CNE3I0J';
export const HALL_SOURCE_TSID = 'LA9L33D5CNE3I0J';
export const HALL_BUTTON_CLASS = 'wall_button';
export { HALL_ART, HALL_ART_ROOT };

/** items/wall_button.js + wall_switch (instance defaults). */
export const WALL_BUTTON = Object.freeze({
  label: 'Wall Button',
  verb: 'press',
  verbLabel: 'Press',
  tooltip: 'Press',
  resetMs: 1000, // reset_timer
  lockMs: 500, // setState: "in" -> "lockIn" after 500 ms
  distance: 1000, // instance prop distance
  // The art the remake already ships for wall_button (lockOut / lockIn, 36 x 35 in getAssetInfo).
  artOut: 'assets/sprites/quest-rooms/clubhouse/wall_button_lockOut.webp',
  artIn: 'assets/sprites/quest-rooms/clubhouse/wall_button_lockIn.webp',
  w: 36,
  h: 35,
});

/**
 * The widget hovering by the first window (V: -03T3bLY7a0 t0016-t0024, E6BIN3OfEkI 0:09; both show it
 * in the same spot, just right of the window and below its sill, so it does not pace here). Its
 * yellow knob, pale face and tan body are npc_widget.swf's widgetWood variant (the variants are
 * widgetGreen, widgetWhite, widgetPink, widgetTin and widgetWood: npc_widget.js instancePropsChoices),
 * the Greeterbot's art. Outside a tower_quest instance npc_widget offers no verbs to players (talk_to,
 * give_cubimal and debug all return state null), so a click gets the client's empty-menu growl
 * (InteractionMenu.as present(): "I have nothing for you!"), as V shows after its "working..." menu.
 * Idle loop: frames 1-23 of the SWF's "idle" label at 24 fps, rendered by
 * tools/hall-concepts-art/widget.py (sheet geometry here, checked against widget.json by the tests).
 */
export const HALL_WIDGET = Object.freeze({
  classId: 'npc_widget',
  label: 'Greeterbot Sentry G-42', // npc_widget.js label (every widget's class label)
  variant: 'widgetWood',
  growl: 'I have nothing for you!',
  sheet: `${HALL_ART_ROOT}npc_widget_widgetWood_idle@3x.webp`,
  frames: 23,
  fps: 24,
  cols: 6,
  frameW: 74,
  frameH: 85,
  // Bottom-centre, world px (V): ~55 px right of the first window's centre, its knob level with the
  // sill (the recordings put it 65-95 px over the plinths' feet; the sill lines it up as they show it).
  // G1158: it rose with the sill when the floor got its depth.
  x: 705,
  y: -150,
});

/** The client's in-window announcement advance label (InWindowAnnouncementOverlay.as). */
export const CLICK_ANYWHERE = 'Click anywhere...';

/**
 * museum_stand_1 measured on its trimmed render (122 x 58): the box is the
 * middle 0.672 of the width (the rest is its drop shadow) and 51 px tall,
 * ending 7 px over the shadow's foot; the top face is its upper 20 px and
 * exhibits rest 9 px down it. A plinth's `w` is the box width.
 */
export const STAND = Object.freeze({ rest: 9, foot: 7, h: 51, box: 0.672 });

export const HALL = Object.freeze({
  bounds: Object.freeze({ l: 0, r: 5300, t: -780, b: 300 }),
  floor: 0,
  // S (G1158): a wide dark floor runs from the wall to the bottom of the view; its back edge is
  // ~110 px over the avatar's feet, the plinths' feet ~28 px in front of that edge, so the avatar
  // walks ~80 px in front of the exhibits (Snaps 8260366216 and 8263068316 at world scale: the
  // windows and plinths match the CC0 art's size there).
  edge: -108,
  back: -80,
  doorX: 230,
  arrowX: 450,
  windows: Object.freeze([650, 1490, 2390, 3330, 3690, 4505]),
  // S: the window sills sit ~110 px over the floor's back edge.
  windowSize: Object.freeze({ w: 80, h: 178, bottom: -220 }),
  // Multiply tint on the wall tiles (ids hall_wall_<n>): jethimadh_int_bg_center reads orange here
  // (wall pixels g/r 0.62, b/r 0.25, hue 29 deg at midday) against the Snaps' olive-gold (8 unfiltered
  // Snaps: median g/r 0.67, b/r 0.26, hue 33-36 deg). Red x0.876, green x0.95, blue x0.914.
  wallTint: 0xdff2e9,
});

/**
 * The exhibits, left to right (V). `pieces`: museum art and its centre x
 * offset; `plinth`: museum_stand_1 width (null: on the floor, or `float` px
 * over it with no plinth); `button`: { dx, y } when the button is not on the
 * plinth front (floor exhibits: it hangs on the wall).
 */
export const HALL_EXHIBITS = Object.freeze([
  { id: 'rube', label: 'The Rube', caption: 'The original idea for the Rube called for a Spongebobbian country rube character.', x: 1060, pieces: [['museum_rube_1', 0]], plinth: 120 },
  { id: 'fox', label: 'The Fox', caption: 'The Fox, before being injected with a dose of Quagmirian creepyness', x: 1310, pieces: [['museum_fox_1', 0]], plinth: 110 },
  { id: 'craftybot', label: 'The Craftybot', caption: 'The original Craftybot had a slightly more modern look. The style was later used for the Play Cube item', x: 1560, pieces: [['museum_craftybot_1', 0]], plinth: 130 },
  { id: 'butler', label: 'The Butler', caption: 'The original idea for the Butler was to be a re-animated corpse of a dead Glitch', x: 1815, pieces: [['museum_butler_1', 0]], plinth: 100 },
  { id: 'deimaginators', label: 'The Deimaginators', caption: 'Various concepts for the DeImaginators', x: 2085, pieces: [['museum_deimaginator_1', 0]], plinth: 230 },
  {
    id: 'street_spirits',
    label: 'The Street Spirits',
    caption: 'Early concepts for the Groddle Street Spirits',
    x: 2470,
    pieces: [['museum_ssgroddle_1', -90], ['museum_ssgroddle_2', 95]],
    plinth: null,
    float: 46,
    button: { dx: -175, y: -24 },
  },
  { id: 'bunny', label: 'A Bunny', caption: 'A bunny. Why? Because bunny.', x: 2790, pieces: [['museum_bunny_1', 0]], plinth: 110 },
  { id: 'dragons', label: 'The Dragons', caption: 'An idea for evolving pet Dragons', x: 3060, pieces: [['museum_dragon_1', 0]], plinth: 160 },
  { id: 'vendors', label: 'The Food and Gardening Vendors', caption: 'Original concepts for the Food and Gardening Vendors.', x: 3420, pieces: [['museum_foodvendor_1', -58], ['museum_gardeningvendor_1', 62]], plinth: 270 },
  { id: 'wish_dolly', label: 'The Wish Dolly', caption: 'Bluto\'s Wish Dolly idea. The doll was to grant the owner a wish a day.', x: 3715, pieces: [['museum_wishdolly_1', 0]], plinth: 100 },
  { id: 'playerator', label: 'The Playerator', caption: 'The Playerator was a precursor to the Play Cube', x: 3900, pieces: [['museum_playerator_1', 0]], plinth: 96 },
  { id: 'tools', label: 'The Tools', caption: 'A multitude of additional premium tools were designed but yet to be implemented.', x: 4205, pieces: [['museum_tools_1', 0]], plinth: null, button: { dx: -30, y: -80 } },
  { id: 'stactus', label: 'The Stactus', caption: 'The Stactus was a jenga-like building game where multiple players collect and stack balls to make structures.', x: 4560, pieces: [['museum_stactus_1', 0]], plinth: 130 },
  { id: 'avatars', label: 'The Avatars', caption: 'Early concepts for the Avatar', x: 4950, pieces: [['museum_avatars_1', 0]], plinth: null, button: { dx: -200, y: -72 } },
]);

/** World placement of every exhibit sprite, plinth and button (bottom-centre anchors, floor y 0). */
export function hallLayout() {
  const floor = HALL.back;
  return HALL_EXHIBITS.map((ex) => {
    const plinth = ex.plinth ? { x: ex.x, y: floor + STAND.foot, w: Math.round(ex.plinth / STAND.box), h: HALL_ART.museum_stand_1.h, box: ex.plinth } : null;
    const base = plinth ? floor - STAND.h + STAND.rest : floor - (ex.float || 0);
    const pieces = ex.pieces.map(([art, dx]) => ({ art, x: ex.x + dx, y: base, w: HALL_ART[art].w, h: HALL_ART[art].h }));
    const button = ex.button
      ? { x: ex.x + ex.button.dx, y: floor + ex.button.y }
      : { x: ex.x, y: floor - 8 };
    return { id: ex.id, label: ex.label, caption: ex.caption, x: ex.x, plinth, pieces, button };
  });
}

/** room_background3a_floor.webp (firebog.swf, 3464 x 1240): its slab fills rows 363..877. */
export const FLOOR_SLAB = Object.freeze({ rows: 1240, top: 363, bottom: 877, w: 2400, step: 1400, front: 130 });

/** Centre x of each floor slab length, left to right, the outer ones reaching past both walls. */
export function hallFloorSlabs() {
  const { l, r } = HALL.bounds;
  const xs = [];
  for (let x = l + 300; x < r - 300; x += FLOOR_SLAB.step) xs.push(x);
  xs.push(r - 300);
  return xs;
}

/** One floor slab length: its opaque band on world y HALL.edge .. HALL.floor + front, bottom-centre anchored. */
function floorSlab(x) {
  const { rows, top, bottom, w, front } = FLOOR_SLAB;
  const y0 = HALL.edge;
  const y1 = HALL.floor + front;
  const h = Math.round(((y1 - y0) * rows) / (bottom - top));
  return { sprite: 'room_background3a_floor', x, y: Math.round(y1 + ((rows - bottom) / rows) * h), w, h, z: 10, r: 0, layer: 'mg' };
}

/**
 * rookhall_spotlight (352 x 1260): its shaft is brightest near the top (row ~160) and gone by row
 * ~1000. Each exhibit gets two, their bright tops in the upper wall where a window's view still
 * shows them (the ceiling's shadow above), their tails gone just over the floor's back edge.
 */
export const SHAFT = Object.freeze({ top: -440, h: 400, w: 210 });

export function hallSpotlights() {
  const out = [];
  HALL_EXHIBITS.forEach((ex, i) => {
    for (const k of [0, 1]) out.push({ sprite: 'rookhall_spotlight', x: ex.x, y: SHAFT.top + SHAFT.h, w: SHAFT.w - k * 40, h: SHAFT.h, z: 20 + i * 2 + k, r: 0, layer: 'mg' });
  });
  return out;
}

/** The room as a tower-room record (js/tower-mid-rooms.js lists it with the Stairs and the Mezzanine). */
export function buildHall({ hub, mezzanine }) {
  const { bounds, floor, doorX, arrowX, windows, windowSize } = HALL;
  const platforms = [];
  const decos = [];
  const c = { platforms, decos };
  const W = bounds.r - bounds.l;

  // Wall: the corridors' wood backdrop tiled along the hall down to just under the floor's back
  // edge (remake; S: a warm wooden hall, darker overhead).
  const tile = 760;
  const wallFoot = HALL.edge + 40;
  for (let x = bounds.l + tile / 2 - 60, i = 0; x < bounds.r + tile / 2; x += tile, i += 1) {
    decos.push({ id: `hall_wall_${i}`, sprite: 'jethimadh_int_bg_center', x, y: wallFoot, w: tile + 120, h: wallFoot - bounds.t + 60, z: i % 2, r: 0, layer: 'mg' });
  }
  // The floor (S, G1158): the firebog set's dark room floor slab (room_background3a_floor, the same
  // grey-green the Snaps show) from the wall's foot to past the walking line, in overlapping
  // lengths so each slab's rounded ends hide under its neighbours (the outer ones under the frame).
  for (const x of hallFloorSlabs()) decos.push(floorSlab(x));
  // firebog_linear_gradient_shadow is black, opaque over its left 55 % and fading out to the right;
  // turned 90 degrees it darkens the ceiling (opaque side up), turned -90 the floor's front
  // (opaque side down), so the floor fades to black toward the bottom of the view as in S.
  const run = 700;
  for (let x = bounds.l - 100; x < bounds.r + 100; x += run) {
    decos.push({ sprite: 'firebog_linear_gradient_shadow', x, y: bounds.t + 260, w: 520, h: run + 2, z: 3, r: 90, layer: 'mg' });
    decos.push({ sprite: 'firebog_linear_gradient_shadow', x: x + run, y: floor + 110, w: 300, h: run + 2, z: 12, r: -90, layer: 'mg' });
  }
  // Pointed windows (S, V: jethimadh_tower_window_1, the tower's own window).
  windows.forEach((x, i) => {
    decos.push({ sprite: 'jethimadh_tower_window_1', x, y: floor + windowSize.bottom, w: windowSize.w, h: windowSize.h, z: 5 + i, r: 0, layer: 'mg' });
  });
  // A light shaft over every exhibit (V: the loading-screen panorama; G1158: the shafts fall from
  // the dark ceiling and fade out over the exhibits, the lower two thirds of the wall), doubled:
  // the Rook Hall's cone is faint.
  for (const s of hallSpotlights()) decos.push(s);
  // Both ends: the corridors' frame caps.
  decos.push(
    { sprite: 'jethimadh_frame_cap', x: bounds.l + 40, y: bounds.b, w: 300, h: bounds.b - bounds.t, z: 9, r: 0, layer: 'fg' },
    { sprite: 'jethimadh_frame_cap', x: bounds.r - 40, y: bounds.b, w: 300, h: bounds.b - bounds.t, z: 9, r: 0, flip: true, layer: 'fg' },
  );
  // V: the arrival door wears a "Mezzanine" plaque; an arrow sign points on to the exhibits.
  plaque(c, doorX, floor - DOOR.h + 4, 'Mezzanine');
  decos.push({ sprite: 'sign_arrow_1', x: arrowX, y: HALL.edge - 75, w: 140, h: 93, z: 30, r: 0, layer: 'mg', signText: 'Exhibits' });

  const floorWhy = 'S/V: one level floor the length of the hall, every exhibit on it or on a low plinth.';
  platforms.push(flat('hall_floor', bounds.l + 32, bounds.r - 32, floor, floorWhy));
  platforms.push(flat('hall_ceiling', bounds.l + 40, bounds.r - 40, bounds.t + 35, 'Hall roof (solid from below).', 1));

  const doorWhy = 'V: the Mezzanine door (between the lobby\'s two doors, under a "Hall of Rejected Concepts" plaque) loads the Hall; you arrive at its left end by a door marked "Mezzanine". F 29729: "next to the Rook Museum".';
  return {
    tsid: HALL_TSID,
    sourceTsid: HALL_SOURCE_TSID,
    label: 'Hall of Rejected Concepts',
    hub,
    bounds,
    platforms,
    barriers: barriersFor(bounds, 'hall'),
    decos,
    ladders: [],
    doors: [
      {
        id: 'door_hall_mezzanine',
        x: doorX,
        y: floor,
        ...DOOR,
        connect: { tsid: mezzanine.sourceTsid, label: 'Mezzanine', x: mezzanine.hallDoorX, y: mezzanine.floor, hub_id: hub.hubId },
        why: doorWhy,
      },
    ],
    spots: [],
    exhibits: hallLayout(),
    widget: HALL_WIDGET,
    why: {
      room: 'Maps: LA9L33D5CNE3I0J "Hall of Rejected Concepts" in hub 96. F 29729 (Kukubee, 2012-11-21): "old art, original concepts and lame ideas that never made it into the game", "next to the Rook Museum". S/V: the exhibits on low plinths, a red wall_button each.',
      size: 'V/S: about six screens long (fourteen exhibits at 250-400 px, the arrival door and sign before them, a short run of wall after the Avatars); one screen tall.',
      art: 'Exhibits: tinyspeck/glitch-locations source/quests/museum_*.swf (CC0) at stage size. Wall, windows, spotlights, frame and door: the tower\'s own decos (jethimadh_int_bg_center, jethimadh_tower_window_1, rookhall_spotlight, jethimadh_frame_*, door_asset_jethimadh_int, sign_arrow_1).',
    },
  };
}
