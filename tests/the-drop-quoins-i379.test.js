/**
 * I379: The Drop's quoins hang where players' 2012 pictures show them. A player remembered a line of iMG
 * quoins down the left shaft that one good fall collects. Two full-street snaps of the Eleven Giants
 * project (collectors cleops and shellos, research/eleven-snaps/Ilmenskie Caverns) show it: 27 iMG quoins
 * down the shaft, zigzagging, and seven more quoins on the ledges. Two glitch.com snaps, too small to
 * measure, show the same column (tools/quoin-spots/reviews.json, pictures). The spots are measured by
 * tools/quoin-spots/measure.py; the 11 no picture shows stay on planned spots, so the street keeps the
 * 45 its 2012 file names.
 * Run: node --test tests/the-drop-quoins-i379.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=d488b374';
import { platformsScreen } from '../public/js/street-model.js?v=4ded635c';
import { setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=7fb8fe74';
import { QUOIN_TOUCH } from '../public/js/quoins.js?v=b62bc1e6';
import { streetQuoinLayout } from '../tools/build-realtime-quoins.mjs';
import { serverPath } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const read = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const DROP = 'GHH12E1QP611OPA';
const measured = read('tools/quoin-spots/pictures.json').streets[DROP];
const inShaft = ([x, y, kind]) => kind === 'xp' && x < 150 && y > 900 && y < 3300;

let street;
let layout;
before(async () => {
  setZoneStreetsShown(false);
  applyStreetIndex(read('public/assets/streets/index.json'));
  setStreetEcologyCatalog(read('public/assets/content/street-ecology.json'));
  street = await loadStreetDataFromFs(DROP, join(root, 'public/assets/streets'));
  layout = streetQuoinLayout(street);
});

describe('I379: the column of iMG quoins down The Drop', () => {
  it('is measured on two full-street snaps, each spot with the picture it came from', () => {
    assert.equal(measured.status, 'applied');
    assert.deepEqual(measured.pictures.map((p) => [p.file.split('/').at(-2), p.fit]), [['cleops', 'full'], ['shellos', 'full']]);
    assert.equal(measured.spots.length, 34);
    for (const [, , , conf, picture] of measured.spots) {
      assert.ok(conf > 0.9);
      assert.ok(measured.pictures[picture]);
    }
  });

  it('every measured quoin is on the street, and the total is still the 45 the 2012 file names', () => {
    assert.equal(measured.archived, 45);
    assert.equal(layout.length, 45);
    for (const [x, y, kind] of measured.spots) assert.ok(layout.some(([lx, ly, k]) => lx === x && ly === y && k === kind), `${x}, ${y}`);
  });

  it('one straight fall down the open shaft touches 26 of the column', () => {
    const column = layout.filter(inShaft).sort((a, b) => a[1] - b[1]);
    assert.equal(column.length, 27);
    for (let i = 1; i < column.length; i += 1) assert.ok(column[i][1] - column[i - 1][1] <= 250, 'no big gap');
    const reach = (QUOIN_TOUCH.playerW + QUOIN_TOUCH.coinW) / 2;
    const taken = (x) => column.filter((q) => Math.abs(q[0] - x) < reach).length;
    assert.equal(Math.max(...Array.from({ length: 200 }, (_, x) => taken(x))), 26);
    // Nothing to land on on the way down: no floor crosses x = 100 beside the column.
    const floors = platformsScreen(street).filter((p) => Math.min(p.x1, p.x2) < 100 && Math.max(p.x1, p.x2) > 100 && Math.min(p.y1, p.y2) < 3300);
    assert.deepEqual(floors, []);
  });

  it('the server hands out the same quoins', { skip: !existsSync(serverPath('data', 'quoins.json')) && 'no server repo' }, () => {
    assert.deepEqual(JSON.parse(readFileSync(serverPath('data', 'quoins.json'), 'utf8')).streets[DROP], layout);
  });
});
