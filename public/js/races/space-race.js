/**
 * Space Race (config_prod.js LHV1BCTKK142N8F): Glitch's own course, measured from the players' whole-street pictures.
 *
 * What the sources give: every piece's place and size (research/eleven-snaps/Races, five pictures, 8000 x 1000 street px),
 * both start points (x -3940, 145 px apart in height), where feet stand (two racers in the cleops pictures), the posts, the
 * order of the race and its slow, floaty leaps (recording 6ruMDWrHNa0). The five cyan slabs are platform_3_ani and _ani2
 * from arbito1.swf: they come and go with their own animation, the two kinds taking turns.
 * What no source gives, so it is ours: the lines' ends, a slab that holds you only while it shows, the checkpoints, the
 * drop into space that puts you back at one, and the stand in's way (at this fall a leap reaches the tower's top straight
 * from the low slab, so it skips the middle one). Every cyan slab is a short cut over the course; nobody has to use one.
 */
import { LAYOUT } from './space-race-art.js?v=c34d9de6';
import { GLITCH_RUN } from './measured.js?v=f3cf137f';

export const COURSE = {
  id: 'space_race',
  layout: LAYOUT,
  theme: 'space',
  gravity: 0.62,
  speed: GLITCH_RUN,
  rivalPace: 0.76,
  source: 'Measured from players\' pictures of the street (Space Race_zoi.png, _cleops.png, _mackenzie.png) with recording 6ruMDWrHNa0 (production street LHV1BCTKK142N8F is not archived).',
  lines: {
    start: [[0, 538], [135, 538]],
    floor: [[0, 683], [1274, 683]],
    stairs_down: [[1274, 683], [1443, 880]],
    low: [[1443, 880], [2007, 880]],
    stairs_up: [[2007, 880], [2234, 622]],
    walkway: [[2234, 622], [2990, 624], [3822, 626]],
    blocks: [[3172, 478], [3768, 478]],
    second_floor: [[3905, 965], [4970, 965]],
    block_low: [[4366, 851], [4568, 851]],
    block_high: [[4771, 742], [4973, 742]],
    ledge: [[4967, 852], [5155, 852]],
    stairs_dome: [[5155, 852], [5383, 593]],
    dome_top: [[5383, 593], [5734, 593]],
    third_floor: [[5713, 838], [7300, 838], [8000, 836]],
    slab_low: [[6724, 693], [6913, 693]],
    slab_mid: [[6505, 560], [6694, 563]],
    tower: [[6747, 441], [6913, 441], [7175, 435]],
    slab_right_high: [[7205, 599], [7350, 599]],
    slab_right_low: [[7205, 710], [7480, 710]],
    finish: [[7586, 496], [8000, 496]],
    side_1: [[1277, 465], [1466, 465]],
    side_2: [[1969, 409], [2158, 409]],
    side_3: [[3944, 415], [4133, 415]],
    slab_a: [[1571, 343], [1761, 343]],
    slab_b: [[4341, 344], [4535, 344]],
    slab_c: [[4865, 390], [5039, 390]],
    slab_d: [[5803, 379], [6001, 379]],
    slab_e: [[6213, 287], [6374, 287]],
  },
  comes: {
    slab_a: { anim: 'platform_3_ani', from: 12, to: 50 },
    slab_b: { anim: 'platform_3_ani2', from: 67, to: 105 },
    slab_c: { anim: 'platform_3_ani2', from: 67, to: 105 },
    slab_d: { anim: 'platform_3_ani', from: 12, to: 50 },
    slab_e: { anim: 'platform_3_ani', from: 12, to: 50 },
  },
  spawn: { player: [60, 683], rival: [60, 538] },
  route: [
    [60, 683, 'start'], [1274, 683], [1443, 880], [2007, 880], [2234, 622], [3100, 624],
    [3240, 478, 'jump'], [3750, 478], [3805, 626, 'fall'], [3818, 626], [3980, 965, 'fall'], [4260, 965],
    [4400, 851, 'jump'], [4550, 851], [4800, 742, 'jump'], [4965, 742], [5060, 852, 'fall'], [5155, 852],
    [5383, 593], [5730, 593], [5900, 838, 'fall'], [6860, 838], [6840, 693, 'jump'], [6830, 693],
    [6850, 441, 'jump'], [6913, 441], [7170, 435], [7600, 496, 'jump'], [7724, 496],
  ],
  rivalRoute: [
    [60, 538, 'start'], [130, 538], [200, 683, 'fall'], [1274, 683], [1443, 880], [2007, 880], [2234, 622], [3100, 624],
    [3240, 478, 'jump'], [3750, 478], [3805, 626, 'fall'], [3818, 626], [3980, 965, 'fall'], [4260, 965],
    [4400, 851, 'jump'], [4550, 851], [4800, 742, 'jump'], [4965, 742], [5060, 852, 'fall'], [5155, 852],
    [5383, 593], [5730, 593], [5900, 838, 'fall'], [6860, 838], [6840, 693, 'jump'], [6830, 693],
    [6850, 441, 'jump'], [6913, 441], [7170, 435], [7600, 496, 'jump'], [7724, 496],
  ],
  checkpoints: [[2400, 622], [4020, 965], [5560, 593], [7000, 439]],
  finish: [7724, 496],
  floor: { y: 998, kind: 'void' },
};
