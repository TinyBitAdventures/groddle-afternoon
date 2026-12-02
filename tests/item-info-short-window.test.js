/**
 * Review (v0.90.0): the new item's Get Info card cut its OK button off at the bottom in a short window.
 * The card scrolled as a whole, so OK sat under its bottom edge (an iPhone on its side: 734 x 343, OK at
 * y 412 of a card ending at 259). Now the title and OK stay put and the words scroll between them
 * (style.css .item-info-card > .item-info-cols), as GetInfoDialog kept OK on its foot.
 *
 * Browser part in Chrome: 737 x 482 (the review's window) with the Cloud 11 Smoothie and the Butterfly Milker
 * (one of the longest cards), and the iPhone 15 Pro both ways; the discovery card from &discoverydemo=1.
 * Holds the browser lock. Run: node --test tests/item-info-short-window.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
let devices = null;
try { await import('../tools/qa/playwright-env.mjs'); ({ chromium, devices } = await import('playwright')); } catch { /* no Playwright */ }

describe('the Get Info card keeps OK in reach in a short window', () => {
  it('the title and OK stay put, the words scroll (style.css)', () => {
    const css = readFileSync(join(root, 'public/style.css'), 'utf8');
    assert.match(css, /\.item-info-card > :is\(\.item-info-head, \.item-info-foot\) \{ flex: none; \}/);
    assert.match(css, /\.item-info-card > \.item-info-cols \{\n  flex: 0 1 auto;\n  min-height: 0;\n  overflow-y: auto;/);
  });

  describe('in a browser', { skip: !chromium && 'no Playwright' }, () => {
    const h = {};
    before(async () => {
      const { openBrowser } = await import('../tools/qa/browser.mjs');
      const { startServer } = await import('../tools/qa/serve.mjs');
      h.server = await startServer({ root: join(root, 'public') });
      h.chrome = await openBrowser({ label: 'item-info-short-window', waitMs: 30 * 60_000 });
    });
    after(async () => {
      await h.chrome?.close();
      await h.server?.stop();
    });

    const cases = () => [
      ['737 x 482, Cloud 11 Smoothie', { viewport: { width: 737, height: 482 } }, 'cloud_11_smoothie'],
      ['737 x 482, Butterfly Milker', { viewport: { width: 737, height: 482 } }, 'butterfly_milker'],
      ['iPhone 15 Pro on its side', { ...devices['iPhone 15 Pro landscape'] }, 'cloud_11_smoothie'],
      ['iPhone 15 Pro upright, Butterfly Milker', { ...devices['iPhone 15 Pro'] }, 'butterfly_milker'],
    ];

    it('OK is on screen and takes the tap without scrolling, and the words scroll to their end', { timeout: 300_000 }, async () => {
      const problems = [];
      for (const [name, opts, item] of cases()) {
        const ctx = await h.chrome.browser.newContext({ deviceScaleFactor: 1, ...opts });
        try {
          // A phone plays the game here, not the phone page (as tests/img-balance-icon-878.test.js).
          await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
          const page = await ctx.newPage();
          page.setDefaultTimeout(15000);
          await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&resetgame=1&hstip=0&doordemo=GLI32G3NUTD100I&doorindex=0&discoverydemo=1&discoveryitem=${item}`);
          await page.waitForFunction(() => { const c = document.querySelector('.item-info:not([hidden]) .item-info-card'); return c && c.getBoundingClientRect().height > 0; }, null, { timeout: 60_000 });
          await page.waitForTimeout(800);
          const got = await page.evaluate(() => {
            const card = document.querySelector('.item-info:not([hidden]) .item-info-card');
            const ok = card.querySelector('[data-item-info-ok]');
            const r = ok.getBoundingClientRect();
            const c = card.getBoundingClientRect();
            const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            const cols = card.querySelector('.item-info-cols');
            cols.scrollTop = cols.scrollHeight;
            const last = [...card.querySelectorAll('.item-info-main *')].pop()?.getBoundingClientRect();
            const box = cols.getBoundingClientRect();
            return {
              cls: card.dataset.infoClass,
              inCard: r.top >= c.top - 0.5 && r.bottom <= c.bottom + 0.5,
              inView: r.top >= 0 && r.bottom <= innerHeight + 0.5,
              hit: Boolean(hit && (hit === ok || ok.contains(hit))),
              cardScrolls: card.scrollHeight > card.clientHeight + 1,
              lastShown: !last || last.bottom <= box.bottom + 1,
            };
          });
          if (got.cls !== item) problems.push(`${name}: the card shows ${got.cls}`);
          if (!got.inCard || !got.inView || !got.hit) problems.push(`${name}: OK out of reach (${JSON.stringify(got)})`);
          if (got.cardScrolls) problems.push(`${name}: the whole card scrolls`);
          if (!got.lastShown) problems.push(`${name}: the words don't scroll to their end`);
        } finally {
          await ctx.close();
        }
      }
      assert.deepEqual(problems, []);
    });
  });
});
