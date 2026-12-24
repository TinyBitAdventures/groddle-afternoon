/**
 * The route card's hops (Austin 2026-12-11, the remake's own: Glitch's GpsUI.as showed only "To:" and
 * "Next:"). Option B: under To and Next, a green "N streets" chip, a purple "N rides" chip and the total
 * hops left; a hop is walking onto the next street, or one subway ride however many stops it passes.
 * Counted from where you are, so it goes down on each arrival and follows a route planned again.
 * Option D: the card's body is a button (aria-expanded) that opens the legs left, numbered, walking
 * green and rides purple, the leg you are on marked "you are here"; again, Escape or Fold up folds it.
 * On a phone (440 px and narrower) the chips drop their icons.
 * js/map-routes.js routeHops, hopsText, routeLegs, legText; js/features/map-routes-feature.js
 * (renderHops, setLegsOpen, canvas routeHops / routeLegs / routeLegsOpen).
 * The browser part (Chrome, 1386 x 832 and 402 x 812 touch) holds the lock under 60 s.
 * Run: node --test tests/route-card-hops.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { enterStreet, hopsText, isRide, legStep, legText, planRoute, routeGraph, routeHops, routeLegs, routeStep, subwayRides } from '../public/js/map-routes.js?v=a25b5d7a';
import { SUBWAY_STREETS } from '../public/js/street-jobs.js?v=8ae8a413';
import { CAR_TSID, STATIONS, SUBWAY_LINE, findStation, stationByTsid } from '../public/js/subway.js?v=132d381e';
import { mapRoutesFeature } from '../public/js/features/map-routes-feature.js?v=8f4a88be';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { applyStreetIndex } from '../public/js/street-loader.js?v=d488b374';
import { resolveTokens } from './css-tokens.js';
import { parseColour } from '../tools/tokens/colour.mjs';

const root = join(import.meta.dirname, '..');
const PUB = join(root, 'public');
const json = (rel) => JSON.parse(readFileSync(join(PUB, rel), 'utf8'));
const INDEX = json('assets/streets/index.json');
const GRAPH_JSON = json('assets/content/signpost-graph.json');
const { graph } = routeGraph(GRAPH_JSON);
const label = (t) => INDEX.streets[t]?.label || t;
const byLabel = (name) => Object.keys(INDEX.streets).find((t) => INDEX.streets[t].label === name);
const RIDES = subwayRides(SUBWAY_STREETS);
const LINES = { forwards: SUBWAY_LINE.forwards_name, backwards: SUBWAY_LINE.backwards_name };
const ride = (a, b) => isRide(graph, RIDES, a, b);
const OPTS = { ride, graph, stations: STATIONS, lines: LINES, label };
const surface = (st) => st.surfaceStreetTsid;
const src = readFileSync(join(PUB, 'js/features/map-routes-feature.js'), 'utf8');
const classic = readFileSync(join(PUB, 'css/classic.css'), 'utf8');

// Otterlane (Groddle Meadow) to Gaare Grims (Andra): two streets to Gregarious Grange, the Blue Line two
// stops to Kongu Hop, three streets on.
const OTTERLANE = byLabel('Otterlane');
const ESTEVAN = byLabel('Estevan Meadows');
const GAARE_GRIMS = byLabel('Gaare Grims');
const GRANGE = findStation('Gregarious Grange');
const KONGU = findStation('Kongu Hop');
const JUTUAN = findStation('Jutuan Central');
const GFJ = findStation('Groddle Forest Junction');
const BLUE_MOUNTAIN_BORE = 'GLIE7307LTG11T2';

const planned = (from, to) => planRoute({}, graph, { from, to, rides: RIDES }).route;
const hopsAt = (route, where) => routeHops(legStep(route, graph, where, { rides: RIDES, stations: STATIONS, lines: LINES, label }).remaining, ride);

describe('counting the hops left (map-routes.js routeHops)', () => {
  const route = planned(OTTERLANE, GAARE_GRIMS);

  it('streets and rides broken out: 5 streets and 1 ride, 6 hops', () => {
    assert.deepEqual(route.path.map(label), ['Otterlane', 'Eglesgown Wanks', 'Gregarious Grange', 'Kongu Hop', 'Telanga Tops', 'Arisa Annex', 'Gaare Grims']);
    assert.deepEqual(hopsAt(route, { street: OTTERLANE }), { streets: 5, rides: 1, total: 6 });
  });

  it('a ride with many stops counts once', () => {
    const long = planned(surface(JUTUAN), BLUE_MOUNTAIN_BORE);
    // Jutuan Central to Groddle Forest Junction is three stops on the Red Line, then two streets.
    assert.deepEqual(long.path, [surface(JUTUAN), surface(GFJ), 'GLI2V30ECRD1GAU', BLUE_MOUNTAIN_BORE]);
    assert.deepEqual(hopsAt(long, { street: surface(JUTUAN) }), { streets: 2, rides: 1, total: 3 });
    assert.equal(routeLegs(legStep(long, graph, { street: surface(JUTUAN) }, { rides: RIDES, stations: STATIONS, lines: LINES, label }).remaining, OPTS)[0].stops, 3);
  });

  it('recounted on each arrival, the ride included until you are off the train', () => {
    const at = (where) => hopsAt(route, where);
    assert.deepEqual(at({ street: byLabel('Eglesgown Wanks') }), { streets: 4, rides: 1, total: 5 });
    assert.deepEqual(at({ street: surface(GRANGE) }), { streets: 3, rides: 1, total: 4 });
    assert.deepEqual(at({ station: GRANGE }), { streets: 3, rides: 1, total: 4 }, 'on the platform the ride is still ahead');
    assert.deepEqual(at({ car: true, stop: findStation('Thiruvan Thrive') }), { streets: 3, rides: 1, total: 4 }, 'in the train it is the leg you are on');
    assert.deepEqual(at({ station: KONGU }), { streets: 3, rides: 0, total: 3 }, 'off at the stop: the ride is done');
    assert.deepEqual(at({ street: byLabel('Arisa Annex') }), { streets: 1, rides: 0, total: 1 });
    assert.deepEqual(at({ street: GAARE_GRIMS }), { streets: 0, rides: 0, total: 0 }, 'arrived');
  });

  it('a route with no ride counts streets only', () => {
    const walk = planned(OTTERLANE, byLabel('Louise Pasture'));
    assert.deepEqual(hopsAt(walk, { street: OTTERLANE }), { streets: 1, rides: 0, total: 1 });
    assert.deepEqual(routeHops([], ride), { streets: 0, rides: 0, total: 0 });
  });

  it('recounted when the route is planned again from off it', () => {
    // Wander two streets off (Estevan Meadows, two streets from Otterlane): no road there leads onto the route.
    assert.equal(routeStep(route, graph, ESTEVAN).status, 'off');
    const res = enterStreet({ route }, graph, ESTEVAN, { rides: RIDES });
    assert.deepEqual(res.events, ['rerouted']);
    const again = res.state.route;
    assert.deepEqual(again.path.map(label).slice(0, 4), ['Estevan Meadows', 'Ritzrock Rise', 'Gregarious Grange', 'Kongu Hop']);
    assert.deepEqual(hopsAt(again, { street: ESTEVAN }), { streets: 5, rides: 1, total: 6 });
  });
});

describe('the words: singulars and the total (hopsText)', () => {
  it('plural and singular', () => {
    assert.deepEqual(hopsText({ streets: 5, rides: 2, total: 7 }), { streets: '5 streets', rides: '2 rides', total: '7', unit: 'hops', sentence: '7 hops left: 5 streets on foot, 2 subway rides' });
    const one = hopsText({ streets: 1, rides: 1, total: 2 });
    assert.equal(one.streets, '1 street');
    assert.equal(one.rides, '1 ride');
    assert.equal(one.sentence, '2 hops left: 1 street on foot, 1 subway ride');
  });
  it('the last hop reads "1 street" and 1 hop; no rides, no rides chip', () => {
    const last = hopsText({ streets: 1, rides: 0, total: 1 });
    assert.equal(last.streets, '1 street');
    assert.equal(last.rides, '');
    assert.equal(last.total, '1');
    assert.equal(last.unit, 'hop');
  });
});

describe('the legs left (routeLegs, legText)', () => {
  const route = planned(OTTERLANE, GAARE_GRIMS);
  const legs = (where) => routeLegs(legStep(route, graph, where, { rides: RIDES, stations: STATIONS, lines: LINES, label }).remaining, OPTS);

  it('walking runs and each ride, the ride named as the subway names it', () => {
    const list = legs({ street: OTTERLANE });
    assert.deepEqual(list.map((l) => [l.kind, l.hops]), [['walk', 2], ['ride', 1], ['walk', 3]]);
    assert.deepEqual(list.map((l) => legText(l, label)), [
      { title: 'Walk 2 streets', detail: 'Eglesgown Wanks → Gregarious Grange' },
      { title: 'Subway, 2 stops', detail: `${SUBWAY_LINE.backwards_name}, Gregarious Grange to Kongu Hop` },
      { title: 'Walk 3 streets to Gaare Grims', detail: 'Via Telanga Tops → Arisa Annex' },
    ]);
    assert.equal(list.at(-1).last, true);
  });

  it('the first leg is where you are, and they go as you go', () => {
    assert.deepEqual(legs({ station: GRANGE }).map((l) => l.kind), ['ride', 'walk']);
    assert.deepEqual(legs({ street: byLabel('Arisa Annex') }).map((l) => legText(l, label)), [{ title: 'Walk 1 street to Gaare Grims', detail: '' }]);
    assert.deepEqual(legs({ street: GAARE_GRIMS }), []);
  });

  it('a long walk names its first and last street; one stop is singular', () => {
    const many = ['A', 'B', 'C', 'D', 'E', 'F'];
    const walk = routeLegs(many, { label: (t) => t });
    assert.deepEqual(legText({ ...walk[0], last: false }, (t) => t), { title: 'Walk 5 streets', detail: 'B → … → F' });
    assert.deepEqual(legText(walk[0], (t) => t), { title: 'Walk 5 streets to F', detail: 'Via B → … → E' });
    assert.equal(legText({ kind: 'ride', stops: 1, line: 'Red Line', fromStation: 'A', toStation: 'B' }).title, 'Subway, 1 stop');
  });
});

describe('the feature counts on each arrival and when planned again', () => {
  let engine;
  let stop = null;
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
      interactables: [],
      setData: (k, v) => { data[k] = v; },
      save() {},
      homeContext: () => ({ inHome: false }),
      transientInstance: () => false,
      questState: { active: {} },
      query: (hook) => {
        const at = stationByTsid(engine.streetTsid) || (engine.streetTsid === CAR_TSID ? stop : null);
        return hook === 'mapStreet' && at ? { tsid: at.surfaceStreetTsid, hubId: at.surfaceHubId } : null;
      },
    };
    createFeatureHost([mapRoutesFeature]);
  });
  after(() => {
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(null);
  });
  const go = (tsid, at = null) => {
    stop = at;
    engine.streetTsid = tsid;
    mapRoutesFeature.onStreetEnter({ tsid }, engine);
    return [engine.data.routeHops, engine.data.routeLegs];
  };

  it('down by one on each street, the ride once', () => {
    go(OTTERLANE);
    assert.equal(mapRoutesFeature.mapRoute('set', { to: GAARE_GRIMS }, engine).ok, true);
    assert.deepEqual(go(OTTERLANE), ['5+1=6', 'walk:2,ride:2,walk:3']);
    assert.deepEqual(go(byLabel('Eglesgown Wanks')), ['4+1=5', 'walk:1,ride:2,walk:3']);
    assert.deepEqual(go(surface(GRANGE)), ['3+1=4', 'ride:2,walk:3']);
    assert.deepEqual(go(GRANGE.streetTsid), ['3+1=4', 'ride:2,walk:3']);
    assert.deepEqual(go(CAR_TSID, GRANGE), ['3+1=4', 'ride:2,walk:3']);
    assert.deepEqual(go(KONGU.streetTsid), ['3+0=3', 'walk:3']);
    assert.deepEqual(go(byLabel('Arisa Annex')), ['1+0=1', 'walk:1']);
    assert.deepEqual(go(GAARE_GRIMS), ['', ''], 'arrived: no count');
  });

  it('a wander off the route plans it again, and the count follows', () => {
    go(OTTERLANE);
    mapRoutesFeature.mapRoute('set', { to: GAARE_GRIMS }, engine);
    assert.deepEqual(go(byLabel('Eglesgown Wanks')), ['4+1=5', 'walk:1,ride:2,walk:3']);
    const [hops, legs] = go(ESTEVAN);
    assert.equal(mapRoutesFeature.mapRoute('get', null, engine).path[0], ESTEVAN, 'planned again from here');
    assert.deepEqual([hops, legs], ['5+1=6', 'walk:2,ride:2,walk:3']);
  });
});

describe('the card: markup, colours and Classic', () => {
  it('the body is a real button with aria-expanded and aria-controls; the arrow and × stay their own', () => {
    assert.match(src, /<button type="button" class="route-gps-text" aria-expanded="false" aria-controls="route-gps-legs"/);
    assert.match(src, /<button type="button" class="route-gps-x" aria-label="Clear this route"/);
    assert.match(src, /<button type="button" class="route-gps-fold" aria-label="Fold up the route's legs"/);
    assert.match(src, /e\.key !== 'Escape' \|\| !legsOpen/);
  });

  it('the chip and leg colours are tokens, each text 4.5:1 or better', () => {
    const lum = (name) => {
      const [r, g, b] = parseColour(resolveTokens(`var(${name})`)).slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    for (const [ink, bg] of [['--route-walk-ink', '--route-walk-bg'], ['--route-ride-ink', '--route-ride-bg'], ['--route-walk-ink', '--surface-card'], ['--route-ride-ink', '--surface-card'],
      ['--text-inverse', '--route-walk-ink'], ['--text-inverse', '--route-ride-ink'],
      ['--c-classic-route-walk', '--c-classic-route-walk-bg'], ['--c-classic-route-ride', '--c-classic-route-ride-bg'], ['--c-classic-panel', '--c-classic-route-walk'], ['--c-classic-panel', '--c-classic-route-ride']]) {
      assert.ok(ratio(ink, bg) >= 4.5, `${ink} on ${bg}: ${ratio(ink, bg).toFixed(2)}:1`);
    }
  });

  it('Classic restyles the same hooks under :root[data-ui="classic"]', () => {
    for (const sel of ['.route-gps-chip.is-walk', '.route-gps-chip.is-ride', '.route-gps-total b', '.route-gps-legs', '.route-gps-leg.is-walk.is-here .route-gps-leg-n', '.route-gps-legs-foot button']) {
      assert.ok(classic.includes(`:root[data-ui="classic"] #game-root ${sel} {`), sel);
    }
  });

  it('on a phone the chips drop their icons', () => {
    assert.match(src, /@media \(max-width:440px\)\{\.route-gps-chip svg\{display:none\}/);
  });
});

let chromium = null;
let devices = null;
try {
  await import('../tools/qa/playwright-env.mjs');
  ({ chromium, devices } = await import('playwright'));
} catch { /* no Playwright */ }

// A fresh game's closed roads (street projects) shut Andra: Kala Close in Jethimadh is open, two streets to
// Gregarious Grange, the subway to Onto Parada, three streets on (the counts are read from the page).
const PLAY = `/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&awardautoclose=1&hstip=0&seasonnotice=off&subwaypapers=1&streetdemo=${OTTERLANE}&routedemo=${byLabel('Kala Close')}`;

describe('the card in the browser', { skip: !chromium && 'no playwright' }, () => {
  it('desktop 1386 x 832 and a 402 x 812 phone: counts, the legs open and fold, the phone chips without icons', { timeout: 15 * 60_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: PUB });
    const chrome = await openBrowser({ label: 'route card hops', waitMs: 14 * 60_000 });
    try {
      const open = async (ctxOpts) => {
        const ctx = await chrome.browser.newContext(ctxOpts);
        await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
        const page = await ctx.newPage();
        page.setDefaultTimeout(15000);
        await page.goto(`http://127.0.0.1:${server.address().port}${PLAY}`);
        await page.waitForFunction(() => /^\d+\+[1-9]\d*=\d+$/.test(document.querySelector('canvas[aria-label="Groddle game world"]')?.dataset.routeHops || '') && !document.getElementById('route-gps')?.hidden, null, { timeout: 25000 });
        return { ctx, page };
      };
      const read = (page) => page.evaluate(() => {
        const el = document.getElementById('route-gps');
        const body = el.querySelector('.route-gps-text');
        const chips = [...el.querySelectorAll('.route-gps-chip')].filter((c) => !c.hidden);
        return {
          chips: chips.map((c) => c.textContent.trim()),
          icons: chips.map((c) => getComputedStyle(c.querySelector('svg')).display !== 'none'),
          total: el.querySelector('.route-gps-total').textContent.trim(),
          expanded: body.getAttribute('aria-expanded'),
          legs: el.querySelector('.route-gps-legs').hidden ? null : [...el.querySelectorAll('.route-gps-leg')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()),
          chip: document.querySelector('canvas[aria-label="Groddle game world"]').dataset.routeGpsChip,
          hops: document.querySelector('canvas[aria-label="Groddle game world"]').dataset.routeHops,
          legKinds: document.querySelector('canvas[aria-label="Groddle game world"]').dataset.routeLegs,
        };
      });

      const desk = await open({ viewport: { width: 1386, height: 832 } });
      let r = await read(desk.page);
      const [streets, rides, total] = r.hops.split(/[+=]/).map(Number);
      const words = hopsText({ streets, rides, total });
      assert.deepEqual(r.chips, [words.streets, words.rides]);
      assert.deepEqual(r.icons, [true, true]);
      assert.equal(r.total, `${total}${words.unit}`);
      assert.equal(r.expanded, 'false');
      assert.equal(r.legs, null);
      await desk.page.click('#route-gps .route-gps-text');
      r = await read(desk.page);
      assert.equal(r.expanded, 'true');
      const kinds = r.legKinds.split(',');
      assert.equal(r.legs.length, kinds.length);
      assert.ok(kinds.some((k) => k.startsWith('ride:')), r.legKinds);
      assert.match(r.legs[0], /^1Walk \d+ streets?.*you are here$/);
      assert.ok(!r.legs.slice(1).some((t) => t.includes('you are here')));
      assert.match(r.legs[kinds.findIndex((k) => k.startsWith('ride:'))], /Subway, \d+ stops?(Red|Blue) Line, /);
      // #1249: footer buttons ("Open the Map", "Fold up") stay single-line and unclipped, even on a narrow card.
      const footCheck = await desk.page.evaluate(() => {
        const gps = document.getElementById('route-gps');
        const measure = () => [...gps.querySelectorAll('.route-gps-legs-foot button')].map((b) => {
          const range = document.createRange();
          range.selectNodeContents(b);
          return { text: b.textContent.trim(), lines: range.getClientRects().length, clipH: b.scrollHeight > b.clientHeight + 1, clipW: b.scrollWidth > b.clientWidth + 1 };
        });
        const normal = measure();
        const prev = gps.style.width;
        gps.style.width = '176px';
        const narrow = measure();
        gps.style.width = prev;
        return { normal, narrow };
      });
      for (const list of [footCheck.normal, footCheck.narrow]) {
        // I407: Add a note, on a route that says nothing of what it is for.
        assert.deepEqual(list.map((b) => b.text), ['Add a note', 'Open the Map', 'Fold up']);
        for (const b of list) {
          assert.equal(b.lines, 1, `${b.text} wrapped to ${b.lines} lines`);
          assert.equal(b.clipH, false, `${b.text} clipped vertically`);
          assert.equal(b.clipW, false, `${b.text} clipped horizontally`);
        }
      }
      // Escape folds it, Enter opens it again (the body reached by the keyboard), Fold up folds it.
      await desk.page.keyboard.press('Escape');
      assert.equal((await read(desk.page)).expanded, 'false');
      await desk.page.evaluate(() => document.activeElement?.blur());
      await desk.page.focus('#route-gps .route-gps-text');
      await desk.page.keyboard.press('Enter');
      assert.equal((await read(desk.page)).expanded, 'true');
      await desk.page.click('#route-gps .route-gps-fold');
      assert.equal((await read(desk.page)).expanded, 'false');
      await desk.ctx.close();

      const phone = await open({ ...devices['iPhone 15 Pro'], viewport: { width: 402, height: 812 } });
      if ((await read(phone.page)).chip === '1') await phone.page.tap('#route-gps .route-gps-arrow');
      await phone.page.waitForTimeout(300);
      r = await read(phone.page);
      assert.equal(r.chips.length, 2);
      assert.deepEqual(r.icons, [false, false], 'no icons on a phone');
      await phone.page.tap('#route-gps .route-gps-text');
      assert.equal((await read(phone.page)).expanded, 'true');
      await phone.ctx.close();
    } finally {
      await chrome.close();
      await server.stop?.();
    }
  });
});
