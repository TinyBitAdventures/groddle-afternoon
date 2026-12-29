/**
 * Operation: Grow (quests/where_the_blue_grew.js).
 *
 * W266 rebuild from eleven-snaps/Quest Locations/mackenzie/Operation Grow BEFORE_mackenzie.png
 * and Operation Grow AFTER_mackenzie.png:
 * - Four stalks on the bog surface: 3 glowing blue stalks (with 3 hanging teal pots below
 *   them in the root tunnel) and 1 glowing green stalk on the right standing directly over a
 *   solid wooden trunk pillar blocking the tunnel to the EXIT door.
 * - Carved wall diagram on the lower-left underground wall shows the exact solution heights:
 *   [tall (curve right), medium, medium, tall (curve left)] = [2, 1, 1, 2].
 * - Starts in deep gloom with heights [0, 2, 0, 0] (short, tall, short, short) and the
 *   tunnel blocked by the trunk pillar. Matching [2, 1, 1, 2] lifts the darkness to reveal
 *   the dusky Firebog sky and retracts the trunk pillar, opening the tunnel to EXIT.
 */

import { JUMP_GAP, JUMP_RISE } from './puzzle-kit.js?v=65ac0bb5';
import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { textureFromUrl } from '../textures.js?v=fd83a729';
import { buildGrowBackground, makeStalk } from '../operation-grow-scene.js?v=533a9cdb';
import { anchorBottomCentre } from '../sprite-feet.js?v=c6e48011';

export const W = 2500;
export const H = 960;
/** The surface field. */
export const FLOOR = 590;
/** The root tunnel under it: ceiling (the slab's underside) and floor. */
export const CEILING = 650;
export const TUNNEL = 880;
export const TUNNEL_X1 = 220;
export const TUNNEL_X2 = 2360;
export const EXIT_PROMPT_MS = 5 * 60 * 1000;
/** Four stalks matching Operation Grow BEFORE/AFTER_mackenzie.png (3 blue + 1 green). */
export const PATCHES = 4;
export const STALK_KINDS = Object.freeze(['blue', 'blue', 'blue', 'green']);
export const HEIGHT_LABELS = Object.freeze(['Short', 'Medium', 'Tall']);
export const PATCH_X0 = 760;
export const PATCH_DX = 280;
/** Initial stalk heights matching Operation Grow BEFORE_mackenzie.png: [short, tall, short, short]. */
export const START_HEIGHTS = Object.freeze([0, 2, 0, 0]);
/** Target heights carved into the lower-left wall diagram and Operation Grow AFTER_mackenzie.png. */
export const TARGET_HEIGHTS = Object.freeze([2, 1, 1, 2]);
export const SPAWN = { x: 460, y: FLOOR };
/** Ladder down into the root tunnel on the left side. */
export const LADDER = Object.freeze({ x: 320, top: FLOOR - 24, bottom: TUNNEL });
export const HUT_X = 2080;
export const HINT = { x: 2310, y: FLOOR };
export const EXIT = { x: 2310, y: TUNNEL };
/** Exact shortest tend sequence from START_HEIGHTS [0,2,0,0] to TARGET_HEIGHTS [2,1,1,2]. */
export const HINT_PATCHES = Object.freeze([0, 0, 1, 1, 2, 3, 3]);
export const HINT_TEXT = 'Look at the carved stalks on the lower-left tunnel wall: '
  + 'make the four bog stalks Tall, Medium, Medium, Tall, and the root pillar below the green stalk will clear the way to EXIT. '
  + 'Mab';

export const patchX = (i) => PATCH_X0 + i * PATCH_DX;
export const PATCH_XS = Object.freeze(Array.from({ length: PATCHES }, (_, i) => patchX(i)));
/** Tunnel pillar stands directly below stalk 3 (the green stalk). */
export const PILLAR_X = patchX(3);

/** Tend stalk i: cycles its height Short (0) -> Medium (1) -> Tall (2) -> Short (0). */
export function tend(state, i) {
  const next = [...state];
  if (i >= 0 && i < next.length) next[i] = (Number(next[i] || 0) + 1) % 3;
  return next;
}

export const startState = () => [...START_HEIGHTS];
export const solved = (state) => Array.isArray(state) && state.length === PATCHES && state.every((v, i) => v === TARGET_HEIGHTS[i]);
export const bloomFraction = (state) => {
  if (!Array.isArray(state) || !state.length) return 0;
  let match = 0;
  for (let i = 0; i < PATCHES; i++) if (state[i] === TARGET_HEIGHTS[i]) match += 1;
  return match / PATCHES;
};

/** Fewest tends from `state` to TARGET_HEIGHTS. */
export function fewestTends(state = startState()) {
  const picks = [];
  for (let i = 0; i < PATCHES; i++) {
    const diff = (TARGET_HEIGHTS[i] - (Number(state[i] || 0) % 3) + 3) % 3;
    for (let k = 0; k < diff; k++) picks.push(i);
  }
  return picks;
}

export function growPlatforms() {
  return [
    { id: 'og_floor', x1: 0, y1: FLOOR, x2: W, y2: FLOOR, style: 'invisible' },
    { id: 'og_tunnel', x1: TUNNEL_X1, y1: TUNNEL, x2: TUNNEL_X2, y2: TUNNEL, style: 'invisible' },
  ];
}

export function growWalls() {
  return [{ x: LADDER.x, yTop: LADDER.top, yBot: LADDER.bottom }];
}

/** Tunnel end walls plus the blocking trunk pillar under stalk 4 while unsolved. */
export function growBarriers(isSolved = false) {
  const list = [
    { id: 'og_tunnel_l', x: TUNNEL_X1, y: CEILING, h: TUNNEL - CEILING, pc_perm: null },
    { id: 'og_tunnel_r', x: TUNNEL_X2, y: CEILING, h: TUNNEL - CEILING, pc_perm: null },
  ];
  if (!isSolved) {
    list.push({ id: 'og_pillar', x: PILLAR_X - 46, y: CEILING, h: TUNNEL - CEILING, pc_perm: null });
  }
  return list;
}

function syncBarriers(ctx, isSolved) {
  const list = ctx.engine?.barriers;
  if (!Array.isArray(list)) return;
  const keep = list.filter((b) => b.id !== 'og_pillar');
  list.length = 0;
  list.push(...keep);
  if (!isSolved) list.push({ id: 'og_pillar', x: PILLAR_X - 46, y: CEILING, h: TUNNEL - CEILING, pc_perm: null });
}

/** Mab's sign by the big hut showing the four target heights. */
function drawHint(PIXI, kit) {
  const c = new PIXI.Container();
  const post = new PIXI.Graphics();
  post.rect(-5, -70, 10, 70).fill(0x5a3d22);
  c.addChild(post);
  c.addChild(kit.deco(PIXI, 'firebog_sign_blank_plank', 0, -56, { scale: 0.4 }));
  const bars = new PIXI.Graphics();
  for (let i = 0; i < PATCHES; i++) {
    const h = TARGET_HEIGHTS[i] === 2 ? 24 : 13;
    const col = i === 3 ? 0x67d89c : 0x62e5f5;
    bars.roundRect(-36 + i * 22, -76 - h, 8, h, 3).fill(col);
  }
  c.addChild(bars);
  const mab = new PIXI.Sprite(textureFromUrl('assets/sprites/icons/icon_mab@3x.webp'));
  anchorBottomCentre(mab, 'held');
  mab.scale.set(0.42);
  mab.x = -60;
  mab.y = -112;
  c.addChild(mab);
  c.x = HINT.x;
  c.y = HINT.y;
  return c;
}

function stalkLabel(i, level) {
  const color = STALK_KINDS[i] === 'green' ? 'Green' : 'Blue';
  return `${color} Stalk ${i + 1} (${HEIGHT_LABELS[level] || 'Short'})`;
}

function makePatch(ctx, i) {
  const { PIXI, kit } = ctx;
  const stalk = makeStalk(PIXI, kit, i, { kind: STALK_KINDS[i] });
  const c = stalk.container;
  c.x = patchX(i);
  c.y = FLOOR;
  const target = ctx.register({
    classId: 'bog_patch',
    label: stalkLabel(i, START_HEIGHTS[i]),
    subtitle: 'Tend to adjust height',
    sprite: c,
    ogPatch: i,
  });
  return { i, target, stalk, shown: START_HEIGHTS[i] };
}

export const room = {
  id: 'operation_grow',
  title: 'Operation: Grow',
  kicker: 'Brighten the bog fields',
  icon: 'assets/sprites/icons/icon_mab@3x.webp',
  theme: 'dark',
  hubName: 'The forgotten bog fields',
  durationMs: 0,
  exitPromptMs: EXIT_PROMPT_MS,
  leaveText: 'Leave the bog fields still gloomy? The quest will fail.',
  travelText: 'Match the four stalks to the carved tunnel diagram, then walk through the tunnel to EXIT.',

  build(ctx) {
    const { PIXI, kit } = ctx;
    ctx.data.state = startState();
    const root = buildGrowBackground(PIXI, kit, {
      W, H, FLOOR, CEILING, TUNNEL, TUNNEL_X1, TUNNEL_X2, LADDER, EXIT, HUT_X, HINT, PATCH_XS,
    });
    ctx.data.exitBeam = root.exitBeam;
    ctx.data.pots = root.pots;
    ctx.data.pillar = root.pillar;
    // Deep gloom sky cover matching Operation Grow BEFORE_mackenzie.png; lifts completely when solved!
    const gloom = new PIXI.Graphics();
    gloom.rect(-200, -200, W + 400, FLOOR + 210).fill(0x060708);
    gloom.alpha = 0.88;
    gloom.zIndex = 4;
    root.addChild(gloom);
    ctx.data.gloom = gloom;
    ctx.data.fireflies = [];
    const flies = root.layer(1, 5);
    for (let i = 0; i < 18; i++) {
      const f = kit.glow(PIXI, 560 + i * 105 + (i % 3) * 23, FLOOR - 90 - ((i * 37) % 150), 0x9ff6ff, 5);
      f.alpha = 0;
      flies.addChild(f);
      ctx.data.fireflies.push(f);
    }
    return {
      label: 'Operation: Grow',
      width: W,
      height: H,
      background: root,
      platforms: growPlatforms(),
      walls: growWalls(),
      barriers: growBarriers(false),
      spawn: SPAWN,
    };
  },

  enter(ctx) {
    ctx.data.patches = Array.from({ length: PATCHES }, (_, i) => makePatch(ctx, i));
    ctx.add(drawHint(ctx.PIXI, ctx.kit), 12);
    const hint = new ctx.PIXI.Graphics();
    hint.rect(-70, -150, 140, 150).fill({ color: 0xffffff, alpha: 0.001 });
    hint.x = HINT.x;
    hint.y = HINT.y;
    ctx.data.hint = ctx.register({ classId: 'mab_hint', label: "Mab's Note", subtitle: 'Read it', sprite: hint });
    const exitHit = new ctx.PIXI.Graphics();
    exitHit.rect(-60, -180, 120, 180).fill({ color: 0xffffff, alpha: 0.001 });
    exitHit.x = EXIT.x;
    exitHit.y = EXIT.y;
    ctx.data.exit = ctx.register({ classId: 'bog_way_back', label: 'Exit', subtitle: 'Complete the journey', sprite: exitHit });
    ctx.data.tends = [];
    ctx.data.phase = 'play';
    ctx.data.pillarLift = 0;
    const qs = String(ctx.engine.param?.('growstate') || '');
    if (/^[012]{4}$/.test(qs)) {
      ctx.data.state = [...qs].map((ch) => Number(ch));
      if (solved(ctx.data.state)) {
        ctx.data.phase = 'solved';
        ctx.data.pillarLift = 1;
        syncBarriers(ctx, true);
      }
      for (const p of ctx.data.patches) {
        p.shown = ctx.data.state[p.i];
        p.target.label = stalkLabel(p.i, ctx.data.state[p.i]);
      }
    }
    const qx = Number(ctx.engine.param?.('growx'));
    const tunnel = ctx.engine.param?.('growtier') === 'tunnel';
    if (qx > 0) {
      const x = tunnel ? Math.max(TUNNEL_X1 + 30, Math.min(TUNNEL_X2 - 30, qx)) : Math.min(W - 40, qx);
      setTimeout(() => ctx.place(x, tunnel ? TUNNEL : FLOOR), 400);
    }
  },

  tick(ctx, dtMs = 16) {
    const frac = bloomFraction(ctx.data.state || []);
    const isSolved = ctx.data.phase === 'solved';
    const k = Math.min(1, (dtMs || 16) / 180);
    if (ctx.data.gloom && !ctx.data.gloom.destroyed) {
      const want = isSolved ? 0 : 0.88 - frac * 0.22;
      ctx.data.gloom.alpha += (want - ctx.data.gloom.alpha) * k;
    }
    const t = Date.now() / 1000;
    for (const f of ctx.data.fireflies || []) {
      if (f.destroyed) continue;
      f.alpha += ((isSolved ? 0.9 : frac * 0.35) - f.alpha) * k;
      f.y += Math.sin(t * 1.3 + f.x / 90) * 0.25;
    }
    if (ctx.data.exitBeam && !ctx.data.exitBeam.destroyed) {
      ctx.data.exitBeam.alpha += ((isSolved ? 0.78 : 0.1) - ctx.data.exitBeam.alpha) * k;
    }
    if (ctx.data.pillar && !ctx.data.pillar.destroyed) {
      const wantLift = isSolved ? 1 : 0;
      ctx.data.pillarLift = (ctx.data.pillarLift || 0) + (wantLift - (ctx.data.pillarLift || 0)) * Math.min(1, k * 0.9);
      ctx.data.pillar.alpha = Math.max(0, 1 - ctx.data.pillarLift);
      ctx.data.pillar.scale.y = Math.max(0.02, 1 - ctx.data.pillarLift);
      ctx.data.pillar.visible = ctx.data.pillar.alpha > 0.02;
    }
    for (const p of ctx.data.patches || []) {
      const want = Number(ctx.data.state[p.i] || 0);
      p.shown += (want - p.shown) * Math.min(1, k * 1.6);
      p.stalk.setHeight(p.shown, t);
      const pot = ctx.data.pots?.[p.i];
      if (pot && !pot.sprite.destroyed) pot.setBloom(isSolved ? 1 : 0.4 + want * 0.25, t);
    }
  },

  verbs(ctx, target) {
    if (target.ogPatch != null) {
      const locked = ctx.data.phase === 'solved';
      const cur = ctx.data.state?.[target.ogPatch] ?? 0;
      const next = (cur + 1) % 3;
      return [{
        id: 'tend',
        label: `Tend (${HEIGHT_LABELS[next]})`,
        enabled: !locked,
        reason: locked ? 'The bog is blooming and the tunnel is open.' : '',
        tooltip: 'Adjust this stalk height to match the carved wall diagram',
      }];
    }
    if (target === ctx.data.hint) return [{ id: 'read', label: 'Read', enabled: true, tooltip: "Read Mab's note" }];
    if (target === ctx.data.exit) return [{ id: 'leave', label: 'Leave', enabled: true, tooltip: 'Out through the EXIT, back to Ur' }];
    return [];
  },

  runVerb(ctx, target, verbId) {
    if (target.ogPatch != null && verbId === 'tend') {
      tendPatch(ctx, target.ogPatch);
      return true;
    }
    if (target === ctx.data.hint && verbId === 'read') {
      ctx.data.readHint = true;
      ctx.converse({ title: "Mab's Note", kicker: 'Tucked behind a plank', text: HINT_TEXT, choices: [{ label: 'Got it', value: 'ok' }] });
      return true;
    }
    if (target === ctx.data.exit && verbId === 'leave') {
      wayBack(ctx);
      return true;
    }
    return false;
  },

  objective(ctx) {
    const matched = (ctx.data.state || []).filter((v, i) => v === TARGET_HEIGHTS[i]).length;
    const text = ctx.data.phase === 'solved'
      ? 'The bog is bright and the tunnel pillar cleared! Head down the ladder to EXIT.'
      : 'Match the four stalks to the carved diagram on the lower-left wall (Tall, Medium, Medium, Tall).';
    return { text, stats: [['matched', `${matched}/${PATCHES}`], ['tended', ctx.data.tends?.length || 0]] };
  },

  onLeave() {
    return { leaveFlag: 'leave' };
  },

  publish(ctx) {
    ctx.setData('ogState', (ctx.data.state || []).join(''));
    ctx.setData('ogPhase', ctx.data.phase || '');
    ctx.setData('ogTends', (ctx.data.tends || []).join(','));
    ctx.setData('ogHint', ctx.data.readHint ? '1' : '0');
  },

  autoplaySteps(ctx, mode) {
    if (mode === 'hint') return ['hint'];
    const tends = Array((mode === 'wrong' ? [1, 2] : HINT_PATCHES).length).fill('tend');
    if (mode === 'wrong') return ['hint', ...tends];
    return mode === 'solved' ? ['hint', ...tends, 'bloom'] : ['hint', ...tends, 'bloom', 'exit'];
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    const go = async (x, y = FLOOR) => {
      ctx.place(x, y);
      await ctx.wait(300);
    };
    await ctx.wait(450);
    await go(HINT.x - 30, HINT.y);
    room.runVerb(ctx, ctx.data.hint, 'read');
    await ctx.wait(350);
    ctx.step('hint', ctx.data.readHint === true);
    ctx.advanceDialog();
    if (mode === 'hint') return 'hint';
    const order = mode === 'wrong' ? [1, 2] : HINT_PATCHES;
    for (const i of order) {
      await go(patchX(i) - 40);
      const before = ctx.data.tends.length;
      room.runVerb(ctx, ctx.data.patches[i].target, 'tend');
      ctx.step('tend', ctx.data.tends.length === before + 1);
      await ctx.wait(280);
    }
    if (mode === 'wrong') return ctx.data.phase;
    if (!ctx.step('bloom', ctx.data.phase === 'solved')) return 'stuck:bloom';
    if (mode === 'solved') return ctx.data.phase;
    await ctx.wait(800);
    await go(EXIT.x - 20, TUNNEL);
    room.runVerb(ctx, ctx.data.exit, 'leave');
    for (let i = 0; i < 20 && runOutcome(run) !== 'complete'; i++) await ctx.wait(200);
    return ctx.step('exit', runOutcome(run) === 'complete') ? 'left' : 'stuck';
  },
};

function tendPatch(ctx, i) {
  if (ctx.data.phase === 'solved') return;
  if (!ctx.near(patchX(i), FLOOR, 160)) {
    ctx.toast('Walk up to the stalk first.', 1600);
    return;
  }
  ctx.data.state = tend(ctx.data.state, i);
  ctx.data.tends.push(i);
  const p = ctx.data.patches[i];
  if (p) p.target.label = stalkLabel(i, ctx.data.state[i]);
  ctx.sound('CLICK_SUCCESS', { volume: 0.42 });
  if (solved(ctx.data.state)) {
    ctx.data.phase = 'solved';
    syncBarriers(ctx, true);
    ctx.progress('solved_puzzle');
    ctx.solve();
    ctx.engine.playEmotion?.('happy');
    ctx.sound('ROCKS_DISAPPEAR', { volume: 0.5 });
    ctx.sound('ACHIEVEMENT_UNLOCKED', { volume: 0.5 });
    ctx.floatText(patchX(1) + 140, FLOOR - 170, 'The bog brightens and the tunnel opens!', '#bfeaff');
  }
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

export const GROW_FACTS = Object.freeze({ W, H, FLOOR, CEILING, TUNNEL, JUMP_RISE, JUMP_GAP });
