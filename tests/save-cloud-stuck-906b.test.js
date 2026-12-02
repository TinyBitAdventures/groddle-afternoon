/**
 * Review 906b: while saves were stuck the pack's cloud read "Offline, retrying" with the network up
 * (a write that timed out, a failing site). It now says "Not saved yet, still trying", the gold
 * state's words, and says Offline only when the browser really is offline (navigator.onLine false,
 * or the write failed at the network: fetch itself threw).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const store = await import('../public/js/save-store.js?v=ca8ff928');
const boot = await import('../public/js/online-boot.js?fresh=save-cloud-906b');

const words = (s) => (typeof boot.pillWords === 'function' ? boot.pillWords(s) : s === 'offline' ? 'Offline, retrying' : s);
const online = { onLine: true };
const offline = { onLine: false };
const off = (detail, nav) => (typeof boot.reallyOffline === 'function' ? boot.reallyOffline(detail, nav) : true);

describe('906b: a stuck save with the network up', () => {
  it('reads "Not saved yet, still trying", as the gold state does', () => {
    for (const state of ['pending', 'saving', 'offline']) {
      const s = boot.pillStateForLag(state, 'stuck', { offline: off({ network: false }, online) });
      assert.equal(words(s), 'Not saved yet, still trying', state);
    }
    assert.equal(words('slow'), 'Not saved yet, still trying');
  });
  it('a failed write before the save is behind says the same', () => {
    assert.equal(words(boot.pillStateForLag('offline', 'ok', { offline: off({ network: false }, online) })), 'Not saved yet, still trying');
  });
  it('Offline only when the browser is offline or fetch failed at the network', () => {
    assert.equal(off({ network: false }, offline), true);
    assert.equal(off({ network: true }, online), true);
    assert.equal(off({ network: false, timedOut: 2 }, online), false);
    assert.equal(words(boot.pillStateForLag('pending', 'stuck', { offline: true })), 'Offline, retrying');
    assert.equal(words(boot.pillStateForLag('offline', 'ok', { offline: true })), 'Offline, retrying');
  });
});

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
  };
}

const BOOT = Object.freeze({
  saveUrl: 'https://groddle.localhost/wp-json/groddle/v1/save',
  nonce: 'aaaaaaaaaa',
  version: 4,
  writer: 'pageAAAA1111',
  entries: { playerState: '{"savedAt":5}', location: '{"tsid":"GA55645B8O528MI","x":1,"y":2,"savedAt":5}' },
  player: { id: 3, name: 'Tester' },
});

function make(fetchFn) {
  const timers = fakeTimers();
  const details = [];
  const scope = {
    document: { documentElement: { dataset: {} }, visibilityState: 'visible', addEventListener() {} },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    addEventListener() {},
    dispatchEvent(e) { if (e.type === 'groddle:save-state') details.push(e.detail); return true; },
  };
  const s = store.createMultiplayerSaveStore({ boot: BOOT, scope, fetch: fetchFn, timers, now: timers.now, debounceMs: 2500, maxWaitMs: 15000 });
  return { s, timers, details };
}
const loc = (x) => JSON.stringify({ tsid: 'GA55645B8O528MI', x, y: 894, savedAt: 2_000_000 + x });

describe('906b: the save store says whether a write failed at the network', () => {
  it('fetch throwing (no connection): network', async () => {
    const { s, timers, details } = make(() => Promise.reject(new TypeError('Failed to fetch')));
    s.set('location', loc(10));
    await timers.tick(2600);
    const last = details.at(-1);
    assert.equal(last.state, 'offline');
    assert.equal(last.network, true);
  });
  it('the site failing (503): not the network', async () => {
    const reply = { status: 503, ok: false, headers: { get: () => null }, json: async () => ({}) };
    const { s, timers, details } = make(() => Promise.resolve(reply));
    s.set('location', loc(10));
    await timers.tick(2600);
    const last = details.at(-1);
    assert.equal(last.state, 'offline');
    assert.equal(last.network, false);
  });
});
