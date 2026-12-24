/**
 * #1551 picks in a browser (ours): the map maker's Walk in the player's own look, and the Propose
 * for Ur button, against a site answered here as src/PlayerMaps.php's header says (the site's own
 * half runs in tests/map-propose-ur-site.test.js).
 *
 * - Signed in: me/look answers a look (a viking hat, a rain coat, red hair); Walk paints it
 *   (walk.state().look 'online', ownLook true). Signed out with a solo look in this browser: 'solo'.
 *   Neither: the default's prebaked sheets ('default', ownLook false).
 * - The map is shared: "Propose for Ur" shows beside "Shared with testers"; pressing it posts
 *   propose and the button then says "Proposed for Ur".
 *
 * Screenshots: shots/walk-own-look-1551/. Run: GRODDLE_BROWSER_LOCK=... node --test --test-concurrency=1 tests/walk-own-look-1551-play.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { communityMapZone, MAP_DRAFT_ID } from './fixtures/builder/community-map.mjs';
import { applyOps } from '../public/js/builder/ops.js?v=92a19cee';
import { PLAYER_LIMITS } from '../public/js/builder/limits.js?v=05ead113';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const SHOTS = join(root, 'shots/walk-own-look-1551');
const LOOK = JSON.stringify({ bodyStyle: 'vector', v: 2, vector: { outfit: { hat: 'viking', coat: 'rain_coat', hair: 'mohawk' }, hairTint: 'd02020', skinTint: '8a5a3c' } });
const SOLO = JSON.stringify({ bodyStyle: 'vector', v: 2, vector: { outfit: { hat: 'party_hat', shirt: 'hawaiian_shirt' } } });

const SHELL = `<!DOCTYPE html><html lang="en-US"><head><meta charset="UTF-8" /><base href="/" />
<meta name="viewport" content="width=device-width, initial-scale=1" /><title>Map maker</title>
<link rel="stylesheet" href="/restoration/restoration.css" /><link rel="stylesheet" href="/site/site-nav.css" />
<link rel="stylesheet" href="/css/builder.css" />
<script src="/vendor/pixi/pixi-8.23.0.min.js"></script><script src="/js/data-versions.js"></script><script src="/js/data-urls.js"></script>
<script type="module" src="/js/builder/editor.js"></script></head>
<body class="notes builder-page builder-page-player"><main class="builder" id="builder" data-builder data-builder-mode="player" aria-label="Map maker">
<p class="builder-loading" data-builder-loading role="status">Loading the map maker</p></main></body></html>`;

function makeSite({ look }) {
  const zone = communityMapZone();
  zone.rev = 3;
  const s = { zone, shared: true, ur: null, calls: [] };
  const row = () => ({ id: MAP_DRAFT_ID, title: s.zone.title, rev: s.zone.rev, state: 'draft', streets: s.zone.streets.map((r) => ({ key: r.key, tsid: r.street.tsid, label: r.street.label })), hub: s.zone.hub, owner: 7, basedOn: null, shared: s.shared, updatedAt: '2026-12-18 10:00:00', ur: { state: s.ur, proposedAt: s.ur ? '2026-12-18T10:00:00Z' : null, decidedAt: null } });
  const json = (status, body, headers = {}) => ({ status, contentType: 'application/json', headers: { 'Cache-Control': 'no-store', ...headers }, body: JSON.stringify(body) });
  const no = (status, code, message) => json(status, { code, message, data: { status } });
  s.answer = (method, path, body) => {
    s.calls.push(`${method} ${path}`);
    if (path === 'me') return json(200, look.signedIn ? { signedIn: true, player: { id: 7, name: 'Zz Ada' } } : { signedIn: false, player: null });
    if (path === 'me/look') return json(200, look);
    if (path === 'maps/me') return json(200, { enabled: true, allowed: true, reason: null, drafts: [row()], maxDrafts: 5, limits: PLAYER_LIMITS, hubId: '899' });
    if (path === 'maps/drafts' && method === 'GET') return json(200, { drafts: [row()], maxDrafts: 5 });
    if (path === 'maps/shared') return json(200, { maps: [] });
    if (path === 'maps/keys') return json(200, { keys: [], active: null });
    const m = /^maps\/drafts\/([a-z0-9-]+)(?:\/(ops|art|propose|withdraw))?$/.exec(path);
    if (!m || m[1] !== MAP_DRAFT_ID) return no(404, 'rest_no_route', 'No route.');
    const sub = m[2] || '';
    if (sub === '' && method === 'GET') return json(200, s.zone, { ETag: `"${s.zone.rev}"` });
    if (sub === 'ops') { applyOps(s.zone, body.ops); s.zone.rev += 1; return json(200, { rev: s.zone.rev, changed: [] }, { ETag: `"${s.zone.rev}"` }); }
    if (sub === 'art') return json(200, { art: [], usage: { pieces: 0, bytes: 0 }, artPieces: 40, artMB: 16 });
    if (sub === 'propose') { s.ur = 'proposed'; return json(200, { id: MAP_DRAFT_ID, ur: row().ur }); }
    if (sub === 'withdraw') { s.ur = null; return json(200, { id: MAP_DRAFT_ID, ur: row().ur }); }
    return no(404, 'rest_no_route', 'No route.');
  };
  return s;
}

async function siteFor(ctx, site) {
  await ctx.route(/\/(wp-json|wp-admin|maps\/make)\//, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === '/wp-admin/admin-ajax.php') return route.fulfill({ status: 200, body: url.searchParams.get('action') === 'rest-nonce' ? '0123456789' : '{}' });
    if (url.pathname === '/maps/make/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: SHELL });
    const path = url.pathname.replace(/^\/wp-json\/groddle\/v1\//, '');
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    return route.fulfill(site.answer(req.method(), path, body));
  });
}

async function walkIn(page, base, { solo = null, shot = '' } = {}) {
  if (solo) await page.addInitScript((v) => localStorage.setItem('groddle.avatar.appearance.v1', v), solo);
  await page.goto(`${base}/maps/make/?draft=${MAP_DRAFT_ID}`);
  await page.waitForFunction(() => document.querySelector('[data-builder]')?.dataset.ready === '1' && window.groddleBuilderQA?.state().draft, null, { timeout: 120_000 });
  await page.locator('[data-builder-walk-toggle]').click();
  await page.waitForFunction(() => { const w = window.groddleBuilderQA.walk(); return w.active && w.look !== ''; }, null, { timeout: 60_000 });
  // The look paints in slices after it is read: give it time, then let the walker settle on the floor.
  await page.waitForFunction(() => { const w = window.groddleBuilderQA.walk(); return w.look === 'default' || w.ownLook; }, null, { timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const state = await page.evaluate(() => window.groddleBuilderQA.walk());
  if (shot) await page.screenshot({ path: join(SHOTS, shot) });
  return state;
}

describe('#1551: Walk in your own look and Propose for Ur, in the map maker', { skip: !chromium && 'no playwright' }, () => {
  it('walks as the player\'s own look (online, solo, default) and proposes a shared map', { timeout: 900_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    mkdirSync(SHOTS, { recursive: true });
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const errors = [];
    try {
      const chrome = await openBrowser({ label: 'walk own look 1551', waitMs: 600_000 });
      try {
        // —— Signed in: the online look, and Propose for Ur ——
        const site = makeSite({ look: { signedIn: true, appearance: LOOK, patchHoodie: false } });
        const a = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
        await siteFor(a, site);
        const page = await a.newPage();
        page.on('pageerror', (e) => errors.push(`${e}`));
        const btn = page.locator('[data-builder-propose]');
        await page.goto(`${base}/maps/make/?draft=${MAP_DRAFT_ID}`);
        await page.waitForFunction(() => document.querySelector('[data-builder]')?.dataset.ready === '1' && window.groddleBuilderQA?.state().draft, null, { timeout: 120_000 });
        await btn.waitFor({ state: 'visible', timeout: 30_000 });
        const before = await btn.evaluate((b) => ({ text: b.textContent, pressed: b.getAttribute('aria-pressed'), action: b.dataset.action, afterShare: b.previousElementSibling?.matches('[data-builder-versions], [data-builder-share]') }));
        assert.deepEqual(before, { text: 'Propose for Ur', pressed: 'false', action: 'propose', afterShare: true });
        await page.screenshot({ path: join(SHOTS, 'propose-button.png') });
        await btn.click();
        await page.waitForFunction(() => document.querySelector('[data-builder-propose]')?.textContent === 'Proposed for Ur', null, { timeout: 30_000 });
        assert.ok(site.calls.includes(`POST maps/drafts/${MAP_DRAFT_ID}/propose`), site.calls.join('\n'));
        assert.equal(await btn.getAttribute('aria-pressed'), 'true');
        await page.screenshot({ path: join(SHOTS, 'proposed.png') });

        await page.evaluate(() => { for (const n of document.querySelectorAll('.builder-note')) n.hidden = true; });
        await page.locator('[data-builder-walk-toggle]').click();
        await page.waitForFunction(() => window.groddleBuilderQA.walk().ownLook === true, null, { timeout: 90_000 });
        await page.waitForTimeout(1200);
        const online = await page.evaluate(() => window.groddleBuilderQA.walk());
        await page.screenshot({ path: join(SHOTS, 'walk-online-look.png') });
        assert.equal(online.look, 'online');
        assert.equal(online.ownLook, true);
        assert.ok(site.calls.includes('GET me/look'), 'the look route, never the save');
        assert.ok(!site.calls.some((c) => /\bsave\b/.test(c)), site.calls.join('\n'));
        await a.close();

        // —— Signed out with a solo look in this browser ——
        const b = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
        await siteFor(b, makeSite({ look: { signedIn: false, appearance: null, patchHoodie: false } }));
        const soloPage = await b.newPage();
        soloPage.on('pageerror', (e) => errors.push(`${e}`));
        const solo = await walkIn(soloPage, base, { solo: SOLO, shot: 'walk-solo-look.png' });
        assert.equal(solo.look, 'solo');
        assert.equal(solo.ownLook, true);
        await b.close();

        // —— Neither: the default look's own sheets ——
        const c = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
        await siteFor(c, makeSite({ look: { signedIn: false, appearance: null, patchHoodie: false } }));
        const plain = await c.newPage();
        plain.on('pageerror', (e) => errors.push(`${e}`));
        const none = await walkIn(plain, base, { shot: 'walk-default-look.png' });
        assert.equal(none.look, 'default');
        assert.equal(none.ownLook, false);
        await c.close();
      } finally {
        await chrome.close();
      }
    } finally {
      server.close();
    }
    assert.deepEqual(errors, []);
  });
});
