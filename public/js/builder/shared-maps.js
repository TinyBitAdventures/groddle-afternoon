/**
 * COMMUNITY MAPS phase A+ (scratchpad maps-art-share): the maps shared with testers. Pure: the rows
 * the map maker's Shared maps list draws (js/builder/editor-player.js) from GET maps/shared
 * ([{id, title, author: {id, name}, basedOn, streets, updatedAt}], site src/PlayerMaps.php), and the
 * address that plays one (js/builder/draft-play.js ?mapdraft=: the same play route, which opens a
 * shared map's bundle for any player the maps gate allows, play only).
 */

/**
 * PURE: the play address of a shared map: its first street, in a practice copy with a fresh
 * character, or as the player's online character with as: 'online' (a visit, js/map-visit.js).
 */
export function sharedPlayUrl(id, { as = '' } = {}) {
  const q = new URLSearchParams({ mapdraft: String(id || '') });
  if (as === 'online') q.set('as', 'online');
  return `/play/?${q}`;
}

/** PURE: "by <author>" ("by you" for the player's own), with the street count and "based on". */
export function sharedByline(row, { me = null } = {}) {
  const name = String(row?.author?.name || '').trim() || 'a tester';
  const mine = me != null && Number(row?.author?.id) === Number(me);
  const n = Array.isArray(row?.streets) ? row.streets.length : Number(row?.streets) || 0;
  const parts = [`by ${mine ? 'you' : name}`];
  if (n) parts.push(`${n} ${n === 1 ? 'street' : 'streets'}`);
  const based = row?.basedOn?.name;
  if (based) parts.push(`based on ${based}`);
  return parts.join(', ');
}

/**
 * PURE: the list's rows, newest first: [{ id, title, byline, mine }]. Rows without an id are left
 * out; a title falls back to "A map".
 */
export function sharedMapRows(list, { me = null } = {}) {
  const rows = (Array.isArray(list) ? list : []).filter((r) => r && typeof r.id === 'string' && /^[a-z][a-z0-9-]{2,47}$/.test(r.id));
  return rows
    .map((r) => ({ id: r.id, title: String(r.title || '').trim() || 'A map', byline: sharedByline(r, { me }), mine: me != null && Number(r?.author?.id) === Number(me), at: Date.parse(r.updatedAt || '') || 0 }))
    .sort((a, b) => b.at - a.at || a.title.localeCompare(b.title))
    .map(({ at, ...r }) => r);
}
