/**
 * #1153 (Austin 12-10: "Drop them from search and listings, keep a 'Lost streets' page"): the one page
 * that names the streets the remake has but nothing in it leads to, at /encyclopedia/streets/lost/.
 *
 * A player found the Patch list sending them to Old Main Street in Ix, which no signpost reaches. Now the
 * streets public/js/map-graph.js unlistedStreetWhy leaves out get no street page and are on no list, map
 * or search (streets.mjs addStreets, data.mjs Places, map-graph.js mapSearchStreets), and this page keeps
 * their history readable:
 *  - 'no-way-in' (js/exploration.js hasNoWayIn): each by its region, with a plain line that it can't be
 *    reached in this game, and what Glitch did with it where the source shows it (exploration.js NO_WAY_IN
 *    and NO_WAY_IN_HUBS record why: Old Main Street is an early Ix street the final world no longer
 *    reached, Old Groddle Forest the beta world's forest cut off when the world was rebuilt);
 *  - 'start' (exploration.js GREETING_LOCATIONS): not lost, they were never public. Glitch sent each new
 *    player to one (GSJS players/player.js getGreetingLocation, 1589-1612), where Greeters met them, and
 *    its map hid them from everyone else (locations/location.js get_map 2946-2954). One short section
 *    says so, by name, without listing each copy.
 *  - 'members-only' (a group hall's street) is on no page at all.
 * Each lost street (not a Start street) is also a search row of its own, "<name> (lost street)", opening its
 * line here (lostSearchRows); its name is in no other list, map or search.
 * The lost streets' own pages are folded into this one: a page with a street's animals and roads would
 * read as a place to go. Their old addresses forward here, to the street's own line (build.mjs).
 *
 * Words are ours: plain, no em-dashes, no I or we (tests/unreachable-streets-1153.test.js).
 */
import { esc, fmt } from './parts.mjs';

/** The page's address from the site root, and from the encyclopedia folder. */
export const LOST_PATH = 'encyclopedia/streets/lost/';

/** Said of every lost street. */
export const CANT_REACH = 'Can’t be reached in this game.';

/** What Glitch did with a region whose streets are all lost (hub id -> our words). */
export const LOST_REGION_NOTES = Object.freeze({
  28: 'Retired in Glitch: the forest of the early world. When Tiny Speck rebuilt the world it was cut off: every signpost on its streets was hidden, nothing led in, and the world map no longer offered it. Some of its street names live on in the rebuilt Groddle Forest.',
});

/** What Glitch did with one lost street (tsid -> our words), said after CANT_REACH. */
export const LOST_STREET_NOTES = Object.freeze({
  GM4103L52ID23: 'Retired in Glitch: an early street of Ix that the final world no longer led to. No signpost connected to it, and the map of Ix did not draw it.',
  GCR18H2DTFS17FB: 'In Glitch it was the model a Shimla Mirch apartment was copied from: players only ever stood in an owner’s copy of it, never in this one.',
});

export const LOST_TEXT = Object.freeze({
  title: 'Lost streets',
  lead: 'Streets of Tiny Speck’s world that are in the remake’s files, but nothing in this game leads to them. They are left out of the street lists and the maps, so nothing sends you to one. They are named here, and the search finds them by name, for anyone who remembers them.',
  start: 'Start streets',
  startLead: (home) => `In Tiny Speck’s game a new player arrived on a Start street in Alakol, Bortola, Muufo or Salatu, where Greeters, players who welcomed newcomers, came to meet them. The map never showed these streets to anyone else. This game starts every new player on ${home} instead, so the Start streets are not listed and nothing leads to them.`,
  indexLine: 'Some streets of Tiny Speck’s world can’t be reached in this game:',
  search: 'streets that cannot be reached retired old unreachable start',
  /** A lost street's search row, in the house's "Name (qualifier)" style; the coordinator's follow-up to #1153. */
  searchName: (name) => `${name} (lost street)`,
});

/**
 * #1153 follow-up: one search row per lost street (not the Start streets, not the hall streets), in a section
 * of its own ('lost', so a street page's row and count stay its own), opening its line on the Lost streets page.
 */
export const lostSearchRows = ({ lost }) => lost.flatMap((g) => g.streets.map((x) => ({ s: 'lost', id: x.slug, n: LOST_TEXT.searchName(x.name), g: g.region, st: 'lost', ic: '', h: `${LOST_PATH}#${x.slug}` })));

/** The anchor a lost street's old address forwards to. */
export const lostAnchor = (x) => (x.why === 'start' ? 'start-streets' : x.slug);

/**
 * The lost and start streets, from addStreets' left-out list: { lost: [{ hubId, region, id, streets }],
 * start: [{ name, region, n }], count }. `regionId(hubId, name)` is the region's anchor.
 */
export function lostStreets(d, regionId) {
  const byHub = new Map();
  const starts = new Map();
  for (const x of d.streetsLeftOut || []) {
    if (x.why === 'no-way-in') {
      const g = byHub.get(x.hubId) || byHub.set(x.hubId, { hubId: x.hubId, region: x.region, id: regionId(x.hubId, x.region), streets: [] }).get(x.hubId);
      g.streets.push(x);
    } else if (x.why === 'start') {
      const name = String(x.name).replace(/\s*\(.*\)$/, '').trim();
      const s = starts.get(name) || starts.set(name, { name, region: x.region, n: 0 }).get(name);
      s.n += 1;
    }
  }
  const byName = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' });
  const lost = [...byHub.values()].sort((a, b) => byName(a.region, b.region));
  for (const g of lost) g.streets.sort((a, b) => byName(a.name, b.name));
  const start = [...starts.values()].sort((a, b) => byName(a.name, b.name));
  return { lost, start, count: lost.reduce((n, g) => n + g.streets.length, 0) };
}

/** The page body. `regionHref(hubId)` is a region's Places page from here, or null when it has none. */
export function lostStreetsPage({ lost, start }, { entrySearch, regionHref, home }) {
  const groups = lost.map((g) => {
    const href = regionHref(g.hubId);
    const region = href ? `<a href="${href}">${esc(g.region)}</a>` : esc(g.region);
    const note = LOST_REGION_NOTES[g.hubId] ? `<p class="ency-lead-small">${esc(LOST_REGION_NOTES[g.hubId])}</p>` : '';
    const rows = g.streets.map((x) => `<li id="${esc(x.slug)}"><strong>${esc(x.name)}:</strong> ${esc(CANT_REACH)}${LOST_STREET_NOTES[x.tsid] ? ` ${esc(LOST_STREET_NOTES[x.tsid])}` : ''}</li>`).join('');
    return `<section class="ency-group" id="${esc(g.id)}" aria-label="${esc(g.region)}" data-group="${esc(g.region)}"><h2>${region} <span class="count">${fmt(g.streets.length)}</span></h2>${note}<ul class="cat-list">${rows}</ul></section>`;
  }).join('\n      ');
  const starts = start.length ? `<section class="ency-group" id="start-streets" aria-label="${esc(LOST_TEXT.start)}"><h2>${esc(LOST_TEXT.start)}</h2><p class="ency-lead-small">${LOST_TEXT.startLead(home)}</p><ul class="cat-list">${start.map((s) => `<li><strong>${esc(s.name)}</strong> in ${esc(s.region)}: ${fmt(s.n)} street${s.n === 1 ? '' : 's'} of that name.</li>`).join('')}</ul></section>` : '';
  return `
  <header class="masthead note-head cat-head">
    <div class="wrap">
      <div class="ency-entry-top">
      <p class="kicker"><a href="../../">Groddle Encyclopedia</a> · <a href="../">Streets</a> · ${esc(LOST_TEXT.title)}</p>
      ${entrySearch('../../')}
      </div>
      <h1>${esc(LOST_TEXT.title)}</h1>
      <p class="lead">${esc(LOST_TEXT.lead)}</p>
    </div>
  </header>

  <main class="band cat-main">
    <div class="wrap">
      ${groups}${starts ? `\n      ${starts}` : ''}
      <p class="note-all"><a href="../">All streets</a> · <a href="../../">Search the encyclopedia</a></p>
    </div>
  </main>
`;
}
