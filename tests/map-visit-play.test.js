/**
 * COMMUNITY MAPS: a visit as the online character writes nothing back (scratchpad maps-visit.md,
 * Austin 2026-11-29: visit only), and every map plays with the fixed classic jump.
 *
 * In one browser tab, with the site's routes mocked (tests/fixtures/builder/community-map.mjs's
 * Mossy Hollow, quoins on its lane):
 * 1. a real solo game in this browser's localStorage, whose entries become the "online save" the
 *    mocked GET groddle/v1/save?peek=1 answers (with its currants changed, so the seed shows);
 * 2. /play/?mapdraft=<id>&street=lane (a fresh practice character): a plain jump peaks at the
 *    classic 142 px, though a fresh character elsewhere jumps 69;
 * 3. /play/?mapdraft=<id>&street=lane&as=online: the character comes in (its currants), the banner
 *    says it is a visit, the player picks up quoins, walks (energy), drops a plank and picks it up
 *    again, and jumps the same 142 px. A spy (in the page and on the wire) fails on any non-GET to
 *    the site and on any WebSocket; the only site calls are the nonce, me, the save's peek read
 *    and the map's play route. The browser's own solo save is byte-identical afterwards.
 *
 * Serves this checkout's public/ (tools/qa/serve.mjs); one Chrome behind the browser lock.
 * Run: GRODDLE_BROWSER_LOCK=<lock> node --test tests/map-visit-play.test.js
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
const NAME = 'Zz Visitor';
const CURRANTS = 4321;
const SAVE_KEYS = {
  playerState: 'groddle_player_state_v1',
  location: 'groddle_player_location',
  droppedItems: 'groddle_dropped_items_v1',
  companions: 'groddle:companions',
  lastNewDayTs: 'groddle_last_new_day_ts',
  lastNewDayKey: 'groddle_last_new_day_key',
  appearance: 'groddle.avatar.appearance.v1',
};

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

/** A plain jump from the floor: the rise from standing to the top, sampled every frame. */
async function jumpRise(tab) {
  await tab.waitForFunction(() => window.groddleQA.snapshot().player.onGround, null, { timeout: 15_000 });
  await tab.waitForTimeout(400);
  const floor = await tab.evaluate(() => window.groddleQA.snapshot().player.y);
  await tab.evaluate(() => {
    window.__jumpTop = Infinity;
    const tick = () => {
      const y = window.groddleQA.snapshot().player.y;
      if (y < window.__jumpTop) window.__jumpTop = y;
      if (performance.now() < window.__jumpUntil) requestAnimationFrame(tick);
    };
    window.__jumpUntil = performance.now() + 2500;
    requestAnimationFrame(tick);
  });
  await tab.locator('canvas').first().focus().catch(() => {});
  await tab.keyboard.down('Space');
  await tab.waitForTimeout(120);
  await tab.keyboard.up('Space');
  await tab.waitForTimeout(2700);
  return floor - (await tab.evaluate(() => window.__jumpTop));
}

/** Records, in the page, any write a visit must never make: a non-GET fetch, XHR or beacon to the site, any WebSocket. */
function spyScript() {
  window.__visitSpy = [];
  const same = (u) => { try { return new URL(String(u), location.href).origin === location.origin; } catch { return false; } };
  const f = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const method = String(init?.method || (input && typeof input === 'object' && input.method) || 'GET').toUpperCase();
    const url = typeof input === 'string' ? input : input?.url;
    if (method !== 'GET' && same(url)) window.__visitSpy.push(`fetch ${method} ${url}`);
    return f(input, init);
  };
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function spyOpen(method, url, ...rest) {
    if (String(method).toUpperCase() !== 'GET' && same(url)) window.__visitSpy.push(`xhr ${method} ${url}`);
    return open.call(this, method, url, ...rest);
  };
  if (navigator.sendBeacon) {
    const beacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url, data) => { if (same(url)) window.__visitSpy.push(`beacon ${url}`); return beacon(url, data); };
  }
  const WS = window.WebSocket;
  window.WebSocket = function SpyWebSocket(url, ...rest) {
    window.__visitSpy.push(`websocket ${url}`);
    return new WS(url, ...rest);
  };
}

describe('community maps: a visit as the online character writes nothing back', { skip: !chromium && 'no playwright' }, () => {
  it('seeds the character, plays quoins, energy, a drop and a pickup with no write to the site and no socket, at the classic jump', { timeout: 2_700_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const bundle = playBundle(communityMapZone({ quoins: 30 }));
    const wire = [];
    const sockets = [];
    let online = null;
    let seen;
    try {
      const chrome = await openBrowser({ label: 'map visit', waitMs: 1_800_000 });
      try {
        const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
        await ctx.addInitScript(spyScript);
        ctx.on('request', (r) => {
          const url = new URL(r.url());
          if (url.origin === base && r.method() !== 'GET') wire.push(`${r.method()} ${url.pathname}${url.search}`);
        });
        const site = [];
        await ctx.route(/\/(wp-json|wp-admin)\//, (route) => {
          const req = route.request();
          const url = new URL(req.url());
          site.push(`${req.method()} ${url.pathname}${url.search}`);
          const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
          if (req.method() === 'GET' && url.pathname === '/wp-admin/admin-ajax.php' && url.searchParams.get('action') === 'rest-nonce') return route.fulfill({ status: 200, body: '0123456789' });
          if (req.method() === 'GET' && url.pathname === '/wp-json/groddle/v1/me') return json({ signedIn: true, player: { id: 77, name: NAME } });
          if (req.method() === 'GET' && url.pathname === '/wp-json/groddle/v1/save' && url.searchParams.get('peek') === '1' && online) return json(online);
          if (req.method() === 'GET' && url.pathname === `/wp-json/groddle/v1/maps/drafts/${MAP_DRAFT_ID}/play`) return json(bundle);
          return json({ code: 'rest_no_route', message: 'No route.', data: { status: 404 } }, 404);
        });
        const tab = await ctx.newPage();
        tab.on('websocket', (ws) => sockets.push(ws.url()));
        const errors = [];
        tab.on('pageerror', (e) => errors.push(String(e)));

        // 1. A real solo game; its entries become the online save (currants changed, so the seed shows).
        await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0`);
        await waitStarted(tab);
        await tab.waitForFunction(() => Boolean(localStorage.getItem('groddle_player_state_v1')), null, { timeout: 30_000 });
        await tab.waitForTimeout(3000);
        const before = await realStorage(tab, base);
        const entries = {};
        for (const [name, key] of Object.entries(SAVE_KEYS)) if (typeof before[key] === 'string') entries[name] = before[key];
        const state = JSON.parse(entries.playerState);
        state.player.currants = CURRANTS;
        entries.playerState = JSON.stringify(state);
        online = { version: 41, updatedAt: '2026-11-29T18:00:00Z', data: { kind: 'groddle-multiplayer', format: 1, entries } };

        // 2. A fresh character on the map jumps the classic height.
        await tab.goto(`${base}/play/?mapdraft=${MAP_DRAFT_ID}&street=lane&autostart=1&hstip=0&questoffer=off`);
        await waitStarted(tab, LANE);
        const freshRise = await jumpRise(tab);
        const freshSpy = await tab.evaluate(() => window.__visitSpy);
        const siteBeforeVisit = site.length;
        const wireBeforeVisit = wire.length;

        // 3. The visit.
        await tab.goto(`${base}/play/?mapdraft=${MAP_DRAFT_ID}&street=lane&as=online&autostart=1&hstip=0&questoffer=off&quoindemo=xp&quoincollect=1`);
        await waitStarted(tab, LANE);
        const practiceKey = 'groddle-practice:map:groddle_player_state_v1';
        await tab.waitForFunction((k) => Boolean(sessionStorage.getItem(k)), practiceKey, { timeout: 30_000 });
        const entry = await tab.evaluate((k) => ({
          visit: document.documentElement.dataset.mapVisit || '',
          banner: document.getElementById('draft-banner')?.textContent || '',
          badge: document.getElementById('practice-badge')?.textContent || '',
          currants: JSON.parse(sessionStorage.getItem(k))?.player?.currants,
          energy: JSON.parse(sessionStorage.getItem(k))?.player?.energy,
        }), practiceKey);
        await tab.waitForFunction(() => Boolean(document.querySelector('canvas')?.dataset.quoinLast), null, { timeout: 30_000 });
        const visitRise = await jumpRise(tab);
        // Use energy: shake a Butterfly Milk into butter (milk_butterfly.js shake, 2 energy).
        await tab.evaluate(() => {
          for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click();
          window.groddlePack.grant('milk_butterfly', 1);
          window.groddlePack.grant('plank', 2);
        });
        await tab.evaluate(() => {
          const find = () => document.querySelector('.pack-slot[data-tsid="milk_butterfly"]');
          if (!find()) for (const b of document.querySelectorAll('.pack-slot[data-pack-bag]')) { b.click(); if (find()) break; b.click(); }
          find()?.click();
        });
        const energyBefore = await tab.evaluate(() => window.groddleQA.snapshot().player.energy);
        await tab.click('#pack-popover [data-feature-pack-verb^="shake"]');
        await tab.waitForTimeout(1500);
        const energyShook = await tab.evaluate(() => window.groddleQA.snapshot().player.energy);
        await tab.keyboard.press('Escape');
        // Drop a plank, then pick it up again.
        const dropped = await tab.evaluate(() => {
          const find = () => document.querySelector('.pack-slot[data-tsid="plank"]');
          if (!find()) for (const b of document.querySelectorAll('.pack-slot[data-pack-bag]')) { b.click(); if (find()) break; b.click(); }
          find()?.click();
          return Boolean(document.querySelector('#pack-popover [data-pack-drop]'));
        });
        assert.ok(dropped, 'the plank\'s pack card opened');
        await tab.click('#pack-popover [data-pack-drop]');
        const confirm = tab.locator('#pack-popover [data-pack-drop-confirm]');
        if (await confirm.count()) await confirm.click();
        await tab.waitForTimeout(800);
        const stacks = () => tab.evaluate(() => window.groddleQA.snapshot().interactables.filter((i) => i.classId === 'dropped_item' && /Plank/.test(i.label)).length);
        await tab.waitForFunction(() => window.groddleQA.snapshot().interactables.some((i) => i.classId === 'dropped_item' && /Plank/.test(i.label)), null, { timeout: 8000 }).catch(() => {});
        const onStreet = await stacks();
        // Pick it up as a player does: E at the feet, Pick up (a try or two: E may first take another target).
        for (let i = 0; i < 3 && (await stacks()) > 0; i += 1) {
          await tab.keyboard.press('Escape');
          await tab.locator('canvas').first().focus().catch(() => {});
          await tab.keyboard.press('e');
          await tab.waitForTimeout(600);
          const pick = tab.locator('#verb-menu button, #verb-menu [role="menuitem"]').filter({ hasText: /Pick up/i }).first();
          if (await pick.count()) await pick.click();
          await tab.waitForFunction(() => !window.groddleQA.snapshot().interactables.some((i) => i.classId === 'dropped_item' && /Plank/.test(i.label)), null, { timeout: 5000 }).catch(() => {});
        }
        const leftOnStreet = await stacks();
        // Walk the lane (more quoins).
        await tab.locator('canvas').first().focus().catch(() => {});
        await tab.keyboard.down('d');
        await tab.waitForTimeout(4000);
        await tab.keyboard.up('d');
        await tab.waitForTimeout(1500);
        await tab.waitForTimeout(2000);
        const after = await tab.evaluate((k) => ({
          butter: window.groddlePack?.counts?.().butterfly_butter ?? 0,
          spy: window.__visitSpy,
          quoin: document.querySelector('canvas')?.dataset.quoinLast || '',
          energy: window.groddleQA.snapshot().player.energy,
          practice: window.groddlePractice === true,
        }), practiceKey);
        const afterStorage = await realStorage(tab, base);
        seen = { energyShook, energyBefore, before, afterStorage, freshRise, visitRise, freshSpy, entry, after, onStreet, leftOnStreet, visitSite: site.slice(siteBeforeVisit), visitWire: wire.slice(wireBeforeVisit), errors };
        await ctx.close();
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }

    const { energyShook, energyBefore, before, afterStorage, freshRise, visitRise, freshSpy, entry, after, onStreet, leftOnStreet, visitSite, visitWire } = seen;
    console.log(JSON.stringify({ freshRise, visitRise, entry, after, onStreet, leftOnStreet, visitSite, visitWire, sockets }, null, 1));
    // The fixed classic jump, fresh or visiting (142.5 px stepped; a frame's sampling either side).
    assert.ok(Math.abs(freshRise - 142.5) <= 4, `a fresh character's jump on the map rises ${freshRise} px`);
    assert.ok(Math.abs(visitRise - 142.5) <= 4, `a visiting character's jump rises ${visitRise} px`);
    // The character came in, and the page says it is a visit.
    assert.equal(entry.visit, 'on');
    assert.equal(entry.currants, CURRANTS, 'the online save seeded the practice copy');
    assert.match(entry.banner, new RegExp(`You're visiting as ${NAME}\\. Nothing here is saved to your character\\.`));
    assert.equal(entry.badge, '', 'the banner says it, so the practice badge goes');
    assert.equal(after.practice, true);
    // It played: quoins, energy, a drop and a pickup.
    assert.match(after.quoin, /^xp:/);
    assert.equal(after.butter, 1, 'the milk was shaken into butter');
    assert.equal(energyShook, energyBefore - 2, `the shake used 2 energy (${energyBefore} -> ${energyShook})`);
    assert.equal(onStreet, 1, 'the plank lay on the street');
    assert.equal(leftOnStreet, 0, 'and was picked up again');
    // Nothing went back: no write in the page or on the wire, no socket, only the four reads.
    assert.deepEqual(freshSpy, []);
    assert.deepEqual(after.spy, []);
    assert.deepEqual(visitWire, []);
    assert.deepEqual(sockets, []);
    assert.deepEqual([...new Set(visitSite)].sort(), [
      'GET /wp-admin/admin-ajax.php?action=rest-nonce',
      'GET /wp-json/groddle/v1/me',
      `GET /wp-json/groddle/v1/maps/drafts/${MAP_DRAFT_ID}/play`,
      'GET /wp-json/groddle/v1/save?peek=1',
    ].sort());
    // The browser's own solo save, every key, unchanged.
    assert.deepEqual(afterStorage, before);
  });
});

/** The site's shell for /maps/make/ (AdminBuilderPage::shell, player mode), with the game's files. */
const SHELL = `<!DOCTYPE html><html lang="en-US"><head><meta charset="UTF-8" /><base href="/" />
<meta name="viewport" content="width=device-width, initial-scale=1" /><title>Map maker</title>
<link rel="stylesheet" href="/restoration/restoration.css" /><link rel="stylesheet" href="/css/builder.css" />
<script src="/vendor/pixi/pixi-8.23.0.min.js"></script><script src="/js/data-versions.js"></script><script src="/js/data-urls.js"></script>
<script type="module" src="/js/builder/editor.js"></script></head>
<body class="notes builder-page builder-page-player"><main class="builder" id="builder" data-builder data-builder-mode="player" aria-label="Map maker">
<p class="builder-loading" data-builder-loading role="status">Loading the map maker</p></main></body></html>`;

describe('community maps: the map maker offers Play as <character> and Fresh character', { skip: !chromium && 'no playwright' }, () => {
  it('labels the bar\'s Play and each shared map\'s Play with the character, a fresh copy beside each', { timeout: 1_900_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    let seen;
    try {
      const chrome = await openBrowser({ label: 'map visit maker', waitMs: 1_800_000 });
      try {
        const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
        await ctx.route(/\/(wp-json|wp-admin|maps\/make)\//, (route) => {
          const url = new URL(route.request().url());
          const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
          if (url.pathname === '/wp-admin/admin-ajax.php') return route.fulfill({ status: 200, body: '0123456789' });
          if (url.pathname === '/maps/make/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: SHELL });
          const path = url.pathname.replace(/^\/wp-json\/groddle\/v1\//, '');
          if (path === 'me') return json({ signedIn: true, player: { id: 77, name: NAME } });
          if (path === 'maps/me') return json({ enabled: true, allowed: true, reason: null, drafts: [], maxDrafts: 5, limits: {}, hubId: '899' });
          if (path === 'maps/drafts') return json({ drafts: [], maxDrafts: 5 });
          if (path === 'maps/shared') return json({ maps: [{ id: MAP_DRAFT_ID, title: 'Mossy Hollow', author: { id: 7, name: 'Zz Ada' }, basedOn: null, streets: [{ key: 'lane' }], updatedAt: '2026-11-29T10:00:00Z' }] });
          return json({ code: 'rest_no_route', message: 'No route.', data: { status: 404 } }, 404);
        });
        const tab = await ctx.newPage();
        await tab.goto(`${base}/maps/make/`);
        await tab.waitForFunction(() => document.querySelector('[data-builder]')?.dataset.ready === '1', null, { timeout: 120_000 });
        await tab.waitForFunction(() => document.querySelector('[data-builder-play]')?.dataset.builderPlayAs, null, { timeout: 30_000 });
        await tab.locator('[data-builder-shared-open]').click();
        await tab.waitForSelector(`[data-builder-shared-dialog] [data-map="${MAP_DRAFT_ID}"] [data-play-as]`, { timeout: 30_000 });
        seen = await tab.evaluate((id) => {
          const row = document.querySelector(`[data-builder-shared-dialog] [data-map="${id}"]`);
          const play = document.querySelector('[data-builder-play]');
          const fresh = document.querySelector('[data-builder-play-fresh]');
          return {
            play: play.textContent, freshText: fresh?.textContent || '', freshDisabled: fresh?.disabled, playDisabled: play.disabled,
            asText: row.querySelector('[data-play-as]').textContent, asHref: row.querySelector('[data-play-as]').getAttribute('href'),
            freshRow: row.querySelector('[data-builder-shared-fresh]').getAttribute('href'),
          };
        }, MAP_DRAFT_ID);
        await ctx.close();
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }
    assert.equal(seen.play, `Play as ${NAME}`);
    assert.equal(seen.freshText, 'Fresh character');
    assert.equal(seen.freshDisabled, seen.playDisabled, 'Fresh character opens exactly when Play does');
    assert.equal(seen.asText, `Play as ${NAME}`);
    assert.equal(seen.asHref, `/play/?mapdraft=${MAP_DRAFT_ID}&as=online`);
    assert.equal(seen.freshRow, `/play/?mapdraft=${MAP_DRAFT_ID}`);
  });
});
