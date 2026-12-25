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
 *    "trees for decorating" (config_prod.js 1305), at the size Tiny Speck drew it there; counts in 11s,
 *    as Glitch counted (66 bulbs: six swags, 6 x 11 in all);
 *  - the window ends on January 3, as isGlitchmas() did (common.js 292-307), and the tree is packed
 *    away then, as the season's other dressing.
 *
 * Sizes (Austin 2026-12-05): amounts for 20 players, scaled once at spawn from yesterday's players
 * (clamped 0.5x to 2x; Feats' basis, G656), the 66 Bulbs never scaled; solo: the Bulbs 66, the rest
 * about one fifth.
 */

import { GAME_HOUR_MS } from './game-day.js?v=2828827e';
import { seasonYearKey } from './seasons.js?v=f56d18d5';

export const TREE_SEASON = 'glitchmas';
/** Groddle Forest Junction (assets/streets/GLI3272LOTD1B1F.json), the Harvest Table's spot. */
export const TREE_STREET = 'GLI3272LOTD1B1F';
export const TREE_STREET_LABEL = 'Groddle Forest Junction';

/**
 * Where the tree stands: its trunk's middle at street x 130, on the ground there, 140 px right of the
 * Harvest Table's spot (js/pot-luck-feast.js TABLE_AT, x -11). Austin 2026-12-05 ("this should be the
 * big tree"): the pine at the size Tiny Speck drew it on Winter Wingding (439 x 598), a landmark. Its
 * snowy lowest boughs reach 214 px left of the trunk and 204 right, so it stands clear of the street's
 * incoming arrival (assets/content/street-arrivals.json: x -160) and the hub signpost (x -291), and
 * just short of the spice tree at x 422. The camera looks up to frame it (treeLook). The Job Board stands
 * in front of its lowest boughs on the arrival side, its label clear of the signpost's (which end at
 * about x -178).
 */
export const TREE_AT = Object.freeze({ x: -1410, y: -102, w: 440, h: 600, boardDx: 165 });
/** The pine's file (2x art, 964 x 1314) and where its trunk's middle is across it. */
export const PINE = Object.freeze({ deco: 'k03_tree02_snow_02', fileW: 964, fileH: 1314, trunkX: 492 });

/** One Groddle day between phases (locations/inc_jobs.js delay_seconds; 4 real hours). */
export const PHASE_DELAY_S = 14_400;

/**
 * Each Bulb given lights one bulb, 66 in all (Austin 2026-12-05: "larger means more decoration and
 * lights"): six swags, from 6 bulbs on the narrow top one to 16 on the widest, about 30 px apart
 * along every swag of the full-size pine, as the 44 sat on the small one. 6 x 11, so it still counts in
 * Glitch's elevens. Never scaled.
 */
export const BULBS = 66;
export const SWAG = 11;
/** The bulbs on each swag, top first (66 in all). */
export const SWAG_BULBS = Object.freeze([6, 8, 10, 12, 14, 16]);
export const BULB_COLOURS = Object.freeze(['gold', 'red', 'green', 'ice', 'pink']);

export const TREE_TEXT = Object.freeze({
  title: 'Light the Glitchmas Tree',
  tree: 'Glitchmas Tree',
  kicker: 'Glitchmas',
  kindLabel: 'Glitchmas Project',
  place: 'in Groddle Forest Junction',
  desc: `Everyone in Ur raises one big Glitchmas Tree in Groddle Forest Junction, trims it and strings its lights. Every Bulb given lights one of its ${BULBS} bulbs; the ${BULBS}th lights the star.`,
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
  // Slice 2: the keepsake's card (the server's treeTextKeptLit / treeTextKeptUnlit), Admire, the Look's names.
  keepsakeTitle: 'A keepsake came with the post',
  keepsake: 'Thank you for helping light the Glitchmas Tree! A little felt Glitchmas Tree for your home came with the post.',
  keepsakeVisitor: 'Happy Glitchmas! A little felt Glitchmas Tree for your home came with the post.',
  keepsakeUnlit: 'The Glitchmas Tree was packed away before it was lit, but thank you for helping! A little felt Glitchmas Tree for your home came with the post.',
  keepsakeWhere: 'It is in your pack: set it up at home in Decorate.',
  // #1331 (Austin 2026-12-15): latecomers who missed the lighting can still take 1 free tree from the lit tree during Glitchmas.
  claim: 'Take a Glitchmas Tree',
  claimTip: 'Take home your own felt Glitchmas Tree and a String of Lights for this Glitchmas.',
  // Slice 3: a lit tree's helpers get a String of Lights with it.
  keepsakeString: 'A String of Lights came with it too, to wind round it.',
  hungName: (name) => `${name}'s ornament`,
  topName: (name, rank) => (rank === 0 ? `${name}, the top helper` : `${name}, a top helper`),
  keepsakeStringWhere: 'Both are in your pack: set the tree up at home in Decorate, then String the lights on it.',
  admire: 'Admire',
  admireTip: (mood) => `Gaze up at the lights. +${mood} mood once a game day.`,
  admired: (mood) => `You gaze up at the Glitchmas Tree's lights. +${mood} mood.`,
  admiredAgain: 'You have admired the Glitchmas Tree today. Its lights will still be here tomorrow.',
  admireDark: 'The Glitchmas Tree is not lit yet. Help string its lights!',
  lighters: (names, more) => (names.length ? ` Top helpers: ${names.join(', ')}${more > 0 ? `, and ${more} more` : ''}.` : ''),
  ornamentOf: (name) => `${name}'s ornament`,
  calendar: (stage, bulbs) => [
    'The Glitchmas Tree in Groddle Forest Junction: help raise it.',
    'The Glitchmas Tree in Groddle Forest Junction: help trim it.',
    `The Glitchmas Tree in Groddle Forest Junction: ${bulbs} of ${BULBS} bulbs strung.`,
    'The Glitchmas Tree in Groddle Forest Junction is lit. Its bulbs come on at dusk.',
  ][Math.max(0, Math.min(3, stage))],
  mapPin: (stage, bulbs) => (stage >= 3 ? 'Glitchmas Tree: lit' : stage >= 2 ? `Glitchmas Tree: ${bulbs} of ${BULBS} bulbs` : 'Glitchmas Tree project'),
  mapWay: 'Show the way',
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
    desc: `Every Bulb given lights one of the tree's ${BULBS} bulbs. The ${BULBS}th lights the star.`,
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
/** Solo: the Bulbs stay 66, the rest about one fifth. */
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
 * The 66 bulbs' spots on the pine, in the pine file's px (964 x 1314): six swags (SWAG_BULBS), top
 * swag first, each left to right, each from bough edge to bough edge; a swag droops between its ends
 * ({ x, y, swag }: where the socket hangs).
 */
export const SWAGS = Object.freeze([
  Object.freeze([330, 330, 600, 315, 24]),
  Object.freeze([272, 470, 655, 450, 34]),
  Object.freeze([218, 618, 722, 598, 44]),
  Object.freeze([150, 770, 812, 748, 52]),
  Object.freeze([110, 915, 845, 895, 58]),
  Object.freeze([70, 1018, 905, 1032, 42]),
]);
/** Where each swag's bulbs start in the count (0, 6, 14, ...). */
export const SWAG_START = Object.freeze(SWAG_BULBS.map((_, i) => SWAG_BULBS.slice(0, i).reduce((a, b) => a + b, 0)));

export function swagPoint([x0, y0, x1, y1, sag], t) {
  return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t + sag * 4 * t * (1 - t) };
}

export const BULB_SPOTS = Object.freeze(SWAGS.flatMap((s, swag) =>
  Array.from({ length: SWAG_BULBS[swag] }, (_, k) => {
    const p = swagPoint(s, (k + 0.5) / SWAG_BULBS[swag]);
    return Object.freeze({ x: Math.round(p.x), y: Math.round(p.y), swag });
  })));

/** A bulb's colour by its place (gold, red, green, ice blue, pink in turn). */
export const bulbColour = (i) => BULB_COLOURS[((i % BULB_COLOURS.length) + BULB_COLOURS.length) % BULB_COLOURS.length];

/** 22 ornaments for the trimmed tree (phase 2), in pine file px: where each one's loop hangs, between the swags. */
export const ORNAMENT_SPOTS = Object.freeze([
  [420, 250], [500, 290], [360, 410], [470, 420], [575, 400], [300, 555], [420, 560], [540, 550], [640, 535],
  [250, 700], [380, 705], [500, 695], [620, 690], [715, 675], [200, 850], [330, 860], [470, 850], [600, 855],
  [740, 840], [300, 985], [520, 990], [760, 975],
].map(([x, y]) => Object.freeze({ x, y })));

/** Five tinsel swags for the trimmed tree, one between each pair of bulb swags (pack 2 picture E; else a gold line), pine file px. */
export const TINSEL = Object.freeze([
  Object.freeze([340, 395, 585, 385, 30]),
  Object.freeze([262, 540, 670, 525, 40]),
  Object.freeze([200, 690, 760, 672, 52]),
  Object.freeze([132, 842, 830, 820, 60]),
  Object.freeze([90, 975, 885, 965, 60]),
]);

/** Pack 2's swags at 1x, E1 to E3 (tools/glitchmas-art/build.py TINSEL_W): each is fitted to its TINSEL arc's chord. */
export const TINSEL_ART_W = Object.freeze([90, 144, 207]);
/** Which of E1 to E3 each TINSEL swag wears: the narrow one at the top, the long one on the widest boughs. */
export const TINSEL_ART_OF = Object.freeze([0, 1, 1, 2, 2]);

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
    // The pine stands in the tub: raised this many world px at the 232 px pine it was fitted to (2026-12-05),
    // in step with the pine (treeLift), its trunk in the tub's opening.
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
/** Drawn sizes in world px on the full-size pine: a bulb's body (socket to tip), the star's body width, an ornament. */
export const DRAWN = Object.freeze({ bulbH: 18, starW: 76, ornamentW: 26 });

/** The pine the stand and site art were fitted to (pack 2, 2026-12-05): they scale in step from it. */
export const ART_FIT_W = 232;

/** How far the pine stands raised in its tub for an art set, in world px at TREE_AT's size. */
export function treeLift(art) {
  return Math.round((art?.standLift || 0) * (TREE_AT.w / ART_FIT_W));
}

/**
 * The star's top over the ground, in world px (a positive height): the tub's lift, the pine to its tip
 * (STAR_AT) and the star's body over its collar foot (STAR_BOX, drawn DRAWN.starW wide).
 */
export function starTopHeight(art) {
  const k = TREE_AT.w / PINE.fileW;
  const tip = (PINE.fileH - STAR_AT.y) * k;
  const over = (STAR_BOX.footY / 3) * (DRAWN.starW / 70);
  return treeLift(art) + tip + over;
}

/**
 * The look up the camera takes near the tree (world px, negative is up; 0 none): the feature's camera
 * (engine.setCameraLook adds it to the feet the camera follows). Pure, so the framing is tested at each
 * screen size. World px throughout, y down:
 *  - feetY: the feet; anchor: how far under the view's top the camera keeps them (game.js
 *    streetCameraAnchor x the location view); camMax: the lowest the view's top goes (the street's
 *    bottom), so with no look the view's top is min(camMax, feetY - anchor);
 *  - starTopY: the star's top;
 *  - top: the view's px under the top bar and the street's name; bottom: the lowest the feet may stand
 *    on the view (over the pack row), both from the view's top;
 *  - near: 0..1, how close to the tree (treeNear);
 *  - moment: the lighting (or a Look): the star framed whatever the feet.
 * The view rises until the star clears the top bar by `margin`, never so far that the feet sink under
 * `bottom` (the avatar would leave the screen), except at a moment.
 */
export const LOOK_MARGIN = 12;
export function treeLook({ feetY, starTopY, anchor, camMax = Infinity, top = 0, bottom = Infinity, near = 1, moment = false, margin = LOOK_MARGIN } = {}) {
  const f = Number(feetY);
  const s = Number(starTopY);
  const a = Number(anchor);
  if (![f, s, a].every(Number.isFinite)) return 0;
  const follow = f - a; // the view's top the feet ask for
  const base = Math.min(Number.isFinite(Number(camMax)) ? Number(camMax) : Infinity, follow);
  const star = s - (Number(top) || 0) - margin; // the view's top that frames the star
  if (star >= base) return 0;
  const lowest = Number(bottom);
  const want = moment || !Number.isFinite(lowest) ? star : Math.max(star, f - lowest);
  const k = Math.max(0, Math.min(1, Number(near) || 0));
  const target = base + (want - base) * k;
  if (target >= base - 0.5) return 0;
  return Math.round(target - follow);
}

/** 0..1: how near the tree a player stands (1 within `full` px of the trunk, 0 past `none`), eased. */
export function treeNear(dx, full = 420, none = 760) {
  const d = Math.abs(Number(dx) || 0);
  if (d <= full) return 1;
  if (d >= none) return 0;
  const t = 1 - (d - full) / (none - full);
  return t * t * (3 - 2 * t);
}

/**
 * The lit tree's night (Austin's fix 2026-12-05): from dusk to dawn a soft darkening of the street around
 * it (`shade`, the alpha of a black wash that is clear over the tree) and a warm pool of light on the
 * ground under it (`pool`). The pool grows with the bulbs strung; the shade comes once it is lit. By day
 * nothing, but for a faint pool in the switch-on hour.
 */
export function treeNight({ phase = 'day', stage = 0, bulbs = 0, on = false } = {}) {
  if (!on || stage < 2) return { shade: 0, pool: 0 };
  const dark = phase === 'night' ? 1 : phase === 'dusk' ? 0.7 : 0;
  const share = stage >= 3 ? 1 : Math.max(0, Math.min(1, (Number(bulbs) || 0) / BULBS));
  return {
    shade: stage >= 3 ? Math.round(0.38 * dark * 100) / 100 : 0,
    pool: Math.round((dark ? 0.6 * dark * share : 0.18 * share) * 100) / 100,
  };
}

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

/* ------------------------------------------------------------------ slice 2 */

/** The keepsake every helper gets once a season (js/glitchmas-keepsake.js) and the lit tree's badge. */
export const TREE_KEEPSAKE = 'glitchmas_tree';
export const TREE_BADGE = 'gx_tree_lighter';
/** The badge's counter: one a Glitchmas helped light (so later years can add tiers). */
export const TREE_BADGE_GROUP = 'glitchmas_tree';
export const TREE_BADGE_COUNTER = `${TREE_BADGE_GROUP}:lit`;

/**
 * The Tree Lighter badge as tools/achievement-overrides.mjs DESIGNED_ACHIEVEMENTS takes it (ours: GSJS's
 * one Glitchmas badge is Pop Idol; no tree badge). Seasonal; its picture is pack 2's H in the badge frame
 * (tools/badge-art badge-specs.json gx_tree_lighter).
 */
export const TREE_BADGES = Object.freeze({
  [TREE_BADGE]: Object.freeze({
    classTsid: TREE_BADGE,
    name: 'Tree Lighter',
    desc: 'Helped raise, trim and light the Glitchmas Tree in Groddle Forest Junction.',
    statusText: 'You helped light the Glitchmas Tree. Merry Glitchmas!',
    category: 'seasonal',
    url: '',
    isSecret: false,
    conditions: Object.freeze([Object.freeze({ id: 'c1', type: 'counter', group: TREE_BADGE_GROUP, name: 'lit', num: 1, desc: 'Helped light a Glitchmas Tree' })]),
    rewards: Object.freeze({ xp: 111, favor: Object.freeze({ giant: 'all', points: 11 }) }),
    icons: Object.freeze({}),
  }),
});

/**
 * Whether a keepsake is due to a player (pure): they helped, and it is not already given for this
 * season (`kept` maps a season's year to true). `lit` says whether the badge comes with it.
 */
export function keepsakeDue({ helped = false, kept = {}, year = '' } = {}) {
  const y = String(year || '');
  return Boolean(helped && y && !kept?.[y]);
}

/** The season's year in a tree's id ('xmas-tree-2026' -> '2026'), '' for another id. */
export const treeYear = (jobId) => /^xmas-tree-(\d{4})$/.exec(String(jobId || ''))?.[1] || '';

/** Admire on the lit tree: +11 mood, once a game day (Glitch's 11s; Egg Nog's +11 is iMG). */
export const ADMIRE_MOOD = 11;
export function admireDue(lastDay, today) {
  return Boolean(today) && String(lastDay || '') !== String(today);
}

/**
 * The top helpers whose ornaments hang on the tree (the server's lighters: the top 11 over all three
 * phases by base cost; solo, the player alone): [{ id, name, cost }], at most 11, names trimmed.
 */
export const LIGHTERS = 11;
export function normalizeLighters(list) {
  return (Array.isArray(list) ? list : [])
    .map((c) => ({ id: Math.max(0, Math.floor(Number(c?.id) || 0)), name: String(c?.name || '').trim().slice(0, 40), cost: Math.max(0, Math.floor(Number(c?.cost) || 0)) }))
    .filter((c) => c.name)
    .slice(0, LIGHTERS);
}

/** Pack 1's A ornaments, by rank: gold for the top helper, then icy, striped, Piggy, in turn. */
export const LIGHTER_ORNAMENTS = Object.freeze(['gold', 'ice', 'stripe', 'piggy']);
export const lighterOrnament = (rank) => LIGHTER_ORNAMENTS[Math.max(0, Math.floor(Number(rank) || 0)) % LIGHTER_ORNAMENTS.length];
export const LIGHTER_ART = (variant) => `assets/sprites/made/glitchmas/xmas_ornament_${variant}@3x.webp`;
/** Drawn a little bigger than the red ornaments, so the helpers' read first. */
export const LIGHTER_W = 34;

/**
 * Where the top 11's ornaments hang, in pine file px: the first on the tip under the star, then
 * down the middle and out along the boughs, between the swags and clear of the 22 red ornaments.
 */
export const LIGHTER_SPOTS = Object.freeze([
  [445, 205], [395, 340], [520, 345], [335, 480], [600, 470], [455, 485],
  [280, 630], [690, 610], [455, 635], [215, 800], [765, 780],
].map(([x, y]) => Object.freeze({ x, y })));

/**
 * Slice 3 (G1375; ours, the mockup's): every helper hangs one ornament of their own, named on hover.
 * They take the tree's 22 red ornament spots (ORNAMENT_SPOTS): a helper's spot shows their ornament
 * (one of pack 1's A four, by their seed) where Tiny Speck's red one hung, so the tree never gets more
 * crowded; the spots not taken keep the red. The first 22 helpers' are drawn; later ones are hung all
 * the same (the server keeps them) and counted in the Look. Each player's seed is the season's job and
 * their id (FNV-1a), so the spot and colour are the same on every screen, and the server
 * (glitchmas_tree.go treeHang) keeps who hung what, as it keeps the contributions.
 */
export const HUNG_MAX = ORNAMENT_SPOTS.length;
export const HUNG_ORNAMENTS = LIGHTER_ORNAMENTS;
/** Steps between the spots tried in turn (coprime with HUNG_MAX, so every spot is tried once). */
export const HUNG_STEP = 7;

/** PURE: FNV-1a (32 bit) of `${job}:${id}`, the seed both sides use. */
export function hungSeed(job, id) {
  let h = 0x811c9dc5;
  for (const ch of `${job}:${Math.floor(Number(id) || 0)}`) {
    h ^= ch.charCodeAt(0) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** PURE: a player's ornament on this season's tree: its variant, and the first spot free in their seed's order (-1: all taken). */
export function hungFor(job, id, taken = new Set()) {
  const seed = hungSeed(job, id);
  let spot = -1;
  for (let k = 0; k < HUNG_MAX; k++) {
    const at = (seed + k * HUNG_STEP) % HUNG_MAX;
    if (!taken.has(at)) { spot = at; break; }
  }
  return { v: seed % HUNG_ORNAMENTS.length, spot };
}

/** PURE: the server's hung ornaments, checked: [{ id, name, v, spot }], one per spot, named. */
export function normalizeHung(list) {
  const seen = new Set();
  const out = [];
  for (const o of Array.isArray(list) ? list : []) {
    const name = String(o?.name || '').trim().slice(0, 40);
    const spot = Math.floor(Number(o?.spot));
    const v = Math.floor(Number(o?.v));
    if (!name || !(spot >= 0 && spot < HUNG_MAX) || seen.has(spot) || !(v >= 0 && v < HUNG_ORNAMENTS.length)) continue;
    seen.add(spot);
    out.push({ id: Math.floor(Number(o?.id) || 0), name, v, spot });
  }
  return out;
}

/** The Look's line on the tree with its top helpers' names (and how many more helped). */
export function treeLookText(stage, lit, bulbs, lighters = [], helpers = 0) {
  const top = normalizeLighters(lighters);
  const count = Math.max(top.length, Math.floor(Number(helpers) || 0));
  const base = TREE_TEXT.lookAt(stage, lit, bulbs, stage >= 3 ? count : 0);
  return stage >= 2 ? base + TREE_TEXT.lighters(top.map((c) => c.name), count - top.length) : base;
}
