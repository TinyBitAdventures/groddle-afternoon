/**
 * Names in a crowd (I1479, ours): every other player's name used to be drawn, one over another. Now a name is
 * drawn only where it touches none already drawn: the players in your party first, then your buddies, then the
 * nearest to you. The rest are left out, and show whole when pointed at or tapped; the Local tab still lists
 * everybody. With room for all of them nothing changes. Pure: realtime-feature.js passes each name's box, measured
 * once when the name is made, so nothing here reads a layout.
 */

/** All in street px and ms. */
export const CROWD_NAMES = Object.freeze({
  /** Clear space between two names. */
  gap: 3,
  /** How often the choice is made again (and at once when someone else is pointed at). */
  everyMs: 200,
  /** A name that was left out must have had room this long before it comes back. */
  backMs: 600,
  /** A name already showing counts as this much nearer, so two players side by side do not take turns. */
  keepPx: 40,
  /** A name pointed at stays this long after. */
  lingerMs: 1200,
});

/** Who comes first: party, buddies, everybody else. */
export const NAME_RANK = Object.freeze({ party: 0, buddy: 1, other: 2 });

/** Whether two name boxes ({ x: middle, y: top, w, h }) touch, `gap` counted. */
export function namesTouch(a, b, gap = CROWD_NAMES.gap) {
  return Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
}

/**
 * The names with room: `rows` are [{ id, x, y, w, h, rank, px, py }] (the box, and where the player stands),
 * `me` where you stand, `showing` the ids drawn now, `pointed` the ids pointed at (they always have room).
 */
export function namesWithRoom(rows, { me = null, showing = new Set(), pointed = new Set() } = {}) {
  const order = rows.map((row) => ({
    row,
    first: pointed.has(row.id) ? 0 : 1,
    rank: row.rank ?? NAME_RANK.other,
    far: (me ? Math.hypot(row.px - me.x, row.py - me.y) : 0) - (showing.has(row.id) ? CROWD_NAMES.keepPx : 0),
  })).sort((a, b) => a.first - b.first || a.rank - b.rank || a.far - b.far || (a.row.id < b.row.id ? -1 : 1));
  const drawn = [];
  for (const { row, first } of order) {
    if (first === 0 || !drawn.some((d) => namesTouch(d, row))) drawn.push(row);
  }
  return new Set(drawn.map((d) => d.id));
}

/**
 * The choice over time. `step(t, rows, { me, point })` returns the ids whose names are drawn (the same Set until
 * it changes); `rows` is a function, asked only when the choice is made again. `point` is the id pointed at or null.
 */
export function createCrowdNames() {
  let shown = new Set();
  let known = new Map(); // id -> when a left-out name got its room, or null while it has none
  let lastPoint = null;
  const points = new Map(); // id -> until when it stays
  let nextAt = -Infinity;
  return {
    get shown() { return shown; },
    step(t, rows, { me = null, point = null } = {}) {
      if (t < nextAt && point === lastPoint) return shown;
      nextAt = t + CROWD_NAMES.everyMs;
      if (point != null) points.set(point, Infinity);
      // One that shows only because it was pointed at gets no help to stay once its moment is over.
      const keep = new Set(shown);
      for (const [id, until] of points) {
        if (id !== point && until === Infinity) points.set(id, point == null ? t + CROWD_NAMES.lingerMs : t);
        if (id !== point && points.get(id) <= t) {
          points.delete(id);
          keep.delete(id);
        }
      }
      lastPoint = point;
      const list = rows();
      const pointed = new Set(points.keys());
      const room = namesWithRoom(list, { me, showing: keep, pointed });
      const next = new Set();
      const seen = new Map();
      for (const { id } of list) {
        if (!room.has(id)) {
          seen.set(id, null);
          continue;
        }
        // Newcomers and the ones pointed at show at once; one left out before waits, so it does not flicker.
        const since = known.has(id) && !shown.has(id) ? known.get(id) ?? t : -Infinity;
        seen.set(id, since);
        if (pointed.has(id) || t - since >= CROWD_NAMES.backMs) next.add(id);
      }
      known = seen;
      if (next.size !== shown.size || [...next].some((id) => !shown.has(id))) shown = next;
      return shown;
    },
  };
}
