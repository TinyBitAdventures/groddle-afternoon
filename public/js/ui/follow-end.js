/* A chat's or Activity's log keeps to its newest line (js/ui/social-drawer.js, js/ui/social-big.js). */

/**
 * A log at its newest line stays there whatever happens to its shape: the box under it growing, the drawer or the
 * window resized, Social filling the screen and back (every line wraps anew, Austin 2026-12-31: Activity was left
 * hundreds of lines up). A scroll that comes with a new width, height or length is the layout's, never the player's;
 * only one that comes alone, and leaves the end, is reading back.
 * @param {HTMLElement} log
 * @param {{ skip?: () => boolean, onBack?: () => void }} [opts] skip: it is no log just now; onBack: the player reads back
 * @returns {{ keep: () => void, held: () => boolean, note: () => void }} keep: back to the end if it was there; held: it was,
 *   and only the layout moved it; note: it was just put where it should be (its end or not)
 */
export function followEnd(log, { skip = () => false, onBack = () => {} } = {}) {
  let atEnd = true;
  let seen = '';
  const shape = () => `${log.clientWidth} ${log.clientHeight} ${log.scrollHeight}`;
  const keep = () => {
    if (!atEnd || skip() || !log.clientHeight) return;
    log.scrollTop = log.scrollHeight;
    seen = shape();
  };
  log.addEventListener('scroll', () => {
    if (skip()) return;
    const end = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    const now = shape();
    const moved = seen !== '' && now !== seen;
    seen = now;
    if (moved && atEnd && !end) {
      keep();
      return;
    }
    atEnd = end;
    if (!end) onBack();
  });
  if (typeof globalThis.ResizeObserver === 'function') new globalThis.ResizeObserver(keep).observe(log);
  return {
    keep,
    held: () => atEnd && seen !== '' && shape() !== seen,
    note() {
      if (skip() || !log.clientHeight) return;
      atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
      seen = shape();
    },
  };
}
