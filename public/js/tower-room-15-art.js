/**
 * Room 15, Jethimadh Tower Base (LIF1G7Q75312T8B): Tiny Speck's own pieces, where players' pictures of the room have them
 * (I826; the way tools/room-pieces/readme.md does the quest rooms and races). Every piece is firebog.swf's, CC0.
 *
 * Measured from two pictures players took (reference only, never shipped): one of the whole room, one closer of its left
 * three quarters. The room is 2000 x 1000 at its real size: the door comes out at the size it was drawn (148 x 176), and the
 * archived arrival (-790, -423) lands on the deck. Here 0, 0 is the room's top left corner, world -1000, -1000.
 *
 * A row is [piece, x centre, foot, w, h, degrees, mirrored]; back to front. `filters` are each layer's colours (js/street-render.js
 * glitchLayerMatrix), fitted with the pieces. The four bunches of red pods are firebean_1 and _2 hung upside down, the yellow
 * roots treetop_noflowers_* upside down.
 */
export const ROOM_15_ART = Object.freeze({
  size: [2000, 1000],
  back: { filters: { brightness: -47, contrast: -1.4, saturation: -52.6 }, decos: [
    ['legs_moss_4', 356.6, 1069.4, 726.8, 1035.1, -5],
    ['legs_moss_4', 1088.2, 944.2, 534.6, 761.6, -9.9, 1],
    ['legs_moss_noBase', 866, 707.1, 308, 590.6, -51, 1],
    ['legs_moss_1', 918.5, 676.3, 456.2, 613.3, -49.9, 1],
  ] },
  room: { filters: { brightness: -11.7, contrast: -1.7, saturation: -7.8 }, decos: [
    ['legs_moss_noBase', 449.5, -212.9, 790.8, 1471.4, 110, 1],
    ['legs_moss_3', 56.2, 885, 247.9, 357.3, 15.8],
    ['legs_moss_noBase', 120.3, 714, 172.5, 319.2, 70.1, 1],
    ['treetop_noflowers_3', 1828.4, 565.6, 152.1, 268.5, 180],
    ['treetop_noflowers_2', 1963, 598.6, 145.2, 208.9, 180.1],
    ['treetop_noflowers_3', 1587.7, 531.5, 94.1, 155.4, 180.1],
    ['treetop_noflowers_2', 1670.6, 545.2, 110, 199.3, 190.1, 1],
    ['bottletree_body2', 1917.8, 580.6, 559.2, 657.6, 0],
    ['legs_moss_3', 2152.1, 591.6, 402.6, 876.5, -75, 1],
    ['jethimadh_int_pillar_1', 1198, 1057.7, 153.9, 551.4, -54.9, 1],
    ['jethimadh_int_pillar_1', 1365.3, 1207.4, 170.7, 626.1, -9.8, 1],
    ['jethimadh_int_pillar_1', 699.1, 1134.6, 169.4, 640, 14.7, 1],
    ['hanging_braches2', 884.8, 783.9, 163.8, 259.4, 2],
    ['hanging_braches2', 774.6, 716.9, 104.8, 194.6, 4.9, 1],
    ['bridge', 838.1, 603.2, 247, 139.9, 18],
    ['hanging_braches2', 1231.9, 817, 132.2, 195.4, 5, 1],
    ['hanging_braches2', 1339, 760.5, 122.7, 135.9, -5.3],
    ['bridge', 1299, 684, 205.7, 136.4, -18, 1],
    ['firebean_2', 589, 118.6, 93.7, 169.9, 185],
    ['firebean_2', 985.4, 144.7, 93.9, 168.3, 195.2],
    ['firebean_1', 1141.9, 162.1, 74.8, 115.2, 189.6],
    ['firebean_2', 1166.6, 162.5, 65.4, 117.3, 149.8, 1],
    ['lantern', 838.5, 370.6, 61.5, 126.8, 0, 1],
    ['lantern', 1171.6, 416.4, 62.4, 125.9, 0],
    ['firebog_ladder_tile_cap_1_vine', 739, 175.3, 24.4, 102.1, 124.4],
    ['firebog_ladder_tile_cap_1_vine', 810.9, 226.9, 22.6, 87.5, 111.4],
    ['firebog_ladder_tile_cap_1_vine', 870.7, 253, 24.9, 99.5, 102.6],
    ['firebog_ladder_tile_cap_1_vine', 945.7, 268.4, 26.2, 110.2, 98.5],
    ['firebog_ladder_tile_cap_1_vine', 1054.6, 283.1, 25.7, 73.2, 95],
    ['firebog_ladder_tile_center_01_vine', 1128, 289.5, 28.6, 83, 90],
    ['firebog_ladder_tile_cap_1_vine', 1210.2, 284, 26, 73.3, 75.2],
    ['firebog_ladder_tile_center_01_vine', 1286.4, 265.1, 28.4, 82.9, 55.1],
    ['firebog_ladder_tile_cap_1_vine', 1327.1, 225.9, 26, 109, 42.9],
    ['treetop_noflowers_3', 379.9, 555.1, 107.2, 158.1, 180],
    ['treetop_noflowers_3', 470.8, 518.3, 117, 129.6, 180],
    ['treetop_noflowers_2', 210, 595.9, 145.3, 210.3, 180],
    ['treetop_noflowers_3', 76.1, 541.3, 165.1, 308.4, 180.1],
    ['walkway_2', 211.7, 626.3, 587, 135.9, 0],
    ['underground_bogwillow_3', 26.9, 517.8, 72.3, 122.4, 0, 1],
    ['underground_bogwillow_3', 84.2, 531.2, 60.9, 103.9, 0],
    ['underground_bogwillow_1', 132.9, 543, 45.2, 79, 0],
    ['underground_bogwillow_3', 195.7, 541.7, 87.6, 150.1, 0],
    ['underground_bogwillow_3', 246.5, 535.9, 35.4, 59.7, 0, 1],
    ['underground_bogwillow_1', 282.2, 533.9, 34.6, 59.8, 0, 1],
    ['underground_bogwillow_1', 316.4, 531.9, 48.3, 83.7, 0],
    ['underground_bogwillow_3', 361.4, 521.2, 61, 103.9, 0],
    ['vine_rope', 1768.5, -82.5, 38, 456.8, 179.7],
    ['vine_rope', 1619.1, -72.1, 35.2, 457.2, 177.1, 1],
    ['firebog_sign_blank_plank', 1704.7, 431.1, 177, 65.3, 4],
    ['platform_bottletree_flat', 1624.5, 554.7, 177.2, 70.2, 0],
    ['platform_bottletree_flat', 1738.5, 534.7, 177.1, 70.3, 0],
    ['jethimadh_int_steps_1', 2263.1, 539.4, 1052.6, 146.9, 0, 1],
    ['firebog_light_pool', 824.8, 534.1, 329.4, 268.5, 0],
    ['firebog_light_pool', 1172.8, 593.4, 328.5, 272.9, 0],
  ] },
  /** The door in the trunk: [piece, x centre, foot, w, h]. */
  door: ['door_asset_bottletree_interior', 1909, 446, 148, 176],
  /**
   * The room goes dark at its top and its bottom: the same shadow piece on its side, in front of everything (600 px longer at
   * each end than the room: a wide screen shows a little past its ends).
   */
  dark: { top: ['firebog_linear_gradient_shadow', -600, 160, 331, 3200, 90], bottom: ['firebog_linear_gradient_shadow', 2600, 848, 331, 3200, -90] },
  /**
   * Where feet go: along the lit top of each piece. No street file of the room survives, so these lines are read off the art;
   * the first picture's player stands on the first bridge at 880, 562, on its line.
   */
  walk: {
    deck: [[20, 547], [100, 564], [160, 573], [210, 577], [260, 574], [300, 566], [350, 556], [400, 544], [450, 529], [500, 517]],
    b1: [[738, 527], [750, 528], [768, 537], [789, 549], [810, 556], [828, 560], [854, 562], [902, 562], [927, 556], [951, 549], [980, 542]],
    b2: [[1177, 617], [1200, 627], [1225, 638], [1260, 643], [1300, 643], [1324, 641], [1338, 634], [1351, 624], [1378, 607]],
    panels: [[1554, 516], [1625, 514], [1675, 508], [1715, 497], [1770, 489], [1800, 478], [1830, 466]],
    slab: [[1830, 466], [1980, 464]],
  },
  /** The favor quoin near the roof: the first picture shows it at 1417, 175. */
  quoin: [1417, 175],
});
