/**
 * The notification area's sound (Austin 2026-12-30, ours: "a simplify version of the current chat sound ...
 * something lighter"): one soft tap at the chat sound's own pitch (NOTICE_ALERT, tools/sound/notice-alert.py),
 * for a notice that is about the player: their name called in a chat, an invitation.
 *
 * Alerts take turns: never two at once, ALERT_GAP_MS between them, and at most ALERT_WAIT_LIMIT waiting. One
 * that would sound later than ALERT_LATE_MS after its notice is dropped: the notice is in the Activity log.
 * No DOM and no audio here: `play` makes the sound.
 */

export const ALERT_KEY = 'NOTICE_ALERT';
export const ALERT_VOLUME = 0.5;
export const ALERT_GAP_MS = 900;
export const ALERT_WAIT_LIMIT = 2;
export const ALERT_LATE_MS = 3000;

/**
 * @param {{ play: () => void, now?: () => number, later?: (fn: () => void, ms: number) => unknown }} opts
 */
export function createAlertQueue({ play, now = () => Date.now(), later = (fn, ms) => setTimeout(fn, ms) }) {
  let last = -Infinity;
  let timer = false;
  const waiting = [];

  function next() {
    timer = false;
    const t = now();
    while (waiting.length && t - waiting[0] > ALERT_LATE_MS) waiting.shift();
    if (!waiting.length) return;
    waiting.shift();
    sound(t);
    arm();
  }

  function arm() {
    if (timer || !waiting.length) return;
    timer = true;
    later(next, Math.max(0, last + ALERT_GAP_MS - now()));
  }

  function sound(t) {
    last = t;
    play();
  }

  return {
    /** One alert: now when it's quiet, else after the ones before it. Returns false when it was dropped. */
    ring() {
      const t = now();
      if (!waiting.length && t - last >= ALERT_GAP_MS) {
        sound(t);
        return true;
      }
      if (waiting.length >= ALERT_WAIT_LIMIT) return false;
      waiting.push(t);
      arm();
      return true;
    },
    get waiting() {
      return waiting.length;
    },
  };
}
