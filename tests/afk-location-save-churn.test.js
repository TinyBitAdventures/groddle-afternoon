/**
 * Phase 1 #1: AFK location & routine save churn regression tests.
 *
 * Standing still / AFK used to rewrite `location` every ~8 s with a fresh `savedAt: Date.now()`,
 * bypassing save-store's string equality check (`entries.get(name) === text`) and triggering a
 * full ~600 KB `PUT /groddle/v1/save` every ~10.5 s while completely AFK. Similarly, `playedSeconds`
 * ticking every 5 s caused `savePace.beat()` to dirty `playerState` every `SAVE_SAFETY_MS`.
 *
 * Run: node --test tests/afk-location-save-churn.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import vm from 'node:vm';

import { createMultiplayerSaveStore } from '../public/js/save-store.js?v=493b8cf4';
import { SAVE_SAFETY_MS } from '../public/js/save-pace.js?v=7d154f78';

const gameSrc = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');

function extractFunction(src, name) {
  const at = src.search(new RegExp(`\\nfunction ${name}\\(`));
  assert.ok(at >= 0, `${name} not found in game.js`);
  const brace = src.indexOf('{', src.indexOf(')', at));
  for (let depth = 0, j = brace; j < src.length; j += 1) {
    if (src[j] === '{') depth += 1;
    else if (src[j] === '}' && --depth === 0) return src.slice(at + 1, j + 1);
  }
  throw new Error(`unbalanced braces in ${name}`);
}

function extractLocationAutosaveBlock(src) {
  const start = src.indexOf('  // Persist position while exploring (throttled) + on leave');
  const end = src.indexOf('  // #811: leaving saves everything at once', start);
  assert.ok(start >= 0 && end > start, 'location autosave block not found in game.js');
  return src.slice(start, end);
}

function fakeTimers(start = 1_000_000) {
  let now = start;
  let id = 0;
  const due = new Map();
  return {
    now: () => now,
    setTimeout(fn, ms) {
      due.set(++id, { at: now + Math.max(0, ms), fn });
      return id;
    },
    clearTimeout(t) { due.delete(t); },
    async tick(ms) {
      const until = now + ms;
      for (;;) {
        const next = [...due.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > until) break;
        due.delete(next[0]);
        now = next[1].at;
        next[1].fn();
        for (let i = 0; i < 10; i += 1) await Promise.resolve();
      }
      now = until;
      for (let i = 0; i < 10; i += 1) await Promise.resolve();
    },
  };
}

function makeHarness({ initialEntries = null } = {}) {
  const timers = fakeTimers(2_000_000);
  const puts = [];
  let version = 4;
  const session = new Map();
  const scope = {
    sessionStorage: {
      getItem: (k) => (session.has(k) ? session.get(k) : null),
      setItem: (k, v) => session.set(k, String(v)),
      removeItem: (k) => session.delete(k),
    },
    document: { documentElement: { dataset: {} }, visibilityState: 'visible', addEventListener() {} },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    addEventListener() {},
    dispatchEvent() { return true; },
  };
  const boot = {
    saveUrl: 'https://groddle.localhost/wp-json/groddle/v1/save',
    nonce: 'aaaaaaaaaa',
    version,
    writer: 'afktest012345678',
    player: { id: 42, name: 'IdleGlitch' },
    entries: initialEntries || {
      playerState: '{"savedAt":1000}',
      location: JSON.stringify({ tsid: 'GIF12PMQ5121D68', x: 500, y: 870, savedAt: 1000 }),
    },
  };
  const rawStore = createMultiplayerSaveStore({
    boot,
    scope,
    timers,
    now: timers.now,
    fetch: async (_url, init) => {
      const json = JSON.parse(init.body);
      puts.push(json);
      version += 1;
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ version }) };
    },
  });

  const setCalls = [];
  const saveStore = {
    ...rawStore,
    get: (k) => rawStore.get(k),
    set(k, v) {
      setCalls.push({ key: k, value: v, at: timers.now() });
      return rawStore.set(k, v);
    },
    flush: (o) => rawStore.flush(o),
  };

  const FakeDate = { now: () => timers.now() };
  const ctx = vm.createContext({
    Date: FakeDate,
    Math,
    Number,
    JSON,
    LOCATION_STORAGE_KEY: 'location',
    saveStore,
    currentStreetTsid: 'GIF12PMQ5121D68',
    player: { x: 500, y: 870 },
    state: { started: true },
    homeState: { owned: false, inHome: false },
    streetArriving: false,
    instanceWayBack: () => null,
    engine: { inScene: () => false, sceneReturnTo: null },
    sceneLocationRecord: () => null,
  });

  const saveLocFn = extractFunction(gameSrc, 'savePlayerLocation');
  const autosaveBlock = extractLocationAutosaveBlock(gameSrc);
  vm.runInContext(
    `${saveLocFn}\n${autosaveBlock}\nglobalThis.__api = { savePlayerLocation, saveResumableLocation, maybeAutosaveLocation };`,
    ctx
  );

  return { timers, puts, setCalls, rawStore, ctx, api: ctx.__api };
}

describe('Phase 1 #1: AFK location save churn prevention', () => {
  it('standing still / AFK for 90 seconds triggers zero location writes and zero server PUTs after initial state', async () => {
    const h = makeHarness();

    // First autosave tick on the already-saved boot location: nothing changed -> zero writes.
    h.api.maybeAutosaveLocation(false);
    assert.equal(h.setCalls.length, 0, 'boot spot already stored in saveStore does not dirty on first tick');

    // Simulate 90 seconds AFK (ticker calls maybeAutosaveLocation(false) every 3 s).
    for (let s = 0; s < 90; s += 3) {
      await h.timers.tick(3000);
      h.api.maybeAutosaveLocation(false);
    }

    assert.equal(h.setCalls.length, 0, 'standing AFK for 90 s triggers zero location writes');
    assert.equal(h.puts.length, 0, 'standing AFK for 90 s triggers zero server PUTs');
    assert.equal(h.rawStore.state, 'saved');
  });

  it('after an initial movement save, standing AFK for >60 s triggers zero further writes or PUTs', async () => {
    const h = makeHarness();

    // Move once to establish a fresh saved spot, then let the debounced PUT land.
    h.ctx.player.x = 700;
    h.api.maybeAutosaveLocation(false);
    assert.equal(h.setCalls.length, 1, 'initial moved spot writes location');
    await h.timers.tick(5000);
    assert.equal(h.puts.length, 1, 'debounced PUT lands after default 5 s debounce');
    assert.equal(JSON.parse(h.puts[0].data.entries.location).x, 700);

    // Stand completely AFK for 75 seconds (25 ticks at 3 s each) + direct leave/flush checks.
    for (let s = 0; s < 75; s += 3) {
      await h.timers.tick(3000);
      h.api.maybeAutosaveLocation(false);
    }
    h.api.saveResumableLocation();
    await h.timers.tick(10_000);

    assert.equal(h.setCalls.length, 1, 'zero additional location writes while AFK');
    assert.equal(h.puts.length, 1, 'zero additional server PUTs while AFK');
  });

  it('moving horizontally or vertically saves location (throttled to 8 s while walking on the same street)', async () => {
    const h = makeHarness();
    h.api.maybeAutosaveLocation(false); // initialize lastLocSaveAt

    // Walk continuously: 3 s later (< 8 s) -> throttled.
    await h.timers.tick(3000);
    h.ctx.player.x = 620;
    h.api.maybeAutosaveLocation(false);
    assert.equal(h.setCalls.length, 0, 'walking write throttled before 8 s');

    // 6 s total (< 8 s) -> still throttled.
    await h.timers.tick(3000);
    h.ctx.player.x = 740;
    h.api.maybeAutosaveLocation(false);
    assert.equal(h.setCalls.length, 0, 'walking write still throttled at 6 s');

    // 9 s total (>= 8 s) -> writes location!
    await h.timers.tick(3000);
    h.ctx.player.x = 860;
    h.api.maybeAutosaveLocation(false);
    assert.equal(h.setCalls.length, 1, 'walking writes location once 8 s elapsed');
    assert.equal(JSON.parse(h.rawStore.get('location')).x, 860);

    // Climbing vertically (y changes > 24 px, x unchanged) after 9 s -> writes location!
    await h.timers.tick(9000);
    h.ctx.player.y = 640;
    h.api.maybeAutosaveLocation(false);
    assert.equal(h.setCalls.length, 2, 'vertical movement also saves location');
    assert.equal(JSON.parse(h.rawStore.get('location')).y, 640);
  });

  it('street changes, force=true, and home-state transitions save immediately without waiting 8 s', async () => {
    const h = makeHarness();
    h.ctx.player.x = 600;
    h.api.maybeAutosaveLocation(false);
    assert.equal(h.setCalls.length, 1);

    // Move slightly (< 24 px) within 1 s and call with force=true -> saves immediately.
    await h.timers.tick(1000);
    h.ctx.player.x = 610;
    h.api.maybeAutosaveLocation(true);
    assert.equal(h.setCalls.length, 2, 'force=true saves immediately');
    assert.equal(JSON.parse(h.rawStore.get('location')).x, 610);

    // Street change 1 s later -> saves immediately without waiting 8 s.
    await h.timers.tick(1000);
    h.ctx.currentStreetTsid = 'GCR10157DMK1L0G';
    h.api.maybeAutosaveLocation(false);
    assert.equal(h.setCalls.length, 3, 'street change saves immediately');
    assert.equal(JSON.parse(h.rawStore.get('location')).tsid, 'GCR10157DMK1L0G');

    // #906: homeState.inHome transition at the same spot still writes a fresh savedAt.
    await h.timers.tick(1000);
    h.ctx.homeState = { owned: true, inHome: false };
    h.api.savePlayerLocation();
    assert.equal(h.setCalls.length, 4, 'inHome flag change writes location');
    assert.equal(JSON.parse(h.rawStore.get('location')).inHome, false);
  });

  it('savePlayerState dirty check ignores bare savedAt and playedSeconds drift while AFK', () => {
    const fn = extractFunction(gameSrc, 'savePlayerState');
    assert.match(fn, /\.replace\(\/"savedAt":\\d\+/, 'strips savedAt');
    assert.match(fn, /\.replace\(\/"playedSeconds":\\d\+\(\?:\\\.\\d\+\)\?/, 'strips playedSeconds drift');

    const a = JSON.stringify({ savedAt: 1000, player: { energy: 100, playedSeconds: 3600 }, inventory: {} });
    const b = JSON.stringify({ savedAt: 11000, player: { energy: 100, playedSeconds: 3610.5 }, inventory: {} });
    const c = JSON.stringify({ savedAt: 11000, player: { energy: 95, playedSeconds: 3610.5 }, inventory: {} });
    const norm = (s) => s
      .replace(/"savedAt":\d+/, '"savedAt":0')
      .replace(/"playedSeconds":\d+(?:\.\d+)?/, '"playedSeconds":0');
    assert.equal(norm(a), norm(b), 'only savedAt + playedSeconds changed -> equal');
    assert.notEqual(norm(a), norm(c), 'real gameplay state change -> not equal');
  });

  it('routine save cadence defaults batch changes (5 s debounce / 45 s maxWait / 30 s safety) while flush() writes immediately', async () => {
    assert.equal(SAVE_SAFETY_MS, 30_000);
    const h = makeHarness();

    // Single change waits full 5 s default debounce.
    h.rawStore.set('location', JSON.stringify({ tsid: 'GIF12PMQ5121D68', x: 900, y: 870, savedAt: 3_000_000 }));
    await h.timers.tick(4999);
    assert.equal(h.puts.length, 0, 'batched under default 5 s debounce');
    await h.timers.tick(1);
    assert.equal(h.puts.length, 1, 'sent at 5 s');

    // Continuous changes every 3 s stay batched up to default 45 s maxWaitMs.
    for (let s = 3; s <= 42; s += 3) {
      h.rawStore.set('location', JSON.stringify({ tsid: 'GIF12PMQ5121D68', x: 900 + s, y: 870, savedAt: 3_000_000 + s * 1000 }));
      await h.timers.tick(3000);
    }
    assert.equal(h.puts.length, 1, 'steady activity stays batched under 45 s maxWaitMs');
    await h.timers.tick(3000);
    assert.equal(h.puts.length, 2, 'forced write lands at 45 s maxWaitMs');

    // Explicit flush() (e.g. trade, street exit, beforeunload) still writes immediately.
    h.rawStore.set('location', JSON.stringify({ tsid: 'GCR10157DMK1L0G', x: 100, y: 870, savedAt: 4_000_000 }));
    await h.rawStore.flush();
    assert.equal(h.puts.length, 3, 'explicit flush writes immediately');
  });
});
