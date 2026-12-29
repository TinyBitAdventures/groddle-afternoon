/**
 * Being Watched (quests/stale_but_necessary.js, template LIFHAO6QB4A34MO).
 *
 * Rebuilt authentically (W263, overturning F768) from the full 6000x1000 panorama
 * (Being Watched_Full.png) and 18 sequential frames (Being Watched_cleops.png ..
 * Being Watched19_cleops.png, reference only; all rendered art is CC0 Tiny Speck
 * decos + clean vector geometry):
 *
 *  - Zone 1 (left, x 0..2100): opens in pitch black with the tilted glowing CRT
 *    TV (bureaucratic_hall_tv_1_animated) watching you and the red wall button
 *    ahead. Walking under the TV briefly reveals the dim Bureaucratic Hall, then
 *    pressing the button (or walking past it) transforms the entire left panel
 *    into the bright surreal sky-cliff (sunset sky, cloud sea, distant skyline,
 *    rock cliff with the TV embedded in its face, hilltop button sign, and cave
 *    archway into the dark).
 *  - Zone 2 (middle, x 2200..3850): dark Subway Car interior with three glowing-
 *    rimmed dark windows above three brown subway benches, lit by a single bare
 *    hanging lightbulb (hanging_lightbulb) and a second red wall button.
 *  - Zone 3 (right, x 4100..5400): darkened mirrored Bureaucratic Hall "WAITING
 *    AREA" (bureaucratic_hall_bg, bureaucratic_hall_waitingroom_1 chairs,
 *    bureaucratic_hall_sign_wait_1 sign, overhanging dark counter). Stepping up
 *    to the Bureaucrat drops the lights to pitch black and runs the verbatim
 *    Tiny Speck interrogation ("We have brought you here." ... "Butter side up
 *    or butter side down?" -> Up! / Down? -> "Hmm. I see." / "Was that right?"),
 *    setting `convo_end` and waking you up to the familiar's completion line.
 */

import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { onLoaded, textureFromUrl } from '../textures.js?v=fd83a729';
import { sceneAnim } from '../deco-anim.js?v=add08906';
import { standOnFeet } from '../sprite-feet.js?v=c6e48011';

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
 * (W263, overturning F768).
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

export const W = 5400;
export const FLOOR = 640;
const H = FLOOR + 140;
export const SPAWN = Object.freeze({ x: 160, y: FLOOR });

/** The 3 zones of Being Watched (Being Watched_Full.png, 6000x1000 scaled to W=5400). */
export const ZONES = Object.freeze({
  cliff: Object.freeze({ x1: 0, x2: 2100, buttonX: 1520, triggerX: 1080 }),
  subway: Object.freeze({ x1: 2220, x2: 3820, bulbX: 3040, buttonX: 3140 }),
  waiting: Object.freeze({ x1: 4080, x2: W, bureaucratX: 4920 }),
});

/** Waiting Area floor reach around the Bureaucrat (kept named DAIS/VEIL_X for compat). */
export const DAIS = Object.freeze({ x1: 4160, x2: W - 40, y: FLOOR });
export const VEIL_X = ZONES.waiting.bureaucratX;
export const PEEK_RANGE = 320;

/**
 * Ceiling TV(s) (bureaucratic_hall_tv_1_animated, 358 x 300 with its glow).
 * Primary tilted TV hangs at x 820 in Zone 1 (embedded in the sky-cliff once transformed);
 * two subtle dark-corridor watcher monitors flank the transitions.
 */
export const MONITORS = Object.freeze([
  { x: 820, y: FLOOR - 180, s: 0.46 },
  { x: 2320, y: FLOOR - 210, s: 0.36 },
  { x: 4040, y: FLOOR - 205, s: 0.38 },
]);
export const TV = Object.freeze({ sprite: 'bureaucratic_hall_tv_1_animated', w: 358, h: 300, top: 24 });

/**
 * G352: Arthur DentUre's snap caption (Flickr 8270858639, 2012-12-13), shown in Zone 1
 * before the sky-cliff reveal.
 */
export const CAPTION = Object.freeze({ text: "Ever feel like you're being watched?", x: 600, y: FLOOR - 205 });
export const WATCH_RANGE = 760;

export function napPlatforms(kit) {
  return [
    kit.plat(0, FLOOR, W, FLOOR, 'invisible', { id: 'bw_floor' }),
  ];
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
  return Math.abs(px - VEIL_X) <= PEEK_RANGE && Math.abs(py - FLOOR) <= 60;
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

/** Small glowing red wall button (Being Watched_Full.png & cleops frames). */
function drawRedButton(PIXI, x, y) {
  const c = new PIXI.Container();
  c.position.set(x, y);
  const g = new PIXI.Graphics();
  g.circle(0, 0, 15).fill(0x2c2b2f).stroke({ width: 2, color: 0x6c6b74 });
  g.circle(0, 0, 10).fill(0xc42828);
  g.circle(-2, -3, 3.5).fill({ color: 0xff8a8a, alpha: 0.7 });
  c.addChild(g);
  return c;
}

/** Zone 1 dimmed Bureaucratic Hall glimpse (Being Watched2..3_cleops.png). */
function drawLeftHallGlimpse(ctx) {
  const { PIXI, kit } = ctx;
  const c = new PIXI.Container();
  const hall = kit.deco(PIXI, 'bureaucratic_hall_bg', 1000, FLOOR + 18, { scale: 0.44, tint: 0x5c5446 });
  c.addChild(hall);
  const desk = new PIXI.Graphics();
  desk.rect(1445, FLOOR - 52, 160, 10).fill(0x2a241d);
  desk.rect(1455, FLOOR - 42, 10, 42).rect(1585, FLOOR - 42, 10, 42).fill(0x1c1813);
  c.addChild(desk);
  const mask = new PIXI.Graphics().rect(0, 0, ZONES.cliff.x2, H).fill(0xffffff);
  c.addChild(mask);
  c.mask = mask;
  c.alpha = 0;
  return c;
}

/** Zone 1 bright surreal sky-cliff transformation (Being Watched4..6_cleops.png). */
function drawSkyCliff(ctx) {
  const { PIXI, kit } = ctx;
  const c = new PIXI.Container();
  const w = ZONES.cliff.x2;
  // Warm yellow-to-peach sky gradient.
  const sky = kit.gradient(PIXI, [[0, '#fff296'], [0.55, '#ffe0a0'], [1, '#ffc6a8']], w, H);
  c.addChild(sky);
  // Distant beige skyline blocks along the horizon.
  const horizon = new PIXI.Graphics();
  const blocks = [
    [980, 90, 68], [1065, 70, 92], [1130, 82, 56], [1205, 64, 110], [1265, 95, 76],
    [1355, 58, 86], [1410, 88, 62], [1495, 72, 98], [1565, 90, 70], [1650, 75, 104], [1720, 92, 66],
  ];
  for (const [bx, bw, bh] of blocks) {
    horizon.rect(bx, FLOOR - 40 - bh, bw, bh).fill({ color: 0xe6d3a7, alpha: 0.85 });
  }
  c.addChild(horizon);
  // Fluffy white cloud sea across the lower horizon (CC0 decos).
  for (const [cx, cy, s] of [[650, FLOOR + 120, 0.72], [1240, FLOOR + 110, 0.78], [1780, FLOOR + 120, 0.72]]) {
    c.addChild(kit.deco(PIXI, 'clouds_bg_middleplus_01a_newxp', cx, cy, { scale: s, tint: 0xffffff, alpha: 0.96 }));
  }
  for (const [cx, cy, s] of [[1160, FLOOR - 180, 0.34], [1610, FLOOR - 235, 0.28], [1860, FLOOR - 170, 0.32]]) {
    c.addChild(kit.deco(PIXI, 'cloud_fluffy_2', cx, cy, { scale: s, tint: 0xffffff, alpha: 0.82 }));
  }
  // Giant textured brown rock monolith on the left (holding the CRT TV).
  const rocks = new PIXI.Graphics();
  rocks
    .moveTo(500, H)
    .lineTo(410, 80)
    .lineTo(540, 22)
    .lineTo(740, 48)
    .lineTo(960, 125)
    .lineTo(1060, 430)
    .lineTo(1010, H)
    .closePath()
    .fill(0x7c6148)
    .stroke({ width: 4, color: 0x543f2d });
  // Subtle rocky facets.
  for (const [rx, ry, rw, rh] of [[520, 130, 130, 70], [670, 210, 160, 85], [570, 350, 180, 95], [760, 420, 150, 80], [580, 510, 210, 90]]) {
    rocks.roundRect(rx, ry, rw, rh, 22).fill({ color: 0x674e38, alpha: 0.45 });
  }
  // Central sandy hillock with wooden post sign.
  rocks
    .moveTo(1320, FLOOR + 12)
    .quadraticCurveTo(1520, FLOOR - 135, 1720, FLOOR + 12)
    .closePath()
    .fill(0x6e553e)
    .stroke({ width: 3, color: 0x4d3a29 });
  rocks.rect(1494, FLOOR - 165, 8, 55).rect(1540, FLOOR - 165, 8, 55).fill(0x5b422a);
  rocks.roundRect(1476, FLOOR - 210, 90, 54, 4).fill(0xbe9b63).stroke({ width: 2, color: 0x6e5330 });
  // Wooden crates tucked along the cloud floor.
  for (const [cx, cy, rot] of [[1045, FLOOR - 12, -0.06], [1395, FLOOR + 18, 0.04], [1695, FLOOR + 24, -0.14]]) {
    rocks.rect(cx - 28, cy - 22, 56, 44).fill(0x8a643c).stroke({ width: 2, color: 0x4f361d });
  }
  // Right rock cliff with tall dark cave archway leading into Zone 2.
  rocks
    .moveTo(1790, H)
    .lineTo(1865, 290)
    .lineTo(1995, 250)
    .lineTo(w + 20, 255)
    .lineTo(w + 20, H)
    .closePath()
    .fill(0x745a43)
    .stroke({ width: 4, color: 0x4f3b2a });
  rocks
    .moveTo(1920, FLOOR + 8)
    .lineTo(1920, FLOOR - 140)
    .quadraticCurveTo(1965, FLOOR - 205, 2010, FLOOR - 140)
    .lineTo(2010, FLOOR + 8)
    .closePath()
    .fill(0x090809);
  c.addChild(rocks);
  // Soft fade into black right at the Zone 1/Zone 2 border.
  const edge = new PIXI.Graphics().rect(w - 14, 0, 20, H).fill({ color: 0x020203, alpha: 0.9 });
  c.addChild(edge);
  const mask = new PIXI.Graphics().rect(0, 0, w, H).fill(0xffffff);
  c.addChild(mask);
  c.mask = mask;
  c.alpha = 0;
  return c;
}

/** Zone 2 dark Subway Car interior (Being Watched_Full.png + Being Watched6..8_cleops.png). */
function drawSubwayCar(ctx) {
  const { PIXI, kit } = ctx;
  const c = new PIXI.Container();
  const { x1, x2, bulbX } = ZONES.subway;
  const carW = x2 - x1;
  const topY = FLOOR - 430;

  // Interior walls, ceiling band, and floor strip (initially dimmed; lights up when player enters).
  const lit = new PIXI.Container();
  const walls = new PIXI.Graphics();
  walls.rect(x1, topY, carW, FLOOR - topY + 24).fill(0x1f201d);
  walls.rect(x1, topY, carW, 64).fill(0x2d2e29);
  walls.rect(x1, FLOOR - 18, carW, 38).fill(0x151513);
  walls.rect(x1, FLOOR + 14, carW, 10).fill(0x0b0b0a);
  lit.addChild(walls);

  // Three brown cushioned Subway benches beneath the three windows.
  const winXs = [x1 + 250, x1 + 800, x1 + 1350];
  const benches = new PIXI.Graphics();
  for (const wx of winXs) {
    benches.roundRect(wx - 155, FLOOR - 104, 310, 56, 8).fill(0x4c3021).stroke({ width: 2, color: 0x2a1a12 });
    benches.roundRect(wx - 160, FLOOR - 52, 320, 24, 6).fill(0x5e3c29).stroke({ width: 2, color: 0x2c1b12 });
    benches.rect(wx - 148, FLOOR - 28, 296, 22).fill(0x2d2d2c);
  }
  lit.addChild(benches);

  // Warm hanging lightbulb glow cone.
  const cone = new PIXI.Graphics();
  cone
    .moveTo(bulbX - 18, FLOOR - 280)
    .lineTo(bulbX + 18, FLOOR - 280)
    .lineTo(bulbX + 215, FLOOR + 10)
    .lineTo(bulbX - 215, FLOOR + 10)
    .closePath()
    .fill({ color: 0xfff0c4, alpha: 0.16 });
  lit.addChild(cone);
  lit.addChild(kit.deco(PIXI, 'light_spot', bulbX, FLOOR - 140, { ay: 0.5, scale: 0.48, alpha: 0.28, tint: 0xffe9b0 }));
  // Soft black vignette edges on left and right of the car.
  const vig = new PIXI.Graphics();
  for (let i = 0; i < 6; i += 1) {
    const a = (6 - i) * 0.14;
    vig.rect(x1 + i * 24, topY, 24, FLOOR - topY + 30).fill({ color: 0x020203, alpha: a });
    vig.rect(x2 - (i + 1) * 24, topY, 24, FLOOR - topY + 30).fill({ color: 0x020203, alpha: a });
  }
  lit.addChild(vig);
  lit.alpha = 0.08;
  c.addChild(lit);

  // Always-visible signature silhouette: the 3 dark-glass subway windows + dangling bare lightbulb!
  const windows = new PIXI.Graphics();
  for (const wx of winXs) {
    windows.roundRect(wx - 150, FLOOR - 252, 300, 132, 16).fill(0x161715).stroke({ width: 8, color: 0x2c2e2b });
    // Subtle curved glass highlight across upper half.
    windows.roundRect(wx - 134, FLOOR - 236, 268, 42, 10).fill({ color: 0x4b4e48, alpha: 0.24 });
    windows.ellipse(wx - 45, FLOOR - 212, 62, 12).fill({ color: 0x73766e, alpha: 0.18 });
  }
  c.addChild(windows);
  const bulb = kit.deco(PIXI, 'hanging_lightbulb', bulbX, FLOOR - 262, { scale: 0.65 });
  c.addChild(bulb);
  const bulbGlow = new PIXI.Graphics();
  bulbGlow.circle(bulbX, FLOOR - 270, 26).fill({ color: 0xfff3c8, alpha: 0.28 });
  c.addChild(bulbGlow);

  return { c, lit, bulbGlow };
}

/** Zone 3 darkened mirrored Bureaucratic Hall "WAITING AREA" (Being Watched_Full.png). */
function drawWaitingArea(ctx) {
  const { PIXI, kit } = ctx;
  const c = new PIXI.Container();
  const { x1, x2 } = ZONES.waiting;
  const roomW = x2 - x1;
  const topY = FLOOR - 440;

  // Authentic mirrored CC0 bureaucratic_hall_bg (the exact waiting room wall, peeling plaster,
  // 7 red waiting chairs, floor, and overhanging counter from bldg_int_bhall.swf!).
  const hall = kit.deco(PIXI, 'bureaucratic_hall_bg', x2 - 900, FLOOR + 34, { scale: 0.46, tint: 0x5f594b });
  hall.scale.x *= -1;
  c.addChild(hall);

  // "WAITING AREA" wall plaque on the right wall above the chairs (Being Watched_Full.png).
  const signG = new PIXI.Graphics();
  signG.roundRect(5070, FLOOR - 172, 108, 42, 4).fill(0x121212).stroke({ width: 2, color: 0x3d3a33 });
  c.addChild(signG);
  c.addChild(kit.label(PIXI, 'WAITING\nAREA', 5124, FLOOR - 151, { size: 12, fill: 0xc9c3b4, weight: '800' }));

  // Soft darkness fade along the left entrance of Zone 3.
  const fade = new PIXI.Graphics();
  for (let i = 0; i < 8; i += 1) {
    fade.rect(x1 + i * 28, topY - 80, 28, FLOOR - topY + 200).fill({ color: 0x020203, alpha: (8 - i) * 0.115 });
  }
  c.addChild(fade);

  const mask = new PIXI.Graphics().rect(x1, topY - 80, roomW, FLOOR - topY + 220).fill(0xffffff);
  c.addChild(mask);
  c.mask = mask;

  return c;
}

function drawDark(ctx) {
  const { PIXI, kit } = ctx;
  const root = kit.sceneRoot(PIXI, W, H);
  const sky = root.layer(0, 0);
  sky.addChild(kit.gradient(PIXI, [[0, '#020203'], [0.7, '#060607'], [1, '#0b0b0d']], 960, 640));
  const world = root.layer(1, 3);

  const floorBg = new PIXI.Graphics();
  floorBg.rect(-600, FLOOR, W + 1200, 340).fill(0x0a0a0c);
  world.addChild(floorBg);

  const leftHall = drawLeftHallGlimpse(ctx);
  world.addChild(leftHall);
  const skyCliff = drawSkyCliff(ctx);
  world.addChild(skyCliff);
  const subway = drawSubwayCar(ctx);
  world.addChild(subway.c);
  const waitingArea = drawWaitingArea(ctx);
  world.addChild(waitingArea);

  // Zone 1 red button (on the desk / hilltop sign) & Zone 2 subway red button.
  const cliffBtn = drawRedButton(PIXI, ZONES.cliff.buttonX, FLOOR - 183);
  const subwayBtn = drawRedButton(PIXI, ZONES.subway.buttonX, FLOOR - 54);
  world.addChild(cliffBtn, subwayBtn);

  // G352: Arthur DentUre's snap caption (fades out once Zone 1 transforms into the sky-cliff).
  const caption = kit.label(PIXI, CAPTION.text, CAPTION.x, CAPTION.y, { size: 17, fill: 0xffffff, weight: '800' });
  world.addChild(caption);

  // Ceiling TVs, each hung from its short dark post.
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

  // Pitch-black blackout curtain over the Waiting Area during the Bureaucrat interrogation.
  const blackout = new PIXI.Graphics();
  blackout.rect(ZONES.waiting.x1 - 200, -200, W - ZONES.waiting.x1 + 800, H + 400).fill(0x000000);
  blackout.alpha = 0;
  world.addChild(blackout);

  return { root, sets, leftHall, skyCliff, subway, waitingArea, cliffBtn, subwayBtn, caption, blackout };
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

function triggerSkyCliff(ctx) {
  if (ctx.data.cliffRevealed) return;
  ctx.data.cliffRevealed = true;
  ctx.data.cliffRevealedAt = Date.now();
  ctx.sound('CRAFTYBOT_PEEK', { volume: 0.45 });
}

async function interrogate(ctx) {
  if (ctx.data.peeking || ctx.data.peeked) return;
  ctx.data.peeking = true;
  ctx.data.lightsOut = true;
  ctx.data.lightsOutAt = Date.now();
  ctx.sound('CRAFTYBOT_PEEK', { volume: 0.5 });
  await ctx.wait(500);
  const spr = ctx.data.watcher;
  if (spr && !spr.destroyed && ctx.data.bTalk?.frames?.length) {
    spr.textures = ctx.data.bTalk.frames;
    spr.animationSpeed = 0.24;
    spr.play();
  }
  await ctx.converse({
    title: 'Bureaucrat',
    kicker: 'Being Watched',
    beats: INTERROGATION_INTRO,
  });
  const answer = await ctx.converse({
    title: 'Bureaucrat',
    kicker: 'Being Watched',
    beats: [{ text: INTERROGATION_QUESTION.text, response: '' }],
    choices: INTERROGATION_QUESTION.choices,
  });
  ctx.data.butterAnswer = answer || 'up';
  await ctx.converse({
    title: 'Bureaucrat',
    kicker: 'Being Watched',
    beats: INTERROGATION_OUTRO,
  });
  ctx.data.peeked = true;
  ctx.progress(FLAGS.peek);
  ctx.solve();
  ctx.activity('You wake up.');
  await ctx.wait(700);
  ctx.leave({ transition: ctx.fx() });
}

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

    // Interactive red wall button in Zone 1 (also auto-triggers if you walk past it).
    const btnHit = new PIXI.Graphics().circle(0, 0, 26).fill({ color: 0xffffff, alpha: 0.001 });
    btnHit.position.set(ZONES.cliff.buttonX, FLOOR - 183);
    ctx.add(btnHit, 12);
    ctx.data.cliffBtnTarget = ctx.register({
      classId: 'wall_button',
      label: 'Red Button',
      subtitle: 'Press it',
      sprite: btnHit,
    });

    // The Bureaucrat waiting in Zone 3 (Waiting Area).
    ctx.data.bIdle = kit.sheetFrames(PIXI, B_IDLE, 10, 6, 57);
    ctx.data.bTalk = kit.sheetFrames(PIXI, B_TALK, 9, 3, 26);
    const watcher = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
    standOnFeet(watcher);
    watcher.scale.set(-0.9, 0.9);
    watcher.x = VEIL_X;
    watcher.y = FLOOR;
    const idle = () => {
      if (watcher.destroyed || !ctx.data.bIdle.frames.length) return;
      watcher.textures = ctx.data.bIdle.frames;
      watcher.animationSpeed = 0.12;
      watcher.play();
    };
    if (ctx.data.bIdle.frames.length) idle();
    else onLoaded(ctx.data.bIdle.base, () => setTimeout(idle, 0));
    ctx.add(watcher, 14);
    ctx.data.watcher = watcher;
    ctx.data.veilTarget = ctx.register({
      classId: 'quest_veil',
      label: 'Bureaucrat',
      subtitle: 'Waiting for you',
      sprite: watcher,
    });
  },

  clear() {},

  verbs(ctx, target) {
    if (target === ctx.data.cliffBtnTarget) {
      return [{
        id: 'press',
        label: 'Press',
        enabled: !ctx.data.cliffRevealed,
        reason: ctx.data.cliffRevealed ? 'Already pressed' : '',
        tooltip: 'Press the red button',
        durationMs: 0,
      }];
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
    if (target === ctx.data.cliffBtnTarget && verbId === 'press') {
      triggerSkyCliff(ctx);
      return true;
    }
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

    // 2. Zone 1 progression: Bureaucratic Hall glimpse -> Sky-Cliff reveal!
    if (scene) {
      if (!ctx.data.cliffRevealed && p.x >= ZONES.cliff.triggerX) triggerSkyCliff(ctx);
      const hallTarget = !ctx.data.cliffRevealed && p.x > 360 && p.x < ZONES.cliff.x2 ? 0.58 : 0;
      scene.leftHall.alpha += (hallTarget - scene.leftHall.alpha) * 0.06;
      const cliffTarget = ctx.data.cliffRevealed ? 1 : 0;
      scene.skyCliff.alpha += (cliffTarget - scene.skyCliff.alpha) * 0.08;
      scene.caption.alpha = Math.max(0, 1 - scene.skyCliff.alpha * 1.4);

      // 3. Zone 2 Subway Car: lights up as you walk inside, dims behind you.
      const inSubway = p.x >= ZONES.subway.x1 - 140 && p.x <= ZONES.subway.x2 + 120;
      const subTarget = inSubway ? 0.96 : 0.08;
      scene.subway.lit.alpha += (subTarget - scene.subway.lit.alpha) * 0.06;
      scene.subway.bulbGlow.alpha = (inSubway ? 0.34 : 0.16) + Math.sin(t * 5.2) * 0.03;

      // 4. Zone 3 Waiting Area -> Lights Out when Bureaucrat begins interrogation!
      if (!ctx.data.peeking && !ctx.data.peeked && p.x >= VEIL_X - 180) {
        interrogate(ctx);
      }
      const blackTarget = ctx.data.lightsOut ? 1 : 0;
      scene.blackout.alpha += (blackTarget - scene.blackout.alpha) * 0.12;
    }

    if (ctx.data.pool) {
      ctx.data.pool.position.set(p.x, p.y);
      const inBrightCliff = ctx.data.cliffRevealed && p.x < ZONES.cliff.x2 - 100;
      ctx.data.pool.alpha += ((inBrightCliff ? 0.05 : 1) - ctx.data.pool.alpha) * 0.08;
    }
    ctx.engine.nudgeCamera(Math.sin(t * 0.9) * 2.5, Math.cos(t * 0.7) * 1.8);
  },

  objective(ctx) {
    const p = ctx.player;
    let text = "You drank water from a questionable source and you don't look well. You need to ride it out.";
    if (ctx.data.peeked) text = 'Waking up…';
    else if (ctx.data.peeking) text = 'Answer the Bureaucrat.';
    else if (p && p.x >= ZONES.waiting.x1) text = 'Approach the Bureaucrat.';
    else if (p && p.x >= ZONES.subway.x1) text = 'Keep moving through the dark.';
    return { text, stats: [['screens on you', ctx.data.watching ?? 0]] };
  },

  onLeave() {
    return {};
  },

  publish(ctx) {
    ctx.setData('bwPeeked', ctx.data.peeked ? '1' : '0');
    ctx.setData('bwWatching', String(ctx.data.watching ?? ''));
    ctx.setData('bwZone', ctx.player ? (ctx.player.x >= ZONES.waiting.x1 ? 'waiting' : ctx.player.x >= ZONES.subway.x1 ? 'subway' : ctx.data.cliffRevealed ? 'cliff' : 'dark') : '');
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
    triggerSkyCliff(ctx);
    ctx.place(VEIL_X - 100, FLOOR);
    await ctx.wait(600);
    ctx.step('waiting', ctx.near(VEIL_X - 100, FLOOR, 60));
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
