/**
 * Froughtful Villa Bog Apartment interiors (Shimla Mirch / Firebog, #1324 / I496):
 * all 4 authentic underground "submarine" windowed Bottletree pod layouts framed in
 * pitch-black earth (ZERO outdoor sky or balcony), matched to the 3 floors of Froughtful
 * Villa by default and switchable freely by the owner in Decorate's Layout tab:
 *
 * - Style 1 ('twin', Floor 1 default): Twin-Pod Bottletree (matching Int_sm_small_02.jpg)
 * - Style 2 ('stacked', Floor 2 default): Stacked 2-Story + Terraced Root Cavern (LCR17JPON8S1OR7 / Int_sm_med_01.jpg)
 * - Style 3 ('grand', Floor 3 default): Grand 3-Pod Multi-Level (Int_sm_med_02.jpg)
 * - Style 4 ('loft'): Open Loft (two wide level Bottletree pods with a right-side ceiling-hatch exit ladder)
 * - Style 5 ('den'): Downstairs Den (a wide main floor of two level pods and a roomy downstairs pod below,
 *   one ladder through both floors to the root cellar; #1411 / #1572, Austin 2026-12-19, Explainer
 *   dec-19-afternoon-check call 9)
 *
 * Built entirely from Tiny Speck's CC0 Firebog/Shimla Mirch sprites in `assets/decos/groddle/`.
 * Downstairs in every style opens onto a wide subterranean root-cellar cavern (`y = 855`)
 * supporting free-form multi-plot underground cultivation (`home-cultivation.js` BOG_CELLAR).
 */

import {
  APARTMENT,
  APARTMENT_ROOM_TEXT,
  APARTMENT_TSID,
} from './apartment.js?v=028b570f';
import { LIGHT_SWITCH_PLATES } from './home-light-switch.js?v=de80f563';
import { bulbLevel, dimmedArtAlpha } from './home-lights.js?v=894acd18';
import { cleanLayoutFixtures, fixtureSpec, lampPod } from './apartment-fixtures.js?v=a7728a7d';
import {
  makeWorldLabel,
  markWorldLabel,
  worldLabelStyle,
} from './world-text.js?v=965e337a';

export const BOG_APARTMENT_STYLES = Object.freeze(['twin', 'stacked', 'grand', 'loft', 'den']);

/**
 * Metadata and swatch previews for the Decorate Layout tab (no em-dashes or en-dashes).
 * #1572: `preview` is an image URL (the tray draws it as `background-image:url(...)`), a small plan of
 * the layout's pods, ladders and root cellar; CSS gradients there drew nothing, four blank tiles.
 */
export const BOG_STYLE_META = Object.freeze({
  twin: Object.freeze({
    id: 'twin',
    name: 'Twin-Pod Bottletree',
    shortName: 'Twin-Pod',
    floor: 1,
    desc: 'Two linked Bottletree pods joined by wooden stump steps, with a floor ladder descending to a wide underground root cellar.',
    get preview() { return bogLayoutPreview('twin'); },
  }),
  stacked: Object.freeze({
    id: 'stacked',
    name: 'Stacked Cavern',
    shortName: 'Stacked Cavern',
    floor: 2,
    desc: 'Two stacked Bottletree pods on the left overlooking a tall subterranean root cavern with jumpable terraced stone ledges.',
    get preview() { return bogLayoutPreview('stacked'); },
  }),
  grand: Object.freeze({
    id: 'grand',
    name: 'Grand 3-Pod',
    shortName: 'Grand 3-Pod',
    floor: 3,
    desc: 'Three rounded Bottletree pods tucked inside dark earth, joined by an inner ladder and a tall ladder shaft down to the root cellar.',
    get preview() { return bogLayoutPreview('grand'); },
  }),
  loft: Object.freeze({
    id: 'loft',
    name: 'Open Loft',
    shortName: 'Open Loft',
    floor: 4,
    desc: 'Two wide level Bottletree pods with an open wall and a right-side ceiling-hatch exit ladder down to the root cellar.',
    get preview() { return bogLayoutPreview('loft'); },
  }),
  den: Object.freeze({
    id: 'den',
    name: 'Downstairs Den',
    shortName: 'Downstairs Den',
    floor: 5,
    desc: 'A wide main floor of two level Bottletree pods, with a ladder down to a roomy downstairs pod and on to the root cellar.',
    get preview() { return bogLayoutPreview('den'); },
  }),
});

/** Default Bog Apartment style for a lot number (a building's floor 1 -> twin, floor 2 -> stacked, floor 3 -> grand; a whole Bottletree of its own, 1108 and the like -> grand). PURE. */
export function defaultBogStyleForLot(lot) {
  const n = Math.floor(Number(lot));
  if ((n >= 300 && n < 400) || n >= 1000) return 'grand';
  if (n >= 200 && n < 300) return 'stacked';
  return 'twin';
}

function cleanBogStyleOverride(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'twin' || s === 'bog1' || s === '1') return 'twin';
  if (s === 'stacked' || s === 'bog2' || s === '2') return 'stacked';
  if (s === 'grand' || s === 'bog3' || s === '3') return 'grand';
  if (s === 'loft' || s === 'canopy' || s === 'bog4' || s === '4') return 'loft';
  if (s === 'den' || s === 'bog5' || s === '5') return 'den';
  return null;
}

/**
 * Resolve which Bog Apartment style to show:
 * 1. Explicit QA override (&bogstyle=twin|stacked|grand|loft|den or &homeapt=bog1..bog5)
 * 2. Owner's saved choice (decor.bogLayout)
 * 3. Floor default from aptAt.lot (Floor 1 -> twin, Floor 2 -> stacked, Floor 3 -> grand)
 * 4. Fallback: 'twin'
 * PURE.
 */
export function resolveBogStyle(decor = null, aptAt = null, override = null) {
  const ov = cleanBogStyleOverride(override);
  if (ov) return ov;
  if (BOG_APARTMENT_STYLES.includes(decor?.bogLayout)) return decor.bogLayout;
  if (aptAt && Number.isFinite(Number(aptAt.lot)) && Number(aptAt.lot) > 0) {
    return defaultBogStyleForLot(aptAt.lot);
  }
  return 'twin';
}

const WORLD_W = 1440;
const WORLD_H = 960;
const CELLAR_FLOOR_Y = 855;
const CELLAR_LEFT = 70;
const CELLAR_RIGHT = 1370;
const EARTH_COLOR = 0x0a0806;
const POD_FRAME_DARK = 0x2a2419;
const POD_FRAME_EDGE = 0x1c1710;
const INTERIOR_FLOOR_Y = 620;

/** Shared subterranean root-cellar floor slabs and ambient bottom silhouettes. */
const SHARED_CELLAR_GROUND = Object.freeze([
  Object.freeze({ sprite: 'ground_generic_3', x: 720, y: 974, w: 1320, h: 178, tint: 0x6b5239, alpha: 1 }),
  Object.freeze({ sprite: 'ground_generic_2', x: 420, y: 966, w: 640, h: 136, tint: 0x5c452f, alpha: 0.72 }),
  Object.freeze({ sprite: 'ground_generic_1', x: 1080, y: 970, w: 540, h: 144, tint: 0x5c452f, alpha: 0.72 }),
]);

const SHARED_CELLAR_PLANTS = Object.freeze([
  Object.freeze({ sprite: 'underground_plant_green_1', x: 165, y: 842, w: 36, h: 50 }),
  Object.freeze({ sprite: 'underground_plant_green_1', x: 415, y: 842, w: 36, h: 50 }),
  Object.freeze({ sprite: 'underground_plant_green_1', x: 665, y: 842, w: 36, h: 50 }),
  Object.freeze({ sprite: 'underground_plant_green_1', x: 915, y: 842, w: 36, h: 50 }),
  Object.freeze({ sprite: 'underground_plant_green_1', x: 1165, y: 842, w: 36, h: 50 }),
]);

const SHARED_BOTTOM_STALAGMITES = Object.freeze([
  Object.freeze({ sprite: 'stalagmite_1', x: 140, y: 966, w: 46, h: 48 }),
  Object.freeze({ sprite: 'stalagmite_2', x: 255, y: 966, w: 50, h: 52 }),
  Object.freeze({ sprite: 'stalagmite_1', x: 375, y: 966, w: 44, h: 46 }),
  Object.freeze({ sprite: 'stalagmite_2', x: 495, y: 966, w: 52, h: 54 }),
  Object.freeze({ sprite: 'stalagmite_1', x: 615, y: 966, w: 46, h: 48 }),
  Object.freeze({ sprite: 'stalagmite_2', x: 735, y: 966, w: 50, h: 52 }),
  Object.freeze({ sprite: 'stalagmite_1', x: 855, y: 966, w: 44, h: 46 }),
  Object.freeze({ sprite: 'stalagmite_2', x: 975, y: 966, w: 52, h: 54 }),
  Object.freeze({ sprite: 'stalagmite_1', x: 1095, y: 966, w: 46, h: 48 }),
  Object.freeze({ sprite: 'stalagmite_2', x: 1215, y: 966, w: 50, h: 52 }),
  Object.freeze({ sprite: 'stalagmite_1', x: 1320, y: 966, w: 44, h: 46 }),
]);

/**
 * Full coordinate & architectural specs for all 5 Bog Apartment layouts (screen px = world px), as drawn.
 * Call 182: bogStyleSpec serves them with each floor's open ends stopped where the pod frame's opening
 * ends (bogFloorsInView); the floors and walls here run to the pods' inner walls.
 */
const SOURCE_STYLES = Object.freeze({
  /**
   * Style 1 ('twin', Floor 1 default): Twin-Pod Bottletree (Int_sm_small_02.jpg)
   * - Left small submarine pod (x 140..590, y 95..450, floorY 394) with floor-hole ladder at x = 340
   *   passing through a foreground hole mask past a mid-cave landing (y = 716) to the root cellar (y = 855).
   * - Connected via wooden stump stairs (wood_steps_1, x 525..665) to the wide right submarine pod
   *   (x 535..1315, y 135..555, floorY 496) with arched door flanked by wood posts, wall shelf, red rug,
   *   hanging charm, lantern, and wall switch.
   */
  twin: Object.freeze({
    id: 'twin',
    floorY: 496,
    arriveX: 925,
    x0: 400, // centers 7-segment placement span (room 150..900 -> world 550..1300) cleanly on right pod
    y0: 496 - INTERIOR_FLOOR_Y, // -124
    cellarLadderX: 340,
    cellarTopY: 540,
    cellarMask: Object.freeze({ x: 68, y: 470, w: 1304, h: 490, r: 58 }),
    pods: Object.freeze([
      Object.freeze({
        id: 'left',
        bg: 'room_background1',
        frame: 'room_frame1a',
        x: 140,
        y: 95,
        w: 450,
        h: 355,
        floorY: 394,
        // Its frame is cut off here, inside room_frame4a's solid left wall (x = 535..576), before the right pod's room (x = 585).
        frameClipRight: 576,
        inner: Object.freeze({ x: 192, y: 156, w: 346, h: 256, r: 72 }),
        decor: Object.freeze([]),
      }),
      Object.freeze({
        id: 'right',
        bg: 'room_background4',
        frame: 'room_frame4a',
        x: 535,
        y: 135,
        w: 780,
        h: 420,
        floorY: 496,
        inner: Object.freeze({ x: 586, y: 176, w: 678, h: 344, r: 96 }),
        decor: Object.freeze([
          Object.freeze({ sprite: 'wood_steps_1', x: 620, y: 514, w: 172, h: 80, zIndex: 1, label: 'bog-wood-steps', clipToPod: true }),
          Object.freeze({ sprite: 'wall_shelf1', x: 925, y: 286, w: 226, h: 22, zIndex: 3, label: 'bog-wall-shelf' }),
          Object.freeze({ sprite: 'rug_red', x: 925, y: 522, w: 162, h: 36, zIndex: 2, label: 'bog-rug-red', fixtureKind: 'rug' }),
          Object.freeze({ sprite: 'window_charm', x: 735, y: 280, w: 72, h: 48, zIndex: 3, label: 'bog-window-charm' }),
        ]),
      }),
    ]),
    door: Object.freeze({ sprite: 'door_asset_bottletree_exit', x: 925, y: 444, w: 128, h: 150 }),
    wallSwitch: Object.freeze({ x: 1048, y: 388, w: 36, h: 56 }),
    dividerLips: Object.freeze([
      Object.freeze({ id: 'left-right', x: 480, y: 398, w: 68, h: 50 }),
    ]),
    lanterns: Object.freeze([
      Object.freeze({ id: 'right', sprite: 'lantern', x: 1164, y: 216, w: 40, h: 82, bulbY: 240 }),
    ]),
    ladders: Object.freeze([
      Object.freeze({
        id: 'bog-twin-ladder',
        x: 340,
        yTop: 394,
        yBot: CELLAR_FLOOR_Y,
        w: 58,
        holeBack: Object.freeze({ sprite: 'ladder_int_hole_back', x: 340, y: 398, w: 118, h: 30 }),
        holeCover: Object.freeze({ sprite: 'ladder_int_hole_cover', x: 340, y: 426, w: 122, h: 56 }),
        holeApron: Object.freeze({ x: 298, y: 418, w: 84, h: 38 }),
        segments: Object.freeze([
          Object.freeze({ sprite: 'ladder_interior_2steps', x: 340, y: 418, w: 58, h: 78 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 340, y: 574, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 340, y: 730, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 340, y: 862, w: 58, h: 158 }),
        ]),
      }),
    ]),
    porthole: null,
    cavePlats: Object.freeze([
      Object.freeze({ id: 'bog-twin-mid-plat', sprite: 'underground_plat_2', x: 340, y: 766, w: 228, h: 72, x1: 230, x2: 450, floorY: 716 }),
    ]),
    bottletreeTrunk: null,
    mounds: Object.freeze([
      Object.freeze({ sprite: 'tree_base_root_2', x: 372, y: 850, w: 230, h: 170 }),
      Object.freeze({ sprite: 'tree_base_root_1', x: 810, y: 850, w: 300, h: 215 }),
      Object.freeze({ sprite: 'tree_base_root_3', x: 1165, y: 850, w: 265, h: 155 }),
    ]),
    ceilingSilhouettes: Object.freeze([
      Object.freeze({ sprite: 'hanging_braches1', x: 160, y: 615, w: 240, h: 175, flip: false }),
      Object.freeze({ sprite: 'underground_stalagtite', x: 365, y: 588, w: 215, h: 130, flip: false }),
      Object.freeze({ sprite: 'hanging_braches1', x: 545, y: 615, w: 235, h: 170, flip: true }),
      Object.freeze({ sprite: 'underground_stalagtite', x: 760, y: 605, w: 210, h: 120, flip: true }),
      Object.freeze({ sprite: 'hanging_braches1', x: 965, y: 615, w: 230, h: 165, flip: false }),
      Object.freeze({ sprite: 'underground_stalagtite', x: 1190, y: 598, w: 225, h: 132, flip: false }),
    ]),
    foliage: Object.freeze([
      Object.freeze({ sprite: 'underground_bogwillow', x: 222, y: 672, w: 146, h: 150, flip: false }),
      Object.freeze({ sprite: 'vine_rope', x: 266, y: 684, w: 16, h: 195, flip: false }),
      Object.freeze({ sprite: 'vine_rope', x: 456, y: 684, w: 16, h: 195, flip: false }),
      Object.freeze({ sprite: 'underground_bogwillow', x: 556, y: 674, w: 150, h: 154, flip: true }),
      Object.freeze({ sprite: 'vine_rope', x: 646, y: 684, w: 16, h: 195, flip: false }),
      Object.freeze({ sprite: 'roots_ug_3', x: 742, y: 652, w: 58, h: 168, flip: false }),
      Object.freeze({ sprite: 'vine_rope', x: 836, y: 684, w: 16, h: 195, flip: false }),
      Object.freeze({ sprite: 'underground_bogwillow', x: 898, y: 670, w: 144, h: 148, flip: false }),
      Object.freeze({ sprite: 'vine_rope', x: 1026, y: 684, w: 16, h: 195, flip: false }),
      Object.freeze({ sprite: 'roots_ug_3', x: 1122, y: 650, w: 56, h: 162, flip: true }),
      Object.freeze({ sprite: 'underground_bogwillow', x: 1218, y: 672, w: 148, h: 152, flip: true }),
    ]),
    floors: Object.freeze([
      Object.freeze({ id: 'bog-twin-left', x1: 192, y1: 394, x2: 525, y2: 394, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'bog-twin-steps', x1: 525, y1: 394, x2: 665, y2: 496, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'home-floor', x1: 665, y1: 496, x2: 1264, y2: 496, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'bog-twin-mid-plat', x1: 230, y1: 716, x2: 450, y2: 716, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'bog-apt-cellar', x1: CELLAR_LEFT, y1: CELLAR_FLOOR_Y, x2: CELLAR_RIGHT, y2: CELLAR_FLOOR_Y, pc_perm: -1, item_perm: -1 }),
    ]),
    ceilings: Object.freeze([
      Object.freeze({ id: 'bog-twin-left-ceil', x1: 190, y1: 156, x2: 538, y2: 156, pc_perm: 1, item_perm: 0 }),
      Object.freeze({ id: 'bog-twin-mid-ceil', x1: 538, y1: 156, x2: 586, y2: 176, pc_perm: 1, item_perm: 0 }),
      Object.freeze({ id: 'bog-twin-right-ceil', x1: 586, y1: 176, x2: 1266, y2: 176, pc_perm: 1, item_perm: 0 }),
    ]),
    walls: Object.freeze([
      Object.freeze({ id: 'bog-twin-left-wall', x: 190, y: 95, h: 355, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-twin-right-wall', x: 1266, y: 135, h: 420, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-cellar-left', x: CELLAR_LEFT - 2, y: 0, h: WORLD_H, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-cellar-right', x: CELLAR_RIGHT + 2, y: 0, h: WORLD_H, pc_perm: null, item_perm: null }),
    ]),
  }),

  /**
   * Style 2 ('stacked', Floor 2 default): Stacked 2-Story + Terraced Root Cavern (LCR17JPON8S1OR7 / Int_sm_med_01.jpg)
   * - Upper submarine pod (x 145..825, y 22..342, floorY 294) linked by ladder at x = 670 down to...
   * - Lower submarine pod (x 90..790, y 320..660, floorY 612) with door, green rug, charm, lantern, wall switch,
   *   and second floor-hole ladder at x = 700 descending into the wide root cavern (y = 855).
   * - Right side (x 790..1380): tall open Bottletree root cavern with bottletree_body2 trunk column and
   *   3 jumpable terraced cave platforms (underground_plat_1/2/3 at y = 532, 652, 728).
   */
  stacked: Object.freeze({
    id: 'stacked',
    floorY: 612,
    arriveX: 460,
    x0: -85, // centers 7-segment placement span (room 150..900 -> world 65..815) cleanly on lower pod
    y0: 612 - INTERIOR_FLOOR_Y, // -8
    cellarLadderX: 680,
    cellarTopY: 640,
    cellarMask: Object.freeze({ x: 68, y: 318, w: 1304, h: 642, r: 58 }),
    pods: Object.freeze([
      Object.freeze({
        id: 'upper',
        bg: 'room_background4',
        frame: 'room_frame4a',
        x: 145,
        y: 22,
        w: 680,
        h: 320,
        floorY: 294,
        inner: Object.freeze({ x: 192, y: 54, w: 586, h: 256, r: 84 }),
        decor: Object.freeze([
          Object.freeze({ sprite: 'wall_shelf1', x: 470, y: 178, w: 224, h: 22, zIndex: 2, label: 'bog-wall-shelf-upper' }),
        ]),
      }),
      Object.freeze({
        id: 'lower',
        bg: 'room_background4',
        frame: 'room_frame4a',
        x: 90,
        y: 320,
        w: 700,
        h: 340,
        floorY: 612,
        inner: Object.freeze({ x: 138, y: 354, w: 604, h: 274, r: 88 }),
        decor: Object.freeze([
          Object.freeze({ sprite: 'rug_green', x: 460, y: 636, w: 162, h: 36, zIndex: 2, label: 'bog-rug-green', fixtureKind: 'rug' }),
          Object.freeze({ sprite: 'window_charm', x: 256, y: 452, w: 72, h: 48, zIndex: 3, label: 'bog-window-charm' }),
        ]),
      }),
    ]),
    door: Object.freeze({ sprite: 'door_asset_bottletree_exit', x: 460, y: 570, w: 128, h: 150 }),
    wallSwitch: Object.freeze({ x: 582, y: 508, w: 36, h: 56 }),
    dividerLips: Object.freeze([]),
    lanterns: Object.freeze([
      Object.freeze({ id: 'upper', sprite: 'lantern', x: 312, y: 79, w: 38, h: 78, bulbY: 102 }),
      Object.freeze({ id: 'lower', sprite: 'lantern', x: 342, y: 375, w: 38, h: 78, bulbY: 398 }),
    ]),
    // #1375: single straight climbable ladder column at x = 680 spanning upper pod (294) -> lower pod (612) -> cellar (855)
    // with floor-hole masks on both pod floors so climbing never splits across an x-offset and clears starter garden (rx=540).
    ladders: Object.freeze([
      Object.freeze({
        id: 'bog-stacked-ladder',
        x: 680,
        yTop: 294,
        yBot: CELLAR_FLOOR_Y,
        w: 58,
        holeBack: Object.freeze({ sprite: 'ladder_int_hole_back', x: 680, y: 298, w: 112, h: 28 }),
        holeCover: Object.freeze({ sprite: 'ladder_int_hole_cover', x: 680, y: 326, w: 116, h: 52 }),
        holeApron: Object.freeze({ x: 638, y: 318, w: 84, h: 34 }),
        holes: Object.freeze([
          Object.freeze({
            holeBack: Object.freeze({ sprite: 'ladder_int_hole_back', x: 680, y: 298, w: 112, h: 28 }),
            holeCover: Object.freeze({ sprite: 'ladder_int_hole_cover', x: 680, y: 326, w: 116, h: 52 }),
            holeApron: Object.freeze({ x: 638, y: 318, w: 84, h: 34 }),
          }),
          Object.freeze({
            holeBack: Object.freeze({ sprite: 'ladder_int_hole_back', x: 680, y: 616, w: 112, h: 28 }),
            holeCover: Object.freeze({ sprite: 'ladder_int_hole_cover', x: 680, y: 644, w: 116, h: 52 }),
            holeApron: Object.freeze({ x: 638, y: 636, w: 84, h: 34 }),
          }),
        ]),
        segments: Object.freeze([
          Object.freeze({ sprite: 'ladder_interior_2steps', x: 680, y: 320, w: 58, h: 78 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 680, y: 472, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 680, y: 616, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 680, y: 760, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_2steps', x: 680, y: 862, w: 58, h: 108 }),
        ]),
      }),
    ]),
    porthole: null,
    cavePlats: Object.freeze([
      Object.freeze({ id: 'bog-stacked-plat-1', sprite: 'underground_plat_1', x: 960, y: 588, w: 250, h: 104, x1: 835, x2: 1085, floorY: 532 }),
      Object.freeze({ id: 'bog-stacked-plat-2', sprite: 'underground_plat_2', x: 1118, y: 702, w: 256, h: 80, x1: 990, x2: 1245, floorY: 652 }),
      Object.freeze({ id: 'bog-stacked-plat-3', sprite: 'underground_plat_3', x: 820, y: 786, w: 268, h: 108, x1: 685, x2: 955, floorY: 728 }),
    ]),
    bottletreeTrunk: Object.freeze({ sprite: 'bottletree_body2', x: 1175, y: 782, w: 218, h: 420 }),
    mounds: Object.freeze([
      Object.freeze({ sprite: 'tree_base_root_1', x: 455, y: 850, w: 260, h: 185 }),
      Object.freeze({ sprite: 'tree_base_root_3', x: 985, y: 850, w: 270, h: 165 }),
    ]),
    ceilingSilhouettes: Object.freeze([
      Object.freeze({ sprite: 'hanging_braches1', x: 140, y: 455, w: 210, h: 165, flip: false }),
      Object.freeze({ sprite: 'hanging_braches1', x: 855, y: 448, w: 250, h: 175, flip: false }),
      Object.freeze({ sprite: 'underground_stalagtite', x: 1030, y: 430, w: 230, h: 140, flip: false }),
      Object.freeze({ sprite: 'hanging_braches1', x: 1205, y: 442, w: 245, h: 170, flip: true }),
    ]),
    foliage: Object.freeze([
      Object.freeze({ sprite: 'vine_rope', x: 824, y: 525, w: 16, h: 195, flip: false }),
      Object.freeze({ sprite: 'underground_bogwillow', x: 896, y: 504, w: 148, h: 152, flip: false }),
      Object.freeze({ sprite: 'roots_ug_3', x: 936, y: 472, w: 58, h: 168, flip: false }),
      Object.freeze({ sprite: 'vine_rope', x: 1014, y: 515, w: 16, h: 190, flip: false }),
      Object.freeze({ sprite: 'roots_ug_3', x: 1110, y: 470, w: 56, h: 164, flip: true }),
      Object.freeze({ sprite: 'underground_bogwillow', x: 1205, y: 518, w: 152, h: 156, flip: true }),
      Object.freeze({ sprite: 'roots_ug_3', x: 1308, y: 486, w: 58, h: 170, flip: false }),
    ]),
    floors: Object.freeze([
      Object.freeze({ id: 'bog-stacked-upper', x1: 192, y1: 294, x2: 778, y2: 294, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'home-floor', x1: 138, y1: 612, x2: 742, y2: 612, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'bog-stacked-plat-1', x1: 835, y1: 532, x2: 1085, y2: 532, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'bog-stacked-plat-2', x1: 990, y1: 652, x2: 1245, y2: 652, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'bog-stacked-plat-3', x1: 685, y1: 728, x2: 955, y2: 728, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'bog-apt-cellar', x1: CELLAR_LEFT, y1: CELLAR_FLOOR_Y, x2: CELLAR_RIGHT, y2: CELLAR_FLOOR_Y, pc_perm: -1, item_perm: -1 }),
    ]),
    ceilings: Object.freeze([
      Object.freeze({ id: 'bog-stacked-upper-ceil', x1: 190, y1: 54, x2: 780, y2: 54, pc_perm: 1, item_perm: 0 }),
      // Split lower-pod ceiling cleanly around the ladder hole at x = 680 (630..730) so climbing never bumps the ceiling and right side seals.
      Object.freeze({ id: 'bog-stacked-lower-ceil-l', x1: 136, y1: 354, x2: 630, y2: 354, pc_perm: 1, item_perm: 0 }),
      Object.freeze({ id: 'bog-stacked-lower-ceil-r', x1: 730, y1: 354, x2: 744, y2: 354, pc_perm: 1, item_perm: 0 }),
    ]),
    walls: Object.freeze([
      Object.freeze({ id: 'bog-stacked-upper-left', x: 190, y: 22, h: 320, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-stacked-upper-right', x: 780, y: 22, h: 320, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-stacked-lower-left', x: 136, y: 320, h: 340, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-stacked-lower-right', x: 744, y: 320, h: 336, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-cellar-left', x: CELLAR_LEFT - 2, y: 0, h: WORLD_H, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-cellar-right', x: CELLAR_RIGHT + 2, y: 0, h: WORLD_H, pc_perm: null, item_perm: null }),
    ]),
  }),

  /**
   * Style 3 ('grand', Floor 3 default): Grand 3-Pod Multi-Level (Int_sm_med_02.jpg)
   * - Upper-left small pod (x 265..655, y 42..337, floorY 294) with window_charm and floor-hole ladder at x = 455
   *   down to lower-left wide pod (x 75..755, y 315..630, floorY 588) with blue rug and lantern.
   * - Upper-right wide pod (x 635..1355, y 30..350, floorY 304) joined seamlessly to upper-left pod across
   *   x = 615..670 (294 -> 304), holding exit door, wall shelf, green rug, wall switch, and the right-side
   *   tall ladder shaft (x = 1240, y = 304..855) descending to the subterranean root cellar.
   */
  grand: Object.freeze({
    id: 'grand',
    floorY: 304,
    arriveX: 1005,
    x0: 470, // centers 7-segment placement span (room 150..900 -> world 620..1370) cleanly on upper-right entrance pod
    y0: 304 - INTERIOR_FLOOR_Y, // -316
    cellarLadderX: 1240,
    cellarTopY: 616,
    cellarMask: Object.freeze({ x: 68, y: 490, w: 1304, h: 470, r: 58 }),
    pods: Object.freeze([
      Object.freeze({
        id: 'upperLeft',
        bg: 'room_background1',
        frame: 'room_frame1a',
        x: 265,
        y: 42,
        w: 390,
        h: 295,
        floorY: 294,
        inner: Object.freeze({ x: 312, y: 84, w: 296, h: 224, r: 66 }),
        decor: Object.freeze([
          Object.freeze({ sprite: 'window_charm', x: 455, y: 170, w: 68, h: 46, zIndex: 2, label: 'bog-window-charm' }),
        ]),
      }),
      Object.freeze({
        id: 'lowerLeft',
        bg: 'room_background4',
        frame: 'room_frame4a',
        x: 75,
        y: 315,
        w: 680,
        h: 315,
        floorY: 588,
        inner: Object.freeze({ x: 122, y: 348, w: 586, h: 254, r: 84 }),
        decor: Object.freeze([
          Object.freeze({ sprite: 'rug_blue', x: 356, y: 612, w: 158, h: 35, zIndex: 2, label: 'bog-rug-blue', fixtureKind: 'rug' }),
        ]),
      }),
      Object.freeze({
        id: 'upperRight',
        bg: 'room_background4',
        frame: 'room_frame4a',
        x: 635,
        y: 30,
        w: 720,
        h: 320,
        floorY: 304,
        inner: Object.freeze({ x: 682, y: 62, w: 626, h: 256, r: 86 }),
        decor: Object.freeze([
          Object.freeze({ sprite: 'wall_shelf1', x: 796, y: 172, w: 196, h: 20, zIndex: 2, label: 'bog-wall-shelf' }),
          Object.freeze({ sprite: 'rug_green', x: 1005, y: 328, w: 160, h: 35, zIndex: 2, label: 'bog-rug-green', fixtureKind: 'rug' }),
        ]),
      }),
    ]),
    door: Object.freeze({ sprite: 'door_asset_bottletree_exit', x: 1005, y: 266, w: 124, h: 146 }),
    wallSwitch: Object.freeze({ x: 1124, y: 204, w: 36, h: 56 }),
    dividerLips: Object.freeze([
      Object.freeze({ id: 'upper-seam', x: 626, y: 304, w: 48, h: 36 }),
    ]),
    lanterns: Object.freeze([
      Object.freeze({ id: 'lowerLeft', sprite: 'lantern', x: 540, y: 369, w: 38, h: 78, bulbY: 392 }),
      // #1896: a lantern you see, clear of the door's top (it was a glow with nothing to see or move).
      Object.freeze({ id: 'upperRight', sprite: 'lantern', x: 1100, y: 83, w: 38, h: 78, bulbY: 106 }),
    ]),
    ladders: Object.freeze([
      Object.freeze({
        id: 'bog-grand-ladder-left',
        x: 455,
        yTop: 294,
        yBot: 588,
        w: 58,
        holeBack: Object.freeze({ sprite: 'ladder_int_hole_back', x: 455, y: 298, w: 112, h: 28 }),
        holeCover: Object.freeze({ sprite: 'ladder_int_hole_cover', x: 455, y: 324, w: 116, h: 50 }),
        holeApron: Object.freeze({ x: 414, y: 316, w: 82, h: 30 }),
        segments: Object.freeze([
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 455, y: 472, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 455, y: 596, w: 58, h: 158 }),
        ]),
      }),
      Object.freeze({
        id: 'bog-grand-ladder-right',
        x: 1240,
        yTop: 304,
        yBot: CELLAR_FLOOR_Y,
        w: 58,
        holeBack: Object.freeze({ sprite: 'ladder_int_hole_back', x: 1240, y: 308, w: 112, h: 28 }),
        holeCover: Object.freeze({ sprite: 'ladder_int_hole_cover', x: 1240, y: 334, w: 116, h: 52 }),
        holeApron: Object.freeze({ x: 1198, y: 326, w: 84, h: 32 }),
        segments: Object.freeze([
          Object.freeze({ sprite: 'ladder_interior_2steps', x: 1240, y: 328, w: 58, h: 78 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 1240, y: 484, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 1240, y: 640, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 1240, y: 796, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_2steps', x: 1240, y: 862, w: 58, h: 86 }),
        ]),
      }),
    ]),
    porthole: null,
    cavePlats: Object.freeze([]),
    bottletreeTrunk: null,
    mounds: Object.freeze([
      Object.freeze({ sprite: 'tree_base_root_2', x: 420, y: 850, w: 235, h: 165 }),
      Object.freeze({ sprite: 'tree_base_root_1', x: 865, y: 850, w: 280, h: 210 }),
      Object.freeze({ sprite: 'tree_base_root_3', x: 1180, y: 850, w: 230, h: 155 }),
    ]),
    ceilingSilhouettes: Object.freeze([
      Object.freeze({ sprite: 'hanging_braches1', x: 825, y: 635, w: 245, h: 175, flip: false }),
      Object.freeze({ sprite: 'underground_stalagtite', x: 1015, y: 618, w: 230, h: 140, flip: false }),
      Object.freeze({ sprite: 'hanging_braches1', x: 1190, y: 635, w: 240, h: 170, flip: true }),
    ]),
    foliage: Object.freeze([
      Object.freeze({ sprite: 'underground_bogwillow', x: 210, y: 716, w: 146, h: 150, flip: false }),
      Object.freeze({ sprite: 'vine_rope', x: 256, y: 726, w: 16, h: 190, flip: false }),
      Object.freeze({ sprite: 'roots_ug_3', x: 350, y: 696, w: 54, h: 158, flip: false }),
      Object.freeze({ sprite: 'vine_rope', x: 444, y: 726, w: 16, h: 190, flip: false }),
      Object.freeze({ sprite: 'underground_bogwillow', x: 560, y: 716, w: 144, h: 148, flip: true }),
      Object.freeze({ sprite: 'vine_rope', x: 636, y: 726, w: 16, h: 190, flip: false }),
      Object.freeze({ sprite: 'roots_ug_3', x: 742, y: 682, w: 58, h: 168, flip: false }),
      Object.freeze({ sprite: 'vine_rope', x: 824, y: 720, w: 16, h: 192, flip: false }),
      Object.freeze({ sprite: 'underground_bogwillow', x: 892, y: 716, w: 150, h: 154, flip: false }),
      Object.freeze({ sprite: 'roots_ug_3', x: 932, y: 680, w: 56, h: 162, flip: true }),
      Object.freeze({ sprite: 'vine_rope', x: 1012, y: 720, w: 16, h: 192, flip: false }),
      Object.freeze({ sprite: 'roots_ug_3', x: 1122, y: 684, w: 58, h: 168, flip: false }),
      Object.freeze({ sprite: 'underground_bogwillow', x: 1210, y: 714, w: 148, h: 152, flip: true }),
      Object.freeze({ sprite: 'roots_ug_3', x: 1310, y: 690, w: 56, h: 162, flip: true }),
    ]),
    floors: Object.freeze([
      Object.freeze({ id: 'bog-grand-upper-left', x1: 312, y1: 294, x2: 615, y2: 294, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'bog-grand-threshold', x1: 615, y1: 294, x2: 670, y2: 304, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'home-floor', x1: 670, y1: 304, x2: 1308, y2: 304, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'bog-grand-lower-left', x1: 122, y1: 588, x2: 708, y2: 588, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'bog-apt-cellar', x1: CELLAR_LEFT, y1: CELLAR_FLOOR_Y, x2: CELLAR_RIGHT, y2: CELLAR_FLOOR_Y, pc_perm: -1, item_perm: -1 }),
    ]),
    ceilings: Object.freeze([
      Object.freeze({ id: 'bog-grand-ul-ceil', x1: 310, y1: 84, x2: 615, y2: 84, pc_perm: 1, item_perm: 0 }),
      Object.freeze({ id: 'bog-grand-mid-ceil', x1: 615, y1: 84, x2: 680, y2: 62, pc_perm: 1, item_perm: 0 }),
      Object.freeze({ id: 'bog-grand-ur-ceil', x1: 680, y1: 62, x2: 1310, y2: 62, pc_perm: 1, item_perm: 0 }),
      // Split lower-left ceiling cleanly around the inner ladder hole at x = 455 so climbing never bumps the ceiling.
      Object.freeze({ id: 'bog-grand-ll-ceil-l', x1: 120, y1: 348, x2: 405, y2: 348, pc_perm: 1, item_perm: 0 }),
      Object.freeze({ id: 'bog-grand-ll-ceil-r', x1: 505, y1: 348, x2: 710, y2: 348, pc_perm: 1, item_perm: 0 }),
    ]),
    walls: Object.freeze([
      Object.freeze({ id: 'bog-grand-ul-left', x: 310, y: 42, h: 295, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-grand-ur-right', x: 1310, y: 30, h: 320, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-grand-ll-left', x: 120, y: 315, h: 315, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-grand-ll-right', x: 710, y: 315, h: 315, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-cellar-left', x: CELLAR_LEFT - 2, y: 0, h: WORLD_H, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-cellar-right', x: CELLAR_RIGHT + 2, y: 0, h: WORLD_H, pc_perm: null, item_perm: null }),
    ]),
  }),

  /**
   * Style 4 ('loft'): Open Loft (#1423 / I517)
   * - Two wide seamlessly level Bottletree pods spanning x = 124..1316 at floorY = 496 with zero center exit door
   *   so the full wall and floor stay open for decorating.
   * - Right-side continuous ladder shaft at x = 1240 climbing from the root cellar (y = 855) through the main pod
   *   floor hole (y = 496) straight up to the ceiling exit hatch (yTop = 256, head tucked cleanly under y = 150).
   */
  loft: Object.freeze({
    id: 'loft',
    floorY: 496,
    arriveX: 1165,
    x0: 140,
    y0: 496 - INTERIOR_FLOOR_Y, // -124
    cellarLadderX: 1240,
    cellarTopY: 540,
    cellarMask: Object.freeze({ x: 68, y: 496, w: 1304, h: 464, r: 58 }),
    pods: Object.freeze([
      Object.freeze({
        id: 'left',
        bg: 'room_background4',
        frame: 'room_frame4a',
        x: 75,
        y: 110,
        w: 690,
        h: 430,
        floorY: 496,
        inner: Object.freeze({ x: 124, y: 150, w: 592, h: 356, r: 94 }),
        decor: Object.freeze([
          Object.freeze({ sprite: 'wall_shelf1', x: 420, y: 266, w: 226, h: 22, zIndex: 3, label: 'bog-wall-shelf' }),
          Object.freeze({ sprite: 'rug_red', x: 420, y: 522, w: 162, h: 36, zIndex: 2, label: 'bog-rug-red', fixtureKind: 'rug' }),
          Object.freeze({ sprite: 'window_charm', x: 248, y: 266, w: 72, h: 48, zIndex: 3, label: 'bog-window-charm' }),
        ]),
      }),
      Object.freeze({
        id: 'right',
        bg: 'room_background4',
        frame: 'room_frame4a',
        x: 675,
        y: 110,
        w: 690,
        h: 430,
        floorY: 496,
        inner: Object.freeze({ x: 724, y: 150, w: 592, h: 356, r: 94 }),
        decor: Object.freeze([
          Object.freeze({ sprite: 'rug_green', x: 980, y: 522, w: 162, h: 36, zIndex: 2, label: 'bog-rug-green', fixtureKind: 'rug' }),
        ]),
      }),
    ]),
    door: Object.freeze({ sprite: 'ladder_int_hole_cover', x: 1240, y: 156, w: 120, h: 54, ceilingExit: true }),
    // #1715: the exit door when its owner picks one here instead of the ladder (js/apartment-fixtures.js), over the green rug.
    otherDoor: Object.freeze({ podId: 'right', sprite: 'door_asset_bottletree_exit', x: 980, y: 444, w: 128, h: 150 }),
    wallSwitch: Object.freeze({ x: 1152, y: 414, w: 36, h: 56 }),
    dividerLips: Object.freeze([
      Object.freeze({ id: 'left-right', x: 708, y: 506, w: 30, h: 34 }),
    ]),
    lanterns: Object.freeze([
      Object.freeze({ id: 'left', sprite: 'lantern', x: 560, y: 186, w: 40, h: 82, bulbY: 210 }),
      Object.freeze({ id: 'right', sprite: 'lantern', x: 860, y: 186, w: 40, h: 82, bulbY: 210 }),
    ]),
    ladders: Object.freeze([
      Object.freeze({
        id: 'bog-loft-ladder',
        x: 1240,
        yTop: 256,
        yBot: CELLAR_FLOOR_Y,
        w: 58,
        ceilingExit: true,
        holeBack: Object.freeze({ sprite: 'ladder_int_hole_back', x: 1240, y: 500, w: 116, h: 28 }),
        holeCover: Object.freeze({ sprite: 'ladder_int_hole_cover', x: 1240, y: 528, w: 120, h: 54 }),
        holeApron: Object.freeze({ x: 1198, y: 520, w: 84, h: 36 }),
        segments: Object.freeze([
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 1240, y: 262, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 1240, y: 416, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_2steps', x: 1240, y: 516, w: 58, h: 108 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 1240, y: 668, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 1240, y: 820, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_2steps', x: 1240, y: 862, w: 58, h: 86 }),
        ]),
      }),
    ]),
    porthole: null,
    cavePlats: Object.freeze([]),
    bottletreeTrunk: null,
    mounds: Object.freeze([
      Object.freeze({ sprite: 'tree_base_root_2', x: 372, y: 850, w: 230, h: 170 }),
      Object.freeze({ sprite: 'tree_base_root_1', x: 810, y: 850, w: 300, h: 215 }),
      Object.freeze({ sprite: 'tree_base_root_3', x: 1165, y: 850, w: 265, h: 155 }),
    ]),
    ceilingSilhouettes: Object.freeze([
      Object.freeze({ sprite: 'hanging_braches1', x: 160, y: 615, w: 240, h: 175, flip: false }),
      Object.freeze({ sprite: 'underground_stalagtite', x: 385, y: 595, w: 215, h: 130, flip: false }),
      Object.freeze({ sprite: 'hanging_braches1', x: 585, y: 615, w: 235, h: 170, flip: true }),
      Object.freeze({ sprite: 'underground_stalagtite', x: 785, y: 605, w: 210, h: 120, flip: true }),
      Object.freeze({ sprite: 'hanging_braches1', x: 985, y: 615, w: 230, h: 165, flip: false }),
      Object.freeze({ sprite: 'underground_stalagtite', x: 1175, y: 598, w: 225, h: 132, flip: false }),
    ]),
    foliage: Object.freeze([
      Object.freeze({ sprite: 'underground_bogwillow', x: 222, y: 672, w: 146, h: 150, flip: false }),
      Object.freeze({ sprite: 'vine_rope', x: 266, y: 684, w: 16, h: 195, flip: false }),
      Object.freeze({ sprite: 'vine_rope', x: 456, y: 684, w: 16, h: 195, flip: false }),
      Object.freeze({ sprite: 'underground_bogwillow', x: 556, y: 674, w: 150, h: 154, flip: true }),
      Object.freeze({ sprite: 'vine_rope', x: 646, y: 684, w: 16, h: 195, flip: false }),
      Object.freeze({ sprite: 'roots_ug_3', x: 742, y: 652, w: 58, h: 168, flip: false }),
      Object.freeze({ sprite: 'vine_rope', x: 836, y: 684, w: 16, h: 195, flip: false }),
      Object.freeze({ sprite: 'underground_bogwillow', x: 898, y: 670, w: 144, h: 148, flip: false }),
      Object.freeze({ sprite: 'vine_rope', x: 1026, y: 684, w: 16, h: 195, flip: false }),
      Object.freeze({ sprite: 'roots_ug_3', x: 1122, y: 650, w: 56, h: 162, flip: true }),
      Object.freeze({ sprite: 'underground_bogwillow', x: 1218, y: 672, w: 148, h: 152, flip: true }),
    ]),
    floors: Object.freeze([
      Object.freeze({ id: 'home-floor', x1: 124, y1: 496, x2: 1316, y2: 496, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'bog-apt-cellar', x1: CELLAR_LEFT, y1: CELLAR_FLOOR_Y, x2: CELLAR_RIGHT, y2: CELLAR_FLOOR_Y, pc_perm: -1, item_perm: -1 }),
    ]),
    ceilings: Object.freeze([
      Object.freeze({ id: 'bog-loft-left-ceil', x1: 122, y1: 150, x2: 724, y2: 150, pc_perm: 1, item_perm: 0 }),
      // Split right-pod ceiling cleanly around the ceiling exit ladder shaft at x = 1240 (1190..1290).
      Object.freeze({ id: 'bog-loft-right-ceil-l', x1: 724, y1: 150, x2: 1190, y2: 150, pc_perm: 1, item_perm: 0 }),
      Object.freeze({ id: 'bog-loft-right-ceil-r', x1: 1290, y1: 150, x2: 1318, y2: 150, pc_perm: 1, item_perm: 0 }),
    ]),
    walls: Object.freeze([
      Object.freeze({ id: 'bog-loft-left-wall', x: 122, y: 110, h: 430, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-loft-right-wall', x: 1318, y: 110, h: 430, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-cellar-left', x: CELLAR_LEFT - 2, y: 0, h: WORLD_H, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-cellar-right', x: CELLAR_RIGHT + 2, y: 0, h: WORLD_H, pc_perm: null, item_perm: null }),
    ]),
  }),
  /**
   * Style 5 ('den'): Downstairs Den (#1411 / #1572, Osprey; Austin 2026-12-19, Explainer dec-19-afternoon-check
   * call 9; ours: Glitch's Firebog apartments had no such plan). #1411 asked for a downstairs room to decorate;
   * Open Loft's "cellar" was the root garden. Built from the same CC0 Bottletree pod art as the other four.
   * - Wide main floor: two level pods (x 75..1365, floorY 310) with the arched exit door on the left.
   * - Roomy downstairs pod (x 460..1340, y 330..660, floorY 616) under the right half, with its own lantern,
   *   rug and wall shelf.
   * - One straight ladder at x = 1240 (as Grand 3-Pod's and Open Loft's, clear of the root cellar's starter
   *   garden and Patches) through floor holes in both floors, down to the root cellar (y = 855).
   * - The root cavern opens beside the downstairs pod on the left.
   */
  den: Object.freeze({
    id: 'den',
    floorY: 310,
    arriveX: 300,
    x0: -105, // centers the 7-segment placement span on the left main pod (inner centre 420)
    y0: 310 - INTERIOR_FLOOR_Y, // -310
    cellarLadderX: 1240,
    cellarTopY: 644,
    cellarMask: Object.freeze({ x: 68, y: 480, w: 1304, h: 480, r: 58 }),
    pods: Object.freeze([
      Object.freeze({
        id: 'mainLeft',
        bg: 'room_background4',
        frame: 'room_frame4a',
        x: 75,
        y: 24,
        w: 690,
        h: 330,
        floorY: 310,
        inner: Object.freeze({ x: 124, y: 58, w: 592, h: 266, r: 88 }),
        decor: Object.freeze([
          Object.freeze({ sprite: 'window_charm', x: 520, y: 170, w: 72, h: 48, zIndex: 3, label: 'bog-window-charm' }),
        ]),
      }),
      Object.freeze({
        id: 'mainRight',
        bg: 'room_background4',
        frame: 'room_frame4a',
        x: 675,
        y: 24,
        w: 690,
        h: 330,
        floorY: 310,
        inner: Object.freeze({ x: 724, y: 58, w: 592, h: 266, r: 88 }),
        decor: Object.freeze([
          Object.freeze({ sprite: 'wall_shelf1', x: 920, y: 172, w: 226, h: 22, zIndex: 3, label: 'bog-wall-shelf' }),
          Object.freeze({ sprite: 'rug_green', x: 1040, y: 334, w: 162, h: 36, zIndex: 2, label: 'bog-rug-green', fixtureKind: 'rug' }),
        ]),
      }),
      Object.freeze({
        id: 'downstairs',
        bg: 'room_background4',
        frame: 'room_frame4a',
        x: 460,
        y: 330,
        w: 880,
        h: 330,
        floorY: 616,
        inner: Object.freeze({ x: 509, y: 364, w: 782, h: 266, r: 92 }),
        decor: Object.freeze([
          Object.freeze({ sprite: 'wall_shelf1', x: 700, y: 478, w: 226, h: 22, zIndex: 3, label: 'bog-wall-shelf-den' }),
          Object.freeze({ sprite: 'rug_red', x: 880, y: 640, w: 162, h: 36, zIndex: 2, label: 'bog-rug-red', fixtureKind: 'rug' }),
        ]),
      }),
    ]),
    door: Object.freeze({ sprite: 'door_asset_bottletree_exit', x: 300, y: 270, w: 124, h: 146 }),
    wallSwitch: Object.freeze({ x: 420, y: 210, w: 36, h: 56 }),
    dividerLips: Object.freeze([
      Object.freeze({ id: 'left-right', x: 708, y: 320, w: 30, h: 34 }),
    ]),
    lanterns: Object.freeze([
      Object.freeze({ id: 'mainLeft', sprite: 'lantern', x: 610, y: 79, w: 38, h: 78, bulbY: 102 }),
      Object.freeze({ id: 'mainRight', sprite: 'lantern', x: 1100, y: 79, w: 38, h: 78, bulbY: 102 }), // #1896
      Object.freeze({ id: 'downstairs', sprite: 'lantern', x: 1060, y: 385, w: 38, h: 78, bulbY: 408 }),
    ]),
    ladders: Object.freeze([
      Object.freeze({
        id: 'bog-den-ladder',
        x: 1240,
        yTop: 310,
        yBot: CELLAR_FLOOR_Y,
        w: 58,
        holeBack: Object.freeze({ sprite: 'ladder_int_hole_back', x: 1240, y: 314, w: 112, h: 28 }),
        holeCover: Object.freeze({ sprite: 'ladder_int_hole_cover', x: 1240, y: 342, w: 116, h: 52 }),
        holeApron: Object.freeze({ x: 1198, y: 334, w: 84, h: 34 }),
        holes: Object.freeze([
          Object.freeze({
            holeBack: Object.freeze({ sprite: 'ladder_int_hole_back', x: 1240, y: 314, w: 112, h: 28 }),
            holeCover: Object.freeze({ sprite: 'ladder_int_hole_cover', x: 1240, y: 342, w: 116, h: 52 }),
            holeApron: Object.freeze({ x: 1198, y: 334, w: 84, h: 34 }),
          }),
          Object.freeze({
            holeBack: Object.freeze({ sprite: 'ladder_int_hole_back', x: 1240, y: 620, w: 112, h: 28 }),
            holeCover: Object.freeze({ sprite: 'ladder_int_hole_cover', x: 1240, y: 648, w: 116, h: 52 }),
            holeApron: Object.freeze({ x: 1198, y: 640, w: 84, h: 34 }),
          }),
        ]),
        segments: Object.freeze([
          Object.freeze({ sprite: 'ladder_interior_2steps', x: 1240, y: 336, w: 58, h: 78 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 1240, y: 488, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 1240, y: 632, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_4steps', x: 1240, y: 776, w: 58, h: 158 }),
          Object.freeze({ sprite: 'ladder_interior_2steps', x: 1240, y: 862, w: 58, h: 108 }),
        ]),
      }),
    ]),
    porthole: null,
    cavePlats: Object.freeze([]),
    bottletreeTrunk: null,
    mounds: Object.freeze([
      Object.freeze({ sprite: 'tree_base_root_2', x: 260, y: 850, w: 235, h: 165 }),
      Object.freeze({ sprite: 'tree_base_root_1', x: 760, y: 850, w: 280, h: 210 }),
      Object.freeze({ sprite: 'tree_base_root_3', x: 1130, y: 850, w: 230, h: 155 }),
    ]),
    ceilingSilhouettes: Object.freeze([
      Object.freeze({ sprite: 'hanging_braches1', x: 170, y: 610, w: 230, h: 170, flip: false }),
      Object.freeze({ sprite: 'underground_stalagtite', x: 370, y: 600, w: 200, h: 126, flip: true }),
      Object.freeze({ sprite: 'hanging_braches1', x: 640, y: 735, w: 240, h: 170, flip: true }),
      Object.freeze({ sprite: 'underground_stalagtite', x: 900, y: 722, w: 220, h: 126, flip: false }),
      Object.freeze({ sprite: 'hanging_braches1', x: 1140, y: 735, w: 230, h: 165, flip: false }),
    ]),
    foliage: Object.freeze([
      Object.freeze({ sprite: 'underground_bogwillow', x: 200, y: 740, w: 146, h: 150, flip: false }),
      Object.freeze({ sprite: 'vine_rope', x: 300, y: 700, w: 16, h: 195, flip: false }),
      Object.freeze({ sprite: 'roots_ug_3', x: 400, y: 690, w: 56, h: 162, flip: true }),
      Object.freeze({ sprite: 'vine_rope', x: 560, y: 790, w: 16, h: 130, flip: false }),
      Object.freeze({ sprite: 'underground_bogwillow', x: 700, y: 800, w: 150, h: 154, flip: true }),
      Object.freeze({ sprite: 'roots_ug_3', x: 820, y: 790, w: 58, h: 120, flip: false }),
      Object.freeze({ sprite: 'vine_rope', x: 960, y: 790, w: 16, h: 130, flip: false }),
      Object.freeze({ sprite: 'underground_bogwillow', x: 1040, y: 800, w: 144, h: 148, flip: false }),
      Object.freeze({ sprite: 'roots_ug_3', x: 1330, y: 790, w: 56, h: 150, flip: true }),
    ]),
    floors: Object.freeze([
      Object.freeze({ id: 'home-floor', x1: 124, y1: 310, x2: 1316, y2: 310, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'bog-den-floor', x1: 509, y1: 616, x2: 1291, y2: 616, pc_perm: -1, item_perm: -1 }),
      Object.freeze({ id: 'bog-apt-cellar', x1: CELLAR_LEFT, y1: CELLAR_FLOOR_Y, x2: CELLAR_RIGHT, y2: CELLAR_FLOOR_Y, pc_perm: -1, item_perm: -1 }),
    ]),
    ceilings: Object.freeze([
      Object.freeze({ id: 'bog-den-main-left-ceil', x1: 122, y1: 58, x2: 724, y2: 58, pc_perm: 1, item_perm: 0 }),
      Object.freeze({ id: 'bog-den-main-right-ceil', x1: 724, y1: 58, x2: 1318, y2: 58, pc_perm: 1, item_perm: 0 }),
      // Split the downstairs ceiling around the ladder hole at x = 1240 (1190..1290) so climbing never bumps it.
      Object.freeze({ id: 'bog-den-ceil-l', x1: 507, y1: 364, x2: 1190, y2: 364, pc_perm: 1, item_perm: 0 }),
      Object.freeze({ id: 'bog-den-ceil-r', x1: 1290, y1: 364, x2: 1293, y2: 364, pc_perm: 1, item_perm: 0 }),
    ]),
    walls: Object.freeze([
      Object.freeze({ id: 'bog-den-main-left', x: 122, y: 24, h: 330, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-den-main-right', x: 1318, y: 24, h: 330, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-den-left', x: 507, y: 330, h: 330, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-den-right', x: 1293, y: 330, h: 326, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-cellar-left', x: CELLAR_LEFT - 2, y: 0, h: WORLD_H, pc_perm: null, item_perm: null }),
      Object.freeze({ id: 'bog-cellar-right', x: CELLAR_RIGHT + 2, y: 0, h: WORLD_H, pc_perm: null, item_perm: null }),
    ]),
  }),
});

/**
 * Look up the full geometry & visual spec for a Bog Apartment style ('twin' | 'stacked' | 'grand' | 'loft' | 'den').
 * #1715: with `fixtures` (the room's saved `bogFixtures`), as its owner set the way out, the switch, the lanterns and the wall shelves. PURE.
 */
export function bogStyleSpec(style = 'twin', fixtures = null) {
  const id = Object.prototype.hasOwnProperty.call(SOURCE_STYLES, style) ? style : 'twin';
  if (!servedStyles.has(id)) servedStyles.set(id, bogFloorsInView(SOURCE_STYLES[id]));
  const spec = servedStyles.get(id);
  const saved = fixtures?.[id];
  if (!saved || typeof saved !== 'object') return spec;
  const key = JSON.stringify(saved);
  if (setStyles.get(id)?.key !== key) setStyles.set(id, { key, spec: fixtureSpec(spec, saved, bogPodFrameRow) });
  return setStyles.get(id).spec;
}

/** bogStyleSpec's layouts, worked out once each; and each as last set by an owner. */
const servedStyles = new Map();
const setStyles = new Map();

/** #1715: a room's `bogFixtures` cleaned (each known layout: js/apartment-fixtures.js cleanLayoutFixtures), or null for none. PURE. */
export function cleanBogFixtures(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const id of BOG_APARTMENT_STYLES) {
    const row = Object.prototype.hasOwnProperty.call(raw, id) ? cleanLayoutFixtures(bogStyleSpec(id), raw[id], bogPodFrameRow) : null;
    if (row) out[id] = row;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * #1609: the lower half of each pod frame's art, measured once from its alpha (room_frame4a@1.5x.webp,
 * room_frame1a@1.5x.webp; the sprites are stretched to the pod's w x h). Rows are
 * [fy, outerLeft, openingLeft, openingRight, outerRight]: fy down the frame, x as fractions of its width,
 * the opening null where the frame's solid bottom runs right across. Above fy 0.5 the sides stand straight
 * and the first row serves.
 */
const POD_FRAME_SHAPES = Object.freeze({
  room_frame4a: Object.freeze([
    [0.5, 0, 0.067, 0.932, 0.998], [0.6, 0.002, 0.071, 0.931, 1], [0.65, 0.005, 0.076, 0.927, 0.998],
    [0.7, 0.011, 0.086, 0.919, 0.994], [0.75, 0.02, 0.101, 0.905, 0.986], [0.8, 0.033, 0.127, 0.88, 0.973],
    [0.82, 0.04, 0.141, 0.866, 0.967], [0.84, 0.049, 0.16, 0.848, 0.959], [0.85, 0.054, 0.172, 0.837, 0.954],
    [0.86, 0.059, 0.186, 0.824, 0.949], [0.87, 0.064, 0.203, 0.808, 0.944], [0.88, 0.071, 0.227, 0.785, 0.938],
    [0.89, 0.077, 0.26, 0.756, 0.931], [0.9, 0.085, 0.328, 0.702, 0.924], [0.91, 0.094, null, null, 0.916],
    [0.92, 0.103, null, null, 0.907], [0.94, 0.125, null, null, 0.886], [0.96, 0.157, null, null, 0.856],
    [0.98, 0.207, null, null, 0.81], [0.99, 0.253, null, null, 0.77],
  ]),
  room_frame1a: Object.freeze([
    [0.5, 0, 0.121, 0.874, 0.998], [0.6, 0.002, 0.12, 0.88, 1], [0.65, 0.005, 0.123, 0.879, 0.998],
    [0.7, 0.011, 0.129, 0.874, 0.993], [0.75, 0.021, 0.138, 0.865, 0.985], [0.8, 0.035, 0.157, 0.849, 0.972],
    [0.82, 0.042, 0.167, 0.839, 0.965], [0.84, 0.051, 0.18, 0.826, 0.956], [0.85, 0.056, 0.189, 0.817, 0.951],
    [0.86, 0.062, 0.198, 0.809, 0.946], [0.87, 0.068, 0.21, 0.798, 0.94], [0.88, 0.075, 0.223, 0.785, 0.934],
    [0.89, 0.082, 0.241, 0.768, 0.927], [0.9, 0.09, 0.265, 0.746, 0.92], [0.91, 0.099, 0.305, 0.71, 0.91],
    [0.92, 0.109, null, null, 0.901], [0.94, 0.134, null, null, 0.877], [0.96, 0.17, null, null, 0.843],
    [0.98, 0.233, null, null, 0.786], [0.99, 0.32, null, null, 0.724],
  ]),
});

/**
 * #1609: where pod `pod`'s frame art lies on world row `y`: `outer` is the frame's whole span (art and
 * opening), `opening` the see-through room inside it (null below it). Null where the frame has no art. PURE.
 */
export function bogPodFrameRow(pod, y) {
  const rows = POD_FRAME_SHAPES[pod.frame] || POD_FRAME_SHAPES.room_frame4a;
  const fy = (y - pod.y) / pod.h;
  if (!(fy >= 0) || fy > rows[rows.length - 1][0]) return null;
  let i = 0;
  while (i < rows.length - 2 && rows[i + 1][0] < fy) i += 1;
  const a = rows[i];
  const b = rows[i + 1];
  const t = Math.min(1, Math.max(0, (fy - a[0]) / (b[0] - a[0])));
  const clip = pod.frameClipRight ?? Infinity;
  const at = (k) => Math.min(clip, pod.x + (a[k] + (b[k] - a[k]) * t) * pod.w);
  return {
    outer: [at(1), at(4)],
    opening: a[2] == null || b[2] == null ? null : [at(2), at(3)],
  };
}

/**
 * #1609: the boxes an avatar standing at (x, floor y) fills, measured off the live avatar (Open Loft,
 * 2026-12-19): each reaches `left`/`right` px beside its x, from `top` px above its feet to `bottom` px
 * below them (negative: above). Shoes and legs are narrow; the hair is wide but rides high, where the
 * frames' straight sides cover it.
 */
export const BOG_AVATAR_BOXES = Object.freeze([
  Object.freeze({ left: 18, right: 18, top: 40, bottom: 4 }), // shoes and legs
  Object.freeze({ left: 22, right: 22, top: 84, bottom: -40 }), // body
  Object.freeze({ left: 36, right: 36, top: 134, bottom: -84 }), // head and hair
]);

const SEAL_TUCK = 4; // px each seal reaches under the frame art beside it, so no hairline shows.

/** The walk floors that run through a pod (not the root cellar or the open cave ledges). PURE. */
function podWalkFloors(spec) {
  return spec.floors.filter((f) => {
    const mx = (f.x1 + f.x2) / 2;
    const my = (f.y1 + f.y2) / 2;
    return spec.pods.some((p) => mx >= p.x && mx <= p.x + p.w && my >= p.y && my <= p.y + p.h);
  });
}

/** The x span avatars walking floor `f` fill on row `y` (boxes swept along it), or null. PURE. */
function sweptSpan(f, y, box) {
  // An avatar at x fills row y when its feet (on the floor) sit in [y - bottom, y + top].
  const lo = y - box.bottom;
  const hi = y + box.top;
  let x1 = f.x1;
  let x2 = f.x2;
  if (f.y1 === f.y2) {
    if (f.y1 < lo || f.y1 > hi) return null;
  } else {
    const xAt = (fy) => f.x1 + ((fy - f.y1) * (f.x2 - f.x1)) / (f.y2 - f.y1);
    const xa = xAt(lo);
    const xb = xAt(hi);
    x1 = Math.max(f.x1, Math.min(xa, xb));
    x2 = Math.min(f.x2, Math.max(xa, xb));
    if (x1 > x2) return null;
  }
  return [x1 - box.left, x2 + box.right];
}

/** Subtract the sorted, merged `cover` spans from span `s`. PURE. */
function spanMinus(s, cover) {
  const out = [];
  let x = s[0];
  for (const [c1, c2] of cover) {
    if (c2 <= x) continue;
    if (c1 >= s[1]) break;
    if (c1 > x) out.push([x, c1]);
    x = Math.max(x, c2);
  }
  if (x < s[1]) out.push([x, s[1]]);
  return out;
}

/**
 * #1609: where an avatar walking `spec`'s pod floors would show outside every pod frame. The frames draw
 * over the avatar, so wherever it walks behind one (seams between pods, the ends of a floor), any of it
 * past the frame art (the notch between two pods' rounded bottoms) showed against the cave. Returns
 * {y, x1, x2} row runs (1 px rows). PURE.
 */
export function bogFrameGaps(spec, boxes = BOG_AVATAR_BOXES) {
  const floors = podWalkFloors(spec);
  if (!floors.length) return [];
  const yMin = Math.floor(Math.min(...floors.map((f) => Math.min(f.y1, f.y2))) - Math.max(...boxes.map((b) => b.top)));
  const yMax = Math.ceil(Math.max(...floors.map((f) => Math.max(f.y1, f.y2))) + Math.max(...boxes.map((b) => b.bottom)));
  const gaps = [];
  for (let y = yMin; y <= yMax; y += 1) {
    const cover = spec.pods
      .map((p) => bogPodFrameRow(p, y)?.outer)
      .filter(Boolean)
      .sort((a, b) => a[0] - b[0])
      .reduce((m, s) => {
        const last = m[m.length - 1];
        if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
        else m.push([...s]);
        return m;
      }, []);
    for (const f of floors) {
      for (const box of boxes) {
        const s = sweptSpan(f, y, box);
        if (!s) continue;
        // `open1`/`open2`: that end of the gap is the avatar's own edge out in the cave, not a frame.
        for (const [x1, x2] of spanMinus(s, cover)) if (x2 - x1 > 0.5) gaps.push({ y, x1, x2, open1: x1 === s[0], open2: x2 === s[1] });
      }
    }
  }
  return gaps;
}

/** Convex hull of [x, y] points (monotone chain), clockwise on screen. PURE. */
function convexHull(points) {
  const p = [...new Map(points.map((q) => [`${q[0]},${q[1]}`, q])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const h = [];
    for (const q of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half([...p].reverse())];
}

const bogSealCache = new Map();

/**
 * #1609 (seals #1467's divider lips' job from the frames' own shape): dark seal polygons over every
 * frame gap of `spec` (bogFrameGaps), each tucked SEAL_TUCK px under the frame art beside it, so no part
 * of an avatar walking behind a pod frame shows past it. One polygon per run of touching rows. PURE.
 */
export function bogFrameSeals(spec, boxes = BOG_AVATAR_BOXES) {
  const key = boxes === BOG_AVATAR_BOXES ? spec.id : null;
  if (key && bogSealCache.has(key)) return bogSealCache.get(key);
  const groups = [];
  for (const g of bogFrameGaps(spec, boxes)) {
    const grp = groups.find((gr) => {
      const last = gr.rows[gr.rows.length - 1];
      return (last.y === g.y - 1 || last.y === g.y) && g.x1 <= last.x2 + 1 && g.x2 >= last.x1 - 1;
    });
    if (grp) {
      const last = grp.rows[grp.rows.length - 1];
      if (last.y === g.y) {
        if (g.x1 < last.x1) Object.assign(last, { x1: g.x1, open1: g.open1 });
        if (g.x2 > last.x2) Object.assign(last, { x2: g.x2, open2: g.open2 });
      } else grp.rows.push({ ...g });
    } else groups.push({ rows: [{ ...g }] });
  }
  const seals = groups.map((gr, i) => {
    // The hull of the gap's rows, each tucked SEAL_TUCK px under the frame beside it (1 px past an end
    // out in the cave, so a seal there squares off the frame's corner no further than the feet reach).
    const pts = [];
    gr.rows.forEach((r, k) => {
      const ys = [r.y];
      if (k === 0) ys.push(r.y - SEAL_TUCK);
      if (k === gr.rows.length - 1) ys.push(r.y + 2);
      const x1 = Math.floor(r.x1) - (r.open1 ? 1 : SEAL_TUCK);
      const x2 = Math.ceil(r.x2) + (r.open2 ? 1 : SEAL_TUCK);
      for (const y of ys) pts.push([x1, y], [x2, y]);
    });
    const hull = convexHull(pts);
    const xs = hull.map((p) => p[0]);
    const ys = hull.map((p) => p[1]);
    return Object.freeze({
      id: `seal-${i + 1}`,
      x1: Math.min(...xs),
      x2: Math.max(...xs),
      y1: Math.min(...ys),
      y2: Math.max(...ys),
      points: Object.freeze(hull.flat()),
    });
  });
  if (key) bogSealCache.set(key, seals);
  return seals;
}

/**
 * Call 182 (#1609, Austin 2026-12-20: "stop the floor at the opening"): the x span an avatar standing on a
 * level floor at `floorY` in `pod` can take with all of it inside the frame's opening, {lo, hi} (lo > hi:
 * nowhere). Every BOG_AVATAR_BOXES row above the floor line counts; at and below it the floor and the
 * frame's rim are drawn anyway. PURE.
 */
export function bogPodViewSpan(pod, floorY, boxes = BOG_AVATAR_BOXES) {
  let lo = -Infinity;
  let hi = Infinity;
  for (const b of boxes) {
    for (let y = floorY - b.top; y <= floorY - Math.max(1, -b.bottom); y += 1) {
      const room = bogPodFrameRow(pod, y)?.opening;
      if (!room) return { lo: Infinity, hi: -Infinity };
      lo = Math.max(lo, room[0] + b.left);
      hi = Math.min(hi, room[1] - b.right);
    }
  }
  return { lo, hi };
}

/** #1894: a rim is walked in pieces of about this many px, up to this steep (rise over run), with a shoe's outer edge this far over it. */
const RIM_STEP = 12;
const RIM_MAX_SLOPE = 1;
const RIM_SHOE = 9;

/**
 * #1894 (The Catface): the way on past a floor's end, up the curve of the pod's own frame. Call 182 stopped the
 * floor where an avatar's shoes met the frame's rounded corner, so the corner's whole width was lost (139 px of
 * the den's downstairs, its shelf with it). The feet now follow the rim the frame draws, so they stay in sight,
 * until it is too steep to walk or the body or head would pass behind the frame's side. From `x` on `floorY`
 * toward `side`, never past `limit`; returns the points [x, y] from the floor's end out, the first [x, floorY],
 * or [] where the rim gives no room. PURE.
 */
export function bogPodRim(pod, floorY, side, x, limit, boxes = BOG_AVATAR_BOXES) {
  const dir = side === 'left' ? -1 : 1;
  const inside = (px, py) => {
    const room = bogPodFrameRow(pod, py)?.opening;
    return Boolean(room) && px >= room[0] && px <= room[1];
  };
  /** The lowest row in sight at px, no lower than the floor. */
  const rim = (px) => {
    for (let y = floorY; y > pod.y + pod.h / 2; y -= 1) if (inside(px, y - 1)) return y;
    return null;
  };
  // The shoes may touch the rim; the body and the head stay clear of the frame.
  const clear = (px, py) => boxes.slice(1).every((b) => {
    const edge = px + dir * (side === 'left' ? b.left : b.right);
    for (let y = Math.ceil(py - b.top); y <= py + b.bottom; y += 2) if (!inside(edge, y)) return false;
    return true;
  });
  const points = [[x, floorY]];
  for (let px = x + dir * RIM_STEP; dir * (limit - px) >= 0; px += dir * RIM_STEP) {
    const y = rim(px + dir * RIM_SHOE);
    const [lx, ly] = points[points.length - 1];
    if (y == null || (ly - y) > RIM_MAX_SLOPE * Math.abs(px - lx) || !clear(px, y)) break;
    points.push([px, y]);
  }
  return points.length > 1 ? points : [];
}

/** The pod whose frame holds point (x, y), or null. PURE. */
function podHolding(spec, x, y) {
  return spec.pods.find((p) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) || null;
}

/**
 * Call 182: `spec` with each level pod floor's open ends (an end no other floor joins: the stump steps and
 * thresholds between pods stay) stopped where an avatar there is still wholly inside its pod frame's
 * opening (bogPodViewSpan), so walking to the end of a room never hides the legs behind the frame. The
 * wall at each such end moves in with it. A ladder standing on the floor past that point keeps the floor
 * running to the ladder's middle, so it can still be climbed onto and stepped off. #1894: from any other such
 * end the walk goes on up the frame's curve (bogPodRim, floors `<floorId>-rim-<side>-<n>`), and the wall stands
 * at the top of that. `walkEnds` lists the ends that moved ({ floorId, podId, side, from, x, top }: x the level
 * floor's end, which bounds the furniture in bogAllPodBounds, top the walk's own). PURE.
 */
export function bogFloorsInView(spec) {
  const joined = (f, x, y) => spec.floors.some((g) => g !== f && [[g.x1, g.y1], [g.x2, g.y2]].some(([gx, gy]) => Math.abs(gx - x) <= 1 && Math.abs(gy - y) <= 1));
  const walkEnds = [];
  const rims = [];
  /** The rim past level floor `f`'s new end `x`, as floor lines; returns where the walk ends. */
  const rimFrom = (f, pod, side, x, limit) => {
    const points = bogPodRim(pod, f.y1, side, x, limit);
    for (let i = 1; i < points.length; i += 1) {
      const [a, b] = side === 'left' ? [points[i], points[i - 1]] : [points[i - 1], points[i]];
      rims.push(Object.freeze({ ...f, id: `${f.id}-rim-${side}-${i}`, x1: a[0], y1: a[1], x2: b[0], y2: b[1] }));
    }
    return points.length ? points[points.length - 1][0] : x;
  };
  const floors = spec.floors.map((f) => {
    if (f.y1 !== f.y2) return f;
    let { x1, x2 } = f;
    const ladders = spec.ladders.filter((l) => l.x > f.x1 && l.x < f.x2 && f.y1 >= l.yTop - 4 && f.y1 <= l.yBot);
    for (const side of ['left', 'right']) {
      const x = side === 'left' ? f.x1 : f.x2;
      const pod = joined(f, x, f.y1) ? null : podHolding(spec, x, f.y1);
      if (!pod) continue;
      const span = bogPodViewSpan(pod, f.y1);
      if (side === 'left') {
        const to = Math.min(Math.ceil(span.lo), ...ladders.map((l) => l.x));
        if (to > x1) {
          x1 = to;
          const top = ladders.some((l) => l.x === to) ? to : rimFrom(f, pod, side, to, f.x1);
          walkEnds.push(Object.freeze({ floorId: f.id, podId: pod.id, side, from: f.x1, x: to, top }));
        }
      } else {
        const to = Math.max(Math.floor(span.hi), ...ladders.map((l) => l.x));
        if (to < x2) {
          x2 = to;
          const top = ladders.some((l) => l.x === to) ? to : rimFrom(f, pod, side, to, f.x2);
          walkEnds.push(Object.freeze({ floorId: f.id, podId: pod.id, side, from: f.x2, x: to, top }));
        }
      }
    }
    return x1 === f.x1 && x2 === f.x2 ? f : Object.freeze({ ...f, x1, x2 });
  });
  // Each wall that stood just past a moved end (within 4 px, across its floor) moves in by as much.
  const walls = spec.walls.map((w) => {
    const end = walkEnds.find((e) => {
      const f = spec.floors.find((g) => g.id === e.floorId);
      return Math.abs(w.x - e.from) <= 4 && f.y1 >= w.y && f.y1 <= w.y + w.h;
    });
    return end ? Object.freeze({ ...w, x: w.x + end.top - end.from }) : w;
  });
  return Object.freeze({ ...spec, floors: Object.freeze([...floors, ...rims]), walls: Object.freeze(walls), walkEnds: Object.freeze(walkEnds) });
}

/** Call 190: the sky behind a greenhouse ceiling's glass in the pods, as #rrggbb (bogApartmentBackground); #1895: the Bog's own. */
const hexColour = (n) => `#${Number(n).toString(16).padStart(6, '0')}`;
export const BOG_GLASS_SKY = Object.freeze({ top: hexColour(APARTMENT.bog.glassSky.top), bottom: hexColour(APARTMENT.bog.glassSky.bottom) });

const layoutPreviews = new Map();

/**
 * #1572: the Layout tab's swatch for `style`, a data: URL of an SVG plan drawn from the layout's own
 * geometry (pods, their rooms, ladders, the root cellar), so the four tiles tell the layouts apart.
 * Near square, so the tray's background-size: cover keeps the whole plan (the loft's right-hand ladder too).
 * Safe inside an unquoted CSS url(): every space, quote and parenthesis is percent-encoded. PURE.
 */
export function bogLayoutPreview(style = 'twin') {
  const id = BOG_APARTMENT_STYLES.includes(style) ? style : 'twin';
  if (layoutPreviews.has(id)) return layoutPreviews.get(id);
  const spec = bogStyleSpec(id);
  const r = (n) => Math.round(Number(n) || 0);
  const parts = [
    `<rect x="0" y="-240" width="${WORLD_W}" height="${WORLD_H + 480}" fill="#0a0806"/>`,
    `<rect x="${CELLAR_LEFT}" y="${r(spec.cellarTopY)}" width="${CELLAR_RIGHT - CELLAR_LEFT}" height="${r(CELLAR_FLOOR_Y + 40 - spec.cellarTopY)}" rx="48" fill="#24301a"/>`,
  ];
  for (const pod of spec.pods || []) {
    parts.push(`<rect x="${r(pod.x)}" y="${r(pod.y)}" width="${r(pod.w)}" height="${r(pod.h)}" rx="${r(Math.min(pod.w, pod.h) * 0.3)}" fill="#3a3020"/>`);
    const inn = pod.inner;
    if (inn) parts.push(`<rect x="${r(inn.x)}" y="${r(inn.y)}" width="${r(inn.w)}" height="${r(inn.h)}" rx="${r(inn.r)}" fill="#8a5e2c"/>`);
  }
  for (const lad of spec.ladders || []) {
    const w = Math.max(24, r(lad.w));
    parts.push(`<rect x="${r(lad.x - w / 2)}" y="${r(lad.yTop)}" width="${w}" height="${r(lad.yBot - lad.yTop)}" fill="#d9a35a"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="40 -170 1360 1300">${parts.join('')}</svg>`;
  const url = `data:image/svg+xml,${encodeURIComponent(svg).replace(/[()'!*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
  layoutPreviews.set(id, url);
  return url;
}

/**
 * #1395: per-pod furniture placement bounds in room-relative coordinates (x - spec.x0, y - spec.y0)
 * for EVERY pod in `style` ('twin': 2 pods, 'stacked': 2 pods, 'grand': 3 pods), including each
 * pod's exit doorway rect (if that pod holds spec.door) and floor-hole ladder X (if any). PURE.
 */
export function bogAllPodBounds(style = 'twin', fixtures = null) {
  const spec = bogStyleSpec(style, fixtures);
  // #1715: the entrance pod stays the layout's own wherever its door is moved, so nothing set out by it changes pods.
  const ownDoor = bogStyleSpec(style).door;
  const entrancePod = spec.pods.find((p) => p.floorY === spec.floorY && ownDoor.x >= p.x && ownDoor.x <= p.x + p.w)
    || spec.pods.find((p) => p.floorY === spec.floorY)
    || spec.pods[0];
  const padX = 8;
  const D = spec.door;
  return spec.pods.map((pod) => {
    const left = Math.round(pod.inner.x - spec.x0) + padX;
    const right = Math.round(pod.inner.x + pod.inner.w - spec.x0) - padX;
    // Call 182: where this pod's floor now stops short of its inner wall (bogFloorsInView), a piece's middle
    // (where it stands) stays on the floor: standLeft / standRight, room x, null where the floor runs on.
    // A piece may still reach past it toward the wall, as before (left / right bound its edges).
    const ends = (spec.walkEnds || []).filter((e) => e.podId === pod.id);
    const endAt = (side) => {
      const e = ends.find((end) => end.side === side);
      return e ? Math.round(e.x - spec.x0) : null;
    };
    const standLeft = endAt('left');
    const standRight = endAt('right');
    const roomCeilingY = Math.round(pod.inner.y - spec.y0);
    const roomFloorY = Math.round(pod.floorY - spec.y0);
    const hasDoor = !D.ceilingExit && (D.podId ? D.podId === pod.id : D.x >= pod.x && D.x <= pod.x + pod.w && D.y >= pod.y && D.y <= pod.y + pod.h);
    const door = hasDoor
      ? {
          left: Math.round(D.x - D.w / 2 - spec.x0),
          right: Math.round(D.x + D.w / 2 - spec.x0),
          top: Math.round(D.y - D.h - spec.y0),
          bottom: Math.round(Math.max(D.y, pod.floorY) - spec.y0),
        }
      : null;
    const ladder = spec.ladders.find(
      (l) => l.x >= pod.inner.x && l.x <= pod.inner.x + pod.inner.w && pod.floorY >= l.yTop - 4 && pod.floorY <= l.yBot + 4,
    ) || null;
    const ladderX = ladder ? Math.round(ladder.x - spec.x0) : null;
    const ladderHalf = ladder ? Math.ceil((ladder.w || 58) / 2) : 0;
    return {
      style: spec.id,
      podId: pod.id,
      entrance: pod === entrancePod,
      x0: spec.x0,
      y0: spec.y0,
      left,
      right,
      width: right - left,
      standLeft,
      standRight,
      floorY: roomFloorY,
      ceilingY: roomCeilingY,
      roomFloorY,
      roomCeilingY,
      worldFloorY: pod.floorY,
      worldCeilingY: pod.inner.y,
      door,
      ladderX,
      ladderHalf,
    };
  });
}

/**
 * #1375: the entrance Bog pod's furniture placement bounds in room coordinates (relative to spec.x0 / spec.y0),
 * plus its exit door rect so callers asking for the entrance pod keep exact compatibility. PURE.
 */
export function bogFurnitureBounds(style = 'twin', fixtures = null) {
  const pods = bogAllPodBounds(style, fixtures);
  return pods.find((p) => p.entrance) || pods[0];
}

/**
 * #1395: the pod whose inner bounds contain room-relative point `(rx, ry)`, or null when outside
 * every pod (e.g. in dark earth or the subterranean cellar). PURE.
 */
export function bogPodAt(style = 'twin', rx = null, ry = null, fixtures = null) {
  const hasX = rx != null && Number.isFinite(Number(rx));
  if (!hasX) return null;
  const x = Number(rx);
  const hasY = ry != null && Number.isFinite(Number(ry));
  const pods = bogAllPodBounds(style, fixtures);
  const padX = 8;
  if (hasY) {
    const y = Number(ry);
    return pods.find(
      (p) => x >= p.left - padX && x <= p.right + padX && y >= p.ceilingY && y <= p.floorY + 32,
    ) || null;
  }
  const hits = pods.filter((p) => x >= p.left - padX && x <= p.right + padX);
  if (!hits.length) return null;
  return hits.find((p) => p.entrance) || hits[0];
}

/**
 * #1395: the pod that room-relative point `(rx, ry)` belongs to: exact inner-bounds hit first
 * (`bogPodAt`), else the nearest pod by clamped box distance (tie-broken by pod center distance
 * and entrance pod). With no coordinates, returns the entrance pod. PURE.
 */
export function bogNearestPod(style = 'twin', rx = null, ry = null, fixtures = null) {
  const pods = bogAllPodBounds(style, fixtures);
  const entrance = pods.find((p) => p.entrance) || pods[0];
  const hasX = rx != null && Number.isFinite(Number(rx));
  const hasY = ry != null && Number.isFinite(Number(ry));
  if (!hasX && !hasY) return entrance;
  const exact = bogPodAt(style, rx, ry, fixtures);
  if (exact) return exact;
  if (hasX && !hasY) {
    const x = Number(rx);
    let best = entrance;
    let bestScore = Infinity;
    for (const p of pods) {
      const dx = x < p.left ? p.left - x : x > p.right ? x - p.right : 0;
      const cx = (p.left + p.right) / 2;
      const score = dx * 1e6 + (p.entrance ? 0 : 1e4) + Math.abs(p.floorY - INTERIOR_FLOOR_Y) * 10 + Math.abs(x - cx) * 1e-3;
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }
  if (!hasX && hasY) {
    const y = Number(ry);
    let best = entrance;
    let bestScore = Infinity;
    for (const p of pods) {
      const dy = y < p.ceilingY ? p.ceilingY - y : y > p.floorY ? y - p.floorY : 0;
      const cy = (p.ceilingY + p.floorY) / 2;
      const score = dy * 1e6 + (p.entrance ? 0 : 1e4) + Math.abs(y - cy) * 1e-3;
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }
  const x = Number(rx);
  const y = Number(ry);
  let best = entrance;
  let bestBoxD2 = Infinity;
  let bestCenterD2 = Infinity;
  for (const p of pods) {
    const dx = x < p.left ? p.left - x : x > p.right ? x - p.right : 0;
    const dy = y < p.ceilingY ? p.ceilingY - y : y > p.floorY ? y - p.floorY : 0;
    const boxD2 = dx * dx + dy * dy;
    const cx = (p.left + p.right) / 2;
    const cy = (p.ceilingY + p.floorY) / 2;
    const centerD2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
    if (
      boxD2 < bestBoxD2
      || (boxD2 === bestBoxD2 && (centerD2 < bestCenterD2 || (centerD2 === bestCenterD2 && p.entrance && !best.entrance)))
    ) {
      bestBoxD2 = boxD2;
      bestCenterD2 = centerD2;
      best = p;
    }
  }
  return best;
}

/**
 * I571 (#1411 / #1572, Osprey; Austin 2026-12-19, Explainer dec-19-afternoon-check call 8, ours): the look of one
 * pod of `layout`: its own walls, floor and ceiling where Decorate's "This room" set them (`state.bogPodStyles`
 * [layout][podId], home-decor.js setBogPodTexture), else the apartment's (old saves have none). Keys are
 * checked when they are saved and loaded (home-decor.js), not here. PURE.
 */
export function bogPodLook(state, layout, podId) {
  const look = { wall: state?.wall, walls: state?.walls, floor: state?.floor, ceiling: state?.ceiling };
  const own = state?.bogPodStyles?.[layout]?.[podId];
  if (!own || typeof own !== 'object') return look;
  const n = Array.isArray(state?.walls) ? state.walls.length : 0;
  if (typeof own.wall === 'string' && own.wall) {
    look.wall = own.wall;
    look.walls = Array.isArray(own.walls) && own.walls.length === n ? [...own.walls] : Array(n).fill(own.wall);
  }
  if (typeof own.floor === 'string' && own.floor) look.floor = own.floor;
  if (typeof own.ceiling === 'string' && own.ceiling) look.ceiling = own.ceiling;
  return look;
}

/** I571: true when `state` gives this pod a look of its own. PURE. */
export function bogPodHasOwnLook(state, layout, podId) {
  const own = state?.bogPodStyles?.[layout]?.[podId];
  return Boolean(own && typeof own === 'object' && (own.wall || own.floor || own.ceiling));
}

/**
 * #1572 (Austin 2026-12-19, Explainer dec-19-evening-check call 11 A, ours: Glitch's apartments had no Decorate):
 * the pods of `layout` that have a built-in lantern (a lantern's id is its pod's), in the layout's order. PURE.
 */
export function bogLanternPods(layout) {
  const spec = bogStyleSpec(layout);
  const pods = new Set(spec.pods.map((p) => p.id));
  return spec.lanterns.map((l) => l.id).filter((id) => pods.has(id));
}

/**
 * #1572: the lantern pods of `layout` whose built-in lights are hidden: every one while `bogHideLights` (the
 * all-at-once toggle, and every save from before per-room hiding), else those in `bogHideLightPods[layout]`. PURE.
 */
export function bogHiddenLightPods(state, layout) {
  const all = bogLanternPods(layout);
  if (state?.bogHideLights === true) return all;
  const mine = state?.bogHideLightPods?.[layout];
  return Array.isArray(mine) ? all.filter((id) => mine.includes(id)) : [];
}

/** #1715: the built-in lanterns hanging in pod `podId` now (its own, unless they were moved). PURE. */
export function bogLanternsIn(state, layout, podId) {
  const known = bogLanternPods(layout);
  return bogStyleSpec(layout, state?.bogFixtures).lanterns.filter((l) => known.includes(l.id) && lampPod(l) === podId).map((l) => l.id);
}

/** #1572: is every built-in light of `layout` hidden (then its wall switch goes too)? PURE. */
export function bogAllLightsHidden(state, layout) {
  const all = bogLanternPods(layout);
  return bogHiddenLightPods(state, layout).length === all.length;
}

// Active style state for ladder-foot cultivation checks (mirrors treehouseGroundHere in treehouse.js).
let activeBogStyle = 'twin';

/** Set the currently displayed Froughtful Villa Bog Apartment style. */
export function setActiveBogStyle(style) {
  activeBogStyle = BOG_APARTMENT_STYLES.includes(style) ? style : 'twin';
  return activeBogStyle;
}

/** Currently displayed Froughtful Villa Bog Apartment style ('twin' | 'stacked' | 'grand'). */
export function activeBogStyleNow() {
  return activeBogStyle;
}

/** World X of the cellar ladder foot for `style` (defaults to the active Bog Apartment style). PURE. */
export function bogCellarLadderX(style = activeBogStyle) {
  return bogStyleSpec(style).cellarLadderX;
}

/**
 * #1411: Built-in `wall_shelf1` placeable surfaces across all pods of `style`, where the owner has them (I601:
 * `fixtures`, the room's saved `bogFixtures`; without it, as drawn), returning both
 * room-relative (`top`, `left`, `right`) and world (`worldTop`, `worldLeft`, `worldRight`) bounds. PURE.
 */
export function bogBuiltInShelves(style = activeBogStyle, fixtures = null) {
  const spec = bogStyleSpec(typeof style === 'string' ? style : activeBogStyle, fixtures);
  const out = [];
  for (const pod of spec.pods) {
    for (const d of pod.decor || []) {
      if (d.sprite !== 'wall_shelf1') continue;
      const worldTop = Math.round(d.y - d.h * 0.72);
      const worldLeft = Math.round(d.x - d.w / 2 + 8);
      const worldRight = Math.round(d.x + d.w / 2 - 8);
      out.push({
        id: d.label,
        podId: pod.id,
        worldTop,
        worldLeft,
        worldRight,
        top: worldTop - spec.y0,
        left: worldLeft - spec.x0,
        right: worldRight - spec.x0,
        // I450: as drawn, for where a small decoration stands on it (js/table-tops.js wallShelfFace).
        x: d.x - spec.x0,
        foot: d.y - spec.y0,
        w: d.w,
        h: d.h,
      });
    }
  }
  return out;
}

/**
 * Top-level Froughtful Villa Bog Apartment spec (shared canvas bounds + subterranean cellar + all 3 styles).
 */
export const BOG_APARTMENT = Object.freeze({
  width: WORLD_W,
  height: WORLD_H,
  wallSegments: 7,
  earthColor: EARTH_COLOR,
  walkLeft: CELLAR_LEFT,
  walkRight: CELLAR_RIGHT,
  // Defaults from Style 1 ('twin')
  x0: SOURCE_STYLES.twin.x0,
  y0: SOURCE_STYLES.twin.y0,
  floorY: SOURCE_STYLES.twin.floorY,
  arriveX: SOURCE_STYLES.twin.arriveX,
  cellar: Object.freeze({
    topY: 470,
    floorY: CELLAR_FLOOR_Y,
    left: CELLAR_LEFT,
    right: CELLAR_RIGHT,
    bottom: WORLD_H,
    minRx: 130,
    maxRx: 1310,
    caveBg: Object.freeze({ sprite: 'back_cave_texture', x: 720, y: 960, w: 1340, h: 640 }),
    dirtWall: Object.freeze({ sprite: 'background_wallpaper_dirt_01', x: 720, y: 900, w: 1320, h: 460 }),
    ground: SHARED_CELLAR_GROUND,
    plants: SHARED_CELLAR_PLANTS,
    stalagmites: SHARED_BOTTOM_STALAGMITES,
  }),
  // As bogStyleSpec serves them (call 182: floors stopping at the frames' openings).
  get styles() {
    return Object.fromEntries(BOG_APARTMENT_STYLES.map((id) => [id, bogStyleSpec(id)]));
  },
});

/** Warm amber ceiling lantern light emitted inside the Bottletree pods when switched on. */
export const BOG_BULB_LIGHT = Object.freeze({
  kind: 'lamp',
  frame: 'art',
  fx: 0.5,
  fy: 0.5,
  color: 0xffd782,
  radius: 360,
  strength: 0.92,
  halo: 0.55,
  flicker: false,
  turns: false,
  drop: 0.3,
});

/** Soft subterranean bioluminescent glow in the root cellar so plants remain legible at night. */
export const BOG_CELLAR_LIGHT = Object.freeze({
  kind: 'lamp',
  frame: 'art',
  fx: 0.5,
  fy: 0.5,
  color: 0xc8e882,
  radius: 460,
  strength: 0.64,
  halo: 0.3,
  flicker: false,
  turns: false,
  drop: 0.25,
});

/** Player-facing copy for the Froughtful Villa Bog Apartment (no em-dashes or en-dashes). */
export const BOG_APARTMENT_TEXT = Object.freeze({
  switchLabel: 'Pod Lantern Switch',
  switchOffTip: 'Switch the pod lanterns off',
  switchOnTip: 'Switch the pod lanterns on',
  // #1572: Decorate's per-room stock lights (the list's words: js/apartment-fixtures.js FIXTURE_TEXT).
  hidRoomLights: 'You hid the stock lights in one room of your apartment.',
  showedRoomLights: 'You showed the stock lights in one room of your apartment.',
  decorateNote: 'Set out your furniture inside your Bottletree pods, switch pod layouts in the Layout tab, or restyle the walls and floor. Drag the door, light switch, lanterns and wall shelves to move them.',
  styleTip: 'Change the pod layout, walls, floors or ceilings inside your Bottletree apartment',
  layoutNote: 'Switch freely between all five Bottletree apartment layouts. Your furniture and root cellar stay with you. Each layout keeps its own way out, and its own spots for the door, switch, lanterns and shelves.',
  // I571 (Austin 2026-12-19, Explainer dec-19-afternoon-check call 8): the swatch tabs' pick, every pod or the one clicked.
  paintScope: 'Paint',
  paintAll: 'Whole apartment',
  paintRoom: 'This room',
  cult: Object.freeze({
    strip: 'Things to grow in your root cellar',
    choose: 'Choose something to cultivate across the open underground earth in your root cellar.',
    carry: 'Climb down the ladder or point to an open spot on the root cellar floor, then Place it. Esc cancels.',
    note: 'Grow Patches, gardens, rocks, dirt piles, peat bogs, and trees freely across your underground root cellar. Each one costs a little more than the last.',
    placed: (label, cost) => `You imagined a ${label} into your root cellar for ${cost.toLocaleString()} iMG.`,
    removed: (label) => `You removed the ${label} from your root cellar.`,
  }),
});

/** Every deco sprite filename referenced across ALL 3 Bog Apartment styles (without extension). */
export const BOG_DECO_SPRITES = Object.freeze([
  ...new Set([
    BOG_APARTMENT.cellar.caveBg.sprite,
    BOG_APARTMENT.cellar.dirtWall.sprite,
    ...BOG_APARTMENT.cellar.ground.map((g) => g.sprite),
    ...BOG_APARTMENT.cellar.plants.map((p) => p.sprite),
    ...BOG_APARTMENT.cellar.stalagmites.map((s) => s.sprite),
    ...BOG_APARTMENT_STYLES.flatMap((id) => {
      const s = SOURCE_STYLES[id];
      return [
        ...s.pods.flatMap((p) => [p.bg, p.frame, ...p.decor.map((d) => d.sprite)]),
        s.door.sprite,
        ...s.lanterns.map((l) => l.sprite).filter(Boolean),
        ...s.ladders.flatMap((lad) => [lad.holeBack.sprite, lad.holeCover.sprite, ...lad.segments.map((seg) => seg.sprite)]),
        ...(s.porthole ? [s.porthole.sprite] : []),
        ...s.cavePlats.map((cp) => cp.sprite),
        ...(s.bottletreeTrunk ? [s.bottletreeTrunk.sprite] : []),
        ...s.mounds.map((m) => m.sprite),
        ...s.ceilingSilhouettes.map((c) => c.sprite),
        ...s.foliage.map((f) => f.sprite),
      ];
    }),
  ]),
]);

/** Walkable floor platforms (pods, stump stairs, terraced cave platforms, root-cellar floor) for `style`. PURE. */
export function bogApartmentFloorLines(style = activeBogStyle) {
  const s = bogStyleSpec(typeof style === 'string' ? style : activeBogStyle);
  return s.floors.map((l) => ({ ...l }));
}

/** One-way ceiling lines above each pod (split around ladder shafts so climbing never bumps). PURE. */
export function bogApartmentCeilingLines(style = activeBogStyle, fixtures = null) {
  const s = bogStyleSpec(typeof style === 'string' ? style : activeBogStyle, fixtures);
  return s.ceilings.map((l) => ({
    ...l,
    pcPerm: l.pcPerm !== undefined ? l.pcPerm : l.pc_perm,
    itemPerm: l.itemPerm !== undefined ? l.itemPerm : l.item_perm,
  }));
}

/** Solid boundary walls keeping the avatar cleanly inside the pods and subterranean root cavern. PURE. */
export function bogApartmentWalls(style = activeBogStyle) {
  const s = bogStyleSpec(typeof style === 'string' ? style : activeBogStyle);
  return s.walls.map((w) => ({ ...w }));
}

/** Climbable ladder walls for `style` (connecting pods and descending into the root cellar). PURE. */
export function bogApartmentClimbWalls(style = activeBogStyle, fixtures = null) {
  const s = bogStyleSpec(typeof style === 'string' ? style : activeBogStyle, fixtures);
  return s.ladders.map((l) => ({ id: l.id, x: l.x, yTop: l.yTop, yBot: l.yBot }));
}

/** True only if feet somehow fell below the entire underground cavern (y > 960). PURE. */
export function bogApartmentBelowRoom(p) {
  return Boolean(p) && Number.isFinite(p.x) && Number.isFinite(p.y) && p.y > BOG_APARTMENT.height;
}

/** Froughtful Villa Bog Apartments are completely enclosed underground (no outdoor balcony). PURE. */
export function bogApartmentOutside() {
  return false;
}

/** Left camera bound is always 0 (enclosed subterranean Bottletree cavern). PURE. */
export function bogApartmentCameraLeft() {
  return 0;
}

/** Whole-home photo frame for the Bog Apartment (1440 x 960). PURE. */
export function bogApartmentShotFrame() {
  return { x: 0, y: 0, w: BOG_APARTMENT.width, h: BOG_APARTMENT.height };
}

/** Decor seed compatible with standard apartment decor storage and swatch system. PURE. */
export function bogApartmentDecorSeed() {
  return { layout: 'house', wallSegments: BOG_APARTMENT.wallSegments, starterKit: true, place: 'apartment' };
}

/** Rounded rectangle polygon points [x0, y0, ...] for Pixi masks and night-lighting interior polygons. PURE. */
export function roundedRectPoly(x, y, w, h, r, steps = 6) {
  const rad = Math.min(r, w / 2, h / 2);
  const pts = [];
  const corners = [
    [x + w - rad, y + rad, -Math.PI / 2, 0],
    [x + w - rad, y + h - rad, 0, Math.PI / 2],
    [x + rad, y + h - rad, Math.PI / 2, Math.PI],
    [x + rad, y + rad, Math.PI, Math.PI * 1.5],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    for (let i = 0; i <= steps; i += 1) {
      const a = a0 + ((a1 - a0) * i) / steps;
      pts.push(Math.round(cx + Math.cos(a) * rad), Math.round(cy + Math.sin(a) * rad));
    }
  }
  return pts;
}

/** Interior polygons for night lighting (every submarine pod plus the subterranean root cavern). PURE. */
export function bogApartmentInsidePolys(style = activeBogStyle) {
  const s = bogStyleSpec(typeof style === 'string' ? style : activeBogStyle);
  const m = s.cellarMask;
  return [
    ...s.pods.map((p) => roundedRectPoly(p.inner.x, p.inner.y, p.inner.w, p.inner.h, p.inner.r)),
    roundedRectPoly(m.x, m.y, m.w, m.h, m.r),
  ];
}

/* ------------------------------------------------------------------ */
/* Pixi scene builders (owner & visitor parity)                       */
/* ------------------------------------------------------------------ */

function makeDecoSprite(
  PIXI,
  url,
  { x = 0, y = 0, w = 0, h = 0, anchorX = 0.5, anchorY = 1, flip = false, tint = 0xffffff, alpha = 1, zIndex = 0, label = '' },
  { textureFromUrl, isLoaded, onLoaded },
) {
  const spr = new PIXI.Sprite(textureFromUrl(url));
  spr.anchor?.set?.(anchorX, anchorY);
  const fit = () => {
    if (spr.destroyed) return;
    if (w > 0) spr.width = w;
    if (h > 0) spr.height = h;
    if (flip) spr.scale.x = -Math.abs(spr.scale.x || 1);
  };
  fit();
  if (spr.texture?.source && !isLoaded(spr.texture.source)) onLoaded(spr.texture.source, fit);
  spr.x = x;
  spr.y = y;
  spr.tint = tint;
  spr.alpha = alpha;
  spr.zIndex = zIndex;
  if (label) spr.label = label;
  return spr;
}

/** The apartment room's ceiling band's pieces (apartment-style.js apartmentRoom: base rows above the walls). PURE. */
function isCeilingRow(row, aroom) {
  const bottom = aroom?.ceiling ? aroom.ceiling.y + aroom.ceiling.h + 1 : 0;
  return row.layer === 'base' && Array.isArray(row.strips) && row.strips.length > 0 && row.strips.every((st) => st.y + st.h <= bottom);
}

function clipRect(r, box) {
  if (!r) return null;
  const x1 = Math.max(r.x, box.x);
  const y1 = Math.max(r.y, box.y);
  const x2 = Math.min(r.x + r.w, box.x + box.w);
  const y2 = Math.min(r.y + r.h, box.y + box.h);
  return x2 - x1 >= 8 && y2 - y1 >= 4 ? { x: x1, y: y1, w: x2 - x1, h: y2 - y1 } : null;
}

/**
 * I571: where pod `pod` of `spec` shows the apartment room `aroom` (room px, the house container's): the
 * room is centred on the pod and stood on its floor (`ox`, `oy`), and its ceiling band is let down to the
 * pod's own ceiling (`ceilDy`: the room is taller than a pod, so its ceiling sat above the pod's top and
 * no ceiling swatch ever showed in a Bog pod). `walls`, `floor` and `ceiling` are the stamping targets
 * there, cut to the pod's inside (an empty rect where a band does not reach). PURE.
 */
export function bogPodRoomPlacement(spec, pod, aroom, interiorFloorY = INTERIOR_FLOOR_Y) {
  const ox = Math.round(pod.inner.x + pod.inner.w / 2 - 525) - spec.x0;
  const oy = Math.round(pod.floorY - interiorFloorY) - spec.y0;
  const localTop = interiorFloorY - (pod.floorY - pod.inner.y);
  const ceilDy = aroom?.ceiling ? Math.round(localTop - aroom.ceiling.y) : 0;
  const box = { x: pod.inner.x - spec.x0, y: pod.inner.y - spec.y0, w: pod.inner.w, h: pod.inner.h };
  const at = (r, dy = 0) => (r ? { x: r.x + ox, y: r.y + oy + dy, w: r.w, h: r.h } : null);
  const none = { x: 0, y: 0, w: 0, h: 0 };
  const ceiling = clipRect(at(aroom?.ceiling, ceilDy), box);
  // The walls show under the let-down ceiling band, and stop at it.
  const wallBox = ceiling ? { ...box, y: ceiling.y + ceiling.h, h: box.y + box.h - (ceiling.y + ceiling.h) } : box;
  const walls = (aroom?.walls || []).map((t) => {
    const c = clipRect(at(t), wallBox);
    return c ? { ...c, segment: t.segment } : null;
  }).filter(Boolean);
  return {
    podId: pod.id,
    ox,
    oy,
    ceilDy,
    box,
    walls,
    floor: clipRect(at(aroom?.floor), box) || none,
    ceiling: ceiling || none,
  };
}

/**
 * Draw custom Change Style wallpapers/floors/ceilings neatly clipped inside every submarine pod
 * when the player picks non-default swatches; default Apt Suite swatches leave the native
 * Bottletree wood planks (`room_background4` / `room_background1`) completely untouched.
 * I571 (Austin 2026-12-19, Explainer dec-19-afternoon-check call 8): each pod in its own look
 * (bogPodLook), owner and visitor alike; `room.pods` are the stamping targets per pod.
 */
function drawBogPodStyles(engine, root, shell, state, deps, spec) {
  const { PIXI } = engine;
  const {
    apartmentRoom,
    apartmentPieceView,
    wantsHiresPieces,
    roomPieces,
    INTERIOR,
    markHomeLight,
    textureFromUrl,
    isGreenhouseCeiling = () => false,
    greenhouseGlassEnabled = () => false,
    paintGreenhouseCeilingSky = null,
    greenhouseWallViews = null,
  } = deps;
  shell.removeChildren().forEach((child) => child.destroy({ children: true }));
  const aroom = apartmentRoom(state);
  const hires = wantsHiresPieces(engine);
  const glassOn = typeof paintGreenhouseCeilingSky === 'function' && greenhouseGlassEnabled(engine);

  const podTargets = [];
  const looks = [];
  // #1619: the glass and sky behind a greenhouse ceiling's rafters, one per pod (root.setSkyLook repaints them).
  const skies = [];
  // I887: the pods' Greenhouse Walls, their panes on the same sky.
  const gwalls = greenhouseWallViews?.(engine, root.skyLookNow?.() ?? null, APARTMENT.bog.glassSky) || null;
  shell.greenhouseWalls = gwalls;
  for (const pod of spec.pods) {
    const look = bogPodLook(state, spec.id, pod.id);
    const proom = bogPodHasOwnLook(state, spec.id, pod.id) ? apartmentRoom({ ...state, ...look }) : aroom;
    const place = bogPodRoomPlacement(spec, pod, proom, INTERIOR.floorY);
    podTargets.push(place);
    looks.push(`${pod.id}=${proom.summary}`);
    const customPieces = (proom.pieces || []).filter((row) => !row.apt);
    if (!customPieces.length) continue;
    const podStyled = new PIXI.Container();
    podStyled.label = `bog-pod-style-${pod.id}`;
    podStyled.zIndex = 0;
    // Align 7-segment apartmentRoom (span 0..1050, center 525, floorY 620) onto this pod's center and floor.
    podStyled.x = place.ox;
    podStyled.y = place.oy;
    const body = new PIXI.Container();
    body.label = `bog-pod-style-body-${pod.id}`;
    const top = new PIXI.Container();
    top.label = `bog-pod-style-ceiling-${pod.id}`;
    top.y = place.ceilDy;
    // #1619: the Tester Lab's Test Greenhouse Ceiling (#1382): apartmentPieceView keys its panes out, so
    // the glass and sky go behind the rafters as in the house (homes-feature.js drawRoomShell), and the
    // ceiling's corner shadows stay off the glass. Without them the panes showed the pod's wood through holes.
    const glass = glassOn ? customPieces.filter((row) => isCeilingRow(row, proom) && isGreenhouseCeiling(row.piece)) : [];
    if (glass.length) {
      const strips = glass.flatMap((row) => row.strips);
      const x0 = Math.min(...glass.map((row) => row.x));
      const y0 = Math.min(...strips.map((st) => st.y));
      const rect = { x: x0, y: y0, w: Math.max(...glass.map((row) => row.x + row.w)) - x0, h: Math.max(...strips.map((st) => st.y + st.h)) - y0 };
      const sky = new PIXI.Graphics();
      sky.label = `bog-greenhouse-sky-${pod.id}`;
      sky.eventMode = 'none';
      paintGreenhouseCeilingSky(sky, rect, root.skyLookNow?.() ?? null, APARTMENT.bog.glassSky);
      top.addChild(sky);
      skies.push({ podId: pod.id, graphics: sky, rect });
    }
    for (const row of customPieces) {
      if (glass.length && row.piece === 'ceiling_shadow_left') continue;
      const view = apartmentPieceView(engine, row, hires);
      (isCeilingRow(row, proom) ? top : body).addChild(row.view && gwalls ? gwalls.dress(row, view) : view);
    }
    podStyled.addChild(body, top);
    const mask = new PIXI.Graphics();
    mask.poly(roundedRectPoly(pod.inner.x - spec.x0, pod.inner.y - spec.y0, pod.inner.w, pod.inner.h, pod.inner.r)).fill(0xffffff);
    podStyled.mask = mask;
    shell.addChild(podStyled, mask);
  }

  // #1572: the pods whose built-in lights are hidden (all of them while bogHideLights).
  mountBogLights(engine, root, shell, state?.bulb, { markHomeLight, textureFromUrl, hiddenPods: bogHiddenLightPods(state, spec.id) }, spec);
  root.aptRoom = aroom;
  shell.greenhouseSkies = skies;
  engine.setData?.('homeAptStyle', aroom.summary);
  // QA: each pod's walls|floor|ceiling as drawn.
  engine.setData?.('homeBogPodStyles', looks.join(';'));
  // QA (#1619): the pods drawing greenhouse glass and sky.
  engine.setData?.('homeBogGreenhouse', skies.map((s) => s.podId).join(','));
  return {
    ...roomPieces(state, { floorY: INTERIOR.floorY }),
    pieces: [],
    walls: aroom.walls,
    floor: aroom.floor,
    ceiling: aroom.ceiling,
    pods: podTargets,
    walkLeft: BOG_APARTMENT.walkLeft - spec.x0,
    walkRight: BOG_APARTMENT.walkRight - spec.x0,
    apartment: true,
    bogApartment: true,
    bogStyle: spec.id,
  };
}

/** Mount switchable warm pod lanterns, wooden wall switch plate, and soft root-cellar bioluminescence. */
function mountBogLights(engine, root, shell, initial, { markHomeLight, textureFromUrl, hiddenPods = [] }, spec) {
  const { PIXI } = engine;
  const bulbBoxes = [];
  const offOverlays = [];

  // Subtle ambient bioluminescent glow in the root cellar so underground cultivations stay legible at night.
  const cellarGlow = new PIXI.Container();
  cellarGlow.label = 'bog-cellar-glow';
  cellarGlow.eventMode = 'none';
  cellarGlow.x = 720 - spec.x0;
  cellarGlow.y = 700 - spec.y0;
  cellarGlow.zIndex = 6;
  const cellarHalo = new PIXI.Graphics();
  cellarHalo.circle(0, 0, 18).fill({ color: 0xc8e882, alpha: 0.001 });
  cellarGlow.addChild(cellarHalo);
  markHomeLight(PIXI, cellarGlow, cellarHalo, 'bog_cellar_glow', '', { level: 1, light: BOG_CELLAR_LIGHT });
  shell.addChild(cellarGlow);

  // #1572: a hidden pod's lantern has no light; with every one hidden the wall switch goes too.
  const lanterns = spec.lanterns.filter((l) => !hiddenPods.includes(l.id));
  // QA: the pods whose stock lights are hidden.
  engine.setData?.('homeBogLightsHidden', hiddenPods.join(','));
  if (!lanterns.length) {
    root.bulbBox = null;
    root.bulbOn = false;
    root.bulbLevel = 0;
    root.syncBulb = () => {
      root.bulbOn = false;
      engine.setData?.('homeAptBulb', 'hidden');
    };
    engine.setData?.('homeAptBulb', 'hidden');
    return;
  }

  for (const l of lanterns) {
    const box = new PIXI.Container();
    box.label = `bog-lantern-light-${l.id}`;
    box.eventMode = 'none';
    box.x = l.x - spec.x0;
    box.y = l.bulbY - spec.y0;
    box.zIndex = 6;
    const halo = new PIXI.Graphics();
    if (l.sprite) {
      halo.circle(0, 0, 44).fill({ color: 0xffd782, alpha: 0.08 });
      halo.circle(0, 0, 28).fill({ color: 0xffe49e, alpha: 0.14 });
      halo.circle(0, 0, 14).fill({ color: 0xfff2c2, alpha: 0.26 });
    } else {
      halo.circle(0, 0, 14).fill({ color: 0xffd782, alpha: 0.001 });
    }
    const offDim = new PIXI.Graphics();
    if (l.sprite) offDim.roundRect(-13, -10, 26, 20, 4).fill({ color: 0x1b1610, alpha: 0.58 });
    box.addChild(halo, offDim);
    shell.addChild(box);
    bulbBoxes.push({ box, halo, id: l.id });
    offOverlays.push(offDim);
  }

  const { plate: swPlate, leverOn, leverOff } = switchPlate(PIXI, textureFromUrl);
  swPlate.x = spec.wallSwitch.x - spec.x0;
  swPlate.y = spec.wallSwitch.y - spec.y0;
  shell.addChild(swPlate);

  // #1896: `bulb` is the room's saved setting (js/home-lights.js bulbLevel): every lantern at that level.
  const syncBulb = (bulb) => {
    const level = bulbLevel(bulb);
    const lit = level > 0;
    for (let i = 0; i < bulbBoxes.length; i += 1) {
      const { box, halo, id } = bulbBoxes[i];
      halo.visible = lit;
      halo.alpha = dimmedArtAlpha(level);
      // Dimmed, the glass is part-dark, as a placed lamp's lit frame is part-clear.
      offOverlays[i].visible = level < 1;
      offOverlays[i].alpha = lit ? 1 - dimmedArtAlpha(level) : 1;
      box.homeLight = null;
      if (lit) markHomeLight(PIXI, box, halo, `bog_lantern_${id}`, '', { level, light: BOG_BULB_LIGHT });
    }
    leverOn.visible = lit;
    leverOff.visible = !lit;
    root.bulbOn = lit;
    root.bulbLevel = level;
    engine.setData?.('homeAptBulb', lit ? 'on' : 'off');
    engine.setData?.('homeAptBulbLevel', String(level));
  };

  root.bulbBox = bulbBoxes[0]?.box || null;
  root.syncBulb = syncBulb;
  syncBulb(initial);
}

/**
 * The wooden wall switch beside the exit door, its middle at 0, 0, lever up or down: the Light Switch's Wooden look
 * (js/home-light-switch.js LIGHT_SWITCH_PLATES), 28 x 56.
 */
export function switchPlate(PIXI, textureFromUrl) {
  const plate = new PIXI.Container();
  plate.label = 'bog-switch-plate';
  plate.eventMode = 'none';
  plate.zIndex = 6;
  const art = LIGHT_SWITCH_PLATES.find((p) => p.id === 'fen');
  const [leverOn, leverOff] = [art.on, art.off].map((path) => {
    const spr = new PIXI.Sprite(textureFromUrl(path));
    spr.anchor.set(0.5);
    return spr;
  });
  plate.addChild(leverOn, leverOff);
  return { plate, leverOn, leverOff };
}

/** #1715: a built-in thing's picture (js/apartment-fixtures.js fixtureBoxes `key`), its middle at 0, 0: what Decorate drags. */
export function bogFixturePicture(engine, { textureFromUrl, decoUrl, isLoaded, onLoaded }, spec, key) {
  if (key === 'switch') {
    const { plate, leverOff } = switchPlate(engine.PIXI, textureFromUrl);
    leverOff.visible = false;
    return plate;
  }
  const row = key === 'door' ? spec.door
    : key.startsWith('shelf:') ? spec.pods.flatMap((p) => p.decor).find((d) => `shelf:${d.label}` === key)
      : spec.lanterns.find((l) => `light:${l.id}` === key);
  return makeDecoSprite(engine.PIXI, decoUrl(row.sprite), { x: 0, y: row.h / 2, w: row.w, h: row.h }, { textureFromUrl, isLoaded, onLoaded });
}

/** The arched Bottletree exit door (or top-mounted ceiling exit hatch in 'loft') back to Froughtful Villa Apartments hallway. */
export function bogApartmentDoorSprite(engine, { textureFromUrl, decoUrl, anchorBottomCentre, isLoaded, onLoaded }, style = activeBogStyle, fixtures = null, { hideSign = false } = {}) {
  const { PIXI } = engine;
  const spec = bogStyleSpec(style, fixtures);
  const D = spec.door;
  if (D.ceilingExit) {
    const hatch = new PIXI.Container();
    hatch.x = D.x;
    hatch.y = D.y;
    hatch.zIndex = 8;
    hatch.label = 'bog-apartment-door';
    hatch._ceilingExit = true;
    // Hit box covers the ceiling hatch rim (y = 102..156), Exit sign badge (164..188),
    // and upper ladder rungs down to feet at yTop = 256 (bottom = 266), while staying
    // well clear of the main floor walk line (y = 496).
    hatch._worldHitW = 120;
    hatch._worldHitH = 164;
    hatch._worldHitBelow = 110;

    // Warm backlit exit glow radiating down from the ceiling hatch opening.
    const glow = new PIXI.Graphics();
    glow.label = 'bog-ceiling-exit-glow';
    glow.poly([-34, -18, 34, -18, 48, 22, -48, 22]).fill({ color: 0xffe5a0, alpha: 0.14 });
    glow.ellipse(0, -14, 52, 24).fill({ color: 0xffdf9a, alpha: 0.24 });
    glow.ellipse(0, -24, 38, 16).fill({ color: 0xfff2c8, alpha: 0.38 });
    glow.roundRect(-42, -48, 84, 34, 8).fill({ color: 0x1a130b, alpha: 0.55 });
    hatch.addChild(glow);

    // Top-mounted hatch rim frame.
    const rim = new PIXI.Sprite(textureFromUrl(decoUrl(D.sprite)));
    anchorBottomCentre(rim, 'deco');
    const fitRim = () => {
      if (rim.destroyed) return;
      rim.width = D.w;
      rim.height = D.h;
      rim.scale.y = -Math.abs(rim.scale.y || 1);
    };
    fitRim();
    if (rim.texture?.source && !isLoaded(rim.texture.source)) onLoaded(rim.texture.source, fitRim);
    rim.x = 0;
    rim.y = -D.h;
    rim.label = 'bog-ceiling-exit-rim';
    hatch.addChild(rim);

    // Clear upward-arrow + "Exit" sign plaque right below the hatch rim (marked as world label so Snaps stay clean).
    const sign = markWorldLabel(new PIXI.Container());
    sign.label = 'bog-ceiling-exit-sign';
    sign.eventMode = 'none';
    sign.visible = !hideSign;
    sign.x = D.signX || 0;
    const plaque = new PIXI.Graphics();
    plaque.label = 'bog-ceiling-exit-plaque';
    plaque.roundRect(-34, 8, 68, 24, 6).fill({ color: 0x3b2412, alpha: 0.92 }).stroke({ width: 1.5, color: 0xd9a864 });
    plaque.poly([-18, 13, -12, 21, -16, 21, -16, 26, -20, 26, -20, 21, -24, 21]).fill(0xffe7a8);
    const lbl = makeWorldLabel(PIXI, { text: 'Exit', style: worldLabelStyle(12) });
    lbl.anchor?.set?.(0.5, 0.5);
    lbl.x = 8;
    lbl.y = 20;
    lbl.label = 'bog-ceiling-exit-label';
    sign.addChild(plaque, lbl);
    hatch.addChild(sign);
    hatch.exitSign = sign;
    return hatch;
  }
  const door = new PIXI.Sprite(textureFromUrl(decoUrl(D.sprite)));
  anchorBottomCentre(door, 'deco');
  const fit = () => {
    if (door.destroyed) return;
    door.width = D.w;
    door.height = D.h;
  };
  fit();
  if (door.texture?.source && !isLoaded(door.texture.source)) onLoaded(door.texture.source, fit);
  door.x = D.x;
  door.y = D.y;
  const reachBelow = Math.max(0, (D.floorY ?? spec.floorY) - D.y);
  if (reachBelow > 0) {
    door._worldHitW = D.w;
    door._worldHitH = D.h + reachBelow;
    door._worldHitBelow = reachBelow;
  }
  door.zIndex = 8;
  door.label = 'bog-apartment-door';
  return door;
}

/**
 * Foreground overlay mounted in entityLayer above the avatar (zIndex = 85, below FURNITURE_FRONT_Z = 90
 * and Decorate ghost = 95) for both owners and visitors:
 * - #1414 / #1467: mounts ALL dark submarine pod frames (`room_frame1a` / `room_frame4a`) in foreground above
 *   avatars (matching original Glitch GCR18H2DTFS17FB.json z = 3), masking `twin`'s left frame cleanly at x = 576
 *   so its right edge overlaps `room_frame4a` without intruding on the right pod's wood interior (`x = 585`).
 * - #1467: mounts small pod-divider threshold lips sealing the curved underside corner gap between adjacent
 *   pods' lower frames (`twin`, `loft`, `grand`) so avatar feet never peek through.
 * - #1609: the lips sat below foot height; seals drawn from the frames' own shape (bogFrameSeals) now
 *   fill every gap past the frame art where an avatar walking behind a frame would show.
 * - mounts EVERY floor hole's `ladder_int_hole_cover` + dark pod-floor underside apron for `style`
 *   above the pod frames so the climbing avatar ALWAYS passes cleanly THROUGH every floor hole, never over it.
 */
/**
 * #1769: foreground EARTH_COLOR polygon covering the earth above and around the upper pods' top rims
 * and V-notches (at zIndex -1 behind pod frames, above avatars) so tall hats or jumping heads at curved
 * upper corners can never peek outside a pod frame into the surrounding earth. PURE.
 */
export function bogUpperEarthMaskPoints(spec) {
  const cellarY = Number(spec?.cellarMask?.y) || 400;
  const upperPods = (spec?.pods || []).filter((p) => p?.inner && p.inner.y < cellarY - 60);
  if (!upperPods.length) return [];
  const minX = Math.floor(Math.min(...upperPods.map((p) => p.x))) - 60;
  const maxX = Math.ceil(Math.max(...upperPods.map((p) => p.x + p.w))) + 60;
  const outsideY = Math.min(cellarY - 2, Math.max(...upperPods.map((p) => p.inner.y + p.inner.r)));
  const topY = -240;
  const innerTopAt = (x) => {
    let best = outsideY;
    for (const p of upperPods) {
      const { x: ix, y: iy, w: iw, r } = p.inner;
      if (x < ix || x > ix + iw) continue;
      let y = iy;
      if (x < ix + r) {
        const dx = (ix + r) - x;
        y = iy + r - Math.sqrt(Math.max(0, r * r - dx * dx));
      } else if (x > ix + iw - r) {
        const dx = x - (ix + iw - r);
        y = iy + r - Math.sqrt(Math.max(0, r * r - dx * dx));
      }
      if (y < best) best = y;
    }
    return Math.round(best * 10) / 10;
  };
  const xs = new Set([minX, maxX]);
  for (let x = minX; x <= maxX; x += 6) xs.add(x);
  for (const p of upperPods) {
    const { x: ix, w: iw, r } = p.inner;
    xs.add(ix);
    xs.add(ix + r);
    xs.add(ix + iw - r);
    xs.add(ix + iw);
  }
  const sorted = [...xs].sort((a, b) => a - b);
  const pts = [minX, topY, maxX, topY];
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    pts.push(sorted[i], innerTopAt(sorted[i]));
  }
  return pts;
}

export function bogApartmentHoleForeground(engine, { textureFromUrl, decoUrl, isLoaded, onLoaded }, style = activeBogStyle, fixtures = null) {
  const { PIXI } = engine;
  const spec = bogStyleSpec(style, fixtures);
  const texDeps = { textureFromUrl, isLoaded, onLoaded };
  const fg = new PIXI.Container();
  fg.sortableChildren = true;
  fg.zIndex = 85;
  fg.eventMode = 'none';
  fg.interactiveChildren = false;
  fg.label = 'bog-ladder-hole-foreground';

  // #1769: Upper earth cap behind pod frames (zIndex -1) and above avatars so jumping heads/hats never peek out.
  const upperPts = bogUpperEarthMaskPoints(spec);
  if (upperPts.length >= 6) {
    const cap = new PIXI.Graphics();
    cap.label = 'bog-upper-earth-mask';
    cap.zIndex = -1;
    cap.poly(upperPts).fill(EARTH_COLOR);
    fg.addChild(cap);
  }

  // #1414 / #1467: Rounded dark submarine pod frames (`room_frame1a` / `room_frame4a`) in foreground above avatars.
  spec.pods.forEach((pod, idx) => {
    const frameSpr = makeDecoSprite(
      PIXI,
      decoUrl(pod.frame),
      {
        x: pod.x + pod.w / 2,
        y: pod.y + pod.h,
        w: pod.w,
        h: pod.h,
        zIndex: 0,
        label: `bog-pod-frame-${pod.id}`,
      },
      texDeps,
    );
    if (pod.frameClipRight) {
      // Clip right edge cleanly inside room_frame4a's solid left wall (x = 535..576) before right pod bgR (x = 585).
      const mask = new PIXI.Graphics();
      mask.label = `bog-${spec.id}-${pod.id}-frame-mask`;
      mask.rect(pod.x, pod.y, pod.frameClipRight - pod.x, pod.h).fill(0xffffff);
      frameSpr.mask = mask;
      fg.addChild(mask);
    }
    fg.addChild(frameSpr);
  });

  // #1467: Foreground pod-divider threshold lips sealing the curved underside corner gap between adjacent pods.
  for (const lip of spec.dividerLips || []) {
    const seam = new PIXI.Graphics();
    seam.label = `bog-pod-divider-lip-${lip.id}`;
    seam.zIndex = 2;
    seam.roundRect(lip.x, lip.y, lip.w, lip.h, 6).fill(POD_FRAME_DARK);
    seam.rect(lip.x, lip.y + lip.h - 8, lip.w, 8).fill(POD_FRAME_EDGE);
    fg.addChild(seam);
  }

  // #1609: the lips sat below foot height. These seals, drawn from the frames' own shape, fill every
  // gap past the frame art where an avatar walking behind a frame would show (bogFrameSeals).
  for (const seal of bogFrameSeals(spec)) {
    const g = new PIXI.Graphics();
    g.label = `bog-pod-seal-${seal.id}`;
    g.zIndex = 2;
    g.poly([...seal.points]).fill(POD_FRAME_DARK);
    fg.addChild(g);
  }

  let holeIdx = 0;
  spec.ladders.forEach((lad) => {
    const holeList = Array.isArray(lad.holes) && lad.holes.length
      ? lad.holes
      : [{ holeBack: lad.holeBack, holeCover: lad.holeCover, holeApron: lad.holeApron }];
    for (const h of holeList) {
      const i = holeIdx;
      holeIdx += 1;
      const ap = h.holeApron;
      const apron = new PIXI.Graphics();
      apron.label = i === 0 ? 'bog-ladder-hole-apron' : `bog-ladder-hole-apron-${i}`;
      apron.zIndex = 5;
      apron.roundRect(ap.x, ap.y, ap.w, ap.h, 6).fill(POD_FRAME_DARK);
      apron.rect(ap.x, ap.y + ap.h - 8, ap.w, 8).fill(POD_FRAME_EDGE);
      fg.addChild(apron);

      const cover = makeDecoSprite(
        PIXI,
        decoUrl(h.holeCover.sprite),
        {
          x: h.holeCover.x,
          y: h.holeCover.y,
          w: h.holeCover.w,
          h: h.holeCover.h,
          zIndex: 6,
          label: i === 0 ? 'bog-ladder-hole-cover' : `bog-ladder-hole-cover-${i}`,
        },
        texDeps,
      );
      fg.addChild(cover);
    }
  });

  if (spec.door?.ceilingExit) {
    const D = spec.door;
    const capApron = new PIXI.Graphics();
    capApron.label = 'bog-ceiling-hatch-apron';
    capApron.zIndex = 5;
    capApron.roundRect(D.x - 46, D.y - D.h - 2, 92, 26, 6).fill(POD_FRAME_DARK);
    capApron.rect(D.x - 46, D.y - D.h - 2, 92, 8).fill(POD_FRAME_EDGE);
    fg.addChild(capApron);

    const capCover = makeDecoSprite(
      PIXI,
      decoUrl(D.sprite),
      {
        x: D.x,
        y: D.y - D.h,
        w: D.w,
        h: D.h,
        zIndex: 6,
        label: 'bog-ceiling-hatch-cover',
      },
      texDeps,
    );
    const flipCap = () => {
      if (capCover.destroyed) return;
      capCover.scale.y = -Math.abs(capCover.scale.y || 1);
    };
    flipCap();
    if (capCover.texture?.source && !isLoaded(capCover.texture.source)) onLoaded(capCover.texture.source, flipCap);
    fg.addChild(capCover);
  }

  if (spec.porthole) {
    const P = spec.porthole;
    fg.addChild(
      makeDecoSprite(
        PIXI,
        decoUrl(P.sprite),
        {
          x: P.x + P.w / 2,
          y: P.y + P.h,
          w: P.w,
          h: P.h,
          zIndex: 7,
          label: 'bog-porthole-frame',
        },
        texDeps,
      ),
    );
  }

  return fg;
}

/** Clickable hit target over the wooden Bottletree pod lantern switch. */
export function bogApartmentSwitchSprite(engine, style = activeBogStyle, fixtures = null) {
  const { PIXI } = engine;
  const S = bogStyleSpec(style, fixtures).wallSwitch;
  const sw = new PIXI.Graphics();
  sw.rect(-S.w / 2, -S.h / 2, S.w, S.h).fill({ color: 0xffffff, alpha: 0.001 });
  sw.x = S.x;
  sw.y = S.y;
  sw._worldHitW = S.w;
  sw._worldHitH = S.h;
  sw._worldHitBelow = Math.round(S.h / 2);
  sw.zIndex = 8;
  sw.label = 'apartment-light-switch';
  return sw;
}

/**
 * Build the complete Pixi backdrop container for the Froughtful Villa Bog Apartment
 * (used identically for the owner and for visitors across all 3 styles).
 */
export function bogApartmentBackground(engine, state, deps, style = null) {
  const { PIXI } = engine;
  const resolved = BOG_APARTMENT_STYLES.includes(style) ? style : resolveBogStyle(state, deps?.aptAt || null, deps?.bogOverride || null);
  setActiveBogStyle(resolved);
  const spec = bogStyleSpec(resolved, state?.bogFixtures);
  const C = BOG_APARTMENT.cellar;
  const {
    textureFromUrl,
    decoUrl,
    isLoaded,
    onLoaded,
    furniturePlatforms,
    furnitureBarriers,
    drawStampMarks,
    PHONE_HOME_MIN_VIEW_W,
  } = deps;
  const texDeps = { textureFromUrl, isLoaded, onLoaded };

  const root = new PIXI.Container();
  root.sortableChildren = true;
  root.label = `bog-apartment-root-${resolved}`;

  // 1. Pitch-black subterranean Bottletree earth surround (ZERO outdoor sky or balcony).
  const earth = new PIXI.Graphics();
  earth.label = 'bog-earth-surround';
  earth.zIndex = -10;
  earth.rect(-600, -400, WORLD_W + 1200, WORLD_H + 900).fill(EARTH_COLOR);
  root.addChild(earth);

  // 2. Subterranean Root-Cellar Cavern (rounded earth opening, cave wall, mounds, roots, terraced platforms, ground).
  const cellarWrap = new PIXI.Container();
  cellarWrap.label = 'bog-root-cellar';
  cellarWrap.sortableChildren = true;
  cellarWrap.zIndex = -1;

  const cellarInner = new PIXI.Container();
  cellarInner.sortableChildren = true;
  const m = spec.cellarMask;
  const cellarMask = new PIXI.Graphics();
  cellarMask.poly(roundedRectPoly(m.x, m.y, m.w, m.h, m.r)).fill(0xffffff);
  cellarInner.mask = cellarMask;
  cellarWrap.addChild(cellarInner, cellarMask);

  cellarInner.addChild(
    makeDecoSprite(
      PIXI,
      decoUrl(C.caveBg.sprite),
      {
        x: C.caveBg.x,
        y: C.caveBg.y,
        w: C.caveBg.w,
        h: C.caveBg.h,
        tint: 0x76614a,
        zIndex: 0,
        label: 'bog-cellar-cave',
      },
      texDeps,
    ),
    makeDecoSprite(
      PIXI,
      decoUrl(C.dirtWall.sprite),
      {
        x: C.dirtWall.x,
        y: C.dirtWall.y,
        w: C.dirtWall.w,
        h: C.dirtWall.h,
        tint: 0x5c4630,
        alpha: 0.48,
        zIndex: 1,
        label: 'bog-cellar-dirt-wall',
      },
      texDeps,
    ),
  );

  // Style 2: tall curved Bottletree trunk column inside the right cavern.
  if (spec.bottletreeTrunk) {
    const T = spec.bottletreeTrunk;
    cellarInner.addChild(
      makeDecoSprite(
        PIXI,
        decoUrl(T.sprite),
        {
          x: T.x,
          y: T.y,
          w: T.w,
          h: T.h,
          tint: 0x8c5a26,
          zIndex: 2,
          label: 'bog-cavern-bottletree',
        },
        texDeps,
      ),
    );
  }

  const shelfNodes = [];
  const charmNodes = [];
  const rugNodes = [];
  const lanternNodes = [];
  const logNodes = [];

  // Earthy tree-base root mounds/logs rising behind the subterranean dirt floor.
  for (let i = 0; i < spec.mounds.length; i += 1) {
    const md = spec.mounds[i];
    const logSpr = makeDecoSprite(
      PIXI,
      decoUrl(md.sprite),
      {
        x: md.x,
        y: md.y,
        w: md.w,
        h: md.h,
        tint: 0x8a6d30,
        zIndex: 3,
        label: `bog-cellar-mound-${i}`,
      },
      texDeps,
    );
    logNodes.push(logSpr);
    cellarInner.addChild(logSpr);
  }

  // Dark ceiling silhouettes (tangled branches & stalactites framing the cavern roof).
  for (let i = 0; i < spec.ceilingSilhouettes.length; i += 1) {
    const cs = spec.ceilingSilhouettes[i];
    cellarInner.addChild(
      makeDecoSprite(
        PIXI,
        decoUrl(cs.sprite),
        {
          x: cs.x,
          y: cs.y,
          w: cs.w,
          h: cs.h,
          flip: cs.flip,
          tint: 0x0d0a07,
          zIndex: 4,
          label: `bog-cellar-ceil-${i}`,
        },
        texDeps,
      ),
    );
  }

  // Glowing bioluminescent bogwillow clusters, hanging roots, and vine ropes.
  for (let i = 0; i < spec.foliage.length; i += 1) {
    const f = spec.foliage[i];
    cellarInner.addChild(
      makeDecoSprite(
        PIXI,
        decoUrl(f.sprite),
        {
          x: f.x,
          y: f.y,
          w: f.w,
          h: f.h,
          flip: f.flip,
          zIndex: 5,
          label: `bog-cellar-foliage-${f.sprite}-${i}`,
        },
        texDeps,
      ),
    );
  }

  // Jumpable terraced subterranean cave platforms (behind ladder segments).
  for (const cp of spec.cavePlats) {
    cellarInner.addChild(
      makeDecoSprite(
        PIXI,
        decoUrl(cp.sprite),
        {
          x: cp.x,
          y: cp.y,
          w: cp.w,
          h: cp.h,
          zIndex: 6,
          label: cp.id,
        },
        texDeps,
      ),
    );
  }

  // Walkable subterranean earthen floor slabs (flat walkable surface at y = 855).
  for (const g of C.ground) {
    cellarInner.addChild(
      makeDecoSprite(
        PIXI,
        decoUrl(g.sprite),
        {
          x: g.x,
          y: g.y,
          w: g.w,
          h: g.h,
          tint: g.tint,
          alpha: g.alpha,
          zIndex: 7,
          label: `bog-cellar-ground-${g.sprite}`,
        },
        texDeps,
      ),
    );
  }

  // Ambient subterranean green sprouts tucked along the back soil edge (behind cultivation line).
  for (let i = 0; i < C.plants.length; i += 1) {
    const pl = C.plants[i];
    cellarInner.addChild(
      makeDecoSprite(
        PIXI,
        decoUrl(pl.sprite),
        {
          x: pl.x,
          y: pl.y,
          w: pl.w,
          h: pl.h,
          zIndex: 8,
          label: `bog-cellar-plant-${i}`,
        },
        texDeps,
      ),
    );
  }

  // Dark bottom stalagmite silhouette tips framing the bottom cavern edge.
  for (let i = 0; i < C.stalagmites.length; i += 1) {
    const st = C.stalagmites[i];
    cellarInner.addChild(
      makeDecoSprite(
        PIXI,
        decoUrl(st.sprite),
        {
          x: st.x,
          y: st.y,
          w: st.w,
          h: st.h,
          tint: EARTH_COLOR,
          zIndex: 9,
          label: `bog-cellar-stalagmite-${i}`,
        },
        texDeps,
      ),
    );
  }

  root.addChild(cellarWrap);

  // 3. Submarine Bottletree Pods (warm curved wood interiors).
  const podsBack = new PIXI.Container();
  podsBack.label = 'bog-pods-back';
  podsBack.sortableChildren = true;
  podsBack.zIndex = 0;
  spec.pods.forEach((pod, idx) => {
    podsBack.addChild(
      makeDecoSprite(
        PIXI,
        decoUrl(pod.bg),
        {
          x: pod.x + pod.w / 2,
          y: pod.y + pod.h,
          w: pod.w,
          h: pod.h,
          zIndex: idx * 2,
          label: `bog-pod-bg-${pod.id}`,
        },
        texDeps,
      ),
    );
  });
  root.addChild(podsBack);

  // 4. Custom Change Style overlay + lights + Decorate stamp marks container (in room x/y from spec.x0, spec.y0).
  const house = new PIXI.Container();
  house.x = spec.x0;
  house.y = spec.y0;
  house.zIndex = 1;
  const shell = new PIXI.Container();
  const marks = new PIXI.Graphics();
  house.addChild(shell, marks);
  root.addChild(house);

  // 5. Pod architectural decor (stump stairs, posts, shelves, rugs, charms, lanterns),
  //    rounded submarine pod frames, ladder hole backs, and climbable ladder segments.
  const podsFront = new PIXI.Container();
  podsFront.label = 'bog-pods-details';
  podsFront.sortableChildren = true;
  podsFront.zIndex = 2;

  // Interior pod decor sits cleanly inside the rounded pod frames.
  for (const pod of spec.pods) {
    for (const d of pod.decor) {
      const spr = makeDecoSprite(
        PIXI,
        decoUrl(d.sprite),
        {
          x: d.x,
          y: d.y,
          w: d.w,
          h: d.h,
          flip: Boolean(d.flip),
          zIndex: d.zIndex || 2,
          label: d.label,
        },
        texDeps,
      );
      if (d.clipToPod) {
        const clip = new PIXI.Graphics();
        clip.poly(roundedRectPoly(pod.inner.x - 16, pod.inner.y - 12, pod.inner.w + 32, pod.inner.h + 24, pod.inner.r)).fill(0xffffff);
        spr.mask = clip;
        podsFront.addChild(clip);
      }
      if (d.fixtureKind === 'rug') rugNodes.push(spr);
      if (d.sprite === 'wall_shelf1') shelfNodes.push(spr);
      if (d.sprite === 'window_charm') charmNodes.push(spr);
      podsFront.addChild(spr);
    }
  }

  // Hanging Shimla Mirch lanterns.
  for (const l of spec.lanterns) {
    if (!l.sprite) continue;
    const lanSpr = makeDecoSprite(
      PIXI,
      decoUrl(l.sprite),
      {
        x: l.x,
        y: l.y + l.h / 2,
        w: l.w,
        h: l.h,
        zIndex: 3,
        label: `bog-lantern-${l.id}`,
      },
      texDeps,
    );
    lanSpr.bogPodId = l.id;
    lanternNodes.push(lanSpr);
    podsFront.addChild(lanSpr);
  }

  // #1414 / #1467: Rounded dark submarine pod frames (`room_frame1a` / `room_frame4a`) are all mounted
  // in entityLayer above avatars via bogApartmentHoleForeground().

  // Ladder floor-hole back rims and wooden ladder rungs in bgLayer; front lip covers + pod underside aprons
  // are mounted in entityLayer above the climbing avatar via bogApartmentHoleForeground().
  let backIdx = 0;
  spec.ladders.forEach((lad, lIdx) => {
    const holeList = Array.isArray(lad.holes) && lad.holes.length
      ? lad.holes
      : [{ holeBack: lad.holeBack, holeCover: lad.holeCover, holeApron: lad.holeApron }];
    for (const h of holeList) {
      const idx = backIdx;
      backIdx += 1;
      podsFront.addChild(
        makeDecoSprite(
          PIXI,
          decoUrl(h.holeBack.sprite),
          {
            x: h.holeBack.x,
            y: h.holeBack.y,
            w: h.holeBack.w,
            h: h.holeBack.h,
            zIndex: 8,
            label: idx === 0 ? 'bog-ladder-hole-back' : `bog-ladder-hole-back-${idx}`,
          },
          texDeps,
        ),
      );
    }
    lad.segments.forEach((seg, sIdx) => {
      podsFront.addChild(
        makeDecoSprite(
          PIXI,
          decoUrl(seg.sprite),
          {
            x: seg.x,
            y: seg.y,
            w: seg.w,
            h: seg.h,
            zIndex: 9,
            label: `bog-ladder-seg-${lIdx}-${sIdx}`,
          },
          texDeps,
        ),
      );
    });
  });

  root.addChild(podsFront);

  const syncBogFixtures = (st) => {
    const hideRugs = st?.bogHideRugs === true;
    // #1572: lanterns per pod (every one while bogHideLights).
    const hiddenPods = bogHiddenLightPods(st, spec.id);
    const hideLogs = st?.bogHideLogs === true;
    for (const n of rugNodes) if (n && !n.destroyed) n.visible = !hideRugs;
    for (const n of lanternNodes) if (n && !n.destroyed) n.visible = !hiddenPods.includes(n.bogPodId);
    for (const n of logNodes) if (n && !n.destroyed) n.visible = !hideLogs;
    // I581: the wall shelves (their lines below go with them) and the hanging charms.
    for (const n of shelfNodes) if (n && !n.destroyed) n.visible = st?.bogHideShelves !== true;
    for (const n of charmNodes) if (n && !n.destroyed) n.visible = st?.bogHideCharms !== true;
  };
  syncBogFixtures(state);

  // Render pod styles & lights into `shell`.
  const room = drawBogPodStyles(engine, root, shell, state, deps, spec);

  const shiftLines = (lines) => (spec.y0 ? lines.map((l) => ({ ...l, y1: l.y1 + spec.y0, y2: l.y2 + spec.y0 })) : lines);
  const shiftBarriers = (bars) => (spec.y0 ? bars.map((b) => ({ ...b, y: b.y + spec.y0 })) : bars);
  const builtInShelfPlats = (state?.bogHideShelves === true ? [] : bogBuiltInShelves(resolved, state?.bogFixtures)).map((s, i) => ({
    id: `bog-shelf-${i}`,
    x1: s.worldLeft,
    y1: s.worldTop,
    x2: s.worldRight,
    y2: s.worldTop,
    pc_perm: 0,
    item_perm: -1,
    reachOpen: true,
  }));

  root.room = room;
  root.shell = shell;
  root.marks = marks;
  root.house = house;
  root.houseX = spec.x0;
  root.houseY = spec.y0;
  root.outsideX = 0;
  root.homePlace = 'bog_cellar';
  root.homeInterior = true;
  root.nightInside = {
    area: { l: 0, t: 0, b: WORLD_H },
    polys: bogApartmentInsidePolys(resolved),
    // #1755: really dark with the lights off (js/home-night.js deepenNight).
    deep: true,
  };
  // No sky of its own underground; #1619: a greenhouse ceiling's glass still follows the clock's look.
  // Call 190 (Austin 2026-12-20: "follow the clock, like the house"): the sky the glass shows, the Bog's own
  // yellow green (#1895: js/apartment.js APARTMENT.bog.glassSky). game.js applySkyClock
  // works its look out from the clock for a scene with no sky of its own but this, as it does the house's
  // yard sky, and hands it to setSkyLook: night through the glass at night. The scene stays indoors (no
  // world tint share, stars or meteors of the street's).
  root.glassSkyGradient = BOG_GLASS_SKY;
  let skyLook = null;
  root.setSkyLook = (look) => {
    skyLook = look || null;
    for (const s of shell.greenhouseSkies || []) deps.paintGreenhouseCeilingSky?.(s.graphics, s.rect, skyLook, APARTMENT.bog.glassSky);
    shell.greenhouseWalls?.paint(skyLook);
    return false;
  };
  root.skyLookNow = () => skyLook;
  root.updateParallax = () => {};
  root.worldH = WORLD_H;
  root.worldLeft = 0;
  root.cameraLeftFor = () => 0;
  root.sourceWorldH = WORLD_H;
  root.phoneMinViewW = PHONE_HOME_MIN_VIEW_W;

  root.platformsScreen = [
    ...bogApartmentFloorLines(resolved),
    ...bogApartmentCeilingLines(resolved, state?.bogFixtures),
    ...builtInShelfPlats,
    ...shiftLines(furniturePlatforms(state, spec.x0, { bogStyle: resolved })),
  ];
  root.walls = bogApartmentClimbWalls(resolved, state?.bogFixtures);
  root.barriers = [
    ...bogApartmentWalls(resolved),
    ...shiftBarriers(furnitureBarriers(state, spec.x0, spec.floorY, { bogStyle: resolved })),
  ];
  root.redraw = (preview = null) => {
    if (shell.destroyed) return false;
    const nextState = preview || state;
    syncBogFixtures(nextState);
    root.room = drawBogPodStyles(engine, root, shell, nextState, deps, spec);
    drawStampMarks(engine);
    return true;
  };
  root.apartment = true;
  root.bogApartment = true;
  root.bogStyle = resolved;
  root.outsideFill = EARTH_COLOR;
  return root;
}

/**
 * Build the owner's Froughtful Villa Bog Apartment scene (dispatched from homes-feature.js
 * when entering a claimed Froughtful Villa apartment or previewing with `&homeapt=bog|bog1|bog2|bog3`).
 */
export function bogApartmentScene(engine, deps) {
  const {
    aptAt,
    decor,
    homeX,
    HOMES_FEATURE_ID,
    setScene,
    resetLastWallX,
    setAptLive,
    clearRockTarget,
    addFurnitureLayers,
    renderFurniture,
    spawnCultivations,
    bogCellarCult,
    afterEnter,
    bogOverride = null,
  } = deps;
  const bogStyle = resolveBogStyle(decor, aptAt, bogOverride);
  setActiveBogStyle(bogStyle);
  const fixtures = decor?.bogFixtures || null;
  const spec = bogStyleSpec(bogStyle, fixtures);
  const background = bogApartmentBackground(engine, decor, deps, bogStyle);
  let liveScene = null;

  return {
    tsid: APARTMENT_TSID,
    label: aptAt?.label || APARTMENT_ROOM_TEXT.fallbackLabel,
    hubName: aptAt?.hall || '',
    width: BOG_APARTMENT.width,
    groundY: spec.floorY,
    background,
    apartment: true,
    bogApartment: true,
    bogStyle,
    spawnFor(opts = {}) {
      if (opts.arrive === 'exact' && Number.isFinite(opts.spawnX)) {
        return Math.max(BOG_APARTMENT.walkLeft, Math.min(BOG_APARTMENT.walkRight, opts.spawnX));
      }
      if (homeX(engine) != null) {
        return Math.max(BOG_APARTMENT.walkLeft, Math.min(BOG_APARTMENT.walkRight, spec.x0 + homeX(engine)));
      }
      return spec.arriveX;
    },
    // #1715: in by the door or the ladder where they are now, on the floor of that pod.
    spawnYFor(x, opts = {}) {
      return opts.arrive !== 'exact' && homeX(engine) == null ? spec.arriveY : undefined;
    },
    spawnTargets() {
      liveScene = {
        room: 'interior',
        apartment: true,
        bogApartment: true,
        bogStyle,
        background,
        furnitureLayer: null,
        furnitureFrontLayer: null,
        ghost: null,
        markers: null,
      };
      setScene(liveScene);
      resetLastWallX();
      setAptLive(true);

      const door = bogApartmentDoorSprite(engine, deps, bogStyle, fixtures, { hideSign: decor?.bogHideSign === true });
      liveScene.exitSign = door.exitSign || null;
      engine.entityLayer.addChild(door);
      // Foreground floor-hole covers & dark pod underside aprons so climbing avatars pass THROUGH every hole.
      engine.entityLayer.addChild(bogApartmentHoleForeground(engine, deps, bogStyle, fixtures));
      const target = engine.register({
        classId: 'apartment_door',
        featureId: HOMES_FEATURE_ID,
        label: APARTMENT_ROOM_TEXT.doorLabel,
        subtitle: APARTMENT_ROOM_TEXT.leaveTip(aptAt?.hall || aptAt?.label || 'Froughtful Villa Apartments'),
        sprite: door,
        state: {
          room: 'apartment',
          bogApartment: true,
          bogStyle,
          ...(spec.door?.ceilingExit ? { ceilingExit: true } : {}),
        },
      });

      liveScene.aptSwitchTarget = null;
      let switchTarget = null;
      // #1572: the wall switch stays while any built-in lantern of this layout shows.
      if (!bogAllLightsHidden(decor, bogStyle)) {
        const sw = bogApartmentSwitchSprite(engine, bogStyle, fixtures);
        engine.entityLayer.addChild(sw);
        const bulbOn = bulbLevel(decor?.bulb) > 0;
        switchTarget = engine.register({
          classId: 'apartment_switch',
          featureId: HOMES_FEATURE_ID,
          label: BOG_APARTMENT_TEXT.switchLabel,
          subtitle: bulbOn ? BOG_APARTMENT_TEXT.switchOffTip : BOG_APARTMENT_TEXT.switchOnTip,
          sprite: sw,
          state: { room: 'apartment', bogApartment: true, bogStyle },
        });
        liveScene.aptSwitchTarget = switchTarget;
      }

      clearRockTarget();
      return { door: target, lightSwitch: switchTarget };
    },
    enter() {
      const layers = addFurnitureLayers(engine, spec.x0, spec.y0);
      liveScene.furnitureLayer = layers.back;
      liveScene.furnitureFrontLayer = layers.front;
      renderFurniture(engine);
      const cellar = bogCellarCult();
      spawnCultivations(engine, cellar);
      afterEnter(engine);
      engine.setData?.('homeApartment', aptAt ? `${aptAt.street}:${aptAt.lot}` : 'in');
      engine.setData?.('homeApartmentKind', 'bog');
      engine.setData?.('homeBogStyle', bogStyle);
      // QA (#1715): the way out and where it is.
      engine.setData?.('homeBogExit', `${spec.door.ceilingExit ? 'ladder' : 'door'}:${spec.door.x},${spec.door.y}`);
      engine.setData?.('homeBogCellar', cellar.items.map((r) => `${r.protoClass.replace('proto_', '')}@${r.rx}`).join(','));
    },
  };
}
