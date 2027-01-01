/**
 * Fetch with the giant cat in the Giant Living Room (I1393, a player's idea; Austin 2026-12-31): the rules,
 * the ball's flight and the cat's poses. Ours: in Glitch the sleeping cat (k04_sleepycat_01) and the tennis
 * ball (k04_tennisball_01) were scenery, and nothing was found that made either do anything.
 *
 * You pick the ball up, carry it over your head (as the Great Hog Haul's Piggy), climb to the sofa and hand
 * it over. The cat looks, wiggles and bats it across the room, farther each time. After three throws it keeps
 * the next one and naps on it, and the ball rolls out again three minutes later. Online the street shares one
 * ball and one cat and the realtime server keeps them (groddle-afternoon-server cat_fetch.go, which has the
 * same numbers); solo this file's own reducer does the same.
 *
 * A state is { mode, k, by, x0, y0, x1, y1, t0, ms, throws, round }: free (lying, or flying by `k`), held, give
 * (the cat has it and will answer) or nap. What is drawn follows from it and the clock, so nobody has to send
 * a frame. Pure: no DOM, no PIXI.
 */

export const CAT_FETCH_ID = 'cat-fetch';
export const CAT_FETCH_STREET = 'GA9S04AB15F3H53';
/** The two pictures of scenery that the feature draws itself on that street. */
export const CAT_FETCH_DECOS = Object.freeze(['k04_sleepycat_01', 'k04_tennisball_01']);

export const CAT_FETCH = Object.freeze({
  throws: 3,
  reach: 260,
  // Where the scenery's cat lies (its bottom centre and size), where it takes the ball, and how near it you hand it over.
  cat: Object.freeze({ x: 1140, y: 652, w: 341, h: 137 }),
  paw: Object.freeze({ x: 1290, y: 617 }),
  near: 330,
  upY: 790,
  wakeNear: 480,
  home: Object.freeze({ x: 2206, y: 925 }),
  head: 160,
  minX: 60,
  maxX: 5940,
  answerMs: 2360,
  napMs: 180_000,
  holdMs: 180_000,
  awayMs: 300_000,
  dropMs: 380,
  spots: Object.freeze([[2250, 2450], [2900, 3500], [3600, 4250]]),
  roll: Object.freeze([2120, 2300]),
});

/** What a throw gives: a little mood, for the day's first few. No currants and no items. */
export const CAT_FETCH_MOOD = Object.freeze({ mood: 5, perDay: 6 });
/** The badge's counter: a cat that napped on a ball you threw for. */
export const CAT_FETCH_NAPPED = 'cat_fetch:napped';
export const GOOD_FETCH = 'good_fetch';

/** The badge (achievements.json's shape, added by tools/achievement-overrides.mjs DESIGNED_ACHIEVEMENTS). */
export const CAT_FETCH_BADGES = Object.freeze({
  [GOOD_FETCH]: Object.freeze({
    classTsid: GOOD_FETCH,
    name: 'Good Fetch',
    desc: 'Played fetch with the giant cat until it napped on the ball',
    statusText: 'The cat threw it. You brought it back. The cat threw it again. Nobody is quite sure who was playing with whom, but one of you is asleep on a tennis ball and the other has this Good Fetch badge.',
    category: 'animals',
    url: 'good-fetch',
    isSecret: false,
    conditions: Object.freeze([
      Object.freeze({ id: '1393', type: 'counter', group: 'cat_fetch', name: 'napped', num: 1, desc: 'napped' }),
    ]),
    rewards: Object.freeze({ xp: 50, favor: Object.freeze({ giant: 'humbaba', points: 10 }) }),
    icons: Object.freeze({}),
  }),
});

export const CAT_FETCH_LINES = Object.freeze({
  ball: 'Tennis Ball',
  cat: 'Giant Cat',
  pickBall: 'Pick up',
  pickTip: 'It is bigger than your head',
  drop: 'Put it down',
  dropTip: 'The cat can wait',
  give: 'Give it the ball',
  giveBall: 'Give it to the cat',
  giveTip: 'See what the cat does with it',
  pet: 'Pet',
  petTip: 'Gently. It is a lot of cat.',
  climb: 'The cat is up on the sofa. You have to climb to it.',
  far: 'You need to be closer.',
  busy: 'The cat is thinking about it.',
  got: 'You have the ball. Your arms disagree.',
  other: (name) => `${name || 'Somebody'} has the ball.`,
  give1: Object.freeze(['The cat looks at the ball. Then at you. Then at the ball.', 'The cat knows this game now.', 'That is a bigger wiggle than before.', 'The cat has made up its mind.']),
  thrown: Object.freeze(['The cat batted the ball away. One paw.', 'The cat was ready that time.', 'The cat did that one on purpose.']),
  nap: 'The cat is napping on the ball. Give it a few minutes.',
  rolled: 'The cat rolled over. The ball did not.',
  lost: 'The ball got away from you and rolled home.',
  purr: 'The cat purrs. You feel it in your shoes.',
});

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

/** The ball at home, the cat asleep. */
export function restState() {
  const { home } = CAT_FETCH;
  return { mode: 'free', k: '', by: 0, name: '', x0: home.x, y0: home.y, x1: home.x, y1: home.y, t0: 0, ms: 0, throws: 0, round: [] };
}

const MODES = new Set(['free', 'held', 'give', 'nap']);
const KINDS = new Set(['', 'drop', 'throw', 'roll']);

/** The server's fetch_state as a state, or null for one that makes no sense. */
export function stateFromMsg(msg) {
  if (!msg || !MODES.has(msg.mode) || !Number.isFinite(Number(msg.x1))) return null;
  return {
    mode: msg.mode,
    k: KINDS.has(msg.k) ? msg.k : '',
    by: num(msg.by),
    name: String(msg.name || ''),
    x0: num(msg.x0),
    y0: num(msg.y0),
    x1: num(msg.x1),
    y1: num(msg.y1),
    t0: num(msg.t0),
    ms: Math.max(0, num(msg.ms)),
    throws: Math.max(0, Math.floor(num(msg.throws))),
    round: (Array.isArray(msg.round) ? msg.round : []).map(Number).filter((n) => n > 0),
  };
}

/* ------------------------------------------------------------- where the ball is */

/** Along the street: quick off the paw and slow at the end (cat_fetch.go ballX). */
export function flightX(s, now) {
  if (!(s.ms > 0)) return s.x1;
  return s.x0 + (s.x1 - s.x0) * (1 - (1 - clamp01((now - s.t0) / s.ms)) ** 1.7);
}

// A throw's hops: each [from, to, height] as parts of the flight; then it rolls.
const HOPS = Object.freeze([[0.5, 0.72, 110], [0.72, 0.86, 44], [0.86, 0.94, 13]]);

/**
 * A free ball's pose: { x, y, turn, moving }, y its foot and turn in radians. `floorAt(x, y)` answers the walk
 * line a ball at (x, y) comes to rest on.
 */
export function ballPose(s, now, floorAt = (x, y) => y) {
  const t = s.ms > 0 ? clamp01((now - s.t0) / s.ms) : 1;
  const x = flightX(s, now);
  const rest = floorAt(s.x1, s.y1);
  if (t >= 1) return { x: s.x1, y: rest, turn: 0, moving: false };
  if (s.k === 'drop') return { x, y: s.y0 + (rest - s.y0) * t * t, turn: 0, moving: true };
  const turn = (x - s.x1) / 23;
  const floor = floorAt(x, CAT_FETCH.home.y);
  const land = HOPS[0][0];
  if (t < land) {
    const u = t / land;
    const h = 110 + Math.min(210, Math.abs(s.x1 - s.x0) * 0.07);
    const landX = flightX(s, s.t0 + s.ms * land);
    return { x, y: s.y0 + (floorAt(landX, CAT_FETCH.home.y) - s.y0) * u - 4 * h * u * (1 - u), turn, moving: true };
  }
  for (const [a, b, h] of HOPS) {
    if (t < b) {
      const u = (t - a) / (b - a);
      return { x, y: floor - 4 * h * u * (1 - u), turn, moving: true };
    }
  }
  return { x, y: floor, turn, moving: true };
}

/** The ball on its way from your hands to the cat's paws, and lying there. */
export function givenPose(s, now) {
  const { paw } = CAT_FETCH;
  const u = clamp01((now - s.t0) / 450);
  return { x: s.x0 + (paw.x + 8 - s.x0) * u, y: s.y0 + (paw.y + 14 - s.y0) * u - Math.sin(u * Math.PI) * 42, turn: u * 1.6, moving: u < 1 };
}

/* -------------------------------------------------------------------- the cat */

/**
 * The cat's pose by name: sleep, peek (one eye, when the ball comes near), look, wiggle, wind, bat, pleased, nap.
 * `carrierX` is where whoever holds the ball stands, or null.
 */
export function catPose(s, now, carrierX = null) {
  const at = now - s.t0;
  if (s.mode === 'nap') return at < 1500 ? 'pleased' : 'nap';
  if (s.mode === 'give') {
    if (at < 900) return 'look';
    if (s.throws >= CAT_FETCH.throws) return 'pleased';
    return at < 1950 ? 'wiggle' : 'wind';
  }
  if (s.mode === 'free' && s.k === 'throw') {
    if (at < 700) return 'bat';
    if (at < 3400) return 'look';
  }
  if (s.mode === 'held' && carrierX != null && Math.abs(carrierX - CAT_FETCH.paw.x) < CAT_FETCH.wakeNear) return 'peek';
  return 'sleep';
}

/* --------------------------------------------------------------------- reach */

/** Near enough to pick the ball up (the server checks the same along the street). */
export function canPick(s, now, px, py, ballY) {
  return s.mode === 'free' && Math.abs(px - flightX(s, now)) <= 130 && Math.abs(py - ballY) <= 150;
}

/** Whether (px, py) is up by the cat, where it takes the ball: the coffee table or the sofa. */
export function byTheCat(px, py) {
  return Math.abs(px - CAT_FETCH.paw.x) <= CAT_FETCH.near && py <= CAT_FETCH.upY;
}

/* ------------------------------------------------------------- solo's reducer */

const fly = (s, [a, b], now, r) => {
  const x1 = Math.round(a + (b - a) * r);
  const { paw, home } = CAT_FETCH;
  return { ...s, x0: paw.x, y0: paw.y, x1, y1: home.y, t0: now, ms: Math.floor(1500 + Math.abs(x1 - paw.x) * 0.5) };
};

export const soloPick = (s, by, now) => ({ ...s, mode: 'held', k: '', by, t0: now, ms: 0 });

export function soloDrop(s, px, py, now) {
  const x = Math.min(CAT_FETCH.maxX, Math.max(CAT_FETCH.minX, px));
  return { ...s, mode: 'free', k: 'drop', by: 0, x0: x, y0: py - CAT_FETCH.head, x1: x, y1: py, t0: now, ms: CAT_FETCH.dropMs };
}

export const soloGive = (s, px, py, now) => ({ ...s, mode: 'give', k: '', x0: px, y0: py - CAT_FETCH.head, x1: CAT_FETCH.paw.x, y1: CAT_FETCH.paw.y, t0: now, ms: CAT_FETCH.answerMs });

/** What time alone does to a state (the server's one timer): { what, state }, or null while it holds. */
export function soloDue(s, now, rng = Math.random) {
  const at = now - s.t0;
  if (s.mode === 'give' && at >= CAT_FETCH.answerMs) {
    if (s.throws >= CAT_FETCH.throws) return { what: 'nap', state: { ...s, mode: 'nap', k: '', t0: now, ms: CAT_FETCH.napMs } };
    const round = s.round.includes(s.by) ? s.round : [...s.round, s.by];
    return { what: 'throw', state: { ...fly({ ...s, mode: 'free', k: 'throw', round }, CAT_FETCH.spots[s.throws], now, rng()), throws: s.throws + 1 } };
  }
  if (s.mode === 'nap' && at >= CAT_FETCH.napMs) return { what: 'roll', state: fly({ ...restState(), k: 'roll' }, CAT_FETCH.roll, now, rng()) };
  if (s.mode === 'held' && at >= CAT_FETCH.holdMs) return { what: 'home', state: restState(), by: s.by };
  const away = s.mode === 'free' && (s.k === 'drop' || s.k === 'throw');
  if (away && at >= CAT_FETCH.awayMs) return { what: 'home', state: restState(), by: 0 };
  return null;
}

/* ----------------------------------------------------------------------- mood */

/** The day's mood for one more throw: { slice, mood }, mood 0 past the day's few. */
export function throwMood(slice, day) {
  const n = slice?.day === day ? Math.max(0, Math.floor(num(slice.n))) : 0;
  return { slice: { day, n: n + 1 }, mood: n < CAT_FETCH_MOOD.perDay ? CAT_FETCH_MOOD.mood : 0 };
}
