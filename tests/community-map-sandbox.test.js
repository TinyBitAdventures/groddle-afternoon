/**
 * COMMUNITY MAPS phase A, the proof (research/coverage/community-maps-plan-2026-11-29.md 2.6
 * item 7): playing a player's map never touches the real solo save.
 *
 * In one browser tab: play solo for real (a real save in localStorage), then open
 * /play/?mapdraft=<id>&street=lane on a quoin-heavy player's map (the site's play route mocked
 * with the bundle tests/fixtures/builder/community-map.mjs makes), collect quoins (iMG lands in the
 * practice copy), and leave. The real save's bytes are the same before and after, the practice
 * copy changed, and no save, ledger or snaps request went out: the only site calls are the nonce,
 * the map's play route and the start card's sign-in probe (a read).
 *
 * Serves this checkout's public/ (tools/qa/serve.mjs); one Chrome behind the browser lock.
 * Run: node --test tests/community-map-sandbox.test.js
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
const FORBIDDEN = /wp-json\/groddle\/v1\/(save|ledger|snaps|backups|profile|realtime)/;

/** Every localStorage key and value on the page's origin, from a plain file (no game running). */
async function realStorage(tab, base) {
  await tab.goto(`${base}/play/whats-new.json`);
  return tab.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
}

async function waitStarted(tab, tsid = null) {
  await tab.waitForFunction((want) => {
    const s = window.groddleQA?.snapshot?.();
    return s?.street && (!want || s.street.tsid === want) && document.getElementById('overlay')?.classList.contains('hidden');
  }, tsid, { timeout: 90_000 });
}

describe('community maps: a player\'s map never touches the real save', { skip: !chromium && 'no playwright' }, () => {
  it('plays a quoin-heavy ?mapdraft= and leaves the real solo save byte-identical, with no save, ledger or snaps request', { timeout: 2_700_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const bundle = playBundle(communityMapZone({ quoins: 30 }));
    const site = [];
    const all = [];
    let seen;
    try {
      const chrome = await openBrowser({ label: 'community map sandbox', waitMs: 1_800_000 });
      try {
        const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
        ctx.on('request', (r) => all.push(`${r.method()} ${r.url()}`));
        await ctx.route(/\/(wp-json|wp-admin)\//, (route) => {
          const req = route.request();
          const url = new URL(req.url());
          site.push(`${req.method()} ${url.pathname}${url.search}`);
          if (url.pathname === '/wp-admin/admin-ajax.php' && url.searchParams.get('action') === 'rest-nonce') return route.fulfill({ status: 200, body: '0123456789' });
          if (req.method() === 'GET' && url.pathname === `/wp-json/groddle/v1/maps/drafts/${MAP_DRAFT_ID}/play`) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(bundle) });
          return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'rest_no_route', message: 'No route.', data: { status: 404 } }) });
        });
        const tab = await ctx.newPage();
        const errors = [];
        tab.on('pageerror', (e) => errors.push(String(e)));

        // 1. A real solo game, saved in the real localStorage.
        await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0`);
        await waitStarted(tab);
        await tab.waitForFunction(() => Boolean(localStorage.getItem('groddle_player_state_v1')), null, { timeout: 30_000 });
        await tab.waitForTimeout(3000);
        const before = await realStorage(tab, base);
        assert.ok(before.groddle_player_state_v1, 'the real save exists');
        const siteBeforeMap = site.length;

        // 2. The player's map: quoins collected for real, in the practice copy.
        await tab.goto(`${base}/play/?mapdraft=${MAP_DRAFT_ID}&street=lane&autostart=1&hstip=0&quoindemo=xp&quoincollect=1`);
        await waitStarted(tab, LANE);
        const practiceKey = 'groddle-practice:map:groddle_player_state_v1';
        await tab.waitForFunction((k) => Boolean(sessionStorage.getItem(k)), practiceKey, { timeout: 30_000 });
        await tab.waitForFunction(() => Boolean(document.querySelector('canvas')?.dataset.quoinLast), null, { timeout: 30_000 });
        const firstQuoin = await tab.evaluate(() => document.querySelector('canvas').dataset.quoinLast);
        const practiceAt = await tab.evaluate((k) => sessionStorage.getItem(k), practiceKey);
        // Walk along Mossy Lane's floor for more quoins.
        await tab.keyboard.down('d');
        await tab.waitForTimeout(4000);
        await tab.keyboard.up('d');
        await tab.waitForTimeout(3000);
        const map = await tab.evaluate((k) => ({
          practice: window.groddlePractice === true,
          banner: document.getElementById('draft-banner')?.textContent || '',
          bannerHref: document.querySelector('#draft-banner a')?.getAttribute('href') || '',
          data: document.querySelector('canvas')?.dataset.communityMap || '',
          street: window.groddleQA.snapshot().street.tsid,
          save: sessionStorage.getItem(k),
        }), practiceKey);

        // 3. Leave: the real save as it was.
        const after = await realStorage(tab, base);
        seen = { before, after, map, firstQuoin, practiceAt, siteBeforeMap, errors };
        await ctx.close();
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }

    const { before, after, map, firstQuoin, practiceAt, siteBeforeMap } = seen;
    // The map really played: practice copy, banner, quoins collected into the practice save.
    assert.equal(map.practice, true);
    assert.equal(map.street, LANE);
    assert.equal(map.banner, 'Your map: Mossy Hollow (rev 7)·Back to the map maker');
    assert.equal(map.bannerHref, `/maps/make/?draft=${MAP_DRAFT_ID}`);
    assert.equal(map.data, `mapdraft:${MAP_DRAFT_ID}:7`);
    assert.match(firstQuoin, /^xp:/, `quoinLast ${firstQuoin}`);
    assert.ok(map.save && map.save !== before.groddle_player_state_v1, 'the practice copy holds its own save');
    assert.notEqual(map.save, practiceAt, 'the practice save moved on while the map played');
    // The real save's bytes, every key, unchanged.
    assert.deepEqual(after, before);
    // The solo game called no site route but the sign-in probe (js/online-session.js, a read: who is
    // signed in, for the start card); the map called only that, the nonce and its play route.
    const PROBE = 'POST /wp-admin/admin-ajax.php?action=heartbeat';
    assert.deepEqual([...new Set(site.slice(0, siteBeforeMap))].filter((c) => c !== PROBE), []);
    const mapCalls = new Set(site.slice(siteBeforeMap));
    mapCalls.delete(PROBE);
    assert.deepEqual([...mapCalls].sort(), [`GET /wp-admin/admin-ajax.php?action=rest-nonce`, `GET /wp-json/groddle/v1/maps/drafts/${MAP_DRAFT_ID}/play`].sort());
    assert.deepEqual(all.filter((r) => FORBIDDEN.test(r)), []);
  });
});
