/**
 * #866 (an iPhone, Safari, sideways 874 x 402 and 812 x 402): "in landscape on mobile, the main menu has both a
 * vertical and horizontal scroll because some of the buttons/text go too far horizontally ... the text for
 * some of the buttons like encyclopedia and imagination overlap other buttons/text or get cut off."
 * Sideways the Menu is the #738 column (the left inset plus 360 px, js/ui/phone-layout.js COLUMN_W), but the
 * Menu redesign (73fe457c5ca) laid the sideways Menu out for the whole screen: You beside Social and trade,
 * the tiles six across. In ~330 px a tile was ~50 px wide and "Encyclopedia" needs 85.
 * WebKit as an iPhone 15 Pro sideways, the insets set by hand as the game's --safe-* (as
 * tests/phone-menu-sideways-738.test.js does): no sideways scroll, every row's and tile's words inside it.
 * Run: node --test tests/phone-menu-sideways-866.test.js   (SHOTS_866=<dir> keeps a screenshot)
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let playwright = null;
// R52: the WebKit build on a non-Ubuntu Linux needs its environment before Playwright loads.
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }
const LOCK_WAIT_MS = 30 * 60_000;
let server = null;
let wk = null;

describe('#866: the Menu fits its sideways column (WebKit, iPhone 15 Pro sideways)', { skip: !playwright && 'no playwright' }, () => {
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    try {
      wk = await openBrowser({ label: 'phone-menu-sideways-866 test (WebKit)', engine: 'webkit', waitMs: LOCK_WAIT_MS });
    } catch (e) { console.error(`no WebKit: ${e.message}`); wk = null; }
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await wk?.close();
    await server?.stop();
  });

  for (const [vp, safe] of [[{ width: 874, height: 402 }, { l: 62, r: 62, b: 21, t: 0 }], [{ width: 812, height: 402 }, { l: 47, r: 47, b: 21, t: 0 }]]) {
    it(`${vp.width} x ${vp.height}: no sideways scroll, every row and tile's words inside it`, { timeout: 90_000 }, async (t) => {
      if (!wk) {
        t.skip('no WebKit (tools/qa/setup-webkit.sh)');
        return;
      }
      const ctx = await wk.browser.newContext({ ...playwright.devices['iPhone 15 Pro'], viewport: vp, screen: vp });
      await ctx.addInitScript((s) => {
        try { localStorage.setItem('groddle-play-device', 'qa-game'); localStorage.setItem('groddle.zoom.phone', '0'); } catch { /* none */ }
        // Playwright cannot emulate env(safe-area-inset-*): the iPhone's insets as the game's own variables.
        document.addEventListener('DOMContentLoaded', () => { for (const [k, v] of Object.entries(s)) document.documentElement.style.setProperty(`--safe-${k}`, `${v}px`); });
      }, safe);
      const tab = await ctx.newPage();
      const errors = [];
      tab.on('pageerror', (e) => errors.push(e.message));
      await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&questoffer=off&hstip=0`);
      await tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden') && document.documentElement.classList.contains('phone-layout'), null, { timeout: 60_000 });
      await tab.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
      await tab.evaluate(() => document.getElementById('more-btn').click());
      await tab.waitForTimeout(1200);
      const got = await tab.evaluate(() => {
        const list = document.querySelector('.top-bar #more-list');
        const lr = list.getBoundingClientRect();
        const wordsWidth = (b) => {
          const range = document.createRange();
          range.selectNodeContents(b);
          return Math.round([...range.getClientRects()].reduce((w, x) => Math.max(w, x.width), 0));
        };
        const rows = [...list.querySelectorAll('[data-menu-group] > :is(button, a[href])')].filter((b) => b.getClientRects().length).map((b) => {
          const r = b.getBoundingClientRect();
          return { group: b.parentElement.dataset.menuGroup, text: b.textContent.trim().replace(/\s+/g, ' '), w: Math.round(r.width), right: Math.round(r.right), words: wordsWidth(b), over: b.scrollWidth > b.clientWidth + 1 };
        });
        return {
          sheet: document.documentElement.dataset.phoneSheet || '',
          list: { left: Math.round(lr.left), right: Math.round(lr.right), clientWidth: list.clientWidth, scrollWidth: list.scrollWidth },
          rows,
        };
      });
      if (process.env.SHOTS_866) await tab.screenshot({ path: join(process.env.SHOTS_866, `menu-${vp.width}x${vp.height}.png`) });
      await ctx.close();
      assert.deepEqual(errors, []);
      assert.equal(got.sheet, 'half', 'the Menu is the sideways column');
      assert.ok(got.list.scrollWidth <= got.list.clientWidth + 1, `the Menu scrolls sideways: ${got.list.scrollWidth} px of content in ${got.list.clientWidth} px`);
      const tiles = got.rows.filter((r) => r.group === 'm-tiles');
      assert.ok(tiles.length >= 4, `the tiles show: ${JSON.stringify(got.rows)}`);
      const cut = got.rows.filter((r) => r.over || r.words > r.w || r.right > got.list.right + 0.5);
      assert.deepEqual(cut.map((r) => `${r.text} ${r.words}/${r.w}`), [], 'rows and tiles whose words run past them or past the column');
    });
  }
});
