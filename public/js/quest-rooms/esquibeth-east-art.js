/**
 * Esquibeth's Eastern Grotto (waterfall_01), measured from mackenzie's whole-street picture after the song (research/eleven-snaps/Quest Locations): the far hills, mountain and pines over the cliff wall, the yellow mist and the lake's bands on the left, the islands, the cavern under the lake, the water as tinted haze sheets, and the rubble over the passage (ids rocks*) from the picture before the song.
 *
 * Measured from a players' whole-street picture (reference only) by tools/room-pieces: 298 of Tiny Speck's own CC0 pieces.
 * Written by pack.mjs; the format is in js/measured-room.js.
 */
export const LAYOUT = Object.freeze({
  size: [4000, 1250],
  sky: ['F3B5C0', 'E8C8A0'],
  layers: [
    { filters: {tintColor: 10668112, tintAmount: 100}, decos: [
      ['haze_gradient_01', 2000, 375.4, 4200, 278.4, 0, 0],
    ] },
    { filters: {tintColor: 16110488, tintAmount: 100}, decos: [
      ['glow_01', 2264, 332.2, 2863.3, 154.5, 0, 0],
    ] },
    { filters: {tintColor: 16181680, tintAmount: 100}, decos: [
      ['mountain_blue_1', 1760, 465, 1400, 227, 0, 0],
    ] },
    { filters: {tintColor: 16777144, tintAmount: 100}, decos: [
      ['pinehills_distant_1', 1519.1, 576.9, 1051, 316, 0, 0],
    ] },
    { filters: {tintColor: 16777171, tintAmount: 100}, decos: [
      ['pinehills_distant_1', 2471.1, 502.5, 614.1, 191.8, 0, 0],
    ] },
    { filters: {tintColor: 16580599, tintAmount: 100}, decos: [
      ['pinehills_1', 1620, 296, 170, 55, 0, 0],
    ] },
    { filters: {tintColor: 15859692, tintAmount: 100}, decos: [
      ['pinehills_2', 2068, 334, 300, 70, 0, 0],
    ] },
    { filters: {tintColor: 13680869, tintAmount: 100}, decos: [
      ['mountain_blue_1', 3848, 460, 1311, 211, 0, 0],
      ['mountain_blue_1', -420, 360, 1311, 220, 0, 0],
    ] },
    { filters: {tintColor: 16766111, tintAmount: 100}, decos: [
      ['glow_01', 3485.4, 250, 2928.3, 486.8, 0, 0],
    ] },
    { filters: {brightness: -67.4, contrast: -58.7, saturation: -58.5, tintColor: 12018930, tintAmount: 100}, decos: [
      ['cliffside_1c_al1', 281.2, 987.3, 307.5, 391, 0, 1],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['cliffside_1a_al1', 494.3, 860.7, 740.8, 677.3, -0.4, 0],
      ['cliff_face_bg_topper_01b_al1', 3874.7, 521.4, 498.1, 271.3, -29.8, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['cliff_face_mountaineering_01a_al1', 2300, 1286, 668, 439, 0, 0],
      ['cliff_face_mountaineering_01c_al1', 3916.4, 727.8, 307.7, 421.7, -1, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliffside_1a_al1', 494.3, 860.7, 740.8, 677.3, -0.4, 0],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['cliffside_1c_al1', 62, 760, 342, 580, 0, 1],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliffside_1c_al1', 62, 760, 342, 580, 0, 1],
      ['platform_topper_01b_al1', 3948.3, 379.1, 305.8, 74, 0, 0],
    ] },
    { filters: {brightness: -40, contrast: -55, saturation: 60, tintColor: 7549824, tintAmount: 40}, decos: [
      ['cliffside_1b_al1', 1195.6, 1188.3, 476.6, 420.8, -0.7, 0],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cliff_face_mountaineering_01a_al1', 1596, 1467.3, 581.2, 370.9, -3, 1],
    ] },
    { filters: {brightness: -40, contrast: -55, saturation: 60, tintColor: 7549824, tintAmount: 40}, decos: [
      ['cliff_face_mountaineering_01a_al1', 1350, 1134.5, 668, 439, 0, 1],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliffside_1c_al1', 1994, 711, 283, 428, 1, 0],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['cliffside_1a_al1', 1613.8, 812.6, 742.7, 555, 0, 0],
      ['platform_topper_01b_al1', 3948.3, 379.1, 305.8, 74, 0, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['platform_topper_01a_al1', 1398, 823.6, 293.5, 76.5, 180, 1],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliff_face_mountaineering_01a_al1', 1115.7, 752.1, 834.2, 577.1, 0, 0],
      ['cliff_face_mountaineering_01c_al1', 1496.1, 766.5, 309.9, 423.6, 179.6, 1],
      ['cliffside_1a_al1', 1613.8, 812.6, 742.7, 555, 0, 0],
      ['cliffside_1a_al1', 1114.8, 755.4, 832.9, 581.5, 0, 0],
      ['cliffside_1a_al1', 2145.3, 865.9, 741.1, 591.9, 0, 0],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['cliffside_1a_al1', 2590.2, 656.4, 719.9, 362.4, 2.3, 0],
      ['cliff_face_mountaineering_01c_al1', 642.1, 677.7, 344.2, 422.4, 0, 0],
      ['cliffside_1c_al1', 385.7, 667, 307.8, 377.2, 0, 0],
    ] },
    { filters: {brightness: -28.5, contrast: 13.1, saturation: -58.8, tintColor: 7427556, tintAmount: 39.4}, decos: [
      ['cliff_face_mountaineering_01b_al1', 1868.2, 772.7, 541.5, 422, 180, 1],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliff_face_mountaineering_01b_al1', 2072.3, 1319.2, 485.6, 413.5, -0.4, 0],
      ['cliffside_1c_al1', 642, 678, 344.4, 422.9, 0, 0],
      ['cliff_face_mountaineering_01c_al1', 2308.1, 939.3, 308.9, 430, -0.4, 0],
      ['cliff_face_bg_topper_01b_al1', 1823.3, 1269.9, 301.8, 255, -30, 0],
      ['cliffside_1a_al1', 2603.8, 655.9, 740.6, 368.6, 0, 0],
      ['cliffside_1a_al1', 3120, 754.6, 741.8, 482.6, 0, 0],
      ['cliffside_1a_al1', 3288.5, 818.2, 742.4, 554.2, 0, 0],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['cone_top_rock_01b_al1', 977.8, 598.5, 479.6, 99.1, 0, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cone_top_rock_01b_al1', 977.8, 598.5, 479.6, 99.1, 0, 0],
    ] },
    { filters: {tintColor: 16052120, tintAmount: 100}, decos: [
      ['glow_01', 129.9, 1000, 1206.3, 1166.4, 0, 0],
    ] },
    { filters: {tintColor: 4533845, tintAmount: 100}, decos: [
      ['newxp_haze_oval_1', 343.7, 725.3, 608.7, 702.5, 0, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliffside_1b_al1', 1323.9, 630.8, 541.3, 416.5, 0, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['cliffside_1a_al1', 3078.2, 843.8, 666.9, 387.7, 0, 0],
      ['cliffside_1a_al1', 2826.4, 963.5, 669.1, 439.7, -0.4, 0],
      ['cliff_face_bg_topper_01b_al1', 2985.5, 603, 308.5, 191.4, -30, 0],
      ['cliff_face_mountaineering_01a_al1', 3081, 838.9, 670.8, 380.6, 0, 0],
      ['cliff_face_mountaineering_01a_al1', 2966, 1149, 668, 439, 0, 1],
      ['cliff_face_mountaineering_01a_al1', 3080.4, 837, 668.7, 377.1, 0, 0],
      ['cliff_face_mountaineering_01a_al1', 3413, 1172, 668, 439, 0, 0],
      ['cliff_face_bandaid_topper_01b_al1', 3789.4, 1291, 183.6, 184.1, 1.2, 0],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['platform_horizontal_ledge_mountaineering_01b_al1', 3068, 651.3, 299.1, 126, 0, 0],
      ['cliff_face_bandaid_topper_01b_al1', 3789.4, 1291, 183.6, 184.1, 1.2, 0],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 2414.9, 532.2, 296.8, 109.9, 0, 1],
    ] },
    { filters: {brightness: -67.4, contrast: -58.7, saturation: -58.5, tintColor: 12018930, tintAmount: 100}, decos: [
      ['cliff_face_mountaineering_01c_al1', 3244.5, 1054, 250.4, 486.2, 0, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['cliff_face_bg_topper_01b_al1', 3239.3, 585.3, 286, 192.7, -30.1, 0],
      ['platform_topper_01a_al1', 3162.1, 817, 293.3, 105, 180, 1],
      ['cone_top_rock_01b_al1', 2371.4, 566.7, 471.6, 146.4, -0.8, 0],
      ['platform_topper_01a_al1', 3183.8, 517.9, 294, 75.9, 0, 0],
      ['cliff_face_mountaineering_01a_al1', 3613.7, 917.8, 667.6, 439.6, 0, 0],
      ['cliff_face_mountaineering_01a_al1', 3936.4, 950.5, 668.2, 439.4, 0, 0],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['cliff_face_bandaid_topper_01a_al1', 3373.5, 726.3, 184.5, 212, 0, 0],
      ['platform_topper_01a_al1', 2416.7, 513.8, 293.7, 92, 0, 1],
      ['platform_topper_02a_al1', 2397.4, 615.2, 513.2, 87.9, 0, 0],
      ['cliff_face_bg_topper_01b_al1', 3729.9, 609.2, 450.3, 319.2, -29.8, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['cliff_face_bg_topper_01b_al1', 3874.7, 521.4, 498.1, 271.3, -29.8, 0],
      ['cliff_face_mountaineering_01b_al1', 3632.6, 1074.1, 487, 416.8, 0, 0],
      ['platform_topper_01a_al1', 2416.7, 513.8, 293.7, 92, 0, 1],
      ['platform_topper_02a_al1', 3604.3, 526.9, 514.2, 121.3, -5, 0],
      ['platform_topper_01b_al1', 3948.3, 379.1, 305.8, 74, 0, 0],
      ['cliff_face_mountaineering_01b_al1', 3591.9, 1389.6, 504.7, 424.8, -2, 0],
      ['cliff_face_mountaineering_01b_al1', 3950, 1420, 504.7, 424.8, 0, 0],
      ['cliff_face_bg_topper_01b_al1', 2586.3, 673.4, 362.5, 238.8, -30.2, 0],
      ['platform_horizontal_ledge_mountaineering_01a_al1', 3876.1, 1163.2, 498.4, 155.9, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 2414.9, 532.2, 296.8, 109.9, 0, 1],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['platform_horizontal_ledge_mountaineering_01a_al1', 3263.7, 1181.4, 497.4, 157.3, 0, 0],
      ['cliff_face_mountaineering_01b_al1', 1869.9, 675.9, 541.3, 410.1, -0.4, 0],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['platform_horizontal_ledge_mountaineering_01a_al1', 3876.1, 1163.2, 498.4, 155.9, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01a_al1', 3263.7, 1181.4, 497.4, 157.3, 0, 0],
      ['cliffside_1b_al1', 1867.8, 684, 541.1, 420.7, 0, 0],
      ['cliffside_1a_al1', 1974.7, 796.2, 612.2, 414.7, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01a_al1', 1991.2, 541.2, 497.9, 157, 0, 0],
      ['cliff_face_mountaineering_01a_al1', 1975, 795.8, 612.1, 413.9, 0, 0],
      ['cliff_face_mountaineering_01c_al1', 2138.6, 739.1, 194.9, 248.6, 174.8, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['cliff_face_mountaineering_01c_al1', 3916.4, 730.2, 307.7, 421.7, 180, 1],
      ['platform_topper_02a_al1', 3263.3, 1134.2, 504.9, 109.8, -0.5, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliff_face_mountaineering_01b_al1', 3944.2, 1047.8, 487.1, 417.7, 0, 0],
      ['cliff_face_bandaid_topper_01b_al1', 2005.6, 770.2, 184.1, 178.8, 0, 0],
    ] },
    { filters: {brightness: -67.4, contrast: -58.7, saturation: -58.5, tintColor: 12018930, tintAmount: 100}, decos: [
      ['cliff_face_mountaineering_01c_al1', 457.6, 1073.2, 430.4, 507, 0, 1],
      ['cliffside_1c_al1', 2138, 737.5, 194.9, 250.8, 174.6, 0],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cliff_face_bg_topper_01b_al1', 457.9, 869.1, 326.3, 291.6, 3, 0],
      ['cliff_face_mountaineering_01a_al1', 581.8, 1067.5, 552.1, 522.1, -17, 1],
      ['cliff_face_bg_topper_01b_al1', 298.2, 975, 464.9, 301.4, -10, 1],
      ['cliff_face_bg_topper_01b_al1', 365.1, 898.9, 241.8, 224.5, -3, 1],
    ] },
    { filters: {brightness: -67.4, contrast: -58.7, saturation: -58.5, tintColor: 12018930, tintAmount: 100}, decos: [
      ['cliff_face_bg_topper_01b_al1', 346.7, 979.8, 385.4, 257.9, 0, 1],
      ['cliff_face_mountaineering_01c_al1', 298.2, 1254.7, 360.6, 537, -3, 1],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cliff_face_bg_topper_01b_al1', 466.5, 1077.9, 340.9, 314.8, 2, 0],
      ['cone_top_rock_01b_al1', 681.1, 872.1, 250.9, 152.6, 3, 1],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['cliffside_1c_al1', 642, 780, 344.4, 422.9, 180, 1],
      ['cliff_face_bg_topper_01b_al1', 3729.9, 609.2, 450.3, 319.2, -29.8, 0],
      ['cliff_face_bandaid_topper_01a_al1', 3373.5, 726.3, 184.5, 212, 0, 0],
    ] },
    { filters: {brightness: -28.5, contrast: 13.1, saturation: -58.8, tintColor: 7427556, tintAmount: 39.4}, decos: [
      ['cliff_face_mountaineering_01c_al1', 3916.4, 730.2, 307.7, 421.7, 180, 1],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['cliff_face_mountaineering_01c_al1', 3244.5, 1054, 250.4, 486.2, 0, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['platform_horizontal_ledge_mountaineering_01a_al1', 3608.6, 577.2, 514.7, 170.9, -4.9, 0],
      ['platform_topper_01a_al1', 3162.1, 641, 293.3, 105, 5, 0],
      ['platform_topper_02b_al1', 3680.3, 515.2, 216.5, 139, 0, 0],
      ['platform_topper_01a_al1', 3784, 477.1, 294, 105.1, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 3491.9, 590.1, 296.6, 125.7, 0, 1],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cliff_face_bg_topper_01b_al1', 758.6, 994.8, 283.6, 239.5, 0, 1],
    ] },
    { filters: {brightness: -67.4, contrast: -58.7, saturation: -58.5, tintColor: 12018930, tintAmount: 100}, decos: [
      ['cliffside_1c_al1', 486.2, 1383.9, 358.6, 443.8, 0, 1],
    ] },
    { filters: {brightness: -40, contrast: -55, saturation: 60, tintColor: 7549824, tintAmount: 40}, decos: [
      ['cliffside_1b_al1', 1034.9, 940.3, 491.2, 356.6, -2, 0],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['cliff_face_bg_topper_01b_al1', 1350, 666, 397.1, 194, -30, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['platform_topper_01a_al1', 1272.1, 554.7, 293.4, 81.8, 0, 1],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliff_face_bg_topper_01b_al1', 1350, 666, 397.1, 194, -30, 0],
      ['cliff_face_bandaid_topper_01b_al1', 3789.4, 1291, 183.6, 184.1, 1.2, 0],
    ] },
    { filters: {brightness: -3.8, contrast: 8.9, saturation: -82.6, tintColor: 11224319, tintAmount: 100}, decos: [
      ['cliff_face_mountaineering_01c_al1', 2138.6, 739.1, 194.9, 248.6, 174.8, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliff_face_bg_topper_01b_al1', 2276.5, 680.5, 363.1, 238.6, -104.8, 0],
      ['cliffside_1c_al1', 2138, 737.5, 194.9, 250.8, 174.6, 0],
      ['cliff_face_bandaid_topper_01b_al1', 2005.1, 769.7, 184.5, 177.8, 0, 0],
      ['cliff_face_bandaid_topper_01b_al1', 2004.9, 769.8, 184.2, 177.5, 0, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['platform_topper_02a_al1', 2397.4, 615.2, 513.2, 87.9, 0, 0],
      ['cliff_face_bandaid_topper_01a_al1', 1069.8, 769.7, 185.6, 168.6, 0, 0],
      ['platform_topper_02a_al1', 2397.4, 842.8, 513.2, 87.9, 180, 1],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 2284, 652.2, 296.8, 110, 0, 1],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 1106.1, 787.5, 296.9, 126.2, 0, 0],
    ] },
    { filters: {brightness: -40, contrast: -55, saturation: 60, tintColor: 7549824, tintAmount: 40}, decos: [
      ['cliff_face_mountaineering_01c_al1', 1171.7, 1127.8, 248.1, 432.5, 0, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['cliff_face_bg_topper_01b_al1', 1350, 666, 397.1, 194, -30, 0],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['platform_horizontal_ledge_mountaineering_01b_al1', 1529.6, 692.9, 295.6, 125.1, 0.6, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['rock_rubble_01c_al1', 1517, 574.2, 153.7, 49.9, 0, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['platform_topper_01a_al1', 1398, 634.4, 293.5, 76.5, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 1529.6, 692.9, 295.6, 125.1, 0.6, 0],
      ['cliff_face_bandaid_topper_01a_al1', 1452.5, 781.4, 191.9, 215.7, 0.5, 0],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 1345.2, 766.7, 296.8, 110, 180, 0],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 1270.1, 571.2, 297.1, 98, 0, 1],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliff_face_bg_topper_01b_al1', 1711.1, 762.3, 364.1, 237.4, 60.1, 0],
      ['cliff_face_bg_topper_01b_al1', 1710.4, 763, 364, 238.7, 59.9, 0],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['platform_horizontal_ledge_mountaineering_01b_al1', 1735.1, 603.5, 295.9, 98.9, 0, 0],
      ['platform_topper_01a_al1', 1690.8, 587.1, 293.8, 82.3, 0, 1],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['platform_horizontal_ledge_mountaineering_01b_al1', 1702.4, 637.4, 296.5, 110.8, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 1735.1, 603.5, 295.9, 98.9, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 1463.8, 687.2, 296.6, 110, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 1688, 603.4, 297.2, 98.2, 0, 1],
      ['platform_horizontal_ledge_mountaineering_01a_al1', 1991.2, 541.2, 497.9, 157, 0, 0],
      ['platform_topper_01a_al1', 1933, 480.9, 292.8, 80, 0, 0],
    ] },
    { filters: {brightness: -28.5, contrast: 13.1, saturation: -58.8, tintColor: 7427556, tintAmount: 39.4}, decos: [
      ['platform_topper_01a_al1', 3066.1, 827.7, 290.1, 105.3, 180, 1],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliffside_1a_al1', 2826.4, 963.5, 669.1, 439.7, -0.4, 0],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['cliff_face_mountaineering_01a_al1', 2640.6, 977.8, 668.2, 439.3, 0, 0],
      ['cone_top_rock_01b_al1', 1606.5, 788.4, 443.1, 160, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 2984.8, 653.4, 295.9, 126.1, 0, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliff_face_mountaineering_01b_al1', 2618.6, 1298.7, 600.5, 566.8, 3, 1],
      ['cliff_face_bandaid_topper_01a_al1', 2955.1, 713.4, 181.1, 185.7, 0, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['platform_topper_01a_al1', 3066.1, 630.3, 290.1, 105.3, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 1345.2, 691.3, 296.8, 110, 0, 1],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 2905.3, 610.4, 294.9, 95.2, 0, 1],
    ] },
    { filters: {brightness: -28.5, contrast: 13.1, saturation: -58.8, tintColor: 7427556, tintAmount: 39.4}, decos: [
      ['platform_horizontal_ledge_mountaineering_01b_al1', 2572.7, 813.7, 296.9, 110, 180, 1],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 2905.3, 847.6, 294.9, 95.2, 180, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cone_top_rock_01b_al1', 3028, 777.9, 433.7, 156.3, 0, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['platform_topper_01a_al1', 2982.9, 632.1, 293.6, 105.1, 0, 0],
      ['platform_topper_01a_al1', 3116.9, 652, 294, 104.9, 2, 0],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['cliff_face_bandaid_topper_01a_al1', 2541.8, 793.5, 185, 208.8, -0.5, 0],
      ['cliff_face_bandaid_topper_01a_al1', 2702, 816.4, 184.9, 209.3, 0, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['platform_horizontal_ledge_mountaineering_01b_al1', 2572.7, 644.3, 296.9, 110, 0, 0],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cliffside_1b_al1', 2628.2, 1323.6, 486.6, 417.6, 0, 0],
    ] },
    { filters: {brightness: -3.8, contrast: 8.9, saturation: -82.6, tintColor: 11224319, tintAmount: 100}, decos: [
      ['cone_top_rock_01b_al1', 2311.3, 742.4, 345.8, 221.3, 175, 1],
    ] },
    { filters: {brightness: -49.7, contrast: -48.5, saturation: 54.1, tintColor: 5388129, tintAmount: 30.3}, decos: [
      ['cliff_face_mountaineering_01b_al1', 2627.5, 1323, 487, 416.8, 0, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliff_face_mountaineering_01b_al1', 2627.5, 1323, 487, 416.8, 0, 0],
    ] },
    { filters: {brightness: -20.3, contrast: -7.6, saturation: 100, tintColor: 12018, tintAmount: 9.6}, decos: [
      ['cliff_face_skirt_01a_al1', 671.3, 1123.7, 164.2, 149.4, -0.9, 0],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cliff_face_mountaineering_01c_al1', 2912.1, 689.8, 201.4, 408.6, 180, 1],
    ] },
    { filters: {brightness: -36.3, contrast: 4, saturation: -84.4, tintColor: 8799968, tintAmount: 72}, decos: [
      ['cliffside_1c_al1', 2911.8, 689.9, 201.1, 408.7, 179.9, 1],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cliff_face_mountaineering_01c_al1', 2913.4, 689.6, 201.1, 408.6, -179.7, 1],
    ] },
    { filters: {brightness: -36.3, contrast: 4, saturation: -84.4, tintColor: 8799968, tintAmount: 72}, decos: [
      ['cliffside_1c_al1', 2911.4, 689, 200.6, 410.7, 179.7, 1],
    ] },
    { filters: {brightness: 54.8}, decos: [
      ['box_blur_1', 405.4, 799.4, 1163.1, 266.9, 0, 0],
    ] },
    { filters: {tintColor: 3738176, tintAmount: 100}, decos: [
      ['haze_gradient_01', 430, 577.1, 1100, 487.5, 180, 0],
    ] },
    { filters: {tintColor: 14867081, tintAmount: 100}, decos: [
      ['glow_01', 0, 643.1, 946.7, 79.1, 0, 0],
    ] },
    { filters: {tintColor: 16437194, tintAmount: 100}, decos: [
      ['newxp_haze_oval_1', 187.7, 733.5, 1300, 97, 0, 0],
    ] },
    { filters: {tintColor: 1443873, tintAmount: 100}, decos: [
      ['haze_gradient_01', 2000, 729, 4100, 300, 180, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['cliff_face_mountaineering_01c_al1', 2271.9, 726, 200.9, 451.7, 178.3, 0],
      ['cliff_face_mountaineering_01c_al1', 2912.1, 689.8, 201.4, 408.6, 180, 1],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cone_top_rock_01b_al1', 1247.8, 994.6, 304.9, 157.2, 0, 1],
      ['cliff_face_mountaineering_01a_al1', 181, 1277.4, 552, 388.7, 0, 1],
      ['cliff_face_mountaineering_01a_al1', 453, 1563.3, 542, 414, 0, 0],
      ['cliff_face_bg_topper_01b_al1', 179, 1415.6, 236.5, 187, 0, 1],
      ['cone_top_rock_01b_al1', 139.7, 1304.2, 193.3, 97.2, -1, 1],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliff_face_mountaineering_01c_al1', 1778.4, 755, 324.1, 302.2, 179.9, 1],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['cone_top_rock_01b_al1', 977.8, 859.5, 479.6, 99.1, 180, 1],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cone_top_rock_01b_al1', 1019.9, 891.3, 335.7, 152.6, 6, 0],
      ['cone_top_rock_01b_al1', 1585.4, 1033.6, 264.8, 210.6, 0, 0],
    ] },
    { filters: {brightness: -40, contrast: -55, saturation: 60, tintColor: 7549824, tintAmount: 40}, decos: [
      ['cliffside_patch_1a_al1', 731.1, 1051.9, 239.7, 239.7, 0, 0],
      ['cliff_face_mountaineering_01c_al1', 1170.8, 1128, 248, 432.8, 0, 0],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['cone_top_rock_01b_al1', 2311.3, 742.4, 345.8, 221.3, 175, 1],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['cone_top_rock_01b_al1', 2311.3, 742.4, 345.8, 221.3, 175, 1],
    ] },
    { filters: {brightness: -20.3, contrast: -7.6, saturation: 100, tintColor: 12018, tintAmount: 9.6}, decos: [
      ['platform_horizontal_ledge_mountaineering_01b_al1', 942.4, 895.6, 296, 125.6, 0, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['platform_horizontal_ledge_mountaineering_01b_al1', 1007.8, 797, 297, 125.6, 0, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cliff_face_bg_topper_01b_al1', 1662.2, 732.3, 307.4, 230.9, 140.1, 0],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['cone_top_rock_01b_al1', 1666.6, 787.9, 269.7, 172.4, -180, 0],
    ] },
    { filters: {tintColor: 1443873, tintAmount: 100}, decos: [
      ['haze_gradient_01', 2000, 729, 4100, 350, 180, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cone_top_rock_01b_al1', 3027.9, 777.9, 433.8, 155.7, 0, 0],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cliff_face_bg_topper_01b_al1', 16.6, 1007.5, 334.8, 302.9, -1, 1],
      ['cone_top_rock_01b_al1', 178.8, 882.2, 290.3, 115.2, 5, 0],
    ] },
    { filters: {tintColor: 1443873, tintAmount: 100}, decos: [
      ['haze_gradient_01', 2000, 729, 4100, 350, 180, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['platform_horizontal_ledge_mountaineering_01a_al1', 3572.1, 1196.3, 497.8, 157.2, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01a_al1', 3876.1, 1163.2, 498.4, 155.9, 0, 0],
    ] },
    { filters: {brightness: -67.4, contrast: -58.7, saturation: -58.5, tintColor: 12018930, tintAmount: 100}, decos: [
      ['cone_top_rock_01b_al1', 176.6, 1001.7, 425.9, 217.8, 2, 1],
      ['cliff_face_bg_topper_01b_al1', 346.5, 1150.4, 414.6, 309.6, 3, 0],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cone_top_rock_01b_al1', 179.6, 1017.8, 354, 112.7, 7, 1],
    ] },
    { filters: {brightness: -28.5, contrast: 13.1, saturation: -58.8, tintColor: 7427556, tintAmount: 39.4}, decos: [
      ['cliffside_1c_al1', 385.7, 791, 307.8, 377.2, 180, 1],
    ] },
    { filters: {tintColor: 1443873, tintAmount: 100}, decos: [
      ['haze_gradient_01', 2000, 729, 4100, 900, 180, 0],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cliff_face_bg_topper_01b_al1', 1051.4, 1098.1, 273.6, 217.5, 0, 0],
      ['cone_top_rock_01b_al1', 762, 1250.3, 271.4, 132.3, 1, 1],
      ['cone_top_rock_01b_al1', 1210.9, 983.4, 275.2, 121, 3, 0],
      ['cliff_face_bg_topper_01b_al1', 1179.7, 1085.7, 282.8, 231.2, 3, 1],
    ] },
    { filters: {brightness: 4.4, contrast: 47.4, saturation: -29.6, tintColor: 13014779, tintAmount: 57.4}, decos: [
      ['platform_horizontal_ledge_mountaineering_01a_al1', 3572.1, 1196.3, 497.8, 157.2, 0, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['cone_top_rock_01b_al1', 1679.4, 809, 440.7, 169.3, 0, 0],
    ] },
    { filters: {brightness: -28.5, contrast: 13.1, saturation: -58.8, tintColor: 7427556, tintAmount: 39.4}, decos: [
      ['platform_horizontal_ledge_mountaineering_01b_al1', 1270.1, 886.8, 297.1, 98, 180, 0],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cliff_face_bg_topper_01b_al1', 1313.2, 1115.7, 307.6, 246.3, 3, 1],
    ] },
    { filters: {brightness: -40, contrast: -55, saturation: 60, tintColor: 7549824, tintAmount: 40}, decos: [
      ['cliff_face_mountaineering_01a_al1', 1135, 1250.3, 639.1, 378, -2, 1],
    ] },
    { filters: {brightness: -28.5, contrast: 13.1, saturation: -58.8, tintColor: 7427556, tintAmount: 39.4}, decos: [
      ['platform_topper_01a_al1', 1272.1, 903.3, 293.4, 81.8, 180, 0],
    ] },
    { filters: {tintColor: 1443873, tintAmount: 100}, decos: [
      ['haze_gradient_01', 2000, 729, 4100, 1500, 180, 0],
    ] },
    { filters: {brightness: -67.4, contrast: -58.7, saturation: -58.5, tintColor: 12018930, tintAmount: 100}, decos: [
      ['cliff_face_bg_topper_01b_al1', 391.1, 1358.9, 279.7, 231.9, 2, 1],
      ['cone_top_rock_01b_al1', 279.9, 887.3, 329.3, 121.8, 6, 0],
      ['platform_horizontal_ledge_mountaineering_01b_al1', 861.7, 889.5, 297.2, 126.3, 0, 0],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cone_top_rock_01b_al1', 787.8, 1176.8, 292.7, 128.8, 0, 0],
      ['cliff_face_bg_topper_01b_al1', 437.7, 1344.4, 264.8, 239.6, 0, 0],
      ['cliff_face_bg_topper_01b_al1', 1174.4, 1315.1, 286.4, 233.2, 0, 1],
      ['cone_top_rock_01b_al1', 287.2, 886.5, 318.5, 124, 5, 0],
      ['cliff_face_bg_topper_01b_al1', 1387.1, 1257.9, 232.8, 200.6, 0, 0],
    ] },
    { filters: {brightness: 13.5, contrast: 40.9, saturation: -57.9, tintColor: 12483327, tintAmount: 63.5}, decos: [
      ['cone_top_rock_01b_al1', 1679.4, 809, 440.7, 169.3, 0, 0],
      ['cone_top_rock_01b_al1', 2265.4, 798.9, 440.8, 168.1, 0, 0],
      ['cone_top_rock_01b_al1', 3027.9, 777.9, 433.8, 155.7, 0, 0],
    ] },
    { filters: {brightness: -67.4, contrast: -58.7, saturation: -58.5, tintColor: 12018930, tintAmount: 100}, decos: [
      ['cone_top_rock_01b_al1', 611.2, 1317.6, 383.6, 179.3, 0, 1],
      ['cliff_face_bg_topper_01b_al1', 168.5, 1030.9, 301.4, 255.2, -30, 0],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cone_top_rock_01b_al1', 812, 1191.7, 378.3, 152.3, 10, 0],
      ['cone_top_rock_01b_al1', 417.1, 868.5, 454.1, 105.4, -20, 0],
      ['cone_top_rock_01b_al1', 860.4, 1225.2, 320.6, 171.1, 0, 0],
      ['cone_top_rock_01b_al1', 714.5, 1240.7, 301.7, 142.3, -1, 1],
    ] },
    { filters: {brightness: -40, contrast: -55, saturation: 60, tintColor: 7549824, tintAmount: 40}, decos: [
      ['cliff_face_mountaineering_01b_al1', 805.7, 1225.4, 544, 382.8, 0.6, 0],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cliff_face_mountaineering_01a_al1', 1118.3, 1401.3, 528, 322.6, -3, 1],
      ['cone_top_rock_01b_al1', 968.9, 1319.5, 325.1, 157.1, -1, 0],
      ['cliff_face_mountaineering_01a_al1', 1357.3, 1507.9, 662.2, 418.8, 0, 1],
      ['cliff_face_bg_topper_01b_al1', 1232.6, 1319, 300.3, 236.6, 3, 1],
      ['cone_top_rock_01b_al1', 1482.7, 1281.6, 437.1, 195.9, 3, 1],
    ] },
    { filters: {brightness: -49.7, contrast: -48.5, saturation: 54.1, tintColor: 5388129, tintAmount: 30.3}, decos: [
      ['platform_horizontal_ledge_mountaineering_01a_al1', 1287.7, 1251.2, 498.1, 156, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01a_al1', 3263.7, 1181.4, 497.4, 157.3, 0, 0],
      ['platform_topper_02a_al1', 1285.3, 1204.9, 499.5, 109.5, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01a_al1', 871.1, 1245.4, 498.3, 157.4, 0, 0],
    ] },
    { filters: {brightness: -36.5, contrast: -12, saturation: 46.2, tintColor: 8086999, tintAmount: 27.6}, decos: [
      ['cliff_side_shadow_overhang_01a_al1', 416.2, 1114, 145.1, 213, 0, 1],
      ['cliff_face_bandaid_topper_01b_al1', 1107.1, 1032.9, 184.1, 177.2, 0, 0],
      ['cliff_side_shadow_overhang_01a_al1', 459.4, 1099.3, 125.7, 213.2, -0.8, 1],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cliff_face_bg_topper_01b_al1', 1034.9, 1410.1, 334.7, 233.8, 5, 1],
      ['cliff_face_bg_topper_01b_al1', 537.6, 943, 233.7, 198.5, -35.2, 0],
      ['cone_top_rock_01b_al1', 1036.8, 1239.7, 269.8, 92.1, 2, 1],
      ['cliff_face_bg_topper_01b_al1', 399.7, 949.1, 203, 170.8, -29.9, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['platform_horizontal_ledge_mountaineering_01a_al1', 2555.1, 1249.3, 498.5, 157.2, 0, 0],
    ] },
    { filters: {brightness: -49.7, contrast: -48.5, saturation: 54.1, tintColor: 5388129, tintAmount: 30.3}, decos: [
      ['platform_horizontal_ledge_mountaineering_01a_al1', 2555.1, 1249.3, 498.5, 157.2, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01a_al1', 1182.2, 1277.6, 498.2, 157.6, 0, 0],
    ] },
    { filters: {brightness: -28.5, contrast: 13.1, saturation: -58.8, tintColor: 7427556, tintAmount: 39.4}, decos: [
      ['cone_top_rock_01b_al1', 2528.3, 1313.7, 441, 168.1, 0, 0],
      ['cone_top_rock_01b_al1', 1421.3, 1294.2, 325.4, 142, 0, 1],
    ] },
    { filters: {brightness: -49.7, contrast: -48.5, saturation: 54.1, tintColor: 5388129, tintAmount: 30.3}, decos: [
      ['platform_horizontal_ledge_mountaineering_01a_al1', 2130.3, 1251.9, 498.4, 156.7, 0, 0],
      ['platform_horizontal_ledge_mountaineering_01a_al1', 2937.8, 1198.8, 500, 158, -0.5, 0],
      ['cone_top_rock_01b_al1', 2165.6, 1127.7, 315.4, 150.5, 0, 1],
    ] },
    { filters: {brightness: -28.5, contrast: 13.1, saturation: -58.8, tintColor: 7427556, tintAmount: 39.4}, decos: [
      ['cone_top_rock_01b_al1', 1909.1, 1309.7, 442.9, 168, 0, 0],
      ['cone_top_rock_01b_al1', 2925.4, 1242.3, 355.3, 223.9, 0, 0],
      ['cliff_face_bg_topper_01b_al1', 1823.3, 1269.9, 301.8, 255, -30, 0],
      ['cone_top_rock_01b_al1', 2925.9, 1241.4, 355, 222.5, 0, 0],
      ['cliff_face_bg_topper_01b_al1', 1702.4, 1357.5, 411.2, 281.8, -30.1, 0],
      ['cone_top_rock_01b_al1', 3094.3, 1185.8, 343, 241.8, 0, 0],
    ] },
    { filters: {brightness: -26, contrast: -57.6, saturation: 100, tintColor: 2359405, tintAmount: 28.9}, decos: [
      ['platform_horizontal_ledge_mountaineering_01a_al1', 3876.1, 1163.2, 498.4, 155.9, 0, 0],
    ] },
    { filters: {brightness: -2, contrast: -15.2, saturation: -18.8, tintColor: 7479226, tintAmount: 42}, decos: [
      ['platform_topper_02a_al1', 3572, 1148.8, 497.8, 109.5, 0, 0],
    ] },
    { filters: {brightness: -47.6, contrast: -43.9, saturation: 100, tintColor: 1114268, tintAmount: 12.5}, decos: [
      ['platform_horizontal_ledge_mountaineering_01a_al1', 3572.1, 1196.3, 497.8, 157.2, 0, 0],
    ] },
    { filters: {brightness: -28.5, contrast: 13.1, saturation: -58.8, tintColor: 7427556, tintAmount: 39.4}, decos: [
      ['cliff_face_bandaid_topper_01b_al1', 3789.4, 1291, 183.6, 184.1, 1.2, 0],
      ['cone_top_rock_01b_al1', 3240.9, 1271, 429.8, 177.5, 4.9, 0],
      ['cone_top_rock_01b_al1', 3078.3, 1308.5, 441, 167.9, 0, 0],
      ['cliff_face_mountaineering_01b_al1', 2751.1, 1578.1, 487, 416.7, 0, 0],
    ] },
    { filters: {brightness: -20.3, contrast: -7.6, saturation: 100, tintColor: 12018, tintAmount: 9.6}, decos: [
      ['cone_top_rock_01b_al1', 602.7, 1137.4, 294.3, 123.5, 0, 1],
    ] },
    { filters: {brightness: -36.5, contrast: -12, saturation: 46.2, tintColor: 8086999, tintAmount: 27.6}, decos: [
      ['cliff_side_shadow_overhang_01a_al1', 518.5, 1128.2, 127, 211.6, 0.6, 1],
    ] },
    { filters: {brightness: -47.6, contrast: -43.9, saturation: 100, tintColor: 1114268, tintAmount: 12.5}, decos: [
      ['cone_top_rock_01b_al1', 602.7, 1137.4, 294.3, 123.5, 0, 1],
    ] },
    { filters: {brightness: -28.5, contrast: 13.1, saturation: -58.8, tintColor: 7427556, tintAmount: 39.4}, decos: [
      ['cone_top_rock_01b_al1', 456.6, 896.3, 174, 99.9, -180, 1],
      ['cliff_face_bg_topper_01b_al1', 656.2, 1289.7, 302.2, 254.7, -30, 0],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cone_top_rock_01b_al1', 685.7, 1292.1, 297.1, 134.5, -12, 0],
      ['cliff_face_bg_topper_01b_al1', 473.5, 1343.8, 258.9, 222, 6, 1],
      ['cone_top_rock_01b_al1', 932.2, 1331.1, 234.8, 121.1, -6, 1],
      ['cone_top_rock_01b_al1', 402, 1254, 406.6, 136.3, 0, 1],
      ['cliff_face_bg_topper_01b_al1', 295.5, 1266.9, 302, 255.2, -30.1, 0],
      ['cliff_face_bg_topper_01b_al1', 537.6, 943.2, 234, 198.9, -35.2, 0, 'rocks0'],
    ] },
    { filters: {brightness: -67.4, contrast: -58.7, saturation: -58.5, tintColor: 12018930, tintAmount: 100}, decos: [
      ['cone_top_rock_01b_al1', 58, 1113.1, 315.9, 140.1, -7, 0],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cone_top_rock_01b_al1', 48.7, 1207.4, 316.2, 138.6, -6.8, 0],
    ] },
    { filters: {brightness: 13.7, contrast: 22.2, saturation: -79.4, tintColor: 12930303, tintAmount: 100}, decos: [
      ['cliff_face_bg_topper_01b_al1', 400.4, 949.3, 202.8, 171.4, -30.2, 0, 'rocks1'],
      ['cliff_face_bg_topper_01b_al1', 452.1, 1109.5, 302.1, 254.4, -11, 0, 'rocks2'],
    ] },
    { filters: {brightness: -36.5, contrast: -12, saturation: 46.2, tintColor: 8086999, tintAmount: 27.6}, decos: [
      ['cliff_face_bg_topper_01b_al1', 556.8, 1173.6, 302.6, 254.4, -19.9, 0, 'rocks3'],
    ] },
    { filters: {brightness: -9.5, contrast: -64.9, saturation: -37.7, tintColor: 7080287, tintAmount: 100}, decos: [
      ['cliff_face_bg_topper_01b_al1', 464, 1197.7, 302.2, 254.2, 44.9, 1, 'rocks4'],
    ] },
    { filters: {brightness: -47.6, contrast: -43.9, saturation: 100, tintColor: 1114268, tintAmount: 12.5}, decos: [
      ['cliff_face_bg_topper_01b_al1', 347.1, 1211.9, 302.1, 255.1, 40.1, 1, 'rocks5'],
    ] },
    { filters: {brightness: -28.5, contrast: 13.1, saturation: -58.8, tintColor: 7427556, tintAmount: 39.4}, decos: [
      ['cliff_face_bg_topper_01b_al1', 656.2, 1289.5, 301.9, 254.5, -30, 0, 'rocks6'],
    ] },
    { filters: {brightness: 13.7, contrast: 22.2, saturation: -79.4, tintColor: 12930303, tintAmount: 100}, decos: [
      ['cone_top_rock_01b_al1', 592.1, 1306.3, 584.9, 188.3, 0, 0, 'rocks7'],
    ] },
    { filters: {brightness: -27.4, contrast: -9.7, saturation: -30, tintColor: 6838664, tintAmount: 66.5}, decos: [
      ['cliff_face_bg_topper_01b_al1', 295.7, 1267, 302.4, 255.3, -30.1, 0, 'rocks8'],
    ] },
  ],
});
