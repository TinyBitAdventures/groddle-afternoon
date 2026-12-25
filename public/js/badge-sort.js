/**
 * Sort for the Achievements window (idea I608, a player's; ours, Austin 2026-12-23: Glitch's client had no
 * badge browser): the window's own order (unlocked first), Closest to done, Fewest left, and A to Z.
 *
 * Closest and Fewest left answer "what can I finish next", so what is already earned goes last, a badge
 * asking for more than the game has (achievementOutOfReach) goes after everything that can be earned, and
 * a secret one not begun says nothing about itself, not even by where it stands: those keep together.
 *
 * The choice lives in localStorage['groddle.badgeSort'] and follows the character (js/synced-prefs.js).
 */
import { achievementOutOfReach } from './achievements.js?v=599e493d';

export const BADGE_SORT_KEY = 'groddle.badgeSort';
export const BADGE_SORT_DEFAULT = 'unlocked';
export const BADGE_SORTS = Object.freeze([
  Object.freeze({ id: 'unlocked', label: 'Unlocked first' }),
  Object.freeze({ id: 'closest', label: 'Closest to done' }),
  Object.freeze({ id: 'fewest', label: 'Fewest left' }),
  Object.freeze({ id: 'name', label: 'A to Z' }),
]);

/** PURE: a stored or chosen value as a sort; anything else is the window's own order. */
export function badgeSortId(id) {
  return BADGE_SORTS.some((s) => s.id === id) ? id : BADGE_SORT_DEFAULT;
}

const pageStorage = () => {
  try { return globalThis.localStorage || null; } catch { return null; }
};

export function loadBadgeSort(storage = pageStorage()) {
  try { return badgeSortId(storage?.getItem?.(BADGE_SORT_KEY)); } catch { return BADGE_SORT_DEFAULT; }
}

export function saveBadgeSort(id, storage = pageStorage()) {
  try { storage?.setItem?.(BADGE_SORT_KEY, badgeSortId(id)); } catch { /* the choice just won't be remembered */ }
}

const isTime = (c) => String(c.group || '') === 'time_played';

/**
 * PURE: how far along a badge is: { part (0 to 1), left, hours }. `left` is how many more it asks for,
 * added up over its conditions; time played counts in hours, rounded up. `hours` is true when hours are all
 * that is left. Null for a badge with nothing to count (an event gives it) and for a hidden secret one.
 */
export function badgeProgress(row) {
  if (!row || row.redacted) return null;
  const conds = (row.conditions || []).filter((c) => Number(c.num) > 0);
  if (!conds.length) return null;
  let part = 0;
  let left = 0;
  let hours = true;
  for (const c of conds) {
    const num = Number(c.num);
    const cur = Math.min(num, Math.max(0, Number(c.current) || 0));
    part += cur / num;
    const gap = isTime(c) ? Math.ceil((num - cur) / 3600) : Math.ceil(num - cur);
    if (gap > 0 && !isTime(c)) hours = false;
    left += gap;
  }
  return { part: part / conds.length, left, hours: hours && left > 0 };
}

/** The words by a badge's bar: "3 to go", "12 hours to go"; '' for one that is earned, not begun or has nothing to count. */
export function badgeToGo(row) {
  if (!row || row.unlocked || row.status !== 'progress') return '';
  const p = badgeProgress(row);
  if (!p || !(p.left > 0)) return '';
  const n = p.left.toLocaleString('en-US');
  return p.hours ? `${n} ${p.left === 1 ? 'hour' : 'hours'} to go` : `${n} to go`;
}

const byName = (a, b) => String(a.def?.name || '').localeCompare(String(b.def?.name || ''));

/** 0 can be earned, 1 a secret one, 2 cannot be earned yet, 3 earned. */
function group(row) {
  if (row.unlocked) return 3;
  if (row.redacted) return 1;
  return achievementOutOfReach(row.def) ? 2 : 0;
}

/** PURE: the window's rows (browseAchievementLog, already in its own order) in the chosen order. */
export function sortBadgeRows(rows, sort = BADGE_SORT_DEFAULT) {
  const id = badgeSortId(sort);
  const list = [...(rows || [])];
  if (id === 'unlocked') return list;
  // A to Z: a hidden badge's name would be told by its place, so those stand together at the end.
  if (id === 'name') return list.sort((a, b) => Number(Boolean(a.redacted)) - Number(Boolean(b.redacted)) || (a.redacted ? 0 : byName(a, b)));
  const keyed = list.map((row) => {
    const p = badgeProgress(row);
    return { row, g: group(row), part: p ? p.part : 0, left: p ? p.left : Infinity };
  });
  const near = (a, b) => (a.left === b.left ? 0 : a.left - b.left);
  keyed.sort((a, b) => a.g - b.g
    || (a.g === 1 ? 0
      : a.g === 3 ? byName(a.row, b.row)
        : id === 'closest' ? b.part - a.part || near(a, b) || byName(a.row, b.row)
          : near(a, b) || b.part - a.part || byName(a.row, b.row)));
  return keyed.map((k) => k.row);
}
