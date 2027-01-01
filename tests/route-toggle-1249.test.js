/**
 * #1249 (I477, Austin 2026-12-14): per-route Shortest / Streets only toggle inside the expanded
 * GPS route preview (.route-gps-legs). Changes only the active route without modifying the player's
 * global Settings default (js/route-pref.js).
 * Run: node --test tests/route-toggle-1249.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isRide, routeGraph, subwayRides } from '../public/js/map-routes.js?v=980e90b2';
import { ROUTE_PREF_SHORTEST, ROUTE_PREF_STREETS, routePref } from '../public/js/route-pref.js?v=3db01881';
import { SUBWAY_STREETS } from '../public/js/street-jobs.js?v=a45bfb57';
import { mapRoutesFeature } from '../public/js/features/map-routes-feature.js?v=93b310ef';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { applyStreetIndex } from '../public/js/street-loader.js?v=40f3b4b8';

const root = join(import.meta.dirname, '..');
const PUB = join(root, 'public');
const json = (rel) => JSON.parse(readFileSync(join(PUB, rel), 'utf8'));
const INDEX = json('assets/streets/index.json');
const GRAPH_JSON = json('assets/content/signpost-graph.json');
const { graph } = routeGraph(GRAPH_JSON);
const byLabel = (name) => Object.keys(INDEX.streets).find((t) => INDEX.streets[t].label === name);
const RIDES = subwayRides(SUBWAY_STREETS);
const rides = (path) => (path || []).filter((t, i) => i && isRide(graph, RIDES, path[i - 1], t)).length;

const OTTERLANE = byLabel('Otterlane');
const GAARE_GRIMS = byLabel('Gaare Grims');
const ESTEVAN = byLabel('Estevan Meadows');
const BUNA_BELT = byLabel('Buna Belt');
const TEOBOCCI = byLabel('Teobocci Shasha');
const GLUTTON_GREENS = byLabel('Glutton Greens');

describe('#1249 per-route routing method toggle', () => {
  let engine;
  before(() => {
    applyStreetIndex(INDEX);
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(GRAPH_JSON);
    mapRoutesFeature._setOneWay(null);
    const data = {};
    engine = {
      started: true,
      unlockedAchievements: ['you_have_papers'],
      streetTsid: OTTERLANE,
      data,
      saves: 0,
      interactables: [],
      setData: (k, v) => { data[k] = v; },
      save() { engine.saves += 1; },
      homeContext: () => ({ inHome: false }),
      transientInstance: () => false,
      questState: { active: {} },
      query: () => null,
    };
    createFeatureHost([mapRoutesFeature]);
    mapRoutesFeature.init(engine);
  });
  after(() => {
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(null);
  });
  const go = (tsid) => {
    engine.streetTsid = tsid;
    mapRoutesFeature.onStreetEnter({ tsid }, engine);
    return engine.data;
  };

  it('switches an individual route to Streets only without changing the Shortest default', () => {
    routePref.set(ROUTE_PREF_SHORTEST);
    go(OTTERLANE);
    assert.equal(mapRoutesFeature.mapRoute('set', { to: GAARE_GRIMS }, engine).ok, true);
    assert.equal(engine.data.routePref, 'shortest');
    assert.equal(engine.data.routeActivePref, 'shortest');
    assert.equal(rides(mapRoutesFeature.mapRoute('get', null, engine).path), 1);

    // Toggle this route only to Streets only.
    const res = mapRoutesFeature.mapRoute('setPref', { prefer: ROUTE_PREF_STREETS }, engine);
    assert.equal(res.ok, true);
    assert.equal(routePref.get(), ROUTE_PREF_SHORTEST, 'Settings default unchanged');
    assert.equal(engine.data.routePref, 'shortest', 'published default unchanged');
    assert.equal(engine.data.routeActivePref, 'streets', 'active route switched');
    assert.equal(rides(mapRoutesFeature.mapRoute('get', null, engine).path), 0, 'now walks');
    assert.equal('prefer' in mapRoutesFeature.save(), false, 'global prefer not written');
    assert.equal(mapRoutesFeature.save().route.prefer, 'streets', 'saved on this route only');

    // Off-path reroute keeps the per-route override.
    go(ESTEVAN);
    assert.equal(rides(mapRoutesFeature.mapRoute('get', null, engine).path), 0, 'reroute keeps per-route override');
    assert.equal(engine.data.routeActivePref, 'streets');

    // Setting a new destination returns to the default (Shortest).
    go(OTTERLANE);
    assert.equal(mapRoutesFeature.mapRoute('set', { to: GAARE_GRIMS }, engine).ok, true);
    assert.equal(engine.data.routeActivePref, 'shortest', 'new route uses default again');
    assert.equal(rides(mapRoutesFeature.mapRoute('get', null, engine).path), 1);
  });

  it('switches an individual route to Shortest without changing a Streets only default', () => {
    routePref.set(ROUTE_PREF_STREETS);
    go(OTTERLANE);
    assert.equal(mapRoutesFeature.mapRoute('set', { to: GAARE_GRIMS }, engine).ok, true);
    assert.equal(rides(mapRoutesFeature.mapRoute('get', null, engine).path), 0);

    const res = mapRoutesFeature.mapRoute('setPref', { prefer: ROUTE_PREF_SHORTEST }, engine);
    assert.equal(res.ok, true);
    assert.equal(routePref.get(), ROUTE_PREF_STREETS, 'Streets only default unchanged');
    assert.equal(engine.data.routePref, 'streets');
    assert.equal(engine.data.routeActivePref, 'shortest');
    assert.equal(rides(mapRoutesFeature.mapRoute('get', null, engine).path), 1, 'now rides subway');

    // New route returns to the Streets only default.
    assert.equal(mapRoutesFeature.mapRoute('set', { to: GAARE_GRIMS }, engine).ok, true);
    assert.equal(engine.data.routeActivePref, 'streets');
    assert.equal(rides(mapRoutesFeature.mapRoute('get', null, engine).path), 0);
    routePref.set(ROUTE_PREF_SHORTEST);
  });

  it('hides the per-route toggle when Shortest and Streets only give the exact same route', () => {
    routePref.set(ROUTE_PREF_SHORTEST);
    // Neighboring street walk (Otterlane -> Estevan Meadows): both methods walk the same streets.
    go(OTTERLANE);
    assert.equal(mapRoutesFeature.mapRoute('set', { to: ESTEVAN }, engine).ok, true);
    assert.equal(engine.data.routeAltMode, '0', 'identical streets-only route hides toggle');

    // Door-only destination (Teobocci -> Glutton Greens): no streets-only alternative exists.
    go(TEOBOCCI);
    assert.equal(mapRoutesFeature.mapRoute('set', { to: GLUTTON_GREENS }, engine).ok, true);
    assert.equal(engine.data.routeAltMode, '0', 'door-only route hides toggle');
    assert.equal(engine.data.routeNotOnFoot, '0');
    mapRoutesFeature.mapRoute('setPref', { prefer: ROUTE_PREF_STREETS }, engine);
    assert.equal(engine.data.routeNotOnFoot, '1');
    assert.equal(engine.data.routeAltMode, '0', 'still hidden on Streets only when fallback equals Shortest');
    assert.equal(routePref.get(), ROUTE_PREF_SHORTEST);
    mapRoutesFeature.mapRoute('setPref', { prefer: ROUTE_PREF_SHORTEST }, engine);
    assert.equal(engine.data.routeNotOnFoot, '0');

    // Route with an actual alternative (Otterlane -> Gaare Grims: subway vs walk): toggle IS offered.
    go(OTTERLANE);
    assert.equal(mapRoutesFeature.mapRoute('set', { to: GAARE_GRIMS }, engine).ok, true);
    assert.equal(engine.data.routeAltMode, '1', 'different routes show toggle on Shortest');
    mapRoutesFeature.mapRoute('setPref', { prefer: ROUTE_PREF_STREETS }, engine);
    assert.equal(engine.data.routeAltMode, '1', 'different routes stay shown on Streets only');
    mapRoutesFeature.mapRoute('setPref', { prefer: ROUTE_PREF_SHORTEST }, engine);
  });
});

let chromium = null;
let devices = null;
try {
  await import('../tools/qa/playwright-env.mjs');
  ({ chromium, devices } = await import('playwright'));
} catch { /* no Playwright */ }

const SHOTS = process.env.ROUTE_TOGGLE_SHOTS || '';
const play = (from, to, extra = '') => `/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&awardautoclose=1&hstip=0&seasonnotice=off&subwaypapers=1&openroads=1&streetdemo=${from}&routedemo=${to}${extra}`;

describe('#1249 per-route toggle in the browser', { skip: !chromium && 'no playwright' }, () => {
  it('appears in the expanded route preview in Modern, Classic and phone without changing Settings', { timeout: 120_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: PUB });
    const chrome = await openBrowser({ label: 'route toggle 1249', waitMs: 90_000 });
    const canvas = 'canvas[aria-label="Groddle game world"]';
    const data = (page) => page.evaluate((sel) => ({ ...document.querySelector(sel).dataset }), canvas);
    try {
      const checkView = async (name, ctxOpts, extra = '', isPhone = false) => {
        const ctx = await chrome.browser.newContext(ctxOpts);
        await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
        const page = await ctx.newPage();
        page.setDefaultTimeout(15000);
        await page.goto(`http://127.0.0.1:${server.address().port}${play(BUNA_BELT, TEOBOCCI, extra)}`);
        await page.waitForFunction((sel) => /^\d+\+\d+=\d+$/.test(document.querySelector(sel)?.dataset.routeHops || '') && !document.getElementById('route-gps')?.hidden, canvas, { timeout: 25000 });
        if (isPhone) {
          // The card folds to a chip on a phone a frame or more after the route is drawn: wait for it, or the tap is skipped.
          await page.waitForFunction(() => document.getElementById('route-gps')?.dataset.chip === 'on');
          await page.tap('#route-gps .route-gps-arrow');
          await page.waitForFunction(() => document.getElementById('route-gps')?.dataset.chip !== 'on');
        }
        // Toggle is inside the expanded preview: hidden while collapsed.
        assert.equal(await page.locator('#route-gps-legs').isVisible(), false, `${name}: folded initially`);
        assert.equal(await page.locator('[data-route-mode-toggle]').isVisible(), false, `${name}: toggle hidden when folded`);

        // Expand the route preview.
        await page.click('[data-route-legs-toggle]');
        await page.waitForFunction(() => document.querySelector('#route-gps-legs')?.hidden === false);
        assert.equal(await page.locator('[data-route-mode-toggle]').isVisible(), true, `${name}: toggle visible when expanded`);
        assert.equal(await page.getAttribute('[data-route-mode="shortest"]', 'aria-pressed'), 'true');
        assert.equal(await page.getAttribute('[data-route-mode="streets"]', 'aria-pressed'), 'false');
        const before = await data(page);
        assert.equal(before.routePref, 'shortest');
        assert.equal(before.routeActivePref, 'shortest');
        assert.match(before.routePath, /Greyving Grays/, `${name}: starts with Shortest through Moshi Moshi`);
        if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}-shortest.png`) });

        // Switch this route to Streets only.
        await page.click('[data-route-mode="streets"]');
        await page.waitForFunction((sel) => document.querySelector(sel)?.dataset.routeActivePref === 'streets', canvas);
        const after = await data(page);
        assert.equal(after.routePref, 'shortest', `${name}: Settings default stays Shortest`);
        assert.equal(after.routeActivePref, 'streets', `${name}: active route is Streets only`);
        assert.doesNotMatch(after.routePath, /Greyving Grays|Glutton Greens/, `${name}: switched to Streets only`);
        assert.notEqual(after.routeHops, before.routeHops, `${name}: hop count updated`);
        assert.equal(await page.locator('#route-gps-legs').isVisible(), true, `${name}: stays expanded after toggle`);
        assert.equal(await page.getAttribute('[data-route-mode="shortest"]', 'aria-pressed'), 'false');
        assert.equal(await page.getAttribute('[data-route-mode="streets"]', 'aria-pressed'), 'true');

        // Verify both toggle buttons and footer buttons fit cleanly on one line with no clipping.
        const layout = await page.evaluate(() => {
          const box = document.getElementById('route-gps').getBoundingClientRect();
          const btns = [...document.querySelectorAll('#route-gps-legs .route-gps-mode button, #route-gps-legs .route-gps-legs-foot button')].map((b) => {
            const r = b.getBoundingClientRect();
            return { text: b.textContent.trim(), w: r.width, h: r.height, sw: b.scrollWidth, inside: r.left >= box.left - 1 && r.right <= box.right + 1 };
          });
          return { boxW: box.width, btns };
        });
        for (const b of layout.btns) {
          assert.ok(b.inside, `${name} ${b.text}: stays inside card`);
          assert.ok(b.sw <= b.w + 2, `${name} ${b.text}: not clipped (${b.sw} vs ${b.w})`);
          assert.ok(b.h < 42, `${name} ${b.text}: single-line (${b.h}px)`);
        }
        if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}-streets.png`) });

        // Switch back to Shortest.
        await page.click('[data-route-mode="shortest"]');
        await page.waitForFunction((sel) => document.querySelector(sel)?.dataset.routeActivePref === 'shortest', canvas);
        const back = await data(page);
        assert.match(back.routePath, /Greyving Grays/, `${name}: back to Shortest`);
        await ctx.close();
      };

      await checkView('modern', { viewport: { width: 1386, height: 832 } });
      await checkView('classic', { viewport: { width: 1386, height: 832 } }, '&ui=classic');
      await checkView('phone', { ...(devices?.['iPhone 15 Pro'] || {}), viewport: { width: 402, height: 812 } }, '', true);

      // Identical route in both modes (Otterlane -> Estevan Meadows): expanded preview hides the toggle.
      const sameCtx = await chrome.browser.newContext({ viewport: { width: 1386, height: 832 } });
      await sameCtx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
      const samePage = await sameCtx.newPage();
      samePage.setDefaultTimeout(15000);
      await samePage.goto(`http://127.0.0.1:${server.address().port}${play(OTTERLANE, ESTEVAN)}`);
      await samePage.waitForFunction((sel) => /^\d+\+0=\d+$/.test(document.querySelector(sel)?.dataset.routeHops || '') && !document.getElementById('route-gps')?.hidden, canvas, { timeout: 25000 });
      await samePage.click('[data-route-legs-toggle]');
      await samePage.waitForFunction(() => document.querySelector('#route-gps-legs')?.hidden === false);
      assert.equal((await data(samePage)).routeAltMode, '0', 'identical route sets routeAltMode=0');
      assert.equal(await samePage.locator('#route-gps [data-route-mode-toggle]').isVisible(), false, 'toggle hidden when Shortest and Streets only match');
      await sameCtx.close();
    } finally {
      await chrome.close();
      await server.stop?.();
    }
  });
});
