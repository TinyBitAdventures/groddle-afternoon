/**
 * #785 (Austin's pick): a subway ride in route planning costs 2 plus 1 per stop, in street units, on
 * whichever line reaches the far stop in fewer stops. Before it a ride cost a flat 5 (#488,
 * SUBWAY_RIDE_STREETS), so a Map route rode to whichever station the planner met first, blind to
 * the stops: from Kongu Hop to Cebarkul it rode the Blue Line 5 stops to Groddle Forest Junction
 * instead of the Red Line 3 stops to Eastern Approach, and the platform said "Subway Blue Line".
 * The line the route card names (legStep, rideLine) is the line the cost came from, and a tie
 * between two routes goes to fewer streets plus stops, not to the order the stations are listed in.
 * Run: node --test tests/subway-route-stops-785.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUBWAY_BOARD_STREETS, findRoute, streetGraph } from '../public/js/street-graph.js?v=bd6b69c1';
import { isRide, legStep, rideLine, routeGraph, subwayRides } from '../public/js/map-routes.js?v=c57c0378';
import { SUBWAY_STREETS } from '../public/js/street-jobs.js?v=e7f5eaf9';
import { SUBWAY_LINE as L } from '../public/js/subway-line.js?v=d74b3ee0';

const PUB = join(import.meta.dirname, '..', 'public');
const read = (rel) => readFileSync(join(PUB, rel), 'utf8');
const { graph, locked } = routeGraph(JSON.parse(read('assets/content/signpost-graph.json')));
const g = streetGraph(graph);
const RIDES = subwayRides(SUBWAY_STREETS);
const st = (t) => L.stations.find((s) => s.surfaceStreetTsid.slice(1) === String(t).slice(1));
const CEBARKUL = 'GIF12PMQ5121D68';
const KONGU_HOP = 'GA51CGIGKK62NV8';
const THIRUVAN = 'GIFI9G70SV72H3C';
const JUTUAN = 'GTJ8GSQV1IV1FBE';
const EASTERN_APPROACH = 'GIF2IUQJQ571TFL';
const RAVENELII = 'GIF2K0TOOK434L9'; // a street off Jutuan Central / Thiruvan Thrive
const LINES = { forwards: 'Red Line', backwards: 'Blue Line' };

/** Streets walked plus stops ridden (the line that reaches the stop sooner). */
function trip(path) {
  let walk = 0;
  let stops = 0;
  for (let i = 1; i < path.length; i++) {
    if (isRide(g, RIDES, path[i - 1], path[i])) stops += rideLine(L.stations, st(path[i - 1]), st(path[i])).stops;
    else walk++;
  }
  return walk + stops;
}

/** The ride legs on a path: { from, to, line, stops }. */
function legs(path) {
  const out = [];
  for (let i = 1; i < path.length; i++) {
    if (!isRide(g, RIDES, path[i - 1], path[i])) continue;
    const r = rideLine(L.stations, st(path[i - 1]), st(path[i]));
    out.push({ from: path[i - 1], to: path[i], line: LINES[r.direction], stops: r.stops });
  }
  return out;
}

describe('#785 a ride costs 2 plus 1 per stop', () => {
  it('boarding is 2 streets, marked as ours', () => {
    assert.equal(SUBWAY_BOARD_STREETS, 2);
    assert.doesNotMatch(read('js/street-graph.js'), /SUBWAY_RIDE_STREETS/);
  });

  it('the stops are the shorter way round the loop, the same count the route card names', () => {
    for (const a of SUBWAY_STREETS) {
      for (const b of SUBWAY_STREETS) {
        if (a === b) continue;
        assert.equal(RIDES.stops(a, b), rideLine(L.stations, st(a), st(b)).stops, `${st(a).name} to ${st(b).name}`);
      }
    }
    assert.equal(RIDES.stops(KONGU_HOP, EASTERN_APPROACH), 3);
    assert.equal(RIDES.stops(KONGU_HOP, SUBWAY_STREETS[0]), 5);
  });

  it('a toy line: a ride of 1 stop beats a walk of 4, not of 3 (a tie walks)', () => {
    const s = Array.from({ length: 6 }, (_, i) => `G${String.fromCharCode(65 + i)}`);
    const roads = Object.fromEntries(s.map((t, i) => [t, [s[i - 1], s[i + 1]].filter(Boolean)]));
    const rides = subwayRides([s[0], s[4]]);
    assert.deepEqual(findRoute(roads, 'GA', 'GE', { rides }), ['GA', 'GE']); // 4 walked vs 2 + 1
    assert.deepEqual(findRoute(roads, 'GA', 'GD', { rides }), ['GA', 'GB', 'GC', 'GD']); // 3 walked vs 2 + 1 + 1
  });
});

describe('#785 routes to Cebarkul', () => {
  for (const [name, from, best] of [['Kongu Hop', KONGU_HOP, 5], ['Thiruvan Thrive', THIRUVAN, 4], ['Jutuan Central', JUTUAN, 3], ['Ravenelii Mucida', RAVENELII, 13]]) {
    it(`${name} to Cebarkul takes the fewest streets plus stops (${best})`, () => {
      const path = findRoute(g, from, CEBARKUL, { locked, rides: RIDES });
      assert.equal(trip(path), best, `route ${path.join(' > ')}`);
    });
  }

  it('Kongu Hop rides the Red Line 3 stops to Eastern Approach, then walks 2', () => {
    const path = findRoute(g, KONGU_HOP, CEBARKUL, { locked, rides: RIDES });
    assert.deepEqual(legs(path), [{ from: KONGU_HOP, to: EASTERN_APPROACH, line: 'Red Line', stops: 3 }]);
    assert.equal(path.length - 2, 2, path.join(' > '));
  });

  it('Thiruvan Thrive rides the Red Line 2 stops to Eastern Approach', () => {
    const path = findRoute(g, THIRUVAN, CEBARKUL, { locked, rides: RIDES });
    assert.deepEqual(legs(path), [{ from: THIRUVAN, to: EASTERN_APPROACH, line: 'Red Line', stops: 2 }]);
  });

  it('Kongu Hop platform says the Red Line (3 stops to Eastern Approach), not the Blue Line (5 to Groddle Forest Junction)', () => {
    const path = findRoute(g, KONGU_HOP, CEBARKUL, { locked, rides: RIDES });
    const route = { destination: CEBARKUL, path, source: 'player' };
    const step = legStep(route, g, { station: st(KONGU_HOP) }, { rides: RIDES, stations: L.stations, lines: LINES });
    assert.equal(step.say, 'Subway Red Line');
  });

  it('every station: the route rides only on the line its cost came from, and no route with fewer streets plus stops exists among the stations', () => {
    for (const from of SUBWAY_STREETS) {
      if (from === CEBARKUL) continue;
      const path = findRoute(g, from, CEBARKUL, { locked, rides: RIDES });
      const got = trip(path);
      for (const exit of SUBWAY_STREETS) {
        if (exit === from) continue;
        const rest = findRoute(g, exit, CEBARKUL, { locked });
        if (!rest) continue;
        const alt = RIDES.stops(from, exit) + rest.length - 1;
        const altCost = SUBWAY_BOARD_STREETS + alt;
        const cost = got + SUBWAY_BOARD_STREETS * legs(path).length;
        assert.ok(cost < altCost || (cost === altCost && got <= alt), `${st(from).name}: ${got} vs ${st(exit).name} ${alt}`);
      }
    }
  });
});
