/**
 * Mental Block, Mental Block 2 and the Mental Block reminisce
 * (quests/mental_block.js, mental_block_2.js, mental_block_rem.js).
 *
 * Source: each quest's onStarted makes a private copy of its own template
 * (mental_block LIF3NLRNBBA3HD2, mental_block_rem LIFN6H8V6QB3TSH, a copy of
 * the first level, and mental_block_2 LIFE2JAV2FC3TPI) through
 * questInstanceLocation with a 5 * 60 second exit delay. That delay is not a
 * time limit: players/inc_instances.js shows "Are you stuck? Do you want to
 * leave this place?" after it, and again two minutes after every "No
 * thanks". Two flags finish each quest, `solved_puzzle` and `leave`
 * (onExitLocation sets `leave` on any exit and fails a quest that is not
 * complete). canOffer for Mental Block and its reminisce wants the
 * walk_speed_3 and jump_2 imagination upgrades; the reminisce also waits an
 * hour after part 1 and after its own last finish or fail, and is offered by
 * the Play Cube (items/play_cube.js available_quests). focusing_orb,
 * spinach, potion_rainbow_juice and potion_alphabet_sauce refuse to work
 * here ("I'd say, doing that would give you an unfair advantage.").
 *
 * The templates and their scripts are not in the archive. The level designer's run-throughs (reference
 * videos mgsdduCR_Gc "Mental Block" and Y0GgASrJ_GE "Mental Block 2") show the play: a grey, silhouetted
 * level of puzzle stations. At each station a perforated tube hangs over a shelf; grey arrows mark the
 * other places it can move to. A ladder leads down into a control corridor under the shelf with Reset,
 * move-the-tube and drop-a-block, and a Limit panel that counts the blocks left and shows their colours
 * in order. Blue blocks stack on anything; red blocks stack only on red and crush every blue block beneath
 * them. Blocks become the steps up to a ledge too high to jump. Mental Block opens with the BLOCK DROP
 * board and later the CAUTION one, both with working demo buttons, and ends with three iMG quoins down a
 * drop, a teleporter ("You done did it!") and a door. Mental Block 2 opens with "Facts about Blocks", has
 * towers with ladders on their far sides, rates every station on an Evaluation board (+4 currants; the
 * footage shows "Adequate", "Normal" and "You've got Brains"; the rule behind them is lost, so here it
 * follows the resets used) and ends at a door.
 *
 * Both levels are measured from the players' whole-level pictures (mackenzie's Mental Block and Mental
 * Block 2, 6000 x 600 and 6000 x 800; cleops' solved ones for the columns): Tiny Speck's own pieces where
 * the pictures show them (mental-block-art.js, mental-block-2-art.js), the walk lines on the silhouettes'
 * lit tops, the stations, stops, slabs, towers, ledges, buttons and words where they stand. The room moves
 * the tube between its stops and hides the arrow under it, and draws the blocks (block_lightblue and
 * block_red washed crimson), the buttons (the recovered wall_button lockOut / lockIn), the words, the
 * queue in the Limit box and the teleporter's beam (the recovered Teleporter_Beam).
 *
 * Ours: the tube's stops under the Limit count (#1577), the light falling from the tube to where the next
 * block lands (#2159, in place of #1598's amber ring on the top block), a
 * dropped block answers "Reset" so a player boxed into a pit by their own columns is never stuck, and
 * "Climb out" (#1100) when the pit is one the blocks leave in a solution, which keeps them. The move
 * control is a red lever in the pictures; with no lever piece recovered it is a wall_button here.
 * Triple jump is off in here, like the source's other jump boosts.
 *
 * Player scale 0.70 (PC_SCALE, both levels; Austin 2026-12-29): Glitch drew the avatar smaller here, its location's
 * pc_scale. Measured from cleops' pictures 2 and 5 (research/hunts/room-pieces-2026-12-29/work/avatar-size): she
 * stands 88 px against 126 at full size, feet to chin 45 against 61.5, eyes 56 against 81.5, so 0.70 +/- 0.03. The
 * hit box, head and ladder reach shrink with it (quest-instances pcScale); the jump stays Glitch's 142 px.
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { pushOutOfSolids, spawnQuoins, takeQuoins, BODY_H } from './puzzle-kit.js?v=cc0a9b63';
import { anchorBottomCentre } from '../sprite-feet.js?v=c11b1587';
import { textureFromUrl } from '../textures.js?v=11bd5173';
import { deco } from './kit.js?v=3009de7a';
import { isPhoneDevice } from '../touch-controls.js?v=cf6209e4';
import { askWhetherStuck, stuckAgainMs } from '../quest-instance.js?v=93e005e8';
import { measuredView } from '../measured-room.js?v=7f9b2b6e';
import { LAYOUT as MB1_LAYOUT } from './mental-block-art.js?v=fe54a92d';
import { LAYOUT as MB2_LAYOUT } from './mental-block-2-art.js?v=3db30074';

const ROOM_ID = 'mental_block';
const ART = `assets/sprites/quest-rooms/${ROOM_ID}/`;

/**
 * Everything is in the players' pictures' px (mackenzie's whole-level pictures of both levels, 6000 x 600 and 6000 x 800,
 * and cleops' solved ones). A block is 72 px wide and a stack steps 55 px (each block's top face tucks under the next).
 */
export const CELL = 72;
export const STEP = 55;
/** A block's foot stands this far under the walk line it rests on (its front corner, cleops' solved pictures). */
const BLOCK_SINK = 4;
export const MAX_STACK = 7;

/**
 * #1598 (Austin's pick 2026-12-19): the view holds a whole station, the tube, its arrows and the Limit board, and the
 * camera holds still in it. A level is now its picture's own height, so the view is the level.
 */
export const FIT_VIEW_H = Object.freeze({ mb1: 600, mb2: 800 });

export const EXIT_PROMPT_MS = 5 * 60 * 1000;
/** After "No thanks", inc_instances.js asks again in two minutes. */
export const PROMPT_AGAIN_MS = 2 * 60 * 1000;
export const STUCK_TEXT = 'Are you stuck? Do you want to leave this place?';
/** Mental Block 2's Evaluation boards pay four currants a station (reference video Y0GgASrJ_GE). */
export const EVAL_CURRANTS = 4;
export const GRADES = Object.freeze(["You've got Brains", 'Normal', 'Adequate']);

/**
 * Glitch's own jump (clientJump): the quest is offered only with High Jumper II (jump_2, 142 px up). It clears two
 * blocks (110 px) and never three (165): the solved pictures' columns ask for exactly that (Mental Block 2's last
 * station has a two-block column at the shelf's start). The climb model keeps a margin under the full jump: the
 * designer's first try at the first station (one block by the ledge, a 117 px rise across 96) did not reach.
 */
export const REACH = Object.freeze({ rise: 115, gapUp: 140, gapFlat: 220, gapDown: 260 });

/** The location's pc_scale, both levels (see the header): cleops' 88 px against 126 at full size. */
export const PC_SCALE = 0.7;

const B = 'b';
const R = 'r';

/**
 * The two levels, measured from the pictures. Walk lines are the silhouettes' lit tops (feet 6 px under the top of
 * the black). A station: its ladder down into the corridor (`ladder` x, rails' top), its shelf (from x, walk y; to
 * the cliff), the corridor floor (from x, walk y; to the pillar) and its ceiling (the shelf's foot), the tube's mouth,
 * the tube's stops (`positions`), slabs (walk lines in the air) and solids (pedestals and towers, a tower's ladder
 * on its far side), the ledge's walk line (`plateau`) from the cliff, the buttons (centres) and the Limit panel
 * (its words, its count and the queue box, frame_cutout: centre x, foot, w, h). `plan` is the solved pictures'
 * columns (cleops, Mental Block 15, Mental Block 2 2 and 3) as drops of `queue`. `ground`: the walk lines between
 * stations; `walls`: the mesas' sheer far sides.
 */
export const LEVELS = Object.freeze({
  mb1: Object.freeze({
    title: 'Mental Block',
    W: 6000,
    H: 600,
    spawnX: 150,
    intro: { kind: 'block_drop' },
    signs: [{ kind: 'caution' }],
    ground: [
      [[0, 405], [540, 412], [586, 424]],
      [[1664, 393], [2114, 395], [2182, 397], [2214, 412]],
      [[3531, 397], [3631, 404], [3739, 414], [3871, 426], [3939, 433], [4059, 444], [4095, 446], [4127, 458]],
    ],
    walls: [[1604, 1664, 245], [3470, 3530, 187], [5600, 5660, 162]],
    // The pillar hanging over the last drop.
    hanging: [[5733, 5809, 0, 288]],
    sections: [
      {
        ladder: { x: 608, top: 380 }, shelf: [640, 404], corr: [596, 547], ceil: 451, pillar: [991, 1013], cliff: 1111, mouthY: 116,
        positions: [801.5, 980.5], tubeStart: 0, queue: 'bbb', plan: [0, 1, 1],
        plateau: [[1116, 242], [1132, 231], [1208, 228], [1268, 218], [1348, 212], [1464, 212], [1512, 217], [1580, 231], [1632, 233], [1660, 245]],
        buttons: { reset: [698, 520], move: [848, 505], drop: [932, 507] },
        limit: { word: [1059, 477], count: [1059, 512], box: [1059.5, 587, 101, 40], size: [16, 36] },
        quoins: [{ x: 851, y: 230, type: 'xp' }, { x: 1241, y: 160, type: 'currants' }],
      },
      {
        ladder: { x: 2248, top: 380 }, shelf: [2284, 405], corr: [2236, 547], ceil: 448, pillar: [2816, 2838], cliff: 2976, mouthY: 116,
        positions: [2479.5, 2660, 2840], tubeStart: 0, queue: 'bbbr', plan: [2, 2, 2, 0],
        slabs: [{ x1: 2610, x2: 2712, top: 296 }],
        plateau: [[2980, 187], [2992, 177], [3020, 171], [3072, 171], [3136, 161], [3236, 152], [3352, 157], [3416, 168], [3484, 175], [3524, 187]],
        buttons: { reset: [2420, 520], move: [2614, 505], drop: [2700, 505] },
        limit: { word: [2904, 472], count: [2904, 508], box: [2911, 587, 132, 40], size: [16, 36] },
        quoins: [{ x: 2462, y: 250, type: 'xp' }, { x: 2675, y: 160, type: 'xp' }, { x: 3116, y: 105, type: 'currants' }],
      },
      {
        ladder: { x: 4168, top: 418 }, shelf: [4204, 444], corr: [4156, 582], ceil: 491, pillar: [4877, 4899], cliff: 5106, mouthY: 85,
        positions: [4421.5, 4600, 4780, 4960], tubeStart: 0, queue: 'bbbrbbr', plan: [3, 3, 3, 0, 1, 1, 2],
        slabs: [{ x1: 4729, x2: 4832, top: 332 }],
        solids: [{ kind: 'pedestal', x1: 4910, x2: 5013, top: 386 }],
        plateau: [[5118, 156], [5134, 149], [5206, 147], [5266, 136], [5374, 129], [5466, 132], [5542, 141], [5570, 151], [5614, 150], [5654, 162]],
        buttons: { reset: [4473, 557], move: [4636, 548], drop: [4736, 546] },
        limit: { word: [4972, 513], count: [5031, 511], box: [5003.5, 581, 199, 40], size: [15, 26] },
        quoins: [{ x: 4610, y: 205, type: 'xp' }, { x: 4818, y: 160, type: 'xp' }, { x: 5266, y: 80, type: 'currants' }],
      },
    ],
    // After the last ledge: a drop past three iMG quoins to the teleporter pad (hover_platform), up to the door.
    end: { kind: 'teleporter', padX: 5904, floor: [[5662, 405], [5838, 407], [6000, 407]], ledge: [5856, 5952, 157], doorY: 150, words: [5905, 283] },
  }),
  mb2: Object.freeze({
    title: 'Mental Block 2',
    W: 6000,
    H: 800,
    spawnX: 150,
    intro: { kind: 'facts' },
    signs: [],
    ground: [
      [[0, 586], [690, 587], [726, 600]],
      [[2172, 582], [2252, 586], [2404, 587], [2432, 603]],
      [[3917, 583], [3977, 586], [4053, 586], [4141, 588], [4166, 603]],
    ],
    walls: [[2110, 2170, 373], [3852, 3914, 384]],
    sections: [
      {
        ladder: { x: 754, top: 560 }, shelf: [784, 592], corr: [740, 761], ceil: 650, pillar: [1372, 1394], cliff: 1597, mouthY: 250,
        positions: [904.5, 1191, 1486], tubeStart: 0, queue: 'bbrbr', plan: [2, 2, 0, 2, 1],
        solids: [
          { kind: 'tower', x1: 1003, x2: 1078, top: 478, ladder: { x: 1106, top: 447 } },
          { kind: 'tower', x1: 1318, x2: 1393, top: 478, ladder: { x: 1421, top: 447 } },
        ],
        plateau: [[1610, 360], [1626, 354], [1662, 355], [1718, 352], [1742, 355], [2006, 348], [2054, 353], [2110, 352], [2154, 358], [2166, 373]],
        buttons: { reset: [879, 732], move: [1149, 716], drop: [1239, 717] },
        limit: { word: [1455, 676], count: [1540, 676], box: [1499, 754, 148, 43] },
        board: [1880, 225],
        quoins: [{ x: 1290, y: 360, type: 'xp' }, { x: 1340, y: 360, type: 'xp' }],
      },
      {
        ladder: { x: 2462, top: 560 }, shelf: [2492, 592], corr: [2448, 761], ceil: 650, pillar: [3117, 3139], cliff: 3343, mouthY: 229,
        positions: [2624.5, 2778, 2932, 3228], tubeStart: 0, queue: 'bbrbbrrbb', plan: [0, 1, 2, 2, 2, 3, 3, 3, 1],
        solids: [{ kind: 'tower', x1: 3018, x2: 3097, top: 372, ladder: { x: 3124, top: 341 } }],
        plateau: [[3356, 370], [3368, 364], [3548, 363], [3800, 360], [3856, 363], [3900, 368], [3912, 384]],
        buttons: { reset: [2645, 723], move: [2892, 710], drop: [2978, 714] },
        limit: { word: [3199, 677], count: [3285, 677], box: [3243.5, 779, 147, 73] },
        board: [3672, 233],
        quoins: [{ x: 2624, y: 340, type: 'xp' }],
      },
      {
        ladder: { x: 4197, top: 560 }, shelf: [4228, 592], corr: [4184, 761], ceil: 650, pillar: [4997, 5019], cliff: 5222, mouthY: 229,
        positions: [4364.5, 4814, 4960, 5107], tubeStart: 0, queue: 'rbbbrbbr', plan: [0, 0, 2, 2, 3, 3, 3, 1],
        slabs: [{ x1: 4473, x2: 4550, top: 426 }],
        solids: [
          { kind: 'pedestal', x1: 4473, x2: 4550, top: 533 },
          { kind: 'tower', x1: 4629, x2: 4706, top: 374, ladder: { x: 4734, top: 344 } },
        ],
        plateau: [[5236, 370], [5251, 364], [5447, 363], [5699, 362], [5755, 362], [5827, 363], [6000, 362]],
        buttons: { reset: [4429, 722], move: [4719, 712], drop: [4804, 717] },
        limit: { word: [5079, 676], count: [5164, 676], box: [5123.5, 779, 147, 73] },
        board: [5573, 232],
        quoins: [{ x: 4668, y: 280, type: 'xp' }, { x: 5400, y: 290, type: 'xp' }],
      },
    ],
    end: { kind: 'door', x: 5915, y: 361 },
  }),
});

/** y of a polyline [[x, y], ..] at x (its ends held flat beyond them). PURE. */
export function lineYAt(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let k = 1; k < pts.length; k++) {
    const [x1, y1] = pts[k - 1];
    const [x2, y2] = pts[k];
    if (x <= x2) return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1 || 1);
  }
  return pts[pts.length - 1][1];
}

/* ------------------------------------------------------------------ */
/* Pure model                                                           */
/* ------------------------------------------------------------------ */

/** Drop one block on a column: red crushes the blue run on top, then lands. */
export function dropOnto(stack, color) {
  const out = [...stack];
  let crushed = 0;
  if (color === R) {
    while (out.length && out[out.length - 1] === B) {
      out.pop();
      crushed += 1;
    }
  }
  out.push(color);
  return { stack: out, crushed };
}

/** Absolute geometry of one level (pure; the tests and the room share it). */
export function levelGeometry(stage = 'mb1') {
  const L = LEVELS[stage] || LEVELS.mb1;
  const sections = L.sections.map((s, i) => {
    const slabs = (s.slabs || []).map((k) => ({ ...k }));
    const solids = (s.solids || []).map((k) => ({ kind: k.kind, x1: k.x1, x2: k.x2, top: k.top, ladder: k.ladder ? { ...k.ladder } : null }));
    const shelfY = s.shelf[1];
    const plateau = s.plateau.map((p) => [...p]);
    // The ledge's height for the climb model: its walk line 20 px past the cliff, where a jump lands.
    const top = Math.round(lineYAt(plateau, s.cliff + 20));
    const sec = {
      i,
      x0: s.ladder.x,
      ladder: { ...s.ladder },
      shelfX1: s.shelf[0],
      shelfY,
      corrY: s.corr[1],
      ceilY: s.ceil,
      mouthY: s.mouthY,
      pillar: [...s.pillar],
      positions: [...s.positions],
      tubeStart: s.tubeStart,
      queue: [...s.queue],
      plan: [...s.plan],
      slabs,
      solids,
      plateau,
      // lip: the lowest the ledge's line gets within a body's half width of the cliff.
      cliff: { x: s.cliff, top, h: Math.round((shelfY - top) / STEP), end: plateau[plateau.length - 1][0], lip: Math.max(...[0, 6, 12, 18].map((d) => lineYAt(plateau, s.cliff + d))) },
      corridor: { x1: s.corr[0], x2: s.pillar[0] },
      buttons: Object.fromEntries(Object.entries(s.buttons).map(([k, [x, y]]) => [k, { x, y }])),
      limit: { word: [...s.limit.word], count: [...s.limit.count], box: [...s.limit.box], size: [...(s.limit.size || [14, 24])] },
      // The ground just before the ladder: where a QA start and Climb out put you.
      start: { x: s.ladder.x - 90, y: Math.round(lineYAt(L.ground.find((g) => g[0][0] <= s.ladder.x - 90 && g[g.length - 1][0] >= s.ladder.x - 90) || L.ground[0], s.ladder.x - 90)) },
      board: s.board ? { x: s.board[0], y: s.board[1] } : null,
      quoins: (s.quoins || []).map((q) => ({ ...q })),
    };
    sec.bases = sec.positions.map((x) => columnBase(sec, x));
    return sec;
  });
  const last = sections[sections.length - 1];
  const end = JSON.parse(JSON.stringify(L.end));
  if (end.kind === 'teleporter') {
    const [ex, ey] = last.plateau[last.plateau.length - 1];
    end.edge = ex;
    end.floorY = lineYAt(end.floor, end.padX);
    end.ledgeY = end.ledge[2];
    // Three iMG quoins down the drop, between the ledge's end and the hanging pillar that stops a run off it.
    end.quoins = [70, 135, 200].map((dy) => ({ x: ex + 42, y: ey + dy, type: 'xp' }));
  }
  const spawnY = lineYAt(L.ground[0], L.spawnX);
  return { stage: L === LEVELS.mb2 ? 'mb2' : 'mb1', title: L.title, W: L.W, H: L.H, spawn: { x: L.spawnX, y: spawnY }, intro: L.intro, signs: L.signs, ground: L.ground, walls: L.walls, hanging: L.hanging || [], sections, end };
}

/** Where a block lands at x before any blocks: a slab or pedestal top, else the shelf. */
export function columnBase(sec, x) {
  let top = sec.shelfY;
  for (const k of [...sec.slabs, ...sec.solids.filter((s) => s.kind === 'pedestal')]) {
    if (x >= k.x1 && x <= k.x2) top = Math.min(top, k.top);
  }
  return top;
}

/** Column top y (its walk line) for a stack at position p. */
export function columnTop(sec, p, stack) {
  return sec.bases[p] - stack.length * STEP;
}

/** Does a stack (after a drop) fit under the tube? Not past MAX_STACK, and never up into the tube's mouth. */
export function stackFits(sec, p, stack) {
  return stack.length <= MAX_STACK && columnTop(sec, p, stack) > sec.mouthY;
}

/** #2159: where the tube's next block would land, a red one through the blues it crushes; null with none left. */
export function landingY(sec, st) {
  const color = sec.queue[st.next];
  if (color == null) return null;
  const { stack } = dropOnto(st.cols[st.tube], color);
  return columnTop(sec, st.tube, stack) + STEP;
}

/** Static walk lines of a level: [{ id, x1, y1, x2, y2 }], one per segment of every measured line. */
export function staticPlatforms(geo) {
  const out = [];
  const poly = (id, pts) => {
    for (let k = 1; k < pts.length; k++) {
      out.push({ id: `mb_${id}_${k}`, x1: Math.round(pts[k - 1][0]), y1: Math.round(pts[k - 1][1]), x2: Math.round(pts[k][0]), y2: Math.round(pts[k][1]), style: 'invisible' });
    }
  };
  geo.ground.forEach((pts, i) => poly(`ground${i}`, pts));
  geo.sections.forEach((s, i) => {
    poly(`shelf${i}`, [[s.shelfX1, s.shelfY], [s.cliff.x, s.shelfY]]);
    poly(`corr${i}`, [[s.corridor.x1, s.corrY], [s.corridor.x2, s.corrY]]);
    poly(`plateau${i}`, s.plateau);
    s.slabs.forEach((sl, k) => poly(`slab${i}_${k}`, [[sl.x1, sl.top], [sl.x2, sl.top]]));
    // A tower's top ends at its edge; a climber at the ladder's top steps onto it (street-model ladderTopDeck).
    s.solids.forEach((so, k) => poly(`solid${i}_${k}`, [[so.x1, so.top], [so.x2, so.top]]));
  });
  if (geo.end.kind === 'teleporter') {
    poly('endfloor', geo.end.floor);
    poly('endledge', [[geo.end.ledge[0], geo.end.ledge[2]], [geo.end.ledge[1], geo.end.ledge[2]]]);
  }
  return out;
}

/** Ladders: one down into each corridor, one on the far side of every tower (the pictures' striped ladders). */
export function levelLadders(geo) {
  const out = [];
  for (const s of geo.sections) {
    out.push({ x: s.ladder.x, yTop: s.ladder.top, yBot: s.corrY, section: s.i, kind: 'corridor' });
    for (const so of s.solids) if (so.ladder) out.push({ x: so.ladder.x, yTop: so.ladder.top, yBot: s.shelfY, section: s.i, kind: 'tower' });
  }
  return out;
}

/** Solid rectangles the avatar cannot walk through (static + the columns). */
export function solidRects(geo, cols = null) {
  const out = [];
  // A mesa's sheer far side and a cliff are thin faces under their ledge's lip, so feet on the ledge are never in them.
  for (const [, x2, yTop] of geo.walls) out.push({ x1: x2 - 8, x2, yTop, yBot: geo.H, kind: 'mesa' });
  for (const [x1, x2, yTop, yBot] of geo.hanging || []) out.push({ x1, x2, yTop, yBot, kind: 'pillar' });
  geo.sections.forEach((s, i) => {
    // The ground left of the ladder shaft, down to the corridor floor; the pillar that ends the corridor.
    out.push({ x1: s.corridor.x1 - 200, x2: s.corridor.x1, yTop: s.ceilY, yBot: s.corrY + 20, kind: 'ground' });
    out.push({ x1: s.pillar[0], x2: s.pillar[1], yTop: s.ceilY, yBot: s.corrY + 20, kind: 'pillar' });
    out.push({ x1: s.cliff.x - 4, x2: s.cliff.x + 4, yTop: s.cliff.lip, yBot: s.corrY + 20, kind: 'cliff' });
    for (const so of s.solids) out.push({ x1: so.x1, x2: so.x2, yTop: so.top, yBot: s.shelfY, kind: so.kind });
    const stacks = cols?.[i] || [];
    stacks.forEach((stack, p) => {
      if (!stack.length) return;
      const x = s.positions[p];
      out.push({ x1: x - CELL / 2, x2: x + CELL / 2, yTop: columnTop(s, p, stack), yBot: s.bases[p], kind: 'column', section: i, pos: p });
    });
  });
  return out;
}

/** Walk lines on top of the dropped columns. */
export function columnPlatforms(geo, cols) {
  const out = [];
  geo.sections.forEach((s, i) => {
    (cols?.[i] || []).forEach((stack, p) => {
      if (!stack.length) return;
      const x = s.positions[p];
      const y = columnTop(s, p, stack);
      out.push({ id: `mb_col_${i}_${p}`, x1: x - CELL / 2, y1: y, x2: x + CELL / 2, y2: y, style: 'invisible' });
    });
  });
  return out;
}

/** Columns after dropping `plan[k]` for the first n queue blocks. */
export function columnsAfter(sec, plan, n = plan.length) {
  let cols = sec.positions.map(() => []);
  for (let k = 0; k < Math.min(n, plan.length, sec.queue.length); k++) {
    const p = plan[k];
    cols = cols.map((c, j) => (j === p ? dropOnto(c, sec.queue[k]).stack : c));
  }
  return cols;
}

/**
 * Can the avatar get from the station's shelf (left end) to its ledge?
 * Surfaces are tops (x1, x2, y); a move climbs one rise over a short gap,
 * walks or hops a level gap, or drops down, and never passes a wall taller
 * than both ends. Ladders join the shelf to tower tops.
 */
export function canClimb(sec, cols) {
  const g = climbGraph(sec, cols);
  return g.reach(g.start).has(g.goal);
}

/** Px above a pocket's floor that still counts as in it (a jump's rise and a little). */
export const POCKET_RISE = 120;
/** A gap narrower than this (a column against the cliff, 4 px) holds no avatar: no pocket. */
export const POCKET_MIN_W = 24;

/**
 * Ours (#1100, Austin 2026-12-08, "Add Climb out"): the surface of a pocket the avatar at (x, y)
 * cannot leave, or null. A pocket is a piece of the station (a shelf piece between columns, a slab
 * or a column top) from which neither the station's start (the shelf at its ladder, with the
 * buttons below) nor its ledge can be reached with the blocks as they stand: a missed step jump
 * into the gap a solution leaves (Mental Block station 3, x 4136-4360). The avatar is in it when
 * over the piece and no more than POCKET_RISE above it.
 */
export function pocketAt(sec, cols, x, y) {
  const g = climbGraph(sec, cols);
  const here = g.surfaces
    .filter((s) => s.x2 - s.x1 >= POCKET_MIN_W && x >= s.x1 && x <= s.x2 && y <= s.y + 6 && y >= s.y - POCKET_RISE)
    .sort((a, b) => a.y - b.y)[0];
  if (!here || here === g.start || here === g.goal) return null;
  const seen = g.reach(here);
  if (seen.has(g.start) || seen.has(g.goal)) return null;
  return { x1: here.x1, x2: here.x2, y: here.y, id: here.id };
}

/** The walk graph of one station: its surfaces, start and goal, and reach(from) -> the Set reachable. */
function climbGraph(sec, cols) {
  const walls = [];
  for (const so of sec.solids) walls.push({ x1: so.x1, x2: so.x2, top: so.top });
  cols.forEach((stack, p) => {
    if (!stack.length) return;
    const x = sec.positions[p];
    const base = sec.bases[p];
    // A column on a slab floats: it only walls the space above the slab.
    walls.push({ x1: x - CELL / 2, x2: x + CELL / 2, top: columnTop(sec, p, stack), floor: base });
  });
  walls.push({ x1: sec.cliff.x, x2: sec.cliff.x + 60, top: sec.cliff.top });
  // Shelf pieces between grounded walls.
  const grounded = walls.filter((w) => w.floor == null || w.floor >= sec.shelfY).sort((a, b) => a.x1 - b.x1);
  const surfaces = [];
  let x = sec.shelfX1;
  for (const w of grounded) {
    if (w.x1 > x) surfaces.push({ x1: x, x2: w.x1, y: sec.shelfY, id: `shelf@${Math.round(x)}` });
    x = Math.max(x, w.x2);
  }
  // Slab, tower and pedestal tops, less what columns standing on them cover
  // (a sliver narrower than the avatar is no foothold).
  const covers = cols.map((stack, p) => (stack.length ? { x1: sec.positions[p] - CELL / 2, x2: sec.positions[p] + CELL / 2, base: sec.bases[p] } : null)).filter(Boolean);
  const pieces = (x1, x2, y) => {
    let out = [[x1, x2]];
    for (const c of covers) {
      if (Math.abs(c.base - y) > 1) continue;
      out = out.flatMap(([a, b]) => (c.x2 <= a || c.x1 >= b ? [[a, b]] : [[a, c.x1], [c.x2, b]]));
    }
    return out.filter(([a, b]) => b - a >= 24);
  };
  for (const so of sec.solids) {
    for (const [a, b] of pieces(so.x1, so.x2, so.top)) {
      surfaces.push({ x1: a, x2: b, y: so.top, id: `${so.kind}@${a}`, ladderX: so.ladder && b >= so.x2 - 1 ? so.ladder.x : null });
    }
  }
  for (const sl of sec.slabs) for (const [a, b] of pieces(sl.x1, sl.x2, sl.top)) surfaces.push({ x1: a, x2: b, y: sl.top, id: `slab@${a}` });
  cols.forEach((stack, p) => {
    if (!stack.length) return;
    const cx = sec.positions[p];
    surfaces.push({ x1: cx - CELL / 2, x2: cx + CELL / 2, y: columnTop(sec, p, stack), id: `col${p}` });
  });
  const goal = { x1: sec.cliff.x, x2: sec.cliff.end, y: sec.cliff.top, id: 'ledge' };
  surfaces.push(goal);
  const gap = (a, b) => Math.max(0, Math.max(a.x1, b.x1) - Math.min(a.x2, b.x2));
  const blocked = (a, b) => {
    const lo = Math.min(a.x2, b.x2);
    const hi = Math.max(a.x1, b.x1);
    const ceiling = Math.min(a.y, b.y); // the higher of the two (smaller y)
    return walls.some((w) => w.x1 < hi && w.x2 > lo && w.top < ceiling - 2 && !(w.x1 <= a.x1 && w.x2 >= a.x2) && !(w.x1 <= b.x1 && w.x2 >= b.x2));
  };
  const link = (a, b) => {
    if (a === b) return false;
    const rise = a.y - b.y;
    const g = gap(a, b);
    if (blocked(a, b)) return false;
    if (rise > 2) return rise <= REACH.rise && g <= REACH.gapUp;
    if (rise >= -2) return g <= REACH.gapFlat;
    return g <= REACH.gapDown;
  };
  const start = surfaces[0];
  const reach = (from) => {
    const seen = new Set([from]);
    const todo = [from];
    while (todo.length) {
      const a = todo.pop();
      for (const b of surfaces) {
        if (seen.has(b)) continue;
        let ok = link(a, b);
        // Ladders: the shelf piece holding a tower ladder's foot reaches its top.
        if (!ok && b.ladderX != null && a.y === sec.shelfY && b.ladderX >= a.x1 - 2 && b.ladderX <= a.x2 + 30) ok = true;
        if (ok) {
          seen.add(b);
          todo.push(b);
        }
      }
    }
    return seen;
  };
  return { surfaces, start, goal, reach };
}

/** Every drop plan (a prefix of the queue, any positions) that reaches the ledge. */
export function solvingPlans(sec, { limit = Infinity } = {}) {
  const n = sec.positions.length;
  const out = [];
  const walk = (plan, cols) => {
    if (out.length >= limit) return;
    if (canClimb(sec, cols)) out.push([...plan]);
    if (plan.length >= sec.queue.length) return;
    const color = sec.queue[plan.length];
    for (let p = 0; p < n; p++) {
      const next = cols.map((c, j) => (j === p ? dropOnto(c, color).stack : c));
      if (!stackFits(sec, p, next[p])) continue;
      plan.push(p);
      walk(plan, next);
      plan.pop();
    }
  };
  walk([], sec.positions.map(() => []));
  return out;
}

/** Tube moves (next position, wrapping) to go from one stop to another. */
export function movesBetween(from, to, n) {
  return ((to - from) % n + n) % n;
}

/** Evaluation board grade (Mental Block 2) from the resets used at a station. */
export function gradeFor(resets) {
  if (resets <= 0) return GRADES[0];
  if (resets === 1) return GRADES[1];
  return GRADES[2];
}

/* ------------------------------------------------------------------ */
/* Drawing                                                              */
/* ------------------------------------------------------------------ */

/**
 * The blocks and the tube are Tiny Speck's own newxpblack decos (G962; snaps 113711, 114017 and the
 * Y0GgASrJ_GE contact sheets, reference only): block_lightblue, block_red washed from its orange
 * toward the snaps' crimson, and newxpblack_tube_metal_01a_front over its _back.
 */
export const BLOCK_DECOS = Object.freeze({ b: 'block_lightblue', r: 'block_red' });
/** cleops' solved pictures: a block is drawn 72 px wide (the file's 358 x 350 at 0.2), stepping 55 up a stack. */
export const BLOCK_ART_W = CELL;
/** The Limit panel's tube stops (#1577): the current one, the others. */
export const MAP_STOP_LIT = 0xffc83d;
export const MAP_STOP_DIM = 0x6b6f73;
/** block_red (224, 94, 0) to the pictures' crimson (about 190, 65, 70): rows R, G, B, A; offsets 0-1. */
export const CRIMSON_WASH = Object.freeze([
  0.85, 0, 0, 0, 0,
  0, 0.68, 0, 0, 0,
  0.31, 0, 0, 0, 0,
  0, 0, 0, 1, 0,
]);
const TUBE_FRONT_PX = 420;
/** The end door (the layout's `door`): Tiny Speck's striped arch, newxp_cloud.swf. */
export const END_DOOR = 'door_asset_striped_01a_newxpblack';
/** The floor light under the tube (groddle_light_pool, 638 x 146): the pictures' 160 px. */
const POOL_W = 160;
/** The words on the boards and panels: Glitch's, at the pictures' places and sizes. */
const YELLOW = 0xf5e61e;
let crimsonFilter = null;

function crimson(PIXI) {
  if (!PIXI.ColorMatrixFilter) return null;
  if (!crimsonFilter) {
    crimsonFilter = new PIXI.ColorMatrixFilter();
    crimsonFilter.matrix = [...CRIMSON_WASH];
  }
  return crimsonFilter;
}

/** One block `size` px wide (the CC0 deco in a unit-scale holder, so a shatter can scale it), foot centre at (0, 0). */
function blockArt(PIXI, color, size = CELL) {
  const c = new PIXI.Container();
  const k = color === R ? R : B;
  const spr = deco(PIXI, BLOCK_DECOS[k], 0, 0, { scale: size / (k === R ? 360 : 358) });
  if (k === R) {
    const f = crimson(PIXI);
    if (f) spr.filters = [f];
  }
  c.addChild(spr);
  return c;
}

/** The perforated block-dropping tube `width` px across, its mouth at (0, 0): the back shows through the front's holes. */
function tubeArt(PIXI, width) {
  const c = new PIXI.Container();
  const s = width / TUBE_FRONT_PX;
  // newxp-feature.js stands the back 10 stage units (20 px of the 2x file) above the front's foot.
  c.addChild(deco(PIXI, 'newxpblack_tube_metal_01a_back', 0, -20 * s, { scale: s }));
  c.addChild(deco(PIXI, 'newxpblack_tube_metal_01a_front', 0, 0, { scale: s }));
  return c;
}

/** A tube stop's grey down arrow (groddle_arrow_2 turned down), `h` px tall, centred on (x, y). */
function arrowArt(PIXI, x, y, h) {
  return deco(PIXI, 'groddle_arrow_2', x, y, { scale: h / 262, ax: 0.5, ay: 0.5, rotation: Math.PI / 2 });
}

/**
 * #2159: the light under the tube, the only mark Glitch had for where a block lands, seen from the buttons below. Its
 * pool on the floor reads 102 of 255 at its middle in cleops' picture (Mental Block, 802, 406); the bare piece draws 67,
 * so where the next block lands (landingY: the floor, or a stack's top) it is drawn over itself. From the tube's mouth
 * down to there, ours: a cone of the same light, so the place shows from the buttons, blocks there or none.
 */
export const LAND = Object.freeze({ tint: 0xdcefec, pools: 3, topW: 70, footW: 104, beam: 0.55 });

/** The light where the next block lands: Glitch's pool, as bright as its pictures have it. Its middle is at 0, 0. */
function landingPool(PIXI, w = POOL_W) {
  const c = new PIXI.Container();
  for (let i = 0; i < LAND.pools; i++) {
    const p = poolArt(PIXI, 0, 0, w);
    p.tint = LAND.tint;
    c.addChild(p);
  }
  return c;
}

let beamTex = null;
/** The falling light, baked once: LAND.topW wide at the tube's mouth, LAND.footW at its foot, soft at its sides. */
function beamTexture(PIXI) {
  if (beamTex && !beamTex.destroyed) return beamTex;
  const [w, h] = [128, 256];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext?.('2d');
  if (g?.createImageData) {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const t = (y + 0.5) / h;
      const half = (w / 2) * (LAND.topW + (LAND.footW - LAND.topW) * t) / LAND.footW;
      const down = LAND.beam * (0.12 + 0.88 * t * t);
      for (let x = 0; x < w; x++) {
        const edge = 1 - Math.abs(x + 0.5 - w / 2) / half; // 1 in the middle, 0 at the side
        const side = Math.min(1, Math.max(0, edge) / 0.45);
        const k = (y * w + x) * 4;
        img.data[k] = LAND.tint >> 16;
        img.data[k + 1] = (LAND.tint >> 8) & 255;
        img.data[k + 2] = LAND.tint & 255;
        img.data[k + 3] = Math.round(255 * down * side * side * (3 - 2 * side));
      }
    }
    g.putImageData(img, 0, 0);
  }
  beamTex = PIXI.Texture.from(canvas);
  return beamTex;
}

/** The floor light under a tube or a board's block, `w` px wide, centred on (x, y). */
function poolArt(PIXI, x, y, w = POOL_W) {
  return deco(PIXI, 'groddle_light_pool', x, y, { scale: w / 638, ax: 0.5, ay: 0.5 });
}

/** Lines of words centred on (x, y), `pitch` px apart. */
function writing(ctx, lines, x, y, size, pitch = 0, fill = 0xffffff) {
  const c = new ctx.PIXI.Container();
  lines.forEach((t, k) => c.addChild(ctx.kit.label(ctx.PIXI, t, 0, (k - (lines.length - 1) / 2) * pitch, { size, fill })));
  c.x = x;
  c.y = y;
  return c;
}


/* ------------------------------------------------------------------ */
/* Room                                                                 */
/* ------------------------------------------------------------------ */

export const room = {
  id: ROOM_ID,
  title: 'Mental Block',
  kicker: 'Drop blocks, climb out',
  icon: 'assets/sprites/icons/play_cube.webp',
  theme: 'dark',
  // G315: hub 135 'Puzzles' (inc_data_maps_prod.js 1197), the template's hub.
  hubName: 'Puzzles',
  // The 5 * 60 exit delay is a prompt, not a clock (see tick).
  durationMs: 0,
  clientJump: true,
  pcScale: PC_SCALE,
  // The grey sky is the level's own, as in every picture of it: no Dametime tint over it.
  ownLight: true,
  leaveText: 'Leave before you reach the end? You will have to start over.',
  travelText: 'Find the way out, or use Leave.',

  firstStage(questId) {
    return questId === 'mental_block_2' ? 'mb2' : 'mb1';
  },

  stageLabel(stage) {
    return stage === 'mb2' ? 'Mental Block 2' : 'Mental Block';
  },

  hudTitle(ctx) {
    return ctx.def?.title || (ctx.stage === 'mb2' ? 'Mental Block 2' : 'Mental Block');
  },

  build(ctx, stage) {
    const { PIXI, kit } = ctx;
    const geo = levelGeometry(stage);
    ctx.data.geo = geo;
    // The level as the pictures show it: Tiny Speck's own pieces where they stood (mental-block-art.js,
    // mental-block-2-art.js, measured by tools/room-pieces). The street renderer draws them; the code moves the tube and
    // shows its stops, and draws the blocks, the buttons and the words.
    const view = measuredView(ctx.engine, geo.stage === 'mb2' ? MB2_LAYOUT : MB1_LAYOUT, { tsid: ROOM_ID, label: geo.title });
    // A scene built without the street renderer (the trap sweep's test engine) has no named pieces.
    const ids = view.decoViews instanceof Map ? view.decoViews : new Map();
    ctx.data.piece = (id) => ids.get(id) || new PIXI.Container();
    // #1598: a view that holds the whole level's height (FIT_VIEW_H), and a camera that holds still in it
    // (game.js cameraHoldsStillY reads sourceWorldH, as the Rook Museum's hall); other rooms keep theirs.
    // An upright phone already shows the room's whole height and keeps following the feet.
    view.fitViewH = FIT_VIEW_H[geo.stage];
    if (!isPhoneDevice()) view.sourceWorldH = geo.H;
    const q = qaStart(ctx, geo);
    return {
      label: geo.title,
      width: geo.W,
      height: geo.H,
      background: view,
      platforms: staticPlatforms(geo),
      walls: levelLadders(geo).map((l) => kit.ladder(l.x, l.yTop, l.yBot)),
      spawn: q >= 0 ? stationStart(geo.sections[q]) : geo.spawn,
    };
  },

  enter(ctx) {
    const geo = ctx.data.geo;
    const { PIXI } = ctx;
    // A lower camera anchor (y_cam_offset 240): the shelf and its towers stay in view where the camera
    // still follows the feet (a phone; a computer's holds still since #1598, FIT_VIEW_H).
    if (ctx.engine.street) {
      const phys = ctx.engine.street.physics || {};
      ctx.engine.street.physics = { ...phys, setting: { ...(phys.setting || {}), y_cam_offset: 240 } };
    }
    ctx.data.phase = 'play';
    ctx.data.startedAt = Date.now();
    ctx.data.promptAt = Date.now() + (ctx.stuckPromptMs?.(EXIT_PROMPT_MS) ?? EXIT_PROMPT_MS);
    ctx.data.prevX = geo.spawn.x;
    ctx.data.state = geo.sections.map((s) => ({
      cols: s.positions.map(() => []),
      next: 0,
      tube: s.tubeStart,
      drops: 0,
      resets: 0,
      dropsSinceReset: 0,
      busy: false,
      cleared: false,
      grade: '',
    }));
    // QA: ?mbstation=N starts at station N with the ones before it cleared.
    for (let k = 0; k < qaStart(ctx, geo); k++) ctx.data.state[k].cleared = true;
    ctx.data.columnTargets = {};
    ctx.data.outTex = textureFromUrl(`${ART}wall_button_lockOut.webp`);
    ctx.data.inTex = textureFromUrl(`${ART}wall_button_lockIn.webp`);
    ctx.data.view = geo.sections.map((s) => makeStationView(ctx, s));
    ctx.data.buttons = [];
    geo.sections.forEach((s) => {
      for (const kind of ['reset', 'move', 'drop']) ctx.data.buttons.push(makeButton(ctx, s.i, kind, s.buttons[kind]));
    });
    makeIntro(ctx, geo.intro);
    for (const sign of geo.signs) if (sign.kind === 'caution') makeCaution(ctx);
    ctx.data.evalBoards = geo.stage === 'mb2' ? geo.sections.map((s) => makeEvalBoard(ctx, s)) : [];
    makeEnd(ctx);
    // QA (#1100): &mbsolved=1 (with &mbstation=N) lays station N's blocks as its plan does, not yet
    // climbed, to try its pocket: groddleQA.placeAvatar(4200, 700) on Mental Block 1 station 3.
    const solvedAt = ctx.param?.('mbsolved') === '1' ? qaStart(ctx, geo) : -1;
    if (solvedAt >= 0) {
      const s = geo.sections[solvedAt];
      const v = ctx.data.view[solvedAt];
      ctx.data.state[solvedAt].cols = columnsAfter(s, s.plan);
      ctx.data.state[solvedAt].next = s.plan.length;
      ctx.data.state[solvedAt].cols.forEach((stack, p) => stack.forEach((color, k) => {
        const g = blockArt(ctx.PIXI, color);
        g.x = s.positions[p];
        g.y = s.bases[p] - k * STEP + BLOCK_SINK;
        v.blockLayer.addChild(g);
        v.blocks[p].push(g);
      }));
      syncPlatforms(ctx);
    }
    const quoinDefs = [...geo.sections.flatMap((s) => s.quoins), ...(geo.end.quoins || [])];
    ctx.data.quoins = spawnQuoins(ctx, quoinDefs);
    geo.sections.forEach((s) => redrawStation(ctx, s.i));
  },

  tick(ctx) {
    const p = ctx.player;
    const geo = ctx.data.geo;
    if (!p || !geo || !ctx.data.state) return;
    const now = Date.now();
    if (ctx.data.phase === 'beam') {
      stepBeam(ctx);
      return;
    }
    const cols = ctx.data.state.map((st) => st.cols);
    catchTunnel(ctx, p, geo, cols);
    pushOutOfSolids(p, ctx.data.prevX, solidRects(geo, cols));
    ctx.data.prevX = p.x;
    ctx.data.prevY = p.y;
    // The corridor has a ceiling (the shelf); only the ladder shaft opens up. The head is as small as the avatar (PC_SCALE).
    const bodyH = BODY_H * (ctx.bodyScale?.() ?? 1);
    for (const s of geo.sections) {
      if (p.x < s.shelfX1 + 4 || p.x > s.corridor.x2) continue;
      const ceil = s.ceilY;
      if (p.y > ceil + 4 && p.y - bodyH < ceil) {
        p.y = ceil + bodyH;
        if (p.vy < 0) p.vy = 0;
      }
    }
    for (const st of ctx.data.state) if (st.fall) stepFall(ctx, st);
    animateViews(ctx, now);
    takeQuoins(ctx, ctx.data.quoins || []);
    checkLedges(ctx);
    checkEnd(ctx);
    checkPocket(ctx, now);
    maybePromptStuck(ctx, now);
  },

  physics(ctx) {
    if (ctx.data.phase === 'beam') return { speed: 0, jump: 0, gravity: 0 };
    // Like the source's refused boosts: no triple jump past a block puzzle.
    return { tripleJump: 0 };
  },

  verbs(ctx, target) {
    if (target.mbButton) {
      const b = target.mbButton;
      const tips = { reset: 'Clear the blocks and start this station over', move: 'Move the block-dropping tube', drop: 'Drop a block from the tube' };
      const labels = { reset: 'Reset', move: 'Move tube', drop: 'Drop block' };
      return [{ id: 'press', label: labels[b.kind], enabled: true, tooltip: tips[b.kind], durationMs: 0 }];
    }
    if (target.mbColumn) {
      const reset = { id: 'reset', label: 'Reset', enabled: true, tooltip: 'Clear the blocks and start this station over', durationMs: 0 };
      // #1100: from a pocket with no way out, back to the station's start with the blocks kept.
      if (playerPocket(ctx)) return [{ id: 'climb_out', label: 'Climb out', enabled: true, tooltip: CLIMB_OUT_TIP, durationMs: 0 }, reset];
      return [reset];
    }
    if (target.mbDemo) return [{ id: 'press', label: 'Press', enabled: true, tooltip: 'Show me', durationMs: 0 }];
    if (target === ctx.data.endTarget) {
      return geo(ctx).end.kind === 'door'
        ? [{ id: 'enter', label: 'Enter', enabled: true, tooltip: 'Leave through the door', durationMs: 0 }]
        : [{ id: 'enter', label: 'Teleport', enabled: true, tooltip: 'Step into the beam', durationMs: 0 }];
    }
    return [];
  },

  runVerb(ctx, target, verbId) {
    if (target.mbButton && verbId === 'press') {
      pressButton(ctx, target.mbButton);
      return true;
    }
    if (target.mbColumn && verbId === 'reset') {
      resetStation(ctx, target.mbColumn.section);
      return true;
    }
    if (target.mbColumn && verbId === 'climb_out') return climbOut(ctx);
    if (target.mbDemo && verbId === 'press') {
      target.mbDemo.press();
      return true;
    }
    if (target === ctx.data.endTarget && verbId === 'enter') {
      useExit(ctx);
      return true;
    }
    return false;
  },

  objective(ctx) {
    const geo = ctx.data.geo;
    const st = ctx.data.state || [];
    if (!geo || !st.length) return { text: 'Drop blocks from the tube to build a way up to the ledge.', stats: [] };
    const cleared = st.filter((s) => s.cleared).length;
    const i = currentSection(ctx);
    const left = i >= 0 ? geo.sections[i].queue.length - st[i].next : 0;
    let text = 'Drop blocks from the tube to build a way up to the ledge.';
    if (ctx.data.phase === 'done') text = 'You done did it!';
    else if (playerPocket(ctx)) text = POCKET_TEXT;
    else if (cleared >= st.length) text = geo.end.kind === 'door' ? 'Go through the door.' : 'Drop down and step into the teleporter.';
    else if (i >= 0 && st[i].next >= geo.sections[i].queue.length && !st[i].cleared) text = 'Out of blocks? Press Reset to start this station over.';
    const stats = [['ledges', `${cleared}/${st.length}`]];
    if (i >= 0) stats.push(['blocks left', left]);
    return { text, stats };
  },

  onLeave() {
    return { leaveFlag: 'leave' };
  },

  publish(ctx) {
    const st = ctx.data.state || [];
    if (!ctx.data.geo) return;
    ctx.setData('mbStage', ctx.data.geo?.stage || '');
    ctx.setData('mbPhase', ctx.data.phase || '');
    ctx.setData('mbSection', String(currentSection(ctx)));
    ctx.setData('mbCols', st.map((s) => s.cols.map((c) => c.join('') || '-').join('|')).join(' / '));
    ctx.setData('mbTubes', st.map((s) => s.tube).join(','));
    ctx.setData('mbLeft', st.map((s, i) => ctx.data.geo.sections[i].queue.length - s.next).join(','));
    ctx.setData('mbCleared', st.map((s) => (s.cleared ? 1 : 0)).join(','));
    ctx.setData('mbGrades', st.map((s) => s.grade || '-').join('|'));
    ctx.setData('mbResets', st.map((s) => s.resets).join(','));
    ctx.setData('mbPocket', ctx.data.pocket ? `${ctx.data.pocket.section}:${ctx.data.pocket.id}` : '');
    ctx.setData('mbClimbOuts', String(ctx.data.climbOuts || 0));
    ctx.setData('mbQuoins', String((ctx.data.quoins || []).filter((q) => q.taken).length));
  },

  /**
   * G971: the steps each autoplay mode must play. solve: every station's
   * moves and drops in the designer's order, its ledge reached, the drop
   * quoins (teleporter levels) and the exit; one: station 1 only; wrong:
   * station 1's blocks in reverse, no ledge.
   */
  autoplaySteps(ctx, mode = 'solve') {
    const geo = ctx.data.geo;
    if (!geo) return [];
    const first = Math.max(0, qaStart(ctx, geo));
    const sections = geo.sections.slice(first, mode === 'one' || mode === 'wrong' ? first + 1 : undefined);
    const out = [];
    for (const s of sections) {
      for (let k = 0; k < s.plan.length; k++) out.push(`drop:${s.i}`);
      if (mode !== 'wrong') out.push(`ledge:${s.i}`);
    }
    if (mode !== 'one' && mode !== 'wrong') {
      for (let k = 0; k < (geo.end.quoins || []).length; k++) out.push('quoin');
      out.push('exit');
    }
    return out;
  },

  async autoplay(ctx, mode = 'solve') {
    const geo = ctx.data.geo;
    await ctx.wait(500);
    const p = () => ctx.player;
    const go = async (x, y, ms = 350) => {
      ctx.place(x, y);
      await ctx.wait(ms);
    };
    // G971: the corridor is reached down its ladder, never by a jump into
    // it (the shelf's tunnel catch put the avatar back on the shelf, so
    // every press was refused as too far), and back up the same way.
    const down = async (s) => {
      await go(s.x0, s.shelfY - 4, 160);
      await go(s.x0, s.corrY, 200);
    };
    const up = async (s) => {
      await go(s.x0, s.corrY, 120);
      await go(s.x0, s.shelfY - 4, 200);
      await go(s.shelfX1 + 10, s.shelfY, 160);
    };
    const press = async (s, kind) => {
      await go(s.buttons[kind].x, s.corrY, 120);
      return pressButton(ctx, { section: s.i, kind });
    };
    for (const s of geo.sections) {
      const st = ctx.data.state[s.i];
      if (st.cleared) continue;
      const plan = mode === 'wrong' ? [...s.plan].reverse() : s.plan;
      await down(s);
      for (let k = 0; k < plan.length; k++) {
        const moves = movesBetween(st.tube, plan[k], s.positions.length);
        for (let m = 0; m < moves; m++) {
          if (!(await press(s, 'move'))) return 'stuck:far';
        }
        if (st.tube !== plan[k]) return 'stuck:tube';
        const before = st.next;
        if (!(await press(s, 'drop'))) return 'stuck:far';
        for (let i = 0; st.busy && i < 100; i++) await ctx.wait(80);
        // Logged only when the block left the tube and landed where the plan puts it.
        const want = columnsAfter(s, plan, k + 1).map((c) => c.join(''));
        if (!ctx.step(`drop:${s.i}`, st.next === before + 1 && !st.busy && st.cols.every((c, j) => c.join('') === want[j]))) return `stuck:drop${s.i}`;
      }
      if (mode === 'wrong') {
        ctx.setData('mbAutoplay', canClimb(s, st.cols) ? 'wrong-climbable' : 'wrong-stuck');
        return 'wrong';
      }
      if (!canClimb(s, st.cols)) return `stuck:climb${s.i}`;
      // Climb the steps the blocks made: every column top left to right, then the ledge.
      await up(s);
      const tops = st.cols.map((c, j) => ({ x: s.positions[j], y: c.length ? columnTop(s, j, c) : null })).filter((t) => t.y != null);
      for (const t of tops) await go(t.x, t.y, 260);
      const ledgeY = lineYAt(s.plateau, s.cliff.x + 60);
      await go(s.cliff.x + 60, ledgeY, 700);
      if (!ctx.step(`ledge:${s.i}`, st.cleared && Math.abs(p().y - ledgeY) < 6)) return `stuck:ledge${s.i}`;
      if (mode === 'one') return 'one';
    }
    // Walk off the last ledge through the drop quoins.
    const ends = (ctx.data.quoins || []).filter((q) => geo.end.quoins?.some((e) => e.x === q.x && e.y === q.y));
    for (const q of ends) {
      if (!q.taken) await go(q.x, q.y + 30, 200);
      ctx.step('quoin', q.taken);
    }
    if (geo.end.kind === 'teleporter') {
      await go(geo.end.padX, geo.end.floorY, 600);
    } else {
      await go(geo.end.x - 20, geo.end.y, 400);
      useExit(ctx);
    }
    for (let i = 0; i < 60 && ctx.data.phase !== 'done'; i++) await ctx.wait(100);
    return ctx.step('exit', ctx.data.phase === 'done') ? 'exited' : 'stuck';
  },
};

const geo = (ctx) => ctx.data.geo;

/** QA start station (0-based) from ?mbstation=N, or -1. */
function qaStart(ctx, g) {
  const n = Number(ctx.param?.('mbstation'));
  return Number.isInteger(n) && n >= 1 && n <= g.sections.length ? n - 1 : -1;
}

/**
 * A long fall moves the avatar more than the ground snap (16 px) in one
 * step, so it can drop through a walk line (the shelf over the corridor
 * most of all). Put it back on any line it crossed going down.
 */
function catchTunnel(ctx, p, g, cols) {
  const prevY = ctx.data.prevY;
  if (prevY == null || p.y <= prevY || (p.vy ?? 0) < 0) return;
  if (!ctx.data.ladders) ctx.data.ladders = levelLadders(g);
  if (ctx.data.ladders.some((l) => Math.abs(p.x - l.x) < 30 && p.y >= l.yTop - 4 && p.y <= l.yBot + 4)) return;
  if (!ctx.data.staticLines) ctx.data.staticLines = staticPlatforms(g);
  let best = null;
  for (const l of [...ctx.data.staticLines, ...columnPlatforms(g, cols)]) {
    if (p.x < l.x1 || p.x > l.x2) continue;
    const y = l.y1 + ((l.y2 - l.y1) * (p.x - l.x1)) / (l.x2 - l.x1 || 1);
    if (prevY <= y + 2 && p.y > y + 2 && (best == null || y < best)) best = y;
  }
  if (best == null) return;
  p.y = best;
  p.vy = 0;
}

function currentSection(ctx) {
  const g = ctx.data.geo;
  const p = ctx.player;
  if (!g || !p) return -1;
  for (const s of g.sections) if (p.x >= s.x0 - 400 && p.x <= s.cliff.x + 40) return s.i;
  return -1;
}

/* ------------------------------------------------------------------ */
/* Stations                                                             */
/* ------------------------------------------------------------------ */

function makeStationView(ctx, s) {
  const { PIXI } = ctx;
  const piece = ctx.data.piece;
  const v = { blocks: s.positions.map(() => []), shards: [] };
  // The tube and its stops' arrows are the layout's pieces (tube{i}, tubeb{i}, arrow{i}_{stop}): the tube slides
  // between the stops, and the arrow under it hides.
  v.tubeHome = s.positions[s.tubeStart];
  v.tubeX = v.tubeHome;
  v.tubeShown = v.tubeHome;
  v.tubePieces = [piece(`tube${s.i}`), piece(`tubeb${s.i}`)].map((d) => ({ d, x: d.x }));
  v.arrows = s.positions.map((_, p) => piece(`arrow${s.i}_${p}`));
  v.layer = ctx.add(new PIXI.Container(), 12);
  v.blockLayer = new PIXI.Container();
  v.layer.addChild(v.blockLayer);
  // #1598: the tube's light is drawn over the blocks, so a stack never hides it. The floor light under the tube is
  // Glitch's (groddle_light_pool, pool{i} in the layout, which follows the tube here). #2159: the light falls from
  // the tube's mouth to where the next block lands, a stack's top or the floor.
  piece(`pool${s.i}`).visible = false;
  v.glow = poolArt(PIXI, 0, 0);
  v.layer.addChild(v.glow);
  v.beam = new PIXI.Sprite(beamTexture(PIXI));
  anchorBottomCentre(v.beam, 'shape');
  v.beam.width = LAND.footW;
  v.landing = landingPool(PIXI);
  v.layer.addChild(v.beam, v.landing);
  // The Limit panel (the pictures' words and count over the queue box, box{i}): the blocks left, in order.
  v.board = ctx.add(new PIXI.Container(), 11);
  const [wordSize, countSize] = s.limit.size;
  v.board.addChild(writing(ctx, ['Limit'], s.limit.word[0], s.limit.word[1], wordSize));
  v.count = ctx.kit.label(PIXI, '0', s.limit.count[0], s.limit.count[1], { size: countSize, fill: 0xffffff });
  v.board.addChild(v.count);
  v.strip = new PIXI.Container();
  v.board.addChild(v.strip);
  // #1577 (ours): the tube's stops, a row under the count, the current one in amber (the shelf is in view from
  // the corridor, so the old map of the station is gone).
  v.map = new PIXI.Graphics();
  v.board.addChild(v.map);
  return v;
}

/** A station button: the recovered wall_button at the pictures' place; Reset has its word over it. */
function makeButton(ctx, section, kind, at) {
  const { PIXI, kit } = ctx;
  const c = new PIXI.Container();
  if (kind === 'reset') c.addChild(kit.label(PIXI, 'Reset', 0, -27, { size: 12, fill: 0xffffff }));
  const btn = new PIXI.Sprite(ctx.data.outTex);
  btn.anchor.set(0.5, 0.5);
  btn.scale.set(0.8);
  c.addChild(btn);
  c.x = at.x;
  c.y = at.y;
  const labels = { reset: 'Reset', move: 'Tube Mover', drop: 'Block Dropper' };
  const subs = { reset: 'Start this station over', move: 'Moves the block-dropping tube', drop: 'Drops a block from the tube' };
  const target = ctx.register({ classId: 'mental_block_button', label: labels[kind], subtitle: subs[kind], sprite: c, mbButton: { section, kind } });
  return { section, kind, target, btn, container: c };
}

function flashButton(ctx, section, kind) {
  const b = ctx.data.buttons.find((x) => x.section === section && x.kind === kind);
  if (!b) return;
  b.btn.texture = ctx.data.inTex;
  setTimeout(() => {
    if (b.btn && !b.btn.destroyed) b.btn.texture = ctx.data.outTex;
  }, 260);
}

/** Press a station button; false when refused (too far, busy, no blocks, blocked). */
function pressButton(ctx, { section, kind }) {
  const s = ctx.data.geo.sections[section];
  const st = ctx.data.state[section];
  if (!s || !st) return false;
  const at = s.buttons[kind];
  if (kind !== 'reset' && !ctx.near(at.x, at.y, 110)) {
    ctx.setData('mbLastPress', `${section}:${kind}:far`);
    ctx.toast('Climb down to the buttons first.', 1800);
    return false;
  }
  ctx.setData('mbLastPress', `${section}:${kind}`);
  ctx.data.presses = (ctx.data.presses || 0) + 1;
  ctx.setData('mbPresses', String(ctx.data.presses));
  flashButton(ctx, section, kind);
  if (kind === 'reset') {
    resetStation(ctx, section);
    return true;
  }
  if (kind === 'move') {
    st.tube = (st.tube + 1) % s.positions.length;
    ctx.sound('BUTTON_2', { volume: 0.5 });
    redrawStation(ctx, section);
    return true;
  }
  // Drop (one block in the air at a time; the tube may move meanwhile).
  if (st.busy) {
    ctx.sound('CLICK_FAILURE', { volume: 0.3 });
    return false;
  }
  if (st.next >= s.queue.length) {
    ctx.sound('CLICK_FAILURE', { volume: 0.4 });
    ctx.floatText(at.x, at.y - 80, 'No blocks left', '#ffd7a0');
    return false;
  }
  const color = s.queue[st.next];
  const p = st.tube;
  const { stack, crushed } = dropOnto(st.cols[p], color);
  if (!stackFits(s, p, stack)) {
    ctx.sound('CLICK_FAILURE', { volume: 0.4 });
    ctx.floatText(at.x, at.y - 80, 'The tube is blocked', '#ffd7a0');
    return false;
  }
  st.next += 1;
  st.drops += 1;
  st.dropsSinceReset += 1;
  st.busy = true;
  ctx.sound('BUTTON_2', { volume: 0.5 });
  startFall(ctx, section, p, color, stack, crushed);
  redrawStation(ctx, section);
  return true;
}

function resetStation(ctx, section) {
  const s = ctx.data.geo.sections[section];
  const st = ctx.data.state[section];
  if (!s || !st) return;
  if (st.fall) finishFall(ctx, st);
  if (st.dropsSinceReset > 0) st.resets += 1;
  st.dropsSinceReset = 0;
  st.cols = s.positions.map(() => []);
  st.next = 0;
  st.tube = s.tubeStart;
  st.busy = false;
  ctx.sound('CLICK_SUCCESS', { volume: 0.45 });
  const v = ctx.data.view[section];
  v.blocks.forEach((list) => list.forEach((b) => shatter(ctx, v, b)));
  v.blocks = s.positions.map(() => []);
  syncPlatforms(ctx);
  redrawStation(ctx, section);
}

function startFall(ctx, section, p, color, stack, crushed) {
  const s = ctx.data.geo.sections[section];
  const st = ctx.data.state[section];
  const v = ctx.data.view[section];
  const g = blockArt(ctx.PIXI, color);
  g.x = s.positions[p];
  g.y = s.mouthY + CELL;
  v.blockLayer.addChild(g);
  const before = st.cols[p].length;
  st.fall = {
    section,
    p,
    color,
    sprite: g,
    // Time-based, so a slow frame never stalls a drop.
    y0: g.y,
    v0: 0,
    t0: Date.now(),
    // First stop: the current top; a red then crushes the blue run and falls on.
    stopY: s.bases[p] - before * STEP + BLOCK_SINK,
    finalY: s.bases[p] - (stack.length - 1) * STEP + BLOCK_SINK,
    crushed,
    stack,
  };
}

/** Block gravity in px per ms² (about 1.1 px a frame², a quick drop). */
const FALL_G = 0.004;

function stepFall(ctx, st) {
  const f = st.fall;
  const t = Date.now() - f.t0;
  f.sprite.y = Math.min(f.y0 + f.v0 * t + 0.5 * FALL_G * t * t, f.stopY);
  if (f.sprite.y < f.stopY) return;
  if (f.crushed && f.stopY !== f.finalY) {
    // Crush the blue run under the red block.
    const v = ctx.data.view[f.section];
    const list = v.blocks[f.p];
    for (let n = 0; n < f.crushed; n++) {
      const b = list.pop();
      if (b) shatter(ctx, v, b);
    }
    ctx.sound('CRUSHER_IMPACT', { volume: 0.5 });
    f.v0 = 0.35 * (f.v0 + FALL_G * t);
    f.y0 = f.stopY;
    f.t0 = Date.now();
    f.stopY = f.finalY;
    return;
  }
  finishFall(ctx, st);
}

function finishFall(ctx, st) {
  const f = st.fall;
  if (!f) return;
  st.fall = null;
  const v = ctx.data.view[f.section];
  if (f.crushed && v.blocks[f.p].length > f.stack.length - 1) {
    const list = v.blocks[f.p];
    while (list.length > f.stack.length - 1) shatter(ctx, v, list.pop());
  }
  f.sprite.y = f.finalY;
  v.blocks[f.p].push(f.sprite);
  st.cols[f.p] = f.stack;
  st.busy = false;
  ctx.sound('ITEM_DROP', { volume: 0.45 });
  syncPlatforms(ctx);
  redrawStation(ctx, f.section);
}

function shatter(ctx, v, sprite) {
  if (!sprite || sprite.destroyed) return;
  sprite.shatterAt = Date.now();
  v.shards.push(sprite);
}

function syncPlatforms(ctx) {
  const list = ctx.engine.platforms;
  const cols = ctx.data.state.map((st) => st.cols);
  if (list) {
    const keep = list.filter((p) => !String(p.id).startsWith('mb_col_'));
    list.length = 0;
    list.push(...keep, ...columnPlatforms(ctx.data.geo, cols));
  }
  syncColumnTargets(ctx);
}

/** Every standing column answers "Reset" (a way out of a self-made pit). */
function syncColumnTargets(ctx) {
  const g = ctx.data.geo;
  const map = ctx.data.columnTargets;
  g.sections.forEach((s, i) => {
    ctx.data.state[i].cols.forEach((stack, p) => {
      const key = `${i}_${p}`;
      const t = map[key];
      if (!stack.length) {
        if (t) {
          ctx.unregister(t);
          if (t.sprite && !t.sprite.destroyed) t.sprite.destroy();
          delete map[key];
        }
        return;
      }
      const top = columnTop(s, p, stack);
      if (t && t.mbColumn.top === top) return;
      if (t) {
        ctx.unregister(t);
        if (t.sprite && !t.sprite.destroyed) t.sprite.destroy();
      }
      const hit = new ctx.PIXI.Graphics();
      hit.rect(-CELL / 2, top - s.bases[p], CELL, s.bases[p] - top).fill({ color: 0xffffff, alpha: 0.001 });
      hit.x = s.positions[p];
      hit.y = s.bases[p];
      map[key] = ctx.register({ classId: 'mental_block_blocks', label: 'Blocks', subtitle: 'Dropped from the tube', sprite: hit, mbColumn: { section: i, pos: p, top } });
    });
  });
}

function redrawStation(ctx, i) {
  const s = ctx.data.geo.sections[i];
  const st = ctx.data.state[i];
  const v = ctx.data.view[i];
  if (!s || !st || !v) return;
  v.tubeX = s.positions[st.tube];
  v.arrows.forEach((a, p) => {
    a.visible = p !== st.tube;
  });
  v.glow.x = s.positions[st.tube];
  v.glow.y = s.bases[st.tube] + 1;
  // Nothing left to drop: no light falls, and only Glitch's pool on the floor stays.
  const land = landingY(s, st);
  v.landing.visible = land != null;
  v.beam.visible = land != null;
  if (land != null) {
    v.beam.x = v.landing.x = v.glow.x;
    v.beam.y = v.landing.y = land;
    v.beam.height = Math.max(1, land - s.mouthY);
  }
  // The Limit panel: the count, and the blocks left in the queue box, in rows.
  v.count.text = String(s.queue.length - st.next);
  for (const c of v.strip.removeChildren()) c.destroy?.();
  const [bx, bFoot, bw, bh] = s.limit.box;
  const chip = 24;
  const pitch = 27;
  const perRow = Math.max(1, Math.floor((bw - 8) / pitch));
  const rows = Math.ceil(s.queue.length / perRow);
  s.queue.slice(st.next).forEach((c, k) => {
    const row = Math.floor(k / perRow);
    const inRow = Math.min(perRow, s.queue.length - row * perRow);
    const g = blockArt(ctx.PIXI, c, chip);
    g.x = bx + ((k % perRow) - (inRow - 1) / 2) * pitch;
    g.y = bFoot - bh / 2 + (row - (rows - 1) / 2) * 30 + chip / 2;
    v.strip.addChild(g);
  });
  // #1577: the tube's stops under the count, clear of the words and the box; the current one amber.
  const m = v.map;
  m.clear();
  const span = 56;
  const x1 = s.positions[0];
  const x2 = s.positions[s.positions.length - 1];
  const [cx, cy] = s.limit.count;
  const y = cy + s.limit.size[1] * 0.62;
  s.positions.forEach((x, p) => {
    const mx = cx - span / 2 + ((x - x1) / (x2 - x1 || 1)) * span;
    if (p === st.tube) m.rect(mx - 4, y - 2, 8, 4).fill(MAP_STOP_LIT);
    else m.rect(mx - 3, y - 1.5, 6, 3).fill(MAP_STOP_DIM);
  });
}

function animateViews(ctx, now) {
  const t = now / 1000;
  ctx.data.view.forEach((v) => {
    v.tubeShown += (v.tubeX - v.tubeShown) * 0.15;
    for (const t of v.tubePieces) t.d.x = t.x + v.tubeShown - v.tubeHome;
    v.glow.alpha = 0.75 + Math.sin(t * 3) * 0.2;
    v.landing.alpha = v.beam.alpha = 0.85 + Math.sin(t * 3) * 0.15;
    v.shards = v.shards.filter((b) => {
      if (!b || b.destroyed) return false;
      const age = (now - b.shatterAt) / 320;
      if (age >= 1) {
        b.destroy();
        return false;
      }
      b.alpha = 1 - age;
      b.scale.set(1 + age * 0.35);
      return true;
    });
  });
  for (const d of ctx.data.demos || []) d.tick?.(now);
  if (ctx.data.beam) ctx.data.beam.alpha = ctx.data.phase === 'beam' ? 0.75 + Math.sin(t * 9) * 0.2 : 0.18 + Math.sin(t * 2) * 0.08;
}

/* ------------------------------------------------------------------ */
/* Ledges, evaluation, exit                                             */
/* ------------------------------------------------------------------ */

function checkLedges(ctx) {
  const p = ctx.player;
  const g = ctx.data.geo;
  g.sections.forEach((s, i) => {
    const st = ctx.data.state[i];
    if (st.cleared) return;
    if (p.x >= s.cliff.x + 8 && p.x <= s.cliff.end && Math.abs(p.y - lineYAt(s.plateau, p.x)) < 6) {
      st.cleared = true;
      ctx.sound('CLICK_SUCCESS', { volume: 0.5 });
      if (g.stage === 'mb2') showEvaluation(ctx, i);
    }
  });
}

/** Mental Block 2's Evaluation board over each ledge (the layout's frame): its word, then the grade and the pay. */
function makeEvalBoard(ctx, s) {
  const { PIXI, kit } = ctx;
  const c = new PIXI.Container();
  c.addChild(writing(ctx, ['Evaluation'], s.board.x, s.board.y, 30, 0, YELLOW));
  const grade = kit.label(PIXI, '', s.board.x, s.board.y + 40, { size: 17, fill: 0xffffff });
  const pay = kit.label(PIXI, '', s.board.x, s.board.y + 68, { size: 17, fill: 0xffffff });
  c.addChild(grade, pay);
  ctx.add(c, 8);
  return { grade, pay };
}

function showEvaluation(ctx, i) {
  const st = ctx.data.state[i];
  const s = ctx.data.geo.sections[i];
  st.grade = gradeFor(st.resets);
  const board = ctx.data.evalBoards[i];
  if (board) {
    board.grade.text = st.grade;
    board.pay.text = `+${EVAL_CURRANTS} currants`;
  }
  const pc = ctx.engine.pc;
  if (pc) {
    pc.currants = (Number(pc.currants) || 0) + EVAL_CURRANTS;
    noteCurrants(pc, EVAL_CURRANTS, 'quest', { l: 'Mental Block' });
  }
  ctx.engine.updateHud?.();
  ctx.floatText(s.board.x, s.board.y - 60, `+${EVAL_CURRANTS} currants`, '#ffe680');
  ctx.sound('QUOIN_CURRANTS', { volume: 0.45 });
}

function makeEnd(ctx) {
  const { PIXI, kit } = ctx;
  const g = ctx.data.geo;
  const end = g.end;
  if (end.kind === 'teleporter') {
    // The pad (hover_platform), the door and its ledge are the layout's. The recovered Teleporter_Beam (550 x 1058,
    // its foot at y 1020) rises from the pad to the ledge, faint until it carries you up.
    const beam = new PIXI.Sprite(textureFromUrl(`${ART}Teleporter_Beam.webp`));
    beam.anchor.set(0.5, 1020 / 1058);
    beam.scale.set((end.floorY + 4 - end.ledgeY) / 990);
    beam.x = end.padX;
    beam.y = end.floorY + 4;
    beam.alpha = 0.2;
    ctx.add(beam, 7);
    ctx.data.beam = beam;
    ctx.add(writing(ctx, ['You done', 'did it!'], end.words[0], end.words[1], 34, 43, YELLOW), 9);
    const hit = new PIXI.Graphics();
    hit.rect(-60, -90, 120, 90).fill({ color: 0xffffff, alpha: 0.001 });
    hit.x = end.padX;
    hit.y = end.floorY;
    ctx.data.endTarget = ctx.register({ classId: 'mental_block_teleporter', label: 'Teleporter', subtitle: 'The way out', sprite: hit });
  } else {
    const hit = new PIXI.Graphics();
    hit.rect(-50, -130, 100, 130).fill({ color: 0xffffff, alpha: 0.001 });
    hit.x = end.x;
    hit.y = end.y;
    ctx.data.endTarget = ctx.register({ classId: 'puzzle_exit_door', label: 'Exit', subtitle: 'The way out', sprite: hit });
  }
  void kit;
}

function checkEnd(ctx) {
  const g = ctx.data.geo;
  const p = ctx.player;
  if (ctx.data.phase !== 'play' || g.end.kind !== 'teleporter') return;
  if (Math.abs(p.x - g.end.padX) < 34 && Math.abs(p.y - g.end.floorY) < 4) startBeam(ctx);
}

function useExit(ctx) {
  const g = ctx.data.geo;
  if (ctx.data.phase !== 'play') return;
  if (g.end.kind === 'teleporter') {
    if (!ctx.near(g.end.padX, g.end.floorY, 120)) {
      ctx.toast('Walk onto the teleporter first.', 1800);
      return;
    }
    startBeam(ctx);
    return;
  }
  if (!ctx.near(g.end.x, g.end.y, 140)) {
    ctx.toast('Walk up to the door first.', 1800);
    return;
  }
  finish(ctx);
}

function startBeam(ctx) {
  const g = ctx.data.geo;
  ctx.data.phase = 'beam';
  ctx.data.beamFrom = Date.now();
  ctx.place(g.end.padX, g.end.floorY - 2);
  ctx.sound('ACTIVATE_GAME_TELEPORTER', { volume: 0.6 });
}

function stepBeam(ctx) {
  const g = ctx.data.geo;
  const t = Math.min(1, (Date.now() - ctx.data.beamFrom) / 1300);
  const y = g.end.floorY - (g.end.floorY - g.end.ledgeY) * (t * t * (3 - 2 * t));
  const p = ctx.player;
  p.x = g.end.padX;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  animateViews(ctx, Date.now());
  if (t >= 1) finish(ctx);
}

async function finish(ctx) {
  if (ctx.data.phase === 'done') return;
  ctx.data.phase = 'done';
  ctx.progress('solved_puzzle');
  ctx.solve();
  ctx.engine.playEmotion?.('happy');
  ctx.sound('DOOR_OPEN', { volume: 0.6 });
  await ctx.wait(700);
  // #674: out by the exit door, a door move (main.js 1172-1182), not a teleport.
  ctx.leave({ transition: ctx.fx(), via: 'door' });
}

/**
 * #1100 Climb out (ours; Austin 2026-12-08). In the footage a station's only reset is the corridor's
 * Reset button, out of reach from a pocket, and the source's only other way out is the "Are you
 * stuck?" exit prompt, which leaves the level; the remake's Reset on a block clears the station's
 * blocks. A missed step jump into a pocket the blocks leave (pocketAt) gets an offer to climb out: back
 * to the start of the station, the blocks left where they are. Reset stays the fresh start.
 */
export const CLIMB_OUT_TEXT = "You're boxed in. Climb out to the start of this station? Your blocks stay where they are.";
export const CLIMB_OUT_TIP = 'Back to the start of this station, blocks kept';
const POCKET_TEXT = 'Boxed in? Click a block and choose Climb out, or Reset to start over.';
/** Ms in a pocket before the offer appears (a jump that lands back in it keeps the count). */
export const POCKET_OFFER_MS = 1200;

/** The pocket the avatar is in now ({ section, x1, x2, y, id }), or null. */
function playerPocket(ctx) {
  const g = ctx.data.geo;
  const p = ctx.player;
  if (!g || !p || ctx.data.phase !== 'play') return null;
  const i = currentSection(ctx);
  // Stuck press 13: a cleared station's pocket too (back for its quoins after the ledge, a missed step).
  if (i < 0 || !ctx.data.state[i]) return null;
  const got = pocketAt(g.sections[i], ctx.data.state[i].cols, p.x, p.y);
  return got ? { section: i, ...got } : null;
}

/** Where Climb out puts the avatar: the ground just before the station's ladder (its QA start). */
export function stationStart(sec) {
  return { ...sec.start };
}

function climbOut(ctx) {
  const pocket = playerPocket(ctx);
  if (!pocket) return false;
  const at = stationStart(ctx.data.geo.sections[pocket.section]);
  ctx.place(at.x, at.y - 2);
  ctx.data.pocket = null;
  ctx.data.climbOuts = (ctx.data.climbOuts || 0) + 1;
  ctx.sound('CLICK_SUCCESS', { volume: 0.45 });
  return true;
}

function checkPocket(ctx, now) {
  const pocket = playerPocket(ctx);
  const was = ctx.data.pocket;
  if (!pocket) {
    ctx.data.pocket = null;
    return;
  }
  if (!was || was.section !== pocket.section || was.id !== pocket.id) {
    ctx.data.pocket = { ...pocket, since: now, offered: false };
    return;
  }
  if (was.offered || ctx.data.prompting || now - was.since < POCKET_OFFER_MS) return;
  was.offered = true;
  ctx.data.prompting = true;
  ctx.prompt({
    text: CLIMB_OUT_TEXT,
    iconButtons: true,
    choices: [
      { label: 'Climb out', value: 'climb' },
      { label: 'Not now', value: 'no' },
    ],
  }).then((choice) => {
    ctx.data.prompting = false;
    if (choice === 'climb') climbOut(ctx);
  });
}

function maybePromptStuck(ctx, now) {
  if (ctx.data.phase !== 'play' || ctx.data.prompting || now < ctx.data.promptAt) return;
  if (ctx.dialogOpen?.() || ctx.cardOpen?.()) return;
  ctx.data.prompting = true;
  // G304: instances_show_exit_prompt (inc_instances.js 322-344) is a prompts_add with
  // icon_buttons and no timeout: the bottom-right prompt stack, not the card.
  askWhetherStuck((opts) => ctx.prompt(opts)).then((choice) => {
    ctx.data.prompting = false;
    if (choice === 'yes') ctx.leave({ transition: ctx.fx() });
    else if (choice === 'never') ctx.data.promptAt = Infinity;
    else {
      const ms = stuckAgainMs(ctx.data);
      ctx.data.stuckNoes = (ctx.data.stuckNoes || 0) + 1;
      ctx.data.promptAt = Date.now() + (ctx.stuckPromptMs?.(ms) ?? ms);
    }
  });
}

/* ------------------------------------------------------------------ */
/* Billboards with demo buttons                                         */
/* ------------------------------------------------------------------ */

function demoButton(ctx, parent, x, y, onPress, label = 'Demo Button') {
  const { PIXI } = ctx;
  const spr = new PIXI.Sprite(ctx.data.outTex);
  spr.anchor.set(0.5, 0.5);
  spr.scale.set(0.62);
  spr.x = x;
  spr.y = y;
  parent.addChild(spr);
  const hit = new PIXI.Graphics();
  hit.circle(0, 0, 18).fill({ color: 0xffffff, alpha: 0.001 });
  hit.x = parent.x + x;
  hit.y = parent.y + y;
  const demo = {
    press() {
      spr.texture = ctx.data.inTex;
      setTimeout(() => {
        if (!spr.destroyed) spr.texture = ctx.data.outTex;
      }, 240);
      ctx.sound('BUTTON_2', { volume: 0.4 });
      onPress();
    },
  };
  ctx.register({ classId: 'mental_block_demo_button', label, subtitle: 'Try it', sprite: hit, mbDemo: demo });
  return demo;
}

/** A tiny falling-block demo: blocks drop onto a column inside a billboard. */
/** A tiny falling-block demo: blocks `size` px wide, stepping `pitch`, drop onto a column on a board. */
function miniColumn(ctx, parent, x, floorY, size = 22, pitch = Math.round(size * 0.9)) {
  const { PIXI } = ctx;
  const layer = new PIXI.Container();
  layer.x = x;
  layer.y = floorY;
  parent.addChild(layer);
  const col = { stack: [], sprites: [], falling: null, layer };
  col.set = (colors) => {
    for (const s of col.sprites) s.destroy();
    col.sprites = colors.map((c, k) => {
      const g = blockArt(PIXI, c, size);
      g.y = -k * pitch;
      layer.addChild(g);
      return g;
    });
    col.stack = [...colors];
  };
  col.drop = (color, fromY = -110) => {
    if (col.falling) return;
    const g = blockArt(PIXI, color, size);
    g.y = fromY;
    layer.addChild(g);
    const { stack, crushed } = dropOnto(col.stack, color);
    col.falling = { g, vy: 0, stopY: -col.stack.length * pitch, finalY: -(stack.length - 1) * pitch, crushed, stack };
  };
  col.tick = () => {
    const f = col.falling;
    if (!f) return;
    f.vy = Math.min(9, f.vy + 0.6);
    f.g.y += f.vy;
    if (f.g.y < f.stopY) return;
    if (f.crushed && f.stopY !== f.finalY) {
      for (let n = 0; n < f.crushed; n++) col.sprites.pop()?.destroy();
      f.stopY = f.finalY;
      f.vy = 0;
      return;
    }
    f.g.y = f.finalY;
    col.sprites.push(f.g);
    col.stack = f.stack;
    col.falling = null;
  };
  return col;
}

/**
 * The boards' faces and frames are the layout's (frame_cutout over square_equilateral_01a_arbito_Transparency);
 * their words, pictures and demo buttons stand where the pictures show them (mackenzie's, and cleops' Mental Block 10
 * with the demo pressed).
 */
function makeIntro(ctx, intro) {
  const { PIXI } = ctx;
  ctx.data.demos = [];
  const c = ctx.add(new PIXI.Container(), 4);
  if (intro.kind === 'block_drop') {
    c.addChild(writing(ctx, ['BLOCK DROP'], 277, 108, 36, 0, YELLOW));
    c.addChild(writing(ctx, ['arrows indicate where', 'tube can move to'], 139, 157.5, 16, 23));
    const tube = tubeArt(PIXI, 30);
    tube.x = 179;
    tube.y = 290;
    c.addChild(tube);
    const arrow = arrowArt(PIXI, 100, 267, 30);
    c.addChild(arrow);
    c.addChild(writing(ctx, ['moves the', 'block-dropping tube'], 137, 320.5, 16, 21));
    c.addChild(writing(ctx, ['drops a block', 'from tube'], 407, 320.5, 16, 21));
    const stackLabel = writing(ctx, ['blue blocks', 'can stack on', 'top of each', 'other'], 407, 179.5, 16, 22.3);
    stackLabel.visible = false;
    c.addChild(stackLabel);
    c.addChild(poolArt(PIXI, 407, 287, 64));
    const col = miniColumn(ctx, c, 407, 290, 34, 31);
    let at = 0;
    const spots = [179, 100];
    demoButton(ctx, c, 139, 358, () => {
      at = (at + 1) % 2;
      tube.x = spots[at];
      arrow.x = spots[1 - at];
    }, 'Tube Mover (demo)');
    demoButton(ctx, c, 409, 359, () => {
      stackLabel.visible = true;
      if (col.stack.length >= 2) col.set([]);
      col.drop(B, -80);
    }, 'Block Dropper (demo)');
    ctx.data.demos.push(col);
  } else {
    c.addChild(writing(ctx, ['Facts about Blocks'], 314, 332, 30, 0, YELLOW));
    const xs = [160, 320, 479];
    c.addChild(writing(ctx, ['Blue blocks', 'stack on', 'everything.'], xs[0], 396, 16, 22.5));
    c.addChild(writing(ctx, ['Red blocks', 'stack on', 'red blocks.'], xs[1], 396, 16, 22.5));
    c.addChild(writing(ctx, ['Red blocks', 'crushes', 'blue blocks.'], xs[2], 396, 16, 22.5));
    for (const x of [145, 181, 320, 479]) c.addChild(poolArt(PIXI, x, 516, 40));
    miniColumn(ctx, c, 145, 517, 22).set([B, B]);
    miniColumn(ctx, c, 181, 517, 22).set([R, B]);
    miniColumn(ctx, c, 320, 517, 22).set([R, R]);
    const crush = miniColumn(ctx, c, 479, 517, 22);
    crush.set([B]);
    demoButton(ctx, c, 479, 540, () => {
      if (crush.stack[crush.stack.length - 1] === R) crush.set([B]);
      else crush.drop(R, -80);
    }, 'Block Dropper (demo)');
    ctx.data.demos.push(crush);
  }
}

/** Mental Block's CAUTION board (the amber pane), its demo red block crushing two blue ones. */
function makeCaution(ctx) {
  const { PIXI } = ctx;
  const c = ctx.add(new PIXI.Container(), 4);
  c.addChild(writing(ctx, ['CAUTION'], 1888, 192, 34, 0, YELLOW));
  for (const x of [1770, 2003]) c.addChild(writing(ctx, ['\\\\\\'], x, 190, 34, 0, 0x000000));
  c.addChild(writing(ctx, ['red blocks destroy', 'blue blocks', 'below it'], 1832, 267, 17, 23));
  c.addChild(poolArt(PIXI, 1958, 341, 64));
  const col = miniColumn(ctx, c, 1958, 344, 34, 31);
  col.set([B, B]);
  demoButton(ctx, c, 1832, 330, () => {
    if (col.stack[col.stack.length - 1] === R) col.set([B, B]);
    else col.drop(R, -100);
  }, 'Block Dropper (demo)');
  ctx.data.demos.push(col);
}

export const MENTAL_BLOCK_FACTS = Object.freeze({ CELL, STEP, MAX_STACK, REACH, BLOCK_SINK });
