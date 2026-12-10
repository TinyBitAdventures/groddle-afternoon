/**
 * Report #1153: the Encyclopedia's tree-patch listing sent a player to Old Main Street in Ix, a street
 * nothing in the game leads to, and the Map's search found it under Ix but pointed at no street.
 *
 * Austin's ruling (12-10): drop unreachable streets from search and listings, keep a "Lost streets"
 * page. So:
 *  - no street page, street list, "where to find" list or search row for a street with no way in
 *    (js/exploration.js hasNoWayIn), a Start street (GREETING_LOCATIONS) or an unlisted hall street
 *    (js/group-hall-lot.js hallUnlisted);
 *  - one page, /encyclopedia/streets/lost/, names the lost ones by region, each marked as not
 *    reachable in this game (tools/encyclopedia/lost-streets.mjs);
 *  - the game's Map search (js/map-graph.js mapSearchStreets) lists only streets drawn on their
 *    region's map, as Glitch's did (GSJS locations/location.js get_map 2852-2965; glitch-client
 *    Hub.as 53, WorldModel.as 348-375), and an off-map block lists under its parent street's region.
 *
 * Run: node --test tests/unreachable-streets-1153.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const PUB = join(root, 'public');
const json = (rel) => JSON.parse(readFileSync(join(PUB, rel), 'utf8'));
const read = (rel) => readFileSync(join(PUB, rel), 'utf8');
const G = (t) => String(t || '').replace(/^L/, 'G');

const { hasNoWayIn, GREETING_LOCATIONS, NO_WAY_IN } = await import(join(PUB, 'js/exploration.js'));
const { listHubsFromIndex, mapSearchStreets, buildHubMapView, offMapStreet } = await import(join(PUB, 'js/map-graph.js'));
const { hallUnlisted } = await import(join(PUB, 'js/group-hall-lot.js'));
const { loadEncyclopedia } = await import(join(root, 'tools/encyclopedia/data.mjs'));

const INDEX = json('assets/streets/index.json').streets;
const MAP_INDEX = json('assets/maps/index.json');
const OLD_MAIN = 'GM4103L52ID23';
const LOST_PAGE = 'encyclopedia/streets/lost/index.html';
const unreachable = (tsid, hubId) => hasNoWayIn(tsid, hubId) || GREETING_LOCATIONS.has(G(tsid)) || hallUnlisted(tsid);

/** What each hub's map draws for everyone, read straight from the hub files (not from map-places.json). */
function drawnByHub() {
  const byHub = new Map();
  const dir = join(PUB, 'assets/maps/hubs');
  for (const file of readdirSync(dir).filter((f) => /^hub-\d+\.json$/.test(f))) {
    const hub = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    const view = buildHubMapView(hub, '', INDEX);
    const set = new Set();
    for (const s of view.streets) {
      if (s.hidden) continue;
      for (const t of [s.tsid, s.loadedTsid].filter(Boolean)) set.add(G(t));
    }
    byHub.set(String(hub.hubId), set);
  }
  return byHub;
}

/** A page's words, tags dropped. */
const words = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ');

describe('#1153: the Encyclopedia lists no unreachable street', async () => {
  const ency = await loadEncyclopedia();
  const encyStreets = [...ency.entries.values()].filter((e) => e.section === 'streets');

  it('no street page for a street with no way in (Old Main Street, Old Groddle Forest, SM Apartment 01), a Start street or an unlisted hall street', () => {
    const bad = encyStreets
      .filter((e) => unreachable(e.street.tsid, INDEX[e.street.tsid]?.hubId))
      .map((e) => `${e.street.tsid} ${e.name} (${e.group})`);
    assert.deepEqual(bad, [], `unreachable streets still in the Encyclopedia: ${bad.join(', ')}`);
    assert.equal(ency.streetKeyOf(OLD_MAIN), null, 'Old Main Street has no street page');
  });

  it('the Patch "where to find" list omits unreachable streets', () => {
    const bad = (ency.streetsWith('patch') || []).map((row) => ency.entries.get(row.key)).filter((e) => unreachable(e.street.tsid, INDEX[e.street.tsid]?.hubId));
    assert.deepEqual(bad.map((e) => `${e.street.tsid} ${e.name} (${e.group})`), [], 'unreachable streets listed under Patch');
  });

  it('no region page or region map is left for a region none of whose streets can be reached (Old Groddle Forest)', () => {
    const places = [...ency.entries.values()].filter((e) => e.section === 'places');
    assert.equal(places.some((p) => p.name === 'Old Groddle Forest'), false);
    for (const p of places) {
      const bad = p.streets.filter((st) => unreachable(G(st.tsid), p.hubId));
      assert.deepEqual(bad.map((st) => st.name), [], `${p.name} lists unreachable streets`);
    }
  });

  it('the World map search data (map/streets.json) has no unreachable street', () => {
    const data = json('encyclopedia/map/streets.json');
    const hit = (data.streets || []).filter(([slug, name, region]) => slug === 'old-main-street' || (name === 'Old Main Street' && region === 'ix') || region === 'old-groddle-forest' || /^(Alakol|Bortola|Muufo|Salatu) Start\b/.test(name));
    assert.deepEqual(hit, [], 'unreachable streets in encyclopedia/map/streets.json');
    assert.equal('old-groddle-forest' in (data.regions || {}), false);
  });

  it('the pages that listed Old Main Street no longer name it, and the search has no street row for it', () => {
    for (const page of ['encyclopedia/streets/index.html', 'encyclopedia/places/ix/index.html', 'encyclopedia/map/ix/index.html', 'encyclopedia/map/index.html', 'encyclopedia/items/patch/index.html', 'encyclopedia/streets/with/patch/index.html', 'encyclopedia/items/trant_spice_dead/index.html']) {
      assert.ok(!/Old Main Street/.test(read(page)), `${page} names Old Main Street`);
    }
    for (const page of ['encyclopedia/streets/index.html', 'encyclopedia/items/patch/index.html', 'encyclopedia/map/index.html']) assert.ok(!/Curlingwood/.test(read(page)), `${page} names Curlingwood`);
    const search = json('encyclopedia/search.json').entries;
    // Its only search row is its lost row (the Lost streets page describe, below), never a street page's.
    assert.deepEqual(search.filter((e) => e.n === 'Old Main Street' || e.t === OLD_MAIN || e.n === 'Curlingwood' || (e.s !== 'lost' && /^(Old Main Street|Curlingwood)\b/.test(e.n))), []);
  });
});

describe('#1153: the Lost streets page', () => {
  const html = existsSync(join(PUB, LOST_PAGE)) ? read(LOST_PAGE) : '';
  const text = words(html);

  it('exists, and the Streets index and the search lead to it', () => {
    assert.ok(html, `${LOST_PAGE} is built`);
    assert.ok(/href="lost\/"/.test(read('encyclopedia/streets/index.html')), 'the Streets index links it');
    assert.ok(json('encyclopedia/search.json').entries.some((e) => e.n === 'Lost streets' && e.h === 'encyclopedia/streets/lost/'), 'a search row opens it');
  });

  it('lists Old Main Street under Ix and Curlingwood under Old Groddle Forest, each as not reachable in this game', () => {
    const section = (name) => (html.match(new RegExp(`<section[^>]*data-group="${name}"[\\s\\S]*?</section>`)) || [''])[0];
    assert.match(section('Ix'), /Old Main Street/);
    assert.match(words(section('Ix')), /Old Main Street[^.]*: Can’t be reached in this game\./);
    assert.match(words(section('Ix')), /Retired in Glitch/);
    assert.match(section('Old Groddle Forest'), /Curlingwood/);
    assert.match(words(section('Old Groddle Forest')), /Curlingwood: Can’t be reached in this game\./);
  });

  it('names every street with no way in that the remake has', () => {
    for (const tsid of Object.keys(NO_WAY_IN)) {
      if (!INDEX[tsid]) continue;
      assert.match(text, new RegExp(String(INDEX[tsid].label).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), tsid);
    }
  });

  it('links no lost street as if it were a place to go, and their old addresses forward to it', () => {
    assert.ok(!/href="\.\.\/(old-main-street|curlingwood)\/"/.test(html), 'a lost street links its own page');
    const old = read('encyclopedia/streets/old-main-street/index.html');
    assert.ok(/<meta name="robots" content="noindex" \/>/.test(old), 'the old address is not indexed');
    assert.ok(/url=\.\.\/lost\/#old-main-street"/.test(old), 'the old address forwards to the Lost streets page');
    assert.ok(/id="old-main-street"/.test(html), 'Old Main Street has its anchor on the Lost streets page');
  });

  it('the search finds each lost street by name, marked lost, at its line on the page; no Start or hall street', async () => {
    const data = json('encyclopedia/search.json');
    const rows = data.entries.filter((e) => e.s === 'lost');
    const lines = [...html.matchAll(/<li id="([^"]+)"><strong>([^<]+):<\/strong>/g)].map((m) => ({ id: m[1], name: m[2] }));
    assert.equal(lines.length, 17, 'Old Main Street, 15 Old Groddle Forest streets, SM Apartment 01');
    assert.deepEqual(rows.map((e) => [e.id, e.n, e.h, e.st]).sort(), lines.map((l) => [l.id, `${l.name} (lost street)`, `encyclopedia/streets/lost/#${l.id}`, 'lost']).sort());
    assert.ok(data.sections.some((x) => x.key === 'lost' && x.label === 'Lost streets'), 'the rows have a section of their own');
    assert.deepEqual(rows.filter((e) => /\bStart\b|Group Hall|Machine Room/.test(e.n)).map((e) => e.n), [], 'no Start or hall street is searchable');
    const { createIndex, search } = await import(join(PUB, 'encyclopedia/search-core.js'));
    const index = createIndex(data.entries, data.sections);
    for (const [q, h] of [['Curlingwood', 'encyclopedia/streets/lost/#curlingwood'], ['Old Main Street', 'encyclopedia/streets/lost/#old-main-street']]) {
      assert.equal(search(index, q).hits[0]?.e.h, h, `a search for ${q} opens its line on the Lost streets page`);
    }
  });

  it('plain words: no em-dashes, no I or we', () => {
    assert.ok(text && !/—/.test(text), 'no em-dashes');
    assert.deepEqual(text.match(/\b(I|we|We|our|Our)\b/g) || [], [], 'no I or we');
  });
});

describe('#1153: the Map search lists only streets it can point to', () => {
  const hubs = listHubsFromIndex(MAP_INDEX);
  const drawnData = json('assets/content/map-places.json').drawn;
  const rows = mapSearchStreets(INDEX, hubs, { drawn: drawnData });
  const drawn = drawnByHub();

  it('omits streets with no way in, Start streets and unlisted hall streets', () => {
    const bad = rows
      .map((r) => {
        const [, hubId, tsid] = r.value.split(':');
        return { tsid, hubId, label: r.label, hint: r.hint };
      })
      .filter((s) => unreachable(s.tsid, s.hubId) || unreachable(s.tsid, INDEX[s.tsid]?.hubId));
    assert.deepEqual(bad.map((s) => `${s.tsid} ${s.label} (${s.hint})`), [], 'unreachable or hidden streets still returned by mapSearchStreets');
    assert.equal(rows.some((r) => r.label === 'Old Main Street'), false);
  });

  it('every row can be pointed to on its region map: drawn there, or an off-map block whose parent street is drawn there', () => {
    const unmapped = [];
    for (const r of rows) {
      const [, hubId, tsid] = r.value.split(':');
      const parent = offMapStreet(tsid);
      const target = drawn.get(hubId)?.has(G(tsid)) ? G(tsid) : G(parent?.tsid);
      if (!drawn.get(hubId)?.has(target)) unmapped.push(`${tsid} ${r.label} (${r.hint})`);
    }
    assert.deepEqual(unmapped, [], `${unmapped.length} searchable streets have no drawn line on their hub map`);
  });

  it('an off-map block whose parent is drawn resolves to its parent street\'s region (Quarter and treehouse blocks)', () => {
    const viaParent = rows.filter((r) => {
      const [, hubId, tsid] = r.value.split(':');
      return !drawn.get(hubId)?.has(G(tsid)) && offMapStreet(tsid)?.hubId === hubId;
    });
    assert.ok(viaParent.length >= 11, `${viaParent.length} blocks resolve to a parent`);
    assert.ok(viaParent.some((r) => r.value === 'street:76:GQRII1100BLOCK1' && r.hint === 'Alakol'), 'Isalan Interval Quarter, 1100 block, under Alakol');
  });

  it('the map-places data the game hands it agrees with the hub files', () => {
    assert.ok(drawnData, 'map-places.json carries `drawn`');
    for (const h of hubs) assert.deepEqual(new Set(drawnData[h.hubId] || []), drawn.get(h.hubId) || new Set(), `hub ${h.hubId} ${h.hubName}`);
  });

  it('the game passes what each map draws to the search', () => {
    const src = readFileSync(join(PUB, 'game.js'), 'utf8');
    assert.ok(/mapSearchStreets\(STREET_INDEX\.streets, hubs, \{ drawn\b/.test(src), 'game.js passes { drawn } to mapSearchStreets');
  });
});
