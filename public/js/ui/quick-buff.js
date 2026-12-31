/**
 * #1867 (a phone, 430 x 873; ours): a short buff started from the pack puts away what covers the street.
 *
 * Spinach's High Jumper lasts 7 seconds. On a phone the Buffs window fills the screen (js/ui/phone-layout.js
 * FULL SHEETS) and stayed open after "Activate one", and an open bag's tray hides the stick, Act and Jump, so
 * 2 to 3 of the 7 seconds went on finding the ×. When the press starts the item's own buff, and that buff is
 * a short one, the window and the tray close with it. Glitch had no phone layout: its buffs never covered the world.
 * On a computer the Buffs window closes the same way (#2220) and an open bag stays, as it covers no controls.
 *
 * - Short is SHORT_BUFF_MS or less (Spinach 7 s, Moonwalk 11 s, Hairball Dash 60 s, Sugar Rush 120 s). A
 *   longer one (Rubeweed, 5 minutes) or one with no clock leaves the window open, to start another.
 * - Refused (already active, no energy for it, Pooped): nothing starts, so nothing closes.
 * - Food eaten from the pack leaves its bag open: it is eaten for energy, one after another, and the buff
 *   comes along. From the Buffs window it is the buff that was asked for, so that closes for food too.
 */
import { PACK_BUFF_ITEMS } from '../buffs.js?v=3d4ded44';

/** The longest buff that puts the window away (2 minutes). */
export const SHORT_BUFF_MS = 120_000;

/** PURE: the pack's buff row for an item (js/buffs.js PACK_BUFF_ITEMS), or null. */
export function packBuffRow(classTsid, rows = PACK_BUFF_ITEMS) {
  return rows.find((r) => r.classTsid === classTsid) || null;
}

/** PURE: when the item's own buff last started (0: not running), read before the press. */
export function buffStartedAt(state, classTsid) {
  const row = packBuffRow(classTsid);
  return (row && state?.active?.[row.buffId]?.appliedAt) || 0;
}

/**
 * PURE: whether the press started (or restarted) the item's own buff and it is a short one running now.
 * `before` is buffStartedAt from before the press.
 */
export function shortBuffStarted(state, classTsid, before = 0, now = Date.now()) {
  const row = packBuffRow(classTsid);
  const buff = row && state?.active?.[row.buffId];
  if (!buff || buff.activated === false || buff.expiresAt == null || buff.appliedAt > now) return false;
  return buff.appliedAt !== before && buff.expiresAt > now && buff.expiresAt - buff.appliedAt <= SHORT_BUFF_MS;
}

/** PURE: whether using the item from the pack puts its bag away: not food, which is eaten one after another. */
export function clearsPackFor(classTsid) {
  const row = packBuffRow(classTsid);
  return Boolean(row) && row.verb !== 'Eat';
}

/**
 * Runs a press that uses `classTsid`, then `clear()` when it started that item's short buff.
 * @param {{ state: () => object, classTsid: string, run: () => any, clear: () => void }} o
 */
export function runQuickBuff({ state, classTsid, run, clear }) {
  const before = buffStartedAt(state(), classTsid);
  const out = run();
  if (shortBuffStarted(state(), classTsid, before)) clear();
  return out;
}
