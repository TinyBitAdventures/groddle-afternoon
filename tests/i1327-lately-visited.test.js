/**
 * I1327 (Austin 2026-12-30): the streets you were on last, on top of the Map's search until you type.
 * Run: node --test tests/i1327-lately-visited.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LATELY_MAX, agoText, latelyVisited, mapSearchStreets } from '../public/js/map-graph.js?v=e30c320d';
import { shownOptions } from '../public/js/combobox.js?v=b23026af';

const MIN = 60000;
const NOW = 1_000_000 * MIN;
const hubs = [{ hubId: '1', hubName: 'Groddle Forest' }];
const street = (label, hubId = '1') => ({ label, hubId });
const index = { GA: street('Aye'), GB: street('Bee'), GC: street('Sea'), GD: street('Dee'), GE: street('Ee'), GF: street('Eff'), GG: street('Gee'), GH: street('A home', '99'), GX: street('Not drawn') };
const rows = mapSearchStreets(index, hubs, { drawn: { 1: ['GA', 'GB', 'GC', 'GD', 'GE', 'GF', 'GG'] } });
const visits = { GA: NOW - 4 * MIN, GB: NOW - 1 * MIN, GC: NOW - 200 * MIN, GD: NOW - 3000 * MIN, GE: NOW - 90 * MIN, GF: NOW - 80 * MIN, GG: NOW - 9000 * MIN, GH: NOW, GX: NOW };

describe('I1327: lately visited streets', () => {
  it('newest first, not the one you are on, nor one the Map does not draw, five at most', () => {
    const got = latelyVisited(rows, visits, { skip: 'LB', now: NOW });
    assert.deepEqual(got.map((r) => r.label), ['Aye', 'Eff', 'Ee', 'Sea', 'Dee']);
    assert.equal(got.length, LATELY_MAX);
    assert.equal(got[0].ago, '4 min ago');
    assert.equal(got[0].value, 'street:1:GA');
  });

  it('a new player has none', () => {
    assert.deepEqual(latelyVisited(rows, {}, { now: NOW }), []);
  });

  it('says how long ago', () => {
    assert.deepEqual([0, 5, 60, 119, 1440, 4320].map((m) => agoText(m * MIN)), ['just now', '5 min ago', '1 h ago', '1 h ago', '1 day ago', '3 days ago']);
  });

  it('stands in the list only until you type, and a search finds each street once', () => {
    const options = [
      { value: 'street:1:GA', label: 'Aye', idleOnly: true, group: 'Lately visited' }, { value: '1', label: 'Groddle Forest', group: 'Regions' },
      { value: 'street:1:GA', label: 'Aye', searchOnly: true },
    ];
    assert.deepEqual(shownOptions(options, '').map((o) => o.label), ['Aye', 'Groddle Forest']);
    assert.equal(shownOptions(options, 'ay').length, 1);
  });
});
