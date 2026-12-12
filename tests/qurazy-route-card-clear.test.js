/**
 * The Qurazy banner ("OMG! There's a Qurazy Quoin on this street for you!") and the route card never
 * overlap (routecard, 2026-12-11). The banner keeps clear of the chrome under the top bar (G927,
 * QURAZY_CLEAR_OF: the street-name pill, the route card, the quest step line), but it measured that
 * chrome once, when it started: on an upright phone the route card is a small chip then (#955), off
 * to the side of the banner, and a tap opens it across the banner's columns (on main before this fix,
 * 402 x 812: banner 81-319 x 93-144, card 182-394 x 104-160). Now the banner follows the chrome every
 * frame while it plays (qurazy-feature.js followChrome, qurazyBannerShift), its reserved zone with it.
 * The browser part (Chrome, 402 x 812 touch and 1386 x 832) holds the lock under 60 s.
 * Run: node --test tests/qurazy-route-card-clear.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { QURAZY_OVERLAY, qurazyBannerShift, qurazyBannerTopY } from '../public/js/features/qurazy-feature.js?v=dfe31fa2';

const PUB = join(import.meta.dirname, '..', 'public');

describe('the banner moves with the chrome it clears (qurazyBannerShift)', () => {
  const at = { height: 812, scale: 402 / 960, boxTop: 40 };
  const start = qurazyBannerTopY({ ...at, pillBottom: 90 });

  it('no move while the chrome stands where it did', () => {
    assert.equal(qurazyBannerShift({ ...at, pillBottom: 90, topY0: start }), 0);
  });
  it('down by as much as the chrome grew (the card opened from its chip, its legs opened)', () => {
    assert.ok(Math.abs(qurazyBannerShift({ ...at, pillBottom: 160, topY0: start }) - 70) < 1e-6);
    assert.ok(Math.abs(qurazyBannerShift({ ...at, pillBottom: 420, topY0: start }) - 330) < 1e-6);
  });
  it('back up when it shrinks, never above the source top_y', () => {
    const low = qurazyBannerTopY({ ...at, pillBottom: 160 });
    assert.ok(qurazyBannerShift({ ...at, pillBottom: 90, topY0: low }) < 0);
    const none = qurazyBannerShift({ ...at, pillBottom: null, topY0: start });
    assert.equal(Math.round((start + none / at.height) * 1000) / 1000, QURAZY_OVERLAY.topY);
  });
  it('nothing to measure, no move', () => {
    assert.equal(qurazyBannerShift({ height: 0, topY0: 0.1 }), 0);
    assert.equal(qurazyBannerShift({ ...at, pillBottom: 90 }), 0);
  });
});

let devices = null;
let ok = false;
try {
  await import('../tools/qa/playwright-env.mjs');
  ({ devices } = await import('playwright'));
  ok = true;
} catch { /* no Playwright */ }

// Otterlane in a fresh game rolls a Qurazy (qurazy=force), and a route to Kala Close rides the subway.
const PLAY = '/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&awardautoclose=1&hstip=0&seasonnotice=off&subwaypapers=1&qurazy=force&streetdemo=GCR10K3BPJK1U6F&routedemo=GIFGR4QG5IV1QPI';

/** The banner's drawn pixels (its canvas spans the stage) and the route card, in viewport px. */
const measure = (page) => page.evaluate(() => {
  const cv = document.querySelector('canvas.qurazy-overlay');
  const card = document.getElementById('route-gps');
  let banner = null;
  if (cv) {
    const r = cv.getBoundingClientRect();
    const { width: w, height: h } = cv;
    const px = cv.getContext('2d').getImageData(0, 0, w, h).data;
    let [x0, y0, x1, y1] = [w, h, -1, -1];
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        if (px[(y * w + x) * 4 + 3] > 24) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      }
    }
    if (x1 >= 0) banner = { left: r.left + (x0 * r.width) / w, top: r.top + (y0 * r.height) / h, right: r.left + (x1 * r.width) / w, bottom: r.top + (y1 * r.height) / h };
  }
  const c = card && !card.hidden ? card.getBoundingClientRect() : null;
  return { banner, card: c && { left: c.left, top: c.top, right: c.right, bottom: c.bottom }, legs: card?.querySelector('.route-gps-text')?.getAttribute('aria-expanded') };
});
const overlap = (a, b) => Boolean(a && b) && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

describe('the banner and the route card in the browser', { skip: !ok && 'no playwright' }, () => {
  it('402 x 812 touch (card opened from its chip, then its legs) and 1386 x 832: no overlap', { timeout: 15 * 60_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: PUB });
    const chrome = await openBrowser({ label: 'qurazy route card clear', waitMs: 14 * 60_000 });
    try {
      for (const [name, opts] of [['phone', { ...devices['iPhone 15 Pro'], viewport: { width: 402, height: 812 } }], ['desktop', { viewport: { width: 1386, height: 832 } }]]) {
        const ctx = await chrome.browser.newContext(opts);
        await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
        const page = await ctx.newPage();
        page.setDefaultTimeout(15000);
        await page.goto(`http://127.0.0.1:${server.address().port}${PLAY}`);
        await page.waitForFunction(() => {
          const d = document.querySelector('canvas[aria-label="Groddle game world"]')?.dataset || {};
          return d.qurazyOverlay === 'playing' && d.routeHops && document.querySelector('canvas.qurazy-overlay') && !document.getElementById('route-gps')?.hidden;
        }, null, { timeout: 25000 });
        await page.waitForTimeout(400);
        const chip = await page.evaluate(() => document.querySelector('canvas[aria-label="Groddle game world"]').dataset.routeGpsChip);
        if (chip === '1') {
          await page.tap('#route-gps .route-gps-arrow');
          await page.waitForTimeout(250);
        }
        const folded = await measure(page);
        assert.ok(folded.banner && folded.card, `${name}: ${JSON.stringify(folded)}`);
        assert.equal(folded.legs, 'false');
        assert.equal(overlap(folded.banner, folded.card), false, `${name}, card folded: ${JSON.stringify(folded)}`);
        await page.click('#route-gps .route-gps-text');
        await page.waitForTimeout(250);
        const open = await measure(page);
        assert.equal(open.legs, 'true');
        assert.ok(open.banner, `${name}: the banner still plays`);
        assert.equal(overlap(open.banner, open.card), false, `${name}, legs open: ${JSON.stringify(open)}`);
        await ctx.close();
      }
    } finally {
      await chrome.close();
      await server.stop?.();
    }
  });
});
