/**
 * #1459 (The Catface) + #1392 (flask): Unified Multi-Stop Waypoint Routing + Saved/Shareable Routes.
 * Covers:
 * - Multi-stop queue (add up to 8 stops, cap at 8, reorder, remove, clear, 1-stop parity)
 * - Auto-advance on arrival through intermediate stops to final arrival and clean clear on leave
 * - Saved routes CRUD (save, update, load, delete, cap at 20, localStorage persistence)
 * - Share/import codec (compact code + URL/hash round-trip, TSID validation, invalid & oversized rejection)
 * - Feature wiring (mapRoutesFeature host API, Resource Finder Add Stop, Map street menu, dash-free copy)
 *
 * Run: node --test tests/multi-stop-routes-1459.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROUTE_MAX_STOPS,
  ROUTE_SHARE_MAX_LEN,
  ROUTE_SHARE_PREFIX,
  ROUTE_TEXT,
  SAVED_ROUTES_KEY,
  SAVED_ROUTES_MAX,
  addRouteStop,
  clearRoute,
  createRouteState,
  decodeRouteShare,
  deleteSavedRoute,
  encodeRouteShare,
  enterStreet,
  gpsText,
  loadSavedRoutes,
  moveRouteStop,
  normalizeRouteState,
  planRoute,
  removeRouteStop,
  routeGraph,
  routeStep,
  routeStopIndex,
  routeStops,
  saveSavedRoutes,
  setRouteStops,
  upsertSavedRoute,
} from '../public/js/map-routes.js?v=a25b5d7a';
import { mapRoutesFeature } from '../public/js/features/map-routes-feature.js?v=7316375b';
import { finderFeature } from '../public/js/features/finder-feature.js?v=49a86dae';
import { FINDER_TEXT } from '../public/js/finder.js?v=2fab4688';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { applyStreetIndex } from '../public/js/street-loader.js?v=d2ec8002';
import { streetGraph } from '../public/js/street-graph.js?v=f8e1e050';
import { ROUTE_PREF_SHORTEST, ROUTE_PREF_STREETS, routePref } from '../public/js/route-pref.js?v=3db01881';

const root = join(import.meta.dirname, '..');
const PUB = join(root, 'public');
const json = (rel) => JSON.parse(readFileSync(join(PUB, rel), 'utf8'));
const INDEX = json('assets/streets/index.json');
const GRAPH_JSON = json('assets/content/signpost-graph.json');
const DASH = /[—–]/;

// Chain of 10 toy streets: GA - GB - GC - GD - GE - GF - GG - GH - GI - GJ, plus isolated GZ.
const CHAIN = {
  GA: ['GB'],
  GB: ['GA', 'GC'],
  GC: ['GB', 'GD'],
  GD: ['GC', 'GE'],
  GE: ['GD', 'GF'],
  GF: ['GE', 'GG'],
  GG: ['GF', 'GH'],
  GH: ['GG', 'GI'],
  GI: ['GH', 'GJ'],
  GJ: ['GI'],
  GZ: [],
};

function makeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

describe('multi-stop route queue (pure rules)', () => {
  it('adds up to 8 stops, enforces the 8-stop cap, and blocks consecutive duplicates', () => {
    let s = createRouteState();
    const targets = ['GB', 'GC', 'GD', 'GE', 'GF', 'GG', 'GH', 'GI'];
    for (let i = 0; i < targets.length; i++) {
      const res = addRouteStop(s, CHAIN, { from: 'GA', to: targets[i], findNote: `Note ${i + 1}` });
      assert.equal(res.ok, true, `adding stop ${i + 1} (${targets[i]})`);
      assert.equal(res.stopCount, i + 1);
      s = res.state;
    }
    assert.deepEqual(routeStops(s.route), targets);
    assert.equal(routeStopIndex(s.route), 0);
    assert.equal(s.route.destination, 'GB');
    assert.deepEqual(s.route.path, ['GA', 'GB']);

    // 9th stop is rejected cleanly.
    const ninth = addRouteStop(s, CHAIN, { from: 'GA', to: 'GJ' });
    assert.equal(ninth.ok, false);
    assert.equal(ninth.code, 'queue-full');
    assert.equal(ninth.error, ROUTE_TEXT.queueFull);
    assert.equal(routeStops(ninth.state.route).length, ROUTE_MAX_STOPS);

    // Consecutive duplicate is rejected cleanly.
    const base = addRouteStop(createRouteState(), CHAIN, { from: 'GA', to: 'GC' }).state;
    const dup = addRouteStop(base, CHAIN, { from: 'GA', to: 'GC' });
    assert.equal(dup.ok, false);
    assert.equal(dup.code, 'duplicate-last');
    assert.equal(dup.error, ROUTE_TEXT.alreadyQueued);
    assert.deepEqual(routeStops(dup.state.route), ['GC']);

    // Unreachable stop is rejected without mutating the existing queue.
    const bad = addRouteStop(base, CHAIN, { from: 'GA', to: 'GZ' });
    assert.equal(bad.ok, false);
    assert.deepEqual(routeStops(bad.state.route), ['GC']);
  });

  it('reorders stops up and down and replans when the active stop changes', () => {
    let s = setRouteStops(createRouteState(), CHAIN, ['GC', 'GE', 'GG'], { from: 'GA' }).state;
    assert.deepEqual(routeStops(s.route), ['GC', 'GE', 'GG']);
    assert.equal(s.route.destination, 'GC');
    assert.deepEqual(s.route.path, ['GA', 'GB', 'GC']);

    // Swap upcoming stops 2 and 3 (indices 1 and 2): active leg unchanged.
    let m = moveRouteStop(s, CHAIN, 2, 1, { from: 'GA' });
    assert.equal(m.ok, true);
    assert.equal(m.replanned, false);
    assert.deepEqual(routeStops(m.route), ['GC', 'GG', 'GE']);
    assert.equal(m.route.destination, 'GC');

    // Move stop 2 (GG) up to stop 1 (index 0): replans active leg from GA to GG!
    m = moveRouteStop(m.state, CHAIN, 1, 0, { from: 'GA' });
    assert.equal(m.ok, true);
    assert.equal(m.replanned, true);
    assert.deepEqual(routeStops(m.route), ['GG', 'GC', 'GE']);
    assert.equal(m.route.destination, 'GG');
    assert.deepEqual(m.route.path, ['GA', 'GB', 'GC', 'GD', 'GE', 'GF', 'GG']);
  });

  it('removes upcoming, active, or final stops cleanly and clears when last stop is removed', () => {
    let s = setRouteStops(createRouteState(), CHAIN, ['GC', 'GE', 'GG'], { from: 'GA' }).state;

    // Remove upcoming stop GE (index 1).
    let r = removeRouteStop(s, CHAIN, 1, { from: 'GA' });
    assert.equal(r.ok, true);
    assert.equal(r.cleared, false);
    assert.deepEqual(routeStops(r.route), ['GC', 'GG']);
    assert.equal(r.route.destination, 'GC');

    // Remove current active stop GC (index 0): advances & replans to GG and collapses to 1-stop route.
    r = removeRouteStop(r.state, CHAIN, 0, { from: 'GA' });
    assert.equal(r.ok, true);
    assert.equal(r.cleared, false);
    assert.deepEqual(routeStops(r.route), ['GG']);
    assert.equal(r.route.destination, 'GG');
    assert.deepEqual(r.route.path, ['GA', 'GB', 'GC', 'GD', 'GE', 'GF', 'GG']);
    assert.equal(r.route.stops, undefined, '1-stop route keeps clean single-stop shape');

    // Removing the last remaining stop clears the route.
    r = removeRouteStop(r.state, CHAIN, 0, { from: 'GA' });
    assert.equal(r.ok, true);
    assert.equal(r.cleared, true);
    assert.equal(r.state.route, null);
  });

  it('clearRoute clears an active multi-stop queue cleanly', () => {
    const s = setRouteStops(createRouteState(), CHAIN, ['GC', 'GE', 'GG'], { from: 'GA' }).state;
    const cleared = clearRoute(s, { reason: 'closed' });
    assert.equal(cleared.cleared, true);
    assert.equal(cleared.state.route, null);
    assert.equal(cleared.state.lastCleared, 'closed');
  });

  it('preserves exact 1-stop planRoute and normalizeRouteState compatibility', () => {
    const one = planRoute(createRouteState(), CHAIN, { from: 'GA', to: 'GC', now: 10 });
    assert.equal(one.ok, true);
    assert.deepEqual(one.route, { destination: 'GC', path: ['GA', 'GB', 'GC'], source: 'player', quest: '', setAt: 10, arrivedAt: 0 });
    assert.deepEqual(gpsText(one.route, routeStep(one.route, CHAIN, 'GB')), { to: 'To: GC', next: 'Next: GC', arrived: false });

    const multi = setRouteStops(createRouteState(), CHAIN, ['GC', 'GE'], { from: 'GA', now: 10 }).state;
    assert.deepEqual(normalizeRouteState(JSON.parse(JSON.stringify(multi))), multi);
    const gt = gpsText(multi.route, routeStep(multi.route, CHAIN, 'GB'));
    assert.equal(gt.stopBadge, 'Stop 1 of 2');
    assert.equal(gt.stopIndex, 0);
    assert.equal(gt.stopCount, 2);
  });
});

describe('auto-advance on arrival through intermediate stops to final arrival', () => {
  it('advances from stop 1 -> stop 2 -> stop 3 and clears cleanly on leaving final stop', () => {
    let s = setRouteStops(createRouteState(), CHAIN, ['GC', 'GE', 'GG'], {
      from: 'GA',
      stopNotes: { 0: 'Metal Rock · 3 here', 1: 'Beryl · 2 here', 2: 'Peat · 4 here' },
    }).state;
    assert.equal(s.route.destination, 'GC');
    assert.equal(s.route.findNote, 'Metal Rock · 3 here');

    // Intermediate street GB: stays on leg 1.
    let step = enterStreet(s, CHAIN, 'GB');
    assert.deepEqual(step.events, []);
    assert.equal(step.state.route.destination, 'GC');

    // Arrive at Stop 1 (GC): auto-advances to Stop 2 (GE)!
    step = enterStreet(step.state, CHAIN, 'GC', { now: 100 });
    assert.deepEqual(step.events, ['stop-advanced']);
    assert.equal(step.arrivedStop, 'GC');
    assert.equal(step.nextStop, 'GE');
    assert.equal(step.stopIndex, 1);
    assert.equal(step.stopCount, 3);
    assert.equal(step.state.reached, 1);
    assert.equal(step.state.route.destination, 'GE');
    assert.deepEqual(step.state.route.path, ['GC', 'GD', 'GE']);
    assert.equal(step.state.route.arrivedAt, 0);
    assert.equal(step.state.route.findNote, 'Beryl · 2 here');

    // Walk GD -> arrive at Stop 2 (GE): auto-advances to Stop 3 (GG)!
    step = enterStreet(step.state, CHAIN, 'GD');
    assert.deepEqual(step.events, []);
    step = enterStreet(step.state, CHAIN, 'GE', { now: 200 });
    assert.deepEqual(step.events, ['stop-advanced']);
    assert.equal(step.nextStop, 'GG');
    assert.equal(step.stopIndex, 2);
    assert.equal(step.state.reached, 2);
    assert.equal(step.state.route.destination, 'GG');
    assert.deepEqual(step.state.route.path, ['GE', 'GF', 'GG']);
    assert.equal(step.state.route.findNote, 'Peat · 4 here');

    // Arrive at final Stop 3 (GG): marks arrived + route-complete.
    step = enterStreet(step.state, CHAIN, 'GF');
    step = enterStreet(step.state, CHAIN, 'GG', { now: 300 });
    assert.deepEqual(step.events, ['arrived', 'route-complete']);
    assert.equal(step.state.reached, 3);
    assert.equal(step.state.route.arrivedAt, 300);

    // Leave final stop (GH): clears route cleanly.
    step = enterStreet(step.state, CHAIN, 'GH');
    assert.deepEqual(step.events, ['cleared']);
    assert.equal(step.state.route, null);
    assert.equal(step.state.lastCleared, 'left-destination');
  });

  it('skips leading stop when player loads a saved route while already standing on stop 1', () => {
    const res = setRouteStops(createRouteState(), CHAIN, ['GA', 'GC', 'GE'], { from: 'GA', name: 'Loop' });
    assert.equal(res.ok, true);
    assert.equal(res.skippedCurrent, 1);
    assert.equal(routeStopIndex(res.route), 1);
    assert.equal(res.route.destination, 'GC');
    assert.deepEqual(routeStops(res.route), ['GA', 'GC', 'GE']);
    assert.equal(res.route.routeName, 'Loop');
  });
});

describe('saved routes CRUD & persistence', () => {
  it('saves, persists, updates, enforces 20-route cap, and deletes cleanly', () => {
    const storage = makeStorage();
    assert.deepEqual(loadSavedRoutes({ storage }), []);

    // Save first route
    let up = upsertSavedRoute([], { name: 'Mining Run', stops: ['GB', 'GC', 'GD'], now: 1000 });
    assert.equal(up.ok, true);
    assert.equal(up.updated, false);
    const id1 = up.route.id;
    saveSavedRoutes(up.routes, { storage });
    assert.ok(storage.map.has(SAVED_ROUTES_KEY));

    // Reload from storage
    const loaded = loadSavedRoutes({ storage });
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].name, 'Mining Run');
    assert.deepEqual(loaded[0].stops, ['GB', 'GC', 'GD']);

    // Update existing route by same name (case-insensitive)
    up = upsertSavedRoute(loaded, { name: 'mining run', stops: ['GB', 'GE'], now: 2000 });
    assert.equal(up.ok, true);
    assert.equal(up.updated, true);
    assert.equal(up.routes.length, 1);
    assert.equal(up.route.id, id1);
    assert.deepEqual(up.route.stops, ['GB', 'GE']);

    // Fill up to SAVED_ROUTES_MAX (20) and verify 21st is rejected
    let list = up.routes;
    for (let i = 2; i <= SAVED_ROUTES_MAX; i++) {
      const r = upsertSavedRoute(list, { name: `Route ${i}`, stops: ['GB', 'GC'], now: 2000 + i });
      assert.equal(r.ok, true);
      list = r.routes;
    }
    assert.equal(list.length, SAVED_ROUTES_MAX);
    const overflow = upsertSavedRoute(list, { name: 'Route 21', stops: ['GB', 'GC'], now: 9999 });
    assert.equal(overflow.ok, false);
    assert.equal(overflow.code, 'saved-full');

    // Delete and verify persistence
    const del = deleteSavedRoute(list, id1);
    assert.equal(del.deleted, true);
    assert.equal(del.routes.length, SAVED_ROUTES_MAX - 1);
    saveSavedRoutes(del.routes, { storage });
    assert.equal(loadSavedRoutes({ storage }).some((r) => r.id === id1), false);

    // Corrupt localStorage JSON never throws
    storage.setItem(SAVED_ROUTES_KEY, '{broken json');
    assert.deepEqual(loadSavedRoutes({ storage }), []);
  });
});

describe('share / import encoding & validation', () => {
  const known = new Set(['GA', 'GB', 'GC', 'GD', 'GE', 'GF', 'GG', 'GH', 'GI', 'GJ']);
  const validStreet = (t) => {
    const g = String(t || '').toUpperCase().replace(/^L/, 'G');
    return known.has(g) ? g : '';
  };

  it('round-trips compact codes, URLs, and hash links with optional titles', () => {
    const code = encodeRouteShare({ stops: ['GA', 'GC', 'GE'], name: 'Morning Ore Run' });
    assert.ok(code.startsWith(ROUTE_SHARE_PREFIX));
    const dec = decodeRouteShare(code, { validStreet });
    assert.equal(dec.ok, true);
    assert.deepEqual(dec.stops, ['GA', 'GC', 'GE']);
    assert.equal(dec.name, 'Morning Ore Run');
    assert.equal(dec.invalidCount, 0);
    assert.equal(dec.trimmedCount, 0);

    // Without title
    const plain = encodeRouteShare({ stops: ['GB', 'GD'] });
    const decPlain = decodeRouteShare(plain, { validStreet });
    assert.equal(decPlain.ok, true);
    assert.deepEqual(decPlain.stops, ['GB', 'GD']);
    assert.equal(decPlain.name, '');

    // Full URL form (?route=...&routename=...)
    const url = encodeRouteShare({ stops: ['GA', 'GD', 'GG'], name: 'Farm Loop' }, { baseUrl: 'https://groddleafternoon.com/play/' });
    assert.match(url, /^https:\/\/groddleafternoon\.com\/play\/\?route=GA,GD,GG&routename=Farm%20Loop$/);
    const decUrl = decodeRouteShare(url, { validStreet });
    assert.equal(decUrl.ok, true);
    assert.deepEqual(decUrl.stops, ['GA', 'GD', 'GG']);
    assert.equal(decUrl.name, 'Farm Loop');

    // Hash form (#route=...)
    const decHash = decodeRouteShare('#route=LA,LC&routename=L%20Prefix', { validStreet });
    assert.equal(decHash.ok, true);
    assert.deepEqual(decHash.stops, ['GA', 'GC']);
    assert.equal(decHash.name, 'L Prefix');
  });

  it('filters invalid TSIDs, trims >8 stops, and rejects malformed or oversized inputs', () => {
    // Mixed valid and invalid TSIDs
    const mixed = decodeRouteShare('groddle-route:v1:GA,NOT_A_STREET,<script>,GC,GZZZZZZ', { validStreet });
    assert.equal(mixed.ok, true);
    assert.deepEqual(mixed.stops, ['GA', 'GC']);
    assert.equal(mixed.invalidCount, 3);

    // All invalid TSIDs
    const allBad = decodeRouteShare('groddle-route:v1:BOGUS,DROP_TABLE,12345', { validStreet });
    assert.equal(allBad.ok, false);
    assert.equal(allBad.code, 'no-valid-stops');
    assert.equal(allBad.invalidCount, 3);

    // Random prose / empty rejected
    assert.equal(decodeRouteShare('hello world', { validStreet }).ok, false);
    assert.equal(decodeRouteShare('', { validStreet }).ok, false);
    assert.equal(decodeRouteShare(null, { validStreet }).ok, false);

    // Oversized string rejected
    const huge = `${ROUTE_SHARE_PREFIX}v1:${'GA,'.repeat(200)}`;
    assert.ok(huge.length > ROUTE_SHARE_MAX_LEN);
    const tooLong = decodeRouteShare(huge, { validStreet });
    assert.equal(tooLong.ok, false);
    assert.equal(tooLong.code, 'too-long');

    // >8 valid stops trimmed cleanly to 8
    const ten = decodeRouteShare('groddle-route:v1:GA,GB,GC,GD,GE,GF,GG,GH,GI,GJ', { validStreet });
    assert.equal(ten.ok, true);
    assert.equal(ten.stops.length, ROUTE_MAX_STOPS);
    assert.equal(ten.trimmedCount, 2);
  });
});

describe('mapRoutesFeature + Resource Finder integration', () => {
  const byLabel = (name) => Object.keys(INDEX.streets).find((t) => INDEX.streets[t].label === name);
  const OTTERLANE = byLabel('Otterlane');
  const EGLESGOWN = byLabel('Eglesgown Wanks');
  const GRANGE = byLabel('Gregarious Grange');
  const LOUISE = byLabel('Louise Pasture');
  const ESTEVAN = byLabel('Estevan Meadows');

  let prevStorage;
  let storage;
  let engine;
  let host;

  before(() => {
    prevStorage = globalThis.localStorage;
    storage = makeStorage();
    globalThis.localStorage = storage;
    applyStreetIndex(INDEX);
    mapRoutesFeature._reset();
    finderFeature._reset();
    mapRoutesFeature._setGraph(GRAPH_JSON);
    mapRoutesFeature._setOneWay(null);
    routePref.set(ROUTE_PREF_SHORTEST);

    const data = {};
    const toasts = [];
    const activity = [];
    const achievements = [];
    const sounds = [];
    engine = {
      started: true,
      mode: 'solo',
      unlockedAchievements: ['you_have_papers'],
      streetTsid: OTTERLANE,
      streetIndex: INDEX,
      data,
      toasts,
      activity,
      achievements,
      sounds,
      interactables: [],
      param: (k) => (k === 'finder' ? '1' : ''),
      setData: (k, v) => { data[k] = v; },
      save() {},
      toast: (msg) => { toasts.push(msg); },
      pushActivity: (msg) => { activity.push(msg); },
      achievement: (k, n) => { achievements.push([k, n]); },
      playSound: (s) => { sounds.push(s); },
      homeContext: () => ({ inHome: false }),
      transientInstance: () => false,
      questState: { active: {} },
      query: (hook, ...args) => host.query(hook, ...args),
    };
    host = createFeatureHost([mapRoutesFeature, finderFeature]);
    mapRoutesFeature.init(engine);
  });

  after(() => {
    mapRoutesFeature._reset();
    finderFeature._reset();
    mapRoutesFeature._setGraph(null);
    globalThis.localStorage = prevStorage;
  });

  const enter = (tsid) => {
    engine.streetTsid = tsid;
    mapRoutesFeature.onStreetEnter({ tsid }, engine);
  };

  it('queues stops via host API & Resource Finder, auto-advances on street entry, and saves/shares/imports', () => {
    enter(OTTERLANE);
    // Add stop 1 from Map
    const r1 = engine.query('mapRoute', 'addStop', { to: EGLESGOWN }, engine);
    assert.equal(r1.ok, true);
    assert.equal(r1.stopCount, 1);

    // Add stop 2 from Resource Finder
    const rf = engine.query('finderAddStop', {
      row: { tsid: GRANGE, label: 'Gregarious Grange', count: 3 },
      thing: { id: 'rock_metal_1', name: 'Metal Rock' },
    }, engine);
    assert.equal(rf.ok, true);
    assert.equal(rf.stopCount, 2);

    // Add stop 3
    const r3 = engine.query('mapRoute', 'addStop', { to: ESTEVAN }, engine);
    assert.equal(r3.ok, true);
    assert.equal(r3.stopCount, 3);
    assert.equal(engine.data.routeStopCount, '3');
    assert.equal(engine.data.routeStopIndex, '0');

    // Save the 3-stop route locally
    const saved = engine.query('mapRoute', 'saveRoute', { name: 'Groddle Circuit' }, engine);
    assert.equal(saved.ok, true);
    assert.equal(saved.route.name, 'Groddle Circuit');
    assert.deepEqual(saved.route.stops, [EGLESGOWN, GRANGE, ESTEVAN]);
    assert.equal(engine.query('mapRoute', 'savedList', null, engine).length, 1);

    // Share code round-trip
    const shared = engine.query('mapRoute', 'shareRoute', { id: saved.route.id }, engine);
    assert.equal(shared.ok, true);
    assert.ok(shared.code.startsWith(ROUTE_SHARE_PREFIX));

    // Walk to Stop 1 (Eglesgown Wanks) -> auto-advances to Stop 2 (Gregarious Grange)
    engine.toasts.length = 0;
    enter(EGLESGOWN);
    assert.equal(engine.query('mapRoute', 'get', null, engine).destination, GRANGE);
    assert.equal(engine.data.routeStopIndex, '1');
    assert.ok(engine.toasts.some((t) => t.includes('Eglesgown Wanks') && t.includes('Gregarious Grange')));

    // Walk to Stop 2 (Gregarious Grange) -> auto-advances to Stop 3 (Estevan Meadows)
    enter(GRANGE);
    assert.equal(engine.query('mapRoute', 'get', null, engine).destination, ESTEVAN);
    assert.equal(engine.data.routeStopIndex, '2');

    // Walk to Stop 3 (Estevan Meadows) -> final arrival, then leave -> cleared
    engine.toasts.length = 0;
    enter(ESTEVAN);
    assert.ok(engine.query('mapRoute', 'get', null, engine).arrivedAt > 0);
    assert.ok(engine.toasts.some((t) => t.includes('Route complete')));
    enter(LOUISE);
    assert.equal(engine.query('mapRoute', 'get', null, engine), null);

    // Import from shared code + load saved route + delete saved route
    enter(OTTERLANE);
    const imp = engine.query('mapRoute', 'importRoute', { input: shared.code }, engine);
    assert.equal(imp.ok, true);
    assert.equal(imp.stopCount, 3);
    assert.equal(engine.query('mapRoute', 'get', null, engine).routeName, 'Groddle Circuit');

    // Switching per-route preference preserves the multi-stop queue
    engine.query('mapRoute', 'setPref', { prefer: ROUTE_PREF_STREETS }, engine);
    assert.equal(engine.query('mapRoute', 'stops', null, engine).stops.length, 3);
    engine.query('mapRoute', 'setPref', { prefer: ROUTE_PREF_SHORTEST }, engine);

    const del = engine.query('mapRoute', 'deleteSaved', { id: saved.route.id }, engine);
    assert.equal(del.deleted, true);
    assert.equal(engine.query('mapRoute', 'savedList', null, engine).length, 0);
  });

  it('keeps saved routes in the character save, not the browser, and adopts a v0.115.0 browser list once', () => {
    enter(OTTERLANE);
    let saves = 0;
    const prevSave = engine.save;
    engine.save = () => { saves += 1; };
    storage.map.clear();
    mapRoutesFeature.restore({});
    engine.query('mapRoute', 'addStop', { to: EGLESGOWN }, engine);
    engine.query('mapRoute', 'addStop', { to: GRANGE }, engine);
    saves = 0;
    const saved = engine.query('mapRoute', 'saveRoute', { name: 'Morning loop' }, engine);
    assert.equal(saved.ok, true);
    assert.ok(saves >= 1, 'saving a route asks for a character save');
    assert.equal(storage.map.has(SAVED_ROUTES_KEY), false, 'nothing written to the browser');

    // The slice carries the list, and a restore on another device brings it back.
    const slice = JSON.parse(JSON.stringify(mapRoutesFeature.save()));
    assert.deepEqual(slice.saved.map((r) => r.name), ['Morning loop']);
    assert.deepEqual(slice.saved[0].stops, [EGLESGOWN, GRANGE]);
    mapRoutesFeature.restore({});
    assert.equal(engine.query('mapRoute', 'savedList', null, engine).length, 0);
    mapRoutesFeature.restore(slice);
    assert.deepEqual(engine.query('mapRoute', 'savedList', null, engine).map((r) => r.name), ['Morning loop']);

    // Deleting writes the save too.
    saves = 0;
    engine.query('mapRoute', 'deleteSaved', { id: saved.route.id }, engine);
    assert.ok(saves >= 1);
    assert.deepEqual(mapRoutesFeature.save().saved, []);

    // A save from before this change (no saved key) takes the browser's v0.115.0 list...
    storage.setItem(SAVED_ROUTES_KEY, JSON.stringify([{ id: 'rt_old', name: 'Old list', stops: [ESTEVAN] }]));
    mapRoutesFeature.restore({ route: null });
    assert.deepEqual(engine.query('mapRoute', 'savedList', null, engine).map((r) => r.name), ['Old list']);
    assert.deepEqual(mapRoutesFeature.save().saved.map((r) => r.id), ['rt_old']);
    // ...but a save that already has its own list (even an empty one) keeps it.
    mapRoutesFeature.restore({ saved: [] });
    assert.equal(engine.query('mapRoute', 'savedList', null, engine).length, 0);

    // The list stays capped and clean when a save is edited by hand.
    const many = Array.from({ length: 30 }, (_, i) => ({ id: `rt_${i}`, name: `R${i}`, stops: [EGLESGOWN] }));
    mapRoutesFeature.restore({ saved: [...many, { id: 'bad', name: 'x', stops: 'nope' }] });
    assert.equal(mapRoutesFeature.save().saved.length, SAVED_ROUTES_MAX);

    mapRoutesFeature.restore({});
    storage.map.clear();
    engine.query('mapRoute', 'clear', {}, engine);
    engine.save = prevSave;
  });

  it('wires Add Stop to Route in game.js Map street menu and keeps all player-facing copy dash-free', () => {
    const gameSrc = readFileSync(join(PUB, 'game.js'), 'utf8');
    const menu = gameSrc.slice(gameSrc.indexOf('function openMapStreetMenu('), gameSrc.indexOf('function routeThroughConstruction('));
    assert.match(menu, /id: 'add_stop',\n\s+label: 'Add Stop to Route',/);
    assert.match(menu, /features\.query\('mapRoute', 'addStop', \{ to: street\.tsid, source: 'player' \}, engine\)/);

    for (const [k, v] of Object.entries(ROUTE_TEXT)) {
      if (typeof v === 'string') assert.doesNotMatch(v, DASH, `dash in ROUTE_TEXT.${k}`);
    }
    assert.doesNotMatch(ROUTE_TEXT.stopBadge(0, 3), DASH);
    assert.doesNotMatch(ROUTE_TEXT.stopArrivedNext('A', 'B', 1, 3), DASH);
    assert.doesNotMatch(ROUTE_TEXT.routeComplete('C'), DASH);
    for (const [k, v] of Object.entries(FINDER_TEXT)) {
      if (typeof v === 'string') assert.doesNotMatch(v, DASH, `dash in FINDER_TEXT.${k}`);
    }
    assert.doesNotMatch(FINDER_TEXT.stopQueued(2), DASH);
    assert.doesNotMatch(FINDER_TEXT.activityAddStop(2, 'Otterlane', 'Metal Rock'), DASH);
  });
});
