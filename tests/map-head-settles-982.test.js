/**
 * #982 (desktop 1440 x 707, at home, home street in Ix / West Spice): picking Groddle Meadow (or Groddle
 * Forest / Heights) in the Map's region box set the window growing and shrinking over and over, the title
 * flipping between one and two lines and the view buttons between words and icons. fitMapCanvas measured
 * the head before choosing icons or words for its buttons, and its ResizeObserver refitted on every change
 * the fit itself made.
 * Samples the card every frame for 3 s after the region settles; fails when it keeps changing.
 * Browser part at the player's window, Chrome (GRODDLE_BROWSER_ENGINE=webkit runs Safari's engine). Holds the browser lock.
 * Run: node --test tests/map-head-settles-982.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let pw = null;
try { await import('../tools/qa/playwright-env.mjs'); pw = await import('playwright'); } catch { /* no Playwright */ }

describe('#982 the Map settles on a two-word region at 1440 x 707', { skip: !pw && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { startServer } = await import(join(root, 'tools/qa/serve.mjs'));
    h.server = await startServer({ root: join(root, 'public') });
    h.openBrowser = (await import(join(root, 'tools/qa/browser.mjs'))).openBrowser;
  });
  after(async () => { await h.server?.stop(); });

  it('the card holds one size after picking Groddle Meadow, Forest and Heights', { timeout: 240_000 }, async () => {
    const engine = process.env.GRODDLE_BROWSER_ENGINE || 'chromium';
    const b = await h.openBrowser({ label: `982 ${engine}`, waitMs: 30 * 60_000, engine });
    const out = {};
    try {
      const ctx = await b.browser.newContext({ viewport: { width: 1440, height: 707 }, deviceScaleFactor: engine === 'webkit' ? 2 : 1 });
      const page = await ctx.newPage();
      page.setDefaultTimeout(20000);
      await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&streetdemo=LM413RQ6LRG9N&homedemo=home&homeapt=1`);
      await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
      await page.waitForTimeout(1200);
      await page.evaluate(() => { for (const bt of document.querySelectorAll('button')) if (/^(Got it|OK, Good!)$/.test(bt.textContent.trim()) && bt.offsetParent) bt.click(); });
      await page.evaluate(() => document.getElementById('map-btn')?.click());
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.mapFit, null, { timeout: 15_000 });
      await page.waitForTimeout(800);
      for (const hub of ['58', '56', '64']) {
        await page.evaluate((id) => { const s = document.getElementById('map-hub-select'); s.value = id; s.dispatchEvent(new Event('change')); }, hub);
        await page.waitForTimeout(1000);
        out[hub] = await page.evaluate(() => new Promise((done) => {
          const card = document.querySelector('#map-panel .map-card');
          const h2 = card.querySelector('.map-head h2');
          const seen = [];
          const t0 = performance.now();
          const tick = () => {
            const range = document.createRange(); range.selectNodeContents(h2);
            seen.push(`${card.offsetWidth}x${card.offsetHeight} lines${range.getClientRects().length} tight${card.dataset.mapHeadTight}`);
            if (performance.now() - t0 < 3000) requestAnimationFrame(tick);
            else done({ title: h2.textContent.trim(), frames: seen.length, changes: seen.filter((s, i) => i && s !== seen[i - 1]).length, states: [...new Set(seen)] });
          };
          requestAnimationFrame(tick);
        }));
      }
      await ctx.close();
    } finally { await b.close(); }
    const bad = Object.entries(out).filter(([, r]) => r.changes > 0).map(([hub, r]) => `hub ${hub} ${r.title}: ${r.changes} changes in ${r.frames} frames, states ${r.states.join(' | ')}`);
    assert.deepEqual(bad, [], JSON.stringify(out));
  });
});
