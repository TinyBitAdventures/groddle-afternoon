/**
 * Coordinator 2026-12-09 (v0.101.0, on main before it): in a project's window at 1440 wide (the hall build's
 * "Contribute work: grill with a Famous Pugilist Grill"), a row's How many controls took their whole width
 * beside the text, so the text was squeezed into a column of 140 to 200 px, up to ten lines tall. The row's
 * text gets the row's width now: the controls go under it when the two do not fit side by side
 * (features/street-jobs-feature.js .sj-req, a wrapping row).
 *
 * Chromium at 1440 x 900 and 390 x 844: the Food Fight build (job_street_ph2_03) with its window open.
 * Holds the browser lock (GRODDLE_BROWSER_LOCK).
 * Run: node --test tests/project-row-text-width.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const PLAY = '/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&awardautoclose=1&hstip=0&seasonnotice=off&jobdemo=job_street_ph2_03&jobopen=1';

describe('a project row\'s text keeps the row\'s width beside its controls', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.base = `http://127.0.0.1:${h.server.address().port}`;
    h.chrome = await openBrowser({ label: 'project-row-text-width', waitMs: 30 * 60_000 });
    h.kill = setTimeout(() => h.chrome.close(), 54_000);
  });
  after(async () => {
    clearTimeout(h.kill);
    await h.chrome?.close();
    await h.server?.stop?.();
  });

  for (const [w, hgt] of [[1440, 900], [390, 844]]) {
    it(`at ${w} x ${hgt}: no row's text squeezed beside its controls`, { timeout: 25_000 }, async () => {
      const ctx = await h.chrome.browser.newContext({ viewport: { width: w, height: hgt } });
      try {
        const page = await ctx.newPage();
        await page.goto(`${h.base}${PLAY}`);
        await page.waitForSelector('#street-job-panel:not([hidden]) li.sj-req', { timeout: 15_000 });
        await page.waitForTimeout(500);
        const rows = await page.evaluate(() => [...document.querySelectorAll('#street-job-panel li.sj-req')].map((li) => {
          const box = (e) => e.getBoundingClientRect();
          const text = li.querySelector('b').parentElement;
          const acts = li.querySelector('.sj-acts');
          const pad = parseFloat(getComputedStyle(li).paddingLeft) + parseFloat(getComputedStyle(li).paddingRight);
          return { title: li.querySelector('b').textContent, inner: box(li).width - pad, text: box(text).width, acts: acts && acts.childElementCount ? { w: box(acts).width, top: box(acts).top, textBottom: box(text).bottom } : null };
        }));
        const withActs = rows.filter((r) => r.acts);
        assert.ok(withActs.length >= 3, `rows with controls: ${withActs.length}`);
        for (const r of rows) {
          // Beside the controls only if the text keeps most of the row; else the controls are under it.
          const under = r.acts && r.acts.top >= r.acts.textBottom - 1;
          assert.ok(!r.acts || under || r.text >= r.inner * 0.6, `${r.title}: text ${Math.round(r.text)} of ${Math.round(r.inner)} px beside ${Math.round(r.acts?.w)} px of controls`);
          assert.ok(r.text >= r.inner - 60, `${r.title}: the text has the row's width (${Math.round(r.text)} of ${Math.round(r.inner)})`);
        }
      } finally {
        await ctx.close();
      }
    });
  }
});
