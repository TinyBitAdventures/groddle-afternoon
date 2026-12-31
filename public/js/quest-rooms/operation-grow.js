/**
 * Operation: Grow (quests/where_the_blue_grew.js, template LIFI8QG9A093USI).
 *
 * The street file was never released. Players' pictures of it were kept (reference only), and every piece in them is
 * Tiny Speck's own CC0 art, so the room stands in the pictures' px, 2600 x 1500, with each piece where they have it
 * (operation-grow-art.js, js/operation-grow-scene.js). What they show of the puzzle:
 *
 *  - You are down in the tunnel, never up on the field: the quest starts you at -957, -138, which is in front of the
 *    carving on the left wall, and every Snap has its player on the tunnel floor.
 *  - Three pots hang through the tunnel's ceiling, one under each blue stalk, a shadow on the floor under each. A jump
 *    reaches them, and two Snaps have a pot pushed 33 px up into the ceiling. Each has its own stalk over it.
 *  - Stalks grow a segment at a time, one to at least five, and each leans its own way as it grows. They start at 1, 3
 *    and 1. The green one stands on the great trunk that shuts the tunnel, has no pot, and starts at 1.
 *  - The carving has them at 4, 2, 2 and 3 ("Look at the side walls", said players who asked). Then the dark goes, the
 *    trunk is gone and the green stalk is 3 tall. A later Snap of the lit room has the stalks at 3, 5 and 3: the pots
 *    still work and the room stays lit.
 *
 * Ours, for want of a source (the script that ran the pots is not in what Tiny Speck released): that a stalk of five goes
 * back to one, that the green one follows the other three, how the trunk goes (up into the ceiling), that each stalk set
 * right thins the dark a little, and the walk lines between the places players stand on in the pictures.
 */

import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { buildGrowView, showStalk } from '../operation-grow-scene.js?v=30850986';

export const W = 2600;
export const H = 1500;
/** source: where_the_blue_grew.js onStarted, questInstanceLocation(..., 5*60): "Are you stuck?" after 5 minutes. */
export const EXIT_PROMPT_MS = 5 * 60 * 1000;
/** Where feet stand: under the pots (cleops' picture), and past the trunk (two Snaps). */
export const FLOOR = 1370;
export const FAR_FLOOR = 1407;
export const WALK = Object.freeze([[0, FLOOR], [1350, FLOOR], [1480, FAR_FLOOR], [2140, FAR_FLOOR], [2250, 1390], [W, 1390]]);
/** source: questInstanceLocation(pc, 'operation_grow', -957, -138): 957 left of the middle, 138 up. */
export const SPAWN = Object.freeze({ x: 343, y: FLOOR });
export const EXIT = Object.freeze({ x: 2255, y: 1390 });
/** The word EXIT on the wall: its middle, in the pictures 2315 to 2377 across, 1262 to 1287 down. */
export const EXIT_WORD = Object.freeze({ x: 2346, y: 1275 });
/** The trunk's near side: as far as you get until it is gone. */
export const TRUNK = Object.freeze({ x: 1500, top: 1050 });
/** The pots: the middle of each, the rim you knock with your head, and how far a knock sends it up. */
export const POTS = Object.freeze([780, 1038, 1301].map((x) => Object.freeze({ x, rim: 1165 })));
export const POT_RISE = 33;
const POT_REACH = 58;
const POT_UP_MS = 550;
/** Feet this far off the floor and a head is in the rim: Glitch's jump rises 142. */
export const KNOCK_RISE = 92;

export const HEIGHTS = 5;
export const START_HEIGHTS = Object.freeze([1, 3, 1]);
/** The carving on the left wall. */
export const TARGET_HEIGHTS = Object.freeze([4, 2, 2]);
export const GREEN = Object.freeze({ start: 1, grown: 3 });
/** How far out the view stands (js/location-view.js computerStage): the tallest stalk and the tunnel floor in one view. */
export const FIT_VIEW_H = 1200;
/** The same on an upright phone (location-view.js phoneStage `wholeViewH`), whose controls take the room under the floor. */
export const PHONE_VIEW_H = 1450;

export const startState = () => [...START_HEIGHTS];
/** Pot i knocked: its stalk is a segment taller, and after the last is one segment again. */
export function knock(state, i) {
  return state.map((v, k) => (k === i ? (v % HEIGHTS) + 1 : v));
}
export const matched = (state) => (state || []).filter((v, i) => v === TARGET_HEIGHTS[i]).length;
export const solved = (state) => matched(state) === TARGET_HEIGHTS.length;
/** The fewest knocks from `state` to the carving. */
export function fewestKnocks(state = startState()) {
  return state.flatMap((v, i) => Array((TARGET_HEIGHTS[i] - v + HEIGHTS) % HEIGHTS).fill(i));
}

/** The floor under x. */
export function floorAt(x) {
  const k = Math.max(1, WALK.findIndex(([wx]) => x <= wx));
  const [[x1, y1], [x2, y2]] = [WALK[k - 1], WALK[k]];
  return y1 + ((x - x1) / (x2 - x1)) * (y2 - y1);
}
export const growPlatforms = () => WALK.slice(1).map(([x2, y2], i) => ({ id: `og_floor_${i}`, x1: WALK[i][0], y1: WALK[i][1], x2, y2, style: 'invisible' }));
const TRUNK_WALL = Object.freeze({ id: 'og_trunk', x: TRUNK.x, y: TRUNK.top, h: H - TRUNK.top, pc_perm: null });
export const growBarriers = (isSolved = false) => (isSolved ? [] : [{ ...TRUNK_WALL }]);

/** The pot a head is in, for feet at (x, y); -1 for none. */
export function potAt(x, y) {
  if (floorAt(x) - y < KNOCK_RISE) return -1;
  return POTS.findIndex((p) => Math.abs(p.x - x) <= POT_REACH);
}

export const room = {
  id: 'operation_grow',
  title: 'Operation: Grow',
  kicker: 'Brighten the bog fields',
  icon: 'assets/sprites/icons/icon_mab@3x.webp',
  theme: 'dark',
  clientJump: true,
  hubName: 'The forgotten bog fields',
  durationMs: 0,
  exitPromptMs: EXIT_PROMPT_MS,
  leaveText: 'Leave the bog fields still gloomy? The quest will fail.',
  travelText: 'Mab must have left a hint somewhere.',

  build(ctx) {
    const { view, parts } = buildGrowView(ctx.engine);
    view.fitViewH = FIT_VIEW_H;
    view.fitWhole = true;
    view.phoneWholeViewH = PHONE_VIEW_H;
    Object.assign(ctx.data, { view, parts, state: startState(), green: GREEN.start, shown: [...START_HEIGHTS, GREEN.start], phase: 'play', up: [0, 0, 0], lift: [0, 0, 0], knocks: [], trunk: 0, dark: 1, armed: true });
    parts.stalks.forEach((s, i) => showStalk(s, ctx.data.shown[i]));
    return { label: 'Operation: Grow', width: W, height: H, background: view, platforms: growPlatforms(), barriers: growBarriers(false), spawn: { ...SPAWN } };
  },

  enter(ctx) {
    const { PIXI } = ctx;
    const hit = new PIXI.Graphics().rect(-46, -190, 92, 190).fill({ color: 0xffffff, alpha: 0.001 });
    hit.position.set(EXIT.x, EXIT.y);
    ctx.data.exit = ctx.register({ classId: 'bog_way_back', label: 'Exit', subtitle: 'Complete the journey', sprite: hit });
    // The word painted on the wall right of the door, as the pictures have it (no piece carries it).
    ctx.data.view?.addChild?.(ctx.kit.label(ctx.PIXI, 'EXIT', EXIT_WORD.x, EXIT_WORD.y, { size: 33, weight: '800', fill: 0x3d3d3d }));
    // QA: &growstate=422 sets the three stalks, &growx=900 stands there.
    const want = String(ctx.engine.param?.('growstate') || '');
    if (/^[1-5]{3}$/.test(want)) {
      ctx.data.state = [...want].map(Number);
      if (solved(ctx.data.state)) open(ctx);
    }
    const x = Number(ctx.engine.param?.('growx'));
    if (x > 0) setTimeout(() => ctx.place(Math.min(W - 40, x), floorAt(Math.min(W - 40, x))), 400);
  },

  tick(ctx, dtMs = 16) {
    const d = ctx.data;
    const p = ctx.player;
    if (!p || !d.parts || d.parts.dark[0]?.destroyed) return;
    const dt = Math.min(100, dtMs || 16);
    // One pot a jump: the next waits for your feet to be down.
    const over = floorAt(p.x) - p.y;
    if (over < 24) d.armed = true;
    const pot = d.armed ? potAt(p.x, p.y) : -1;
    if (pot >= 0 && d.up[pot] <= 0) {
      d.armed = false;
      knockPot(ctx, pot);
    }
    const to = (v, want, ms) => (v < want ? Math.min(want, v + dt / ms) : Math.max(want, v - dt / ms));
    d.parts.pots.forEach((pieces, i) => {
      d.up[i] = Math.max(0, d.up[i] - dt);
      const lift = to(d.lift[i], d.up[i] > 0 ? 1 : 0, d.up[i] > 0 ? 70 : 260);
      if (lift === d.lift[i]) return;
      d.lift[i] = lift;
      for (const q of pieces) q.spr.y = q.y - lift * POT_RISE;
    });
    [...d.state, d.green].forEach((want, i) => {
      const next = to(d.shown[i], want, want < d.shown[i] ? 90 : 260);
      if (next === d.shown[i]) return;
      d.shown[i] = next;
      showStalk(d.parts.stalks[i], next);
    });
    const open_ = d.phase === 'solved';
    const trunk = to(d.trunk, open_ ? 1 : 0, 1100);
    if (trunk !== d.trunk) {
      d.trunk = trunk;
      for (const q of d.parts.pillar) {
        q.spr.y = q.y - trunk * trunk * 120;
        q.spr.alpha = 1 - trunk;
        q.spr.visible = trunk < 1;
      }
    }
    // The one shade over the whole room.
    const dark = to(d.dark, open_ ? 0 : 1 - matched(d.state) * 0.07, 1600);
    if (dark !== d.dark) {
      d.dark = dark;
      for (const spr of d.parts.dark) {
        spr.alpha = dark;
        spr.visible = dark > 0;
      }
    }
  },

  verbs(ctx, target) {
    if (target === ctx.data.exit) return [{ id: 'leave', label: 'Leave', enabled: true, tooltip: 'Out through the EXIT, back to Ur' }];
    return [];
  },

  runVerb(ctx, target, verbId) {
    if (target !== ctx.data.exit || verbId !== 'leave') return false;
    wayBack(ctx);
    return true;
  },

  objective(ctx) {
    const text = ctx.data.phase === 'solved'
      ? 'The bog fields are bright and the tunnel is open. The way out is at its far end.'
      : 'Jump up into the hanging pots and see what grows. Mab must have left a hint on a wall.';
    return { text, stats: [] };
  },

  onLeave() {
    return { leaveFlag: 'leave' };
  },

  publish(ctx) {
    ctx.setData('ogState', (ctx.data.state || []).join(''));
    ctx.setData('ogPhase', ctx.data.phase || '');
    ctx.setData('ogKnocks', (ctx.data.knocks || []).join(''));
  },

  autoplaySteps(ctx, mode) {
    const knocks = (mode === 'wrong' ? [1, 2] : fewestKnocks()).map(() => 'knock');
    if (mode === 'wrong') return knocks;
    return mode === 'solved' ? [...knocks, 'lit'] : [...knocks, 'lit', 'exit'];
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    await ctx.wait(700);
    for (const i of mode === 'wrong' ? [1, 2] : fewestKnocks()) {
      const before = ctx.data.knocks.length;
      ctx.place(POTS[i].x, FLOOR);
      await ctx.wait(120);
      ctx.place(POTS[i].x, FLOOR - 100);
      for (let k = 0; k < 30 && ctx.data.knocks.length === before; k++) await ctx.wait(20);
      ctx.step('knock', ctx.data.knocks.length === before + 1);
      await ctx.wait(POT_UP_MS + 200);
    }
    if (mode === 'wrong') return ctx.data.phase;
    if (!ctx.step('lit', ctx.data.phase === 'solved')) return 'stuck:lit';
    if (mode === 'solved') return ctx.data.phase;
    await ctx.wait(800);
    ctx.place(EXIT.x - 30, floorAt(EXIT.x - 30));
    room.runVerb(ctx, ctx.data.exit, 'leave');
    for (let i = 0; i < 20 && runOutcome(run) !== 'complete'; i++) await ctx.wait(200);
    return ctx.step('exit', runOutcome(run) === 'complete') ? 'left' : 'stuck';
  },
};

/** The carving is matched: the dark goes, the green stalk grows and the trunk under it is gone. */
function open(ctx) {
  ctx.data.phase = 'solved';
  ctx.data.green = GREEN.grown;
  // The room's walls are the street's (quest-instances enterScene: engine.street.barriers).
  for (const walls of [ctx.engine?.street?.barriers, ctx.engine?.barriers]) {
    if (Array.isArray(walls)) walls.splice(0, walls.length, ...walls.filter((b) => b.id !== TRUNK_WALL.id));
  }
}

function knockPot(ctx, i) {
  const d = ctx.data;
  d.state = knock(d.state, i);
  d.knocks.push(i);
  d.up[i] = POT_UP_MS;
  ctx.sound('CLICK_SUCCESS', { volume: 0.42 });
  if (d.phase === 'solved' || !solved(d.state)) return;
  open(ctx);
  ctx.progress('solved_puzzle');
  ctx.solve();
  ctx.engine.playEmotion?.('happy');
  ctx.sound('ROCKS_DISAPPEAR', { volume: 0.5 });
  ctx.sound('ACHIEVEMENT_UNLOCKED', { volume: 0.5 });
}

async function wayBack(ctx) {
  if (!ctx.near(EXIT.x, EXIT.y, 150)) {
    ctx.toast('Walk over to the way back first.', 1800);
    return;
  }
  if (ctx.data.phase !== 'solved') {
    const choice = await ctx.converse({
      title: 'Operation: Grow',
      kicker: 'Leave the bog fields?',
      text: 'The fields are still gloomy. Leave anyway? The quest will fail.',
      choices: [{ label: 'Stay', value: 'stay', cancel: true }, { label: 'Leave', value: 'leave' }],
    });
    if (choice !== 'leave') return;
  }
  ctx.leave({ transition: ctx.fx() });
}
