/**
 * #1537: at home after a teleport home from a street, the Map stands you on that street (#584, the
 * way out), and picking it said "You are already here." though you were on your home street, so
 * Teleport Here was out of reach. Glitch greyed a street's menu only for the street you are really
 * on (glitch-client InteractionMenuController.as 141-143, 197-199: street.tsid ==
 * model.worldModel.location.tsid), so the street standing in for where you are (the way out of your
 * home, a tower's lobby, a station's street) opens its menu as any other street's.
 *
 * The browser part (solo, homedemo=home from Ajaya Bliss) holds the browser lock.
 * Run: GRODDLE_BROWSER_LOCK=$HOME/.cache/groddle/locks/browser node --test --test-concurrency=1 tests/map-stand-in-street-1537.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildHubMapView, findCurrentStreet, homeDoorMapSpot } from '../public/js/map-graph.js?v=0fe29b97';
import { HOME_STREET_TSID } from '../public/js/homes.js?v=0f92c1fb';

const root = join(import.meta.dirname, '..');
const PUBLIC = join(root, 'public');
const readJson = (rel) => JSON.parse(readFileSync(join(PUBLIC, rel), 'utf8'));
const INDEX = readJson('assets/streets/index.json');
const mapIndex = readJson('assets/maps/index.json');
const AJAYA = 'GA9154LI9R22R7A';

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1537 the street standing in for where you are', () => {
  it('at home the way out is drawn as yours, though you are not on it', () => {
    const door = homeDoorMapSpot({ tsid: AJAYA, label: 'Ajaya Bliss' }, INDEX.streets);
    const hub = readJson(mapIndex.hubs[door.hubId].file.replace(/^\//, ''));
    const view = buildHubMapView(hub, door.tsid, INDEX.streets);
    const you = view.streets.find((s) => s.current);
    assert.ok(you, 'the way out wears the You mark');
    assert.equal(findCurrentStreet(HOME_STREET_TSID, [you]), null, 'but your home street is not that street');
  });

  it('game.js: only the street you are on says "You are already here."; a stand-in opens its menu', () => {
    const game = readFileSync(join(PUBLIC, 'game.js'), 'utf8');
    const clicks = game.slice(game.indexOf("canvas.querySelectorAll('.map-street.travelable')") - 600, game.indexOf("canvas.querySelectorAll('.map-hub-go')"));
    assert.match(clicks, /const mapStandIn = Boolean\(youSeg && !mapYouSeg\);/);
    assert.match(clicks, /const standInStreets = mapStandIn \? \[\.\.\.canvas\.querySelectorAll\('g\.map-street\.current'\)\] : \[\];/);
    assert.match(clicks, /\[\.\.\.canvas\.querySelectorAll\('\.map-street\.travelable'\), \.\.\.standInStreets\]\.forEach\(\(g\) => \{/);
    assert.match(clicks, /canvas\.querySelectorAll\('\.map-street\.current'\)\.forEach\(\(g\) => \{\n\s+if \(mapStandIn\) return;/);
  });
});

describe('#1537 in the game: home from Ajaya Bliss, the Map, Ajaya Bliss', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: PUBLIC });
    h.chrome = await openBrowser({ label: 'map-stand-in-street-1537', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('the way out opens its street menu instead of "You are already here."', { timeout: 180_000 }, async () => {
    const ctx = await h.chrome.browser.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
    try {
      const page = await ctx.newPage();
      page.setDefaultTimeout(15000);
      await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&streetdemo=${AJAYA}&homedemo=home`);
      await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homeScene, null, { timeout: 30_000 });
      await page.waitForTimeout(1200);
      await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
      await page.keyboard.press('m');
      await page.waitForFunction((t) => document.querySelector(`#map-canvas .map-street[data-tsid="${t}"]`), AJAYA, { timeout: 20_000 });
      const before = await page.evaluate((t) => {
        const g = document.querySelector(`#map-canvas .map-street[data-tsid="${t}"]`);
        return { current: g.classList.contains('current'), standIn: document.querySelector('canvas').dataset.mapStandIn || '' };
      }, AJAYA);
      assert.equal(before.current, true, 'Ajaya Bliss wears the You mark (the way out of home)');
      assert.equal(before.standIn, AJAYA);
      await page.evaluate((t) => {
        const g = document.querySelector(`#map-canvas .map-street[data-tsid="${t}"]`);
        const r = g.getBoundingClientRect();
        g.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }));
      }, AJAYA);
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.mapStreetMenu, null, { timeout: 5_000 });
      const menu = await page.evaluate(() => document.querySelector('canvas').dataset.mapStreetMenu);
      assert.match(menu, new RegExp(`^${AJAYA}:(teleport|route)$`), 'the menu of a street you can go to, not "here"');
      if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, 'map-stand-in-1537.png') }).catch(() => {});
    } finally {
      await ctx.close().catch(() => {});
    }
  });
});
