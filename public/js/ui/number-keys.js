/**
 * Number keys of an open popover (#1888, ours): a list that prints 1 to 9 on its rows answers those
 * keys for as long as it is open, not only while the browser's focus is inside it. A click that opens
 * a popover of the top bar gives the keys back to the world (js/ui/focus-return.js, so Space jumps and
 * the arrows walk), so a listener on the popover's own element never heard the numbers it printed.
 *
 * It listens on the document, bubbling: before the game's keys (window), so 1 to 4 make no face, 5
 * says no hi and a signpost's arm is not taken while the list is up. A text field keeps its digits,
 * and so does anything opened over the list that took the focus and has keys of its own.
 */

/** What keeps its own number keys while the focus is in it (each prints or types its own). */
const OWN_KEYS = 'input, textarea, select, [contenteditable="true"], [contenteditable=""], #verb-menu, #pack-popover, .count-pop, .ctx-menu, dialog[open], [aria-modal="true"]';

/**
 * PURE: the row a key means in an open list of `count` numbered rows: its index, -1 for a number with
 * no row (the list still takes it), or null when the key is not the list's.
 */
export function numberedRow(e, count) {
  if (!e || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || !(count > 0) || !/^[1-9]$/.test(String(e.key || ''))) return null;
  const i = Number(e.key) - 1;
  return i < count ? i : -1;
}

/**
 * Gives `el` (hidden while closed) its number keys. `rows()` is its numbered rows as drawn now;
 * `pick(row)` presses one (its own click by default). A held key picks once. Returns how to stop.
 */
export function bindNumberKeys(el, { rows, pick = (row) => row.click() }) {
  const doc = el.ownerDocument;
  const onKey = (e) => {
    if (el.hidden || e.defaultPrevented) return;
    const active = doc.activeElement;
    if (!el.contains(active) && active?.closest?.(OWN_KEYS)) return;
    const list = [...rows()];
    const at = numberedRow(e, list.length);
    if (at === null) return;
    e.preventDefault();
    e.stopPropagation();
    if (at >= 0 && !e.repeat) pick(list[at]);
  };
  doc.addEventListener('keydown', onKey);
  return () => doc.removeEventListener('keydown', onKey);
}
