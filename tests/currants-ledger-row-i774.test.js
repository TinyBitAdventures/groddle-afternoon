/**
 * I774 (Austin 2026-12-24): with the currants ledger on, the currants on the top bar still list the vendors first, as
 * they do for everyone; a row under the shops, always in sight, opens the ledger. Off, the list has no such row.
 * Run: node --test tests/currants-ledger-row-i774.test.js
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('the currants on the top bar', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(import.meta.dirname, '..', 'public') });
    h.chrome = await openBrowser({ label: 'currants-ledger-row', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => { await h.chrome?.close(); await h.server?.stop(); });
  const play = async (q, viewport = { width: 1200, height: 560 }) => {
    const page = await (await h.chrome.browser.newContext({ viewport })).newPage();
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?guide=1${q}`, { timeout: 120_000 });
    await page.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden') && document.querySelector('#currants-stat'), null, { timeout: 120_000 });
    await page.waitForTimeout(1500);
    return page;
  };

  it('on: the vendors, then a row that opens the ledger, and back', { timeout: 200_000 }, async () => {
    const page = await play('&ledger=1');
    await page.click('#currants-stat');
    const row = page.locator('#vendor-finder-pop [data-vf-ledger]');
    await row.waitFor();
    assert.ok(await page.locator('#vendor-finder-pop .vf-row[data-store]').count() > 3, 'the shops first');
    assert.equal(await page.locator('#currants-ledger:not([hidden])').count(), 0, 'the ledger waits');
    const [r, pop] = [await row.boundingBox(), await page.locator('#vendor-finder-pop').boundingBox()];
    assert.ok(r.y + r.height <= pop.y + pop.height + 1 && r.y + r.height <= 560, `the row is in sight: ${JSON.stringify([r, pop])}`);
    if (process.env.SHOT_ROW) await page.screenshot({ path: process.env.SHOT_ROW });
    await row.click();
    await page.waitForSelector('#currants-ledger:not([hidden])');
    assert.equal(await page.locator('#vendor-finder-pop:not([hidden])').count(), 0);
    await page.click('#currants-stat');
    await page.waitForSelector('#vendor-finder-pop:not([hidden])');
    assert.equal(await page.locator('#currants-ledger:not([hidden])').count(), 0, 'one of the two at a time');
  });

  it('off: the vendors alone', { timeout: 200_000 }, async () => {
    const page = await play('');
    await page.click('#currants-stat');
    await page.waitForSelector('#vendor-finder-pop .vf-row[data-store]');
    assert.equal(await page.locator('[data-vf-ledger]').count(), 0);
  });
});
