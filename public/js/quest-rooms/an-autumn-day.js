/**
 * An Autumn Day (quests/an_autumn_day.js, quests/an_autumn_day_part2.js),
 * the sequel to A Summer's Day (js/summers-day.js).
 *
 * Source: onStarted calls questInstanceLocation(pc, 'an_autumn_day', 0, 0,
 * 5 * 60, {preserve_links: true}, {}, true): one instance of four
 * linked template locations, LUVCCQSMDIB3HOI "An Autumn Day" and three
 * branches named "This feeling of …" (inc_data_maps_prod.js):
 * an_autumn_day_stillness LUVCL0STDIB37HE, _comfort LUVCLOOUDIB3432 and
 * _wonder LUVCMAKVDIB33B4. onExitLocation lets the player move between those
 * four freely and fails the quest on any other exit. The only requirement is
 * the `leave` flag, set by callback_an_autumn_day_finish (a location click
 * payload) just before it teleports the player to the instance exit. No
 * rewards; part 1 says "next time perhaps your decision will have a different
 * outcome", part 2 is the hourly repeatable reminisce (canOffer: an hour after
 * part 1 and after its own last finish or fail).
 *
 * The four location files are lost. Measured (I1020) from players' pictures, reference only:
 *  - the wood is one player's whole-street picture (An Autumn Day, 5000 x 1000) and the room of a feeling another's
 *    (1000 x 1000), each piece where the picture has it (an-autumn-day-art.js), in the pictures' own px;
 *  - 21 frames of one visit and GlitchAddict's footage (OuO_TtcfAyI, 2 min) give the rules: you arrive at the right by the
 *    fence and walk left. On the bench sits the girl, over the words "Almost forgot this feeling of …"; both are gone once you get there.
 *    Three flitterbugs wait over the fallen trunk and two rocks. Stand under one and its words come up in the air, one
 *    after another, and hold you. Reach the flitterbug and its words fade, and the lamp beyond it lights. At the left is the
 *    sentence: a word in the wrong place changes when you step on it, a right one glows and stays, and the last changes
 *    whenever you step on it. Once it reads right the flitterbug lands in a warm glow under it; touch it and you are in
 *    the room of the last word. There, a while later, a Qurazy Quoin shows over the bench (+1098 iMG on camera: level 60's
 *    915 x 1.2), and you walk out over the trunk at the left, at the word "exit";
 *  - 8 players' Snaps (research/wayback/raw/snaps/an_autumn_day/) and one more picture tell the three rooms apart: vines,
 *    falling leaves and the red flitterbug in wonder, the girl on the bench in comfort (PHVU4BAI9S623BG, PHVJLT7S99527G2,
 *    PHF624MH10D2RFE), nobody and nothing moving in stillness.
 *
 * The words are the footage's and the picture's (Austin 2026-12-30, over his G314 of 2026-10-26): "Almost forgot this feeling
 * of", then stillness, comfort or wonder. Which word hangs at which step is the footage's too. The three rooms' name stays
 * GSJS's "This feeling of …" (inc_data_maps_prod.js 17952-17954).
 *
 * Ours, for want of a source: how long the words take to come up, the walk lines (along the drawn ground's top; rocks and trunk can be jumped onto and walked past), and what
 * comfort's room shows besides the girl (stillness's pieces, as its Snaps do).
 *
 * The room's icon is rook_fly_forward.swf sprite 17 in red (CC0 glitch-overlays, G308). crow.png is rook_fly_side.swf
 * sprite 53 (its 18 frames in order, at 1/4 size): the crows over Rook Woods (js/rook-woods.js) fly with it.
 */

import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { measuredView } from '../measured-room.js?v=7f9b2b6e';
import { sceneAnim } from '../deco-anim.js?v=7d0be7de';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { FEELING_ROOM, WOOD } from './an-autumn-day-art.js?v=1b2e5dd0';

export const ROOM_ID = 'an_autumn_day';
export const QUEST_ID = 'an_autumn_day';
export const REPEAT_QUEST_ID = 'an_autumn_day_part2';
/**
 * #1221 (Austin 2026-12-12): the hint stays on screen (the pill's caption, held) while the sentence is
 * wrong, and goes once it reads "Almost forgot this feeling of ...".
 */
export const AUTUMN_SENTENCE_HINT = 'Jump onto the words to spell "Almost forgot this feeling of …"';
/**
 * source: quests/an_autumn_day.js onStarted 95 (and _part2 104): questInstanceLocation(..., 5*60, ...). That exit delay is the "Are you stuck?" prompt
 * (players/inc_instances.js 317-357), not a clock: the room stays open until you leave.
 */
export const EXIT_PROMPT_MS = 5 * 60 * 1000;
/** source: inc_data_maps_prod.js location names. */
export const MAIN_LABEL = 'An Autumn Day';
export const FEELING_LABEL = 'This feeling of …';
/** G315: template in hub 61 'Simple Level Quests' (inc_data_maps_prod.js 245), a dev label; plain remake wording. */
export const HUB_NAME = 'Quest';
/** The footage's caption, under the bench. */
export const CAPTION = 'Almost forgot this feeling of …';
export const SOURCE_TSIDS = Object.freeze({
  main: 'LUVCCQSMDIB3HOI',
  stillness: 'LUVCL0STDIB37HE',
  comfort: 'LUVCLOOUDIB3432',
  wonder: 'LUVCMAKVDIB33B4',
});
export const FEELINGS = Object.freeze(['stillness', 'comfort', 'wonder']);

/** The sentence: five fixed words, then one of three endings. */
export const SENTENCE = Object.freeze(['Almost', 'forgot', 'this', 'feeling', 'of']);
export const ENDINGS = Object.freeze(['stillness.', 'comfort.', 'wonder.']);
/** Footage: the row first reads "forgot Almost this forgot of comfort." */
export const SCRAMBLE = Object.freeze(['forgot', 'Almost', 'this', 'forgot', 'of', 'comfort.']);
/** Seconds in a feeling room before its Qurazy Quoin shows (footage: ~18 s, camera mode included). */
export const LINGER_MS = 12_000;
/** A climb's words come up one after another. */
export const WORD_STEP_MS = 350;

const ART = 'assets/sprites/quest-rooms/an_autumn_day/';
/**
 * #323: the memory's own music, AUTUMN_DAY (inc_data_sounds.js:82, Autumn_Day_2.5), played as the
 * location's music_file: looped (location.js 481-482, announce_music 999) with the hub music paused
 * (SoundMaster.as playSound 264-278) in all four rooms. Player footage repeats it every ~87 s.
 */
export const MUSIC_FILE = 'AUTUMN_DAY';

/* ------------------------------------------------------------------ */
/* Geometry (the pictures' px)                                          */
/* ------------------------------------------------------------------ */

/** FLOOR: the lowest point of the wood's walk line. */
export const MAIN = Object.freeze({ W: 5000, H: 1000, FLOOR: 866 });
export const ROOM = Object.freeze({ W: 1000, H: 1000 });
/** Avatar body used for overlaps (feet .. feet - BODY_H), like the other rooms. */
export const BODY_H = 70;
const WORD_SIZE = 31;
/** The line you walk: the top of the drawn ground, feet a little into its grass. The great trunk stops you at LEFT_END. */
export const LEFT_END = 310;
export const MAIN_GROUND = Object.freeze([
  [LEFT_END, 859], [640, 861], [1100, 861], [1260, 853], [1700, 857], [1860, 840], [2060, 847], [2300, 849], [2450, 833], [2560, 837], [2720, 864], [2840, 866],
  [2960, 840], [3080, 834], [3240, 853], [3400, 846], [3560, 828], [3740, 811], [3980, 823], [4060, 818], [4180, 796], [4340, 803], [4540, 780], [4660, 770], [4780, 787], [5000, 771],
].map(Object.freeze));
/** A feeling room's: from the fence over the fallen trunk to the word "exit". */
export const ROOM_GROUND = Object.freeze([[0, 758], [115, 760], [250, 784], [275, 812], [340, 796], [440, 781], [620, 763], [740, 770], [820, 783], [1000, 758]].map(Object.freeze));

/** The bench (quest01.swf bench_01_anautumnsday, 132 x 61): its seat is 33 px over its feet. */
export const BENCH = Object.freeze({ deco: 'bench_01_anautumnsday', seatOverFeet: 33, foot: 784.8, main: 4594, room: 568, w: 116 });
/** The girl of the Comfort Snaps, at the bench's left end (stage 60 x 91). */
export const GIRL = Object.freeze({ deco: 'silhouette_girl_anautumsday', dx: -40, scale: 0.5 });

/** Approximate rendered width of a word at WORD_SIZE (tests use it too). */
export function wordWidth(text) {
  return Math.round(String(text).length * 15 + 2);
}

/** What you can stand on besides the ground: the rocks, the trunk (it slopes) and the bench's seat. */
export const ROCKS = Object.freeze([{ x: 1008, top: 763 }, { x: 2264, top: 750 }, { x: 3510, top: 745 }].map(Object.freeze));
const ROCK_HALF = 58;
export const TRUNK = Object.freeze({ x1: 4090, y1: 758, x2: 4250, y2: 786 });

/**
 * The three climbs, in the order you meet them (right to left): the step under each flitterbug, the words it brings up
 * (`y` is the line you stand on), and the lamp that lights when its flitterbug is reached.
 */
export const CLIMBS = Object.freeze([
  { step: { x1: TRUNK.x1, x2: TRUNK.x2 }, bug: { x: 4030, y: 543 }, lamp: 'lamp1', words: [['forgot', 'forgot', 4070, 675]] },
  { step: { x1: 3452, x2: 3568 }, bug: { x: 3123, y: 400 }, lamp: 'lamp2', words: [['almost', 'Almost', 3360, 697], ['wonder', 'wonder.', 3213, 633], ['feeling', 'feeling', 3063, 577]] },
  { step: { x1: 2206, x2: 2322 }, bug: { x: 2493, y: 243 }, lamp: 'lamp3', words: [['stillness', 'stillness.', 2450, 673], ['comfort', 'comfort.', 2613, 587], ['this', 'this', 2497, 513], ['of', 'of', 2493, 423]] },
].map(Object.freeze));

/** Every word in the air, in climbing order. */
export function mainWords() {
  return CLIMBS.flatMap((c, climb) => c.words.map(([id, text, x, y]) => ({ id, text, x, y, climb, w: wordWidth(text) })));
}

const line = (kit, id, x1, y1, x2, y2 = y1) => kit.plat(x1, y1, x2, y2, 'invisible', { id });
const ground = (kit, id, pts) => pts.slice(1).map(([x, y], i) => line(kit, `${id}${i}`, pts[i][0], pts[i][1], x, y));
const wordLine = (kit, w) => line(kit, `aad_word_${w.id}`, w.x - w.w / 2 - 6, w.y, w.x + w.w / 2 + 6);

/** The sentence: one slot a word, side by side on one line you walk along from the rock beside it. */
export const SLOT_COUNT = SENTENCE.length + 1;
export const ROW_Y = 680;
const SLOT_EDGES = Object.freeze([310, 410, 521, 590, 711, 760, 908]);
const SLOT_X = Object.freeze([354, 466, 555, 651, 734, 833]);
export function sentenceSlots() {
  return SLOT_X.map((x, i) => ({ i, x, y: ROW_Y + 17, x1: SLOT_EDGES[i], x2: SLOT_EDGES[i + 1] }));
}

/** Walkable lines of the wood; `climbs` are the climbs whose words are up (all of them for tests). */
export function mainPlatforms(kit, climbs = [0, 1, 2]) {
  return [
    ...ground(kit, 'aad_floor', MAIN_GROUND),
    ...ROCKS.map((r, i) => line(kit, `aad_rock${i}`, r.x - ROCK_HALF, r.top, r.x + ROCK_HALF)),
    line(kit, 'aad_trunk', TRUNK.x1, TRUNK.y1, TRUNK.x2, TRUNK.y2),
    line(kit, 'aad_bench', BENCH.main - BENCH.w / 2, BENCH.foot - BENCH.seatOverFeet, BENCH.main + BENCH.w / 2),
    line(kit, 'aad_row', SLOT_EDGES[0], ROW_Y, SLOT_EDGES[SLOT_COUNT]),
    ...mainWords().filter((w) => climbs.includes(w.climb)).map((w) => wordLine(kit, w)),
  ];
}

/** The great trunk at the left end. */
export function mainBarriers() {
  return [{ id: 'aad_left', x: LEFT_END, y: 0, h: 900, pc_perm: null, item_perm: null }];
}

/** Where a flitterbug waits by the sentence, and where it lands once the sentence is right. */
export const CLEARING = Object.freeze({ x1: 440, seenAt: 1500, perch: Object.freeze({ x: 671, y: 520 }), land: Object.freeze({ x: 407, y: 803 }) });

/** Feeling rooms: you arrive by the fence, the exit is at the left end of the trunk, the Qurazy shows over the bench. */
export const FEELING_LAYOUT = Object.freeze({
  spawn: Object.freeze({ x: 905, y: 770 }),
  exit: Object.freeze({ x: 130, y: 745 }),
  quoin: Object.freeze({ x: 575, y: 590 }),
  caption: Object.freeze({ x: 563, y: 813 }),
});
export const feelingLayout = () => FEELING_LAYOUT;

export function feelingPlatforms(kit) {
  return [
    ...ground(kit, 'aad_room_floor', ROOM_GROUND),
    line(kit, 'aad_room_bench', BENCH.room - BENCH.w / 2, BENCH.foot - BENCH.seatOverFeet, BENCH.room + BENCH.w / 2),
  ];
}

/* ------------------------------------------------------------------ */
/* Sentence rules                                                       */
/* ------------------------------------------------------------------ */

/** The word after `word` in its slot's cycle (the five sentence words, or the three endings). */
export function cycleWord(slot, word) {
  const list = slot >= SENTENCE.length ? ENDINGS : SENTENCE;
  const at = list.indexOf(word);
  return list[(at + 1) % list.length];
}

export function slotCorrect(slot, word) {
  return slot >= SENTENCE.length ? ENDINGS.includes(word) : SENTENCE[slot] === word;
}

/** "Almost forgot this feeling of" in place (any ending will do). */
export function sentenceReady(words) {
  return Array.isArray(words) && words.length === SLOT_COUNT && words.every((w, i) => slotCorrect(i, w));
}

/** The room the sentence leads to ('wonder' for "wonder."). */
export function feelingFor(words) {
  const end = Array.isArray(words) ? String(words[SENTENCE.length] || '') : '';
  const id = end.replace(/\.$/, '');
  return FEELINGS.includes(id) ? id : null;
}

export function feelingCaption(feeling) {
  return FEELINGS.includes(feeling) ? `Almost forgot this feeling of ${feeling}.` : CAPTION;
}

/** Fewest steps to fix a sentence for a chosen ending (QA and tests). */
export function touchesToSolve(words, ending = 'wonder.') {
  let n = 0;
  words.forEach((w, i) => {
    const list = i >= SENTENCE.length ? ENDINGS : SENTENCE;
    const want = i >= SENTENCE.length ? ending : SENTENCE[i];
    n += (list.indexOf(want) - list.indexOf(w) + list.length) % list.length;
  });
  return n;
}

/* ------------------------------------------------------------------ */
/* Drawing                                                              */
/* ------------------------------------------------------------------ */

const INK = 0x0c0707;
const WARM = 0xffb48c;
/** Captions stand on the black ground under the bench. */
const CAPTION_AT = Object.freeze({ x: 4590, y: 810 });

function wordText(PIXI, text, opts = {}) {
  const t = new PIXI.Text({ text: text, style: {
    fontFamily: WORLD_FONT_FAMILY,
    fontSize: opts.size || WORD_SIZE,
    fontWeight: opts.weight || '900',
    fill: opts.fill ?? 0xffffff,
    ...(opts.glow ? { dropShadow: { alpha: 0.9, blur: 9, color: 0xffffff, distance: 0 } } : {}),
    padding: opts.glow ? 12 : 0,
  } });
  t.anchor.set(0.5, opts.ay ?? 0.5);
  return t;
}

/** A soft round light (light_spot). */
function softLight(ctx, x, y, size, tint) {
  return ctx.kit.deco(ctx.PIXI, 'light_spot', x, y, { scale: size / 848, ay: 0.5, tint });
}

/** Limbo's flitterbug, 58 px across its wings at scale 1, black as everything else here. */
function flitterbug(ctx, { x, y }, scale = 1) {
  const spr = sceneAnim(ctx.PIXI, 'flitterbug_limbo1', x, y, { scale: scale * 0.5, ay: 0.55, clock: performance.now() - x * 7, resolution: ctx.engine?.resolution });
  spr.tint = INK;
  spr.eventMode = 'none';
  return spr;
}

function girl(ctx, benchX) {
  return sceneAnim(ctx.PIXI, GIRL.deco, benchX + GIRL.dx, BENCH.foot, { scale: GIRL.scale, resolution: ctx.engine?.resolution });
}

/** The measured view and its named pieces (a scene built without the street renderer, as in the trap sweep, has none). */
function view(ctx, layout, label) {
  const root = measuredView(ctx.engine, layout, { tsid: ROOM_ID, label });
  return { root, pieces: root.decoViews instanceof Map ? root.decoViews : new Map() };
}

function showPiece(scene, id, on) {
  const spr = scene?.pieces?.get(id);
  if (spr && !spr.destroyed) spr.visible = on;
}

function lightLamps(ctx) {
  CLIMBS.forEach((c, i) => [0, 1, 2].forEach((k) => showPiece(ctx.data.scene, `${c.lamp}_${k}`, Boolean(ctx.data.climbed?.[i]))));
}

/**
 * quest01.swf's falling leaves: each a 140 x 360 column one leaf falls down, as [deco, first and
 * last frame the leaf shows] (01a and 01c set off late, 01b lies blank after frame 222).
 */
export const LEAF_COLUMNS = Object.freeze([
  Object.freeze(['falling_leaves_01_anatumunsday', 0, 118]),
  Object.freeze(['falling_leaves_01a_anatumunsday', 22, 251]),
  Object.freeze(['falling_leaves_01b_anatumunsday', 0, 221]),
  Object.freeze(['falling_leaves_01c_anatumunsday', 48, 191]),
]);

/** Wonder's leaf columns, each on its own clock, ending between the branches and the ground. */
export function leafColumns(count) {
  return Array.from({ length: count }, (_, i) => ({
    deco: LEAF_COLUMNS[i % LEAF_COLUMNS.length][0],
    x: 180 + ((i * 397) % 640),
    bottom: 480 + ((i * 211) % 300),
    flip: i % 2 === 1,
    phase: i * 1733,
  }));
}

/* ------------------------------------------------------------------ */
/* The wood: climbs, sentence                                           */
/* ------------------------------------------------------------------ */

const remembered = (ctx) => Object.keys(ctx.data.remembered || {}).length;
const lampsLit = (ctx) => (ctx.data.climbed || []).filter(Boolean).length;
const busyNow = (ctx) => ctx.engine.acting?.() || ctx.engine.questDialogueOpen?.() || ctx.dialogOpen();
const nears = (p, at, rx = 42, ry = 26) => Math.abs(p.x - at.x) <= rx && p.y - BODY_H - ry <= at.y && p.y + ry >= at.y;
const ease = (from, to, dt, rate = 0.004) => from + (to - from) * Math.min(1, dt * rate);

/** A climb's words hold you only while they are in the air. */
function syncPlatforms(ctx) {
  const list = ctx.engine?.platforms;
  if (!list) return;
  const keep = list.filter((p) => !String(p.id).startsWith('aad_word_'));
  const up = CLIMBS.map((_, i) => i).filter((i) => ctx.data.risen?.[i] && !ctx.data.climbed[i]);
  list.length = 0;
  list.push(...keep, ...mainWords().filter((w) => up.includes(w.climb)).map((w) => wordLine(ctx.kit, w)));
}

function remember(ctx, word) {
  if (ctx.data.remembered[word.id]) return;
  ctx.data.remembered[word.id] = Date.now();
  ctx.flag(`word_${word.id}`);
}

/** Standing under a flitterbug brings its words up. */
export function raiseWords(ctx, i) {
  const d = ctx.data;
  if (d.risen[i] || d.climbed[i]) return false;
  d.risen[i] = Date.now();
  syncPlatforms(ctx);
  ctx.sound('CLICK_SUCCESS', { volume: 0.22 });
  return true;
}

/** Reaching it takes the words away for good and lights the lamp. */
export function reachBug(ctx, i) {
  const d = ctx.data;
  if (d.climbed[i]) return false;
  d.climbed[i] = Date.now();
  for (const w of mainWords()) if (w.climb === i) remember(ctx, w);
  syncPlatforms(ctx);
  lightLamps(ctx);
  // #1978: in original Glitch (OuO_TtcfAyI.mp4 0:30-1:00) the words were silent, with FLITTERBUG_COLLISION at the top of each climb.
  ctx.sound('FLITTERBUG_COLLISION', { volume: 0.35 });
  return true;
}

function setSlotWord(ctx, i, word) {
  ctx.data.sentence[i] = word;
  const t = ctx.data.slotSprites?.[i];
  if (t && !t.destroyed) {
    t.text = word;
    t.flash = Date.now();
  }
  styleSlots(ctx);
}

/** The picture: a word in its place is white with a white glow, the last one plain. */
function styleSlots(ctx) {
  (ctx.data.slotSprites || []).forEach((t, i) => {
    if (!t || t.destroyed) return;
    const ok = slotCorrect(i, ctx.data.sentence[i]);
    const glow = ok && i < SENTENCE.length;
    t.style.dropShadow = glow ? { alpha: 0.9, blur: 9, color: 0xffffff, distance: 0 } : null;
    t.style.fontWeight = ok ? '900' : '700';
    t.baseAlpha = ok ? 1 : 0.72;
  });
}

/** Stepping onto a word changes it, unless it is one of the first three and in its place (also QA). */
export function touchSlot(ctx, i) {
  const d = ctx.data;
  if (d.choosing || i < 0 || i >= SLOT_COUNT) return false;
  if (i < SENTENCE.length && slotCorrect(i, d.sentence[i])) return false;
  const before = sentenceReady(d.sentence);
  setSlotWord(ctx, i, cycleWord(i, d.sentence[i]));
  d.touches = (d.touches || 0) + 1;
  // #1978: original Glitch used a subtle dry knock per word bump and FLITTERBUG_COLLISION on solve, not chimes.
  ctx.sound('CLICK_SUCCESS', { volume: 0.22 });
  if (sentenceReady(d.sentence) && !before) {
    ctx.flag('sentence');
    ctx.sound('FLITTERBUG_COLLISION', { volume: 0.4 });
  }
  return true;
}

/** The slot under feet at x on the sentence's line, or -1. */
export function slotAt(x) {
  return sentenceSlots().findIndex((s) => x >= s.x1 && x < s.x2);
}

async function chooseFeeling(ctx) {
  const d = ctx.data;
  const feeling = feelingFor(d.sentence);
  if (!feeling || d.choosing) return;
  d.choosing = true;
  d.feeling = feeling;
  ctx.flag(`chose_${feeling}`);
  ctx.activity(feelingCaption(feeling));
  ctx.sound('FLITTERBUG_COLLISION', { volume: 0.4 });
  d.fadeSentence = Date.now();
  await ctx.wait(ctx.fx() ? 1300 : 200);
  if (!ctx.run) return;
  await ctx.gotoStage(feeling);
  d.choosing = false;
}

/** The flitterbug by the sentence: over the words until they read right, then down into a warm glow you can touch. */
function stepBird(ctx, dt, t) {
  const d = ctx.data;
  const bird = d.bird;
  if (!bird || bird.destroyed) return;
  const ready = sentenceReady(d.sentence);
  const goal = ready ? CLEARING.land : CLEARING.perch;
  d.birdPos.x = ease(d.birdPos.x, goal.x, dt, 0.0026);
  d.birdPos.y = ease(d.birdPos.y, goal.y, dt, 0.0026);
  bird.position.set(d.birdPos.x, d.birdPos.y + Math.sin(t / 420) * 4);
  const glow = d.birdGlow;
  glow.position.set(bird.x, bird.y);
  glow.alpha = ease(glow.alpha, ready ? 0.62 + Math.sin(t / 380) * 0.08 : 0, dt);
}

function tickMain(ctx, dt, t) {
  const d = ctx.data;
  const p = ctx.player;
  if (!p || !d.wordSprites) return;
  const busy = busyNow(ctx);
  // The caption and the girl go once you come to the bench.
  if (!d.birdLeft && p.x < BENCH.main + 90) d.birdLeft = true;
  for (const spr of [d.caption, d.girl]) if (spr && !spr.destroyed) { spr.alpha = ease(spr.alpha, d.birdLeft ? 0 : 1, dt, 0.003); spr.visible = spr.alpha > 0.01; }
  CLIMBS.forEach((c, i) => {
    if (!busy && p.onGround && p.x >= c.step.x1 && p.x <= c.step.x2 && p.y < 792 && !d.risen[i]) raiseWords(ctx, i);
    const bug = d.bugs[i];
    if (bug && !bug.destroyed) {
      if (!d.climbed[i] && d.risen[i] && !busy && nears(p, c.bug)) reachBug(ctx, i);
      bug.y = c.bug.y + Math.sin(t / 420 + i) * 5 - (d.climbed[i] ? (t - d.climbed[i]) * 0.12 : 0);
      bug.alpha = d.climbed[i] ? Math.max(0, 1 - (t - d.climbed[i]) / 1200) : 1;
      bug.visible = bug.alpha > 0;
    }
  });
  const nth = {};
  for (const w of mainWords()) {
    const k = (nth[w.climb] = (nth[w.climb] ?? -1) + 1);
    const spr = d.wordSprites[w.id];
    if (!spr || spr.destroyed) continue;
    const up = d.risen[w.climb] && !d.climbed[w.climb];
    if (up && !busy && p.onGround && Math.abs(p.y - w.y) < 4 && Math.abs(p.x - w.x) <= w.w / 2 + 10) remember(ctx, w);
    spr.alpha = ease(spr.alpha, up && t - d.risen[w.climb] > k * WORD_STEP_MS ? 1 : 0, dt);
    spr.visible = spr.alpha > 0.01;
  }
  if (!d.sentenceShown && p.x < CLEARING.seenAt) {
    d.sentenceShown = Date.now();
    ctx.flag('clearing');
  }
  const fading = d.fadeSentence ? Math.max(0, 1 - (t - d.fadeSentence) / 1000) : 1;
  const slots = sentenceSlots();
  d.slotSprites.forEach((spr, i) => {
    if (!spr || spr.destroyed) return;
    const flash = spr.flash ? Math.max(0, 1 - (t - spr.flash) / 260) : 0;
    spr.alpha = Math.max(0, (spr.baseAlpha ?? 1) - flash * 0.6) * fading;
    spr.scale.set(1 + flash * 0.12);
    spr.y = slots[i].y + Math.sin(t / 900 + i) * 1.5;
  });
  if (!d.choosing && !busy) {
    // Landing on a word, or walking on to the next, steps onto it. In the air you stand on none.
    const slot = p.onGround && Math.abs(p.y - ROW_Y) < 4 ? slotAt(p.x) : -1;
    if (slot >= 0 && slot !== d.onSlot) touchSlot(ctx, slot);
    d.onSlot = slot;
    if (sentenceReady(d.sentence) && p.onGround && nears(p, d.birdPos) && Math.hypot(d.birdPos.x - CLEARING.land.x, d.birdPos.y - CLEARING.land.y) < 24) chooseFeeling(ctx);
  }
  stepBird(ctx, dt, t);
}

/* ------------------------------------------------------------------ */
/* Feeling rooms                                                        */
/* ------------------------------------------------------------------ */

const qurazyKey = (feeling) => `${feeling}`;

function spawnQurazy(ctx) {
  const d = ctx.data;
  if (d.quoin || !d.feeling) return;
  const spot = feelingLayout(d.feeling).quoin;
  const spr = ctx.quoinSprite('qurazy', spot.x, spot.y, 0.9);
  // The memory's quoin is a silhouette too (footage: a dark orb).
  spr.tint = 0x1a0d0b;
  spr.alpha = 0;
  ctx.add(spr, 40);
  d.quoin = { spr, x: spot.x, y: spot.y, taken: false, at: Date.now() };
  if (d.redBird && !d.redBird.destroyed) d.redBirdFade = Date.now();
  ctx.sound('TELEPORTER_VISIBLE_APPEAR', { volume: 0.3 });
}

function takeQurazy(ctx) {
  const q = ctx.data.quoin;
  if (!q || q.taken) return;
  q.taken = true;
  q.spr.visible = false;
  ctx.memory('qurazy')[qurazyKey(ctx.data.feeling)] = Date.now();
  const res = ctx.collectQuoin('qurazy', q.x, q.y);
  ctx.sound('QUORAZY_QUOIN', { volume: 0.45 });
  ctx.data.qurazyAmount = res?.amount || 0;
}

/** Wonder's great red flitterbug over the bench (the Snaps: 130 px across). */
const RED_BUG = Object.freeze({ x: 568, y: 645, scale: 2.2 });

function redFlitterbug(ctx) {
  const spr = flitterbug(ctx, RED_BUG, RED_BUG.scale);
  spr.tint = 0xffffff;
  const f = new ctx.PIXI.ColorMatrixFilter();
  // Alpha column only: the whole bug in the picture's red.
  f.matrix = [0, 0, 0, 0.82, 0, 0, 0, 0, 0.13, 0, 0, 0, 0, 0.15, 0, 0, 0, 0, 1, 0];
  spr.filters = [f];
  return spr;
}

function tickFeeling(ctx, dt, t) {
  const d = ctx.data;
  const p = ctx.player;
  if (!p || !d.scene) return;
  const since = t - d.feelEnteredAt;
  // Footage: the words under the bench go as the Qurazy comes.
  if (d.caption && !d.caption.destroyed) d.caption.alpha = d.quoin ? Math.max(0, 1 - (t - d.quoin.at) / 1200) : Math.min(1, since / 1600);
  const rb = d.redBird;
  if (rb && !rb.destroyed) {
    rb.y = RED_BUG.y + Math.sin(t / 700) * 8;
    if (d.redBirdFade) {
      rb.alpha = Math.max(0, 1 - (t - d.redBirdFade) / 1500);
      rb.visible = rb.alpha > 0;
    }
  }
  const owed = !ctx.memory('qurazy')[qurazyKey(d.feeling)];
  if (owed && !d.quoin && since >= LINGER_MS) spawnQurazy(ctx);
  const q = d.quoin;
  if (q && !q.taken) {
    q.spr.alpha = Math.min(1, (t - q.at) / 1200);
    q.spr.y = q.y + Math.sin(t / 420) * 4;
    // Ticket 37: the street quoin's own box (kit.js touchesQuoin, items/quoin.js onPlayerCollision 156).
    if (q.spr.alpha > 0.6 && ctx.kit.touchesQuoin(ctx, { ...q, type: 'qurazy' })) takeQurazy(ctx);
  }
  if (!busyNow(ctx) && !d.leaving && since > 1200 && p.x <= feelingLayout(d.feeling).exit.x + 20) finish(ctx);
}

/** callback_an_autumn_day_finish: set `leave` and go to the instance exit. */
async function finish(ctx) {
  const d = ctx.data;
  if (d.leaving) return;
  d.leaving = true;
  ctx.flag('finish');
  ctx.solve();
  await ctx.wait(ctx.fx() ? 500 : 50);
  await ctx.leave({ transition: ctx.fx() });
}

/** Everything in the memory is a silhouette, the avatar too (footage). */
function silhouette(ctx, on) {
  const p = ctx.player;
  const d = ctx.data;
  if (!p) return;
  if (on && !d.silhouette) {
    const f = new ctx.PIXI.ColorMatrixFilter();
    // Alpha column only: every visible pixel becomes near-black ink.
    f.matrix = [0, 0, 0, 0.05, 0, 0, 0, 0, 0.03, 0, 0, 0, 0, 0.03, 0, 0, 0, 0, 1, 0];
    d.silhouette = f;
    p.filters = [...(p.filters || []), f];
  } else if (!on && d.silhouette) {
    const left = (p.filters || []).filter((x) => x !== d.silhouette);
    p.filters = left.length ? left : null;
    d.silhouette = null;
  }
}

/* ------------------------------------------------------------------ */
/* Room                                                                 */
/* ------------------------------------------------------------------ */

export const room = {
  id: ROOM_ID,
  title: MAIN_LABEL,
  /** Keeps its own sunset light, like A Summer's Day: the world-only Dametime tint stays off (G99). */
  ownLight: true,
  kicker: 'A shared memory',
  icon: `${ART}bird_icon.webp`,
  theme: 'warm',
  hubName: HUB_NAME,
  musicFile: MUSIC_FILE,
  durationMs: 0,
  exitPromptMs: EXIT_PROMPT_MS, // "Are you stuck?" after 5 * 60 (runtime maybeAskStuck)
  firstStage: 'main',
  leaveText: 'Leave the memory? It will fade, and you can ask to visit again later.',
  doneLabel: 'Go back',

  stageLabel: (stage) => (FEELINGS.includes(stage) ? FEELING_LABEL : MAIN_LABEL),

  // Glitch's own jump: the words hang where the pictures have them.
  clientJump: true,

  start(ctx) {
    ctx.data.sentence = [...SCRAMBLE];
  },

  build(ctx, stage) {
    const d = ctx.data;
    // A row saved before desk FOOTWORDS had six words: start it again.
    if (!Array.isArray(d.sentence) || d.sentence.length !== SLOT_COUNT) d.sentence = [...SCRAMBLE];
    d.remembered ||= {};
    d.risen ||= [];
    d.climbed ||= [];
    if (FEELINGS.includes(stage)) {
      d.scene = view(ctx, FEELING_ROOM, FEELING_LABEL);
      const wonder = stage === 'wonder';
      for (const id of ['vine_0', 'vine_1', 'vine_2', 'gold']) showPiece(d.scene, id, wonder);
      showPiece(d.scene, 'plant', !wonder);
      return {
        label: FEELING_LABEL,
        hubName: HUB_NAME,
        width: ROOM.W,
        height: ROOM.H,
        background: d.scene.root,
        platforms: feelingPlatforms(ctx.kit, stage),
        spawn: { ...feelingLayout(stage).spawn },
      };
    }
    d.scene = view(ctx, WOOD, MAIN_LABEL);
    lightLamps(ctx);
    return {
      label: MAIN_LABEL,
      hubName: HUB_NAME,
      width: MAIN.W,
      height: MAIN.H,
      background: d.scene.root,
      platforms: mainPlatforms(ctx.kit, []),
      barriers: mainBarriers(),
      spawn: { x: 4870, y: 779 },
    };
  },

  enter(ctx, stage) {
    const { PIXI } = ctx;
    const d = ctx.data;
    silhouette(ctx, true);
    if (ctx.player) ctx.player.facing = 'left';
    const put = (obj, x, y, z) => {
      obj.position.set(x, y);
      return ctx.add(obj, z);
    };
    if (FEELINGS.includes(stage)) {
      d.feeling = stage;
      d.feelEnteredAt = Date.now();
      d.quoin = null;
      d.redBird = null;
      d.redBirdFade = 0;
      d.leaving = false;
      const lay = feelingLayout(stage);
      if (stage === 'wonder') {
        const now = performance.now();
        for (const c of leafColumns(9)) ctx.add(sceneAnim(PIXI, c.deco, c.x, c.bottom, { scale: 0.5, flip: c.flip, clock: now - c.phase, resolution: ctx.engine?.resolution }), 37);
        d.redBird = ctx.add(redFlitterbug(ctx), 38);
      }
      if (stage === 'comfort') ctx.add(girl(ctx, BENCH.room), 8);
      put(wordText(PIXI, 'exit', { size: 17, fill: INK }), lay.exit.x, lay.exit.y, 9).rotation = 0.08;
      d.caption = put(wordText(PIXI, feelingCaption(stage), { size: 18, weight: '700' }), lay.caption.x, lay.caption.y, 41);
      d.caption.alpha = 0;
      ctx.flag(`room_${stage}`);
      return;
    }
    d.caption = put(wordText(PIXI, CAPTION, { size: 18, weight: '700' }), CAPTION_AT.x, CAPTION_AT.y, 41);
    d.girl = ctx.add(girl(ctx, BENCH.main), 8);
    if (d.birdLeft) d.caption.alpha = d.girl.alpha = 0;
    d.wordSprites = {};
    for (const w of mainWords()) {
      const t = put(wordText(PIXI, w.text, { ay: 0, glow: true }), w.x, w.y - 4, 30);
      t.alpha = 0;
      d.wordSprites[w.id] = t;
    }
    d.slotSprites = sentenceSlots().map((s) => put(wordText(PIXI, d.sentence[s.i]), s.x, s.y, 30));
    d.bugs = CLIMBS.map((c) => ctx.add(flitterbug(ctx, c.bug), 36));
    d.birdPos ||= { ...CLEARING.perch };
    d.birdGlow = ctx.add(softLight(ctx, d.birdPos.x, d.birdPos.y, 150, WARM), 7);
    d.birdGlow.alpha = 0;
    const bird = flitterbug(ctx, d.birdPos);
    bird.eventMode = 'static';
    bird.cursor = 'pointer';
    bird.on?.('pointerdown', () => {
      if (sentenceReady(d.sentence) && !d.choosing) chooseFeeling(ctx);
    });
    d.bird = ctx.add(bird, 36);
    d.onSlot = -1;
    d.fadeSentence = 0;
    styleSlots(ctx);
    syncPlatforms(ctx);
  },

  tick(ctx, dtMs) {
    const dt = Math.min(100, Number(dtMs) || 16);
    const t = Date.now();
    if (FEELINGS.includes(ctx.stage)) tickFeeling(ctx, dt, t);
    else tickMain(ctx, dt, t);
  },

  objective(ctx) {
    const d = ctx.data;
    if (FEELINGS.includes(ctx.stage)) {
      const stats = [['feeling', d.feeling]];
      if (d.qurazyAmount) stats.push(['iMG', `+${d.qurazyAmount}`]);
      return { text: d.leaving ? 'Back to Ur…' : `${feelingCaption(d.feeling)} Walk to the exit when you are ready.`, stats };
    }
    if (d.choosing) return { text: feelingCaption(d.feeling), stats: [['sentence', `${SLOT_COUNT}/${SLOT_COUNT}`]] };
    if (d.sentenceShown) {
      const right = d.sentence.filter((w, i) => slotCorrect(i, w)).length;
      return sentenceReady(d.sentence)
        ? { text: `${d.sentence.join(' ')} Go to the flitterbug, or step on the last word to change it.`, stats: [['sentence', `${SLOT_COUNT}/${SLOT_COUNT}`]] }
        : { text: AUTUMN_SENTENCE_HINT, stats: [['sentence', `${right}/${SLOT_COUNT}`]], hold: true };
    }
    const stats = [['lamps', `${lampsLit(ctx)}/${CLIMBS.length}`]];
    return { text: d.birdLeft ? 'Climb the words to each flitterbug.' : CAPTION, stats };
  },

  onLeave(ctx) {
    silhouette(ctx, false);
    return {};
  },

  publish(ctx) {
    const d = ctx.data;
    ctx.setData('autumnStage', ctx.stage || '');
    ctx.setData('autumnWords', `${remembered(ctx)}/${mainWords().length}`);
    ctx.setData('autumnLamps', `${lampsLit(ctx)}/${CLIMBS.length}`);
    ctx.setData('autumnSentence', (d.sentence || []).join(' '));
    ctx.setData('autumnSentenceShown', d.sentenceShown ? '1' : '0');
    ctx.setData('autumnReady', sentenceReady(d.sentence) ? '1' : '0');
    ctx.setData('autumnFeeling', d.feeling || '');
    ctx.setData('autumnQurazy', d.quoin ? (d.quoin.taken ? `taken:${d.qurazyAmount || 0}` : 'shown') : 'none');
    ctx.setData('autumnBird', d.birdPos ? `${Math.round(d.birdPos.x)},${Math.round(d.birdPos.y)}` : '');
  },

  /**
   * QA: ?questdemo=an_autumn_day&questautoplay=wonder|comfort|stillness
   * (or words / sentence / room to stop early). Places the avatar; the
   * real-input route is in tests' QA notes.
   */
  /** G971: every floating word remembered, the sentence put back, the feeling room, its quoin, then out. */
  autoplaySteps(ctx, mode) {
    const out = mainWords().map((w) => `word:${w.id}`);
    if (mode === 'words') return out;
    out.push('sentence');
    if (mode === 'sentence') return out;
    out.push('room');
    if (mode === 'room') return out;
    out.push('quoin');
    return mode === 'quoin' ? out : [...out, 'exit'];
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    const feeling = FEELINGS.includes(mode) ? mode : 'wonder';
    const settle = async (pred, ms = 8000) => {
      const end = Date.now() + ms;
      while (!pred() && Date.now() < end) await ctx.wait(100);
      return pred();
    };
    await ctx.wait(900);
    for (const [i, c] of CLIMBS.entries()) {
      raiseWords(ctx, i);
      for (const w of mainWords().filter((x) => x.climb === i)) {
        ctx.place(w.x, w.y - 4);
        if (!ctx.step(`word:${w.id}`, await settle(() => ctx.data.remembered[w.id], 3000))) return `stuck:${w.id}`;
        await ctx.wait(150);
      }
      ctx.place(c.bug.x, c.bug.y + BODY_H / 2);
      if (!(await settle(() => ctx.data.climbed[i], 3000))) return `stuck:${c.lamp}`;
    }
    if (mode === 'words') return 'words';
    ctx.place(1160, 858);
    if (!(await settle(() => ctx.data.sentenceShown, 3000))) return 'no-sentence';
    for (let i = 0; i < SLOT_COUNT; i++) {
      const want = i === SENTENCE.length ? `${feeling}.` : SENTENCE[i];
      for (let k = 0; k < 6 && ctx.data.sentence[i] !== want; k++) {
        touchSlot(ctx, i);
        await ctx.wait(120);
      }
    }
    const said = Array.from({ length: SLOT_COUNT }, (_, i) => (i === SENTENCE.length ? `${feeling}.` : SENTENCE[i]));
    if (!ctx.step('sentence', said.every((w, i) => ctx.data.sentence[i] === w))) return 'stuck:sentence';
    if (mode === 'sentence') return 'sentence';
    await settle(() => Math.abs(ctx.data.birdPos.y - CLEARING.land.y) < 12, 8000);
    ctx.place(CLEARING.land.x + 20, 858);
    if (!ctx.step('room', await settle(() => ctx.stage === feeling, 9000))) return 'stuck:room';
    if (mode === 'room') return 'room';
    await ctx.wait(600);
    if (!ctx.memory('qurazy')[qurazyKey(feeling)]) {
      ctx.data.feelEnteredAt = Date.now() - LINGER_MS;
      await settle(() => ctx.data.quoin && ctx.data.quoin.spr.alpha > 0.7, 4000);
      const q = ctx.data.quoin;
      if (q) {
        ctx.place(q.x, q.y + 40);
        await settle(() => q.taken, 3000);
      }
    }
    // Taken now, or on an earlier visit (the Qurazy quoin is once per feeling).
    ctx.step('quoin', Boolean(ctx.data.quoin?.taken || ctx.memory('qurazy')[qurazyKey(feeling)]));
    if (mode === 'quoin') return 'quoin';
    await ctx.wait(800);
    ctx.place(feelingLayout(feeling).exit.x + 10, 758);
    await settle(() => !ctx.run, 8000);
    return ctx.step('exit', runOutcome(run) === 'complete') ? 'complete' : 'stuck';
  },
};
