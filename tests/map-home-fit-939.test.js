/**
 * #939 (R1; desktop 1440 x 727): at home the Map drew 556 x 337 where the world's is 761 x 461: the
 * "You are at home" card sat above the map (map-extras.js kept .map-home-return out of the Shortcuts) and
 * wrapped to two rows with the apartment button. An open Places list counted up to 64 px above the map
 * (MAP_PLACES_COUNTED), which cost the map width in the world too (795 -> 691 px card), opening it never
 * fitted the map again, and the narrower head let the region's name run under the view buttons.
 * Austin 2026-12-03 (the map as wide and tall as it can be): the home card folds into
 * the Shortcuts like everywhere else; Places opens over the map, as the Shortcuts do, so the map keeps
 * its size; opening it fits the map again; the head counts its title's own words (game.js mapHeadOver).
 * Browser part at the player's window, Chrome, solo QA. Holds the browser lock.
 * Run: node --test tests/map-home-fit-939.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const measure = (page) => page.evaluate(() => {
  const card = document.querySelector('#map-panel .map-card');
  const head = card.querySelector(':scope > .map-head');
  const canvas = card.querySelector(':scope > .map-canvas');
  const home = card.querySelector('.map-home-card');
  const places = card.querySelector(':scope > .map-places');
  const h2 = head.querySelector('h2');
  const r = (el) => el?.getBoundingClientRect();
  const t = r(h2);
  // The title's text box (a Range: the h2 box itself may be wider than its words).
  const range = document.createRange(); range.selectNodeContents(h2); const words = [...range.getClientRects()];
  const clash = [];
  for (const kid of head.querySelectorAll('button, .combo, input')) {
    const k = r(kid); if (!k.width) continue;
    for (const w of words) if (w.right > k.left + 1 && w.left < k.right - 1 && w.bottom > k.top + 1 && w.top < k.bottom - 1) clash.push(kid.className || kid.tagName);
  }
  return {
    region: h2?.textContent.trim(), titleLines: words.length, clash,
    cardW: card.offsetWidth, mapW: canvas.offsetWidth, mapH: canvas.offsetHeight,
    homeH: home ? home.offsetHeight : 0, homeFolded: Boolean(home?.closest('.map-extras')), placesOpen: Boolean(places?.open), placesH: places?.offsetHeight || 0,
    fit: document.querySelector('canvas')?.dataset.mapFit, tight: card.dataset.mapHeadTight,
    listInCard: places?.open ? places.querySelector('.map-places-list').getBoundingClientRect().bottom <= card.getBoundingClientRect().bottom + 1 : true,
  };
});

describe('#939 the Map at home at 1440 x 727', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.openBrowser = (await import('../tools/qa/browser.mjs')).openBrowser;
  });
  after(async () => { await h.server?.stop(); });

  async function run(query, label) {
    const chrome = await h.openBrowser({ label, waitMs: 30 * 60_000 });
    try {
      const ctx = await chrome.browser.newContext({ viewport: { width: 1440, height: 727 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      page.setDefaultTimeout(20000);
      await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&${query}`);
      await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 40_000 });
      await page.waitForTimeout(1200);
      await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (/^(Got it|OK, Good!)$/.test(b.textContent.trim()) && b.offsetParent) b.click(); });
      await page.evaluate(() => document.getElementById('map-btn')?.click());
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.mapFit, null, { timeout: 15_000 });
      await page.waitForTimeout(600);
      const set = (open) => page.evaluate((o) => { const p = document.querySelector('#map-panel .map-places'); if (p) p.open = o; }, open);
      await set(false); await page.waitForTimeout(500);
      const shut = await measure(page);
      await set(true); await page.waitForTimeout(500);
      const open = await measure(page);
      if (process.env.SHOTS_939) await page.screenshot({ path: join(process.env.SHOTS_939, `${label}.png`) });
      await ctx.close();
      return { shut, open };
    } finally { await chrome.close(); }
  }

  it('the map at home is as big as in the world, and the title never runs under the buttons', { timeout: 240_000 }, async () => {
    // The same region (the routedemo / home street region) in the world, then at home.
    const world = await run('streetdemo=GA93B4PV0I82IH7&homeapt=1&homedemo=owned', 'world-939');
    const home = await run('streetdemo=GA93B4PV0I82IH7&homedemo=home&homeapt=1&towerdemo=built', 'home-939');
    const bad = [];
    for (const [k, m] of Object.entries({ worldShut: world.shut, worldOpen: world.open, homeShut: home.shut, homeOpen: home.open })) {
      if (m.clash.length) bad.push(`${k}: the title "${m.region}" runs under ${m.clash.join(', ')}`);
    }
    if (Math.abs(home.shut.mapH - world.shut.mapH) > 2 || Math.abs(home.shut.mapW - world.shut.mapW) > 2) bad.push(`at home the map is ${home.shut.mapW}x${home.shut.mapH}, in the world ${world.shut.mapW}x${world.shut.mapH} (home card ${home.shut.homeH}px above it)`);
    if (Math.abs(home.open.mapH - world.shut.mapH) > 2) bad.push(`at home with Places open the map is ${home.open.mapW}x${home.open.mapH}`);
    if (world.open.cardW < world.shut.cardW - 1) bad.push(`in the world Places open narrows the card ${world.shut.cardW} -> ${world.open.cardW}`);
    if (home.shut.homeH && !home.shut.homeFolded) bad.push(`at home the home card stands above the map (${home.shut.homeH}px)`);
    for (const [k, m] of Object.entries({ worldOpen: world.open, homeOpen: home.open })) if (!m.listInCard) bad.push(`${k}: the open Places list runs out of the Map`);
    assert.deepEqual(bad, [], JSON.stringify({ world, home }));
  });
});
