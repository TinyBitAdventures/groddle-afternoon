/**
 * When the player save is built (#811, root R14). The save used to be built on every HUD refresh,
 * the 40-frame beat (about every 0.67 s) included: two normalizes, a JSON.stringify and a compare
 * of the whole save even when nothing had changed, about 25 ms of main-thread work and 2.5 MB of
 * garbage a beat for a long-played character (931 KB). Now:
 *
 * - request(): something changed (a HUD refresh after an action, a game event, a badge counter).
 *   The save is built soon, in idle time (requestIdleCallback, with soonMs as its deadline), and
 *   never closer than minGapMs to the last one, so a burst of changes is one save.
 * - beat(): the HUD beat. It builds nothing unless safetyMs went by since the last save: then one
 *   full save runs, written only if it differs from the last (game.js savePlayerState). That catches
 *   any change no signal reported, so nothing waits longer than safetyMs.
 * - done(ok): savePlayerState reports every save, a forced one (engine.save(), the page hiding or
 *   closing, sign out, switching character, travel) included: a save waiting is then not needed.
 *
 * The page hiding or closing, sign out and switching character never wait for this: they call
 * savePlayerState directly (game.js, features/account-backup-feature.js).
 */

export const SAVE_SOON_MS = 1000;
export const SAVE_MIN_GAP_MS = 2000;
export const SAVE_SAFETY_MS = 10000;

/**
 * @param {{ save: () => unknown, now?: () => number, timers?: { setTimeout: Function, clearTimeout: Function },
 *   idle?: (cb: Function, opts: { timeout: number }) => unknown, soonMs?: number, minGapMs?: number, safetyMs?: number }} opts
 */
export function createSavePace({
  save,
  now = () => Date.now(),
  timers = { setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: globalThis.clearTimeout.bind(globalThis) },
  idle = typeof globalThis.requestIdleCallback === 'function'
    ? (cb, opts) => globalThis.requestIdleCallback(cb, opts)
    : (cb) => timers.setTimeout(cb, 1),
  soonMs = SAVE_SOON_MS,
  minGapMs = SAVE_MIN_GAP_MS,
  safetyMs = SAVE_SAFETY_MS,
} = {}) {
  let dirty = false;
  let waiting = false;
  let lastAt = now();
  let saves = 0;
  let requests = 0;
  const run = () => {
    waiting = false;
    if (dirty) save();
  };
  function request() {
    requests += 1;
    dirty = true;
    if (waiting) return;
    waiting = true;
    const wait = Math.max(0, lastAt + minGapMs - now());
    if (wait > 0) timers.setTimeout(() => idle(run, { timeout: soonMs }), wait);
    else idle(run, { timeout: soonMs });
  }
  function beat() {
    if (!waiting && now() - lastAt >= safetyMs) request();
  }
  function done(ok = true) {
    lastAt = now();
    saves += 1;
    if (ok) dirty = false;
  }
  return {
    request,
    beat,
    done,
    get dirty() { return dirty; },
    get waiting() { return waiting; },
    /** QA: saves built and changes reported so far. */
    stats: () => ({ saves, requests, dirty, waiting, lastAt }),
  };
}
