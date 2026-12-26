/**
 * Resource Finder lists only streets the Map shows (coordinator 2026-12-19, out of the Lab for everyone):
 * Egret Taun Towers Basement (Besara), a tower basement the Map leaves off (invisible_to_outsiders,
 * MapHub.as drawStreet 634-640), was a Community Garden to find. The sweep takes the Map's own rule from
 * the hub files (map-graph.js buildHubMapView + drawnStreetsOf, the street search's offMapStreet blocks),
 * not map-places.json, so a stale map-places.json fails here too.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { streetGraph } from '../public/js/street-graph.js?v=f8e1e050';
import { buildHubMapView, drawnStreetsOf, offMapStreet, unlistedStreet } from '../public/js/map-graph.js?v=0fe29b97';
import { rankFinderStreets, searchFinder } from '../public/js/finder.js?v=2ce44c9d';
import { ensureFinderCatalog, finderFeature } from '../public/js/features/finder-feature.js?v=a092053e';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const rawCatalog = JSON.parse(readFileSync(join(pub, 'assets/content/finder.json'), 'utf8'));
const idx = JSON.parse(readFileSync(join(pub, 'assets/streets/index.json'), 'utf8'));
const rawGraph = JSON.parse(readFileSync(join(pub, 'assets/content/signpost-graph.json'), 'utf8'));
const G = (t) => String(t || '').replace(/^L/, 'G');
const EGRET_BASEMENT = 'GHVEI9NVJ203LRO';

// The Map's drawn streets, straight from every hub file.
const drawn = new Set();
const hubDir = join(pub, 'assets/maps/hubs');
for (const f of readdirSync(hubDir).filter((n) => /^hub-.*\.json$/.test(n))) {
  const hub = JSON.parse(readFileSync(join(hubDir, f), 'utf8'));
  for (const t of drawnStreetsOf(buildHubMapView(hub, '', idx.streets))) drawn.add(G(t));
}
const mapShows = (tsid) => {
  const g = G(tsid);
  if (unlistedStreet(g, String(idx.streets[g]?.hubId || ''))) return false;
  if (drawn.has(g)) return true;
  const parent = offMapStreet(g);
  return Boolean(parent && !unlistedStreet(parent.tsid, parent.hubId) && drawn.has(G(parent.tsid)));
};
// Every street the Map hides that the finder's index (finder.json) holds.
const indexed = new Set(rawCatalog.things.flatMap((t) => t.streets.map(([s]) => G(s))));
const hidden = new Set([...indexed].filter((t) => !mapShows(t)));

async function loadedCatalog() {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const path = String(url).split(/[?#]/)[0];
    try {
      return new Response(readFileSync(join(pub, path)), { status: 200, headers: { 'content-type': 'application/json' } });
    } catch {
      return new Response('', { status: 404 });
    }
  };
  try {
    finderFeature._reset();
    finderFeature._useCatalog(null);
    return await ensureFinderCatalog();
  } finally {
    globalThis.fetch = prevFetch;
  }
}

describe('Resource Finder lists only streets the Map shows', () => {
  it('the sweep finds the hidden streets finder.json holds (Egret Taun Towers Basement among them)', () => {
    assert.ok(drawn.size > 1000, `the hub files draw ${drawn.size} streets`);
    assert.ok(hidden.has(EGRET_BASEMENT), 'Egret Taun Towers Basement is hidden on the Map yet in finder.json');
    assert.equal(rawCatalog.things.find((t) => t.id === 'community_garden').streets.some(([s]) => G(s) === EGRET_BASEMENT), true);
  });

  it('the loaded catalog holds no street the Map hides, and nothing points at a dropped thing', async () => {
    const cat = await loadedCatalog();
    assert.ok(cat?.things?.length > 40, 'the catalog loaded');
    for (const th of cat.things) {
      assert.ok(th.streets.length > 0, `${th.id} kept with no streets`);
      for (const [s] of th.streets) assert.equal(hidden.has(G(s)), false, `${th.name} lists ${idx.streets[G(s)]?.label || s}, which the Map hides`);
    }
    const ids = new Set(cat.things.map((t) => t.id));
    for (const [cls, it] of Object.entries(cat.items)) for (const src of it.sources) assert.ok(ids.has(src), `item ${cls} points at dropped ${src}`);
    for (const [cls, m] of Object.entries(cat.made)) if (m.findId) assert.ok(ids.has(m.findId), `made ${cls} points at dropped ${m.findId}`);
    // Every visible street stays: only hidden ones go.
    const kept = new Set(cat.things.flatMap((t) => t.streets.map(([s]) => G(s))));
    for (const t of indexed) assert.equal(kept.has(t), !hidden.has(t), `${idx.streets[t]?.label || t}`);
    finderFeature._reset();
  });

  it('no search hit and no ranked row (open, being built, no way from here) names a hidden street', async () => {
    const cat = await loadedCatalog();
    const g = streetGraph(rawGraph, { closed: [] });
    const from = Object.entries(idx.streets).find(([, s]) => s.label === 'Otterlane')[0];
    for (const h of searchFinder(cat, '').hits) {
      for (const [s] of h.thing?.streets || []) assert.equal(hidden.has(G(s)), false);
    }
    for (const th of cat.things) {
      const r = rankFinderStreets(cat, th.id, { graph: g, fromTsid: from, streetIndex: idx });
      for (const row of [...r.open, ...r.building, ...r.unreachable]) {
        assert.equal(hidden.has(G(row.tsid)), false, `${th.name}: ${row.label}`);
      }
    }
    const garden = rankFinderStreets(cat, 'community_garden', { graph: g, fromTsid: from, streetIndex: idx });
    assert.equal([...garden.open, ...garden.building, ...garden.unreachable].some((r) => r.tsid === EGRET_BASEMENT), false);
    finderFeature._reset();
  });
});
