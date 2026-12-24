/**
 * #1693: a Map teleport to The Other Drop landed at the bottom, and nothing climbs back up. An arrival
 * with no spot of its own takes the incoming arrival nearest the street's middle, measured across only,
 * and that was the one by the Level 4 East signpost. Austin 2026-12-21: it always lands at the top.
 * On a street with one-way roads only the arrivals every road can be reached from count now
 * (js/street-arrival.js EVERY_ROAD_ARRIVALS); every other street keeps the spot it had.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as arrival from '../public/js/street-arrival.js?v=3a5152e2';
import { tripStartSpot } from '../public/js/trip-save.js?v=b4c42520';
import { oneWayRoads, startCut } from '../public/js/map-routes.js?v=a25b5d7a';
import { platformYAt, platformsScreen, isStandable, screenToWorld, streetWidth, stuckWay } from '../public/js/street-model.js?v=4ded635c';
import { mapTeleport, normalizeTeleportState } from '../public/js/teleportation.js?v=284857ac';

const { arrivalsFor, defaultArrival, groundAt } = arrival;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const json = (p) => JSON.parse(read(p));
const index = json('public/assets/streets/index.json').streets;
const table = json('public/assets/content/street-arrivals.json');
const oneWay = oneWayRoads(json('public/assets/content/one-way-roads.json'));
const street = (tsid) => json(`public/${index[tsid].file || `assets/streets/${tsid}.json`}`);
const OTHER_DROP = 'GLI1D5DO1671QPA';
const TOP = { x: 63, y: 305 };
const FLOOR_ARRIVALS = [[300, 3806], [1857, 3773]];

/** The rule before #1693, kept word for word to compare every street against. */
function before1693(data, rowsTable, worldW) {
  const mid = worldW > 0 ? worldW / 2 : 0;
  const rows = arrivalsFor(rowsTable, data.tsid);
  if (rows.length) {
    const plats = Array.isArray(data.platforms) && data.platforms.length ? platformsScreen(data) : null;
    const pick = (list) => list.reduce((best, p) => (Math.abs(p[0] - mid) < Math.abs(best[0] - mid) ? p : best));
    const onFloor = plats
      ? rows.filter(([px, py]) => {
          const gy = groundAt(plats, px, { tsid: data.tsid });
          return gy != null && py <= gy + 40;
        })
      : rows;
    const [x, rawY] = pick(onFloor.length ? onFloor : rows);
    const gy = plats && !onFloor.length ? groundAt(plats, x, { tsid: data.tsid }) : null;
    return { x, y: gy ?? rawY, from: 'incoming' };
  }
  const way = stuckWay(data, mid, []);
  return way && Number.isFinite(way.x) && Number.isFinite(way.y) ? { x: way.x, y: way.y, from: 'way' } : null;
}

describe('#1693: a teleport to The Other Drop lands at the top', () => {
  const drop = street(OTHER_DROP);
  const worldW = streetWidth(drop);

  it('a Map teleport names no spot, and the street then sets you down at the top', () => {
    const out = mapTeleport(normalizeTeleportState(), { tsid: OTHER_DROP, label: 'The Other Drop' }, {
      learned: ['teleportation_4'], visited: true, energy: 1000, tank: 1000, currentTsid: 'GX1', now: 1e12,
    });
    assert.equal(out.ok, true);
    assert.equal(out.target.x, undefined);
    assert.deepEqual(defaultArrival(drop, table, { worldW }), { ...TOP, from: 'incoming' });
    assert.deepEqual(defaultArrival({ ...drop, tsid: `L${OTHER_DROP.slice(1)}` }, table, { worldW }), { ...TOP, from: 'incoming' }, 'under its other name too');
    assert.deepEqual(defaultArrival(drop, null, { worldW }), { ...TOP, from: 'incoming' }, 'and when the arrivals table never loaded');
  });

  it('the save made as the trip starts names the same spot', () => {
    assert.deepEqual(tripStartSpot(drop, { spawnX: undefined, spawnY: undefined, teleport: true }, { table }), { tsid: OTHER_DROP, ...TOP });
  });

  it('there is a floor close under it, and every road is in reach from there but not from the floor arrivals', () => {
    const floors = platformsScreen(drop).filter(isStandable).map((p) => platformYAt(p, TOP.x, 0)).filter((y) => y != null && y >= TOP.y - 10);
    assert.ok(Math.min(...floors) - TOP.y < 60, `the floor under it is at ${Math.min(...floors)}`);
    const cutFrom = (x, y) => { const w = screenToWorld(drop, x, y); return startCut(oneWay[OTHER_DROP], drop.platforms, w.x, w.y); };
    assert.deepEqual(cutFrom(TOP.x, TOP.y), []);
    for (const [x, y] of FLOOR_ARRIVALS) assert.equal(cutFrom(x, y).length, 1);
  });

  it('a spot of its own still wins: a signpost, a Teleportation Point, a script, a way back to where you stood', () => {
    for (const [x, y] of [...FLOOR_ARRIVALS, [1200, 3700]]) {
      assert.deepEqual(tripStartSpot(drop, { spawnX: x, spawnY: y }, { table }), { tsid: OTHER_DROP, x, y });
    }
    // enterStreet asks for the default arrival only when no spot is given, and a given one is used first.
    const game = read('public/game.js');
    assert.match(game, /const arrivalsTable = Number\.isFinite\(opts\.spawnX\) \? null : loadStreetArrivals\(\);/);
    assert.match(game, /player\.x = opts\.spawnX \?\? sourceSpawnX \?\? WORLD_W \* 0\.5;\s*player\.y = opts\.spawnY \?\? sourceSpawnY \?\? GROUND_Y;/);
  });
});

describe('#1693: the list and every other street', () => {
  it('EVERY_ROAD_ARRIVALS is what the one-way roads and the street files say', () => {
    const want = {};
    for (const tsid of Object.keys(oneWay)) {
      const data = street(tsid);
      const free = arrivalsFor(table, tsid).filter(([x, y]) => {
        const w = screenToWorld(data, x, y);
        return startCut(oneWay[tsid], data.platforms, w.x, w.y).length === 0;
      });
      if (free.length) want[tsid] = free;
    }
    assert.deepEqual(arrival.EVERY_ROAD_ARRIVALS, want);
  });

  it('of all the streets in the index, only The Other Drop lands somewhere else than before', () => {
    const changed = [];
    let compared = 0;
    for (const tsid of Object.keys(index)) {
      const data = street(tsid);
      const worldW = streetWidth(data);
      const now = defaultArrival(data, table, { worldW });
      const was = before1693(data, table, worldW);
      compared += 1;
      if (JSON.stringify(now) !== JSON.stringify(was)) changed.push([tsid, was, now]);
    }
    assert.ok(compared > 1400, `${compared} streets compared`);
    assert.deepEqual(changed, [[OTHER_DROP, { x: 300, y: 3806, from: 'incoming' }, { ...TOP, from: 'incoming' }]]);
  });
});
