/**
 * #901: Jonna Jinx -> Teleport home -> into the apartment (its hall, a tower floor) -> Teleport home.
 * Back to Ur leads into the apartment, but the Map's "you" star stayed on Jonna Jinx: the way back is
 * a tower floor, drawn on no region map, so pickMapSpot fell through to the last street walked.
 * Glitch's getMapInfo (locations/location.js) climbed from a room to its building's street; the Map
 * now stands a tower floor on its tower's lobby street, for the street you are on and the way home.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHomeState, imagineHome, beginHomeVisit, homeFromApartment, apartmentReturn } from '../public/js/homes.js?v=c0d7f9fd';
import { findCurrentStreet, homeDoorMapSpot, pickMapSpot, towerMapStreet } from '../public/js/map-graph.js?v=9cf83974';
import { TOWERS, TOWER_FLOORS } from '../public/js/tower-floors.js?v=b557c9ec';

const PUBLIC = new URL('../public/', import.meta.url);
const readJson = (rel) => JSON.parse(readFileSync(new URL(rel, PUBLIC), 'utf8'));
const INDEX = readJson('assets/streets/index.json').streets;
const mapIndex = readJson('assets/maps/index.json');
const hubHasMap = (id) => Boolean(mapIndex.hubs[id] && (mapIndex.hubs[id].streetCount > 0 || mapIndex.hubs[id].zone));
const streetOnHub = (id, tsid) => Boolean(findCurrentStreet(tsid, readJson(mapIndex.hubs[id].file.replace(/^\//, '')).streets || []));

const JONNA_JINX = 'GA55645B8O528MI';
const FLOOR_2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const GREGARIOUS_TOWERS = 'GA5134UPLRU29OH';

/** game.js homeReturnDestination, the parts the Map reads. */
function homeReturnDestination(back) {
  if (back?.apartment) return { ...back, tsid: back.apartment.street, label: back.apartment.label };
  return { ...back, tsid: back?.tsid };
}

/** game.js playerMapSpot: here, the way out from home, then the trail newest first. */
function playerMapSpot(here, door, trailTsids) {
  const doorSpot = door ? homeDoorMapSpot(homeReturnDestination(door), INDEX) : null;
  const trail = trailTsids.map((tsid) => ({ tsid, hubId: INDEX[tsid]?.hubId })).reverse();
  return pickMapSpot([here, ...(doorSpot ? [doorSpot] : []), ...trail], hubHasMap, streetOnHub);
}

it('#901: home from the apartment, the Map stands you at the apartment tower, not the street before', () => {
  const home = createHomeState();
  imagineHome(home, 'meadow');
  beginHomeVisit(home, { tsid: JONNA_JINX, label: 'Jonna Jinx', hubName: 'Andra' });
  home.inHome = false;
  beginHomeVisit(home, { tsid: FLOOR_2, label: 'Gregarious Towers, floor 2', hubName: 'Groddle Meadow', x: 900, y: -100 });
  home.room = 'interior';
  const res = homeFromApartment(home, { at: { street: FLOOR_2, lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' }, x: 500, y: -80 });
  assert.equal(res.ok, true);
  assert.ok(apartmentReturn(home), 'way back is the apartment');
  const spot = playerMapSpot({ tsid: 'RH_HOME_EXT' }, home.returnLocation, [JONNA_JINX, FLOOR_2]);
  assert.notEqual(spot.tsid, JONNA_JINX, 'map star on Jonna Jinx while Back to Ur leads to the apartment');
  assert.deepEqual(spot, { tsid: GREGARIOUS_TOWERS, hubId: '58', onMap: true });
});

it('#901: standing in a tower hall reached by teleport, the star is on the tower, not the street before', () => {
  const spot = playerMapSpot({ tsid: FLOOR_2, hubId: INDEX[FLOOR_2].hubId }, null, [JONNA_JINX]);
  assert.deepEqual(spot, { tsid: GREGARIOUS_TOWERS, hubId: '58', onMap: true });
});

it('#901: every tower floor stands on its own lobby, which its region map draws', () => {
  for (const floor of TOWER_FLOORS) {
    for (const tsid of [floor.tsid, floor.source]) {
      const spot = towerMapStreet(tsid);
      assert.equal(spot.tsid, floor.tower.lobby, tsid);
      assert.ok(streetOnHub(spot.hubId, spot.tsid), `${floor.tower.label} lobby on hub ${spot.hubId}`);
    }
  }
  assert.equal(TOWERS.length, 5);
  assert.equal(towerMapStreet(JONNA_JINX), null);
  assert.equal(towerMapStreet(GREGARIOUS_TOWERS), null);
});
