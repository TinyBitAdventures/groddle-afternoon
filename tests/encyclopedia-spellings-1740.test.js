// #1740 (I741): "vapour" and "vapor" find the same pages, in the search and in a section's filter; and the
// Make a Crab Happy tip (Austin 2026-12-22) keeps the game's own number.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { addFacts, addRows, createIndex, search, snippet } from '../public/encyclopedia/search-core.js?v=ec214beb';
import { spell } from '../public/encyclopedia/search-spell.js?v=1b589595';
import { CRAB_MAX_BLOCKS } from '../public/js/crabs.js?v=cadb37f7';

const dir = join(import.meta.dirname, '..', 'public', 'encyclopedia');
const read = (p) => readFileSync(join(dir, p.split('?')[0]), 'utf8');
const data = JSON.parse(read('search.json'));
const index = createIndex(data.entries, data.sections);
const files = (o) => Object.entries(o || {}).map(([k, v]) => [k, JSON.parse(read(typeof v === 'string' ? v : v.file || v.src))]);
for (const [, rows] of files(data.rows)) addRows(index, Array.isArray(rows) ? rows : rows.entries);
for (const [k, facts] of files(data.facts)) addFacts(index, k, facts);
const keys = (q) => search(index, q).hits.map((h) => `${h.e.s}:${h.e.id}`).sort();

describe('#1740 American and Commonwealth spellings', () => {
  it('reads both spellings as one, and leaves look-alikes alone', () => {
    for (const [a, b] of [['vapour', 'vapor'], ['colourful', 'colorful'], ['grey', 'gray'], ['fibre', 'fiber'], ['neighbourhood', 'neighborhood'], ['honourable', 'honorable'], ['philtre', 'philter'], ['crystalliser', 'crystallizer'], ['channelling', 'channeling'], ['axe', 'ax'], ['draught', 'draft']]) assert.equal(spell(a), spell(b), `${a} ${b}`);
    for (const w of ['your', 'four', 'flour', 'sour', 'course', 'tour', 'journal', 'ogre', 'street', 'grilling', 'killer', 'source', 'noise', 'rise']) assert.equal(spell(w), w);
  });

  it('either spelling finds the same pages', () => {
    for (const [a, b] of [['vapour', 'vapor'], ['grey', 'gray'], ['colour', 'color'], ['fibre', 'fiber'], ['neighbour', 'neighbor'], ['favour', 'favor'], ['savoury', 'savory'], ['armour', 'armor'], ['honourable', 'honorable'], ['philtre', 'philter']]) {
      const one = keys(a);
      assert.ok(one.length, a);
      assert.deepEqual(one, keys(b), `${a} and ${b}`);
    }
  });

  it('"vapor" shows General Vapour and Get the Vapours first, as a match and not a typo', () => {
    const { hits, fuzzy } = search(index, 'vapor');
    assert.equal(fuzzy, false);
    const names = hits.map((h) => h.e.n);
    assert.ok(names.includes('General Vapour'), names.join(', '));
    assert.ok(names.includes('Get the Vapours'), names.join(', '));
    assert.ok(names.indexOf('General Vapour') < 4, names.slice(0, 6).join(', '));
  });

  it('marks the word in a fact whichever way it is spelled', () => {
    assert.ok(snippet('A puff of General Vapour', 'vapor').some((p) => p.hit && p.text === 'Vapour'));
  });

  it('a section\'s filter reads both too, and the build ships the file', () => {
    const js = read('encyclopedia.js');
    assert.match(js, /hay\[i\]\.includes\(w\) \|\| hay\[i\]\.includes\(spell\(w\)\)/);
    assert.ok(readdirSync(dir).includes('search-spell.js'));
  });
});

it('Make a Crab Happy says how many Musicblocks the crab must know first', () => {
  const page = read('achievements/make_a_crab_happy/index.html');
  assert.ok(page.includes(`the same crab first has to remember at least ${CRAB_MAX_BLOCKS - 1} different Musicblocks`));
});
