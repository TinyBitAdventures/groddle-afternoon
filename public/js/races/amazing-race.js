/**
 * The Amazing Race (config_prod.js LIF10A4HV3P17BU): Glitch's own course, measured from the players' whole-street pictures.
 *
 * What the sources give: every piece's place and size (research/eleven-snaps/Races, five pictures, 2000 x 4000, the street's
 * own px), both start points (x -575 and 591, y 1897), the white arrows that show the way (Tiny Speck's groddle_up_arrows:
 * they light one after another), the quoins (six iMG over the left rock, three mood over the last gap), the posts, and the
 * way the racers of recording EkI4G2qi-Z0 go: up the footholds in the two dark shafts, up the ledges on either side of the
 * cave, a leap from each cliff to the foot of the middle pillar, up its steps and the floating rocks to its top, over to the
 * right cliff, up its footholds, back across the three floating rocks to the left cliff, up to the top and the long leap to
 * the posts. The leaps are Glitch's own, cut for the 335 px a second everybody ran then (config_base.js) at its normal fall.
 *
 * What no source gives, so it is ours: the lines themselves (read off the ledges' lit tops and the players' feet), how far
 * the footholds climb, and the checkpoints. There is nothing here to fall into: a fall only costs the way back up.
 * The rock cone at the foot of the middle pillar (with a cave mouth) is no piece we have: heights_mound_2, the nearest,
 * stands in for it. The dark shafts are heights_ladderbed_1 turned on end and stretched, as the pictures show them.
 */
import { LAYOUT } from './amazing-race-art.js?v=c5996d8b';
import { GLITCH_RUN } from './measured.js?v=f3cf137f';

const PILLAR_STEPS = [[1010, 2494], [1010, 2362, 'jump'], [1040, 2362], [1040, 2250, 'jump'], [1050, 2250], [1055, 2145, 'jump'], [1070, 2145], [1075, 2030, 'jump']];
const FROM_THE_TOP = [
  [1540, 1414, 'jump'], [1600, 1380], [1700, 1350], [1800, 1320], [1900, 1280], [1935, 1271.6], [1935, 834, 'climb'], [1880, 848], [1800, 876], [1735, 907],
  [1470, 907, 'jump'], [1440, 902], [1300, 912], [1230, 929], [1030, 1009, 'jump'], [940, 985], [860, 980], [790, 988],
  [630, 850, 'jump'], [515, 850], [300, 885, 'jump'], [220, 868], [150, 869], [140, 746, 'jump'], [130, 746], [130, 612, 'jump'], [140, 612], [150, 477, 'jump'], [160, 477],
  [160, 352, 'jump'], [860, 354], [960, 336], [1030, 332], [1075, 341], [1424, 372, 'jump'], [1500, 324], [1560, 334], [1630, 385], [1700, 404], [1765, 410],
];

export const COURSE = {
  id: 'amazing_race',
  layout: LAYOUT,
  theme: 'amazing',
  gravity: 1,
  speed: GLITCH_RUN,
  rivalPace: 0.72,
  source: 'Measured from players\' pictures of the street (The Amazing Race no items_zoi.png, _zoi, _cleops, _mackenzie) with recording EkI4G2qi-Z0 (production street LIF10A4HV3P17BU is not archived).',
  lines: {
    ground: [[0, 3900], [2000, 3900]],
    shelfL: [[0, 3480], [366, 3480]],
    shelfM: [[494, 3480], [1542, 3480]],
    shelfR: [[1652, 3480], [2000, 3480]],
    // Up the left: over the middle rock, then back along the cave's wall to the left cliff.
    l1: [[618, 3370], [740, 3352], [868, 3346]],
    l2: [[905, 3268], [1104, 3264]],
    l3: [[697, 3158], [852, 3152]],
    l4: [[900, 3056], [1057, 3052]],
    grottoL: [[236, 3046], [680, 3044]],
    l5: [[0, 2945], [214, 2930]],
    l6: [[22, 2815], [176, 2813]],
    l7: [[68, 2684], [224, 2684]],
    l8: [[20, 2550], [172, 2550]],
    cliffL: [[265, 2532], [574, 2524]],
    // Up the right.
    m1: [[1142, 3356], [1260, 3366], [1398, 3390]],
    r1: [[1836, 3342], [2000, 3334]],
    r2: [[1657, 3224], [1870, 3224]],
    r3: [[1855, 3110], [2000, 3106]],
    grottoR: [[1090, 3002], [1180, 3020], [1300, 3040], [1600, 3040], [1700, 3015], [1778, 3000]],
    r4: [[1850, 2880], [2000, 2876]],
    r5: [[1766, 2742], [1924, 2742]],
    r6: [[1883, 2604], [2000, 2602]],
    cliffR: [[1556, 2492], [1700, 2480], [2000, 2468]],
    // The middle pillar, its steps and the floating rocks beside it.
    foot: [[824, 2490], [900, 2494], [1220, 2494], [1290, 2486]],
    p1: [[985, 2362], [1155, 2362]],
    p2: [[1027, 2250], [1130, 2250]],
    p3: [[1040, 2145], [1143, 2145]],
    p4: [[1055, 2030], [1147, 2030]],
    p5: [[1045, 1800], [1184, 1800]],
    quoinRock: [[386, 2134], [527, 2134]],
    f1L: [[794, 1922], [935, 1922]],
    f1R: [[1302, 1926], [1446, 1926]],
    f2L: [[804, 1662], [946, 1662]],
    f2R: [[1332, 1668], [1474, 1668]],
    top: [[916, 1524], [1000, 1512], [1240, 1512], [1332, 1532]],
    // The right cliff, its brow, the three floating rocks, the left cliff and its steps.
    slope: [[1522, 1424], [1600, 1380], [1700, 1350], [1800, 1320], [1900, 1280], [2000, 1256]],
    brow: [[1720, 914], [1800, 876], [1880, 848], [2000, 818]],
    g1: [[1218, 932], [1300, 912], [1440, 902], [1484, 908]],
    g2: [[776, 990], [860, 980], [940, 985], [1043, 1012]],
    g3: [[500, 850], [643, 850]],
    ledge: [[0, 872], [220, 868], [317, 888]],
    h1: [[20, 746], [160, 746]],
    h2: [[60, 612], [196, 612]],
    h3: [[112, 477], [252, 477]],
    summitL: [[0, 352], [860, 354], [960, 336], [1030, 332], [1088, 345]],
    summitR: [[1414, 380], [1450, 352], [1500, 324], [1560, 334], [1630, 385], [1700, 404], [1765, 410], [2000, 410]],
  },
  walls: [{ x: 430, yTop: 3420, yBot: 3900 }, { x: 1594, yTop: 3410, yBot: 3900 }, { x: 1935, yTop: 834, yBot: 1271 }],
  spawn: { player: [425, 3900], rival: [1591, 3900] },
  route: [
    [425, 3900, 'start'], [430, 3900], [430, 3420, 'climb'], [510, 3480, 'fall'], [560, 3480], [650, 3366, 'jump'], [850, 3347], [925, 3268, 'jump'], [915, 3268], [840, 3152, 'jump'], [845, 3152], [915, 3056, 'jump'], [905, 3056],
    [670, 3044, 'jump'], [250, 3046], [200, 2931, 'jump'], [180, 2932], [165, 2813, 'jump'], [160, 2813], [155, 2684, 'jump'], [150, 2684], [150, 2550, 'jump'], [165, 2550], [285, 2531, 'jump'], [560, 2524], [840, 2491, 'jump'],
    ...PILLAR_STEPS, [1140, 2030], [1320, 1926, 'jump'], [1310, 1926], [1170, 1800, 'jump'], [1175, 1800], [1345, 1668, 'jump'], [1350, 1668], [1320, 1529, 'jump'], [1325, 1530], ...FROM_THE_TOP,
  ],
  rivalRoute: [
    [1591, 3900, 'start'], [1594, 3900], [1594, 3410, 'climb'], [1670, 3480, 'fall'], [1740, 3480], [1800, 3480], [1850, 3341, 'jump'], [1880, 3340], [1860, 3224, 'jump'], [1850, 3224], [1875, 3110, 'jump'], [1862, 3110],
    [1765, 3003, 'jump'], [1770, 3001], [1865, 2880, 'jump'], [1880, 2879], [1880, 2742, 'jump'], [1890, 2742], [1895, 2604, 'jump'], [1890, 2604], [1870, 2473, 'jump'], [1800, 2476], [1700, 2480], [1575, 2491], [1280, 2488, 'jump'], [1220, 2494],
    ...PILLAR_STEPS, [1062, 2030], [925, 1922, 'jump'], [930, 1922], [1060, 1800, 'jump'], [1050, 1800], [935, 1662, 'jump'], [930, 1662], [940, 1521, 'jump'], [1325, 1530], ...FROM_THE_TOP,
  ],
  checkpoints: [[420, 3045], [450, 2527], [1180, 2494], [1120, 1512], [230, 870]],
  rivalCheckpoints: [[1400, 3040], [1800, 2476], [1180, 2494], [1120, 1512], [230, 870]],
  gate: 'rock',
  finish: [1765, 410],
  quoins: [
    ...[[464, 1991], [458, 2046], [425, 2060], [494, 2066], [441, 2098], [486, 2113]].map(([x, y]) => ({ x, y, type: 'xp' })),
    ...[[1153, 262], [1257, 178], [1376, 257]].map(([x, y]) => ({ x, y, type: 'mood' })),
  ],
};
