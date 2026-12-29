/**
 * Walk Toward the Light as mackenzie's and cleops' pictures have it, 8000 x 800: the start in layout order, then the lit pieces the room shows by id
 *
 * Measured from a players' whole-street picture (reference only) by tools/room-pieces: 198 of Tiny Speck's own CC0 pieces.
 * Written by pack.mjs; the format is in js/measured-room.js.
 */
export const LAYOUT = Object.freeze({
  size: [8000, 800],
  sky: ['19131B', '514E61'],
  layers: [
    { filters: {brightness: -70, saturation: -100}, decos: [
      ['ground_rail_filler', 330, 922, 1015.6, 157, 0, 1],
      ['ground_rail_1', 330, 839, 942, 119, 0, 0],
      ['ground_rail_filler', 1232.6, 922.2, 1015.6, 157, 0, 1],
      ['ground_rail_filler', 6972.5, 923, 1015.6, 156.8, 0, 1],
      ['ground_rail_filler', 5502.6, 922.8, 1015.5, 156.6, 0, 1],
      ['ground_rail_1', 1239.3, 838.2, 942, 119.1, 0, 0],
      ['ground_rail_1', 2139.3, 838.2, 942, 119, 0, 0],
      ['ground_rail_1', 3037.3, 839.2, 942, 119.1, 0, 0],
      ['ground_rail_1', 3883.3, 839.2, 942, 119.1, 0, 0],
      ['ground_rail_1', 4712.3, 840.3, 942, 119.2, 0, 0],
      ['ground_rail_1', 5509.3, 839.3, 941.8, 119.2, 0, 0],
      ['ground_rail_1', 6369.3, 839.5, 941.8, 119.4, 0, 0],
      ['ground_rail_1', 6979.3, 839.2, 941.9, 119.1, 0, 0],
      ['ground_rail_1', 7839.5, 839, 942.5, 119, 0, 0],
      ['ground_rail_filler', 1100, 756.5, 96.5, 257, 0.5, 0, 'pillar_b'],
      ['ground_rail_filler', 2283, 808.5, 99, 281, 0, 0, 'pillar_c1'],
      ['ground_rail_filler', 3965.5, 799, 97, 341, 1, 0, 'pillar_d'],
      ['ground_rail_filler', 5259, 744.5, 97, 283, 0, 0, 'pillar_e'],
    ] },
    { filters: {brightness: -70.3, contrast: -0.1, saturation: -99.7}, decos: [
      ['hanging_lightbulb', 854.2, 167.6, 22, 176.7, 0, 0, 'bulb_l1'],
      ['hanging_lightbulb', 1967.2, 151.6, 22, 176.7, 0, 0, 'bulb_l2'],
      ['hanging_lightbulb', 3038.2, 138.6, 22, 176.7, 0, 0, 'bulb_l4y'],
      ['hanging_lightbulb', 3380.2, 141.6, 22, 176.7, 0, 0, 'bulb_l4r'],
      ['hanging_lightbulb', 3705.2, 141.6, 22, 176.7, 0, 0, 'bulb_l4b'],
      ['hanging_lightbulb', 4798.2, 139.6, 22, 176.7, 0, 0, 'bulb_m1a'],
      ['hanging_lightbulb', 4837.2, 139.6, 22, 176.7, 0, 0, 'bulb_m1b'],
      ['hanging_lightbulb', 6105.2, 153.6, 22, 176.7, 0, 0, 'bulb_m2a'],
      ['hanging_lightbulb', 6144.2, 153.6, 22, 176.7, 0, 0, 'bulb_m2b'],
      ['hanging_lightbulb', 1758, 132, 22, 176.7, 0, 0, 'bulb_w1'],
      ['hanging_lightbulb', 2422, 103, 22, 176.7, 0, 0, 'bulb_w2'],
      ['hanging_lightbulb', 6490.3, 57, 22, 176.7, 0, 0, 'bulb_w3'],
      ['hanging_lightbulb', 6698, 141, 22, 176.7, 0, 0, 'bulb_d1'],
      ['hanging_lightbulb', 6991, 141, 22, 176.7, 0, 0, 'bulb_d2'],
      ['hanging_lightbulb', 7200.1, 87.5, 22, 176.7, 0, 0, 'bulb_w4'],
      ['hanging_lightbulb', 7414.6, 141, 22, 176.7, 0, 0, 'bulb_d3'],
      ['hanging_lightbulb', 7642.4, 86.4, 22, 176.7, 0, 0, 'bulb_w5'],
    ] },
    { filters: {brightness: 2.5, contrast: -20.4, saturation: 43.2, tintColor: 12730946, tintAmount: 74}, decos: [
      ['arbito_finishline_bar_close', 1762.3, 453.8, 44.5, 310.1, 0, 0, 'pole_w1'],
      ['arbito_finishline_bar_close', 2428.7, 377.8, 45.4, 264.2, 0, 0, 'pole_w2'],
      ['arbito_finishline_bar_close', 6495.8, 440, 45.3, 364.3, 0, 0, 'pole_w3'],
      ['arbito_finishline_bar_close', 7206.8, 453.9, 45.2, 345.2, 0, 0, 'pole_w4'],
    ] },
    { filters: {brightness: -70, saturation: -100}, decos: [
      ['ground_rail_1', 334, 722, 668, 87, 0, 0],
      ['ground_rail_filler', 334, 806, 668, 86, 0, 0],
      ['ground_rail_1', 1356.5, 542, 650, 87.5, 0, 0],
      ['ground_rail_1', 2364, 542, 315, 87, 0, 0],
      ['ground_rail_filler', 2622.5, 542, 446.5, 77, 0, 0],
      ['ground_rail_1', 2630, 481, 445.5, 94, 0.5, 0],
      ['ground_rail_1', 4214.5, 474, 650, 87.5, 0, 0],
      ['ground_rail_1', 5500.5, 476, 650, 87.5, 0, 0],
      ['ground_rail_1', 5661, 652, 529, 69, 0, 0],
      ['ground_rail_1', 7832, 509, 416, 87, 0, 0],
    ] },
    { filters: {brightness: 2.5, contrast: -20.4, saturation: 43.2, tintColor: 12730946, tintAmount: 74}, decos: [
      ['arbito_finishline_bar_close', 7647.4, 719.2, 42, 621.3, 0, 0, 'pole_w5'],
    ] },
    { filters: {brightness: -32.6, contrast: -11.4, saturation: -100}, decos: [
      ['ladder_tilt_wood_1', 1371.7, 725.9, 62, 258, 0, 0],
      ['ladder_tilt_wood_1', 2569.5, 727, 79, 330, 0, 0],
      ['ladder_tilt_wood_1', 4170.5, 727.5, 79.1, 329, 0.7, 0],
      ['ladder_tilt_wood_1', 5431.9, 729.9, 79.4, 329.5, 0.6, 0],
      ['door_asset_striped_01a_newxpblack', 7853.1, 721.1, 93.4, 129.9, 0, 0],
    ] },
    { filters: {brightness: -3.3, contrast: -6.7, saturation: -10, tintColor: 11440536, tintAmount: 65.6}, decos: [
      ['puzzletube_off_tube_starter', 4406, 245.5, 68, 6, 0, 0],
      ['puzzletube_off_tube_starter', 4402.5, 286.2, 87.5, 6, 90, 0],
      ['puzzletube_off_tube_starter', 4475, 344.5, 126, 6, 0, 0],
      ['puzzletube_off_elbow_starter', 4537.5, 360.5, 24, 22, 0, 0],
      ['puzzletube_off_tube_starter', 4541.5, 423.5, 151, 6, 90, 0],
      ['puzzletube_off_elbow_starter', 4551.5, 486.5, 24, 22, 180, 1],
      ['puzzletube_off_tube_starter', 4480, 508.5, 116, 6, 0, 0],
      ['puzzletube_off_tube_starter', 5654, 312.8, 61.5, 6, 90, 0],
      ['puzzletube_off_tube_starter', 5701.5, 306.8, 49.5, 6, 90, 0],
      ['puzzletube_off_tube_starter', 5744.5, 313.8, 59.5, 6, 90, 0],
      ['puzzletube_off_elbow_starter', 5650, 330.5, 24, 22, 180, 0],
      ['puzzletube_off_tube_starter', 5702.5, 352.5, 77, 6, 0, 0],
      ['puzzletube_off_elbow_starter', 5754.5, 330.5, 24, 22, 180, 1],
      ['puzzletube_off_tube_starter', 5654, 504.8, 57.5, 6, 90, 0],
      ['puzzletube_off_tube_starter', 5701.5, 503.8, 55.5, 6, 90, 0],
      ['puzzletube_off_tube_starter', 5744.5, 505.8, 55.5, 6, 90, 0],
      ['puzzletube_off_elbow_starter', 5650, 520.5, 24, 22, 180, 0],
      ['puzzletube_off_tube_starter', 5702.5, 542.5, 77, 6, 0, 0],
      ['puzzletube_off_elbow_starter', 5754.5, 520.5, 24, 22, 180, 1],
      ['puzzletube_off_tube_starter', 5702, 365, 8, 6, 90, 0],
      ['puzzletube_off_elbow_starter', 5698, 356.5, 24, 22, 180, 0],
      ['puzzletube_off_tube_starter', 5771.5, 378.5, 119, 6, 0, 0],
      ['puzzletube_off_elbow_starter', 5830.5, 394.5, 24, 22, 0, 0],
      ['puzzletube_off_tube_starter', 5834.5, 472.5, 181, 6, 90, 0],
      ['puzzletube_off_elbow_starter', 5844.5, 550.5, 24, 22, 180, 1],
      ['puzzletube_off_tube_starter', 5771.5, 572.5, 119, 6, 0, 0],
      ['puzzletube_off_elbow_starter', 5698, 550.5, 24, 22, 180, 0],
      ['puzzletube_off_tube_starter', 5702, 558.5, 9, 6, 90, 0],
    ] },
    { filters: {brightness: -1.8, contrast: -21.3, saturation: 43.5, tintColor: 13976901, tintAmount: 69.2}, decos: [
      ['treehouselight_lantern_off_limbo1', 4353, 283.9, 45.6, 50.9, 0, 0, 'lant_pa_r'],
    ] },
    { filters: {brightness: 21.9, contrast: -2.9, saturation: 10.7, tintColor: 12105762, tintAmount: 63.7}, decos: [
      ['treehouselight_lantern_off_limbo1', 4451, 283.9, 45.6, 50.9, 0, 0, 'lant_pa_y'],
    ] },
    { filters: {brightness: 1.7, contrast: -18.1, saturation: 15, tintColor: 1785056, tintAmount: 66.1}, decos: [
      ['treehouselight_lantern_off_limbo1', 4407, 544.9, 45.6, 50.9, 0, 0, 'lant_pb_b'],
    ] },
    { filters: {brightness: -1.8, contrast: -21.3, saturation: 43.5, tintColor: 13976901, tintAmount: 69.2}, decos: [
      ['treehouselight_lantern_off_limbo1', 5662, 290.5, 45.6, 50.9, 0, 0, 'lant_pd_r'],
    ] },
    { filters: {brightness: 21.9, contrast: -2.9, saturation: 10.7, tintColor: 12105762, tintAmount: 63.7}, decos: [
      ['treehouselight_lantern_off_limbo1', 5705, 290.5, 45.6, 50.9, 0, 0, 'lant_pd_y'],
    ] },
    { filters: {brightness: 1.7, contrast: -18.1, saturation: 15, tintColor: 1785056, tintAmount: 66.1}, decos: [
      ['treehouselight_lantern_off_limbo1', 5749, 290.5, 45.6, 50.9, 0, 0, 'lant_pd_b'],
    ] },
    { filters: {brightness: -1.8, contrast: -21.3, saturation: 43.5, tintColor: 13976901, tintAmount: 69.2}, decos: [
      ['treehouselight_lantern_off_limbo1', 5660, 484, 45.6, 50.9, 0, 0, 'lant_pc_r'],
    ] },
    { filters: {brightness: 21.9, contrast: -2.9, saturation: 10.7, tintColor: 12105762, tintAmount: 63.7}, decos: [
      ['treehouselight_lantern_off_limbo1', 5704, 484, 45.6, 50.9, 0, 0, 'lant_pc_y'],
    ] },
    { filters: {brightness: 1.7, contrast: -18.1, saturation: 15, tintColor: 1785056, tintAmount: 66.1}, decos: [
      ['treehouselight_lantern_off_limbo1', 5749, 484, 45.6, 50.9, 0, 0, 'lant_pc_b'],
    ] },
    { filters: {brightness: 20, contrast: -10, saturation: 43.5, tintColor: 15093063, tintAmount: 75}, decos: [
      ['treehouselight_lantern_on_limbo1', 4353, 283.9, 45.6, 50.9, 0, 0, 'lanton_pa_r'],
    ] },
    { filters: {brightness: 35, saturation: 10.7, tintColor: 13421606, tintAmount: 70}, decos: [
      ['treehouselight_lantern_on_limbo1', 4451, 283.9, 45.6, 50.9, 0, 0, 'lanton_pa_y'],
    ] },
    { filters: {brightness: 20, contrast: -10, saturation: 15, tintColor: 2510322, tintAmount: 72}, decos: [
      ['treehouselight_lantern_on_limbo1', 4407, 544.9, 45.6, 50.9, 0, 0, 'lanton_pb_b'],
    ] },
    { filters: {brightness: 20, contrast: -10, saturation: 43.5, tintColor: 15093063, tintAmount: 75}, decos: [
      ['treehouselight_lantern_on_limbo1', 5662, 290.5, 45.6, 50.9, 0, 0, 'lanton_pd_r'],
    ] },
    { filters: {brightness: 35, saturation: 10.7, tintColor: 13421606, tintAmount: 70}, decos: [
      ['treehouselight_lantern_on_limbo1', 5705, 290.5, 45.6, 50.9, 0, 0, 'lanton_pd_y'],
    ] },
    { filters: {brightness: 20, contrast: -10, saturation: 15, tintColor: 2510322, tintAmount: 72}, decos: [
      ['treehouselight_lantern_on_limbo1', 5749, 290.5, 45.6, 50.9, 0, 0, 'lanton_pd_b'],
    ] },
    { filters: {brightness: 20, contrast: -10, saturation: 43.5, tintColor: 15093063, tintAmount: 75}, decos: [
      ['treehouselight_lantern_on_limbo1', 5660, 484, 45.6, 50.9, 0, 0, 'lanton_pc_r'],
    ] },
    { filters: {brightness: 35, saturation: 10.7, tintColor: 13421606, tintAmount: 70}, decos: [
      ['treehouselight_lantern_on_limbo1', 5704, 484, 45.6, 50.9, 0, 0, 'lanton_pc_y'],
    ] },
    { filters: {brightness: 20, contrast: -10, saturation: 15, tintColor: 2510322, tintAmount: 72}, decos: [
      ['treehouselight_lantern_on_limbo1', 5749, 484, 45.6, 50.9, 0, 0, 'lanton_pc_b'],
    ] },
    { filters: {brightness: 59, contrast: 5.9, saturation: -4.6, tintColor: 15983642, tintAmount: 100}, decos: [
      ['floatingplatform_blue_small_01a_newxpblack', 6707, 426.6, 200.7, 51, 0, 0, 'cloud_f1'],
    ] },
    { filters: {brightness: 20.9, contrast: -18.3, saturation: 9.3, tintColor: 1326063, tintAmount: 79.9}, decos: [
      ['floatingplatform_blue_small_01a_newxpblack', 1960.2, 509.1, 218.2, 65.1, 0, 0, 'cloud_b2'],
      ['floatingplatform_blue_small_01a_newxpblack', 3699.1, 440, 184.3, 55, 0, 0, 'cloud_c4b'],
      ['floatingplatform_blue_small_01a_newxpblack', 5939.4, 511.9, 122.6, 42.8, 0, 0, 'cloud_m2b1'],
      ['floatingplatform_blue_small_01a_newxpblack', 6998.3, 339.5, 188, 50.7, 0, 0, 'cloud_f2'],
      ['floatingplatform_blue_small_01a_newxpblack', 6961.8, 491.2, 315.2, 58.3, 0, 0, 'cloud_f2b'],
      ['floatingplatform_blue_small_01a_newxpblack', 7414, 491.2, 315.2, 58.3, 0, 0, 'cloud_f3'],
    ] },
    { filters: {brightness: 30, contrast: -20, saturation: 40, tintColor: 4249933, tintAmount: 85}, decos: [
      ['floatingplatform_blue_small_01a_newxpblack', 4554.6, 595.9, 183, 55.8, 0, 0, 'cloud_m1g1'],
      ['floatingplatform_blue_small_01a_newxpblack', 4690, 527, 183, 56, 0, 0, 'cloud_m1g2'],
      ['floatingplatform_blue_small_01a_newxpblack', 5939, 440, 120, 42, 0, 0, 'cloud_m2g1'],
    ] },
    { filters: {brightness: 30.4, contrast: 7.4, saturation: 22.1, tintColor: 16493650, tintAmount: 100}, decos: [
      ['floatingplatform_blue_small_01a_newxpblack', 5938.2, 367.6, 120.7, 40.6, 0, 0, 'cloud_m2o1'],
      ['floatingplatform_blue_small_01a_newxpblack', 6128.5, 321.6, 120, 40.6, 0, 0, 'cloud_m2o2'],
      ['floatingplatform_blue_small_01a_newxpblack', 6329.1, 289.6, 120.2, 40.5, 0, 0, 'cloud_m2o3'],
    ] },
    { filters: {brightness: 4.5, contrast: -51.6, saturation: 88.8, tintColor: 13042140, tintAmount: 73.6}, decos: [
      ['floatingplatform_blue_small_01a_newxpblack', 4682.4, 366, 182.2, 55.9, 0, 0, 'cloud_m1p1'],
      ['floatingplatform_blue_small_01a_newxpblack', 4996.1, 369.1, 180.9, 57, 0, 0, 'cloud_m1p2'],
      ['floatingplatform_blue_small_01a_newxpblack', 6230, 400, 120, 42, 0, 0, 'cloud_m2p1'],
    ] },
    { filters: {brightness: 14.4, contrast: -41.1, saturation: 95.4, tintColor: 11473664, tintAmount: 92.8}, decos: [
      ['floatingplatform_blue_small_01a_newxpblack', 3372, 442, 183, 56, 0, 0, 'cloud_c4r'],
      ['floatingplatform_blue_small_01a_newxpblack', 4682.6, 368, 178.4, 58.2, 0, 0, 'cloud_m1r1'],
      ['floatingplatform_blue_small_01a_newxpblack', 5939.3, 369.7, 120.6, 43.4, 0, 0, 'cloud_m2r1'],
      ['floatingplatform_blue_small_01a_newxpblack', 6327.1, 291.7, 119.1, 43.3, 0, 0, 'cloud_m2r2'],
    ] },
    { filters: {brightness: 59, contrast: 5.9, saturation: -4.6, tintColor: 15983642, tintAmount: 100}, decos: [
      ['floatingplatform_blue_small_01a_newxpblack', 855.6, 598, 189.2, 65, 0, 0, 'cloud_y1'],
      ['floatingplatform_blue_small_01a_newxpblack', 3045.8, 444.2, 181.7, 56.2, 0, 0, 'cloud_c4y'],
      ['floatingplatform_blue_small_01a_newxpblack', 4681, 531.2, 184, 56.1, 0, 0, 'cloud_m1y1'],
      ['floatingplatform_blue_small_01a_newxpblack', 4554.6, 595.9, 183, 55.8, 0, 0, 'cloud_m1y2'],
      ['floatingplatform_blue_small_01a_newxpblack', 6129.1, 322.7, 120.3, 41.8, 0, 0, 'cloud_m2y1'],
    ] },
    { filters: {brightness: -45.8, contrast: -60.7, saturation: 100, tintColor: 9451, tintAmount: 46.6}, decos: [
      ['treehouselight_round_on_limbo1', 1536.2, 335.1, 41.5, 41.4, 0, 0, 'dull_o2'],
      ['treehouselight_round_on_limbo1', 2773.5, 274.3, 41.5, 41.4, 0, 0, 'dull_o6'],
      ['treehouselight_round_on_limbo1', 6703.6, 267.2, 41.5, 41.4, 0, 0, 'dull_o11'],
      ['treehouselight_round_on_limbo1', 7043.5, 427.2, 41.5, 41.4, 0, 0, 'dull_o9'],
    ] },
    { filters: {brightness: -45, contrast: -61.9, saturation: 94.3, tintColor: 16059678, tintAmount: 42.9}, decos: [
      ['treehouselight_round_on_limbo1', 1606.2, 335.1, 41.5, 41.4, 0, 0, 'dull_o3'],
      ['treehouselight_round_on_limbo1', 2287.4, 321.3, 41.5, 41.4, 0, 0, 'dull_o4'],
      ['treehouselight_round_on_limbo1', 3218.6, 703.3, 41.5, 41.4, 0, 0, 'dull_o7'],
      ['treehouselight_round_on_limbo1', 6331.4, 129.3, 41.5, 41.4, 0, 0, 'dull_o8'],
      ['treehouselight_round_on_limbo1', 7043.4, 266.3, 41.5, 41.4, 0, 0, 'dull_o10'],
      ['treehouselight_round_on_limbo1', 7743.4, 306.3, 41.5, 41.4, 0, 0, 'dull_o12'],
      ['treehouselight_round_on_limbo1', 7743.4, 621.3, 41.5, 41.4, 0, 0, 'dull_o13'],
    ] },
    { filters: {brightness: -18.5, contrast: -41.5, saturation: 58, tintColor: 10395162, tintAmount: 49.9}, decos: [
      ['treehouselight_round_on_limbo1', 561.2, 510.1, 41.5, 41.4, 0, 0, 'dull_o1'],
      ['treehouselight_round_on_limbo1', 2690.5, 276.3, 41.5, 41.4, 0, 0, 'dull_o5'],
    ] },
    { filters: {brightness: -15.3, contrast: -28.9, saturation: -9.8, tintColor: 4216786, tintAmount: 89.6}, decos: [
      ['light_spot', 1535.2, 354.8, 84, 83, 0, 0, 'glow_o2'],
      ['light_spot', 2772.5, 294, 84, 83, 0, 0, 'glow_o6'],
      ['light_spot', 6702.6, 286.9, 84, 83, 0, 0, 'glow_o11'],
      ['light_spot', 7042.5, 446.9, 84, 83, 0, 0, 'glow_o9'],
    ] },
    { filters: {brightness: -9.7, contrast: -80, saturation: 76.7, tintColor: 14286848, tintAmount: 100}, decos: [
      ['light_spot', 1605.2, 354.8, 84, 83, 0, 0, 'glow_o3'],
      ['light_spot', 2286.4, 341, 84, 83, 0, 0, 'glow_o4'],
      ['light_spot', 3217.6, 723, 84, 83, 0, 0, 'glow_o7'],
      ['light_spot', 6330.4, 149, 84, 83, 0, 0, 'glow_o8'],
      ['light_spot', 7042.4, 286, 84, 83, 0, 0, 'glow_o10'],
      ['light_spot', 7742.4, 326, 84, 83, 0, 0, 'glow_o12'],
      ['light_spot', 7742.4, 641, 84, 83, 0, 0, 'glow_o13'],
    ] },
    { filters: {brightness: 23.2, contrast: -80, saturation: 89.9, tintColor: 11908352, tintAmount: 100}, decos: [
      ['light_spot', 560.2, 529.8, 84, 83, 0, 0, 'glow_o1'],
      ['light_spot', 2689.5, 296, 84, 83, 0, 0, 'glow_o5'],
    ] },
    { filters: {brightness: -1.2, contrast: -41.8, saturation: 100, tintColor: 9418, tintAmount: 58.1}, decos: [
      ['treehouselight_round_on_limbo1', 1536.2, 335.1, 41.5, 41.4, 0, 0, 'orb_o2'],
      ['treehouselight_round_on_limbo1', 2773.5, 274.3, 41.5, 41.4, 0, 0, 'orb_o6'],
      ['treehouselight_round_on_limbo1', 6703.6, 267.2, 41.5, 41.4, 0, 0, 'orb_o11'],
      ['treehouselight_round_on_limbo1', 7043.5, 427.2, 41.5, 41.4, 0, 0, 'orb_o9'],
    ] },
    { filters: {brightness: 13.2, contrast: -30.4, saturation: 2.6, tintColor: 16069164, tintAmount: 79.4}, decos: [
      ['treehouselight_round_on_limbo1', 1606.2, 335.1, 41.5, 41.4, 0, 0, 'orb_o3'],
      ['treehouselight_round_on_limbo1', 2287.4, 321.3, 41.5, 41.4, 0, 0, 'orb_o4'],
      ['treehouselight_round_on_limbo1', 3218.6, 703.3, 41.5, 41.4, 0, 0, 'orb_o7'],
      ['treehouselight_round_on_limbo1', 6331.4, 129.3, 41.5, 41.4, 0, 0, 'orb_o8'],
      ['treehouselight_round_on_limbo1', 7043.4, 266.3, 41.5, 41.4, 0, 0, 'orb_o10'],
      ['treehouselight_round_on_limbo1', 7743.4, 306.3, 41.5, 41.4, 0, 0, 'orb_o12'],
      ['treehouselight_round_on_limbo1', 7743.4, 621.3, 41.5, 41.4, 0, 0, 'orb_o13'],
    ] },
    { filters: {brightness: 38.3, contrast: -25.6, saturation: -24.6, tintColor: 13817869, tintAmount: 100}, decos: [
      ['treehouselight_round_on_limbo1', 561.2, 510.1, 41.5, 41.4, 0, 0, 'orb_o1'],
      ['treehouselight_round_on_limbo1', 2690.5, 276.3, 41.5, 41.4, 0, 0, 'orb_o5'],
    ] },
    { filters: {brightness: 245, contrast: 64, saturation: 100, tintColor: 16711688, tintAmount: 91}, decos: [
      ['rookhall_spotlight', 1759.9, 636.5, 263.7, 555.1, 0, 0, 'polecone_w1'],
      ['rookhall_spotlight', 2423.2, 630.7, 270.8, 570, 0, 0, 'polecone_w2'],
      ['rookhall_spotlight', 6496.9, 662.8, 257.5, 648.3, 0, 0, 'polecone_w3'],
      ['rookhall_spotlight', 7204.5, 644.2, 228.5, 605.5, 0, 0, 'polecone_w4'],
      ['rookhall_spotlight', 7645, 797, 217, 755, 0, 0, 'polecone_w5'],
    ] },
    { filters: {brightness: 255, contrast: -1.1, saturation: 100, tintColor: 16776960, tintAmount: 62.9}, decos: [
      ['rookhall_spotlight', 6703.6, 792.7, 398.2, 702.1, 0, 0, 'cone_d1'],
    ] },
    { filters: {brightness: 42, contrast: -67.5, saturation: 90.8, tintColor: 11002, tintAmount: 100}, decos: [
      ['rookhall_spotlight', 1974.2, 812.6, 504.3, 747, 0, 0, 'cone_l2'],
      ['rookhall_spotlight', 3708.1, 800.3, 505.6, 756.7, 0, 0, 'cone_l4b'],
      ['rookhall_spotlight', 4826, 857.1, 774.3, 801.7, 0, 0, 'cone_m1_blue'],
      ['rookhall_spotlight', 6137.1, 857.1, 774.3, 801.7, 0, 0, 'cone_m2_blue'],
    ] },
    { filters: {brightness: 128.3, contrast: -39.4, saturation: 99.8, tintColor: 4253261, tintAmount: 55}, decos: [
      ['rookhall_spotlight', 4836.2, 932.4, 952.1, 879.2, 0, 0, 'cone_m1_green'],
      ['rookhall_spotlight', 6135, 868.3, 784.7, 813.4, 0, 0, 'cone_m2_green'],
    ] },
    { filters: {brightness: 163.3, contrast: -11.3, saturation: 99.4, tintColor: 15531071, tintAmount: 51}, decos: [
      ['rookhall_spotlight', 858.4, 841.2, 633.8, 760.4, 0, 0, 'cone_l1'],
    ] },
    { filters: {brightness: 221.9, contrast: 15.5, saturation: 79.3, tintColor: 15921699, tintAmount: 68.6}, decos: [
      ['rookhall_spotlight', 3043.1, 811.3, 512.8, 764.9, 0, 0, 'cone_l4y'],
    ] },
    { filters: {brightness: 128.3, contrast: -39.4, saturation: 99.8, tintColor: 16436480, tintAmount: 47.5}, decos: [
      ['rookhall_spotlight', 4836.2, 932.4, 952.1, 879.2, 0, 0, 'cone_m1_yellow'],
    ] },
    { filters: {brightness: 176.8, contrast: 2.1, saturation: 84.8, tintColor: 14474283, tintAmount: 53.9}, decos: [
      ['rookhall_spotlight', 6135, 868.3, 784.7, 813.4, 0, 0, 'cone_m2_yellow'],
    ] },
    { filters: {brightness: 160.3, contrast: 11, saturation: 99.7, tintColor: 16648962, tintAmount: 77.4}, decos: [
      ['rookhall_spotlight', 6135, 870.6, 783.7, 816.3, 0, 0, 'cone_m2_orange'],
    ] },
    { filters: {brightness: 60.4, contrast: -57.2, saturation: 99.3, tintColor: 11206831, tintAmount: 99.5}, decos: [
      ['rookhall_spotlight', 4827.4, 952.7, 963.5, 901.2, 0, 0, 'cone_m1_purple'],
      ['rookhall_spotlight', 6135, 870.6, 783.7, 816.3, 0, 0, 'cone_m2_purple'],
    ] },
    { filters: {brightness: 254.3, contrast: 68, saturation: 99.9, tintColor: 16711685, tintAmount: 93.2}, decos: [
      ['rookhall_spotlight', 3380.2, 800.3, 505.6, 756.7, 0, 0, 'cone_l4r'],
      ['rookhall_spotlight', 4824.9, 985.7, 974.3, 938.1, 0, 0, 'cone_m1_red'],
      ['rookhall_spotlight', 6134.9, 887.1, 782.5, 835, 0, 0, 'cone_m2_red'],
    ] },
    { filters: {brightness: 111.3, contrast: -19.3, saturation: 99.4, tintColor: 4607, tintAmount: 99.9}, decos: [
      ['rookhall_spotlight', 6992.8, 792.8, 398.2, 702.1, 0, 0, 'cone_d2'],
      ['rookhall_spotlight', 7416.4, 792.8, 398.2, 702.1, 0, 0, 'cone_d3'],
    ] },
    { filters: {brightness: -24.1, contrast: -7, saturation: -94.1, tintColor: 9041662, tintAmount: 64.8}, decos: [
      ['bling_mushroom_tree_2', 6699.6, 132.1, 95, 37, 0, 0, 'shade_d1'],
      ['bling_mushroom_tree_2', 6989.6, 132.2, 95, 37, 0, 0, 'shade_d2'],
      ['bling_mushroom_tree_2', 7414.6, 132.1, 95, 37, 0, 0, 'shade_d3'],
      ['bling_mushroom_tree_2', 1758, 124.6, 72, 32, 0, 0, 'shade_w1'],
      ['bling_mushroom_tree_2', 2422, 97.5, 72, 32, 0, 0, 'shade_w2'],
      ['bling_mushroom_tree_2', 6490.1, 51.1, 72, 32, 0, 0, 'shade_w3'],
      ['bling_mushroom_tree_2', 7202.1, 80.2, 72, 32, 0, 0, 'shade_w4'],
      ['bling_mushroom_tree_2', 7642.1, 80.2, 72, 32, 0, 0, 'shade_w5'],
    ] },
    { filters: {brightness: -28.3, contrast: -4.9, saturation: -100}, decos: [
      ['firebog_sign_blank_plank', 7849, 604.9, 93.3, 46.5, 4.9, 0, 'exit_plank'],
    ] },
  ],
});
