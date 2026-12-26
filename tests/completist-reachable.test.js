/**
 * A Completist must never be impossible (lead's ruling 2026-12-01). Every street a hub's Completist
 * counts (exploration.js availableHubStreets) has a way in: the signposts and doors
 * (assets/content/signpost-graph.json, from the starting street), or a feature's own way in (a
 * hidden teleporter, croaking into Naraka, a quest room, the subway, a Party Space pack, the
 * puzzle streets' Map card, the tutorial, a street event's teleport). Streets nothing leads to are
 * left out of the count (exploration.js NO_WAY_IN, NO_WAY_IN_HUBS), so the top-up (every kept
 * street seen gives the full count) still finishes the badge.
 *
 * Run: node --test tests/completist-reachable.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { NO_WAY_IN, NO_WAY_IN_HUBS, availableHubStreets, hasNoWayIn } from '../public/js/exploration.js?v=cf3bf47f';
import { ARRIVAL_EVENTS, reachableEvents } from '../public/js/location-events.js?v=fac54a7b';
import { HUB_MAP_STREETS } from '../public/js/hub-maps-data.js?v=ffe222f1';

const root = join(import.meta.dirname, '..');
const PUB = join(root, 'public');
const json = (p) => JSON.parse(readFileSync(join(PUB, p), 'utf8'));
const INDEX = json('assets/streets/index.json').streets;
const GRAPH = json('assets/content/signpost-graph.json');
const START = 'GA5101HF7F429V5';

/**
 * The ways in the signpost graph doesn't hold, each with the file that makes it (the file must name
 * the street). From each, the graph carries on (Naraka's streets from Hell One, the island's from
 * its first street).
 */
const WAYS_IN = Object.freeze([
  ...['GA5PPFP86NF2FOS', 'GA5PV4T79OE2AOA', 'GA5REO5I9OE2KLS', 'GA524M0OMOE2OGT', 'GA5Q57C99OE2GNU', 'GA5S44RM9OE2416', 'GA5RPAFK9OE28GN']
    .map((t) => [t, 'public/js/hell.js', 'a Naraka street: croaking (hell.js NARAKA_STREETS)']),
  ['GA9QUBPI49J2MOB', 'public/js/hidden-floors.js', 'the lost floor: Goorsh Gam\'s teleporter'],
  ['GDOOSA8V29J24I3', 'public/js/hidden-floors.js', 'the forgotten floor: Odena Odes\' teleporter'],
  ['GUV1CSSE49J2P2C', 'public/js/hidden-floors.js', 'the missing floor: Ilmenskie\'s teleporter'],
  ['GDOU1UON87E3K2T', 'public/assets/streets/GHVECS766MC3LHP.json', 'uutiif: Distant End\'s teleport event, fired from the boxes in its sky'],
  ['GTJ101M7R9O1HTT', 'public/js/subway.js', 'the Subway Train: the subway'],
  ['GIFH2AKJ5I735SV', 'public/js/winter-walk.js', 'Winter Walk: its quest'],
  ['GIFNNTRK1073PQ6', 'public/js/winter-walk.js', 'Winter Haven: its quest'],
  ['GIFLFPPBUUT11SP', 'public/js/interrogation-room.js', 'Interrogation: its quest'],
  ['GIFPV9EMLT72DP4', 'public/js/tower-mid-rooms.js', 'unnnn: the Mid tower crawlspace'],
  ['GHFIV4V8J6J2I7U', 'public/js/ilmenskie-quest.js', 'Axis Denyde: the Ilmenskie Jones quest\'s Map teleport'],
  ['GHFS40864GB396O', 'public/js/quest-rooms/catalog.js', 'Talking \'bout Soil Appreciation: its quest'],
  ['GIFII3UBRFB3KBE', 'public/js/quest-rooms/catalog.js', 'Breezy, EZ Cookin\': its quest'],
  ['GIFM2QAIQ1C31JV', 'public/js/penumbra.js', 'Penumbra: its puzzle'],
  ...['GDOBUP8IR8E2IPH', 'GDOE67MFL6E2FBR', 'GDOGBH4BG1E2BM0', 'GDOGNQICG1E2PNI', 'GDOK0A8OG1E2C7O', 'GDOOS17UPNJ2HT7', 'GUVNGTHAGP93U34', 'GUVU11R1HP9341R']
    .map((t) => [t, 'public/js/party-spaces.js', 'a Party Space: its pack']),
  ...['GHVCKEPHO403BN5', 'GHVDKQ2O6S23LVJ', 'GHVOD0F3T403694', 'GHVP6H0KT403N8A', 'GHVP7QOKT403F5Q', 'GHVP8TCLT40336S', 'GHVQMS17V813FN7']
    .map((t) => [t, 'public/assets/content/puzzle-triggers.json', 'a colour puzzle street: the Map\'s puzzle card']),
  ...['GA952QGCH3D31E2', 'GA9EKMN138D3QK2'].map((t) => [t, 'public/js/newxp.js', 'Gentle Island: the tutorial']),
]);

function reached() {
  const adj = new Map();
  const edge = (a, b) => (adj.get(a) || adj.set(a, new Set()).get(a)).add(b);
  for (const [a, list] of Object.entries(GRAPH.streets)) for (const b of list) edge(a, b);
  for (const [a, list] of Object.entries(GRAPH.doors)) for (const b of list) edge(a, b);
  const seen = new Set([START, ...WAYS_IN.map(([t]) => t)]);
  const queue = [...seen];
  while (queue.length) {
    const at = queue.shift();
    for (const next of adj.get(at) || []) if (!seen.has(next)) { seen.add(next); queue.push(next); }
  }
  return seen;
}

describe('every street a Completist counts has a way in', () => {
  it('each way in is made by the file named for it', () => {
    for (const [tsid, file, why] of WAYS_IN) {
      const text = readFileSync(join(root, file), 'utf8');
      assert.ok(text.includes(tsid.slice(1)), `${why}: ${file} names ${tsid}`);
    }
  });

  it('a way in that is a street\'s own event has something that fires it', () => {
    for (const [tsid, file, why] of WAYS_IN) {
      if (!/assets\/streets\//.test(file)) continue;
      const street = JSON.parse(readFileSync(join(root, file), 'utf8'));
      const fired = reachableEvents(street.events, [...ARRIVAL_EVENTS, ...(street.eventBoxes || []).flatMap((b) => [...(b.onEnter || []), ...(b.onExit || [])])]);
      const goes = [...fired].some((n) => (street.events[n] || []).some((a) => JSON.stringify(a.code || null).includes(tsid)));
      assert.ok(goes, `${why}: no box or arrival event of ${street.label} leads to it`);
    }
  });

  it('for every hub, every street availableHubStreets returns is reached', () => {
    const seen = reached();
    const lost = [];
    for (const hubId of Object.keys(HUB_MAP_STREETS)) {
      for (const tsid of availableHubStreets(hubId, INDEX)) if (!seen.has(tsid)) lost.push(`${hubId} ${tsid} ${INDEX[tsid]?.label}`);
    }
    assert.deepEqual(lost, []);
  });

  it('the streets left out are ones nothing leads to', () => {
    const seen = reached();
    for (const tsid of Object.keys(NO_WAY_IN)) {
      assert.ok(INDEX[tsid], tsid);
      assert.ok(!seen.has(tsid), `${NO_WAY_IN[tsid]}: something leads there now, put it back`);
    }
    const old = Object.keys(INDEX).filter((t) => NO_WAY_IN_HUBS.has(String(INDEX[t].hubId)));
    assert.ok(old.length >= 15, 'Old Groddle Forest');
    for (const tsid of old) assert.ok(!seen.has(tsid), `${tsid} ${INDEX[tsid].label}: something leads there now`);
    assert.equal(hasNoWayIn('LM4103L52ID23', '27'), true, 'L or G');
    assert.deepEqual(availableHubStreets('28', INDEX), []);
    assert.ok(!availableHubStreets('27', INDEX).includes('GM4103L52ID23'));
    assert.ok(!availableHubStreets('70', INDEX).includes('GCR18H2DTFS17FB'));
  });
});
