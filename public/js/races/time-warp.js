/**
 * Time Warp (quests/time_warp.js, street LHV1BDAMK142HAO): Glitch's own course.
 *
 * The street file was never released. Players kept whole-street pictures of it (research/eleven-snaps/Races, reference
 * only), and every piece in them is Tiny Speck's own CC0 art, so the course is measured from them (time-warp-art.js). The
 * pictures are 8191 x 819; every piece in them is .8191 of its own size, so the street was 10000 x 1000 and stands here at
 * that size. config_prod.js's two start points land on the giant foot and on the grass under it.
 *
 * What the racers of recording feBQ5kjPzfk do in it: down the foot, over the giant face, up two pink islands, along the
 * checkered ribbon, over the giant head to the peace hand, up the pink stairs, down the slide and off it to the stone
 * slab, up the long slime ladder and over to the tall column, up the second stairs, down the islands, over the heap of
 * rocks and the last two hills to the posts. One of them misses the stairs and finds the way back up from the grass: the
 * hill reaches the slide, the broken columns the first ladder, and the grass runs under everything to the end. They run
 * and jump as everybody did then, at config_base.js's 335 px a second.
 *
 * Ours, for want of a street file: the walk lines, drawn along the top of each piece and checked against the racers' feet,
 * and the checkpoints.
 */
import { GLITCH_RUN } from './measured.js?v=f3cf137f';
import { LAYOUT } from './time-warp-art.js?v=53cc33e5';

/** Walk lines, left to right. */
const LINES = {
  ground: [[0, 903], [255, 905], [700, 903], [1900, 898], [2060, 888], [2200, 888], [2360, 898], [2900, 903], [4300, 903], [4520, 893], [4600, 868], [4650, 834], [4700, 794], [4760, 768], [4800, 761], [4860, 768], [4920, 796], [4960, 826], [5000, 843], [5060, 834], [5130, 826], [5190, 846], [5240, 876], [5300, 900],
    [5950, 903], [6050, 872], [6100, 828], [6160, 792], [6220, 762], [6275, 755], [6370, 764], [6440, 752], [6500, 729], [6565, 721], [6640, 732], [6700, 767], [6760, 812], [6820, 866], [6870, 898], [6920, 906], [7900, 902], [7980, 892],
    [8060, 856], [8120, 820], [8180, 782], [8240, 732], [8300, 690], [8370, 658], [8440, 641], [8500, 641], [8560, 652], [8620, 682], [8670, 717], [8720, 760], [8760, 797], [8800, 828], [8850, 856], [8910, 872], [9000, 878], [9100, 872], [9160, 862],
    [9210, 838], [9250, 803], [9300, 758], [9350, 713], [9400, 674], [9450, 645], [9500, 630], [9540, 627], [9605, 635], [9650, 644], [9700, 666], [9750, 700], [9800, 737], [9850, 756], [9900, 760], [10000, 788]],
  foot: [[180, 700], [255, 757], [340, 790], [400, 812], [455, 845]],
  face: [[1195, 806], [1232, 760], [1290, 712], [1350, 690], [1395, 702], [1440, 690], [1530, 707], [1600, 696], [1672, 692], [1702, 738], [1740, 748], [1785, 787], [1840, 790], [1866, 818]],
  isleA: [[1762, 580], [1800, 558], [1850, 524], [1900, 496], [1950, 472], [2000, 446], [2044, 436]],
  ribbon: [[2216, 366], [2260, 362], [2320, 360], [2400, 358], [2450, 356], [2530, 350], [2600, 358], [2680, 390], [2750, 411], [2800, 414], [2870, 406], [2950, 386], [3000, 376], [3050, 362], [3100, 358], [3180, 358], [3225, 364], [3260, 372]],
  columnA: [[2084, 757], [2192, 731]],
  columnB: [[2415, 745], [2537, 745]],
  columnC: [[2752, 706], [2897, 707]],
  columnD: [[3068, 628], [3226, 628]],
  head: [[3545, 520], [3580, 480], [3620, 468], [3700, 462], [3760, 470], [3810, 492], [3850, 516], [3885, 552], [3915, 606]],
  hand: [[4094, 482], [4118, 470], [4150, 478], [4208, 486], [4240, 480], [4262, 492]],
  slide: [[4436, 405], [4468, 396], [4552, 334], [4600, 330], [4650, 332], [4700, 322], [4750, 330], [4775, 338], [4830, 345], [4870, 366], [4910, 402], [4950, 452], [5000, 524], [5050, 588], [5100, 634], [5150, 664], [5200, 684], [5270, 697], [5342, 700]],
  slab: [[5236, 460], [5566, 460]],
  column: [[5908, 277], [6051, 277]],
  stairs: [[6312, 274], [6345, 266], [6428, 200], [6470, 196], [6530, 198], [6590, 208], [6640, 226], [6674, 240]],
  isleB: [[6746, 345], [6790, 368], [6830, 408], [6870, 444], [6920, 491]],
  isleC: [[6904, 682], [6950, 658], [7000, 640], [7060, 616], [7120, 602], [7180, 592], [7238, 584]],
  isleD: [[7405, 558], [7460, 552], [7530, 550], [7590, 552], [7641, 560]],
  isleE: [[7814, 488], [7870, 464], [7930, 444], [8000, 438], [8060, 425], [8142, 398]],
  rubble: [[7950, 436], [7985, 398], [8025, 370], [8070, 368], [8118, 398]],
};

/** A stop on a line: its y is the line's at x. */
function on(name, x, mode = 'walk') {
  const pts = LINES[name];
  const i = Math.max(1, pts.findIndex((p) => p[0] >= x));
  const [[x1, y1], [x2, y2]] = [pts[i - 1], pts[i]];
  return [x, y1 + ((x - x1) / (x2 - x1)) * (y2 - y1), mode];
}
/** The stops of a walk along a line from one x to another: its corners, so a scripted racer keeps to the ground. */
const walk = (name, from, to) => [...LINES[name].filter(([x]) => (from < to ? x > from && x < to : x < from && x > to)).map(([x]) => on(name, x)), on(name, to)];
const spot = (name, x) => on(name, x).slice(0, 2);

/** The two slime ladders (arbito_ladder_tile_center_01 to _03_stone): off the broken column, and the long one. */
const SLIME_A = { x: 3108, yTop: 356, yBot: 628 };
const SLIME_B = { x: 5835, yTop: 188, yBot: 903 };

export const COURSE = Object.freeze({
  id: 'time_warp',
  layout: LAYOUT,
  theme: 'warp',
  speed: GLITCH_RUN,
  rivalPace: 0.74,
  source: 'Measured from players\' whole-street pictures of LHV1BDAMK142HAO (eleven-snaps/Races, Time Warp) and recording feBQ5kjPzfk.',
  lines: LINES,
  walls: [SLIME_A, SLIME_B],
  spawn: { player: spot('ground', 255), rival: spot('foot', 255) },
  route: [
    on('foot', 255, 'start'), ...walk('foot', 255, 440), on('ground', 500, 'fall'), ...walk('ground', 500, 1050),
    on('face', 1205, 'jump'), ...walk('face', 1205, 1660),
    on('isleA', 1773, 'jump'), ...walk('isleA', 1773, 2034),
    on('ribbon', 2235, 'jump'), ...walk('ribbon', 2235, 3250),
    on('head', 3560, 'jump'), ...walk('head', 3560, 3860),
    on('hand', 4108, 'jump'), ...walk('hand', 4108, 4250),
    on('slide', 4452, 'jump'), ...walk('slide', 4452, 5000),
    on('slab', 5246, 'jump'), ...walk('slab', 5246, 5556),
    on('ground', 5720, 'fall'), ...walk('ground', 5720, SLIME_B.x),
    [SLIME_B.x, SLIME_B.yTop, 'climb'],
    on('column', 5930, 'jump'), ...walk('column', 5930, 6042),
    on('stairs', 6322, 'jump'), ...walk('stairs', 6322, 6664),
    on('isleB', 6770, 'fall'), ...walk('isleB', 6770, 6910),
    on('isleC', 6990, 'fall'), ...walk('isleC', 6990, 7228),
    on('isleD', 7420, 'jump'), ...walk('isleD', 7420, 7632),
    on('isleE', 7835, 'jump'), ...walk('isleE', 7835, 7945), on('rubble', 7955), ...walk('rubble', 7955, 8112),
    on('ground', 8440, 'jump'), ...walk('ground', 8440, 9607),
  ],
  checkpoints: [spot('ribbon', 3080), spot('slab', 5400), spot('column', 5980), spot('isleE', 7900)],
  gate: 'arbito',
  finish: spot('ground', 9607),
});
