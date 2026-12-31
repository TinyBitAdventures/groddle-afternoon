/**
 * Operation: Grow (template LIFI8QG9A093USI, quests/where_the_blue_grew.js): the bog fields over the root tunnel, lit, with the trunk and the dark shade the code moves.
 *
 * Measured from a players' whole-street picture (reference only) by tools/room-pieces: 188 of Tiny Speck's own CC0 pieces.
 * The layers with a size of their own are the far ones (the sky and its clouds, the far bottletrees and hive, the far trees): the picture drew them
 * stretched to the room, and this undoes it. They were 850 tall; they reach 600 higher here (flat sky), since the camera never stands back
 * past the shortest layer and the stalks need the height (#2198).
 * The tunnel, its pots, roots, floor, ceiling lip, trunk and front grass were placed again piece by piece (2026-12-30); they stand behind the
 * field, whose foot hides their tops. The format is in js/measured-room.js.
 */
export const LAYOUT = Object.freeze({
  size: [2600, 1500],
  sky: ['1F5059', 'B8D1FE'],
  layers: [
    { size: [2200, 1450], filters: {tintColor: 2052185, tintAmount: 100}, decos: [
      ['mask_white', 1100, 1450, 2200, 1450, 0, 0, 'sky_0'],
    ] },
    { size: [2200, 1450], filters: {tintColor: 12112382, tintAmount: 100}, decos: [
      ['object_floor_fade', 1100, 1697.1, 2200, 1119.7, 0, 0, 'sky_1'],
    ] },
    { size: [2200, 1450], filters: {tintColor: 5212838, tintAmount: 100}, decos: [
      ['clouds9', 894, 787.3, 1104.2, 45.1, 0, 0, 'cloud_clouds9'],
      ['clouds3', 1120.7, 704.6, 1161.8, 61.8, 0, 0, 'cloud_clouds3'],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['grass_solid_5', 2566.7, 990.2, 124.8, 127.2, -3, 0],
      ['grass_solid_5', 601.5, 1100, 64.5, 104.6, 4, 0],
    ] },
    { filters: {brightness: 23.6, contrast: -30.2, tintColor: 2864617, tintAmount: 100}, decos: [
      ['midground', 1401, 958, 2600, 115, 0, 0],
    ] },
    { filters: {brightness: 16.8, contrast: -21.5, tintColor: 10407383, tintAmount: 100}, decos: [
      ['midground', 1300, 1018, 2600, 115, 0, 0],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['ground_generic_3', 848.5, 1064, 703, 114, 0, 1],
      ['ground_generic_3', 866.5, 1063, 703, 114, 0, 1],
      ['ground_generic_2', 1019.5, 1043, 353, 84, 0, 1],
    ] },
    { filters: {tintColor: 9953279, tintAmount: 100}, decos: [
      ['background_horizon_bottletrees_2', 1050.5, 840, 879, 119, 0, 0],
    ] },
    { size: [2453, 1500], filters: {brightness: 24.5, contrast: -17.6, saturation: -14.2, tintColor: 5886207, tintAmount: 100}, decos: [
      ['backhill3_blue', 1350.2, 814.1, 343.9, 245.6, 0, 0],
    ] },
    { filters: {brightness: 23.6, contrast: -30.2, tintColor: 2864617, tintAmount: 100}, decos: [
      ['midground', 1443.5, 873.5, 2600, 115, 0, 1],
    ] },
    { filters: {brightness: 16.8, contrast: -21.5, tintColor: 10407383, tintAmount: 100}, decos: [
      ['midground', 1300, 950, 2600, 115, 0, 0],
    ] },
    { filters: {brightness: 31.2, contrast: -15.9, saturation: 5.2, tintColor: 5490943, tintAmount: 91.4}, decos: [
      ['plants2', 1126.8, 792.4, 21, 24, -6, 0],
      ['plants2', 1352.3, 828.7, 28, 32, -12, 0],
      ['plants2', 1378, 828, 28, 32, 0, 0],
      ['plants2', 1379, 807, 28, 32, 0, 0],
      ['plants2', 1641, 815.8, 33.1, 37.8, -6, 0],
      ['plants2', 1647, 846.8, 33.1, 37.8, -6, 0],
      ['plants2', 936.3, 807.3, 33.1, 37.8, 24, 0],
      ['plants2', 1457.3, 835.3, 33.1, 37.8, 24, 0],
      ['plants2', 926.2, 836, 33.1, 37.8, 18, 0],
      ['plants2', 1709.1, 783.7, 33.1, 37.8, -48, 1],
      ['plants2', 1167.3, 844.7, 35, 40, -36, 1],
      ['plants2', 1662.7, 803.7, 38.2, 43.6, 6, 0],
    ] },
    { filters: {brightness: 13, contrast: -13, saturation: 0.8, tintColor: 9757436, tintAmount: 82.2}, decos: [
      ['plants2', 663.3, 811.2, 49, 56, -48, 0],
      ['plants2', 1200.4, 883.3, 49, 56, -6, 0],
      ['plants2', 1684.8, 886.1, 49, 56, 18, 0],
      ['plants2', 1966.2, 849.1, 49, 56, -18, 0],
      ['plants2', 1379.5, 889.1, 50.3, 57.5, 6, 0],
      ['plants2', 1699.1, 845.4, 50.3, 57.5, 30, 0],
      ['plants2', 676.4, 859.8, 50.3, 57.5, -18, 0],
      ['plants2', 1193.4, 836.8, 50.3, 57.5, -18, 0],
      ['plants2', 1947.4, 807.8, 50.3, 57.5, -18, 0],
      ['plants2', 949.6, 869.8, 50.3, 57.5, 18, 0],
      ['plants2', 1253.4, 863.7, 50.3, 57.5, -36, 1],
      ['plants2', 707.7, 899.4, 59.2, 67.6, 24, 0],
      ['plants2', 1449.5, 876.2, 61.1, 69.8, -36, 1],
    ] },
    { filters: {brightness: -91.4, contrast: -77.8, saturation: -100}, decos: [
      ['room_background_4b', 760, 1414, 1000, 400, 0, 1],
    ] },
    { filters: {brightness: -92.9, contrast: -77.8, saturation: -100}, decos: [
      ['room_background_4b', 1900, 1440, 1300, 470, -2, 1],
    ] },
    { filters: {brightness: -91.4, contrast: -77.8, saturation: -100}, decos: [
      ['room_background_4b', 1201, 1414, 1054, 390, 0, 0],
    ] },
    { filters: {brightness: 93.2, contrast: 150, saturation: -100}, decos: [
      ['ground_generic_3_spotless', 1000, 1440, 1000, 122, 0, 0],
      ['ground_generic_3_spotless', 1900, 1440, 1000, 122, 0, 0],
    ] },
    { filters: {brightness: 6.9, contrast: 3, saturation: -85.3}, decos: [
      ['hanging_braches1', 452, 1328, 411.5, 235, 0, 0],
      ['hanging_braches1', 592, 1185.5, 228, 110.5, 0, 0],
    ] },
    { filters: {brightness: -18.8, contrast: -6.5, saturation: -100}, decos: [
      ['treetop_noflowers_2', 2272, 1366, 314, 159, -9.6, 0],
    ] },
    { filters: {brightness: -10.9, contrast: -5.8, saturation: -100}, decos: [
      ['treetop_noflowers_2', 1225.9, 1362.5, 310.9, 181, 9.6, 0],
      ['treetop_noflowers_2', 990.3, 1351, 473.5, 140.5, -5, 0],
      ['treetop_noflowers_3', 664, 1366.4, 315, 157, 14.6, 0],
      ['treetop_noflowers_2', 710, 1355, 310.4, 181, 10.6, 0],
    ] },
    { filters: {brightness: -18.8, contrast: -6.5, saturation: -100}, decos: [
      ['treetop_noflowers_2', 1776, 1351, 311.4, 180, 10.6, 0],
      ['treetop_noflowers_3', 1590.2, 1372.4, 372.4, 148.6, 0, 0],
      ['treetop_noflowers_3', 2045, 1358.6, 372.5, 150, 0, 0],
      ['treetop_noflowers_3', 1763.7, 1392, 314, 158, 14.6, 0],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['ground_generic_3_spotless', 854, 1464, 836, 122, 1.2, 0],
      ['ground_generic_3_spotless', 1880, 1466, 1124, 130, 1.55, 0],
      ['ground_generic_1_spotless', 1304, 1337, 1097, 222, 180, 1],
      ['wavy_wall', 1890, 1610, 308, 191, 0, 0],
      ['front_ground_3', 678.7, 1564.2, 382.5, 210.2, 0, 0],
      ['front_ground_3', 942.3, 1568.2, 383.8, 210.2, 0, 1],
      ['front_ground_3', 1207, 1573, 384, 209.7, 0, 0],
      ['front_ground_3', 1313.3, 1591, 385.5, 209.5, 4.7, 0],
      ['front_ground_3', 1372.5, 1611.5, 387.5, 207.5, 4.7, 0],
      ['front_ground_3', 2227.3, 1580.3, 438.9, 210.3, 4.25, 0],
      ['front_ground_3', 2049.2, 1576.6, 408, 209.6, 0.25, 0],
      ['ground_spots_dark_1', 1552, 1410, 194, 16.5, -0.5, 0],
      ['ground_spots_dark_1', 1627, 1386, 196, 16.5, 0.25, 0],
    ] },
    { filters: {brightness: 60, saturation: -60}, decos: [
      ['ground_spots7', 2024, 1389, 180, 16.6, 0, 0],
    ] },
    { filters: {}, decos: [
      ['shadow', 778, 1401, 132, 42, 0, 0],
      ['shadow', 1041, 1401, 126, 42, 0, 0],
      ['shadow', 1302, 1400, 132, 40, 0, 0],
      ['zutto_shadow_spot_1', 1814, 1472, 1476, 224, 0, 0],
      ['zutto_shadow_spot_1', 2016, 1408, 776, 84, 0, 0],
      ['firebog_linear_gradient_shadow', 4108, 1500, 5692, 500, 0, 1],
      ['firebog_linear_gradient_shadow', -404, 1500, 2760, 500, 0, 0],
    ] },
    { filters: {brightness: 1.9, contrast: 7.3, saturation: 20.4, tintColor: 45746, tintAmount: 32.3}, decos: [
      ['backhill1_blue', 779, 1056, 138, 83, 181, 0, 'pot_0b'],
      ['backhill1_blue', 778.3, 1069.3, 126.7, 94, 180, 0, 'pot_0'],
      ['backhill1_blue', 1036.8, 1053, 142, 78, 176.5, 1, 'pot_1b'],
      ['backhill1_blue', 1036.8, 1070.8, 128.7, 94, 180, 0, 'pot_1'],
      ['backhill1_blue', 1294.9, 1050, 141, 85, 176.5, 0, 'pot_2b'],
      ['backhill1_blue', 1300.9, 1070.8, 128.7, 94, 180, 0, 'pot_2'],
    ] },
    { filters: {brightness: -68.5, contrast: -65, saturation: -69.7}, decos: [
      ['jethimadh_int_frame_wall_left', 584.8, 1427.2, 153.7, 508.8, 0.5, 0],
      ['jethimadh_int_frame_wall_left', 2240, 1438, 153.8, 510, 0, 1],
    ] },
    { filters: {brightness: -53.8, contrast: -47, saturation: -83.2}, decos: [
      ['door_asset_bottletree_interior_side', 2249.2, 1369, 59, 183, 1.05, 0],
    ] },
    { filters: {brightness: 49.3, contrast: 48.1, saturation: -89.3}, decos: [
      ['midground', 1115, 983, 1844, 118, 180, 0],
    ] },
    { filters: {brightness: 2, saturation: -55}, decos: [
      ['ground_spots10', 1452.2, 1090, 102, 19, 5, 1],
      ['ground_spots10', 1302.8, 1080, 102, 19, -5, 0],
      ['ground_spots10', 852.2, 1084, 85, 16, -5, 0],
      ['ground_spots9', 1028.2, 1087.9, 141, 29, 5, 0],
      ['ground_spots9', 1759.1, 1085, 141, 29, -2.5, 1],
      ['ground_spots10', 1186.8, 1084, 85, 16, 5, 0],
      ['ground_spots9', 720.5, 1095, 141, 29, 0, 0],
    ] },
    { filters: {brightness: -40.5, contrast: -34.7, saturation: -84}, decos: [
      ['jethimadh_int_frame_wall_left', 1468, 1429.7, 153.6, 461.1, 0.9, 1, 'pillar_0'],
      ['jethimadh_int_frame_wall_left', 1698.4, 1447.3, 153.4, 482.6, 2.1, 0, 'pillar_1'],
    ] },
    { filters: {brightness: 66.1, contrast: 150, saturation: -96.7}, decos: [
      ['ground_generic_2_spotless', 1544.2, 1291.5, 508.4, 60, -91.6, 0, 'pillar_2'],
      ['ground_generic_2_spotless', 1628, 1207.3, 563.4, 75, 89.6, 1, 'pillar_3'],
    ] },
    { filters: {brightness: -44.7, contrast: -39.3, saturation: -100}, decos: [
      ['background_wallpaper_dirt_01', 1594, 1603, 132, 542, 0, 1, 'pillar_4'],
    ] },
    { filters: {brightness: 3.5, contrast: 9, saturation: -100}, decos: [
      ['front_ground_3', 1752.6, 1613.3, 425.5, 209.6, -0.8, 1],
      ['front_ground_3', 1469, 1618.4, 426.5, 210.1, -1, 0],
    ] },
    { filters: {brightness: -25.4, contrast: -28.5, saturation: -80.9}, decos: [
      ['background_wallpaper_dirt_01', -61.3, 1564.8, 1216.8, 547.8, 0, 1],
    ] },
    { filters: {brightness: -13.5, contrast: -8, saturation: -100}, decos: [
      ['background_wallpaper_dirt_01', 2893, 1560, 1216, 547.5, 0, 1],
    ] },
    { filters: {}, decos: [
      ['ground_cutaway_fish2', 2359, 1204, 95.8, 46.2, 23.5, 0],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['ground_generic_3_spotless', 998.5, 1052, 1400, 150, 0, 0],
      ['ground_generic_3_spotless', 2180, 1056, 1240, 152, 0, 1],
      ['ground_generic_3_spotless', 150, 1056, 900, 150, 0, 1],
    ] },
    { size: [2453, 1500], filters: {brightness: 34.9, contrast: -14.6, saturation: -0.3, tintColor: 4505855, tintAmount: 87.8}, decos: [
      ['background_bottletree_silhouette', 661.9, 799, 95.2, 129.8, 0, 0],
      ['background_bottletree_silhouette', 1393.8, 806.2, 87.5, 118.8, 0, 1],
    ] },
    { size: [2545, 1500], filters: {brightness: -4.6, contrast: -30.7, saturation: -100}, decos: [
      ['bg2_tree1', 550.7, 943.4, 380.8, 499.7, 0, 1],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['grass_solid_5_1', 544.5, 981, 125, 106, 0, 0],
      ['ground_generic_2', 541.5, 1051, 353, 84, 0, 0],
      ['grass_solid', 501, 1002, 62, 53, 0, 0],
      ['grass_solid', 416.1, 984.7, 93.5, 72, 0, 1],
      ['bottletree_burb_wndw_1', 201, 979.5, 669, 373.5, 0, 0],
      ['ground_generic_2', 1745.5, 1052, 353, 84, 0, 1],
      ['ground_generic_3', 1422.5, 1052, 703, 114, 0, 0],
    ] },
    { size: [2453, 1500], filters: {brightness: 24.5, contrast: -17.6, saturation: -14.2, tintColor: 5886207, tintAmount: 100}, decos: [
      ['background_bottletree_silhouette', 1643.7, 817.1, 143.3, 193.5, 0, 0],
    ] },
    { size: [2545, 1500], filters: {brightness: -4.6, contrast: -30.7, saturation: -100}, decos: [
      ['bg2_tree2', 1822.4, 935.8, 400.6, 504.8, 0, 0],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['grass_solid', 2020, 940, 62, 53, 0, 1],
      ['grass_solid', 1949, 944, 62, 53, 0, 1],
      ['ground_generic_3', 1460.5, 1052, 703, 114, 0, 0],
      ['ground_generic_3', 1490.5, 1052, 703, 114, 0, 0],
      ['ground_generic_3', 1512.5, 1052, 703, 114, 0, 0],
      ['stone_moss_group_4', 1489.7, 930.1, 226.4, 100.7, 0, 0],
    ] },
    { filters: {brightness: 20.2, contrast: -10.4, saturation: -22, tintColor: 6475773, tintAmount: 67.5}, decos: [
      ['sprout', 1742, 960.3, 244.9, 254.4, 19.7, 0],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['bottletree_burb_wndw_1', 2214, 930, 631.5, 370, -0.4, 0],
      ['treetop_noflowers_2', 2141.6, 654.1, 912.2, 443.8, 0, 0],
      ['ground_generic_1', 1740, 1025, 250, 111, 0, 1],
      ['ground_generic_3', 1632.5, 1052, 703, 114, 0, 1],
      ['ground_generic_2', 1783.5, 1034, 353, 84, 0, 0],
      ['ground_generic_1', 1806, 1034, 250, 111, 0, 1],
      ['grass_solid', 1892, 974, 62, 53, 0, 1],
      ['ground_generic_1', 1782, 1023, 250, 111, 0, 1],
      ['ground_generic_3', 1546.5, 1052, 703, 114, 0, 0],
      ['grass_solid_5', 2147.5, 976, 125, 106, 0, 0],
      ['grass_solid_5_1', 2147.5, 976, 125, 106, 0, 0],
      ['grass_solid', 2341, 948, 62, 53, 0, 0],
      ['grass_solid_5_1', 55.5, 1010, 125, 106, 0, 0],
      ['ground_generic_1', 1437, 1046, 250, 111, 0, 1],
      ['grass_solid', 669, 950, 62, 53, 0, 0],
    ] },
    { filters: {brightness: 17.2, contrast: -5.3, saturation: -99.5}, decos: [
      ['decor_plants3', 2241.9, 1026.1, 158.3, 119.8, 0, 0],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['chair', 2367, 940, 64, 42, 0, 0],
      ['jar1', 2368.9, 903.5, 40, 49.7, -1.2, 0],
      ['grass_solid', 304.5, 1019, 105, 83, -1, 0],
      ['grass_solid', 2478, 1032, 147, 114.6, -2, 0],
      ['grass_solid', 2605.5, 1032, 112, 87.5, -1.5, 0],
      ['grass_solid', 2279, 1034, 55.3, 43, -1.5, 0],
    ] },
    { filters: {brightness: -19.5, contrast: -30.5, saturation: -100}, decos: [
      ['front_ground_top', 2385.9, 1112.3, 309.8, 135.6, 2, 0],
    ] },
    { filters: {brightness: -10.2, contrast: -21.6, saturation: -100}, decos: [
      ['front_ground_top', 2669.1, 1109.7, 310.4, 137, -3, 0],
    ] },
    { filters: {brightness: 4.5, contrast: -0.3, saturation: -100}, decos: [
      ['front_ground_top', 2097.8, 1121, 347.9, 142.7, -3.1, 0],
      ['front_ground_top', 1847.9, 1123, 253.5, 109, 1.9, 1],
      ['front_ground_top', 1686.3, 1110.6, 253.7, 103.9, 0, 1],
      ['front_ground_top', 1478.2, 1106.2, 251.7, 110.4, 3, 1],
      ['front_ground_top', -83, 1103, 357, 131, -3, 1],
    ] },
    { filters: {brightness: -14.4, contrast: -25.3, saturation: -100}, decos: [
      ['front_ground_top', 431.7, 1103.3, 310.2, 136, 0, 0],
    ] },
    { filters: {brightness: 4.5, contrast: -0.3, saturation: -100}, decos: [
      ['front_ground_top', 219.9, 1102.8, 309.9, 137, 0, 0],
    ] },
    { filters: {brightness: -10.2, contrast: -21.6, saturation: -100}, decos: [
      ['front_ground_top', 722.9, 1104.9, 309.9, 135.2, 0, 0],
    ] },
    { filters: {brightness: 4.5, contrast: -0.3, saturation: -100}, decos: [
      ['front_ground_top', 1297.5, 1100, 310.3, 132, -1.9, 1],
      ['front_ground_top', 1009.5, 1099.2, 310.4, 135.1, -2, 1],
    ] },
    { filters: {brightness: 4.9, contrast: -0.4, saturation: -100}, decos: [
      ['patch', 774, 1000, 128, 65, 0, 0],
      ['patch', 1031, 992, 128, 65, 0, 0],
      ['patch', 1297, 1003, 128, 65, 0, 0],
      ['patch', 1583, 1003, 128, 65, 0, 0],
    ] },
    { filters: {brightness: 4.5, contrast: -0.3, saturation: -100}, decos: [
      ['grass_solid', 1950, 1068, 76, 66, -1.5, 0],
      ['grass_solid', 2007.5, 1067, 92, 78, -1.5, 0],
      ['grass_solid', 2061, 1056, 92, 78, 0, 0],
      ['grass_solid', 2216, 1041, 78, 66, 0, 0],
    ] },
    { filters: {brightness: 4.9, contrast: -0.4, saturation: -100}, decos: [
      ['plants2', 165.3, 1191.7, 38.5, 41.5, 52, 0],
      ['plants2', 146.8, 1224.5, 38.5, 38.5, 27, 0],
      ['plants2', 141, 1267, 38, 42.5, 9, 0],
      ['plants2', 141, 1302, 38, 41, 1.5, 0],
      ['plants2', 244, 1262, 38, 47, 1, 0],
      ['plants2', 244, 1297, 38, 41, 1.5, 0],
      ['plants2', 341, 1296.5, 38, 43.5, 1.5, 0],
      ['plants2', 341, 1252.5, 38, 40.5, -14.5, 0],
      ['plants2', 412.1, 1224.4, 37, 43, -36, 0],
      ['plants2', 430, 1256, 38, 42.5, -29, 0],
      ['plants2', 430.5, 1294.5, 38, 42, 3, 0],
    ] },
    { filters: {brightness: -10, contrast: 20, saturation: -100}, decos: [
      ['grass_transparent_4', 440, 1577, 234, 194, -0.5, 0],
      ['grass_transparent_4', 589, 1567, 161, 136, 0.25, 0],
      ['grass_transparent_4', 1364, 1521, 162, 132, 0, 0],
      ['grass_transparent_4', 1823, 1552, 216, 176, -0.5, 0],
      ['grass_transparent_4', 1946, 1556, 154, 138, 3, 0],
      ['grass_transparent_4', 2287, 1514, 97, 87, 0.25, 0],
      ['grass_transparent_4', 2527, 1559, 211, 191, -2.5, 1],
    ] },
    { front: true, filters: {brightness: 5}, decos: [
      ['sky_square_black', 1300, 815, 2600, 817, 0, 0, 'dark_0'],
      ['top_gradient_et1', 1300, 1754, 2600, 941, 0, 0, 'dark_1'],
    ] },
  ],
});
