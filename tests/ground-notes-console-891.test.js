/**
 * #891 review (v0.90.0): the console's Boards tab opens on "On the boards" (show=pinned), and
 * GroundNotes::consoleRows filtered that view with `d.status`, an alias that only exists inside its
 * subquery, so the default view answered 500 ("Unknown column 'd.status'"). Every view's filter must
 * name only the subquery's own columns (x.*), never the inner table alias.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

describe('the console lists ground notes in every view (src/GroundNotes.php consoleRows)', { skip: skipWithoutSite }, () => {
  it('no view filters by the inner alias d.', () => {
    const src = readFileSync(sitePath('src', 'GroundNotes.php'), 'utf8');
    const start = src.indexOf('function consoleRows');
    assert.ok(start > 0, 'consoleRows is there');
    const body = src.slice(start, src.indexOf('$rows = $db->rows', start));
    const match = body.slice(body.indexOf('match ($show)'));
    const filters = [...match.matchAll(/=>\s*(['"])(.*?)\1/g)].map((m) => m[2]);
    assert.ok(filters.length >= 3, 'the reported, all and default views are read');
    for (const f of filters) assert.doesNotMatch(f, /\bd\./, `the filter "${f}" names a column of the outer query only`);
  });
});
