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
import { HOME_APARTMENT_TSID } from './homes.js?v=0c8200a4';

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
  wallSegments: 7,
  /**
   * The balcony's floor: lower than the room's, in the dirt bed and on the stone path in front of its
   * wall (the art's y 585, between the wall's foot at 565 and the bed's front at 615), up a short step
   * to the room's floor at its door (guessed: the template's lines are lost).
   */
  balcony: Object.freeze({ y: 650, stepFrom: 540, stepTo: 612 }),
  /** Past the art's right edge the camera can look (its rail clearance): the art's own edge drawn on, this wide. */
  edgeW: 320,
  /**
   * How far you walk: at the left, the dirt bed's end on the balcony's walk line (the art's x 170 at y 585;
   * left of it is the wall's stone end, Austin 2026-11-30: "the walk path needs to end sooner"), with the
   * avatar's half width inside it; at the right, the side wall's foot.
   */
  walkLeft: 200,
  walkRight: 1592,
  /** The way back to the hall: the render's narrow door in the right side wall (guessed place). */
  door: Object.freeze({ sprite: 'door_asset_apartment_room_interior', x: 1590, y: 655, w: 86, h: 257 }),
  /** Where you stand coming in: beside that door. */
  arriveX: 1520,
  /**
   * The balcony's log railing on its stone wall (the art's x 10 to 505, its top bar 471 down to the
   * wall's top 580): the target of Jump off the balcony (#854, js/balcony-jump.js). x its middle,
   * y its foot, as a deco's.
   */
  railing: Object.freeze({ x: 258, y: 580, w: 496, h: 110 }),
  /** Behind the balcony: the 2011 render's sky, a far mountain and the pines (guessed pieces). */
  sky: Object.freeze({ top: 0xa9d8f0, bottom: 0xd8eef6, x0: -700, x1: 700, y0: -500, y1: 700 }),
  // Their feet stand behind the balcony's wall (its top about y 515), so no flat foot shows over it.
  mountain: Object.freeze({ sprite: 'blur_mountain_01', x: 280, y: 540, w: 900, h: 460, color: 0xa4b6c7 }),
  pines: Object.freeze([
    Object.freeze({ sprite: 'forestShape_pine', x: 140, y: 545, w: 460, h: 190 }),
    Object.freeze({ sprite: 'forestShape_pine', x: 500, y: 552, w: 460, h: 190 }),
  ]),
});

/**
 * The walk lines (screen = world here): the balcony's floor, the step up at its door, and the room's
 * floor at y 620 (home-decor.js INTERIOR.floorY) to the art's right edge. PURE.
 */
export function apartmentFloorLines(floorY = 620) {
  const A = APARTMENT;
  const B = A.balcony;
  return [
    { id: 'apartment-balcony', x1: 0, y1: B.y, x2: B.stepFrom, y2: B.y, pc_perm: -1 },
    { id: 'apartment-step', x1: B.stepFrom, y1: B.y, x2: B.stepTo, y2: floorY, pc_perm: -1 },
    { id: 'home-floor', x1: B.stepTo, y1: floorY, x2: A.width, y2: floorY, pc_perm: -1 },
  ];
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

/** The words (ours: Glitch's door had no menu, you walked through it, TSFrontController.as 3600-3607). */
export const APARTMENT_ROOM_TEXT = Object.freeze({
  enterVerb: 'Enter your apartment',
  enterTip: (label) => `Into ${label}`,
  doorLabel: 'Door',
  leaveVerb: 'Leave',
  leaveTip: (hall) => `Back to ${hall}`,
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
  return { street, lot, label: clean(row.label) || `${lot}`, hall: clean(row.hall) };
}

/**
 * Where a visitor's apartment lands (realtime and visit scene names, js/neighbours-mp.js): the owner's
 * apartment is APT_<owner> on the realtime server, a place of the house's (homes.go apartmentOwner),
 * and MPH_<owner>_APT as the scene a visitor stands in.
 */
export const APARTMENT_STREET_PREFIX = 'APT_';
export const APARTMENT_SCENE_SUFFIX = '_APT';
