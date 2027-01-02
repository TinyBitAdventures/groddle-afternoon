/**
 * Join the Club (quests/join_club.js + join_club_reminisce.js).
 *
 * Source: the Bag Butler hands out the invitation at 30128 iMG
 * (players/inc_stats.js; the remake offers it through the Magic Rock, see
 * catalog OFFER_OVERRIDES). onStarted instances "The Society of Keen-Eyed
 * Noticers" (LIFCSSIJNOA3PTE, entered at its marker_teleport) 0.1 s after
 * you accept, wherever you are (at home for the Butler's offer), with a
 * 5 * 60 second exit delay. That delay is not a time limit
 * (players/inc_instances.js 317-357, instances_create_delayed 377-386): after
 * it "Are you stuck? Do you want to leave this place?" asks, Yes, please
 * leaves (which fails the quest, onExitLocation) and No thanks asks again two
 * minutes later (ticket 41). The second location is "Pintura Prosa"
 * (LIFD72UKNOA3679), reached through the clubhouse's Curious Painting
 * (items/club_house_picture.js: verb "jump in", tooltip "Looks inviting",
 * "Try getting closer." past 175 px, which broadcasts the location event
 * that moves you). Requirements: `solved_puzzle` ("Access Clubhouse"),
 * `instance_exit_via_signpost` ("Get the Picture", set by main.js when an
 * instance_exit signpost is used) and, for the first run only,
 * `talk_to_butler` ("Tell your Butler about the club"). Leaving any other
 * way fails the quest (onExitLocation). Rewards: 750 currants and 100
 * Friendly favor; the reminisce pays 200 and 25 and says "Welcome back".
 *
 * The Butler is the end NPC (end_npcs: bag_butler). bag_butler.js doQuests
 * sets `talk_to_butler` once `instance_exit_via_signpost` is set and turns
 * the quest in with its completion text, when the owner comes home within
 * 600 px of the Butler (onPlayerEnter) or walks into its 550 px far hit box
 * (onPlayerCollision). The source's out-of-range prompt (joinClubReturn)
 * has no string in butler_strings.js, so it said nothing; the remake waits
 * the same way. The `world` hook below does this while the quest is open;
 * a player with no Butler (no home yet) tells it on the way out instead.
 *
 * Both places are drawn from players' whole-street pictures (reference only, never shipped) with Tiny Speck's own
 * pieces: clubhouse-art.js and pintura-prosa-room-art.js, measured by tools/room-pieces and drawn by
 * js/measured-room.js. The pictures: The Society of Keen-Eyed Noticers, 4000 x 1500 (empty, and "with everything",
 * which has the frames' first pictures, the buttons, the fireplace, the painting and every quoin), and Pintura
 * Prosa, 3000 x 1000. The same players' snaps of each press of each button gave the ring the pictures turn through
 * and the answer.
 *
 * The village: a field behind a plank fence, rungs up two of the four trunks, four huts and the clubhouse joined by
 * rope bridges. Each hut has one sketch on its wall and one to four red mushrooms in its brown pot: the mushrooms say
 * which frame the sketch belongs in. A wall button under each of the clubhouse's four frames turns its picture, ENTER
 * is by the door. Lost: the location events that wired them (items/wall_button.js), written again here.
 *
 * What the room draws itself, from the same art: the sketches in the frames, the buttons, the door, the lantern over
 * the painting, the furniture (Tiny Speck's own fireplace, bistro chair, black table and gourds) and the signpost.
 */

import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { frameTexture, onLoaded, textureFromUrl } from '../textures.js?v=11bd5173';
import { measuredView } from '../measured-room.js?v=7f9b2b6e';
import { oneArmSignpost } from '../street-render.js?v=6af05fc1';
import { FIREPLACE_FIRE } from '../fireplace-fire-data.js?v=5a1c203d';
import { LAYOUT as CLUB_ART } from './clubhouse-art.js?v=77a500fb';
import { LAYOUT as PROSA_ART } from './pintura-prosa-room-art.js?v=2dc5a726';
import { butlerApi } from '../features/butler-feature.js?v=c2b5f65e';
import { anchorBottomCentre } from '../sprite-feet.js?v=d14cf546';

// source: questInstanceLocation(..., 5*60) -> instances_schedule_exit_prompt (a prompt, not a clock).
export const EXIT_PROMPT_MS = 5 * 60 * 1000;
// source: players/inc_instances.js instances_exit_via_prompt, "no" -> 2*60.
export const PROMPT_AGAIN_MS = 2 * 60 * 1000;
export const STUCK_TEXT = 'Are you stuck? Do you want to leave this place?';
/** The exit delay; QA &stuckpromptms=<ms> (every room) or &clubpromptms=<ms> shortens it (both waits) to see the prompt. */
const promptDelay = (ctx, ms) => Number(ctx.param?.('stuckpromptms')) || Number(ctx.param?.('clubpromptms')) || ms;
export const PICTURE_REACH = 175; // source: club_house_picture jump_in conditions
export const BUTTON_RESET_MS = 1000; // source: wall_switch reset_timer "1000"
export const BUTTON_REACH = 420;
export const SIGNPOST_REACH = 170;
export const INTRO_LINES = Object.freeze([
  'Clubs can be very exclusive!',
  'In this case, only the observant may enter.',
]);
export const WRONG_LINE = 'The door stays shut. Only the observant may enter.';
export const DOOR_LOCKED_LINE = 'Open the clubhouse door first.';
export const PART_1 = 'join_club';
export const REMINISCE = 'join_club_reminisce';
const ART = 'assets/sprites/quest-rooms/clubhouse/';

/* ------------------------------------------------------------------ */
/* The puzzle                                                           */
/* ------------------------------------------------------------------ */

/** The eight sketches, in the order every frame's button turns through them (the players' snaps, press by press). */
export const SKETCH_IDS = Object.freeze(['humbaba', 'lem', 'friendly', 'cosma', 'tii', 'spriggan', 'pot', 'mab']);

/** A frame's pictures from the one it starts on, round the ring. */
const ringFrom = (id) => Object.freeze(SKETCH_IDS.map((_, i) => SKETCH_IDS[(SKETCH_IDS.indexOf(id) + i) % SKETCH_IDS.length]));

/** The four frames, left to right: the picture each starts on, and the one it wants. */
export const FRAMES = Object.freeze([
  Object.freeze({ id: 'f1', options: ringFrom('pot'), answer: 'friendly' }),
  Object.freeze({ id: 'f2', options: ringFrom('humbaba'), answer: 'spriggan' }),
  Object.freeze({ id: 'f3', options: ringFrom('spriggan'), answer: 'humbaba' }),
  Object.freeze({ id: 'f4', options: ringFrom('friendly'), answer: 'cosma' }),
]);

/** One sketch hangs in each hut; the red mushrooms in the hut's brown pot count which frame wants it. */
export const SIGNS = Object.freeze([
  Object.freeze({ hut: 'jars', sketch: 'friendly', mushrooms: 1 }),
  Object.freeze({ hut: 'clothes', sketch: 'spriggan', mushrooms: 2 }),
  Object.freeze({ hut: 'vases', sketch: 'humbaba', mushrooms: 3 }),
  Object.freeze({ hut: 'charms', sketch: 'cosma', mushrooms: 4 }),
]);

export const initialChoices = () => FRAMES.map(() => 0);

/** A frame's button: the next picture, wrapping round. */
export function cycleFrame(choices, index) {
  const next = [...choices];
  const n = FRAMES[index].options.length;
  next[index] = (next[index] + 1) % n;
  return next;
}

export const shownSketch = (choices, index) => FRAMES[index].options[choices[index]];

export function framesSolved(choices) {
  return FRAMES.every((f, i) => f.options[choices[i]] === f.answer);
}

/** Button presses that turn `choices` into the answer (QA autoplay). */
export function pressesToSolve(choices) {
  return FRAMES.map((f, i) => (f.options.indexOf(f.answer) - choices[i] + f.options.length) % f.options.length);
}

/* ------------------------------------------------------------------ */
/* The Society of Keen-Eyed Noticers                                    */
/* ------------------------------------------------------------------ */

export const CLUB_W = CLUB_ART.size[0];
export const CLUB_H = CLUB_ART.size[1];
export const FLOOR = 1390;
/** You come in by the fence at the right (the player in the picture "with everything"). */
export const SPAWN = Object.freeze({ x: 3750, y: FLOOR });

/** Decks (walk lines) and the rope bridges between them, on the pictured planks. */
export const DECKS = Object.freeze({
  charms: { x1: 580, x2: 1090, y: 942 },
  landing: { x1: 1393, x2: 1494, y: 957 },
  jars: { x1: 1005, x2: 1478, y: 618 },
  clothes: { x1: 1720, x2: 2180, y: 606 },
  vases: { x1: 2075, x2: 2500, y: 508 },
  club: { x1: 2810, x2: CLUB_W, y: 594 },
  // Two ledges on the trunks: over the charm hut, and at the foot of the third trunk's rungs. A quoin on each.
  perch: { x1: 520, x2: 718, y: 622 },
  ledge: { x1: 2005, x2: 2195, y: 1000 },
  // The black table in the clubhouse, under the two Qurazy quoins.
  table: { x1: 3806, x2: CLUB_W, y: 512 },
});
/** Each bridge sags to its middle. */
export const BRIDGES = Object.freeze([
  { id: 'b1', from: [1090, 942], mid: [1235, 970], to: [1393, 957] },
  { id: 'b2', from: [1478, 618], mid: [1620, 637], to: [1720, 606] },
  { id: 'b3', from: [2500, 508], mid: [2640, 562], to: [2810, 594] },
]);
/** The huts' roofs and the porch's, as they slope: [x1, y1, x2, y2]. */
export const ROOFS = Object.freeze({
  charms: [662, 732, 1055, 692],
  jars: [1003, 408, 1424, 380],
  clothes: [1684, 370, 2100, 392],
  vases: [2106, 282, 2502, 264],
  porch: [2752, 352, 3340, 342],
});
/** Rungs nailed up the trunks: ground to the charm hut, landing to the jar hut, the third trunk's ledge to the clothes hut. */
export const LADDERS = Object.freeze([
  { id: 'l1', x: 640, yTop: 942, yBot: FLOOR },
  { id: 'l2', x: 1435, yTop: 618, yBot: 957 },
  { id: 'l3', x: 2112, yTop: 606, yBot: 1000 },
]);
/** Each hut's walls, its deck and its sketch (drawn in clubhouse-art.js; the clothes hang over one). */
export const HUTS = Object.freeze({
  charms: { x1: 690, x2: 1000, deck: 'charms', sign: { x: 909, up: 110 } },
  jars: { x1: 1030, x2: 1385, deck: 'jars', sign: { x: 1353, up: 115 } },
  clothes: { x1: 1725, x2: 2060, deck: 'clothes', sign: { x: 1946, up: 118 } },
  vases: { x1: 2140, x2: 2450, deck: 'vases', sign: { x: 2176, up: 109 } },
});
export const CLUBHOUSE = Object.freeze({
  wallX1: 2830,
  wallX2: 3330,
  /** Each frame's sketch: [x, centre y, degrees]; its board is in clubhouse-art.js. */
  frames: Object.freeze([[2914, 456, 0], [3006, 454, -5], [3098, 454, 0.9], [3193, 453, 4.1]].map((f) => Object.freeze(f))),
  frameXs: Object.freeze([2914, 3006, 3098, 3193]),
  frameUp: 140,
  buttonUp: 88,
  enterX: 3287,
  door: Object.freeze({ x: 3362, x1: 3338, x2: 3386, h: 182, foot: 612.5 }),
  fireplaceX: 3575,
  pictureUp: 223,
  roofUp: 252,
});

/**
 * #1644: underside ceiling under the clubhouse interior (from the shut door column to the right
 * edge of the room, flush with the bottom of its planks) so a triple jump from FLOOR
 * cannot pass up through deck_club or around its right end into the closed clubhouse. Solid from
 * below only (`pcPerm: 1`), leaving deck_club above it and the outer porch untouched.
 */
export const CLUB_UNDERSIDE_Y = DECKS.club.y + 40;
/**
 * #1644: vertical door barrier bottom (120 px under the club deck, far over a walking head on
 * FLOOR) so neither a porch jump nor a mid-air arc from below the porch can cross
 * CLUBHOUSE.door.x1 before the puzzle is solved. Opened (`pc_perm: 0`) by setDoor(ctx, true).
 */
export const CLUB_DOOR_BARRIER_BOT = DECKS.club.y + 120;

export function clubPlatforms(kit) {
  const out = [kit.plat(0, FLOOR, CLUB_W, FLOOR, 'invisible', { id: 'club_floor' })];
  for (const [id, d] of Object.entries(DECKS)) out.push(kit.plat(d.x1, d.y, d.x2, d.y, 'wood', { id: `deck_${id}` }));
  for (const b of BRIDGES) {
    out.push(kit.plat(...b.from, ...b.mid, 'invisible', { id: b.id }));
    out.push(kit.plat(...b.mid, ...b.to, 'invisible', { id: `${b.id}_up` }));
  }
  for (const [id, r] of Object.entries(ROOFS)) out.push(kit.plat(...r, 'invisible', { id: `roof_${id}` }));
  out.push(kit.plat(CLUBHOUSE.door.x1, CLUB_UNDERSIDE_Y, CLUB_W, CLUB_UNDERSIDE_Y, 'invisible', { id: 'club_underside', pcPerm: 1, pc_perm: 1 }));
  return out;
}

export function clubWalls(kit) {
  return LADDERS.map((l) => ({ ...kit.ladder(l.x, l.yTop - 6, l.yBot), id: l.id }));
}

export function clubBarriers(open = false) {
  return [{
    id: 'club_door_wall',
    x: CLUBHOUSE.door.x1,
    y: 0,
    h: CLUB_DOOR_BARRIER_BOT,
    pc_perm: open ? 0 : null,
  }];
}

/** Where things the player must see or click sit, in px above their floor. */
export function clickHeights() {
  const out = [];
  for (const [id, hut] of Object.entries(HUTS)) out.push({ id: `sign_${id}`, up: hut.sign.up + 18 });
  CLUBHOUSE.frameXs.forEach((x, i) => out.push({ id: `frame_${i}`, up: CLUBHOUSE.frameUp + 18 }));
  out.push({ id: 'buttons', up: CLUBHOUSE.buttonUp + 13 });
  out.push({ id: 'picture', up: CLUBHOUSE.pictureUp });
  return out;
}

/** The village's quoins, each where the picture "with everything" has it. */
export const CLUB_QUOINS = Object.freeze([
  { id: 'g1', type: 'currants', x: 831, y: 218 },
  { id: 'g2', type: 'currants', x: 1570, y: 208 },
  { id: 'g3', type: 'currants', x: 1598, y: 568 },
  { id: 'g4', type: 'currants', x: 841, y: 657 },
  { id: 'g5', type: 'currants', x: 1778, y: 1242 },
  { id: 'g6', type: 'currants', x: 3166, y: 191 },
  { id: 'd1', type: 'xp', x: 1876, y: 285 },
  { id: 'd2', type: 'xp', x: 3086, y: 124 },
  { id: 'd3', type: 'xp', x: 2654, y: 490 },
  { id: 'd4', type: 'xp', x: 642, y: 1190 },
  { id: 'd5', type: 'xp', x: 2416, y: 1234 },
  { id: 'e1', type: 'energy', x: 1211, y: 310 },
  { id: 'e2', type: 'energy', x: 2648, y: 78 },
  { id: 'e3', type: 'energy', x: 3003, y: 191 },
  { id: 'm1', type: 'mood', x: 2302, y: 190 },
  { id: 'm2', type: 'mood', x: 1229, y: 898 },
  { id: 'f1', type: 'favor', x: 627, y: 503 },
  { id: 'f2', type: 'favor', x: 2110, y: 930 },
  // Inside the clubhouse: one over the painting, energy, mood and two Qurazy quoins (+378 iMG each in the recording).
  { id: 'i0', type: 'xp', x: 3573, y: 385 },
  { id: 'i1', type: 'energy', x: 3463, y: 508 },
  { id: 'i2', type: 'mood', x: 3700, y: 515 },
  { id: 'i3', type: 'qurazy', x: 3898, y: 465 },
  { id: 'i4', type: 'qurazy', x: 3898, y: 408 },
]);

/* ------------------------------------------------------------------ */
/* Pintura Prosa                                                        */
/* ------------------------------------------------------------------ */

export const PROSA_W = PROSA_ART.size[0];
export const PROSA_H = PROSA_ART.size[1];
export const PROSA_FLOOR = 905;
export const PROSA_SPAWN = Object.freeze({ x: 240, y: PROSA_FLOOR });
export const SIGNPOST = Object.freeze({ x: 2650, y: PROSA_FLOOR });

/** The lily pads you can stand on: [centre x, half width, its walk line's left end, its right end], tilted as pictured. */
export const PADS = Object.freeze([
  [472, 46, 808, 802], [563, 47, 790, 790], [718, 86, 700, 700], [1635, 146, 479, 537], [2001, 131, 645, 645],
  [2036, 46, 795, 780], [2283, 88, 713, 713], [2517, 126, 640, 584], [2850, 140, 556, 498],
].map(([x, half, y1, y2], i) => Object.freeze({ id: `pad${i + 1}`, x, half, y1, y2, y: (y1 + y2) / 2 })));

export function prosaPlatforms(kit) {
  const out = [kit.plat(0, PROSA_FLOOR, PROSA_W, PROSA_FLOOR, 'invisible', { id: 'prosa_floor' })];
  for (const p of PADS) out.push(kit.plat(p.x - p.half, p.y1, p.x + p.half, p.y2, 'invisible', { id: p.id }));
  return out;
}

/** Qurazy quoins over the pads (the recording collects five), plus mood, iMG and currants. The picture has none: ours. */
export const PROSA_QUOINS = Object.freeze([
  { id: 'q1', type: 'qurazy', x: 718, y: 700 - 85 },
  { id: 'q2', type: 'qurazy', x: 1635, y: 508 - 85 },
  { id: 'q3', type: 'qurazy', x: 1980, y: 645 - 85 },
  { id: 'q4', type: 'qurazy', x: 2517, y: 612 - 85 },
  { id: 'q5', type: 'qurazy', x: 2830, y: 528 - 85 },
  { id: 'm1', type: 'mood', x: 563, y: 790 - 55 },
  { id: 'm2', type: 'mood', x: 2283, y: 713 - 55 },
  { id: 'x1', type: 'xp', x: 472, y: 805 - 55 },
  { id: 'x2', type: 'xp', x: 1450, y: PROSA_FLOOR - 40 },
  { id: 'x3', type: 'xp', x: 330, y: PROSA_FLOOR - 40 },
  { id: 'x4', type: 'xp', x: 1800, y: PROSA_FLOOR - 40 },
  { id: 'c1', type: 'currants', x: 2580, y: PROSA_FLOOR - 40 },
]);

/* ------------------------------------------------------------------ */
/* Drawing                                                              */
/* ------------------------------------------------------------------ */

/** A frame's sketch: `normal` burnt into the wood, `glow` once the door is open, `red` when ENTER is refused. */
export const sketchPiece = (id, state = 'normal') => `quest_symbol_${state}_${id}_01a_treehousequest1`;

const FURNITURE = 'assets/sprites/furniture/';
const FIRE = FIREPLACE_FIRE[''];
const FIREPLACE_SCALE = 0.95;

/** A deco at the size the picture has it, bottom-centre at x, y (its file's own size says nothing about the room's). */
function sized(ctx, name, x, y, w, h) {
  const spr = ctx.kit.deco(ctx.PIXI, name, x, y);
  onLoaded(spr.texture, () => {
    spr.width = w;
    spr.height = h;
  }, { owner: spr });
  return spr;
}

function buildClub(ctx) {
  const { PIXI, kit } = ctx;
  const view = measuredView(ctx.engine, CLUB_ART, { tsid: 'clubhouse', label: 'The Society of Keen-Eyed Noticers' });
  const cy = DECKS.club.y;
  // furniture/furniture_fireplace.webp: the same pixels as this room's old fireplace.webp copy, with a 3x render (lane sharp).
  view.addChild(kit.deco(PIXI, 'furniture_fireplace', CLUBHOUSE.fireplaceX, cy - 17, { dir: 'assets/sprites/furniture/', scale: FIREPLACE_SCALE }));
  view.addChild(kit.deco(PIXI, '27@3x', 3760, cy - 8, { dir: `${FURNITURE}upgrades/furniture_chair/` }));
  view.addChild(kit.deco(PIXI, '363@3x', 3899.5, cy + 7, { dir: `${FURNITURE}upgrades/furniture_table/` }));
  view.addChild(kit.deco(PIXI, '622@3x', 868, 948, { dir: `${FURNITURE}upgrades/furniture_tabledeco/`, scale: 0.8 }));
  const barriers = clubBarriers(Boolean(ctx.data?.solved));
  if (ctx.data) ctx.data.barriers = barriers;
  return {
    label: 'The Society of Keen-Eyed Noticers',
    width: CLUB_W,
    height: CLUB_H,
    background: view,
    platforms: clubPlatforms(kit),
    walls: clubWalls(kit),
    barriers,
    spawn: { ...SPAWN },
  };
}

/** The fireplace lights when the door opens (Tiny Speck's own fire for it); a still picture without effects. */
function lightFire(ctx) {
  if (!ctx.data.door || (ctx.data.fire && !ctx.data.fire.spr.destroyed)) return;
  const { PIXI } = ctx;
  const [w, h] = FIRE.still;
  const sheet = textureFromUrl(FIRE.sheets[1]);
  const frames = ctx.fx() ? FIRE.seq.map((i) => frameTexture(sheet, new PIXI.Rectangle((i % FIRE.cols) * w, Math.floor(i / FIRE.cols) * h, w, h))) : [];
  const spr = new PIXI.Sprite(frames[0] || textureFromUrl(FIRE.path));
  spr.scale.set(FIREPLACE_SCALE);
  spr.x = CLUBHOUSE.fireplaceX + (FIRE.at[0] - 193 / 2) * FIREPLACE_SCALE;
  spr.y = DECKS.club.y - 17 + (FIRE.at[1] - 133) * FIREPLACE_SCALE;
  ctx.data.fire = { spr: ctx.add(spr, 1), frames };
}

function buildProsa(ctx) {
  const { PIXI, kit } = ctx;
  const view = measuredView(ctx.engine, PROSA_ART, { tsid: 'pintura_prosa', label: 'Pintura Prosa' });
  // Motes drift down between the flying lights (ours).
  const motes = new PIXI.Container();
  ctx.data.motes = [];
  for (let i = 0; i < 40; i++) {
    const m = new PIXI.Graphics();
    const r = 1.2 + kit.hash01(`m${i}`) * 2;
    m.setFillStyle({ color: 0xf4efe6, alpha: 0.35 + kit.hash01(`a${i}`) * 0.3 });
    m.circle(0, 0, r).fill();
    m.x = kit.hash01(`x${i}`) * PROSA_W;
    m.y = 200 + kit.hash01(`y${i}`) * 700;
    motes.addChild(m);
    ctx.data.motes.push({ m, vx: 0.08 + kit.hash01(`v${i}`) * 0.12, vy: 0.12 + kit.hash01(`w${i}`) * 0.18 });
  }
  view.addChild(motes);
  return {
    label: 'Pintura Prosa',
    width: PROSA_W,
    height: PROSA_H,
    background: view,
    platforms: prosaPlatforms(kit),
    walls: [],
    spawn: { ...PROSA_SPAWN },
  };
}

/* ------------------------------------------------------------------ */
/* Room                                                                 */
/* ------------------------------------------------------------------ */

let overlayEl = null;

/** The location's arrival overlay: big white lines, "Click anywhere...". */
function overlayLine(ctx, text) {
  if (typeof document === 'undefined') return Promise.resolve();
  if (!overlayEl) {
    const host = document.getElementById('rook-woods-hud')?.parentElement || document.getElementById('game-root') || document.body;
    overlayEl = document.createElement('div');
    overlayEl.className = 'clubhouse-overlay';
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.style.cssText = 'position:absolute;inset:0;z-index:86;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;cursor:pointer;text-align:center;padding:0 16px';
    host.appendChild(overlayEl);
  }
  overlayEl.innerHTML = `<p style="margin:0;max-width:560px;font:900 clamp(1.4rem,4vw,2.3rem)/1.15 Nunito,'Trebuchet MS',sans-serif;color:#fff;text-shadow:0 2px 0 #2a2a2a,0 0 14px rgba(0,0,0,.6)"></p>
    <span style="font:800 .8rem Nunito,sans-serif;color:#fff;text-shadow:0 1px 2px #000">&#9656; Click anywhere&hellip;</span>`;
  overlayEl.querySelector('p').textContent = text;
  overlayEl.style.display = 'flex';
  ctx.setData('clubOverlay', text);
  return new Promise((resolve) => {
    const onKey = (event) => {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') {
        event.preventDefault();
        done();
      }
    };
    const done = () => {
      if (ctx.data.overlayNext !== done) return;
      overlayEl.style.display = 'none';
      overlayEl.removeEventListener('click', done);
      window.removeEventListener('keydown', onKey, true);
      ctx.setData('clubOverlay', '');
      ctx.data.overlayNext = null;
      resolve();
    };
    ctx.data.overlayNext = done;
    overlayEl.addEventListener('click', done);
    window.addEventListener('keydown', onKey, true);
  });
}

/**
 * Ticket 41: the arrival lines and the camera pan belong to the clubhouse scene. A street drawn
 * over it (a trip that was already under way) never gets them.
 */
export function inClub(ctx) {
  return Boolean(ctx.engine?.inScene?.()) && ctx.stage === 'clubhouse';
}

async function intro(ctx) {
  ctx.data.phase = 'intro';
  ctx.data.pan = { x: CLUBHOUSE.fireplaceX - 480, y: DECKS.club.y - 300, k: 0, on: true, at: Date.now() };
  await ctx.wait(ctx.fx() ? 700 : 100);
  for (const line of INTRO_LINES) {
    if (ctx.data.left || !inClub(ctx)) return;
    await overlayLine(ctx, line);
  }
  ctx.data.pan.on = false;
  ctx.data.pan.at = Date.now();
  if (ctx.data.phase === 'intro') ctx.data.phase = 'puzzle';
}

const PAN_MS = 900;
function stepPan(ctx) {
  const pan = ctx.data.pan;
  if (!pan || !inClub(ctx)) return;
  // Wall-clock easing, so a slow frame rate does not stretch the pan.
  const t = Math.min(1, (Date.now() - pan.at) / PAN_MS);
  pan.k = pan.on ? Math.max(pan.k, t) : Math.min(pan.k, 1 - t);
  if (pan.k <= 0 && !pan.on) {
    ctx.data.pan = null;
    return;
  }
  const cam = ctx.engine.camera;
  if (!cam) return;
  const ease = pan.k * pan.k * (3 - 2 * pan.k);
  const tx = Math.max(0, Math.min(CLUB_W - cam.w, pan.x));
  const ty = Math.max(0, Math.min(CLUB_H - cam.h, pan.y));
  ctx.engine.nudgeCamera?.((cam.x - tx) * ease, (cam.y - ty) * ease);
}

function enterClub(ctx) {
  const { PIXI } = ctx;
  ctx.data.promptAt ||= Date.now() + promptDelay(ctx, EXIT_PROMPT_MS);
  ctx.data.choices ||= initialChoices();
  ctx.data.quoins = spawnRoomQuoins(ctx, CLUB_QUOINS);
  const cy = DECKS.club.y;
  // The frames' sketches, and the button under each.
  ctx.data.frames = CLUBHOUSE.frames.map(([x, y, deg]) => {
    const sketch = new PIXI.Container();
    sketch.position.set(x, y);
    sketch.angle = deg;
    return { x, sketch: ctx.add(sketch, 2) };
  });
  redrawFrames(ctx);
  ctx.data.buttons = [...FRAMES.map((f, i) => ({ id: f.id, index: i, x: CLUBHOUSE.frameXs[i] })), { id: 'enter', index: -1, x: CLUBHOUSE.enterX }]
    .map((b) => makeButton(ctx, b, cy - CLUBHOUSE.buttonUp));
  // The door: shut until the frames are right, then gone (the snaps of the open clubhouse).
  const { door: d } = CLUBHOUSE;
  ctx.data.door = ctx.add(sized(ctx, 'door_asset_apartment_lobby', d.x, d.foot, 48, d.h), 3);
  setDoor(ctx, Boolean(ctx.data.solved));
  if (ctx.data.solved) lightFire(ctx);
  // The Curious Painting over the fireplace, a lantern hanging before it.
  const pic = new ctx.PIXI.Sprite(textureFromUrl(`${ART}club_house_picture.webp`));
  anchorBottomCentre(pic, 'held');
  pic.scale.set(0.74);
  pic.x = CLUBHOUSE.fireplaceX;
  pic.y = cy - CLUBHOUSE.pictureUp + 56;
  pic.zIndex = 2;
  ctx.data.picture = ctx.register({ classId: 'club_house_picture', label: 'Curious Painting', subtitle: 'Looks inviting', sprite: pic });
  const lantern = ctx.add(sized(ctx, 'jethimadh_int_lantern_1', 3566, 652, 355, 533), 3);
  lantern.eventMode = 'none';
  ctx.data.prevX = ctx.player?.x ?? SPAWN.x;
  if (!ctx.data.introDone) {
    ctx.data.introDone = true;
    intro(ctx);
  }
}

function makeButton(ctx, b, y) {
  const { PIXI } = ctx;
  const c = new PIXI.Container();
  const out = new PIXI.Sprite(textureFromUrl(`${ART}wall_button_lockOut.webp`));
  const inn = new PIXI.Sprite(textureFromUrl(`${ART}wall_button_lockIn.webp`));
  for (const s of [out, inn]) {
    s.anchor.set(0.5);
    s.scale.set(0.72);
    c.addChild(s);
  }
  inn.visible = false;
  c.x = b.x;
  c.y = y;
  c.zIndex = 3;
  const target = ctx.register({
    classId: 'clubhouse_wall_button',
    label: b.index < 0 ? 'Enter Button' : 'Wall Button',
    subtitle: b.index < 0 ? 'By the clubhouse door' : 'Under a picture frame',
    sprite: c,
    clubButton: b,
  });
  return { ...b, target, out, inn, upAt: 0 };
}

/** PURE (#353): feet at `y` are in the shut door's way: on the club deck or anywhere above it (the roof is at CLUBHOUSE.roofUp). */
export function shutDoorColumn(y) {
  return Number.isFinite(y) && y <= DECKS.club.y + 4;
}

function setDoor(ctx, open) {
  for (const list of [ctx.engine?.street?.barriers, ctx.data?.barriers]) {
    if (!Array.isArray(list)) continue;
    for (const b of list) if (b?.id === 'club_door_wall') b.pc_perm = open ? 0 : null;
  }
  const door = ctx.data.door;
  if (!door || door.destroyed) return;
  door.visible = !open;
}

function redrawFrames(ctx) {
  const state = ctx.data.solved ? 'glow' : ctx.data.refused ? 'red' : 'normal';
  for (const [i, f] of (ctx.data.frames || []).entries()) {
    const c = f.sketch;
    if (!c || c.destroyed) continue;
    c.removeChildren().forEach((ch) => ch.destroy());
    c.addChild(ctx.kit.deco(ctx.PIXI, sketchPiece(shownSketch(ctx.data.choices, i), state), 0, 0, { ay: 0.5 }));
  }
}

function press(ctx, button) {
  const b = ctx.data.buttons.find((x) => x.id === button.id);
  if (!b) return;
  if (!ctx.near(b.x, DECKS.club.y, BUTTON_REACH)) {
    ctx.toast('Walk over to the clubhouse first.', 1800);
    return;
  }
  b.out.visible = false;
  b.inn.visible = true;
  b.upAt = Date.now() + BUTTON_RESET_MS;
  ctx.data.presses = (ctx.data.presses || 0) + 1;
  ctx.sound('SWITCH_PRESS_BLOOIAN', { volume: 0.45 });
  if (ctx.data.solved) return;
  if (b.index >= 0) {
    ctx.data.choices = cycleFrame(ctx.data.choices, b.index);
    ctx.data.refused = false;
    redrawFrames(ctx);
    return;
  }
  // ENTER: the frames are checked.
  if (framesSolved(ctx.data.choices)) {
    solvePuzzle(ctx);
  } else {
    ctx.data.wrong = (ctx.data.wrong || 0) + 1;
    ctx.data.shakeUntil = Date.now() + 700;
    ctx.data.refused = true;
    redrawFrames(ctx);
    ctx.sound('CLICK_FAILURE', { volume: 0.5 });
    ctx.floatText(CLUBHOUSE.door.x - 40, DECKS.club.y - 190, WRONG_LINE, '#ffe7a8');
  }
}

function solvePuzzle(ctx) {
  ctx.data.solved = true;
  ctx.data.phase = 'open';
  ctx.progress('solved_puzzle');
  redrawFrames(ctx);
  setDoor(ctx, true);
  lightFire(ctx);
  ctx.sound('REVEAL_1', { volume: 0.55 });
  setTimeout(() => ctx.sound('DOOR_OPEN', { volume: 0.6 }), 350);
  ctx.floatText(CLUBHOUSE.door.x, DECKS.club.y - 170, 'The door swings open!', '#ffffff');
}

async function jumpIn(ctx) {
  if (!ctx.data.solved || ctx.data.jumping) return;
  ctx.data.jumping = true;
  ctx.sound('TELEPORT_AWAY', { volume: 0.5 });
  await ctx.gotoStage('pintura');
  ctx.data.jumping = false;
}

/**
 * players/inc_instances.js instances_show_exit_prompt 322-344 (G304: a prompts_add with
 * icon_buttons and no timeout, the bottom-right prompt stack) and instances_exit_via_prompt
 * 346-357: Yes, please leaves; No thanks asks again two minutes later.
 */
export function maybePromptStuck(ctx, now = Date.now()) {
  if (ctx.data.prompting || !ctx.data.promptAt || now < ctx.data.promptAt) return false;
  if (ctx.data.phase === 'intro' || ctx.data.phase === 'done' || ctx.data.jumping) return false;
  if (ctx.dialogOpen?.() || ctx.cardOpen?.()) return false;
  ctx.data.prompting = true;
  ctx.prompt({
    text: STUCK_TEXT,
    iconButtons: true,
    choices: [
      { label: 'Yes, please', value: 'yes' },
      { label: 'No thanks', value: 'no' },
    ],
  }).then((choice) => {
    ctx.data.prompting = false;
    if (choice === 'yes') ctx.leave({ transition: ctx.fx() });
    else if (choice === 'no') ctx.data.promptAt = Date.now() + promptDelay(ctx, PROMPT_AGAIN_MS);
  });
  return true;
}

function enterProsa(ctx) {
  ctx.data.phase = 'prosa';
  // Pintura Prosa is its own instance in the source (clubhouse_part_2, entered by the painting's
  // lost location event): a fresh 5 * 60 exit delay, as the remake's clock started afresh before.
  ctx.data.promptAt = Date.now() + promptDelay(ctx, EXIT_PROMPT_MS);
  ctx.data.quoins = spawnRoomQuoins(ctx, PROSA_QUOINS);
  const c = oneArmSignpost(ctx.PIXI, 'Exit', { left: false });
  c.x = SIGNPOST.x;
  c.y = SIGNPOST.y - 20;
  ctx.data.signpost = ctx.register({ classId: 'clubhouse_signpost', label: 'Signpost', subtitle: 'The way back', sprite: c });
}

async function exitPainting(ctx) {
  if (ctx.data.phase === 'done') return;
  if (!ctx.data.solved) {
    ctx.toast(DOOR_LOCKED_LINE, 1800);
    return;
  }
  if (!ctx.near(SIGNPOST.x, SIGNPOST.y, SIGNPOST_REACH)) {
    ctx.toast('Walk up to the signpost first.', 1800);
    return;
  }
  ctx.data.phase = 'done';
  ctx.progress('instance_exit_via_signpost');
  ctx.solve();
  await ctx.wait(300);
  // A signpost move out (main.js 1069-1082 signpost.instance_exit), not a teleport: the trip plays
  // its one SIGNPOST_TRAVEL (#674: this room played it a second time before the trip's).
  ctx.leave({ transition: ctx.fx(), via: 'signpost' });
}

/** Quoins with Qurazy ones that pay once per quest (a fresh run would otherwise farm them). */
function spawnRoomQuoins(ctx, list) {
  const seen = ctx.memory(`qurazy:${ctx.questId}`);
  return list.map((q) => {
    const type = q.type === 'qurazy' && seen[q.id] ? 'xp' : q.type;
    const spr = ctx.add(ctx.quoinSprite(type, q.x, q.y, type === 'qurazy' ? 0.85 : 0.7), 30);
    return { ...q, type, spr, taken: false };
  });
}

function takeRoomQuoins(ctx) {
  const p = ctx.player;
  if (!p) return;
  const t = Date.now() / 1000;
  const seen = ctx.memory(`qurazy:${ctx.questId}`);
  for (const q of ctx.data.quoins || []) {
    if (q.taken || !q.spr || q.spr.destroyed) continue;
    q.spr.y = q.y + Math.sin(t * 2.4 + q.x / 80) * 5;
    // Ticket 37: the street quoin's own box (kit.js touchesQuoin, items/quoin.js onPlayerCollision 156).
    if (ctx.kit.touchesQuoin(ctx, q)) {
      // Ticket 94: at the daily limit it stays, as a street quoin does.
      if (ctx.collectQuoin(q.type, q.x, q.y)?.reason === 'daily_limit') continue;
      q.taken = true;
      q.spr.visible = false;
      if (q.type === 'qurazy') {
        seen[q.id] = Date.now();
        ctx.data.qurazy = (ctx.data.qurazy || 0) + 1;
        ctx.sound('QUORAZY_QUOIN', { volume: 0.6 });
      }
    }
  }
}

/** The Butler's turn-in while its award is up (one at a time). */
let butlerTurnIn = null;
/** #1644: quests recovered from a pre-fix bypass save that still need a one-shot turn-in even if talk_to_butler was already set. */
const recoveredTurnIn = new Set();

/**
 * #1644: recover saves stuck after bypassing the shut clubhouse door before this fix (triple-jumping
 * through deck_club into the painting and exiting Pintura Prosa via its signpost without setting
 * `solved_puzzle`). A player can only hold `instance_exit_via_signpost` on these quests if they
 * already traversed the clubhouse painting and exited Pintura Prosa, so crediting `solved_puzzle`
 * unsticks both `join_club` and `join_club_reminisce`.
 */
export function recoverClubhouseSave(w) {
  let recovered = false;
  for (const id of [PART_1, REMINISCE]) {
    if (!w.questActive(id)) continue;
    if (w.questProgress(id, 'instance_exit_via_signpost') && !w.questProgress(id, 'solved_puzzle')) {
      w.progressQuest(id, 'solved_puzzle');
      recoveredTurnIn.add(id);
      recovered = true;
    }
  }
  if (recovered) w.save?.();
  return recovered;
}

export const room = {
  id: 'clubhouse',
  title: 'Join the Club',
  kicker: 'The Society of Keen-Eyed Noticers',
  icon: `${ART}club_house_picture.webp`,
  theme: 'dark',
  hubName: 'Join the Club',
  // The 5 * 60 exit delay is a prompt, not a clock (maybePromptStuck).
  durationMs: 0,
  // Glitch's own jump (142 px up): the pictured decks and roofs are spaced for it.
  clientJump: true,
  /** The village's dusk and the painting's night are drawn in: the world-only Dametime tint stays off (G99). */
  ownLight: true,
  firstStage: 'clubhouse',
  leaveText: 'Leave the club before you get the picture? You will have to start over.',
  travelText: 'Find the way out, or use Leave.',

  stageLabel(stage) {
    return stage === 'pintura' ? 'Pintura Prosa' : 'The Society of Keen-Eyed Noticers';
  },

  build(ctx, stage) {
    return stage === 'pintura' ? buildProsa(ctx) : buildClub(ctx);
  },

  enter(ctx, stage) {
    if (stage === 'pintura') enterProsa(ctx);
    else enterClub(ctx);
  },

  tick(ctx, dtMs) {
    const now = Date.now();
    maybePromptStuck(ctx, now);
    if (ctx.stage === 'pintura') {
      for (const d of ctx.data.motes || []) {
        if (d.m.destroyed) continue;
        d.m.x += d.vx * dtMs * 0.06;
        d.m.y += d.vy * dtMs * 0.06;
        if (d.m.y > PROSA_FLOOR) d.m.y = 200;
        if (d.m.x > PROSA_W) d.m.x = 0;
      }
      takeRoomQuoins(ctx);
      return;
    }
    stepPan(ctx);
    for (const b of ctx.data.buttons || []) {
      if (b.upAt && now >= b.upAt) {
        b.upAt = 0;
        b.out.visible = true;
        b.inn.visible = false;
      }
    }
    for (const [i, f] of (ctx.data.frames || []).entries()) {
      if (!f.sketch || f.sketch.destroyed) continue;
      const shaking = ctx.data.shakeUntil && now < ctx.data.shakeUntil;
      f.sketch.x = f.x + (shaking ? Math.sin(now / 30 + i) * 3 : 0);
    }
    if (ctx.data.refused && now >= ctx.data.shakeUntil) {
      ctx.data.refused = false;
      redrawFrames(ctx);
    }
    const fire = ctx.data.fire;
    if (fire?.frames.length && !fire.spr.destroyed) fire.spr.texture = fire.frames[Math.floor((now / 1000) * FIRE.fps) % fire.frames.length];
    // The shut door is solid from both sides, and with the wall over it up to the roof (252 px) and past
    // it: #353, it stopped only feet under the door's 150 px, so a triple jump (up to about 250 px) cleared
    // it into the clubhouse. The column above the deck is all shut, over the porch roof too.
    const p = ctx.player;
    if (p && !ctx.data.solved && shutDoorColumn(p.y)) {
      const { x1, x2 } = CLUBHOUSE.door;
      if (p.x > x1 - 14 && p.x < x2 + 14) {
        p.x = (ctx.data.prevX ?? p.x) <= (x1 + x2) / 2 ? x1 - 14 : x2 + 14;
        p.vx = 0;
      }
    }
    if (p) ctx.data.prevX = p.x;
    takeRoomQuoins(ctx);
  },

  physics(ctx) {
    return ctx.data.phase === 'intro' && inClub(ctx) ? { speed: 0, jump: 0 } : null;
  },

  verbs(ctx, target) {
    if (target.clubButton) {
      const enter = target.clubButton.index < 0;
      return [{ id: 'press', label: 'Press', enabled: true, durationMs: 0, tooltip: enter ? 'Ask to be let in' : 'Change the picture' }];
    }
    if (target === ctx.data.picture) {
      if (!ctx.data.solved) {
        return [{ id: 'jump_in', label: 'Jump in', enabled: false, durationMs: 0, tooltip: 'Looks inviting', reason: DOOR_LOCKED_LINE }];
      }
      const close = ctx.near(CLUBHOUSE.fireplaceX, DECKS.club.y, PICTURE_REACH);
      return [{ id: 'jump_in', label: 'Jump in', enabled: close, durationMs: 0, tooltip: 'Looks inviting', reason: close ? '' : 'Try getting closer.' }];
    }
    if (target === ctx.data.signpost) return [{ id: 'exit', label: 'Go back', enabled: true, durationMs: 0, tooltip: 'Leave the painting' }];
    return [];
  },

  runVerb(ctx, target, verbId) {
    if (target.clubButton && verbId === 'press') {
      press(ctx, target.clubButton);
      return true;
    }
    if (target === ctx.data.picture && verbId === 'jump_in') {
      if (!ctx.data.solved) ctx.toast(DOOR_LOCKED_LINE, 1800);
      else if (ctx.near(CLUBHOUSE.fireplaceX, DECKS.club.y, PICTURE_REACH)) jumpIn(ctx);
      else ctx.toast('Try getting closer.', 1600);
      return true;
    }
    if (target === ctx.data.signpost && verbId === 'exit') {
      exitPainting(ctx);
      return true;
    }
    return false;
  },

  objective(ctx) {
    const qurazy = ['qurazy', String(ctx.data.qurazy || 0)];
    if (ctx.stage === 'pintura') {
      return { text: ctx.data.phase === 'done' ? 'You got the picture.' : 'Get the picture: find the signpost out of the painting.', stats: [qurazy] };
    }
    if (ctx.data.phase === 'intro') return { text: INTRO_LINES[0], stats: [] };
    if (ctx.data.solved) return { text: 'The door is open. The painting by the fire looks inviting.', stats: [qurazy] };
    return { text: 'Access the clubhouse: only the observant may enter.', stats: [['presses', String(ctx.data.presses || 0)]] };
  },

  onLeave(ctx, outcome) {
    // Your Butler hears about the club at home (world.onTick); without one,
    // coming back through the signpost tells it.
    if (outcome === 'complete' && ctx.questId === PART_1 && !butlerApi.owned()) ctx.progress('talk_to_butler');
    return { leaveFlag: 'instance_exit_via_signpost' };
  },

  world: {
    /** bag_butler.js doQuests: back from the painting, the Butler hears about it when you come near. */
    onTick(w) {
      recoverClubhouseSave(w);
      if (butlerTurnIn) return;
      if (w.questActive(REMINISCE)
        && w.questProgress(REMINISCE, 'solved_puzzle')
        && w.questProgress(REMINISCE, 'instance_exit_via_signpost')
        && !w.engine?.busy?.({ ignoreHome: true })) {
        butlerTurnIn = Promise.resolve(w.turnInQuest(REMINISCE))
          .finally(() => { butlerTurnIn = null; });
        return;
      }
      if (!w.questActive(PART_1)) {
        recoveredTurnIn.delete(PART_1);
        return;
      }
      if (!w.questProgress(PART_1, 'instance_exit_via_signpost')) return;
      if (w.questProgress(PART_1, 'talk_to_butler')) {
        if (recoveredTurnIn.has(PART_1) && w.questProgress(PART_1, 'solved_puzzle') && !w.engine?.busy?.({ ignoreHome: true })) {
          recoveredTurnIn.delete(PART_1);
          const heard = butlerApi.owned() && butlerApi.questReady(w.engine) ? butlerApi.hearQuest(w.engine, PART_1) : null;
          butlerTurnIn = Promise.resolve(w.turnInQuest(PART_1, heard ? { payload: { iconUrl: heard.portrait } } : {}))
            .finally(() => { butlerTurnIn = null; });
        }
        return;
      }
      const owned = butlerApi.owned();
      if (owned ? !butlerApi.questReady(w.engine) : w.engine?.busy?.({ ignoreHome: true })) return;
      recoveredTurnIn.delete(PART_1);
      const heard = owned ? butlerApi.hearQuest(w.engine, PART_1) : null;
      w.progressQuest(PART_1, 'talk_to_butler');
      w.engine?.setData?.('clubButler', heard ? 'heard' : 'no-butler');
      butlerTurnIn = Promise.resolve(w.turnInQuest(PART_1, heard ? { payload: { iconUrl: heard.portrait } } : {}))
        .finally(() => { butlerTurnIn = null; });
    },
  },

  clear(ctx) {
    // Runs on every scene change too; only a real leave ends the intro.
    if (!ctx.data._leaving) return;
    // The stuck prompt goes with the room (instances_cancel_exit_prompt; the runtime removes it).
    ctx.data.promptAt = 0;
    ctx.data.left = true;
    ctx.data.overlayNext?.();
    if (overlayEl) overlayEl.style.display = 'none';
  },

  publish(ctx) {
    ctx.setData('clubStage', ctx.stage || '');
    ctx.setData('clubPromptIn', ctx.data.promptAt ? String(Math.max(0, Math.round((ctx.data.promptAt - Date.now()) / 1000))) : '');
    ctx.setData('clubPhase', ctx.data.phase || '');
    ctx.setData('clubChoices', (ctx.data.choices || []).map((c, i) => FRAMES[i].options[c]).join(','));
    ctx.setData('clubSolved', ctx.data.solved ? '1' : '0');
    ctx.setData('clubWrong', String(ctx.data.wrong || 0));
    ctx.setData('clubQurazy', String(ctx.data.qurazy || 0));
  },

  /** G971: the intro, the frames set and ENTER (wrong: ENTER refused), into the painting, then out by its signpost. */
  autoplaySteps(ctx, mode) {
    if (mode === 'intro') return ['intro'];
    if (mode === 'wrong') return ['intro', 'wrong'];
    if (mode === 'puzzle') return ['intro', 'solved'];
    return mode === 'prosa' ? ['intro', 'solved', 'painting'] : ['intro', 'solved', 'painting', 'exit'];
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    const wait = (ms) => ctx.wait(ms);
    for (let i = 0; i < 20 && !ctx.data.overlayNext; i++) await wait(150);
    while (ctx.data.overlayNext) {
      ctx.data.overlayNext();
      await wait(350);
    }
    for (let i = 0; i < 200 && ctx.data.phase === 'intro'; i++) await wait(150);
    ctx.step('intro', ctx.data.phase !== 'intro');
    if (mode === 'intro') return 'intro';
    const cy = DECKS.club.y;
    const pressBtn = async (id, times = 1) => {
      const b = ctx.data.buttons.find((x) => x.id === id);
      ctx.place(b.x - 24, cy);
      await wait(250);
      for (let k = 0; k < times; k++) {
        room.runVerb(ctx, b.target, 'press');
        await wait(220);
      }
    };
    if (mode === 'wrong') {
      const before = ctx.data.wrong || 0;
      await pressBtn('enter');
      ctx.step('wrong', !ctx.data.solved && (ctx.data.wrong || 0) === before + 1);
      return ctx.data.solved ? 'unexpected' : 'wrong';
    }
    const need = pressesToSolve(ctx.data.choices);
    for (const [i, n] of need.entries()) if (n) await pressBtn(FRAMES[i].id, n);
    await pressBtn('enter');
    if (!ctx.step('solved', ctx.data.solved === true)) return 'stuck:unsolved';
    await wait(500);
    ctx.place(CLUBHOUSE.door.x2 + 40, cy);
    await wait(300);
    for (const q of ctx.data.quoins.filter((x) => x.x > CLUBHOUSE.door.x2)) {
      ctx.place(q.x, q.x > DECKS.table.x1 ? DECKS.table.y : cy);
      for (let k = 0; k < 12 && !q.taken; k++) await wait(100);
    }
    if (mode === 'puzzle') return 'solved';
    ctx.place(CLUBHOUSE.fireplaceX + 30, cy);
    await wait(300);
    room.runVerb(ctx, ctx.data.picture, 'jump_in');
    for (let i = 0; i < 60 && ctx.stage !== 'pintura'; i++) await wait(150);
    for (let i = 0; i < 30 && !ctx.data.signpost; i++) await wait(150);
    if (!ctx.step('painting', ctx.stage === 'pintura' && Boolean(ctx.data.signpost))) return 'stuck:painting';
    if (mode === 'prosa') return 'prosa';
    for (const q of [...ctx.data.quoins].sort((a, b) => a.x - b.x)) {
      const pad = PADS.find((pp) => Math.abs(pp.x - q.x) <= pp.half && q.y < pp.y);
      ctx.place(q.x, pad ? pad.y1 + ((q.x - pad.x + pad.half) / (2 * pad.half)) * (pad.y2 - pad.y1) : PROSA_FLOOR);
      for (let k = 0; k < 12 && !q.taken; k++) await wait(100);
    }
    ctx.place(SIGNPOST.x - 30, SIGNPOST.y);
    await wait(400);
    room.runVerb(ctx, ctx.data.signpost, 'exit');
    for (let i = 0; i < 40 && runOutcome(run) !== 'complete'; i++) await wait(200);
    return ctx.step('exit', ctx.data.phase === 'done' && runOutcome(run) === 'complete') ? 'exited' : 'stuck';
  },
};
