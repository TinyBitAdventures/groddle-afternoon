/**
 * #906 (iPhone, live v0.89.0): the online save stopped for 32 minutes while the page kept playing
 * (about 150 poll requests reached the site, no save PUT did), then the tab reset and loaded the
 * last save that landed. The stop began on the page's return from a 3-minute background trip.
 * createSaveSync kept one write in flight with no timeout: a fetch whose promise never settled
 * blocked every later write, savedThrough never resolved (#904 in the same window: a street project
 * contribution that did nothing), and the state stayed 'saving', which no card showed.
 * Failed 3 of 4 on 68bbf87f026 and integ090; passes with SAVE_WRITE_TIMEOUT_MS and the bounded
 * savedThrough (js/save-store.js).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';


const { createMultiplayerSaveStore, savedThrough } = await import('../public/js/save-store.js?v=6a67da1e');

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

function eventScope() {
  const listeners = {};
  const states = [];
  const session = new Map();
  const scope = {
    document: { documentElement: { dataset: {} }, visibilityState: 'visible', addEventListener(type, fn) { (listeners[`doc:${type}`] ||= []).push(fn); } },
    sessionStorage: { getItem: (k) => session.get(k) ?? null, setItem: (k, v) => session.set(k, String(v)), removeItem: (k) => session.delete(k) },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    dispatchEvent(e) { if (e.type === 'groddle:save-state') states.push(e.detail.state); (listeners[e.type] || []).forEach((fn) => fn(e)); return true; },
    fire(type) { (listeners[type] || []).forEach((fn) => fn({ type })); },
  };
  return { scope, states, session };
}

const BOOT = Object.freeze({
  saveUrl: 'https://groddle.localhost/wp-json/groddle/v1/save',
  nonce: 'aaaaaaaaaa',
  version: 4,
  entries: { playerState: '{"savedAt":5}', location: '{"tsid":"RH_HOME_INT","x":840,"y":620,"savedAt":5}' },
  player: { id: 3, name: 'Tester' },
});

/** Answers every PUT, except the `hangAt`-th one (1-based), whose promise never settles (iOS: in flight across a suspension). */
function fetchThatHangsOnce(hangAt) {
  const calls = [];
  const fn = (url, init = {}) => {
    calls.push({ url, ...init, json: init.body ? JSON.parse(init.body) : null });
    if (calls.length === hangAt) return new Promise(() => {});
    const version = (calls.at(-1).json?.version ?? 0) + 1;
    return Promise.resolve({ status: 200, ok: true, headers: { get: () => null }, json: async () => ({ version }) });
  };
  return { fn, calls };
}

function make(hangAt = 2) {
  const fetch = fetchThatHangsOnce(hangAt);
  const timers = fakeTimers();
  const { scope, states, session } = eventScope();
  const store = createMultiplayerSaveStore({ boot: BOOT, scope, fetch: fetch.fn, timers, now: timers.now, debounceMs: 2500, maxWaitMs: 15000 });
  return { store, fetch, timers, scope, states, session };
}

/** Plays for `minutes`: a new location every 3 s, as maybeAutosaveLocation does while walking. */
async function play(store, timers, minutes, from = 0) {
  for (let s = 0; s < minutes * 60; s += 3) {
    store.set('location', JSON.stringify({ tsid: 'GA55645B8O528MI', x: 100 + from + s, y: 894, savedAt: 2_000_000 + from + s }));
    await timers.tick(3000);
  }
}

describe('#906 a save write that never answers', () => {
  it('does not stop every later write (32 minutes of play after it)', async () => {
    const { store, fetch, timers } = make(2);
    await play(store, timers, 1);
    const before = fetch.calls.length;
    assert.ok(before >= 2, 'writes went out, the second never answers');
    await play(store, timers, 32, 60);
    assert.ok(fetch.calls.length > before, `no write went out in 32 minutes after the hung one (state ${store.state}, fetch calls ${fetch.calls.length})`);
  });

  it('is not silent: within a minute the state is one the player sees (not "saving")', async () => {
    const { store, timers, states } = make(2);
    await play(store, timers, 2);
    assert.notEqual(store.state, 'saving', `state after 2 minutes: ${store.state}; states announced: ${[...new Set(states)].join(', ')}`);
  });

  it('savedThrough (street project gives, acks: #904) gives up instead of waiting forever', async () => {
    const { store, timers } = make(1);
    store.set('location', '{"tsid":"GA55645B8O528MI","x":5733,"y":894,"savedAt":6}');
    let settled = 'never';
    savedThrough(store).then((ok) => { settled = String(ok); });
    await timers.tick(5 * 60_000);
    assert.notEqual(settled, 'never', 'savedThrough had not settled after 5 minutes: a give waiting on persist() never goes');
  });

  it('documents the hide flush while hung: a copy goes beside it and into the tab handoff (passes on main)', async () => {
    const { store, fetch, timers, scope, session } = make(2);
    await play(store, timers, 1);
    const n = fetch.calls.length;
    store.set('location', '{"tsid":"GA55645B8O528MI","x":5733,"y":894,"savedAt":9999999}');
    scope.document.visibilityState = 'hidden';
    scope.fire('doc:visibilitychange');
    await timers.tick(0);
    assert.equal(fetch.calls.length, n + 1, 'one copy beside the hung write');
    assert.ok(session.get('groddle-save-handoff'), 'and the same copy left for the next page of this tab');
    assert.match(session.get('groddle-tab-spot') || '', /GA55645B8O528MI/, 'the tab spot is the newest spot');
  });
});
