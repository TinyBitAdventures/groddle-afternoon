/**
 * Ruling (b), Austin 2026-12-01 (#885): "Use each street's archived quoin count instead of the
 * default 8." Every street with planned quoin spots had eight; its 2012 location file names how many
 * it held (Quoin and Coin objrefs: Kelba Vallu's nine, 7 and 2). Now a street has that many
 * (street-ecology.json archivedQuoins, street-ecology.js plannedQuoinCount), except:
 * - a street the Eleven snaps measured keeps its measured count (the snapped spots topped up to the
 *   file's count, tests/quoin-spots.test.js);
 * - a street whose file names none keeps the eight until Austin decides (taking quoins away);
 * - the planner's own quoin group keeps its eight slots (quoinSlots), and the quoins past them are
 *   planned right after the core groups' quoins in a plan of their own (moreQuoinsRequest), so no
 *   node, dispenser, piece of furniture or Batterfly moves (data/objects.json is unchanged).
 * The daily quoin limit still caps what a player earns.
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=b8ea30df';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=a9a05f9d';
import {
  QUOINS_MORE,
  moreQuoinsRequest,
  planStreetPlacements,
  plannedQuoinSpots,
  populationForStreet,
  quoinSlotCount,
  setStreetEcologyCatalog,
  streetReservedSpots,
} from '../public/js/street-ecology.js?v=746d1f84';
import { QUOIN_SPOTS } from '../public/js/quoin-spots-data.js?v=7c343cbc';
import { placementRequests, streetQuoinLayout } from '../tools/build-realtime-quoins.mjs';

const root = join(import.meta.dirname, '..');
const read = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const index = read('public/assets/streets/index.json');
const ecology = read('public/assets/content/street-ecology.json');
const KELBA = 'GA9M05J386A296V';

before(() => {
  setZoneStreetsShown(false);
  applyStreetIndex(index);
  setStreetEcologyCatalog(ecology);
});

describe('Ruling (b): each street\'s archived quoin count', () => {
  it('a street with planned spots gets its 2012 file\'s count, not the outdoor eight', () => {
    let changed = 0;
    let checked = 0;
    for (const [tsid, row] of Object.entries(ecology.streets)) {
      if (row.interior || row.exact || row.empty || !index.streets[tsid]) continue;
      const pop = populationForStreet(tsid, row);
      if (!Number.isFinite(row.archivedQuoins)) continue;
      checked += 1;
      if (QUOIN_SPOTS[tsid]) {
        assert.equal(pop.quoins, 8, `${tsid}: an Eleven street keeps its measured count`);
      } else if (row.archivedQuoins > 0) {
        assert.equal(pop.quoins, Math.min(60, row.archivedQuoins), tsid);
        if (row.archivedQuoins !== 8) changed += 1;
      } else {
        // A file naming no quoin: taking them away is Austin's call, so these keep the eight for now.
        assert.equal(pop.quoins, 8, tsid);
      }
    }
    assert.ok(checked > 1000, `${checked} streets`);
    assert.ok(changed > 400, `${changed} streets' counts changed`);
  });

  it('every street row carries its file\'s count, Kelba Vallu\'s nine among them', () => {
    const rows = Object.values(ecology.streets).filter((r) => !r.interior && !r.exact && !r.empty);
    assert.ok(rows.every((r) => Number.isInteger(r.archivedQuoins)), 'archivedQuoins on every outdoor row');
    assert.equal(populationForStreet(KELBA, ecology.streets[KELBA]).quoins, 9);
  });

  it('the realtime server data is current when that repo is beside this one', { skip: existsSync(join(root, '../groddle-afternoon-server/quoins.go')) || process.env.GRODDLE_SERVER_DIR ? false : 'no server repo' }, () => {
    const out = spawnSync(process.execPath, [join(root, 'tools/build-realtime-quoins.mjs'), '--check'], { cwd: root, encoding: 'utf8' });
    assert.equal(out.status, 0, out.stderr || out.stdout);
  });
});

describe('Ruling (b): nothing else on a street moves', () => {
  it('the planner keeps eight quoin slots and plans the rest after them; a street with fewer uses the first ones', () => {
    const pop = { quoins: 30, quoinSlots: 8 };
    assert.equal(quoinSlotCount(pop), 8);
    assert.deepEqual(moreQuoinsRequest(pop), { key: QUOINS_MORE, count: 22, clearance: 28 });
    assert.equal(moreQuoinsRequest({ quoins: 6, quoinSlots: 8 }), null);
    const groups = { quoins: [1, 2, 3, 4, 5, 6, 7, 8].map((x) => ({ x })), [QUOINS_MORE]: [9, 10].map((x) => ({ x })) };
    assert.deepEqual(plannedQuoinSpots({ quoins: 6 }, groups).map((p) => p.x), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(plannedQuoinSpots({ quoins: 10 }, groups).map((p) => p.x), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    // A row with no slots of its own (a feature's) plans its own count.
    assert.equal(quoinSlotCount({ quoins: 4 }), 4);
  });

  it('a 22-quoin street: its first eight stand where the eight did, the rest on free floors', async () => {
    // Hakusan Heaps (Muufo): its 2012 file names 22; no picture of it shows a quoin.
    const tsid = 'GA9A9CGB9F824PK';
    const data = await loadStreetDataFromFs(tsid, join(root, 'public/assets/streets'));
    const pop = populationForStreet(tsid, ecology.streets[tsid]);
    assert.equal(pop.quoins, 22);
    assert.equal(pop.quoinSlots, 8);
    const opts = { worldW: streetWidth(data), seed: tsid, reserved: streetReservedSpots(data) };
    const eight = planStreetPlacements(platformsScreen(data), placementRequests({ ...pop, quoins: 8 }), opts).groups.quoins;
    const layout = streetQuoinLayout(data);
    assert.ok(layout.length > 8, `${layout.length} laid out`);
    assert.ok(layout.length <= 22);
    eight.forEach((p, i) => assert.equal(layout[i][0], Math.round(p.x * 10) / 10, `quoin ${i}`));
    const xs = layout.map(([x, y]) => `${x},${y}`);
    assert.equal(new Set(xs).size, xs.length, 'no two in one place');
  });
});
