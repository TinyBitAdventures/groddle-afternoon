/**
 * #866, last point (an iPhone, Safari, sideways 874 x 402): "the screenshots that have been added don't show up
 * in the bug reports on landscape. They do in portrait. I have 3 added."
 * Sideways under 500 px tall the new-report view is a grid (style.css #343): the tray of added pictures had the
 * right column's last free row (minmax(0, 1fr)) under the Attach rows, Add pictures with its hint, the
 * extensions field (drawn 3.6rem tall, as the big box) and Send, which already took more than the card's
 * height, so the tray got 0 px and its thumbnails were clipped away. Upright the view is a column.
 * WebKit as an iPhone 15 Pro, the real report window on a bare page (tests/report-window-harness.js): three
 * added pictures each show in full, upright (the control) and at both sideways sizes.
 * Run: node --test tests/report-tray-sideways-866.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openNewReport, pictures } from './report-window-harness.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORDS = 'In landscape on mobile, the main menu has both a vertical and horizontal scroll because some of the buttons go too far.';

let playwright = null;
// R52: the WebKit build on a non-Ubuntu Linux needs its environment before Playwright loads.
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }
const LOCK_WAIT_MS = 30 * 60_000;
let server = null;
let webkit = null;

/** The tray's box and how much of each thumbnail shows inside it, the card and the window. */
const trayLook = (tab) => tab.evaluate(() => {
  const tray = document.querySelector('#bug-report-panel [data-reports-tray="new"]');
  const t = tray.getBoundingClientRect();
  const card = document.querySelector('#bug-report-panel .reports-card').getBoundingClientRect();
  const send = document.querySelector('#bug-report-panel [data-bug-report-send]').getBoundingClientRect();
  const ext = document.querySelector('#bug-report-panel [data-reports-extensions]').getBoundingClientRect();
  const thumbs = [...tray.querySelectorAll('[data-reports-held-picture] img')].map((img) => {
    const r = img.getBoundingClientRect();
    const top = Math.max(r.top, t.top, card.top, 0);
    const bottom = Math.min(r.bottom, t.bottom, card.bottom, innerHeight);
    const left = Math.max(r.left, t.left, card.left, 0);
    const right = Math.min(r.right, t.right, card.right, innerWidth);
    return { h: Math.round(r.height), w: Math.round(r.width), shownH: Math.max(0, Math.round(bottom - top)), shownW: Math.max(0, Math.round(right - left)) };
  });
  return {
    tray: { top: Math.round(t.top), height: Math.round(t.height), hidden: tray.hidden },
    card: { bottom: Math.round(card.bottom) },
    send: { top: Math.round(send.top), bottom: Math.round(send.bottom) },
    ext: { top: Math.round(ext.top), bottom: Math.round(ext.bottom) },
    thumbs,
  };
});

describe('#866: added pictures show in the new report (WebKit, iPhone 15 Pro)', { skip: !playwright && 'no playwright' }, () => {
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    try {
      webkit = await openBrowser({ label: 'report-tray-sideways-866 test (WebKit)', engine: 'webkit', waitMs: LOCK_WAIT_MS });
    } catch (e) { console.error(`no WebKit: ${e.message}`); webkit = null; }
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await webkit?.close();
    await server?.stop();
  });

  for (const [name, vp, safe] of [
    ['upright 402 x 874 (control)', { width: 402, height: 874 }, { t: 76, b: 34 }],
    ['sideways 874 x 402', { width: 874, height: 402 }, { l: 62, r: 62, b: 21 }],
    ['sideways 812 x 402', { width: 812, height: 402 }, { l: 47, r: 47, b: 21 }],
  ]) {
    it(`${name}: every thumbnail shows in full, Send and the extensions field still show`, { timeout: 30_000 }, async (t) => {
      if (!webkit) {
        t.skip('no WebKit (tools/qa/setup-webkit.sh)');
        return;
      }
      const base = `http://127.0.0.1:${server.address().port}`;
      const { ctx, tab, errors } = await openNewReport(webkit.browser, base, vp, safe, playwright.devices);
      await tab.locator('#bug-report-panel .reports-new-view .reports-text').first().fill(WORDS);
      await tab.locator('[data-reports-file]').setInputFiles(await pictures(tab, 3, 1280, 589));
      await tab.waitForFunction(() => document.querySelectorAll('#bug-report-panel [data-reports-tray="new"] [data-reports-held-picture] img').length === 3, null, { timeout: 10_000 });
      await tab.waitForTimeout(400);
      const got = await trayLook(tab);
      if (process.env.SHOTS_866) await tab.screenshot({ path: join(process.env.SHOTS_866, `tray-${vp.width}x${vp.height}.png`) });
      await ctx.close();
      const all = JSON.stringify(got);
      assert.deepEqual(errors, []);
      assert.equal(got.tray.hidden, false);
      for (const [i, th] of got.thumbs.entries()) {
        assert.ok(th.h > 20 && th.shownH >= th.h - 1 && th.shownW >= th.w - 1, `picture ${i + 1}: ${th.shownW} x ${th.shownH} of ${th.w} x ${th.h} px show: ${all}`);
      }
      if (vp.width > vp.height) {
        // Sideways the view is one screen with no scroll: Send and the extensions field keep their places.
        assert.ok(got.send.bottom <= got.card.bottom + 1, `Send runs out of the card: ${all}`);
        assert.ok(got.ext.bottom - got.ext.top > 20 && got.ext.bottom <= got.card.bottom + 1, `the extensions field is squeezed out: ${all}`);
      }
    });
  }
});
