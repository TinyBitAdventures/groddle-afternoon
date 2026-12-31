/**
 * An Old Fashioned B&E (quests/btc_room_3.js + btc_room_3_reminisce.js):
 * B.T.C Room #3.
 *
 * Source: onStarted makes a private copy of LHF3NS7UR1C3C52 ("B.T.C Room #3",
 * hub 139 in inc_data_maps_prod.js) with a 5 * 60 second exit delay and
 * preserve_links; leaving before the end fails the quest (onExitLocation ->
 * failQuest + instances_exit). The one requirement is the
 * `instance_exit_via_door` flag ("Reach the Exit"); first run pays 500 iMG,
 * 500 currants and 50 Ti favor, the reminisce 350 / 200 / 20. The template
 * and its wall_button event scripts are not in the locations dump.
 *
 * The room as players' pictures have it (research/eleven-snaps/Quest Locations: mackenzie's B.T.C Room #3 and cleops'
 * six, reference only), 1500 x 1500 at 1:1, drawn from Tiny Speck's own pieces (tile-puzzle-art.js, tools/room-pieces):
 * a pale lab with a white pipe, a ladder up two hazard-trimmed ledges past three wall screens, a red wall button under
 * each, and one gold-framed teal shaft three tiles high. A tile is a grid of glowing cyan bars, 3 cells across and 2
 * high (a bar is a floor you can't jump up through, or a wall), and the screen beside it shows the tile in small. You
 * walk in at the shaft's foot from the left floor, climb it cell by cell (116 px, under Glitch's own 142 px jump) and
 * leave at its top right onto the ledge with the glowing "end" box. Under that ledge is the room with the EXIT door:
 * the quoins are down there, and four ledges climb back up to the end ledge.
 *
 * The pictures show the maze as you arrive (mackenzie, cleops 1 and 2) and solved (cleops 3 to 6, and both Snaps). The
 * recording 8qWMCIV6bYE (reference only, 0:55 to 6:12) shows the rest: every button takes its tile round the same four
 * layouts in the same order, read off the wall screens (Austin 2026-12-30; items/wall_button.js: resetting mode, 1000 ms).
 * Of the 64 ways to set the three, only the solved one opens a way out (the tests try them all).
 * Also ours: the voice over the speakers reads the quest's own description (btc_room_3.js 2) and the end is remake copy
 * (G310), as the room's location events are lost; the "end" box is drawn (no piece of it survives); the quoins in the
 * room by the door (the pictures show the six in the shaft, cleops 2); the end ledge's lip stays shut until the voice
 * at the box is done, so the drop comes after it.
 * Kept from Austin's calls, and the pictures agree:
 * - 2026-12-19, quick fixes after #1576: the EXIT is Tiny Speck's sign_exit_starter_01a (starter.swf, 67x39 in
 *   GIFM4BD43383DKV.xml), left of the door at half its height, where players' Snaps show it
 *   (research/wayback/raw/snaps/btc_room_3/PHF624MH10D2RFE_135683-13b9ab5f5b_o.png); now at mackenzie's px.
 * - 2026-12-19, Explainer dec-19-rooms-vs-glitch call 6: the look follows the two Snaps (PHF624MH10D2RFE_135683-13b9ab5f5b_o.png
 *   and PUVDK6773BJ2RF3_146335-6ccdeaf091_o.png, this very room): thick glowing cyan bars in a deep teal shaft,
 *   gold-trimmed frames lit with dashes, ledges as slabs with grey tops, a dark rock band under the floor, a rocky
 *   ceiling and pale walls with light circuit lines and rivets. All of them are the pieces now.
 */

import { BODY_H, spawnQuoins, takeQuoins } from './puzzle-kit.js?v=8a1b3cc3';
import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { textureFromUrl } from '../textures.js?v=fd83a729';
import { measuredView } from '../measured-room.js?v=7f9b2b6e';
import { LAYOUT } from './tile-puzzle-art.js?v=e6bf4a0b';

const ART = 'assets/sprites/quest-rooms/tile_puzzle/';

export const W = 1500;
export const H = 1500;
/** The location's pc_scale (#2175): cleops' snaps measure 87 px against 126 at full size (0.69), matching Mental Block's 0.70. */
export const PC_SCALE = 0.7;
/** Glitch's own jump (room.clientJump; GSJS config_base.js `normal`): 142 px high. */
export const JUMP_RISE = 142;
/**
 * source: quests/btc_room_3.js onStarted 79 (and _reminisce 92): questInstanceLocation(..., 5*60, ...). That exit delay is the "Are you stuck?" prompt
 * (players/inc_instances.js 317-357), not a clock: the room stays open until you leave.
 */
export const EXIT_PROMPT_MS = 5 * 60 * 1000;
export const BUTTON_RESET_MS = 1000; // source: wall_button reset_timer
/**
 * How far a button is pressed from. Ours: with the middle and the bottom tile both on `dash3` the upper slab closes the only gap
 * under you, so a climb up to it can't come back down; the middle tile's button is in reach from the shaft's left wall there.
 */
export const BUTTON_REACH = 170;

/* ------------------------------------------------------------------ */
/* The maze (pure), measured off the pictures                           */
/* ------------------------------------------------------------------ */

/** The shaft's lines: X the bars' ends (its inner walls at 618 and 981), VX the upright bars, Y the bars (the walk lines). */
export const X = Object.freeze([618, 737, 857, 981]);
export const VX = Object.freeze([622, 737, 859, 975]);
export const Y = Object.freeze([588, 704, 820, 937, 1053, 1169, 1286]);
export const COLS = 3;
export const ROWS = 6; // cells; tile r is rows 2r and 2r + 1

/**
 * The four tile layouts the screens show, named for their glyphs. h: per level 0..2 of the tile (its top bar, middle,
 * bottom) the bars as [from line, to line] of X; v: per line of VX the upright bars as [from level, to level].
 */
export const PATTERNS = Object.freeze({
  dash3: { h: [[[1, 3]], [[0, 1], [2, 3]], [[1, 3]]], v: { 3: [[0, 2]] } },
  cT: { h: [[[1, 3]], [[0, 1]], [[0, 2]]], v: { 2: [[0, 1]], 0: [[1, 2]] } },
  cEq: { h: [[[0, 2]], [[1, 3]], [[0, 1], [2, 3]]], v: { 0: [[1, 2]], 3: [[1, 2]] } },
  eqParen: { h: [[[0, 1], [2, 3]], [[0, 1]], [[1, 3]]], v: { 3: [[0, 2]] } },
});
/** The order a button takes its tile through them (the recording: the middle one, 2:08 to 2:23, three times round). */
export const CYCLE = Object.freeze(['cT', 'cEq', 'dash3', 'eqParen']);
const cycleFrom = (name) => CYCLE.map((_, i) => CYCLE[(CYCLE.indexOf(name) + i) % CYCLE.length]);
/** r 0 the top tile; states: the cycle from the layout you arrive to; `open`: the one that lets you through. */
export const TILES = Object.freeze([
  { id: 't0', r: 0, states: cycleFrom('dash3'), open: 3 },
  { id: 't1', r: 1, states: cycleFrom('cT'), open: 3 },
  { id: 't2', r: 2, states: cycleFrom('cT'), open: 2 },
]);
/** The states a tile can be in. */
export const STATES = CYCLE.length;
/**
 * One answer, from the floor up. There are two: cT over cEq over eqParen, 6 presses, gets you out as well, with a running jump off
 * the bar under the way out (tests check that these two, and no other setting, do).
 */
export const SOLUTION = Object.freeze([...TILES].reverse().flatMap((t) => Array(t.open).fill(t.id)));

export const tileById = (id) => TILES.find((t) => t.id === id);
export const startStates = () => Object.fromEntries(TILES.map((t) => [t.id, 0]));
export const patternOf = (states, t) => t.states[(states?.[t.id] ?? 0) % STATES];

/** The bars a set of patterns (one per tile, top first) puts up: h { tile, yi, x1, x2, y } and v { tile, line, x, y1, y2 }. */
export function barsOf(patterns) {
  const h = [];
  const v = [];
  TILES.forEach((t, r) => {
    const P = PATTERNS[patterns[r]];
    P.h.forEach((segs, l) => {
      for (const [a, b] of segs) h.push({ tile: t.id, yi: 2 * r + l, x1: X[a], x2: X[b], y: Y[2 * r + l], a, b });
    });
    for (const [line, segs] of Object.entries(P.v)) {
      for (const [a, b] of segs) v.push({ tile: t.id, line: Number(line), x: VX[line], y1: Y[2 * r + a], y2: Y[2 * r + b], k1: 2 * r + a, k2: 2 * r + b });
    }
  });
  return { h, v };
}
export const patternsOf = (states) => TILES.map((t) => patternOf(states, t));

const slabCell = (k, c) => c === 1 && (k === 2 || k === 3);
function grid(patterns) {
  const { h, v } = barsOf(patterns);
  const hbar = (yi, c) => h.some((s) => s.yi === yi && s.a <= c && c < s.b);
  const vbar = (line, k) => v.some((s) => s.line === line && s.k1 <= k && k < s.k2);
  const floor = (k, c) => k === ROWS - 1 || hbar(k + 1, c) || slabCell(k, c);
  // The shaft's frames: the left one comes down to row 4 (the way in is under it), the right one from row 1.
  const wall = (line, k) => vbar(line, k) || (line === 0 && k <= 4) || (line === 3 && k >= 1);
  return { hbar, floor, wall };
}

/**
 * Moves between maze nodes: L the lab left of the shaft (floor, ledges, ladder and all three buttons), T<k>_<c> a cell you
 * can stand in (row k from the top, column c), E the end ledge. Walking off a cell's floor drops you to the first floor
 * under it; a jump goes up through a gap in the bar overhead and lands on a floor beside it (or on a slab right over it).
 */
export function mazeEdges(states) {
  const { hbar, floor, wall } = grid(Array.isArray(states) ? states : patternsOf(states));
  const settle = (k, c) => {
    while (!floor(k, c)) k++;
    return `T${k}_${c}`;
  };
  const out = [];
  if (!wall(0, ROWS - 1)) out.push(['L', `T${ROWS - 1}_0`], [`T${ROWS - 1}_0`, 'L']);
  for (let k = 0; k < ROWS; k++) {
    for (let c = 0; c < COLS; c++) {
      if (!floor(k, c)) continue;
      const n = `T${k}_${c}`;
      if (c < COLS - 1 && !wall(c + 1, k)) out.push([n, settle(k, c + 1)]);
      if (c > 0 && !wall(c, k)) out.push([n, settle(k, c - 1)]);
      if (k > 0 && !hbar(k, c)) {
        if (slabCell(k - 1, c)) out.push([n, `T${k - 1}_${c}`]);
        for (const c2 of [c - 1, c + 1]) {
          if (c2 < 0 || c2 >= COLS) continue;
          if (floor(k - 1, c2) && !wall(Math.max(c, c2), k - 1)) out.push([n, `T${k - 1}_${c2}`]);
        }
      }
      // Off the end of a bar and up through the gap beside it, onto a slab over that gap.
      for (const c2 of [c - 1, c + 1]) {
        if (k > 0 && slabCell(k - 1, c2) && !hbar(k, c2) && !wall(Math.max(c, c2), k)) out.push([n, `T${k - 1}_${c2}`]);
      }
      // From the row under the way out, up past an open top right cell onto the end ledge (the walker makes it from the middle too).
      if (k === 1 && !hbar(1, 2) && !wall(3, 0) && (c === 2 || (c === 1 && !wall(2, 1)))) out.push([n, 'E']);
      if (k === 0 && c === COLS - 1 && !wall(3, 0)) out.push([n, 'E'], ['E', n]);
    }
  }
  // Back in off the end ledge: down to the first floor under the top right cell.
  if (!wall(3, 0)) out.push(['E', settle(0, COLS - 1)]);
  return out;
}

export function reachable(states, from = 'L') {
  const edges = mazeEdges(states);
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length) {
    const n = queue.shift();
    for (const [a, b] of edges) {
      if (a === n && !seen.has(b)) {
        seen.add(b);
        queue.push(b);
      }
    }
  }
  return seen;
}

export const mazeSolved = (states) => reachable(states).has('E');

/** Fewest presses to open a way to E. Every button is on the lab's side (L), so each can always be pressed. */
export function fewestPresses(states0 = startStates()) {
  let best = -1;
  for (let m = 0; m < STATES ** TILES.length; m++) {
    const times = TILES.map((_, i) => Math.floor(m / STATES ** i) % STATES);
    const s = Object.fromEntries(TILES.map((t, i) => [t.id, ((states0[t.id] ?? 0) + times[i]) % STATES]));
    const n = times.reduce((a, b) => a + b, 0);
    if (mazeSolved(s) && (best < 0 || n < best)) best = n;
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* The rest of the room, measured (walk lines along the middle of a lit top) */
/* ------------------------------------------------------------------ */

/**
 * The lab's floor climbs to the shaft's floor, so you walk in (#2158). The recording 8qWMCIV6bYE (reference only,
 * reference-videos/sheets/btc3-01.jpg and btc3-02.jpg) has a player's feet at 1332 by the pipe (x 103), 1321 at x 302,
 * 1306 at x 499 and 1303 at x 540: a line up the drawn floor, from its front to its back edge. Its last bit, up over the
 * frame's edge (1301 at x 571 to 1286), is read between two frames. It was a flat 1333 before, a 47 px sill you had to jump.
 */
export const FLOOR_LINE = Object.freeze([[0, 1340], [560, 1302], [592, 1286]]);
export function floorAt(x) {
  let i = 1;
  while (i < FLOOR_LINE.length - 1 && x > FLOOR_LINE[i][0]) i++;
  const [[x1, y1], [x2, y2]] = [FLOOR_LINE[i - 1], FLOOR_LINE[i]];
  return Math.round(y1 + ((Math.min(x, x2) - x1) / (x2 - x1)) * (y2 - y1));
}
export const LEDGES = Object.freeze([
  { id: 'tp_ledge_u', x1: 316, x2: 592, y: 835 },
  { id: 'tp_ledge_l', x1: 316, x2: 592, y: 1056 },
]);
export const LADDER = Object.freeze({ id: 'tp_ladder', x: 405, top: 835, bottom: floorAt(405) });
/**
 * The shaft's frames, walls at their inner faces (flush with the bars' ends, so nothing slips up beside a bar): the left
 * one ends at 1168 over the way in, the right one starts at 709 under the way out. `step`: the shaft's floor's left edge.
 */
export const SHAFT = Object.freeze({ left: 617, right: 983, wayIn: 1168, wayOut: 709, ceiling: 582, step: 592, outer: 1001 });
export const SLABS = Object.freeze([
  { id: 'tp_slab_u', x1: 728, x2: 868, y: 934 },
  { id: 'tp_slab_l', x1: 720, x2: 872, y: 1052 },
]);
export const END_LEDGE = Object.freeze({ id: 'tp_end', x1: 982, x2: 1168, y: Y[1] });
export const END_BOX = Object.freeze({ x: 1075, y: Y[1] });
/** Shut until the voice at the end box is done (ours): the lip of the end ledge, over the room by the door. */
export const GATE = Object.freeze({ id: 'tp_gate', x: 1172, y: 560, h: Y[1] - 560 });
export const ROOM = Object.freeze({
  // From the right frame's outer face (SHAFT.outer), so nothing walks off them into the frame or the rock under it.
  floor: { id: 'tp_room_floor', x1: SHAFT.outer + 1, x2: W, y: 1253 },
  ledges: [
    { id: 'tp_room_r4', x1: SHAFT.outer + 1, x2: 1196, y: 1164 },
    { id: 'tp_room_r3', x1: 1236, x2: 1412, y: 1051 },
    { id: 'tp_room_r2', x1: SHAFT.outer + 1, x2: 1192, y: 932 },
    { id: 'tp_room_r1', x1: 1228, x2: W, y: 815 },
  ],
});
export const DOOR = Object.freeze({ x: 1446, y: 1253 });
/** cleops 2 stands here as the room starts. */
export const SPAWN = Object.freeze({ x: 107, y: floorAt(107) });
/** The red wall buttons under the screens (cleops 2), where you stand to press each, by tile. */
export const BUTTONS = Object.freeze({
  t0: { x: 529, y: 805, stand: LEDGES[0].y },
  t1: { x: 529, y: 1024, stand: LEDGES[1].y },
  t2: { x: 529, y: 1258, stand: floorAt(529) },
});
export const buttonSpot = (t) => ({ x: BUTTONS[t.id].x, y: BUTTONS[t.id].stand });

const decoById = (id) => {
  for (const l of LAYOUT.layers) for (const d of l.decos) if (d[7] === id) return d;
  return null;
};
/** The EXIT plate as the art has it (Austin 2026-12-19): centre x, y and its size. */
export const EXIT_SIGN = Object.freeze((() => {
  const d = decoById('exit_sign');
  return { deco: d[0], x: d[1], y: d[2] - d[4] / 2, w: d[3], h: d[4] };
})());

export function mazeQuoins() {
  // The six in the shaft are where cleops 2 has them, on the way up.
  const shaft = [[678, 657], [918, 780], [662, 880], [802, 1013], [670, 1128], [670, 1232]].map(([x, y], i) => ({ id: `q_${i}`, x, y, type: 'xp' }));
  // Ours: the room by the door, one on the floor and one over each ledge.
  const room = [
    { id: 'nc0', x: 1100, y: ROOM.floor.y - 45, type: 'currants' },
    { id: 'nc1', x: 1098, y: ROOM.ledges[0].y - 45, type: 'xp' },
    { id: 'nc2', x: 1324, y: ROOM.ledges[1].y - 45, type: 'mood' },
    { id: 'nc3', x: 1096, y: ROOM.ledges[2].y - 45, type: 'xp' },
    { id: 'nc4', x: 1364, y: ROOM.ledges[3].y - 45, type: 'energy' },
    { id: 'nc5', x: 1260, y: ROOM.floor.y - 45, type: 'currants' },
  ];
  return [...shaft, ...room];
}

/* ------------------------------------------------------------------ */
/* Lines and walls                                                      */
/* ------------------------------------------------------------------ */

/** Walk lines that never change; the shaft's ceiling holds a rising head. */
export function fixedPlatforms() {
  const p = [
    ...FLOOR_LINE.slice(1).map(([x2, y2], i) => ({ id: i ? 'tp_floor_up' : 'tp_floor', x1: FLOOR_LINE[i][0], y1: FLOOR_LINE[i][1], x2, y2 })),
    ...LEDGES.map((l) => ({ id: l.id, x1: l.x1, y1: l.y, x2: l.x2, y2: l.y })),
    { id: 'tp_shaft_floor', x1: SHAFT.step, y1: Y[6], x2: X[3], y2: Y[6] },
    ...SLABS.map((s) => ({ id: s.id, x1: s.x1, y1: s.y, x2: s.x2, y2: s.y })),
    { id: END_LEDGE.id, x1: END_LEDGE.x1, y1: END_LEDGE.y, x2: END_LEDGE.x2, y2: END_LEDGE.y },
    { id: ROOM.floor.id, x1: ROOM.floor.x1, y1: ROOM.floor.y, x2: ROOM.floor.x2, y2: ROOM.floor.y },
    ...ROOM.ledges.map((l) => ({ id: l.id, x1: l.x1, y1: l.y, x2: l.x2, y2: l.y })),
    // The frame's end over the way in, out to the upright bar beside it, so nobody slips up between the two.
    { id: 'tp_way_in_top', x1: SHAFT.step, y1: SHAFT.wayIn, x2: VX[0], y2: SHAFT.wayIn, pc_perm: 1 },
    { id: 'tp_ceiling', x1: SHAFT.step, y1: SHAFT.ceiling, x2: W, y2: SHAFT.ceiling, pc_perm: 1 },
  ];
  return p.map((q) => ({ ...q, style: 'invisible' }));
}

/** The bars up now: each a line solid both ways (pc_perm null), right up to the frames, so the gaps are the only way up. */
export function barPlatforms(states) {
  return barsOf(patternsOf(states)).h.map((b, i) => ({ id: `tp_bar_${b.tile}_${i}`, x1: b.a === 0 ? SHAFT.left : b.x1, y1: b.y, x2: b.b === COLS ? SHAFT.right : b.x2, y2: b.y, pc_perm: null, style: 'invisible', tile: b.tile }));
}

export const allPlatforms = (states) => [...fixedPlatforms(), ...barPlatforms(states)];

/** Source-shaped barriers ({ id, x, y, h, pc_perm }): every upright bar any state can raise (0 open, null solid), the frames, the gate. */
export function makeBarriers() {
  const out = [];
  const seen = new Set();
  for (const t of TILES) {
    t.states.forEach((pat, s) => {
      const patterns = TILES.map((q) => (q === t ? pat : q.states[0]));
      for (const b of barsOf(patterns).v.filter((q) => q.tile === t.id)) {
        const id = `tp_${t.id}_v${b.line}_${b.k1}_${b.k2}`;
        if (seen.has(id)) continue;
        seen.add(id);
        // From just under the line its top meets (feet standing on that line walk past it) to just under the next.
        out.push({ id, x: b.x, y: b.y1 + 2, h: b.y2 - b.y1 + 3, pc_perm: null, tile: t.id, line: b.line, k1: b.k1, k2: b.k2 });
      }
    });
  }
  out.push({ id: 'tp_frame_left', x: SHAFT.left, y: SHAFT.ceiling - 40, h: SHAFT.wayIn - SHAFT.ceiling + 40, pc_perm: null, fixed: true });
  // Its outer face, on the lab's side (#2158): the feet are held 8 px past a bar's end, which is out through the frame, so a jump
  // a little over 142 px (Jump III, Spinach) landed on the end of the bar over the door and hung there against the frame.
  out.push({ id: 'tp_frame_left_out', x: SHAFT.step, y: SHAFT.ceiling - 40, h: SHAFT.wayIn - SHAFT.ceiling + 40, pc_perm: null, fixed: true });
  out.push({ id: 'tp_step', x: SHAFT.step, y: Y[6], h: H - Y[6], pc_perm: null, fixed: true });
  out.push({ id: 'tp_frame_right', x: SHAFT.right, y: SHAFT.wayOut, h: Y[6] - SHAFT.wayOut + 20, pc_perm: null, fixed: true });
  // Its outer face, on the room's side: the bars' ends poke through the frame, and nobody perches on them from there.
  out.push({ id: 'tp_frame_right_out', x: SHAFT.outer, y: SHAFT.wayOut + 3, h: Y[6] - SHAFT.wayOut + 3, pc_perm: null, fixed: true });
  out.push({ id: GATE.id, x: GATE.x, y: GATE.y, h: GATE.h, pc_perm: null, gate: true });
  return out;
}

export function syncBarriers(barriers, states, gateOpen = false) {
  const up = barsOf(patternsOf(states)).v;
  for (const b of barriers) {
    if (b.gate) b.pc_perm = gateOpen ? 0 : null;
    if (!b.tile) continue;
    b.pc_perm = up.some((q) => q.tile === b.tile && q.line === b.line && q.k1 === b.k1 && q.k2 === b.k2) ? null : 0;
  }
  return barriers;
}

/** Where the avatar is in maze terms. */
export function nodeAt(x, y) {
  if (x < SHAFT.left) return 'L';
  if (x > SHAFT.right) return y <= SHAFT.wayOut ? 'E' : 'room';
  const c = x < X[1] ? 0 : x < X[2] ? 1 : 2;
  let k = 0;
  while (k < ROWS - 1 && y > Y[k + 1] + 4) k++;
  return `T${k}_${c}`;
}

/** The ids of a tile's bars and glyph pieces for one of its states, as the art has them. */
export function pieceIds(tileId, state) {
  const r = tileById(tileId).r;
  const out = [];
  for (const l of LAYOUT.layers) for (const d of l.decos) if (d[7] && (d[7].startsWith(`b${r}_${state}_`) || d[7].startsWith(`g${r}_${state}_`))) out.push(d[7]);
  return out;
}

/* ------------------------------------------------------------------ */
/* Room                                                                 */
/* ------------------------------------------------------------------ */

// quests/btc_room_3.js 2 desc.
export const INTRO = [
  { text: 'Solve the maze using the ladders and buttons.', response: 'Click anywhere…' },
  { text: 'Piece of Cheesecake! Okay, I lied about the cake …', response: 'Click anywhere…' },
];
// Remake copy (G310).
export const OUTRO = [
  { text: 'Maze solved. Drop down for your quoins, then take the EXIT.', response: 'Click anywhere…' },
];

/** The glowing "end" box over the end ledge (no piece of it survives; sized to mackenzie's picture). */
function drawEndBox(PIXI, kit) {
  const c = new PIXI.Container();
  const g = new PIXI.Graphics();
  g.roundRect(-40, -99, 80, 80, 6).fill({ color: 0xe9ffb8, alpha: 0.22 });
  g.rect(-34, -93, 68, 68).stroke({ width: 4, color: 0xd7f59a, alpha: 0.95 });
  g.rect(-28, -87, 56, 56).stroke({ width: 2, color: 0xf8ffe0, alpha: 0.9 });
  c.addChild(g);
  c.addChild(kit.label(PIXI, 'end', 0, -59, { size: 17, fill: 0xf3ffd6, stroke: { color: 0x9ab85a, width: 3 } }));
  c.x = END_BOX.x;
  c.y = END_BOX.y;
  return c;
}

/** Show each tile's pieces for the state it is in. */
function showTiles(ctx) {
  const pieces = ctx.data.pieces;
  if (!pieces?.size) return;
  for (const t of TILES) {
    const now = (ctx.data.states?.[t.id] ?? 0) % STATES;
    for (let s = 0; s < STATES; s++) {
      for (const id of pieceIds(t.id, s)) {
        const v = pieces.get(id);
        if (v) v.visible = s === now;
      }
    }
  }
}

function syncWorld(ctx) {
  const list = ctx.engine.platforms;
  if (list) {
    const keep = list.filter((p) => !String(p.id).startsWith('tp_'));
    list.length = 0;
    list.push(...keep, ...allPlatforms(ctx.data.states));
  }
  syncBarriers(ctx.engine.street?.barriers || ctx.data.barriers, ctx.data.states, ctx.data.gateOpen);
  showTiles(ctx);
}

/**
 * The tiles of a run held at a party and kept by a reload there (quest-instances-feature resumeHeldSave), or null when
 * they are not this room's: before 2026-12-29 the room had six turning tiles (`rots`), and its spots mean nothing here.
 */
export function heldStates(data) {
  const s = data?.states;
  if (!s || data.rots || Object.keys(s).length !== TILES.length) return null;
  return TILES.every((t) => Number.isInteger(s[t.id]) && s[t.id] >= 0 && s[t.id] < STATES) ? { ...s } : null;
}
/** What the room opens with: the start, or a held run as it was (a voice cut off at the box starts over, an open gate stays open). */
export function openState(data) {
  const states = heldStates(data);
  if (!states) return { states: startStates(), phase: 'intro', gateOpen: false, presses: [], got: [] };
  const gateOpen = data.phase === 'drop' || data.phase === 'done';
  const phase = gateOpen ? 'drop' : data.phase === 'maze' || data.phase === 'outro' ? 'maze' : 'intro';
  return { states, phase, gateOpen, presses: data.presses || [], got: data.got || [] }; // got: quoins taken, by id
}

export const room = {
  id: 'tile_puzzle',
  title: 'B.T.C Room #3',
  kicker: 'Solve the maze',
  icon: 'assets/sprites/icons/cheese.webp',
  theme: 'lab',
  // G315: B.T.C Room #3's hub, 'Fireflex 3000 Lab' (inc_data_maps_prod.js 1253, 18097-18099).
  hubName: 'Fireflex 3000 Lab',
  durationMs: 0,
  exitPromptMs: EXIT_PROMPT_MS, // "Are you stuck?" after 5 * 60 (runtime maybeAskStuck)
  leaveText: 'Sneak out before you reach the exit? The quest will fail.',
  travelText: 'Reach the exit, or use Leave.',
  clientJump: true,
  pcScale: PC_SCALE,

  build(ctx) {
    const { kit } = ctx;
    Object.assign(ctx.data, openState(ctx.data));
    ctx.data.barriers = syncBarriers(makeBarriers(), ctx.data.states, ctx.data.gateOpen);
    const view = measuredView(ctx.engine, LAYOUT, { tsid: 'tile_puzzle', label: 'B.T.C Room #3' });
    // A scene built without the street renderer (as the trap sweep builds it) has no named pieces.
    ctx.data.pieces = view.decoViews instanceof Map ? view.decoViews : new Map();
    showTiles(ctx);
    view.addChild(drawEndBox(ctx.PIXI, kit));
    return {
      label: 'B.T.C Room #3',
      width: W,
      height: H,
      background: view,
      platforms: allPlatforms(ctx.data.states),
      walls: [{ id: LADDER.id, ...kit.ladder(LADDER.x, LADDER.top - 24, LADDER.bottom) }],
      barriers: ctx.data.barriers,
      spawn: SPAWN,
    };
  },

  /** Back from a party after a reload: the spot you left, or the start when the room has changed since. */
  heldSpot(held) {
    return heldStates(held?.data) ? { x: held.x, y: held.y } : { ...SPAWN };
  },

  enter(ctx) {
    const { PIXI } = ctx;
    ctx.data.buttons = {};
    for (const t of TILES) {
      const spot = BUTTONS[t.id];
      const c = new PIXI.Container();
      const out = new PIXI.Sprite(textureFromUrl(`${ART}wall_button_lockOut.webp`));
      const pressed = new PIXI.Sprite(textureFromUrl(`${ART}wall_button_lockIn.webp`));
      for (const s of [out, pressed]) {
        s.anchor.set(0.5, 0.5);
        s.scale.set(0.65); // the pictures' button is 22 px across
        c.addChild(s);
      }
      pressed.visible = false;
      c.x = spot.x;
      c.y = spot.y;
      const target = ctx.register({ classId: 'wall_button', label: 'Wall Button', subtitle: 'Press', sprite: c, tpTile: t.id });
      ctx.data.buttons[t.id] = { target, out, pressed, until: 0 };
    }
    const doorHit = new PIXI.Graphics();
    doorHit.rect(-54, -176, 108, 176).fill({ color: 0xffffff, alpha: 0.001 });
    doorHit.x = DOOR.x;
    doorHit.y = DOOR.y;
    ctx.data.door = ctx.register({ classId: 'puzzle_exit_door', label: 'Exit', subtitle: 'The way out', sprite: doorHit });
    ctx.data.quoins = spawnQuoins(ctx, mazeQuoins());
    for (const q of ctx.data.quoins) {
      if (!ctx.data.got.includes(q.id)) continue;
      q.taken = true;
      if (q.spr) q.spr.visible = false;
    }
    syncWorld(ctx);
    if (ctx.data.phase === 'intro') intro(ctx);
  },

  tick(ctx) {
    const p = ctx.player;
    if (!p || !ctx.data.states) return;
    const now = Date.now();
    for (const b of Object.values(ctx.data.buttons || {})) {
      if (b.until && now >= b.until) {
        b.until = 0;
        b.out.visible = true;
        b.pressed.visible = false;
      }
    }
    if (takeQuoins(ctx, ctx.data.quoins || [])) ctx.data.got = ctx.data.quoins.filter((q) => q.taken).map((q) => q.id);
    ctx.data.node = nodeAt(p.x, p.y);
    const busy = ctx.engine.acting?.() || ctx.engine.questDialogueOpen?.() || ctx.dialogOpen();
    if (ctx.data.phase === 'maze' && !busy && Math.abs(p.x - END_BOX.x) < 60 && Math.abs(p.y - END_BOX.y) < 8) outro(ctx);
  },

  verbs(ctx, target) {
    if (target.tpTile) return [{ id: 'press', label: 'Press', enabled: true, tooltip: 'Press' }];
    if (target === ctx.data.door) return [{ id: 'enter', label: 'Exit', enabled: true, tooltip: 'Leave through the door' }];
    return [];
  },

  runVerb(ctx, target, verbId) {
    if (target.tpTile && verbId === 'press') {
      press(ctx, target.tpTile);
      return true;
    }
    if (target === ctx.data.door && verbId === 'enter') {
      exit(ctx);
      return true;
    }
    return false;
  },

  objective(ctx) {
    const phase = ctx.data.phase;
    const got = (ctx.data.quoins || []).filter((q) => q.taken).length;
    const text = phase === 'done'
      ? 'Out the door.'
      : phase === 'drop' || phase === 'outro'
        ? 'The quoins are down below. Then the EXIT.'
        : 'Solve the maze using the ladders and buttons. Reach the "end" box.';
    return { text, stats: [['buttons', ctx.data.presses?.length || 0], ['quoins', `${got}/${(ctx.data.quoins || []).length}`]] };
  },

  onLeave() {
    return { leaveFlag: 'instance_exit_via_door' };
  },

  publish(ctx) {
    const states = ctx.data.states || {};
    ctx.setData('tpRots', TILES.map((t) => `${t.id}:${states[t.id] ?? 0}`).join(','));
    ctx.setData('tpOpen', mazeSolved(states) ? '1' : '0');
    ctx.setData('tpPhase', ctx.data.phase || '');
    ctx.setData('tpPresses', (ctx.data.presses || []).join(','));
    ctx.setData('tpNode', ctx.data.node || '');
    ctx.setData('tpQuoins', String((ctx.data.quoins || []).filter((q) => q.taken).length));
    ctx.setData('tpTrap', ctx.data.gateOpen ? '1' : '0');
  },

  /** G971: the speaker's intro, every button of the solution, the maze open, the end box, then out. */
  autoplaySteps(ctx, mode) {
    if (mode === 'intro') return ['intro'];
    const out = ['intro', ...SOLUTION.map((id) => `press:${id}`), 'solved'];
    if (mode === 'solved') return out;
    return mode === 'end' ? [...out, 'end'] : [...out, 'end', 'exit'];
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    const go = async (x, y, ms = 350) => {
      ctx.place(x, y);
      await ctx.wait(ms);
    };
    for (let i = 0; i < 80 && ctx.data.phase === 'intro'; i++) {
      ctx.advanceDialog();
      await ctx.wait(150);
    }
    ctx.step('intro', ctx.data.phase !== 'intro');
    if (mode === 'intro') return 'intro';
    for (const id of SOLUTION) {
      const s = BUTTONS[id];
      await go(s.x - 30, s.stand);
      const before = ctx.data.presses.length;
      room.runVerb(ctx, ctx.data.buttons[id].target, 'press');
      ctx.step(`press:${id}`, ctx.data.presses.length === before + 1);
      await ctx.wait(300);
    }
    if (!ctx.step('solved', mazeSolved(ctx.data.states))) return 'stuck';
    if (mode === 'solved') return 'solved';
    // Up the shaft the way the pictures' maze opens: in at the foot, up the left, over the slabs, out at the top right.
    for (const [x, y] of [[640, Y[6]], [680, Y[5]], [800, SLABS[1].y], [800, SLABS[0].y], [670, Y[3]], [680, Y[2]], [800, Y[1]], [920, Y[1]]]) await go(x, y, 250);
    await go(END_BOX.x - 20, END_BOX.y, 600);
    for (let i = 0; i < 80 && ctx.data.phase !== 'drop'; i++) {
      ctx.advanceDialog();
      await ctx.wait(150);
    }
    if (!ctx.step('end', ctx.data.phase === 'drop')) return 'stuck:end';
    if (mode === 'end') return 'end';
    for (const q of ctx.data.quoins.filter((x) => x.id.startsWith('nc'))) await go(q.x, q.y + 45, 250);
    await go(DOOR.x - 30, DOOR.y);
    room.runVerb(ctx, ctx.data.door, 'enter');
    for (let i = 0; i < 60 && runOutcome(run) !== 'complete'; i++) await ctx.wait(200);
    return ctx.step('exit', ctx.data.phase === 'done' && runOutcome(run) === 'complete') ? 'exited' : 'stuck';
  },
};

async function intro(ctx) {
  await ctx.wait(500);
  await ctx.converse({ title: 'B.T.C Room #3', kicker: 'A voice over the speakers', beats: INTRO });
  if (ctx.data.phase === 'intro') ctx.data.phase = 'maze';
}

async function outro(ctx) {
  ctx.data.phase = 'outro';
  ctx.sound('CLICK_SUCCESS', { volume: 0.5 });
  await ctx.converse({ title: 'B.T.C Room #3', kicker: 'A voice over the speakers', beats: OUTRO });
  ctx.data.gateOpen = true;
  syncWorld(ctx);
  ctx.sound('DOOR_OPEN', { volume: 0.4 });
  ctx.floatText(END_LEDGE.x2 - 10, END_LEDGE.y - 60, 'Down below!', '#ffffff');
  ctx.data.phase = 'drop';
}

function press(ctx, id) {
  const t = tileById(id);
  const b = ctx.data.buttons[id];
  if (!t || !b) return;
  const s = buttonSpot(t);
  if (!ctx.near(s.x, s.y, BUTTON_REACH)) {
    ctx.toast('Walk up to the button first.', 1600);
    return;
  }
  // Resetting wall_button: down now, back up after reset_timer.
  if (b.until) return;
  b.until = Date.now() + BUTTON_RESET_MS;
  b.out.visible = false;
  b.pressed.visible = true;
  ctx.data.states[id] = ((ctx.data.states[id] ?? 0) + 1) % STATES;
  ctx.data.presses.push(id);
  syncWorld(ctx);
  ctx.sound('CLICK_SUCCESS', { volume: 0.4 });
}

async function exit(ctx) {
  if (ctx.data.phase === 'done') return;
  if (!ctx.near(DOOR.x, DOOR.y, 140)) {
    ctx.toast('Walk up to the door first.', 1800);
    return;
  }
  ctx.data.phase = 'done';
  ctx.progress('instance_exit_via_door');
  ctx.solve();
  ctx.sound('DOOR_OPEN', { volume: 0.6 });
  await ctx.wait(400);
  // #674: out by the exit door, a door move (main.js 1172-1182), not a teleport.
  ctx.leave({ transition: ctx.fx(), via: 'door' });
}

export const TILE_PUZZLE_FACTS = Object.freeze({ W, H, X, Y, JUMP_RISE, BODY_H });
