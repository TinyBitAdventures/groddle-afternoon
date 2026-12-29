/**
 * Canyon Run (quests/canyon_run.js, street LIF1H6AFJ9P19UJ): Glitch's own course.
 *
 * The street file was never released. Players kept whole-street pictures of it (research/eleven-snaps/Races, reference
 * only), and every piece in them is Tiny Speck's own CC0 art, so the course is measured from them (canyon-run-art.js). The
 * pictures are 8191 x 819; every piece in them is .8191 of its own size, so the street was 10000 x 1000 and stands here at
 * that size. config_prod.js's two start points land on the log and on the moss under it.
 *
 * What the racers of recording Ox_Tdn8tdd0 do in it: walk over the mound at the spire's foot and jump from it to the
 * table rock and the stemmed rock, or run under them; pass before the first mesa and behind its three spires, or over its
 * top; drop to the ledge under the bare tree and jump back up; cross the valley on the floating rocks, or on its floor;
 * climb the canyon wall's footholds; hop the gap in the ledge; leap off the far end. They run and jump as everybody
 * did then, at config_base.js's 335 px a second.
 *
 * Ours, for want of a street file: the walk lines, drawn along each ledge's lit top and checked against the racers' feet,
 * the rock faces that stop you, and the checkpoints.
 */
import { GLITCH_RUN } from './measured.js?v=f3cf137f';
import { LAYOUT } from './canyon-run-art.js?v=f1abc093';

/** Walk lines, left to right. */
const LINES = {
  log: [[170, 568], [222, 584], [400, 640], [525, 690]],
  ground: [[0, 708], [700, 708], [1000, 714], [1860, 716], [1960, 752], [2060, 782], [2200, 790], [2340, 780], [2440, 748], [2530, 716], [2620, 702], [2698, 700]],
  mound: [[826, 690], [870, 660], [908, 655], [940, 676], [968, 702]],
  table: [[1053, 556], [1120, 547], [1250, 547], [1310, 556]],
  stem: [[1633, 553], [1690, 543], [1768, 553]],
  mesa: [[1978, 636], [2004, 600], [2060, 584], [2130, 576], [2220, 578], [2330, 594], [2394, 622]],
  slab: [[2892, 505], [2980, 478], [3100, 440], [3205, 394]],
  treeLedge: [[2698, 906], [3142, 906]],
  outcrop: [[3142, 818], [3190, 804], [3265, 806], [3360, 826]],
  shelf: [[3360, 722], [3420, 714], [3500, 718], [3560, 734], [3900, 746], [4200, 742], [4290, 722], [4396, 716]],
  bigMesa: [[3556, 642], [3600, 606], [3660, 584], [3740, 576], [3860, 576], [3990, 582], [4080, 602], [4180, 630], [4212, 652], [4232, 690]],
  floatA: [[4495, 597], [4560, 584], [4632, 595]],
  floatB: [[4828, 528], [4900, 516], [4970, 528]],
  floatC: [[4972, 406], [5040, 394], [5112, 406]],
  floatD: [[5222, 632], [5290, 620], [5362, 632]],
  valley: [[4396, 950], [5570, 950]],
  stepA: [[5570, 886], [5640, 886]],
  stepB: [[5640, 830], [5724, 830]],
  wallLedge: [[5724, 758], [5850, 768], [5950, 782], [6100, 788], [6250, 784], [6376, 780]],
  upper: [[6242, 519], [6500, 522], [7024, 530]],
  notch: [[7024, 591], [7270, 589]],
  upperEast: [[7270, 508], [7400, 500], [7680, 498], [7750, 520], [7850, 550], [8000, 560], [8150, 548], [8250, 524], [8380, 508]],
  mossLedge: [[8380, 882], [8836, 882]],
  last: [[8836, 796], [8900, 787], [8990, 806], [9100, 814], [9500, 814], [9700, 826], [10000, 826]],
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

/** The footholds in the canyon wall (heights_ladder_1 and _2 on heights_ladderbed_1). */
const FOOTHOLDS = { x: 6183, yTop: 488, yBot: 786 };

export const COURSE = Object.freeze({
  id: 'canyon_run',
  layout: LAYOUT,
  theme: 'canyon',
  speed: GLITCH_RUN,
  rivalPace: 0.74,
  source: 'Measured from players\' whole-street pictures of LIF1H6AFJ9P19UJ (eleven-snaps/Races, Canyon Run) and recording Ox_Tdn8tdd0.',
  lines: LINES,
  walls: [FOOTHOLDS],
  // Rock faces: they stop you from the open side only.
  barriers: [
    { x: 2698, yTop: 712, yBot: 1000 },
    { x: 3142, yTop: 826, yBot: 1000 },
    { x: 3360, yTop: 730, yBot: 1000 },
    { x: 4396, yTop: 726, yBot: 1000 },
    { x: 5570, yTop: 894, yBot: 1000 },
    { x: 5640, yTop: 838, yBot: 1000 },
    { x: 5724, yTop: 768, yBot: 1000 },
    { x: 6376, yTop: 640, yBot: 1000 },
    { x: 7024, yTop: 538, yBot: 700 },
    { x: 7270, yTop: 516, yBot: 700 },
    { x: 8380, yTop: 518, yBot: 1000 },
    { x: 8836, yTop: 804, yBot: 1000 },
  ],
  spawn: { player: spot('ground', 328), rival: spot('log', 222) },
  // Up on the log, over the mound and the table rock, over both mesas, across the floating rocks, up the wall and out.
  route: [
    on('log', 222, 'start'), ...walk('log', 222, 510), on('ground', 560, 'fall'), ...walk('ground', 560, 810),
    on('mound', 868, 'jump'), ...walk('mound', 868, 925),
    on('table', 1075, 'jump'), ...walk('table', 1075, 1300),
    on('ground', 1400, 'fall'), ...walk('ground', 1400, 1880),
    on('mesa', 2004, 'jump'), ...walk('mesa', 2004, 2380),
    on('ground', 2445, 'fall'), ...walk('ground', 2445, 2690),
    on('treeLedge', 2800, 'fall'), ...walk('treeLedge', 2800, 3080),
    on('outcrop', 3190, 'jump'), ...walk('outcrop', 3190, 3270),
    on('shelf', 3400, 'jump'), ...walk('shelf', 3400, 3490),
    on('bigMesa', 3600, 'jump'), ...walk('bigMesa', 3600, 4180),
    on('shelf', 4270, 'fall'), ...walk('shelf', 4270, 4388),
    on('floatA', 4504, 'jump'), ...walk('floatA', 4504, 4624),
    on('floatB', 4850, 'jump'), ...walk('floatB', 4850, 4962),
    on('floatD', 5236, 'jump'), ...walk('floatD', 5236, 5354),
    on('stepB', 5660, 'jump'), ...walk('stepB', 5660, 5690),
    on('wallLedge', 5770, 'jump'), ...walk('wallLedge', 5770, FOOTHOLDS.x),
    [FOOTHOLDS.x, FOOTHOLDS.yTop, 'climb'],
    on('upper', 6262, 'jump'), ...walk('upper', 6262, 7012),
    on('notch', 7070, 'fall'), ...walk('notch', 7070, 7190),
    on('upperEast', 7300, 'jump'), ...walk('upperEast', 7300, 8366),
    on('mossLedge', 8600, 'jump'), ...walk('mossLedge', 8600, 8760),
    on('last', 8880, 'jump'), ...walk('last', 8880, 9709),
  ],
  checkpoints: [spot('ground', 2560), spot('shelf', 4320), spot('upper', 6320), spot('upperEast', 8300)],
  gate: 'rock',
  finish: spot('last', 9709),
});
