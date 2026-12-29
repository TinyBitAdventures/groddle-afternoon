/**
 * Being Watched (quests/stale_but_necessary.js, template LIFHAO6QB4A34MO).
 *
 * The street file was never released. Players' whole-street pictures were kept (Being Watched_Full.png and 18 frames
 * of one visit, Being Watched_cleops.png to 19; reference only), and every piece in them is Tiny Speck's own CC0 art, so
 * the room stands in the picture's px, 6000 x 1000, with each piece where the picture has it (being-watched-art.js, W267):
 *
 *  - x 0 to 2212, the Bureaucratic Hall (bureaucratic_hall_bg mirrored, under the layer's own dimming). It is black
 *    but for the TV and a red button until you walk in, then its lights come up. The table is a ledge; the button is over it.
 *    Each place is dark but for that while you are in another.
 *  - The button turns the hall into a cliff over a sea of cloud (x 0 to 2866). The table is a hill, the button is on its
 *    sign, and a cave leads on.
 *  - x 2868 to 4068, a subway car (subway_interior_1). Only its windows and one bulb show until you are in it.
 *    Its red button puts it all out and lets you through.
 *  - x 4300 on, the hall's waiting area. Then everything goes black and the Bureaucrat has seven lines, word for
 *    word as frames 9 to 16 show them, in talk bubbles.
 *
 * Ours, for want of a picture: the walk lines between the spots the visitor stands on in the frames, and where each
 * change starts (the pictures show what the room looked like before and after, not the step that did it).
 */

import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { onLoaded, textureFromUrl } from '../textures.js?v=fd83a729';
import { sceneAnim } from '../deco-anim.js?v=add08906';
import { standOnFeet } from '../sprite-feet.js?v=c6e48011';
import { colourFilter } from '../street-render.js?v=8c3d846f';
import { CLIFF_PIECES, PIECE_SIZE } from './being-watched-art.js?v=94421bbb';

export const QUEST = 'stale_but_necessary';
/**
 * source: quests/stale_but_necessary.js onStarted 95/98: questInstanceLocation(..., 5*60).
 * Exit delay ("Are you stuck?" after 5 minutes), not a clock.
 */
export const EXIT_PROMPT_MS = 5 * 60 * 1000;
export const FLAGS = Object.freeze({ peek: 'convo_end', leave: 'leave' });
/** source: cup_of_water.js drink. */
export const DRINK_TEXT = 'Ewww. That water tastes really … bureaucratic-y.';

const LEGALIZE = 'assets/sprites/quests/legalize/';
const B_IDLE = `${LEGALIZE}npc_bureaucrat_arms_03_glasses_none_hair_04_legs_03_necklace_01_tie_none_torso_03_x1_idle1_png_1354833012.webp`;
const B_TALK = `${LEGALIZE}npc_bureaucrat_arms_03_glasses_none_hair_04_legs_03_necklace_01_tie_none_torso_03_x1_talk_png_1354833010.webp`;

/**
 * Verbatim Bureaucrat interrogation recovered from Being Watched9..16_cleops.png
 * (W263).
 */
export const INTERROGATION_INTRO = Object.freeze([
  { text: 'We have brought you here.', response: '...' },
  { text: 'We know where you are heading and where you have been.', response: '...' },
  { text: 'We have been watching you.', response: '...' },
  { text: 'This is a test to see if you are a good "fit" for our system.', response: '...' },
  { text: "So I'll ask you this one time ...", response: '...' },
]);

export const INTERROGATION_QUESTION = Object.freeze({
  text: 'Butter side up or butter side down?',
  choices: Object.freeze([
    Object.freeze({ value: 'up', label: 'Up!' }),
    Object.freeze({ value: 'down', label: 'Down?' }),
  ]),
});

export const INTERROGATION_OUTRO = Object.freeze([
  { text: 'Hmm. I see.', response: 'Was that right?' },
]);

/** Full flattened beat list (kept exported as VEIL_TALK for tests & callers). */
export const VEIL_TALK = Object.freeze([
  ...INTERROGATION_INTRO,
  { text: INTERROGATION_QUESTION.text, response: 'Up!' },
  ...INTERROGATION_OUTRO,
]);

export const W = 6000;
export const H = 1000;
/** Where feet stand in the hall (frame 3), the subway car (frame 7) and the waiting area (frame 10). */
export const FLOOR = 860;
export const SUBWAY_FLOOR = 922;
export const WAITING_FLOOR = 880;
export const SPAWN = Object.freeze({ x: 110, y: FLOOR });

export const ZONES = Object.freeze({
  hall: Object.freeze({ x1: 0, x2: 2212, lightsX: 300 }),
  cliff: Object.freeze({ x1: 0, x2: 2866 }),
  subway: Object.freeze({ x1: 2868, x2: 4068 }),
  waiting: Object.freeze({ x1: 4460, x2: W, bureaucratX: 5410, blackoutX: 5640 }),
});

/** The two red buttons: over the table (and on the hill's sign), and on the wall of the subway car. */
export const BUTTONS = Object.freeze({
  hall: Object.freeze({ x: 1804, y: 690 }),
  subway: Object.freeze({ x: 3652, y: 812 }),
});
/** The table top, and the hill's shoulder in the same place: frame 5's visitor stands on it to reach the button. */
export const LEDGE = Object.freeze({ x1: 1680, x2: 1930, y: 775 });
/** How far you get before a button is pressed: the hall's end wall, then the end of the car. */
export const STOPS = Object.freeze({ hall: 2170, subway: 4030 });

export const VEIL_X = ZONES.waiting.bureaucratX;
export const PEEK_RANGE = 320;

/** The one TV (frame 1), at the size and place the pictures have it. */
export const MONITORS = Object.freeze([{ x: 663, y: 702, s: 0.49 }]);
export const TV = Object.freeze({ sprite: 'bureaucratic_hall_tv_1_animated', w: 358, h: 300, top: 24 });

/** G352: Arthur DentUre's snap caption (Flickr 8270858639, 2012-12-13; Austin 2026-10-28: one-off approval), until the hall's lights come up. */
export const CAPTION = Object.freeze({ text: "Ever feel like you're being watched?", x: 420, y: 640 });
export const WATCH_RANGE = 760;

/** The hall's layer filters, solved from the picture against the art (median error 0.2 of 255). */
export const HALL_FILTERS = Object.freeze({ brightness: -117, contrast: -44, saturation: -26 });
/** The subway car is the art under black at 60%. */
export const SUBWAY_TINT = 0x656565;

export function napPlatforms(kit) {
  const line = [[0, FLOOR], [2212, FLOOR], [2640, 903], [ZONES.subway.x1, SUBWAY_FLOOR], [ZONES.subway.x2, SUBWAY_FLOOR], [ZONES.waiting.x1, WAITING_FLOOR], [W, WAITING_FLOOR]];
  return [
    ...line.slice(1).map(([x, y], i) => kit.plat(line[i][0], line[i][1], x, y, 'invisible', { id: `bw_floor_${i}` })),
    kit.plat(LEDGE.x1, LEDGE.y, LEDGE.x2, LEDGE.y, 'invisible', { id: 'bw_ledge' }),
  ];
}

/** The floor under x. */
export function floorAt(x) {
  if (x <= 2212) return FLOOR;
  if (x <= 2640) return FLOOR + ((x - 2212) / 428) * 43;
  if (x <= ZONES.subway.x1) return 903 + ((x - 2640) / (ZONES.subway.x1 - 2640)) * (SUBWAY_FLOOR - 903);
  if (x <= ZONES.subway.x2) return SUBWAY_FLOOR;
  if (x <= ZONES.waiting.x1) return SUBWAY_FLOOR + ((x - ZONES.subway.x2) / (ZONES.waiting.x1 - ZONES.subway.x2)) * (WAITING_FLOOR - SUBWAY_FLOOR);
  return WAITING_FLOOR;
}

export function facing(monitor, px, current = 1) {
  const dx = px - monitor.x;
  if (Math.abs(dx) < 12) return current;
  return dx > 0 ? 1 : -1;
}

export function watching(monitor, px, dir = facing(monitor, px)) {
  const dx = px - monitor.x;
  return Math.abs(dx) <= WATCH_RANGE && (dx > 0 ? dir > 0 : dir < 0);
}

/** Talking to the Bureaucrat needs the avatar in the Waiting Area near him. */
export function canPeek(px, py) {
  return Math.abs(px - VEIL_X) <= PEEK_RANGE && Math.abs(py - WAITING_FLOOR) <= 60;
}

/* ------------------------------------------------------------------ */
/* Drawing                                                              */
/* ------------------------------------------------------------------ */

export const POST = Object.freeze({ dx: -166, dy: -298, clip: [84, 0, 40, 56], tint: 0x5a5a5a });

function drawPost(ctx, s) {
  const { PIXI, kit } = ctx;
  const c = new PIXI.Container();
  const art = kit.deco(PIXI, 'bureaucratic_hall_tv_1', POST.dx, POST.dy, { ax: 0, ay: 0, scale: 1, tint: POST.tint });
  const [x, y, w, h] = POST.clip;
  const clip = new PIXI.Graphics().rect(POST.dx + x, POST.dy + y, w, h).fill(0xffffff);
  art.mask = clip;
  c.addChild(art, clip);
  c.scale.set(s);
  return c;
}

/** One measured row of being-watched-art.js: about its foot, as the pictures have it. */
function piece(ctx, [name, x, foot, w, h, turn = 0, flip = 0], opts = {}) {
  const { PIXI, kit } = ctx;
  const [w0, h0] = PIECE_SIZE[name];
  return kit.deco(PIXI, name, x, foot, { scale: w / (w0 * 2), sy: h / (h0 * 2), flip: Boolean(flip), rotation: turn ? (turn * Math.PI) / 180 : 0, ...opts });
}

/** A black shade between two x, solid at `from` and clear at `to`. */
function fade(PIXI, from, to, y1 = 0, y2 = H) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 1;
  const g = canvas.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, from < to ? 'rgba(0,0,0,1)' : 'rgba(0,0,0,0)');
  grad.addColorStop(1, from < to ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,1)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 1);
  const s = new PIXI.Sprite(PIXI.Texture.from(canvas));
  s.x = Math.min(from, to);
  s.y = y1;
  s.width = Math.abs(to - from);
  s.height = y2 - y1;
  return s;
}

const black = (PIXI, x1, x2) => new PIXI.Graphics().rect(x1, -400, x2 - x1, H + 800).fill(0x000000);

/** The red button item (glitch-items misc/wall_switch/wall_button). */
function drawRedButton(ctx, at) {
  return ctx.kit.icon(ctx.PIXI, 'wall_button', at.x, at.y, { ay: 0.5 });
}

/** The Bureaucratic Hall by night, its left edge at `left`. */
function drawHall(ctx, left, top, sign = false) {
  const { PIXI } = ctx;
  const c = new PIXI.Container();
  c.addChild(piece(ctx, ['bureaucratic_hall_bg', left + 1106, top + 700, 2212.5, 700, 0, 1]));
  if (sign) c.addChild(piece(ctx, ['sign_waiting_area', 5786.6, 711, 87, 43]));
  const dim = colourFilter(PIXI, HALL_FILTERS);
  if (dim) c.filters = [dim];
  return c;
}

/** The cliff, the city and the cloud sea (frames 4 to 8). */
function drawSkyCliff(ctx) {
  const { PIXI, kit } = ctx;
  const c = new PIXI.Container();
  const x2 = ZONES.cliff.x2;
  const sky = kit.gradient(PIXI, [[0, '#fff894'], [1, '#ffc7b4']], x2, H);
  c.addChild(sky);
  for (const row of CLIFF_PIECES) {
    // The dark inside the cave mouth: the same rock in shade, behind the arch.
    if (row[0] === 'cliff_cover_door_offside_g1') {
      c.addChild(new PIXI.Graphics().rect(2540, 640, 140, 262).fill(0x0d0a08));
      c.addChild(piece(ctx, ['cliff_cover_2', 2720, 900, 260, 420, 38, 0], { tint: 0x332c26 }));
    }
    c.addChild(piece(ctx, row));
  }
  c.addChild(fade(PIXI, x2, x2 - 130, 275, H + 400));
  c.addChild(new PIXI.Graphics().rect(x2, -400, 1200, H + 800).fill(0x000000));
  c.alpha = 0;
  return c;
}

/** The subway car (frames 6 to 8): its windows and bulb always, the rest while you are in it. */
function drawSubwayCar(ctx) {
  const { PIXI, kit } = ctx;
  const { x1, x2 } = ZONES.subway;
  const top = 296;
  const sub = 'assets/sprites/subway/';
  const c = new PIXI.Container();
  const lit = new PIXI.Container();
  const car = kit.deco(PIXI, 'subway_interior_1@1.5x', x1, top, { dir: sub, ax: 0, ay: 0, tint: SUBWAY_TINT });
  lit.addChild(car);
  lit.alpha = 0;
  c.addChild(lit);
  const windows = new PIXI.Container();
  for (const x of [72, 567, 1062]) windows.addChild(kit.deco(PIXI, 'subway_window_static@2x', x1 - 18 + x, 680, { dir: sub, ay: 0.5, scale: 0.967, tint: 0x707070 }));
  c.addChild(windows);
  const glow = kit.deco(PIXI, 'light_spot', x1 - 18 + 697, 712, { ay: 0.5, scale: 520 / 848, alpha: 0.6, tint: 0xfff6e0 });
  lit.addChild(glow);
  // The button puts the whole car out. Frame 8 still shows its left end only because the picture was stitched together as
  // the visitor walked on: nobody saw a car half lit (Austin's playtest, 2026-12-29).
  const out = black(PIXI, x1 - 2, x2 + 2);
  out.alpha = 0;
  const bulb = kit.deco(PIXI, 'hanging_lightbulb', x1 - 18 + 700, 560, { scale: 0.5 });
  c.addChild(bulb, out);
  c.addChild(fade(PIXI, x1, x1 + 130), fade(PIXI, x2, x2 - 150));
  const mask = new PIXI.Graphics().rect(x1, 0, x2 - x1, H).fill(0xffffff);
  c.addChild(mask);
  c.mask = mask;
  return { c, lit, out };
}

/** The waiting area, coming up out of the dark on its left (frame 1). */
function drawWaitingArea(ctx) {
  const { PIXI } = ctx;
  const c = new PIXI.Container();
  c.addChild(drawHall(ctx, 4415, 313, true));
  c.addChild(black(PIXI, 4060, ZONES.waiting.x1), fade(PIXI, ZONES.waiting.x1, 5240));
  return c;
}

function drawDark(ctx) {
  const { PIXI, kit } = ctx;
  const root = kit.sceneRoot(PIXI, W, H);
  const sky = root.layer(0, 0);
  sky.addChild(kit.gradient(PIXI, [[0, '#000000'], [1, '#000000']], 960, 640));
  const world = root.layer(1, 3);

  const waitingArea = drawWaitingArea(ctx);
  const subway = drawSubwayCar(ctx);
  const hall = drawHall(ctx, -2, 299);
  hall.alpha = 0;
  const skyCliff = drawSkyCliff(ctx);
  world.addChild(waitingArea, hall, skyCliff, subway.c);

  // The screen's light on the hall floor (frame 3).
  hall.addChild(kit.deco(PIXI, 'groddle_light_pool', 570, 868, { scale: 170 / 638, tint: 0xffffff }));
  const hallBtn = drawRedButton(ctx, BUTTONS.hall);
  const subwayBtn = drawRedButton(ctx, BUTTONS.subway);
  world.addChild(hallBtn, subwayBtn);

  const caption = world.addChild(kit.label(PIXI, CAPTION.text, CAPTION.x, CAPTION.y, { size: 17, fill: 0xffffff, weight: '800' }));

  const sets = MONITORS.map((m, i) => {
    const c = new PIXI.Container();
    c.x = m.x;
    c.y = m.y;
    const post = drawPost(ctx, m.s);
    const tv = sceneAnim(PIXI, TV.sprite, 0, 0, { scale: m.s, clock: performance.now() - i * 190, resolution: ctx.engine?.resolution });
    c.addChild(post, tv);
    world.addChild(c);
    return { ...m, c, tv, post, dir: 1, turn: 1, phase: kit.hash01(`tv${i}`) * 6 };
  });

  const blackout = black(PIXI, -800, W + 800);
  blackout.alpha = 0;
  world.addChild(blackout);

  return { root, sets, hall, skyCliff, subway, waitingArea, hallBtn, subwayBtn, caption, blackout };
}

/** Dim pool of light round the avatar (fades gently when in the bright sky-cliff). */
function drawPool(ctx) {
  const { PIXI, kit } = ctx;
  const c = new PIXI.Container();
  c.addChild(kit.deco(PIXI, 'light_spot', 0, -50, { ay: 0.5, scale: 300 / 848, alpha: 0.16, tint: 0xffffff }));
  c.addChild(kit.deco(PIXI, 'groddle_light_pool', 16, 10, { scale: 220 / 638, alpha: 0.5, tint: 0xffffff }));
  return c;
}

/* ------------------------------------------------------------------ */
/* Behaviour                                                            */
/* ------------------------------------------------------------------ */

function pressHall(ctx) {
  if (ctx.data.cliff) return false;
  ctx.data.cliff = true;
  ctx.sound('CRAFTYBOT_PEEK', { volume: 0.45 });
  return true;
}

function pressSubway(ctx) {
  if (ctx.data.subwayOut) return false;
  ctx.data.subwayOut = true;
  ctx.sound('CRAFTYBOT_PEEK', { volume: 0.45 });
  return true;
}

async function interrogate(ctx) {
  if (ctx.data.peeking || ctx.data.peeked) return;
  ctx.data.peeking = true;
  ctx.data.lightsOut = true;
  ctx.sound('CRAFTYBOT_PEEK', { volume: 0.5 });
  await ctx.wait(700);
  const spr = ctx.data.watcher;
  if (spr && !spr.destroyed) {
    spr.visible = true;
    if (ctx.data.bTalk?.frames?.length) {
      spr.textures = ctx.data.bTalk.frames;
      spr.animationSpeed = 0.24;
      spr.play();
    }
  }
  // Talk bubbles over his head, as frames 9 to 16 show them.
  const bubble = { title: BUREAUCRAT, size: 'bubble' };
  await ctx.converse({ ...bubble, beats: INTERROGATION_INTRO });
  const answer = await ctx.converse({ ...bubble, beats: [{ text: INTERROGATION_QUESTION.text, response: '' }], choices: INTERROGATION_QUESTION.choices });
  ctx.data.butterAnswer = answer || 'up';
  await ctx.converse({ ...bubble, beats: INTERROGATION_OUTRO });
  ctx.data.peeked = true;
  ctx.progress(FLAGS.peek);
  ctx.solve();
  ctx.activity('You wake up.');
  await ctx.wait(700);
  ctx.leave({ transition: ctx.fx() });
}

export const BUREAUCRAT = 'Bureaucrat';

export const room = {
  id: 'being_watched',
  title: 'Being Watched',
  kicker: 'Take a nap',
  icon: 'assets/sprites/quest-rooms/being_watched/cup_of_water.webp',
  theme: 'dark',
  hubName: 'Quest',
  durationMs: 0,
  exitPromptMs: EXIT_PROMPT_MS,
  leaveText: 'Wake up now? You have not ridden it out yet.',
  travelText: 'You are fast asleep.',
  doneLabel: 'Wake up',

  build(ctx) {
    const scene = drawDark(ctx);
    ctx.data.sets = scene.sets;
    ctx.data.scene = scene;
    return {
      label: 'Being Watched',
      width: W,
      height: H,
      background: scene.root,
      platforms: napPlatforms(ctx.kit),
      spawn: { ...SPAWN },
    };
  },

  enter(ctx) {
    const { PIXI, kit } = ctx;
    const pool = drawPool(ctx);
    if (ctx.player) pool.position.set(ctx.player.x, ctx.player.y);
    ctx.add(pool, 11);
    ctx.data.pool = pool;

    const button = (at) => {
      const hit = new PIXI.Graphics().circle(0, 0, 30).fill({ color: 0xffffff, alpha: 0.001 });
      hit.position.set(at.x, at.y);
      ctx.add(hit, 12);
      return ctx.register({ classId: 'wall_button', label: 'Red Button', subtitle: 'Press it', sprite: hit });
    };
    ctx.data.hallBtn = button(BUTTONS.hall);
    ctx.data.subwayBtn = button(BUTTONS.subway);

    // The Bureaucrat: nobody is there until the lights go out.
    ctx.data.bIdle = kit.sheetFrames(PIXI, B_IDLE, 10, 6, 57);
    ctx.data.bTalk = kit.sheetFrames(PIXI, B_TALK, 9, 3, 26);
    const watcher = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
    standOnFeet(watcher);
    watcher.scale.set(0.9, 0.9);
    watcher.x = VEIL_X;
    watcher.y = 867;
    watcher.visible = false;
    ctx.add(watcher, 14);
    ctx.data.watcher = watcher;
    ctx.data.veilTarget = ctx.register({ classId: 'quest_veil', label: BUREAUCRAT, subtitle: 'Waiting for you', sprite: watcher });
  },

  clear() {},

  verbs(ctx, target) {
    const pressed = target === ctx.data.hallBtn ? ctx.data.cliff : target === ctx.data.subwayBtn ? ctx.data.subwayOut : null;
    if (target && (target === ctx.data.hallBtn || target === ctx.data.subwayBtn)) {
      return [{ id: 'press', label: 'Press', enabled: !pressed, reason: pressed ? 'Nothing more happens' : '', tooltip: 'Press the red button', durationMs: 0 }];
    }
    if (target !== ctx.data.veilTarget) return [];
    const p = ctx.player;
    const near = p && canPeek(p.x, p.y);
    return [{
      id: 'peek',
      label: 'Talk to',
      enabled: Boolean(near) && !ctx.data.peeking,
      reason: near ? '' : 'Walk up to the Bureaucrat first',
      tooltip: 'Speak with the Bureaucrat',
      durationMs: 0,
    }];
  },

  runVerb(ctx, target, verbId) {
    if (target && target === ctx.data.hallBtn && verbId === 'press') return pressHall(ctx) || true;
    if (target && target === ctx.data.subwayBtn && verbId === 'press') return pressSubway(ctx) || true;
    if (target !== ctx.data.veilTarget || verbId !== 'peek') return false;
    interrogate(ctx);
    return true;
  },

  physics() {
    return { speed: 1.0, gravity: 0.9 };
  },

  tick(ctx, _dtMs, now) {
    const p = ctx.player;
    if (!p) return;
    const t = now / 1000;
    const scene = ctx.data.scene;

    // 1. Turning CRT monitors.
    let on = 0;
    for (const set of ctx.data.sets || []) {
      set.dir = facing(set, p.x, set.dir);
      set.turn += (set.dir - set.turn) * 0.06;
      set.tv.scale.x = set.s * set.turn;
      set.post.scale.x = set.s * set.turn;
      set.c.rotation = Math.sin(t * 0.8 + set.phase) * 0.012;
      if (watching(set, p.x, set.dir) && Math.abs(set.turn - set.dir) < 0.4) on += 1;
    }
    ctx.data.watching = on;

    const d = ctx.data;
    // The hall's end wall and the end of the car hold you until their button is pressed.
    const stop = !d.cliff ? STOPS.hall : !d.subwayOut ? STOPS.subway : 0;
    if (stop && p.x > stop) {
      p.x = stop;
      if (p.vx > 0) p.vx = 0;
    }
    if (p.x >= ZONES.hall.lightsX) d.hallLit = true;
    if (p.x >= ZONES.subway.x1) d.inCar = true;
    // Each place is lit while you are in it, all of it, whichever way you walked in (the cave behind the car is gone in frame 6).
    const here = p.x < ZONES.subway.x1 ? 'cliff' : p.x <= ZONES.subway.x2 ? 'subway' : 'waiting';
    if (!d.peeking && !d.peeked && p.x >= ZONES.waiting.blackoutX) interrogate(ctx);

    if (scene) {
      const ease = (o, to, k = 0.08) => {
        o.alpha += (to - o.alpha) * k;
        if (Math.abs(to - o.alpha) < 0.01) o.alpha = to;
        o.visible = o.alpha > 0;
      };
      ease(scene.hall, d.hallLit && !d.cliff ? 1 : 0, 0.05);
      ease(scene.skyCliff, d.cliff && here === 'cliff' ? 1 : 0);
      ease(scene.caption, d.hallLit ? 0 : 1);
      ease(scene.subway.lit, here === 'subway' ? 1 : 0, 0.05);
      ease(scene.subway.out, d.subwayOut ? 1 : 0, 0.12);
      ease(scene.subwayBtn, d.subwayOut ? 0 : here === 'subway' ? 1 : 0.35, 0.12);
      ease(scene.blackout, d.lightsOut ? 1 : 0, 0.12);
    }

    if (d.pool) {
      d.pool.position.set(p.x, p.y);
      const bright = d.cliff && p.x < ZONES.cliff.x2 - 200;
      d.pool.alpha += ((bright ? 0 : 1) - d.pool.alpha) * 0.08;
    }
    ctx.engine.nudgeCamera(Math.sin(t * 0.9) * 2.5, Math.cos(t * 0.7) * 1.8);
  },

  objective(ctx) {
    const p = ctx.player;
    const d = ctx.data;
    let text = "You drank water from a questionable source and you don't look well. You need to ride it out.";
    if (d.peeked) text = 'Waking up…';
    else if (d.peeking) text = 'Answer the Bureaucrat.';
    else if (d.subwayOut) text = 'Keep going.';
    else if (d.inCar) text = 'Another red button.';
    else if (d.cliff) text = 'Try the cave.';
    else if (p && p.x > 1100) text = 'What does the red button do?';
    return { text, stats: [['screens on you', d.watching ?? 0]] };
  },

  onLeave() {
    return {};
  },

  publish(ctx) {
    const d = ctx.data;
    ctx.setData('bwPeeked', d.peeked ? '1' : '0');
    ctx.setData('bwWatching', String(d.watching ?? ''));
    ctx.setData('bwZone', d.lightsOut ? 'dark' : d.subwayOut ? 'waiting' : d.inCar ? 'subway' : d.cliff ? 'cliff' : d.hallLit ? 'hall' : 'dark');
  },

  autoplaySteps(ctx, mode) {
    if (mode === 'leave') return ['left'];
    if (mode === 'veil') return ['waiting'];
    if (mode === 'talk') return ['waiting', 'talk'];
    return ['waiting', 'talk', 'peeked', 'exit'];
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    for (let i = 0; i < 40 && !ctx.data.veilTarget; i++) await ctx.wait(150);
    if (mode === 'leave') {
      ctx.leave({ transition: false });
      return ctx.step('left', runOutcome(run) === 'abandoned') ? 'left' : 'stuck';
    }
    pressHall(ctx);
    pressSubway(ctx);
    ctx.data.hallLit = true;
    ctx.data.inCar = true;
    ctx.place(VEIL_X + 200, WAITING_FLOOR);
    await ctx.wait(600);
    ctx.step('waiting', ctx.near(VEIL_X + 200, WAITING_FLOOR, 60));
    if (mode === 'veil') return 'veil';
    interrogate(ctx);
    for (let i = 0; i < 40 && !ctx.dialogOpen(); i++) await ctx.wait(150);
    ctx.step('talk', ctx.dialogOpen());
    if (mode === 'talk') return 'talk';
    for (let i = 0; i < 80 && ctx.dialogOpen(); i++) {
      ctx.advanceDialog();
      await ctx.wait(300);
    }
    for (let i = 0; i < 40 && runOutcome(run) !== 'complete'; i++) {
      ctx.advanceAward();
      await ctx.wait(300);
    }
    ctx.step('peeked', ctx.data.peeked === true);
    return ctx.step('exit', runOutcome(run) === 'complete') ? 'complete' : 'stuck';
  },
};
