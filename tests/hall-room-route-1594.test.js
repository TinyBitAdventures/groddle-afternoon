/**
 * #1594: a Map destination set from a group hall's Hall Room (HALLCLUB_<job>) or Library (HALLLIB_<job>)
 * drew no route ("Return to world for directions"): the room is on no road, and only a home's way out
 * (#584) was known. Glitch started the path from a room's instance_of or mapLocation (players/player.js
 * 2449-2470); the route now starts on the hall's street (HALL_STREET_JOBS[job].tsid), the room's parent
 * in the Map's own lookup (map-graph.js offMapStreet).
 */
import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mapRoutesFeature } from '../public/js/features/map-routes-feature.js?v=efc36600';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { applyStreetIndex } from '../public/js/street-loader.js?v=d2ec8002';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { offMapStreet, hallRoomMapStreet } from '../public/js/map-graph.js?v=c92721e0';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const readJson = (rel) => JSON.parse(readFileSync(join(PUBLIC, rel), 'utf8'));
const GRAPH = readJson('assets/content/signpost-graph.json').streets;
const INDEX = readJson('assets/streets/index.json');
const HAYDEN = Object.entries(INDEX.streets).find(([, m]) => m.label === 'Hayden Seek Alley' && String(m.hubId) === '56')?.[0];

function fakeEngine(tsid) {
  const data = {};
  let host = null;
  const engine = {
    started: true,
    streetTsid: tsid,
    street: { tsid, label: 'Hall Room', bounds: { l: 0, t: 0 }, signposts: [] },
    player: { x: 300, y: 500 },
    signViews: [],
    interactables: [],
    questState: { active: {} },
    data,
    param: () => null,
    setData: (k, v) => { data[k] = v; },
    save() {},
    homeContext: () => ({ inHome: false }),
    transientInstance: () => false,
    toast() {},
    pushActivity() {},
    query: (hook, ...args) => host.query(hook, ...args),
  };
  host = createFeatureHost([mapRoutesFeature]);
  return engine;
}

describe('#1594 a route set in a group hall room', () => {
  before(() => applyStreetIndex(INDEX));
  beforeEach(() => {
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(GRAPH);
  });

  it('a hall room and a Library have the hall street as their parent', () => {
    assert.deepEqual(hallRoomMapStreet('HALLCLUB_689'), { tsid: HALL_STREET_JOBS['689'].tsid, hubId: String(HALL_STREET_JOBS['689'].hubId) });
    assert.equal(offMapStreet('HALLLIB_697')?.tsid, HALL_STREET_JOBS['697'].tsid);
    assert.equal(hallRoomMapStreet('HALLCLUB_1'), null, 'no built hall');
    assert.equal(hallRoomMapStreet('GHALLROOM00689'), null, 'the Machine Room is on the roads itself');
    assert.equal(hallRoomMapStreet(HALL_STREET_JOBS['689'].tsid), null);
  });

  for (const [room, job] of [['HALLCLUB_689', '689'], ['HALLLIB_697', '697']]) {
    it(`${room} starts the route from the hall street`, () => {
      const hall = HALL_STREET_JOBS[job].tsid;
      assert.ok(GRAPH[hall], 'the hall street is on the roads');
      const res = mapRoutesFeature.mapRoute('set', { to: HAYDEN, source: 'player' }, fakeEngine(room));
      assert.equal(res.ok, true, res.error);
      assert.ok(Array.isArray(res.route.path) && res.route.path.length > 1, `no path: ${JSON.stringify(res.route)}`);
      assert.equal(res.route.path[0], hall);
    });
  }

  it('the hall street itself routes (control)', () => {
    const res = mapRoutesFeature.mapRoute('set', { to: HAYDEN, source: 'player' }, fakeEngine(HALL_STREET_JOBS['689'].tsid));
    assert.ok(res.route?.path?.length > 1, JSON.stringify(res));
  });
});
