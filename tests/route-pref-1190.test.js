/**
 * #1190 (Osprey's idea I442; ours, Austin 2026-12-11): Routes in Settings, Shortest or Streets only.
 * Shortest is the route as before (the subway when a ride beats the walk, #785, and the doors into Moshi
 * Moshi, the Giant's region, hub 142, entered from six streets in six regions). Streets only keeps to the
 * streets: no subway leg and no Moshi Moshi door; a place no way on foot reaches gets the shortest route
 * and the route card says so in one line. Saved in the map routes slice (`prefer`); a change plans an
 * open route again. Glitch offered no choice (NetOutgoingGetPathToLocationVO.as sends only loc_tsid).
 * js/route-pref.js, js/map-routes.js (streetsOnlyAvoid, routeOnFoot, offTheStreets), js/street-graph.js
 * (findRoute `avoid`, roadsInto), js/features/map-routes-feature.js (onFootFor), js/ui/settings-window.js,
 * js/classic/classic-prefs.js.
 * The browser part (Chrome, 1386 x 832 Modern and Classic, 402 x 812 touch) holds the lock under 60 s.
 * Run: node --test tests/route-pref-1190.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROUTE_TEXT, enterStreet, isRide, offTheStreets, planRoute, routeGraph, routeOnFoot, streetsOnlyAvoid, subwayRides } from '../public/js/map-routes.js?v=a25b5d7a';
import { findRoute } from '../public/js/street-graph.js?v=f8e1e050';
import { ROUTE_PREF_CHOICES, ROUTE_PREF_LABEL, ROUTE_PREF_SHORTEST, ROUTE_PREF_STREETS, createRoutePref, parseRoutePref, routePref } from '../public/js/route-pref.js?v=3db01881';
import { SUBWAY_STREETS } from '../public/js/street-jobs.js?v=3b80f664';
import { mapRoutesFeature } from '../public/js/features/map-routes-feature.js?v=4b0b30eb';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { applyStreetIndex } from '../public/js/street-loader.js?v=d2ec8002';

const root = join(import.meta.dirname, '..');
const PUB = join(root, 'public');
const json = (rel) => JSON.parse(readFileSync(join(PUB, rel), 'utf8'));
const INDEX = json('assets/streets/index.json');
const GRAPH_JSON = json('assets/content/signpost-graph.json');
const { graph } = routeGraph(GRAPH_JSON);
const label = (t) => INDEX.streets[t]?.label || t;
const hubOf = (t) => String(INDEX.streets[t]?.hubId || '');
const byLabel = (name) => Object.keys(INDEX.streets).find((t) => INDEX.streets[t].label === name);
const RIDES = subwayRides(SUBWAY_STREETS);
const AVOID = streetsOnlyAvoid(graph, hubOf);
const ON_FOOT = { avoid: AVOID };
const inMoshi = (path) => path.some((t) => hubOf(t) === '142');
const rides = (path) => path.filter((t, i) => i && isRide(graph, RIDES, path[i - 1], t)).length;

const OTTERLANE = byLabel('Otterlane');
const GAARE_GRIMS = byLabel('Gaare Grims');
const BUNA_BELT = byLabel('Buna Belt');
const TEOBOCCI = byLabel('Teobocci Shasha');
const GLUTTON_GREENS = byLabel('Glutton Greens');

describe('the setting (js/route-pref.js)', () => {
  it('Routes: Shortest (the default) or Streets only, in plain words', () => {
    assert.equal(ROUTE_PREF_LABEL, 'Routes');
    assert.deepEqual(ROUTE_PREF_CHOICES.map((c) => c.label), ['Shortest', 'Streets only']);
    for (const c of ROUTE_PREF_CHOICES) assert.doesNotMatch(c.hint, /—|\bI\b|\bwe\b/, c.hint);
    assert.equal(parseRoutePref(undefined), ROUTE_PREF_SHORTEST);
    assert.equal(parseRoutePref('streets'), ROUTE_PREF_STREETS);
    assert.equal(parseRoutePref('nonsense'), ROUTE_PREF_SHORTEST);
  });
  it('set tells listeners with why set; load with why load', () => {
    const s = createRoutePref({ win: null });
    const seen = [];
    s.onChange((v, why) => seen.push(`${v}:${why}`));
    s.set('streets');
    s.set('streets');
    s.load('shortest');
    assert.deepEqual(seen, ['streets:set', 'shortest:load']);
  });
});

describe('Streets only in the planner (map-routes.js)', () => {
  it('the Moshi Moshi doors are the six roads into hub 142 from outside; its way out stays', () => {
    assert.deepEqual([...AVOID].map((e) => e.split('>').map(label).join(' > ')).sort(), [
      'Buna Belt > Greyving Grays', 'Cinnabar Chibe > Bilicious Blues', 'Hazy Gate 3 > Yellow Yawning',
      'Indulcet Fames > Organish Chute', 'Tambra Tiss > Duodenal Browns', 'Teobocci Shasha > Glutton Greens',
    ]);
    for (const e of AVOID) assert.equal(hubOf(e.split('>')[1]), '142');
    // A route that starts inside walks out by its signposts.
    const out = findRoute(graph, GLUTTON_GREENS, OTTERLANE, { avoid: AVOID });
    assert.ok(out && !offTheStreets(out, { graph, rides: RIDES, avoid: AVOID }));
  });

  it('Shortest cuts through Moshi Moshi (4 streets); Streets only walks round (9)', () => {
    const short = planRoute({}, graph, { from: BUNA_BELT, to: TEOBOCCI, rides: RIDES }).route.path;
    assert.equal(short.length - 1, 4);
    assert.ok(inMoshi(short));
    const walk = planRoute({}, graph, { from: BUNA_BELT, to: TEOBOCCI, rides: RIDES, onFoot: ON_FOOT }).route.path;
    assert.equal(walk.length - 1, 9);
    assert.ok(!inMoshi(walk));
    assert.equal(offTheStreets(walk, { graph, rides: RIDES, avoid: AVOID }), false);
  });

  it('Shortest rides the subway; Streets only walks the whole way', () => {
    const short = planRoute({}, graph, { from: OTTERLANE, to: GAARE_GRIMS, rides: RIDES }).route.path;
    assert.equal(rides(short), 1);
    const walk = planRoute({}, graph, { from: OTTERLANE, to: GAARE_GRIMS, rides: RIDES, onFoot: ON_FOOT }).route.path;
    assert.equal(rides(walk), 0);
    assert.ok(walk.length > short.length);
    assert.ok(!inMoshi(walk));
  });

  it('a place only a Moshi Moshi door reaches: the shortest route, which leaves the streets', () => {
    const res = planRoute({}, graph, { from: TEOBOCCI, to: GLUTTON_GREENS, rides: RIDES, onFoot: ON_FOOT });
    assert.equal(res.ok, true);
    assert.deepEqual(res.route.path, [TEOBOCCI, GLUTTON_GREENS]);
    assert.equal(offTheStreets(res.route.path, { graph, rides: RIDES, avoid: AVOID }), true);
  });

  it('an island only the subway reaches: the ride, as Shortest', () => {
    const toy = { A: ['B'], B: ['A'], C: [] };
    const toyRides = { A: ['C'], C: ['A'] };
    assert.deepEqual(routeOnFoot(toy, 'A', 'C', { rides: toyRides }, { avoid: new Set() }), ['A', 'C']);
    assert.deepEqual(routeOnFoot(toy, 'A', 'B', { rides: toyRides }, { avoid: new Set() }), ['A', 'B']);
  });

  it('planned again off the route, Streets only keeps to the streets', () => {
    const walk = planRoute({}, graph, { from: OTTERLANE, to: GAARE_GRIMS, rides: RIDES, onFoot: ON_FOOT }).route;
    const res = enterStreet({ route: walk }, graph, byLabel('Estevan Meadows'), { rides: RIDES, onFoot: ON_FOOT });
    assert.deepEqual(res.events, ['rerouted']);
    assert.equal(rides(res.state.route.path), 0);
  });

  it('the card line is plain', () => {
    assert.equal(ROUTE_TEXT.notOnFoot, "There's no way there on streets alone, so this is the shortest route.");
  });
});

describe('the feature plans every route the player\'s way', () => {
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

  it('a change plans the open route again: Shortest rides, Streets only walks, and back', () => {
    go(OTTERLANE);
    assert.equal(mapRoutesFeature.mapRoute('set', { to: GAARE_GRIMS }, engine).ok, true);
    assert.equal(go(OTTERLANE).routeHops, '5+1=6');
    routePref.set(ROUTE_PREF_STREETS);
    assert.equal(engine.data.routePrefReplan, 'replanned');
    assert.equal(engine.data.routePref, 'streets');
    assert.match(engine.data.routeHops, /^\d+\+0=\d+$/);
    assert.equal(engine.data.routeNotOnFoot, '0');
    assert.equal(rides(mapRoutesFeature.mapRoute('get', null, engine).path), 0);
    routePref.set(ROUTE_PREF_SHORTEST);
    assert.equal(engine.data.routeHops, '5+1=6');
  });

  it('a route set while Streets only is on, and the vendor finder\'s find, keep off Moshi Moshi', () => {
    routePref.set(ROUTE_PREF_STREETS);
    go(BUNA_BELT);
    // The game's graph keeps its locked doors (no key held here): the walk round is longer than the toy's 9.
    const walked = findRoute(GRAPH_JSON, BUNA_BELT, TEOBOCCI, { avoid: AVOID });
    assert.ok(walked.length - 1 > 9 && !inMoshi(walked));
    assert.equal(mapRoutesFeature.mapRoute('find', { to: [TEOBOCCI] }, engine).hops, walked.length - 1);
    mapRoutesFeature.mapRoute('set', { to: TEOBOCCI }, engine);
    assert.deepEqual(mapRoutesFeature.mapRoute('get', null, engine).path, walked);
    assert.equal(engine.data.routeNotOnFoot, '0');
    routePref.set(ROUTE_PREF_SHORTEST);
    assert.equal(mapRoutesFeature.mapRoute('find', { to: [TEOBOCCI] }, engine).hops, 4);
  });

  it('only a door gets there: the shortest route, and the card says so', () => {
    routePref.set(ROUTE_PREF_STREETS);
    go(TEOBOCCI);
    assert.equal(mapRoutesFeature.mapRoute('set', { to: GLUTTON_GREENS }, engine).ok, true);
    assert.equal(go(TEOBOCCI).routeNotOnFoot, '1');
    routePref.set(ROUTE_PREF_SHORTEST);
    assert.equal(engine.data.routeNotOnFoot, '0');
  });

  it('saved with the route slice (only when Streets only) and loaded back', () => {
    routePref.set(ROUTE_PREF_STREETS);
    assert.equal(mapRoutesFeature.save().prefer, 'streets');
    routePref.set(ROUTE_PREF_SHORTEST);
    assert.equal('prefer' in mapRoutesFeature.save(), false);
    mapRoutesFeature.restore({ prefer: 'streets' });
    assert.equal(routePref.get(), 'streets');
    mapRoutesFeature.restore({});
    assert.equal(routePref.get(), 'shortest');
  });
});

describe('the controls', () => {
  const settings = readFileSync(join(PUB, 'js/ui/settings-window.js'), 'utf8');
  const prefs = readFileSync(join(PUB, 'js/classic/classic-prefs.js'), 'utf8');
  const classic = readFileSync(join(PUB, 'css/classic.css'), 'utf8');
  it('Modern Settings (Controls) and Classic Preferences both carry Routes', () => {
    assert.match(settings, /routePrefControl: 'settings'/);
    assert.match(prefs, /'data-route-pref-control': 'prefs'/);
    assert.match(prefs, /onRoutePrefChange\(sync\)/);
    assert.match(classic, /\.prefs-window fieldset:is\(\.prefs-routes, \.prefs-notice-time\) \{/);
    assert.ok(classic.includes(':root[data-ui="classic"] #game-root .route-gps-note {'));
  });
});

let chromium = null;
let devices = null;
try {
  await import('../tools/qa/playwright-env.mjs');
  ({ chromium, devices } = await import('playwright'));
} catch { /* no Playwright */ }

const SHOTS = process.env.ROUTE_PREF_SHOTS || '';
const play = (from, to) => `/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&awardautoclose=1&hstip=0&seasonnotice=off&subwaypapers=1&streetdemo=${from}&routedemo=${to}`;

describe('the setting in the browser', { skip: !chromium && 'no playwright' }, () => {
  it('Modern Settings, Classic Preferences and a phone: Streets only plans the route again', { timeout: 15 * 60_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: PUB });
    const chrome = await openBrowser({ label: 'route pref 1190', waitMs: 14 * 60_000 });
    const canvas = 'canvas[aria-label="Groddle game world"]';
    const data = (page) => page.evaluate((sel) => ({ ...document.querySelector(sel).dataset }), canvas);
    try {
      const open = async (ctxOpts, url) => {
        const ctx = await chrome.browser.newContext(ctxOpts);
        await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
        const page = await ctx.newPage();
        page.setDefaultTimeout(15000);
        await page.goto(`http://127.0.0.1:${server.address().port}${url}`);
        await page.waitForFunction((sel) => /^\d+\+\d+=\d+$/.test(document.querySelector(sel)?.dataset.routeHops || '') && !document.getElementById('route-gps')?.hidden, canvas, { timeout: 25000 });
        return { ctx, page };
      };
      const shot = (page, name) => (SHOTS ? page.screenshot({ path: join(SHOTS, name) }) : null);
      const modernStreets = async (page, press = 'click') => {
        await page.locator('#more-btn')[press]();
        await page.locator('#settings-btn')[press]();
        await page.locator('[data-settings-tab="controls"]')[press]();
        const pick = page.locator('[data-route-pref-control="settings"] button[data-value="streets"]');
        await pick[press]();
        assert.equal(await pick.getAttribute('aria-pressed'), 'true');
      };

      // Modern, Buna Belt to Teobocci Shasha with every road built (&openroads=1; a fresh game's closed
      // roads leave no way round on foot): Shortest cuts through Moshi Moshi, Streets only walks round.
      const desk = await open({ viewport: { width: 1386, height: 832 } }, `${play(BUNA_BELT, TEOBOCCI)}&openroads=1`);
      const before = await data(desk.page);
      assert.match(before.routePath, /Greyving Grays/);
      await modernStreets(desk.page);
      await shot(desk.page, 'modern-settings.png');
      await desk.page.keyboard.press('Escape');
      let d = await data(desk.page);
      assert.equal(d.routePref, 'streets');
      assert.equal(d.routePrefReplan, 'replanned');
      assert.doesNotMatch(d.routePath, /Greyving Grays|Glutton Greens/);
      assert.equal(d.routeNotOnFoot, '0');
      await desk.page.click('#route-gps .route-gps-text');
      await shot(desk.page, 'modern-card.png');
      await desk.ctx.close();

      // Classic, Teobocci Shasha to Glutton Greens (inside Moshi Moshi): only its door gets there.
      const old = await open({ viewport: { width: 1386, height: 832 } }, `${play(TEOBOCCI, GLUTTON_GREENS)}&ui=classic`);
      // The Your Papers award card (&subwaypapers=1) takes the keys until it closes itself.
      for (let i = 0; i < 30 && !(await old.page.locator('#prefs-window').isVisible().catch(() => false)); i++) {
        await old.page.mouse.click(5, 5);
        await old.page.keyboard.press(',');
        await old.page.waitForTimeout(400);
      }
      await old.page.locator('[data-route-pref-control="prefs"] input[value="streets"]').check();
      await shot(old.page, 'classic-prefs.png');
      await old.page.locator('#prefs-window .prefs-done').click();
      d = await data(old.page);
      assert.equal(d.routePref, 'streets');
      assert.equal(d.routeNotOnFoot, '1');
      const note = await old.page.locator('#route-gps .route-gps-note');
      assert.equal(await note.isVisible(), true);
      assert.equal(await note.textContent(), ROUTE_TEXT.notOnFoot);
      await shot(old.page, 'classic-card.png');
      await old.ctx.close();

      // A 402 x 812 phone: the Settings sheet, then the card's line.
      const phone = await open({ ...devices['iPhone 15 Pro'], viewport: { width: 402, height: 812 } }, play(TEOBOCCI, GLUTTON_GREENS));
      await modernStreets(phone.page, 'tap');
      await shot(phone.page, 'phone-settings.png');
      await phone.page.locator('#settings-window .settings-done').tap();
      d = await data(phone.page);
      assert.equal(d.routePref, 'streets');
      assert.equal(d.routeNotOnFoot, '1');
      if (d.routeGpsChip === '1') await phone.page.tap('#route-gps .route-gps-arrow');
      await phone.page.waitForTimeout(300);
      assert.equal(await phone.page.locator('#route-gps .route-gps-note').isVisible(), true);
      await shot(phone.page, 'phone-card.png');
      await phone.ctx.close();
    } finally {
      await chrome.close();
      await server.stop?.();
    }
  });
});
