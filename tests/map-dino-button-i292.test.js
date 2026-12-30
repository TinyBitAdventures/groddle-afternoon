/**
 * I292 (ours): a dinosaur button beside World and Subway opens the map of the Dino doors (Moshi Moshi Oshilatis), and
 * each GO there names the street its door opens on.
 * Run: node --test tests/map-dino-button-i292.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DINO_DOOR_HUB, DINO_DOOR_STREETS, buildHubMapView, layoutHubMapMarks, quadsOverlap, renderHubMapSvg } from '../public/js/map-graph.js?v=2aa28e61';
import { mapViewPressed } from '../public/js/map-views.js?v=30a26341';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
const STREETS = JSON.parse(read('assets/streets/index.json')).streets;
const viewOf = (id, streets = STREETS) => buildHubMapView(JSON.parse(read(`assets/maps/hubs/hub-${id}.json`)), '', streets);
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

describe('I292 the map of the Dino doors', () => {
  it('each GO names the street outside its door, in the region it leads to', () => {
    const view = viewOf(DINO_DOOR_HUB);
    assert.deepEqual(Object.fromEntries(view.hubs.map((h) => [h.hubName, h.door])), {
      Kloro: 'Cinnabar Chibe', Kalavana: 'Tambra Tiss', Tamila: 'Buna Belt', Balzare: 'Indulcet Fames', Xalanga: 'Hazy Gate 3', Sura: 'Teobocci Shasha',
    });
    assert.equal(view.hubs.length, DINO_DOOR_STREETS.length);
    for (const h of view.hubs) assert.equal(STREETS[DINO_DOOR_STREETS.find((t) => t.slice(1) === h.tsid.slice(1))].hubId, h.hubId, h.door);
    const svg = renderHubMapSvg(view);
    assert.equal((svg.match(/class="map-go-door"/g) || []).length, 6);
    assert.match(svg, />Teobocci Shasha<\/text>/);
    assert.match(svg, /<svg viewBox="0 0 760 460"/, 'the frame stays the painting');
  });

  it('the names stand clear of each other, of the other GO buttons and of every street name', () => {
    const view = viewOf(DINO_DOOR_HUB);
    const names = [...renderHubMapSvg(view).matchAll(/class="map-go-door" x="([\d.]+)" y="([\d.]+)" text-anchor="middle">([^<]+)</g)]
      .map(([, x, y, t]) => ({ t, q: box(Number(x) - t.length * 3.3, Number(y) - 12, Number(x) + t.length * 3.3, Number(y) + 3) }));
    const rest = [...layoutHubMapMarks(view).labels.map((l) => box(l.x - 8, l.y - 8, l.x + 8, l.y + 8)), ...view.hubs.map((h) => box(h.x - 24, h.y - 24, h.x + 24, h.y + 24))];
    names.forEach((a, i) => {
      for (const b of names.slice(i + 1)) assert.equal(quadsOverlap(a.q, b.q), false, `${a.t} / ${b.t}`);
      for (const q of rest) assert.equal(quadsOverlap(a.q, q), false, a.t);
    });
  });

  it('no other region names streets on its GO buttons, and a street the game lacks leaves the name out', () => {
    for (const id of ['58', '92', '121']) assert.doesNotMatch(renderHubMapSvg(viewOf(id)), /map-go-door/, id);
    assert.doesNotMatch(renderHubMapSvg(viewOf(DINO_DOOR_HUB, {})), /map-go-door/);
  });

  it('the button is lit while that map is on show, and only then', () => {
    assert.equal(mapViewPressed('dino', 'hub', '142'), true);
    assert.equal(mapViewPressed('dino', 'hub', 142), true);
    assert.equal(mapViewPressed('dino', 'hub', '58'), false);
    assert.equal(mapViewPressed('dino', 'world', '142'), false);
    assert.equal(mapViewPressed('hub', 'hub', '142'), null);
    assert.equal(mapViewPressed('subway', 'subway', '142'), true);
  });

  it('it stands after Subway, drawn as the two beside it, and opens the region', () => {
    const html = read('play/index.html');
    const group = html.slice(html.indexOf('class="map-view-toggles"'), html.indexOf('class="map-hub-picker"'));
    assert.deepEqual([...group.matchAll(/data-map-view="(\w+)"/g)].map((m) => m[1]), ['world', 'subway', 'dino']);
    const btn = group.slice(group.indexOf('data-map-view="dino"'));
    assert.match(btn, /title="Map of the Dino doors"><svg viewBox="0 0 20 20" aria-hidden="true">/);
    assert.match(btn, /<span>Dino doors<\/span>/);
    assert.doesNotMatch(btn, /fill="|stroke="/, 'the buttons\' own ink and line');
    const game = read('game.js');
    assert.match(game, /if \(next === 'dino'\) \{ openMap\(DINO_DOOR_HUB\); return; \}/);
    assert.match(game, /mapViewPressed\(btn\.dataset\.mapView, which, hubId\)/);
  });
});

describe('I292 an upright phone', () => {
  it('the row makes up the room the third button takes: Find and the region box leave out their magnifiers', () => {
    const css = read('style.css');
    assert.match(css, /@media \(max-width: 480px\) \{\s*:root\.touch-phone\[data-ui="modern"\] #map-panel \.map-head :is\(\.rf-head-btn > \[aria-hidden\], \.combo-mag\) \{ display: none; \}/);
    assert.match(read('js/features/finder-feature.js'), /<span aria-hidden="true">🔍<\/span><span>Find<\/span>/);
  });
});
