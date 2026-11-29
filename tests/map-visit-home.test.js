/**
 * COMMUNITY MAPS: a visit as the online character starts on the map, even when the character was
 * last saved inside their own house (landing lane land084: user 1's visit to Mount Ashomel opened
 * in "Your House" instead of Hoffo Zigzag, because the seeded save says inHome and the boot resumed
 * the home over the map's street).
 *
 * In one browser tab, with the site's routes mocked (tests/fixtures/builder/community-map.mjs's
 * Mossy Hollow): a real solo game inside its house (&homedemo=interior) becomes the "online save",
 * then /play/?mapdraft=<id>&street=lane&as=online must stand the player on the map's lane, not in
 * the house. A plain map play (no as=online) of the same browser is held to the same.
 *
 * Serves this checkout's public/ (tools/qa/serve.mjs); one Chrome behind the browser lock.
 * Run: GRODDLE_BROWSER_LOCK=<lock> node --test tests/map-visit-home.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { communityMapZone, playBundle, MAP_DRAFT_ID } from './fixtures/builder/community-map.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const LANE = 'GZ0000000000001';
const SAVE_KEYS = {
  playerState: 'groddle_player_state_v1',
  location: 'groddle_player_location',
  droppedItems: 'groddle_dropped_items_v1',
  companions: 'groddle:companions',
  lastNewDayTs: 'groddle_last_new_day_ts',
  lastNewDayKey: 'groddle_last_new_day_key',
  appearance: 'groddle.avatar.appearance.v1',
};

async function started(tab) {
  await tab.waitForFunction(() => {
    const s = window.groddleQA?.snapshot?.();
    return s?.street && document.getElementById('overlay')?.classList.contains('hidden');
  }, null, { timeout: 90_000 });
  await tab.waitForTimeout(1500);
  return tab.evaluate(() => {
    const s = window.groddleQA.snapshot();
    return { tsid: s.street?.tsid || '', label: s.street?.label || '', where: document.getElementById('street-name')?.textContent || '' };
  });
}

describe('community maps: a visit starts on the map even from inside your house', { skip: !chromium && 'no playwright' }, () => {
  it('stands the visiting character on the map\'s street, not in their house', { timeout: 1_800_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const bundle = playBundle(communityMapZone({ quoins: 4 }));
    let online = null;
    try {
      const chrome = await openBrowser({ label: 'map visit from home', waitMs: 1_500_000 });
      try {
        const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
        await ctx.route(/\/(wp-json|wp-admin)\//, (route) => {
          const req = route.request();
          const url = new URL(req.url());
          const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
          if (url.pathname === '/wp-admin/admin-ajax.php' && url.searchParams.get('action') === 'rest-nonce') return route.fulfill({ status: 200, body: '0123456789' });
          if (url.pathname === '/wp-json/groddle/v1/me') return json({ signedIn: true, player: { id: 77, name: 'Zz Homebody' } });
          if (url.pathname === '/wp-json/groddle/v1/save' && url.searchParams.get('peek') === '1' && online) return json(online);
          if (url.pathname === `/wp-json/groddle/v1/maps/drafts/${MAP_DRAFT_ID}/play`) return json(bundle);
          return json({ code: 'rest_no_route', message: 'No route.', data: { status: 404 } }, 404);
        });
        const tab = await ctx.newPage();
        const errors = [];
        tab.on('pageerror', (e) => errors.push(String(e)));

        // A real solo game standing in its own house; its entries become the online save.
        await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&homedemo=interior`);
        await started(tab);
        await tab.waitForFunction(() => {
          try { return JSON.parse(localStorage.getItem('groddle_player_state_v1') || 'null')?.systems?.home?.inHome === true; } catch { return false; }
        }, null, { timeout: 60_000 }).catch(() => {});
        await tab.waitForTimeout(2500);
        const stored = await tab.evaluate((keys) => Object.fromEntries(Object.entries(keys).map(([n, k]) => [n, localStorage.getItem(k)]).filter(([, v]) => typeof v === 'string')), SAVE_KEYS);
        assert.match(stored.playerState, /"inHome":true/, 'the saved game is inside its house');
        online = { version: 7, updatedAt: '2026-11-29T18:00:00Z', data: { kind: 'groddle-multiplayer', format: 1, entries: stored } };

        await tab.goto(`${base}/play/?mapdraft=${MAP_DRAFT_ID}&street=lane&as=online&autostart=1&hstip=0&questoffer=off`);
        const visit = await started(tab);
        const visitMark = await tab.evaluate(() => document.documentElement.dataset.mapVisit || '');
        assert.equal(visitMark, 'on');
        assert.equal(visit.tsid, LANE, `the visit starts on the map's lane, not in the house (${JSON.stringify(visit)})`);
        assert.deepEqual(errors, []);
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop?.();
    }
  });
});
