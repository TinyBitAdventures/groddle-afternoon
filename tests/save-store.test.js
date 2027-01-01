/**
 * The save interface (js/save-store.js): solo saves keep the exact
 * localStorage keys the game has always written and the browser store
 * round-trips raw strings untouched (phase 1); the multiplayer store serves
 * the save from memory and writes it back to Minn in the background, never
 * touching localStorage, and solo backups snapshot and restore a solo save
 * only (phase 2).
 */
import assert from 'node:assert/strict';
import { describe, it, afterEach } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

import {
  SAVE_CHOICE_EVENT,
  MULTIPLAYER_SAVE_KIND,
  MULTIPLAYER_SAVE_UNAVAILABLE,
  SAVE_ENTRY_NAMES,
  SAVE_FORMAT,
  SAVE_KEYS,
  SAVE_STATES,
  SOLO_SAVE_KIND,
  createBrowserSaveStore,
  createMultiplayerSaveStore,
  createSaveStore,
  createSaveSync,
  freezeSoloSaves,
  restoreSoloSave,
  saveStore,
  savedAtOf,
  savedThrough,
  soloSaveSnapshot,
} from '../public/js/save-store.js?v=26cb01ad';
import { HANDOFF_KEY, claimCharacter, leaveHandoff, listenForClaims, takeHandoff } from '../public/js/save-claim.js?v=079df520';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { spawnSync } from 'node:child_process';
import { persist as persistGarden } from '../public/js/features/shared-gardens-feature.js?v=5f4e185c';
import { persist as persistPatch } from '../public/js/features/shared-patches-feature.js?v=34f995b2';
import { persist as persistTrade } from '../public/js/features/trade-feature.js?v=8571ce21';
import { persist as persistFeat } from '../public/js/features/solo-feats-feature.js?v=00b6c54d';
import { persist as persistMayhem } from '../public/js/features/mayhem-feature.js?v=a3dfe810';
import { mpPersist as persistCrowns } from '../public/js/features/crowns-feature.js?v=2ddaa8b4';
import { flush as flushHomeStreet } from '../public/js/features/home-street-mp-feature.js?v=a6403b0f';
import { flush as flushHomeStorage } from '../public/js/features/home-storage-feature.js?v=e73573f7';
import { persist as persistBoards } from '../public/js/features/boards-mp-feature.js?v=64e8d541';
import { persist as persistDrops } from '../public/js/features/drops-mp-feature.js?v=77ffcf5e';
import { createOnlineRequests } from '../public/js/online-request.js?v=5fa7a635';
import { AUDIO_MUTED_KEY } from '../public/js/audio-pref.js?v=02e3771f';
import { STORAGE_KEY as APPEARANCE_KEY, APPEARANCE_PRESETS, appearanceToJson, loadAppearance, saveAppearance } from '../public/js/character-builder.js?v=93ba42f2';
import { getGameDayKey, getLastNewDayKey, getLastNewDayTs, resetGameDayClock, setLastNewDayTs } from '../public/js/game-day.js?v=fbd5cf0d';
import { createPlayerSave, parsePlayerSave, serializePlayerSave } from '../public/js/player-save.js?v=edcefb66';
import { HAS_PHP, PHP } from './php.js';

const pub = join(import.meta.dirname, '..', 'public');
const read = (rel) => readFileSync(join(pub, rel), 'utf8');

const memoryStorage = (seed = {}) => {
  const map = new Map(Object.entries(seed));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() { return map.size; },
  };
};

const realLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
function useLocalStorage(storage) {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: storage });
  return storage;
}
afterEach(() => {
  if (realLocalStorage) Object.defineProperty(globalThis, 'localStorage', realLocalStorage);
  else delete globalThis.localStorage;
});

describe('save-store keys', () => {
  it('keeps every key the game wrote before the save interface (HEAD 600db87d)', () => {
    // game.js 6701, 9337-9341; game-day.js 28-29; character-builder.js 41 at 600db87d.
    assert.deepEqual({ ...SAVE_KEYS }, {
      playerState: 'groddle_player_state_v1',
      location: 'groddle_player_location',
      droppedItems: 'groddle_dropped_items_v1',
      companions: 'groddle:companions',
      lastNewDayTs: 'groddle_last_new_day_ts',
      lastNewDayKey: 'groddle_last_new_day_key',
      appearance: 'groddle.avatar.appearance.v1',
    });
    assert.ok(Object.isFrozen(SAVE_KEYS));
    assert.deepEqual(SAVE_ENTRY_NAMES, Object.keys(SAVE_KEYS));
    assert.equal(APPEARANCE_KEY, SAVE_KEYS.appearance, 'character-builder exports the same look key');
  });

  it('leaves device preferences out of the save', () => {
    const keys = Object.values(SAVE_KEYS);
    assert.ok(!keys.includes(AUDIO_MUTED_KEY), 'mute is a device preference');
    assert.ok(!keys.includes('groddle-compare-theme'), 'the /compare/ theme is a page preference');
  });

  it('practice copies read the look through by the save-store key', () => {
    const src = read('js/practice-mode.js');
    const set = src.match(/READ_THROUGH = new Set\(guide \? \['groddle\.audio\.muted'\] : \[([^\]]+)\]\)/)[1]; // the Guide's copy (?guide=1) keeps only the mute
    assert.ok(set.includes(`'${SAVE_KEYS.appearance}'`));
    assert.ok(set.includes(`'${AUDIO_MUTED_KEY}'`));
  });
});

describe('browser save store', () => {
  it('round-trips raw strings under the legacy keys', () => {
    const storage = memoryStorage();
    const store = createBrowserSaveStore({ storage });
    assert.equal(store.kind, 'browser');
    for (const name of SAVE_ENTRY_NAMES) {
      assert.equal(store.get(name), null);
      const raw = `{"entry":"${name}","n":1}`;
      store.set(name, raw);
      assert.equal(storage.map.get(SAVE_KEYS[name]), raw, `${name} writes ${SAVE_KEYS[name]}`);
      assert.equal(store.get(name), raw);
    }
    assert.equal(storage.map.size, SAVE_ENTRY_NAMES.length);
    store.remove('droppedItems');
    assert.equal(storage.map.has('groddle_dropped_items_v1'), false);
    assert.equal(store.get('droppedItems'), null);
    store.set('companions', 1);
    assert.equal(storage.map.get('groddle:companions'), '1', 'values are stored as strings');
  });

  it('refuses unknown entry names', () => {
    const store = createBrowserSaveStore({ storage: memoryStorage() });
    assert.throws(() => store.get('groddle_player_state_v1'), /Unknown save entry/);
    assert.throws(() => store.set('toString', 'x'), /Unknown save entry/);
  });

  it('reads globalThis.localStorage on every call (practice swaps it)', () => {
    const first = useLocalStorage(memoryStorage({ groddle_player_location: 'A' }));
    assert.equal(saveStore.kind, 'browser', 'node and /play/ are solo');
    assert.equal(saveStore.get('location'), 'A');
    const second = useLocalStorage(memoryStorage({ groddle_player_location: 'B' }));
    assert.equal(saveStore.get('location'), 'B');
    saveStore.set('location', 'C');
    assert.equal(second.map.get('groddle_player_location'), 'C');
    assert.equal(first.map.get('groddle_player_location'), 'A');
  });

  it('passes storage errors through like localStorage did', () => {
    const store = createBrowserSaveStore({ storage: { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); }, removeItem() {} } });
    assert.throws(() => store.get('playerState'), /blocked/);
    assert.throws(() => store.set('playerState', 'x'), /quota/);
  });

  it('loads a save written by the old direct-localStorage code untouched', () => {
    // What game.js savePlayerState wrote before the save interface: serializePlayerSave(...) under the raw key.
    const legacy = memoryStorage();
    const snapshot = createPlayerSave({
      inventory: { slots: [] },
      player: { energy: 77, mood: 66, currants: 1234, img: 5000, level: 6 },
      systems: {},
      world: { streets: {} },
      savedAt: 1_760_000_000_000,
    });
    const raw = serializePlayerSave(snapshot);
    legacy.setItem('groddle_player_state_v1', raw);
    legacy.setItem('groddle_player_location', JSON.stringify({ tsid: 'GLI2V0UN7RD1T2J', x: 812, y: -97, savedAt: 1 }));
    legacy.setItem('groddle_last_new_day_key', getGameDayKey(1_760_000_000_000));
    legacy.setItem('groddle_last_new_day_ts', '1760000000000');
    legacy.setItem(APPEARANCE_KEY, appearanceToJson(APPEARANCE_PRESETS.costume_rook.appearance));
    const before = new Map(legacy.map);
    useLocalStorage(legacy);

    assert.equal(saveStore.get('playerState'), raw, 'byte-identical');
    assert.deepEqual(parsePlayerSave(saveStore.get('playerState')), parsePlayerSave(raw));
    assert.equal(parsePlayerSave(saveStore.get('playerState')).player.currants, 1234);
    assert.deepEqual(JSON.parse(saveStore.get('location')), { tsid: 'GLI2V0UN7RD1T2J', x: 812, y: -97, savedAt: 1 });
    assert.equal(getLastNewDayKey(), getGameDayKey(1_760_000_000_000));
    assert.equal(getLastNewDayTs(), 1_760_000_000_000);
    assert.deepEqual(loadAppearance().vector, APPEARANCE_PRESETS.costume_rook.appearance.vector);
    assert.deepEqual(legacy.map, before, 'loading wrote nothing: no migration');
  });

  it('game-day and the look write through the store under the legacy keys', () => {
    const storage = useLocalStorage(memoryStorage());
    setLastNewDayTs(1_760_000_000_000);
    assert.equal(storage.map.get('groddle_last_new_day_ts'), '1760000000000');
    assert.equal(storage.map.get('groddle_last_new_day_key'), getGameDayKey(1_760_000_000_000));
    resetGameDayClock();
    assert.equal(storage.map.has('groddle_last_new_day_ts'), false);
    assert.equal(storage.map.has('groddle_last_new_day_key'), false);
    saveAppearance(APPEARANCE_PRESETS.costume_rook.appearance);
    assert.equal(storage.map.get('groddle.avatar.appearance.v1'), appearanceToJson(APPEARANCE_PRESETS.costume_rook.appearance));
  });
});

describe('multiplayer save store without a loaded save', () => {
  it('refuses every call with "not available yet"', () => {
    const store = createMultiplayerSaveStore({ boot: null });
    assert.equal(store.kind, 'multiplayer');
    assert.equal(store.ready, false);
    assert.equal(MULTIPLAYER_SAVE_UNAVAILABLE, 'Multiplayer saves are not available yet');
    for (const name of SAVE_ENTRY_NAMES) {
      assert.throws(() => store.get(name), /not available yet/);
      assert.throws(() => store.set(name, 'x'), /not available yet/);
      assert.throws(() => store.remove(name), /not available yet/);
    }
    assert.throws(() => store.get('nope'), /Unknown save entry/);
  });

  it('is what createSaveStore picks for multiplayer, and never touches localStorage', () => {
    const storage = useLocalStorage(memoryStorage({ groddle_player_state_v1: 'SOLO' }));
    assert.equal(createSaveStore('multiplayer', { boot: null }).kind, 'multiplayer');
    assert.equal(createSaveStore('solo').kind, 'browser');
    assert.equal(createSaveStore('anything').kind, 'browser');
    assert.throws(() => createSaveStore('multiplayer', { boot: null }).set('playerState', 'MP'));
    assert.throws(() => createSaveStore('multiplayer', { boot: {} }).get('playerState'), /not available yet/, 'boot data without a save URL is no save');
    assert.equal(storage.map.get('groddle_player_state_v1'), 'SOLO', 'a solo save never goes online');
  });
});

/** A fetch that records requests and answers from a queue of { status, body, nonce } (or throws for 'network'). */
function fakeFetch(answers = []) {
  const calls = [];
  const queue = [...answers];
  const fn = async (url, init = {}) => {
    calls.push({ url, ...init, json: init.body ? JSON.parse(init.body) : null });
    const next = queue.length ? queue.shift() : { status: 200, body: { version: (calls.at(-1).json?.version ?? 0) + 1 } };
    if (next === 'network') throw new TypeError('Failed to fetch');
    const headers = new Map(next.nonce ? [['x-wp-nonce', next.nonce]] : []);
    return {
      status: next.status,
      ok: next.status >= 200 && next.status < 300,
      headers: { get: (k) => headers.get(String(k).toLowerCase()) ?? null },
      json: async () => next.body,
      text: async () => (typeof next.body === 'string' ? next.body : JSON.stringify(next.body)),
    };
  };
  return { fn, calls, queue };
}

/** Timers driven by hand: tick(ms) runs what came due. */
function fakeTimers() {
  let now = 1_000_000;
  let id = 0;
  const due = new Map();
  return {
    now: () => now,
    setTimeout(fn, ms) { due.set(++id, { at: now + ms, fn }); return id; },
    clearTimeout(t) { due.delete(t); },
    async tick(ms) {
      const until = now + ms;
      for (;;) {
        const next = [...due.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > until) break;
        due.delete(next[0]);
        now = next[1].at;
        next[1].fn();
        for (let i = 0; i < 10; i++) await Promise.resolve();
      }
      now = until;
      for (let i = 0; i < 10; i++) await Promise.resolve();
    },
    get pending() { return due.size; },
  };
}

function eventScope() {
  const listeners = {};
  const states = [];
  const scope = {
    document: { documentElement: { dataset: {} }, visibilityState: 'visible', addEventListener(type, fn) { (listeners[`doc:${type}`] ||= []).push(fn); } },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    dispatchEvent(e) { if (e.type === 'groddle:save-state') states.push(e.detail.state); (listeners[e.type] || []).forEach((fn) => fn(e)); return true; },
    fire(type) { (listeners[type] || []).forEach((fn) => fn({ type })); },
  };
  return { scope, states, listeners };
}

const BOOT = Object.freeze({
  saveUrl: 'https://groddle.localhost/wp-json/groddle/v1/save',
  nonceUrl: 'https://groddle.localhost/wp-admin/admin-ajax.php?action=rest-nonce',
  nonce: 'aaaaaaaaaa',
  version: 4,
  entries: { playerState: '{"savedAt":5}', location: '{"tsid":"LIF12PMQ5121D68"}', nope: 'dropped', appearance: 7 },
  player: { id: 3, name: 'Tester' },
});

describe('multiplayer save store (phase 2)', () => {
  const make = (answers, extra = {}) => {
    const fetch = fakeFetch(answers);
    const timers = fakeTimers();
    const { scope, states } = eventScope();
    const store = createMultiplayerSaveStore({ boot: BOOT, scope, fetch: fetch.fn, timers, now: timers.now, debounceMs: 2000, maxWaitMs: 10000, ...extra });
    return { store, fetch, timers, scope, states };
  };

  it('serves the loaded save from memory, known string entries only', () => {
    const { store, fetch } = make();
    assert.equal(store.ready, true);
    assert.equal(store.get('playerState'), '{"savedAt":5}');
    assert.equal(store.get('location'), '{"tsid":"LIF12PMQ5121D68"}');
    assert.equal(store.get('appearance'), null, 'a non-string entry is not loaded');
    assert.equal(store.get('droppedItems'), null);
    assert.throws(() => store.get('nope'), /Unknown save entry/);
    assert.deepEqual(Object.keys(store.snapshot()).sort(), ['location', 'playerState']);
    assert.equal(store.player.name, 'Tester');
    assert.equal(fetch.calls.length, 0, 'reading writes nothing');
  });

  it('never reads or writes localStorage', () => {
    const storage = useLocalStorage(memoryStorage({ groddle_player_state_v1: 'SOLO', groddle_player_location: 'SOLO-LOC' }));
    const { store } = make();
    assert.equal(store.get('playerState'), '{"savedAt":5}');
    store.set('playerState', 'MP');
    store.remove('location');
    assert.deepEqual(Object.fromEntries(storage.map), { groddle_player_state_v1: 'SOLO', groddle_player_location: 'SOLO-LOC' });
  });

  it('writes the whole save back once changes settle, naming the version it was made from', async () => {
    const { store, fetch, timers, states } = make();
    store.set('playerState', '{"savedAt":6}');
    store.set('location', '{"tsid":"B"}');
    store.set('location', '{"tsid":"B"}');
    assert.equal(store.state, 'pending');
    await timers.tick(1999);
    assert.equal(fetch.calls.length, 0, 'debounced');
    await timers.tick(1);
    assert.equal(fetch.calls.length, 1);
    const put = fetch.calls[0];
    assert.equal(put.url, BOOT.saveUrl);
    assert.equal(put.method, 'PUT');
    assert.equal(put.credentials, 'same-origin');
    assert.equal(put.headers['X-WP-Nonce'], 'aaaaaaaaaa');
    const { writer, seq, ...rest } = put.json;
    assert.match(writer, /^[0-9a-f]{16}$/, 'the page names itself (a fresh id when the boot data has none)');
    assert.equal(seq, 1, 'and numbers its writes');
    assert.deepEqual(rest, { version: 4, data: { kind: MULTIPLAYER_SAVE_KIND, format: SAVE_FORMAT, entries: { playerState: '{"savedAt":6}', location: '{"tsid":"B"}' } } });
    assert.equal(store.state, 'saved');
    assert.equal(store.version, 5);
    assert.deepEqual(states, ['pending', 'saving', 'saved']);
    store.set('location', '{"tsid":"B"}');
    await timers.tick(5000);
    assert.equal(fetch.calls.length, 1, 'an unchanged value is no change');
  });

  it('a steady stream of changes still writes within maxWaitMs', async () => {
    const { store, fetch, timers } = make();
    for (let i = 0; i < 12; i++) {
      store.set('location', `{"x":${i}}`);
      await timers.tick(1000);
    }
    assert.ok(fetch.calls.length >= 1, 'written while changes kept coming');
    assert.ok(fetch.calls.length <= 2);
  });

  it('keeps the newest nonce the server hands back', async () => {
    const { store, fetch, timers } = make([{ status: 200, body: { version: 5 }, nonce: 'bbbbbbbbbb' }]);
    store.set('location', '1');
    await timers.tick(2000);
    store.set('location', '2');
    await timers.tick(2000);
    assert.equal(fetch.calls[1].headers['X-WP-Nonce'], 'bbbbbbbbbb');
    assert.equal(fetch.calls[1].json.version, 5);
  });

  it('a change made during a write goes in the next one', async () => {
    let release;
    const fetch = fakeFetch();
    const slow = async (url, init) => {
      await new Promise((r) => { release = r; });
      return fetch.fn(url, init);
    };
    const timers = fakeTimers();
    const store = createMultiplayerSaveStore({ boot: BOOT, scope: eventScope().scope, fetch: slow, timers, now: timers.now, debounceMs: 2000 });
    store.set('location', 'A');
    await timers.tick(2000);
    store.set('location', 'B');
    release();
    await timers.tick(0);
    assert.equal(store.state, 'pending');
    await timers.tick(2000);
    release();
    await timers.tick(0);
    assert.deepEqual(fetch.calls.map((c) => c.json.data.entries.location), ['A', 'B']);
    assert.deepEqual(fetch.calls.map((c) => c.json.version), [4, 5]);
    assert.equal(store.state, 'saved');
  });

  it('goes offline on a failed write and retries with backoff', async () => {
    const { store, fetch, timers, states } = make(['network', { status: 502, body: null }]);
    store.set('location', 'A');
    await timers.tick(2000);
    assert.equal(store.state, 'offline');
    await timers.tick(1999);
    assert.equal(fetch.calls.length, 1);
    await timers.tick(1);
    assert.equal(fetch.calls.length, 2, 'retried after 2 s');
    assert.equal(store.state, 'offline');
    await timers.tick(4000);
    assert.equal(fetch.calls.length, 3, 'then after 4 s');
    assert.equal(store.state, 'saved');
    assert.ok(states.includes('offline'));
  });

  it('stops writing when a newer copy was saved elsewhere (409)', async () => {
    const { store, fetch, timers, states } = make([{ status: 409, body: { code: 'groddle_save_conflict', data: { status: 409, version: 9 } } }]);
    store.set('location', 'A');
    await timers.tick(2000);
    assert.equal(store.state, 'conflict');
    store.set('location', 'B');
    await timers.tick(60_000);
    assert.equal(fetch.calls.length, 1, 'never overwrites the newer copy');
    assert.equal(states.at(-1), 'conflict');
    assert.equal(store.get('location'), 'B', 'the game keeps playing from memory');
  });

  it('asks for a fresh nonce once when the old one expired, then says signed-out', async () => {
    const { store, fetch, timers } = make([
      { status: 403, body: { code: 'rest_cookie_invalid_nonce' } },
      { status: 200, body: 'cccccccccc' },
      { status: 200, body: { version: 5 } },
    ]);
    store.set('location', 'A');
    await timers.tick(2000);
    assert.equal(fetch.calls[1].url, BOOT.nonceUrl);
    assert.equal(fetch.calls[2].headers['X-WP-Nonce'], 'cccccccccc');
    assert.equal(store.state, 'saved');
    const ended = make([{ status: 401, body: { code: 'rest_not_logged_in' } }]);
    ended.store.set('location', 'A');
    await ended.timers.tick(2000);
    assert.equal(ended.store.state, 'signed-out');
  });

  it('a refused save (400, 413) is an error and is not retried', async () => {
    const { store, fetch, timers } = make([{ status: 413, body: { code: 'groddle_save_too_large' } }]);
    store.set('playerState', 'x');
    await timers.tick(2000);
    assert.equal(store.state, 'error');
    await timers.tick(60_000);
    assert.equal(fetch.calls.length, 1);
  });

  it('writes at once with keepalive when the page is hidden or closed', async () => {
    const { store, fetch, scope } = make();
    store.set('location', 'A');
    scope.document.visibilityState = 'hidden';
    scope.fire('doc:visibilitychange');
    await Promise.resolve();
    assert.equal(fetch.calls.length, 1);
    assert.equal(fetch.calls[0].keepalive, true);
    await store.flush();
    store.set('location', 'B');
    scope.fire('pagehide');
    assert.equal(fetch.calls.length, 2);
    assert.equal(fetch.calls[1].keepalive, true);
    scope.fire('pagehide');
    await store.flush();
    assert.equal(fetch.calls.length, 2, 'nothing new, nothing sent');
  });

  it('a save too big for keepalive goes as an ordinary request', async () => {
    const { store, fetch, scope } = make();
    store.set('playerState', 'x'.repeat(70_000));
    scope.fire('pagehide');
    assert.equal(fetch.calls[0].keepalive, false);
  });

  it('marks <html data-save-state> and lists the states it can be in', async () => {
    const { store, timers, scope } = make();
    store.set('location', 'A');
    assert.equal(scope.document.documentElement.dataset.saveState, 'pending');
    await timers.tick(2000);
    assert.equal(scope.document.documentElement.dataset.saveState, 'saved');
    assert.deepEqual([...SAVE_STATES], ['saved', 'pending', 'saving', 'offline', 'conflict', 'elsewhere', 'signed-out', 'error', 'held', 'outdated']);
  });

  it('createSaveSync on its own writes nothing until something changes', async () => {
    const fetch = fakeFetch();
    const sync = createSaveSync({ url: 'u', payload: () => ({}), fetch: fetch.fn, timers: fakeTimers() });
    assert.equal(await sync.flush(), 'saved');
    assert.equal(fetch.calls.length, 0);
  });
});

/**
 * The site's rule for a write (groddle-afternoon-site src/MultiplayerSave.php decide), as a
 * model the store is tested against; the PHP itself is checked against this table below.
 */
function decide(row, { version, writer = '', seq = 0, takeover = false }) {
  if (row === null) return version === 0 || (takeover && writer !== '') ? 'write' : 'conflict';
  if (row.version > 0 && version === 0) return 'conflict';
  if (writer !== '' && writer === row.writer) return seq > row.seq ? 'write' : 'superseded';
  if (row.writer === '' && row.version === version) return 'write';
  if (writer !== '' && takeover) return 'takeover';
  if (writer !== '' && row.writer !== '') return 'elsewhere';
  return row.version === version ? 'write' : 'conflict';
}

/**
 * The save route as a fake site: it keeps what each write does at once (the server commits
 * before it answers), and can lose an answer (the page gets a network error: Safari's "Load
 * failed") or hold one back (a slow connection).
 */
function fakeSite({ version = 4, writer = '' } = {}) {
  const row = { version, writer, seq: 0, updatedAt: '2026-11-01T05:51:49Z', data: null };
  const calls = [];
  const lost = new Set();
  const held = new Map();
  let clock = 0;
  const fn = async (url, init = {}) => {
    const json = JSON.parse(init.body);
    calls.push({ ...json, keepalive: init.keepalive });
    const n = calls.length;
    const did = decide(row, { version: json.version, writer: json.writer || '', seq: json.seq || 0, takeover: json.takeover === true });
    let status = 200;
    let body;
    if (did === 'write' || did === 'takeover') {
      row.version += 1;
      row.writer = json.writer || '';
      row.seq = json.seq || 0;
      row.data = json.data;
      row.updatedAt = `2026-11-01T06:${String(10 + (clock++ % 49)).padStart(2, '0')}:00Z`;
      body = { version: row.version, updatedAt: row.updatedAt, ...(did === 'takeover' ? { took: true } : {}) };
    } else if (did === 'superseded') {
      body = { version: row.version, updatedAt: row.updatedAt, superseded: true };
    } else {
      status = 409;
      body = { code: did === 'elsewhere' ? 'groddle_save_elsewhere' : 'groddle_save_conflict', data: { status: 409, version: row.version, updatedAt: row.updatedAt, savedAt: 7 } };
    }
    if (held.has(n)) await held.get(n);
    if (lost.has(n)) throw new TypeError('Load failed');
    return { status, ok: status === 200, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
  };
  return {
    fn,
    calls,
    row,
    /** The answer to the nth write never reaches the page. */
    lose: (n) => lost.add(n),
    /** The answer to the nth write waits for the returned release(). */
    hold: (n) => { let release; held.set(n, new Promise((r) => { release = r; })); return () => release(); },
    /** Another page's boot read claims the save (MultiplayerSave.php read ?writer=). */
    claim: (w) => { row.writer = w; row.seq = 0; },
    /** A boot read as a page (claiming): what js/online-boot.js puts in GRODDLE_MP_BOOT. */
    read: (w) => { row.writer = w; row.seq = 0; return { version: row.version, updatedAt: row.updatedAt, entries: { ...(row.data?.entries || {}) }, writer: w }; },
  };
}

/** A tab's sessionStorage (it outlives a reload; js/save-claim.js hands the last write on in it). */
function tabStorage() {
  const map = new Map();
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}

describe('one window never conflicts with itself (ticket 21)', () => {
  const make = (site, extra = {}) => {
    const timers = fakeTimers();
    const ev = eventScope();
    const store = createMultiplayerSaveStore({ boot: { ...BOOT, writer: 'aaaa1111bbbb2222', updatedAt: '2026-11-01T05:51:49Z' }, scope: ev.scope, fetch: site.fn, timers, now: timers.now, debounceMs: 2000, maxWaitMs: 10000, ...extra });
    return { store, timers, ...ev };
  };

  it('a write whose answer never came back does not stop the page saving', async () => {
    // Live, 2026-11-01 05:52:13 and 06:53:13: one 409 after a save, then no save for 46 minutes.
    const site = fakeSite();
    site.lose(1);
    const { store, timers, states } = make(site);
    store.set('location', 'A');
    await timers.tick(2000);
    assert.equal(site.row.version, 5, 'the site kept the write');
    assert.equal(store.state, 'offline', 'the page never heard so');
    await timers.tick(2000);
    assert.equal(store.state, 'saved', 'the retry goes in: it is this page\'s own newer write');
    store.set('location', 'B');
    await timers.tick(2000);
    store.set('location', 'C');
    await timers.tick(2000);
    assert.equal(store.state, 'saved');
    assert.equal(JSON.parse(JSON.stringify(site.row.data)).entries.location, 'C', 'later play is saved');
    assert.ok(!states.includes('conflict'));
    assert.deepEqual(site.calls.map((c) => c.seq), [1, 2, 3, 4]);
  });

  it('a keepalive write beside one in flight does not stop the page saving', async () => {
    const site = fakeSite();
    const release = site.hold(1);
    const { store, timers, scope, states } = make(site);
    store.set('location', 'A');
    await timers.tick(2000);
    store.set('location', 'B');
    scope.document.visibilityState = 'hidden';
    scope.fire('doc:visibilitychange');
    await timers.tick(0);
    assert.equal(site.calls.length, 2, 'the newest copy went beside the slow one');
    assert.equal(site.calls[1].keepalive, true);
    release();
    await timers.tick(0);
    scope.document.visibilityState = 'visible';
    store.set('location', 'C');
    await timers.tick(2000);
    assert.equal(store.state, 'saved');
    assert.equal(site.row.data.entries.location, 'C');
    assert.ok(!states.includes('conflict'));
  });

  it('repeated hide events beside a slow write never pile up duplicate concurrent PUTs or send >60 KB sidecars', async () => {
    const calls = [];
    let releaseFirst;
    const fetchFn = (url, init = {}) => {
      const rec = { url, keepalive: init.keepalive, signal: init.signal || null, aborted: false, bodyLen: String(init.body || '').length };
      init.signal?.addEventListener?.('abort', () => { rec.aborted = true; });
      calls.push(rec);
      if (calls.length === 1) return new Promise((resolve) => { releaseFirst = () => resolve({ status: 200, ok: true, headers: { get: () => null }, json: async () => ({ version: 5 }) }); });
      // Hang the sidecar so we can verify a second hide does not stack another PUT and the timeout aborts it.
      return new Promise(() => {});
    };
    const timers = fakeTimers();
    const tab = tabStorage();
    const { scope } = eventScope();
    scope.sessionStorage = tab;
    const store = createMultiplayerSaveStore({ boot: BOOT, scope, fetch: fetchFn, timers, now: timers.now, debounceMs: 2000, writeTimeoutMs: 5000 });
    store.set('location', 'A');
    await timers.tick(2000);
    assert.equal(calls.length, 1, 'initial write in flight');
    // Small dirty change + three hide/pagehide events while slow write is in flight: at most ONE sidecar goes out.
    store.set('location', 'B');
    scope.document.visibilityState = 'hidden';
    scope.fire('doc:visibilitychange');
    store.set('location', 'C');
    scope.fire('doc:visibilitychange');
    scope.fire('pagehide');
    assert.equal(calls.length, 2, 'at most one sidecar PUT beside the in-flight write');
    assert.equal(calls[1].keepalive, true);
    assert.equal(JSON.parse(JSON.parse(tab.map.get(HANDOFF_KEY)).body).data.entries.location, 'C', 'tab handoff still holds newest copy');
    // Sidecar is bounded by writeTimeoutMs so it cannot linger pending forever.
    await timers.tick(5000);
    assert.equal(calls[1].aborted, true, 'hung sidecar aborted on writeTimeoutMs');
    releaseFirst();
    await timers.tick(0);

    // Large save (>60 KB) while a write is in flight: leaves tab handoff but does NOT fire a duplicate non-keepalive PUT.
    calls.length = 0;
    const timersBig = fakeTimers();
    const { scope: scopeBig } = eventScope();
    scopeBig.sessionStorage = tab;
    const storeBig = createMultiplayerSaveStore({ boot: BOOT, scope: scopeBig, fetch: fetchFn, timers: timersBig, now: timersBig.now, debounceMs: 2000, writeTimeoutMs: 5000 });
    storeBig.set('playerState', 'x'.repeat(70_000));
    await timersBig.tick(2000);
    for (let i = 0; i < 40 && calls.length === 0; i += 1) await new Promise((r) => setTimeout(r, 5));
    assert.equal(calls.length, 1);
    storeBig.set('location', 'D');
    scopeBig.document.visibilityState = 'hidden';
    scopeBig.fire('doc:visibilitychange');
    scopeBig.fire('pagehide');
    assert.equal(calls.length, 1, 'no duplicate >60 KB non-keepalive PUT piled on top of in-flight write');
    assert.equal(JSON.parse(JSON.parse(tab.map.get(HANDOFF_KEY)).body).data.entries.location, 'D', 'large save handoff still recorded');
    releaseFirst();
  });

  it('an older write of this page that lands late changes nothing (superseded)', async () => {
    const site = fakeSite();
    const { store, timers } = make(site);
    store.set('location', 'A');
    await timers.tick(2000);
    // The page's seq 1 arriving again after seq 2 (a retried request the network delivered late).
    site.row.seq = 2;
    store.set('location', 'B');
    await timers.tick(2000);
    assert.equal(site.calls.at(-1).seq, 2);
    assert.equal(store.state, 'saved', 'seq 2 against a stored 2 is superseded: nothing changes, nothing stops');
    assert.equal(site.row.data.entries.location, 'A');
  });

  it('opened in another window: stops writing, keeps playing in memory and says so with the times', async () => {
    const site = fakeSite();
    const { store, timers, states, listeners } = make(site);
    const details = [];
    listeners['groddle:save-state'] = [(e) => details.push(e.detail)];
    store.set('location', 'A');
    await timers.tick(2000);
    site.claim('cccc3333dddd4444');
    store.set('location', 'B');
    await timers.tick(2000);
    assert.equal(store.state, 'elsewhere');
    const told = details.at(-1);
    assert.equal(told.state, 'elsewhere');
    assert.equal(told.code, 'groddle_save_elsewhere');
    assert.ok(told.confirmedAt, 'when this window last saved');
    assert.ok(told.otherUpdatedAt, 'when the other copy was saved');
    store.set('location', 'C');
    await timers.tick(60_000);
    assert.equal(site.calls.length, 2, 'never writes over the other window by itself');
    assert.equal(store.get('location'), 'C');
    assert.ok(states.includes('elsewhere'));
  });

  it('keep this window\'s game: a takeover write from the last confirmed save, then saving goes on', async () => {
    const site = fakeSite();
    const { store, timers, scope } = make(site);
    store.set('location', 'A');
    await timers.tick(2000);
    const confirmed = site.row.updatedAt;
    site.claim('cccc3333dddd4444');
    site.row.version = 9;
    store.set('location', 'B');
    await timers.tick(2000);
    assert.equal(store.state, 'elsewhere');
    scope.dispatchEvent(new scope.CustomEvent(SAVE_CHOICE_EVENT, { detail: { choice: 'keep' } }));
    await timers.tick(0);
    const take = site.calls.at(-1);
    assert.equal(take.takeover, true);
    assert.equal(take.since, confirmed, 'the site applies what trades moved since then (Ledger::reapply)');
    assert.equal(take.data.entries.location, 'B');
    assert.equal(store.state, 'saved');
    assert.equal(site.row.writer, 'aaaa1111bbbb2222', 'the save is this window\'s again');
    store.set('location', 'C');
    await timers.tick(2000);
    assert.equal(site.row.data.entries.location, 'C');
  });

  it('a copy someone else wrote (no page claimed it) is a conflict with the same choice', async () => {
    const site = fakeSite();
    const { store, timers } = make(site);
    store.set('location', 'A');
    await timers.tick(2000);
    // An administrator's teleport rewrote the stored save (AdminTeleport rewriteSave: writer '').
    site.row.writer = '';
    site.row.version += 1;
    store.set('location', 'B');
    await timers.tick(2000);
    assert.equal(store.state, 'conflict');
    await store.takeover();
    assert.equal(store.state, 'saved');
  });

  it('a refused save waits for Try again, then writes', async () => {
    const answers = fakeFetch([{ status: 413, body: { code: 'groddle_save_too_large', message: 'Too big.' } }]);
    const timers = fakeTimers();
    const ev = eventScope();
    const store = createMultiplayerSaveStore({ boot: BOOT, scope: ev.scope, fetch: answers.fn, timers, now: timers.now, debounceMs: 2000 });
    store.set('location', 'A');
    await timers.tick(2000);
    assert.equal(store.state, 'error');
    ev.scope.dispatchEvent(new ev.scope.CustomEvent(SAVE_CHOICE_EVENT, { detail: { choice: 'retry' } }));
    await timers.tick(0);
    assert.equal(answers.calls.length, 2);
    assert.equal(store.state, 'saved');
  });

  it('standing down for another tab writes the last change first, then stops', async () => {
    const site = fakeSite();
    const { store, timers } = make(site);
    store.set('location', 'A');
    const going = store.yieldTo();
    await timers.tick(0);
    assert.equal(await going, 'elsewhere');
    assert.equal(site.row.data.entries.location, 'A', 'the other tab loads everything this one did');
    store.set('location', 'B');
    await timers.tick(30_000);
    assert.equal(site.calls.length, 1);
  });

  it('a reload: the old page\'s last write lands after the new page read the save; nothing stops and nothing is lost', async () => {
    // Live, 2026-11-01: 05:51:34 PUT 200 (old page), 05:51:48 reload, 05:51:49 GET save, 05:51:50 PUT 200 (the
    // old page's keepalive, after the read), 05:52:13 the new page's first write 409, then no save for 46 minutes.
    const site = fakeSite();
    const tab = tabStorage();
    const t1 = fakeTimers();
    const one = eventScope();
    one.scope.sessionStorage = tab;
    const old = createMultiplayerSaveStore({ boot: { ...BOOT, writer: 'old0old0old0old0', ...site.read('old0old0old0old0') }, scope: one.scope, fetch: site.fn, timers: t1, now: t1.now, debounceMs: 2000 });
    old.set('location', 'A');
    await t1.tick(2000);
    // The last seconds: a badge, then the reload. Its keepalive is slow to arrive.
    old.set('playerState', '{"savedAt":9,"badge":"first_eleven_skills"}');
    const late = site.hold(2);
    one.scope.fire('pagehide');
    assert.equal(site.calls.length, 2, 'the keepalive went out');
    assert.ok(tab.map.has(HANDOFF_KEY), 'and the same write was left in the tab');
    // The new page: it delivers the handoff (js/online-boot.js deliverHandoff), then reads and claims.
    const handoff = takeHandoff({ scope: { sessionStorage: tab }, player: BOOT.player.id });
    const delivered = await site.fn(BOOT.saveUrl, { method: 'PUT', body: handoff.body });
    assert.equal(delivered.status, 200, 'the old page\'s own newer write');
    const boot2 = site.read('new0new0new0new0');
    assert.match(boot2.entries.playerState, /first_eleven_skills/, 'the new page starts from the old page\'s last seconds');
    late();
    await t1.tick(0);
    const t2 = fakeTimers();
    const two = eventScope();
    const fresh = createMultiplayerSaveStore({ boot: { ...BOOT, ...boot2 }, scope: two.scope, fetch: site.fn, timers: t2, now: t2.now, debounceMs: 2000 });
    fresh.set('location', 'B');
    await t2.tick(2000);
    fresh.set('location', 'C');
    await t2.tick(2000);
    assert.equal(fresh.state, 'saved', 'the new page never stops');
    assert.equal(site.row.data.entries.location, 'C');
    assert.match(site.row.data.entries.playerState, /first_eleven_skills/);
    assert.ok(!two.states.some((st) => st === 'conflict' || st === 'elsewhere'));
  });

  it('a save too big for keepalive is still handed on (the page would cancel it as it goes)', () => {
    const tab = tabStorage();
    const { scope } = eventScope();
    scope.sessionStorage = tab;
    const store = createMultiplayerSaveStore({ boot: { ...BOOT, writer: 'big0big0big0big0' }, scope, fetch: fakeFetch().fn, timers: fakeTimers() });
    store.set('playerState', 'x'.repeat(70_000));
    scope.fire('pagehide');
    const left = JSON.parse(tab.map.get(HANDOFF_KEY));
    assert.equal(left.player, BOOT.player.id);
    assert.equal(JSON.parse(left.body).writer, 'big0big0big0big0');
    assert.equal(JSON.parse(left.body).data.entries.playerState.length, 70_000);
  });

  it('a handoff is taken once, and only for the same player', () => {
    const tab = tabStorage();
    assert.equal(leaveHandoff({ scope: { sessionStorage: tab }, player: 3, body: '{"seq":2}' }), true);
    assert.equal(takeHandoff({ scope: { sessionStorage: tab }, player: 4 }), null, 'another character signed in here');
    assert.equal(tab.map.size, 0, 'and it is gone either way');
    leaveHandoff({ scope: { sessionStorage: tab }, player: 3, body: '{"seq":2}' });
    assert.equal(takeHandoff({ scope: { sessionStorage: tab }, player: 3 }).body, '{"seq":2}');
    assert.equal(takeHandoff({ scope: { sessionStorage: tab }, player: 3 }), null);
    assert.equal(takeHandoff({ scope: {}, player: 3 }), null, 'no sessionStorage: nothing');
  });

  it('the old rule stopped a lone window for good (the 05:52 shape), the new one does not', async () => {
    // A page that names no writer (the live game, d543b273) gets the old rule back from the site.
    const site = fakeSite();
    site.lose(1);
    const timers = fakeTimers();
    const sync = createSaveSync({ url: 'u', version: 4, payload: () => ({ x: 1 }), fetch: site.fn, timers, now: timers.now, debounceMs: 2000 });
    sync.changed();
    await timers.tick(2000);
    await timers.tick(2000);
    assert.equal(sync.state, 'conflict', 'without a writer, a lost answer still reads as someone else\'s save');
  });
});

describe('a change is in the stored save (savedThrough: the owed-message ack, 2026-11-11)', () => {
  // Live: a player owed 68 project messages never acked one. The ack waited for the save state
  // "saved" within 6 writes, and their game changed during every write, so the state was
  // "pending" after each one. What the ack needs is a write begun after the change, landed.
  const make = (site, extra = {}) => {
    const timers = fakeTimers();
    const ev = eventScope();
    let busy = 0;
    let store;
    // The game keeps playing: something changes while each write is on its way.
    const fetch = async (url, init) => {
      const res = await site.fn(url, init);
      if (extra.busy !== false) store.set('location', `busy-${++busy}`);
      return res;
    };
    store = createMultiplayerSaveStore({ boot: { ...BOOT, writer: 'aaaa1111bbbb2222' }, scope: ev.scope, fetch, timers, now: timers.now, debounceMs: 2000, maxWaitMs: 10000 });
    return { store, timers, ...ev };
  };
  const reward = (store) => store.set('playerState', '{"savedAt":6,"reward":"job-r-1"}');
  const settled = async (p) => {
    let done = false;
    p.then(() => { done = true; });
    for (let i = 0; i < 20; i++) await Promise.resolve();
    return done;
  };

  it('a busy save that never reaches "saved" still says so once the write holding the change lands', async () => {
    const site = fakeSite();
    const releaseFirst = site.hold(1);
    const releaseSecond = site.hold(2);
    const { store, states } = make(site);
    store.set('location', 'before');
    const first = store.flush(); // a write begun before the reward: it does not hold it
    reward(store);
    const acked = savedThrough(store);
    releaseFirst();
    await first;
    assert.equal(await settled(acked), false, 'the write that was on its way when the reward came does not count');
    assert.equal(site.calls.length, 2, 'the next write went at once');
    assert.equal(site.calls[1].data.entries.playerState, '{"savedAt":6,"reward":"job-r-1"}');
    releaseSecond();
    assert.equal(await acked, true);
    assert.equal(site.row.data.entries.playerState, '{"savedAt":6,"reward":"job-r-1"}', 'the stored save holds it');
    assert.equal(store.state, 'pending', 'and the state never settled');
    assert.ok(!states.slice(states.indexOf('saving')).includes('saved'), 'not once since the reward');
    assert.ok(store.written >= 2);
  });

  it('is never true before a write holding the change lands', async () => {
    const site = fakeSite();
    site.lose(1);
    const { store, timers } = make(site);
    reward(store);
    assert.equal(await savedThrough(store), false, 'the write was lost: offline, no ack');
    assert.equal(store.written, 0);
    await timers.tick(2000); // the store retries by itself
    assert.equal(site.row.data.entries.playerState, '{"savedAt":6,"reward":"job-r-1"}');
    assert.equal(await savedThrough(store), true, 'the next try (the resent message) finds it written');
  });

  it('a save that stopped (someone else saved) says no', async () => {
    const site = fakeSite();
    site.claim('cccc3333dddd4444');
    const { store } = make(site);
    reward(store);
    assert.equal(await savedThrough(store), false);
    assert.equal(store.state, 'elsewhere');
  });

  it('nothing new to write and the last write in: true at once, no write', async () => {
    const site = fakeSite();
    const { store } = make(site, { busy: false });
    reward(store);
    assert.equal(await savedThrough(store), true);
    const writes = site.calls.length;
    assert.equal(await savedThrough(store), true, 'an already-applied message (sent again) acks too');
    assert.equal(site.calls.length, writes);
    assert.equal(await savedThrough({ state: 'saved' }), true, 'a store that never writes');
  });

  it('street projects ack only through it (features/street-jobs-feature.js persist)', () => {
    const src = read('js/features/street-jobs-feature.js');
    assert.match(src, /async function persist\(engine\) \{\n {2}engine\.save\?\.\(\);\n {2}return savedThrough\(saveStore\);\n\}/);
    for (const line of src.split('\n').filter((l) => l.includes("send('project_ack'"))) {
      assert.ok(/await persist\(engine\)|if \(ok\)|project_expired|client\.send\('project_ack', \{ id \}\);$/.test(line), line);
    }
  });
});

describe('#519 (R28): a plant on a shared garden or patch goes through while the save is busy', () => {
  // Live: planting shucked seeds on a herb garden said the save failed on every try. persist()
  // waited for the state "saved", and the walking autosave kept it saving, pending, saving.
  const busyStore = (site) => {
    const timers = fakeTimers();
    const ev = eventScope();
    let busy = 0;
    let store;
    const fetch = async (url, init) => {
      const res = await site.fn(url, init);
      store.set('location', `walking-${++busy}`); // the player walks on during every write
      return res;
    };
    store = createMultiplayerSaveStore({ boot: { ...BOOT, writer: 'aaaa1111bbbb2222' }, scope: ev.scope, fetch, timers, now: timers.now, debounceMs: 2000, maxWaitMs: 10000 });
    return { store, ...ev };
  };
  const plantFrom = (store) => ({ save: () => store.set('playerState', '{"savedAt":6,"seed":"seed_parsnip","n":0}') });

  for (const [name, path, persist] of [['gardens', 'shared-gardens-feature.js', persistGarden], ['patches', 'shared-patches-feature.js', persistPatch]]) {
    it(`${name}: the save first counts once a write holding the plant lands, and the request goes out`, async () => {
      const site = fakeSite();
      const { store, states } = busyStore(site);
      store.set('location', 'before');
      const engine = plantFrom(store);
      const pending = createOnlineRequests({ later: () => 0, cancel: () => {} });
      pending.open('r1', {});
      let sent = 0;
      const out = await pending.send('r1', () => ++sent, { save: () => persist(engine, store) });
      assert.equal(out, 'sent', 'the plant went to the server');
      assert.equal(sent, 1);
      assert.equal(site.row.data.entries.playerState, '{"savedAt":6,"seed":"seed_parsnip","n":0}', 'the stored save holds the plant');
      assert.notEqual(store.state, 'saved', 'the save stayed busy');
      assert.ok(!states.includes('saved'), 'and never once read "saved"');
    });

    it(`${name}: a save that stopped still says no`, async () => {
      const site = fakeSite();
      site.claim('cccc3333dddd4444');
      const { store } = busyStore(site);
      assert.equal(await persist(plantFrom(store), store), false);
    });

    it(`${name}: persist waits through savedThrough, with no loop of its own on "saved"`, () => {
      const src = read(`js/features/${path}`);
      assert.ok(/async function persist\(engine, store = saveStore\) \{\n {2}engine\.save\?\.\(\);\n {2}return savedThrough\(store\);\n\}/.test(src), 'persist is engine.save() then savedThrough');
      assert.ok(!/state === 'saved'/.test(src), 'no bare "saved" check');
    });
  }
});

describe('R28: every online action that saves first goes through while the save is busy', () => {
  // #519 was gardens; the same copied loop waited for "saved" in trade, the shared Feat, Math
  // Mayhem, Game of Crowns, the home street, home storage, boards and drops. The player walking on
  // keeps the save busy, so each one told them the save failed. Now each waits through savedThrough.
  const busyStore = (site) => {
    const timers = fakeTimers();
    const ev = eventScope();
    let busy = 0;
    let store;
    const fetch = async (url, init) => {
      const res = await site.fn(url, init);
      store.set('location', `walking-${++busy}`);
      return res;
    };
    store = createMultiplayerSaveStore({ boot: { ...BOOT, writer: 'aaaa1111bbbb2222' }, scope: ev.scope, fetch, timers, now: timers.now, debounceMs: 2000, maxWaitMs: 10000 });
    return { store, ...ev };
  };
  const changeFrom = (store, what) => ({ save: () => store.set('playerState', `{"savedAt":7,"did":"${what}"}`) });

  for (const [name, wait] of [
    ['trade', persistTrade],
    ['shared Feat', persistFeat],
    ['Math Mayhem', persistMayhem],
    ['Game of Crowns', persistCrowns],
    ['home street', flushHomeStreet],
    ['home storage', flushHomeStorage],
    ['boards', persistBoards],
    ['drops', persistDrops],
  ]) {
    it(`${name}: a busy save that takes the write lets the action through`, async () => {
      const site = fakeSite();
      const { store, states } = busyStore(site);
      store.set('location', 'before');
      assert.equal(await wait(changeFrom(store, name), store), true);
      assert.equal(site.row.data.entries.playerState, `{"savedAt":7,"did":"${name}"}`, 'the stored save holds the change');
      assert.ok(!states.includes('saved'), 'the save never once read "saved"');
    });

    it(`${name}: a save that stopped still says no`, async () => {
      const site = fakeSite();
      site.claim('cccc3333dddd4444');
      const { store } = busyStore(site);
      assert.equal(await wait(changeFrom(store, name), store), false);
    });
  }
});

describe('another tab of this browser takes the character (js/save-claim.js)', () => {
  it('the playing tab saves and stands down before the new tab reads the save', async () => {
    const order = [];
    const listening = listenForClaims({ player: 7, writer: 'old0old0old0old0', onClaim: async () => { order.push('old saves'); await new Promise((r) => setTimeout(r, 30)); order.push('old stopped'); } });
    const other = listenForClaims({ player: 8, writer: 'some0some0some0s', onClaim: async () => order.push('another character') });
    const answered = await claimCharacter({ player: 7, writer: 'new0new0new0new0', answerMs: 100 });
    order.push('new reads');
    listening.close();
    other.close();
    assert.equal(answered, 0, 'every tab that held it is done');
    assert.deepEqual(order, ['old saves', 'old stopped', 'new reads']);
  });

  it('with nobody else playing, the claim resolves after a short wait', async () => {
    const t0 = Date.now();
    assert.equal(await claimCharacter({ player: 9, writer: 'solo0solo0solo0s', answerMs: 50 }), 0);
    assert.ok(Date.now() - t0 < 1000);
  });
});

describe('the site\'s write rule (MultiplayerSave.php decide)', () => {
  const hasPhp = HAS_PHP;
  it('matches the model the store is tested against', { skip: skipWithoutSite || !hasPhp }, () => {
    const cases = [];
    for (const row of [null, { version: 4, writer: '', seq: 0 }, { version: 4, writer: 'aaaa1111', seq: 3 }, { version: 6, writer: 'aaaa1111', seq: 3 }, { version: 4, writer: 'bbbb2222', seq: 0 }]) {
      for (const version of [0, 4, 5]) {
        for (const writer of ['', 'aaaa1111']) {
          for (const seq of [0, 3, 4]) {
            for (const takeover of [false, true]) cases.push({ row, w: { version, writer, seq, takeover } });
          }
        }
      }
    }
    const code = `require ${JSON.stringify(SITE_DIR)} . '/src/MultiplayerSave.php';
      $out = [];
      foreach (json_decode(stream_get_contents(STDIN), true) as $c) {
        $r = $c['row']; $w = $c['w'];
        $out[] = Groddle\\Minn\\MultiplayerSave::decide($r === null ? null : $r['version'], $r['writer'] ?? '', $r['seq'] ?? 0, $w['version'], $w['writer'], $w['seq'], $w['takeover']);
      }
      echo json_encode($out);`;
    const res = spawnSync(PHP, ['-r', code], { input: JSON.stringify(cases), encoding: 'utf8' });
    assert.equal(res.status, 0, res.stderr);
    const php = JSON.parse(res.stdout);
    cases.forEach((c, i) => assert.equal(php[i], decide(c.row, c.w), JSON.stringify(c)));
  });
});

describe('solo backups', () => {
  const soloSave = (savedAt) => serializePlayerSave(createPlayerSave({ inventory: { slots: [] }, player: { energy: 1, mood: 1, currants: 9, img: 1, level: 2 }, systems: {}, world: { streets: {} }, savedAt }));

  it('snapshot takes every entry this browser holds, raw, as a solo save', () => {
    const storage = memoryStorage({ groddle_player_state_v1: soloSave(1000), groddle_player_location: 'LOC', 'groddle:companions': '1', unrelated: 'x', [AUDIO_MUTED_KEY]: '1' });
    const data = soloSaveSnapshot(createBrowserSaveStore({ storage }));
    assert.equal(data.kind, SOLO_SAVE_KIND);
    assert.equal(data.format, SAVE_FORMAT);
    assert.deepEqual(Object.keys(data.entries).sort(), ['companions', 'location', 'playerState']);
    assert.equal(data.entries.playerState, storage.map.get('groddle_player_state_v1'));
    assert.throws(() => soloSaveSnapshot(createBrowserSaveStore({ storage: memoryStorage({ groddle_player_location: 'LOC' }) })), /no solo game/);
  });

  it('savedAtOf reads the player state\'s savedAt', () => {
    assert.equal(savedAtOf({ playerState: soloSave(1234) }), 1234);
    assert.equal(savedAtOf({ playerState: 'not json' }), 0);
    assert.equal(savedAtOf(null), 0);
  });

  it('restore replaces every entry and removes what the backup lacks', () => {
    const storage = memoryStorage({ groddle_player_state_v1: 'OLD', groddle_dropped_items_v1: 'OLD-DROPS', [AUDIO_MUTED_KEY]: '1' });
    const store = createBrowserSaveStore({ storage });
    restoreSoloSave({ kind: SOLO_SAVE_KIND, format: 1, entries: { playerState: 'NEW', location: 'NEW-LOC', bogus: 'x' } }, store);
    assert.deepEqual(Object.fromEntries(storage.map), { groddle_player_state_v1: 'NEW', groddle_player_location: 'NEW-LOC', [AUDIO_MUTED_KEY]: '1' });
  });

  it('only a solo save restores: a multiplayer save never becomes a solo game, nor the reverse', () => {
    const storage = memoryStorage({ groddle_player_state_v1: 'KEEP' });
    const store = createBrowserSaveStore({ storage });
    assert.throws(() => restoreSoloSave({ kind: MULTIPLAYER_SAVE_KIND, format: 1, entries: { playerState: 'MP' } }, store), /Only a solo backup/);
    assert.throws(() => restoreSoloSave({ kind: SOLO_SAVE_KIND, format: 2, entries: { playerState: 'X' } }, store), /Only a solo backup/);
    assert.throws(() => restoreSoloSave({ kind: SOLO_SAVE_KIND, format: 1, entries: {} }, store), /no player state/);
    assert.equal(storage.map.get('groddle_player_state_v1'), 'KEEP');
  });

  it('freezeSoloSaves stops the page\'s solo store writing before the reload', async () => {
    // A fresh module instance, so freezing does not leak into the other cases.
    const fresh = await import(`../public/js/save-store.js?v=mp2-1&freeze=${Date.now()}`);
    const storage = useLocalStorage(memoryStorage({ groddle_player_location: 'RESTORED' }));
    fresh.saveStore.set('location', 'BEFORE');
    assert.equal(storage.map.get('groddle_player_location'), 'BEFORE');
    fresh.freezeSoloSaves();
    fresh.saveStore.set('location', 'GAME-AUTOSAVE');
    fresh.saveStore.remove('location');
    assert.equal(storage.map.get('groddle_player_location'), 'BEFORE', 'the running game cannot write over a restore');
    assert.equal(fresh.saveStore.get('location'), 'BEFORE', 'reads still work');
    assert.equal(typeof freezeSoloSaves, 'function');
  });

  it('a failed restore thaws the solo store, so the running game keeps saving', async () => {
    const fresh = await import(`../public/js/save-store.js?v=mp2-1&thaw=${Date.now()}`);
    const storage = useLocalStorage(memoryStorage({}));
    fresh.freezeSoloSaves();
    assert.throws(() => fresh.restoreSoloSave({ kind: 'nope' }), /Only a solo backup/);
    fresh.thawSoloSaves();
    fresh.saveStore.set('location', 'AFTER-FAILED-RESTORE');
    assert.equal(storage.map.get('groddle_player_location'), 'AFTER-FAILED-RESTORE');
    const src = readFileSync(new URL('../public/js/features/account-backup-feature.js', import.meta.url), 'utf8');
    assert.match(src, /restoreSoloSave\(backup\.data\);\n\s*\} catch \(err\) \{[\s\S]{0,160}thawSoloSaves\(\);/);
  });
});

describe('every save read and write goes through the store', () => {
  const files = (dir) => readdirSync(join(pub, dir), { recursive: true })
    .filter((f) => f.endsWith('.js'))
    .map((f) => join(dir, f));
  // Storage layers and device preferences that stay on localStorage directly (the ones that follow the character are
  // copied to its save by js/synced-prefs.js, SYNCED_PREF_KEYS, and still read here by their owners);
  // online-boot.js keeps one per-tab flag (Play as <name> picked) in sessionStorage, never a save;
  // groups-feature.js remembers which chat tabs a multiplayer player has open on this device, never a save;
  // ui/social-drawer.js remembers whether the player keeps the Social drawer open or as the rail, a device preference;
  // js/classic/ui-mode.js keeps the interface (Modern or Classic) and its window size, a device preference;
  // js/world-zoom.js keeps the world zoom (Wide to Original), a device preference;
  // js/night-tint.js keeps whether the world darkens with the game clock, a device preference;
  // js/boot-progress.js keeps how many files the last load fetched, so the loading screen's tree grows evenly (W92);
  // js/side-panels.js keeps whether the panels beside a narrow street are plain dark, a device preference (#1772);
  // js/sky-orb-setting.js keeps whether the sun and moon cross the sky (Settings' "Sun and moon in the sky"), a device preference;
  // js/need-bubbles.js keeps whether a computer shows the nearest animals' and trees' needs without pointing (#963), a device preference;
  // js/ui/street-minimap.js keeps whether the street map shows (G370), a device preference;
  // js/phone/companion.js is the phone page, not the game: it keeps a touch tablet's choice to open the game (groddle-play-device) and sets the one-load Play the game flag (sessionStorage groddle-play-once);
  // js/builder/editor.js is the level builder in the console, not the game: it keeps its panels, cameras and clipboard on this device.
  // js/builder/maker-demo.js is the map maker demo page, not the game: it swaps localStorage for an in-memory copy so nothing outlasts the tab.
  // js/ui/quest-sheet.js keeps the Quests sheet's sort (ticket 77, groddle.questSort), a device preference.
  // js/badge-sort.js keeps the Achievements window's order (I608, groddle.badgeSort) and js/notice-time.js how long pop-ups stay (I19, groddle.noticeTime), device preferences;
  // js/buddies.js keeps the Buddies list's order (#646, groddle.buddySort), a device preference, as the Quests sheet's sort.
  // js/ui/projects-sheet.js keeps the Projects sheet's All / Open / Done chip (G1116), a device preference;
  // js/ui/featured-project.js remembers that the featured line's one-time hint was shown (G805), a device preference.
  // js/touch-controls.js keeps a phone's "Stick follows your thumb" setting (02c12d4bf2), a device preference;
  // js/whats-new.js remembers the newest version this browser loaded and when (#745, groddle-whats-new-seen), for the
  // loading card before any save is loaded (a multiplayer save is not there yet), a device record, never a save.
  // js/renderer-fallback.js marks in sessionStorage that the backup renderer notice has shown in this tab (#1000), never a save.
  // js/shared-patches.js reads one QA flag (groddle.qa.sharedPatches, G564) that turns the dark shared Patches on in this browser, never a save.
  // js/lite-memory.js keeps Settings' Lite graphics choice (groddle.liteGraphics: auto, on or off) for this device (gpu1206), never a save.
  // js/edge-review-qa.js is the edge review (?edgereview=1, QA only): it keeps the streets marked as looking wrong
  // (groddle.edgereview.marks, passed through by practice-mode) in this browser, never a save.
  // js/features/slash-commands-feature.js hands localStorage to I'm stuck's sender (I390, js/stuck-report.js), which keeps the
  // times this browser sent a stuck press per player, a send limit beside the site's own, never a save.
  // js/home-night.js reads and keeps the homes-at-night flag (groddle.homeNight, on by default since v0.101.0) for this device, never a save.
  // js/home-arrange.js keeps Decorate's and Cultivate's grid and guides (groddle.arrange, arrangeStorage) for this device, never a save.
  // js/safe-graphics.js remembers that graphics were lost for good (groddle.safeGraphics: auto) for this device, so the next visit starts in Safe graphics mode (#1000), never a save.
  // js/simple-graphics.js keeps Settings' Simple graphics choice (groddle.simpleGraphics) for this device (#1000), never a save.
  // js/finder.js keeps the Finder's harvests for this device (FINDER_HARVEST_KEY), never a save.
  // js/features/climb-lab-feature.js keeps Climb Lab summit personal bests (groddle.climblab.records.v1, passed through by practice-mode), never a save.
  // js/ui/finder-window.js keeps whether Find's "In your home" group is open or closed (groddle.finderHomeOpen) for this device (#1529), a window's fold, never a save.
  const ALLOWED = new Set(['js/home-arrange.js', 'js/safe-graphics.js', 'js/simple-graphics.js', 'js/home-night.js', 'js/features/slash-commands-feature.js', 'js/edge-review-qa.js', 'js/lite-memory.js', 'js/buddies.js', 'js/touch-controls.js', 'js/shared-patches.js', 'js/ui/quest-sheet.js', 'js/ui/projects-sheet.js', 'js/ui/featured-project.js', 'js/save-store.js', 'js/practice-mode.js', 'js/audio-pref.js', 'js/online-boot.js', 'js/features/groups-feature.js', 'js/ui/social-drawer.js', 'js/classic/ui-mode.js', 'js/world-zoom.js', 'js/night-tint.js', 'js/boot-progress.js', 'js/side-panels.js', 'js/need-bubbles.js', 'js/sky-orb-setting.js', 'js/badge-sort.js', 'js/notice-time.js', 'js/ui/street-minimap.js', 'js/builder/editor.js', 'js/builder/maker-demo.js', 'js/phone/companion.js', 'js/save-claim.js', 'js/whats-new.js', 'js/renderer-fallback.js', 'js/make-filter-pref.js', 'js/finder.js', 'js/features/apartment-tower-restore-feature.js', 'js/features/climb-lab-feature.js', 'js/ui/finder-window.js',
    // Saved multi-stop routes (#1459, #1392) ride in the character save since 2026-12-19; js/map-routes.js only reads the
    // v0.115.0 browser list (groddle_saved_routes_v1) once, for a save that has none yet.
    'js/map-routes.js',
    // js/synced-prefs.js copies the settings that follow the character (Austin 2026-12-19: Settings' switches, the interface,
    // Decorate's grid, the list sorts and Make filters) between their localStorage keys and the save slice 'synced-prefs'.
    'js/synced-prefs.js',
    // js/map-gates.js notes for this tab (sessionStorage) which community map gate you came through, so leaving puts you back at it.
    'js/map-gates.js',
    // js/guide-pretend.js (the Guide's pretend multiplayer) swaps the page's sessionStorage for one of its own, so the tab's real marks are never touched.
    'js/guide-pretend.js',
    // js/map-memory.js keeps a community map's visit (its pack, quests and hearts) for this browser; nothing of it comes home, so never a save.
    'js/map-memory.js',
    // js/screen-wake.js keeps Settings' Keep the screen on choice (groddle.keepAwake) for this device, never a save.
    'js/screen-wake.js',
    // js/page-life.js notes in this tab's sessionStorage (groddle.pageLife) when the page opened and whether it closed, for a report, never a save.
    'js/page-life.js',
    // js/race-calls.js keeps Settings' Race calls in Global Chat choice (groddle.raceCalls); js/synced-prefs.js copies it into the save.
    'js/race-calls.js',
    // js/click-walk.js keeps Settings' Click to walk choice (groddle.clickWalk) for this browser, never a save.
    'js/click-walk.js',
    // js/builder/editor-wardrobe.js reads the drawings the Clothing Sandbox kept in this browser, to lend from a map.
    'js/builder/editor-wardrobe.js']);

  it('game.js and js/ make no direct localStorage or sessionStorage calls', () => {
    const offenders = [];
    for (const rel of ['game.js', 'content.js', ...files('js')]) {
      if (ALLOWED.has(rel)) continue;
      const src = read(rel).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
      if (/\b(localStorage|sessionStorage)\b/.test(src)) offenders.push(rel);
    }
    assert.deepEqual(offenders, []);
  });

  it('game.js uses the store for the player state, location, drops and companions', () => {
    const game = read('game.js');
    assert.match(game, /import \{ [\w, ]*\bsaveStore \} from '\.\/js\/save-store\.js\?v=[\w-]+';/);
    for (const name of ['playerState', 'location', 'droppedItems', 'companions']) {
      assert.match(game, new RegExp(`_STORAGE_KEY = '${name}';`), name);
    }
    assert.match(game, /saveStore\.set\(PLAYER_STATE_STORAGE_KEY, serialized\)/);
    assert.match(game, /raw = saveStore\.get\(PLAYER_STATE_STORAGE_KEY\);[\s\S]{0,120}inspectPlayerSave\(raw,/);
    assert.match(game, /saveStore\.remove\(PLAYER_STATE_STORAGE_KEY\);\n\s*saveStore\.remove\(DROPPED_ITEMS_STORAGE_KEY\);\n\s*saveStore\.remove\(LOCATION_STORAGE_KEY\);/);
  });

  it('every importer of save-store and of game-mode uses one cache key for it', () => {
    const keys = { 'save-store': new Set(), 'game-mode': new Set() };
    for (const rel of ['game.js', ...files('js')]) {
      for (const m of read(rel).matchAll(/from '[^']*\/(save-store|game-mode)\.js(\?v=[^']*)?'/g)) keys[m[1]].add(m[2] || '');
    }
    for (const [mod, set] of Object.entries(keys)) {
      assert.equal(set.size, 1, `${mod}: ${[...set].join(' ')}`);
      assert.match([...set][0], /^\?v=[\w-]+$/, mod);
    }
  });
});

describe('practice copies stay solo', () => {
  it('practice-mode does nothing on a multiplayer entry page', () => {
    const source = read('js/practice-mode.js');
    const real = memoryStorage();
    const window = { location: { search: '?practice=1' }, localStorage: real, sessionStorage: memoryStorage(), GRODDLE_MODE: 'multiplayer' };
    const document = { documentElement: { dataset: {} }, body: null, getElementById: () => null, addEventListener() {} };
    vm.runInNewContext(source, { window, document, URLSearchParams });
    assert.equal(window.localStorage, real);
    assert.equal(window.groddlePractice, undefined);
  });
});
