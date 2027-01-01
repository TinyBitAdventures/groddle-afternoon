/**
 * I1274: the Looks search also finds pieces in the other parts, from three letters: which ones, in what
 * order, how many, and the two Censor bars by the words people look for them with.
 * Run: node --test tests/looks-search-parts-i1274.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OTHER_MAX, filterOptions, otherFinds } from '../public/js/avatar-tiles.js?v=c743e830';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { types } = JSON.parse(readFileSync(join(root, 'public/assets/avatar/catalog.json'), 'utf8'));
const others = (not) => Object.entries(types).filter(([t]) => t !== not).map(([type, options]) => ({ type, title: type, options: [{ name: 'none', label: 'None' }, ...options] }));
const names = (r) => r.finds.map((f) => `${f.type}/${f.option.name}`);

describe('I1274: the search looks in every part', () => {
  it('cardboard, while Top is open: the four pieces of the other parts, and none in Top', () => {
    assert.equal(filterOptions(types.shirt, 'cardboard').length, 0);
    const r = otherFinds(others('shirt'), 'cardboard');
    assert.equal(r.total, 4);
    assert.deepEqual(r.finds.map((f) => f.type).sort(), ['coat', 'dress', 'hat', 'pants']);
  });

  it('waits for three letters, ignores spaces and capitals, and never offers None', () => {
    for (const q of ['', ' ', 're', ' re ']) assert.deepEqual(otherFinds(others('shirt'), q), { finds: [], total: 0 });
    assert.deepEqual(names(otherFinds(others('shirt'), '  CARDboard ')), names(otherFinds(others('shirt'), 'cardboard')));
    assert.ok(!names(otherFinds(others('shirt'), 'none')).some((n) => n.endsWith('/none')));
  });

  it('shows a dozen at most and says how many there are; names that start with it come first', () => {
    const r = otherFinds(others('shoes'), 'hat');
    assert.equal(r.finds.length, OTHER_MAX);
    assert.ok(r.total > OTHER_MAX);
    const starts = r.finds.map((f) => ` ${f.option.label.toLowerCase()}`.includes(' hat'));
    assert.deepEqual(starts, [...starts].sort((a, b) => b - a));
  });

  it('censored and bars find both Censor bars, kept under Dress', () => {
    for (const q of ['censored', 'censor bars', 'bars']) {
      const got = names(otherFinds(others('shirt'), q));
      for (const n of ['dress/censor_bar_boys', 'dress/censor_bar_girls']) assert.ok(got.includes(n), `${q} finds ${n}`);
    }
  });
});
