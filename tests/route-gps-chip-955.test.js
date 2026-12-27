/**
 * #955 (Austin 2026-12-03): on an upright phone the route card ("To: ... / Next: ...") covered the street.
 * There it is now a small arrow chip until tapped; a tap opens the whole card (until the next street or
 * route); a computer's card is unchanged. js/features/map-routes-feature.js (gpsOpen, gpsIsChip, the
 * ensureStyle chip rules under @media (orientation:portrait) :root.phone-layout).
 * Browser part: WebKit upright phone 430 x 873 and Chrome 1280 x 800; each holds the lock under 60 s.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const src = readFileSync(join(root, 'public/js/features/map-routes-feature.js'), 'utf8');

describe('#955 the route card is a chip on an upright phone', () => {
  it('the chip rules apply only on an upright phone layout', () => {
    assert.match(src, /@media \(orientation:portrait\)\{:root\.phone-layout \.route-gps\.is-chip\{grid-template-columns:30px;/);
    assert.match(src, /:root\.phone-layout \.route-gps\.is-chip :is\(\.route-gps-text,\.route-gps-x,\.route-gps-errand,\.route-gps-errand-form,\.route-gps-nearer\)\{display:none\}/);
  });
  it('the chip\'s tap opens the card; the card\'s arrow walks as before', () => {
    assert.match(src, /if \(gpsIsChip\(\)\) openGpsCard\(engine\);\n\s+else arrowClick\(engine\);/);
    assert.match(src, /onStreetEnter\(street, engine\) \{[\s\S]{0,200}gpsOpen = false;/);
  });
});

let webkit = null;
let devices = null;
try {
  await import('../tools/qa/playwright-env.mjs');
  ({ webkit, devices } = await import('playwright'));
} catch { /* no Playwright */ }

const PLAY = '/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&awardautoclose=1&hstip=0&seasonnotice=off&routedemo=GLI1BQA9PUH16A0';
const read = (page) => page.evaluate(() => {
  const el = document.getElementById('route-gps');
  const r = el?.getBoundingClientRect();
  const text = el?.querySelector('.route-gps-text');
  return {
    shown: Boolean(el && !el.hidden),
    w: Math.round(r?.width || 0),
    words: text ? getComputedStyle(text).display !== 'none' : false,
    chip: document.querySelector('canvas[aria-label="Groddle game world"]')?.dataset.routeGpsChip || '',
  };
});

async function run(engine, ctxOpts, fn) {
  const { openBrowser } = await import('../tools/qa/browser.mjs');
  const { startServer } = await import('../tools/qa/serve.mjs');
  const server = await startServer({ root: join(root, 'public') });
  const chrome = await openBrowser({ engine, label: `route chip 955 ${engine}`, waitMs: 30 * 60_000 });
  try {
    const ctx = await chrome.browser.newContext(ctxOpts);
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`http://127.0.0.1:${server.address().port}${PLAY}`);
    await page.waitForTimeout(engine === 'webkit' ? 9000 : 3000); // WebKit: no evaluate in the first seconds (R52)
    await page.waitForFunction(() => { const el = document.getElementById('route-gps'); return el && !el.hidden; }, null, { timeout: 25000 });
    await page.waitForTimeout(400);
    await fn(page);
    await ctx.close();
  } finally {
    await chrome.close();
    await server.stop?.();
  }
}

describe('#955 in the browser', { skip: !webkit && 'no playwright' }, () => {
  it('upright phone (WebKit 430x873): a chip until tapped, then the card', { timeout: 30 * 60_000 }, async () => {
    await run('webkit', { ...devices['iPhone 15 Pro'], viewport: { width: 430, height: 873 } }, async (page) => {
      const before = await read(page);
      assert.ok(before.shown, JSON.stringify(before));
      assert.equal(before.words, false, `the card's words show before a tap: ${JSON.stringify(before)}`);
      assert.ok(before.w <= 48, `the chip is ${before.w} px wide`);
      assert.equal(before.chip, '1');
      await page.tap('#route-gps .route-gps-arrow');
      await page.waitForTimeout(400);
      const after = await read(page);
      assert.equal(after.words, true, JSON.stringify(after));
      assert.ok(after.w > 120, `the card is ${after.w} px wide`);
      assert.equal(after.chip, '0');
    });
  });
  it('a computer (Chrome 1280x800): the whole card, as before', { timeout: 30 * 60_000 }, async () => {
    await run('chromium', { viewport: { width: 1280, height: 800 } }, async (page) => {
      const card = await read(page);
      assert.ok(card.shown && card.words && card.w > 120, JSON.stringify(card));
      assert.equal(card.chip, '0');
    });
  });
});
