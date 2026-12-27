// #1906: the Upgrade window's footer note keeps to at most two lines, inside the window, on upright phones,
// with both Re-deal and Use a Reshuffle Card. Holds the browser lock: node --test tests/upgrade-foot-1906.test.js
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';

const SPIKE = join(import.meta.dirname, '..');
let hasPlaywright = true;
try { await import('../tools/qa/playwright-env.mjs'); await import('playwright'); } catch { hasPlaywright = false; }
const { openBrowser } = await import(`${SPIKE}/tools/qa/browser.mjs`);
const { startServer } = await import(`${SPIKE}/tools/qa/serve.mjs`);
const { devices } = hasPlaywright ? await import('playwright') : {};
const SIZES = [[430, 873], [384, 748], [360, 740], [874, 402], [1352, 802]];
it('the note stays inside, two lines at most', { timeout: 300_000, skip: !hasPlaywright && 'no Playwright' }, async () => {
  const server = await startServer({ root: `${SPIKE}/public` });
  const b = await openBrowser({ label: 't1906', engine: 'chromium', waitMs: 30 * 60_000 });
  const bad = [];
  try {
    const ctx = await b.browser.newContext({ ...devices['iPhone 15 Pro'], viewport: { width: 430, height: 873 }, screen: { width: 430, height: 873 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch {} });
    const tab = await ctx.newPage();
    await tab.goto(`http://127.0.0.1:${server.port ?? server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&seasonnotice=off&awardautoclose=1`);
    await tab.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden') && !document.body.classList.contains('is-booting'), null, { timeout: 45000 });
    await tab.waitForTimeout(600);
    for (const [width, height] of SIZES) {
      await tab.setViewportSize({ width, height });
      await tab.waitForTimeout(500);
      await tab.evaluate(() => { const p = document.getElementById('imagination-panel'); if (!p || p.hidden) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'u', bubbles: true })); });
      await tab.waitForFunction(() => { const p = document.getElementById('imagination-panel'); return p && !p.hidden; }, null, { timeout: 8000 });
      await tab.waitForTimeout(900);
      const m = await tab.evaluate(() => {
        const foot = document.querySelector('#imagination-panel .img-foot');
        const small = foot.querySelector('small');
        if (foot.querySelectorAll('button').length < 2) { // the same markup imagination-feature.js 782-786 adds with Reshuffle Cards in the pack
          const use = document.createElement('button'); use.type = 'button';
          const img = document.createElement('img'); img.src = '/assets/sprites/icons/upgrade_card_reshuffle.webp'; img.style = 'width:14px;height:19px';
          use.append(img, 'Use a Reshuffle Card (2)'); foot.insertBefore(use, small);
        }
        const card = document.querySelector('#imagination-panel .img-card-shell').getBoundingClientRect();
        const s = small.getBoundingClientRect(); const f = foot.parentElement.getBoundingClientRect();
        const lh = parseFloat(getComputedStyle(small).lineHeight) || parseFloat(getComputedStyle(small).fontSize) * 1.4;
        const r = document.createRange(); r.selectNodeContents(small); const t = r.getBoundingClientRect();
        const btn = [...foot.querySelectorAll('button')].map((x) => x.getBoundingClientRect());
        return { note: Math.round(s.width) + 'x' + Math.round(s.height), lines: Math.round(s.height / lh), past: Math.round(Math.max(t.right, ...btn.map((x) => x.right)) - card.right), foot: Math.round(f.height), shell: [Math.round(card.top), Math.round(card.bottom), innerHeight], phone: document.documentElement.className };
      });
      if (process.env.SHOT) await tab.screenshot({ path: `${process.env.SHOT}/foot-${width}.png` });
      if (m.lines > 2 || m.past > -8) bad.push(`${width}x${height}: note ${m.note} (${m.lines} lines), ${m.past} px past the edge`);
    }
  } finally { await b.close(); await (server.stop?.() ?? server.close()); }
  assert.deepEqual(bad, []);
});
