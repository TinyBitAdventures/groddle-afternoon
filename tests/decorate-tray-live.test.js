/**
 * Decoration Mode's Furniture tab follows your pack while it is open (Austin 2026-12-27: "When purchasing from the
 * furniture store, items in the decorate list are stale and aren't refreshed until you click off and back on the tab"):
 * a Chair bought at the Furniture Store beside it is there within a second, with the tab never touched, and a second one
 * counts up (js/features/homes-feature.js syncFurnitureTray).
 * Run: node --test tests/decorate-tray-live.test.js
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('the Furniture tab beside the open Furniture Store', { skip: !chromium && 'no Playwright' }, () => {
  const h = { errors: [] };
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'decorate-tray-live', waitMs: 30 * 60_000 });
    h.page = await h.chrome.browser.newPage({ viewport: { width: 1280, height: 800 } });
    h.page.on('pageerror', (e) => h.errors.push(e.message));
  });
  after(async () => {
    await h.page?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('shows what you buy as you buy it', { timeout: 120_000 }, async () => {
    const { page } = h;
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&awardautoclose=1&homedemo=decorate`);
    await page.locator('[data-home-store]:visible').first().waitFor({ timeout: 60_000 });
    await page.locator('.hb-tray [role="tab"]:visible', { hasText: 'Furniture' }).first().click();
    const chairs = () => page.evaluate(() => [...document.querySelectorAll('[data-furniture="furniture_chair"]')].map((n) => n.getAttribute('aria-label')).join());
    const was = Number(/\d+/.exec(await chairs())?.[0] || 0);
    await page.locator('[data-home-store]:visible').first().click();
    for (const n of [1, 2]) {
      await page.locator('#vendor-panel:visible').getByText('Chair', { exact: true }).first().click();
      await page.locator('#vendor-panel').getByRole('button', { name: /^(Just One|Buy: 1 )/ }).first().click();
      await page.waitForFunction((want) => [...document.querySelectorAll('[data-furniture="furniture_chair"]')].some((x) => x.getAttribute('aria-label') === `Chair, ${want}`), was + n, { timeout: 5000 });
    }
    assert.deepEqual(h.errors, []);
  });
});
