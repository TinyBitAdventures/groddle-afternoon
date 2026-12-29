/**
 * Lava Leap (quests/lava_leap.js, config_prod.js LIF107M5ORP1DQ5): Glitch's own course, measured from the players'
 * whole-street pictures.
 *
 * What the sources give: every piece's place and size (research/eleven-snaps/Races, six pictures, 6000 x 1000, the street's
 * own px), both start points (x -2857, y -385 up on the slope; x -2938, y -211 on the ledge under it), the posts, and the
 * racers of recording VxDEwOb5ehg: everybody's 335 px a second (config_base.js) and a floaty fall. They are in the air 1.2 s
 * from the first ledge up onto the tall block and 1.9 s from there down to the next, which is .55 of the normal gravity.
 * There are no quoins in any picture.
 *
 * In the recording one racer slips off the short pillar, touches the lava and jumps straight back out of it unhurt. No
 * script says what it did to anybody. Ours: the lava sends you back to the last checkpoint, as it always has here, and the
 * checkpoints (one after every leap or two) are ours, and the lines, read off the ledges' lit tops and the players' feet.
 *
 * The lava's lumpy top is Tiny Speck's own patch_dirt_1 tinted red, two rows of it the length of the street (found in the
 * pictures at 525 x 61 and 470 x 61). The darker band under it, down to the street's foot, is no piece found: Tiny Speck's
 * plain mask_white stands in, stretched over y 855 to 1000 behind the rows and tinted the band's mean red (8B0200, read off
 * the picture; it does not darken toward the bottom), as Operation Grow does for its sky. Ours.
 *
 * The tall pillar to the short one is the hard leap, and it stays as hard as the client's physics make it: there is no
 * drag in the air, so the arrow held lands for only about three frames; a quick tap of the other arrow over the short
 * pillar stops you dead and drops you on it. The recording has a racer slip there too. Air drag to soften it would be
 * ours, so there is none (the coordinator's call, Austin left such calls to it, 2026-12-29).
 */
import { LAYOUT } from './lava-leap-art.js?v=471d44c7';
import { GLITCH_RUN } from './measured.js?v=f3cf137f';

export const COURSE = {
  id: 'lava_leap',
  layout: LAYOUT,
  theme: 'lava',
  gravity: 0.55,
  speed: GLITCH_RUN,
  rivalPace: 0.72,
  source: 'Measured from players\' pictures of the street (Lava Leap no items_zoi.png, _zoi, _cleops, _mackenzie) with recording VxDEwOb5ehg (production street LIF107M5ORP1DQ5 is not archived).',
  floor: { y: 890, kind: 'lava' },
  lines: {
    slope: [[0, 590], [110, 608], [200, 645], [260, 700], [330, 740], [400, 778], [430, 789]],
    ledge: [[0, 790], [300, 806], [420, 788], [893, 788]],
    block: [[1290, 588], [1576, 588]],
    step: [[1846, 708], [2002, 712]],
    low: [[2002, 772], [2150, 772], [2230, 744], [2336, 752]],
    pillar1: [[2696, 580], [2834, 580]],
    short: [[3156, 738], [3292, 738]],
    pillar2: [[3514, 566], [3654, 566]],
    slab: [[4110, 695], [4200, 700], [4400, 748], [4560, 775], [4806, 787]],
    cap: [[4806, 720], [5040, 718], [5060, 740]],
    rock: [[5318, 577], [5426, 577]],
    cliff: [[5703, 441], [6000, 446]],
  },
  // The step's right side and the last block's left side: rock faces.
  barriers: [{ x: 2002, yTop: 720, yBot: 1000 }, { x: 4806, yTop: 728, yBot: 1000 }],
  spawn: { player: [62, 793], rival: [143, 622] },
  // Each side its own way off the start: the player along the ledge, the rival down the slope above it (ours, both).
  route: [
    [62, 793, 'start'], [300, 806], [420, 788], [880, 788], [1310, 588, 'jump'], [1560, 588], [1870, 709, 'jump'], [1990, 712], [2024, 772, 'fall'], [2150, 772], [2230, 744], [2320, 750],
    [2715, 580, 'jump'], [2820, 580], [3180, 738, 'jump'], [3280, 738], [3535, 566, 'jump'], [3640, 566], [4130, 696, 'jump'], [4200, 700], [4400, 748], [4560, 775], [4780, 786],
    [4830, 720, 'jump'], [5030, 718], [5340, 577, 'jump'], [5415, 577], [5730, 441, 'jump'], [5811, 443],
  ],
  rivalRoute: [
    [143, 622, 'start'], [200, 645], [260, 700], [400, 778], [420, 788], [880, 788], [1310, 588, 'jump'], [1560, 588], [1870, 709, 'jump'], [1990, 712], [2024, 772, 'fall'], [2150, 772], [2230, 744], [2320, 750],
    [2715, 580, 'jump'], [2820, 580], [3180, 738, 'jump'], [3280, 738], [3535, 566, 'jump'], [3640, 566], [4130, 696, 'jump'], [4200, 700], [4400, 748], [4560, 775], [4780, 786],
    [4830, 720, 'jump'], [5030, 718], [5340, 577, 'jump'], [5415, 577], [5730, 441, 'jump'], [5811, 443],
  ],
  checkpoints: [[1433, 588], [2250, 745], [2765, 580], [3584, 566], [4230, 707], [4930, 719]],
  gate: 'rock',
  finish: [5811, 443],
};
