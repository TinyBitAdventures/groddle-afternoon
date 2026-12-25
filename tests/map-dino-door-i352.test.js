/**
 * I352 (ours): one round Dino icon on each of the six streets whose door leads into Moshi Moshi Oshilatis.
 * Run: node --test tests/map-dino-door-i352.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DINO_DOOR_HUB, DINO_DOOR_STREETS, buildHubMapView, isDinoDoorStreet, layoutHubMapMarks, quadsOverlap, renderHubMapSvg } from '../public/js/map-graph.js?v=4be8c121';

const read = (p) => JSON.parse(readFileSync(new URL(`../public/assets/${p}`, import.meta.url), 'utf8'));
const STREETS = read('streets/index.json').streets;
const PLACES = read('content/map-places.json');
const HUBS = [...new Set(DINO_DOOR_STREETS.map((t) => String(STREETS[t].hubId)))];
const viewOf = (id) => buildHubMapView(read(`maps/hubs/hub-${id}.json`), '', STREETS);

describe('I352: Dino doors on the region maps', () => {
  it('the six are the ones Places lists, one to a region', () => {
    const listed = Object.values(PLACES.hubs).flat().filter((p) => p.what?.includes('Dino travel door')).map((p) => p.tsid).sort();
    assert.deepEqual([...DINO_DOOR_STREETS].sort(), listed);
    assert.equal(HUBS.length, 6);
    assert.equal(isDinoDoorStreet('LA5AAB0VNKR2VRN'), true, 'its other name');
    assert.equal(isDinoDoorStreet(''), false);
  });

  it('each stands clear of every name, icon and GO button on its map', () => {
    for (const id of HUBS) {
      const { labels, icons } = layoutHubMapMarks(viewOf(id));
      const dino = icons.filter((i) => i.kind === 'dino');
      assert.equal(dino.length, 1, id);
      assert.equal(dino[0].crowded, false, id);
      assert.equal(dino[0].tip, 'Dino door to Moshi Moshi Oshilatis');
      for (const i of icons) if (i !== dino[0]) assert.equal(quadsOverlap(i.quad, dino[0].quad), false, `${id}: ${i.streetName}`);
      assert.ok(labels.length);
    }
  });

  it('it is a button that opens the Moshi Moshi map, and other maps have none', () => {
    const svg = renderHubMapSvg(viewOf('121'));
    assert.match(svg, new RegExp(`class="map-icon map-icon-dino" [^>]*role="button"[^>]*data-opens-hub="${DINO_DOOR_HUB}"`));
    assert.match(svg, /<symbol id="mapIconDino"[^]*door_look_dino_hd\.webp/);
    assert.doesNotMatch(renderHubMapSvg(viewOf('58')), /map-icon-dino|mapIconDino/);
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.match(game, /\.map-icon\[data-opens-hub\]/);
  });
});
