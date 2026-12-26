/**
 * COMMUNITY MAPS: a map being played is a region of its own in the Map window (public/js/map-region.js):
 * its roads, routes along them, a free hop back to where you have walked, but never on the World map.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { playRegion, regionLines, regionRoads } from '../public/js/map-region.js?v=1493576a';
import { buildHubMapView, listHubsFromIndex, PUBLIC_HUBS } from '../public/js/map-graph.js?v=0fe29b97';
import { renderWorldMapSvg, worldRegionList } from '../public/js/map-views.js?v=89fd335c';
import { _useStreetGraph, addVisitRoads, findRoute, loadStreetGraph, worldRoads } from '../public/js/street-graph.js?v=f8e1e050';
import { communityMapFeature } from '../public/js/features/community-map-feature.js?v=d06d2c0d';
import { setCommunityMap } from '../public/js/community-map.js?v=d452f4a4';
import { playerRefusal } from '../public/js/builder/player-mode.js?v=b69550ba';

const A = 'GZAAAAAAAAAAAA1';
const B = 'GZBBBBBBBBBBBB2';
const C = 'GZCCCCCCCCCCCC3';
const arm = (tsid, extra = {}) => ({ tsid, label: 'x', ...extra });
const streets = [
  { tsid: A, label: 'Gate', signposts: [{ connects: [arm(B), arm('GLI2V0UN7RD1T2J')] }] },
  { tsid: B, label: 'Lane', signposts: [{ connects: [arm(A), arm(C), arm(A)] }] },
  { tsid: C, label: 'End', signposts: [{ connects: [arm(B), arm(A, { hidden: true })] }] },
];

describe('a map\'s region (js/map-region.js)', () => {
  it('draws every street once under its own name: the maker\'s lines kept on the map, the rest placed', () => {
    const lines = regionLines({ streets: [{ tsid: B, name: 'Old name', x1: -40, y1: 10, x2: 900, y2: 500 }, { tsid: 'GZGONE000000009', name: 'Gone', x1: 1, y1: 1, x2: 2, y2: 2 }] }, streets);
    assert.deepEqual(lines.map((l) => l.name).sort(), ['End', 'Gate', 'Lane']);
    assert.deepEqual(lines.find((l) => l.tsid === B), { tsid: B, name: 'Lane', x1: 0, y1: 10, x2: 760, y2: 460 });
    for (const l of lines) assert.ok(l.x1 >= 0 && l.x2 <= 760 && l.y1 >= 0 && l.y2 <= 460);
  });
  it('its roads lead only between its own streets', () => {
    assert.deepEqual(regionRoads(streets), { [A]: [B], [B]: [A, C], [C]: [B] });
  });
  it('is a hub map the Map window can draw, painted with the maker\'s picture when there is one', () => {
    const r = playRegion({ hub: { id: '899', name: 'Mossy', map: { color: 'bad', bg: 'gz_u7_region', streets: [] } }, title: 'Mossy Hollow', streets, pictureUrl: (n) => (n === 'gz_u7_region' ? '/maps-art/m7-abc123/x' : '') });
    assert.deepEqual([r.hubId, r.row.streetCount, r.row.visiting, r.data.bgLocal, r.data.color], ['899', 3, true, '/maps-art/m7-abc123/x', '#1d3a80']);
    const view = buildHubMapView(r.data, B, { [A]: { label: 'Gate' }, [B]: { label: 'Lane' }, [C]: { label: 'End' } });
    assert.equal(view.streets.find((s) => s.current).label, 'Lane');
    assert.ok(view.streets.every((s) => s.loaded));
    assert.equal(playRegion({ hub: null, streets }), null);
    assert.equal(playRegion({ hub: { id: '899' }, streets: [] }), null);
  });
  it('is listed among the regions only while it plays, and is never on the World map', () => {
    const r = playRegion({ hub: { id: '899', name: 'Mossy' }, streets });
    const index = { hubs: { 58: { hubId: '58', hubName: 'Groddle Meadow', streetCount: 9 } } };
    assert.deepEqual(listHubsFromIndex(index).map((h) => h.hubId), ['58']);
    const with899 = { hubs: { ...index.hubs, 899: r.row } };
    assert.deepEqual(listHubsFromIndex(with899).map((h) => h.hubId).sort(), ['58', '899']);
    assert.ok(!worldRegionList(with899, PUBLIC_HUBS).some((x) => x.hubId === '899'));
    assert.doesNotMatch(renderWorldMapSvg(worldRegionList(with899, PUBLIC_HUBS), { youHubId: '899' }), /899|world-you/);
    // In by an entrance on a street of Ur: the star is on that street's region.
    assert.match(renderWorldMapSvg(worldRegionList(with899, PUBLIC_HUBS), { youHubId: '58' }), /world-you/);
  });
});

describe('getting about on it', () => {
  it('routes run along the map\'s roads, and never between it and Ur', async () => {
    const was = globalThis.fetch;
    _useStreetGraph(null);
    globalThis.fetch = async () => ({ ok: true, status: 200, headers: new Map(), json: async () => ({ streets: { GU1: ['GU2'], GU2: ['GU1'] } }) });
    try {
      addVisitRoads(regionRoads(streets));
      await loadStreetGraph();
      const g = worldRoads();
      assert.deepEqual(findRoute(g, A, C), [A, B, C]);
      assert.equal(findRoute(g, 'GU1', C)?.length || 0, 0);
      assert.equal(findRoute(g, A, 'GU2')?.length || 0, 0);
      addVisitRoads(null);
      assert.equal(findRoute(worldRoads(), A, C)?.length || 0, 0, 'gone with the map');
    } finally { globalThis.fetch = was; _useStreetGraph(null); }
  });
  it('Teleport Here is free to a street you have walked to, asks you to walk there first otherwise, and leaves Ur\'s rules alone', () => {
    const engine = { streetVisitsBefore: (t) => (t === B ? 2 : 0) };
    assert.equal(communityMapFeature.communityMapHop(B, engine), null, 'no map playing');
    setCommunityMap({ kind: 'mapdraft', id: 'm7-abc123', tsids: [A, B, C] });
    try {
      assert.equal(communityMapFeature.communityMapHop(B, engine).ok, true);
      assert.match(communityMapFeature.communityMapHop(C, engine).error, /Walk there once first/);
      assert.equal(communityMapFeature.communityMapHop('GLI2V0UN7RD1T2J', engine), null);
      assert.equal(communityMapFeature.communityMapStreet(A), true);
    } finally { setCommunityMap(null); }
  });
  it('a maker draws only their own streets, with their own picture and no ways out', () => {
    const zone = { streets: [{ street: { tsid: A } }], assets: { gz_u7_region: { origin: 'player' } } };
    const set = (map) => playerRefusal([{ op: 'hubmap.set', map }], zone);
    const line = (tsid) => ({ tsid, name: 'x', x1: 1, y1: 1, x2: 2, y2: 2 });
    assert.equal(set({ streets: [line(A)], bg: 'gz_u7_region' }), '');
    assert.equal(set(null), '');
    assert.match(set({ streets: [line(B)] }), /own streets/);
    assert.match(set({ streets: [], hubs: [{ tsid: A }] }), /no ways out/);
    assert.match(set({ streets: [], bg: 'gz_u9_region' }), /uploaded into this map/);
  });
});
