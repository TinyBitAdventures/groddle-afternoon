/**
 * Star Sprint (config_prod.js LHV1BF1QK142P0V): Glitch's own course, measured from the players' whole-street pictures.
 *
 * What the sources give: every piece's place and size (research/eleven-snaps/Races, five pictures, 2000 x 4000 street px),
 * both start points on the hill (x 60 and -100), where feet stand (two racers in the cleops pictures), the posts, the
 * slimy ladders, the faint arrows that split the two ways, the three imagination quoins behind the planet, and the way up
 * on the right and round the planet (recordings w3kWmsESi8A and mHC0T0xlVi0). Up the slide is a way: an arrow points at it.
 * What no source gives, so it is ours: the lines' ends, the line over the rock piles, the checkpoints, and the stand ins' ways
 * (one up each side, as the recordings' racers went).
 * Nothing here hurts: a fall lands lower on the course or on the grass, and both ladders start there.
 */
import { LAYOUT } from './star-sprint-art.js?v=87259f49';
import { GLITCH_RUN } from './measured.js?v=f3cf137f';

export const COURSE = {
  id: 'star_sprint',
  layout: LAYOUT,
  theme: 'star',
  gravity: 0.85,
  speed: GLITCH_RUN,
  rivalPace: 0.74,
  source: 'Measured from players\' pictures of the street (Star Sprint_zoi.png, _cleops.png, _mackenzie.png) with recordings w3kWmsESi8A and mHC0T0xlVi0 (production street LHV1BF1QK142P0V is not archived).',
  lines: {
    grass: [[0, 3850], [640, 3850], [690, 3803], [740, 3755], [800, 3711], [860, 3674], [920, 3655], [985, 3648], [1060, 3654], [1120, 3673], [1180, 3713], [1240, 3768], [1290, 3813], [1345, 3850], [2000, 3850]],
    // Left.
    lean_l: [[530, 3607], [672, 3650]],
    tall_l: [[256, 3489], [406, 3497]],
    column_l: [[0, 3357], [118, 3357]],
    slab_l: [[214, 3234], [425, 3234]],
    stairs_l: [[425, 3234], [558, 3106]],
    isle_l: [[558, 3106], [610, 3097], [700, 3095], [757, 3101]],
    ribbon: [[757, 3101], [830, 3091], [890, 3099], [950, 3128], [1010, 3149], [1070, 3153], [1135, 3146], [1240, 3118]],
    isle_low: [[776, 2795], [830, 2782], [940, 2782], [1008, 2795]],
    isle_slide: [[772, 2412], [850, 2402], [960, 2402], [1074, 2420]],
    slide: [[510, 1975], [580, 2050], [640, 2130], [700, 2200], [760, 2250], [830, 2282], [895, 2300]],
    planet: [[345, 1955], [510, 1975], [630, 1925]],
    behind_planet: [[0, 2120], [140, 2120]],
    isle_planet: [[706, 1850], [790, 1818], [865, 1783], [948, 1771]],
    rocks_l: [[590, 1371], [625, 1337], [665, 1306], [740, 1306], [780, 1336], [825, 1371]],
    isle_l2: [[285, 1187], [350, 1190], [420, 1208], [478, 1231]],
    stairs_l2: [[165, 1010], [338, 1189]],
    isle_l3: [[75, 1020], [140, 1005], [190, 972]],
    stairs_l3: [[190, 972], [353, 802]],
    isle_l4: [[353, 802], [400, 786], [504, 782], [600, 798]],
    // Right.
    lean_r: [[1310, 3626], [1440, 3598]],
    tall_r: [[1590, 3493], [1744, 3500]],
    column_r: [[1876, 3378], [2000, 3378]],
    slab_r: [[1590, 3255], [1787, 3255]],
    stairs_r: [[1449, 3122], [1590, 3255]],
    isle_r: [[1240, 3118], [1300, 3106], [1400, 3106], [1449, 3122]],
    slab_small: [[1222, 2985], [1414, 2979]],
    stairs_r2: [[1403, 2864], [1681, 2638]],
    isle_r2: [[1681, 2638], [1760, 2636], [1950, 2636], [2000, 2648]],
    isle_mid: [[1262, 2455], [1340, 2473], [1400, 2495], [1460, 2520], [1528, 2552]],
    slab_ladder: [[1472, 2348], [1904, 2348]],
    isle_r3: [[1400, 1668], [1480, 1670], [1641, 1676], [1738, 1697]],
    rocks_r: [[1480, 1371], [1550, 1325], [1600, 1297], [1680, 1293], [1715, 1320], [1756, 1371]],
    isle_r4: [[1825, 1202], [1890, 1178], [1955, 1135], [2000, 1122]],
    stairs_r3: [[1512, 778], [1819, 1080]],
    isle_r5: [[1345, 785], [1400, 768], [1512, 778]],
    isle_r6: [[1600, 688], [1690, 652], [1745, 620], [1815, 605]],
    isle_r7: [[1475, 470], [1540, 486], [1600, 505], [1634, 526]],
    // Both.
    isle_mid2: [[1068, 1665], [1120, 1657], [1200, 1640], [1228, 1638]],
    slab_rocks: [[590, 1371], [1756, 1371]],
    finish: [[615, 454], [1322, 454]],
  },
  walls: [
    { x: 47, yTop: 3357, yBot: 3850 },
    { x: 1948, yTop: 3378, yBot: 3850 },
    { x: 817, yTop: 2785, yBot: 3093 },
    { x: 956, yTop: 2402, yBot: 2785 },
    { x: 1641, yTop: 1676, yBot: 2348 },
    { x: 1120, yTop: 1371, yBot: 1657 },
    { x: 504, yTop: 372, yBot: 782 },
  ],
  spawn: { player: [1060, 3654], rival: [900, 3661] },
  route: [
    [1060, 3654, 'start'], [1180, 3713], [1320, 3624, 'jump'], [1435, 3599], [1600, 3493, 'jump'], [1738, 3500], [1885, 3378, 'jump'], [1880, 3378],
    [1775, 3255, 'jump'], [1590, 3255], [1449, 3122], [1390, 3106], [1400, 2979, 'jump'], [1310, 2982], [1410, 2858, 'jump'], [1681, 2638], [1700, 2638],
    [1524, 2550, 'jump'], [1335, 2472], [1482, 2348, 'jump'], [1641, 2348], [1641, 1670, 'climb'], [1404, 1668], [1190, 1642, 'jump'], [1120, 1657],
    [1120, 1365, 'climb'], [1480, 1371], [1550, 1325], [1600, 1297], [1690, 1301], [1840, 1196, 'jump'], [1955, 1135], [1812, 1073, 'jump'], [1512, 778], [1490, 776],
    [1610, 684, 'jump'], [1700, 646], [1628, 522, 'jump'], [1480, 471], [1310, 454, 'jump'], [970, 454],
  ],
  rivalRoute: [
    [900, 3661, 'start'], [800, 3711], [660, 3646, 'jump'], [535, 3609], [395, 3496, 'jump'], [262, 3489], [110, 3357, 'jump'], [100, 3357],
    [230, 3234, 'jump'], [425, 3234], [558, 3106], [757, 3101], [817, 3093], [817, 2779, 'climb'], [956, 2784], [956, 2396, 'climb'], [800, 2408],
    [850, 2288, 'jump'], [760, 2250], [640, 2130], [510, 1975], [625, 1927], [735, 1839, 'jump'], [940, 1772], [1080, 1663, 'jump'], [1120, 1657],
    [1120, 1365, 'climb'], [825, 1371], [780, 1336], [740, 1306], [670, 1306], [470, 1228, 'jump'], [338, 1189], [165, 1010], [150, 998], [190, 972], [353, 802], [504, 782],
    [504, 374, 'climb'], [660, 454, 'fall'], [970, 454],
  ],
  checkpoints: [[1700, 3255], [1800, 2636], [1500, 1670], [1600, 1297], [1450, 772]],
  rivalCheckpoints: [[320, 3234], [900, 2782], [860, 1785], [700, 1306], [420, 785]],
  finish: [970, 454],
  quoins: [
    { x: 48, y: 2066, type: 'xp', shared: true, at: 0 },
    { x: 30, y: 2092, type: 'xp', shared: true, at: 0 },
    { x: 65, y: 2092, type: 'xp', shared: true, at: 0 },
  ],
};
