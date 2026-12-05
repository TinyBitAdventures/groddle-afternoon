/**
 * THE NEXT STREETS' LOADING PICTURES (lane cardimg1203, ours; Austin 2026-12-03: the first visit to
 * a street showed the card's picture box empty while its picture came over the network, the second
 * visit showed it at once).
 *
 * After a street is entered, game.js prefetchNextStrips fetches the loading pictures (the strip and
 * its far map, js/loading-sky.js preloadStrip) of the streets you can reach from it next: its
 * signposts' roads and its doors (the GPS route's next street first, then the ones you have not
 * visited, then the others: #1010), a few at most, at idle and low priority; a street picked on the
 * map to teleport to is fetched when its menu opens. A strip is about 40 KB
 * and its far map 2 KB (2026-12-03, 1,481 strips), so a street costs at most about 170 KB, once.
 * Nothing is fetched when the browser asks to save data or the connection is slow.
 *
 * Pure.
 */

/** At most this many streets' pictures a street. */
export const STRIP_PREFETCH_MAX = 4;

/** Connections too slow to fetch ahead on (Network Information API effectiveType). */
export const SLOW_CONNECTIONS = Object.freeze(['slow-2g', '2g', '3g']);

/**
 * PURE: may the game fetch ahead? `nav` is navigator: not with Save-Data on, not on a slow
 * connection. A browser that says nothing about its connection (Safari, Firefox) may.
 */
export function stripPrefetchAllowed(nav) {
  const c = nav?.connection;
  if (!c) return true;
  if (c.saveData === true) return false;
  if (SLOW_CONNECTIONS.includes(String(c.effectiveType || ''))) return false;
  return true;
}

/**
 * PURE: the streets reachable next from `street` (its JSON, as loaded: signposts' connects and
 * doors' connect), in the order to fetch: each signpost's and door's first road in turn, then their
 * other roads. Hidden doors and the street itself are left out; each street once.
 */
export function nextStreetTsids(street) {
  const lists = [];
  for (const post of street?.signposts || []) {
    lists.push((post?.connects || []).map((c) => c?.tsid).filter(Boolean));
  }
  for (const door of street?.doors || []) {
    if (door?.hidden) continue;
    const to = door?.connect?.street || door?.connect?.tsid;
    if (to) lists.push([to]);
  }
  const here = String(street?.tsid || '').slice(1);
  const seen = new Set();
  const out = [];
  const longest = lists.reduce((n, l) => Math.max(n, l.length), 0);
  for (let i = 0; i < longest; i += 1) {
    for (const list of lists) {
      const tsid = list[i];
      if (!tsid) continue;
      const key = String(tsid).slice(1); // G and L name the same street
      if (key === here || seen.has(key)) continue;
      seen.add(key);
      out.push(tsid);
    }
  }
  return out;
}

/**
 * PURE: the strip rows to fetch from `street`: `resolve(tsid)` gives a street's loading-images row
 * (or null: no picture), `visited(tsid)` whether it has been visited; at most `max`.
 * #1010 (phones, v0.91/v0.92: the strips became new WebP files, so a visited street's picture was no
 * longer in the cache, and the card waited on it): `first` (the GPS route's next street, I365) comes
 * before the roads; unvisited roads next, then visited ones, never more than `max` in all.
 */
export function nextStripTsids(street, { resolve, visited = () => false, max = STRIP_PREFETCH_MAX, first = [] } = {}) {
  const rows = [];
  const seen = new Set();
  const add = (tsid) => {
    if (rows.length >= max || !tsid) return;
    const row = resolve?.(tsid);
    if (!row?.local || seen.has(row.local)) return;
    seen.add(row.local);
    rows.push(row);
  };
  const roads = nextStreetTsids(street);
  const here = String(street?.tsid || '').slice(1);
  for (const tsid of first) if (String(tsid || '').slice(1) !== here) add(tsid);
  for (const tsid of roads) if (!visited(tsid)) add(tsid);
  for (const tsid of roads) if (visited(tsid)) add(tsid);
  return rows;
}
