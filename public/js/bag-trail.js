/**
 * #1086 (R76): the last bag Drops and moves, for bug reports. A Drop of an empty bag took the full bag
 * of the same class three times, and no run here reproduced it; every path that once picked a bag by
 * class or by the first slot when the exact one was not found now refuses instead. Each Drop and move
 * of a bag notes which bag (its key and class), how full it was, and whether it was the exact bag
 * asked for or the path refused; the report's context carries the last few
 * (features/bug-report-feature.js reportContext), so the next report shows the path.
 *
 * Pure module state (no DOM): a ring of TRAIL_MAX entries.
 */
export const TRAIL_MAX = 8;
/** The words that close a refused path ('refused') and its toast. */
export const BAG_NOT_FOUND = "That bag isn't in your pack any more.";

let trail = [];

/**
 * Note one bag action. `act` drop | move | store | rename | sell; `key` the bag asked for ('' when
 * none was named); `used`/`slots` how full it was (null when not found); `how` 'exact' or 'refused'.
 */
export function noteBagAction({ act, cls, key = '', used = null, slots = null, how = 'exact', at = Date.now() } = {}) {
  trail.push({
    at: Number(at) || 0,
    act: String(act || '').slice(0, 12),
    cls: String(cls || '').slice(0, 40),
    key: String(key || '').slice(0, 24),
    used: Number.isFinite(used) ? used : null,
    slots: Number.isFinite(slots) ? slots : null,
    how: how === 'refused' ? 'refused' : 'exact',
  });
  if (trail.length > TRAIL_MAX) trail = trail.slice(-TRAIL_MAX);
}

/** The trail, oldest first (copies). */
export function bagTrail() {
  return trail.map((e) => ({ ...e }));
}

/** One line for a report: "bags: drop bag_generic b3 0/16 exact 12s ago; ..." (newest last), or ''. */
export function bagTrailLine(now = Date.now(), max = 300) {
  if (!trail.length) return '';
  const parts = trail.map((e) => {
    const full = e.used == null ? '?' : `${e.used}/${e.slots ?? '?'}`;
    const ago = Math.max(0, Math.round((now - e.at) / 1000));
    return `${e.act} ${e.cls} ${e.key || '-'} ${full} ${e.how} ${ago}s ago`;
  });
  let line = `bags: ${parts.join('; ')}`;
  while (line.length > max && parts.length > 1) {
    parts.shift();
    line = `bags: ${parts.join('; ')}`;
  }
  return line.slice(0, max);
}

/** Tests. */
export function resetBagTrail() {
  trail = [];
}
