/**
 * Radiant Glare (quests/radiant_glare.js + radiant_glare_rem.js).
 *
 * Source: onStarted makes a private copy of LIFFFRAHB4A3JHJ (the reminisce
 * copy LIFQ6PP37QB3PDA, both hub 135 "Radiant Glare" in inc_data_maps_prod.js)
 * at its marker_teleport, with a 5 * 60 second exit delay and preserve_links.
 * Leaving before the quest is complete fails it (onExitLocation sets `leave`,
 * then failQuest). The requirements are the flags `solved_puzzle` ("You made
 * it!") and `leave` ("Complete the Journey"). First run: 1500 currants,
 * 200 mood, 200 energy, 150 Alph favor; reminisce: 350 currants, 200 mood,
 * 50 Alph favor. items/focusing_orb.js refuses to work inside either copy
 * ("I'd say, doing that would give you an unfair advantage.").
 *
 * Neither template (nor any instantiated copy) is in the locations dump. The place is the pictures'
 * (radiant-glare-layout.js, by tools/room-pieces): mackenzie's whole-street pictures, unlit and lit, and cleops' lit ones
 * (research/eleven-snaps/Quest Locations, reference only) at 1:1, 1000 x 3800. How it plays is the level designer's own
 * run-through (reference video ZQQydNM9THI): one tall dark shaft climbed "toward the radiant glare above". Dishes and
 * striped poles are there only while light of their colour falls on them; a mixed light shows both its colours' own.
 *  1. Three lamps. Touching a glowing orb switches on the wall lamp of its colour for about ten seconds (timed from
 *     the footage): yellow leads to the blue orb, blue to the red one, red to the ladder.
 *  2. The mixer. A fourth orb lights the way up to a console with two buttons over a red, a yellow and a blue lantern
 *     each. Every press steps that button's light on: red, yellow, blue, red. The lamp shows the mix (red + yellow
 *     orange, red + blue purple, yellow + blue green). Green climbs to the ladder; purple to a bonus quoin.
 *  3. The totem. The same two buttons stood on end, the upper one out of reach from the floor: "Can't reach a button?
 *     I heard clicking on it works just as well." Purple climbs to the slab, but there a red pole stands in the way;
 *     both buttons on blue climb on from the slab to the ledge; purple again from up there reaches the quoins on the right.
 *  4. The glare. A rainbow over the EXIT door, three quoins along its arch.
 *
 * Every piece is Tiny Speck's own: the stone (ground_rail_1, ground_rail_filler), the ladders
 * (ladder_striped_tile_01a_newxpblack), hanging_lightbulb bulbs under bling_mushroom_tree_2 shades, the light
 * (rookhall_spotlight), the orbs (treehouselight_round_off/on_limbo1 in a light_spot), the lanterns
 * (treehouselight_lantern_off/on_limbo1) on their pipes (puzzletube_off_*, puzzletube_on_* lit), the dishes
 * (floatingplatform_*_small_01a_newxpblack), the poles (arbito_finishline_bar_close), the wall_button item, the
 * rainbow, the greyed striped door and the firebog plank over it. Each lit thing is a piece the code shows or hides by
 * its id; the pictures show each lit but one (below).
 *
 * Ours, for want of a source: the colours of the totem's green light (the footage has it, too soft to measure), the
 * rainbow holding you up (the designer falls through it; its quoins would be out of an ordinary jump's reach), the
 * walk lines along the lit tops of the stone and dishes, the names of the lights over a pressed button, a button's click area
 * reaching over its lanterns, and the first
 * ladder rungs reaching a little under the art on the second floor.
 */

import { BODY_H, pushOutOfSolids, spawnQuoins, takeQuoins } from './puzzle-kit.js?v=cc0a9b63';
import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { measuredView } from '../measured-room.js?v=7f9b2b6e';
import { textureFromUrl } from '../textures.js?v=11bd5173';
import { LAYOUT } from './radiant-glare-layout.js?v=a87e978f';

export const W = 1000;
export const H = 3800;
/** Where feet stand on the four floors, bottom to top (the totem's is its lowest step). */
export const FLOORS = Object.freeze({ lamps: 3687, mixer: 2735, totem: 1707, glare: 490 });
const TIERS = Object.freeze(['lamps', 'mixer', 'totem', 'glare']);
/** Orb lamps stay on this long after their orb is touched (footage: about ten seconds). */
export const LAMP_MS = 10_000;
/** The last stretch of a lamp's time flickers. */
export const LAMP_WARN_MS = 2_500;
/** A pressed button's light goes dark this long before the new colour (footage); what you stand on holds you meanwhile. */
export const DARK_MS = 300;
/**
 * source: quests/radiant_glare.js onStarted 107-110 (and _rem 120-123): questInstanceLocation(..., 5*60, {preserve_links: true}). That exit delay is the "Are you stuck?" prompt
 * (players/inc_instances.js 317-357), not a clock: the room stays open until you leave.
 */
export const EXIT_PROMPT_MS = 5 * 60 * 1000;
export const HINT = "Can't reach a button? I heard clicking on it works just as well.";
/** The hint is written on the stone under the totem for this long, then fades (footage). */
export const HINT_MS = 9_000;

/**
 * Glitch's own jump (room.clientJump; GSJS config_base.js `normal`): 570 px/s up, gravity 1190, 142 px high, 335 px/s
 * across. How far across a jump carries you to land `rise` px higher (a drop is a negative rise).
 */
export const JUMP = Object.freeze({ rise: 142, vy: 570, g: 1190, vx: 335 });
export function jumpAcross(rise) {
  if (rise > JUMP.rise) return 0;
  return JUMP.vx * (JUMP.vy / JUMP.g + Math.sqrt((2 * (JUMP.rise - rise)) / JUMP.g));
}

export const LIGHT = Object.freeze({
  red: { css: '#ff7a6b', label: 'Red' },
  yellow: { css: '#e8d54a', label: 'Yellow' },
  blue: { css: '#8aa2ff', label: 'Blue' },
  orange: { css: '#f0a24a', label: 'Orange' },
  purple: { css: '#d08aee', label: 'Purple' },
  green: { css: '#5fd36a', label: 'Green' },
});
export const PRIMARIES = Object.freeze(['red', 'yellow', 'blue']);

const MIXES = Object.freeze({ 'red+yellow': 'orange', 'blue+red': 'purple', 'blue+yellow': 'green' });

/** The colour a mixer shows for its two buttons' lights (either may be null). */
export function mixColor(a, b) {
  if (!a && !b) return null;
  if (!a || !b || a === b) return a || b;
  return MIXES[[a, b].sort().join('+')] || null;
}

/** The mixed colours that show a primary's dishes: itself and every mix with it. */
export function shownBy(primary) {
  return [primary, ...Object.entries(MIXES).filter(([k]) => k.split('+').includes(primary)).map(([, v]) => v)];
}

/** A button steps its light: red, yellow, blue and round again (footage; it starts out dark). */
export function nextColor(color) {
  return PRIMARIES[(PRIMARIES.indexOf(color) + 1) % PRIMARIES.length];
}

/** Which floor a y (feet) belongs to. */
export function tierAt(y) {
  if (y > FLOORS.mixer + 20) return 'lamps';
  if (y > FLOORS.totem + 20) return 'mixer';
  if (y > FLOORS.glare + 20) return 'totem';
  return 'glare';
}

/* ------------------------------------------------------------------ */
/* Layout                                                               */
/* ------------------------------------------------------------------ */

/** The rainbow's walking line, along the middle of its bands: a jump from the floor lands on its last 30 px at either end (ours). */
const RAINBOW = Object.freeze({ x: 502, y: 540, a: 392, b: 390, x1: 130, x2: 874 });
export function rainbowY(x) {
  if (x < RAINBOW.x1 || x > RAINBOW.x2) return null;
  return RAINBOW.y - RAINBOW.b * Math.sqrt(1 - ((x - RAINBOW.x) / RAINBOW.a) ** 2);
}

/** A dish in the pictures (centre, foot, width, height): it holds you on the middle four fifths of its lit top. */
const dish = (light, color, i, x, b, w, h) => ({
  id: `${light}_${color}_${i}`, light, tier: light === 'low' ? 'mixer' : light, color, colors: light === 'lamps' || light === 'low' ? [color] : shownBy(color),
  cx: Math.round(x), x1: Math.max(0, Math.round(x - w * 0.4)), x2: Math.min(W, Math.round(x + w * 0.4)), y: Math.round(b - h * 0.75),
});

/** A pole's solid part (about 24 px of the piece). */
const pole = (color, x, yTop, yBot) => ({ id: `pole_${color}`, color, colors: shownBy(color), x1: x - 11, x2: x + 11, yTop, yBot });

export function radiantLayout() {
  const F = FLOORS;
  const A = [190, 55];
  const B = [165, 47.6];
  const platforms = [
    // 1. Three lamps: yellow to the blue orb, blue to the red orb, red to the ladder.
    dish('lamps', 'yellow', 0, 327, 3600.5, ...A), dish('lamps', 'yellow', 1, 515, 3476.5, ...A), dish('lamps', 'yellow', 2, 880, 3547.5, ...A),
    dish('lamps', 'blue', 0, 337, 3369, ...A), dish('lamps', 'blue', 1, 536, 3259, ...A), dish('lamps', 'blue', 2, 120, 3267, ...A),
    dish('lamps', 'red', 0, 723, 3143, ...A), dish('lamps', 'red', 1, 426, 3056, ...A), dish('lamps', 'red', 2, 903, 3030, ...A),
    // 2. The mixer room's own orb lamp: up to the console. Then the mixer.
    dish('low', 'blue', 0, 220.5, 2649.8, ...B), dish('low', 'blue', 1, 713.5, 2641.8, ...B), dish('low', 'blue', 2, 308.5, 2541.8, ...B),
    dish('mixer', 'red', 0, 119.4, 2372.8, ...B), dish('mixer', 'red', 1, 264.4, 2266.8, ...B), dish('mixer', 'red', 2, 583.4, 2059.8, ...B),
    dish('mixer', 'yellow', 0, 831, 2344.4, ...B), dish('mixer', 'yellow', 1, 134, 2079.4, ...B),
    dish('mixer', 'blue', 0, 703.5, 2234, ...B), dish('mixer', 'blue', 1, 414.5, 2157.7, ...B),
    // 3. The totem.
    dish('totem', 'red', 0, 922, 1503.8, ...B), dish('totem', 'red', 1, 325.5, 1159.8, ...B), dish('totem', 'red', 2, 927.4, 1043.7, ...B),
    dish('totem', 'yellow', 0, 320, 1383.4, ...B), dish('totem', 'yellow', 1, 65.4, 1275, ...B), dish('totem', 'yellow', 2, 71.5, 1061, ...B),
    dish('totem', 'blue', 0, 683.5, 1383, ...B), dish('totem', 'blue', 1, 923.5, 1268, ...B), dish('totem', 'blue', 2, 682.5, 1153.8, ...B), dish('totem', 'blue', 3, 492, 1036.8, ...B),
  ];
  // box: its click area, over the three lanterns it steps through too (left, top, right, bottom).
  const button = (id, x, y, box) => ({ id, panel: id.split('_')[0], bank: id.split('_')[1], x, y, box });
  return {
    platforms,
    // The striped poles are walls while their light shines.
    poles: [pole('red', 855, 1014, 1238), pole('yellow', 605, 1126, F.totem), pole('blue', 408, 746, 1147)],
    // Permanent walking lines: the floors, the console, the totem's slab and steps, the ledge under the last ladder.
    solids: [
      { id: 'rg_floor_lamps', x1: 0, x2: W, y: F.lamps },
      { id: 'rg_floor_mixer', x1: 0, x2: W, y: F.mixer },
      { id: 'rg_floor_totem', x1: 0, x2: 232, y: F.totem },
      { id: 'rg_step_1', x1: 230, x2: 382, y: 1653 },
      { id: 'rg_step_2', x1: 380, x2: W, y: 1595 },
      { id: 'rg_floor_glare', x1: 0, x2: W, y: F.glare },
      { id: 'rg_console', x1: 354, x2: 688, y: 2404 },
      { id: 'rg_totem_slab', x1: 400, x2: 606, y: 1348 },
      { id: 'rg_ledge', x1: 615, x2: 799, y: 870 },
    ],
    // The steps' risers.
    risers: [{ id: 'riser_1', x1: 231, x2: 251, yTop: 1653, yBot: F.totem }, { id: 'riser_2', x1: 381, x2: 401, yTop: 1595, yBot: 1653 }],
    // yBot: how low a hand catches it (a jump from the last dish).
    ladders: [
      { id: 'lamps', x: 921, yTop: F.mixer, yBot: 2989 },
      { id: 'mixer', x: 124, yTop: F.totem, yBot: 1940 },
      { id: 'totem', x: 722, yTop: F.glare, yBot: 870 },
    ],
    // Touch an orb to light its lamp.
    orbs: [
      { id: 'yellow', light: 'lamps', color: 'yellow', x: 681, y: 3636 },
      { id: 'blue', light: 'lamps', color: 'blue', x: 923, y: 3357 },
      { id: 'red', light: 'lamps', color: 'red', x: 80, y: 3092 },
      { id: 'mixer', light: 'low', color: 'blue', x: 76, y: 2671 },
    ],
    buttons: [button('mixer_a', 444, 2360, [386, 2336, 498, 2464]), button('mixer_b', 614, 2362, [554, 2338, 666, 2464]), button('totem_a', 500, 1425, [446, 1401, 560, 1504]), button('totem_b', 502, 1296, [446, 1210, 560, 1320])],
    // cleops' pictures, the three over the rainbow the footage.
    quoins: [
      { x: 425, y: 2856, type: 'xp' },
      { x: 610, y: 2488, type: 'xp' },
      { x: 586, y: 1856, type: 'xp' },
      { x: 71, y: 834, type: 'xp' },
      { x: 930, y: 820, type: 'xp' },
      { x: 909, y: 854, type: 'xp' },
      { x: 950, y: 854, type: 'xp' },
      { x: 239, y: 210, type: 'xp' },
      { x: 507, y: 110, type: 'xp' },
      { x: 763, y: 210, type: 'xp' },
    ],
    door: { x: 362, y: F.glare },
    hint: { x: 500, y: 1648 },
    spawn: { x: 135, y: F.lamps },
    // The lighting a player follows, room by room (tests walk it).
    solution: {
      lamps: [['yellow'], ['yellow', 'blue'], ['blue', 'red']],
      mixer: { a: 'yellow', b: 'blue' },
      totem: [{ a: 'red', b: 'blue' }, { a: 'blue', b: 'blue' }],
    },
  };
}

export function initialLight() {
  return { lampUntil: { yellow: 0, blue: 0, red: 0, mixer: 0 }, mixer: { a: null, b: null }, totem: { a: null, b: null }, darkUntil: { mixer: 0, totem: 0 }, before: { mixer: null, totem: null } };
}

/** Press a button: its light steps on; the old light holds what you stand on until the new one comes (DARK_MS). */
export function stepButton(state, panel, bank, now = Date.now()) {
  const p = state[panel];
  if (!(state.darkUntil[panel] > now)) state.before[panel] = mixColor(p.a, p.b);
  p[bank] = nextColor(p[bank]);
  state.darkUntil[panel] = now + DARK_MS;
  return p[bank];
}

/** The light that holds you up, by lamp: the three (and the mixer room's own) and each mixer's mix. */
export function litByTier(state, now = Date.now()) {
  const lamps = new Set();
  const low = new Set();
  for (const [id, until] of Object.entries(state?.lampUntil || {})) if (until > now) (id === 'mixer' ? low : lamps).add(id === 'mixer' ? 'blue' : id);
  const mix = (panel) => {
    const c = state?.darkUntil?.[panel] > now ? state.before[panel] : mixColor(state?.[panel]?.a, state?.[panel]?.b);
    return new Set(c ? [c] : []);
  };
  return { lamps, low, mixer: mix('mixer'), totem: mix('totem'), glare: new Set() };
}

export function isLit(platform, lit) {
  const on = lit?.[platform.light];
  return Boolean(on && platform.colors.some((c) => on.has(c)));
}

/** The poles standing under a lighting, and the steps' risers: walls. */
export function solidRects(layout, lit) {
  return [...layout.risers, ...layout.poles.filter((p) => p.colors.some((c) => lit?.totem?.has(c)))];
}

/** Every walking line for a lighting: the permanent ones and the lit dishes. */
export function walkable(layout, lit) {
  const out = layout.solids.map((s) => ({ id: s.id, x1: s.x1, y1: s.y, x2: s.x2, y2: s.y, style: 'invisible' }));
  // The rainbow, as short segments along its arch.
  for (let x = RAINBOW.x1; x < RAINBOW.x2; x += 32) {
    const x2 = Math.min(RAINBOW.x2, x + 32);
    out.push({ id: `rg_rainbow_${x}`, x1: x, y1: Math.round(rainbowY(x)), x2, y2: Math.round(rainbowY(x2)), style: 'invisible' });
  }
  for (const p of layout.platforms) {
    if (isLit(p, lit)) out.push({ id: `rg_${p.id}`, x1: p.x1, y1: p.y, x2: p.x2, y2: p.y, style: 'invisible' });
  }
  return out;
}

/**
 * Surfaces a standing avatar can reach from `start` with one jump at a time (Glitch's jump, a little in hand) or by
 * dropping, among the given level surfaces ({ id, x1, x2, y }). Returns the reached ids.
 */
export function reachable(surfaces, startId, { rise = JUMP.rise - 6, across = (up) => jumpAcross(up) * 0.92 } = {}) {
  const byId = new Map(surfaces.map((s) => [s.id, s]));
  const seen = new Set([startId]);
  const queue = [startId];
  while (queue.length) {
    const a = byId.get(queue.shift());
    for (const b of surfaces) {
      if (seen.has(b.id)) continue;
      const dx = Math.max(0, b.x1 - a.x2, a.x1 - b.x2);
      const up = a.y - b.y;
      if (up <= rise && dx <= across(up)) {
        seen.add(b.id);
        queue.push(b.id);
      }
    }
  }
  return seen;
}

/** Level surfaces (no rainbow) for one floor under a lighting. */
export function tierSurfaces(layout, tier, lit) {
  const out = layout.solids.filter((s) => tierAt(s.y) === tier);
  for (const p of layout.platforms) if (p.tier === tier && isLit(p, lit)) out.push({ id: p.id, x1: p.x1, x2: p.x2, y: p.y });
  return out;
}

/**
 * Which lit pieces of radiant-glare-layout.js show now, by id without its number: the light (`now` seen, so dark for the
 * moment after a press), its dishes and poles, the orbs, the lanterns with their pipes, and the mixers' lamps.
 * `flick` puts a running-out lamp's light out for the moment.
 */
export function pieceStates(state, now = 0, flick = false) {
  const out = new Map();
  for (const [id, until] of Object.entries(state.lampUntil)) {
    const left = until - now;
    const on = left > 0;
    const [key, color] = id === 'mixer' ? ['k', 'blue'] : ['l', id];
    out.set(`dish_${key}_${color}`, on);
    out.set(`cone_${key}_${color}`, on && !(flick && left < LAMP_WARN_MS));
    out.set(`orboff_${id}`, !on);
    out.set(`orbon_${id}`, on);
    out.set(`orbglow_${id}`, on);
  }
  for (const panel of ['mixer', 'totem']) {
    const k = panel[0];
    const dark = state.darkUntil[panel] > now;
    const mix = dark ? null : mixColor(state[panel].a, state[panel].b);
    for (const c of Object.keys(LIGHT)) {
      out.set(`dish_${k}_${c}`, mix === c);
      out.set(`cone_${k}_${c}`, mix === c);
      out.set(`mix_${k}_${c}`, mix === c);
      if (k === 't') out.set(`pole_${c}`, mix === c);
    }
    out.set(`mix_${k}_off`, !mix);
    for (const bank of ['a', 'b']) for (const c of PRIMARIES) {
      const on = !dark && state[panel][bank] === c;
      for (const part of ['glow', 'lan', 'tube']) out.set(`${part}_${k}${bank}_${c[0]}`, on);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Drawing: the pictures' pieces (radiant-glare-layout.js); the code     */
/* only shows and hides them, hangs the buttons and writes the words.    */
/* ------------------------------------------------------------------ */

/** The EXIT plank over the door (firebog_sign_blank_plank in the layout, 9.3 degrees): its word. */
const EXIT_WORD = Object.freeze({ x: 362, y: 342 });
const BUTTON_ART = 'assets/sprites/quest-rooms/clubhouse/wall_button_';

/**
 * Tiny Speck's wall_button item at nine tenths, greyed and darkened as the pictures and the footage have it (in most of
 * the pictures a white pulse stands in for it; no footage has one: an item whose art had not come yet). It stands at its
 * click area's foot, which is where the game measures a thing from (js/pick.js spriteWorldHitBox).
 */
function buttonSprite(PIXI, b) {
  const c = new PIXI.Container();
  const hit = new PIXI.Graphics();
  const [l, t, r, bt] = b.box;
  c.x = (l + r) / 2;
  c.y = bt;
  hit.rect(l - c.x, t - bt, r - l, bt - t).fill({ color: 0xffffff, alpha: 0.001 });
  c.addChild(hit);
  const parts = ['lockOut', 'lockIn'].map((n) => {
    const s = new PIXI.Sprite(textureFromUrl(`${BUTTON_ART}${n}.webp`));
    s.anchor.set(0.5, 0.5);
    s.scale.set(0.9);
    s.x = b.x - 1 - c.x;
    s.y = b.y - bt;
    c.addChild(s);
    return s;
  });
  if (PIXI.ColorMatrixFilter) {
    const grey = new PIXI.ColorMatrixFilter();
    const lum = [0.231, 0.457, 0.062, 0, -0.032];
    grey.matrix = [...lum, ...lum, ...lum, 0, 0, 0, 1, 0];
    for (const s of parts) s.filters = [grey];
  }
  c.press = (down) => {
    parts[0].visible = !down;
    parts[1].visible = down;
  };
  c.press(false);
  return c;
}

/* ------------------------------------------------------------------ */
/* Room                                                                 */
/* ------------------------------------------------------------------ */

function syncPlatforms(ctx) {
  const list = ctx.engine.platforms;
  if (!list) return;
  const keep = list.filter((p) => !String(p.id).startsWith('rg_'));
  list.length = 0;
  list.push(...keep, ...walkable(ctx.data.layout, ctx.data.lit));
}

function lightKey(lit) {
  return ['lamps', 'low', 'mixer', 'totem'].map((t) => [...lit[t]].sort().join('+')).join('|');
}

/** Show the pieces the light shows, touching only those that changed. */
function showPieces(ctx, now) {
  const { light, pieces, shown } = ctx.data;
  if (!pieces?.size) return;
  for (const [id, want] of pieceStates(light, now, Math.floor(now / 120) % 2 === 0)) {
    if (shown.get(id) === want) continue;
    shown.set(id, want);
    for (const spr of pieces.get(id) || []) if (!spr.destroyed) spr.visible = want;
  }
}

function refreshLight(ctx, now = Date.now()) {
  const lit = litByTier(ctx.data.light, now);
  ctx.data.lit = lit;
  const key = lightKey(lit);
  if (key !== ctx.data.litKey) {
    ctx.data.litKey = key;
    syncPlatforms(ctx);
  }
  showPieces(ctx, now);
  return lit;
}

export const room = {
  id: 'radiant_glare',
  title: 'Radiant Glare',
  kicker: 'Hone your skills as you travel toward the radiant glare above',
  icon: 'assets/sprites/icons/play_cube.webp',
  theme: 'lab',
  // G315: hub 135 'Puzzles' (inc_data_maps_prod.js 1197), the template's hub.
  hubName: 'Puzzles',
  // Glitch's own jump (142 px up): the pictures' dishes are spaced for it.
  clientJump: true,
  /**
   * Avatars draw in grey here: the designer's run-through (ZQQydNM9THI) and every player's Snap
   * (round3-levels-2026-10-29 LIFFFRAHB4A3JHJ, reference only) show each Glitch in grey while the HUD
   * portrait keeps its colours, as the client did when a location's middleground carried
   * saturation -100 (its filters go to every avatar: game.js setAvatarTone).
   */
  avatarFilters: Object.freeze({ saturation: -100 }),
  durationMs: 0,
  exitPromptMs: EXIT_PROMPT_MS, // "Are you stuck?" after 5 * 60 (runtime maybeAskStuck)
  leaveText: 'Leave before you reach the glare? You will have to start over.',
  travelText: 'Find the EXIT, or use Leave.',

  build(ctx) {
    const { PIXI, kit } = ctx;
    const layout = radiantLayout();
    ctx.data.layout = layout;
    ctx.data.light = initialLight();
    ctx.data.lit = litByTier(ctx.data.light);
    ctx.data.litKey = lightKey(ctx.data.lit);
    // The level as the pictures show it. Kept from Austin's calls, and the pictures agree:
    // - 2026-12-19, Explainer dec-19-rooms-vs-glitch call 3: the dishes are Tiny Speck's floating platforms, coloured by their light.
    // - call 4: the top floor is dark, lit only by the rainbow.
    // - quick fixes after #1576: the EXIT is the striped door, greyed, under a grey plank.
    const view = measuredView(ctx.engine, LAYOUT, { tsid: 'radiant_glare', label: 'Radiant Glare' });
    // Lit pieces by id without its number. A scene built without the street renderer (the trap sweep's test engine) has none.
    ctx.data.pieces = new Map();
    for (const [id, spr] of view.decoViews instanceof Map ? view.decoViews : []) {
      const key = String(id).replace(/_\d+$/, '');
      ctx.data.pieces.set(key, [...(ctx.data.pieces.get(key) || []), spr]);
    }
    ctx.data.shown = new Map();
    const exitText = kit.label(PIXI, 'EXIT', EXIT_WORD.x, EXIT_WORD.y, { size: 15, fill: 0xf4f1ea, weight: '800' });
    const hint = kit.label(PIXI, "Can't reach a button?\nI heard clicking on it\nworks just as well.", layout.hint.x, layout.hint.y, { size: 15, fill: 0xf4f1ea, weight: '800' });
    hint.visible = false;
    view.addChild(exitText, hint);
    ctx.data.hint = hint;
    showPieces(ctx, Date.now());
    const qa = ctx.param?.('rgtier');
    const spawn = qa && FLOORS[qa] ? { x: { lamps: 135, mixer: 860, totem: 190, glare: 800 }[qa], y: FLOORS[qa] } : layout.spawn;
    return {
      label: 'Radiant Glare',
      width: W,
      height: H,
      background: view,
      platforms: walkable(layout, ctx.data.lit),
      walls: layout.ladders.map((l) => kit.ladder(l.x, l.yTop - 24, l.yBot)),
      spawn,
    };
  },

  enter(ctx) {
    const layout = ctx.data.layout;
    ctx.data.quoins = spawnQuoins(ctx, layout.quoins);
    ctx.data.buttons = layout.buttons.map((b) => {
      const spr = buttonSprite(ctx.PIXI, b);
      const target = ctx.register({
        classId: 'radiant_button',
        label: 'Button',
        subtitle: b.panel === 'totem' ? 'Clicking works from anywhere' : 'Mix the light',
        sprite: spr,
        rgButton: b,
        // HINT: "clicking on it works just as well". game.js skips the floor test and the verb's
        // range for it (behindFloorFromPlayer, verbReachFrom); report #318.
        reachAnywhere: true,
      });
      return { ...b, spr, target, downUntil: 0 };
    });
    const doorHit = new ctx.PIXI.Graphics();
    doorHit.rect(-47, -130, 94, 130).fill({ color: 0xffffff, alpha: 0.001 });
    doorHit.x = layout.door.x;
    doorHit.y = layout.door.y;
    ctx.data.door = ctx.register({ classId: 'puzzle_exit_door', label: 'Exit', subtitle: 'The way out', sprite: doorHit });
    ctx.data.touches = [];
    ctx.data.presses = [];
    ctx.data.tier = tierAt(ctx.player?.y ?? layout.spawn.y);
    ctx.data.best = ctx.data.tier;
    ctx.data.falls = 0;
    ctx.data.hintAt = ctx.data.tier === 'totem' ? Date.now() : 0;
    ctx.data.prevX = ctx.player?.x ?? layout.spawn.x;
    ctx.data.phase = 'play';
    syncPlatforms(ctx);
  },

  tick(ctx) {
    const p = ctx.player;
    const layout = ctx.data.layout;
    if (!p || !layout) return;
    const now = Date.now();
    const lit = refreshLight(ctx, now);
    // Orbs: touching one lights its lamp for LAMP_MS (again refreshes it).
    for (const o of layout.orbs) if (Math.abs(p.x - o.x) < 30 && p.y - BODY_H < o.y + 16 && p.y + 4 > o.y - 16) touchOrb(ctx, o, now);
    for (const b of ctx.data.buttons || []) if (b.downUntil && now > b.downUntil) {
      b.downUntil = 0;
      b.spr.press(false);
    }
    pushOutOfSolids(p, ctx.data.prevX, solidRects(layout, lit));
    // A slow frame (dt up to 2.5) can carry a falling avatar past the engine's landing window; catch any stone or lit
    // dish crossed since the last tick (not on ladders, where climbing down passes through).
    const prevY = ctx.data.prevY ?? p.y;
    if (p.vy >= 0 && p.y > prevY && p.y - prevY < 120 && !layout.ladders.some((l) => Math.abs(p.x - l.x) < 30)) {
      for (const s of walkable(layout, lit)) {
        if (s.y1 !== s.y2 || p.x < s.x1 || p.x > s.x2) continue;
        if (prevY <= s.y1 + 2 && p.y > s.y1 + 2) {
          p.y = s.y1;
          p.vy = 0;
          p.onGround = true;
          break;
        }
      }
    }
    ctx.data.prevY = p.y;
    ctx.data.prevX = p.x;
    // Floors: the hint on arrival, falls counted.
    const tier = tierAt(p.y);
    if (tier !== ctx.data.tier) {
      if (TIERS.indexOf(tier) < TIERS.indexOf(ctx.data.tier) && p.vy >= 0) ctx.data.falls += 1;
      ctx.data.tier = tier;
      if (TIERS.indexOf(tier) > TIERS.indexOf(ctx.data.best)) {
        ctx.data.best = tier;
        if (tier === 'totem') ctx.data.hintAt = now;
        if (tier === 'glare') ctx.floatText(p.x, p.y - 100, 'The radiant glare!', '#fff2b8');
      }
    }
    const h = ctx.data.hint;
    if (h && !h.destroyed) {
      const age = ctx.data.hintAt ? now - ctx.data.hintAt : Infinity;
      h.visible = age < HINT_MS + 1000;
      if (h.visible) h.alpha = Math.min(1, age / 400, (HINT_MS + 1000 - age) / 1000);
    }
    takeQuoins(ctx, ctx.data.quoins || []);
  },

  verbs(ctx, target) {
    if (target.rgButton) return [{ id: 'press', label: 'Press', enabled: true, tooltip: 'Change this button’s colour', durationMs: 0 }];
    if (target === ctx.data.door) return [{ id: 'enter', label: 'Enter', enabled: true, tooltip: 'Leave through the EXIT', durationMs: 0 }];
    return [];
  },

  runVerb(ctx, target, verbId) {
    if (target.rgButton && verbId === 'press') {
      pressButton(ctx, target.rgButton.id);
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
    const tier = ctx.data.tier || 'lamps';
    const text = ctx.data.phase === 'done'
      ? 'You made it!'
      : {
        lamps: 'Touch the glowing orbs to switch on the lamps. Light shows the way up.',
        mixer: 'Climb to the two buttons and mix a colour of light. Find the colour that reaches the ladder.',
        totem: `Mix the light to climb. ${HINT}`,
        glare: 'You reached the radiant glare. Walk through the EXIT.',
      }[tier];
    const floor = TIERS.indexOf(tier) + 1;
    const lit = ctx.data.lit ? [...(ctx.data.lit[tier] || [])].map((c) => LIGHT[c].label).join(' + ') : '';
    const light = tier === 'glare' ? 'radiant' : lit || 'dark';
    return { text, stats: [['floor', `${floor}/4`], ['light', light], ['quoins', `${got}/${(ctx.data.quoins || []).length}`]] };
  },

  publish(ctx) {
    const light = ctx.data.light || {};
    const lit = ctx.data.lit || litByTier(light);
    ctx.setData('rgTier', ctx.data.tier || '');
    ctx.setData('rgBest', ctx.data.best || '');
    ctx.setData('rgLamps', [...lit.lamps].sort().join(','));
    ctx.setData('rgLow', [...lit.low].join(','));
    ctx.setData('rgMixer', [...lit.mixer].join(','));
    ctx.setData('rgTotem', [...lit.totem].join(','));
    ctx.setData('rgTouches', (ctx.data.touches || []).join(','));
    ctx.setData('rgPresses', (ctx.data.presses || []).join(','));
    ctx.setData('rgQuoins', String((ctx.data.quoins || []).filter((q) => q.taken).length));
    ctx.setData('rgFalls', String(ctx.data.falls || 0));
    ctx.setData('rgPhase', ctx.data.phase || '');
  },

  /** G971: the orbs and their lit dishes, the mixer's presses and green dishes, the totem's purple then blue, then the EXIT. */
  autoplaySteps(ctx, mode = 'exit') {
    const out = [];
    for (const s of AUTOPLAY) {
      if (s.stop) {
        if (s.stop === mode) return out;
      } else if (s.orb) out.push(`orb:${s.orb}`);
      else if (s.on) out.push(`on:${s.on}`);
      else if (s.press) out.push(`press:${s.press}`);
    }
    out.push('door');
    return mode === 'top' ? out : [...out, 'exit'];
  },

  async autoplay(ctx, mode = 'exit') {
    const run = ctx.run;
    const layout = ctx.data.layout;
    const go = async (x, y, ms = 420) => {
      ctx.place(x, y);
      await ctx.wait(ms);
    };
    await ctx.wait(500);
    for (const s of AUTOPLAY) {
      if (s.stop) {
        if (s.stop === mode) return mode;
      } else if (s.go) await go(...s.go);
      else if (s.orb) {
        // Orbs are touched outright: a slow renderer can miss the tick at a placed point.
        touchOrb(ctx, layout.orbs.find((o) => o.id === s.orb));
        ctx.step(`orb:${s.orb}`, ctx.data.light.lampUntil[s.orb] > Date.now());
      } else if (s.on) {
        // Still standing on the dish after the wait: its light made it solid.
        const p = layout.platforms.find((q) => q.id === s.on);
        await go(p.cx, p.y);
        ctx.step(`on:${s.on}`, Math.abs(ctx.player.y - p.y) < 8);
      } else if (s.press) {
        const b = ctx.data.buttons.find((x) => x.id === s.press);
        const before = ctx.data.presses.length;
        room.runVerb(ctx, b.target, 'press');
        ctx.step(`press:${s.press}`, ctx.data.presses.length === before + 1);
        await ctx.wait(DARK_MS + 150);
      }
    }
    // Over the rainbow, then the EXIT.
    for (const q of layout.quoins.slice(-3)) await go(q.x, rainbowY(q.x), 350);
    await go(layout.door.x + 10, FLOORS.glare);
    ctx.step('door', ctx.near(layout.door.x, layout.door.y, 120));
    if (mode === 'top') return 'top';
    room.runVerb(ctx, ctx.data.door, 'enter');
    for (let i = 0; i < 60 && runOutcome(run) !== 'complete'; i++) await ctx.wait(200);
    return ctx.step('exit', ctx.data.phase === 'done' && runOutcome(run) === 'complete') ? 'exited' : 'stuck';
  },
};

/** The way up, as the designer's run-through has it: orbs, dishes, presses; `stop` ends an autoplay asked for that far. */
export const AUTOPLAY = Object.freeze([
  { go: [681, FLOORS.lamps] }, { orb: 'yellow' }, { on: 'lamps_yellow_0' }, { on: 'lamps_yellow_1' }, { on: 'lamps_yellow_2' },
  { orb: 'blue' }, { on: 'lamps_blue_0' }, { on: 'lamps_blue_1' }, { on: 'lamps_blue_2' },
  { orb: 'red' }, { on: 'lamps_red_0' }, { on: 'lamps_red_1' }, { on: 'lamps_red_2' }, { stop: 'lamps' }, { go: [921, FLOORS.mixer, 500] },
  { orb: 'mixer' }, { on: 'low_blue_0' }, { on: 'low_blue_2' }, { go: [500, 2404] },
  { press: 'mixer_a' }, { press: 'mixer_a' }, { press: 'mixer_b' }, { press: 'mixer_b' }, { press: 'mixer_b' },
  { on: 'mixer_yellow_0' }, { on: 'mixer_blue_0' }, { on: 'mixer_blue_1' }, { on: 'mixer_yellow_1' }, { stop: 'mixer' }, { go: [124, FLOORS.totem, 500] },
  { go: [700, 1595] }, { press: 'totem_a' }, { press: 'totem_b' }, { press: 'totem_b' }, { press: 'totem_b' }, { on: 'totem_red_0' }, { on: 'totem_blue_0' },
  { go: [520, 1348] }, { press: 'totem_a' }, { press: 'totem_a' }, { on: 'totem_blue_0' }, { on: 'totem_blue_1' }, { on: 'totem_blue_2' }, { press: 'totem_b' }, { on: 'totem_red_2' }, { on: 'totem_blue_2' }, { stop: 'totem' },
  { on: 'totem_blue_3' }, { go: [690, 870] }, { go: [722, FLOORS.glare, 500] },
]);

/** An orb touched: its lamp burns for LAMP_MS (a touch while lit tops it up). */
function touchOrb(ctx, o, now = Date.now()) {
  const until = ctx.data.light.lampUntil[o.id];
  if (until - now >= LAMP_MS - 600) return;
  ctx.data.light.lampUntil[o.id] = now + LAMP_MS;
  ctx.data.touches.push(o.id);
  ctx.sound('GLOWING_ORB_COLLIDE', { volume: 0.5 });
  if (until <= now) ctx.floatText(o.x, o.y - 40, `${LIGHT[o.color].label} light!`, LIGHT[o.color].css);
  refreshLight(ctx, now);
}

function pressButton(ctx, id) {
  const b = ctx.data.buttons.find((x) => x.id === id);
  if (!b) return;
  const now = Date.now();
  stepButton(ctx.data.light, b.panel, b.bank, now);
  ctx.data.presses.push(id);
  b.spr.press(true);
  b.downUntil = now + DARK_MS;
  const mix = mixColor(ctx.data.light[b.panel].a, ctx.data.light[b.panel].b);
  ctx.sound('SWITCH_PRESS_BLOOIAN', { volume: 0.45 });
  ctx.floatText(b.x, b.y - 50, `${LIGHT[mix].label} light`, LIGHT[mix].css);
  refreshLight(ctx, now);
}

async function exit(ctx) {
  if (ctx.data.phase === 'done') return;
  const door = ctx.data.layout.door;
  if (!ctx.near(door.x, door.y, 120)) {
    ctx.toast('Walk up to the EXIT first.', 1800);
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

export const RADIANT_FACTS = Object.freeze({ W, H, FLOORS, LAMP_MS, JUMP_RISE: JUMP.rise, BODY_H });
