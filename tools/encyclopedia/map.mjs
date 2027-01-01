/**
 * I400: the World map in the Encyclopedia, at /encyclopedia/map/. A player asked "Does a world map
 * exist anywhere?" on the website; this is it, drawn at build time from the game's own map data:
 *
 *   /encyclopedia/map/                  the World view: Tiny Speck's painted chart of Ur (CC0,
 *                                       js/map-views-data.js WORLD_MAP, the game's World view), every
 *                                       region the remake has a link on its spot (the regions the chart
 *                                       never drew in a row under it), and every region with its streets
 *                                       as plain links, each street with the id "<region>/<street>".
 *   /encyclopedia/map/<region>/         a region's view: its map as the game's Map window draws it
 *                                       (js/map-graph.js buildHubMapView + renderHubMapSvg over
 *                                       assets/maps/hubs/hub-<id>.json and js/hub-map-backgrounds.js),
 *                                       each street a link to its page, each GO button a link to the
 *                                       region it leads to, streets a new world keeps closed drawn as the
 *                                       game draws a street being built, and under it every street with
 *                                       a few facts its page already has (the hover card's words).
 *   /encyclopedia/map/streets.json      the regions and streets for the search box.
 *
 * public/encyclopedia/map.js adds pan and zoom (the game's js/map-zoom.js), the hover cards and
 * the search, ticks the streets a signed-in player has walked (I1221), and reads the deep links: /encyclopedia/map/#<region>/<street> opens the region with the
 * street picked, as /encyclopedia/map/<region>/#<street> does. Without JavaScript the pages read as
 * they are: every region and street is a real link, and a deep link lands on the street in the list.
 * Street pages and the Places region pages link "On the map" here (streets.mjs, build.mjs placePage).
 *
 * Words about the remake are ours, plain, no em-dashes (tests/player-copy-dev-refs.test.js: no file names).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { esc, fmt } from './parts.mjs';
import { GIANT_NAMES, MAP_ART_NOTE, kindOf } from './streets.mjs';

const root = join(import.meta.dirname, '..', '..');
const PUB = join(root, 'public');
const json = (rel) => JSON.parse(readFileSync(join(PUB, rel), 'utf8'));
const mod = (name) => import(join(PUB, 'js', name));

/** The section's path from the site root. */
export const MAP_PATH = 'encyclopedia/map/';
/** The search box's data, beside the World view. */
export const MAP_DATA = `${MAP_PATH}streets.json`;
/** A region's view, at a street when one is named, from a page two folders under /encyclopedia/ (a street's page, a Places region's page). */
export const regionMapFromEntry = (region, street = '') => `../../map/${region}/${street ? `#${street}` : ''}`;
/** The deep link to a street on the World view's address (map.js opens its region). */
export const mapDeepLink = (p, region, street = '') => `${p}${MAP_PATH}#${region}${street ? `/${street}` : ''}`;

export const MAP_TEXT = Object.freeze({
  title: 'World map',
  kicker: 'World map',
  lead: (regions, streets) => `Tiny Speck’s painted map of Ur, with all ${fmt(regions)} regions the remake has and their ${fmt(streets)} streets. Pick a region to see its streets as the game’s Map draws them, then a street for its page.`,
  caption: 'Tiny Speck’s own painted chart of the world. Pick a region on it, or from the list under it.',
  offChart: 'Not on the world map',
  offChartLead: 'Places the painted chart never drew: under the ground, high in the towers, and the places quests and parties take you.',
  regions: 'Every region',
  regionsLead: 'Each region’s map, and its streets. A street’s name opens its page.',
  find: 'Find a street',
  findHint: 'Type a street or region',
  zoomHint: 'Drag to move the map, pinch or use the wheel to zoom.',
  regionLead: (n, name) => `The streets of ${name} as the game’s Map draws them. ${n === 1 ? 'Its street links' : `All ${fmt(n)} of its streets link`} to their pages.`,
  regionCaption: 'Point at a street for a few facts about it, or pick it for its page. A GO button opens the region its road leads to.',
  closedNote: 'A blue road with a sign at its middle is a street a new world keeps closed until players finish its street project.',
  closed: 'Closed on a new world until players finish its street project.',
  starter: 'Every new player starts here.',
  streets: 'Streets on this map',
  more: 'Not drawn on this map',
  moreLead: 'Places of this region its map does not draw: subway stations, rooms and floors behind doors.',
  roads: 'Roads to other regions',
  placesLink: (name) => `${name} in Places`,
  worldLink: 'World map',
  openPage: 'Open its page',
});

/** The facts a street's card and list row say, from what its page already computed (streets.mjs addStreets). */
export function streetFacts(e, { info, d }) {
  const st = e.street;
  const out = [];
  const stores = [st.store, ...st.npcStores.map((v) => v.store)].filter(Boolean).map((k) => info(`stores:${k}`)?.name).filter(Boolean);
  if (stores.length) out.push(`${stores.join(', ')}`);
  if (st.giant) out.push(`Shrine to ${GIANT_NAMES[st.giant] || st.giant}`);
  if (st.station) out.push(`${st.station.name} subway station`);
  else if (st.surface) out.push(`Stairs down to the ${st.surface.name} subway station`);
  const animals = st.here.filter(([cls]) => kindOf(cls) === 'Animals')
    .map(([cls, n]) => { const k = d.keyOf(cls); return k && info(k) && k.startsWith('animals:') ? `${info(k).name}${n > 1 ? ` ${fmt(n)}` : ''}` : ''; })
    .filter(Boolean).slice(0, 4);
  if (animals.length) out.push(animals.join(', '));
  if (st.gardens) out.push(st.gardens > 1 ? `${fmt(st.gardens)} community gardens` : 'A community garden');
  return out;
}

/**
 * The game's region map (renderHubMapSvg) made a page's: each street drawn as a link to its page
 * (data-street: its slug), its name the same link (one tab stop a street: the name's link is not
 * tabbed to), each GO button a link to the region it leads to, the icons no tab stops of their own
 * (the game's arrow-key tips are the game's), and every picture's address from this page.
 */
export function linkRegionSvg(svg, { p, streetOf, regionOf }) {
  const bySeg = new Map();
  let out = svg.replace(/<g class="map-street ([^"]*)" data-tsid="([^"]+)" data-label="([^"]*)" data-segment="([^"]+)" data-ctx="map-street"((?: data-building="1")?)>([\s\S]*?)<\/g>/g,
    (all, cls, tsid, label, seg, building, inner) => {
      const e = streetOf(tsid);
      const closed = Boolean(building);
      const body = inner.replace(/<title>[^<]*<\/title>/, closed ? `<title>${esc(e?.name || label)}: ${esc(MAP_TEXT.closed)}</title>` : '');
      const g = `<g class="map-street ${cls}" data-tsid="${tsid}" data-segment="${seg}"${closed ? ' data-building="1"' : ''}>${body}</g>`;
      if (!e) return g;
      bySeg.set(seg, e);
      const words = `${e.name}${closed ? `. ${MAP_TEXT.closed}` : ''}`;
      return `<a class="map-street-link" href="${p}${e.href}" data-street="${esc(e.id)}" aria-label="${esc(words)}">${g}</a>`;
    });
  out = out.replace(/<text class="(map-label[^"]*)" data-segment="([^"]+)"([^>]*)>([^<]*)<\/text>/g, (all, cls, seg, rest, name) => {
    const e = bySeg.get(seg);
    return e ? `<a class="map-label-link" href="${p}${e.href}" data-street="${esc(e.id)}" tabindex="-1" aria-hidden="true">${all}</a>` : all;
  });
  out = out.replace(/<g class="map-hub-go" data-hub="([^"]*)" data-label="([^"]*)"([^>]*)>([\s\S]*?)<\/g>/g, (all, hub, label, rest, inner) => {
    const r = regionOf(hub);
    const g = `<g class="map-hub-go" data-hub="${hub}"${rest}>${inner}</g>`;
    return r ? `<a class="map-go-link" href="../${esc(r.id)}/" aria-label="${esc(`GO to ${r.name}: its map`)}">${g}</a>` : g;
  });
  out = out.replace(/(<g class="map-icon [^"]*") tabindex="-?\d+"/g, '$1');
  out = out.replace(/ (href|data-hi)="(assets\/[^"]+)"/g, ` $1="${p}$2"`);
  return out;
}

/** A region's quad (WORLD_MAP) as polygon points. */
const quadPoints = (quad) => quad.map((pt) => pt.join(',')).join(' ');

/**
 * Everything under /encyclopedia/map/: { files: { path: html or json }, regions } (build.mjs keys and
 * writes them). `shell` is build.mjs's page frame, `entrySearch` the encyclopedia's jump-to-search form.
 */
export async function mapPages({ d, info, shell, entrySearch }) {
  const [{ WORLD_MAP }, { buildHubMapView, renderHubMapSvg }, { HUB_MAP_BACKGROUNDS }] = await Promise.all([mod('map-views-data.js'), mod('map-graph.js'), mod('hub-map-backgrounds.js')]);
  const index = json('assets/streets/index.json');
  const places = [...d.entries.values()].filter((e) => e.section === 'places')
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  const streets = [...d.entries.values()].filter((e) => e.section === 'streets');
  const byPlace = new Map(places.map((pl) => [pl.key, []]));
  for (const e of streets) byPlace.get(e.street.place)?.push(e);
  for (const list of byPlace.values()) list.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id));
  const placeOfHub = new Map(places.map((pl) => [String(pl.hubId), pl]));
  const href = (e) => `encyclopedia/streets/${e.id}/`;
  const files = {};

  // -- Region views
  const regions = [];
  for (const pl of places) {
    const hub = json(`assets/maps/hubs/hub-${pl.hubId}.json`);
    const view = buildHubMapView(hub, '', index.streets);
    const streetOf = (tsid) => {
      const k = d.streetKeyOf(tsid);
      const e = k && d.entries.get(k);
      return e ? { ...e, href: href(e) } : null;
    };
    // A street a new world keeps closed (its project not built) is drawn as the game draws one being built.
    for (const s of view.streets) if (streetOf(s.loadedTsid || s.tsid)?.street.project?.closed) s.building = true;
    const drawnOn = new Set(view.streets.filter((s) => s.loaded && !s.hidden).map((s) => streetOf(s.loadedTsid)?.id).filter(Boolean));
    const p = '../../../';
    const svg = linkRegionSvg(renderHubMapSvg(view), { p, streetOf, regionOf: (hubId) => placeOfHub.get(String(hubId)) || null });
    const list = byPlace.get(pl.key) || [];
    const row = (e) => {
      const facts = streetFacts(e, { info, d });
      const closed = e.street.project?.closed;
      // data-tsid (I1221): map.js ticks the streets a signed-in player has walked by it.
      return `<li id="${esc(e.id)}" class="wm-street${closed ? ' is-closed' : ''}" data-tsid="${esc(e.street.tsid)}"><a href="${p}${href(e)}">${esc(e.name)}</a>${facts.length ? `<p class="wm-facts">${facts.map(esc).join(' · ')}</p>` : ''}${closed ? `<p class="wm-closed">${esc(MAP_TEXT.closed)}</p>` : ''}${e.street.starter ? `<p class="wm-facts">${esc(MAP_TEXT.starter)}</p>` : ''}</li>`;
    };
    const drawn = list.filter((e) => drawnOn.has(e.id));
    const more = list.filter((e) => !drawnOn.has(e.id));
    const exits = [...new Map(view.hubs.map((h) => [h.hubId, placeOfHub.get(h.hubId)]).filter(([, r]) => r && r !== pl)).values()];
    // What the painting is (G522, as the street pages say it).
    const bg = view.bgSoft ? HUB_MAP_BACKGROUNDS[String(pl.hubId)] : null;
    const art = bg ? MAP_ART_NOTE[bg.noThumb ? 'layout' : bg.repainted ? 'repainted' : 'thumbnail'] : '';
    const someClosed = view.streets.some((s) => s.building && !s.hidden);
    const body = `
  <header class="masthead note-head cat-head wm-head">
    <div class="wrap">
      <div class="ency-entry-top">
      <p class="kicker"><a href="../../">Groddle Encyclopedia</a> · <a href="../">${esc(MAP_TEXT.worldLink)}</a> · ${esc(pl.name)}</p>
      ${entrySearch('../../')}
      </div>
      <h1>${esc(pl.name)}</h1>
      <p class="lead">${esc(MAP_TEXT.regionLead(list.length, pl.name))}</p>
      <p class="wm-links"><a href="../">${esc(MAP_TEXT.worldLink)}</a> · <a href="${p}encyclopedia/places/${esc(pl.id)}/">${esc(MAP_TEXT.placesLink(pl.name))}</a></p>
      ${findBox()}
    </div>
  </header>

  <main class="band cat-main wm-main" data-map="region" data-region="${esc(pl.id)}" data-map-root="../">
    <div class="wrap">
      <figure class="wm-map">
        <div class="wm-frame"><div class="wm-canvas">${svg}</div><div class="wm-card" aria-hidden="true" hidden></div></div>
        <p class="wm-hint" hidden>${esc(MAP_TEXT.zoomHint)}</p>
        <figcaption>${esc(MAP_TEXT.regionCaption)}${someClosed ? ` ${esc(MAP_TEXT.closedNote)}` : ''}${art ? ` ${esc(art)}` : ''}</figcaption>
      </figure>
      ${exits.length ? `<section class="ency-group wm-exits" aria-labelledby="roads-h"><h2 id="roads-h">${esc(MAP_TEXT.roads)}</h2><ul class="wm-chips">${exits.map((r) => `<li><a href="../${esc(r.id)}/">${esc(r.name)}</a></li>`).join('')}</ul></section>` : ''}
      <section class="ency-group" aria-labelledby="wm-streets-h">
        <h2 id="wm-streets-h">${esc(MAP_TEXT.streets)} <span class="count">${fmt(drawn.length)}</span></h2>
        <ul class="wm-streets">
          ${drawn.map(row).join('\n          ')}
        </ul>
      </section>
      ${more.length ? `<section class="ency-group" aria-labelledby="wm-more-h">
        <h2 id="wm-more-h">${esc(MAP_TEXT.more)} <span class="count">${fmt(more.length)}</span></h2>
        <p class="ency-lead-small">${esc(MAP_TEXT.moreLead)}</p>
        <ul class="wm-streets">
          ${more.map(row).join('\n          ')}
        </ul>
      </section>` : ''}
    </div>
  </main>
`;
    files[`${MAP_PATH}${pl.id}/index.html`] = shell({
      p: '../../../', title: `${pl.name} map · Groddle Encyclopedia`, body, css: 'encyclopedia/map.css', module: 'encyclopedia/map.js', hook: true,
      description: `The map of ${pl.name}, a region of Ur in Tiny Speck’s Glitch: its ${fmt(list.length)} streets in the Groddle Afternoon remake, each linking its page.`,
    });
    regions.push({ place: pl, streets: list, drawn: drawnOn, world: WORLD_MAP.regions[String(pl.hubId)] || null });
  }

  // -- The World view
  const p = '../../';
  const onChart = regions.filter((r) => r.world);
  const offChart = regions.filter((r) => !r.world);
  const { w, h } = WORLD_MAP;
  const count = (n) => `${fmt(n)} street${n === 1 ? '' : 's'}`;
  const hotspots = onChart.map((r) => {
    const c = r.world.card;
    return `<a class="world-region" href="${esc(r.place.id)}/" data-region="${esc(r.place.id)}" aria-label="${esc(`${r.place.name}, ${count(r.streets.length)}`)}"${c ? ` data-card="${p}${esc(c.href)}" data-box="${c.box.join(' ')}" data-m="${c.m.join(' ')}"` : ''}><title>${esc(r.place.name)}</title><polygon class="world-region-hit" points="${quadPoints(r.world.quad)}"/></a>`;
  }).join('');
  const worldSvg = `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" class="world-map-svg wm-world-svg" role="group" aria-label="The world map of Ur">`
    + `<image class="world-chart" href="${p}${WORLD_MAP.unlocked}" data-hi="${p}${WORLD_MAP.unlockedHi}" width="${w}" height="${h}" preserveAspectRatio="none"/>`
    + `<image class="world-frames" href="${p}${WORLD_MAP.frames}" width="${w}" height="${h}" preserveAspectRatio="none" pointer-events="none"/>`
    + `<g class="world-regions">${hotspots}</g><g class="world-card-layer" pointer-events="none"></g></svg>`;
  const regionRow = (r) => `<li id="${esc(r.place.id)}" class="wm-region"><h3><a href="${esc(r.place.id)}/">${esc(r.place.name)}</a> <span class="count">${count(r.streets.length)}</span></h3>
          <ul class="wm-names">${r.streets.map((e) => `<li id="${esc(r.place.id)}/${esc(e.id)}"><a href="../streets/${esc(e.id)}/">${esc(e.name)}</a></li>`).join('')}</ul></li>`;
  const pic = (r) => (r.place.icon ? `<img src="${p}${esc(r.place.icon.src)}" alt="" width="75" height="46" loading="lazy" decoding="async" />` : '');
  const total = regions.reduce((n, r) => n + r.streets.length, 0);
  const worldBody = `
  <header class="masthead note-head cat-head wm-head">
    <div class="wrap">
      <div class="ency-entry-top">
      <p class="kicker"><a href="../">Groddle Encyclopedia</a> · ${esc(MAP_TEXT.kicker)}</p>
      ${entrySearch('../')}
      </div>
      <h1>${esc(MAP_TEXT.title)}</h1>
      <p class="lead">${esc(MAP_TEXT.lead(regions.length, total))}</p>
      ${findBox()}
    </div>
  </header>

  <main class="band cat-main wm-main" data-map="world" data-map-root="">
    <div class="wrap">
      <figure class="wm-map wm-world">
        <div class="wm-frame"><div class="wm-canvas">${worldSvg}</div></div>
        <p class="wm-hint" hidden>${esc(MAP_TEXT.zoomHint)}</p>
        <p class="wm-status" aria-live="polite"></p>
        <figcaption>${esc(MAP_TEXT.caption)}</figcaption>
      </figure>
      <section class="ency-group wm-off" aria-labelledby="wm-off-h">
        <h2 id="wm-off-h">${esc(MAP_TEXT.offChart)} <span class="count">${fmt(offChart.length)}</span></h2>
        <p class="ency-lead-small">${esc(MAP_TEXT.offChartLead)}</p>
        <ul class="wm-off-list">${offChart.map((r) => `<li><a class="wm-off-region" href="${esc(r.place.id)}/" data-region="${esc(r.place.id)}">${pic(r)}<span>${esc(r.place.name)}</span> <span class="count">${count(r.streets.length)}</span></a></li>`).join('')}</ul>
      </section>
      <section class="ency-group" aria-labelledby="wm-regions-h">
        <h2 id="wm-regions-h">${esc(MAP_TEXT.regions)} <span class="count">${fmt(regions.length)}</span></h2>
        <p class="ency-lead-small">${esc(MAP_TEXT.regionsLead)}</p>
        <ul class="wm-regions">
          ${regions.map(regionRow).join('\n          ')}
        </ul>
      </section>
    </div>
  </main>
`;
  files[`${MAP_PATH}index.html`] = shell({
    p, title: `${MAP_TEXT.title} · Groddle Encyclopedia`, body: worldBody, css: 'encyclopedia/map.css', module: 'encyclopedia/map.js', hook: true,
    description: `The world map of Ur from Tiny Speck’s Glitch: ${regions.length} regions and ${fmt(total)} streets of the Groddle Afternoon remake, each region’s map and every street’s page.`,
  });

  // -- The search box's data: [slug, name, region] per street, and the regions by slug.
  const data = {
    regions: Object.fromEntries(regions.map((r) => [r.place.id, r.place.name])),
    streets: regions.flatMap((r) => r.streets.map((e) => [e.id, e.name, r.place.id])),
  };
  files[MAP_DATA] = `${JSON.stringify(data).replace(/\],\[/g, '],\n[')}\n`;
  return { files, regions, count: regions.length };
}

/** The search box (shown by map.js; without JavaScript the lists are the way in). */
function findBox() {
  return `<div class="wm-find" role="search" hidden>
        <label class="history-search cat-search" for="wm-q"><span class="visually-hidden">${esc(MAP_TEXT.find)}</span>
          <input id="wm-q" type="search" placeholder="${esc(MAP_TEXT.find)}: ${esc(MAP_TEXT.findHint.toLowerCase())}" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="wm-results" aria-autocomplete="list" />
        </label>
        <ul id="wm-results" class="wm-results" role="listbox" aria-label="${esc(MAP_TEXT.find)}" hidden></ul>
      </div>`;
}
