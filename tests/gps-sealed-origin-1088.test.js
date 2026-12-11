/**
 * #1088 (trace): on Axis Denyde, Map -> "Set a destination" -> Ajiboo Hood says
 * "Hmm. For some reason, I can't tell you how to get there from here." and sets nothing;
 * after teleporting to Awasa Wash the same pick gives "To: Ajiboo Hood, Next: Kikal Kalzo".
 * Cause: planRoute's #1018 refusal (map-routes.js 372-375, v0.97.0 4875cb47865) tests only
 * "no path from a street on the map", so a sealed START (no road out: Axis Denyde, Umbra, the
 * puzzle streets) is refused too, not just a sealed destination. Before v0.97.0 the destination
 * was kept ("Return to world for directions") and enterStreet routed it on the next street.
 * Austin 2026-12-08: keep the route and start it once you leave (ours: Glitch refused, buildPath
 * "Path not found", player.js 2545-2547).
 * Run: node --test tests/gps-sealed-origin-1088.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRouteState, enterStreet, planRoute, routeStep, ROUTE_TEXT } from '../public/js/map-routes.js?v=1935d37f';
import { streetGraph, findRoute } from '../public/js/street-graph.js?v=3ef25a3e';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const JSON_GRAPH = JSON.parse(readFileSync(join(PUBLIC, 'assets/content/signpost-graph.json'), 'utf8'));
const AXIS_DENYDE = 'GHFIV4V8J6J2I7U';
const AWASA_WASH = 'GHFET4I773D2OUU';
const AJIBOO_HOOD = 'GHFKT1LK83D2BAF';
const KIKAL_KALZO = 'GHFTQ7GLV2D2GG1';
const UMBRA = 'GDOSHD9J6NT2HUJ';

describe('#1088 a route set FROM a street no road leaves (Axis Denyde)', () => {
  const graph = streetGraph(JSON_GRAPH, { closed: [] });

  it('the player\'s second try works: Awasa Wash -> Ajiboo Hood, Next: Kikal Kalzo', () => {
    const res = planRoute(createRouteState(), graph, { from: AWASA_WASH, to: AJIBOO_HOOD });
    assert.equal(res.ok, true);
    assert.equal(routeStep(res.route, graph, AWASA_WASH).next, KIKAL_KALZO);
  });

  it('Axis Denyde has no road out, and Ajiboo Hood is on the map', () => {
    assert.deepEqual(JSON_GRAPH.streets[AXIS_DENYDE], []);
    assert.equal(findRoute(graph, AXIS_DENYDE, AJIBOO_HOOD), null);
  });

  it('setting Ajiboo Hood on Axis Denyde keeps the destination (as from an instance) instead of refusing', () => {
    const res = planRoute(createRouteState(), graph, { from: AXIS_DENYDE, to: AJIBOO_HOOD });
    // FAILS on main c40438e9a98 (v0.98.0): ok false, error "Hmm. For some reason, I can't tell you how to get there from here."
    assert.notEqual(res.error, ROUTE_TEXT.cantGetThere, 'refused with Glitch\'s line');
    assert.equal(res.ok, true);
    assert.equal(res.route.destination, AJIBOO_HOOD);
  });

  it('and teleporting to Awasa Wash routes it: Next: Kikal Kalzo', () => {
    const res = planRoute(createRouteState(), graph, { from: AXIS_DENYDE, to: AJIBOO_HOOD });
    if (!res.ok) assert.fail('no route kept (see above)');
    const there = enterStreet(res.state, graph, AWASA_WASH, { now: 2 });
    assert.deepEqual(there.events, ['rerouted']);
    assert.equal(routeStep(there.state.route, graph, AWASA_WASH).next, KIKAL_KALZO);
  });

  it('Umbra (Door Key doors lead in, nothing leads out) keeps a destination too', () => {
    assert.deepEqual(JSON_GRAPH.streets[UMBRA] || [], []);
    const res = planRoute(createRouteState(), graph, { from: UMBRA, to: AJIBOO_HOOD });
    assert.equal(res.ok, true);
    assert.equal(res.route.destination, AJIBOO_HOOD);
  });

  it('#1018 stays: a sealed DESTINATION from a world street is still refused', () => {
    const res = planRoute(createRouteState(), graph, { from: AWASA_WASH, to: AXIS_DENYDE });
    assert.equal(res.ok, false);
    assert.equal(res.error, ROUTE_TEXT.cantGetThere);
  });
});
