/**
 * #895 (desktop 1440x727, Mac): the Map's card shrank to its 520 px floor and the Modern head (664 px,
 * one line) ran out of it. fitMapCanvas counted the open Places list (seven rows since v0.89.0's "Behind
 * a door" rows) as fixed height above the map, so the map drew at 396 x 240.
 *
 * Now the map is sized as if Places showed at most about two rows (game.js MAP_PLACES_COUNTED); the
 * list scrolls in the room left to it (--map-places-max). Since #939 the open list opens over the map,
 * as the Shortcuts do (game.js fitMapPlaces), so the map keeps its size open or shut. A head wider than the card keeps the view
 * buttons as icons, as on a phone, and the card is never narrower than its head. Whether Places opens
 * by default is unchanged.
 *
 * Browser part at the player's 1440 x 727, solo QA at home (the repro route). Holds the browser lock.
 * Run: node --test tests/map-places-fit-895.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#895 the Map with Places open at 1440 x 727', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'map-places-fit-895', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1440, height: 727 }, deviceScaleFactor: 1 });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(15000);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  const measure = () => h.page.evaluate(() => {
    const card = document.querySelector('#map-panel .map-card');
    const head = card.querySelector(':scope > .map-head');
    const places = card.querySelector(':scope > .map-places');
    const canvas = card.querySelector(':scope > .map-canvas');
    const list = places.querySelector('.map-places-list');
    const ps = getComputedStyle(list);
    return {
      open: places.open,
      rows: places.querySelectorAll('.map-places-row').length,
      headOver: head.scrollWidth - head.clientWidth,
      cardW: card.offsetWidth,
      mapH: canvas.offsetHeight,
      placesScrolls: list.scrollHeight <= list.clientHeight + 1 || /auto|scroll/.test(ps.overflowY),
      listBottom: list.getBoundingClientRect().bottom,
      cardBottom: card.getBoundingClientRect().bottom,
    };
  });

  it('Places never squeezes the map, and the head never runs out of the card', { timeout: 120_000 }, async () => {
    const page = h.page;
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&streetdemo=GA93B4PV0I82IH7&homedemo=home&routedemo=GA9I4JIPBE92B8M`);
    await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homeScene, null, { timeout: 30_000 });
    await page.waitForTimeout(1500);
    await page.keyboard.press('m');
    await page.waitForFunction(() => document.querySelector('canvas')?.dataset.mapFit && document.querySelector('#map-panel .map-places'), null, { timeout: 20_000 });
    await page.waitForTimeout(800);
    assert.equal(await page.evaluate(() => document.querySelector('#map-panel .map-places').open), false, 'Places starts shut (Austin 2026-12-03)');
    await page.evaluate(() => { document.querySelector('#map-panel .map-places').open = true; });
    await page.waitForTimeout(800);
    const open = await measure();
    assert.equal(open.open, true, 'Places opens');
    assert.ok(open.rows >= 5, `${open.rows} places rows (the repro region has seven)`);
    await page.evaluate(() => { document.querySelector('#map-panel .map-places').open = false; });
    await page.waitForTimeout(800);
    const shut = await measure();
    assert.ok(open.headOver <= 1, `the head runs ${open.headOver} px out of the card (Places open)`);
    assert.ok(shut.headOver <= 1, `the head runs ${shut.headOver} px out of the card (Places shut)`);
    // #939: the list opens over the map, as the Shortcuts do, so the map keeps its size open or shut.
    assert.ok(Math.abs(open.mapH - shut.mapH) <= 1, `the map is ${open.mapH} px tall with Places open, ${shut.mapH} shut`);
    assert.equal(open.cardW, shut.cardW, 'Places open never narrows the card');
    assert.ok(open.placesScrolls, 'every place stays reachable: the list scrolls in its own room');
    assert.ok(open.listBottom <= open.cardBottom + 1, 'the open list stays inside the Map');
  });
});
