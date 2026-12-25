/**
 * #799 (ours; Austin 2026-11-30, card maker799): anyone playing a community map sets the time of
 * day and the weather for their own view only (js/map-view-panel.js, game.js dametimeDisplayNow
 * and loadWeatherView), and the map maker's two side panels start closed at phone width
 * (js/builder/editor.js startPanels).
 *
 * - The panel appears only on a community map (?mapdraft=), never on a plain solo page.
 * - It changes only the local view: the clock, tint and sky follow the chosen minute, the weather
 *   view starts with the chosen preset; no storage key, no site call, nothing on the map.
 * - It resets on leaving: the choice is held for the map it was made on, and a new page (leaving,
 *   a reload, the next Play) starts at now and Auto.
 *
 * The browser half serves this checkout's public/ with the site's play route mocked (the bundle
 * tests/fixtures/builder/community-map.mjs makes), at a phone's size and a laptop's, in Modern and
 * Classic. Run alone: node --test tests/map-view-799.test.js (the browser lock).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DAY_MINUTES,
  MAP_VIEW_COPY,
  MAP_VIEW_WEATHER,
  clampMinute,
  mapViewMinute,
  mapViewOn,
  mapViewWeather,
  minuteWords,
  resetMapView,
  setMapViewMinute,
  setMapViewWeather,
} from '../public/js/map-view-panel.js?v=ef8a5769';
import { WEATHER_NAMES, WEATHER_PRESETS } from '../public/js/weather.js?v=10021ae7';
import { startPanels, PHONE_PANELS_MAX } from '../public/js/builder/editor.js?v=81e99fe6';
import { communityMapZone, playBundle, MAP_DRAFT_ID } from './fixtures/builder/community-map.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const MAP = { kind: 'mapdraft', id: MAP_DRAFT_ID, rev: 7, title: 'Mossy Hollow', tsids: ['GZ0000000000001'] };
const OTHER = { ...MAP, id: 'm9-ffffff' };

describe('#799 the view panel (pure)', () => {
  it('offers Auto and every weather.js preset, in its order, with its label', () => {
    assert.deepEqual(MAP_VIEW_WEATHER[0], ['auto', 'Auto']);
    assert.deepEqual(MAP_VIEW_WEATHER.slice(1).map(([n]) => n), [...WEATHER_NAMES]);
    for (const [name, label] of MAP_VIEW_WEATHER.slice(1)) assert.equal(label, WEATHER_PRESETS[name].label);
  });

  it('the slider covers the whole day, 12:00 AM to 11:59 PM, as the street clock writes it', () => {
    assert.equal(DAY_MINUTES, 1440);
    assert.equal(minuteWords(0), '12:00 AM');
    assert.equal(minuteWords(1439), '11:59 PM');
    assert.equal(minuteWords(750), '12:30 PM');
    assert.equal(minuteWords(65), '1:05 AM');
    assert.equal(clampMinute(5000), 1439);
    assert.equal(clampMinute(-3), 0);
    assert.equal(clampMinute(null), null);
    assert.equal(clampMinute('x'), null);
  });

  it('only a community map gets it, and a choice holds only for the map it was made on', () => {
    resetMapView();
    assert.equal(mapViewOn(null), false);
    assert.equal(mapViewOn(MAP), true);
    assert.equal(mapViewMinute(MAP), null, 'now to start');
    assert.equal(mapViewWeather(MAP), 'auto', 'Auto to start');
    assert.equal(setMapViewMinute(MAP, 23 * 60), 1380);
    assert.equal(setMapViewWeather(MAP, 'rain'), 'rain');
    assert.equal(mapViewMinute(MAP), 1380);
    assert.equal(mapViewWeather(MAP), 'rain');
    // Leaving the map (no map, or another one): now and Auto.
    assert.equal(mapViewMinute(null), null);
    assert.equal(mapViewWeather(null), 'auto');
    assert.equal(mapViewMinute(OTHER), null);
    assert.equal(mapViewWeather(OTHER), 'auto');
    assert.equal(setMapViewWeather(MAP, 'snowstorm-of-doom'), 'auto', 'an unknown name is Auto');
    assert.equal(setMapViewMinute(null, 600), null, 'no map, no choice');
    setMapViewMinute(MAP, null);
    assert.equal(mapViewMinute(MAP), null, 'Now');
    resetMapView();
    assert.equal(mapViewMinute(MAP), null);
  });

  it('keeps nothing anywhere: no storage, no site call; plain words with no em dash', () => {
    const src = read('public/js/map-view-panel.js');
    assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|sendBeacon/);
    for (const v of [...Object.values(MAP_VIEW_COPY), ...MAP_VIEW_WEATHER.map(([, l]) => l)]) assert.doesNotMatch(v, /—/);
  });

  it('the closed pill follows the banner when it moves (review 2026-11-30: it sat under the banner on a computer)', () => {
    const src = read('public/js/map-view-panel.js');
    // showDraftBanner moves the banner by its style.bottom (js/builder/draft-play.js clearPack): watch that, not only resize.
    assert.match(src, /new win\.MutationObserver\(place\)/);
    assert.match(src, /observe\(bannerNow, \{ attributes: true, attributeFilter: \['style', 'class', 'hidden', 'data-phone'\] \}\)/);
    assert.match(src, /moves\?\.disconnect\(\);/);
    assert.match(read('public/js/builder/draft-play.js'), /note\.style\.bottom = /);
  });

  it('game.js: the panel only on a community map, its minute drives the clock, the weather through the one gate', () => {
    const game = read('public/game.js');
    const display = game.match(/function dametimeDisplayNow\(\) \{[\s\S]*?\n\}/)[0];
    assert.match(display, /const viewMinute = mapViewMinute\(communityMap\(\)\);\s*if \(viewMinute !== null\) return timestampForGameHour\(/);
    assert.ok(display.indexOf('viewMinute') < display.indexOf('timedemo'), 'the panel wins over ?timedemo=');
    const mount = game.indexOf('mountMapViewPanel(document');
    assert.ok(mount > 0);
    assert.match(game.slice(mount - 400, mount), /if \(draftStart\?\.kind === 'map' && communityMap\(\)\) \{/);
    assert.equal([...game.matchAll(/mountMapViewPanel\(/g)].length, 1);
  });
});

describe('#799 the map maker on a phone (js/builder/editor.js startPanels)', () => {
  it('both side panels start closed at phone width, whatever was kept; wider, as kept', () => {
    assert.ok(PHONE_PANELS_MAX >= 430 && PHONE_PANELS_MAX < 768);
    assert.deepEqual(startPanels(null, 384), { left: false, right: false });
    assert.deepEqual(startPanels({ left: true, right: true }, 390), { left: false, right: false });
    assert.deepEqual(startPanels(null, 1352), { left: true, right: true });
    assert.deepEqual(startPanels({ left: false, right: true }, 1352), { left: false, right: true });
    assert.deepEqual(startPanels(null, undefined), { left: true, right: true });
    assert.match(read('public/js/builder/editor.js'), /const panels = startPanels\(store\.get\(PANELS_KEY, null\), globalThis\.innerWidth\);/);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }
const LANE = 'GZ0000000000001';

describe('#799 in Chrome: phone 390x844 and laptop 1352x802, Modern and Classic', { skip: !chromium && 'no playwright' }, () => {
  it('panel on the map only; time and weather change the local view only; a new page is back to now and Auto', { timeout: 1_800_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    const out = [];
    try {
      // One browser per size, so the shared lock is held briefly each time.
      for (const [name, viewport, ui] of [
        ['phone', { width: 390, height: 844 }, 'modern'],
        ['laptop', { width: 1352, height: 802 }, 'classic'],
        // Review 2026-11-30: on a computer in Modern the closed pill sat under the banner until opened.
        ['laptop-modern', { width: 1352, height: 802 }, 'modern'],
      ]) {
        const chrome = await openBrowser({ label: `map view 799 ${name}`, waitMs: 1_500_000 });
        try {
          const bundle = playBundle(communityMapZone());
          const phone = name === 'phone';
          const ctx = await chrome.browser.newContext({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: phone ? 3 : 1 });
          await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* storage off */ } });
          const writes = [];
          await ctx.route(/\/(wp-json|wp-admin)\//, (route) => {
            const req = route.request();
            const url = new URL(req.url());
            if (req.method() !== 'GET' && !url.searchParams.get('action')) writes.push(`${req.method()} ${url.pathname}`);
            if (url.pathname === '/wp-admin/admin-ajax.php' && url.searchParams.get('action') === 'rest-nonce') return route.fulfill({ status: 200, body: '0123456789' });
            if (req.method() === 'GET' && url.pathname === `/wp-json/groddle/v1/maps/drafts/${MAP_DRAFT_ID}/play`) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(bundle) });
            return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
          });
          const tab = await ctx.newPage();
          const errors = [];
          tab.on('pageerror', (e) => errors.push(String(e)));
          const started = () => tab.waitForFunction((want) => {
            const s = window.groddleQA?.snapshot?.();
            return s?.street?.tsid === want && document.getElementById('overlay')?.classList.contains('hidden');
          }, LANE, { timeout: 120_000 });
          const look = () => tab.evaluate(() => {
            const c = document.querySelector('canvas');
            const box = (el) => { const r = el?.getBoundingClientRect(); return r ? { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } : null; };
            return {
              panel: Boolean(document.getElementById('map-view')),
              clock: document.getElementById('dametime-clock')?.textContent || '',
              sky: c?.dataset.sky || '',
              weather: c?.dataset.weather || '',
              weatherMode: c?.dataset.weatherMode || '',
              minute: document.getElementById('map-view')?.dataset.mapViewMinute || '',
              chosen: document.getElementById('map-view')?.dataset.mapViewWeather || '',
              toggle: box(document.querySelector('[data-map-view-toggle]')),
              open: box(document.getElementById('map-view-panel')),
              banner: box(document.getElementById('draft-banner')),
              win: { w: innerWidth, h: innerHeight },
              local: Object.keys(localStorage).sort().join(','),
              session: Object.keys(sessionStorage).sort().join(','),
            };
          });

          // A plain solo page: no panel.
          await tab.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&ui=${ui}`);
          await tab.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 120_000 });
          await tab.waitForTimeout(1500);
          const plain = await look();

          // The community map.
          const url = `${base}/play/?mapdraft=${MAP_DRAFT_ID}&street=lane&autostart=1&hstip=0&ui=${ui}`;
          await tab.goto(url);
          await started();
          await tab.waitForTimeout(2200);
          const first = await look();
          await tab.click('[data-map-view-toggle]');
          // 11 PM: night.
          await tab.$eval('[data-map-view-time]', (s) => { s.value = '1380'; s.dispatchEvent(new Event('input', { bubbles: true })); });
          await tab.waitForTimeout(300);
          await tab.click('[data-map-view-weather] [data-weather="rain"]');
          await tab.waitForFunction(() => document.querySelector('canvas')?.dataset.weather === 'rain', null, { timeout: 30_000 });
          await tab.waitForTimeout(500);
          const night = await look();
          await tab.screenshot({ path: join(process.env.TMPDIR || root, `map-view-799-${name}.png`) });
          // Auto again: the map's own (clear) weather; Now again: the real clock.
          await tab.click('[data-map-view-weather] [data-weather="auto"]');
          await tab.waitForFunction(() => document.querySelector('canvas')?.dataset.weatherMode === 'auto', null, { timeout: 10_000 });
          const auto = await look();
          await tab.click('[data-map-view-now]');
          const now = await look();
          // Night again, then a new page of the same map: back to now and Auto.
          await tab.$eval('[data-map-view-time]', (s) => { s.value = '1380'; s.dispatchEvent(new Event('input', { bubbles: true })); });
          await tab.reload();
          await started();
          await tab.waitForTimeout(1500);
          const again = await look();
          out.push({ name, ui, plain, first, night, auto, now, again, writes, errors });
          await ctx.close();
        } finally {
          await chrome.close();
        }
      }
    } finally {
      await server.stop();
    }

    for (const { name, plain, first, night, auto, now, again, writes, errors } of out) {
      assert.equal(plain.panel, false, `${name}: no panel off a map`);
      assert.equal(first.panel, true, `${name}: the panel on the map`);
      // On a phone the banner is a pill at the top (js/map-banner-phone.js), and this one hangs under it.
      assert.ok(first.toggle && first.banner && (first.toggle.b <= first.banner.t + 1 || (/phone/.test(name) && first.toggle.t >= first.banner.b - 1)), `${name}: the closed pill keeps clear of the banner (${first.toggle?.t} to ${first.toggle?.b}, the banner ${first.banner?.t} to ${first.banner?.b})`);
      assert.equal(first.minute, 'now');
      assert.equal(first.chosen, 'auto');
      assert.equal(first.weather, '', `${name}: nothing loaded until a preset is picked`);
      assert.equal(night.clock, '11:00 PM', `${name}: the clock shows the chosen time`);
      assert.notEqual(night.sky, 'own', `${name}: the night sky (${night.sky})`);
      assert.notEqual(night.sky, '', `${name}: the sky is drawn`);
      assert.equal(night.weather, 'rain');
      assert.equal(night.minute, '1380');
      assert.equal(auto.weatherMode, 'auto');
      assert.equal(auto.weather, 'clear', `${name}: Auto on a player's map is clear (hub 899 has no weather region)`);
      assert.equal(now.minute, 'now');
      assert.match(now.clock, /^\d{1,2}:\d\d (AM|PM)$/);
      assert.notEqual(now.clock, '11:00 PM', `${name}: Now is the real clock again`);
      // Nothing kept: the storage keys are the ones the map play itself keeps, before and after.
      assert.equal(night.local, first.local, `${name}: no localStorage key`);
      assert.equal(night.session, first.session, `${name}: no sessionStorage key`);
      assert.deepEqual(writes, [], `${name}: no site write`);
      // A new page: now and Auto, no weather loaded.
      assert.equal(again.minute, 'now');
      assert.equal(again.chosen, 'auto');
      assert.equal(again.weather, '');
      assert.notEqual(again.clock, '11:00 PM');
      // Inside the window, over the banner.
      for (const [what, b] of [['toggle', night.toggle], ['panel', night.open]]) {
        assert.ok(b.l >= 0 && b.r <= night.win.w && b.t >= 0 && b.b <= night.win.h, `${name}: the ${what} inside the window ${JSON.stringify(b)}`);
      }
      assert.ok(night.toggle.b <= night.banner.t + 1 || (/phone/.test(name) && night.toggle.t >= night.banner.b - 1), `${name}: the pill keeps clear of the banner`);
      assert.deepEqual(errors, [], `${name}: no page errors`);
    }
  });
});
