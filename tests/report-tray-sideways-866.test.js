/**
 * #866, last point (an iPhone, Safari, sideways 874 x 402): "the screenshots that have been added don't show up
 * in the bug reports on landscape. They do in portrait. I have 3 added."
 * Sideways under 500 px tall the new-report view is a grid (style.css #343): the tray of added pictures had the
 * right column's last free row (minmax(0, 1fr)) under the Attach rows, Add pictures with its hint, the
 * extensions field (drawn 3.6rem tall, as the big box) and Send, which already took more than the card's
 * height, so the tray got 0 px and its thumbnails were clipped away. Upright the view is a column.
 * WebKit as an iPhone 15 Pro, the real report window on a bare page (tests/report-window-harness.js): three
 * added pictures each show in full, upright (the control) and at both sideways sizes.
 * Review (sideways 812 x 402 and 874 x 402): the Add pictures hint's last line ("only you and the administrators
 * see them") drew over the "Browser extensions you use (optional)" label: the right column had no room for
 * Attach, Add pictures with its hint, the field and Send, so the grid squeezed the hint's row. The field now
 * stands under the big box; nothing in the view overlaps.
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
  // The texts and controls of the view that show, to check that none draws over another.
  const parts = [...document.querySelectorAll('#bug-report-panel .reports-new-view :is(.reports-label, .reports-hint, .reports-text, .reports-btn, .reports-check)')]
    .filter((n) => n.getClientRects().length && !n.closest('[hidden]') && getComputedStyle(n).visibility !== 'hidden')
    .map((n) => {
      // What shows of it: clipped by every scrolling or clipping box it sits in.
      const r = n.getBoundingClientRect();
      const box = { what: (n.textContent || n.getAttribute('class')).trim().slice(0, 40), top: r.top, bottom: r.bottom, left: r.left, right: r.right, n };
      for (let p = n.parentElement; p && p.id !== 'bug-report-panel'; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
        const c = p.getBoundingClientRect();
        box.top = Math.max(box.top, c.top); box.bottom = Math.min(box.bottom, c.bottom);
        box.left = Math.max(box.left, c.left); box.right = Math.min(box.right, c.right);
      }
      return box;
    });
  const overlaps = [];
  for (const [i, a] of parts.entries()) {
    for (const b of parts.slice(i + 1)) {
      if (a.n.contains(b.n) || b.n.contains(a.n)) continue;
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (x > 1 && y > 1) overlaps.push(`${a.what} / ${b.what}`);
    }
  }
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
    overlaps,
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
      // One upright screenshot and two sideways ones, as the review's: the upright thumbnail is the tallest (72 px).
      const files = [...await pictures(tab, 1, 589, 1280), ...await pictures(tab, 2, 1280, 589)].map((f, i) => ({ ...f, name: `IMG_${100 + i}.png` }));
      await tab.locator('[data-reports-file]').setInputFiles(files);
      await tab.waitForFunction(() => document.querySelectorAll('#bug-report-panel [data-reports-tray="new"] [data-reports-held-picture] img').length === 3, null, { timeout: 10_000 });
      await tab.waitForTimeout(400);
      const got = await trayLook(tab);
      if (process.env.SHOTS_866) await tab.screenshot({ path: join(process.env.SHOTS_866, `tray-${vp.width}x${vp.height}.png`) });
      await ctx.close();
      const all = JSON.stringify(got);
      assert.deepEqual(errors, []);
      assert.equal(got.tray.hidden, false);
      assert.deepEqual(got.overlaps, [], `parts of the view draw over each other: ${all}`);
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
