/**
 * Rainbow Run's course: the walking lines, the ladders and the quoins (register row G108).
 *
 * The template (LIF9NRCLF273JBA) is not in the archive. The whole room is: two players' 8000 x 2000 pictures of it
 * (mackenzie's and cleops', the same picture), and rainbow-run-layout.js holds every piece of them, measured by
 * tools/room-pieces and drawn by js/measured-room.js. Room px here are the picture's px.
 *
 * What the sources show of the lines:
 *   - the pictures have no lines and no quoins in them, but two Snaps (PUVQCFAOKES2KGP_56464 and _56551) and two
 *     recordings of the run (uMWECCqGLng and EP Daily's) show 72 of the quoins; SOURCE_COINS has them where they were.
 *     A quoin hung about 28 px over its line, so they give the ground over the hills, the slide, the first stairs, the
 *     clouds, the ribbon and the lying face; the lines run through them.
 *   - five quoins from the pink tree's top down to the ground on its left are a jump's arc, and nine falling off the
 *     ribbon's end are the drop to the lying face: no line there.
 *   - the two stacks of slimy slabs are ladders (both recordings climb the left one).
 *   - the run starts on the slimy column by the big head: numismatic_hustle.js -347, -184 is x 3653, y 1816 here.
 * Ours: everything right of x 5200 (the second planet, its stairs and columns, the right ribbon and the last stairs) and
 * the first planet's floor, where no source shows a quoin or a player. Their lines follow the art as the known ones do,
 * and OUR_COINS puts quoins on them.
 */

import { ladder, plat } from './kit.js?v=b71a4b37';

export const W = 8000;
export const H = 2000;
/** quests/numismatic_hustle.js: the instance's start, on top of the column by the big head. */
export const SPAWN = Object.freeze({ x: 3653, y: 1816 });
/** A quoin's middle over the line under it, read off the Snaps. */
export const COIN_UP = 28;

/** The walking lines, each a run of points from left to right. */
export const LINES = Object.freeze({
  ground: [[0, 1735], [111, 1748], [234, 1800], [313, 1858], [446, 1886], [584, 1887], [681, 1821], [820, 1780], [930, 1764], [1035, 1766],
    [1151, 1787], [1241, 1838], [1400, 1876], [1700, 1890], [1968, 1895], [2400, 1935], [3000, 1950], [3780, 1940], [3918, 1943],
    [4072, 1945], [4300, 1980], [4436, 1985], [4677, 1871], [4795, 1815], [4890, 1843], [4983, 1873], [5065, 1899], [5184, 1943],
    [5300, 1890], [5370, 1835], [5450, 1790], [5560, 1775], [5730, 1742], [5800, 1755], [5900, 1820], [5970, 1875], [6080, 1915], [6240, 1950], [6900, 1948], [7060, 1945],
    [7140, 1922], [7215, 1888], [7340, 1886], [7435, 1903], [7590, 1882], [7640, 1912], [7700, 1945], [7770, 1982], [8000, 1978]],
  slide: [[44, 1668], [111, 1636], [236, 1551], [357, 1425], [467, 1292], [560, 1193], [640, 1150], [710, 1134]],
  slideCloud: [[640, 1146], [710, 1132], [858, 1150]],
  stairsCloud: [[892, 1050], [1000, 1024], [1128, 1050]],
  stairs: [[1000, 1022], [1390, 638]],
  topCloud: [[1390, 638], [1500, 622], [1694, 634]],
  planetCloud: [[1138, 520], [1207, 504], [1317, 498], [1396, 520]],
  planet: [[700, 500], [1090, 500]],
  farCloud: [[284, 724], [401, 704], [544, 724]],
  ribbon: [[1848, 600], [1906, 570], [2000, 556], [2082, 556], [2251, 580], [2378, 550], [2486, 508], [2600, 522]],
  tree: [[1752, 1440], [1843, 1475], [2010, 1476]],
  rock: [[2110, 1672], [2164, 1685], [2302, 1742]],
  column1: [[2367, 1815], [2492, 1815]],
  column2: [[2500, 1790], [2624, 1752]],
  column3: [[2632, 1666], [2768, 1666]],
  face: [[2850, 1735], [2905, 1700], [2975, 1662], [3025, 1664], [3150, 1660], [3311, 1666], [3370, 1672], [3395, 1720], [3470, 1748], [3560, 1790]],
  column4: [[3596, 1816], [3722, 1816]],
  column5: [[4204, 1838], [4332, 1838]],
  column6: [[4482, 1826], [4610, 1786]],
  column7: [[6014, 1650], [6200, 1650]],
  column8: [[6294, 1604], [6466, 1548]],
  column9: [[6582, 1510], [6742, 1510]],
  planet2: [[5846, 1068], [6236, 1098]],
  stairs2: [[6236, 1098], [6562, 1402]],
  planet2Cloud: [[5434, 1112], [5553, 1096], [5672, 1112]],
  ladderCloud: [[6912, 1546], [7030, 1532], [7090, 1540]],
  ribbon2: [[7078, 1534], [7150, 1506], [7240, 1489], [7330, 1497], [7470, 1528], [7600, 1504], [7720, 1452], [7834, 1454]],
  stairs3: [[7532, 1858], [7918, 1478]],
  lastCloud: [[7918, 1478], [8000, 1470]],
});

/** The two stacks of slimy slabs: x, the line at the top, the ground at the foot. */
export const LADDERS = Object.freeze([
  { x: 1968, top: 1476, foot: 1895 },
  { x: 7028, top: 1532, foot: 1946 },
]);

/** The quoins the Snaps and the recordings show, in the room's px. */
export const SOURCE_COINS = Object.freeze([
  [111, 1610], [234, 1772], [236, 1523], [313, 1834], [357, 1397], [401, 676], [446, 1858], [467, 1264], [560, 1165], [584, 1859],
  [681, 1793], [710, 1105], [820, 1752], [1000, 995], [1035, 1738], [1092, 906], [1151, 1759], [1191, 807], [1207, 477], [1241, 1810],
  [1296, 701], [1300, 1703], [1317, 469], [1358, 1605], [1409, 614], [1429, 1496], [1519, 1414], [1541, 563], [1642, 1354], [1758, 1406],
  [1843, 1447], [1906, 530], [1935, 1449], [1967, 1839], [1968, 1546], [1968, 1640], [1968, 1737], [2082, 519], [2164, 1657], [2251, 547],
  [2302, 1714], [2378, 513], [2413, 1775], [2486, 472], [2550, 1745], [2739, 1637], [2931, 526], [2933, 638], [2936, 765], [2938, 885],
  [2941, 1008], [2943, 1130], [2945, 1255], [2948, 1383], [2950, 1523], [3025, 1635], [3311, 1638], [3650, 1795], [3780, 1910], [3918, 1915],
  [4072, 1917], [4372, 1957], [4436, 1957], [4553, 1634], [4555, 1707], [4555, 1783], [4677, 1843], [4795, 1787], [4890, 1815], [4983, 1845],
  [5065, 1871], [5184, 1915],
]);

/** Quoins on the lines no source shows (ours): [line, x], or [x, y] on the right ladder. */
const OUR_COINS = Object.freeze([
  ['planet', 760], ['planet', 860], ['planet', 960], ['planet', 1060],
  ['ground', 5340], ['ground', 5480], ['ground', 5640], ['ground', 5800],
  ['column7', 6107], ['column8', 6380], ['column9', 6662],
  ['stairs2', 6500], ['stairs2', 6410], ['stairs2', 6320],
  ['planet2', 6190], ['planet2', 6090], ['planet2', 5990], ['planet2', 5890], ['planet2Cloud', 5500], ['planet2Cloud', 5600],
  [7028, 1850], [7028, 1740], [7028, 1630], ['ladderCloud', 6970],
  ['ribbon2', 7150], ['ribbon2', 7290], ['ribbon2', 7430], ['ribbon2', 7570], ['ribbon2', 7700], ['ribbon2', 7810],
  ['ground', 7215], ['ground', 7435],
  ['stairs3', 7600], ['stairs3', 7690], ['stairs3', 7780], ['stairs3', 7870], ['lastCloud', 7965],
]);

/** The line's y at x (null when it does not reach there). */
export function lineY(name, x) {
  const pts = LINES[name];
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i - 1];
    const [x2, y2] = pts[i];
    if (x >= x1 && x <= x2) return y1 + ((x - x1) / (x2 - x1)) * (y2 - y1);
  }
  return null;
}

export function rainbowPlatforms() {
  return Object.entries(LINES).flatMap(([name, pts]) => pts.slice(1).map(([x2, y2], i) => {
    const [x1, y1] = pts[i];
    return plat(x1, y1, x2, y2, 'invisible', { id: `rr_${name}${i}` });
  }));
}

export function rainbowLadders() {
  return LADDERS.map((l) => ladder(l.x, l.top - 24, l.foot));
}

export function rainbowCoins() {
  const ours = OUR_COINS.map(([a, b]) => (typeof a === 'string' ? [b, Math.round(lineY(a, b) - COIN_UP)] : [a, b]));
  return [...SOURCE_COINS, ...ours].map(([x, y], i) => ({ id: `c${i}`, x, y }));
}
