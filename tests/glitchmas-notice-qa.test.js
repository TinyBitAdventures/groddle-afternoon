/**
 * The Glitchmas Tree's season card stays out of QA runs (gate for v0.105.0, 2026-12-12). Glitchmas opens on
 * December 12 on Ur's clock, and the tree's spawn notice put a "Light the Glitchmas Tree" card over the game in
 * every browser test that loaded it from then on (rims, holes, machines, the phone layout, 44 failures). The Pot
 * Luck feast's notices already held for &seasonnotice=off or &questoffer=off; the tree held only for the first.
 *
 * In Chrome at 1440x900, solo, on 2026-12-12 (&seasondate=): with &questoffer=off no card shows; without it, the
 * card shows once (players still get it).
 * Run: node --test tests/glitchmas-notice-qa.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const BASE = 'autostart=1&fresh=1&resetgame=1&hstip=0&seasondate=2026-12-12&ui=modern';

describe('the Glitchmas Tree card in QA (Chrome)', { skip: !chromium && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  let page = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'glitchmas notice QA test' });
    server = await startServer({ root: join(root, 'public') });
    page = await chrome.browser.newPage({ viewport: { width: 1440, height: 900 } });
  }, { timeout: 120_000 });
  after(async () => {
    await page?.close().catch(() => {});
    await chrome?.close();
    await server?.stop();
  });

  const cardTitle = () => page.evaluate(() => {
    const el = document.querySelector('#award-screen');
    if (!el || el.hidden || getComputedStyle(el).display === 'none') return '';
    return el.textContent || '';
  });
  const boot = async (query) => {
    await page.goto(`http://127.0.0.1:${server.address().port}/play/?${query}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.groddleQA?.snapshot && !document.body.classList.contains('is-booting'), null, { timeout: 20_000 });
    await page.waitForTimeout(4000);
  };

  it('&questoffer=off: no season card over the game', { timeout: 40_000 }, async () => {
    await boot(`${BASE}&questoffer=off`);
    assert.doesNotMatch(await cardTitle(), /Light the Glitchmas Tree/);
  });

  it('without it: the card shows, as players see it', { timeout: 40_000 }, async () => {
    await boot(BASE);
    assert.match(await cardTitle(), /Light the Glitchmas Tree/);
  });
});
