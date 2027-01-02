/**
 * Rides on a region map (Austin 2026-12-23: "a similar overview map with a graphic overlaying the routes and then a
 * visual way to see the current location and the drop-off"; js/map-rides.js): where one is by the clock, what the Map
 * says about it, and what it draws. The site holds a map's rides to the same rules (BuilderOps::rideProblems).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { newRide, normaliseRides, renderRides, rideAt, rideDue, rideProblems, rideWords } from '../public/js/map-rides.js?v=8b6caac6';
import { inRound } from '../public/js/map-routines.js?v=10922ab7';
import { playRegion } from '../public/js/map-region.js?v=0fc0a280';
import { mapForStreets, moveRidePoint } from '../public/js/builder/editor-zone.js?v=bdfc659f';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const T = ['GZ0000000000001', 'GZ0000000000002', 'GZ0000000000003'];
const TRUCK = { id: 'truck', name: 'The Truck', kind: 'truck', color: '#c9502e', round: 68, inside: T[2], stops: [{ tsid: T[0], name: 'Door 3', x: 100, y: 400, from: 0, to: 16, via: [[200, 300]] }, { tsid: T[1], name: 'West Spice', x: 500, y: 200, from: 36, to: 52 }] };
const [ride] = normaliseRides([TRUCK]);

describe('where it is', () => {
  it('stands at its stops as the round: conditions have it, and drives between them', () => {
    for (let s = 0; s < 68; s += 1) assert.equal(!rideAt(ride, s).moving, inRound(68, '0-16+36-52', s), String(s));
    assert.deepEqual([rideAt(ride, 3).x, rideAt(ride, 3).y, rideAt(ride, 3).stop.name], [100, 400, 'Door 3']);
    const out = rideAt(ride, 26);
    assert.equal(out.moving, true);
    assert.equal(out.next.name, 'West Spice');
    assert.equal(out.left, 10);
    assert.equal(out.face, 1);
    assert.ok(out.x > 100 && out.x < 500);
    assert.equal(rideAt(ride, 60).face, -1);
  });
  it('goes home the way it came, round after round', () => {
    const near = (a, b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 6, `${a.x},${a.y} ${b.x},${b.y}`);
    near(rideAt(ride, 26), rideAt(ride, 60));
    near(rideAt(ride, 20), rideAt(ride, 20 + 68 * 9));
    near(rideAt(ride, 35.999), rideAt(ride, 36));
    near(rideAt(ride, 67.999), rideAt(ride, 0));
  });
  it('says how long there is to wait, and what comes next while you ride', () => {
    assert.equal(rideDue(ride, T[1], 40), 0);
    assert.equal(rideDue(ride, T[1], 52), 52);
    assert.equal(rideDue(ride, T[2], 0), null);
    assert.equal(rideWords(ride, 26, T[2]), 'Next stop: West Spice, in 10 seconds.');
    assert.equal(rideWords(ride, 26, T[1]), 'Here in 10 seconds.');
    assert.equal(rideWords(ride, 51, T[1]), 'Here now, at West Spice. Leaving in 1 second.');
    assert.equal(rideWords(ride, 26), 'On the way to West Spice, there in 10 seconds.');
  });
  it('is drawn with its stops, and with you on it only while you ride', () => {
    assert.equal((renderRides([ride], { secs: 5 }).match(/class="ride-stop/g) || []).length, 2);
    assert.doesNotMatch(renderRides([ride], { secs: 5, here: T[0] }), /ride-you/);
    assert.match(renderRides([ride], { secs: 5, here: T[2] }), /ride-you/);
    assert.equal(renderRides([]), '');
    assert.doesNotMatch(renderRides(normaliseRides([{ ...TRUCK, name: '<b>x' }])), /<b>/);
  });
});

describe('on a map', () => {
  const streets = T.map((tsid, i) => ({ tsid, label: `S${i}`, signposts: [] }));
  it('the street you ride in has no road of its own, in play and in the maker', () => {
    const r = playRegion({ hub: { id: '899', name: 'M', map: { streets: [], rides: [TRUCK] } }, streets });
    assert.deepEqual(r.data.streets.map((s) => s.tsid), T.slice(0, 2));
    assert.equal(r.data.rides.length, 1);
    assert.deepEqual(mapForStreets({ rides: [TRUCK] }, streets.map((s) => ({ tsid: s.tsid, name: s.label }))).streets.map((s) => s.tsid), T.slice(0, 2));
  });
  it('a new one is whole from the start, and its points are dragged on the map', () => {
    const lines = [{ tsid: T[0], name: 'A', x1: 0, y1: 0, x2: 100, y2: 0 }, { tsid: T[1], name: 'B', x1: 300, y1: 300, x2: 400, y2: 300 }];
    assert.deepEqual(rideProblems([newRide([], lines), newRide([newRide([], lines)], lines)], T), []);
    const m = moveRidePoint(moveRidePoint({ rides: [TRUCK] }, 0, '1', 900, 10), 0, '0v0', -5, 5);
    assert.deepEqual([m.rides[0].stops[1].x, m.rides[0].stops[1].y, m.rides[0].stops[0].via], [760, 210, [[195, 305]]]);
  });
  const BAD = [
    ['not a list', {}], ['two alike', [TRUCK, TRUCK]], ['no name', [{ ...TRUCK, name: ' ' }]], ['a submarine', [{ ...TRUCK, kind: 'submarine' }]], ['too quick', [{ ...TRUCK, round: 5 }]], ['one stop', [{ ...TRUCK, stops: TRUCK.stops.slice(0, 1) }]],
    ['ridden elsewhere', [{ ...TRUCK, inside: 'GZ9999999999999' }]], ['a stop elsewhere', [{ ...TRUCK, stops: [TRUCK.stops[0], { ...TRUCK.stops[1], tsid: 'GZ9999999999999' }] }]], ['off the map', [{ ...TRUCK, stops: [TRUCK.stops[0], { ...TRUCK.stops[1], y: 461 }] }]],
    ['both at once', [{ ...TRUCK, stops: [TRUCK.stops[0], { ...TRUCK.stops[1], from: 10 }] }]], ['past the round', [{ ...TRUCK, stops: [TRUCK.stops[0], { ...TRUCK.stops[1], to: 69 }] }]], ['a bend off the map', [{ ...TRUCK, stops: [{ ...TRUCK.stops[0], via: [[1, 999]] }, TRUCK.stops[1]] }]],
  ];
  it('one that does not add up is told why, and never drawn', () => {
    assert.deepEqual(rideProblems([TRUCK], T), []);
    assert.deepEqual(rideProblems(undefined, T), []);
    for (const [what, rides] of BAD) assert.ok(rideProblems(rides, T).length, what);
    assert.deepEqual(normaliseRides([{ ...TRUCK, round: 5 }]), []);
  });
  it('the site refuses the same ones', { skip: skipWithoutSite || (!HAS_PHP && 'no php') }, () => {
    const cases = [['good', [TRUCK]], ...BAD].map(([what, rides]) => [what, { hub: { id: '899', name: 'M', map: { streets: [], rides } }, streets: T.map((tsid) => ({ street: { tsid } })) }]);
    const php = `require ${JSON.stringify(join(SITE_DIR, 'src/BuilderOps.php'))}; $m = new ReflectionMethod('Groddle\\\\Minn\\\\BuilderOps', 'rideProblems'); foreach (json_decode(stream_get_contents(STDIN)) as [$w, $z]) $o[$w] = count($m->invoke(null, $z->hub->map->rides, $z->streets)); echo json_encode($o);`;
    const got = JSON.parse(execFileSync(PHP, ['-r', php], { input: JSON.stringify(cases) }).toString());
    assert.equal(got.good, 0);
    for (const [what] of BAD) assert.ok(got[what] > 0, what);
  });
});
