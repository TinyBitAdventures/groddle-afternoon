/**
 * #906: a save write that never answers is given up and sent again, the version check stays right
 * (no double apply, no "opened elsewhere"), a page back in view sends a hanging write again at once,
 * the save says how far behind it is (the pack's cloud, then a card at about 30 s), savedThrough is
 * bounded, and a street project give that could not be saved says so (#904).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const {
  createMultiplayerSaveStore,
  savedThrough,
  SAVE_WRITE_TIMEOUT_MS,
  SAVE_SLOW_AFTER_MS,
  SAVE_STUCK_AFTER_MS,
  SAVED_THROUGH_LIMIT_MS,
  SAVE_LAG_EVENT,
} = await import('../public/js/save-store.js?v=ca8ff928');
const { giveAfterSave, MP_TEXT } = await import('../public/js/street-jobs-mp.js?fresh=save-lag-906');
const { SAVE_LAG_CARD, SAVE_LAG_COPY, SAVE_LAG_EVENT: BOOT_LAG_EVENT, lagCardShown, pillStateForLag } = await import('../public/js/online-boot.js?fresh=save-lag-906');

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
  const lags = [];
  const scope = {
    document: { documentElement: { dataset: {} }, visibilityState: 'visible', addEventListener(type, fn) { (listeners[`doc:${type}`] ||= []).push(fn); } },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    dispatchEvent(e) {
      if (e.type === 'groddle:save-state') states.push(e.detail.state);
      if (e.type === SAVE_LAG_EVENT) lags.push(e.detail.lag);
      (listeners[e.type] || []).forEach((fn) => fn(e));
      return true;
    },
    fire(type) { (listeners[type] || []).forEach((fn) => fn({ type })); },
    fireDoc(type) { (listeners[`doc:${type}`] || []).forEach((fn) => fn({ type })); },
  };
  return { scope, states, lags };
}

const BOOT = Object.freeze({
  saveUrl: 'https://groddle.localhost/wp-json/groddle/v1/save',
  nonce: 'aaaaaaaaaa',
  version: 4,
  writer: 'pageAAAA1111',
  entries: { playerState: '{"savedAt":5}', location: '{"tsid":"GA55645B8O528MI","x":1,"y":2,"savedAt":5}' },
  player: { id: 3, name: 'Tester' },
});

/**
 * The site's write rule (MultiplayerSave.php): the page that loaded the save last may write whatever
 * version it names while each write's seq is newer than its last; an older seq is "superseded" and
 * changes nothing; another writer naming an old version is refused 409. `hang(n)` makes the n-th
 * request land on the site (or not) but never answer, or arrive late (deliver()).
 */
function fakeSite() {
  const site = { version: 4, writer: BOOT.writer, seq: 0, data: null, applied: 0, refused: 0 };
  const calls = [];
  const held = [];
  const rules = new Map();
  const apply = (json) => {
    if (json.writer === site.writer) {
      if (json.seq <= site.seq) return { status: 200, body: { version: site.version, superseded: true } };
      site.seq = json.seq;
    } else if (json.version !== site.version) {
      site.refused += 1;
      return { status: 409, body: { code: 'groddle_save_elsewhere', data: { version: site.version } } };
    }
    site.version += 1;
    site.data = json.data;
    site.applied += 1;
    return { status: 200, body: { version: site.version } };
  };
  const reply = ({ status, body }) => ({ status, ok: status >= 200 && status < 300, headers: { get: () => null }, json: async () => body });
  const fn = (url, init = {}) => {
    const json = JSON.parse(init.body);
    calls.push({ json, signal: init.signal || null });
    const rule = rules.get(calls.length);
    if (rule === 'lands-no-answer') {
      const answer = apply(json);
      return new Promise((resolve) => held.push(() => resolve(reply(answer))));
    }
    if (rule === 'late') {
      // The request is on its way and reaches the site only when deliver() is called.
      return new Promise((resolve) => held.push(() => resolve(reply(apply(json)))));
    }
    return Promise.resolve(reply(apply(json)));
  };
  return {
    site,
    calls,
    fn,
    hang(n, how) { rules.set(n, how); },
    deliver() { while (held.length) held.shift()(); },
  };
}

function make(extra = {}) {
  const net = fakeSite();
  const timers = fakeTimers();
  const { scope, states, lags } = eventScope();
  const store = createMultiplayerSaveStore({ boot: BOOT, scope, fetch: net.fn, timers, now: timers.now, debounceMs: 2500, maxWaitMs: 15000, ...extra });
  return { store, net, timers, scope, states, lags };
}

const loc = (x) => JSON.stringify({ tsid: 'GA55645B8O528MI', x, y: 894, savedAt: 2_000_000 + x });

describe('#906: a write that never answers', () => {
  it('takes about the observed write time: live writes took at most 4.2 s, a write is given up at 20 s', () => {
    assert.equal(SAVE_WRITE_TIMEOUT_MS, 20_000);
    assert.ok(SAVED_THROUGH_LIMIT_MS < 20_000, 'savedThrough gives up before a street project lets a give go (GIVE_WAIT_MS 20 s)');
  });

  it('is aborted at the timeout and sent again; the site applies it once and the late answer changes nothing', async () => {
    const { store, net, timers, states } = make();
    net.hang(1, 'lands-no-answer');
    store.set('location', loc(10));
    await timers.tick(2500);
    assert.equal(net.calls.length, 1);
    assert.ok(net.calls[0].signal, 'the write carries an abort signal');
    await timers.tick(SAVE_WRITE_TIMEOUT_MS);
    assert.equal(net.calls[0].signal.aborted, true, 'the hanging request was aborted');
    assert.equal(store.state, 'offline');
    await timers.tick(2000);
    assert.equal(net.calls.length, 2, 'sent again after the backoff');
    assert.equal(store.state, 'saved');
    assert.ok(net.calls[1].json.seq > net.calls[0].json.seq);
    const version = store.version;
    // The first write's answer turns up after all: nothing changes.
    net.deliver();
    await timers.tick(10);
    assert.equal(store.version, version);
    assert.equal(store.state, 'saved');
    assert.equal(net.site.refused, 0, 'never "opened elsewhere"');
    assert.equal(net.site.applied, 2);
    assert.equal(JSON.parse(net.site.data.entries.location).x, 10);
    assert.ok(!states.includes('elsewhere') && !states.includes('conflict'));
  });

  it('a hung request that reaches the site after its retry is superseded: the newer copy stays', async () => {
    const { store, net, timers } = make();
    net.hang(1, 'late');
    store.set('location', loc(10));
    await timers.tick(2500);
    await timers.tick(SAVE_WRITE_TIMEOUT_MS);
    store.set('location', loc(20));
    await timers.tick(2500);
    assert.equal(net.calls.length, 2);
    assert.equal(JSON.parse(net.site.data.entries.location).x, 20);
    net.deliver();
    await timers.tick(10);
    assert.equal(JSON.parse(net.site.data.entries.location).x, 20, 'the old copy never lands over the newer one');
    assert.equal(net.site.applied, 1);
    assert.equal(net.site.refused, 0);
    assert.equal(store.state, 'saved');
  });

  it('later changes are written while it hangs: the queue never waits for good', async () => {
    const { store, net, timers } = make();
    net.hang(1, 'lands-no-answer');
    for (let s = 0; s < 120; s += 3) {
      store.set('location', loc(100 + s));
      await timers.tick(3000);
    }
    assert.ok(net.calls.length >= 4, `writes after the hanging one: ${net.calls.length}`);
    assert.equal(JSON.parse(net.site.data.entries.location).x, 217);
  });
});

describe('#906: back in view', () => {
  it('a write left hanging while the page was hidden goes again as soon as the page is back', async () => {
    const { store, net, timers, scope } = make();
    net.hang(1, 'lands-no-answer');
    store.set('location', loc(10));
    await timers.tick(2500);
    assert.equal(net.calls.length, 1);
    // Hidden for a while (iOS suspends the tab mid-request), then back: no 20 s wait.
    await timers.tick(SAVE_WRITE_TIMEOUT_MS - 5000);
    scope.document.visibilityState = 'visible';
    scope.fireDoc('visibilitychange');
    await timers.tick(0);
    assert.equal(net.calls.length, 2, 'sent again at once');
    assert.equal(net.calls[0].signal.aborted, true);
    assert.equal(store.state, 'saved');
    assert.equal(net.site.refused, 0);
  });

  it('a write just begun is left alone, and pageshow does the same', async () => {
    const { store, net, timers, scope } = make();
    net.hang(1, 'lands-no-answer');
    store.set('location', loc(10));
    await timers.tick(2500);
    await timers.tick(1000);
    scope.fire('pageshow');
    await timers.tick(0);
    assert.equal(net.calls.length, 1, 'one second out is no reason to send it again');
    await timers.tick(3000);
    scope.fire('pageshow');
    await timers.tick(0);
    assert.equal(net.calls.length, 2);
  });
});

describe('#906: how far behind the save is', () => {
  it('slow after 10 s, stuck after 30 s, ok again when a save lands', async () => {
    const { store, net, timers, lags, scope } = make();
    net.hang(1, 'lands-no-answer');
    net.hang(2, 'lands-no-answer');
    store.set('location', loc(10));
    assert.equal(SAVE_SLOW_AFTER_MS, 10_000);
    assert.equal(SAVE_STUCK_AFTER_MS, 30_000);
    await timers.tick(SAVE_SLOW_AFTER_MS + 5000);
    assert.equal(store.lag, 'slow');
    assert.equal(scope.document.documentElement.dataset.saveLag, 'slow');
    await timers.tick(SAVE_STUCK_AFTER_MS);
    assert.equal(store.lag, 'stuck');
    // The third write answers: caught up.
    await timers.tick(SAVE_WRITE_TIMEOUT_MS + 5000);
    assert.equal(store.state, 'saved');
    assert.equal(store.lag, 'ok');
    assert.deepEqual(lags, ['slow', 'stuck', 'ok']);
  });

  it('a routine save never reads slow', async () => {
    const { store, timers, lags } = make();
    for (let s = 0; s < 60; s += 3) {
      store.set('location', loc(s));
      await timers.tick(3000);
    }
    assert.deepEqual(lags, []);
    assert.equal(store.lag, 'ok');
  });

  it('review of #906: the game setting itself up (boot, a street change) never reads as slow on a healthy network', async () => {
    // Changes every second for 14 s keep the debounce from writing until maxWaitMs (15 s): the first
    // write went at about 12.8 s after the first change in the review, and the cloud flashed gold.
    const { store, net, timers, lags } = make();
    for (let s = 0; s < 14; s += 1) {
      store.set('location', loc(s));
      await timers.tick(1000);
    }
    await timers.tick(5000);
    assert.ok(net.calls.length >= 1);
    assert.equal(store.state, 'saved');
    assert.deepEqual(lags, [], 'never gold');
    // A street change later: the same burst of changes, then quiet.
    for (let s = 0; s < 14; s += 1) {
      store.set('location', loc(100 + s));
      await timers.tick(1000);
    }
    await timers.tick(5000);
    assert.deepEqual(lags, []);
  });

  it('a write that takes as long as the slowest seen live (4.2 s) is not slow either', async () => {
    const timers = fakeTimers();
    const { scope, lags } = eventScope();
    let version = 4;
    const fetch = () => new Promise((resolve) => timers.setTimeout(() => resolve({ status: 200, ok: true, headers: { get: () => null }, json: async () => ({ version: ++version }) }), 4200));
    const store = createMultiplayerSaveStore({ boot: BOOT, scope, fetch, timers, now: timers.now, debounceMs: 2500, maxWaitMs: 15000 });
    for (let s = 0; s < 60; s += 1) {
      store.set('location', loc(s));
      await timers.tick(1000);
    }
    await timers.tick(10_000);
    assert.equal(store.state, 'saved');
    assert.deepEqual(lags, []);
  });

  it('a stopped save has its own card: the lag card stays away', async () => {
    const { store, net, timers } = make();
    net.site.writer = 'someoneElse';
    net.site.version = 9;
    store.set('location', loc(10));
    await timers.tick(60_000);
    assert.equal(store.state, 'elsewhere');
    assert.equal(store.lag, 'ok');
  });

  it('the cloud and the card (js/online-boot.js): calm first, the card at stuck, one constant turns the card off', () => {
    assert.equal(BOOT_LAG_EVENT, SAVE_LAG_EVENT);
    assert.equal(typeof SAVE_LAG_CARD, 'boolean');
    assert.equal(SAVE_LAG_COPY.card, "Your game isn't saving right now. Keep this tab open; it'll keep trying.");
    assert.doesNotMatch(SAVE_LAG_COPY.card, /—|\bwe\b|\bI\b/);
    assert.equal(pillStateForLag('saving', 'ok'), 'saved');
    assert.equal(pillStateForLag('saving', 'slow'), 'slow');
    assert.equal(pillStateForLag('offline', 'slow'), 'slow');
    assert.equal(pillStateForLag('pending', 'stuck'), 'stuck'); // 906b: offline's red, the gold state's words
    assert.equal(pillStateForLag('pending', 'stuck', { offline: true }), 'offline');
    assert.equal(pillStateForLag('conflict', 'stuck'), 'conflict');
    assert.equal(lagCardShown('saving', 'stuck', true), true);
    assert.equal(lagCardShown('offline', 'stuck', true), true);
    assert.equal(lagCardShown('saving', 'slow', true), false);
    assert.equal(lagCardShown('saved', 'ok', true), false);
    assert.equal(lagCardShown('elsewhere', 'stuck', true), false);
    assert.equal(lagCardShown('saving', 'stuck', false), false);
  });

  it('the online page styles the card and the calm cloud (tools/play-online/build.mjs)', () => {
    const page = readFileSync(new URL('../public/play/online/index.html', import.meta.url), 'utf8');
    assert.match(page, /\.save-lag \{/);
    assert.match(page, /\.save-lag\[hidden\] \{ display: none; \}/);
    assert.match(page, /\.save-pill\.in-pack\[data-state="slow"\] \.save-pill-icon::after/);
  });

  it('review of #906: the card is over every offer, card, window and page (its own z token), so nothing hides it', () => {
    const page = readFileSync(new URL('../public/play/online/index.html', import.meta.url), 'utf8');
    const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
    const card = /\.save-lag \{([^}]*)\}/.exec(page)?.[1] || '';
    assert.match(card, /z-index: var\(--z-save-lag\);/);
    assert.match(card, /pointer-events: none;/);
    assert.match(css, /--z-save-lag: calc\(var\(--z-viewer\) \+ 1\);/);
    // The highest layers below it: quest offers (--z-modal), home and mail (--z-top), the page viewer (--z-viewer).
    assert.match(css, /--z-viewer: calc\(var\(--z-top\) \+ 200\);/);
  });
});

describe('#906/#904: waits for the save are bounded', () => {
  it('savedThrough resolves false at its limit when the save never lands', async () => {
    const timers = fakeTimers();
    const store = { timers, flush: () => new Promise(() => {}), mark: () => 1, written: 0, state: 'saving' };
    let out = 'waiting';
    savedThrough(store).then((v) => { out = v; });
    await timers.tick(SAVED_THROUGH_LIMIT_MS - 1);
    assert.equal(out, 'waiting');
    await timers.tick(1);
    assert.equal(out, false);
  });

  it('savedThrough still resolves true as soon as the write lands', async () => {
    const { store, timers } = make();
    store.set('location', loc(10));
    let out = 'waiting';
    savedThrough(store).then((v) => { out = v; });
    await timers.tick(0);
    assert.equal(out, true);
  });

  it('a street project give whose save did not land is not sent: the board says try again', async () => {
    const sent = [];
    let told = 0;
    const out = await giveAfterSave({ persist: async () => false, send: () => sent.push('give'), unsaved: () => { told += 1; } });
    assert.equal(out, false);
    assert.deepEqual(sent, []);
    assert.equal(told, 1);
    assert.match(MP_TEXT.unsaved, /could not save/);
    assert.doesNotMatch(MP_TEXT.unsaved, /—|\bwe\b|\bI\b/);
  });

  it('a give whose save landed goes as before', async () => {
    const sent = [];
    const out = await giveAfterSave({ persist: async () => true, send: () => sent.push('give') || true, unsaved: () => assert.fail('not unsaved') });
    assert.equal(out, true);
    assert.deepEqual(sent, ['give']);
  });

  it('the board passes unsaved for both the give and a hall claim (features/street-jobs-feature.js)', () => {
    const feature = readFileSync(new URL('../public/js/features/street-jobs-feature.js', import.meta.url), 'utf8');
    // The give and the claim, and any other send behind a save (hallrules' Hire a hand), each tell the player.
    const guarded = feature.match(/still: \(\) => s\.(giving === giving|claiming === claiming), unsaved \}\)/g) || [];
    assert.ok(guarded.length >= 2, String(guarded.length));
    assert.match(feature, /send: \(\) => s\.client\.send\('project_give', payload\), still: \(\) => s\.giving === giving, unsaved \}\)/);
    assert.match(feature, /send: \(\) => s\.client\.send\('project_claim', .*?\), still: \(\) => s\.claiming === claiming, unsaved \}\)/);
    assert.equal((feature.match(/engine\.toast\(MP_TEXT\.unsaved\)/g) || []).length, guarded.length);
  });
});
