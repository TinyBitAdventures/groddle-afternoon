/**
 * COMMUNITY MAPS: a visit as the online character, against the real Minn site (scratchpad
 * maps-visit.md; Austin 2026-11-29: visit only). Opt-in, because it makes one throwaway player on
 * groddle.localhost and removes it (and every row keyed to it) at the end:
 *
 *   GRODDLE_LIVE=1 GRODDLE_BROWSER_LOCK=<lock> node --test tests/map-visit-live.test.js
 *
 * 1. A throwaway zz-smoke-<stamp>-a@groddle.localhost signs up (the site's instant sign-up) and
 *    its online save is written once (setup, before the visit).
 * 2. The save is read raw (GET groddle/v1/save?peek=1): its version and every byte.
 * 3. The game from this checkout (public/, routed into the page under https://groddle.localhost) opens
 *    /play/?mapdraft=<id>&street=lane&as=online with that player's real session: the character's
 *    reads go to the real site. The map's play bundle is the Mossy Hollow fixture, routed in, unless
 *    the site answers GRODDLE_MAP_ID's real play route (a site with PlayerMaps live and the player a
 *    tester). The player picks up quoins, shakes milk into butter (energy), drops a plank and picks
 *    it up again; a spy fails on any non-GET to the site and any WebSocket.
 * 4. The save read again is byte-identical, same version, same updatedAt.
 *
 * The real shared-map route (landing lane land084): GRODDLE_MAP_ID=<a map shared with testers>
 * GRODDLE_MAP_STREET=<its street key> GRODDLE_MAP_TESTER=1 puts the throwaway on groddle_maps_testers
 * for the run (the option is put back as it was, whatever happens) and fails if the play bundle had to
 * be routed in, so the visit plays the site's own map, art and all.
 *
 * GRODDLE_URL and GRODDLE_ROOT (the Minn webroot, for WP-CLI) default to the local Cove site.
 * Never users 1 or 54; never live.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { communityMapZone, playBundle, MAP_DRAFT_ID } from './fixtures/builder/community-map.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(root, 'public');
const LIVE = process.env.GRODDLE_LIVE === '1';
const SITE = (process.env.GRODDLE_URL || 'https://groddle.localhost').replace(/\/$/, '');
const WP_ROOT = process.env.GRODDLE_ROOT || join(homedir(), 'Cove/Sites/groddle.localhost/public');
const LANE = 'GZ0000000000001';
const MAP = process.env.GRODDLE_MAP_ID || MAP_DRAFT_ID;
const STREET = process.env.GRODDLE_MAP_STREET || 'lane';
const AS_TESTER = process.env.GRODDLE_MAP_TESTER === '1';
let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const q = (sql) => execFileSync('wp', ['db', 'query', '--skip-column-names'], { cwd: WP_ROOT, input: sql, encoding: 'utf8', timeout: 120000 }).trim();

/** The file in this checkout's public/ a game address names, or null (then the real site answers). */
function gameFile(pathname) {
  if (/^\/(wp-json|wp-admin|ws|minn-admin|maps)(\/|$)/.test(pathname)) return null;
  let file = normalize(join(PUBLIC, decodeURIComponent(pathname)));
  if (!file.startsWith(PUBLIC)) return null;
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  return existsSync(file) && statSync(file).isFile() ? file : null;
}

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

describe('community maps: a visit leaves the real online save byte-identical (groddle.localhost)', { skip: (!LIVE && 'set GRODDLE_LIVE=1') || (!chromium && 'no playwright') }, () => {
  it('visits a map as a throwaway\'s online character and writes nothing back', { timeout: 1_800_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { runCleanup, throwawayPattern } = await import('../tools/qa/smoke-cleanup.mjs');
    // The smoke check's throwaway pattern, so its guarded cleanup removes exactly this run's player.
    const stamp = String(Date.now()).slice(-10);
    const { like, re, email: emailFor } = throwawayPattern('local', stamp);
    const email = emailFor('a');
    const name = `Zz Visit ${stamp.slice(-4)}`;
    const minId = Number(q('SELECT MAX(ID) FROM wp_users'));
    assert.ok(minId >= 54);
    let made = 0;
    let seen;
    let testersBefore = null;
    const chrome = await openBrowser({ online: true, label: 'map visit live', waitMs: 1_500_000 });
    try {
      const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 }, ignoreHTTPSErrors: true });
      // 1. The throwaway and its online save (setup: the only writes, before the visit).
      const signup = await ctx.request.post(`${SITE}/wp-json/groddle/v1/players`, { data: { email, password: `pw-${stamp}-visit`, name }, timeout: 120000 });
      const signed = await signup.json().catch(() => null);
      assert.equal(signup.status(), 201, JSON.stringify(signed));
      made = Number(signed.player?.id);
      assert.ok(made > minId && made !== 1 && made !== 54);
      if (AS_TESTER) {
        testersBefore = execFileSync('wp', ['option', 'get', 'groddle_maps_testers'], { cwd: WP_ROOT, encoding: 'utf8' }).trim();
        execFileSync('wp', ['option', 'update', 'groddle_maps_testers', `${testersBefore},${made}`], { cwd: WP_ROOT, encoding: 'utf8' });
      }
      const nonce = async () => (await (await ctx.request.get(`${SITE}/wp-admin/admin-ajax.php?action=rest-nonce`)).text()).trim();
      const n0 = await nonce();
      const playerState = JSON.stringify({ v: 7, savedAt: Date.now(), player: { level: 3, xp: 900, imagination: 900, currants: 777, energy: 61, mood: 44, energyMax: 100 }, inventory: {} });
      const put = await ctx.request.put(`${SITE}/wp-json/groddle/v1/save`, { headers: { 'X-WP-Nonce': n0 }, data: { version: 0, data: { kind: 'groddle-multiplayer', format: 1, entries: { playerState, location: JSON.stringify({ tsid: 'GIF1G7Q75312T8B', x: 1200, y: 900 }) } } } });
      assert.ok(put.ok(), `seed the save: ${put.status()} ${await put.text()}`);
      // 2. The save, raw.
      const peek = async () => {
        const r = await ctx.request.get(`${SITE}/wp-json/groddle/v1/save?peek=1`, { headers: { 'X-WP-Nonce': await nonce() } });
        assert.equal(r.status(), 200);
        return r.text();
      };
      const before = await peek();
      const beforeRow = q(`SELECT version, updated_at, writer, seq, MD5(data) FROM wp_groddle_mp_saves WHERE user_id = ${made}`);

      // 3. The visit, the game from this checkout.
      const realPlay = await ctx.request.get(`${SITE}/wp-json/groddle/v1/maps/drafts/${MAP}/play`, { headers: { 'X-WP-Nonce': await nonce() } });
      const mocked = !realPlay.ok();
      if (process.env.GRODDLE_MAP_ID) assert.equal(mocked, false, `the real play route answered ${realPlay.status()}`);
      const bundle = playBundle(communityMapZone({ quoins: 30 }));
      const site = [];
      const wire = [];
      const sockets = [];
      await ctx.addInitScript(spyScript);
      ctx.on('request', (r) => {
        const url = new URL(r.url());
        if (url.origin === SITE && r.method() !== 'GET') wire.push(`${r.method()} ${url.pathname}${url.search}`);
        if (url.origin === SITE && /^\/(wp-json|wp-admin)\//.test(url.pathname)) site.push(`${r.method()} ${url.pathname}${url.search}`);
      });
      await ctx.route(`${SITE}/**`, async (route) => {
        const url = new URL(route.request().url());
        if (mocked && route.request().method() === 'GET' && url.pathname === `/wp-json/groddle/v1/maps/drafts/${MAP}/play`) {
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(bundle) });
        }
        const file = gameFile(url.pathname);
        return file ? route.fulfill({ path: file }) : route.continue();
      });
      const tab = await ctx.newPage();
      tab.on('websocket', (ws) => sockets.push(ws.url()));
      const errors = [];
      tab.on('pageerror', (e) => errors.push(String(e)));
      await tab.goto(`${SITE}/play/?mapdraft=${MAP}&street=${STREET}&as=online&autostart=1&hstip=0&questoffer=off&quoindemo=xp&quoincollect=1`);
      await tab.waitForFunction((want) => {
        const s = window.groddleQA?.snapshot?.();
        return s?.street && (!want || s.street.tsid === want) && document.getElementById('overlay')?.classList.contains('hidden');
      }, mocked ? LANE : null, { timeout: 120_000 });
      const entry = await tab.evaluate(() => ({
        visit: document.documentElement.dataset.mapVisit || '',
        banner: document.getElementById('draft-banner')?.textContent || '',
        currants: JSON.parse(sessionStorage.getItem('groddle-practice:map:groddle_player_state_v1') || 'null')?.player?.currants,
        energy: window.groddleQA.snapshot().player.energy,
      }));
      await tab.waitForFunction(() => Boolean(document.querySelector('canvas')?.dataset.quoinLast), null, { timeout: 30_000 });
      await tab.evaluate(() => {
        for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click();
        window.groddlePack.grant('plank', 2);
        window.groddlePack.grant('milk_butterfly', 1);
        const find = () => document.querySelector('.pack-slot[data-tsid="milk_butterfly"]');
        if (!find()) for (const b of document.querySelectorAll('.pack-slot[data-pack-bag]')) { b.click(); if (find()) break; b.click(); }
        find()?.click();
      });
      const energyBefore = await tab.evaluate(() => window.groddleQA.snapshot().player.energy);
      await tab.click('#pack-popover [data-feature-pack-verb^="shake"]');
      await tab.waitForTimeout(1500);
      const energyShook = await tab.evaluate(() => window.groddleQA.snapshot().player.energy);
      await tab.keyboard.press('Escape');
      await tab.evaluate(() => {
        const find = () => document.querySelector('.pack-slot[data-tsid="plank"]');
        if (!find()) for (const b of document.querySelectorAll('.pack-slot[data-pack-bag]')) { b.click(); if (find()) break; b.click(); }
        find()?.click();
      });
      await tab.click('#pack-popover [data-pack-drop]');
      const confirm = tab.locator('#pack-popover [data-pack-drop-confirm]');
      if (await confirm.count()) await confirm.click();
      await tab.waitForTimeout(800);
      const planks = () => tab.evaluate(() => window.groddleQA.snapshot().interactables.filter((i) => i.classId === 'dropped_item' && /Plank/.test(i.label)).length);
      await tab.waitForFunction(() => window.groddleQA.snapshot().interactables.some((i) => i.classId === 'dropped_item' && /Plank/.test(i.label)), null, { timeout: 8000 }).catch(() => {});
      const onStreet = await planks();
      // Pick it up as a player does: E at the feet, Pick up (a try or two: E may first take another target).
      for (let i = 0; i < 3 && (await planks()) > 0; i += 1) {
        await tab.keyboard.press('Escape');
        await tab.locator('canvas').first().focus().catch(() => {});
        await tab.keyboard.press('e');
        await tab.waitForTimeout(600);
        const pick = tab.locator('#verb-menu button, #verb-menu [role="menuitem"]').filter({ hasText: /Pick up/i }).first();
        if (await pick.count()) await pick.click();
        await tab.waitForFunction(() => !window.groddleQA.snapshot().interactables.some((i) => i.classId === 'dropped_item' && /Plank/.test(i.label)), null, { timeout: 5000 }).catch(() => {});
      }
      const leftOnStreet = await planks();
      // Walk the lane (more quoins).
      await tab.locator('canvas').first().focus().catch(() => {});
      await tab.keyboard.down('d');
      await tab.waitForTimeout(3000);
      await tab.keyboard.up('d');
      // Leave the map (the tab closes), wait for anything late, then read the save again.
      const after = await tab.evaluate(() => ({ spy: window.__visitSpy, quoin: document.querySelector('canvas')?.dataset.quoinLast || '', energy: window.groddleQA.snapshot().player.energy, butter: window.groddlePack.counts().butterfly_butter || 0 }));
      await tab.close();
      await new Promise((r) => setTimeout(r, 3000));
      // 4. The save, raw, again (read outside the spy, as the setup was).
      const afterSave = await peek();
      const afterRow = q(`SELECT version, updated_at, writer, seq, MD5(data) FROM wp_groddle_mp_saves WHERE user_id = ${made}`);
      seen = { mocked, before, afterSave, beforeRow, afterRow, entry, energyBefore, energyShook, after, onStreet, leftOnStreet, site: [...new Set(site)], wire, sockets, errors };
      await ctx.close();
    } finally {
      await chrome.close();
      if (testersBefore !== null) execFileSync('wp', ['option', 'update', 'groddle_maps_testers', testersBefore], { cwd: WP_ROOT, encoding: 'utf8' });
      // The throwaway and every row keyed to it.
      const r = runCleanup(q, { like, re, minId, knownIds: made ? [made] : [] });
      console.log(`cleanup: ids ${JSON.stringify(r.ids)}, left ${JSON.stringify(r.left)}`);
      assert.equal(r.left.total, 0, 'nothing of the throwaway is left');
    }

    const { mocked, before, afterSave, beforeRow, afterRow, entry, energyBefore, energyShook, after, onStreet, leftOnStreet, site, wire, sockets } = seen;
    console.log(JSON.stringify({ mocked, beforeRow, afterRow, entry, energyBefore, after, onStreet, leftOnStreet, site, wire, sockets }, null, 1));
    assert.equal(entry.visit, 'on');
    // The stored save (after the site's ledger looked at the setup write) is what the visit brought in.
    const stored = JSON.parse(JSON.parse(before).data.entries.playerState);
    assert.equal(entry.currants, stored.player.currants, 'the real online save seeded the visit');
    assert.match(entry.banner, new RegExp(`You're visiting as ${name}\\. Nothing here is saved to your character\\.`));
    assert.match(after.quoin, /^[a-z]+:\d/);
    assert.equal(after.butter, 1);
    assert.equal(energyShook, energyBefore - 2, `the shake used 2 energy (${energyBefore} -> ${energyShook})`);
    assert.equal(onStreet, 1);
    assert.equal(leftOnStreet, 0);
    assert.deepEqual(after.spy, []);
    assert.deepEqual(wire, []);
    assert.deepEqual(sockets, []);
    for (const call of site) assert.match(call, /^GET /, call);
    assert.ok(site.includes('GET /wp-json/groddle/v1/save?peek=1'));
    // The online save, every byte, and its row (version, updated_at, writer claim) unchanged.
    assert.equal(afterSave, before);
    assert.equal(afterRow, beforeRow);
  });
});
