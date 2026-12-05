/**
 * #1018 (trace): Derjo Jo (Pollokoo) -> Axis Denyde, "Set a destination" on the Map.
 * Axis Denyde is Glitch's sealed cavern ("Super Badly Inaccessable Street"): no signpost or door
 * anywhere leads in, only Teleportation IV's map teleport (quests/teleportation_rescue_pig.js).
 * Glitch: buildPath -> apiFindGlobalPathX empty -> "Path not found" (player.js 2545-2547), and the
 * hub map said "Hmm. For some reason, I can't tell you how to get there from here."
 * (InteractionMenuController.as 440). No route was set.
 * Remake: planRoute keeps the destination with no path (the branch meant for instances), so the
 * GPS pill reads "Return to world for directions" on an ordinary street, for ever.
 * Copy into spike/tests/ to run: node --test tests/gps-sealed-1018.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRouteState, gpsText, planRoute, routeStep } from '../public/js/map-routes.js?v=9e09b608';
import { streetGraph, findRoute, closedOnTheWay } from '../public/js/street-graph.js?v=4e31764e';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const JSON_GRAPH = JSON.parse(readFileSync(join(PUBLIC, 'assets/content/signpost-graph.json'), 'utf8'));
const DERJO_JO = 'GHFSH881K2D2GP9';
const INTATE_TREATS = 'GHFR6PV2Q2D24KJ';
const AXIS_DENYDE_MAP = 'LHFIV4V8J6J2I7U'; // the hub map's TSID (hub-106.json)

describe('#1018 GPS to a street no road reaches (Axis Denyde)', () => {
  // Every Pollokoo road built (she walked to Intate Treats), no keys needed.
  const graph = streetGraph(JSON_GRAPH, { closed: [] });

  it('the graph: no road at all, built or not, and not a street project', () => {
    assert.deepEqual(JSON_GRAPH.streets.GHFIV4V8J6J2I7U, [], 'no signpost out');
    assert.ok(!Object.values(JSON_GRAPH.streets).some((v) => v.includes('GHFIV4V8J6J2I7U')), 'no signpost in');
    assert.equal(findRoute(graph, DERJO_JO, AXIS_DENYDE_MAP), null);
    assert.equal(closedOnTheWay(graph, DERJO_JO, AXIS_DENYDE_MAP), null, 'no closed road in the way: the cave-in is art');
    assert.ok(findRoute(graph, DERJO_JO, INTATE_TREATS), 'Intate Treats (the Cave-In sign) is walkable');
  });

  it('planRoute refuses, as buildPath did, instead of a route with no path', () => {
    const res = planRoute(createRouteState(), graph, { from: DERJO_JO, to: AXIS_DENYDE_MAP, source: 'player' });
    // FAILS on main 233abe6ff46: ok true, route { destination: GHFIV4V8J6J2I7U, path: null }.
    assert.equal(res.ok, false, `got a route: ${JSON.stringify(res.route)}`);
  });

  it('the GPS never says "Return to world for directions" on a world street', () => {
    const res = planRoute(createRouteState(), graph, { from: DERJO_JO, to: AXIS_DENYDE_MAP, source: 'player' });
    if (!res.ok) return;
    for (const here of [DERJO_JO, INTATE_TREATS]) {
      const text = gpsText(res.route, routeStep(res.route, graph, here));
      // FAILS on main: { to: 'To: GHFIV4V8J6J2I7U', next: 'Return to world for directions', offPath: true }.
      assert.notEqual(text.next, 'Return to world for directions', `on ${here}`);
    }
  });
});
