/**
 * The day's tree counts for Find on the Map (report #1834, #1857). assets/content/finder.json holds what
 * each street starts with, so Find sent players to Wood Trees felled long ago. Austin 2026-12-25: "I think
 * that's okay to not have realtime as that makes hunting for them a bit more tricky. However it needs a
 * threshold. Maybe updated once per 'happy new day'?"
 *
 * Online, the site counts every street's trees once a game day (groddle/v1/streets/today,
 * groddle-afternoon-site src/StreetLive.php: the street's own still standing, plus those grown in its
 * Patches) and serves that one count to everybody until the next Happy New Day. The site has no clock
 * job, so the day's first request takes the count: every online game asks within seconds of the new day
 * and of signing in, which keeps it at the start of the day. The same answer is what Find shows. Solo,
 * and online with no count from today or the day before, Find keeps finder.json's.
 */

import { GAME_DAY_MS, GAME_EPOCH_MS, gameNow } from './game-day.js?v=7985047b';
import { fetchRetry, pause } from './load-retry.js?v=477aa7a7';

export const FINDER_DAY_URL = 'wp-json/groddle/v1/streets/today';
/** The asks after a new day (or signing in) spread over this long, so the site is not asked all at once. */
export const FINDER_DAY_SPREAD_MS = 20_000;
/** Never on the stroke: the site's clock may be a moment behind. */
export const FINDER_DAY_SETTLE_MS = 2_000;
/** After an ask with no count of today: the first few soon, then every so often. */
export const FINDER_DAY_RETRY_MS = 60_000;
export const FINDER_DAY_SLOW_RETRY_MS = 300_000;
/** The longest opening Find waits for the count before it shows the built ones. */
export const FINDER_DAY_WAIT_MS = 2_500;

const TSID = /^[A-Z][A-Z0-9]{1,31}$/;
const TREE = /^(?:trant_[a-z]{1,24}|wood_tree|paper_tree)$/;

/** PURE: which game day a moment is in, counted from the game's epoch (StreetLive.php gameDay). */
export function gameDayIndex(now = gameNow()) {
  return Math.floor((Number(now) - GAME_EPOCH_MS) / GAME_DAY_MS);
}

/** PURE: the site's answer, every value checked: { day, streets: { tsid: { class: n } } }, or null. */
export function finderDayFrom(json) {
  if (!Number.isInteger(json?.day) || !json.streets || typeof json.streets !== 'object') return null;
  const streets = {};
  let any = false;
  for (const [tsid, row] of Object.entries(json.streets)) {
    if (!TSID.test(tsid) || !row || typeof row !== 'object') continue;
    const clean = {};
    for (const [cls, n] of Object.entries(row)) if (TREE.test(cls) && Number.isInteger(n) && n >= 0 && n <= 10_000) clean[cls] = n;
    streets[tsid] = clean;
    any = true;
  }
  return any ? { day: json.day, streets } : null;
}

/** One window's count: asks the site when it is due, and holds the last answer. */
export function createFinderDay({
  fetch: fetchFn = (...a) => fetchRetry(...a),
  now = gameNow,
  random = Math.random,
  baseUri = () => globalThis.document?.baseURI,
} = {}) {
  let held = null;
  let asking = null;
  let dueAt = null;
  let misses = 0;
  const listeners = new Set();

  async function read() {
    const day = gameDayIndex(now());
    let next = null;
    try {
      const res = await fetchFn(new URL(`${FINDER_DAY_URL}?day=${day}`, baseUri()).href, { credentials: 'omit' });
      next = res.ok ? finderDayFrom(await res.json()) : null;
    } catch { /* no answer: Find keeps what it has */ }
    const t = now();
    if (next && next.day === gameDayIndex(t)) {
      misses = 0;
      dueAt = GAME_EPOCH_MS + (next.day + 1) * GAME_DAY_MS + FINDER_DAY_SETTLE_MS + random() * FINDER_DAY_SPREAD_MS;
    } else {
      misses += 1;
      dueAt = t + (misses <= 3 ? FINDER_DAY_RETRY_MS : FINDER_DAY_SLOW_RETRY_MS);
    }
    // Never back to an older count, nor the same one again.
    if (next && next.day > (held?.day ?? -1)) {
      held = next;
      for (const fn of [...listeners]) {
        try { fn(held); } catch (err) { console.error(err); }
      }
    }
  }

  const ask = () => {
    asking ||= read().finally(() => { asking = null; });
    return asking;
  };

  /** The count to show: today's, or the day before's until today's is in; null for neither. */
  const current = () => (held && gameDayIndex(now()) - held.day <= 1 ? held : null);

  return {
    current,
    /** Whether the count shown is today's. */
    isToday: () => current()?.day === gameDayIndex(now()),
    /** Every frame online: asks a little after signing in, and a little after each Happy New Day. */
    tick() {
      if (asking) return;
      const t = now();
      if (dueAt === null) dueAt = t + FINDER_DAY_SETTLE_MS + random() * FINDER_DAY_SPREAD_MS;
      if (t >= dueAt) ask();
    },
    /** Find opens: today's count if it comes in time. An ask that just failed is not made again yet. */
    async ready(waitMs = FINDER_DAY_WAIT_MS) {
      if (this.isToday()) return;
      if (!asking && misses > 0 && dueAt !== null && now() < dueAt) return;
      await Promise.race([ask(), pause(waitMs)]);
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
