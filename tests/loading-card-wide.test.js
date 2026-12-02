/**
 * The street loading card on a wide screen (Austin 2026-11-29, a wide Mac Chrome window: "On wider
 * screen, can we increase the max loading size to fill it up a bit more?"). The card stopped at
 * 980 px, so on a 1920 px window it filled about half the width with its 160 px picture strip.
 *
 * Now the whole Modern card grows in proportion above a 1280 x 720 view (one scale, --st-k in
 * style.css: the view's width / 1280 or height / 720, whichever is less, 1 to 1.5), so it keeps
 * the share of the screen it has at 1280 and reaches about 1470 px on a 1920 x 1080 window.
 * At 1280 and below, and on a phone, it is what it was. Classic keeps the 2012 card's size.
 * The house and Tower card (LoadingLocationPOLView) grows by the same scale (wideCardScale).
 * Run: node --test tests/loading-card-wide.test.js
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'public/style.css'), 'utf8');

describe('the loading card scale (pure)', () => {
  it('wideCardScale: 1 up to 1280 x 720, then the lesser of width / 1280 and height / 720, at most 1.5', async () => {
    const { wideCardScale } = await import('../public/js/screen-fx.js?v=3ac410c5');
    assert.equal(typeof wideCardScale, 'function', 'screen-fx.js exports wideCardScale (fails before 2026-11-29)');
    assert.equal(wideCardScale(1280, 800), 1);
    assert.equal(wideCardScale(390, 844), 1);
    assert.equal(wideCardScale(1920, 1080), 1.5);
    assert.equal(wideCardScale(2560, 1440), 1.5);
    assert.equal(wideCardScale(1600, 1080), 1.25);
    assert.equal(wideCardScale(1920, 900), 1.25, 'a short window: the height holds it back');
    assert.equal(wideCardScale(0, 0), 1);
  });

  it('the house card: fits a narrow screen as before, grows with the street card on a wide one', async () => {
    const { polCardLayout, polCardScale } = await import('../public/js/screen-fx.js?v=3ac410c5');
    const house = polCardLayout('interior');
    assert.equal(polCardScale(house, 1280, 800), 1);
    assert.equal(polCardScale(house, 390, 844), (390 - 32) / 616);
    assert.equal(polCardScale(house, 1920, 1080), 1.5);
    assert.equal(polCardScale(house, 1920), 1.5, 'no height given: width alone');
  });

  it('style.css: one scale for the card, Modern only, the same numbers as wideCardScale', () => {
    assert.match(css, /\.screen-transition \{[^}]*--st-k: 1;/, 'Classic and older browsers: scale 1');
    assert.match(css, /:root:not\(\[data-ui="classic"\]\) \.screen-transition \{\s*--st-k: clamp\(1, min\(tan\(atan2\(100cqw, 1280px\)\), tan\(atan2\(100cqh, 720px\)\)\), 1\.5\);/);
    assert.match(css, /\.screen-transition-inner\.st-card \{[^}]*max-width: calc\(980px \* var\(--st-k\)\);/);
    assert.match(css, /\.st-snap-wrap \{[^}]*height: calc\(160px \* var\(--st-k\)\);/);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('the loading card in Chrome at 1920, 2560, 1280 and a phone', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'loading-card-wide test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  // Malaren Urge in Bortola, the card in the report, on a second visit.
  const route = (extra = '') => `/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&loadcarddemo=GHVT7SA9QT221J2&loadcardvisits=1&loadcardago=90&loadcardhold=60000${extra}`;
  const measure = (tab) => tab.evaluate(() => {
    const box = (sel) => document.querySelector(sel)?.getBoundingClientRect();
    const px = (sel, prop) => parseFloat(getComputedStyle(document.querySelector(sel))[prop]);
    return {
      card: Math.round(box('#screen-transition .st-card').width),
      snap: Math.round(box('#screen-transition .st-snap-wrap').height),
      title: px('#screen-transition .st-enter', 'fontSize'),
      list: px('#screen-transition .st-home', 'fontSize'),
      bar: Math.round(box('#screen-transition .st-progress').height),
    };
  });
  const openCard = async (ctx, extra) => {
    const tab = await ctx.newPage();
    tab.setDefaultTimeout(5000);
    await tab.goto(`http://127.0.0.1:${server.address().port}${route(extra)}`);
    await tab.waitForFunction(() => {
      const el = document.getElementById('screen-transition');
      return el?.classList.contains('is-visible') && el.dataset.stHomeTo && !el.querySelector('.st-snap-wrap')?.hidden;
    }, null, { timeout: 60_000 });
    return tab;
  };

  it('Modern: over 1300 px wide with a taller picture at 1920 x 1080 and 2560 x 1440; unchanged at 1280 x 800 and 390 x 844', { timeout: 180_000 }, async () => {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const tab = await openCard(ctx);
    const at = {};
    for (const [w, h] of [[1920, 1080], [2560, 1440], [1280, 800], [390, 844]]) {
      await tab.setViewportSize({ width: w, height: h });
      await tab.waitForTimeout(150);
      at[`${w}x${h}`] = await measure(tab);
    }
    await ctx.close();
    const msg = JSON.stringify(at);
    for (const big of ['1920x1080', '2560x1440']) {
      assert.ok(at[big].card > 1300, `${big}: card over 1300 px (${msg})`);
      assert.ok(at[big].card <= 1500, `${big}: card at most 1500 px (${msg})`);
      assert.ok(at[big].snap >= 230, `${big}: picture strip grows with the card (${msg})`);
      assert.ok(at[big].title > at['1280x800'].title, `${big}: title grows (${msg})`);
      assert.ok(at[big].list > at['1280x800'].list, `${big}: Home to: list grows (${msg})`);
      assert.ok(at[big].bar > at['1280x800'].bar, `${big}: progress bar grows (${msg})`);
    }
    assert.deepEqual([at['1280x800'].card, at['1280x800'].snap, at['1280x800'].title, at['1280x800'].list, at['1280x800'].bar], [980, 160, 44, 12, 18], `1280: today's card (${msg})`);
    assert.deepEqual([at['390x844'].card, at['390x844'].snap, at['390x844'].list, at['390x844'].bar], [358, 110, 12, 18], `phone: today's card (${msg})`);
  });

  it('Classic: the 2012 card keeps its size on a wide screen', { timeout: 120_000 }, async () => {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const tab = await openCard(ctx, '&ui=classic');
    const got = await measure(tab);
    await ctx.close();
    assert.equal(got.card, 980, JSON.stringify(got));
    assert.equal(got.snap, 160, JSON.stringify(got));
  });
});
