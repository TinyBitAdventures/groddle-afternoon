/**
 * Map Places for door-only streets (Austin 2026-12-01). A region's Completist counts streets its map
 * doesn't draw because they are reached only through a door: Groddle Forest's Grimssea Hollow, from a
 * door on Grimssea Bottom, so the map said "41 streets" while the badge needed 42 and nothing said
 * where the last one was. The Map's Places list now names each such street with where its door is
 * (tools/map-places/build.mjs, "Behind a door"), a press sets the destination to the door's street,
 * and the "N streets" line adds them (exploration.js countingStreetsOffMap).
 *
 * Run: node --test tests/map-places-door-only.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { availableHubStreets, countingStreetsOffMap, hubStreetTotal } from '../public/js/exploration.js?v=77831ddc';
import { buildHubMapView } from '../public/js/map-graph.js?v=adaa0964';
import { hubMapSubtitle } from '../public/js/panel-copy.js?v=2c6a8507';
import { HUB_MAP_STREETS } from '../public/js/hub-maps-data.js?v=ffe222f1';
import { mapPlacesFor, mapPlacesSummary } from '../public/js/map-places.js?v=aceb338a';
import { doorWayIn, doorWords } from '../tools/map-places/build.mjs';

const root = join(import.meta.dirname, '..');
const PUB = join(root, 'public');
const json = (p) => JSON.parse(readFileSync(join(PUB, p), 'utf8'));
const INDEX = json('assets/streets/index.json').streets;
const MAPS = json('assets/maps/index.json').hubs;
const DATA = json('assets/content/map-places.json');
const viewOf = (hubId) => {
  const file = MAPS[hubId]?.file || `assets/maps/hubs/hub-${hubId}.json`;
  return existsSync(join(PUB, file)) ? buildHubMapView(json(file), null, INDEX) : null;
};

/**
 * Counting streets no door reaches from a street on a map, kept out of Places on purpose (lead's
 * ruling 2026-12-01): the hidden floors are secrets (a hidden teleporter on Goorsh Gam, Odena Odes,
 * Ilmenskie) and Places must not give them away; the quest rooms are reached through their quests
 * and the Subway Train through the subway. Named here so a new one fails until it is listed or ruled
 * on. (Streets nothing leads to at all are out of the count: tests/completist-reachable.test.js.)
 */
const NO_DOOR = Object.freeze({
  GUV1CSSE49J2P2C: 'The missing floor: a secret, by a hidden teleporter on Ilmenskie',
  GA9QUBPI49J2MOB: 'The lost floor: a secret, by a hidden teleporter on Goorsh Gam',
  GDOOSA8V29J24I3: 'The forgotten floor: a secret, by a hidden teleporter on Odena Odes',
  GTJ101M7R9O1HTT: 'Subway Train: the subway takes you',
  GIFH2AKJ5I735SV: 'Winter Walk: its quest takes you',
  GIFNNTRK1073PQ6: 'Winter Haven: its quest takes you',
  GIFLFPPBUUT11SP: 'Interrogation: its quest takes you',
  GHFS40864GB396O: "Talking 'bout Soil Appreciation: its quest takes you",
  GIFII3UBRFB3KBE: "Breezy, EZ Cookin': its quest takes you",
  GIFM2QAIQ1C31JV: 'Penumbra: its puzzle takes you',
  // Report #1203: Places lists Apt Tree Lobby (behind Abbasid Walkway's door); the rest climb its trunks.
  GA9QFNQAV4F3HM0: 'Apt Tree Floor 1: up a trunk from Apt Tree Lobby',
  GA9QGB6CV4F3454: 'Apt Tree Floor 2: up a trunk from Apt Tree Floor 1',
  GA9QE7H9V4F345H: 'Apt Tree Basement: down a trunk from Apt Tree Lobby',
});

describe('Places: the streets behind a door', () => {
  it('every street a region\'s Completist counts is drawn on its map or listed in Places', () => {
    const left = [];
    for (const hubId of Object.keys(HUB_MAP_STREETS)) {
      const view = viewOf(hubId);
      if (!view) continue;
      const listed = new Set(mapPlacesFor(DATA, hubId).map((r) => r.tsid));
      for (const tsid of countingStreetsOffMap(view, hubId, INDEX)) {
        if (!listed.has(tsid)) left.push(tsid);
      }
    }
    assert.deepEqual(left.sort(), Object.keys(NO_DOOR).sort(), 'not drawn and not listed');
  });

  it('Grimssea Hollow: "door on Grimssea Bottom", the way to it on the Groddle Forest map', () => {
    const row = mapPlacesFor(DATA, '56').find((r) => r.tsid === 'GDODG1KQLOS2GNO');
    assert.ok(row, 'listed on Groddle Forest');
    assert.equal(row.street, 'Grimssea Hollow');
    assert.equal(row.door, 'door on Grimssea Bottom');
    assert.equal(row.doorTsid, 'GCR195Q63RK143M');
    assert.equal(row.via, 'GCR195Q63RK143M');
    assert.equal(row.viaHub, '56');
    assert.match(mapPlacesSummary(mapPlacesFor(DATA, '56')), /Community Machine Room.*Behind a door$/);
  });

  it('a chain of doors and a locked door say so', () => {
    const basement = mapPlacesFor(DATA, '58').find((r) => r.street === 'Gregarious Towers Basement');
    assert.equal(basement.door, 'door on Gregarious Towers, from Gregarious Grange');
    assert.equal(basement.via, 'GLI32G3NUTD100I');
    const vicar = mapPlacesFor(DATA, '64').find((r) => r.street === "Vicar's Peak");
    assert.equal(vicar.door, 'door on Thornfad Layers, needs the Yellow-Purple Triangle Key');
    for (const r of Object.values(DATA.hubs).flat().filter((x) => x.door)) assert.doesNotMatch(r.door, /—/);
  });

  it('doorWayIn: the fewest doors back to a drawn street, a shown unlocked door first', () => {
    const into = new Map([
      ['R', [{ from: 'B', key: 0 }, { from: 'A', key: 3 }]],
      ['B', [{ from: 'C', key: 0 }]],
    ]);
    const drawn = { A: '1', C: '1' };
    assert.deepEqual(doorWayIn('R', '1', into, (t) => drawn[t] || ''), { door: 'B', key: 0, via: 'C', viaHub: '1' });
    assert.equal(doorWayIn('Z', '1', into, (t) => drawn[t] || ''), null);
    assert.equal(doorWords('Here'), 'door on Here');
  });

  it('the street count agrees with the Completist: Groddle Forest says 42, under the map and in the region picker', () => {
    const view = viewOf('56');
    const count = hubStreetTotal(view, '56', INDEX);
    assert.deepEqual(count.offMap, ['GDODG1KQLOS2GNO']);
    assert.deepEqual(countingStreetsOffMap(view, '56', INDEX), count.offMap);
    assert.equal(availableHubStreets('56', INDEX).length, 42);
    assert.equal(count.total, 42);
    assert.match(hubMapSubtitle(view, { count }), /^42 streets · 42 playable here/);
    assert.match(hubMapSubtitle(view), /^41 streets/, 'the map alone draws 41');
    for (const hubId of Object.keys(MAPS)) {
      const v = viewOf(hubId);
      if (!v) continue;
      const c = hubStreetTotal(v, hubId, INDEX);
      assert.equal(DATA.streets[hubId], c.total, `${hubId}: the picker says what the line under the map says`);
      assert.ok(c.total >= availableHubStreets(hubId, INDEX).length, `${hubId}: at least what the Completist counts`);
    }
    // Standing on a street left off for outsiders (Gregarious Towers) doesn't count it twice.
    const meadow = buildHubMapView(json(MAPS['58'].file), 'GA5134UPLRU29OH', INDEX);
    assert.equal(hubStreetTotal(meadow, '58', INDEX).total, DATA.streets['58']);
  });

  it('game.js: the count and the door rows (destination to the door\'s street)', () => {
    const game = readFileSync(join(PUB, 'game.js'), 'utf8');
    assert.match(game, /hubMapSubtitle\(view, \{ touch: TOUCH_PHONE, count: streetCount \}\)/);
    assert.match(game, /const streetCount = hubStreetTotal\(view, targetHub, STREET_INDEX\.streets\);/);
    assert.match(game, /opt\.textContent = `\$\{h\.hubName\} \(\$\{mapPlacesData\?\.streets\?\.\[h\.hubId\] \?\? h\.streetCount\}\)`;/);
    assert.match(game, /onPick: \(row\) => \(row\.door \? pickDoorPlace\(row, hubId\) : openMap\(hubId, \{ find: row\.tsid \}\)\)/);
    const fn = game.slice(game.indexOf('function pickDoorPlace('), game.indexOf('\n}\n', game.indexOf('function pickDoorPlace(')));
    assert.match(fn, /features\.query\('mapRoute', 'set', \{ to, source: 'player' \}, engine\)/);
    assert.match(fn, /openMap\(row\.viaHub \|\| hubId, \{ find: row\.via \|\| to \}\)/);
  });
});
