/**
 * COMMUNITY MAPS phase A+ (scratchpad maps-art-share): the whole loop in a browser, against a site
 * that answers as groddle-afternoon-site src/PlayerMaps.php documents (mocked here; the real routes
 * have their own test, tests/maps-art-share-site.test.js, and the lane's end-to-end on
 * groddle.localhost):
 *
 *   tester A uploads their own art in the map maker's Upload art panel (the CC0 tick, a preview,
 *   the intake's report on a refusal, the pieces and MB quota), places it, saves, shares the map
 *   with testers and plays it (/play/?mapdraft=, the art drawn from /maps-art/<id>/<sha256>);
 *   tester B sees it under Shared maps (title, by <author>, Play) and plays it with its art, the
 *   banner naming the author.
 *
 * Screenshots (shots/maps-art-share/) at desktop and phone widths, the game's banner in Modern and
 * Classic. Serves this checkout's public/ (tools/qa/serve.mjs); one Chrome behind the browser lock.
 * Run: node --test tests/maps-art-share-play.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { communityMapZone, playBundle, MAP_DRAFT_ID } from './fixtures/builder/community-map.mjs';
import { applyOps } from '../public/js/builder/ops.js?v=df55daaf';
import { PLAYER_LIMITS } from '../public/js/builder/limits.js?v=05ead113';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const LANE = 'GZ0000000000001';
const SHOTS = join(root, 'shots/maps-art-share');
const ART = readFileSync(join(root, 'public/assets/sprites/icons/apple@3x.webp'));
const step = (w) => { if (process.env.MAPS_QA_STEPS) process.stderr.write(`step: ${w}\n`); };
const PEOPLE = { ada: { id: 7, name: 'Zz Ada' }, bea: { id: 8, name: 'Zz Bea' } };

/** The site's shell for /maps/make/ (AdminBuilderPage::shell, player mode), with the game's files. */
const SHELL = `<!DOCTYPE html><html lang="en-US"><head><meta charset="UTF-8" /><base href="/" />
<meta name="viewport" content="width=device-width, initial-scale=1" /><title>Map maker</title>
<link rel="stylesheet" href="/restoration/restoration.css" /><link rel="stylesheet" href="/site/site-nav.css" />
<link rel="stylesheet" href="/css/builder.css" />
<script src="/vendor/pixi/pixi-8.23.0.min.js"></script><script src="/js/data-versions.js"></script><script src="/js/data-urls.js"></script>
<script type="module" src="/js/builder/editor.js"></script></head>
<body class="notes builder-page builder-page-player"><main class="builder" id="builder" data-builder data-builder-mode="player" aria-label="Map maker">
<p class="builder-loading" data-builder-loading role="status">Loading the map maker</p></main></body></html>`;

/** One site for both testers: Ada's map, its art, sharing. Answers as PlayerMaps' header says. */
function makeSite() {
  const zone = communityMapZone();
  zone.rev = 3;
  const s = { zone, shared: false, art: new Map(), uploads: [], calls: [] };
  const row = () => ({ id: MAP_DRAFT_ID, title: s.zone.title, rev: s.zone.rev, state: 'draft', streets: s.zone.streets.map((r) => ({ key: r.key, tsid: r.street.tsid, label: r.street.label })), hub: s.zone.hub, owner: 7, basedOn: null, shared: s.shared, updatedAt: '2026-11-29 10:00:00' });
  const usage = () => ({ pieces: s.art.size, bytes: [...s.art.values()].reduce((n, a) => n + a.bytes.length, 0) });
  const json = (status, body, headers = {}) => ({ status, contentType: 'application/json', headers: { 'Cache-Control': 'no-store', ...headers }, body: JSON.stringify(body) });
  const no = (status, code, message, data = {}) => json(status, { code, message, data: { status, ...data } });
  s.answer = (who, method, path, body) => {
    s.calls.push(`${who} ${method} ${path}`);
    const me = PEOPLE[who];
    const mine = me.id === 7;
    if (path === 'maps/me') return json(200, { enabled: true, allowed: true, reason: null, drafts: mine ? [row()] : [], maxDrafts: 5, limits: PLAYER_LIMITS, hubId: '899' });
    if (path === 'maps/drafts' && method === 'GET') return json(200, { drafts: mine ? [row()] : [], maxDrafts: 5 });
    if (path === 'maps/shared') return json(200, { maps: s.shared ? [{ id: MAP_DRAFT_ID, title: s.zone.title, author: PEOPLE.ada, basedOn: null, streets: row().streets, updatedAt: '2026-11-29T10:00:00Z' }] : [] });
    const m = /^maps\/drafts\/([a-z0-9-]+)(?:\/(ops|art|share|unshare|play|archive))?$/.exec(path);
    if (!m || m[1] !== MAP_DRAFT_ID) return no(404, 'maps_not_found', 'No such map.');
    const sub = m[2] || '';
    if (sub === 'play' && (mine || s.shared)) {
      const b = playBundle(s.zone);
      b.draft = { ...b.draft, basedOn: null, shared: s.shared, mine, author: PEOPLE.ada };
      const named = new Set(s.zone.streets.flatMap((r) => r.street.layers.flatMap((l) => l.decos.map((d) => d.sprite))));
      b.art = Object.fromEntries([...s.art].filter(([n]) => named.has(n)).map(([n, a]) => [n, { sha256: a.sha256, url: `/maps-art/${MAP_DRAFT_ID}/${a.sha256}` }]));
      return json(200, b);
    }
    if (!mine) return no(404, 'maps_not_found', 'No such map.');
    if (sub === '' && method === 'GET') return json(200, s.zone, { ETag: `"${s.zone.rev}"` });
    if (sub === 'ops') {
      const r = applyOps(s.zone, body.ops);
      s.zone.rev += 1;
      return json(200, { rev: s.zone.rev, changed: [...new Set((r.changed || []).map(String))] }, { ETag: `"${s.zone.rev}"` });
    }
    if (sub === 'art' && method === 'GET') return json(200, { art: [...s.art].map(([n, a]) => ({ name: n, label: n.replace(/^gz_u7_/, ''), sha256: a.sha256, w: 165, h: 129, bytes: a.bytes.length, url: `/maps-art/${MAP_DRAFT_ID}/${a.sha256}`, placed: false })), usage: usage(), artPieces: 160, artMB: 32 });
    if (sub === 'art') {
      s.uploads.push({ name: body.name, cc0: body.cc0, tool: body.tool || null, bytes: Buffer.from(body.file2 || '', 'base64').length });
      if (body.cc0 !== true) return no(400, 'maps_art_cc0', 'Tick the box to share your art as CC0.');
      const name = `gz_u7_${body.name}`;
      if (/square/.test(body.name)) {
        const report = { name, findings: [{ check: 'transparency', severity: 'refuse', code: 'square_edges', message: 'Square edges: 91% of the art\'s outline is solid, so it will show as a box. Soften or cut the edges.' }] };
        return no(422, 'builder_asset_refused', 'Square edges: 91% of the art\'s outline is solid.', { report });
      }
      const bytes = Buffer.from(body.file2, 'base64');
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      s.art.set(name, { sha256, bytes });
      const asset = { origin: 'player', licence: 'CC0-1.0', source: PEOPLE.ada.name, author: PEOPLE.ada.name, ...(body.tool ? { tool: body.tool } : {}), sha256, w: 165, h: 129, registration: { x: 82.5, y: 129 }, inputs: [], intake: `in-${sha256.slice(0, 16)}` };
      const report = { name, findings: [{ check: 'registration', severity: 'warn', code: 'floats', message: 'The art\'s visible bottom is 4 px above the file\'s bottom, so it floats over its anchor.' }] };
      return json(201, { report, asset, op: { op: 'asset.set', name, asset }, kept: true, name, usage: usage() });
    }
    if (sub === 'share') { s.shared = true; return json(200, { id: MAP_DRAFT_ID, shared: true, sharedAt: '2026-11-29 10:00:00' }); }
    if (sub === 'unshare') { s.shared = false; return json(200, { id: MAP_DRAFT_ID, shared: false, sharedAt: null }); }
    return no(404, 'rest_no_route', 'No route.');
  };
  return s;
}

async function siteFor(ctx, site, who) {
  await ctx.route(/\/(wp-json|wp-admin|maps\/make|maps-art)\//, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === '/wp-admin/admin-ajax.php') return route.fulfill({ status: 200, body: url.searchParams.get('action') === 'rest-nonce' ? '0123456789' : '{}' });
    if (url.pathname === '/maps/make/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: SHELL });
    const art = /^\/maps-art\/([a-z0-9-]+)\/([0-9a-f]{64})$/.exec(url.pathname);
    if (art) {
      site.calls.push(`${who} GET ${url.pathname}`);
      const hit = [...site.art.values()].find((a) => a.sha256 === art[2]);
      return hit ? route.fulfill({ status: 200, contentType: 'image/webp', body: hit.bytes }) : route.fulfill({ status: 404, body: '' });
    }
    const path = url.pathname.replace(/^\/wp-json\/groddle\/v1\//, '');
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    return route.fulfill(site.answer(who, req.method(), path, body));
  });
}

async function waitStarted(tab, tsid) {
  await tab.waitForFunction((want) => {
    const s = window.groddleQA?.snapshot?.();
    return s?.street && s.street.tsid === want && document.getElementById('overlay')?.classList.contains('hidden');
  }, tsid, { timeout: 120_000 });
}

describe('community maps phase A+: upload, place, play, and another tester plays it shared', { skip: !chromium && 'no playwright' }, () => {
  it('runs the whole loop with the art drawn from /maps-art/, at desktop and phone widths, Modern and Classic', { timeout: 2_700_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    mkdirSync(SHOTS, { recursive: true });
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const site = makeSite();
    const seen = {};
    const errors = [];
    try {
      const chrome = await openBrowser({ label: 'maps art share', waitMs: 1_800_000 });
      try {
        // —— Tester A: upload, place, save, share ——
        const a = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
        await siteFor(a, site, 'ada');
        const maker = await a.newPage();
        maker.on('pageerror', (e) => errors.push(`maker: ${e}`));
        step('maker goto');
        await maker.goto(`${base}/maps/make/?draft=${MAP_DRAFT_ID}`);
        await maker.waitForFunction(() => document.querySelector('[data-builder]')?.dataset.ready === '1' && window.groddleBuilderQA?.state().draft, null, { timeout: 120_000 });
        step('picker');
        await maker.locator('[data-builder-picker] > summary').click();
        await maker.locator('[data-builder-upload]').click();
        const dialog = maker.locator('[data-builder-upload-dialog]');
        await dialog.waitFor({ state: 'visible' });
        step('file');
        await maker.locator('[data-builder-art-file]').setInputFiles({ name: 'Apple Tree Top.webp', mimeType: 'image/webp', buffer: ART });
        await maker.waitForFunction(() => /by .* px/.test(document.querySelector('[data-builder-art-size]')?.textContent || ''));
        seen.preview = await maker.evaluate(() => ({ src: document.querySelector('[data-builder-art-preview]').src.slice(0, 5), hidden: document.querySelector('[data-builder-art-preview]').hidden, size: document.querySelector('[data-builder-art-size]').textContent, name: document.querySelector('[data-builder-art-name]').value, pieces: document.querySelector('[data-builder-art-pieces]').textContent, mb: document.querySelector('[data-builder-art-mb]').textContent }));
        step('no tick');
        // No tick: refused here, nothing sent.
        await maker.locator('[data-builder-art-send]').click();
        seen.noTick = await maker.locator('[data-builder-art-report]').textContent();
        // The intake refuses square edges: the report says so.
        await maker.locator('[data-builder-art-name]').fill('square box');
        await maker.locator('[data-builder-art-cc0]').check();
        await maker.locator('[data-builder-art-tool]').fill('A drawing app');
        await maker.locator('[data-builder-art-send]').click();
        await maker.waitForSelector('[data-builder-art-outcome="refused"] ~ ul li[data-severity="refuse"]');
        seen.refused = await maker.locator('[data-builder-art-report]').textContent();
        await maker.screenshot({ path: join(SHOTS, 'upload-refused-desktop.png') });
        step('taken');
        // Taken.
        await maker.locator('[data-builder-art-name]').fill('apple tree top');
        await maker.locator('[data-builder-art-send]').click();
        await maker.waitForSelector('[data-builder-art-outcome="taken"]', { timeout: 30_000 });
        seen.taken = await maker.locator('[data-builder-art-report]').textContent();
        seen.quota = await maker.evaluate(() => [document.querySelector('[data-builder-art-pieces]').textContent, document.querySelector('[data-builder-art-mb]').textContent]);
        await maker.screenshot({ path: join(SHOTS, 'upload-taken-desktop.png') });
        await maker.setViewportSize({ width: 390, height: 844 });
        await maker.waitForTimeout(400);
        seen.phoneDialog = await maker.evaluate(() => {
          const r = document.querySelector('[data-builder-upload-dialog]').getBoundingClientRect();
          return { left: r.left, right: r.right, vw: innerWidth };
        });
        await maker.screenshot({ path: join(SHOTS, 'upload-taken-phone.png') });
        await maker.setViewportSize({ width: 1280, height: 800 });
        await dialog.locator('button', { hasText: 'Close' }).click();
        step('place');
        // Place it from the picker (its own name, the players' art route) and save.
        const pick = maker.locator('[data-pick="gz_u7_apple_tree_top"]');
        await pick.waitFor({ state: 'visible', timeout: 30_000 });
        seen.pick = await pick.evaluate((b) => ({ label: b.querySelector('span').textContent, src: b.querySelector('img').getAttribute('src') }));
        seen.meter = await maker.locator('[data-builder-art-quota]').textContent();
        await pick.click();
        await maker.waitForSelector('[data-builder-provenance="gz_u7_apple_tree_top"]', { state: 'attached', timeout: 30_000 });
        seen.inspector = await maker.evaluate(() => {
          const sec = document.querySelector('[data-builder-provenance="gz_u7_apple_tree_top"]').closest('section');
          return { heading: sec.querySelector('h3').textContent, warns: sec.querySelectorAll('.builder-warn').length, text: sec.textContent, outline: [...document.querySelectorAll('[data-builder-outline] li')].map((li) => li.textContent).join('|') };
        });
        await maker.locator('[data-builder-save]').click();
        await maker.waitForFunction(() => window.groddleBuilderQA.state().pending === 0, null, { timeout: 30_000 });
        seen.placed = site.zone.streets.some((r) => r.street.layers.some((l) => l.decos.some((d) => d.sprite === 'gz_u7_apple_tree_top')));
        seen.assetRow = site.zone.assets.gz_u7_apple_tree_top || null;
        step('share');
        // Share with testers.
        await maker.locator('[data-builder-share]').click();
        await maker.waitForFunction(() => document.querySelector('[data-builder-share]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 30_000 });
        seen.shared = site.shared;
        await maker.screenshot({ path: join(SHOTS, 'maker-shared-desktop.png') });

        // —— Tester A plays it ——
        const playA = await a.newPage();
        playA.on('pageerror', (e) => errors.push(`play A: ${e}`));
        step('play A');
        await playA.goto(`${base}/play/?mapdraft=${MAP_DRAFT_ID}&street=lane&autostart=1&hstip=0`);
        await waitStarted(playA, LANE);
        await playA.waitForTimeout(2500);
        seen.bannerA = await playA.evaluate(() => { const n = document.getElementById('draft-banner')?.cloneNode(true); n?.querySelectorAll('style, #draft-banner-more').forEach((x) => x.remove()); return n?.textContent || ''; });
        await a.close();

        // —— Tester B: Shared maps, then play it ——
        for (const [vw, vh, tag] of [[1280, 800, 'desktop'], [390, 844, 'phone']]) {
          const b = await chrome.browser.newContext({ viewport: { width: vw, height: vh } });
          await siteFor(b, site, 'bea');
          const list = await b.newPage();
          list.on('pageerror', (e) => errors.push(`list B ${tag}: ${e}`));
          step('list B');
          await list.goto(`${base}/maps/make/`);
          await list.waitForFunction(() => document.querySelector('[data-builder]')?.dataset.ready === '1', null, { timeout: 120_000 });
          await list.locator('[data-builder-shared-open]').click();
          await list.waitForSelector(`[data-builder-shared-dialog] [data-map="${MAP_DRAFT_ID}"]`, { timeout: 30_000 });
          seen[`list_${tag}`] = await list.evaluate((id) => {
            const row = document.querySelector(`[data-builder-shared-dialog] [data-map="${id}"]`);
            const d = document.querySelector('[data-builder-shared-dialog]').getBoundingClientRect();
            // The dialog fits the window (the editor's own panels behind it are a desktop layout, phase A's).
            const play = row.querySelector('[data-builder-shared-play]').getBoundingClientRect();
            return { text: row.textContent, href: row.querySelector('[data-builder-shared-play]').getAttribute('href'), fits: d.left >= 0 && d.right <= innerWidth && play.right <= d.right };
          }, MAP_DRAFT_ID);
          await list.screenshot({ path: join(SHOTS, `shared-list-${tag}.png`) });
          for (const ui of ['modern', 'classic']) {
            const play = await b.newPage();
            play.on('pageerror', (e) => errors.push(`play B ${tag} ${ui}: ${e}`));
            step('play B');
            await play.goto(`${base}${seen[`list_${tag}`].href}&autostart=1&hstip=0${ui === 'classic' ? '&ui=classic' : ''}`);
            await waitStarted(play, LANE);
            await play.waitForTimeout(2500);
            seen[`banner_${tag}_${ui}`] = await play.evaluate(() => {
              const n = document.getElementById('draft-banner');
              const r = n?.getBoundingClientRect();
              return { text: (() => { const c = n.cloneNode(true); c.querySelectorAll('style, #draft-banner-more').forEach((x) => x.remove()); return c.textContent; })(), href: n?.querySelector('a')?.getAttribute('href') || '', inside: Boolean(r) && r.left >= 0 && r.right <= innerWidth, ui: document.documentElement.dataset.ui };
            });
            await play.screenshot({ path: join(SHOTS, `play-shared-${tag}-${ui}.png`) });
            await play.close();
          }
          await b.close();
        }
      } finally {
        await chrome.close();
      }
    } finally {
      await server.stop();
    }

    // The panel: preview, name from the file, the quota; the tick, the intake's refusal, then taken.
    assert.deepEqual([seen.preview.src, seen.preview.hidden, seen.preview.name], ['blob:', false, 'apple_tree_top']);
    assert.match(seen.preview.size, /^\d+ by \d+ px; it stands \d+ by \d+ px in the street\.$/);
    assert.deepEqual([seen.preview.pieces, seen.preview.mb], ['0 of 160 pieces', '0 of 32 MB']);
    assert.match(seen.noTick, /dedicate the art to the public domain \(CC0\)/);
    assert.equal(site.uploads[0]?.name, 'square_box', 'nothing was sent without the tick');
    assert.match(seen.refused, /Refused: Square edges/);
    assert.match(seen.taken, /Taken as apple_tree_top\..*Warning: The art's visible bottom/s);
    assert.equal(seen.quota[0], '1 of 160 pieces');
    assert.deepEqual(site.uploads.map((u) => [u.name, u.cc0, u.tool]), [['square_box', true, 'A drawing app'], ['apple_tree_top', true, 'A drawing app']]);
    assert.ok(seen.phoneDialog.left >= 0 && seen.phoneDialog.right <= seen.phoneDialog.vw, JSON.stringify(seen.phoneDialog));
    // Placed from the picker under its own name, saved with its asset row; shared.
    assert.equal(seen.pick.label, 'apple_tree_top');
    assert.match(seen.pick.src, new RegExp(`^/maps-art/${MAP_DRAFT_ID}/[0-9a-f]{64}$`));
    assert.match(seen.meter, /^1 of 160 pieces, 0\.\d of 32 MB$/);
    assert.equal(seen.placed, true);
    assert.deepEqual([seen.inspector.heading, seen.inspector.warns], ['Your own art', 0], seen.inspector.text);
    assert.match(seen.inspector.text, /CC0 1\.0, dedicated by its maker.*Made byZz Ada.*Made withA drawing app/s);
    assert.match(seen.inspector.outline, /apple_tree_top d_\d+/);
    assert.doesNotMatch(seen.inspector.outline, /gz_u7_/);
    assert.deepEqual([seen.assetRow?.origin, seen.assetRow?.licence, seen.assetRow?.author], ['player', 'CC0-1.0', 'Zz Ada']);
    assert.equal(seen.shared, true);
    // Played by its owner and by another tester, the art fetched from the map's art route each time.
    assert.equal(seen.bannerA, 'Your map: Mossy Hollow (rev 5)·Back to the map maker');
    const artCalls = site.calls.filter((c) => / GET \/maps-art\//.test(c));
    assert.ok(artCalls.some((c) => c.startsWith('ada ')), artCalls.join('\n'));
    assert.ok(artCalls.some((c) => c.startsWith('bea ')), artCalls.join('\n'));
    for (const tag of ['desktop', 'phone']) {
      assert.match(seen[`list_${tag}`].text, /Mossy Hollow.*by Zz Ada, 2 streets.*Play/s);
      assert.equal(seen[`list_${tag}`].href, `/play/?mapdraft=${MAP_DRAFT_ID}`);
      assert.ok(seen[`list_${tag}`].fits, JSON.stringify(seen[`list_${tag}`]));
      for (const ui of ['modern', 'classic']) {
        const banner = seen[`banner_${tag}_${ui}`];
        assert.equal(banner.text, 'Mossy Hollow by Zz Ada·Back to shared maps', `${tag} ${ui}`);
        assert.equal(banner.href, '/maps/make/');
        // Classic needs a window its layout fits (classic-layout.js classicAllowed): a phone shows Modern.
        assert.equal(banner.ui, tag === 'phone' ? 'modern' : ui);
        assert.ok(banner.inside, `${tag} ${ui} banner inside the window`);
      }
    }
    // Tester B never touched Ada's map but to play it.
    assert.deepEqual(site.calls.filter((c) => c.startsWith('bea ') && /\/(ops|art|share|unshare)$/.test(c)), []);
    assert.deepEqual(errors, []);
  });
});
