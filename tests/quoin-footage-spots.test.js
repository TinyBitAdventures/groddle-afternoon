/**
 * G42: the quoins of the dark floors under Corridor Five's and Corridor Six's walkways, measured on
 * a player's 2012 footage (OT-ogX7zIEo 12:16-12:30 and 13:24-13:34; js/quoin-footage-spots.js):
 * Corridor Five two energy quoins, Corridor Six an energy, an iMG and an energy quoin, all under
 * the walkway, where you walk to them. Before, no measured spot covered any tower street and the
 * planner put quoins on the walkways (and up in Corridor Six's rafters). The rest of each street's
 * 2012 count is planned on the same dark floor only. The realtime server's data/quoins.json
 * (tools/build-realtime-quoins.mjs) holds the same.
 * Run: node --test tests/quoin-footage-spots.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=d2ec8002';
import { setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=fe499c55';
import { platformsScreen } from '../public/js/street-model.js?v=4ded635c';
import { measuredStreetQuoins } from '../public/js/quoins.js?v=436447bc';
import { FOOTAGE_QUOIN_SPOTS, footageQuoinRow } from '../public/js/quoin-footage-spots.js?v=9a678742';
import { streetQuoinLayout } from '../tools/build-realtime-quoins.mjs';
import { serverPath } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const read = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const C5 = 'GTJ10M515812V0C';
const C6 = 'GTJ110817812KO4';
/** The dark floors' lines (screen space), and the walkways' lowest line above them. */
const UNDER = { [C5]: ['plat_1304666165708', 'plat_1304666165712', 'plat_1304666165713', 'plat_1304666165716'], [C6]: ['plat_1304669489154'] };
const streets = {};

before(async () => {
  setZoneStreetsShown(false);
  applyStreetIndex(read('public/assets/streets/index.json'));
  setStreetEcologyCatalog(read('public/assets/content/street-ecology.json'));
  for (const t of [C5, C6]) streets[t] = await loadStreetDataFromFs(t, join(root, 'public/assets/streets'));
});

/** The floor line under a quoin at (x, y): the first line below it, and how far. */
function floorUnder(data, x, y) {
  let best = null;
  for (const p of platformsScreen(data)) {
    const [x1, x2] = p.x1 < p.x2 ? [p.x1, p.x2] : [p.x2, p.x1];
    if (x < x1 || x > x2) continue;
    const fy = p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / (p.x2 - p.x1 || 1);
    if (fy < y) continue;
    if (!best || fy - y < best.gap) best = { id: p.id, gap: fy - y };
  }
  return best;
}

describe('G42: the tower corridors\' under-floor quoins, from the footage', () => {
  it('the footage\'s kinds: Corridor Five two energy, Corridor Six energy, iMG, energy', () => {
    assert.deepEqual(measuredStreetQuoins(C5).map((q) => q.type), ['energy', 'energy']);
    assert.deepEqual(measuredStreetQuoins(C6).map((q) => q.type), ['energy', 'xp', 'energy']);
    assert.deepEqual(measuredStreetQuoins(`L${C5.slice(1)}`).length, 2, 'either prefix');
    assert.equal(footageQuoinRow(C5).coins, read('public/assets/content/street-ecology.json').streets[C5].quoins, 'the 2012 count');
    for (const row of Object.values(FOOTAGE_QUOIN_SPOTS)) assert.match(row.source, /^footage OT-ogX7zIEo /);
  });

  it('every quoin of both streets hangs over the dark floor, at the avatar\'s head, none on a walkway', () => {
    for (const t of [C5, C6]) {
      const layout = streetQuoinLayout(streets[t]);
      assert.ok(layout.length >= FOOTAGE_QUOIN_SPOTS[t].spots.length, `${t}: ${layout.length} quoins`);
      assert.ok(layout.length <= FOOTAGE_QUOIN_SPOTS[t].coins, 'never past the 2012 count');
      for (const [x, y] of layout) {
        const under = floorUnder(streets[t], x, y);
        assert.ok(under && UNDER[t].includes(under.id), `${t}: quoin at ${x},${y} stands over ${under?.id}`);
        assert.ok(under.gap > 30 && under.gap < 140, `${t}: quoin at ${x},${y} is ${under.gap} over its floor`);
      }
      for (const [x, y, kind] of FOOTAGE_QUOIN_SPOTS[t].spots) {
        assert.ok(layout.some(([lx, ly, lk]) => lx === x && ly === y && lk === kind), `${t}: the footage's ${kind} at ${x},${y}`);
      }
    }
  });

  it('the realtime server holds the same (data/quoins.json)', { skip: !existsSync(serverPath('data/quoins.json')) && 'no server checkout' }, () => {
    const data = JSON.parse(readFileSync(serverPath('data/quoins.json'), 'utf8'));
    const rows = data.streets || data;
    for (const t of [C5, C6]) {
      const want = streetQuoinLayout(streets[t]);
      assert.deepEqual(rows[t], want, `${t} in the server's quoins`);
    }
  });
});
