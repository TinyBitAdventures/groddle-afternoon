/**
 * #895 follow-ups (v0.90.0 review): with the region's Places list open,
 * - Classic held the Map's card at the client's 764 (813 px at 1440 x 727) while the map drew 381 wide,
 *   leaving a wide blank band beside it. The card now hugs the map, as Modern's does (css/classic.css),
 *   never narrower than its head (fitMapCanvas --map-card-min).
 * - the list's scroll box stopped halfway through its third line of buttons. It now ends under a whole
 *   line (game.js mapPlacesWholeRows).
 *
 * #939: the open list opens over the map (game.js fitMapPlaces), its box still ending under a whole line.
 * Browser part at 1440 x 727 (the #895 window), solo QA at home in Muufo (seven places). Holds the browser lock.
 * Run: node --test tests/map-classic-places-fit.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#895 follow-ups: the Map with Places open, both skins, at 1440 x 727', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'map-classic-places-fit', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  const measure = (page) => page.evaluate(() => {
    const card = document.querySelector('#map-panel .map-card');
    const canvas = card.querySelector(':scope > .map-canvas');
    const places = card.querySelector(':scope > .map-places');
    // #939: the open list's own box (it opens over the map) is the scroll box.
    const list = places.querySelector('.map-places-list');
    const box = (list || places).getBoundingClientRect();
    const rows = [...places.querySelectorAll('.map-places-row')].map((r) => r.getBoundingClientRect());
    return {
      open: places.open,
      scrolls: list ? list.scrollHeight > list.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(list).overflowY) : false,
      rows: rows.length,
      shown: rows.filter((r) => r.bottom <= box.bottom + 0.5).length,
      // A row the scroll box cuts: part of it above the box's bottom edge, part below.
      cut: rows.filter((r) => r.top < box.bottom - 0.5 && r.bottom > box.bottom + 0.5).length,
      band: card.offsetWidth - canvas.offsetWidth,
      // The narrowest the card may be: its head's own width (fitMapCanvas --map-card-min), else Modern's 520.
      floor: parseFloat(card.style.getPropertyValue('--map-card-min')) || 520,
      cardW: card.offsetWidth,
      mapW: canvas.offsetWidth,
      headOver: card.querySelector(':scope > .map-head').scrollWidth - card.querySelector(':scope > .map-head').clientWidth,
      // Classic's close button is placed over the head's right padding: nothing in the row may run under it.
      underClose: (() => {
        const head = card.querySelector(':scope > .map-head');
        const x = head.querySelector('.verb-menu-x');
        if (!x || getComputedStyle(x).position !== 'absolute') return 0;
        const left = x.getBoundingClientRect().left;
        return Math.max(0, ...[...head.children].filter((k) => k !== x && k.getClientRects().length && getComputedStyle(k).position !== 'absolute').map((k) => k.getBoundingClientRect().right - left));
      })(),
    };
  });

  for (const ui of ['classic', 'modern']) {
    it(`${ui}: the card hugs the map, and Places ends under a whole line`, { timeout: 180_000 }, async () => {
      const ctx = await h.chrome.browser.newContext({ viewport: { width: 1440, height: 727 }, deviceScaleFactor: 1 });
      try {
        const page = await ctx.newPage();
        page.setDefaultTimeout(15000);
        await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&ui=${ui}&streetdemo=GA93B4PV0I82IH7&homedemo=home&routedemo=GA9I4JIPBE92B8M`);
        await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
        await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homeScene, null, { timeout: 30_000 });
        await page.waitForTimeout(1200);
        await page.keyboard.press('m');
        await page.waitForFunction(() => document.querySelector('canvas')?.dataset.mapFit && document.querySelector('#map-panel .map-places'), null, { timeout: 20_000 });
        await page.waitForTimeout(900);
        assert.equal(await page.evaluate(() => document.querySelector('#map-panel .map-places').open), false, 'Places starts shut (Austin 2026-12-03)');
        await page.evaluate(() => { document.querySelector('#map-panel .map-places').open = true; });
        await page.waitForTimeout(900);
        const open = await measure(page);
        assert.equal(open.open, true, 'Places opens');
        // #939: over the map the list has the map's room; a region with more rows than that scrolls.
        assert.ok(open.rows === open.shown || open.scrolls, `every place is shown or the list scrolls (${open.shown} of ${open.rows} shown)`);
        assert.equal(open.cut, 0, `${open.cut} Places row cut by the edge of its scroll box`);
        // The card hugs the map: no wider than the map and its frame, or than its own head needs.
        assert.ok(open.cardW <= Math.max(open.mapW + 60, open.floor) + 1, `a ${open.band} px band beside the map (card ${open.cardW}, map ${open.mapW}, head floor ${open.floor})`);
        assert.ok(open.headOver <= 1, `the head runs ${open.headOver} px out of the card`);
        assert.ok(open.underClose <= 0.5, `the head's row runs ${open.underClose} px under the close button`);
        await page.evaluate(() => { document.querySelector('#map-panel .map-places').open = false; });
        await page.waitForTimeout(800);
        const shut = await measure(page);
        assert.ok(shut.cardW <= Math.max(shut.mapW + 60, shut.floor) + 1, `Places shut: card ${shut.cardW}, map ${shut.mapW}, head floor ${shut.floor}`);
      } finally {
        await ctx.close();
      }
    });
  }
});
