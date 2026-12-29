/**
 * Being Watched (LIFHAO6QB4A34MO): where each of Tiny Speck's own pieces stood, in street px.
 *
 * The street file was never released, so it is measured: every piece of the CC0 deco library was looked for in the
 * players' whole-street pictures (research/eleven-snaps/Quest Locations, reference only), then settled on the picture
 * to the pixel (tools/model-home/fit.py). Mean difference from the picture 2 of 255. The four big rocks came out as
 * one piece, 421 x 714, turned 170 degrees; the halls as bureaucratic_hall_bg mirrored at its own size.
 *
 * Rows: [piece, x centre, foot, width, height, degrees turned about the foot, mirrored], back to front.
 */

/** World size of each piece's 2x source picture. */
export const PIECE_SIZE = Object.freeze({
  alakol_beach_1: [425, 79],
  alakol_water_rock_2: [101, 39],
  background_buildings_1: [1296, 495],
  bureaucratic_hall_bg: [2212.5, 700],
  cliff_cover_2: [594, 915],
  cliff_cover_3: [761, 388],
  cliff_cover_door_cover_g1: [253, 416],
  cliff_cover_door_offside_g1: [495, 326],
  clouds_bg_middle_01a_newxp: [733, 152],
  clouds_bg_middleplus_01b_newxp: [323, 124],
  crate_floating_1: [146, 117],
  sign_blank_wide_g1: [218, 145],
  sign_waiting_area: [87, 43],
});

/** The rock, city and cloud sea (Being Watched4_cleops.png), x 0 to 2866. */
export const CLIFF_PIECES = Object.freeze([
  ['clouds_bg_middle_01a_newxp', 1678.5, 725, 183, 22, 0, 0],
  ['clouds_bg_middle_01a_newxp', 1322.5, 711, 183.5, 22, 1.5, 0],
  ['clouds_bg_middle_01a_newxp', 1584, 760, 154, 22, 0, 0],
  ['clouds_bg_middle_01a_newxp', 1526.5, 762, 221, 22.5, -5, 0],
  ['clouds_bg_middle_01a_newxp', 2129.5, 751, 209.5, 12, -4, 0],
  ['clouds_bg_middle_01a_newxp', 1505.5, 659, 224.5, 46, 3, 0],
  ['clouds_bg_middle_01a_newxp', 1492.5, 636.5, 183, 23.5, 0, 0],
  ['clouds_bg_middle_01a_newxp', 1518, 644, 181, 23, 1, 0],
  ['clouds_bg_middle_01a_newxp', 1553.5, 658, 183, 22, 0, 0],
  ['clouds_bg_middle_01a_newxp', 1948.5, 575.5, 183, 22.5, 0, 0],
  ['clouds_bg_middle_01a_newxp', 2161.5, 679.5, 155.5, 33.5, 2, 0],
  ['clouds_bg_middle_01a_newxp', 2209, 681, 180, 23.5, 1, 0],
  ['clouds_bg_middle_01a_newxp', 2146, 677, 242, 29, -2, 0],
  ['background_buildings_1', 1865.1, 880.8, 642, 193, 0, 0],
  ['background_buildings_1', 1463.1, 900.9, 642, 193, 0, 0],
  ['background_buildings_1', 2242, 912.3, 642, 193, 0, 0],
  ['clouds_bg_middle_01a_newxp', 1170.5, 938, 843, 175, 0, 0],
  ['clouds_bg_middle_01a_newxp', 1670.5, 939, 843, 175, 0, 0],
  ['clouds_bg_middle_01a_newxp', 1501.7, 950.1, 843, 175, 0, 0],
  ['clouds_bg_middle_01a_newxp', 2216.7, 950.1, 843, 175, 0, 0],
  ['clouds_bg_middle_01a_newxp', 2005.5, 938, 843, 175, 0, 0],
  ['alakol_water_rock_2', 1804, 844, 266, 110.5, -7, 0],
  ['alakol_water_rock_2', 1802, 875, 413.5, 113.5, 0, 0],
  ['clouds_bg_middle_01a_newxp', 1805, 1056, 843, 175, -1, 0],
  ['clouds_bg_middle_01a_newxp', 975.8, 1030.9, 843, 175, -3, 0],
  ['cliff_cover_door_offside_g1', 2511.8, 905, 420, 326, 0, 0],
  ['clouds_bg_middle_01a_newxp', 2151, 1000, 843, 175, 3, 0],
  ['crate_floating_1', 2238.9, 923, 113.7, 85, 0, 0],
  ['alakol_beach_1', 1728, 925, 1287, 93, -1, 0],
  ['alakol_beach_1', 2380, 978, 1240, 104, 3.6, 0],
  ['cliff_cover_2', 1035.5, 327.9, 421, 714, 170, 0],
  ['cliff_cover_2', 1020.7, 360.8, 421, 714, 170, 0],
  ['cliff_cover_2', 969.9, 62.4, 421, 714, 170, 0],
  ['cliff_cover_2', 646, -30.7, 421, 714, 170, 0],
  ['cliff_cover_2', 755, 327.3, 421, 714, 170, 0],
  ['cliff_cover_door_cover_g1', 2800, 995.5, 253, 416, 0, 0],
  ['cliff_cover_door_cover_g1', 2676.5, 995.5, 253, 416, 0, 0],
  ['cliff_cover_3', 2655, 659.5, 529, 388, 0, 0],
  ['crate_floating_1', 1745.4, 968.5, 113.7, 85, 0, 0],
  ['crate_floating_1', 1240, 975.2, 125.3, 94, -10, 1],
  ['clouds_bg_middle_01a_newxp', 1499.7, 1072, 843, 175, 0, 0],
  ['clouds_bg_middleplus_01b_newxp', 2790, 1066, 324, 124, 0, 1],
  ['clouds_bg_middleplus_01b_newxp', 2615, 1063.5, 324, 124, 0, 1],
  ['clouds_bg_middle_01a_newxp', 2216.7, 1087, 843, 175, 0, 0],
  ['crate_floating_1', 2011.5, 1091.3, 206, 154, -10, 1],
  ['sign_blank_wide_g1', 1804, 738.5, 74, 74, 0, 0],
].map((r) => Object.freeze(r)));
