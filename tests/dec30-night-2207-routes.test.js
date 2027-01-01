/**
 * #2207 (flask — New player navigating to Kajuu):
 * On a fast laptop reload online, map-routes ran onStreetEnter / checkGate before
 * msg:project_world arrived. Because street-jobs had not received the server's built
 * rows yet, closedRoads() reported all ~680 world-built street projects (including 28/31
 * Kajuu streets and the Groddle -> Alakol -> Kajuu corridor) as closed, and
 * streetUnderConstruction() marked them under construction. Active routes failed to
 * reroute (or were dropped by checkGate), and when msg:project_world arrived later,
 * map-routes was never notified so navigation never recovered on that street.
 *
 * Run: node --test tests/dec30-night-2207-routes.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { applyStreetIndex } from '../public/js/street-loader.js?v=40f3b4b8';
import { SUBWAY_STREETS } from '../public/js/street-jobs.js?v=a45bfb57';
import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=1de98666';
import { mapRoutesFeature } from '../public/js/features/map-routes-feature.js?v=9a928d64';
import { createToolConditionState } from '../public/js/tools.js?v=4c56dd02';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const ROOT = join(import.meta.dirname, '..');
const PUB = join(ROOT, 'public');
const read = (rel) => readFileSync(join(PUB, rel), 'utf8');
const INDEX = JSON.parse(read('assets/streets/index.json'));
const GRAPH_JSON = JSON.parse(read('assets/content/signpost-graph.json'));
const CATALOG = JSON.parse(read('assets/content/street-jobs.json'));

const HECHEY = INDEX.default; // GLI2V0UN7RD1T2J (Hechey Track, Groddle Forest)
const KAJUU_STREET = 'GHV15KA8NE42GSP'; // Fesenjan Freeq (Kajuu street project #326)
const [SUBWAY_A, SUBWAY_B] = SUBWAY_STREETS;
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

function makeSignView(toTsid, x = 2200, y = 700) {
  const board = new Display();
  board.x = 0;
  board.y = 0;
  board.hitArea = { x: 0, y: -15, width: 120, height: 30 };
  board.connection = { tsid: toTsid };
  const post = new Display();
  post.x = x;
  post.y = y;
  post.signScale = 1;
  post.signBoards = [board];
  post.addChild(board);
  return post;
}

describe('#2207 online reload before msg:project_world keeps Kajuu navigation working and recovers on world ready', () => {
  const saved = {};
  let client;
  let engine;
  let data;
  let worldReadyCalls;

  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'PIXI', 'groddleProjects']) saved[k] = globalThis[k];
    globalThis.window = { addEventListener() {}, removeEventListener() {}, innerWidth: 1280, innerHeight: 800 };
    const body = new FakeEl('body');
    globalThis.document = {
      baseURI: 'https://groddle.localhost/',
      createElement: (t) => new FakeEl(t),
      createTextNode: (t) => ({ text: t }),
      head: new FakeEl('head'),
      body,
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener() {},
      removeEventListener() {},
    };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try {
        return { ok: true, status: 200, json: async () => JSON.parse(read(rel)) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };
    applyStreetIndex(INDEX);
    const listeners = new Map();
    client = {
      state: 'online',
      me: { id: 42, name: 'Flask' },
      on(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
        return () => listeners.get(type).delete(fn);
      },
      msg(m) {
        for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m);
      },
      send() { return true; },
    };
    data = {};
    worldReadyCalls = 0;
    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      worldLayer: new Display(),
      streetTsid: HECHEY,
      street: { tsid: HECHEY, bounds: { l: -3000, r: 3000, t: -1000, b: 0 }, platforms: [], signposts: [] },
      signViews: [],
      player: { x: 500, y: 800, onGround: true },
      interactables: [],
      inv: {},
      pc: { level: 3, energy: 300, mood: 100, currants: 100 },
      learnedSkills: [],
      unlockedAchievements: [], // New player: NO subway papers
      buffs: {},
      toolState: createToolConditionState(),
      param: () => null,
      placement: () => [],
      homeContext: () => ({ inHome: false }),
      transientInstance: () => false,
      query: (hook, ...args) => {
        if (hook === 'realtimeClient') return client;
        if (hook === 'mapRoutesWorldReady') {
          worldReadyCalls += 1;
          return mapRoutesFeature.mapRoutesWorldReady(...args);
        }
        if (typeof streetJobsFeature[hook] === 'function') return streetJobsFeature[hook](...args);
        if (typeof mapRoutesFeature[hook] === 'function') return mapRoutesFeature[hook](...args);
        return null;
      },
      register: (t) => t,
      unregister: (t) => t.sprite?.destroy?.({ children: true }),
      say() {},
      setData: (k, v) => { data[k] = v; },
      toast() {},
      prompt() {},
      pushActivity() {},
      floatText() {},
      updateHud() {},
      refreshPack() {},
      save() {},
      achievement() {},
      grantAchievement() {},
      playSound() {},
      visitedStreets: () => [],
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(GRAPH_JSON);
    mapRoutesFeature.init(engine);
  });

  after(() => {
    streetJobsFeature.onStreetClear(engine);
    mapRoutesFeature._reset();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  function freshOnlineReload(streetTsid = HECHEY, savedRoute = null) {
    streetJobsFeature.onStreetClear(engine);
    streetJobsFeature.restore({}, engine); // worldKnown resets to false
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(GRAPH_JSON);
    mapRoutesFeature.init(engine);
    if (savedRoute) mapRoutesFeature.restore({ route: savedRoute });
    for (const k of Object.keys(data)) delete data[k];
    worldReadyCalls = 0;
    engine.mode = 'multiplayer';
    engine.unlockedAchievements = [];
    engine.streetTsid = streetTsid;
    engine.street = { tsid: streetTsid, bounds: { l: -3000, r: 3000, t: -1000, b: 0 }, platforms: [], signposts: [] };
    engine.signViews = [];
  }

  function allBuiltWorld() {
    const built = {};
    const at = Date.now() - 3_600_000;
    for (const [id, job] of Object.entries(CATALOG.jobs)) {
      if (job.kind === 'street') built[id] = { at, option: '' };
    }
    return { t: 'project_world', now: Date.now(), built, rest: {} };
  }

  it('before msg:project_world online, closedRoads() and streetUnderConstruction() do not claim world-built Kajuu streets are closed', () => {
    freshOnlineReload(HECHEY);
    assert.equal(streetJobsFeature.roadsKnown(), false, 'roadsKnown is false before project_world');
    assert.deepEqual(streetJobsFeature.closedRoads(), [], 'closedRoads does not claim ~680 world-built streets are closed');
    assert.equal(streetJobsFeature.streetUnderConstruction(KAJUU_STREET, engine), null, 'Kajuu street is not marked under construction');
    assert.equal(streetJobsFeature.travelGate(KAJUU_STREET, engine, { via: 'signpost' }), null, 'signpost gate does not falsely block before project_world');

    // A new player (no papers) can immediately plan a walking route from Groddle to Kajuu before project_world arrives.
    const res = mapRoutesFeature.mapRoute('set', { to: KAJUU_STREET, source: 'player' }, engine);
    assert.equal(res.ok, true, 'route from Hechey Track to Kajuu succeeds before project_world');
    assert.ok(res.route.path.length > 5, 'computed a full walking path');
    assert.equal(res.route.path[0], HECHEY);
    assert.equal(res.route.path.at(-1), KAJUU_STREET);
    assert.equal(data.routeStatus, 'on');
  });

  it('fast reload with a saved Kajuu route (missing/off path) works before project_world and notifies mapRoutesWorldReady when project_world arrives', async () => {
    freshOnlineReload(HECHEY, { destination: KAJUU_STREET, path: null, source: 'player', setAt: 1 });
    streetJobsFeature.onStreetEnter(engine.street, engine);
    mapRoutesFeature.onStreetEnter(engine.street, engine);
    await wait(10);

    assert.equal(streetJobsFeature.roadsKnown(), false);
    assert.equal(data.routeStatus, 'on', 'saved Kajuu route reroutes cleanly instead of getting stuck off-path');
    assert.ok(data.routeNext, 'GPS has a next street immediately');

    // Server sends msg:project_world with the live world's built streets.
    client.msg(allBuiltWorld());
    await wait(10);

    assert.equal(streetJobsFeature.roadsKnown(), true);
    assert.equal(worldReadyCalls, 1, 'msg:project_world notified mapRoutesWorldReady');
    assert.equal(data.routeStatus, 'on');
    assert.equal(mapRoutesFeature.mapRoute('get', null, engine)?.destination, KAJUU_STREET);
  });

  it('mapRoutesWorldReady recovers a route stuck in status=off after reroute-failed while roadsKnown was false, restoring GPS + signpost glow on that street', () => {
    const TOY = { streets: { GA: ['GB'], GB: ['GA', 'GD'], GD: ['GB'] } };
    let known = false;
    let closed = ['GB'];
    const signToB = makeSignView('GB');
    const localData = {};
    const toyEngine = {
      ...engine,
      streetTsid: 'GA',
      street: { tsid: 'GA', bounds: { l: 0, r: 3000, t: -1000, b: 0 }, platforms: [], signposts: [] },
      signViews: [signToB],
      setData: (k, v) => { localData[k] = v; },
      query: (hook) => {
        if (hook === 'roadsKnown') return known;
        if (hook === 'closedRoads') return closed;
        return null;
      },
    };
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(TOY);
    mapRoutesFeature.init(toyEngine);
    mapRoutesFeature.restore({ route: { destination: 'GD', path: null, source: 'player', setAt: 1 } });

    // Initial onStreetEnter while roadsKnown is false and GB appeared closed -> reroute-failed, status 'off'.
    mapRoutesFeature.onStreetEnter(toyEngine.street, toyEngine);
    assert.equal(localData.routeStatus, 'off', 'stuck off-path before world state arrives');
    assert.equal(mapRoutesFeature._highlight(), null, 'no signpost glow while off-path');

    // Now project_world arrives: roadsKnown flips to true, GB is actually open, mapRoutesWorldReady fires.
    known = true;
    closed = [];
    mapRoutesFeature.mapRoutesWorldReady(toyEngine);

    assert.equal(localData.routeStatus, 'on', 'recovered on the same street without leaving');
    assert.equal(localData.routeNext, 'GB');
    assert.equal(localData.routePath, 'GA>GB>GD');
    assert.equal(mapRoutesFeature._highlight()?.kind, 'sign', 'signpost glow restored');
  });

  it('mapRoutesWorldReady replans around a street that turns out to be genuinely unbuilt when project_world arrives', () => {
    // GA - GC - GD (2 hops direct) vs GA - GB - GE - GD (3 hops detour around GC).
    const TOY = { streets: { GA: ['GB', 'GC'], GB: ['GA', 'GE'], GC: ['GA', 'GD'], GE: ['GB', 'GD'], GD: ['GC', 'GE'] } };
    let known = false;
    let closed = [];
    const signToB = makeSignView('GB', 1000, 700);
    const signToC = makeSignView('GC', 2200, 700);
    const localData = {};
    const toyEngine = {
      ...engine,
      streetTsid: 'GA',
      street: { tsid: 'GA', bounds: { l: 0, r: 3000, t: -1000, b: 0 }, platforms: [], signposts: [] },
      signViews: [signToB, signToC],
      setData: (k, v) => { localData[k] = v; },
      query: (hook) => {
        if (hook === 'roadsKnown') return known;
        if (hook === 'closedRoads') return closed;
        return null;
      },
    };
    mapRoutesFeature._reset();
    mapRoutesFeature._setGraph(TOY);
    mapRoutesFeature.init(toyEngine);
    const res = mapRoutesFeature.mapRoute('set', { to: 'GD', source: 'player' }, toyEngine);
    assert.equal(res.ok, true);
    assert.deepEqual(res.route.path, ['GA', 'GC', 'GD'], 'before project_world, routes over GC');
    assert.equal(localData.routeNext, 'GC');

    // project_world arrives and reveals GC is actually still under construction.
    known = true;
    closed = ['GC'];
    mapRoutesFeature.mapRoutesWorldReady(toyEngine);

    assert.equal(localData.routeStatus, 'on');
    assert.equal(localData.routePath, 'GA>GB>GE>GD', 'replanned around closed GC');
    assert.equal(localData.routeNext, 'GB', 'GPS and signpost glow switch to detour');
    assert.equal(mapRoutesFeature._highlight()?.kind, 'sign');
  });

  it('checkGate waits for roadsKnown before replanning a saved subway route for a player without papers', async () => {
    freshOnlineReload(SUBWAY_A, {
      destination: SUBWAY_B,
      path: [SUBWAY_A, SUBWAY_B], // saved subway ride
      source: 'player',
      setAt: 1,
    });
    streetJobsFeature.onStreetEnter(engine.street, engine);
    mapRoutesFeature.onStreetEnter(engine.street, engine);
    await wait(10);

    // Tick before project_world: checkGate must wait until roadsKnown is true.
    mapRoutesFeature.onTick(16, Date.now() + 500, engine);
    assert.equal(data.routeGate, undefined, 'checkGate does not run while roadsKnown is false');
    assert.ok(mapRoutesFeature.mapRoute('get', null, engine), 'route is preserved before project_world');

    // Once project_world arrives with roads built, mapRoutesWorldReady runs checkGate and replans on foot.
    client.msg(allBuiltWorld());
    await wait(10);
    assert.equal(data.routeGate, 'papers:replanned', 'replans cleanly on foot once world roads are known');
    const route = mapRoutesFeature.mapRoute('get', null, engine);
    assert.ok(route && route.path.length > 2, 'walking path replaces the subway hop');
  });

  it('solo mode is unchanged: closedRoads and streetUnderConstruction still report unbuilt streets immediately', () => {
    engine.mode = 'solo';
    streetJobsFeature.onStreetClear(engine);
    streetJobsFeature.restore({}, engine);
    assert.equal(streetJobsFeature.roadsKnown(), true, 'solo knows its roads immediately');
    assert.ok(streetJobsFeature.closedRoads().includes(KAJUU_STREET), 'unbuilt Kajuu street is closed on a fresh solo save');
    assert.ok(streetJobsFeature.streetUnderConstruction(KAJUU_STREET, engine), 'Kajuu street reports under construction in solo');
    engine.mode = 'multiplayer';
  });
});
