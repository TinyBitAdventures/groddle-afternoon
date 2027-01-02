/**
 * I400: the World map in the Encyclopedia (tools/encyclopedia/map.mjs, public/encyclopedia/map.js).
 * Players asked for a world map on the website. The World view is Tiny Speck's
 * painted chart with every region the remake has as a link; each region's view is the game's own
 * region map (js/map-graph.js renderHubMapSvg) with every street a link to its page; deep links
 * (/encyclopedia/map/#<region>/<street>, /encyclopedia/map/<region>/#<street>) pick a street; street
 * pages and the Places region pages link "On the map". Reads the built pages (node
 * tools/encyclopedia/build.mjs; tests/encyclopedia.test.js runs --check, so they are current).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { WORLD_MAP } from '../public/js/map-views-data.js?v=07734585';
import { buildHubMapView, renderHubMapSvg } from '../public/js/map-graph.js?v=2a4067b2';
import { MAP_DATA, MAP_PATH, MAP_TEXT, linkRegionSvg, mapDeepLink, regionMapFromEntry } from '../tools/encyclopedia/map.mjs';
import { findStreets, fold, parseMapHash, regionAddress } from '../public/encyclopedia/map.js?v=e21656fb';

const pub = join(import.meta.dirname, '..', 'public');
const read = (rel) => readFileSync(join(pub, rel), 'utf8');
/** A page-relative link as a file under public/ (a folder link is its index.html). */
const target = (from, href) => {
  const path = posix.normalize(posix.join(posix.dirname(from), href.replace(/[?#].*$/, '')));
  return path.endsWith('/') ? `${path}index.html` : path;
};
const WORLD = `${MAP_PATH}index.html`;
const world = read(WORLD);
const svgOf = (html) => html.slice(html.indexOf('<svg'), html.indexOf('</svg>') + 6);
const search = JSON.parse(read('encyclopedia/search.json')).entries;
const places = search.filter((e) => e.s === 'places');
const streets = search.filter((e) => e.s === 'streets');
const regionPage = (id) => `${MAP_PATH}${id}/index.html`;
const data = JSON.parse(read(MAP_DATA));

describe('I400 the World view', () => {
  it('every region the remake has is on it: a spot on the painted chart, or in the row of regions the chart never drew', () => {
    assert.ok(places.length >= 50, `${places.length} regions`);
    const chart = svgOf(world);
    const spots = [...chart.matchAll(/<a class="world-region" href="([^"]+)\/" data-region="([^"]+)"/g)].map((m) => m[2]);
    const off = [...world.matchAll(/<a class="wm-off-region" href="([^"]+)\/" data-region="([^"]+)"/g)].map((m) => m[2]);
    assert.deepEqual([...spots, ...off].sort(), places.map((p) => p.id).sort());
    assert.equal(new Set(spots).size, spots.length);
    // Every region Tiny Speck's chart drew is a spot, at the game's own frame for it.
    assert.equal(spots.length, Object.keys(WORLD_MAP.regions).length);
    for (const [hubId, r] of Object.entries(WORLD_MAP.regions)) {
      assert.ok(chart.includes(`points="${r.quad.map((pt) => pt.join(',')).join(' ')}"`), `hub ${hubId}'s frame`);
    }
    for (const id of [...spots, ...off]) assert.ok(existsSync(join(pub, regionPage(id))), `${id}'s map`);
  });

  it('is Tiny Speck\'s painted chart, with its Retina twin, and each spot is named', () => {
    const chart = svgOf(world);
    const img = /<image class="world-chart" href="([^"]+)" data-hi="([^"]+)"/.exec(chart);
    assert.ok(img, 'the painted chart is drawn');
    assert.match(img[1], /world_map_unlocked\.jpg/);
    assert.match(img[2], /world_map_unlocked@2x\.webp/);
    for (const href of [img[1], img[2]]) assert.ok(existsSync(join(pub, target(WORLD, href))), href);
    for (const m of chart.matchAll(/<a class="world-region"[^>]*aria-label="([^"]+)"[^>]*>(<title>[^<]+<\/title>)/g)) {
      assert.match(m[1], /^[^,]+, [\d,]+ streets?$/);
      assert.ok(m[2].length > 15);
    }
    // A spot's hover card is the game's (its thumbnail and lettered name), and the file is there.
    for (const m of chart.matchAll(/data-card="([^"]+)"/g)) assert.ok(existsSync(join(pub, target(WORLD, m[1]))), m[1]);
  });

  it('lists every region and every street as plain links, each street at its deep link\'s anchor', () => {
    for (const p of places) assert.match(world, new RegExp(`<li id="${p.id}" class="wm-region"><h3><a href="${p.id}/">`));
    const ids = [...world.matchAll(/<li id="([^"/]+)\/([^"]+)"><a href="([^"]+)">/g)];
    assert.equal(ids.length, streets.length);
    for (const [, region, slug, href] of ids) {
      assert.equal(href, `../streets/${slug}/`);
      assert.ok(existsSync(join(pub, target(WORLD, href))), href);
      assert.ok(data.regions[region], region);
    }
  });
});

describe('I400 a region\'s view', () => {
  it('is the game\'s region map: the same streets drawn where the game draws them', () => {
    const index = JSON.parse(read('assets/streets/index.json'));
    for (const id of ['groddle-forest', 'groddle-meadow', 'naraka', 'kloro']) {
      const page = read(regionPage(id));
      const svg = svgOf(page);
      const lines = [...svg.matchAll(/<line class="map-seg [^"]*" x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"/g)].map((m) => m.slice(1).join(','));
      const file = readdirSync(join(pub, 'assets/maps/hubs')).find((f) => {
        const hub = JSON.parse(read(`assets/maps/hubs/${f}`));
        return svg.includes(`aria-label="${hub.hubName.replace(/&/g, '&amp;')} street map"`);
      });
      assert.ok(file, `${id}: a hub file`);
      const game = renderHubMapSvg(buildHubMapView(JSON.parse(read(`assets/maps/hubs/${file}`)), '', index.streets));
      const gameLines = [...game.matchAll(/<line class="map-seg [^"]*" x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"/g)].map((m) => m.slice(1).join(','));
      assert.deepEqual(lines.sort(), gameLines.sort(), `${id}: the game's street lines`);
      assert.equal(/viewBox="([^"]+)"/.exec(svg)[1], /viewBox="([^"]+)"/.exec(game)[1]);
    }
  });

  it('every street link on every region map and list resolves to that street\'s page, by the street pages\' own slug', () => {
    const bySlug = new Map(streets.map((e) => [e.id, e]));
    let links = 0;
    const listed = new Set();
    for (const p of places) {
      const rel = regionPage(p.id);
      const page = read(rel);
      for (const m of svgOf(page).matchAll(/<a class="map-(?:street|label)-link" href="([^"]+)" data-street="([^"]+)"/g)) {
        assert.equal(m[1], `../../../encyclopedia/streets/${m[2]}/`);
        assert.ok(bySlug.has(m[2]), `${rel}: ${m[2]} is a street page`);
        assert.ok(existsSync(join(pub, target(rel, m[1]))), m[1]);
        links += 1;
      }
      for (const m of page.matchAll(/<li id="([^"]+)" class="wm-street[^"]*"(?: data-tsid="[^"]+")?><a href="([^"]+)">/g)) {
        assert.equal(m[2], `../../../encyclopedia/streets/${m[1]}/`);
        assert.ok(existsSync(join(pub, target(rel, m[2]))), m[2]);
        listed.add(m[1]);
      }
      // GO buttons lead to the region maps they name.
      for (const m of svgOf(page).matchAll(/<a class="map-go-link" href="([^"]+)"/g)) assert.ok(existsSync(join(pub, target(rel, m[1]))), `${rel}: ${m[1]}`);
      // One tab stop a street (its road); its name's link and the icons take none.
      assert.doesNotMatch(svgOf(page), /<g class="map-icon[^"]*" tabindex=/);
      for (const m of svgOf(page).matchAll(/<a class="map-label-link"[^>]*>/g)) assert.match(m[0], /tabindex="-1" aria-hidden="true"/);
    }
    assert.ok(links > 1000, `${links} links on the maps`);
    // Every street page is on its region's view, drawn or in the list of places the map does not draw.
    assert.deepEqual([...listed].sort(), streets.map((e) => e.id).sort());
  });

  it('marks the streets a new world keeps closed, as their pages say', () => {
    const page = read(regionPage('groddle-forest'));
    const closed = [...page.matchAll(/<li id="([^"]+)" class="wm-street is-closed"(?: data-tsid="[^"]+")?>/g)].map((m) => m[1]);
    assert.ok(closed.length > 0);
    for (const slug of closed) {
      assert.match(read(`encyclopedia/streets/${slug}/index.html`), /On a new world this street is still to be built/, slug);
      assert.match(svgOf(page), new RegExp(`<a class="map-street-link" href="[^"]+" data-street="${slug}" aria-label="[^"]*${MAP_TEXT.closed}"><g class="map-street travelable building"`));
    }
    const open = [...page.matchAll(/<li id="([^"]+)" class="wm-street"(?: data-tsid="[^"]+")?>/g)].map((m) => m[1]);
    for (const slug of open) assert.doesNotMatch(read(`encyclopedia/streets/${slug}/index.html`), /On a new world this street is still to be built/, slug);
    assert.ok(page.includes(MAP_TEXT.closedNote));
  });

  it('a street\'s row carries the facts its card shows (vendor, shrine, animals)', () => {
    const row = /<li id="hechey-track" class="wm-street"(?: data-tsid="[^"]+")?>([\s\S]*?)<\/li>/.exec(read(regionPage('groddle-forest')))[1];
    assert.match(row, /<p class="wm-facts">[^<]*Shrine to Mab[^<]*Piggy \d+/);
    assert.ok(row.includes(MAP_TEXT.starter));
  });

  it('linkRegionSvg leaves a street without a page drawn but unlinked', () => {
    const svg = '<svg><g class="map-street travelable" data-tsid="GX" data-label="X" data-segment="LX" data-ctx="map-street"><line class="map-seg travelable" x1="1" y1="2" x2="3" y2="4"/></g>'
      + '<text class="map-label loaded" data-segment="LX" x="1" y="1">X</text><g class="map-hub-go" data-hub="9" data-label="To: Y" style="--go-c: red"><circle/></g></svg>';
    const out = linkRegionSvg(svg, { p: '../', streetOf: () => null, regionOf: () => null });
    assert.doesNotMatch(out, /<a /);
    assert.match(out, /<g class="map-street travelable" data-tsid="GX" data-segment="LX">/);
  });
});

describe('I400 deep links and the search', () => {
  it('the World view\'s #<region>/<street> opens that region at the street', () => {
    const regions = new Set(Object.keys(data.regions));
    assert.deepEqual(parseMapHash('#groddle-forest/hechey-track', regions), { region: 'groddle-forest', street: 'hechey-track' });
    assert.deepEqual(parseMapHash('#naraka', regions), { region: 'naraka', street: '' });
    assert.equal(parseMapHash('#wm-regions-h', regions), null);
    assert.equal(regionAddress('', 'groddle-forest', 'hechey-track'), 'groddle-forest/#hechey-track');
    assert.equal(mapDeepLink('../../', 'groddle-forest', 'hechey-track'), '../../encyclopedia/map/#groddle-forest/hechey-track');
    // Known streets: the region view has the street (row and road), and without JavaScript the World view lands on it in the list.
    for (const [region, slug] of [['groddle-forest', 'hechey-track'], ['groddle-meadow', 'gregarious-grange'], ['ix', 'baby-steppes']]) {
      const page = read(regionPage(region));
      assert.match(page, new RegExp(`<li id="${slug}" class="wm-street`), `${region}/${slug}`);
      assert.match(svgOf(page), new RegExp(`data-street="${slug}"`), `${region}/${slug} is drawn`);
      assert.match(world, new RegExp(`<li id="${region}/${slug}">`));
    }
  });

  it('every street page links On the map to its spot, and every Places region page to its streets\' spots', () => {
    for (const e of streets) {
      const rel = `${e.h}index.html`;
      const m = /<a class="st-on-map" href="([^"]+)">On the map<\/a>/.exec(read(rel));
      assert.ok(m, `${rel}: On the map`);
      const [file, slug] = [target(rel, m[1]), m[1].split('#')[1]];
      assert.equal(slug, e.id);
      assert.match(read(file), new RegExp(`<li id="${slug}" class="wm-street`), `${rel} -> ${file}`);
    }
    for (const p of places) {
      const rel = `encyclopedia/places/${p.id}/index.html`;
      const page = read(rel);
      assert.ok(page.includes(`href="${regionMapFromEntry(p.id)}"`), `${rel}: the map of the region`);
      assert.ok(existsSync(join(pub, target(rel, regionMapFromEntry(p.id)))));
      for (const m of page.matchAll(/<a class="ency-on-map" href="([^"]+#([^"]+))">On the map<\/a>/g)) {
        assert.match(read(target(rel, m[1])), new RegExp(`<li id="${m[2]}" class="wm-street`), `${rel}: ${m[1]}`);
      }
    }
  });

  it('the search finds streets and regions by name, the exact name first', () => {
    assert.equal(data.streets.length, streets.length);
    assert.equal(findStreets(data, 'hechey')[0].street, 'hechey-track');
    assert.deepEqual(findStreets(data, 'Groddle Forest')[0], { kind: 'region', region: 'groddle-forest', street: '', name: 'Groddle Forest', in: 'Region' });
    assert.ok(findStreets(data, 'grange').some((r) => r.street === 'gregarious-grange'));
    assert.equal(findStreets(data, 'zzqx').length, 0);
    assert.ok(findStreets(data, 'a').length <= 8);
    assert.equal(fold('Éa’s Lair'), 'ea s lair');
  });

  it('the Encyclopedia home and its search lead to the World map', () => {
    assert.match(read('encyclopedia/index.html'), /<a href="map\/">The world map<\/a>/);
    assert.ok(search.some((e) => e.s === 'lists' && e.id === 'map' && e.h === MAP_PATH));
  });
});

describe('I400 every page of it', () => {
  const pages = [WORLD, ...places.map((p) => regionPage(p.id))];
  it('has the site header, the theme switch, the map script and stylesheet, and no em-dash', () => {
    for (const rel of pages) {
      const html = read(rel);
      assert.match(html, /<script src="[^"]*site\/theme\.js[^"]*"><\/script>/, rel);
      assert.match(html, /class="site-nav-theme"/, rel);
      assert.match(html, /<script type="module" src="[^"]*encyclopedia\/map\.js\?v=[0-9a-f]{8}"><\/script>/, rel);
      assert.match(html, /<link rel="stylesheet" href="[^"]*encyclopedia\/map\.css[^"]*" \/>/, rel);
      assert.doesNotMatch(html.replace(/<svg[\s\S]*?<\/svg>/g, ''), /—/, rel);
      // Ids are unique (a street's slug is its row's id on its region's view).
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
      assert.equal(new Set(ids).size, ids.length, `${rel}: duplicate ids`);
    }
    for (const text of Object.values(MAP_TEXT)) assert.doesNotMatch(typeof text === 'function' ? text(2, 'X') : text, /—/);
  });

  it('the map reads on a phone: the frame stands taller, the page never scrolls sideways', () => {
    const css = read('encyclopedia/map.css');
    assert.match(css, /@media \(max-width: 700px\) \{\s*\.wm-js \.wm-canvas \{ aspect-ratio: auto; height: min\(/);
    assert.match(css, /\.wm-frame \{ position: relative;[^}]*overflow: hidden;/);
  });
});
