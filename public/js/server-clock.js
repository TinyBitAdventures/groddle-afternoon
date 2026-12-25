/**
 * Server-synced monotonic game clock (H3).
 *
 * Keeps a monotonic millisecond clock anchored to the server's `serverNow`
 * timestamp from groddle/v1/save read/write responses, advancing via
 * `performance.now()` so OS wall-clock jumps (-4h / +4h) cannot rewind or
 * fast-forward Dametime or retrigger new-day boundaries.
 *
 * Falls back to `Date.now()` when unsynced (solo mode and unit tests).
 */

const defaultMonoNow = () => (typeof globalThis.performance?.now === 'function' ? globalThis.performance.now() : Date.now());

let synced = false;
let anchorServerMs = 0;
let anchorMonoMs = 0;
let lastReturned = 0;
let monoNowFn = defaultMonoNow;

/**
 * Anchors the clock to a server Unix timestamp in milliseconds.
 * Never allows `serverClockNow()` to move backward past a previously returned value.
 *
 * @param {number} serverNowMs
 * @param {{ monoNow?: (() => number) | null }} [opts]
 * @returns {boolean} true when accepted
 */
export function syncServerClock(serverNowMs, opts = {}) {
  const ms = Number(serverNowMs);
  if (!Number.isFinite(ms) || ms <= 0) return false;
  if (opts && Object.prototype.hasOwnProperty.call(opts, 'monoNow')) {
    monoNowFn = typeof opts.monoNow === 'function' ? opts.monoNow : defaultMonoNow;
  }
  const mono = monoNowFn();
  const receivedAt = Number(opts?.receivedAt);
  const adjusted = Number.isFinite(receivedAt) ? ms + Math.max(0, mono - receivedAt) : ms;
  if (!synced) {
    synced = true;
    anchorServerMs = adjusted;
    anchorMonoMs = mono;
    lastReturned = Math.max(lastReturned, adjusted);
  } else {
    const current = Math.max(lastReturned, anchorServerMs + Math.max(0, mono - anchorMonoMs));
    lastReturned = Math.max(lastReturned, current);
    anchorServerMs = adjusted;
    anchorMonoMs = mono;
  }
  return true;
}

/**
 * Current game timestamp in milliseconds.
 * When synced, advances monotonically from the server anchor using `performance.now()`,
 * ignoring OS `Date.now()` jumps. When unsynced, falls back to `Date.now()`.
 */
export function serverClockNow() {
  if (!synced) return Date.now();
  const elapsed = Math.max(0, monoNowFn() - anchorMonoMs);
  const computed = anchorServerMs + elapsed;
  if (computed > lastReturned) lastReturned = computed;
  return lastReturned;
}

/** Whether the clock has been anchored to a server timestamp. */
export function isServerClockSynced() {
  return synced;
}

/** Resets server clock sync state (for tests). */
export function resetServerClock() {
  synced = false;
  anchorServerMs = 0;
  anchorMonoMs = 0;
  lastReturned = 0;
  monoNowFn = defaultMonoNow;
}
