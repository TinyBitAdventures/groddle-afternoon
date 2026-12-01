/**
 * #880 (an iPhone, Safari, upright 402 x 874, page under the status bar): previewing a report's picture,
 * the lightbox's Close (and its zoom and "open" buttons) stood a fixed 16 px from the top
 * (js/features/bug-report-feature.js .picture-lightbox-bar), under the status bar where the phone takes
 * the tap; the picture, its counter and the Circle the spot bar ignored the insets too, and the bottom bar
 * sat on the home bar. The phone page's copy (play/phone/phone.css) already kept inside the safe area.
 * WebKit as an iPhone 15 Pro upright, insets set as the game's own --safe-* (Playwright cannot emulate
 * env(safe-area-inset-*)): 62 px inset + 14 px Safari clearance on top, 34 px home bar.
 * Run: node --test tests/report-lightbox-safe-880.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openNewReport, pictures } from './report-window-harness.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SAFE = { t: 76, b: 34 };
const UPRIGHT = { width: 402, height: 874 };

describe('#880: the game\'s lightbox reads the safe-area insets (static)', () => {
  it('the bar, the arrows, the counter and the Circle the spot bar are placed from --safe-*', () => {
    const src = readFileSync(join(root, 'public/js/features/bug-report-feature.js'), 'utf8');
    assert.match(src, /\.picture-lightbox-bar \{ position: absolute; top: var\(--lb-t\); right: var\(--lb-r\);/);
    assert.match(src, /--lb-t: max\(var\(--space-4\), calc\(var\(--safe-t\) \+ var\(--space-2\)\)\);/);
    assert.match(src, /--lb-b: max\(var\(--space-4\), calc\(var\(--safe-b\) \+ var\(--space-2\)\)\);/);
    assert.match(src, /\.picture-lightbox-count \{ position: absolute; left: 50%; bottom: var\(--lb-b\);/);
    assert.match(src, /\.picture-marks \{ position: absolute; left: 50%; bottom: var\(--lb-b\);/);
    assert.match(src, /\.picture-marks \{ left: max\(var\(--space-2\), var\(--safe-l\)\); right: max\(var\(--space-2\), var\(--safe-r\)\); bottom: max\(var\(--space-2\), var\(--safe-b\)\);/);
  });
});

let playwright = null;
// R52: the WebKit build on a non-Ubuntu Linux needs its environment before Playwright loads.
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }
const LOCK_WAIT_MS = 30 * 60_000;
let server = null;
let webkit = null;

describe('#880 on Safari\'s engine (WebKit, iPhone 15 Pro, upright 402 x 874)', { skip: !playwright && 'no playwright' }, () => {
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    try {
      webkit = await openBrowser({ label: 'report-lightbox-safe-880 test (WebKit)', engine: 'webkit', waitMs: LOCK_WAIT_MS });
    } catch (e) { console.error(`no WebKit: ${e.message}`); webkit = null; }
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await webkit?.close();
    await server?.stop();
  });

  it('top inset 76, home bar 34: the buttons start below the status bar, the picture clears them, the bottom bar clears the home bar', { timeout: 60_000 }, async (t) => {
    if (!webkit) {
      t.skip('no WebKit (tools/qa/setup-webkit.sh)');
      return;
    }
    const base = `http://127.0.0.1:${server.address().port}`;
    const { ctx, tab, errors } = await openNewReport(webkit.browser, base, UPRIGHT, SAFE, playwright.devices);
    await tab.locator('[data-reports-file]').setInputFiles(await pictures(tab, 2, 589, 1280));
    await tab.waitForFunction(() => document.querySelectorAll('#bug-report-panel [data-reports-tray="new"] [data-reports-held-picture]').length === 2, null, { timeout: 10_000 });
    await tab.locator('#bug-report-panel [data-reports-tray="new"] [data-reports-held-picture]').first().tap();
    await tab.waitForSelector('[data-picture-lightbox-close]', { timeout: 5000 });
    await tab.waitForTimeout(400);
    const got = await tab.evaluate(() => {
      const r = (s) => { const n = document.querySelector(s); if (!n || n.hidden || !n.getClientRects().length) return null; const b = n.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
      return {
        markable: document.querySelector('[data-picture-lightbox]')?.hasAttribute('data-markable'),
        close: r('[data-picture-lightbox-close]'),
        img: r('[data-picture-lightbox-img]'),
        count: r('.picture-lightbox-count'),
        marks: r('.picture-marks'),
        h: innerHeight,
      };
    });
    await ctx.close();
    const all = JSON.stringify(got);
    assert.deepEqual(errors, []);
    assert.ok(got.close, `the close button shows: ${all}`);
    assert.ok(got.close.top >= SAFE.t, `Close's top is ${got.close.top} px, under the ${SAFE.t} px top inset: ${all}`);
    assert.ok(got.img.top >= got.close.bottom || got.img.right <= got.close.left, `the picture stands under the close button: ${all}`);
    for (const [name, box] of [['the counter', got.count], ['the Circle the spot bar', got.marks]]) {
      if (!box) continue;
      assert.ok(box.top >= SAFE.t, `${name} is under the status bar: ${all}`);
      assert.ok(box.bottom <= got.h - SAFE.b, `${name} sits on the home bar: ${all}`);
    }
    assert.ok(got.img.bottom <= got.h - SAFE.b, `the picture runs under the home bar: ${all}`);
  });
});
