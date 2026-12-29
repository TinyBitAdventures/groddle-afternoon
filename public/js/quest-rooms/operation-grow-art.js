/**
 * Operation: Grow (template LIFI8QG9A093USI, quests/where_the_blue_grew.js): the bog fields over the root tunnel, lit, with the trunk and the dark shade the code moves.
 *
 * Measured from a players' whole-street picture (reference only) by tools/room-pieces: 172 of Tiny Speck's own CC0 pieces.
 * The layers with a size of their own are the far ones (the sky and its clouds, the far bottletrees and hive, the far trees): the picture drew them
 * stretched to the room, and this undoes it.
 * Written by pack.mjs; the format is in js/measured-room.js.
 */
export const LAYOUT = Object.freeze({
  size: [2600, 1500],
  sky: ['1F5059', 'B8D1FE'],
  layers: [
    { size: [2200, 850], filters: {tintColor: 2052185, tintAmount: 100}, decos: [
      ['mask_white', 1100, 850, 2200, 850, 0, 0, 'sky_0'],
    ] },
    { size: [2200, 850], filters: {tintColor: 12112382, tintAmount: 100}, decos: [
      ['object_floor_fade', 1100, 1097.1, 2200, 1119.7, 0, 0, 'sky_1'],
    ] },
    { size: [2200, 850], filters: {tintColor: 5212838, tintAmount: 100}, decos: [
      ['clouds9', 894, 187.3, 1104.2, 45.1, 0, 0, 'cloud_clouds9'],
      ['clouds3', 1120.7, 104.6, 1161.8, 61.8, 0, 0, 'cloud_clouds3'],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['ground_generic_3', 2099.8, 1434, 915.6, 315.4, -5, 1],
      ['grass_solid_5', 2566.7, 990.2, 124.8, 127.2, -3, 0],
    ] },
    { filters: {brightness: 0.9, contrast: -1.1, tintColor: 4144959, tintAmount: 100}, decos: [
      ['room_background1', 1385, 1440, 2400, 560, 0, 0],
    ] },
    { filters: {brightness: 78.9, contrast: 12.6, saturation: -16.4, tintColor: 1638385, tintAmount: 100}, decos: [
      ['ground_rootpipe1', 779, 1069.5, 122.4, 96.6, 180, 0, 'pot_0'],
      ['ground_rootpipe1', 1041, 1069, 122.4, 96.6, 180, 0, 'pot_1'],
      ['ground_rootpipe1', 1299, 1069.4, 122.4, 96.6, 180, 0, 'pot_2'],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['grass_solid_5', 601.5, 1100, 64.5, 104.6, 4, 0],
    ] },
    { filters: {brightness: -52.4, contrast: -39.5, saturation: -100}, decos: [
      ['treetop_noflowers_1', 663.9, 1352.6, 254.9, 134.1, 12.1, 1],
      ['treetop_noflowers_3', 665, 1365.8, 313.9, 155, 13.7, 0],
      ['treetop_noflowers_3', 2043.7, 1358.7, 368.7, 149.1, 0.4, 0],
      ['treetop_noflowers_3', 1763, 1392, 314.9, 158.4, 14.7, 0],
    ] },
    { filters: {brightness: -15.8, contrast: -10.7, saturation: -100}, decos: [
      ['treetop_noflowers_2', 990.3, 1351, 471.7, 140.8, -4.5, 0],
      ['treetop_noflowers_2', 1226.4, 1362.5, 309.6, 181.9, 9.4, 0],
    ] },
    { filters: {brightness: -25.3, contrast: -26.7, saturation: -83.2}, decos: [
      ['background_wallpaper_test', 1593, 1400, 130, 360, 0, 0, 'pillar_2'],
    ] },
    { filters: {brightness: -67.9, contrast: -65, saturation: -68.6}, decos: [
      ['jethimadh_int_frame_wall_left', 1468, 1429.7, 153.6, 461.1, 0.9, 1, 'pillar_0'],
      ['jethimadh_int_frame_wall_left', 1698.4, 1447.3, 153.4, 482.6, 2.1, 0, 'pillar_1'],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['ground_generic_3', 985.5, 1433, 703, 114, 0, 0],
    ] },
    { filters: {brightness: -17.1, contrast: -20.1, saturation: -82.9}, decos: [
      ['front_ground_set_3', 678.9, 1564.2, 382, 210.3, 0, 0],
    ] },
    { filters: {brightness: -67.9, contrast: -65, saturation: -68.6}, decos: [
      ['jethimadh_int_frame_wall_left', 588.5, 1427.4, 154, 509.5, 0, 0],
      ['jethimadh_int_frame_wall_left', 583.6, 1427.2, 153.5, 508.3, 0.8, 0],
    ] },
    { filters: {brightness: 23.6, contrast: -30.2, tintColor: 2864617, tintAmount: 100}, decos: [
      ['midground', 1401, 958, 2600, 115, 0, 0],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['grass_solid_5', 2029.7, 1079.6, 490.3, 188.9, -8, 0],
    ] },
    { filters: {brightness: 16.8, contrast: -21.5, tintColor: 10407383, tintAmount: 100}, decos: [
      ['midground', 1300, 1018, 2600, 115, 0, 0],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['front_ground_2', 408, 1137, 310, 136, 0, 0],
      ['ground_generic_3', 848.5, 1064, 703, 114, 0, 1],
      ['ground_generic_3', 866.5, 1063, 703, 114, 0, 1],
      ['ground_generic_2', 1019.5, 1043, 353, 84, 0, 1],
      ['front_ground_top', 908, 1088, 310, 135, 0, 0],
      ['front_ground_top', 700, 1080, 310, 135, 0, 0],
      ['front_ground_top', 1300, 1082, 310, 135, 0, 1],
    ] },
    { filters: {brightness: -25.3, contrast: -26.7, saturation: -83.2}, decos: [
      ['background_wallpaper_dirt_01', -61.4, 1564, 1216.1, 546.8, 0, 1],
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
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['ground_generic_3_spotless', 998.5, 1053, 1400, 150, 0, 0],
      ['front_ground_set_3', 221.5, 1179, 309, 191, 0, 0],
      ['wavy_wall', 335, 1210, 308, 191, 0, 1],
    ] },
    { filters: {brightness: 4.9, contrast: -0.4, saturation: -100}, decos: [
      ['patch', 774, 1018, 128, 65, 0, 0],
      ['patch', 1031, 1010, 128, 65, 0, 0],
      ['patch', 1297, 1021, 128, 65, 0, 0],
      ['patch', 1583, 1021, 128, 65, 0, 0],
    ] },
    { size: [2453, 1500], filters: {brightness: 34.9, contrast: -14.6, saturation: -0.3, tintColor: 4505855, tintAmount: 87.8}, decos: [
      ['background_bottletree_silhouette', 661.9, 799, 95.2, 129.8, 0, 0],
      ['background_bottletree_silhouette', 1393.8, 806.2, 87.5, 118.8, 0, 1],
    ] },
    { size: [2545, 1500], filters: {brightness: -4.6, contrast: -30.7, saturation: -100}, decos: [
      ['bg2_tree1', 550.7, 943.4, 380.8, 499.7, 0, 1],
    ] },
    { filters: {brightness: -25.3, contrast: -26.7, saturation: -83.2}, decos: [
      ['background_wallpaper_test', -61.3, 1564.8, 1216.8, 547.8, 0, 1],
      ['front_ground_3', 2228.9, 1579.9, 425.5, 209.7, 3, 0],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['ground_spots_dark_2', 84, 1118, 148, 31, 0, 1],
      ['front_ground_top', 236, 1102, 310, 135, 0, 0],
      ['front_ground_top', 180, 1098, 310, 135, 0, 0],
    ] },
    { filters: {brightness: -25.4, contrast: -45.3, saturation: -97}, decos: [
      ['front_ground_2', 221.1, 1139.6, 310.2, 135.8, 0, 0],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['ground_spots_dark_2', 84, 1101, 148, 31, 0, 1],
      ['ground_spots_dark_1', 257, 1111, 314, 35, 0, 0],
      ['ground_spots_dark_1', 292, 1113, 314, 35, 0, 0],
      ['grass_solid_5_1', 544.5, 981, 125, 106, 0, 0],
      ['front_ground_top', 220, 1102, 310, 135, 0, 0],
      ['ground_generic_2', 541.5, 1051, 353, 84, 0, 0],
      ['grass_solid', 501, 1002, 62, 53, 0, 0],
      ['grass_solid', 416.1, 984.7, 93.5, 72, 0, 1],
      ['bottletree_burb_wndw_1', 201, 979.5, 669, 373.5, 0, 0],
      ['grass_solid', 1942, 1066, 62, 53, 0, 1],
      ['ground_generic_2', 1745.5, 1059, 353, 84, 0, 1],
      ['ground_generic_3', 1422.5, 1074, 703, 114, 0, 0],
    ] },
    { filters: {brightness: -67.9, contrast: -65, saturation: -68.6}, decos: [
      ['jethimadh_int_frame_wall_left', 2240.1, 1435, 153.6, 505, 0, 1],
    ] },
    { filters: {brightness: -15.8, contrast: -10.7, saturation: -100}, decos: [
      ['background_wallpaper_dirt_01', 2896, 1559.1, 1223, 546.4, 0, 1],
    ] },
    { filters: {brightness: 13.9, contrast: 7.4, saturation: -100}, decos: [
      ['grass_solid_5_1', 2313, 1562.7, 156.9, 154.4, -3, 0],
    ] },
    { filters: {brightness: -67.9, contrast: -65, saturation: -68.6}, decos: [
      ['jethimadh_int_frame_wall_left', 2241, 1438.1, 153.8, 509.8, -0.5, 1],
    ] },
    { filters: {brightness: -53.8, contrast: -47, saturation: -83.2}, decos: [
      ['door_asset_bottletree_interior_side', 2248.2, 1359, 58, 162, 2.3, 0],
    ] },
    { filters: {brightness: -15.8, contrast: -10.7, saturation: -100}, decos: [
      ['background_wallpaper_dirt_01', 2893.4, 1560.4, 1218.2, 547.1, 0, 1],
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
      ['ground_generic_3', 1460.5, 1069, 703, 114, 0, 0],
      ['ground_generic_3', 1490.5, 1073, 703, 114, 0, 0],
      ['ground_generic_3', 1512.5, 1075, 703, 114, 0, 0],
      ['stone_moss_group_4', 1489.7, 930.1, 226.4, 100.7, 0, 0],
    ] },
    { filters: {brightness: 20.2, contrast: -10.4, saturation: -22, tintColor: 6475773, tintAmount: 67.5}, decos: [
      ['sprout', 1742, 960.3, 244.9, 254.4, 19.7, 0],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['bottletree_burb_wndw_1', 2214, 930, 631.5, 370, -0.4, 0],
      ['treetop_noflowers_2', 2141.6, 654.1, 912.2, 443.8, 0, 0],
      ['ground_generic_1', 1740, 1025, 250, 111, 0, 1],
      ['front_ground_top', 1317, 1103, 310, 135, 0, 1],
      ['ground_generic_3', 1632.5, 1065, 703, 114, 0, 1],
      ['ground_spots_dark_2', 903, 1362, 148, 31, 0, 0],
      ['ground_spots_dark_1', 738, 1376, 314, 35, 0, 1],
      ['ground_spots_dark_2', 889, 1367, 148, 31, 0, 0],
      ['front_ground_set_3', 942.2, 1568, 383.9, 209.9, 0, 1],
      ['ground_generic_2', 1783.5, 1034, 353, 84, 0, 0],
      ['ground_generic_1', 1806, 1034, 250, 111, 0, 1],
      ['grass_solid', 1892, 974, 62, 53, 0, 1],
      ['ground_generic_1', 1782, 1023, 250, 111, 0, 1],
      ['ground_generic_3', 1546.5, 1077, 703, 114, 0, 0],
    ] },
    { filters: {brightness: -25.3, contrast: -26.7, saturation: -83.2}, decos: [
      ['front_ground_set_3', 2030.2, 1581.6, 423.5, 210.6, 3, 0],
    ] },
    { filters: {brightness: -5.9, contrast: -10.3, saturation: -99.8}, decos: [
      ['ground_generic_1', 1613.8, 1547.7, 613.1, 223.4, 0, 0],
    ] },
    { filters: {brightness: 13.9, contrast: 7.4, saturation: -100}, decos: [
      ['grass_solid_5_1', 1826.6, 1538.5, 179.5, 122.1, -4, 1],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['ground_spots_dark_1', 1572, 1431, 314, 35, 0, 1],
      ['ground_spots_dark_2', 1675, 1447, 148, 31, 0, 1],
      ['ground_spots_dark_1', 1610, 1436, 314, 35, 0, 1],
      ['ground_spots_dark_2', 1657, 1448, 148, 31, 0, 1],
      ['ground_spots_dark_1', 1596, 1438, 314, 35, 0, 1],
      ['ground_spots_dark_2', 1607, 1448, 148, 31, 0, 0],
      ['ground_spots_dark_2', 1581, 1449, 148, 31, 0, 0],
      ['ground_spots_dark_1', 1647, 1433, 314, 35, 0, 0],
      ['ground_spots_dark_2', 1165, 1348, 148, 31, 0, 0],
    ] },
    { filters: {brightness: -25.3, contrast: -26.7, saturation: -83.2}, decos: [
      ['ground_generic_3', 1452.3, 1423.4, 430.8, 81.3, 0, 0],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['ground_spots_dark_1', 1380, 1371, 314, 35, 0, 0],
      ['ground_spots_dark_1', 1424, 1372, 314, 35, 0, 0],
      ['ground_spots_dark_1', 1403, 1372, 314, 35, 0, 0],
      ['ground_spots_dark_1', 1440, 1374, 314, 35, 0, 0],
      ['front_ground_set_3', 1206.9, 1573, 384.2, 209.9, 0, 0],
      ['grass_solid_5', 2147.5, 976, 125, 106, 0, 0],
      ['grass_solid_5_1', 2147.5, 976, 125, 106, 0, 0],
      ['grass_solid', 2341, 948, 62, 53, 0, 0],
      ['grass_solid_5_1', 55.5, 1010, 125, 106, 0, 0],
      ['front_ground_top', 723, 1105, 310, 135, 0, 0],
      ['front_ground_top', 1008.9, 1090.8, 310.1, 134.6, -2, 1],
      ['front_ground_top', 1295, 1102, 310, 135, 0, 1],
      ['front_ground_top', 1675, 1121, 310, 135, 0, 1],
      ['ground_generic_1', 1437, 1046, 250, 111, 0, 1],
      ['grass_solid', 669, 950, 62, 53, 0, 0],
      ['grass_solid', 1947, 1064, 62, 53, 0, 0],
    ] },
    { filters: {brightness: -17.1, contrast: -20.1, saturation: -82.9}, decos: [
      ['front_ground_top', 2388, 1112.1, 309.9, 135.6, 2, 0],
    ] },
    { filters: {brightness: -5.9, contrast: -10.3, saturation: -99.8}, decos: [
      ['front_ground_set_3', 1470, 1618.5, 425.8, 210.7, -1, 0],
      ['front_ground_top', 2669.1, 1109.7, 310.4, 137.1, -3, 0],
    ] },
    { filters: {brightness: 17.2, contrast: -5.3, saturation: -99.5}, decos: [
      ['decor_plants3', 2241.9, 1026.1, 158.3, 119.8, 0, 0],
    ] },
    { filters: {brightness: 3.6, contrast: -1.4, saturation: -84.8}, decos: [
      ['grass_solid', 2213, 1038, 62, 53, 0, 0],
      ['chair', 2367, 940, 64, 42, 0, 0],
      ['jar1', 2368.9, 903.5, 40, 49.7, -1.2, 0],
      ['ground_spots_dark_2', 69, 1492, 148, 31, 0, 1],
      ['ground_spots_dark_2', 86, 1386, 148, 31, 0, 1],
      ['ground_spots_dark_2', 88, 1405, 148, 31, 0, 1],
      ['front_ground_top', 1686.3, 1110.6, 253.7, 103.9, 0, 1],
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
    { filters: {brightness: 13.9, contrast: 7.4, saturation: -100}, decos: [
      ['grass_solid_5', 1362, 1530.4, 184.8, 134.8, -5, 0],
      ['grass_solid_5_1', 2555.4, 1564, 178.7, 149.6, -3, 1],
    ] },
    { front: true, filters: {brightness: 5}, decos: [
      ['sky_square_black', 1300, 815, 2600, 817, 0, 0, 'dark_0'],
      ['top_gradient_et1', 1300, 1754, 2600, 941, 0, 0, 'dark_1'],
    ] },
  ],
});
