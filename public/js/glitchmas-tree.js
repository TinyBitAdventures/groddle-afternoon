/**
 * Light the Glitchmas Tree (G1375, I351; plan research/plans/glitchmas-tree-2026-12-05.md; Austin's
 * picks 2026-12-05): a three-phase seasonal project on Groddle Forest Junction from the Glitchmas
 * opening (December 12, midnight on Ur's clock) to January 3. Pure rules; the world side is
 * js/features/glitchmas-tree-feature.js, the shared side the server's glitchmas_tree.go (online the
 * server owns the project, solo the save does, through street-jobs-feature's projectApi).
 *
 * Ours (inventions register glitchmas-tree-*): Glitch never had a town tree, a tree lighting or a
 * Glitchmas community goal. It leans on Glitch where it can:
 *  - the project rules are the street projects' (quests/quest.js, players/inc_jobs.js, the phases
 *    and their delay: locations/inc_jobs.js), already ported;
 *  - the items are Tiny Speck's with their source base costs (items/<class>.js: Bulb 50, Plank 5,
 *    Ice 6, String 53, Chunk of Sparkly 8, Paper 2, Thread 9, Copper Ingot 70), the work verbs the
 *    tools' own;
 *  - the pine is Tiny Speck's Winter Wingding pine (k03_tree02_snow_02), the one tree Glitch sold as
 *    "trees for decorating" (config_prod.js 1305); counts in 11s, as Glitch counted (4 swags of 11);
 *  - the window ends on January 3, as isGlitchmas() did (common.js 292-307), and the tree is packed
 *    away then, as the season's other dressing.
 *
 * Sizes (Austin 2026-12-05): amounts for 20 players, scaled once at spawn from yesterday's players
 * (clamped 0.5x to 2x; Feats' basis, G656), the 44 Bulbs never scaled; solo: the Bulbs 44, the rest
 * about one fifth.
 */

import { GAME_HOUR_MS } from './game-day.js?v=1d62b128';
import { seasonYearKey } from './seasons.js?v=fe887220';

export const TREE_SEASON = 'glitchmas';
/** Groddle Forest Junction (assets/streets/GLI3272LOTD1B1F.json), the Harvest Table's spot. */
export const TREE_STREET = 'GLI3272LOTD1B1F';
export const TREE_STREET_LABEL = 'Groddle Forest Junction';

/**
 * Where the tree stands: its trunk's middle at street x -11 (js/pot-luck-feast.js TABLE_AT, 280 px
 * right of the hub signpost), on the ground there. Tiny Speck drew the pine 439 x 598 on Winter
 * Wingding, but the camera shows about 465 px above the Junction's ground at 1440 x 900, so the full
 * size would lose its star under the top of the screen. Checked in the game (2026-12-05): 300 x 409
 * put the star against the top; with pack 2's stand raising the pine 20 px, 232 x 316 (0.53 of Tiny
 * Speck's) keeps the lit star clear of the top bar. The Job Board stands left of the trunk, on the
 * signpost side.
 */
export const TREE_AT = Object.freeze({ x: -11, y: -118, w: 232, h: 316, boardDx: -135 });
/** The pine's file (2x art, 964 x 1314) and where its trunk's middle is across it. */
export const PINE = Object.freeze({ deco: 'k03_tree02_snow_02', fileW: 964, fileH: 1314, trunkX: 492 });

/** One Groddle day between phases (locations/inc_jobs.js delay_seconds; 4 real hours). */
export const PHASE_DELAY_S = 14_400;

/** Each Bulb given lights one bulb: four swags of 11. Never scaled. */
export const BULBS = 44;
export const SWAG = 11;
export const BULB_COLOURS = Object.freeze(['gold', 'red', 'green', 'ice', 'pink']);

export const TREE_TEXT = Object.freeze({
  title: 'Light the Glitchmas Tree',
  tree: 'Glitchmas Tree',
  kicker: 'Glitchmas',
  kindLabel: 'Glitchmas Project',
  place: 'in Groddle Forest Junction',
  desc: 'Everyone in Ur raises one big Glitchmas Tree in Groddle Forest Junction, trims it and strings its lights. Every Bulb given lights one of its 44 bulbs; the 44th lights the star.',
  completion: 'The Glitchmas Tree is lit! Its bulbs come on every evening at dusk until January 3.',
  board: 'Glitchmas Tree project',
  boardSub: (pct) => `${pct}% done`,
  look: 'Look',
  contribute: 'Help with the project',
  site: 'The Glitchmas Tree goes here',
  lookAt: (stage, lit, n, count) => [
    'A snowy patch where the Glitchmas Tree will stand. Bring planks and ice to the board, and a shovel and a hatchet.',
    'The Glitchmas Tree stands bare in its tub, waiting to be trimmed.',
    `The Glitchmas Tree, trimmed with ornaments and tinsel. ${n} of ${BULBS} bulbs strung.`,
    `The Glitchmas Tree, lit by everyone in Ur${count ? `: ${count} ${count === 1 ? 'Glitch' : 'Glitches'} helped` : ''}. ${lit ? 'Its bulbs are glowing.' : 'Its bulbs come on at dusk.'}`,
  ][Math.max(0, Math.min(3, stage))],
  packed: 'Glitchmas is over. The Glitchmas Tree has been packed away until next year.',
});

/** Global's lines (the server's glitchmas_tree.go says the same words; solo shows them in the activity log). */
export const TREE_GLOBAL = Object.freeze({
  spawn: 'Glitchmas is here! Help raise and light the Glitchmas Tree in Groddle Forest Junction.',
  phase: (n) => [
    '',
    'The Glitchmas Tree stands in Groddle Forest Junction! Trimming starts in a Groddle day.',
    'The Glitchmas Tree is trimmed! Stringing the lights starts in a Groddle day: bring Bulbs.',
  ][n] || '',
  lit: 'The Glitchmas Tree in Groddle Forest Junction is lit! Merry Glitchmas, everyone.',
});

const item = (id, classId, num, baseCost, desc) => Object.freeze({ id, bucket: '1', group: 1, type: 'item', classId, num, baseCost, desc });
const work = (id, classIds, num, baseCost, desc, verb, verbPast, energy) =>
  Object.freeze({ id, bucket: '1', group: 1, type: 'work', classId: classIds[0], num, baseCost, desc, classIds: Object.freeze([...classIds]), energy, wear: 2, verb, verbPast, skill: '' });

/** The Bulbs requirement: one bulb on the tree a Bulb. */
export const BULB_REQ = 'gx305';

/**
 * The three phases at the reference size (20 players). Every requirement opens at once (one bucket,
 * one group). Rewards are paid by share, as every project (divisor 1); no currants come back: this
 * is a giving project. The top tenth also get the performance rewards (quest.js getWinners).
 */
export const TREE_CLASSES = Object.freeze({
  job_glitchmas_tree_1: Object.freeze({
    type: 1,
    title: 'Bring in the tree',
    desc: 'Plank a base, pack the snow, dig the hole and heave the big pine up.',
    completion: 'The Glitchmas Tree stands!',
    requirements: Object.freeze([
      item('gx101', 'plank', 60, 5, 'Plank the base'),
      item('gx102', 'ice', 40, 6, 'Pack the snow'),
      item('gx103', 'string', 4, 53, 'Guy ropes'),
      work('gx104', ['shovel', 'ace_of_spades'], 30, 11, 'Dig the hole', 'dig', 'dug', 10),
      work('gx105', ['hatchet', 'class_axe'], 24, 9, 'Raise the tree', 'heave', 'heaved', 10),
    ]),
    rewards: Object.freeze({ xp: 550, mood: 110, energy: 55, favor: Object.freeze([Object.freeze({ giant: 'all', points: 22 })]) }),
    performance: Object.freeze({ xp: 110, mood: 55, energy: 22 }),
    performancePercent: 10,
    performanceCutoff: 0,
  }),
  job_glitchmas_tree_2: Object.freeze({
    type: 1,
    title: 'Trim the tree',
    desc: 'Glitter, paper chains, tinsel and ornaments for every bough.',
    completion: 'The Glitchmas Tree is trimmed!',
    requirements: Object.freeze([
      item('gx201', 'sparkly', 44, 8, 'Glitter for the boughs'),
      item('gx202', 'paper', 110, 2, 'Paper chains'),
      item('gx203', 'thread', 33, 9, 'Tinsel'),
      Object.freeze({ id: 'gx204', bucket: '1', group: 1, type: 'currants', num: 1100, baseCost: 1, desc: 'Ornament fund' }),
      work('gx205', ['tinkertool'], 22, 9, 'Hang the ornaments', 'hang', 'hung', 10),
    ]),
    rewards: Object.freeze({ xp: 550, mood: 110, energy: 55, favor: Object.freeze([Object.freeze({ giant: 'all', points: 22 })]) }),
    performance: Object.freeze({ xp: 110, mood: 55, energy: 22 }),
    performancePercent: 10,
    performanceCutoff: 0,
  }),
  job_glitchmas_tree_3: Object.freeze({
    type: 1,
    title: 'String the lights',
    desc: 'Every Bulb given lights one of the tree\'s 44 bulbs. The 44th lights the star.',
    completion: 'The Glitchmas Tree is lit!',
    requirements: Object.freeze([
      Object.freeze({ ...item(BULB_REQ, 'bulb', BULBS, 50, 'Bulbs for the lights'), fixed: true }),
      item('gx302', 'copper', 22, 70, 'Wire'),
      work('gx303', ['tinkertool'], 33, 9, 'String it up', 'string', 'strung', 10),
    ]),
    rewards: Object.freeze({ xp: 880, mood: 220, energy: 110, favor: Object.freeze([Object.freeze({ giant: 'all', points: 44 })]) }),
    performance: Object.freeze({ xp: 220, mood: 110, energy: 44 }),
    performancePercent: 10,
    performanceCutoff: 0,
  }),
});
export const TREE_PHASES = Object.freeze(Object.keys(TREE_CLASSES));

/** The reference size the amounts are written for, and the scale's clamp. */
export const REFERENCE_PLAYERS = 20;
export const SCALE_MIN = 0.5;
export const SCALE_MAX = 2;
/** Solo: the Bulbs stay 44, the rest about one fifth. */
export const SOLO_SCALE = 0.2;

/** The scale from yesterday's players (null or unknown: 1), clamped, two places (the server's treeScale). */
export function treeScale(players) {
  const n = Number(players);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.round(Math.min(SCALE_MAX, Math.max(SCALE_MIN, n / REFERENCE_PLAYERS)) * 100) / 100;
}

/**
 * One requirement's amount at a scale (the server's scaledNeed): a fixed one (the Bulbs) keeps its
 * number; a number in 11s stays in 11s once it is 11 or more; else rounded, at least 1.
 */
export function scaledNeed(num, scale, fixed = false) {
  const n = Math.max(1, Math.floor(Number(num) || 0));
  const s = Number(scale);
  if (fixed || !Number.isFinite(s) || s <= 0 || s === 1) return n;
  const v = n * s;
  if (n % SWAG === 0 && v >= SWAG) return Math.max(SWAG, Math.round(v / SWAG) * SWAG);
  return Math.max(1, Math.round(v));
}

/** The phase classes at a scale: copies with each requirement's num scaled (scaledNeed). */
export function scaleClasses(scale) {
  const out = {};
  for (const [cls, def] of Object.entries(TREE_CLASSES)) {
    out[cls] = { ...def, requirements: def.requirements.map((r) => ({ ...r, num: scaledNeed(r.num, scale, r.fixed === true) })) };
  }
  return out;
}

/** The project's id for a season year key ('glitchmas:2026' -> 'xmas-tree-2026'; the server's rules: a-z 0-9 -, at most 16 characters a message). */
export function treeJobId(yearKey) {
  const y = /:(\d{4})$/.exec(String(yearKey || ''))?.[1];
  return y ? `xmas-tree-${y}` : '';
}

/** The project's id for the Glitchmas season holding `now` (January belongs to the December before). */
export const treeJobIdAt = (now) => treeJobId(seasonYearKey(TREE_SEASON, now));

/** The job as street-jobs-feature's projectApi.register takes it (classes at `scale`). */
export function treeJob(scale = 1) {
  return {
    kind: 'season',
    title: TREE_TEXT.title,
    label: TREE_TEXT.tree,
    desc: TREE_TEXT.desc,
    phases: TREE_PHASES.map((c, i) => ({ classTsid: c, order: i + 1, delaySeconds: i === 0 ? 0 : PHASE_DELAY_S, label: TREE_CLASSES[c].title })),
    divisor: 1,
    classes: scaleClasses(scale),
  };
}

/**
 * What stands on the street, from the project's status ({ status, phase }: street-jobs jobStatus):
 * 0 the empty site (phase 1 not done), 1 the bare pine in its stand, 2 trimmed (ornaments, tinsel),
 * 3 done (every bulb and the star). A phase counts once it is done, through its delay.
 */
export function treeStage(status) {
  if (!status) return 0;
  if (status.status === 'done' || status.status === 'built') return 3;
  return Math.max(0, Math.min(2, Math.floor(Number(status.phase) || 0)));
}

/** Bulbs on the tree: what the Bulbs requirement holds while it is being strung, all of them once done. */
export function bulbsLit(stage, got = {}) {
  if (stage >= 3) return BULBS;
  if (stage < 2) return 0;
  return Math.max(0, Math.min(BULBS, Math.floor(Number(got?.[BULB_REQ]) || 0)));
}

/** Whether the bulbs glow: from Dametime dusk to dawn, and for one game hour after the lighting (the switch-on). */
export function lightsOn(phase, { litAt = 0, now = Date.now() } = {}) {
  if (phase === 'dusk' || phase === 'night') return true;
  return litAt > 0 && now >= litAt && now - litAt < GAME_HOUR_MS;
}

/**
 * The 44 bulbs' spots on the pine, in the pine file's px (964 x 1314): four swags of 11, top swag
 * first, each left to right; a swag droops between its ends ({ x, y, swag }: where the socket hangs).
 */
export const SWAGS = Object.freeze([
  Object.freeze([262, 452, 632, 428, 34]),
  Object.freeze([178, 610, 660, 548, 34]),
  Object.freeze([130, 800, 820, 820, 70]),
  Object.freeze([405, 985, 930, 1060, 35]),
]);

export function swagPoint([x0, y0, x1, y1, sag], t) {
  return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t + sag * 4 * t * (1 - t) };
}

export const BULB_SPOTS = Object.freeze(SWAGS.flatMap((s, swag) =>
  Array.from({ length: SWAG }, (_, k) => {
    const p = swagPoint(s, (k + 0.5) / SWAG);
    return Object.freeze({ x: Math.round(p.x), y: Math.round(p.y), swag });
  })));

/** A bulb's colour by its place (gold, red, green, ice blue, pink in turn). */
export const bulbColour = (i) => BULB_COLOURS[((i % BULB_COLOURS.length) + BULB_COLOURS.length) % BULB_COLOURS.length];

/** Eleven ornaments for the trimmed tree (phase 2), in pine file px: where each one's loop hangs. */
export const ORNAMENT_SPOTS = Object.freeze([
  [330, 520], [520, 470], [255, 700], [600, 640], [420, 760], [700, 900], [240, 920], [560, 960], [800, 1000], [470, 1080], [350, 610],
].map(([x, y]) => Object.freeze({ x, y })));

/** Three tinsel swags for the trimmed tree (pack 2 picture E when drawn; until then a gold line), pine file px. */
export const TINSEL = Object.freeze([
  Object.freeze([300, 520, 600, 500, 40]),
  Object.freeze([200, 700, 700, 690, 60]),
  Object.freeze([170, 900, 880, 940, 70]),
]);

/** Pack 2's swags at 1x, E1 to E3 (tools/glitchmas-art/build.py TINSEL_W): each is fitted to its TINSEL arc's chord. */
export const TINSEL_ART_W = Object.freeze([90, 144, 207]);

/** The star's collar foot on the pine's tip, in pine file px (the tip is at 442 across: 45.9%). */
export const STAR_AT = Object.freeze({ x: 442, y: 62 });

/**
 * The art (the one switch, TREE_ART): 'grok' is Grok Bot's drops (pack 1's B bulbs, pack 2's C2 star,
 * E swags, F stand and G site; cut by tools/glitchmas-art/build.py, ours); 'tinyspeck' the fallback
 * from Tiny Speck's own CC0 art (the gz_ai_rg_bulb decos, the felt star cut from tree_xmas). A piece
 * set to null has no art in that set and the feature draws its placeholder (Tiny Speck decos, a gold line).
 */
export const TREE_ART_SETS = Object.freeze({
  grok: Object.freeze({
    bulb: (c, on) => `assets/sprites/made/glitchmas/xmas_bulb_${c}_${on ? 'on' : 'off'}@3x.webp`,
    bulbBox: Object.freeze({ w: 90, h: 108, socketX: 45, socketY: 27, bodyH: 54, res: 3 }),
    star: (on) => `assets/sprites/made/glitchmas/xmas_star_topper_${on ? 'lit' : 'off'}@3x.webp`,
    // Pack 2 (2026-12-05): the swags E1 to E3 (TINSEL's arcs, top first), the stand F and the empty site G,
    // each cut at its world size (tools/glitchmas-art/build.py TINSEL_W, STAND_W, SITE_W).
    tinsel: (i) => `assets/sprites/made/glitchmas/xmas_tinsel_${i + 1}@3x.webp`,
    stand: 'assets/sprites/made/glitchmas/xmas_tree_stand@3x.webp',
    site: 'assets/sprites/made/glitchmas/xmas_tree_site@3x.webp',
    // The pine stands in the tub: raised this many world px, its trunk in the tub's opening.
    standLift: 20,
  }),
  tinyspeck: Object.freeze({
    bulb: (c, on) => `assets/decos/groddle/gz_ai_rg_bulb_${on ? 'lit' : 'off'}.webp`,
    // The deco's file is 106 x 118 (loaded at resolution 1); its body (socket to tip) is 52 x 77 from (27, 25).
    bulbBox: Object.freeze({ w: 106, h: 118, socketX: 53, socketY: 25, bodyH: 77, res: 1 }),
    star: (on) => `assets/sprites/made/glitchmas/xmas_star_felt_${on ? 'lit' : 'off'}@3x.webp`,
    tinsel: null,
    stand: null,
    site: null,
  }),
});
/** The one switch: 'grok' (Austin 2026-12-05: the 12-03 drop once he approves the lineup) or 'tinyspeck' (the fallback). */
export const TREE_ART = 'grok';
/** The star's canvas in its 3x file px (tools/glitchmas-art/build.py STAR; it loads at its 1x logical size): the collar foot at its body's bottom middle. */
export const STAR_BOX = Object.freeze({ w: 300, h: 288, footX: 150, footY: 243 });
/** Drawn sizes in world px: a bulb's body (socket to tip), the star's body width, an ornament. */
export const DRAWN = Object.freeze({ bulbH: 12, starW: 50, ornamentW: 17 });

export function treeArt(set = TREE_ART) {
  return TREE_ART_SETS[set] || TREE_ART_SETS.grok;
}

/**
 * The QA days (the panel's buttons, ?seasondate=): before the opening, the opening, the middle,
 * the last day and the day after.
 */
export const QA_DAYS = Object.freeze([
  Object.freeze({ id: 'before', label: 'Dec 11', date: '2026-12-11' }),
  Object.freeze({ id: 'open', label: 'Dec 12', date: '2026-12-12' }),
  Object.freeze({ id: 'mid', label: 'Dec 20', date: '2026-12-20' }),
  Object.freeze({ id: 'last', label: 'Jan 3', date: '2027-01-03' }),
  Object.freeze({ id: 'after', label: 'Jan 4', date: '2027-01-04' }),
]);

/**
 * Solo's notices due (online Global says them): 'spawn' once the season's tree is out, then 'stood'
 * (phase 1 done), 'trimmed' (phase 2) and 'lit', each once a season. `told` maps each to the season
 * key it was last shown for. A stage reached at once (a late visit) says only the furthest one.
 */
export function treeNotices(told = {}, stage = 0, key = '') {
  if (!key) return [];
  const due = [];
  if (told?.spawn !== key) due.push('spawn');
  const steps = ['', 'stood', 'trimmed', 'lit'];
  const at = steps[Math.max(0, Math.min(3, Math.floor(Number(stage) || 0)))];
  // 'lit' is the lit moment's own (the feature's lit()); a stage notice says only the furthest one reached.
  if (at && at !== 'lit' && told?.[at] !== key) due.push(at);
  return due;
}
