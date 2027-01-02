/**
 * "Guests may take this" (idea I1613, ours, a player's ask; Austin 2027-01-01): one switch on a thing its owner
 * set on a table, off until they turn it on. Glitch had no such switch: what lay on the floor of a house was
 * anyone's, what stood on furniture was locked to the owner (house_lock, takeable.js 179-198).
 *
 * - On: the thing leaves the owner's own belongings for the shared floor, as when it is moved to the floor, but
 *   stays where it stands (features/drops-mp-feature.js, drops.go "open", LedgerDrop HELD_OPEN). So it is in one
 *   place only, and the first guest to pick it up has the whole stack, whoever else clicks.
 * - Off: the owner takes it back onto the table, which the server refuses when a guest was first.
 * - Picked up or set down anywhere else, it is an ordinary thing again.
 *
 * Only what can go through the pack and come out the same gets the switch: not furniture or bags, a wrapped
 * present, a rare thing (only its owner can pick one up), a tool (its wear) or a thing with words of its own.
 */
import { GIFT_WRAPPED } from './gifts.js?v=47a936a7';
import { isRareItem } from './ground-rules.js?v=a5ee21e6';
import { isBagClass } from './pack-slots.js?v=0b3145e8';
import { TOOL_CONDITION_CATALOG } from './tools.js?v=ea13537f';

export const GUESTS_VERB = 'guests_take';

export const GUESTS_TEXT = Object.freeze({
  label: 'Guests may take this',
  tip: 'The first guest to pick it up keeps it.',
  on: (what) => `Guests may take your ${what} now. The first to pick it up keeps it.`,
  off: (what) => `Only you can pick up your ${what} now.`,
  busy: 'Wait a moment.',
  full: 'Your pack is full. Make some room first.',
});

/** PURE: whether a class can ever have the switch. `row`: its row in the trade table (`tag`: copies with words). */
export function guestsMayTakeClass(classTsid, row = null) {
  const c = String(classTsid || '');
  if (!c || !row || row.tag) return false;
  if (c === GIFT_WRAPPED || isBagClass(c) || /^(bag_|furniture_)/.test(c)) return false;
  return !isRareItem(c) && !TOOL_CONDITION_CATALOG[c];
}

/** PURE: whether one of the owner's own stacks (a save's row) can: it stands on a piece of furniture and is plain. */
export function guestsMayTakeRow(row, tradeRow = null) {
  if (!row || row.on == null || !(Number(row.count) > 0) || row.float === true) return false;
  if (row.contents?.length || row.name || row.sort || row.points?.length || row.tags?.length) return false;
  return guestsMayTakeClass(row.classTsid, tradeRow);
}

/** PURE: the switch as a row of the thing's menu, right after Pick up. `state`: { on, enabled, reason }. */
export function withGuestsRow(verbs, state) {
  if (!state || !Array.isArray(verbs) || verbs.some((v) => v?.id === GUESTS_VERB)) return verbs;
  const row = { id: GUESTS_VERB, label: GUESTS_TEXT.label, sort: 11, on: state.on === true, enabled: state.enabled !== false, reason: state.reason || '', tooltip: GUESTS_TEXT.tip, energy: 0, durationMs: 0 };
  const at = verbs.findIndex((v) => String(v?.id || '').split(':')[0] === 'pickup');
  return at < 0 ? [...verbs, row] : [...verbs.slice(0, at + 1), row, ...verbs.slice(at + 1)];
}

/**
 * PURE: the stacks of the owner's own save a guest sees locked (`rows`), without those the shared floor already
 * shows open in the same place: the switch reaches guests at once, the owner's saved home a few seconds later.
 */
export function withoutOpened(rows, open) {
  const list = (open || []).filter((s) => s?.open === true);
  if (!list.length || !Array.isArray(rows)) return rows;
  return rows.filter((r) => !list.some((s) => s.classTsid === r.classTsid && Math.abs(s.x - r.x) <= 2 && Math.abs(s.y - r.y) <= 2));
}
