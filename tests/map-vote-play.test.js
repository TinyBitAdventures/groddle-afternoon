/**
 * COMMUNITY MAPS: the "Vote for this map" button in a real map play (lane mapvote; js/map-vote.js,
 * js/builder/draft-play.js showDraftBanner), in Chrome at a phone's size and a laptop's:
 *
 * - a shared map played by a player who may vote shows the button in the banner, inside the window
 *   and clear of the pack row;
 * - loading the map writes nothing to the site; pressing the button is one POST to
 *   groddle/v1/maps/<id>/vote, and the button then reads "You voted" (pressed); pressing again is
 *   one DELETE;
 * - a guest's play (the site's vote says signed_out) shows no button.
 *
 * The site is played by Playwright routes (no groddle.localhost needed). Run alone:
 * node --test tests/map-vote-play.test.js (the browser lock, tools/qa/browser.mjs).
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

async function waitStarted(tab) {
  await tab.waitForFunction((want) => {
    const s = window.groddleQA?.snapshot?.();
    return s?.street?.tsid === want && document.getElementById('overlay')?.classList.contains('hidden');
  }, LANE, { timeout: 90_000 });
}

describe('community maps: Vote for this map in the banner', { skip: !chromium && 'no playwright' }, () => {
  it('shows the button inside the window and clear of the pack, votes on a press only, and reads "You voted"; no button for a guest', { timeout: 1_800_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const results = [];
    try {
      const chrome = await openBrowser({ label: 'map vote', waitMs: 1_500_000 });
      try {
        for (const [name, viewport, vote] of [
          ['phone', { width: 390, height: 844 }, { votes: 3, voted: false, played: true, canVote: true, why: null }],
          ['laptop', { width: 1280, height: 800 }, { votes: 3, voted: false, played: true, canVote: true, why: null }],
          ['guest', { width: 390, height: 844 }, { votes: 3, voted: false, played: false, canVote: false, why: 'signed_out' }],
        ]) {
          const bundle = playBundle(communityMapZone());
          bundle.draft = { ...bundle.draft, shared: true, mine: false, author: { id: 9, name: 'Zz Ada' }, vote };
          let voted = false;
          const writes = [];
          const ctx = await chrome.browser.newContext({ viewport, hasTouch: name !== 'laptop', isMobile: name !== 'laptop', deviceScaleFactor: name === 'laptop' ? 1 : 3 });
          // The QA switch: the game on a phone context (play/index.html's phone gate), still named a phone.
          await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* storage off */ } });
          await ctx.route(/\/(wp-json|wp-admin)\//, (route) => {
            const req = route.request();
            const url = new URL(req.url());
            const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
            if (req.method() !== 'GET') writes.push(`${req.method()} ${url.pathname}`);
            if (url.pathname === '/wp-admin/admin-ajax.php' && url.searchParams.get('action') === 'rest-nonce') return route.fulfill({ status: 200, body: '0123456789' });
            if (req.method() === 'GET' && url.pathname === `/wp-json/groddle/v1/maps/drafts/${MAP_DRAFT_ID}/play`) return json(bundle);
            if (url.pathname === `/wp-json/groddle/v1/maps/${MAP_DRAFT_ID}/vote` && ['POST', 'DELETE'].includes(req.method())) {
              voted = req.method() === 'POST';
              return json({ id: MAP_DRAFT_ID, votes: voted ? 4 : 3, mine: { voted, played: true, canVote: true, why: null } });
            }
            return json({ code: 'rest_no_route', message: 'No route.', data: { status: 404 } }, 404);
          });
          const tab = await ctx.newPage();
          const errors = [];
          tab.on('pageerror', (e) => errors.push(String(e)));
          await tab.goto(`${base}/play/?mapdraft=${MAP_DRAFT_ID}&street=lane&autostart=1&hstip=0&questoffer=off`);
          await waitStarted(tab);
          await tab.waitForTimeout(2000);
          const look = () => tab.evaluate(() => {
            const banner = document.getElementById('draft-banner');
            const button = document.getElementById('map-vote');
            const pack = document.getElementById('pack-bar')?.getBoundingClientRect();
            const touch = [...document.querySelectorAll('#touch-controls [data-touch-stick], #touch-controls [data-touch-act], #touch-controls [data-touch-jump]')]
              .map((c) => c.getBoundingClientRect()).filter((t) => t.width > 0).map((t) => ({ left: t.left, right: t.right, top: t.top, bottom: t.bottom }));
            const b = banner?.getBoundingClientRect();
            const r = button?.getBoundingClientRect();
            return {
              banner: banner?.textContent || '',
              button: button ? { text: button.textContent, pressed: button.getAttribute('aria-pressed'), left: r.left, right: r.right, top: r.top, bottom: r.bottom } : null,
              bannerBox: b ? { left: b.left, right: b.right, top: b.top, bottom: b.bottom } : null,
              pack: pack && pack.height > 0 ? { top: pack.top, bottom: pack.bottom, left: pack.left, right: pack.right } : null,
              touch,
              width: innerWidth,
              height: innerHeight,
            };
          });
          const before = await look();
          const loadWrites = [...writes];
          let after = null;
          let back = null;
          if (before.button) {
            await tab.click('#map-vote');
            await tab.waitForFunction(() => document.getElementById('map-vote')?.getAttribute('aria-pressed') === 'true', null, { timeout: 10_000 });
            after = await look();
            await tab.click('#map-vote');
            await tab.waitForFunction(() => document.getElementById('map-vote')?.getAttribute('aria-pressed') === 'false', null, { timeout: 10_000 });
            back = await look();
          }
          await tab.screenshot({ path: join(root, 'test-results', `map-vote-${name}.png`) }).catch(() => {});
          results.push({ name, before, after, back, loadWrites, writes, errors });
          await ctx.close();
        }
      } finally {
        await chrome.close();
      }
    } finally {
      server.close();
    }

    for (const r of results) {
      assert.deepEqual(r.errors, [], `${r.name}: page errors`);
      assert.deepEqual(r.loadWrites, [], `${r.name}: loading the map wrote nothing`);
    }
    const guest = results.find((r) => r.name === 'guest');
    assert.equal(guest.before.button, null, 'a guest gets no vote button');
    assert.deepEqual(guest.writes, []);
    for (const r of results.filter((x) => x.name !== 'guest')) {
      const { button, bannerBox, pack, width, height } = r.before;
      assert.ok(button, `${r.name}: the button is there`);
      assert.equal(button.text, 'Vote for this map');
      assert.equal(button.pressed, 'false');
      assert.ok(button.left >= 0 && button.right <= width && button.top >= 0 && button.bottom <= height, `${r.name}: the button is inside the window ${JSON.stringify(button)}`);
      assert.ok(bannerBox.right <= width, `${r.name}: the banner fits the width`);
      if (pack && pack.left < button.right && button.left < pack.right) {
        assert.ok(button.bottom <= pack.top || button.top >= pack.bottom, `${r.name}: the button is clear of the pack row ${JSON.stringify({ button, pack })}`);
      }
      // A phone's stick and its Jump and Act buttons: the banner is clear of them.
      for (const t of r.before.touch) {
        const box = r.before.bannerBox;
        const apart = box.right <= t.left || box.left >= t.right || box.bottom <= t.top || box.top >= t.bottom;
        assert.ok(apart, `${r.name}: the banner is clear of the touch controls ${JSON.stringify({ box, t })}`);
      }
      if (r.name === 'phone') assert.ok(r.before.touch.length >= 2, 'the phone has its touch controls');
      assert.match(r.before.banner, /Mossy Hollow by Zz Ada/);
      assert.deepEqual([r.after.button.text, r.after.button.pressed], ['You voted', 'true']);
      assert.deepEqual([r.back.button.text, r.back.button.pressed], ['Vote for this map', 'false']);
      assert.deepEqual(r.writes, [`POST /wp-json/groddle/v1/maps/${MAP_DRAFT_ID}/vote`, `DELETE /wp-json/groddle/v1/maps/${MAP_DRAFT_ID}/vote`], `${r.name}: one write a press`);
    }
  });
});
