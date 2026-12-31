/**
 * Group hall goals, stage 2B (lane hallgoals, 2026-12-08; players' ideas): two
 * recurring things a group does together at its hall. Ours, all of it: Glitch's groups had no weekly
 * goal and no shared seed (inventions: hall-giants-request, hall-mystery-seed). The model is Glitch's
 * week-long world feats and street projects (GameServerJS groups/feat.js, quests/job_*.js): one
 * shared counter, everyone's part in it shown, a reward to everyone who put something in.
 *
 * 1. Giant's Request. Each game week (rolling at the week's turn: Hairday, js/game-day.js) the hall
 *    gets one shared goal from a Giant: bring N of an item, or do N of a verb (mine, harvest, make,
 *    water, pet, dig, donate) as a group. A notice board on the hall street shows it, its progress
 *    and who helped. When it is met everyone who put something in gets a little favor with that
 *    Giant, some mood and a few upgrade materials (by mail), and the hall's charter counts one more
 *    request fulfilled. The pool (REQUEST_POOL) is 19 requests, none needing money, sized by the
 *    group's active members. A group that has chosen its Giant (lane hallshrine) gets that Giant's
 *    requests; others get a Giant picked by the week.
 * 2. The mystery seed. Once a group's Community Garden is built it can plant one mystery seed a
 *    week beside the bed. It grows through four stages (Tiny Speck's trant art: a seedling patch,
 *    then the tree at maturity 1, 3, 7 and 10), each needing a water, a fertilize and a song from at
 *    least two different members and about a real day (SEED_STAGE_MS), so three to four days in all.
 *    What it grows into stays a mystery until it is ready (one of the six trants). At harvest every
 *    member who tended it gets a share of its fruit, more for more tending.
 *
 * The realtime server owns both (groddle-afternoon-server hall_goals.go, its table written from this
 * file by tools/build-realtime-hall-goals.mjs); the site shows them on the group's page and counts
 * fulfilled requests on the charter (groddle-afternoon-site src/HallGoals.php). Everything is behind
 * HALL_GOALS (off by default, Austin: in development with previews): the server's GRODDLE_HALL_GOALS=1,
 * the site's option groddle_hall_goals, a solo page's &hallgoals=1 or ?halldemo= (js/hall-demo.js).
 */

import { GAME_DAY_MS, GAME_EPOCH_MS, GAME_YEAR_MS } from './game-day.js?v=fbd5cf0d';
import { GIANT_NAMES } from './giant-names.js?v=0e295891';
import { hallFeatures } from './group-hall-lot.js?v=69600f67';
import { capLiftWaitText } from './street-jobs-mp.js?v=0ca1646d';

/* ------------------------------------------------------------------ */
/* The switch                                                          */
/* ------------------------------------------------------------------ */

/** Whether this page asks for the hall goals (solo QA: &hallgoals=1, or the hall demo). */
export function hallGoalsFromPage(scope = globalThis) {
  try {
    const q = new URLSearchParams(scope?.location?.search || '');
    return q.get('hallgoals') === '1' || (q.has('halldemo') && q.get('hallgoals') !== '0');
  } catch {
    return false;
  }
}

let goalsOn = hallGoalsFromPage();

/** Is the hall goals work on? Off by default; the server's word online (hall_goals "on"). Never without the hall work. */
export const hallGoalsOn = () => goalsOn && hallFeatures();

/** Tests and the online answer: turn it on or off (returns whether it is on). */
export function setHallGoals(on) {
  goalsOn = on === true;
  return goalsOn;
}

/* ------------------------------------------------------------------ */
/* The game week                                                       */
/* ------------------------------------------------------------------ */

/** The weekday count game-day.js dametimeParts rotates on (dayOfYear + 307 * year: the client's own 307). */
function weekdayCount(ms) {
  const elapsed = Number(ms) - GAME_EPOCH_MS;
  const year = Math.floor(elapsed / GAME_YEAR_MS);
  const dayOfYear = Math.floor((elapsed - year * GAME_YEAR_MS) / GAME_DAY_MS);
  return dayOfYear + 307 * year;
}

/** The start (ms) of the game day `ms` falls in. */
const dayStart = (ms) => GAME_EPOCH_MS + Math.floor((Number(ms) - GAME_EPOCH_MS) / GAME_DAY_MS) * GAME_DAY_MS;

/**
 * The game week `now` falls in: { n, start, end } (ms). A week starts on a Hairday (eight days, four
 * real hours each: 32 real hours) as the calendar's weekday rotation has it; the year's turn repeats a
 * weekday (308 days on a 307 rotation), so one week a year is nine days long.
 */
export function gameWeek(now = Date.now()) {
  const n = Math.floor(weekdayCount(now) / 8);
  let start = dayStart(now);
  for (let i = 0; i < 10 && Math.floor(weekdayCount(start - GAME_DAY_MS) / 8) === n; i++) start -= GAME_DAY_MS;
  let end = dayStart(now) + GAME_DAY_MS;
  for (let i = 0; i < 10 && Math.floor(weekdayCount(end) / 8) === n; i++) end += GAME_DAY_MS;
  return { n, start, end };
}

/* ------------------------------------------------------------------ */
/* Giant's Request                                                      */
/* ------------------------------------------------------------------ */

/** The Giants a request can come from (the favor keys; Tii's favor key is `ti`, js/giant-names.js). */
export const REQUEST_GIANTS = Object.freeze(['alph', 'cosma', 'friendly', 'grendaline', 'humbaba', 'lem', 'mab', 'pot', 'spriggan', 'tii', 'zille']);

/**
 * The verbs a request can ask for: the badge counters the game already emits for them (feature-host
 * onEvent; the event names js/quest-offers.js lists) and each report's pace on the server (at most
 * `pace` a player in 10 minutes, `burst` held: as fast as an honest player goes).
 */
export const REQUEST_ACTS = Object.freeze({
  mine: Object.freeze({ match: /^rock_[a-z0-9_]+:mine$/, one: 'mine', label: (n) => `mine ${n} times`, pace: 60, burst: 60 }),
  harvest: Object.freeze({ match: /^(?:trants_harvested:|garden_harvest:|herb_harvest:)/, one: 'harvest', label: (n) => `harvest ${n} times from trees and gardens`, pace: 60, burst: 60 }),
  make: Object.freeze({ match: /^making_recipe:/, one: 'make', label: (n) => `make ${n} things`, pace: 60, burst: 60 }),
  water_trees: Object.freeze({ match: /^(?:trants_watered:|wood_tree(?:_enchanted)?:water$)/, one: 'water', label: (n) => `water trees ${n} times`, pace: 60, burst: 60 }),
  pet_trees: Object.freeze({ match: /^(?:trants_petted:|wood_tree(?:_enchanted)?:pet$)/, one: 'pet', label: (n) => `pet trees ${n} times`, pace: 60, burst: 60 }),
  pet_piggies: Object.freeze({ match: /^npc_piggy:pet$/, one: 'pet', label: (n) => `pet Piggies ${n} times`, pace: 60, burst: 60 }),
  milk_butterflies: Object.freeze({ match: /^npc_butterfly:milk$/, one: 'milk', label: (n) => `milk Butterflies ${n} times`, pace: 60, burst: 60 }),
  dig: Object.freeze({ match: /^soil_dug:/, one: 'dig', amount: 'event', label: (n) => `dig up ${n} lumps of earth or loam`, pace: 120, burst: 120 }),
  donate: Object.freeze({ match: /^shrines_donated:/, one: 'donate', label: (n) => `donate at a shrine ${n} times`, pace: 30, burst: 30 }),
});

const give = (cls, one, many) => Object.freeze({ cls, one, many });
const items = (...rows) => Object.freeze(rows.map(([c, n]) => Object.freeze({ c, n })));

/**
 * The pool (ours): 19 requests, one or two per Giant, in that Giant's line of work. `per` is one
 * active member's share (requestTarget scales it), `give` a class to bring (the ledger takes it) or
 * `act` a verb from REQUEST_ACTS. Rewards to every contributor: `favor` with the request's Giant,
 * `mood`, and `items` by mail (upgrade materials, or the Giant's own sort of thing). No money anywhere.
 * #1548 (Austin 2026-12-18): every `per` doubled, with each member's share capped for the week's
 * first 12 hours (ours, as street projects cap a phase: hall_goals.go reqCap).
 * I555 (Austin Option A, 2026-12-20): every `per` scaled 1.25x further (2.5x original, e.g. 120
 * Beers at 12 active members) and the per-member share cap adapts to active group size.
 */
export const REQUEST_POOL = Object.freeze([
  { id: 'alph_make', giant: 'alph', act: 'make', per: 15, items: items(['plank', 6]) },
  { id: 'alph_planks', giant: 'alph', give: give('plank', 'Plank', 'Planks'), per: 25, items: items(['board', 2]) },
  { id: 'cosma_bubbles', giant: 'cosma', give: give('plain_bubble', 'Plain Bubble', 'Plain Bubbles'), per: 38, items: items(['plank', 4], ['board', 1]) },
  { id: 'cosma_butterflies', giant: 'cosma', act: 'milk_butterflies', per: 13, items: items(['milk_butterfly', 4]) },
  { id: 'friendly_beer', giant: 'friendly', give: give('beer', 'Beer', 'Beers'), per: 10, items: items(['board', 2]) },
  { id: 'grendaline_water', giant: 'grendaline', act: 'water_trees', per: 25, items: items(['plank', 6]) },
  { id: 'humbaba_piggies', giant: 'humbaba', act: 'pet_piggies', per: 15, items: items(['meat', 4]) },
  { id: 'humbaba_meat', giant: 'humbaba', give: give('meat', 'Meat', 'Meats'), per: 15, items: items(['board', 2]) },
  { id: 'lem_paper', giant: 'lem', give: give('paper', 'Sheet of Paper', 'Sheets of Paper'), per: 25, items: items(['plank', 4], ['board', 1]) },
  { id: 'mab_harvest', giant: 'mab', act: 'harvest', per: 30, items: items(['grain', 10]) },
  { id: 'mab_grain', giant: 'mab', give: give('grain', 'Grain', 'Grains'), per: 38, items: items(['plank', 6]) },
  { id: 'pot_eggs', giant: 'pot', give: give('egg_plain', 'Egg', 'Eggs'), per: 15, items: items(['board', 2]) },
  { id: 'pot_cheese', giant: 'pot', give: give('cheese', 'Cheese', 'Cheeses'), per: 8, items: items(['plank', 4], ['board', 1]) },
  { id: 'spriggan_pet', giant: 'spriggan', act: 'pet_trees', per: 25, items: items(['plank', 6]) },
  { id: 'spriggan_cherries', giant: 'spriggan', give: give('cherry', 'Cherry', 'Cherries'), per: 50, items: items(['board', 2]) },
  { id: 'tii_shrines', giant: 'tii', act: 'donate', per: 8, items: items(['pinch_of_salt', 6]) },
  { id: 'tii_salt', giant: 'tii', give: give('pinch_of_salt', 'Pinch of Salt', 'Pinches of Salt'), per: 20, items: items(['plank', 6]) },
  { id: 'zille_mine', giant: 'zille', act: 'mine', per: 100, items: items(['grade_aa_earth_block', 1]) },
  { id: 'zille_dig', giant: 'zille', act: 'dig', per: 38, items: items(['plank', 4], ['board', 1]) },
].map((r) => Object.freeze({ favor: 25, mood: 30, ...r })));

export const REQUEST_BY_ID = Object.freeze(Object.fromEntries(REQUEST_POOL.map((r) => [r.id, r])));

/** A request is sized for 2 to 12 active members (a group of one still has a week's work for two). */
export const REQUEST_MEMBERS = Object.freeze({ min: 2, max: 12 });

/** How long a member counts as active for sizing: seen at the hall's goals in the last two real weeks. */
export const ACTIVE_MS = 14 * 24 * 3600 * 1000;

/** The goal for `active` members. */
export function requestTarget(def, active = 1) {
  const n = Math.max(REQUEST_MEMBERS.min, Math.min(REQUEST_MEMBERS.max, Math.floor(Number(active) || 0)));
  return Math.max(1, Math.round((Number(def?.per) || 1) * n));
}

/**
 * I555 / #1739 (I735, Austin Option A 2026-12-22): adaptive per-member share cap percentage by
 * active group member count. Solo halls (<= 1) are uncapped (0) so they never wait 12 hours; small
 * groups get wider shares so they can finish without stalling; 8+ active groups cap at 15%
 * (matches hall_goals.go).
 */
export function requestCapPercent(active = 1) {
  const m = Math.floor(Number(active) || 0);
  if (m <= 1) return 0;
  if (m === 2) return 65;
  if (m === 3) return 50;
  if (m === 4) return 40;
  if (m <= 7) return 30;
  return 15;
}

/** Adaptive per-member share cap for `target` and `active` members (0 when uncapped or target < 4). */
export function requestCapMax(target, active = 1) {
  const t = Math.floor(Number(target) || 0);
  const pct = requestCapPercent(active);
  if (t < 4 || pct <= 0 || pct >= 100) return 0;
  return Math.min(t, Math.max(1, Math.ceil((t * pct) / 100)));
}

/**
 * #1548 / I555: a member's share of the week's request while the cap holds ({ cap, left, used, liftsAt }),
 * or null (no cap, or it has lifted: the server's hall_goals.go reqCap says which in its answer).
 */
export function requestCap(req, now = Date.now()) {
  if (!req || req.done || !(req.cap > 0) || !(req.capLiftsAt > now)) return null;
  const left = Math.max(0, Math.min(req.cap, req.capLeft));
  return { cap: req.cap, left, used: req.cap - left, liftsAt: req.capLiftsAt };
}

/** #1548: the request window's share line ('' with no cap): what you've given of it, or that it is full. */
export function requestCapLine(req, now = Date.now()) {
  const c = requestCap(req, now);
  if (!c) return '';
  return c.left > 0 ? HALL_GOALS_TEXT.capShare(c.used, c.cap, c.liftsAt, now) : HALL_GOALS_TEXT.capFull(c.liftsAt, now);
}

/**
 * The give form's range: at most what you have, 500 a give (hall_goals.go hallGoalsGiveMax) and, while
 * the cap holds, your share left (#1548); its first value what the request still needs. full: your share is.
 */
export function giveRange(req, have, now = Date.now()) {
  const c = requestCap(req, now);
  const most = Math.min(Math.max(0, Math.floor(Number(have) || 0)), 500, c ? c.left : Infinity);
  const need = Math.max(0, (Number(req?.target) || 0) - (Number(req?.total) || 0));
  return { max: Math.max(1, most), value: Math.max(1, Math.min(most, need)), full: Boolean(c && c.left <= 0) };
}

/** A small stable hash (FNV-1a) the server's pick uses too (hall_goals.go hallGoalHash). */
export function goalHash(text) {
  let h = 0x811c9dc5;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * The week's request for a group: its chosen Giant's (one of that Giant's, by the week), else a Giant
 * by the group and the week, and one of theirs. { def, giant }.
 */
export function pickRequest(group, week, chosen = '') {
  const giant = REQUEST_GIANTS.includes(chosen) ? chosen : REQUEST_GIANTS[goalHash(`giant:${group}:${week}`) % REQUEST_GIANTS.length];
  const theirs = REQUEST_POOL.filter((r) => r.giant === giant);
  const def = theirs[goalHash(`req:${group}:${week}`) % theirs.length];
  return { def, giant };
}

/** The Giant's name ("Tii"). */
export const giantName = (giant) => GIANT_NAMES[String(giant || '')] || 'A Giant';

/** What a request asks, in words: "bring 40 Planks", "mine 80 times". */
export function requestAsk(def, target) {
  if (!def) return '';
  if (def.give) return `bring ${target} ${target === 1 ? def.give.one : def.give.many}`;
  return REQUEST_ACTS[def.act]?.label(target) || '';
}

/** The increments one game event makes toward request `def` (an act request), or 0. */
export function actIncrement(def, counter, amount = 1) {
  const act = REQUEST_ACTS[def?.act];
  if (!act || !act.match.test(String(counter || ''))) return 0;
  return act.amount === 'event' ? Math.max(0, Math.floor(Number(amount) || 0)) : 1;
}

/* ------------------------------------------------------------------ */
/* The mystery seed                                                     */
/* ------------------------------------------------------------------ */

/** What a mystery seed can grow into: Tiny Speck's six trants (assets/content/trants.json) and the fruit each gives. */
export const SEED_KINDS = Object.freeze({
  trant_bean: Object.freeze({ label: 'Bean Tree', fruit: 'bean_plain', one: 'Bean', many: 'Beans' }),
  trant_bubble: Object.freeze({ label: 'Bubble Tree', fruit: 'plain_bubble', one: 'Plain Bubble', many: 'Plain Bubbles' }),
  trant_egg: Object.freeze({ label: 'Egg Plant', fruit: 'egg_plain', one: 'Egg', many: 'Eggs' }),
  trant_fruit: Object.freeze({ label: 'Fruit Tree', fruit: 'cherry', one: 'Cherry', many: 'Cherries' }),
  trant_gas: Object.freeze({ label: 'Gas Plant', fruit: 'general_vapour', one: 'General Vapour', many: 'General Vapour' }),
  trant_spice: Object.freeze({ label: 'Spice Plant', fruit: 'all_spice', one: 'Allspice', many: 'Allspices' }),
});
export const SEED_KIND_IDS = Object.freeze(Object.keys(SEED_KINDS));

/** Its stages: 0 just planted, 1 to 3 growing, 4 ready to harvest. */
export const SEED_STAGES = Object.freeze(['planted', 'sprout', 'sapling', 'young', 'ready']);
export const SEED_READY = SEED_STAGES.length - 1;

/** The tending a stage needs: each once, by at least SEED_HELPERS different members (one for a group of one). */
export const SEED_TENDS = Object.freeze({
  water: Object.freeze({ label: 'Water', done: 'watered', tip: 'Give the mystery seed a drink' }),
  fertilize: Object.freeze({ label: 'Fertilize', done: 'fertilized', tip: 'Work a little compost in around it' }),
  sing: Object.freeze({ label: 'Sing to', done: 'sang to', tip: 'Sing it a song (it likes that)' }),
});
export const SEED_TEND_IDS = Object.freeze(Object.keys(SEED_TENDS));
export const SEED_HELPERS = 2;

/** The least a stage takes once it is fully tended: 20 real hours (four stages, about three and a half days). */
export const SEED_STAGE_MS = 20 * 3600 * 1000;

/** The fruit one tender's share holds: 20, 8 more for each time they tended, at most 60. */
export const SEED_SHARE = Object.freeze({ base: 20, per: 8, max: 60 });
export const seedShare = (tends) => Math.min(SEED_SHARE.max, SEED_SHARE.base + SEED_SHARE.per * Math.max(0, Math.floor(Number(tends) || 0)));

/** The kind a group's seed planted in week `week` grows into (a mystery to the players until it is ready). */
export const seedKindFor = (group, week) => SEED_KIND_IDS[goalHash(`seed:${group}:${week}`) % SEED_KIND_IDS.length];

/** How many different members a stage needs: two, or one when only one is active. */
export const seedHelpersNeeded = (active) => (Math.floor(Number(active) || 0) <= 1 ? 1 : SEED_HELPERS);

/**
 * Whether a stage's tending is done: every tend in `tends` ({ water: [uids], ... }) and at least
 * `helpers` different members among them.
 */
export function stageTended(tends, helpers = SEED_HELPERS) {
  const who = new Set();
  for (const id of SEED_TEND_IDS) {
    const list = Array.isArray(tends?.[id]) ? tends[id] : [];
    if (!list.length) return false;
    for (const u of list) who.add(Number(u));
  }
  return who.size >= helpers;
}

/**
 * The art for a seed at `stage` of `kind` (url, w and h as drawn, its foot at the bottom middle): the
 * seedling patch while just planted, then Tiny Speck's trant clips (assets/sprites/trants/frames, the
 * frames js/trant-looks.js draws street trees from): a sprout (m1), a sapling (m3), a young tree
 * (m7, bare), and at harvest the true kind full of fruit (m10).
 */
export function seedArt(stage, kind = 'trant_bean') {
  const s = Math.max(0, Math.min(SEED_READY, Math.floor(Number(stage) || 0)));
  if (s === 0) return { url: 'assets/sprites/soil/patch-seedling.webp', w: 104, h: 46 };
  // Before it is ready nobody can tell what it is: it grows as a bean tree does, the plainest-looking;
  // the true kind shows when it is ready.
  if (s < SEED_READY) return { url: `assets/sprites/trants/frames/trant_bean_${['', 'm1', 'm3', 'm7_f0'][s]}.webp`, w: 198, h: 270 };
  const k = SEED_KINDS[kind] ? kind : 'trant_bean';
  const [w, h] = SEED_READY_SIZE[k];
  return { url: `assets/sprites/trants/frames/${k}_m10.webp`, w, h };
}

/** Each kind's full-grown frame (px). */
const SEED_READY_SIZE = Object.freeze({ trant_bean: [198, 270], trant_bubble: [167, 277], trant_egg: [296, 278], trant_fruit: [271, 249], trant_gas: [276, 258], trant_spice: [318, 250] });

/** The empty seed plot (a dug patch) where a group with a Community Garden plants its seed. */
export const SEED_PLOT_ART = Object.freeze({ url: 'assets/sprites/soil/patch-dug.webp', w: 115, h: 32 });

/** The request board: Tiny Speck's notice board, its eleven frames filling up with notes as the request does. */
export function boardArt(total, target, done = false) {
  const f = done ? 10 : Math.max(0, Math.min(10, Math.floor((10 * Math.max(0, Number(total) || 0)) / Math.max(1, Number(target) || 1))));
  return { url: `assets/sprites/street-furniture/notice-board-m${f}.webp`, w: 212, h: 147, frame: f };
}

/* ------------------------------------------------------------------ */
/* Places on the hall streets                                           */
/* ------------------------------------------------------------------ */

/**
 * Where the request board and the seed stand on each hall street (world px, x the middle, y near
 * the floor; the feature finds the walk line). Ours: the board beside the charter wall, the seed by
 * the Community Garden's bed. For the halls laid by hand (692, 697) the places are picked on their
 * streets; for the eight laid from a template, from their layout's charter and garden.
 */
export const GOAL_PLACES_BY_HAND = Object.freeze({
  // 692's seed 50 px further out (it stood at 1850, its crown over the street's planned garden bed at 1554).
  692: Object.freeze({ board: Object.freeze({ x: -1130, y: -258 }), seed: Object.freeze({ x: 1900, y: -55 }) }),
  // 697's seed between the street's planned Mining rock past the shrine and its planned garden (it stood at 1560,
  // between the Library and the shrine: its crown over both); its board 30 px toward the charter (it stood at -120,
  // 8 px from the planned rock at -308).
  697: Object.freeze({ board: Object.freeze({ x: -90, y: -96 }), seed: Object.freeze({ x: 2450, y: -30 }) }),
});

/**
 * A template hall's places from its layout ({ charter, garden }): the board where its template names it
 * (layout.board: meadow-1, whose charter stands where the board stood), else 232 px from the charter (or
 * beside the hut if crowded); the seed where its template names it (layout.seed), else past the bed.
 */
export function goalPlacesFrom(layout) {
  if (!layout?.charter || !layout?.garden) return null;
  const side = layout.charter.x > (layout.hut?.x ?? 0) ? 1 : -1;
  const bedW = (Number(layout.garden.cols) || 4) * 50;
  // 232: group-hall-template.js HALL_REQUEST_FROM_CHARTER (the charter and the board 24 px apart; it was 220).
  let boardX = layout.board ? layout.board.x : layout.charter.x + side * 232;
  let boardY = layout.board ? layout.board.y : layout.charter.y;
  // #1144: a board crowding the bookcase or the mining rocks stands on the hut's other side.
  if (!layout.board && layout.hut && ((layout.bookcase && Math.abs(boardX - layout.bookcase.x) < 200) || (layout.mine && Math.abs(boardX - layout.mine.x) < 410))) {
    boardX = layout.hut.x - side * 490;
    boardY = layout.hut.y;
  }
  return {
    board: { x: boardX, y: boardY },
    // The template's own spot for the seed (its crown 24 px clear of the bed, the rocks and the board), else past the bed.
    seed: layout.seed ? { x: layout.seed.x, y: layout.seed.y } : { x: layout.garden.x + bedW / 2 + 110, y: layout.garden.y },
  };
}

/* ------------------------------------------------------------------ */
/* Words                                                                */
/* ------------------------------------------------------------------ */

export const HALL_GOALS_TEXT = Object.freeze({
  board: "Giant's Request",
  boardSub: (giant) => `${giantName(giant)} asks something of this hall`,
  read: 'read',
  contribute: 'Help',
  title: (giant) => `${giantName(giant)}'s Request`,
  ask: (giant, what) => `${giantName(giant)} asks this hall to ${what} this week.`,
  progress: (total, target) => `${Math.min(total, target)} of ${target}`,
  helpers: 'Who helped',
  nobody: 'Nobody has helped yet. Be the first!',
  done: (giant) => `Done! ${giantName(giant)} is pleased with this hall.`,
  doneReward: 'Everyone who helped got some favor, mood and a few things by mail.',
  // hallux: the week's request ends with the week; said so, so "this week" and "in 8 hours" agree.
  ends: (when) => `This week's request ends ${when}, and a new one comes then.`,
  // hallux: what fulfilling it brings, said before it is done (the server's hall_goals.go reward).
  reward: (giant) => `Fulfill it and everyone who helped gets favor with ${giantName(giant)}, some mood and a few things by mail.`,
  fulfilled: (n) => `Requests fulfilled: ${n}`,
  // #1548: a member's share for the week's first 12 hours (street projects' words, js/street-jobs-mp.js reqCapHint).
  capShare: (used, cap, liftsAt, now = Date.now()) => `Your share of this request: ${used} of ${cap} so far. The limit lifts in ${capLiftWaitText(liftsAt, now)} so others can join in.`,
  capFull: (liftsAt, now = Date.now()) => `You have reached your share of this request so others can join in. The limit lifts in ${capLiftWaitText(liftsAt, now)}.`,
  give: (one) => `Bring ${one}`,
  giveHow: 'How many?',
  giveNone: (many) => `You have no ${many} with you.`,
  gave: (n, one, many) => `You brought ${n} ${n === 1 ? one : many} for the request.`,
  counted: (n) => `${n} counted toward the hall's request.`,
  actHow: (what) => `Go and ${what}: every time counts while this week's request is open.`,
  members: 'Only members of the group can help with its request.',
  solo: "Group halls' requests are in the online game.",
  rewardTitle: "Request fulfilled!",
  rewardBody: (giant, group = '') => `${giantName(giant)}'s request for ${group || 'your hall'} is done.`,
  rewardMail: 'A few things are on their way to your mailbox.',
  seed: 'Mystery Seed',
  seedSub: (stage) => ({ planted: 'Just planted', sprout: 'A little sprout', sapling: 'A sapling', young: 'A young tree', ready: 'Ready to harvest' })[SEED_STAGES[stage]] || '',
  seedPlot: 'Seed plot',
  seedPlotSub: 'Plant the group\'s mystery seed here',
  plant: 'Plant',
  planted: 'You planted the mystery seed. Everyone in the group can tend it.',
  plantedWeek: 'Your group has planted its seed this week. Another can go in next week.',
  needGarden: 'Your group needs its Community Garden built first.',
  tended: (verb) => `You ${verb} the mystery seed.`,
  tendedAlready: (verb) => `You already ${verb} it at this stage. Someone else can.`,
  stageNeeds: (left, helpers) => `It still needs: ${left.join(', ')}${helpers > 1 ? ` (from at least ${helpers} different members)` : ''}.`,
  stageWait: (when) => `It's had all it needs for now and will grow ${when} (real time).`,
  grew: (stage, group = '') => `${group ? `The mystery seed for ${group}` : 'The mystery seed'} grew: ${stageWord(stage)}.`,
  harvest: 'Harvest',
  harvested: (label) => `The ${label} is harvested! Everyone who tended it gets a share.`,
  share: (n, one, many, group = '') => `Your share${group ? ` from ${group}` : ''}: ${n} ${n === 1 ? one : many}, on the way by mail.`,
  notTender: 'Only members who tended it share the harvest. Tend the next one!',
  seedHelpers: 'Tended by',
  groupCard: "This week's request",
  groupSeed: 'Mystery seed',
  // #1357: Member Notes on the Group Hall Bulletin Board.
  bulletinTitle: 'Group Bulletin Board',
  noActiveRequest: "No Giant's Request is active right now. Check back next week, or leave a note for your group below.",
  notesHeading: 'Member Notes',
  notesEmpty: 'No member notes pinned yet. Post a quick hello, event reminder, or supply request for your group.',
  notesPlaceholder: 'Write a short note for your group...',
  notesPost: 'Post note',
  notesDelete: 'Delete',
  notesPosted: 'Note pinned to the bulletin board.',
  notesDeleted: 'Note removed from the bulletin board.',
  notesFull: 'The bulletin board is full (20 notes). Remove an older note first.',
  notesEmptyError: 'Write a short note before posting it.',
  notesFailed: "Couldn't reach the bulletin board right now. Try again in a moment.",
  notesCount: (n, max) => `${n} of ${max} notes`,
  // #1454 (I521) / #1465 (I529): Group Hall Governance & General Member Voting on the Bulletin Board.
  tabBulletin: 'Bulletin',
  tabVotes: 'Motions & Votes',
  tabVotesOpen: (n) => `Motions & Votes (${n})`,
  voteOpenFlag: (n) => (Number(n) === 1 ? 'Vote open' : `${Number(n) || 0} votes open`),
  votesVerb: (n) => (Number(n) === 1 ? 'Vote (1 open)' : `Votes (${Number(n) || 0} open)`),
  motionsOpenHeading: 'Open Motions',
  motionsPastHeading: 'Past Decisions',
  motionsEmpty: 'No open votes right now. Propose a motion below so your group can decide together.',
  motionsPastEmpty: 'No closed votes yet.',
  motionsProposeHeading: 'Propose a Motion',
  motionsTitleLabel: 'Motion title',
  motionsTitlePlaceholder: 'What should the group decide?',
  motionsBodyLabel: 'Details (optional)',
  motionsBodyPlaceholder: 'Add context or background for members...',
  motionsOptionsLabel: 'Choices (2 to 5)',
  motionsOptionPlaceholder: (n) => `Choice ${n}`,
  motionsAddOption: '+ Add option',
  motionsRemoveOption: 'Remove',
  motionsDurationLabel: 'Deadline',
  motionsDurationOption: (h) => ({ 0: 'No deadline', 24: '24 hours', 72: '3 days', 168: '7 days', 336: '14 days' })[Number(h)] || 'No deadline',
  motionsStartVote: 'Start vote',
  motionsCloseVote: 'End vote', // #1694: "Close vote" read as the window's own Close
  motionsDelete: 'Delete',
  motionsCreated: 'Motion posted for group voting.',
  motionsVoted: 'Your vote has been recorded.',
  motionsClosed: 'Vote closed and moved to Past Decisions.',
  motionsDeleted: 'Motion removed from the board.',
  motionsTitleError: 'Give your motion a short title before starting a vote.',
  motionsOptionsError: 'Provide between 2 and 5 distinct choices.',
  motionsFull: 'This hall already has 20 motions on the board. Delete an older motion first.',
  motionsOpenFull: 'This hall already has 5 open votes. Close an open vote before starting another.',
  motionsFailed: "Couldn't reach hall motions right now. Try again in a moment.",
  motionsYourVote: 'Your vote',
  motionsVotesCount: (n) => `${Number(n) || 0} ${Number(n) === 1 ? 'vote' : 'votes'}`,
  motionsClosesIn: (when) => `Closes ${when}`,
  motionsClosedAt: (when) => `Closed ${when}`,
  motionsNoVotes: 'Closed with no votes',
  // I886: a vote where members can pick more than one.
  motionsMultiSwitch: 'Members can pick more than one',
  motionsMultiHint: 'Pick as many as you like. Pick one again to take it back.',
  motionsMembersVoted: (n) => `${Number(n) || 0} ${Number(n) === 1 ? 'member' : 'members'} voted`,
  motionsShare: (n, of) => `${Number(n) || 0} of ${Number(of) || 0} (${Number(of) > 0 ? Math.round((100 * (Number(n) || 0)) / Number(of)) : 0}%)`,
  motionsTopPick: (label, n, of) => `Most picked: ${label} (${Number(n) || 0} of ${Number(of) || 0} members)`,
  motionsMultiTie: (labels, n, of) => `Tie: ${Array.isArray(labels) ? labels.join(', ') : String(labels || '')} (${Number(n) || 0} of ${Number(of) || 0} members each)`,
  motionsAllowMany: 'Let members pick more than one',
  motionsAllowOne: 'Let members pick only one',
  motionsNowMany: 'Members can now pick more than one.',
  motionsNowOne: 'Members can now pick only one.',
  motionsPicked: (label) => `You picked ${label}.`,
  motionsUnpicked: (label) => `You took back ${label}.`,
  motionsPassed: (label, n) => `Passed: ${label} (${Number(n) || 0} ${Number(n) === 1 ? 'vote' : 'votes'})`,
  motionsTie: (labels, n) => `Tie: ${Array.isArray(labels) ? labels.join(', ') : String(labels || '')} (${Number(n) || 0} ${Number(n) === 1 ? 'vote' : 'votes'} each)`,
});

/** #1357: limits and pure helpers for Member Notes on the Group Hall Bulletin Board. */
export const HALL_BOARD_NOTES_MAX = 20;
export const HALL_BOARD_NOTE_MAX_CHARS = 280;

/** PURE: clean a member bulletin note body (strip controls, < and > as written, collapse extra blanks, cap length). */
export function cleanHallBoardNote(raw) {
  const s = String(raw ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return Array.from(s).slice(0, HALL_BOARD_NOTE_MAX_CHARS).join('').trim();
}

/** PURE: normalize a site or demo board-notes payload. */
export function normalizeHallBoardNotes(data = {}) {
  const raw = Array.isArray(data?.notes) ? data.notes : Array.isArray(data) ? data : [];
  const notes = raw
    .map((n) => {
      const id = Math.floor(Number(n?.id) || 0);
      const body = cleanHallBoardNote(n?.body);
      if (!(id > 0) || !body) return null;
      const aid = Math.floor(Number(n?.author?.id) || 0);
      const author = { id: aid, name: String(n?.author?.name || 'Someone').slice(0, 40) };
      return {
        id,
        body,
        author,
        at: String(n?.at || ''),
        canDelete: n?.canDelete === true,
      };
    })
    .filter(Boolean)
    .slice(0, HALL_BOARD_NOTES_MAX);
  return {
    notes,
    max: Math.max(1, Math.floor(Number(data?.max) || HALL_BOARD_NOTES_MAX)),
    maxChars: Math.max(1, Math.floor(Number(data?.maxChars) || HALL_BOARD_NOTE_MAX_CHARS)),
    canPost: data?.canPost !== false,
  };
}

/** PURE: whether player `meId` (with optional `lead` officer/admin role) can remove `note`. */
export function canDeleteHallBoardNote(note, meId, lead = false) {
  if (!note) return false;
  if (note.canDelete === true) return true;
  if (lead === true) return true;
  const me = Math.floor(Number(meId) || 0);
  return me > 0 && Math.floor(Number(note.author?.id) || 0) === me;
}

/** #1454 (I521): limits and pure helpers for Group Hall Motions & Votes on the Bulletin Board. */
export const HALL_MOTIONS_MAX = 20;
export const HALL_MOTIONS_OPEN_MAX = 5;
export const HALL_MOTION_TITLE_MAX = 120;
export const HALL_MOTION_BODY_MAX = 500;
export const HALL_MOTION_OPTION_MAX = 80;
export const HALL_MOTION_OPTIONS_MIN = 2;
export const HALL_MOTION_OPTIONS_MAX = 5;
export const HALL_MOTION_DURATIONS = Object.freeze([0, 24, 72, 168, 336]);

function cleanSingleLine(raw, maxChars) {
  const s = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(s).slice(0, maxChars).join('').trim();
}

/** PURE: clean a motion title (single line, stripped, capped at HALL_MOTION_TITLE_MAX). */
export function cleanHallMotionTitle(raw) {
  return cleanSingleLine(raw, HALL_MOTION_TITLE_MAX);
}

/** PURE: clean a motion details body (multiline, stripped, capped at HALL_MOTION_BODY_MAX). */
export function cleanHallMotionBody(raw) {
  const s = String(raw ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return Array.from(s).slice(0, HALL_MOTION_BODY_MAX).join('').trim();
}

/** PURE: clean ballot options (strip, drop blanks, case-insensitively deduplicate preserving order, cap at 5). */
export function cleanHallMotionOptions(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    const clean = cleanSingleLine(item, HALL_MOTION_OPTION_MAX);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= HALL_MOTION_OPTIONS_MAX) break;
  }
  return out;
}

/** PURE: normalize a site or demo hall-motions payload. */
export function normalizeHallMotions(data = {}, now = Date.now()) {
  const raw = Array.isArray(data?.motions) ? data.motions : Array.isArray(data) ? data : [];
  const motions = raw
    .map((m) => {
      const id = Math.floor(Number(m?.id) || 0);
      const title = cleanHallMotionTitle(m?.title);
      const options = cleanHallMotionOptions(m?.options);
      if (!(id > 0) || !title || options.length < HALL_MOTION_OPTIONS_MIN) return null;
      const body = cleanHallMotionBody(m?.body);
      const tallies = options.map((_, i) => Math.max(0, Math.floor(Number(m?.tallies?.[i]) || 0)));
      const totalVotes = tallies.reduce((sum, n) => sum + n, 0);
      const rawVote = m?.myVote;
      const parsedVote = rawVote !== null && rawVote !== undefined && rawVote !== '' ? Number(rawVote) : NaN;
      const myVote = Number.isInteger(parsedVote) && parsedVote >= 0 && parsedVote < options.length ? parsedVote : null;
      // I886: a vote that takes several counts the members who voted apart from the picks they made.
      const multi = m?.multi === true;
      const myVotes = multi
        ? [...new Set((Array.isArray(m?.myVotes) ? m.myVotes : []).map(Number))].filter((n) => Number.isInteger(n) && n >= 0 && n < options.length).sort((a, b) => a - b)
        : myVote !== null ? [myVote] : [];
      const voters = multi ? Math.max(...tallies, Math.floor(Number(m?.voters) || 0)) : totalVotes;
      const closesAt = m?.closesAt ? String(m.closesAt) : null;
      const closesMs = closesAt ? Date.parse(closesAt) : NaN;
      const isOpen = m?.status === 'open' && (!Number.isFinite(closesMs) || closesMs > now);
      const closedAt = m?.closedAt ? String(m.closedAt) : !isOpen && closesAt ? closesAt : null;
      const aid = Math.floor(Number(m?.author?.id) || 0);
      const author = { id: aid, name: String(m?.author?.name || 'Someone').slice(0, 40) };
      const cbid = Math.floor(Number(m?.closedBy?.id) || 0);
      const closedBy = cbid > 0 ? { id: cbid, name: String(m?.closedBy?.name || 'Someone').slice(0, 40) } : null;
      return {
        id,
        title,
        body,
        options,
        tallies,
        totalVotes,
        myVote,
        multi,
        voters,
        myVotes,
        status: isOpen ? 'open' : 'closed',
        author,
        at: String(m?.at || ''),
        closesAt,
        closedAt,
        closedBy,
        canClose: isOpen && m?.canClose === true,
        canSetMulti: isOpen && totalVotes === 0 && m?.canSetMulti === true,
        canDelete: m?.canDelete === true,
      };
    })
    .filter(Boolean)
    .slice(0, HALL_MOTIONS_MAX);
  const openCount = motions.filter((m) => m.status === 'open').length;
  return {
    motions,
    openCount,
    max: Math.max(1, Math.floor(Number(data?.max) || HALL_MOTIONS_MAX)),
    maxOpen: Math.max(1, Math.floor(Number(data?.maxOpen) || HALL_MOTIONS_OPEN_MAX)),
    maxTitleChars: Math.max(1, Math.floor(Number(data?.maxTitleChars) || HALL_MOTION_TITLE_MAX)),
    maxBodyChars: Math.max(1, Math.floor(Number(data?.maxBodyChars) || HALL_MOTION_BODY_MAX)),
    maxOptionChars: Math.max(1, Math.floor(Number(data?.maxOptionChars) || HALL_MOTION_OPTION_MAX)),
    maxOptions: Math.max(HALL_MOTION_OPTIONS_MIN, Math.floor(Number(data?.maxOptions) || HALL_MOTION_OPTIONS_MAX)),
    canPropose: data?.canPropose !== false,
    canMulti: data?.canMulti === true,
  };
}

/** PURE: compute the outcome summary for a motion (winner, tie, or no votes). */
export function hallMotionResultSummary(motion) {
  const options = Array.isArray(motion?.options) ? motion.options : [];
  const tallies = options.map((_, i) => Math.max(0, Math.floor(Number(motion?.tallies?.[i]) || 0)));
  const totalVotes = tallies.reduce((sum, n) => sum + n, 0);
  const topVotes = tallies.reduce((max, n) => (n > max ? n : max), 0);
  if (totalVotes <= 0 || topVotes <= 0) {
    return { kind: 'none', winners: [], topVotes: 0, totalVotes: 0, text: HALL_GOALS_TEXT.motionsNoVotes };
  }
  const winners = [];
  for (let i = 0; i < options.length; i += 1) {
    if (tallies[i] === topVotes) winners.push({ index: i, label: options[i], votes: topVotes });
  }
  if (winners.length === 1) {
    return {
      kind: 'winner',
      winners,
      topVotes,
      totalVotes,
      text: motion?.multi ? HALL_GOALS_TEXT.motionsTopPick(winners[0].label, topVotes, motion.voters) : HALL_GOALS_TEXT.motionsPassed(winners[0].label, topVotes),
    };
  }
  return {
    kind: 'tie',
    winners,
    topVotes,
    totalVotes,
    text: motion?.multi ? HALL_GOALS_TEXT.motionsMultiTie(winners.map((w) => w.label), topVotes, motion.voters) : HALL_GOALS_TEXT.motionsTie(winners.map((w) => w.label), topVotes),
  };
}

const stageWord = (stage) => ({ 1: 'a little sprout', 2: 'a sapling', 3: 'a young tree', 4: 'ready to harvest' })[stage] || 'planted';

/** "in 3 hours", "in 25 minutes", "soon". */
export function inWords(ms) {
  const m = Math.round(Math.max(0, Number(ms) || 0) / 60000);
  if (m < 1) return 'soon';
  if (m < 90) return `in ${m} minute${m === 1 ? '' : 's'}`;
  const h = Math.round(m / 60);
  if (h < 36) return `in ${h} hours`;
  return `in ${Math.round(h / 24)} days`;
}

/** The tends a seed's current stage still needs, in words ("Water", "Sing to"). */
export function tendsLeft(tends) {
  return SEED_TEND_IDS.filter((id) => !(Array.isArray(tends?.[id]) && tends[id].length)).map((id) => SEED_TENDS[id].label);
}

/* ------------------------------------------------------------------ */
/* The server's answer, normalized                                      */
/* ------------------------------------------------------------------ */

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const people = (list) => (Array.isArray(list) ? list : []).map((p) => ({ id: num(p?.id), name: String(p?.name || 'Someone').slice(0, 40), n: num(p?.n) })).filter((p) => p.id > 0);

/** A hall_goals answer as the board and the group card read it (unknown fields dropped). */
export function goalsFrom(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const r = msg.req && typeof msg.req === 'object' ? msg.req : null;
  const def = r ? REQUEST_BY_ID[String(r.id || '')] : null;
  const s = msg.seed && typeof msg.seed === 'object' ? msg.seed : null;
  return {
    on: msg.on !== false,
    group: num(msg.group),
    job: String(msg.job || ''),
    week: { n: num(msg.week?.n), start: num(msg.week?.start), end: num(msg.week?.end) },
    fulfilled: num(msg.fulfilled),
    active: Math.max(1, num(msg.active)),
    req: def ? {
      id: def.id,
      def,
      giant: REQUEST_GIANTS.includes(r.giant) ? r.giant : def.giant,
      target: Math.max(1, num(r.target)),
      total: num(r.total),
      mine: num(r.mine),
      done: num(r.done),
      ...(num(r.cap) > 0 ? { cap: num(r.cap), capLeft: Math.max(0, Math.min(num(r.cap), num(r.capLeft))), capLiftsAt: num(r.capLiftsAt) } : {}),
      by: people(r.by).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)),
    } : null,
    seed: s ? {
      stage: Math.max(0, Math.min(SEED_READY, num(s.stage))),
      kind: SEED_KINDS[s.kind] ? s.kind : '',
      planted: num(s.planted),
      stageAt: num(s.stageAt),
      growAt: num(s.growAt),
      helpers: Math.max(1, num(s.helpers) || SEED_HELPERS),
      tends: Object.fromEntries(SEED_TEND_IDS.map((id) => [id, (Array.isArray(s.tends?.[id]) ? s.tends[id] : []).map(num).filter((u) => u > 0)])),
      by: people(s.by),
      harvested: num(s.harvested),
    } : null,
    canPlant: msg.canPlant === true,
    garden: msg.garden === true,
    plantedWeek: msg.plantedWeek === true,
  };
}
