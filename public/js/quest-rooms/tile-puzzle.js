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
 * Reconstructed from GranniesgotGame's recording (8qWMCIV6bYE, reference
 * only): a pale lab of grey service columns with ladders, hazard-trimmed
 * ledges and wall screens, between teal maze shafts drawn in glowing cyan.
 * Each screen shows the glyph of the shaft tile beside it and the red wall
 * button under it (items/wall_button.js: resetting mode, 1000 ms) turns that
 * tile to its next layout. The room's location events (a voice over the
 * speakers at the start and at the glowing "end" box) are lost and no CC0
 * copy of their words survives, so the voice reads the quest's own
 * description (btc_room_3.js 2) and the end is remake copy (G310). At the
 * end box the floor drops into a lower room of quoins with the EXIT door.
 *
 * Reconstruction: six tiles (three columns, two rows), each a pipe piece
 * (elbow, straight or tee) whose open sides are where you can pass. A closed
 * left or right side is a cyan wall; an open top is a pair of stepping
 * ledges up to the row line; an open bottom on the upper row is a hole in its
 * floor (a closed bottom is solid both ways, so steps underneath stop at it).
 * Every service column has a ladder, so the player can always reach a button
 * and never gets stuck; crossing each column of tiles is the puzzle. Art:
 * the recovered OGA wall_button (lockOut / lockIn statics),
 * the cheese icon; the lab itself never survived, so it is drawn as vectors.
 */

import { BODY_H, JUMP_GAP, JUMP_RISE, spawnQuoins, takeQuoins } from './puzzle-kit.js?v=b13bc1d6';
import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { textureFromUrl } from '../textures.js?v=70e1b100';

const ART = 'assets/sprites/quest-rooms/tile_puzzle/';

export const START_W = 400;
export const GREY_W = 200;
export const TILE_W = 440;
export const ROW_H = 285; // three 95 px rises per row: floor, two steps, the row line
export const STEP_RISE = 95;
export const COLS = 3;
export const ROWS = 2;
export const FLOOR = 900;
export const LINE = FLOOR - ROW_H; // the upper row's floor
export const TOP = FLOOR - 2 * ROW_H; // the lab ceiling
export const END_X1 = START_W + COLS * (GREY_W + TILE_W); // 2320
export const W = END_X1 + 700;
export const H = 1000;
/**
 * source: quests/btc_room_3.js onStarted 79 (and _reminisce 92): questInstanceLocation(..., 5*60, ...). That exit delay is the "Are you stuck?" prompt
 * (players/inc_instances.js 317-357), not a clock: the room stays open until you leave.
 */
export const EXIT_PROMPT_MS = 5 * 60 * 1000;
export const BUTTON_RESET_MS = 1000; // source: wall_button reset_timer
export const TRAP = { x1: END_X1 + 220, x2: END_X1 + 380 };
export const END_BOX = { x: END_X1 + 120, y: LINE };
export const DOOR = { x: END_X1 + 590, y: FLOOR };
/**
 * The EXIT plate by the door: Tiny Speck's sign_exit_starter_01a (starter.swf, a shipped deco; dark plate, corner
 * screws, lit EXIT letters), 67x39 in GIFM4BD43383DKV.xml, here at 0.55 of its 134x78 file (74x43, sized to our door).
 * Placed where players' Snaps show it, left of the door at half its height
 * (research/wayback/raw/snaps/btc_room_3/PHF624MH10D2RFE_135683-13b9ab5f5b_o.png); the location XML hangs it above the
 * door instead (x 2468, y -348 over the door's 2468, -179). dx/dy: the plate's centre from DOOR.
 * Austin 2026-12-19, quick fixes after #1576: replaces our drawn dark box and text label.
 */
export const EXIT_SIGN = Object.freeze({ deco: 'sign_exit_starter_01a', dx: -124, dy: -88, scale: 0.55 });
export const SPAWN = { x: 150, y: FLOOR };
/** Hole in an upper tile's floor and the two steps under it, relative to the tile centre. */
export const HOLE = { dx1: 10, dx2: 150 };
export const STEPS = [
  { dx1: -130, dx2: -20, rise: STEP_RISE },
  { dx1: 20, dx2: 130, rise: 2 * STEP_RISE },
];

// quests/btc_room_3.js 2 desc.
export const INTRO = [
  { text: 'Solve the maze using the ladders and buttons.', response: 'Click anywhere…' },
  { text: 'Piece of Cheesecake! Okay, I lied about the cake …', response: 'Click anywhere…' },
];
// Remake copy (G310).
export const OUTRO = [
  { text: 'Maze solved. Drop down for your quoins, then take the EXIT.', response: 'Click anywhere…' },
];

/* ------------------------------------------------------------------ */
/* Tiles and the maze graph (pure)                                      */
/* ------------------------------------------------------------------ */

const SIDES = ['U', 'R', 'D', 'L'];
/** Pipe pieces at rotation 0; each press turns a tile a quarter clockwise. */
export const PIECES = Object.freeze({
  elbow: ['U', 'R'],
  straight: ['L', 'R'],
  tee: ['L', 'U', 'R'],
});

/** c = column (0 left), r = row (0 upper, 1 lower); start = rotation on entry. */
export const TILES = Object.freeze([
  { id: 't0_0', c: 0, r: 0, kind: 'elbow', start: 0 },
  { id: 't0_1', c: 0, r: 1, kind: 'elbow', start: 2 },
  { id: 't1_0', c: 1, r: 0, kind: 'straight', start: 1 },
  { id: 't1_1', c: 1, r: 1, kind: 'tee', start: 1 },
  { id: 't2_0', c: 2, r: 0, kind: 'elbow', start: 0 },
  { id: 't2_1', c: 2, r: 1, kind: 'tee', start: 2 },
]);
/** One shortest answer (tests check it and that nothing shorter works). */
export const SOLUTION = Object.freeze(['t0_1', 't0_0', 't1_0', 't2_1', 't2_0']);

export const tileById = (id) => TILES.find((t) => t.id === id);
export const greyX = (c) => START_W + c * (GREY_W + TILE_W);
export const tileX = (c) => greyX(c) + GREY_W;
export const rowBot = (r) => (r === 1 ? FLOOR : LINE);
export const rowTop = (r) => rowBot(r) - ROW_H;
export const tileRect = (t) => ({ x1: tileX(t.c), x2: tileX(t.c) + TILE_W, yTop: rowTop(t.r), yBot: rowBot(t.r), cx: tileX(t.c) + TILE_W / 2 });
/** The button (and screen) for tile (c, r) sits on service column c at row r. */
export const buttonSpot = (t) => ({ x: greyX(t.c) + 140, y: rowBot(t.r) });
export const ladderX = (c) => greyX(c) + 45;

export function startRotations() {
  return Object.fromEntries(TILES.map((t) => [t.id, t.start]));
}

export function openings(kind, rot) {
  return new Set((PIECES[kind] || []).map((s) => SIDES[(SIDES.indexOf(s) + (rot % 4) + 4) % 4]));
}

export const tileOpen = (rots, id) => openings(tileById(id).kind, rots[id] ?? tileById(id).start);
const tileAt = (c, r) => TILES.find((t) => t.c === c && t.r === r);

/**
 * Directed moves between maze nodes: G<c>_<r> service-column floors and
 * ledges (c 0..COLS-1), T<c>_<r> the inside of a tile, and E the end ledge.
 */
export function mazeEdges(rots) {
  const edges = [];
  const add = (a, b, both = true) => {
    edges.push([a, b]);
    if (both) edges.push([b, a]);
  };
  for (let c = 0; c < COLS; c++) add(`G${c}_0`, `G${c}_1`); // every column's ladder
  for (const t of TILES) {
    const open = tileOpen(rots, t.id);
    const T = `T${t.c}_${t.r}`;
    if (open.has('L')) add(`G${t.c}_${t.r}`, T);
    if (open.has('R')) {
      if (t.c < COLS - 1) add(T, `G${t.c + 1}_${t.r}`);
      else if (t.r === 0) add(T, 'E'); // the lower right is the lab's solid wall
    }
    if (t.r === 0 && open.has('D')) {
      const below = tileAt(t.c, 1);
      // A hole always drops you; climbing back needs the steps below.
      add(T, `T${t.c}_1`, tileOpen(rots, below.id).has('U'));
    }
  }
  return edges;
}

export function reachable(rots, from = 'G0_1') {
  const edges = mazeEdges(rots);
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

export const mazeSolved = (rots) => reachable(rots).has('E');

/** Fewest button presses to open a way to E, pressing only buttons you can reach. */
export function fewestPresses(rots0 = startRotations(), limit = 12) {
  const key = (r) => TILES.map((t) => (r[t.id] ?? 0) % 4).join('');
  const seen = new Set([key(rots0)]);
  let frontier = [rots0];
  for (let depth = 0; depth <= limit; depth++) {
    const next = [];
    for (const rots of frontier) {
      if (mazeSolved(rots)) return depth;
      const here = reachable(rots);
      for (const t of TILES) {
        if (!here.has(`G${t.c}_${t.r}`)) continue;
        const r2 = { ...rots, [t.id]: ((rots[t.id] ?? 0) + 1) % 4 };
        const k = key(r2);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push(r2);
      }
    }
    frontier = next;
  }
  return -1;
}

/* ------------------------------------------------------------------ */
/* Geometry (pure)                                                      */
/* ------------------------------------------------------------------ */

/** Walkable lines that never change: the floor, ledges, the end and the reward room. */
export function fixedPlatforms(trapOpen = false) {
  const p = [
    { id: 'tp_floor', x1: 0, y1: FLOOR, x2: END_X1, y2: FLOOR },
    { id: 'tp_room_floor', x1: END_X1, y1: FLOOR, x2: W, y2: FLOOR },
    { id: 'tp_end_a', x1: END_X1, y1: LINE, x2: TRAP.x1, y2: LINE },
    { id: 'tp_end_b', x1: TRAP.x2, y1: LINE, x2: W, y2: LINE },
    // Two lit ledges in the reward room.
    { id: 'tp_room_l1', x1: END_X1 + 100, y1: FLOOR - 95, x2: END_X1 + 220, y2: FLOOR - 95 },
    { id: 'tp_room_l2', x1: END_X1 + 300, y1: FLOOR - 170, x2: END_X1 + 420, y2: FLOOR - 170 },
  ];
  if (!trapOpen) p.push({ id: 'tp_trap', x1: TRAP.x1, y1: LINE, x2: TRAP.x2, y2: LINE });
  for (let c = 0; c < COLS; c++) p.push({ id: `tp_ledge${c}`, x1: greyX(c), y1: LINE, x2: greyX(c) + GREY_W, y2: LINE });
  return p.map((q) => ({ ...q, style: 'invisible' }));
}

/** A tile's own walkable lines for a set of openings. */
export function tilePlatforms(t, open) {
  const r = tileRect(t);
  const out = [];
  if (t.r === 0) {
    if (open.has('D')) {
      out.push({ id: `tp_${t.id}_fa`, x1: r.x1, y1: r.yBot, x2: r.cx + HOLE.dx1, y2: r.yBot });
      out.push({ id: `tp_${t.id}_fb`, x1: r.cx + HOLE.dx2, y1: r.yBot, x2: r.x2, y2: r.yBot });
    } else {
      out.push({ id: `tp_${t.id}_f`, x1: r.x1, y1: r.yBot, x2: r.x2, y2: r.yBot });
    }
  }
  if (open.has('U')) {
    STEPS.forEach((s, i) => out.push({ id: `tp_${t.id}_s${i}`, x1: r.cx + s.dx1, y1: r.yBot - s.rise, x2: r.cx + s.dx2, y2: r.yBot - s.rise, step: true }));
  }
  return out.map((q) => ({ ...q, style: 'invisible', tile: t.id }));
}

export function allPlatforms(rots, trapOpen = false) {
  const out = fixedPlatforms(trapOpen);
  for (const t of TILES) out.push(...tilePlatforms(t, tileOpen(rots, t.id)));
  return out;
}

/** Source-shaped barriers ({ id, x, y, h, pc_perm }); 0 is open, null solid both ways. */
export function makeBarriers() {
  const out = [];
  for (const t of TILES) {
    const r = tileRect(t);
    // Upper walls run past the lab ceiling so nobody hops over them.
    const y = t.r === 0 ? r.yTop - 200 : r.yTop;
    const h = r.yBot - y;
    out.push({ id: `tp_${t.id}_L`, x: r.x1, y, h, pc_perm: null, tile: t.id, side: 'L' });
    out.push({ id: `tp_${t.id}_R`, x: r.x2, y, h, pc_perm: null, tile: t.id, side: 'R' });
  }
  // The lab wall between the lower right tile and the reward room.
  out.push({ id: 'tp_wall_room', x: END_X1 + 2, y: LINE + 6, h: FLOOR - LINE - 6, pc_perm: null, fixed: true });
  out.push({ id: 'tp_wall_left', x: 2, y: TOP - 200, h: FLOOR - TOP + 200, pc_perm: null, fixed: true });
  out.push({ id: 'tp_wall_right', x: W - 2, y: TOP - 200, h: FLOOR - TOP + 200, pc_perm: null, fixed: true });
  return out;
}

export function syncBarriers(barriers, rots) {
  for (const b of barriers) {
    if (!b.tile) continue;
    b.pc_perm = tileOpen(rots, b.tile).has(b.side) ? 0 : null;
  }
  return barriers;
}

/** Lines that stop a rising head: a closed upper floor over its lower tile, and the lab ceiling. */
export function ceilings(rots) {
  const out = [{ id: 'tp_ceiling', x1: 0, x2: W, y: TOP }];
  for (const t of TILES) {
    if (t.r !== 0 || tileOpen(rots, t.id).has('D')) continue;
    const r = tileRect(t);
    out.push({ id: `tp_${t.id}_ceil`, x1: r.x1, x2: r.x2, y: r.yBot });
  }
  return out;
}

/** Keep the head under a ceiling it was under last tick. True when clamped. */
export function clampCeiling(player, prevY, list) {
  if (!player || !Number.isFinite(prevY)) return false;
  for (const c of list) {
    if (player.x <= c.x1 || player.x >= c.x2) continue;
    if (prevY - BODY_H >= c.y - 1 && player.y - BODY_H < c.y) {
      player.y = c.y + BODY_H;
      if (player.vy < 0) player.vy = 0;
      return true;
    }
  }
  return false;
}

export function mazeQuoins() {
  const out = TILES.map((t) => ({ id: `q_${t.id}`, x: tileRect(t).x1 + 70, y: rowBot(t.r) - 52, type: 'xp' }));
  // The quoins down below.
  out.push(
    { id: 'nc0', x: END_X1 + 60, y: FLOOR - 52, type: 'currants' },
    { id: 'nc1', x: END_X1 + 160, y: FLOOR - 95 - 52, type: 'xp' },
    { id: 'nc2', x: END_X1 + 260, y: FLOOR - 52, type: 'mood' },
    { id: 'nc3', x: END_X1 + 360, y: FLOOR - 170 - 52, type: 'xp' },
    { id: 'nc4', x: END_X1 + 440, y: FLOOR - 52, type: 'energy' },
    { id: 'nc5', x: END_X1 + 500, y: FLOOR - 52, type: 'currants' },
  );
  return out;
}

/* ------------------------------------------------------------------ */
/* Drawing                                                              */
/* ------------------------------------------------------------------ */

/*
 * The look follows the two players' Snaps of the room (research/wayback/raw/snaps/btc_room_3/
 * PHF624MH10D2RFE_135683-13b9ab5f5b_o.png and PUVDK6773BJ2RF3_146335-6ccdeaf091_o.png): thick glowing
 * cyan maze bars in a deep teal shaft, each shaft wall a dark gold-trimmed frame with a strip of lit
 * dashes, ledges as solid slabs (grey top face, gold-trimmed front with white dashes), a dark rock band
 * under the floor, a rocky ceiling with lights, and pale walls with light circuit lines and rivets.
 * Glitch's own lab art is lost (no location, no bundle), so it stays drawn here as vectors.
 * Austin 2026-12-19, Explainer dec-19-rooms-vs-glitch call 6. Drawing only: every walk line, ledge,
 * barrier, button and the maze's logic above are unchanged.
 */
const CYAN = 0x2ff3ff; // the wall screens' glyphs
const BAR = 0x14ecff; // the maze bars
const BAR_CORE = 0xb4fcff;
const TEAL_TOP = 0x0f6a75;
const TEAL_BOT = 0x04252c;
const LAB = 0xd9d6cd;
const LAB_SEAM = 0xbab7ad;
const LAB_LIGHT = 0xf4f2ec;
const GOLD = 0xc9a53a;
const FRAME = 0x363531;
const DASH = 0xf0fcff;
const SLAB_TOP = 0xaaa79c;
const SLAB_BACK = 0xc6c3b7;
const ROCK = 0x1b1916;
const FRAME_W = 24; // a shaft frame's thickness

/** PURE: a small seeded random so the lab looks the same on every visit. */
function seeded(seed) {
  let s = (seed >>> 0) || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** PURE: a colour between a and b. */
function mix(a, b, t) {
  const ch = (sh) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Lit dashes along a strip: a soft glow, then the white dash. */
function dashes(g, x1, y1, x2, y2, { len = 22, gap = 40, thick = 8 } = {}) {
  const vertical = x2 - x1 < y2 - y1;
  const span = vertical ? y2 - y1 : x2 - x1;
  const n = Math.max(1, Math.floor((span - 8) / gap));
  const step = span / n;
  const at = (i) => (vertical ? y1 : x1) + step * (i + 0.5);
  const mid = vertical ? (x1 + x2) / 2 : (y1 + y2) / 2;
  for (const [grow, fill] of [[10, { color: 0x7fe8ff, alpha: 0.14 }], [5, { color: 0x9ff0ff, alpha: 0.3 }], [0, DASH]]) {
    const l = len + grow;
    const t = thick + grow;
    for (let i = 0; i < n; i++) {
      if (vertical) g.roundRect(mid - t / 2, at(i) - l / 2, t, l, t / 2);
      else g.roundRect(at(i) - l / 2, mid - t / 2, l, t, t / 2);
    }
    g.fill(fill);
  }
}

/** A dark frame strip with gold trim on its long edges and a row of lit dashes. */
function frameStrip(g, x1, y1, x2, y2, dash) {
  const vertical = x2 - x1 < y2 - y1;
  g.rect(x1, y1, x2 - x1, y2 - y1).fill(FRAME);
  if (vertical) {
    g.rect(x1, y1, 3, y2 - y1);
    g.rect(x2 - 3, y1, 3, y2 - y1);
  } else {
    g.rect(x1, y1, x2 - x1, 3);
    g.rect(x1, y2 - 3, x2 - x1, 3);
  }
  g.fill(GOLD);
  dashes(g, x1, y1, x2, y2, dash);
}

/** Yellow and black hazard stripes. */
function hazardBand(g, x1, x2, y, h) {
  g.rect(x1, y, x2 - x1, h).fill(0x3b372c);
  for (let x = x1; x < x2; x += 14) {
    const a = Math.min(x + 7, x2);
    g.poly([x, y + h, a, y + h, Math.min(a + h, x2), y, Math.min(x + h, x2), y]);
  }
  g.fill(0xd9b43c);
}

/** A ledge: a solid slab, its grey top face seen from above and its gold-trimmed front lit with dashes. */
function slab(g, x1, x2, y, { face = 12, front = 20, hazard = false, shadow = true } = {}) {
  if (shadow) g.rect(x1 + 6, y + front + 2, x2 - x1 - 6, 8).fill({ color: 0x000000, alpha: 0.14 });
  g.poly([x1 + 7, y - face, x2 - 7, y - face, x2, y + 2, x1, y + 2]).fill(SLAB_TOP);
  g.poly([x1 + 7, y - face, x2 - 7, y - face, x2 - 6, y - face + 3, x1 + 6, y - face + 3]).fill(SLAB_BACK);
  if (hazard) hazardBand(g, x1 + 1, x2 - 1, y - 3, 5);
  frameStrip(g, x1, y + 2, x2, y + 2 + front, { len: 18, gap: 30, thick: 6 });
}

/** One thick glowing cyan maze bar. */
function cyanBar(g, x1, y1, x2, y2, w = 14) {
  for (const [ww, color, alpha] of [[w + 26, BAR, 0.08], [w + 12, BAR, 0.2], [w, BAR, 1], [Math.max(3, w * 0.36), BAR_CORE, 0.9]]) {
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke({ width: ww, color, alpha });
  }
}

/** The shaft's deep teal, lighter at the top of the column and darkest by the floor. */
function shaftFill(g, r) {
  for (let y = r.yTop; y < r.yBot; y += 10) {
    const t = Math.min(1, Math.max(0, (y - TOP) / (FLOOR - TOP)));
    g.rect(r.x1, y, TILE_W, Math.min(10, r.yBot - y)).fill(mix(TEAL_TOP, TEAL_BOT, t * t * 0.4 + t * 0.6));
  }
}

/** Faint smoky tendrils and a hairline crack behind the glass, as in the Snaps (not bands). */
function shaftSmoke(g, t, r) {
  const rand = seeded(97 + t.c * 13 + t.r * 7);
  for (let i = 0; i < 5; i++) {
    const x = r.x1 + 40 + rand() * (TILE_W - 80);
    const y = r.yTop + 40 + rand() * (ROW_H - 80);
    const s = 90 + rand() * 90;
    const a = rand() * Math.PI * 2;
    g.moveTo(x, y);
    g.bezierCurveTo(x + Math.cos(a) * s, y + Math.sin(a) * s, x + Math.cos(a + 1.6) * s, y + Math.sin(a + 1.6) * s, x + Math.cos(a + 0.8) * s * 0.9, y + Math.sin(a + 0.8) * s * 0.9);
  }
  g.stroke({ width: 4, color: 0x3fb2bd, alpha: 0.08 });
  const cx = r.x1 + 80 + rand() * (TILE_W - 160);
  let y = r.yTop + 10 + rand() * 40;
  g.moveTo(cx, y);
  for (let k = 0, x = cx; k < 4; k++) {
    x += (rand() - 0.5) * 24;
    y += 14 + rand() * 16;
    g.lineTo(x, y);
  }
  g.stroke({ width: 2, color: 0x021417, alpha: 0.55 });
}

/** Redraw one tile: teal shaft, frames and thick cyan bars on its closed sides, the slab steps. */
function drawTile(g, t, open, flash = 0) {
  const r = tileRect(t);
  g.clear();
  shaftFill(g, r);
  shaftSmoke(g, t, r);
  if (flash > 0) {
    g.rect(r.x1, r.yTop, TILE_W, ROW_H).fill({ color: 0xbffaff, alpha: 0.35 * flash });
  }
  // A closed side is the shaft's frame with a cyan bar along it; an open side is a gap into the lab.
  if (!open.has('L')) {
    frameStrip(g, r.x1 - FRAME_W + 2, r.yTop, r.x1 + 2, r.yBot);
    cyanBar(g, r.x1 + 9, r.yTop + 7, r.x1 + 9, r.yBot - 7);
  }
  if (!open.has('R')) {
    frameStrip(g, r.x2 - 2, r.yTop, r.x2 + FRAME_W - 2, r.yBot);
    cyanBar(g, r.x2 - 9, r.yTop + 7, r.x2 - 9, r.yBot - 7);
  }
  if (t.r === 0) {
    if (open.has('D')) {
      cyanBar(g, r.x1, r.yBot + 4, r.cx + HOLE.dx1, r.yBot + 4);
      cyanBar(g, r.cx + HOLE.dx2, r.yBot + 4, r.x2, r.yBot + 4);
    } else cyanBar(g, r.x1, r.yBot + 4, r.x2, r.yBot + 4);
    if (!open.has('U')) cyanBar(g, r.x1 + 7, r.yTop + 8, r.x2 - 7, r.yTop + 8);
  } else {
    // The lower row's floor is always solid.
    cyanBar(g, r.x1 + 7, r.yBot - 8, r.x2 - 7, r.yBot - 8);
  }
  if (open.has('U')) {
    for (const s of STEPS) slab(g, r.cx + s.dx1, r.cx + s.dx2, r.yBot - s.rise);
  }
}

/** The screen glyph: a pipe from the centre to each open side. */
function drawGlyph(g, open, size = 64) {
  g.clear();
  const h = size / 2;
  g.roundRect(-h - 10, -h - 10, size + 20, size + 20, 8).fill(0x2b2e31).stroke({ width: 4, color: 0x8b8d88, alpha: 1 });
  g.roundRect(-h - 4, -h - 4, size + 8, size + 8, 5).fill(0x3a3f43);
  const ends = { U: [0, -h], R: [h, 0], D: [0, h], L: [-h, 0] };
  for (const pass of [[10, 0.25], [5, 1]]) {
    for (const s of open) {
      g.moveTo(0, 0);
      g.lineTo(ends[s][0], ends[s][1]);
    }
    g.stroke({ width: pass[0], color: CYAN, alpha: pass[1] ?? 1 });
  }
  g.circle(0, 0, 4).fill(CYAN);
}

function drawLadder(g, x, yTop, yBot) {
  g.moveTo(x - 18, yTop - 6);
  g.lineTo(x - 18, yBot);
  g.moveTo(x + 18, yTop - 6);
  g.lineTo(x + 18, yBot);
  g.stroke({ width: 6, color: 0x5d6266, alpha: 1 });
  for (let y = yBot - 14; y > yTop; y -= 20) {
    g.moveTo(x - 18, y);
    g.lineTo(x + 18, y);
  }
  g.stroke({ width: 5, color: 0x8d9296, alpha: 1 });
}

/** Light circuit lines on a pale wall: double strokes with 45 degree bends and a rivet at each bend. */
function circuits(g, x1, x2, yTop, yBot, seed) {
  const rand = seeded(seed);
  const rivets = [];
  const lines = [];
  const n = Math.max(1, Math.round((x2 - x1) / 170));
  for (let i = 0; i < n; i++) {
    let x = x1 + ((i + 0.3 + rand() * 0.4) * (x2 - x1)) / n;
    let y = yTop + 20 + rand() * 60;
    const pts = [[x, y]];
    while (y < yBot - 40) {
      y = Math.min(yBot - 20, y + 60 + rand() * 120);
      pts.push([x, y]);
      if (y >= yBot - 40) break;
      const d = (rand() < 0.5 ? -1 : 1) * (24 + rand() * 30);
      const nx = Math.min(x2 - 12, Math.max(x1 + 12, x + d));
      y += Math.abs(nx - x);
      x = nx;
      pts.push([x, y]);
      rivets.push([x, y]);
    }
    lines.push(pts);
  }
  for (const [dx, color, width] of [[2, LAB_SEAM, 2], [0, LAB_LIGHT, 3]]) {
    for (const pts of lines) {
      g.moveTo(pts[0][0] + dx, pts[0][1]);
      for (const [px, py] of pts.slice(1)) g.lineTo(px + dx, py);
    }
    g.stroke({ width, color, alpha: 0.95 });
  }
  for (const [x, y] of rivets) {
    g.circle(x + 9, y + 2, 4).fill(0xcfccc3).stroke({ width: 1.5, color: 0xa29f95, alpha: 1 });
  }
}

/** Rough shapes for rock: a jittered ring of points. */
function rockShape(g, rand, cx, cy, rx, ry) {
  const pts = [];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + rand() * 0.4;
    const f = 0.75 + rand() * 0.25;
    pts.push(cx + Math.cos(a) * rx * f, cy + Math.sin(a) * ry * f);
  }
  g.poly(pts);
}

function drawLab(g) {
  // Pale wall panels with seams.
  g.rect(-400, TOP - 260, W + 800, FLOOR - TOP + 360).fill(LAB);
  for (let x = 0; x < W; x += 200) {
    g.rect(x, TOP, 2, FLOOR - TOP).fill({ color: LAB_SEAM, alpha: 0.7 });
    g.rect(x + 2, TOP, 2, FLOOR - TOP).fill({ color: LAB_LIGHT, alpha: 0.8 });
  }
  // Light circuit lines with rivets on the walls between the shafts, and in the reward room.
  circuits(g, 0, START_W - 20, TOP + 40, FLOOR - 30, 11);
  for (let c = 0; c < COLS; c++) circuits(g, greyX(c) + 70, greyX(c) + 90, TOP + 30, FLOOR - 30, 23 + c);
  circuits(g, END_X1 + 30, W - 20, TOP + 30, LINE - 40, 41);
  // The rocky ceiling, its pale lip and the lights under it.
  const rr = seeded(5);
  g.rect(-400, TOP - 400, W + 800, 360).fill(0x8f8b81);
  for (let x = -380; x < W + 400; x += 34 + rr() * 30) {
    const y = TOP - 300 + rr() * 250;
    rockShape(g, rr, x, y, 10 + rr() * 16, 6 + rr() * 9);
  }
  g.fill(0x77746b);
  for (let x = -380; x < W + 400; x += 60 + rr() * 50) rockShape(g, rr, x, TOP - 200 + rr() * 140, 6 + rr() * 8, 3 + rr() * 4);
  g.fill({ color: 0xaeaa9f, alpha: 0.9 });
  const lip = [-400, TOP - 40];
  for (let x = -400; x <= W + 400; x += 30) lip.push(x, TOP - 46 + rr() * 9);
  lip.push(W + 400, TOP - 40, W + 400, TOP, -400, TOP);
  g.poly(lip).fill(0xe8e5dc);
  g.rect(-400, TOP - 4, W + 800, 6).fill({ color: 0xbdbab0, alpha: 0.7 });
  const lights = [120, 300];
  for (let c = 0; c < COLS; c++) lights.push(greyX(c) + 100);
  for (const x of lights) {
    g.ellipse(x, TOP + 6, 70, 22).fill({ color: 0xffffff, alpha: 0.18 });
    g.ellipse(x, TOP - 2, 34, 8).fill(0xffffff).stroke({ width: 2, color: 0xa9d9e6, alpha: 0.9 });
  }
  // The start pillar.
  g.rect(70, TOP, 90, FLOOR - TOP).fill(0xeae6da);
  g.rect(140, TOP, 20, FLOOR - TOP).fill(0xd5cfbf);
  // Service columns: the screen panel, the ledge slab and the ladder.
  for (let c = 0; c < COLS; c++) {
    const x = greyX(c);
    g.rect(x + 82, TOP, 100, FLOOR - TOP).fill(0xe1ded5);
    g.rect(x + 82, TOP, 3, FLOOR - TOP).fill(LAB_SEAM);
    g.rect(x + 179, TOP, 3, FLOOR - TOP).fill(LAB_LIGHT);
    slab(g, x, x + GREY_W, LINE, { hazard: true });
    drawLadder(g, ladderX(c), LINE - 12, FLOOR);
  }
  // The reward room's wall under the end ledge, and its two lit ledges.
  g.rect(END_X1, LINE + 22, W - END_X1, FLOOR - LINE - 22).fill(0xcdcac1);
  circuits(g, END_X1 + 40, W - 40, LINE + 50, FLOOR - 40, 43);
  slab(g, END_X1 + 100, END_X1 + 220, FLOOR - 95);
  slab(g, END_X1 + 300, END_X1 + 420, FLOOR - 170);
  // Cracks the test subjects left behind.
  for (const [x, y] of [[END_X1 + 150, 760], [END_X1 + 270, 690], [END_X1 + 460, 780]]) {
    g.moveTo(x, y);
    g.lineTo(x + 18, y + 26);
    g.lineTo(x + 6, y + 48);
    g.lineTo(x + 26, y + 70);
  }
  g.stroke({ width: 3, color: 0x8e7f6c, alpha: 0.6 });
  // The floor: a grey slab with hazard stripes, its gold-trimmed lit front, then dark rock beneath.
  g.rect(-400, FLOOR - 12, W + 800, 14).fill(0xc9c6bc);
  g.rect(-400, FLOOR - 12, W + 800, 3).fill(0xdedbd2);
  hazardBand(g, -400, W + 400, FLOOR - 5, 6);
  frameStrip(g, -400, FLOOR + 1, W + 400, FLOOR + 1 + 28, { len: 26, gap: 44, thick: 9 });
  g.rect(-400, FLOOR + 29, W + 800, H - FLOOR + 400).fill(ROCK);
  const rk = seeded(31);
  for (let y = FLOOR + 62; y < H + 300; y += 62) {
    for (let x = -380 + rr() * 30; x < W + 400; x += 70 + rk() * 40) rockShape(g, rk, x, y + (rk() - 0.5) * 16, 30 + rk() * 14, 22 + rk() * 8);
  }
  g.fill(0x2b2924);
  for (let y = FLOOR + 62; y < H + 300; y += 62) {
    for (let x = -360; x < W + 400; x += 140 + rk() * 80) rockShape(g, rk, x, y - 8, 12 + rk() * 8, 6 + rk() * 4);
  }
  g.fill({ color: 0x3a3730, alpha: 0.8 });
}

/** The static shaft frames over the tiles: each shaft's top, the end room's ceiling, the wall by the reward room. */
function drawFrames(g) {
  for (let c = 0; c < COLS; c++) {
    const x1 = tileX(c) - FRAME_W + 2;
    const x2 = c === COLS - 1 ? W + 400 : tileX(c) + TILE_W + FRAME_W - 2;
    frameStrip(g, x1, TOP - 26, x2, TOP);
  }
  frameStrip(g, END_X1 - 2, LINE + 20, END_X1 + FRAME_W - 2, FLOOR + 1);
  // The end ledge in one slab; the trapdoor's seams and its open pit are drawn over it (drawTrap).
  slab(g, END_X1 - 2, W + 400, LINE, { front: 22 });
}

function drawTrap(g, open) {
  g.clear();
  if (open) {
    g.rect(TRAP.x1, LINE - 12, TRAP.x2 - TRAP.x1, 44).fill(0x1d1b18);
    g.rect(TRAP.x1, LINE - 12, 3, 44);
    g.rect(TRAP.x2 - 3, LINE - 12, 3, 44);
    g.fill(GOLD);
    return;
  }
  // Closed: only the seams of the trapdoor show in the end ledge.
  for (const x of [TRAP.x1, (TRAP.x1 + TRAP.x2) / 2, TRAP.x2]) g.rect(x - 1, LINE - 12, 2, 36);
  g.fill({ color: 0x2a2822, alpha: 0.8 });
}
function drawEndBox(PIXI, kit) {
  const c = new PIXI.Container();
  const g = new PIXI.Graphics();
  g.roundRect(-52, -116, 104, 104, 8).fill({ color: 0xe9ffb8, alpha: 0.22 });
  g.rect(-44, -108, 88, 88).stroke({ width: 5, color: 0xd7f59a, alpha: 0.95 });
  g.rect(-36, -100, 72, 72).stroke({ width: 2, color: 0xf8ffe0, alpha: 0.9 });
  c.addChild(g);
  c.addChild(kit.label(PIXI, 'end', 0, -64, { size: 22, fill: 0xf3ffd6, stroke: { color: 0x9ab85a, width: 3 } }));
  c.x = END_BOX.x;
  c.y = END_BOX.y;
  return c;
}

function drawDoor(PIXI, kit) {
  const c = new PIXI.Container();
  const g = new PIXI.Graphics();
  g.roundRect(-64, -176, 128, 176, 10).fill({ color: 0x9fe8f7, alpha: 0.25 });
  g.roundRect(-58, -170, 116, 170, 8).stroke({ width: 6, color: 0x8fe3f5, alpha: 1 });
  g.rect(-50, -162, 100, 162).fill(0xbdbfbc);
  g.rect(-2, -162, 4, 162).fill(0xa5a7a3);
  g.roundRect(-36, -160, 72, 8, 4).fill({ color: 0xffffff, alpha: 0.8 });
  c.addChild(g);
  c.addChild(kit.deco(PIXI, EXIT_SIGN.deco, EXIT_SIGN.dx, EXIT_SIGN.dy, { ax: 0.5, ay: 0.5, scale: EXIT_SIGN.scale }));
  c.x = DOOR.x;
  c.y = DOOR.y;
  return c;
}

/* ------------------------------------------------------------------ */
/* Room                                                                 */
/* ------------------------------------------------------------------ */

function syncWorld(ctx) {
  const list = ctx.engine.platforms;
  if (list) {
    const keep = list.filter((p) => !String(p.id).startsWith('tp_'));
    list.length = 0;
    list.push(...keep, ...allPlatforms(ctx.data.rots, ctx.data.trapOpen));
  }
  syncBarriers(ctx.engine.street?.barriers || ctx.data.barriers, ctx.data.rots);
  ctx.data.ceilings = ceilings(ctx.data.rots);
}

function redrawTile(ctx, id, flash = 0) {
  const t = tileById(id);
  const open = tileOpen(ctx.data.rots, id);
  const view = ctx.data.tileViews?.[id];
  if (view && !view.destroyed) drawTile(view, t, open, flash);
  const glyph = ctx.data.glyphs?.[id];
  if (glyph && !glyph.destroyed) drawGlyph(glyph, open);
}

function nodeAt(x, y) {
  for (let c = 0; c < COLS; c++) {
    const g = greyX(c);
    if (x >= g && x <= g + GREY_W) return `G${c}_${y <= LINE + 4 ? 0 : 1}`;
  }
  if (x < START_W) return 'G0_1';
  if (x >= END_X1) return y <= LINE + 4 ? 'E' : 'room';
  const c = Math.floor((x - START_W) / (GREY_W + TILE_W));
  return `T${c}_${y <= LINE + 4 ? 0 : 1}`;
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

  build(ctx) {
    const { PIXI, kit } = ctx;
    ctx.data.rots = startRotations();
    ctx.data.trapOpen = false;
    ctx.data.barriers = syncBarriers(makeBarriers(), ctx.data.rots);
    ctx.data.ceilings = ceilings(ctx.data.rots);
    const root = kit.sceneRoot(PIXI, W, H);
    const back = root.layer(0, 0);
    back.addChild(kit.gradient(PIXI, [[0, '#a7a9a3'], [1, '#d8d8d2']], 960, 640));
    const world = root.layer(1, 3);
    const lab = new PIXI.Graphics();
    drawLab(lab);
    world.addChild(lab);
    ctx.data.tileViews = {};
    // Lower row first, so an upper tile's floor bar sits over the shaft under it.
    for (const t of [...TILES].sort((a, b) => b.r - a.r)) {
      const g = new PIXI.Graphics();
      world.addChild(g);
      ctx.data.tileViews[t.id] = g;
      drawTile(g, t, tileOpen(ctx.data.rots, t.id));
    }
    const frames = new PIXI.Graphics();
    drawFrames(frames);
    world.addChild(frames);
    const trap = new PIXI.Graphics();
    drawTrap(trap, false);
    world.addChild(trap);
    ctx.data.trapView = trap;
    world.addChild(drawEndBox(PIXI, kit));
    world.addChild(drawDoor(PIXI, kit));
    world.addChild(kit.label(PIXI, 'B.T.C ROOM #3', 260, TOP + 60, { size: 26, fill: 0x8a8b84, weight: '900' }));
    return {
      label: 'B.T.C Room #3',
      width: W,
      height: H,
      background: root,
      platforms: allPlatforms(ctx.data.rots, false),
      walls: Array.from({ length: COLS }, (_, c) => ({ id: `tp_ladder${c}`, x: ladderX(c), yTop: LINE, yBot: FLOOR })),
      barriers: ctx.data.barriers,
      spawn: SPAWN,
    };
  },

  enter(ctx) {
    const { PIXI } = ctx;
    ctx.data.glyphs = {};
    ctx.data.buttons = {};
    ctx.data.presses = [];
    for (const t of TILES) {
      const spot = buttonSpot(t);
      // The wall screen showing this tile's glyph.
      const glyph = new PIXI.Graphics();
      glyph.x = spot.x - 10;
      glyph.y = spot.y - 118;
      ctx.add(glyph, 12);
      ctx.data.glyphs[t.id] = glyph;
      drawGlyph(glyph, tileOpen(ctx.data.rots, t.id));
      const c = new PIXI.Container();
      const out = new PIXI.Sprite(textureFromUrl(`${ART}wall_button_lockOut.webp`));
      const pressed = new PIXI.Sprite(textureFromUrl(`${ART}wall_button_lockIn.webp`));
      for (const s of [out, pressed]) {
        s.anchor.set(0.5, 0.5);
        s.scale.set(1.2);
        c.addChild(s);
      }
      pressed.visible = false;
      c.x = spot.x - 10;
      c.y = spot.y - 52;
      const target = ctx.register({ classId: 'wall_button', label: 'Wall Button', subtitle: 'Press', sprite: c, tpTile: t.id });
      ctx.data.buttons[t.id] = { target, out, pressed, until: 0 };
    }
    const doorHit = new PIXI.Graphics();
    doorHit.rect(-64, -176, 128, 176).fill({ color: 0xffffff, alpha: 0.001 });
    doorHit.x = DOOR.x;
    doorHit.y = DOOR.y;
    ctx.data.door = ctx.register({ classId: 'puzzle_exit_door', label: 'Exit', subtitle: 'The way out', sprite: doorHit });
    ctx.data.quoins = spawnQuoins(ctx, mazeQuoins());
    ctx.data.prevY = SPAWN.y;
    ctx.data.phase = 'intro';
    syncWorld(ctx);
    intro(ctx);
  },

  tick(ctx) {
    const p = ctx.player;
    if (!p || !ctx.data.rots) return;
    clampCeiling(p, ctx.data.prevY, ctx.data.ceilings || []);
    ctx.data.prevY = p.y;
    const now = Date.now();
    for (const b of Object.values(ctx.data.buttons || {})) {
      if (b.until && now >= b.until) {
        b.until = 0;
        b.out.visible = true;
        b.pressed.visible = false;
      }
    }
    for (const [id, f] of Object.entries(ctx.data.flash || {})) {
      const left = Math.max(0, f - now);
      redrawTile(ctx, id, left / 400);
      if (!left) delete ctx.data.flash[id];
    }
    takeQuoins(ctx, ctx.data.quoins || []);
    ctx.data.node = nodeAt(p.x, p.y);
    const busy = ctx.engine.acting?.() || ctx.engine.questDialogueOpen?.() || ctx.dialogOpen();
    if (ctx.data.phase === 'maze' && !busy && Math.abs(p.x - END_BOX.x) < 60 && Math.abs(p.y - LINE) < 8) outro(ctx);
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
    const rots = ctx.data.rots || {};
    ctx.setData('tpRots', TILES.map((t) => `${t.id}:${rots[t.id] ?? 0}`).join(','));
    ctx.setData('tpOpen', mazeSolved(rots) ? '1' : '0');
    ctx.setData('tpPhase', ctx.data.phase || '');
    ctx.setData('tpPresses', (ctx.data.presses || []).join(','));
    ctx.setData('tpNode', ctx.data.node || '');
    ctx.setData('tpQuoins', String((ctx.data.quoins || []).filter((q) => q.taken).length));
    ctx.setData('tpTrap', ctx.data.trapOpen ? '1' : '0');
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
    const go = async (x, y = FLOOR, ms = 350) => {
      ctx.place(x, y);
      await ctx.wait(ms);
    };
    for (let i = 0; i < 80 && ctx.data.phase === 'intro'; i++) {
      ctx.advanceDialog();
      await ctx.wait(150);
    }
    ctx.step('intro', ctx.data.phase !== 'intro');
    if (mode === 'intro') return 'intro';
    const pressAt = async (id) => {
      const t = tileById(id);
      const s = buttonSpot(t);
      await go(s.x - 30, s.y);
      const before = ctx.data.presses.length;
      room.runVerb(ctx, ctx.data.buttons[id].target, 'press');
      ctx.step(`press:${id}`, ctx.data.presses.length === before + 1);
      await ctx.wait(300);
    };
    for (const id of SOLUTION) await pressAt(id);
    if (!ctx.step('solved', mazeSolved(ctx.data.rots))) return 'stuck';
    if (mode === 'solved') return 'solved';
    // Walk the way through on the maze nodes: col 0 up through the tiles, row 0 across col 1, col 2 up and out.
    await go(tileRect(tileById('t0_1')).x1 + 70);
    await go(tileRect(tileById('t0_0')).x2 - 60, LINE);
    await go(tileRect(tileById('t1_0')).x1 + 70, LINE);
    await go(tileRect(tileById('t2_1')).x1 + 70);
    await go(tileRect(tileById('t2_0')).x2 - 60, LINE);
    await go(END_BOX.x - 20, LINE, 600);
    for (let i = 0; i < 80 && ctx.data.phase !== 'drop'; i++) {
      ctx.advanceDialog();
      await ctx.wait(150);
    }
    if (!ctx.step('end', ctx.data.phase === 'drop')) return 'stuck:end';
    if (mode === 'end') return 'end';
    for (const q of ctx.data.quoins.filter((x) => x.id.startsWith('nc'))) await go(q.x, q.y + 52, 250);
    await go(DOOR.x - 30);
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
  ctx.data.trapOpen = true;
  if (ctx.data.trapView && !ctx.data.trapView.destroyed) drawTrap(ctx.data.trapView, true);
  syncWorld(ctx);
  ctx.sound('DOOR_OPEN', { volume: 0.4 });
  ctx.floatText((TRAP.x1 + TRAP.x2) / 2, LINE - 40, 'Down below!', '#ffffff');
  ctx.data.phase = 'drop';
}

function press(ctx, id) {
  const t = tileById(id);
  const b = ctx.data.buttons[id];
  if (!t || !b) return;
  const s = buttonSpot(t);
  if (!ctx.near(s.x, s.y, 130)) {
    ctx.toast('Walk up to the button first.', 1600);
    return;
  }
  // Resetting wall_button: down now, back up after reset_timer.
  if (b.until) return;
  b.until = Date.now() + BUTTON_RESET_MS;
  b.out.visible = false;
  b.pressed.visible = true;
  ctx.data.rots[id] = ((ctx.data.rots[id] ?? 0) + 1) % 4;
  ctx.data.presses.push(id);
  (ctx.data.flash ||= {})[id] = Date.now() + 400;
  redrawTile(ctx, id, 1);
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

export const TILE_PUZZLE_FACTS = Object.freeze({ W, H, FLOOR, LINE, TOP, ROW_H, TILE_W, GREY_W, STEP_RISE, JUMP_RISE, JUMP_GAP, BODY_H });
