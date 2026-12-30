/**
 * #1782: /tower (the Map's Tower shortcut) from the world is one trip. It was two, home and then the Tower, and
 * your home street showed for half a second between their loading cards.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { it } from 'node:test';

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

it('from Ur, and from your house: one card, straight to the Tower, and Back to Ur still knows the way', { skip: !chromium && 'no Playwright', timeout: 31 * 60_000 }, async () => {
  const { openBrowser } = await import('../tools/qa/browser.mjs');
  const { startServer } = await import('../tools/qa/serve.mjs');
  const server = await startServer({ root: join(import.meta.dirname, '..', 'public') });
  const chrome = await openBrowser({ label: 'tower-one-trip-1782', waitMs: 30 * 60_000 });
  try {
    const page = await (await chrome.browser.newContext({ viewport: { width: 1680, height: 950 } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&seasonnotice=off&hstip=0&homedemo=home&towerdemo=built`);
    await page.waitForFunction(() => /Home Street/.test(document.getElementById('street-name')?.textContent || '') && document.getElementById('local-chat-input'), null, { timeout: 40_000 });
    await page.waitForTimeout(1500);
    /** Says `line` in local chat; every place named until `until` shows with no card over it, and how many cards. */
    const trip = async (line, until) => {
      await page.evaluate(() => {
        const trip = { places: [], cards: 0, done: false };
        window.__trip = trip;
        let up = false;
        const look = () => {
          const el = document.getElementById('screen-transition');
          const cs = getComputedStyle(el);
          const card = !el.hidden && cs.display !== 'none' && Number(cs.opacity) > 0.95;
          if (card && !up) trip.cards += 1;
          up = card;
          const name = document.getElementById('street-name').textContent;
          if (trip.places.at(-1) !== name) trip.places.push(name);
          if (!trip.done) requestAnimationFrame(look);
        };
        look();
      });
      await page.locator('#local-chat-input').fill(line);
      await page.keyboard.press('Enter');
      await page.waitForFunction((want) => {
        const el = document.getElementById('screen-transition');
        return document.getElementById('street-name').textContent.includes(want) && (el.hidden || getComputedStyle(el).opacity === '0' || getComputedStyle(el).display === 'none');
      }, until, { timeout: 20_000 });
      await page.waitForTimeout(1200);
      return page.evaluate(() => { window.__trip.done = true; return { places: window.__trip.places, cards: window.__trip.cards }; });
    };
    const out = await trip('/leave', 'Forest');
    const ur = out.places.at(-1);
    const there = await trip('/tower', 'Tower');
    assert.deepEqual(there, { places: [ur, 'Your Tower · Ground Floor'], cards: 1 });
    assert.equal((await trip('/house', 'Your House')).places.at(-1), 'Your House · Homes');
    assert.deepEqual(await trip('/tower', 'Tower'), { places: ['Your House · Homes', 'Your Tower · Ground Floor'], cards: 1 });
    assert.equal((await trip('/leave', 'Forest')).places.at(-1), ur, 'the way back is the street you left');
    assert.deepEqual(errors, []);
  } finally {
    await chrome.close();
    await server.stop();
  }
});
