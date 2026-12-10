/**
 * Encyclopedia review (2026-12-10), the fixes a browser has to see: the pages laid out in Chrome at
 * 1440 and 390 px.
 *
 * - X8: /encyclopedia/sounds/ filtered to nothing said "0 of 667 sounds" while the By status lists
 *   below still showed every sound. One list now, and the count is what it shows.
 *
 * Run: node --test tests/encyclopedia-review-browser.test.js (holds the browser lock under 55 s).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs?v=00000000'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('encyclopedia review: what the browser shows', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs?v=00000000');
    const { startServer } = await import('../tools/qa/serve.mjs?v=00000000');
    h.server = await startServer({ root: process.env.ENCY_PUBLIC || join(root, 'public') });
    h.chrome = await openBrowser({ label: 'encyclopedia-review-browser', waitMs: 30 * 60_000 });
    h.kill = setTimeout(() => h.chrome.close(), 54_000);
    h.page = async (path, { width = 1440, height = 900, theme = 'light' } = {}) => {
      const ctx = await h.chrome.browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme, isMobile: width < 600, hasTouch: width < 600 });
      const page = await ctx.newPage();
      page.setDefaultTimeout(20000);
      await page.goto(`http://127.0.0.1:${h.server.address().port}${path}`, { waitUntil: 'load' });
      return { page, close: () => ctx.close() };
    };
  });
  after(async () => {
    clearTimeout(h.kill);
    await h.chrome?.close();
    await h.server?.stop();
  });

  /** The count line, and every sound page linked where it can be seen. */
  const soundLinks = () => ({
    count: document.getElementById('count').textContent,
    links: [...document.querySelectorAll('main a[href]')].filter((a) => a.offsetParent !== null && /\/encyclopedia\/sounds\/(?!still-missing\/)[^/]+\/$/.test(new URL(a.href).pathname)).map((a) => new URL(a.href).pathname),
  });

  it('X8: the sounds filter hides every list it counts, and counts what it shows', async () => {
    const { page, close } = await h.page('/encyclopedia/sounds/?q=zzzq');
    try {
      await page.waitForFunction(() => /of/.test(document.getElementById('count').textContent));
      const seen = await page.evaluate(soundLinks);
      assert.match(seen.count, /^0 of 667 sounds$/);
      assert.equal(seen.links.length, 0, 'a sound still shows below "0 of 667"');
      await page.fill('#q', '');
      await page.dispatchEvent('#q', 'input');
      const all = await page.evaluate(soundLinks);
      assert.match(all.count, /^667 sounds$/);
      assert.equal(all.links.length, 667, 'each sound shows once');
      assert.equal(new Set(all.links).size, 667);
    } finally { await close(); }
  });
});
