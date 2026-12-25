/**
 * The encyclopedia's search results as HTML: tiles grouped by section. The home page draws every
 * search with it (./encyclopedia.js) and a section's list the matches of the other sections when it
 * has none of its own (./elsewhere.js, #1841). No DOM, so tests import it. Every text goes through
 * esc(), the query's marked words too.
 */
import { snippet } from './search-core.js?v=ec214beb';

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const fmt = (n) => n.toLocaleString('en-US');

function tile({ e, why }, { data, base, query, fuzzy }) {
  const sub = e.s === 'lists' ? `${fmt(e.c || 0)} ${e.c === 1 ? 'street' : 'streets'}` : e.s === 'how' ? 'Guide' : `<span class="cat-st st-${esc(e.st)}">${esc(data.statuses[e.st] || e.st)}</span>`;
  const img = e.ic && `<img${e.cr !== undefined && data.crops?.[e.cr] ? '' : ' class="ency-ic"'} src="${esc(base + e.ic)}" alt="" loading="lazy" decoding="async" />`;
  const pic = !img ? '<span class="ency-ic cat-ph" aria-hidden="true"></span>' : e.cr !== undefined && data.crops?.[e.cr] ? `<span class="ency-ic ency-crop" style="width:48px;${esc(data.crops[e.cr])}">${img}</span>` : img;
  const line = why ? ` <span class="ency-tile-why">${snippet(why, query, { fuzzy }).map((p) => (p.hit ? `<mark>${esc(p.text)}</mark>` : esc(p.text))).join('')}</span>` : '';
  return `<li><a class="ency-tile${data.inRemake.includes(e.st) ? '' : ' ency-tile-out'}${why ? ' ency-tile-fact' : ''}${e.s === 'how' ? ' ency-tile-how' : ''}" href="${esc(base + e.h)}"><span class="ency-tile-pic">${pic}</span> <span class="ency-tile-name">${esc(e.n)}<span class="ency-sep">,</span></span> <span class="ency-tile-sub">${sub}</span>${line}</a></li>`;
}

/**
 * The hits of search-core.js search() as one group a section, in the order they rank.
 * opts.data: search.json; opts.base: the site's root from the page; opts.limit: the most tiles a
 * section shows; opts.more(section key, label, how many more): the HTML under a section cut short.
 */
export function resultGroups(hits, { data, base, query, fuzzy = false, limit, more }) {
  const label = new Map(data.sections.map((s) => [s.key, s.label]));
  const groups = new Map();
  for (const h of hits) { if (!groups.has(h.e.s)) groups.set(h.e.s, []); groups.get(h.e.s).push(h); }
  return [...groups].map(([s, list]) => `<section class="ency-group"><h2>${esc(label.get(s))} <span class="count">${fmt(list.length)}</span></h2><ul class="ency-tiles ency-grid">${list.slice(0, limit).map((h) => tile(h, { data, base, query, fuzzy })).join('')}</ul>${list.length > limit ? `<p class="cat-muted">${more(s, label.get(s), list.length - limit)}</p>` : ''}</section>`).join('');
}

/**
 * #1841: the line over other sections' matches, as plain text (the page sets it as textContent).
 * `label` is the open section, `own` true when the index knows pages of that section the list's own
 * filter missed (a plural, a typo, a street's region), `none` true when no section has a match.
 */
export function nothingHere(label, query, { fuzzy = false, own = false, none = false } = {}) {
  const q = String(query).trim().replace(/\s+/g, ' ');
  const typed = `“${q.length > 60 ? `${q.slice(0, 60)}…` : q}”`;
  if (none) return `Nothing in ${label} matches ${typed}, and no other section has a page by that name.`;
  if (own) return `No name in ${label} matches ${typed}. These come closest:`;
  return fuzzy ? `Nothing in ${label} matches ${typed}. Other sections have a spelling close to yours:` : `Nothing in ${label} matches ${typed}. Other sections have these:`;
}
