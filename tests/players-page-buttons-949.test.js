/**
 * I949 (report #2061): the Players page's buttons sit together (First, Previous, 2 of 8, Next, Last)
 * above the list and again below it, and a page ends on a full row. The site's src/PageButtons.php,
 * PlayerPages::PER_PAGE, style.css .players-grid and players/players.js; the pages are drawn on a
 * throwaway database (tests/fixtures/profiles/page-buttons.php, 170 made-up players).
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_DIR, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { dbSkip, engineDir, runFixture } from './php-db.js';

const site = (rel) => readFileSync(join(SITE_DIR, rel), 'utf8');

describe('full rows (site repo)', { skip: skipWithoutSite }, () => {
  it('a page divides evenly by every number across the grid has', () => {
    const per = Number(site('src/PlayerPages.php').match(/public const PER_PAGE = (\d+);/)[1]);
    const across = [...site('style.css').matchAll(/\.players-grid \{[^}]*grid-template-columns: repeat\(([^,]+),/g)].map((m) => m[1]);
    assert.deepEqual(across, ['8', '6', '4', '3', '2'], 'no auto-fill: it gives 7 and 5');
    for (const n of across) assert.equal(per % Number(n), 0, `${per} by ${n}`);
  });

  it('the script swaps the list on these buttons, never on a greyed out one, and keeps the focus', () => {
    const js = site('players/players.js');
    assert.match(js, /\.page-buttons a\[href\]/);
    assert.match(js, /focusButton\(fresh, button\)/);
  });
});

describe('the buttons on the pages', { skip: dbSkip }, () => {
  let r;
  before(() => { r = runFixture('profiles/page-buttons.php', [engineDir, SITE_DIR, join(GAME_DIR, 'public')]); });

  it('ran and dropped its database', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('48 a page, the last page what is left; a page past the end is the last', () => {
    assert.deepEqual(['page 1', 'page 2', 'page 3', 'page 99'].map((k) => r.pages[k].tiles), [48, 48, 48, 26]);
  });

  it('the same five, above and below, on every page', () => {
    for (const k of ['page 1', 'page 2', 'page 3', 'board', 'buddies']) {
      const { navs } = r.pages[k];
      assert.deepEqual(Object.keys(navs), ['top', 'bottom'], k);
      assert.deepEqual(navs.top.buttons, navs.bottom.buttons, k);
      assert.deepEqual(Object.keys(navs.top.buttons), ['first', 'prev', 'next', 'last'], k);
      assert.notEqual(navs.top.label, navs.bottom.label);
      assert.equal(r.pages[k]['top is above'], true, k);
    }
    assert.equal(r.pages['page 2'].navs.top.at, 'Page 2 of 4');
  });

  it('nowhere to go is greyed out, not gone', () => {
    assert.deepEqual(r.pages['page 1'].navs.top.buttons, { first: null, prev: null, next: '/players/?page=2', last: '/players/?page=4' });
    assert.deepEqual(r.pages['page 2'].navs.top.buttons, { first: '/players/', prev: '/players/', next: '/players/?page=3', last: '/players/?page=4' });
    assert.deepEqual(r.pages['page 3'].navs.top.buttons, { first: '/players/', prev: '/players/?page=2', next: '/players/?page=4', last: '/players/?page=4' });
    assert.deepEqual(r.pages['page 99'].navs.top.buttons, { first: '/players/', prev: '/players/?page=3', next: null, last: null });
  });

  it('the sort and the board come along; one page of results has no buttons', () => {
    assert.equal(r.pages.sorted.navs.top.buttons.last, '/players/?sort=level&page=4');
    assert.equal(r.pages.board.navs.top.buttons.last, '/players/?board=xp&page=4');
    assert.equal(r.pages.buddies.navs.top.buttons.last, '/players/applewick/buddies/?page=4');
    assert.deepEqual(r.pages.found.navs, []);
    assert.deepEqual(r.pages.nobody.navs, []);
  });
});
