/**
 * #1109: Afar Whence -> Teleport home -> treehouse shortcut (porch on Doon Way Treehouses, 1100 block) ->
 * in by its door -> Teleport home. Back to Ur and /leave go to the treehouse porch (homeState.returnLocation
 * is the block), but the Map's "you" star sits on Afar Whence: the block is drawn on no region map, and
 * homeDoorMapSpot / pickMapSpot only climb a tower floor (towerMapStreet, #901), not a treehouse block, so
 * pickMapSpot falls through to the trail's last mapped street.
 * Fix: map-graph.js offMapStreet climbs a treehouse or Quarter block to the street its QUARTER signpost
 * stands on (Glitch location.js getMapInfo: mapParent up to the mapLocation), as #901 climbed a tower floor.
 * Mirrors tests/map-star-apartment-901.test.js. Run: node --test tests/map-star-treehouse-1109.test.js
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHomeState, imagineHome, beginHomeVisit, endHomeVisit } from '../public/js/homes.js?v=38dbde45';
import { findCurrentStreet, homeDoorMapSpot, pickMapSpot } from '../public/js/map-graph.js?v=e762d779';
import { TREEHOUSE_QUARTER, TREEHOUSE_BLOCKS } from '../public/js/treehouse.js?v=85a6a46a';
import { QUARTER_BLOCKS, quarterOfBlock } from '../public/js/quarter.js?v=7400b3be';

const readJson = (rel) => JSON.parse(readFileSync(new URL(`../public/${rel}`, import.meta.url), 'utf8'));
const INDEX = readJson('assets/streets/index.json').streets;
const mapIndex = readJson('assets/maps/index.json');
const hubHasMap = (id) => Boolean(mapIndex.hubs[id] && (mapIndex.hubs[id].streetCount > 0 || mapIndex.hubs[id].zone));
const streetOnHub = (id, tsid) => Boolean(findCurrentStreet(tsid, readJson(mapIndex.hubs[id].file.replace(/^\//, '')).streets || []));

const AFAR_WHENCE = 'GIF7SHGS3E72T8L'; // Tamila
const BLOCK = TREEHOUSE_BLOCKS[0].tsid; // GTRDW1100BLOCK1
const DOON_WAY = TREEHOUSE_QUARTER.parent; // GLIF37ASJFE1AVQ

/** game.js playerMapSpot: here, the way out from home (homeReturnDestination), then the trail newest first. */
function playerMapSpot(here, door, trailTsids) {
  const doorSpot = door ? homeDoorMapSpot({ ...door }, INDEX) : null;
  const trail = trailTsids.map((tsid) => ({ tsid, hubId: INDEX[tsid]?.hubId })).reverse();
  return pickMapSpot([here, ...(doorSpot ? [doorSpot] : []), ...trail], hubHasMap, streetOnHub);
}

it('#1109: home from the treehouse, the Map and Back to Ur agree', () => {
  const home = createHomeState();
  imagineHome(home, 'meadow');
  beginHomeVisit(home, { tsid: AFAR_WHENCE, label: 'Afar Whence', hubName: 'Tamila' });
  // The treehouse shortcut (treehouse-feature tripTo -> engine.enter) leaves home for the block's porch.
  endHomeVisit(home);
  // In by its door: game.js teleportHome, source = the block (homeTripSource).
  beginHomeVisit(home, { tsid: BLOCK, label: 'Doon Way Treehouses, 1100 block', hubName: 'Groddle Forest', x: 1200, y: -60 });
  home.room = 'interior';
  // Teleport home from the treehouse: source = homeState.returnLocation (the block); inHome cleared first.
  const back = { ...home.returnLocation };
  home.inHome = false;
  beginHomeVisit(home, back);
  assert.equal(home.returnLocation.tsid, BLOCK, 'Back to Ur / /leave lead to the treehouse block');
  const spot = playerMapSpot({ tsid: 'RH_HOME_EXT' }, home.returnLocation, [AFAR_WHENCE, BLOCK]);
  assert.notEqual(spot.tsid, AFAR_WHENCE, `Map star on Afar Whence (${JSON.stringify(spot)}) while Back to Ur leads to ${BLOCK}`);
  assert.equal(spot.tsid, DOON_WAY);
});

it('#1109 sibling: standing on the treehouse block itself, the star is on Doon Way', () => {
  const spot = playerMapSpot({ tsid: BLOCK, hubId: INDEX[BLOCK].hubId }, null, [AFAR_WHENCE]);
  assert.equal(spot.tsid, DOON_WAY, JSON.stringify(spot));
});

it('#1109 Quarters: every Quarter and treehouse block stands you on its parent street, on its map', () => {
  for (const b of [...QUARTER_BLOCKS, ...TREEHOUSE_BLOCKS]) {
    if (!INDEX[b.tsid]) continue;
    const parent = quarterOfBlock(b)?.parent || TREEHOUSE_QUARTER.parent;
    const fromHome = homeDoorMapSpot({ tsid: b.tsid }, INDEX);
    assert.ok(fromHome && streetOnHub(fromHome.hubId, fromHome.tsid), `${b.tsid}: ${JSON.stringify(fromHome)}`);
    const here = playerMapSpot({ tsid: b.tsid, hubId: INDEX[b.tsid].hubId }, null, [AFAR_WHENCE]);
    assert.notEqual(here.tsid, AFAR_WHENCE, b.tsid);
    assert.equal(here.onMap, true, b.tsid);
    if (!b.tsid.startsWith('GTR') && quarterOfBlock(b)?.style !== 'apartment') assert.equal(here.tsid, parent, b.tsid);
  }
});
