/**
 * #1526: everyone who contributed to a Feat, under its top five ("Show all"), from feats.go feat_board,
 * with the places that win more marked and how far you are from them.
 * Run: node --test tests/feat-board-1526.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLACE_BANDS, bandFor, boardEdges, boardFromServer, reachLines } from '../public/js/feats-mp.js?v=67ad32a9';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('the whole list (pure)', () => {
  it('reads feat_board in place order and refuses a Feat it does not know', () => {
    const b = boardFromServer({ t: 'feat_board', which: 'last', run: 4, feat: 'animal_love', count: 3, rows: [{ id: 7, name: 'Ada', n: 9 }, { id: 8, name: '', n: 4 }, { id: 9, name: 'Cy\u0007', n: 1 }], partial: true });
    assert.equal(b.which, 'last');
    assert.equal(b.partial, true);
    assert.deepEqual(b.rows.map((r) => [r.place, r.n]), [[1, 9], [2, 4], [3, 1]]);
    assert.equal(b.rows[0].name, 'Ada');
    assert.ok(b.rows[1].name.length > 0, 'a nameless row gets the game\u2019s unnamed name');
    assert.equal(b.rows[2].name, 'Cy', 'control characters dropped');
    assert.equal(boardFromServer({ which: 'run', feat: 'not_a_feat', rows: [] }), null);
    assert.equal(boardFromServer({ which: 'sideways', feat: 'animal_love', rows: [] }).which, 'run');
  });

  it('marks the places that win more: 1 to 13, 14 to 26, 27 to 30', () => {
    assert.deepEqual(PLACE_BANDS.map((b) => [b.from, b.to]), [[1, 13], [14, 26], [27, 30]]);
    assert.equal(bandFor(13).label, 'Large Petrified Rock');
    assert.equal(bandFor(14).label, 'Medium Petrified Rock');
    assert.equal(bandFor(30).label, 'The Cigar');
    assert.equal(bandFor(31), null);
  });

  it('says how many more reach each place above you (ties go to who got there first)', () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({ place: i + 1, id: i + 1, name: `P${i + 1}`, n: 100 - i * 2 }));
    // 13th has 76, 26th 50, 30th 42.
    assert.deepEqual(reachLines(rows, 20, 35), [
      '23 more to reach 30th (The Cigar).',
      '31 more to reach 26th (Medium Petrified Rock).',
      '57 more to reach 13th (Large Petrified Rock).',
    ]);
    assert.deepEqual(reachLines(rows, 60, 21), ['17 more to reach 13th (Large Petrified Rock).']);
    assert.deepEqual(reachLines(rows, 90, 6), []);
    // Not yet contributed, and fewer than 13 have: any contribution does it.
    assert.deepEqual(reachLines(rows.slice(0, 5), 0, 0)[2], 'Any contribution puts you in the top 13 (Large Petrified Rock).');
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('in Chrome: Show all in the Feat panel', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'feat-board-1526 test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('opens on the whole list, your row lit and scrolled to, and stays open through redraws', { timeout: 120_000 }, async () => {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1400, height: 900 } });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&seasonnotice=off&featboarddemo=60&featboardplace=40`);
    await tab.waitForSelector('[data-world-feat-board="run"]', { state: 'attached', timeout: 60_000 });
    await tab.waitForTimeout(2500);
    if (await tab.evaluate(() => document.getElementById('feat-panel')?.hidden)) {
      await tab.mouse.click(700, 400);
      await tab.keyboard.press('h');
    }
    const fold = '[data-world-feat-board="run"]';
    await tab.waitForSelector(fold, { timeout: 10_000 });
    assert.match(await tab.textContent(`${fold} > summary`), /Show all 60 contributors/);
    await tab.click(`${fold} > summary`);
    await tab.waitForSelector('[data-world-feat-board-rows]', { timeout: 5_000 });
    await tab.waitForTimeout(600);
    const got = await tab.evaluate(() => {
      const box = document.querySelector('.feat-board-scroll');
      const me = box.querySelector('li.me');
      return {
        rows: Number(document.querySelector('[data-world-feat-board-rows]').dataset.worldFeatBoardRows),
        bands: [...box.querySelectorAll('li.band')].map((l) => l.textContent),
        me: me?.textContent,
        meValue: me?.value,
        meVisible: me ? me.offsetTop >= box.scrollTop && me.offsetTop <= box.scrollTop + box.clientHeight : false,
        reach: [...document.querySelectorAll('[data-world-feat-reach] li')].map((l) => l.textContent),
        // #1647: the rank is drawn inside the row (an outside marker was clipped by the scroll box in Safari).
        listStyle: getComputedStyle(box.querySelector('ol')).listStyleType,
        rank: getComputedStyle(me, '::before').content,
      };
    });
    assert.equal(got.rows, 60);
    assert.deepEqual(got.bands, ['1st to 13th: Large Petrified Rock', '14th to 26th: Medium Petrified Rock', '27th to 30th: The Cigar', '31st and after']);
    assert.equal(got.meValue, 40);
    assert.match(got.me, /^You: /);
    assert.ok(got.meVisible, 'your row is in view');
    assert.equal(got.reach.length, 3, `${got.reach}`);
    assert.equal(got.listStyle, 'none', 'no outside marker to clip');
    assert.notEqual(got.rank, 'none', 'the rank is the row\'s own ::before');
    await tab.waitForTimeout(2000);
    assert.equal(await tab.evaluate((f) => document.querySelector(f).open, fold), true, 'still open after the panel redraws');
    // Yesterday's Feat has its own.
    await tab.click('[data-world-feat-board="last"] > summary');
    await tab.waitForFunction(() => document.querySelectorAll('[data-world-feat-board-rows]').length === 2, null, { timeout: 5_000 });
    assert.deepEqual(errors, []);
    await ctx.close();
  });
});

describe('#2106: a list that opens part way down shows there is more', () => {
  it('says which edges have more past them', () => {
    assert.equal(boardEdges({ scrollTop: 0, clientHeight: 260, scrollHeight: 260 }), '');
    assert.equal(boardEdges({ scrollTop: 0, clientHeight: 260, scrollHeight: 700 }), 'down');
    assert.equal(boardEdges({ scrollTop: 120, clientHeight: 260, scrollHeight: 700 }), 'up down');
    assert.equal(boardEdges({ scrollTop: 440, clientHeight: 260, scrollHeight: 700 }), 'up');
  });
});
