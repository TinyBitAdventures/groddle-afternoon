/**
 * Old leftover of #865: in your apartment the Home window read "Meadow home" and "N visits · 2 unread"
 * beside Leave apartment, though the apartment has no mailbox. Since v0.90.0's places picker the title
 * reads "Your places" there; the visits and unread line (the home's, by its mailbox) is left out in
 * the apartment.
 *
 * Browser part at a phone's 402 x 812 (touch), solo QA: a home (homedemo=interior) and inside an
 * apartment (homeapt=1). Holds the browser lock.
 * Run: node --test tests/apartment-home-window-title.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

it('renderHomePanel keeps the visits and unread line out of the apartment', () => {
  const src = readFileSync(join(root, 'public/game.js'), 'utf8');
  const panel = src.slice(src.indexOf('function renderHomePanel() {'), src.indexOf('\n}\n', src.indexOf('function renderHomePanel() {')));
  assert.match(panel, /const metaLine = inApartment \|\| inTreehouse \|\| inModel \? '' : /);
});

describe('the Home window inside your apartment (phone 402x812)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'apartment-home-window-title', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 402, height: 812 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(15000);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('is titled for your places, names the apartment, and shows no unread mail', { timeout: 120_000 }, async () => {
    const page = h.page;
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&hstip=0&homedemo=interior&homeapt=1`);
    await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homePlace === 'apartment', null, { timeout: 30_000 });
    await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
    await page.evaluate(() => document.getElementById('home-btn')?.click());
    await page.waitForFunction(() => !document.getElementById('home-panel')?.hidden);
    const got = await page.evaluate(() => ({
      title: document.getElementById('home-panel-title')?.textContent || '',
      body: document.getElementById('home-body')?.innerText || '',
      meta: document.getElementById('home-meta')?.textContent || '',
      unread: document.querySelector('canvas')?.dataset.mailUnread,
    }));
    assert.ok(Number(got.unread) > 0, `the demo home has unread mail (${got.unread})`);
    assert.doesNotMatch(got.title, /home$/i, got.title);
    assert.match(got.body, /240 Gregarious Towers/);
    assert.doesNotMatch(`${got.body} ${got.meta}`, /unread/, `${got.body} | ${got.meta}`);
  });
});
