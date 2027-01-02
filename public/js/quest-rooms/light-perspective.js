/**
 * Walk Toward the Light (quests/puzzle_level_light_perspective.js + _rem).
 *
 * Source: onStarted makes a private copy of LIFV3KVHV583MC6 (the reminisce
 * copy LIFS98777QB3P4B, both "Walk Toward The Light" in hub 135) with a
 * 5 * 60 second exit delay at (-3445, -159); leaving before the end fails the
 * quest. The goal is the `solved_puzzle` flag (the reminisce adds `leave`).
 * Rewards: 1500 currants, 200 mood, 150 Cosma favor (reminisce 350 / 200 /
 * 50, offered by the Play Cube an hour after the first run). Focusing orbs,
 * Spinach, Rainbow Juice and Alphabet Sauce refuse inside it: "I'd say, doing
 * that would give you an unfair advantage."
 *
 * Neither template is in the locations dump. The puzzle is the one a full run
 * recorded by its designer shows (reference video Et0RkY43A5Q): a dark
 * room where hanging bulbs, ceiling spotlights and mixing lamps reveal cloud
 * platforms of their own colour. Each lesson is the designer's own sign text:
 *  1. "What would the world be without light?" / "Light up your path to find
 *     the way." Touch the yellow orb, the yellow bulb shows a yellow cloud.
 *  2. "But remember, not all lights stay on forever." The bulb goes out.
 *  3. "Sometimes you encounter a wall, but it is only a wall if you see it as
 *     one." A red spotlight paints a striped red wall; the red orb puts it
 *     out for a while, the blue orb shows the blue cloud behind it. A second
 *     red wall stands on the step beyond.
 *  4. "Other times, you need to fall" ... "to find something you couldn't see
 *     before": yellow and blue orbs show two clouds too far apart; the red
 *     orb that lights the middle one waits on the floor below (it stays on).
 *  5. "In some cases, you'll need to mix colors to reveal the correct path."
 *     A red/yellow switch on the ledge and a blue one reached only from the
 *     yellow clouds feed one double-bulb lamp: red + blue makes purple, the
 *     way across (yellow + blue makes green, the way back up).
 *  6. Two stacked red/yellow/blue switches: red with yellow makes orange.
 *  7. An always-on yellow spotlight, two blue ones its orbs light, two more
 *     red walls, then "Astounding! You truly are a Champ!", three quoins and
 *     the EXIT door on the floor below.
 * Falls land on the dark floor; each section has a ladder back to its start
 * (the first a step you jump), and a pillar under each ledge keeps you from
 * walking past a section underneath until you have stood on that ledge (the
 * pictures have each go then). Timings are read off the footage (bulbs ~6-10 s);
 * the floor's red light stays on.
 *
 * The place is the pictures' (light-perspective-art.js, by tools/room-pieces): mackenzie's whole-street picture and
 * 22 of cleops' (research/eleven-snaps/Quest Locations, reference only) at 1:1, 8000 x 800. The quest puts you at
 * -3445, -159 of an 8000 wide street, 555, 641 here: on the start ledge. Every piece is Tiny Speck's own: the stone
 * ledges, floor and pillars (ground_rail_1, ground_rail_filler), the ladders, hanging_lightbulb bulbs, the lamp
 * shades (bling_mushroom_tree_2), the light cones (rookhall_spotlight), the striped red walls
 * (arbito_finishline_bar_close), the orbs and their glow (treehouselight_round_on_limbo1, light_spot), the switch
 * lanterns (treehouselight_lantern_off_limbo1) on their pipes (puzzletube_off_*), the cloud dishes, the door and the
 * EXIT plank. Each lit thing is a piece the code shows or hides by its id; cleops' pictures show each lit.
 *
 * Ours, for want of a source: which orb lights which light (the pictures show the orbs beside the lights they
 * match), the timings, the green and purple clouds of the first mixing lamp and the green and purple of the second
 * (no picture shows those mixes), the third blue spot's cloud and what lights it, a lit switch's look
 * (treehouselight_lantern_on_limbo1 in its colour), the last red wall standing only under the high ledge (the one
 * by the door), the words' places after the first sign, the quoins, and the walk lines, which run along the middle
 * of each ledge's and cloud's lit top. Clouds hold you on the middle four fifths of the dish.
 */

import { BODY_H, pushOutOfSolids, spawnQuoins, takeQuoins } from './puzzle-kit.js?v=24d49259';
import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { measuredView } from '../measured-room.js?v=7f9b2b6e';
import { LAYOUT } from './light-perspective-art.js?v=3e20e947';

const W = 8000;
const H = 800;
/** Where feet stand on the floor (the stone's lit top, 720 to 730 in the pictures). */
export const LOW = 726;
const FALL_Y = H - 30;

/**
 * Glitch's own jump (room.clientJump; GSJS config_base.js `normal`): 570 px/s up, gravity 1190, 142 px high, 335 px/s
 * across. How far across a jump carries you to land `rise` px higher (a drop is a negative rise).
 */
export const JUMP = Object.freeze({ rise: 142, vy: 570, g: 1190, vx: 335 });
export function jumpAcross(rise) {
  if (rise > JUMP.rise) return 0;
  return JUMP.vx * (JUMP.vy / JUMP.g + Math.sqrt((2 * (JUMP.rise - rise)) / JUMP.g));
}

/**
 * source: quests/puzzle_level_light_perspective.js onStarted 93 (and _rem 114): questInstanceLocation(..., 5*60, ...). That exit delay is the "Are you stuck?" prompt
 * (players/inc_instances.js 317-357), not a clock: the room stays open until you leave.
 */
export const EXIT_PROMPT_MS = 5 * 60 * 1000;
// Footage: the first yellow bulb is out ~6 s after the touch, the wall's blue
// bulb and the red wall's dark spell last a little longer, the "fall" yellow
// and blue pair ~10 s; the floor's red bulb never goes out.
export const ORB_MS = Object.freeze({ short: 6000, wall: 8000, pair: 10000 });
const FLICKER_MS = 1500;

export const LIGHT_COLORS = Object.freeze({
  red: { hex: 0xff5b4d, dim: 0xc8463c, css: '#ff6b5d', label: 'Red' },
  yellow: { hex: 0xf3d33c, dim: 0xc2a62a, css: '#f3d33c', label: 'Yellow' },
  blue: { hex: 0x4d6bff, dim: 0x3b52c4, css: '#7d93ff', label: 'Blue' },
  orange: { hex: 0xf59a2c, dim: 0xc27621, css: '#f5a24a', label: 'Orange' },
  green: { hex: 0x3fbf5a, dim: 0x2f9446, css: '#5fd27a', label: 'Green' },
  purple: { hex: 0xb34fd8, dim: 0x8a3ca8, css: '#c77ae6', label: 'Purple' },
});

/** The colour two lamp feeds make (one pick per switch panel). */
export function mixColor(picks) {
  const set = new Set((picks || []).filter(Boolean));
  if (!set.size) return null;
  if (set.size === 1) return [...set][0];
  const has = (a, b) => set.size === 2 && set.has(a) && set.has(b);
  if (has('red', 'yellow')) return 'orange';
  if (has('yellow', 'blue')) return 'green';
  if (has('red', 'blue')) return 'purple';
  return null;
}

/* ------------------------------------------------------------------ */
/* Layout                                                               */
/* ------------------------------------------------------------------ */

/** A cloud dish in the pictures (centre, foot, width, height): it holds you on its lit top, the middle four fifths. */
const dish = (id, light, color, x, b, w, h) => ({ id, light, color, x1: Math.round(x - w * 0.4), x2: Math.round(x + w * 0.4), y: Math.round(b - h + 8) });

/**
 * The whole level in the pictures' px (y down; a surface y is where feet stand).
 * slabs: stone ledges; a `pillar` under one blocks the floor until you have stood on it. lights: bulb (a hanging
 * bulb), spot (a shaded spotlight), pole (a shaded red light that paints a striped wall) and double (a mixing lamp
 * fed by `panels`). clouds show (and hold you) while their light shines their colour; walls stand while their light
 * is on.
 */
export function lightLayout() {
  const slabs = [
    { id: 'a', x1: 0, x2: 668, y: 641 },
    { id: 'b', x1: 1032, x2: 1670, y: 461, pillar: { x1: 1052, x2: 1150 } },
    { id: 'c1', x1: 2206, x2: 2400, y: 461, pillar: { x1: 2236, x2: 2330 } },
    { id: 'c2', x1: 2400, x2: 2846, y: 394, step: 461 }, // step: its riser is solid
    { id: 'd', x1: 3890, x2: 4528, y: 394, pillar: { x1: 3922, x2: 4010 } },
    { id: 'e', x1: 5178, x2: 5814, y: 396, pillar: { x1: 5212, x2: 5306 } },
    { id: 'e2', x1: 5398, x2: 5916, y: 590, thin: true },
    { id: 'g', x1: 7624, x2: W, y: 430 },
  ];
  // Each from the floor to its ledge's top (e's passes its shelf, e2).
  const ladders = [
    { id: 'b', x: 1372, top: 461 },
    { id: 'c', x: 2570, top: 394 },
    { id: 'd', x: 4170, top: 394 },
    { id: 'e', x: 5432, top: 396 },
  ];
  const lights = [
    { id: 'l1', kind: 'bulb', color: 'yellow', base: 'off', x: 854 },
    { id: 'w1', kind: 'pole', color: 'red', base: 'on', x: 1762 },
    { id: 'l2', kind: 'bulb', color: 'blue', base: 'off', x: 1967 },
    { id: 'w2', kind: 'pole', color: 'red', base: 'on', x: 2428 },
    { id: 'l4y', kind: 'bulb', color: 'yellow', base: 'off', x: 3038 },
    { id: 'l4r', kind: 'bulb', color: 'red', base: 'off', x: 3380 },
    { id: 'l4b', kind: 'bulb', color: 'blue', base: 'off', x: 3705 },
    { id: 'm1', kind: 'double', panels: ['pa', 'pb'], x: 4818 },
    { id: 'm2', kind: 'double', panels: ['pc', 'pd'], x: 6125 },
    { id: 'w3', kind: 'pole', color: 'red', base: 'on', x: 6496 },
    { id: 'd1', kind: 'spot', color: 'yellow', base: 'on', x: 6698 },
    { id: 'd2', kind: 'spot', color: 'blue', base: 'off', x: 6991 },
    { id: 'w4', kind: 'pole', color: 'red', base: 'on', x: 7207 },
    { id: 'd3', kind: 'spot', color: 'blue', base: 'off', x: 7414 },
    { id: 'w5', kind: 'pole', color: 'red', base: 'on', x: 7647 },
  ];
  const clouds = [
    dish('y1', 'l1', 'yellow', 855.6, 598, 189.2, 65),
    dish('b2', 'l2', 'blue', 1960.2, 509.1, 218.2, 65.1),
    dish('c4y', 'l4y', 'yellow', 3045.8, 444.2, 181.7, 56.2),
    dish('c4r', 'l4r', 'red', 3372, 442, 183, 56),
    dish('c4b', 'l4b', 'blue', 3699.1, 440, 184.3, 55),
    // Mixing lamp 1: yellow down to the blue switch, green back up, purple across.
    dish('m1y1', 'm1', 'yellow', 4681, 531.2, 184, 56.1),
    dish('m1y2', 'm1', 'yellow', 4554.6, 595.9, 183, 55.8),
    dish('m1g1', 'm1', 'green', 4554.6, 595.9, 183, 55.8),
    dish('m1g2', 'm1', 'green', 4690, 527, 183, 56),
    dish('m1p1', 'm1', 'purple', 4682.4, 366, 182.2, 55.9),
    dish('m1p2', 'm1', 'purple', 4996.1, 369.1, 180.9, 57),
    dish('m1r1', 'm1', 'red', 4682.6, 368, 178.4, 58.2),
    // Mixing lamp 2: only orange reaches the spotlights.
    dish('m2o1', 'm2', 'orange', 5938.2, 367.6, 120.7, 40.6),
    dish('m2o2', 'm2', 'orange', 6128.5, 321.6, 120, 40.6),
    dish('m2o3', 'm2', 'orange', 6329.1, 289.6, 120.2, 40.5),
    dish('m2r1', 'm2', 'red', 5939.3, 369.7, 120.6, 43.4),
    dish('m2r2', 'm2', 'red', 6327.1, 291.7, 119.1, 43.3),
    dish('m2y1', 'm2', 'yellow', 6129.1, 322.7, 120.3, 41.8),
    dish('m2b1', 'm2', 'blue', 5939.4, 511.9, 122.6, 42.8),
    dish('m2g1', 'm2', 'green', 5939, 440, 120, 42),
    dish('m2p1', 'm2', 'purple', 6230, 400, 120, 42),
    // The spotlight run.
    dish('f1', 'd1', 'yellow', 6707, 426.6, 200.7, 51),
    dish('f2', 'd2', 'blue', 6998.3, 339.5, 188, 50.7),
    dish('f2b', 'd2', 'blue', 6961.8, 491.2, 315.2, 58.3),
    dish('f3', 'd3', 'blue', 7414, 491.2, 315.2, 58.3),
  ];
  // The striped poles as walls (about 40 px of each 45 px pole). The last stands only under the high ledge.
  const wall = (id, x, yTop, yBot) => ({ id, light: id, x1: x - 20, x2: x + 20, yTop, yBot });
  const walls = [wall('w1', 1762, 144, 454), wall('w2', 2429, 114, 378), wall('w3', 6496, 76, 440), wall('w4', 7207, 109, 454), wall('w5', 7647, 509, LOW)];
  const orb = (id, color, x, y, light, ms) => ({ id, color, x, y, light, ms });
  const orbs = [
    orb('o1', 'yellow', 561, 489, 'l1', ORB_MS.short),
    orb('o2', 'blue', 1536, 314, 'l2', ORB_MS.wall),
    orb('o3', 'red', 1606, 314, 'w1', ORB_MS.wall),
    orb('o4', 'red', 2287, 301, 'w2', ORB_MS.short),
    orb('o5', 'yellow', 2690, 256, 'l4y', ORB_MS.pair),
    orb('o6', 'blue', 2774, 254, 'l4b', ORB_MS.pair),
    orb('o7', 'red', 3219, 683, 'l4r', null),
    orb('o8', 'red', 6331, 109, 'w3', ORB_MS.wall),
    orb('o11', 'blue', 6704, 247, 'd2', ORB_MS.pair),
    orb('o10', 'red', 7043, 246, 'w4', ORB_MS.wall),
    orb('o9', 'blue', 7044, 407, 'd3', ORB_MS.wall),
    orb('o12', 'red', 7743, 286, 'w5', null),
    orb('o13', 'red', 7743, 601, 'w5', null),
  ];
  // Switch panels (a lantern each colour): a pick lights one of them (or none). bulbY: the lanterns' middle;
  // stand: where a player presses them from.
  const panels = [
    { id: 'pa', colors: ['red', 'yellow'], xs: [4353, 4451], bulbY: 259, stand: { x: 4400, y: 394 } },
    { id: 'pb', colors: ['blue'], xs: [4407], bulbY: 519, stand: { x: 4490, y: 548 }, hanging: true },
    { id: 'pc', colors: ['red', 'yellow', 'blue'], xs: [5660, 5704, 5750], bulbY: 459, stand: { x: 5705, y: 590 } },
    { id: 'pd', colors: ['red', 'yellow', 'blue'], xs: [5662, 5705, 5749], bulbY: 265, stand: { x: 5705, y: 396 } },
  ];
  // G318: the designer's sign texts, read off footage Et0RkY43A5Q and matched in five players'
  // Snaps (reference only). No GSJS or client text: neither template is in the locations dump.
  // Longer than the sign-words rule allows: Austin 2026-10-28: one-off approval (footage Et0RkY43A5Q).
  // The first stands where mackenzie's picture has it; the rest are ours, over their lessons.
  const signs = [
    { text: 'What would the world be without light?', x: 233, y: 378 },
    { text: 'Light up your path to find the way.', x: 420, y: 250 },
    { text: 'But remember, not all lights stay on forever.', x: 1000, y: 330 },
    { text: 'Sometimes you encounter a wall, but it is only a wall if you see it as one.', x: 1330, y: 200 },
    { text: 'Other times, you need to fall', x: 2980, y: 220, dots: true },
    { text: 'to find something you couldn’t see before', x: 3420, y: 600 },
    { text: 'In some cases, you’ll need to mix colors to reveal the correct path.', x: 4120, y: 190 },
    { text: 'Astounding! You truly are a Champ!', x: 7880, y: 200, big: true }, // the end sign, footage Et0RkY43A5Q
  ];
  const q = (x, y, type = 'xp') => ({ x, y, type });
  const quoins = [
    q(856, 490), q(1250, 410, 'currants'), q(1960, 400), q(2640, 340, 'mood'), q(3372, 340),
    q(4250, 340, 'currants'), q(4555, 495, 'energy'), q(4996, 265), q(5560, 540, 'mood'),
    q(6128, 235), q(6707, 330, 'currants'),
    q(7800, 380), q(7860, 370), q(7920, 380),
  ];
  return {
    slabs, ladders, lights, clouds, walls, orbs, panels, signs, quoins,
    door: { x: 7853, y: LOW },
    spawn: { x: 555, y: 641 },
    // Ladder tops a player climbs back to after a fall, by floor section.
    checkpoints: [{ x: 555, y: 641 }, { x: 1372, y: 461 }, { x: 2570, y: 394 }, { x: 4170, y: 394 }, { x: 5432, y: 396 }],
  };
}

/* ------------------------------------------------------------------ */
/* Light state (pure)                                                    */
/* ------------------------------------------------------------------ */

/** { timers: lightId -> until (ms, Infinity = for good), picks: panelId -> colour|null, reached: slabId -> true } */
export function initialLightState(layout = lightLayout()) {
  const picks = {};
  for (const p of layout.panels) picks[p.id] = null;
  return { timers: {}, picks, reached: {} };
}

const lightById = (layout, id) => layout.lights.find((l) => l.id === id) || null;

/** Is a fixed light's orb effect running? */
function timerLive(state, id, now) {
  const until = state.timers[id];
  return until != null && until > now;
}

/** The colour a light shines now (null when dark). */
export function lightColor(layout, state, id, now = 0) {
  const l = lightById(layout, id);
  if (!l) return null;
  if (l.kind === 'double') return mixColor(l.panels.map((p) => state.picks[p]));
  const flipped = timerLive(state, id, now);
  const on = l.base === 'on' ? !flipped : flipped;
  return on ? l.color : null;
}

/** Touch an orb: its light flips from its base state for `ms` (null: for good). */
export function touchOrb(layout, state, orbId, now = 0) {
  const orb = layout.orbs.find((o) => o.id === orbId);
  if (!orb) return false;
  const until = orb.ms == null ? Infinity : now + orb.ms;
  const before = state.timers[orb.light];
  state.timers[orb.light] = Math.max(before ?? 0, until);
  return before == null || before <= now;
}

/** Press a panel bulb: light it (the others on that panel go out) or put it out. */
export function pressBulb(layout, state, panelId, color) {
  const panel = layout.panels.find((p) => p.id === panelId);
  if (!panel || !panel.colors.includes(color)) return false;
  state.picks[panelId] = state.picks[panelId] === color ? null : color;
  return true;
}

/** Standing on a ledge takes its pillar away (the pictures have each go once you are up). */
export function reachSlab(state, slabId) {
  if (state.reached[slabId]) return false;
  state.reached[slabId] = true;
  return true;
}

/** Drop finished timers; returns true when any light changed. */
export function expireLights(state, now) {
  let changed = false;
  for (const [id, until] of Object.entries(state.timers)) {
    if (until <= now) {
      delete state.timers[id];
      changed = true;
    }
  }
  return changed;
}

/** ms left on a timed light (0 when none, Infinity for good). */
export function lightRemaining(state, id, now) {
  const until = state.timers[id];
  return until == null ? 0 : Math.max(0, until - now);
}

export function litClouds(layout, state, now = 0) {
  return layout.clouds.filter((c) => lightColor(layout, state, c.light, now) === c.color);
}

export function standingWalls(layout, state, now = 0) {
  return layout.walls.filter((w) => lightColor(layout, state, w.light, now) != null);
}

/** Solid rectangles: the pillars still standing, the step and every lit wall. */
export function solidRects(layout, state, now = 0) {
  const out = [];
  for (const s of layout.slabs) {
    if (s.pillar && !state.reached?.[s.id]) out.push({ id: `pillar_${s.id}`, x1: s.pillar.x1, x2: s.pillar.x2, yTop: s.y, yBot: LOW });
    if (s.step) out.push({ id: `step_${s.id}`, x1: s.x1, x2: s.x1 + 20, yTop: s.y, yBot: s.step });
  }
  for (const w of standingWalls(layout, state, now)) out.push({ id: `wall_${w.id}`, x1: w.x1, x2: w.x2, yTop: w.yTop, yBot: w.yBot });
  return out;
}

/** Walkable lines for the engine. */
export function surfaces(layout, state, now = 0) {
  const out = [{ id: 'lp_low', x1: 0, y1: LOW, x2: W, y2: LOW, style: 'invisible' }];
  for (const s of layout.slabs) out.push({ id: `lp_slab_${s.id}`, x1: s.x1, y1: s.y, x2: s.x2, y2: s.y, style: 'invisible' });
  for (const c of litClouds(layout, state, now)) out.push({ id: `lp_cloud_${c.id}`, x1: c.x1, y1: c.y, x2: c.x2, y2: c.y, style: 'invisible' });
  return out;
}

/** Can a player standing at feet (px, py) reach a panel bulb? A jump's reach up, a long arm's across. */
export function bulbInReach(panel, px, py, bulbX = bulbXs(panel)[0]) {
  const up = py - panel.bulbY;
  return Math.abs(px - bulbX) <= 120 && up >= 20 && up <= 150;
}

/** Bulb x positions on a panel (the lanterns where the pictures have them). */
export function bulbXs(panel) {
  return [...panel.xs];
}

/**
 * Which pieces of light-perspective-art.js show now, by id: the lit ones while their light shines, a pillar until its
 * ledge is reached, an orb bright while its light shines and dull while it is out, a lantern lit while picked.
 * `flick` puts a running-out light's cone out for the moment (it flickers as it goes).
 */
export function pieceStates(layout, state, now = 0, flick = false) {
  const out = new Map();
  const shining = (id) => lightColor(layout, state, id, now);
  const dying = (id) => {
    const left = lightRemaining(state, id, now);
    return flick && left > 0 && left !== Infinity && left < FLICKER_MS;
  };
  for (const s of layout.slabs) if (s.pillar) out.set(`pillar_${s.id}`, !state.reached?.[s.id]);
  for (const l of layout.lights) {
    const c = shining(l.id);
    if (l.kind === 'double') {
      for (const col of Object.keys(LIGHT_COLORS)) out.set(`cone_${l.id}_${col}`, c === col);
    } else if (l.kind === 'pole') {
      out.set(`pole_${l.id}`, Boolean(c));
      out.set(`polecone_${l.id}`, Boolean(c) !== dying(l.id));
    } else {
      out.set(`cone_${l.id}`, Boolean(c) !== dying(l.id));
    }
  }
  const lit = new Set(litClouds(layout, state, now).map((c) => c.id));
  for (const c of layout.clouds) out.set(`cloud_${c.id}`, lit.has(c.id));
  for (const o of layout.orbs) {
    const on = Boolean(shining(o.light));
    out.set(`orb_${o.id}`, on);
    out.set(`glow_${o.id}`, on);
    out.set(`dull_${o.id}`, !on);
  }
  for (const p of layout.panels) for (const col of p.colors) out.set(`lanton_${p.id}_${col[0]}`, state.picks[p.id] === col);
  return out;
}

/**
 * The intended run, for tests and autoplay: actions (orb / bulb) and hops to
 * surfaces ({ to: slab or cloud id, x }). Hops are checked against the
 * surfaces lit at that moment.
 */
export const SOLUTION = Object.freeze([
  { orb: 'o1' }, { to: 'y1', x: 856 }, { to: 'b', x: 1100 },
  { orb: 'o2' }, { orb: 'o3' }, { to: 'b2', x: 1960 }, { to: 'c1', x: 2300 },
  { orb: 'o4' }, { to: 'c2', x: 2600 }, { orb: 'o5' }, { orb: 'o6' },
  { fall: true, x: 3219 }, { orb: 'o7' }, { ladder: 'c' },
  { orb: 'o5' }, { orb: 'o6' }, { to: 'c4y', x: 3046 }, { to: 'c4r', x: 3372 }, { to: 'c4b', x: 3699 }, { to: 'd', x: 4000 },
  { bulb: ['pa', 'yellow'] }, { to: 'm1y1', x: 4681 }, { to: 'm1y2', x: 4500 }, { bulb: ['pb', 'blue'] },
  { to: 'm1g2', x: 4690 }, { to: 'd', x: 4400 }, { bulb: ['pa', 'red'] },
  { to: 'm1p1', x: 4682 }, { to: 'm1p2', x: 4996 }, { to: 'e', x: 5300 },
  { bulb: ['pd', 'yellow'] }, { to: 'e2', x: 5705 }, { bulb: ['pc', 'red'] }, { ladder: 'e' },
  { to: 'm2o1', x: 5938 }, { to: 'm2o2', x: 6128 }, { to: 'm2o3', x: 6329 }, { orb: 'o8' },
  { to: 'f1', x: 6704 }, { orb: 'o11' }, { to: 'f2', x: 6998 }, { orb: 'o10' }, { to: 'f2b', x: 7044 }, { orb: 'o9' },
  { to: 'f3', x: 7414 }, { to: 'g', x: 7743 }, { orb: 'o12' },
]);

/** Horizontal gap between two spans (0 when they overlap). */
export function spanGap(a, b) {
  if (a.x2 < b.x1) return b.x1 - a.x2;
  if (b.x2 < a.x1) return a.x1 - b.x2;
  return 0;
}

export const LIGHT_ROOM_FACTS = Object.freeze({ W, H, LOW, JUMP_RISE: JUMP.rise, BODY_H });

/* ------------------------------------------------------------------ */
/* Drawing: the pictures' pieces (light-perspective-art.js); the code   */
/* only shows and hides them, and writes the words.                     */
/* ------------------------------------------------------------------ */

function drawSign(PIXI, kit, s) {
  const c = new PIXI.Container();
  const t = kit.label(PIXI, s.text, s.x, s.y, {
    size: s.big ? 17 : 14,
    fill: 0xf4f1ea,
    stroke: { color: 0x1d1b22, width: 3 },
    weight: '800',
    wrap: s.big ? 200 : 210,
  });
  c.addChild(t);
  if (s.dots) {
    const d = new PIXI.Graphics();
    for (let i = 0; i < 3; i++) {
      d.circle(s.x, s.y + 40 + i * 30, 2.5).fill({ color: 0xf4f1ea, alpha: 0.8 });
    }
    c.addChild(d);
  }
  return c;
}

/** The EXIT plank over the door (firebog_sign_blank_plank in the art, 4.9 degrees): its word. */
const EXIT_WORD = Object.freeze({ x: 7849, y: 582, rotation: 0.0855 });

/* ------------------------------------------------------------------ */
/* Room                                                                 */
/* ------------------------------------------------------------------ */

function syncPlatforms(ctx) {
  const list = ctx.engine.platforms;
  if (!list) return;
  const keep = list.filter((p) => !String(p.id).startsWith('lp_'));
  list.length = 0;
  list.push(...keep, ...surfaces(ctx.data.layout, ctx.data.state, Date.now()));
}

export const room = {
  id: 'light_perspective',
  title: 'Walk Toward the Light',
  kicker: 'Light up your path to find the way',
  icon: 'assets/sprites/icons/bulb.webp',
  theme: 'dark',
  // G315: hub 135 'Puzzles' (inc_data_maps_prod.js 1197), the template's hub.
  hubName: 'Puzzles',
  // Glitch's own jump (142 px up): the pictures' ledges and clouds are spaced for it.
  clientJump: true,
  /**
   * Avatars draw in grey here: the designer's run-through (Et0RkY43A5Q) and every player's Snap
   * (round3-levels-2026-10-29 LIFV3KVHV583MC6, reference only) show each Glitch in grey while the HUD
   * portrait keeps its colours, as the client did when a location's middleground carried
   * saturation -100 (its filters go to every avatar: game.js setAvatarTone).
   */
  avatarFilters: Object.freeze({ saturation: -100 }),
  durationMs: 0,
  exitPromptMs: EXIT_PROMPT_MS, // "Are you stuck?" after 5 * 60 (runtime maybeAskStuck)
  leaveText: 'Leave before you find the exit? You will have to start over.',
  travelText: 'Find the exit, or use Leave.',

  build(ctx) {
    const { PIXI, kit } = ctx;
    const layout = lightLayout();
    ctx.data.layout = layout;
    ctx.data.state = initialLightState(layout);
    // The level as the pictures show it (light-perspective-art.js). Kept from Austin's calls, and the pictures agree:
    // - 2026-12-19, Explainer dec-19-rooms-vs-glitch call 3: the clouds are Tiny Speck's floatingplatform_blue_small_01a_newxpblack,
    //   coloured by their light, underside included.
    // - 2026-12-19, quick fixes after #1576: the floor is stone with a pale top edge, as the ledges (ground_rail_1).
    // - 2026-12-19, call 5: the EXIT is the striped door, greyed (door_asset_striped_01a_newxpblack at saturation -100).
    const view = measuredView(ctx.engine, LAYOUT, { tsid: 'light_perspective', label: 'Walk Toward the Light' });
    // A scene built without the street renderer (the trap sweep's test engine) has no named pieces.
    ctx.data.pieces = view.decoViews instanceof Map ? view.decoViews : new Map();
    ctx.data.shown = new Map();
    for (const s of layout.signs) view.addChild(drawSign(PIXI, kit, s));
    const exitText = kit.label(PIXI, 'EXIT', EXIT_WORD.x, EXIT_WORD.y, { size: 15, fill: 0xf4f1ea, stroke: { color: 0x1d1b22, width: 2 }, weight: '800' });
    exitText.rotation = EXIT_WORD.rotation;
    view.addChild(exitText);
    showPieces(ctx, Date.now());
    return {
      label: 'Walk Toward the Light',
      width: W,
      height: H,
      background: view,
      platforms: surfaces(layout, ctx.data.state, Date.now()),
      walls: layout.ladders.map((l) => kit.ladder(l.x, l.top - 24, l.bottom ?? LOW)),
      spawn: layout.spawn,
    };
  },

  enter(ctx) {
    const { PIXI } = ctx;
    const layout = ctx.data.layout;
    ctx.data.orbs = layout.orbs.map((o) => ({ ...o, inside: false }));
    ctx.data.bulbs = [];
    for (const p of layout.panels) {
      p.colors.forEach((color, i) => {
        // The lantern in the art is what you see; this is its click box.
        const hit = new PIXI.Graphics();
        hit.rect(-24, -28, 48, 54).fill({ color: 0xffffff, alpha: 0.001 });
        hit.x = p.xs[i];
        hit.y = p.bulbY;
        const target = ctx.register({
          classId: 'light_switch',
          label: `${LIGHT_COLORS[color].label} Light`,
          subtitle: 'Switch',
          sprite: hit,
          lightBulb: { panel: p.id, color, x: p.xs[i] },
        });
        ctx.data.bulbs.push({ panel: p.id, color, spr: hit, target });
      });
    }
    const doorHit = new PIXI.Graphics();
    doorHit.rect(-55, -150, 110, 150).fill({ color: 0xffffff, alpha: 0.001 });
    doorHit.x = layout.door.x;
    doorHit.y = layout.door.y;
    ctx.data.door = ctx.register({ classId: 'puzzle_exit_door', label: 'Exit', subtitle: 'The way out', sprite: doorHit });
    ctx.data.quoins = spawnQuoins(ctx, layout.quoins);
    ctx.data.prevX = layout.spawn.x;
    ctx.data.touches = [];
    ctx.data.presses = [];
    ctx.data.falls = 0;
    ctx.data.phase = 'play';
    syncPlatforms(ctx);
  },

  tick(ctx) {
    const p = ctx.player;
    const layout = ctx.data.layout;
    if (!p || !layout || !ctx.data.orbs) return;
    const now = Date.now();
    const state = ctx.data.state;
    if (expireLights(state, now)) syncPlatforms(ctx);
    // Orbs fire on touch (entering their glow), like a collision box.
    for (const o of ctx.data.orbs) {
      const inside = Math.abs(p.x - o.x) < 26 && p.y - BODY_H < o.y + 14 && p.y + 4 > o.y - 14;
      if (inside && !o.inside) touch(ctx, o.id);
      o.inside = inside;
    }
    pushOutOfSolids(p, ctx.data.prevX, solidRects(layout, state, now));
    // A slow frame (dt up to 2.5) can carry a falling avatar past the
    // engine's landing window; catch any ledge or lit cloud crossed since
    // the last tick (not on ladders, where climbing down passes through).
    const prevY = ctx.data.prevY ?? p.y;
    if (p.vy >= 0 && p.y > prevY && p.y - prevY < 120 && !layout.ladders.some((l) => Math.abs(p.x - l.x) < 30)) {
      for (const s of surfaces(layout, state, now)) {
        if (s.id === 'lp_low' || p.x < s.x1 || p.x > s.x2) continue;
        if (prevY <= s.y1 + 2 && p.y > s.y1 + 2) {
          p.y = s.y1;
          p.vy = 0;
          p.onGround = true;
          break;
        }
      }
    }
    // Standing on a ledge takes its pillar away.
    const on = layout.slabs.find((s) => s.pillar && Math.abs(p.y - s.y) < 3 && p.x >= s.x1 && p.x <= s.x2);
    if (on) reachSlab(state, on.id);
    ctx.data.prevY = p.y;
    ctx.data.prevX = p.x;
    // A fall below the floor (should not happen) returns to the section start.
    if (p.y > FALL_Y) {
      const cp = [...layout.checkpoints].reverse().find((c) => c.x <= p.x) || layout.checkpoints[0];
      ctx.place(cp.x, cp.y);
    }
    // Count landings on the floor as falls.
    const onLow = p.y >= LOW - 2 && p.x < layout.door.x - 400;
    if (onLow && !ctx.data.wasLow) ctx.data.falls += 1;
    ctx.data.wasLow = onLow;
    showPieces(ctx, now);
    takeQuoins(ctx, ctx.data.quoins || []);
  },

  verbs(ctx, target) {
    if (target.lightBulb) {
      const on = ctx.data.state.picks[target.lightBulb.panel] === target.lightBulb.color;
      return [{ id: 'switch', label: on ? 'Switch off' : 'Switch on', enabled: true, durationMs: 0, tooltip: on ? 'Put this light out' : 'Light it' }];
    }
    if (target === ctx.data.door) return [{ id: 'enter', label: 'Enter', enabled: true, durationMs: 0, tooltip: 'Leave through the door' }];
    return [];
  },

  runVerb(ctx, target, verbId) {
    if (target.lightBulb && verbId === 'switch') {
      const { panel, color, x } = target.lightBulb;
      const def = ctx.data.layout.panels.find((p) => p.id === panel);
      const p = ctx.player;
      if (!bulbInReach(def, p.x, p.y, x)) {
        ctx.toast('You can’t reach that switch from here.', 1800);
        return true;
      }
      press(ctx, panel, color);
      return true;
    }
    if (target === ctx.data.door && verbId === 'enter') {
      exit(ctx);
      return true;
    }
    return false;
  },

  objective(ctx) {
    const got = (ctx.data.quoins || []).filter((q) => q.taken).length;
    const x = ctx.player?.x || 0;
    // A player stood under the first light and pressed I'm stuck, twice (12-24): it hangs a jump above your head, and until it
    // is lit the first gap has nothing to stand on. Said, and kept up, until any light has been touched.
    const none = !(ctx.data.touches || []).length && ctx.data.phase !== 'done';
    let text = none ? 'Jump up into a floating light to light your path.' : 'Touch the floating lights to light up your path.';
    if (ctx.data.phase === 'done') text = 'Colorific!';
    else if (x > 7560) text = 'Find the exit.';
    else if (x > 3880 && x < 6420) text = 'Mix the switch colours to reveal the correct path.';
    else if (x >= 6420) text = 'Walk toward the light.';
    return { text, ...(none ? { hold: true } : {}), stats: [['quoins', `${got}/${(ctx.data.quoins || []).length}`], ['falls', ctx.data.falls || 0]] };
  },

  onLeave() {
    // The default `leave` flag is the reminisce's "Return from the Puzzle".
    return {};
  },

  publish(ctx) {
    const state = ctx.data.state;
    const layout = ctx.data.layout;
    if (!state || !layout) return;
    const now = Date.now();
    ctx.setData('ltLit', layout.lights.filter((l) => lightColor(layout, state, l.id, now)).map((l) => `${l.id}:${lightColor(layout, state, l.id, now)}`).join(','));
    ctx.setData('ltClouds', litClouds(layout, state, now).map((c) => c.id).join(','));
    ctx.setData('ltWalls', standingWalls(layout, state, now).map((w) => w.id).join(','));
    ctx.setData('ltPicks', Object.entries(state.picks).map(([k, v]) => `${k}:${v || '-'}`).join(','));
    ctx.setData('ltTouches', (ctx.data.touches || []).join(','));
    ctx.setData('ltQuoins', String((ctx.data.quoins || []).filter((q) => q.taken).length));
    ctx.setData('ltFalls', String(ctx.data.falls || 0));
    ctx.setData('ltPhase', ctx.data.phase || '');
    const p = ctx.player;
    if (p) ctx.setData('ltPlayer', `${Math.round(p.x)},${Math.round(p.y)}`);
  },

  /**
   * G971: every orb touched, bulb switched and lit surface stood on in the
   * SOLUTION order up to the mode's stop, then the door and out.
   */
  autoplaySteps(ctx, mode = 'exit') {
    const out = [];
    for (const [k, step] of SOLUTION.entries()) {
      if (step.orb) out.push(`orb:${step.orb}`);
      else if (step.bulb) out.push(`bulb:${step.bulb.join(':')}`);
      else if (step.to) out.push(`on:${step.to}`);
      if (mode.startsWith('step') && k + 1 >= Number(mode.slice(4))) return out;
      if ((mode === 'mix' && step.bulb?.[0] === 'pb') || (mode === 'final' && step.to === 'f1')) return out;
    }
    if (mode === 'champ') return out;
    return mode === 'door' ? [...out, 'door'] : [...out, 'door', 'exit'];
  },

  async autoplay(ctx, mode = 'exit') {
    const run = ctx.run;
    const go = async (x, y) => {
      ctx.place(x, y);
      await ctx.wait(350);
    };
    await ctx.wait(500);
    for (const step of SOLUTION) {
      if (step.orb) {
        const o = ctx.data.layout.orbs.find((it) => it.id === step.orb);
        await go(o.x, Math.min(o.y + 100, LOW));
        const before = ctx.data.touches.length;
        touch(ctx, o.id);
        ctx.step(`orb:${o.id}`, ctx.data.touches.length === before + 1);
      } else if (step.bulb) {
        const [panel, color] = step.bulb;
        const def = ctx.data.layout.panels.find((p) => p.id === panel);
        await go(def.stand.x, def.stand.y);
        const b = ctx.data.bulbs.find((it) => it.panel === panel && it.color === color);
        room.runVerb(ctx, b.target, 'switch');
        ctx.step(`bulb:${panel}:${color}`, ctx.data.state.picks[panel] === color);
      } else if (step.to) {
        const s = surfaceById(ctx.data.layout, step.to);
        await go(step.x, s.y);
        // Still standing on it after the wait: the light made it solid.
        ctx.step(`on:${step.to}`, Math.abs(ctx.player.y - s.y) < 8);
      } else if (step.fall) {
        await go(step.x, LOW);
      } else if (step.ladder) {
        const l = ctx.data.layout.ladders.find((it) => it.id === step.ladder);
        await go(l.x + 40, l.top);
      }
      ctx.data.autoStep = (ctx.data.autoStep || 0) + 1;
      if (mode.startsWith('step') && ctx.data.autoStep >= Number(mode.slice(4))) {
        ctx.setData('ltAutoplay', mode);
        return mode;
      }
      if (mode === 'mix' && step.bulb?.[0] === 'pb') {
        ctx.setData('ltAutoplay', 'mix');
        return 'mix';
      }
      if (mode === 'final' && step.to === 'f1') {
        ctx.setData('ltAutoplay', 'final');
        return 'final';
      }
    }
    for (const qx of [7800, 7860, 7920]) await go(qx, 430);
    if (mode === 'champ') return 'champ';
    await go(ctx.data.layout.door.x - 30, LOW);
    ctx.step('door', ctx.near(ctx.data.layout.door.x, ctx.data.layout.door.y, 140));
    if (mode === 'door') return 'door';
    room.runVerb(ctx, ctx.data.door, 'enter');
    for (let i = 0; i < 60 && runOutcome(run) !== 'complete'; i++) await ctx.wait(200);
    return ctx.step('exit', ctx.data.phase === 'done' && runOutcome(run) === 'complete') ? 'exited' : 'stuck';
  },
};

function surfaceById(layout, id) {
  const s = layout.slabs.find((it) => it.id === id) || layout.clouds.find((it) => it.id === id);
  return s ? { ...s, y: s.y } : null;
}

/** Show the pieces the state lights, touching only those that changed. */
function showPieces(ctx, now) {
  const { layout, state, pieces, shown } = ctx.data;
  if (!pieces?.size) return;
  const flick = Math.floor(now / 120) % 2 === 0;
  for (const [id, want] of pieceStates(layout, state, now, flick)) {
    if (shown.get(id) === want) continue;
    shown.set(id, want);
    const spr = pieces.get(id);
    if (spr && !spr.destroyed) spr.visible = want;
  }
}

function touch(ctx, orbId) {
  const layout = ctx.data.layout;
  const o = layout.orbs.find((it) => it.id === orbId);
  if (!o) return;
  const now = Date.now();
  const fresh = touchOrb(layout, ctx.data.state, orbId, now);
  ctx.data.touches.push(orbId);
  ctx.sound('GLOWING_ORB_COLLIDE', { volume: fresh ? 0.55 : 0.3 });
  syncPlatforms(ctx);
  showPieces(ctx, now);
}

function press(ctx, panel, color) {
  const layout = ctx.data.layout;
  pressBulb(layout, ctx.data.state, panel, color);
  ctx.data.presses.push(`${panel}:${color}`);
  ctx.sound('SWITCH_PRESS_BLOOIAN', { volume: 0.5 });
  const lamp = layout.lights.find((l) => l.panels?.includes(panel));
  const now = Date.now();
  const mixed = lamp ? lightColor(layout, ctx.data.state, lamp.id, now) : null;
  const def = layout.panels.find((p) => p.id === panel);
  ctx.floatText(def.xs[Math.floor(def.xs.length / 2)], def.bulbY - 40, mixed ? `${LIGHT_COLORS[mixed].label} light` : 'Lights out', mixed ? LIGHT_COLORS[mixed].css : '#cfcbd6');
  syncPlatforms(ctx);
  showPieces(ctx, now);
}

async function exit(ctx) {
  if (ctx.data.phase === 'done') return;
  if (!ctx.near(ctx.data.layout.door.x, ctx.data.layout.door.y, 140)) {
    ctx.toast('Walk up to the door first.', 1800);
    return;
  }
  ctx.data.phase = 'done';
  ctx.progress('solved_puzzle');
  ctx.solve();
  ctx.sound('DOOR_OPEN', { volume: 0.6 });
  await ctx.wait(400);
  // #674: out by the exit door, a door move (main.js 1172-1182), not a teleport.
  ctx.leave({ transition: ctx.fx(), via: 'door' });
}
