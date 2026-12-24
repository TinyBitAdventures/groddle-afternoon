/**
 * PAGE LIFE: how long this page has been open, and whether the one before it in this tab was closed or
 * just stopped. iOS ends a tab that takes too much memory and loads it again; the page gets no word of
 * it, and a player only sees the game reload by itself. A report carries the answer as one line (line()).
 *
 * A small record in sessionStorage (so it is one tab's, gone with the tab, never in a save): when the page
 * opened, when it was last seen running, whether it was in front, and whether it closed. A page that
 * closes, reloads or goes elsewhere fires pagehide and marks itself closed; one the system ended never
 * does. In the background iOS ends pages as a matter of course, so the line says which it was.
 *
 * - The back/forward cache: pagehide closes the record, a page brought back (pageshow) or seen again
 *   (visibilitychange) opens it again.
 * - Several tabs: each has its own record. A duplicated tab starts with a copy of a page that is still
 *   running, so the new page asks (BroadcastChannel) and the running one answers: nothing was lost.
 * - No storage (a private window), no line about the page before.
 */
import { deviceKind } from './device-rules.js?v=825712a6';

export const PAGE_LIFE_KEY = 'groddle.pageLife';
export const PAGE_LIFE_CHANNEL = 'groddle.pageLife';
/** How often a page in front notes it is still running: the length of a page that stopped is this exact. */
export const PAGE_LIFE_BEAT_MS = 10_000;

/** PURE: how a stored record ended: null (none, or closed), or { front, ms } for a page that just stopped. */
export function endedUnclosed(rec) {
  if (!rec || rec.closed !== false || !(Number(rec.at) > 0)) return null;
  return { front: rec.hidden !== true, ms: Math.max(0, (Number(rec.seen) || 0) - Number(rec.at)) };
}

/** PURE: a length of time in a word: "40s", "12m", "3h 5m". */
export function lifeSpan(ms) {
  const s = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  if (s < 90) return `${s}s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

/**
 * PURE: the report's line, e.g. "tablet, lite on (auto), open 12m, page before stopped in front after 8m
 * (3 in this tab)". `before`: 'none' (the tab's first page), 'closed', or endedUnclosed's answer; '' unknown.
 */
export function pageLifeLine({ device = '', lite = null, choice = '', openMs = 0, before = '', lost = 0 } = {}) {
  const was = !before ? ''
    : before === 'none' ? 'first page in this tab'
      : before === 'closed' ? 'page before closed'
        : `page before stopped ${before.front ? 'in front' : 'in the background'} after ${lifeSpan(before.ms)}`;
  return [
    device,
    typeof lite === 'boolean' ? `lite ${lite ? 'on' : 'off'}${choice ? ` (${choice})` : ''}` : '',
    `open ${lifeSpan(openMs)}`,
    was && lost > 0 ? `${was} (${lost} in this tab)` : was,
  ].filter(Boolean).join(', ');
}

/** Starts this page's record. Returns { line({ lite, choice }), before(), destroy() }. */
export function startPageLife({ win = globalThis.window, storage, now = () => Date.now(), id = Math.random().toString(36).slice(2) } = {}) {
  const doc = win?.document;
  const store = storage !== undefined ? storage : (() => { try { return win?.sessionStorage; } catch { return null; } })();
  let prev = null;
  let known = Boolean(store);
  try { prev = JSON.parse(store?.getItem(PAGE_LIFE_KEY) || 'null'); } catch { known = false; }
  if (typeof prev !== 'object') prev = null;
  const ended = endedUnclosed(prev);
  let before = !known ? '' : ended || (prev ? 'closed' : 'none');
  // How many pages in this tab stopped while in front (what a memory reload looks like).
  const lostBefore = Math.max(0, Number(prev?.lost) || 0);
  let lost = lostBefore + (ended?.front ? 1 : 0);
  const at = now();
  const write = (closed = false) => {
    try { store?.setItem(PAGE_LIFE_KEY, JSON.stringify({ id, at, seen: now(), hidden: doc?.visibilityState === 'hidden', closed, lost })); } catch { /* full or blocked: no record */ }
  };
  let channel = null;
  const listen = () => {
    if (channel || typeof win?.BroadcastChannel !== 'function') return;
    try {
      channel = new win.BroadcastChannel(PAGE_LIFE_CHANNEL);
      channel.onmessage = ({ data }) => {
        if (data?.ask === id) channel?.postMessage({ running: id });
        // The page before is still running in another tab: this one is a copy of it.
        if (ended && prev?.id && data?.running === prev.id && before === ended) {
          before = 'none';
          lost = 0;
          write();
        }
      };
    } catch { channel = null; }
  };
  let gone = false;
  const show = () => { gone = false; listen(); write(); };
  const hide = () => {
    gone = true;
    write(true);
    // An open channel can keep a page out of the back/forward cache.
    try { channel?.close(); } catch { /* closed already */ }
    channel = null;
  };
  // Hidden is noted at once (iOS may end the page any moment after), but a page that is closing turns hidden
  // after its pagehide: that one stays closed. Seen again opens a closed record.
  const seen = () => {
    if (doc?.visibilityState !== 'hidden') show();
    else if (!gone) write();
  };
  win?.addEventListener?.('pagehide', hide);
  win?.addEventListener?.('pageshow', show);
  doc?.addEventListener?.('visibilitychange', seen);
  const beat = win?.setInterval?.(() => { if (!gone && doc?.visibilityState !== 'hidden') write(); }, PAGE_LIFE_BEAT_MS);
  show();
  if (ended && prev?.id) {
    try { channel?.postMessage({ ask: prev.id }); } catch { /* no answer: it stopped */ }
  }
  return {
    before: () => before,
    line: ({ lite = null, choice = '' } = {}) => pageLifeLine({ device: deviceKind(win), lite, choice, openMs: now() - at, before, lost }),
    destroy() {
      win?.removeEventListener?.('pagehide', hide);
      win?.removeEventListener?.('pageshow', show);
      doc?.removeEventListener?.('visibilitychange', seen);
      win?.clearInterval?.(beat);
      try { channel?.close(); } catch { /* closed already */ }
      channel = null;
    },
  };
}
