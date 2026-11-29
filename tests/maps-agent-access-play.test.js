/**
 * COMMUNITY MAPS, agent access (scratchpad maps-agent-keys.md): the map maker's Agent access panel
 * in a browser (js/builder/editor-agent-access.js), against a site that answers as
 * groddle-afternoon-site src/MapKeys.php documents (mocked here):
 *
 *   no key yet -> Make a key -> the key shown once, Copy puts it on the clipboard -> closing the
 *   panel drops it from the page -> open again: made today, never used, "Make a new key" ->
 *   a new key (after the confirm) replaces the old one -> Revoke -> no key.
 *
 * At the player's screen sizes, a desktop (1280 x 800) and a phone (390 x 844): the panel fits the
 * screen and the key field and Copy stay on it. Screenshots in shots/maps-agent-access/.
 * Serves this checkout's public/ (tools/qa/serve.mjs); one Chrome behind the browser lock
 * (GRODDLE_BROWSER_LOCK). Run: node --test tests/maps-agent-access-play.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLAYER_LIMITS } from '../public/js/builder/limits.js?v=f8eb9de1';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }
const SHOTS = join(root, 'shots/maps-agent-access');

/** The site's shell for /maps/make/ (AdminBuilderPage::shell, player mode), with the game's files. */
const SHELL = `<!DOCTYPE html><html lang="en-US"><head><meta charset="UTF-8" /><base href="/" />
<meta name="viewport" content="width=device-width, initial-scale=1" /><title>Map maker</title>
<link rel="stylesheet" href="/restoration/restoration.css" /><link rel="stylesheet" href="/site/site-nav.css" />
<link rel="stylesheet" href="/css/builder.css" />
<script src="/vendor/pixi/pixi-8.23.0.min.js"></script><script src="/js/data-versions.js"></script><script src="/js/data-urls.js"></script>
<script type="module" src="/js/builder/editor.js"></script></head>
<body class="notes builder-page builder-page-player"><main class="builder" id="builder" data-builder data-builder-mode="player" aria-label="Map maker">
<p class="builder-loading" data-builder-loading role="status">Loading the map maker</p></main></body></html>`;

/** The key routes as MapKeys documents them, and the maker's own routes a page with no map needs. */
function makeSite() {
  const s = { keys: [], calls: [], n: 0 };
  const json = (status, body) => ({ status, contentType: 'application/json', headers: { 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
  const active = () => s.keys.find((k) => k.state === 'active') || null;
  s.answer = (method, path, auth) => {
    s.calls.push(`${method} ${path}${auth ? ' (bearer)' : ''}`);
    if (path === 'maps/me') return json(200, { enabled: true, allowed: true, reason: null, drafts: [], maxDrafts: 5, limits: PLAYER_LIMITS, hubId: '899' });
    if (path === 'maps/drafts') return json(200, { drafts: [], maxDrafts: 5 });
    if (path === 'maps/shared') return json(200, { maps: [] });
    if (path === 'maps/keys' && method === 'GET') return json(200, { keys: [...s.keys].reverse(), active: active() });
    if (path === 'maps/keys' && method === 'POST') {
      const revoked = [];
      for (const k of s.keys) if (k.state === 'active') { k.state = 'revoked'; k.revokedAt = new Date().toISOString(); revoked.push(k.id); }
      s.n += 1;
      const id = `${'0'.repeat(15)}${s.n}`;
      const key = { id, createdAt: new Date().toISOString(), lastUsedAt: null, revokedAt: null, state: 'active' };
      s.keys.push(key);
      return json(201, { key, token: `gmk_${id}_${String(s.n).repeat(43).slice(0, 43)}`, revoked });
    }
    const rv = /^maps\/keys\/([0-9a-f]{16})\/revoke$/.exec(path);
    if (rv && method === 'POST') {
      const k = s.keys.find((x) => x.id === rv[1]);
      if (!k) return json(404, { code: 'maps_key_not_found', message: 'No such key.', data: { status: 404 } });
      k.state = 'revoked';
      k.revokedAt = new Date().toISOString();
      return json(200, { id: k.id, state: 'revoked', revokedAt: k.revokedAt });
    }
    return json(404, { code: 'rest_no_route', message: 'No route.', data: { status: 404 } });
  };
  return s;
}

describe('the map maker\'s Agent access panel: make a key, shown once, copy, renew, revoke', { skip: !chromium && 'no playwright' }, () => {
  it('works at desktop and phone sizes', { timeout: 1_800_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    mkdirSync(SHOTS, { recursive: true });
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const errors = [];
    const seen = {};
    try {
      const chrome = await openBrowser({ label: 'maps agent access', waitMs: 1_500_000 });
      try {
        for (const size of [{ name: 'desktop', width: 1280, height: 800 }, { name: 'phone', width: 390, height: 844 }]) {
          const site = makeSite();
          const ctx = await chrome.browser.newContext({ viewport: { width: size.width, height: size.height } });
          await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
          await ctx.route(/\/(wp-json|wp-admin|maps\/make)\//, async (route) => {
            const req = route.request();
            const url = new URL(req.url());
            if (url.pathname === '/wp-admin/admin-ajax.php') return route.fulfill({ status: 200, body: url.searchParams.get('action') === 'rest-nonce' ? '0123456789' : '{}' });
            if (url.pathname === '/maps/make/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: SHELL });
            return route.fulfill(site.answer(req.method(), url.pathname.replace(/^\/wp-json\/groddle\/v1\//, ''), Boolean(req.headers().authorization)));
          });
          const page = await ctx.newPage();
          page.on('pageerror', (e) => errors.push(`${size.name}: ${e}`));
          await page.goto(`${base}/maps/make/`);
          await page.waitForFunction(() => document.querySelector('[data-builder]')?.dataset.ready === '1', null, { timeout: 120_000 });
          const open = page.locator('[data-builder-agent-open]');
          await open.click();
          const dialog = page.locator('[data-builder-agent-dialog]');
          await dialog.waitFor({ state: 'visible' });
          await page.waitForFunction(() => /No key yet/.test(document.querySelector('[data-builder-agent-status]')?.textContent || ''));
          const r = {};
          r.empty = { make: await page.locator('[data-builder-agent-make]').textContent(), revokeHidden: await page.locator('[data-builder-agent-revoke]').isHidden(), readme: await page.locator('[data-builder-agent-readme]').getAttribute('href') };
          // Make a key: shown once, with Copy.
          await page.locator('[data-builder-agent-make]').click();
          const token = page.locator('[data-builder-agent-token]');
          await token.waitFor({ state: 'visible' });
          r.token = await token.inputValue();
          await page.screenshot({ path: join(SHOTS, `key-shown-${size.name}.png`) });
          r.fits = await page.evaluate(() => {
            const box = (sel) => document.querySelector(sel).getBoundingClientRect();
            const d = box('[data-builder-agent-dialog]');
            const t = box('[data-builder-agent-token]');
            const c = box('[data-builder-agent-copy]');
            return { left: d.left >= 0, right: d.right <= innerWidth, token: t.width >= 120 && t.right <= innerWidth, copy: c.right <= innerWidth && c.left >= 0 };
          });
          await page.locator('[data-builder-agent-copy]').click();
          r.clip = await page.evaluate(() => navigator.clipboard.readText());
          r.status = await page.locator('[data-builder-agent-status]').textContent();
          // Closing the panel drops the key from the page.
          await dialog.locator('button', { hasText: 'Close' }).click();
          r.afterClose = await page.evaluate(() => ({ value: document.querySelector('[data-builder-agent-token]').value, hidden: document.querySelector('[data-builder-agent-new]').hidden, inPage: document.documentElement.outerHTML.includes('gmk_') }));
          // Open again: made today, never used; a new key replaces it after the confirm.
          await open.click();
          await page.waitForFunction(() => /Made .*Never used yet/.test(document.querySelector('[data-builder-agent-status]')?.textContent || ''));
          r.again = { status: await page.locator('[data-builder-agent-status]').textContent(), make: await page.locator('[data-builder-agent-make]').textContent(), tokenHidden: await page.locator('[data-builder-agent-new]').isHidden() };
          const confirms = [];
          page.on('dialog', (d) => { confirms.push(d.message()); d.accept(); });
          await page.locator('[data-builder-agent-make]').click();
          await page.waitForFunction((old) => { const v = document.querySelector('[data-builder-agent-token]').value; return v && v !== old; }, r.token);
          r.renewed = { token: await token.inputValue(), keys: site.keys.map((k) => k.state) };
          // Revoke.
          await page.locator('[data-builder-agent-revoke]').click();
          await page.waitForFunction(() => /No key yet/.test(document.querySelector('[data-builder-agent-status]')?.textContent || ''));
          r.revoked = { keys: site.keys.map((k) => k.state), tokenHidden: await page.locator('[data-builder-agent-new]').isHidden(), make: await page.locator('[data-builder-agent-make]').textContent() };
          r.confirms = confirms;
          await page.screenshot({ path: join(SHOTS, `revoked-${size.name}.png`) });
          r.calls = site.calls.filter((c) => c.includes('keys'));
          seen[size.name] = r;
          await ctx.close();
        }
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }
    assert.deepEqual(errors, []);
    for (const [name, r] of Object.entries(seen)) {
      assert.deepEqual(r.empty, { make: 'Make a key', revokeHidden: true, readme: '/maps/agents.md' }, name);
      assert.match(r.token, /^gmk_0{15}1_1{43}$/, name);
      assert.deepEqual(r.fits, { left: true, right: true, token: true, copy: true }, name);
      assert.equal(r.clip, r.token, name);
      assert.match(r.status, /Never used yet/, name);
      assert.deepEqual(r.afterClose, { value: '', hidden: true, inPage: false }, name);
      assert.match(r.again.status, /^Made \d{1,2} [A-Z][a-z]{2} \d{4}\. Never used yet\.$/, name);
      assert.equal(r.again.make, 'Make a new key', name);
      assert.equal(r.again.tokenHidden, true, name);
      assert.match(r.renewed.token, /^gmk_0{15}2_2{43}$/, name);
      assert.deepEqual(r.renewed.keys, ['revoked', 'active'], name);
      assert.deepEqual(r.revoked, { keys: ['revoked', 'revoked'], tokenHidden: true, make: 'Make a key' }, name);
      assert.equal(r.confirms.length, 2, name);
      assert.match(r.confirms[0], /stops working at once/, name);
      // The session's calls only: never a bearer from the page.
      assert.deepEqual(r.calls, ['GET maps/keys', 'POST maps/keys', 'GET maps/keys', 'POST maps/keys', `POST maps/keys/${'0'.repeat(15)}2/revoke`], name);
    }
  });
});
