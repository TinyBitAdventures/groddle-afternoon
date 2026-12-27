/**
 * The apartment behind a claimed apartment door (Austin 2026-11-30: "I claimed an apartment however
 * when I go into it, it takes me to my street? I don't think this is the proper flow or how it worked
 * in Glitch."). Pure: the room's geometry, its words, and where the game keeps it. The research is
 * research/apartments-2026-11-30.md; features/homes-feature.js draws it (apartmentScene, and
 * visitorHomeScene 'apartment' for a visitor), features/quarter-feature.js opens the door,
 * features/neighbours-mp-feature.js lets a visitor in.
 *
 * What Glitch had (GameServerJS, CC0):
 * - A tower apartment was a place of its own: inc_data_pols_prod.js uid apt01 "Apartment 1"
 *   (door_asset_apartment_pol, 1,500 currants), its interior the template "Apt Suite"
 *   (LCR13BOJ0PK1E46), entered from the 8-unit hall (Apt Hallway - 8 Unit, LCR10BHEGRK1HV4).
 * - The owner walked straight in through the door; a visitor needed a key or a knock the owner
 *   answered (inc_houses.js 434-489, inc_pols.js pols_canEnter 461-532), the house's rules.
 * - Inside (the 2011 render research/wayback/raw/street-images/june-2010-pols/
 *   LCR13BOJ0PK1E46_main_1304980882.jpg, reference only): one plaster room in a timber frame with a
 *   stone floor, a bulb on a wire and a light switch, and an open balcony with a log railing and a
 *   dirt bed looking out on mountains and pines; the way back to the hall a narrow door at the
 *   room's right. No windows. No yard, no expansions, no floors, no mailbox inside.
 * - The whole backdrop is one CC0 deco, apartment_room (bldg_int_apt.swf, its stage 1656.9 x
 *   726.75), drawn here at its stage size. The template's geometry is lost (register G144).
 *
 * The remake's own (inventions: apartment-interior):
 * - Furniture and storage as in a house room (Austin 2026-11-30): Glitch's apartments had no
 *   Decorate (location.js 2699-2707 turns it on for new-style homes only). Since 2026-12-01 (#854)
 *   the walls, floor and ceiling take the house's swatches too, the room rebuilt from segments over
 *   the art (js/apartment-style.js); the default look is the art's own.
 * - Where the walk line lies in the art (the room's floor 60% of its depth from the back wall, as a
 *   house room's), the exit door's place (the render's right-hand door, door_asset_apartment_room_
 *   interior, CC0), and the sky, mountain and pines behind the balcony (Tiny Speck's own pieces,
 *   as the render shows them) are guessed.
 * - The room's furniture is the player's own, whichever apartment door they hold; the furniture
 *   storage is the house's, as a Tower floor's is.
 */

/** The scene the game builds for your own apartment (game.js renderHomeScene; js/homes.js). */
import { cleanRoomNo } from './home-rooms.js?v=f1178dbc';
import { HOME_KINDS } from './home-kinds.js?v=42b72604';
import { HOME_APARTMENT_TSID } from './homes.js?v=5d9c4365';

export const APARTMENT_TSID = HOME_APARTMENT_TSID;

/**
 * The room. World px: the art's top-left at (0, artTop); the floor's walk line at the room's 620
 * (home-decor.js INTERIOR.floorY) is the art's y 555, 60% down the floor from the back wall's foot
 * (466) to its front edge (614), as a house room's walk line is (65 of 108). The back wall runs from
 * x 753 to 1499 in the art: five 150 px segments, so the room (seven segments, its two end walls
 * the thick left wall and the right side wall) starts at x0 600 and furniture stands from 750 to
 * 1500 (home-decor.js placementRoom), on the art's back wall.
 */
export const APARTMENT = Object.freeze({
  art: 'apartment_room',
  artW: 1657,
  artH: 727,
  artTop: 65,
  width: 1657,
  height: 65 + 727,
  x0: 600,
  /** #1311: outer left edge of the stone wall in apartment_room.png (28 px left of x0 600). */
  wallLeft: 572,
  /** #1311/#1315: room cross-section vertical bounds (world px; exterior grey tower wall sits above 99 and below 742). */
  roomTop: 99,
  roomBottom: 742,
  wallSegments: 7,
  /** #1315 (I484): transparent vector light fixture overlay (bulb + swagged wire + switch, extracted from apartment_room.swf). */
  lightFixture: Object.freeze({ piece: 'apt_light_fixture', x: 1060, y: 88, w: 476, h: 364 }),
  /** #1342 (I495): seamless clean plaster/beam patch erasing the baked bulb, wire & wall switch when concealed. */
  lightPatch: Object.freeze({ piece: 'apt_light_patch', x: 1060, y: 88, w: 476, h: 364 }),
  /** #1315 (I484): transparent switch-down overlay shown when the apartment bulb is flipped off. */
  switchOff: Object.freeze({ piece: 'apt_switch_off', x: 1508, y: 394, w: 28, h: 56 }),
  /** #1315 (I484): bare ceiling bulb (seg 3) and wall switch by the hall door (seg 6), world px. */
  bulb: Object.freeze({ x: 1075, y: 230 }),
  wallSwitch: Object.freeze({ x: 1521, y: 482, w: 36, h: 56 }),
  /**
   * The balcony's floor and the room's walk line: flat at y 650 across the dirt bed and the grey stone
   * landing in front of the open wooden door, then a gentle step across the diagonal stone-to-flagstone
   * threshold (x 625..675) onto the room's flagstones at y 642 (midpoint of the flagstone floor, well in
   * front of back-wall furniture without floating at the doorway).
   */
  floorY: 642,
  balcony: Object.freeze({ y: 650, stepFrom: 625, stepTo: 675, floorFrom: 120 }),
  /** Past the art's right edge the camera can look (its rail clearance): the art's own edge drawn on, this wide. */
  edgeW: 320,
  /**
   * How far you walk: at the left, the dirt bed's end on the balcony's walk line (the art's x 170 at y 585;
   * left of it is the wall's stone end, Austin 2026-11-30: "the walk path needs to end sooner"), with the
   * avatar's half width inside it; at the right, the side wall's foot.
   */
  walkLeft: 200,
  walkRight: 1592,
  /**
   * The way back to the hall: the render's narrow door in the right side wall.
   * #1370: measured on apartment_room.webp (artTop 65) + door_asset_apartment_room_interior.webp
   * (172x514 @2x -> 86x257 @1x): the door's lowest pixel (right bottom corner at wx 1627) sits
   * flush on the painted baseboard-to-floor seam at world y 682 (was 655, floating 27 px above).
   */
  door: Object.freeze({ sprite: 'door_asset_apartment_room_interior', x: 1590, y: 682, w: 86, h: 257 }),
  /** Where you stand coming in: beside that door. */
  arriveX: 1520,
  /**
   * The top of the balcony's stone wall, under its log railing (#854, ours: inventions
   * apartment-balcony-jump): a floor you can jump up onto from the balcony with a plain jump (about
   * 90 px up where the bed ends, the wall rising to the right as the art's does), walk along, and walk
   * off its outer end into the open air. Its line follows the railing posts' feet in the art, a little
   * in front of them (world px, left to right).
   */
  ledge: Object.freeze([[8, 585], [150, 566], [300, 541], [420, 522], [505, 512]]),
  /**
   * The open air past the balcony's outer end (#854): the room reaches `left` px left of the art and
   * `depth` px below it, the sky, far mountains and pines carrying on and the tower's wall dropping
   * away under the balcony, so a walk off the ledge is a fall you see. Once the feet are `handoffY`
   * down (about 0.7 s of falling) the tower's street takes over (js/balcony-jump.js).
   */
  air: Object.freeze({
    left: -640,
    depth: 760,
    handoffY: 960,
    wall: 0x7d7a76,
    wallDark: 0x6a6763,
    /** Under the pines (forestShape_pine is 0x345803): the forest's floor, and its rows going down, darker. */
    forestDeep: 0x223a02,
    pineRows: Object.freeze([620, 720, 840, 980, 1140, 1320, 1520].map((y, i) => Object.freeze({ y, tint: [0xe6e6e6, 0xd2d2d2, 0xbebebe, 0xaaaaaa, 0x969696, 0x868686, 0x787878][i] }))),
  }),
  /** Behind the balcony: the 2011 render's sky, a far mountain and the pines (guessed pieces). */
  sky: Object.freeze({ top: 0xa9d8f0, bottom: 0xd8eef6, x0: -700, x1: 700, y0: -500, y1: 700 }),
  // Their feet stand behind the balcony's wall (its top about y 515), so no flat foot shows over it.
  mountain: Object.freeze({ sprite: 'blur_mountain_01', x: 280, y: 540, w: 900, h: 460, color: 0xa4b6c7 }),
  pines: Object.freeze([
    Object.freeze({ sprite: 'forestShape_pine', x: 140, y: 545, w: 460, h: 190 }),
    Object.freeze({ sprite: 'forestShape_pine', x: 500, y: 552, w: 460, h: 190 }),
  ]),
  /** #854: the view carried on into the open air (the same pieces, further left). */
  airMountain: Object.freeze({ sprite: 'blur_mountain_01', x: -430, y: 548, w: 760, h: 380, color: 0xb0c0cf }),
  airPines: Object.freeze([
    Object.freeze({ sprite: 'forestShape_pine', x: -500, y: 552, w: 460, h: 190 }),
    Object.freeze({ sprite: 'forestShape_pine', x: -180, y: 548, w: 460, h: 190 }),
  ]),
  /** Shimla Mirch / Firebog balcony view for Froughtful Villa Apartments (GTJ103U2KJK1BLG gradient & CC0 Firebog horizon). */
  bog: Object.freeze({
    skyTop: 0x858200,
    skyBottom: 0xc2bc5e,
    /**
     * #1895: the sky a greenhouse ceiling's glass shows in the pods, from the Bog's own streets' gradients (Froughtful
     * Fen's top 858200, Soggy Bottoms' bottom 9EAD63): yellow green by day, the clock's sunset over it, and at night the
     * same green gone dark (`night`: top, middle, bottom) with cool blue stars.
     */
    glassSky: Object.freeze({ top: 0x858200, bottom: 0x9ead63, night: Object.freeze([0x1f2605, 0x313d10, 0x4b5c26]), wash: 0xeef2c8, star: 0x9fcbff }),
    wall: 0x4d341c,
    wallDark: 0x3a2512,
    forestDeep: 0x2e2e06,
    hills: Object.freeze([
      Object.freeze({ sprite: 'background_horizon_bottletrees_2', x: 240, y: 542, w: 920, h: 340 }),
      Object.freeze({ sprite: 'background_horizon_bottletrees_2', x: -460, y: 546, w: 860, h: 320 }),
    ]),
    trees: Object.freeze([
      Object.freeze({ sprite: 'background_bottletree_silhouette', x: -480, y: 556, w: 300, h: 240 }),
      Object.freeze({ sprite: 'background_bottletree_silhouette', x: -165, y: 552, w: 280, h: 230 }),
      Object.freeze({ sprite: 'background_bottletree_silhouette', x: 155, y: 554, w: 290, h: 235 }),
      Object.freeze({ sprite: 'background_bottletree_silhouette', x: 470, y: 558, w: 300, h: 240 }),
    ]),
    rowSprite: 'background_bottletree_silhouette',
  }),
});

/**
 * The walk lines (screen = world here): the balcony's floor, the step up at its door, and the room's
 * floor at y 620 (home-decor.js INTERIOR.floorY) to the art's right edge. PURE.
 */
export function apartmentFloorLines(floorY = APARTMENT.floorY) {
  const A = APARTMENT;
  const B = A.balcony;
  return [
    // From the bed's end (#854: none under the ledge's outer end, so a walk off it falls clear).
    // #1849: reachOpen so balcony spot 1 (y 676, 26 px in front of the walk line) stays in reach for Water all and front plots.
    { id: 'apartment-balcony', x1: B.floorFrom, y1: B.y, x2: B.stepFrom, y2: B.y, pc_perm: -1, reachOpen: true },
    { id: 'apartment-step', x1: B.stepFrom, y1: B.y, x2: B.stepTo, y2: floorY, pc_perm: -1 },
    { id: 'home-floor', x1: B.stepTo, y1: floorY, x2: A.width, y2: floorY, pc_perm: -1 },
  ];
}

/**
 * #854: the ledge's lines (APARTMENT.ledge): floors a jump lands on from below (pc_perm -1) that hold
 * things let go too (item_perm -1), so a stack dropped out there (game.js packDropPoint keeps it over
 * the room's x 24) rests on the ledge, never out in the open air. PURE.
 */
export function apartmentLedgeLines() {
  const L = APARTMENT.ledge;
  const out = [];
  for (let i = 1; i < L.length; i += 1) out.push({ id: `apartment-ledge-${i}`, x1: L[i - 1][0], y1: L[i - 1][1], x2: L[i][0], y2: L[i][1], pc_perm: -1, item_perm: -1 });
  return out;
}

/** #854: the ledge's height at world x, or null past its ends. PURE. */
export function apartmentLedgeY(x) {
  const L = APARTMENT.ledge;
  if (!(x >= L[0][0] && x <= L[L.length - 1][0])) return null;
  for (let i = 1; i < L.length; i += 1) {
    const [x1, y1] = L[i - 1];
    const [x2, y2] = L[i];
    if (x <= x2) return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
  }
  return null;
}

/**
 * #1271: the room's walls, one for whoever stands in it (owner or guest: homes-feature's keepInsideWalls
 * runs only in the owner's own room). Screen space = world here. The balcony's end, the wall's stone end
 * left of the bed (walkLeft), stands from the ledge's line there down past the open air's bottom, so the
 * ledge walks over it and off its outer end as before (#854) but nobody walks through it on the balcony's
 * floor or goes round under it; the side wall's foot (walkRight) closes the room's right. Hard both ways
 * (pc_perm null). PURE.
 */
export function apartmentWalls() {
  const A = APARTMENT;
  const lx = A.walkLeft - 1;
  const top = Math.ceil(apartmentLedgeY(lx));
  const bottom = A.height + A.air.depth;
  return [
    { id: 'apartment-balcony-end', x: lx, y: top, h: bottom - top, pc_perm: null, item_perm: null },
    { id: 'apartment-side-wall', x: A.walkRight + 1, y: 0, h: A.height, pc_perm: null, item_perm: null },
  ];
}

// #1324 (I496): active Froughtful Villa Bog Apartment flag so apartmentBelowRoom() respects
// the deeper subterranean root-cellar floor without falsely triggering balcony-jump ejection.
let bogHere = false;
let bogHeight = APARTMENT.height;

/** Mark whether the apartment shown now is a Froughtful Villa Bog Apartment (with root cellar height `height`). */
export function setBogApartment(on, height = 1260) {
  bogHere = on === true;
  bogHeight = bogHere && Number.isFinite(height) ? height : APARTMENT.height;
  return bogHere;
}

/** True when the apartment shown now is a Froughtful Villa Bog Apartment. */
export const isBogApartmentHere = () => bogHere;

/**
 * #1271: under the room (feet below its art's bottom, A.height, or the bog root cellar's bottom), where no floor
 * of it reaches: out of the apartment, as a fall past the balcony is (js/balcony-jump.js fallenOffBalcony). PURE.
 */
export function apartmentBelowRoom(p) {
  const limit = bogHere ? bogHeight : APARTMENT.height;
  return Boolean(p) && Number.isFinite(p.x) && Number.isFinite(p.y) && p.y > limit;
}

/**
 * #854: out past the balcony, in the open air (left of the ledge's outer end), or up off the balcony's
 * floor over its outer half (on the ledge, or jumping at it). PURE: `p` the avatar's { x, y }.
 */
export function apartmentOutside(p) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  if (p.x < APARTMENT.ledge[0][0]) return true;
  return p.x < 540 && p.y < APARTMENT.balcony.y - 24;
}

/**
 * #854: where the camera may look on its left: the open air once you are out on the ledge or past it,
 * else the art's own edge (0), as before, so the balcony is framed as it always was. PURE.
 */
export function apartmentCameraLeft(p) {
  return apartmentOutside(p) ? APARTMENT.air.left : 0;
}

/**
 * #1240 (Austin 2026-12-12): the whole apartment as one picture (js/home-shot-render.js), world px: its one room
 * with the balcony, the art's full width and height (the open air under the balcony is left out). PURE.
 */
export function apartmentShotFrame() {
  return { x: 0, y: 0, w: APARTMENT.width, h: APARTMENT.height };
}

/** A sky running from `top` to `bottom` over y0..y1 in `steps` bands (no hard edge), as [{ y, h, color }]. PURE. */
export function skyBands(top, bottom, y0, y1, steps = 32) {
  const mix = (a, b, t) => Math.round(a + (b - a) * t);
  const out = [];
  const h = (y1 - y0) / steps;
  for (let i = 0; i < steps; i += 1) {
    const t = steps > 1 ? i / (steps - 1) : 0;
    const color = (mix((top >> 16) & 255, (bottom >> 16) & 255, t) << 16) | (mix((top >> 8) & 255, (bottom >> 8) & 255, t) << 8) | mix(top & 255, bottom & 255, t);
    out.push({ y: Math.floor(y0 + i * h), h: Math.ceil(h) + 1, color });
  }
  return out;
}

/**
 * The seed of an apartment's decor (home-decor.js): a house room seven segments wide, no starter kit
 * of its own, its style the apartment's own (`place`: js/apartment-style.js, Apt Suite unless chosen).
 */
export function apartmentDecorSeed() {
  return { layout: 'house', wallSegments: APARTMENT.wallSegments, starterKit: true, place: 'apartment' };
}

/** #1315 (I484): warm ceiling light emitted by the apartment's bare bulb when switched on (home-night.js markHomeLight). */
export const APARTMENT_BULB_LIGHT = Object.freeze({
  kind: 'lamp',
  frame: 'art',
  fx: 0.5,
  fy: 0.5,
  color: 0xffe098,
  radius: 340,
  strength: 0.92,
  halo: 0.55,
  flicker: false,
  turns: false,
  drop: 0.3,
});

/**
 * #1311: apartment interior night-mask outline in world px. Starts at the outer stone wall (x 572) above
 * the doorway arch, traces around the open balcony doorway and stone step so neither is sliced vertically
 * at x 600, then covers the whole room across to its right extension. PURE.
 */
export function apartmentInsidePoly() {
  const right = APARTMENT.width + APARTMENT.edgeW + 400;
  const top = APARTMENT.roomTop;
  const bottom = APARTMENT.roomBottom;
  return [
    APARTMENT.wallLeft, top,
    right, top,
    right, bottom,
    APARTMENT.x0, bottom,
    APARTMENT.x0, 695,
    604, 693,
    618, 681,
    628, 669,
    640, 653,
    676, 637,
    686, 621,
    684, 443,
    680, 421,
    674, 407,
    666, 395,
    656, 384,
    642, 375,
    624, 368,
    600, 359,
    APARTMENT.wallLeft, 359,
  ];
}

/** The words (ours: Glitch's door had no menu, you walked through it, TSFrontController.as 3600-3607). */
export const APARTMENT_ROOM_TEXT = Object.freeze({
  enterVerb: 'Enter your apartment',
  enterTip: (label) => `Into ${label}`,
  doorLabel: 'Door',
  leaveVerb: 'Leave',
  leaveTip: (hall) => `Back to ${hall}`,
  switchLabel: 'Light Switch',
  switchOffVerb: 'Turn off',
  switchOnVerb: 'Turn on',
  switchOffTip: 'Switch the ceiling bulb off',
  switchOnTip: 'Switch the ceiling bulb on',
  /** The nameplate and the loading card when no apartment name is known. */
  fallbackLabel: 'Your Apartment',
  visitLabel: (name) => `${name}'s Apartment`,
  /** A visitor's door: the house door's verbs (neighbours-mp.js doorVerbs), into the apartment. */
  visitTip: (name) => `Into ${name ? `${name}'s` : 'their'} apartment`,
  /** Giving an apartment up: its furniture back in storage, what it held in a Moving Box (inc_pols.js pack_moving_boxes). */
  givenBack: ({ pieces = 0, items = 0, plantings = 0 } = {}) => [
    pieces ? 'Its furniture is back in your Furniture tab.' : '',
    items ? 'What it held waits in a Moving Box in your house.' : '',
    // The balcony (home-cultivation.js BALCONY_BED) goes back to its garden; crops in the ground ride in the box.
    plantings ? 'Its balcony is back to its one garden.' : '',
  ].filter(Boolean).join(' '),
  /**
   * #873: a sale refused because not everything in the apartment would reach the Moving Box and the
   * Furniture tab (homes-feature apartmentGiveBack's census). Nothing moved and nothing was sold.
   */
  packRefused: "Not everything in your apartment could be packed safely, so it wasn't sold. Everything is still where it was.",
  /** The same, found only after the sale went through online: the things stay in the apartment's save, nothing is lost. */
  packKept: "Not everything in your apartment could be packed safely, so it all stays in your save. Please send a report so it can be moved home.",
  /** Decorate's note in the apartment. */
  decorateNote: 'Set out your furniture, and change the walls, floor and ceiling in the swatch tabs.',
  /** The Change Style button's tip in the apartment (it opens Decorate's Walls tab). */
  styleTip: 'Change the walls, floor and ceiling of your apartment',
});

/**
 * Where you are in your apartment as the save keeps it: { street, lot, label, hall } (the floor's
 * tsid, the door's number, its name "240 Gregarious Towers" and the hall's "Gregarious Towers,
 * floor 2"), or null for anything that is not one.
 */
export function normalizeApartmentAt(row) {
  if (!row || typeof row !== 'object') return null;
  const street = typeof row.street === 'string' && /^[A-Z0-9]{1,24}$/.test(row.street) ? row.street : '';
  const lot = Math.floor(Number(row.lot));
  if (!street || !Number.isInteger(lot) || lot <= 0 || lot > 99999) return null;
  const clean = (s, n = 80) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f]/g, '').slice(0, n) : '');
  const room = cleanRoomNo(row.room);
  return { street, lot, label: clean(row.label) || `${lot}`, hall: clean(row.hall), ...(room ? { room } : {}) };
}

/**
 * Where a visitor's apartment lands (realtime and visit scene names, js/neighbours-mp.js): the owner's
 * apartment is APT_<owner> on the realtime server, a place of the house's (homes.go apartmentOwner),
 * and MPH_<owner>_APT as the scene a visitor stands in.
 */
export const APARTMENT_STREET_PREFIX = HOME_KINDS.apartment.realtime;
export const APARTMENT_SCENE_SUFFIX = HOME_KINDS.apartment.visit;
