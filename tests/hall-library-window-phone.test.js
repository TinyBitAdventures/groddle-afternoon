/**
 * The Bookcase's window and a Library bay's window on a phone (lane library408, 2026-12-11): at 384 px wide
 * each Book's title kept its row only as wide as the Read and Take out buttons left it, one word a line
 * ("A / History / of / Groddle"). The title has the row's width now and the buttons go under it
 * (js/book-view.js .book-row .book-text flex-basis). Both windows share the layout; both skins.
 *
 * Run: node --test tests/hall-library-window-phone.test.js (Chrome; GRODDLE_TEST_PURE=1 skips it)
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('the window\'s rows (pure)', () => {
  it('a title takes the row\'s width before the buttons do; the buttons wrap under it', () => {
    const src = readFileSync(join(root, 'public/js/book-view.js'), 'utf8');
    assert.match(src, /\.note-view \.book-row \.book-text \{ flex: 1 1 14rem; min-width: 0;/);
    assert.match(src, /\.note-view \.book-row \.note-actions \{ margin-top: 0; margin-left: auto; flex: none; \}/);
  });
});

let chromium = null;
if (process.env.GRODDLE_TEST_PURE !== '1') {
  try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }
}

describe('in Chrome on a phone: the Bookcase and a bay keep each title on a line or two', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'hall-library-window-phone test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  /** Each shown Book row: its title column's width against the row's, and the title's lines. */
  const rows = (tab) => tab.evaluate(() => [...document.querySelectorAll('.book-row')].filter((r) => r.getClientRects().length).map((r) => {
    const t = r.querySelector('strong');
    const line = parseFloat(getComputedStyle(t).lineHeight) || 20;
    return { title: t.textContent, row: r.getBoundingClientRect().width, w: r.querySelector('.book-text').getBoundingClientRect().width, lines: Math.round(t.getBoundingClientRect().height / line) };
  }));

  for (const skin of ['modern', 'classic']) {
    it(`${skin}: the Bookcase, then a Library bay`, { timeout: 180_000 }, async () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      const ctx = await chrome.browser.newContext({ viewport: { width: 384, height: 748 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await ctx.addInitScript((sk) => {
        localStorage.setItem('groddle-play-device', 'qa-game');
        if (sk === 'classic') localStorage.setItem('groddle_ui', 'classic');
      }, skin);
      const tab = await ctx.newPage();
      const errors = [];
      tab.on('pageerror', (e) => errors.push(e.message));
      const check = async (where) => {
        await tab.waitForFunction(() => document.querySelectorAll('.book-row').length > 0, null, { timeout: 30_000 });
        await tab.waitForTimeout(400);
        const got = await rows(tab);
        assert.ok(got.length > 0, where);
        for (const r of got) {
          assert.ok(r.w >= r.row * 0.6, `${where}: "${r.title}" is ${Math.round(r.w)} of a ${Math.round(r.row)} px row`);
          assert.ok(r.lines <= 2, `${where}: "${r.title}" takes ${r.lines} lines`);
        }
      };
      // The Bookcase on the hall street (no Library yet): its window opens by itself (hallbooksautoplay).
      await tab.goto(`${base}/play/?autostart=1&fresh=1&questoffer=off&halldemo=built&hallstart=library&hallbooksautoplay=bookcase${skin === 'classic' ? '&ui=classic' : ''}`);
      await check('the Bookcase');
      // A Library bay.
      await tab.goto(`${base}/play/?autostart=1&fresh=1&questoffer=off&halldemo=built&halllib=built&hallstart=library${skin === 'classic' ? '&ui=classic' : ''}`);
      await tab.waitForFunction(() => [...document.querySelectorAll('canvas')].some((c) => /\d/.test(c.dataset?.hallLibraryBays || '')), null, { timeout: 60_000 });
      await tab.evaluate(() => window.groddleHallLibrary.openBay(1));
      await check('bay 1');
      assert.deepEqual(errors, []);
      await ctx.close();
    });
  }
});
