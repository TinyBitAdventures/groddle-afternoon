/** Official Glitch quoin types and their persistent daily economy. */

import { noteCurrants } from './currants-note.js?v=413baa0a';
import { energyMax, gainMetabolic, metabolicGain, moodMax } from './metabolics.js?v=48f784bf';
import { grantMoodXp } from './mood-xp.js?v=ef83f02b';
import { QUOIN_COIN_COUNTS, QUOIN_SPOTS } from './quoin-spots-data.js?v=f23a39a6';
import { PICTURE_QUOIN_COINS, PICTURE_QUOIN_SPOTS } from './quoin-picture-spots-data.js?v=5f570c49';
import { footageQuoinRow } from './quoin-footage-spots.js?v=9a678742';

export const DEFAULT_DAILY_QUOIN_LIMIT = 100;
export const QUOIN_SHEET = Object.freeze({
  url: 'assets/sprites/quoin__x1_1_x1_2_x1_3_x1_4_x1_5_x1_6_x1_7_x1_8_png_1354829599.webp',
  frameWidth: 40,
  frameHeight: 45,
  columns: 24,
  rows: 8,
});

export const QUOIN_TYPES = Object.freeze({
  xp: Object.freeze({ id: 'xp', row: 0, label: 'iMG', baseAmount: 5, color: 0xb887df }),
  mood: Object.freeze({ id: 'mood', row: 1, label: 'mood', baseAmount: 10, color: 0x86c83d }),
  energy: Object.freeze({ id: 'energy', row: 2, label: 'energy', baseAmount: 12, color: 0xa6dd49 }),
  currants: Object.freeze({ id: 'currants', row: 3, label: 'currants', baseAmount: 7, color: 0xb88934 }),
  mystery: Object.freeze({ id: 'mystery', row: 4, label: 'mystery', baseAmount: 0, color: 0x8270c3 }),
  favor: Object.freeze({ id: 'favor', row: 5, label: 'favor', baseAmount: 5, color: 0xd26791 }),
  time: Object.freeze({ id: 'time', row: 6, label: 'study acceleration', baseAmount: 15, color: 0xa8dbe8 }),
  qurazy: Object.freeze({ id: 'qurazy', row: 7, label: 'qurazy iMG', baseAmount: 0, color: 0xf0f3f2 }),
});

// Exact level-indexed rewards from GameServerJS config_base.js.
export const QURAZY_REWARDS = Object.freeze([
  10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 65, 75, 85, 95, 105,
  117, 129, 141, 153, 165, 180, 195, 210, 225, 240, 255, 270, 285,
  300, 315, 335, 355, 375, 395, 415, 435, 455, 475, 495, 515, 535,
  555, 575, 595, 615, 635, 655, 675, 695, 715, 735, 755, 775, 795,
  815, 835, 855, 875, 895, 915,
]);

/** config_base.js 165-177: the Giants a favor quoin for 'all' credits. */
export const FAVOR_GIANT_IDS = Object.freeze(['alph', 'cosma', 'friendly', 'grendaline', 'humbaba', 'lem', 'mab', 'pot', 'spriggan', 'ti', 'zille']);

/**
 * Touching a quoin. Quoins were taken on the server, by collision: quoin.js
 * onPlayerCollision 156 runs when the player's box overlaps the quoin
 * (GameServerJS items/quoin.js). The player's box is w 59 x h 112 over the
 * feet, "hardcoded values matching the client" (GameServerJS
 * players/player.js 62-64), times the avatar's scale. The quoin's side is in
 * Tiny Speck's engine, which is not public; quoin.js sets no hit box of its
 * own, so the box is the coin the player sees: the drawn coin of the 1x sheet
 * (QUOIN_SHEET, measured with its propeller: about 26 x 28 px of each 40 x 45
 * frame, the Qurazy quoin 38 x 36; tools/quoin-art/frames.json), centred on
 * the quoin's (x, y) as the remake draws it.
 *
 * Player report 32 (2026-11-01): a quoin level with the avatar's head was
 * only taken by jumping into it (a 44 px circle 28 px over the feet). It was
 * then given Eleven Giants' guess of a 60 x 60 box over the quoin's bottom
 * (eleven-server src/model/Player.js handleCollision 736, "default radius
 * 60px"), which reached 60 px either side and 36 px under a quoin, so the
 * avatar caught every quoin nearby and no jump cleared one at standing height
 * (player report 37). With the coin's own box a quoin at head height (92 px up)
 * is still taken walking, one 126 px up takes a hop, and one at standing
 * height (58 px up) is avoided by jumping over it.
 */
export const QUOIN_TOUCH = Object.freeze({ playerW: 59, playerH: 112, coinW: 26, coinH: 28, qurazyW: 38, qurazyH: 36 });

const SWEPT_STEP_MAX = 350;

/**
 * Whether the avatar standing (or jumping) with its feet at (x, feetY) touches quoin q (its centre x, y; typeId for the Qurazy quoin).
 * The same test runs everywhere a quoin is (ticket 37 follow-up): items/quoin.js onPlayerCollision 156-159 is one
 * function for streets, games, races, Rainbow Run and the Paradise locations, against the one player box.
 * `coinW`/`coinH` give the drawn size of a pickup that is not on the quoin sheet (the Paradise stars).
 * #1931: when `prevX`/`prevY` are given for a continuous step (<= SWEPT_STEP_MAX px, ignoring teleports),
 * sweeps the segment from (prevX, prevY) to (x, feetY) against the combined AABB so Spinach speed bursts
 * or low-FPS frames never tunnel past a quoin while preserving jump-over clearance.
 */
export function quoinTouches(q, x, feetY, { scale = 1, quoinScale = 1, coinW: drawnW = 0, coinH: drawnH = 0, prevX = null, prevY = null } = {}) {
  if (!q || !Number.isFinite(q.x) || !Number.isFinite(q.y)) return false;
  const s = scale > 0 ? scale : 1;
  const k = quoinScale > 0 ? quoinScale : 1;
  const big = q.typeId === 'qurazy';
  const coinW = drawnW > 0 ? drawnW : (big ? QUOIN_TOUCH.qurazyW : QUOIN_TOUCH.coinW) * k;
  const coinH = drawnH > 0 ? drawnH : (big ? QUOIN_TOUCH.qurazyH : QUOIN_TOUCH.coinH) * k;
  const halfPlayerH = (QUOIN_TOUCH.playerH * s) / 2;
  const hx = (coinW + QUOIN_TOUCH.playerW * s) / 2;
  const hy = (coinH + QUOIN_TOUCH.playerH * s) / 2;
  const x1 = x - q.x;
  const y1 = feetY - halfPlayerH - q.y;
  if (Math.abs(x1) < hx && Math.abs(y1) < hy) return true;
  if (!Number.isFinite(prevX) || !Number.isFinite(prevY)) return false;
  const dx = x - prevX;
  const dy = feetY - prevY;
  if ((dx === 0 && dy === 0) || Math.hypot(dx, dy) > SWEPT_STEP_MAX) return false;
  const x0 = prevX - q.x;
  const y0 = prevY - halfPlayerH - q.y;
  let tEnter = 0;
  let tExit = 1;
  if (dx === 0) {
    if (Math.abs(x0) >= hx) return false;
  } else {
    let tx0 = (-hx - x0) / dx;
    let tx1 = (hx - x0) / dx;
    if (tx0 > tx1) [tx0, tx1] = [tx1, tx0];
    tEnter = Math.max(tEnter, tx0);
    tExit = Math.min(tExit, tx1);
    if (tEnter > tExit) return false;
  }
  if (dy === 0) {
    if (Math.abs(y0) >= hy) return false;
  } else {
    let ty0 = (-hy - y0) / dy;
    let ty1 = (hy - y0) / dy;
    if (ty0 > ty1) [ty0, ty1] = [ty1, ty0];
    tEnter = Math.max(tEnter, ty0);
    tExit = Math.min(tExit, ty1);
    if (tEnter > tExit) return false;
  }
  const tm = (tEnter + tExit) / 2;
  return Math.abs(x0 + dx * tm) < hx && Math.abs(y0 + dy * tm) < hy;
}

const STREET_SEQUENCE = Object.freeze(['xp', 'energy', 'mood', 'currants', 'mystery', 'favor', 'xp', 'time']);

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function cleanTypeCounts(seed = {}) {
  const out = {};
  for (const id of Object.keys(QUOIN_TYPES)) {
    const amount = Math.max(0, Math.floor(finite(seed?.[id], 0)));
    if (amount) out[id] = amount;
  }
  return out;
}

/** I1316: what each kind came to today. A kind collected for nothing (a full meter) stays, at 0. */
function cleanAmounts(seed = {}) {
  const out = {};
  for (const id of Object.keys(QUOIN_TYPES)) {
    const amount = seed?.[id];
    if (Number.isFinite(amount)) out[id] = Math.max(0, Math.floor(amount));
  }
  return out;
}

function stableHash(value) {
  let hash = 2166136261;
  for (const char of String(value || '')) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function quoinDailyLimitFor(upgrades = []) {
  const owned = new Set(Array.isArray(upgrades) ? upgrades : []);
  for (let tier = 5; tier >= 1; tier -= 1) {
    if (owned.has(`daily_quoin_limit_${tier}`)) return 100 + tier * 10;
  }
  return DEFAULT_DAILY_QUOIN_LIMIT;
}

export function normalizeQuoinState(seed = {}) {
  const dailyLimit = clamp(Math.floor(finite(seed?.dailyLimit, DEFAULT_DAILY_QUOIN_LIMIT)), 1, 1000);
  return {
    collectedToday: clamp(Math.floor(finite(seed?.collectedToday, 0)), 0, dailyLimit),
    dailyLimit,
    totalCollected: Math.max(0, Math.floor(finite(seed?.totalCollected, 0))),
    multiplier: clamp(finite(seed?.multiplier, 1), 1, 100),
    studyCredit: Math.max(0, Math.floor(finite(seed?.studyCredit, 0))),
    qurazyFound: Math.max(0, Math.floor(finite(seed?.qurazyFound, 0))),
    limitStreak: Math.max(0, Math.floor(finite(seed?.limitStreak, 0))),
    bestLimitStreak: Math.max(0, Math.floor(finite(seed?.bestLimitStreak, 0))),
    byType: cleanTypeCounts(seed?.byType),
    dailyByType: cleanTypeCounts(seed?.dailyByType),
    dailyAmounts: cleanAmounts(seed?.dailyAmounts),
  };
}

export function createQuoinState(seed = {}) {
  return normalizeQuoinState(seed);
}

export function qrazyRewardForLevel(level = 1) {
  const index = clamp(Math.floor(finite(level, 1)) - 1, 0, QURAZY_REWARDS.length - 1);
  return QURAZY_REWARDS[index];
}

/**
 * Stable street plan of natural quoins. G260: no natural spot is a Qurazy;
 * the Qurazy is a per-player roll on the street's marker
 * (js/qurazy.js, features/qurazy-feature.js; location.js 200-265).
 */
export function planStreetQuoins(streetTsid, count = 8) {
  const total = clamp(Math.floor(finite(count, 8)), 1, 32);
  const hash = stableHash(streetTsid);
  const offset = hash % STREET_SEQUENCE.length;
  return Array.from({ length: total }, (_, index) =>
    STREET_SEQUENCE[(offset + index) % STREET_SEQUENCE.length]
  );
}

/**
 * G271/G257: the street's quoins as players' 2012 snaps show them, or null
 * (tools/snap-placements/quoins.py, assets/content/quoin-spots.json; #885: else players' other pictures,
 * tools/quoin-spots/measure.py, quoin-picture-spots-data.js): each
 * spot's cell centre in street px and the kind its art shows, in the shape a
 * feature's quoinSpots hands game.js (exactY: no planner lift).
 */
export function measuredStreetQuoins(streetTsid) {
  const tsid = String(streetTsid || '');
  const g = tsid.startsWith('L') ? `G${tsid.slice(1)}` : tsid;
  // The Eleven snaps first; then players' other pictures of the street (#885, tools/quoin-spots/measure.py);
  // then a player's footage (G42, js/quoin-footage-spots.js: the tower corridors' dark under-floors).
  const rows = QUOIN_SPOTS[tsid] || QUOIN_SPOTS[g] || PICTURE_QUOIN_SPOTS[g] || footageQuoinRow(g)?.spots;
  if (!rows?.length) return null;
  // A kind of '' is a quoin the snaps show only as a shape (Umbra's silhouettes): its kind is hashed as elsewhere.
  return rows
    .filter((row) => Number.isFinite(row?.[0]) && Number.isFinite(row?.[1]) && row[2] !== 'qurazy')
    .map(([x, y, type]) => (QUOIN_TYPES[type] ? { x, y, type, exactY: true } : { x, y, exactY: true }));
}

/**
 * Planned quoins moved by hand into a new player's reach (after v0.79.0 re-placed Nottis's and Drifa's
 * streets): these hung over ice blocks 400 px or more over the path that only a triple jump gets onto,
 * an imagination upgrade. The planner now moves such a quoin itself, to the nearest floor a plain jump
 * reaches (street-ecology.js NEW_PLAYER_REACH_GROUPS); these keep the spots they were given by hand
 * before it did, just past the signposts, rather than the planner's (Candy Cane Lane's other one is
 * where the planner puts it). Glitch set its quoins by hand where players reach them (quoin.js
 * obey_physics false); none of these streets has a 2012 snap of its quoins.
 * { street tsid: [[planned floor x, floor y, coin x, coin y]] } (screen px; the coin's own centre,
 * exactY). tests/new-player-reach.test.js walks every street with the game's stepper.
 */
export const QUOIN_REACH_MOVES = Object.freeze({
  // Candy Cane Lane: off the ice block over its east signpost, down to the path just west of the post.
  GHF583RFVLD3IUE: Object.freeze([[4075.5, 850.5, 4169.3, 763.8]]),
  // Bright Day: off the ledge over its west signpost, down to the path just past the post.
  GHF8LE0Q0UC3QEF: Object.freeze([[130, 922.1, 454.5, 832.5]]),
  // Drooping Drift: the same ledge over its west signpost (the two streets share that ledge, line for line).
  GHFK965MT8D3G9E: Object.freeze([[124.3, 892.3, 449.3, 868.3]]),
  // Haoma (I360): off ledges near the top that neither a jump nor a wall mushroom's bounce gets to, to the nearest
  // free floor one does. Zelleri Sulbabi, Russula Involutii (two), Scarletto Fuungoo, Chattra Dileera (two).
  GIF7CEAQOJ339P2: Object.freeze([[82, 155, 176, 411]]),
  GIFGKHHCIE33LTF: Object.freeze([[2402.5, 145, 2143, 297], [742.5, 114, 735.8, 212.6]]),
  GIFTFC6OCE33DO7: Object.freeze([[2402.5, 145, 2378, 265]]),
  GIFTQPDA7H335UQ: Object.freeze([[2402.5, 145, 2057.3, 314.7], [213, 311.5, 461, 647]]),
});

/** The planned spots with QUOIN_REACH_MOVES applied (a moved one is the coin's own spot, exactY). */
function quoinsIntoReach(streetTsid, plan) {
  const moves = QUOIN_REACH_MOVES[String(streetTsid || '')];
  if (!moves) return plan;
  return plan.map((spot) => {
    const move = moves.find(([fx, fy]) => Math.abs(spot?.x - fx) < 0.1 && Math.abs(spot?.y - fy) < 0.1);
    return move ? { ...spot, x: move[2], y: move[3], exactY: true } : spot;
  });
}

/** A planned spot this close to a measured one would double it up (two coins in one place). */
export const MEASURED_QUOIN_CLEARANCE = 80;

/**
 * A street's natural quoin spots: the measured ones where the snaps show
 * them, else the planner's (`planned`, game.js placement('quoins')). The
 * snaps can miss a quoin that was grabbed before every snap, so when the
 * street's 2012 file names more (`coins`, quoin-spots.json) the planner's
 * spots top it up to that count, skipping any near a measured one; never
 * more than the file names. A street with no measured spots keeps `planned`,
 * and so does one whose population has no quoins (`count` 0: a feature's
 * private instance or an emptied street).
 */
export function streetQuoinPoints(streetTsid, planned = [], { count = null, coins = QUOIN_COIN_COUNTS[streetTsid] ?? PICTURE_QUOIN_COINS[streetTsid] ?? footageQuoinRow(streetTsid)?.coins } = {}) {
  // G42: a street measured on footage tops its count up only on the floor the footage walked (its `floor` box).
  const floor = footageQuoinRow(streetTsid)?.floor;
  const onFloor = (p) => !p || (p.x >= floor.x1 && p.x <= floor.x2 && p.y >= floor.y1 && p.y <= floor.y2);
  const reach = quoinsIntoReach(streetTsid, Array.isArray(planned) ? planned : []);
  const plan = floor ? reach.filter(onFloor) : reach;
  const measured = count === 0 ? null : measuredStreetQuoins(streetTsid);
  if (!measured) return plan;
  const target = Number.isInteger(coins) && coins > measured.length ? coins : measured.length;
  const out = measured.slice(0, target);
  for (const spot of plan) {
    if (out.length >= target) break;
    if (!Number.isFinite(spot?.x) || !Number.isFinite(spot?.y)) continue;
    // A planned spot stands on a floor; its coin hangs 58-126 px over it (spawnWorldQuoin).
    const near = measured.some((m) => Math.abs(m.x - spot.x) < MEASURED_QUOIN_CLEARANCE && Math.abs(m.y - (spot.y - 92)) < 160);
    if (!near) out.push(spot);
  }
  return out;
}

/**
 * #202 (Austin 2026-11-19): touching a quoin past the day's limit gives nothing (items/quoin.js 159
 * returns silently), and players took the quiet for a bug. The remake's own line says why, at most
 * once a minute (Glitch had no line here, only the prompt when the limit is reached). Only a
 * 'daily_limit' refusal shows it, so games, races, Rainbow Run, Paradise and Qurazy quoins, which
 * skip the limit, never do.
 */
export const QUOIN_LIMIT_NOTICE = 'Daily quoin limit reached. More next game day.';
export const QUOIN_LIMIT_NOTICE_MS = 60 * 1000;

/** PURE: is the at-the-limit notice due, given when it (or the limit prompt) last showed. */
export function quoinLimitNoticeDue(lastAt, now = Date.now()) {
  const last = Number(lastAt);
  return !Number.isFinite(last) || last <= 0 || now - last >= QUOIN_LIMIT_NOTICE_MS || now < last;
}

/** The prompt when the day's limit is reached (inc_stats.js stats_add_quoins_today 687-693). */
export function quoinLimitPrompt() {
  return {
    text: "Wowza! You've reached your limit on quoins for this game day.",
    iconButtons: false,
    timeout: 10,
    choices: [{ value: 'ok', label: 'OK' }],
  };
}

export function resetQuoinDay(state, upgrades = []) {
  const normalized = normalizeQuoinState(state);
  const hitLimit = normalized.collectedToday >= normalized.dailyLimit;
  normalized.limitStreak = hitLimit ? normalized.limitStreak + 1 : 0;
  normalized.bestLimitStreak = Math.max(normalized.bestLimitStreak, normalized.limitStreak);
  normalized.collectedToday = 0;
  normalized.dailyLimit = quoinDailyLimitFor(upgrades);
  normalized.dailyByType = {};
  normalized.dailyAmounts = {};
  Object.assign(state, normalized);
  return { hitLimit, limitStreak: state.limitStreak, dailyLimit: state.dailyLimit };
}

/**
 * Mystery quoins, reimagined (Austin 2026-10-29). The source never defined
 * their reward: items/quoin.js onPlayerCollision (156-260) works out an
 * amount and announces it, but adds a stat only for xp, mood, energy,
 * currants, favor, time and qurazy, and the client has no mystery handling.
 * Here a mystery quoin rolls one of the four basic kinds, each as likely,
 * pays that kind's normal amount and says what it turned into. Favor and
 * time never come up. It keeps the mystery art until it is grabbed, still
 * counts toward the daily limit, and shards as a mystery quoin: not at all
 * (distributeQuoinShards, quoin.js 84, goes by the quoin's own type).
 */
export const MYSTERY_QUOIN_KINDS = Object.freeze(['xp', 'mood', 'energy', 'currants']);

/** One of MYSTERY_QUOIN_KINDS, uniformly, from rng() in [0, 1). */
export function rollMysteryKind(rng = Math.random) {
  const r = clamp(finite(typeof rng === 'function' ? rng() : Math.random(), 0), 0, 0.999999999);
  return MYSTERY_QUOIN_KINDS[Math.floor(r * MYSTERY_QUOIN_KINDS.length)];
}

/**
 * The class a mystery spot pays by once it rolled `kind`: the class itself
 * when it is of that kind; else the same tier of that kind's street pair
 * (STREET_QUOIN_CLASSES: a mystery spot carries the iMG pair, so 'small
 * random xp' pays as 'small random mood', 'slow medium-large xp' as 'slow
 * medium-large mood'); '' when the class is in no pair (the kind's
 * baseAmount then applies, as for any quoin with no class).
 */
export function mysteryClassFor(className, kind) {
  const row = className ? QUOIN_CLASSES[className] : null;
  if (!row || !MYSTERY_QUOIN_KINDS.includes(kind)) return '';
  if (row.type === kind) return className;
  for (const id of MYSTERY_QUOIN_KINDS) {
    const tier = STREET_QUOIN_CLASSES[id].indexOf(className);
    if (tier >= 0) return STREET_QUOIN_CLASSES[kind][tier];
  }
  // A Baqala mystery spot pays by that kind's Baqala class (REGION_QUOIN_CLASSES).
  if (MYSTERY_QUOIN_KINDS.some((id) => BAQALA_QUOIN_CLASSES[id] === className)) return BAQALA_QUOIN_CLASSES[kind];
  return '';
}

/**
 * Credit an iMG, mood, energy or currants amount to the player and return
 * what landed: the shared reward path for a grabbed quoin and a quoin shard
 * (items/quoin.js 162-174 and 184-187 call the same stats_add_xp,
 * metabolics_add_mood / _energy and stats_add_currants).
 */
export function creditQuoinStat(pc, typeId, rawAmount, { gated = false } = {}) {
  const amount = Math.max(0, Math.round(finite(rawAmount, 0)));
  // G213: quoin.js 128-131 and 185-186 add through metabolics_add_mood / _energy,
  // which give nothing while dead or (energy) Super Pooped (js/metabolics.js).
  if (!gated && (typeId === 'energy' || typeId === 'mood') && amount > 0 && !metabolicGain(typeId).ok) return 0;
  if (typeId === 'xp' || typeId === 'qurazy') {
    pc.imagination = Math.max(0, Math.floor(finite(pc.imagination, 0)));
    pc.xp = Math.max(0, Math.floor(finite(pc.xp, 0)));
    // items/quoin.js 164, 184, 209: stats_add_xp(amount[, false]) takes the mood bonus.
    const actual = grantMoodXp(pc, amount);
    return actual;
  }
  if (typeId === 'energy' || typeId === 'mood') {
    // metabolics_add_energy / _mood cap at the tank; #156: a stat already above its tank is left
    // alone, never pushed down (js/metabolics.js gainMetabolic, G970). A caller that asked the
    // gate already asks again quietly.
    const before = Math.max(0, finite(pc[typeId], 0));
    if (!gainMetabolic(pc, typeId, amount, { quiet: gated })) return 0;
    // GSJS stats are whole numbers; ours drift by fractions, so report the
    // change in the whole numbers the HUD shows.
    return Math.floor(pc[typeId]) - Math.floor(before);
  }
  if (typeId === 'currants') {
    pc.currants = Math.max(0, Math.floor(finite(pc.currants, 0))) + amount;
    noteCurrants(pc, amount, 'quoin');
    return amount;
  }
  return 0;
}

/**
 * #156: an energy or mood reward outside the street quoin path (Paradise quoins,
 * Cloud Rings, a course's finish reward) credited the way a quoin is. Paradise
 * quoins were ordinary quoins (items/quoin.js 185-186: metabolics_add_mood /
 * _energy), capped at the player's own tank (inc_metabolics.js 386-394), so a
 * mood above 100 is never pushed down. Returns `{ actual, blocked, copy }`:
 * `blocked` is the gate's line (dead, Super Pooped; G213), and the copy reads
 * "already full" only when the stat sits at the player's real max.
 */
export function creditMetabolicReward(pc, typeId, rawAmount) {
  const amount = Math.max(0, Math.round(finite(rawAmount, 0)));
  const label = typeId === 'mood' ? 'mood' : 'energy';
  if (amount > 0) {
    const gate = metabolicGain(label);
    if (!gate.ok) return { actual: 0, blocked: gate.msg || 'blocked', copy: `+0 ${label}` };
  }
  const actual = creditQuoinStat(pc, label, amount, { gated: true });
  const top = label === 'mood' ? moodMax(pc) : energyMax(pc);
  const full = actual <= 0 && Math.floor(finite(pc[label], 0)) >= Math.floor(top);
  const copy = actual > 0
    ? `+${actual.toLocaleString()} ${label}`
    : full
      ? `${label[0].toUpperCase()}${label.slice(1)} already full`
      : `+0 ${label}`;
  return { actual, blocked: null, copy };
}

/**
 * PURE: what one grab of a quoin worth `benefit` pays this player: items/quoin.js 171-174,
 * Math.round(amount * pc.stats_get_quoin_multiplier()), for every quoin a location holds
 * (streets, games, races, Rainbow Run and Paradise alike; only Qurazy pays by level instead).
 * #560: a grant that hands out a fixed amount instead of a benefit run through this skips the
 * player's multiplier; collectQuoin and the Paradise courses both pay through it.
 */
export function quoinPay(benefit, multiplier = 1) {
  return Math.max(0, Math.round(Math.max(0, finite(benefit, 0)) * clamp(finite(multiplier, 1), 1, 100)));
}

/**
 * Apply one quoin. Qurazy quoins bypass the daily limit, matching GSJS.
 * Time quoins accelerate an active skill study through opts.accelerateStudy,
 * matching GameServerJS `skills_start_acceleration`.
 * G227: `opts.className` (a QUOIN_CLASSES name of this type) sets the
 * benefit, rolled per grab with `opts.rng`, and a class's own Giant; an
 * explicit `opts.amount` still wins, and with neither the type's baseAmount
 * applies. The multiplier scales whichever it is (quoin.js 171-174).
 * A mystery quoin resolves first (rollMysteryKind with `opts.rng`, or a
 * multiplayer `opts.resolvedType`): the result's typeId stays 'mystery' and
 * resolvedTypeId is the kind it paid.
 */
export function collectQuoin(state, typeId, pc, opts = {}) {
  const normalized = normalizeQuoinState(state);
  Object.assign(state, normalized);
  const originalType = QUOIN_TYPES[typeId] ? typeId : 'xp';
  // items/quoin.js 159: games, races, the rainbow_run instance and Paradise skip the limit
  // (opts.skipLimit); 236: those and ignore_quoin_limit places (Top of the Tree) do not count
  // toward it (opts.uncounted), while an ignore_quoin_limit place still stops at it.
  if (originalType !== 'qurazy' && !opts.skipLimit && state.collectedToday >= state.dailyLimit) {
    return { ok: false, reason: 'daily_limit', dailyCount: state.collectedToday, dailyLimit: state.dailyLimit };
  }

  // Reimagined (Austin 2026-10-29): items/quoin.js has no mystery branch, so a
  // mystery quoin turns into one of the four basic kinds (the realtime
  // server's roll when it sent one) and pays what that kind pays here.
  const resolvedType = originalType === 'mystery'
    ? (MYSTERY_QUOIN_KINDS.includes(opts.resolvedType) ? opts.resolvedType : rollMysteryKind(opts.rng))
    : originalType;
  const def = QUOIN_TYPES[resolvedType];
  const multiplier = originalType === 'qurazy' ? 1 : state.multiplier;
  const className = originalType === 'mystery' ? mysteryClassFor(opts.className, resolvedType) : opts.className;
  const classAmount = originalType === 'qurazy' ? null : quoinClassAmount(className, resolvedType, opts.rng);
  const baseAmount = originalType === 'qurazy'
    ? qrazyRewardForLevel(pc?.level)
    : Math.max(0, Math.floor(finite(opts.amount, classAmount ?? def.baseAmount)));
  const giantId = resolvedType === 'favor'
    ? String((classAmount !== null && quoinClassGiant(opts.className)) || opts.giantId || 'all').toLowerCase()
    : null;
  const amount = quoinPay(baseAmount, multiplier);
  let actual = amount;
  let acceleration = null;
  let blocked = null;

  if ((resolvedType === 'energy' || resolvedType === 'mood') && amount > 0) {
    // G213: the gain is refused (dead, Super Pooped); the quoin still counts.
    const gate = metabolicGain(resolvedType);
    if (!gate.ok) {
      actual = 0;
      blocked = gate.msg || 'blocked';
    } else {
      actual = creditQuoinStat(pc, resolvedType, amount, { gated: true });
    }
  } else if (resolvedType === 'xp' || resolvedType === 'qurazy' || resolvedType === 'energy'
    || resolvedType === 'mood' || resolvedType === 'currants') {
    actual = creditQuoinStat(pc, resolvedType, amount);
  } else if (resolvedType === 'favor') {
    const favor = opts.favor && typeof opts.favor === 'object' ? opts.favor : {};
    // stats_add_favor_points caps each Giant at its emblem target (stats_get_max_favor).
    const add = (id) => {
      // The game's stats_add_favor_points (cap plus the "collect your emblem" prompt, inc_stats.js 983-996).
      if (typeof opts.addFavor === 'function') return Number(opts.addFavor(id, amount)) || 0;
      const cap = typeof opts.favorCap === 'function' ? Number(opts.favorCap(id)) : Infinity;
      const before = Math.max(0, Math.floor(finite(favor[id], 0)));
      favor[id] = Math.min(Number.isFinite(cap) ? Math.max(before, cap) : Infinity, before + amount);
      return favor[id] - before;
    };
    if (giantId === 'all') {
      // inc_stats.js 956-961: 'all' adds to every Giant and returns the value
      // asked for, so the line reads "+N favor with all giants!" (quoin.js 191-192).
      for (const id of FAVOR_GIANT_IDS) add(id);
      actual = amount;
    } else {
      actual = add(giantId);
    }
  } else if (resolvedType === 'time') {
    acceleration = typeof opts.accelerateStudy === 'function'
      ? opts.accelerateStudy(amount)
      : { ok: false, reason: 'not_studying', applied: 0 };
    actual = Math.max(0, Math.floor(finite(acceleration?.applied, 0)));
  }

  state.totalCollected += 1;
  // A mystery quoin is counted as the kind it paid (the source keeps no per-type count).
  state.byType[resolvedType] = (state.byType[resolvedType] || 0) + 1;
  if (originalType === 'qurazy') {
    state.qurazyFound += 1;
  } else if (!opts.uncounted) {
    state.collectedToday += 1;
    state.dailyByType[resolvedType] = (state.dailyByType[resolvedType] || 0) + 1;
    // I1316: and what it really gave (js/ui/quoin-panel.js).
    state.dailyAmounts[resolvedType] = (state.dailyAmounts[resolvedType] || 0) + Math.max(0, actual);
  }

  return {
    ok: true,
    reason: 'collected',
    typeId: originalType,
    resolvedTypeId: resolvedType,
    // The benefit before the multiplier: what items/quoin.js 169 hands distributeQuoinShards.
    baseAmount,
    amount,
    actual,
    blocked,
    multiplier,
    dailyCount: state.collectedToday,
    dailyLimit: state.dailyLimit,
    // inc_stats.js 686: the quoin that makes the count equal the limit; only that one.
    hitLimit: originalType !== 'qurazy' && !opts.uncounted && state.collectedToday === state.dailyLimit,
    giantId,
    quoinClass: classAmount !== null ? className : null,
    acceleration: resolvedType === 'time' ? acceleration : null,
  };
}

/* ------------------------------------------------------------------ */
/* G216: respawn by quoin class                                         */
/* ------------------------------------------------------------------ */

/**
 * Every class_name in items/quoin.js onPropsChanged (318-662): its type and
 * respawn_time in seconds. After a grab the quoin goes unspawned and
 * onRespawn (664) brings it back respawn_time later (305), except in races,
 * games, cloudhopolis and top_of_tree; a qurazy quoin is deleted instead
 * (264).
 *
 * G227: the class also sets what the quoin gives (Austin, desk QUOINCLASS):
 * a fixed `benefit`, or `floor`..`ceil` when is_random, rolled on every grab
 * with randInt (common.js 691, inclusive; quoin.js 161-166), and `giant`
 * where the class names one ('all': every Giant, inc_stats.js 956-961).
 * QUOIN_TYPES.baseAmount stays for quoins with no class (quests, rooms).
 */
export const QUOIN_CLASSES = Object.freeze({
  'fast tiny mood': Object.freeze({ type: 'mood', respawnSec: 4 * 60, benefit: 1, line: 325 }),
  'fast tiny energy': Object.freeze({ type: 'energy', respawnSec: 3 * 60, benefit: 1, line: 331 }),
  'fast tiny xp': Object.freeze({ type: 'xp', respawnSec: 60, benefit: 1, line: 337 }),
  'fast tiny currants': Object.freeze({ type: 'currants', respawnSec: 40, benefit: 1, line: 343 }),
  'fast tiny time': Object.freeze({ type: 'time', respawnSec: 60, benefit: 1, line: 349 }),
  'small random mood': Object.freeze({ type: 'mood', respawnSec: 7 * 60, floor: 2, ceil: 6, line: 359 }),
  'small random energy': Object.freeze({ type: 'energy', respawnSec: 7 * 60, floor: 2, ceil: 6, line: 366 }),
  'small random xp': Object.freeze({ type: 'xp', respawnSec: 5 * 60, floor: 2, ceil: 6, line: 373 }),
  'small random currants': Object.freeze({ type: 'currants', respawnSec: 3 * 60, floor: 2, ceil: 6, line: 380 }),
  'slow medium-large mood': Object.freeze({ type: 'mood', respawnSec: 30 * 60, benefit: 25, line: 388 }),
  'slow medium-large energy': Object.freeze({ type: 'energy', respawnSec: 30 * 60, benefit: 25, line: 394 }),
  'slow medium-large xp': Object.freeze({ type: 'xp', respawnSec: 30 * 60, benefit: 25, line: 400 }),
  'slow medium-large currants': Object.freeze({ type: 'currants', respawnSec: 30 * 60, benefit: 25, line: 406 }),
  'long random large mood': Object.freeze({ type: 'mood', respawnSec: 60 * 60, floor: 2, ceil: 100, line: 413 }),
  'long random large energy': Object.freeze({ type: 'energy', respawnSec: 60 * 60, floor: 2, ceil: 100, line: 420 }),
  'long random large xp': Object.freeze({ type: 'xp', respawnSec: 60 * 60, floor: 2, ceil: 100, line: 427 }),
  'long random large currants': Object.freeze({ type: 'currants', respawnSec: 60 * 60, floor: 2, ceil: 100, line: 434 }),
  'placement tester': Object.freeze({ type: '', respawnSec: 1, benefit: 0, line: 442 }),
  'rainbow run': Object.freeze({ type: 'mood', respawnSec: 15, benefit: 1, line: 448 }),
  'small random favor': Object.freeze({ type: 'favor', respawnSec: 5 * 60, floor: 1, ceil: 3, giant: 'all', line: 460 }),
  'slow medium random favor': Object.freeze({ type: 'favor', respawnSec: 20 * 60, floor: 2, ceil: 9, line: 469 }),
  'long large random favor': Object.freeze({ type: 'favor', respawnSec: 60 * 60, benefit: 10, line: 477 }),
  'small time': Object.freeze({ type: 'time', respawnSec: 10 * 60, benefit: 5, line: 488 }),
  'slow medium random time': Object.freeze({ type: 'time', respawnSec: 30 * 60, floor: 5, ceil: 25, line: 495 }),
  'long large random time': Object.freeze({ type: 'time', respawnSec: 60 * 60, benefit: 30, line: 503 }),
  'random baqala mood': Object.freeze({ type: 'mood', respawnSec: 10 * 60, floor: 6, ceil: 17, line: 513 }),
  'random baqala energy': Object.freeze({ type: 'energy', respawnSec: 10 * 60, floor: 6, ceil: 17, line: 520 }),
  'random baqala xp': Object.freeze({ type: 'xp', respawnSec: 10 * 60, floor: 6, ceil: 17, line: 527 }),
  'random baqala currants': Object.freeze({ type: 'currants', respawnSec: 10 * 60, floor: 6, ceil: 17, line: 534 }),
  'random baqala favor': Object.freeze({ type: 'favor', respawnSec: 10 * 60, floor: 1, ceil: 4, giant: 'all', line: 541 }),
  'random baqala time': Object.freeze({ type: 'time', respawnSec: 10 * 60, floor: 6, ceil: 17, line: 549 }),
  'quoin hub fast currants': Object.freeze({ type: 'currants', respawnSec: 40, floor: 1, ceil: 3, line: 560 }),
  'quoin hub fast iMG': Object.freeze({ type: 'xp', respawnSec: 60, floor: 1, ceil: 3, line: 567 }),
  'paradise currants': Object.freeze({ type: 'currants', respawnSec: 400000, benefit: 1, line: 578 }),
  'paradise iMG': Object.freeze({ type: 'xp', respawnSec: 400000, benefit: 1, line: 584 }),
  'slow tiny mood': Object.freeze({ type: 'mood', respawnSec: 300, benefit: 1, line: 593 }),
  'slow tiny energy': Object.freeze({ type: 'energy', respawnSec: 300, benefit: 1, line: 599 }),
  'slow tiny xp': Object.freeze({ type: 'xp', respawnSec: 300, benefit: 1, line: 605 }),
  'slow tiny currants': Object.freeze({ type: 'currants', respawnSec: 300, benefit: 1, line: 611 }),
  'slow tiny time': Object.freeze({ type: 'time', respawnSec: 300, benefit: 1, line: 617 }),
  'party mood': Object.freeze({ type: 'mood', respawnSec: 2 * 60, benefit: 1, line: 627 }),
  'party energy': Object.freeze({ type: 'energy', respawnSec: 2 * 60, benefit: 1, line: 633 }),
  'party iMG': Object.freeze({ type: 'xp', respawnSec: 90, benefit: 1, line: 639 }),
  'party currants': Object.freeze({ type: 'currants', respawnSec: 60, benefit: 1, line: 645 }),
});

/**
 * The classes an ordinary street quoin of each type can be: [small, big].
 * The placed quoins' own class_name values are not in the recovered street
 * data. The source's one written placement rule is the Purple Emperor's
 * (purple_emperor.js 58-75): 95% a small random class, 5% slow medium-large;
 * Austin chose it for street spots (G257, desk QUOINTIER). Favor and time use
 * their small and slow medium classes the same way; mystery quoins have no
 * class in the source, so they use the iMG pair (for its respawn timer, and
 * its tier for the kind they roll: mysteryClassFor).
 */
export const STREET_QUOIN_CLASSES = Object.freeze({
  xp: Object.freeze(['small random xp', 'slow medium-large xp']),
  mood: Object.freeze(['small random mood', 'slow medium-large mood']),
  energy: Object.freeze(['small random energy', 'slow medium-large energy']),
  currants: Object.freeze(['small random currants', 'slow medium-large currants']),
  favor: Object.freeze(['small random favor', 'slow medium random favor']),
  time: Object.freeze(['small time', 'slow medium random time']),
});

/** purple_emperor.js 71: is_chance(0.05) picks the big class. */
export const STREET_BIG_QUOIN_CHANCE = 0.05;

/**
 * G869: a Party Space's quoins are the party classes (items/quoin.js 623-650,
 * "Coins for Coin Sharding Party Spaces"): 1 each, back in 60 to 120 s. Those
 * classes come in four kinds only, so a party spot planned as another kind
 * (favor, time, mystery, qurazy) is one of the four instead, stable per spot.
 */
export const PARTY_QUOIN_CLASSES = Object.freeze({
  mood: 'party mood',
  energy: 'party energy',
  xp: 'party iMG',
  currants: 'party currants',
});
const PARTY_QUOIN_KINDS = Object.freeze(Object.keys(PARTY_QUOIN_CLASSES));

/** The kind a Party Space's quoin `index` is, from its planned `typeId`. */
export function partyQuoinType(streetTsid, index, typeId) {
  if (PARTY_QUOIN_CLASSES[typeId]) return typeId;
  return PARTY_QUOIN_KINDS[stableHash(`${streetTsid}#${index}#party`) % PARTY_QUOIN_KINDS.length];
}

/**
 * Region quoins (Austin's pick 2026-12-04): the two region classes items/quoin.js defines, laid by whole region,
 * since which street had which class was never saved (G227).
 * - Baqala (hub 86): 'random baqala *' (quoin.js 509-554, "Coins for Baqala, added 6/22 by Mart"): 6 to 17
 *   (favor 1 to 4) every 10 minutes, for every kind and tier there. A mystery spot carries the iMG one.
 * - The four quoin jumping regions (I360): Roobrik (126) and Balzare (128), opened June 2012, and Haoma (131) and
 *   Kloro (133), opened that September as "two new quoin jumping areas ... like the original ones" (the staff's forum
 *   post, general/26561). Their two classes are quoin.js 556-573 ("Coins for Quoin Platforming Hubs, added 6/18/2012
 *   by Stewart"): 'quoin hub fast currants' 1 to 3 every 40 s, 'quoin hub fast iMG' 1 to 3 every 60 s. See
 *   QUOIN_HUB_CLASSES for the rest of what hung there.
 */
const BAQALA_QUOIN_CLASSES = Object.freeze({
  xp: 'random baqala xp',
  mood: 'random baqala mood',
  energy: 'random baqala energy',
  currants: 'random baqala currants',
  favor: 'random baqala favor',
  time: 'random baqala time',
  mystery: 'random baqala xp',
});
/**
 * What a quoin jumping region's quoins are, by kind: [ordinary, better]. Which quoin had which class was never saved;
 * the classes are the ones that fit what the quoins paid on film. Two player videos in the project's reference set
 * (research/video: o8NAMAuPXmI Haoma, BjgmvaN1EZc Kloro, Dec 2012, a x100 multiplier) show each payout:
 * - iMG 1, 2 or 3 most times (60 of 71 counted; the hub's own class), a few 5s and 6s (6; 'small random xp', 2 to 6),
 *   and now and then 25 (5; 'slow medium-large xp', QUOIN_HUB_BIG_IMG);
 * - currants 1 to 3 every time (the hub's own class);
 * - energy and mood 1 as a rule ('fast tiny *'), now and then more (4 and 6 seen: 'small random *'), one energy of 25.
 */
export const QUOIN_HUB_CLASSES = Object.freeze({
  xp: Object.freeze(['quoin hub fast iMG', 'small random xp']),
  currants: Object.freeze(['quoin hub fast currants', 'quoin hub fast currants']),
  energy: Object.freeze(['fast tiny energy', 'small random energy']),
  mood: Object.freeze(['fast tiny mood', 'small random mood']),
});
/** (ours) How many of a hub's quoins are the better class: an estimate from the payouts counted on those videos. */
export const QUOIN_HUB_BETTER_CHANCE = 0.15;
/**
 * A hub street's big iMG quoins, 25 each every 30 minutes (quoin.js 400): one or two on a street. The number is
 * players' word from 2012 (general/23970: "generally 1-2 very high-value iMG quoins per street"; the wiki's "a few
 * 20x"), and the videos show five of them (+3,000 iMG: 25 x 100 x the 1.2 mood bonus) on four of the nine Haoma and
 * Kloro streets walked: Tre Oofull, Delika Nudha (two), Pholiota Squarros and Laccaria Quadrata. Which spots they were
 * is known only where QUOIN_HUB_SEEN_CLASSES names one; elsewhere the pick is ours, stable per street.
 */
export const QUOIN_HUB_BIG_IMG = 'slow medium-large xp';
/**
 * Quoins whose class shows on film: { street tsid: [[measured x, y, class]] } (js/quoin-spots-data.js spots).
 * Pholiota Squarros' by the foot of the ladder paid 3,000 iMG, Laccaria Quadrata's over the red mushroom 2,500 energy.
 * (Laccaria's 3,000 iMG one hung under the rock at the top right, about 2266, 90: the player levitated to it, and the
 * rock hides half of it on the snap, so it has no measured spot and the street's big one is picked like the others.)
 */
export const QUOIN_HUB_SEEN_CLASSES = Object.freeze({
  GIFG0VETDF43E95: Object.freeze([Object.freeze([1405, 2258, 'slow medium-large xp'])]),
  GIFP24DTLI43SM4: Object.freeze([Object.freeze([939, 983, 'slow medium-large energy'])]),
});
/**
 * The kinds a hub's quoins came in, out of 100: the 1,183 measured on players' Nov-Dec 2012 snaps of Roobrik and Kloro
 * (js/quoin-spots-data.js: 775 iMG, 249 currants, 99 energy, 58 mood, 2 time; no mystery, no favor). A spot with no
 * snap (all of Haoma, most of Balzare) takes its kind from this mix.
 */
export const QUOIN_HUB_KIND_SHARES = Object.freeze([['xp', 66], ['currants', 21], ['energy', 8], ['mood', 5]]);
/**
 * Measured iMG quoins a plain jump (or a wall mushroom's bounce) does not get to: Tiny Speck's own spots, so they stay,
 * but a big iMG quoin is never picked there. Swept with the reach graph 2026-12-26 (tests/new-player-reach.test.js).
 */
const QUOIN_HUB_HARD_SPOTS = Object.freeze({
  GA5OD66T5B13RKN: Object.freeze([[2240, 109]]), // Insidias Sapienti
  GDO3CO0RUR0307B: Object.freeze([[93, 876], [2380, 430]]), // Flavus Muss
  GDO3KC3TUR03MUH: Object.freeze([[839, 1986]]), // Kuben Ruben
  GDOEP1822S03350: Object.freeze([[1748, 2029]]), // Rhystosto Motto
  GDOF6PP52S03H66: Object.freeze([[132, 486]]), // Cytron Monn
  GDOFE9L72S03U5T: Object.freeze([[2572, 206]]), // Tamasco Roko
  GDOG0IIC2S03H1R: Object.freeze([[893, 303]]), // Insula Silva
  GDOSBNUH6S03CBT: Object.freeze([[3372, 78]]), // Niten Lytin
  GIF6RTBE48435HF: Object.freeze([[1014, 892]]), // Morchella Lepiota
  GIFR1RLV0G43647: Object.freeze([[986, 205]]), // Cinnabar Chibe
  GIFRS9CDPF43UKR: Object.freeze([[164, 849]]), // Porcini Bolete
});
const QUOIN_HUB_IDS = Object.freeze(['126', '128', '131', '133']);
const QUOIN_HUB_FAST_CLASSES = Object.freeze(Object.fromEntries(Object.entries(QUOIN_HUB_CLASSES).map(([kind, row]) => [kind, row[0]])));
export const REGION_QUOIN_CLASSES = Object.freeze({
  86: BAQALA_QUOIN_CLASSES,
  ...Object.fromEntries(QUOIN_HUB_IDS.map((id) => [id, QUOIN_HUB_FAST_CLASSES])),
});
/** The region classes a mystery spot can carry (build-realtime-quoins.mjs mysteryTable lists them). */
export const REGION_MYSTERY_CLASSES = Object.freeze([BAQALA_QUOIN_CLASSES.mystery]);

function regionClasses(hubId) {
  if (hubId == null || hubId === '') return null;
  return REGION_QUOIN_CLASSES[String(hubId)] || null;
}

/** Is this one of the four quoin jumping regions (Roobrik, Balzare, Haoma, Kloro)? */
export function isQuoinHub(hubId) {
  return regionClasses(hubId) === QUOIN_HUB_FAST_CLASSES;
}

/**
 * The kind a street's planned quoin `index` is in its region: a quoin hub's come in the mix its snaps show
 * (QUOIN_HUB_KIND_SHARES), stable per spot. Qurazy spots stay. Everywhere else the kind is unchanged.
 */
export function regionQuoinType(streetTsid, index, typeId, hubId) {
  if (typeId === 'qurazy' || !isQuoinHub(hubId)) return typeId;
  let roll = stableHash(`${streetTsid}#${index}#region`) % 100;
  for (const [kind, share] of QUOIN_HUB_KIND_SHARES) {
    if (roll < share) return kind;
    roll -= share;
  }
  return 'xp';
}

/** The class a hub quoin at measured spot (x, y) showed on film, or ''. */
function seenHubClass(streetTsid, spot, typeId) {
  const row = spot && QUOIN_HUB_SEEN_CLASSES[streetTsid]?.find(([x, y]) => x === spot.x && y === spot.y);
  return row && quoinClassType(row[2]) === typeId ? row[2] : '';
}

/**
 * Which of a hub street's quoins are its big iMG ones (QUOIN_HUB_BIG_IMG): the one seen on film where there is one,
 * else one or two of its iMG quoins (`types`: every natural quoin's kind, in order), the same ones every time.
 */
export function hubBigQuoins(streetTsid, types = [], points = []) {
  const img = types.map((type, i) => i).filter((i) => types[i] === 'xp');
  const seen = img.filter((i) => seenHubClass(streetTsid, points[i], 'xp') === QUOIN_HUB_BIG_IMG);
  if (seen.length) return seen;
  const hard = QUOIN_HUB_HARD_SPOTS[streetTsid] || [];
  const free = img.filter((i) => !hard.some(([x, y]) => points[i]?.x === x && points[i]?.y === y));
  const rank = (i) => stableHash(`${streetTsid}#${i}#big`);
  const count = 1 + ((stableHash(`${streetTsid}#bigs`) >>> 12) % 2);
  return free.sort((a, b) => rank(a) - rank(b) || a - b).slice(0, count).sort((a, b) => a - b);
}

/**
 * The class a street's natural quoin `index` of `typeId` is ('' for qurazy: it never respawns); stable per spot.
 * On a Party Space's street (`party`) it is the kind's party class; in a region with its own classes
 * (`hubId`, REGION_QUOIN_CLASSES) it is the region's class of that kind. A quoin hub also needs the whole street's
 * kinds and spots (`types`, `points`) to pick its one or two big iMG quoins (hubBigQuoins).
 */
export function streetQuoinClass(streetTsid, index, typeId, { party = false, hubId = '', types = [], points = [] } = {}) {
  if (party) return PARTY_QUOIN_CLASSES[partyQuoinType(streetTsid, index, typeId)];
  if (typeId === 'qurazy') return '';
  if (isQuoinHub(hubId) && QUOIN_HUB_CLASSES[typeId]) {
    const seen = seenHubClass(streetTsid, points[index], typeId);
    if (seen) return seen;
    if (typeId === 'xp' && hubBigQuoins(streetTsid, types, points).includes(index)) return QUOIN_HUB_BIG_IMG;
    return QUOIN_HUB_CLASSES[typeId][(stableHash(`${streetTsid}#${index}`) % 10000) / 10000 < QUOIN_HUB_BETTER_CHANCE ? 1 : 0];
  }
  const region = regionClasses(hubId);
  if (region?.[typeId]) return region[typeId];
  const [small, big] = STREET_QUOIN_CLASSES[typeId] || STREET_QUOIN_CLASSES.xp;
  return (stableHash(`${streetTsid}#${index}`) % 10000) / 10000 < STREET_BIG_QUOIN_CHANCE ? big : small;
}

/** respawn_time of a class in ms; Infinity for none (qurazy, unknown). */
export function quoinRespawnMs(className) {
  const row = QUOIN_CLASSES[className];
  return row ? row.respawnSec * 1000 : Infinity;
}

/** The source's randInt(lo, hi) (common.js 691-694): lo to hi, both included. */
function randInt(lo, hi, rng = Math.random) {
  const r = clamp(finite(rng(), 0), 0, 0.999999999);
  return lo + Math.floor(r * (1 + hi - lo));
}

/**
 * G227: what one grab of a `className` quoin gives before the multiplier
 * (items/quoin.js 161-166): its benefit, or randInt(benefit_floor,
 * benefit_ceil) when the class is random. null for an unknown class or one
 * of another type (a mystery quoin asks with mysteryClassFor's class and
 * the kind it rolled; qurazy quoins keep their own rules).
 */
export function quoinClassAmount(className, typeId, rng = Math.random) {
  const row = className ? QUOIN_CLASSES[className] : null;
  if (!row || (row.type && row.type !== typeId)) return null;
  if (Number.isFinite(row.benefit)) return row.benefit;
  return randInt(row.floor, row.ceil, typeof rng === 'function' ? rng : Math.random);
}

/** The Giant a favor class names, if any ('all' for small random and Baqala favor; quoin.js 466, 547). */
export function quoinClassGiant(className) {
  return (className && QUOIN_CLASSES[className]?.giant) || null;
}

/** The type a class sets (quoin.js 321-650), '' for none or unknown. */
export function quoinClassType(className) {
  return (className && QUOIN_CLASSES[className]?.type) || '';
}

/**
 * G227: the source has no game-day reset for street quoins (a grabbed one
 * comes back only on its onRespawn timer, quoin.js 305, 664). A new day
 * leaves spots still waiting on a timer collected and frees the rest (a
 * Qurazy spot, or a grab saved before G216 with no timer).
 */
export function resetStreetQuoinsForNewDay(street) {
  if (!street) return 0;
  const before = Array.isArray(street.collectedQuoins) ? street.collectedQuoins : [];
  if (before.length === 0) return 0;
  const timers = street.quoinRespawn && typeof street.quoinRespawn === 'object' ? street.quoinRespawn : {};
  street.collectedQuoins = before.filter((i) => Number.isFinite(Number(timers[i])));
  street.quoinRespawn = Object.fromEntries(street.collectedQuoins.map((i) => [i, Number(timers[i])]));
  return before.length - street.collectedQuoins.length;
}

/**
 * Note a grabbed natural quoin's respawn on its street slot
 * (`{ collectedQuoins, quoinRespawn }`). A quoin with no respawn stays
 * collected until the game day turns, as before.
 */
export function noteQuoinRespawn(street, index, respawnMs, now = Date.now()) {
  if (!street || !Number.isInteger(index) || index < 0) return null;
  street.quoinRespawn ||= {};
  if (!Number.isFinite(respawnMs)) {
    delete street.quoinRespawn[index];
    return null;
  }
  const at = now + Math.max(0, respawnMs);
  street.quoinRespawn[index] = at;
  return at;
}

/**
 * onRespawn: the street's natural quoins whose time has come are no longer
 * collected. Returns the indexes released, smallest first.
 */
export function releaseQuoinRespawns(street, now = Date.now()) {
  const due = [];
  const map = street?.quoinRespawn;
  if (!map) return due;
  for (const [key, at] of Object.entries(map)) {
    const index = Number(key);
    if (!Number.isInteger(index) || !(Number(at) <= now)) continue;
    due.push(index);
    delete map[key];
  }
  if (due.length && Array.isArray(street.collectedQuoins)) {
    const gone = new Set(due);
    street.collectedQuoins = street.collectedQuoins.filter((i) => !gone.has(i));
  }
  return due.sort((a, b) => a - b);
}
