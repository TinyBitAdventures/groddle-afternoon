/**
 * Host an Event (Testers' Lab Beta): pure rules, pricing, CC0 decor catalog,
 * 14 room styles (6 decorated rooms + 8 Glitch Party Spaces), validation, and
 * street shell builders (Staff Room + Party Hall). No Pixi, no DOM.
 *
 * Design spec: Groddle__Host_an_Event_design (2026-12-13).
 * Wired exclusively into The Testers' Lab while in beta (never listed in What's New).
 */

import { untag } from './html-text.js?v=4835aba1';
import { INTERROGATION_FLOOR_Y } from './interrogation-room.js?v=f621c3b9';
import { PARTY_SPACES } from './party-spaces.js?v=d3bbc51d';
import { gainMetabolic } from './metabolics.js?v=48f784bf';

export const HOST_EVENT_FEATURE_ID = 'host-event';
export const EVENT_STAFF_TSID = 'GIEVENTSTAFF001';
export const EVENT_HALL_TSID = 'GIEVENTHALL0001';
export const EVENT_STAFF_SOURCE_TSID = 'LIEVENTSTAFF001';
export const EVENT_HALL_SOURCE_TSID = 'LIEVENTHALL0001';
export const EVENT_STREET_PREFIX = 'PARTY_EV_';

export const EVENT_STAFF_BOUNDS = Object.freeze({ l: -540, t: -1296, r: 540, b: 0 });
export const EVENT_STAFF_CEILING_Y = INTERROGATION_FLOOR_Y - 480;
export const EVENT_STAFF_ARRIVE = Object.freeze({ x: -340, y: INTERROGATION_FLOOR_Y });

// Party Hall: 12 home-interior segments wide (12 * 150 = 1800 px), floor at y = -110.
export const EVENT_HALL_BOUNDS = Object.freeze({ l: -900, t: -900, r: 900, b: 0 });
export const EVENT_HALL_FLOOR_Y = -110;
export const EVENT_HALL_CEILING_Y = EVENT_HALL_FLOOR_Y - 435;
export const EVENT_HALL_ARRIVE = Object.freeze({ x: -660, y: EVENT_HALL_FLOOR_Y });
// I1335 (Austin 2026-12-30): the wide Party Hall, half as long again. The same street, price and 30 guests; the event's
// decor says so (decor.size 'wide'), fixed when it is planned, so an older page simply draws the usual hall.
export const EVENT_HALL_WIDE_BOUNDS = Object.freeze({ l: -1350, t: -900, r: 1350, b: 0 });
export const EVENT_HALL_WIDE_ARRIVE = Object.freeze({ x: -1110, y: EVENT_HALL_FLOOR_Y });

/** Whether an event's room is the wide Party Hall. */
export const isWideHall = (ev) => ev?.venue === 'party_hall' && ev.decor?.size === 'wide';

/** The room an event with walls of ours is in: { bounds, floorY, arrive, halfW } (halfW: how far from the middle a piece may stand). */
export function eventRoom(ev) {
  if (ev?.venue === 'staff_room') return { bounds: EVENT_STAFF_BOUNDS, floorY: INTERROGATION_FLOOR_Y, arrive: EVENT_STAFF_ARRIVE, halfW: 480, innerHalfW: 504 };
  return isWideHall(ev)
    ? { bounds: EVENT_HALL_WIDE_BOUNDS, floorY: EVENT_HALL_FLOOR_Y, arrive: EVENT_HALL_WIDE_ARRIVE, halfW: 1270, innerHalfW: 1294 }
    : { bounds: EVENT_HALL_BOUNDS, floorY: EVENT_HALL_FLOOR_Y, arrive: EVENT_HALL_ARRIVE, halfW: 820, innerHalfW: 844 };
}

/** #2332: furthest center x a piece may sit without clipping past the room's inner walls. */
export function decorXLimit(ev, pieceDef = null) {
  const room = eventRoom(ev);
  const w = Number(pieceDef?.w) || 0;
  if (w > 0) return Math.max(0, Math.min(room.halfW, room.innerHalfW - Math.ceil(w / 2)));
  return room.halfW;
}

export const EVENT_LENGTH_OPTIONS = Object.freeze([10, 30, 60, 120]);
export const EVENT_FILL_OPTIONS = Object.freeze([5, 10, 15, 30]);
export const EVENT_ATM_OPTIONS = Object.freeze([10, 30]);
export const EVENT_MAX_TOTAL_MINUTES = 180;
export const EVENT_MIN_GUESTS_MIN = 1;
export const EVENT_MIN_GUESTS_MAX = 20;
export const EVENT_MAX_DECOR = 40;
export const EVENT_TITLE_MIN = 3;
export const EVENT_TITLE_MAX = 40;
export const EVENT_MESSAGE_MAX = 140;
export const EVENT_PREP_HOLD_MS = 60 * 60 * 1000;
export const EVENT_GLOBAL_GAP_MS = 10 * 60 * 1000;
export const EVENT_GAME_DAY_MS = 4 * 60 * 60 * 1000;
export const EVENT_WARNING_5M_S = 300;
export const EVENT_WARNING_1M_S = 60;
export const EVENT_MIN_LEVEL_EVERYONE = 5;

export const EVENT_PHASES = Object.freeze([
  'prep',
  'queued',
  'gathering',
  'running',
  'over',
  'unfilled',
  'cancelled',
  'closed',
]);

export const EVENT_ACTIVE_PHASES = Object.freeze(['prep', 'queued', 'gathering', 'running']);

export const EVENT_KINDS = Object.freeze([
  Object.freeze({
    id: 'birthday',
    label: 'Birthday',
    noun: 'birthday party',
    defaultStyle: 'birthday',
    icon: 'assets/sprites/icons/party_pack_mazzala_gala@3x.webp',
    asksHonoree: true,
  }),
  Object.freeze({
    id: 'together',
    label: 'Get-together',
    noun: 'get-together',
    defaultStyle: 'garden',
    icon: 'assets/sprites/icons/party_pack_double_rainbow@3x.webp',
    asksHonoree: false,
  }),
  Object.freeze({
    id: 'dance',
    label: 'Dance',
    noun: 'dance party',
    defaultStyle: 'disco',
    icon: 'assets/sprites/furniture/upgrades/furniture_ceilingdeco/190@3x.webp',
    asksHonoree: false,
  }),
  Object.freeze({
    id: 'meeting',
    label: 'Meeting',
    noun: 'meeting',
    defaultStyle: 'meeting',
    icon: 'assets/sprites/furniture/upgrades/furniture_roomdeco/553@3x.webp',
    asksHonoree: false,
  }),
  Object.freeze({
    id: 'games',
    label: 'Game night',
    noun: 'game night',
    defaultStyle: 'games',
    icon: 'assets/sprites/icons/race_ticket_dispenser@3x.webp',
    asksHonoree: false,
  }),
  Object.freeze({
    id: 'other',
    label: 'Something else',
    noun: 'event',
    defaultStyle: 'cosy',
    icon: 'assets/sprites/icons/party_pack_pitchen_lilliputt@3x.webp',
    asksHonoree: false,
  }),
]);

export const EVENT_KIND_MAP = Object.freeze(Object.fromEntries(EVENT_KINDS.map((k) => [k.id, k])));

/** Venues and their capacities / quoin multiplier flags. */
export const EVENT_VENUES = Object.freeze({
  party_hall: Object.freeze({
    id: 'party_hall',
    label: 'Party Hall',
    streetTsid: EVENT_HALL_TSID,
    capacity: 30,
    quoinVenue: false,
    swatches: true,
    fullDecor: true,
  }),
  staff_room: Object.freeze({
    id: 'staff_room',
    label: 'Staff Room',
    streetTsid: EVENT_STAFF_TSID,
    capacity: 16,
    quoinVenue: false,
    swatches: false,
    fullDecor: true,
  }),
  moon: Object.freeze({ id: 'moon', label: 'Toxic Moon', streetTsid: PARTY_SPACES.moon.streetTsid, capacity: 71, quoinVenue: true, swatches: false, fullDecor: false }),
  mazzala: Object.freeze({ id: 'mazzala', label: "Mazza'la Gala", streetTsid: PARTY_SPACES.mazzala.streetTsid, capacity: 71, quoinVenue: false, swatches: false, fullDecor: false }),
  rainbow: Object.freeze({ id: 'rainbow', label: 'Double Rainbow', streetTsid: PARTY_SPACES.rainbow.streetTsid, capacity: 71, quoinVenue: false, swatches: false, fullDecor: false }),
  pitchen: Object.freeze({ id: 'pitchen', label: 'Pitchen Lilliputt', streetTsid: PARTY_SPACES.pitchen.streetTsid, capacity: 71, quoinVenue: false, swatches: false, fullDecor: false }),
  nylon: Object.freeze({ id: 'nylon', label: 'Nylon Phool', streetTsid: PARTY_SPACES.nylon.streetTsid, capacity: 71, quoinVenue: false, swatches: false, fullDecor: false }),
  val_holla: Object.freeze({ id: 'val_holla', label: 'Val Holla', streetTsid: PARTY_SPACES.val_holla.streetTsid, capacity: 71, quoinVenue: true, swatches: false, fullDecor: false }),
  aquarius: Object.freeze({ id: 'aquarius', label: 'Aquarius', streetTsid: PARTY_SPACES.aquarius.streetTsid, capacity: 71, quoinVenue: true, swatches: false, fullDecor: false }),
  glitchmas: Object.freeze({ id: 'glitchmas', label: 'Winter Wingding', streetTsid: PARTY_SPACES.glitchmas.streetTsid, capacity: 71, quoinVenue: false, swatches: false, fullDecor: false }),
});

/** Pricing table from Section 4 (Rooms vs Quoin venues). */
export const EVENT_PRICES = Object.freeze({
  standard: Object.freeze({ 10: 200, 30: 500, 60: 1000, 120: 1800 }),
  quoin: Object.freeze({ 10: 300, 30: 750, 60: 1500, 120: 2700 }),
  atmStandard: Object.freeze({ 10: 250, 30: 700 }),
  atmQuoin: Object.freeze({ 10: 375, 30: 1050 }),
});

/** Curated CC0 home wall/floor/ceiling swatches for the Party Hall. */
export const EVENT_HALL_SWATCHES = Object.freeze({
  wall: Object.freeze([
    Object.freeze({ id: 'black_dots', label: 'Midnight Dots', color: 0x161924, accent: 0x2a2f44 }),
    Object.freeze({ id: 'cream_stripes', label: 'Garden Cream', color: 0xe9e2cf, accent: 0xd9cfb6 }),
    Object.freeze({ id: 'slate_panels', label: 'Meeting Slate', color: 0x394557, accent: 0x2c3645 }),
    Object.freeze({ id: 'arcade_indigo', label: 'Game Night Indigo', color: 0x222647, accent: 0x353b6e }),
    Object.freeze({ id: 'warm_timber', label: 'Cosy Timber', color: 0x5c3e2b, accent: 0x493020 }),
    Object.freeze({ id: 'festive_plum', label: 'Velvet Plum', color: 0x452647, accent: 0x331b35 }),
  ]),
  floor: Object.freeze([
    Object.freeze({ id: 'dark_dance', label: 'Dark Dance Floor', color: 0x1e202b, plank: 0x2b2f40 }),
    Object.freeze({ id: 'meadow_grass', label: 'Garden Turf', color: 0x5b7c3b, plank: 0x4b692f }),
    Object.freeze({ id: 'oak_planks', label: 'Warm Oak', color: 0x6f4b2f, plank: 0x5d3d25 }),
    Object.freeze({ id: 'checker_hall', label: 'Hall Tile', color: 0x34384a, plank: 0x454b63 }),
  ]),
  ceiling: Object.freeze([
    Object.freeze({ id: 'night_sky', label: 'Dark Ceiling', color: 0x10131c }),
    Object.freeze({ id: 'warm_plaster', label: 'Cream Plaster', color: 0xdcd3bc }),
    Object.freeze({ id: 'beam_wood', label: 'Timber Beams', color: 0x3f2a1d }),
  ]),
});

/** Slot definitions and limits (Section 6.2). */
export const EVENT_SLOTS = Object.freeze([
  Object.freeze({ id: 'ceiling_center', tab: 'Ceiling', label: 'Ceiling centrepiece', max: 1 }),
  Object.freeze({ id: 'ceiling_side', tab: 'Ceiling', label: 'Ceiling sides', max: 2 }),
  Object.freeze({ id: 'banner', tab: 'Banner', label: 'Banner', max: 1 }),
  Object.freeze({ id: 'wall', tab: 'Walls', label: 'Wall pieces', max: 4 }),
  Object.freeze({ id: 'table', tab: 'Tables', label: 'Tables', max: 3 }),
  Object.freeze({ id: 'tabletop', tab: 'Tables', label: 'Table tops', max: 10 }),
  Object.freeze({ id: 'seat', tab: 'Seats', label: 'Seats', max: 10 }),
  Object.freeze({ id: 'floor', tab: 'Floor', label: 'Floor & rugs', max: 4 }),
  Object.freeze({ id: 'game', tab: 'Games', label: 'Games & music', max: 2 }),
]);

export const EVENT_SLOT_MAP = Object.freeze(Object.fromEntries(EVENT_SLOTS.map((s) => [s.id, s])));

export const EVENT_TRAY_TABS = Object.freeze([
  'Style',
  'Ceiling',
  'Banner',
  'Tables',
  'Walls',
  'Floor',
  'Seats',
  'Games',
]);

/**
 * Shipped Tiny Speck CC0 decor & game pieces available in Prep mode.
 * Every art path is verified against public/assets/.
 */
export const EVENT_PIECES = Object.freeze({
  // Ceiling centrepiece
  hanging_bulb: Object.freeze({ id: 'hanging_bulb', slot: 'ceiling_center', alsoSlots: ['ceiling_side'], label: 'Hanging bulb', desc: 'A warm hanging light bulb.', art: 'assets/decos/groddle/hanging_lightbulb@1.5x.webp', w: 28, h: 175, anchorY: 0 }),
  disco_ball: Object.freeze({ id: 'disco_ball', slot: 'ceiling_center', label: 'Disco Ball', desc: 'Turns slowly and throws soft spots of light around the room.', art: 'assets/sprites/furniture/upgrades/furniture_ceilingdeco/190@3x.webp', furClass: 'furniture_ceilingdeco', furId: '190', animated: true, w: 96, h: 148, anchorY: 0 }),
  bunting_flags: Object.freeze({ id: 'bunting_flags', slot: 'ceiling_center', label: 'Bunting Flags', desc: 'Happy bunting flags strung overhead.', art: 'assets/sprites/furniture/upgrades/furniture_ceilingdeco/458@3x.webp', w: 280, h: 92, anchorY: 0 }),
  giant_flags_1: Object.freeze({ id: 'giant_flags_1', slot: 'ceiling_center', label: 'Giant Flags', desc: 'Festive pennants for the Giants.', art: 'assets/sprites/furniture/upgrades/furniture_ceilingdeco/473@3x.webp', w: 280, h: 100, anchorY: 0 }),
  hanging_candy: Object.freeze({ id: 'hanging_candy', slot: 'ceiling_center', label: 'Hanging Candy', desc: 'Sweet hanging candy decorations.', art: 'assets/sprites/furniture/upgrades/furniture_ceilingdeco/469@3x.webp', w: 170, h: 130, anchorY: 0 }),
  crystal_pendants: Object.freeze({ id: 'crystal_pendants', slot: 'ceiling_center', label: 'Crystal Pendants', desc: 'Dangling crystal pendants.', art: 'assets/sprites/furniture/upgrades/furniture_ceilingdeco/455@3x.webp', w: 150, h: 140, anchorY: 0 }),
  origami_cranes: Object.freeze({ id: 'origami_cranes', slot: 'ceiling_center', label: 'Origami Cranes', desc: 'Paper cranes suspended on strings.', art: 'assets/sprites/furniture/upgrades/furniture_ceilingdeco/454@3x.webp', w: 165, h: 140, anchorY: 0 }),
  jars_of_flowers: Object.freeze({ id: 'jars_of_flowers', slot: 'ceiling_center', label: 'Jars of Flowers', desc: 'Hanging jars filled with bright blossoms.', art: 'assets/sprites/furniture/upgrades/furniture_ceilingdeco/453@3x.webp', w: 170, h: 140, anchorY: 0 }),
  wind_chimes: Object.freeze({ id: 'wind_chimes', slot: 'ceiling_center', label: 'Wind Chimes', desc: 'Gently swaying wind chimes.', art: 'assets/sprites/furniture/upgrades/furniture_ceilingdeco/189@3x.webp', furClass: 'furniture_ceilingdeco', furId: '189', animated: true, w: 110, h: 150, anchorY: 0 }),
  fish_mobile: Object.freeze({ id: 'fish_mobile', slot: 'ceiling_center', label: 'Fish Mobile', desc: 'Turning ceiling mobile of little fish.', art: 'assets/sprites/furniture/upgrades/furniture_ceilingdeco/154@3x.webp', furClass: 'furniture_ceilingdeco', furId: '154', animated: true, w: 160, h: 140, anchorY: 0 }),
  firebog_charms: Object.freeze({ id: 'firebog_charms', slot: 'ceiling_center', label: 'Firebog Charms', desc: 'Hanging charms from the Firebog.', art: 'assets/sprites/furniture/upgrades/furniture_ceilingdeco/379@3x.webp', furClass: 'furniture_ceilingdeco', furId: '379', animated: true, w: 175, h: 140, anchorY: 0 }),
  cat_chandelier: Object.freeze({ id: 'cat_chandelier', slot: 'ceiling_center', label: 'Cat Chandelier', desc: 'Smiling cat chandelier.', art: 'assets/sprites/furniture/upgrades/furniture_ceilinglamp/276@3x.webp', furClass: 'furniture_ceilinglamp', furId: '276', animated: true, w: 165, h: 140, anchorY: 0 }),
  firefly_jars_ceil: Object.freeze({ id: 'firefly_jars_ceil', slot: 'ceiling_center', alsoSlots: ['ceiling_side'], label: 'Firefly Jars', desc: 'Warm glowing firefly jars.', art: 'assets/sprites/furniture/upgrades/furniture_ceilinglamp/424@3x.webp', furClass: 'furniture_ceilinglamp', furId: '424', animated: true, w: 135, h: 145, anchorY: 0 }),
  octopus_chandelier: Object.freeze({ id: 'octopus_chandelier', slot: 'ceiling_center', label: 'Octopus Chandelier', desc: 'Eight-armed party chandelier.', art: 'assets/sprites/furniture/upgrades/furniture_ceilinglamp/86@3x.webp', w: 165, h: 145, anchorY: 0 }),
  glowing_stars: Object.freeze({ id: 'glowing_stars', slot: 'ceiling_center', label: 'Glowing Stars', desc: 'Large glowing ceiling stars.', art: 'assets/sprites/furniture/upgrades/furniture_ceilinglamp/85@3x.webp', w: 185, h: 90, anchorY: 0 }),
  stage_spotlight_ceil: Object.freeze({ id: 'stage_spotlight_ceil', slot: 'ceiling_center', alsoSlots: ['ceiling_side'], label: 'Stage Spotlight', desc: 'Ceiling stage spotlight.', art: 'assets/sprites/furniture/upgrades/furniture_ceilinglamp/596@3x.webp', w: 92, h: 92, anchorY: 0 }),

  // Ceiling sides
  firebog_lantern: Object.freeze({ id: 'firebog_lantern', slot: 'ceiling_side', label: 'Firebog lantern', desc: 'Warm hanging lantern.', art: 'assets/decos/groddle/lantern@4x.webp', w: 64, h: 130, anchorY: 0 }),
  jethimadh_lantern: Object.freeze({ id: 'jethimadh_lantern', slot: 'ceiling_side', label: 'Jethimadh lantern', desc: 'Tall glowing lantern.', art: 'assets/decos/groddle/jethimadh_int_lantern_1.webp', w: 72, h: 135, anchorY: 0 }),

  // Banner
  plank_banner: Object.freeze({ id: 'plank_banner', slot: 'banner', label: 'Plank Sign Banner', desc: 'Prints your event name right across the wall.', art: 'assets/decos/groddle/groddle_sign_blank_plank@2.75x.webp', w: 540, h: 120, isSign: true }),
  party_sign: Object.freeze({ id: 'party_sign', slot: 'banner', label: 'Party Sign', desc: 'Bright Party wall sign.', art: 'assets/sprites/furniture/upgrades/furniture_walldeco/605@3x.webp', w: 220, h: 110 }),
  neon_music: Object.freeze({ id: 'neon_music', slot: 'banner', label: 'Neon Music Notes', desc: 'Glowing neon music notes.', art: 'assets/sprites/furniture/upgrades/furniture_walldeco/612@3x.webp', w: 180, h: 120 }),
  neon_martini: Object.freeze({ id: 'neon_martini', slot: 'banner', label: 'Neon Martini Sign', desc: 'Glowing lounge sign.', art: 'assets/sprites/furniture/upgrades/furniture_walldeco/609@3x.webp', w: 145, h: 135 }),

  // Walls
  neon_open: Object.freeze({ id: 'neon_open', slot: 'wall', label: 'Neon Open Sign', desc: 'Classic neon open sign.', art: 'assets/sprites/furniture/upgrades/furniture_walldeco/611@3x.webp', w: 130, h: 86 }),
  lit_arrow_l: Object.freeze({ id: 'lit_arrow_l', slot: 'wall', label: 'Lit Arrow Left', desc: 'Marquee wall arrow.', art: 'assets/sprites/furniture/upgrades/furniture_walldeco/606@3x.webp', w: 120, h: 72 }),
  lit_arrow_r: Object.freeze({ id: 'lit_arrow_r', slot: 'wall', label: 'Lit Arrow Right', desc: 'Marquee wall arrow.', art: 'assets/sprites/furniture/upgrades/furniture_walldeco/607@3x.webp', w: 120, h: 72 }),
  wall_8bit_a: Object.freeze({ id: 'wall_8bit_a', slot: 'wall', label: '8-Bit Wall Art', desc: 'Retro 8-bit wall piece.', art: 'assets/sprites/furniture/upgrades/furniture_walldeco/687@3x.webp', w: 120, h: 110 }),
  wall_8bit_b: Object.freeze({ id: 'wall_8bit_b', slot: 'wall', label: '8-Bit Arcade Art', desc: 'Retro pixel wall decor.', art: 'assets/sprites/furniture/upgrades/furniture_walldeco/688@3x.webp', w: 120, h: 110 }),
  wall_spotlight: Object.freeze({ id: 'wall_spotlight', slot: 'wall', label: 'Wall Spotlight', desc: 'Focused wall spotlight.', art: 'assets/sprites/furniture/upgrades/furniture_walllamp/542@3x.webp', w: 86, h: 86 }),
  vanity_lights: Object.freeze({ id: 'vanity_lights', slot: 'wall', label: 'Vanity Lights', desc: 'Backstage bulb lights.', art: 'assets/sprites/furniture/upgrades/furniture_walllamp/600@3x.webp', w: 150, h: 54 }),

  // Tables (#2337: furClass/furId/platScale or plats let players stand on Party Hall tables just like house tables)
  long_table: Object.freeze({ id: 'long_table', slot: 'table', label: 'Long Banquet Table', desc: 'A sturdy wooden banquet table.', art: 'assets/decos/groddle/k04_table_03.webp', w: 290, h: 124, plats: Object.freeze([Object.freeze([-138, -86, 138, -86, -1])]), platScale: 1 }),
  mosaic_table: Object.freeze({ id: 'mosaic_table', slot: 'table', label: 'Mosaic Cafe Table', desc: 'Round mosaic cafe table.', art: 'assets/sprites/furniture/upgrades/furniture_table/62@3x.webp', w: 150, h: 110, furClass: 'furniture_table', furId: '62', platScale: 150 / 181 }),
  white_tablecloth: Object.freeze({ id: 'white_tablecloth', slot: 'table', label: 'White Tablecloth Table', desc: 'Dressed banquet table.', art: 'assets/sprites/furniture/upgrades/furniture_table/63@3x.webp', w: 175, h: 112, furClass: 'furniture_table', furId: '63', platScale: 175 / 229 }),
  hamburger_table: Object.freeze({ id: 'hamburger_table', slot: 'table', label: 'Hearty Hamburger Table', desc: 'Whimsical diner table.', art: 'assets/sprites/furniture/upgrades/furniture_table/534@3x.webp', w: 165, h: 108, furClass: 'furniture_table', furId: '534', platScale: 165 / 174 }),
  show_stage: Object.freeze({ id: 'show_stage', slot: 'table', label: 'Show Stage', desc: 'Center stage counter.', art: 'assets/sprites/furniture/upgrades/furniture_counter/591@3x.webp', w: 230, h: 132, furClass: 'furniture_counter', furId: '591', platScale: 230 / 235 }),
  snocone_counter: Object.freeze({ id: 'snocone_counter', slot: 'table', label: 'Sno Cone Counter', desc: 'Refreshments counter.', art: 'assets/sprites/furniture/upgrades/furniture_counter/579@3x.webp', w: 210, h: 130, furClass: 'furniture_counter', furId: '579', platScale: 210 / 281 }),
  snobunny_table: Object.freeze({ id: 'snobunny_table', slot: 'table', label: 'SnoBunny Coffee Table', desc: 'Low lounge coffee table.', art: 'assets/sprites/furniture/upgrades/furniture_coffeetable/698@3x.webp', w: 148, h: 72, furClass: 'furniture_coffeetable', furId: '698', platScale: 72 / 78 }),

  // Table tops
  chocolate_cake: Object.freeze({
    id: 'chocolate_cake',
    slot: 'tabletop',
    label: 'Party Cake',
    desc: 'Festive celebratory cake ready for guests to enjoy on the spot.',
    art: 'assets/sprites/birthday/k01_chocolatecake_01@2x.webp',
    w: 92,
    h: 74,
    refreshment: Object.freeze({ kind: 'food', verb: 'Have a slice', energy: 10, mood: 8, line: 'You enjoy a festive slice of Party Cake!' }),
  }),
  party_cheese_plate: Object.freeze({
    id: 'party_cheese_plate',
    slot: 'tabletop',
    label: 'Party Cheese Plate',
    desc: 'A savoury party cheese platter ready for guests to nibble on the spot.',
    art: 'assets/sprites/icons/cheese_plate@3x.webp',
    w: 58,
    h: 48,
    refreshment: Object.freeze({ kind: 'food', verb: 'Have a bite', energy: 8, mood: 4, line: 'You nibble from the Party Cheese Plate. Savoury!' }),
  }),
  party_pumpkin_pie: Object.freeze({
    id: 'party_pumpkin_pie',
    slot: 'tabletop',
    label: 'Party Pie',
    desc: 'Freshly sliced party pie set out for guests to enjoy on the spot.',
    art: 'assets/sprites/icons/pumpkin_pie@3x.webp',
    w: 58,
    h: 48,
    refreshment: Object.freeze({ kind: 'food', verb: 'Have a slice', energy: 10, mood: 6, line: 'You enjoy a warm slice of Party Pie.' }),
  }),
  party_bubble_tea: Object.freeze({
    id: 'party_bubble_tea',
    slot: 'tabletop',
    label: 'Party Bubble Tea',
    desc: 'Chilled bubble tea ready to sip on the spot.',
    art: 'assets/sprites/icons/bubble_tea@3x.webp',
    w: 44,
    h: 56,
    refreshment: Object.freeze({ kind: 'drink', verb: 'Have a sip', energy: 4, mood: 10, line: 'You sip a chilled Party Bubble Tea. Pop, pop!' }),
  }),
  party_daiquiri: Object.freeze({
    id: 'party_daiquiri',
    slot: 'tabletop',
    label: 'Cloudberry Punch',
    desc: 'Sparkling cloudberry party punch ready to enjoy on the spot.',
    art: 'assets/sprites/icons/cloudberry_daiquiri@3x.webp',
    w: 44,
    h: 56,
    refreshment: Object.freeze({ kind: 'drink', verb: 'Have a drink', energy: 2, mood: 12, line: 'You raise a glass of Cloudberry Punch. Cheers!' }),
  }),
  party_sno_cone: Object.freeze({
    id: 'party_sno_cone',
    slot: 'tabletop',
    label: 'Rainbow Sno Cone',
    desc: 'Frosty rainbow sno cone ready for guests to enjoy on the spot.',
    art: 'assets/sprites/icons/sno_cone_rainbow@3x.webp',
    w: 44,
    h: 56,
    refreshment: Object.freeze({ kind: 'food', verb: 'Have a treat', energy: 6, mood: 10, line: 'You enjoy a frosty Rainbow Sno Cone.' }),
  }),
  glass_candles: Object.freeze({ id: 'glass_candles', slot: 'tabletop', label: 'Glass Candles', desc: 'Glowing candle centerpiece.', art: 'assets/sprites/furniture/upgrades/furniture_tabledeco/283@3x.webp', furClass: 'furniture_tabledeco', furId: '283', animated: true, w: 68, h: 64 }),
  flower_vase: Object.freeze({ id: 'flower_vase', slot: 'tabletop', label: 'Flower Vase', desc: 'Fresh flowers in a vase.', art: 'assets/sprites/furniture/upgrades/furniture_tabledeco/121@3x.webp', w: 58, h: 74 }),
  firefly_jar: Object.freeze({ id: 'firefly_jar', slot: 'tabletop', label: 'Firefly Jar', desc: 'Tabletop firefly jar.', art: 'assets/sprites/furniture/upgrades/furniture_tabledeco/423@3x.webp', furClass: 'furniture_tabledeco', furId: '423', animated: true, w: 56, h: 66 }),
  wine_glass: Object.freeze({
    id: 'wine_glass',
    slot: 'tabletop',
    label: 'Party Glass',
    desc: 'Tall party glass ready for a celebratory toast.',
    art: 'assets/decos/groddle/k04_wineglass_01.webp',
    w: 34,
    h: 52,
    refreshment: Object.freeze({ kind: 'drink', verb: 'Toast', energy: 0, mood: 8, line: 'You raise a Party Glass in a toast. Cheers!' }),
  }),

  // Seats
  bistro_chair: Object.freeze({ id: 'bistro_chair', slot: 'seat', label: 'Heart Bistro Chair', desc: 'Wrought-iron cafe chair.', art: 'assets/sprites/furniture/upgrades/furniture_chair/27@3x.webp', w: 72, h: 112 }),
  theater_chairs: Object.freeze({ id: 'theater_chairs', slot: 'seat', label: 'Theater Chairs', desc: 'Row of cushioned theater chairs.', art: 'assets/sprites/furniture/upgrades/furniture_bench/580@3x.webp', w: 185, h: 116 }),
  game_couch: Object.freeze({ id: 'game_couch', slot: 'seat', label: 'Game Controller Couch', desc: 'Plush retro controller sofa.', art: 'assets/sprites/furniture/upgrades/furniture_sofa/692@3x.webp', w: 225, h: 112 }),
  beanbag_a: Object.freeze({ id: 'beanbag_a', slot: 'seat', label: 'Cosy Beanbag', desc: 'Squishy lounge seat.', art: 'assets/sprites/furniture/upgrades/furniture_armchair/240@3x.webp', w: 108, h: 92 }),
  beanbag_b: Object.freeze({ id: 'beanbag_b', slot: 'seat', label: 'Plush Armchair', desc: 'Warm tufted armchair.', art: 'assets/sprites/furniture/upgrades/furniture_armchair/241@3x.webp', w: 110, h: 104 }),
  donut_seat: Object.freeze({ id: 'donut_seat', slot: 'seat', label: 'Donut Seat', desc: 'Frosted donut stool.', art: 'assets/sprites/furniture/upgrades/furniture_stool/525@3x.webp', w: 86, h: 66 }),
  lobby_sofa: Object.freeze({ id: 'lobby_sofa', slot: 'seat', label: 'Round Lobby Sofa', desc: 'Curved conversation sofa.', art: 'assets/sprites/furniture/upgrades/furniture_loveseat/582@3x.webp', w: 175, h: 104 }),

  // Floor
  fireworks_rug: Object.freeze({ id: 'fireworks_rug', slot: 'floor', label: 'Blue Fireworks Rug', desc: 'Festive patterned rug.', art: 'assets/sprites/furniture/upgrades/furniture_rug/134@3x.webp', w: 320, h: 62, isRug: true }),
  retro_rug: Object.freeze({ id: 'retro_rug', slot: 'floor', label: 'Retro Squares Rug', desc: 'Bold geometric floor rug.', art: 'assets/sprites/furniture/upgrades/furniture_rug/132@3x.webp', w: 320, h: 62, isRug: true }),
  quoin_rug: Object.freeze({ id: 'quoin_rug', slot: 'floor', label: 'Quoin Rug', desc: 'Bright quoin floor rug.', art: 'assets/sprites/furniture/upgrades/furniture_rug/678@3x.webp', w: 310, h: 62, isRug: true }),
  standing_spotlight: Object.freeze({ id: 'standing_spotlight', slot: 'floor', label: 'Standing Stage Spotlight', desc: 'Tall tripod spotlight.', art: 'assets/sprites/furniture/upgrades/furniture_floorlamp/597@3x.webp', w: 106, h: 196 }),
  floor_spotlight: Object.freeze({ id: 'floor_spotlight', slot: 'floor', label: 'Floor Stage Spotlight', desc: 'Low angled stage light.', art: 'assets/sprites/furniture/upgrades/furniture_floorlamp/598@3x.webp', w: 94, h: 98 }),
  liquid_rainbow: Object.freeze({ id: 'liquid_rainbow', slot: 'floor', label: 'Liquid Rainbow Lamp', desc: 'Tall glowing rainbow lamp.', art: 'assets/sprites/furniture/upgrades/furniture_floorlamp/483@3x.webp', w: 72, h: 178 }),
  podium: Object.freeze({ id: 'podium', slot: 'floor', label: 'Speaker Podium', desc: 'Wooden speaker podium for meetings.', art: 'assets/sprites/furniture/upgrades/furniture_roomdeco/553@3x.webp', w: 98, h: 148 }),
  pillar: Object.freeze({ id: 'pillar', slot: 'floor', label: 'Majestic Pillar', desc: 'Decorative room pillar.', art: 'assets/sprites/furniture/upgrades/furniture_roomdeco/311@3x.webp', w: 94, h: 255 }),

  // Games & music
  house_radio: Object.freeze({ id: 'house_radio', slot: 'game', label: 'House Radio', desc: 'Shared party music player. Host and co-host can lock it.', art: 'assets/sprites/furniture/furniture_house_radio@3x.webp', w: 74, h: 82, isGame: 'radio' }),
  race_dispenser: Object.freeze({ id: 'race_dispenser', slot: 'game', label: 'Race Ticket Dispenser', desc: 'Start ticket races right from the event room.', art: 'assets/sprites/races/race_ticket_dispenser@3x.webp', w: 86, h: 138, isGame: 'race' }),
  crown_teleporter: Object.freeze({ id: 'crown_teleporter', slot: 'game', label: 'Crown Game Teleporter', desc: 'Launch Game of Crowns or Math Mayhem from the room.', art: 'assets/decos/groddle/crown_game_teleporter@1.5x.webp', w: 120, h: 170, isGame: 'crowns' }),
});

/** Return all pieces eligible for a slot id. */
export function piecesForSlot(slotId) {
  return Object.values(EVENT_PIECES).filter((p) => p.slot === slotId || (Array.isArray(p.alsoSlots) && p.alsoSlots.includes(slotId)));
}

/** 14 Styles (6 decorated rooms + 8 Glitch Party Space venues). */
export const EVENT_STYLES = Object.freeze([
  Object.freeze({
    id: 'birthday',
    label: 'Birthday',
    venue: 'staff_room',
    summary: 'Dark staff room with hanging bulbs, lanterns, banquet table, cake and radio.',
    thumb: 'assets/sprites/birthday/k01_chocolatecake_01@2x.webp',
    accent: '#59336e',
    swatches: null,
    starterDecor: Object.freeze([
      Object.freeze({ slot: 'ceiling_center', piece: 'hanging_bulb', x: 0 }),
      Object.freeze({ slot: 'ceiling_side', piece: 'firebog_lantern', x: -240 }),
      Object.freeze({ slot: 'ceiling_side', piece: 'firebog_lantern', x: 240 }),
      Object.freeze({ slot: 'banner', piece: 'plank_banner', x: 0 }),
      Object.freeze({ slot: 'floor', piece: 'fireworks_rug', x: 0 }),
      Object.freeze({ slot: 'table', piece: 'long_table', x: -110 }),
      Object.freeze({ slot: 'table', piece: 'long_table', x: 160 }),
      Object.freeze({ slot: 'tabletop', piece: 'chocolate_cake', x: 10 }),
      Object.freeze({ slot: 'tabletop', piece: 'glass_candles', x: -130 }),
      Object.freeze({ slot: 'tabletop', piece: 'glass_candles', x: 170 }),
      Object.freeze({ slot: 'game', piece: 'house_radio', x: -240 }),
    ]),
  }),
  Object.freeze({
    id: 'disco',
    label: 'Disco',
    venue: 'party_hall',
    summary: 'Spinning Disco Ball, stage spotlights, Neon Music Notes, Show Stage, radio, and a preloaded refreshments counter.',
    thumb: 'assets/sprites/furniture/upgrades/furniture_ceilingdeco/190@3x.webp',
    accent: '#23274d',
    swatches: Object.freeze({ wall: 'black_dots', floor: 'dark_dance', ceiling: 'night_sky' }),
    starterDecor: Object.freeze([
      Object.freeze({ slot: 'ceiling_center', piece: 'disco_ball', x: 0 }),
      Object.freeze({ slot: 'ceiling_side', piece: 'stage_spotlight_ceil', x: -340 }),
      Object.freeze({ slot: 'ceiling_side', piece: 'stage_spotlight_ceil', x: 340 }),
      Object.freeze({ slot: 'banner', piece: 'neon_music', x: 0 }),
      Object.freeze({ slot: 'wall', piece: 'vanity_lights', x: -420 }),
      Object.freeze({ slot: 'wall', piece: 'vanity_lights', x: 420 }),
      Object.freeze({ slot: 'floor', piece: 'fireworks_rug', x: 0 }),
      Object.freeze({ slot: 'floor', piece: 'standing_spotlight', x: -480 }),
      Object.freeze({ slot: 'floor', piece: 'standing_spotlight', x: 480 }),
      Object.freeze({ slot: 'table', piece: 'show_stage', x: 0 }),
      Object.freeze({ slot: 'table', piece: 'snocone_counter', x: 300 }),
      Object.freeze({ slot: 'tabletop', piece: 'party_cheese_plate', x: 235 }),
      Object.freeze({ slot: 'tabletop', piece: 'party_pumpkin_pie', x: 280 }),
      Object.freeze({ slot: 'tabletop', piece: 'party_bubble_tea', x: 325 }),
      Object.freeze({ slot: 'tabletop', piece: 'party_daiquiri', x: 365 }),
      Object.freeze({ slot: 'game', piece: 'house_radio', x: -260 }),
    ]),
  }),
  Object.freeze({
    id: 'garden',
    label: 'Garden party',
    venue: 'party_hall',
    summary: 'Happy Bunting Flags, Jars of Flowers, Mosaic Cafe tables and Heart Bistro chairs.',
    thumb: 'assets/sprites/furniture/upgrades/furniture_ceilingdeco/458@3x.webp',
    accent: '#4a773c',
    swatches: Object.freeze({ wall: 'cream_stripes', floor: 'meadow_grass', ceiling: 'warm_plaster' }),
    starterDecor: Object.freeze([
      Object.freeze({ slot: 'ceiling_center', piece: 'bunting_flags', x: 0 }),
      Object.freeze({ slot: 'ceiling_side', piece: 'firefly_jars_ceil', x: -360 }),
      Object.freeze({ slot: 'ceiling_side', piece: 'firefly_jars_ceil', x: 360 }),
      Object.freeze({ slot: 'banner', piece: 'plank_banner', x: 0 }),
      Object.freeze({ slot: 'table', piece: 'mosaic_table', x: -230 }),
      Object.freeze({ slot: 'table', piece: 'mosaic_table', x: 230 }),
      Object.freeze({ slot: 'tabletop', piece: 'flower_vase', x: -230 }),
      Object.freeze({ slot: 'tabletop', piece: 'flower_vase', x: 230 }),
      Object.freeze({ slot: 'seat', piece: 'bistro_chair', x: -340 }),
      Object.freeze({ slot: 'seat', piece: 'bistro_chair', x: -120 }),
      Object.freeze({ slot: 'seat', piece: 'bistro_chair', x: 120 }),
      Object.freeze({ slot: 'seat', piece: 'bistro_chair', x: 340 }),
      Object.freeze({ slot: 'game', piece: 'house_radio', x: 520 }),
    ]),
  }),
  Object.freeze({
    id: 'meeting',
    label: 'Meeting',
    venue: 'party_hall',
    summary: 'Speaker podium, theater chair rows, and a plank sign printed with your meeting name.',
    thumb: 'assets/sprites/furniture/upgrades/furniture_roomdeco/553@3x.webp',
    accent: '#394c66',
    swatches: Object.freeze({ wall: 'slate_panels', floor: 'oak_planks', ceiling: 'warm_plaster' }),
    starterDecor: Object.freeze([
      Object.freeze({ slot: 'ceiling_center', piece: 'glowing_stars', x: 0 }),
      Object.freeze({ slot: 'ceiling_side', piece: 'hanging_bulb', x: -360 }),
      Object.freeze({ slot: 'ceiling_side', piece: 'hanging_bulb', x: 360 }),
      Object.freeze({ slot: 'banner', piece: 'plank_banner', x: 0 }),
      Object.freeze({ slot: 'floor', piece: 'podium', x: -360 }),
      Object.freeze({ slot: 'floor', piece: 'retro_rug', x: 140 }),
      Object.freeze({ slot: 'seat', piece: 'theater_chairs', x: 40 }),
      Object.freeze({ slot: 'seat', piece: 'theater_chairs', x: 280 }),
      Object.freeze({ slot: 'seat', piece: 'theater_chairs', x: 520 }),
    ]),
  }),
  Object.freeze({
    id: 'games',
    label: 'Game night',
    venue: 'party_hall',
    summary: 'Giant Flags, Race Ticket Dispenser, Crown Game Teleporter, Game Couch and 8-bit art.',
    thumb: 'assets/sprites/furniture/upgrades/furniture_sofa/692@3x.webp',
    accent: '#303475',
    swatches: Object.freeze({ wall: 'arcade_indigo', floor: 'checker_hall', ceiling: 'night_sky' }),
    starterDecor: Object.freeze([
      Object.freeze({ slot: 'ceiling_center', piece: 'giant_flags_1', x: 0 }),
      Object.freeze({ slot: 'banner', piece: 'party_sign', x: 0 }),
      Object.freeze({ slot: 'wall', piece: 'wall_8bit_a', x: -420 }),
      Object.freeze({ slot: 'wall', piece: 'wall_8bit_b', x: 420 }),
      Object.freeze({ slot: 'floor', piece: 'quoin_rug', x: 0 }),
      Object.freeze({ slot: 'seat', piece: 'game_couch', x: 0 }),
      Object.freeze({ slot: 'game', piece: 'race_dispenser', x: -360 }),
      Object.freeze({ slot: 'game', piece: 'crown_teleporter', x: 380 }),
    ]),
  }),
  Object.freeze({
    id: 'cosy',
    label: 'Cosy',
    venue: 'party_hall',
    summary: 'Firebog Hanging Charms, Firefly Jars, plush armchairs and warm Glass Candles.',
    thumb: 'assets/sprites/furniture/upgrades/furniture_ceilingdeco/379@3x.webp',
    accent: '#6e452b',
    swatches: Object.freeze({ wall: 'warm_timber', floor: 'oak_planks', ceiling: 'beam_wood' }),
    starterDecor: Object.freeze([
      Object.freeze({ slot: 'ceiling_center', piece: 'firebog_charms', x: 0 }),
      Object.freeze({ slot: 'ceiling_side', piece: 'firefly_jars_ceil', x: -340 }),
      Object.freeze({ slot: 'ceiling_side', piece: 'firefly_jars_ceil', x: 340 }),
      Object.freeze({ slot: 'banner', piece: 'plank_banner', x: 0 }),
      Object.freeze({ slot: 'floor', piece: 'retro_rug', x: 0 }),
      Object.freeze({ slot: 'table', piece: 'snobunny_table', x: 0 }),
      Object.freeze({ slot: 'tabletop', piece: 'glass_candles', x: -24 }),
      Object.freeze({ slot: 'tabletop', piece: 'firefly_jar', x: 28 }),
      Object.freeze({ slot: 'seat', piece: 'beanbag_b', x: -210 }),
      Object.freeze({ slot: 'seat', piece: 'beanbag_b', x: 210 }),
      Object.freeze({ slot: 'game', piece: 'house_radio', x: 470 }),
    ]),
  }),
  // 8 classic Glitch Party Spaces
  ...Object.values(PARTY_SPACES).map((sp) => Object.freeze({
    id: sp.id,
    label: sp.label,
    venue: sp.id,
    summary: sp.desc,
    thumb: `assets/sprites/icons/party_pack_${sp.id === 'moon' ? 'toxic_moon' : sp.id === 'mazzala' ? 'mazzala_gala' : sp.id === 'rainbow' ? 'double_rainbow' : sp.id === 'pitchen' ? 'pitchen_lilliputt' : sp.id === 'nylon' ? 'nylon_phool' : sp.id === 'val_holla' ? 'val_holla' : sp.id === 'aquarius' ? 'aquarius' : 'winter_wingding'}@3x.webp`,
    accent: '#3e546b',
    swatches: null,
    starterDecor: Object.freeze([]),
    isGlitchVenue: true,
  })),
]);

export const EVENT_STYLE_MAP = Object.freeze(Object.fromEntries(EVENT_STYLES.map((s) => [s.id, s])));

export const HOST_EVENT_TEXT = Object.freeze({
  labTag: 'Lab Beta',
  planTitle: 'Host an event',
  planLead: 'Plan it, get the room ready, then send the invite. The event starts when enough guests come.',
  sizeUsual: 'Usual size',
  sizeWide: 'Wide',
  sizeNote: 'The wide hall is half as long again. The same price, and still up to 30 guests.',
  unfilledNote: 'Not enough guests in time? Your currants come back automatically, and the room and decor wait for another try.',
  prepBanner: 'Getting the room ready',
  prepSub: (minsLeft) => `Only you can see this room · held for ${Math.max(1, Math.round(minsLeft))} more minute${Math.round(minsLeft) === 1 ? '' : 's'}`,
  prepPhoneNote: 'Get the room ready on a computer, or send invites now with the style as it is.',
  waitingPill: (have, need, mmss) => `Waiting for guests · ${have} of ${need} · ${mmss} left`,
  doorsOpenTitle: 'Doors open!',
  doorsOpenSub: 'Enough guests are in. The party clock has started!',
  warning5: '5 minutes left! Anyone can extend the party at the Party ATM.',
  warning1: '1 minute left in this event.',
  overTitle: 'Thanks for coming!',
  overEnded: 'The event clock finished and everyone headed back to Ur.',
  overHostEnded: 'The host wrapped up the event. Thanks for stopping by!',
  overClosed: 'This event was closed by a moderator.',
  overUnfilled: (currants) => currants > 0
    ? `Not enough guests this time. Your ${currants.toLocaleString('en-US')} currants are back.`
    : 'Not enough guests this time. Your plan and decor are saved for another try.',
  fullRefusal: 'This event is full.',
  kickedRefusal: 'You cannot rejoin this event.',
  blockedRefusal: "This event isn't open to you.",
  overRefusal: 'This event has already ended.',
  leaveAsk: 'Leave this event? You can come right back while it is running.',
  noMapRoutes: 'Event rooms have no map routes. Take the exit door or click Leave.',
  atmTitle: 'Party ATM',
  atmQuestion: 'Would you like to extend the party timer?',
  atmNote: 'Any guest can put currants in. The party can run 3 hours at most.',
  atmOk: 'Party on, Wayne.',
  atmMax: 'This event has already reached the 3-hour limit.',
  soloPracticeNote: 'Solo practice run: uses solo currants and invites stand-in guests (Amp, Bumbishfish, Lily Linguistic, Juju Bandit).',
  refreshmentPrep: 'Refreshments open for guests as soon as invites go out.',
  refreshmentSub: 'Party refreshment (enjoy on the spot)',
  refreshmentSubPrep: 'Ready for guests once invites go out',
  refreshmentEnjoyed: 'Enjoyed!',
  refreshmentTooltip: 'Complimentary party refreshment (enjoyed on the spot, not packed)',
  refreshmentTaken: (label) => `You already had a serving of ${label}. Save some for the other guests!`,
  refreshmentFull: 'You are comfortably full of party refreshments!',
});

/** Max complimentary refreshment servings one guest may enjoy during a single event (#1509). */
export const EVENT_REFRESHMENT_MAX_SERVINGS = 3;

/** Whether a decor piece id is an interactive party refreshment. */
export function isRefreshmentPiece(pieceId) {
  return Boolean(EVENT_PIECES[String(pieceId || '')]?.refreshment);
}

/** The event a guest's refreshment servings are counted against (the key prefix of eventRefreshmentKey). */
export function eventRefreshmentScope(ev) {
  return String(ev?.id || ev?.code || ev?.street || 'ev');
}

/** Stable per-event key for one placed refreshment dish. */
export function eventRefreshmentKey(ev, row, idx) {
  return `${eventRefreshmentScope(ev)}:${Math.max(0, Math.floor(Number(idx) || 0))}:${String(row?.piece || '')}`;
}

/** Saved refreshment servings older than this are dropped whatever the event did. */
export const EVENT_REFRESHMENT_KEEP_MS = 24 * 60 * 60 * 1000;
/** At most this many events' servings stay in the save (newest first). */
export const EVENT_REFRESHMENT_SAVED_EVENTS = 40;
const REFRESHMENT_OVER_GRACE_MS = 10 * 60 * 1000;
const REFRESHMENT_MAX_KEYS = 24;

/**
 * Whether a guest's servings record { at, startedAt } belongs to an event that must be over by `now`:
 * a run lasts EVENT_MAX_TOTAL_MINUTES at most from its start (ATM included), and the doors open at
 * most the longest fill window after the first serving was enjoyed while guests gathered.
 */
export function refreshmentRecordOver(rec, now = Date.now()) {
  const at = Number(rec?.at) || 0;
  if (!(at > 0)) return true;
  if (now - at > EVENT_REFRESHMENT_KEEP_MS) return true;
  const startedAt = Number(rec?.startedAt) || 0;
  const latestStart = startedAt > 0 ? startedAt : at + Math.max(...EVENT_FILL_OPTIONS) * 60 * 1000;
  return now > latestStart + EVENT_MAX_TOTAL_MINUTES * 60 * 1000 + REFRESHMENT_OVER_GRACE_MS;
}

function cleanRefreshmentKeys(id, keys) {
  const out = [];
  for (const k of keys || []) {
    if (typeof k !== 'string' || k.length > 160 || !k.startsWith(`${id}:`) || out.includes(k)) continue;
    out.push(k);
    if (out.length >= REFRESHMENT_MAX_KEYS) break;
  }
  return out;
}

/**
 * The servings a guest has enjoyed, for the player save: [{ id, keys, at, startedAt? }], one per event
 * still running, newest first, capped. `map` is eventScope -> { keys: Set, at, startedAt }.
 */
export function saveTakenRefreshments(map, now = Date.now()) {
  const events = [];
  for (const [id, rec] of map || []) {
    const keys = cleanRefreshmentKeys(id, rec?.keys);
    if (!keys.length) continue;
    const out = { id: String(id), keys, at: Math.floor(Number(rec?.at) > 0 ? Number(rec.at) : now) };
    if (Number(rec?.startedAt) > 0) out.startedAt = Math.floor(Number(rec.startedAt));
    if (refreshmentRecordOver(out, now)) continue;
    events.push(out);
  }
  events.sort((a, b) => b.at - a.at);
  return events.slice(0, EVENT_REFRESHMENT_SAVED_EVENTS);
}

/** Read the saved servings back (see saveTakenRefreshments): a Map eventScope -> { keys: Set, at, startedAt }. */
export function loadTakenRefreshments(list, now = Date.now()) {
  const map = new Map();
  if (!Array.isArray(list)) return map;
  for (const raw of list.slice(0, EVENT_REFRESHMENT_SAVED_EVENTS * 2)) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String(raw.id ?? '');
    if (!id || id.length > 80 || map.has(id)) continue;
    const keys = cleanRefreshmentKeys(id, Array.isArray(raw.keys) ? raw.keys : []);
    if (!keys.length) continue;
    const at = Number(raw.at);
    const rec = {
      keys: new Set(keys),
      at: Number.isFinite(at) && at > 0 ? Math.min(Math.floor(at), now) : now,
      startedAt: Number(raw.startedAt) > 0 ? Math.floor(Number(raw.startedAt)) : 0,
    };
    if (refreshmentRecordOver(rec, now)) continue;
    map.set(id, rec);
  }
  return map;
}

/**
 * Pure exploit-safe check for enjoying a party refreshment on the spot (#1509):
 * - Only available while guests are gathering or the event is running.
 * - Strictly party-scoped: at most once per dish AND at most EVENT_REFRESHMENT_MAX_SERVINGS per event.
 * - Never grants inventory items, currants, or iMG.
 */
export function mayEnjoyRefreshment(ev, row, idx, takenSet = null) {
  const def = EVENT_PIECES[String(row?.piece || '')];
  if (!ev || !def?.refreshment) return { ok: false, why: 'invalid', text: '' };
  if (ev.phase !== 'gathering' && ev.phase !== 'running') {
    return { ok: false, why: 'prep', text: HOST_EVENT_TEXT.refreshmentPrep };
  }
  const key = eventRefreshmentKey(ev, row, idx);
  if (takenSet?.has?.(key)) {
    return { ok: false, why: 'taken', text: HOST_EVENT_TEXT.refreshmentTaken(def.label) };
  }
  if ((takenSet?.size || 0) >= EVENT_REFRESHMENT_MAX_SERVINGS) {
    return { ok: false, why: 'full', text: HOST_EVENT_TEXT.refreshmentFull };
  }
  return { ok: true, key, label: def.label, refreshment: def.refreshment };
}

/**
 * Enjoy one complimentary refreshment on the spot: marks it taken in `takenSet` and applies
 * a modest clamped energy/mood boost to `pc` (if provided). Never adds items to inventory,
 * never awards iMG/XP, and never awards currants.
 */
export function consumeEventRefreshment(ev, row, idx, takenSet, pc = null) {
  const check = mayEnjoyRefreshment(ev, row, idx, takenSet);
  if (!check.ok) return { ...check, energyGain: 0, moodGain: 0, grantedItems: 0 };
  if (takenSet?.add) takenSet.add(check.key);
  const ref = check.refreshment;
  let energyGain = 0;
  let moodGain = 0;
  if (pc && typeof pc === 'object') {
    // G970: through the gain door (metabolics_add_*), capped at the tank like every other gain.
    if (ref.energy > 0 && Number.isFinite(Number(pc.energy))) {
      energyGain = Math.max(0, Math.round(gainMetabolic(pc, 'energy', ref.energy)));
    }
    if (ref.mood > 0 && Number.isFinite(Number(pc.mood))) {
      moodGain = Math.max(0, Math.round(gainMetabolic(pc, 'mood', ref.mood)));
    }
  }
  return {
    ok: true,
    key: check.key,
    label: check.label,
    kind: ref.kind,
    line: ref.line,
    energyGain,
    moodGain,
    grantedItems: 0,
  };
}

export function isHostEventStreetTsid(tsid) {
  return tsid === EVENT_STAFF_TSID || tsid === EVENT_HALL_TSID;
}

export function isHostEventMpStreet(street) {
  return typeof street === 'string' && street.startsWith(EVENT_STREET_PREFIX);
}

/** Return the cost in currants for hosting an event of `lengthMinutes` in `styleId`. */
export function eventCost(styleId, lengthMinutes, { free = false } = {}) {
  if (free) return 0;
  const style = EVENT_STYLE_MAP[styleId] || EVENT_STYLE_MAP.birthday;
  const venue = EVENT_VENUES[style.venue] || EVENT_VENUES.party_hall;
  const table = venue.quoinVenue ? EVENT_PRICES.quoin : EVENT_PRICES.standard;
  return table[lengthMinutes] ?? table[30];
}

/** Return the ATM extension cost in currants for adding `addMinutes` (10 or 30). */
export function eventAtmCost(styleId, addMinutes) {
  const style = EVENT_STYLE_MAP[styleId] || EVENT_STYLE_MAP.birthday;
  const venue = EVENT_VENUES[style.venue] || EVENT_VENUES.party_hall;
  const table = venue.quoinVenue ? EVENT_PRICES.atmQuoin : EVENT_PRICES.atmStandard;
  return table[addMinutes] ?? null;
}

/** Strip markup/control chars and collapse whitespace. */
export function cleanEventText(raw, maxLen) {
  return untag(String(raw || '').replace(/[\u0000-\u001f\u007f]/g, ''))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function defaultEventTitle(kindId, hostName, honoreeName = '') {
  const kind = EVENT_KIND_MAP[kindId] || EVENT_KIND_MAP.together;
  const who = cleanEventText(kind.asksHonoree && honoreeName ? honoreeName : hostName, 22) || 'Glitch';
  const poss = who.endsWith('s') || who.endsWith('S') ? `${who}'` : `${who}'s`;
  return cleanEventText(`${poss} ${kind.noun}`, EVENT_TITLE_MAX);
}

/** A style's starting pieces over the wide hall: each half as far out again, with what stands on or at a table kept by it. */
export function spreadStarterDecor(list) {
  const tables = list.filter((r) => r.slot === 'table');
  return list.map((row) => {
    const near = ['tabletop', 'seat'].includes(row.slot)
      ? tables.filter((t) => Math.abs(t.x - row.x) <= 260).sort((a, b) => Math.abs(a.x - row.x) - Math.abs(b.x - row.x))[0]
      : null;
    return { ...row, x: Math.round(near ? row.x + near.x * 0.5 : row.x * 1.5) };
  });
}

/** Normalize and clamp a decor list ({ slot, piece, x }[]) plus optional Party Hall swatches and its size. */
export function normalizeEventDecor(raw, styleId = 'birthday') {
  const style = EVENT_STYLE_MAP[styleId] || EVENT_STYLE_MAP.birthday;
  const venue = EVENT_VENUES[style.venue] || EVENT_VENUES.party_hall;
  const size = venue.id === 'party_hall' && raw?.size === 'wide' ? 'wide' : '';
  const starter = size ? spreadStarterDecor(style.starterDecor) : style.starterDecor;
  const list = Array.isArray(raw?.pieces) ? raw.pieces : Array.isArray(raw) ? raw : starter;
  const { halfW } = eventRoom({ venue: venue.id, decor: { size } });
  const perSlot = {};
  const pieces = [];
  for (const row of list) {
    if (pieces.length >= EVENT_MAX_DECOR) break;
    if (!row || typeof row !== 'object') continue;
    const slot = String(row.slot || '');
    const slotDef = EVENT_SLOT_MAP[slot];
    const pieceDef = EVENT_PIECES[String(row.piece || '')];
    if (!slotDef || !pieceDef) continue;
    if (pieceDef.slot !== slot && !(Array.isArray(pieceDef.alsoSlots) && pieceDef.alsoSlots.includes(slot))) continue;
    if (!venue.fullDecor && !['floor', 'seat', 'table', 'game'].includes(slot)) continue;
    const n = perSlot[slot] || 0;
    if (n >= slotDef.max) continue;
    perSlot[slot] = n + 1;
    const limit = decorXLimit({ venue: venue.id, decor: { size } }, pieceDef);
    const x = Math.max(-limit, Math.min(limit, Math.round(Number(row.x) || 0)));
    pieces.push(row.flip === true && !pieceDef.isSign ? { slot, piece: pieceDef.id, x, flip: true } : { slot, piece: pieceDef.id, x });
  }
  let swatches = null;
  if (venue.swatches) {
    const def = style.swatches || { wall: 'cream_stripes', floor: 'oak_planks', ceiling: 'warm_plaster' };
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) && raw.swatches ? raw.swatches : def;
    const pick = (k) => EVENT_HALL_SWATCHES[k].some((s) => s.id === src?.[k]) ? src[k] : def[k];
    swatches = { wall: pick('wall'), floor: pick('floor'), ceiling: pick('ceiling') };
  }
  return size ? { pieces, swatches, size } : { pieces, swatches };
}

/** Validate a Host an Event plan before payment/creation. */
export function validateEventPlan(plan = {}, { free = false } = {}) {
  const kind = EVENT_KIND_MAP[plan.kind] ? plan.kind : 'together';
  const styleId = EVENT_STYLE_MAP[plan.style] ? plan.style : EVENT_KIND_MAP[kind].defaultStyle;
  const style = EVENT_STYLE_MAP[styleId];
  const venue = EVENT_VENUES[style.venue] || EVENT_VENUES.party_hall;
  const title = cleanEventText(plan.title, EVENT_TITLE_MAX);
  if (title.length < EVENT_TITLE_MIN) {
    return { ok: false, error: `Give your event a name (${EVENT_TITLE_MIN} to ${EVENT_TITLE_MAX} characters).` };
  }
  const message = cleanEventText(plan.message, EVENT_MESSAGE_MAX);
  const honoreeName = kind === 'birthday' ? cleanEventText(plan.honoreeName, 32) : '';
  const lengthMinutes = EVENT_LENGTH_OPTIONS.includes(Number(plan.lengthMinutes)) ? Number(plan.lengthMinutes) : 30;
  const fillMinutes = EVENT_FILL_OPTIONS.includes(Number(plan.fillMinutes)) ? Number(plan.fillMinutes) : 15;
  const maxNeeded = Math.min(EVENT_MIN_GUESTS_MAX, Math.max(1, venue.capacity - 1));
  const minGuests = Math.max(EVENT_MIN_GUESTS_MIN, Math.min(maxNeeded, Math.round(Number(plan.minGuests) || 3)));
  const invite = plan.invite === 'link' ? 'link' : 'everyone';
  const cost = eventCost(styleId, lengthMinutes, { free });
  // I1335: `wide` is the plan's choice of hall; decor kept from an earlier try carries its own.
  const decor = normalizeEventDecor(plan.wide ? { ...(plan.decor || {}), size: 'wide' } : plan.decor, styleId);
  return {
    ok: true,
    plan: {
      kind,
      style: styleId,
      venue: venue.id,
      capacity: venue.capacity,
      title,
      message,
      honoreeName,
      lengthMinutes,
      fillMinutes,
      minGuests,
      invite,
      cost,
      decor,
    },
  };
}

/** Count eligible guests toward the minimum (inside + online coming, never counting host). */
export function eventGuestCounts(ev) {
  if (!ev) return { have: 0, need: 1, inside: 0, coming: 0, ready: false };
  const hostId = Number(ev.hostId || 0);
  const insideSet = new Set();
  for (const g of ev.guests || []) {
    const id = Number(g.id || 0);
    if (id > 0 && id !== hostId) insideSet.add(id);
  }
  const comingSet = new Set();
  for (const g of ev.coming || []) {
    const id = Number(g.id || 0);
    if (id > 0 && id !== hostId && !insideSet.has(id)) comingSet.add(id);
  }
  const need = Math.max(1, Number(ev.minGuests || ev.need || 1));
  const have = insideSet.size + comingSet.size;
  return { have, need, inside: insideSet.size, coming: comingSet.size, ready: have >= need };
}

export function formatEventCountdown(ms) {
  const totalSec = Math.max(0, Math.ceil(Number(ms || 0) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function eventShareUrl(code, origin = 'https://groddleafternoon.com') {
  const clean = String(code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 12);
  const base = String(origin || 'https://groddleafternoon.com').replace(/\/$/, '');
  return `${base}/play/online/#event=${clean}`;
}

/**
 * The way out of the Party Hall and the Event Room: Tiny Speck's own party space door (Mazza'la Gala's). Its middle is
 * `x` from the room's left, its foot `lift` over the floor. The street carries it, and the feature draws it again
 * on its own wall, which covers the street's picture.
 */
export const EVENT_DOOR = Object.freeze({ sprite: 'door_asset_interior1', x: 160, lift: 3, w: 112, h: 162 });

/** Parse #event=<CODE> from a URL hash. */
export function eventCodeFromHash(hash = '') {
  const m = String(hash || '').match(/^#event=([A-Za-z0-9]{4,12})$/i);
  return m ? m[1].toUpperCase() : '';
}

/* ------------------------------------------------------------------ */
/* Street JSON builders (build-rebuilt-rooms.mjs)                     */
/* ------------------------------------------------------------------ */

export function eventStaffStreet() {
  const b = EVENT_STAFF_BOUNDS;
  const W = b.r - b.l;
  const H = b.b - b.t;
  const y = INTERROGATION_FLOOR_Y;
  const platforms = [
    { id: 'ev_staff_floor', x1: b.l, y1: y, x2: b.r, y2: y, pc_perm: -1, item_perm: -1 },
    { id: 'ev_staff_ceiling', x1: b.l, y1: EVENT_STAFF_CEILING_Y, x2: b.r, y2: EVENT_STAFF_CEILING_Y, pc_perm: 1, item_perm: 1 },
  ];
  const barriers = [
    { id: 'ev_staff_wall_l', x: b.l + 40, y: b.t, h: y - b.t, pc_perm: null },
    { id: 'ev_staff_wall_r', x: b.r - 40, y: b.t, h: y - b.t, pc_perm: null },
  ];
  const layers = [
    {
      id: 'T_ev_staff_mid',
      name: 'middleground',
      z: 0,
      w: W,
      h: H,
      decos: [
        {
          id: 'ev_staff_door',
          sprite: EVENT_DOOR.sprite,
          // In the layer's own px, as every T_ layer is drawn: from its left and top, not the street's.
          x: EVENT_DOOR.x,
          y: y - EVENT_DOOR.lift - b.t,
          w: EVENT_DOOR.w,
          h: EVENT_DOOR.h,
          z: 20,
          r: 0,
        },
      ],
    },
  ];
  const decoCount = layers.reduce((n, l) => n + l.decos.length, 0);
  return {
    source: "ours: Host an Event Staff Room (1080 x 1296 dark-room shell, Testers' Lab Beta)",
    reconstructed: true,
    tsid: EVENT_STAFF_TSID,
    label: 'Event Room',
    hubId: '67',
    hubName: '',
    swf_file: 'bldg_int_bhall.swf,groddle1.swf,newxp_misc.swf',
    bounds: { ...b },
    platforms,
    layers,
    signposts: [],
    doors: [],
    barriers,
    stats: {
      platformCount: platforms.length,
      layerCount: layers.length,
      decoCount,
      signpostCount: 0,
      doorCount: 0,
      ladderCount: 0,
      barrierCount: barriers.length,
    },
    gradient: { top: '0C0B14', bottom: '181523' },
    musicFile: 'NO_MUSIC',
    ownLight: true,
    ladders: [],
    physics: { setting: { y_cam_offset: 220 }, delta: {} },
  };
}

export const eventStaffIndexEntry = (street) => ({
  label: street.label,
  file: `assets/streets/${street.tsid}.json`,
  hubId: street.hubId,
  hubName: '',
  platforms: street.platforms.length,
  decos: street.stats.decoCount,
  reconstructed: true,
});

/** The Party Hall's street; `wide`: the wide hall's, which the feature lays over the file as you go in (prepareStreet). */
export function eventHallStreet({ wide = false } = {}) {
  const b = wide ? EVENT_HALL_WIDE_BOUNDS : EVENT_HALL_BOUNDS;
  const W = b.r - b.l;
  const H = b.b - b.t;
  const y = EVENT_HALL_FLOOR_Y;
  const platforms = [
    { id: 'ev_hall_floor', x1: b.l + 50, y1: y, x2: b.r - 50, y2: y, pc_perm: -1, item_perm: -1 },
    { id: 'ev_hall_ceiling', x1: b.l, y1: EVENT_HALL_CEILING_Y, x2: b.r, y2: EVENT_HALL_CEILING_Y, pc_perm: 1, item_perm: 1 },
  ];
  const barriers = [
    { id: 'ev_hall_wall_l', x: b.l + 60, y: b.t, h: y - b.t, pc_perm: null },
    { id: 'ev_hall_wall_r', x: b.r - 60, y: b.t, h: y - b.t, pc_perm: null },
  ];
  const layers = [
    {
      id: 'T_ev_hall_mid',
      name: 'middleground',
      z: 0,
      w: W,
      h: H,
      decos: [
        {
          id: 'ev_hall_door',
          sprite: EVENT_DOOR.sprite,
          x: EVENT_DOOR.x,
          y: y - EVENT_DOOR.lift - b.t,
          w: EVENT_DOOR.w,
          h: EVENT_DOOR.h,
          z: 20,
          r: 0,
        },
      ],
    },
  ];
  const decoCount = layers.reduce((n, l) => n + l.decos.length, 0);
  return {
    source: "ours: Host an Event Party Hall (1800 x 900 12-segment interior shell, Testers' Lab Beta)",
    reconstructed: true,
    tsid: EVENT_HALL_TSID,
    label: 'Party Hall',
    hubId: '67',
    hubName: '',
    swf_file: 'bldg_int_bhall.swf,groddle1.swf,newxp_misc.swf',
    bounds: { ...b },
    platforms,
    layers,
    signposts: [],
    doors: [],
    barriers,
    stats: {
      platformCount: platforms.length,
      layerCount: layers.length,
      decoCount,
      signpostCount: 0,
      doorCount: 0,
      ladderCount: 0,
      barrierCount: barriers.length,
    },
    gradient: { top: '111520', bottom: '1B2030' },
    musicFile: 'NO_MUSIC',
    ownLight: true,
    ladders: [],
    physics: { setting: { y_cam_offset: 180 }, delta: {} },
  };
}

export const eventHallIndexEntry = (street) => ({
  label: street.label,
  file: `assets/streets/${street.tsid}.json`,
  hubId: street.hubId,
  hubName: '',
  platforms: street.platforms.length,
  decos: street.stats.decoCount,
  reconstructed: true,
});
