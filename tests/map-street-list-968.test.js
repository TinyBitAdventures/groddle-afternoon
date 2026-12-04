/**
 * #968 (the map maker): New map > "A copy of one of the game's streets" listed only the first 30 streets
 * (editor-player.js fillStreets: searchStreets(list, '', 30), so the list stopped at Ajiboo Hood); the
 * builder's Open street list stopped at 30 too, and the road-target picker at 8 without a word. Now both
 * long lists show every street, grouped by region in folding groups with the search on top
 * (editor.js streetsByRegion, streetGroups), and the road picker says when it is cut (cutListWords).
 * Run: node --test tests/map-street-list-968.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { streetRows } from '../public/js/builder/api.js?v=c91d917f';
import { searchStreets, streetsByRegion, streetGroups, cutListWords, NO_REGION } from '../public/js/builder/editor.js?v=a8c4840f';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rows = streetRows(JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')));
const editor = readFileSync(join(root, 'public/js/builder/editor.js'), 'utf8');
const player = readFileSync(join(root, 'public/js/builder/editor-player.js'), 'utf8');

/** A tiny element tree for streetGroups (tag, attributes, children). */
const el = (tag, attrs = {}, ...kids) => ({ tag, attrs, kids: kids.filter((k) => k != null) });
const count = (n, tag) => (n.tag === tag ? 1 : 0) + (n.kids || []).reduce((a, k) => a + count(k, tag), 0);

describe('#968: the map maker lists every street, by region', () => {
  it('the New map list reaches every street: its search has no cut', () => {
    const limit = /ctx\.searchStreets\(streetsList, [^,]+, ([^)]+)\)/.exec(player)?.[1];
    assert.equal(limit, 'Infinity', 'New map searches with no limit');
    assert.equal(searchStreets(rows, '', Infinity).length, rows.length);
    assert.ok(rows.length > 1000, `${rows.length}`);
  });

  it('groups every street under its region, regions A to Z, the draft first, no region last', () => {
    const groups = streetsByRegion(rows);
    assert.equal(groups.reduce((a, g) => a + g.streets.length, 0), rows.length);
    const regions = groups.map((g) => g.region).filter((r) => r !== NO_REGION);
    assert.deepEqual(regions, [...regions].sort((a, b) => a.localeCompare(b)));
    assert.ok(regions.includes('Groddle Forest') && regions.includes('Ilmenskie Caverns'));
    const mixed = streetsByRegion([{ tsid: 'A', label: 'A', hub: 'Zeta' }, { tsid: 'B', label: 'B', hub: '' }, { tsid: 'C', label: 'C', hub: 'this draft' }, { tsid: 'D', label: 'D', hub: 'Alpha' }]);
    assert.deepEqual(mixed.map((g) => g.region), ['this draft', 'Alpha', 'Zeta', NO_REGION]);
  });

  it('draws folding groups with a button for every street, open while searching', () => {
    const groups = streetGroups(el, rows, (s) => el('button', { 'data-tsid': s.tsid }));
    assert.equal(groups.reduce((a, g) => a + count(g, 'button'), 0), rows.length);
    assert.ok(groups.every((g) => g.tag === 'details' && g.kids[0].tag === 'summary'));
    assert.ok(groups.every((g) => !g.attrs.open), 'folded when not searching');
    const found = searchStreets(rows, 'level', Infinity);
    assert.ok(streetGroups(el, found, () => el('button'), { open: true }).every((g) => g.attrs.open));
  });

  it('the builder\'s Open street list is the same, and the road picker says when it is cut', () => {
    assert.match(editor, /const found = searchStreets\(\[\.\.\.own, \.\.\.S\.shippedList\], query, Infinity\);\n\s*openList\.replaceChildren\(\.\.\.\(found\.length \? streetGroups\(/);
    assert.match(player, /ctx\.streetGroups\(el, found,/);
    assert.equal(cutListWords(8, 8), '');
    assert.equal(cutListWords(8, 1422), 'Showing 8 of 1422 streets. Type more of a name to find the rest.');
    assert.match(editor, /const cut = cutListWords\(found\.length, found\.total\);/);
  });
});
