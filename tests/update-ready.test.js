/**
 * Update ready (Austin 2026-10-31): the deploy stamps a build id into the play pages and
 * play/build.json (tools/deploy/build-id.mjs); an open game checks the file (js/update-check.js) and
 * offers a pill that saves and reloads (js/features/update-ready-feature.js). A release marked as
 * changing data old pages read (Austin 2026-12-10, R80: build.json reloadBefore) also saves and
 * reloads older pages at their next street change.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BUILD_FILE, PLAY_PAGES, buildIdOf, pageBuildId, resolveReloadBefore, stamp, stampBuild, unstamp } from '../tools/deploy/build-id.mjs';
import {
  BACKOFF_MAX_MS, CHECK_EVERY_MS, JITTER, MIN_GAP_MS, RECONNECT_SPREAD_MS, REMIND_GAP_MS, UPDATE_TEXT,
  HIDDEN_NUDGE_MS, SHOWN_OPACITY, STREET_SETTLE_MS, UPDATE_IGNORES,
  blockingDetail, blockingUi, buildUrl, createHiddenNudge, createReachReminder, createStreetChangeReload, createUpdateCheck, nextDelay,
  ownBuild, ownBuildAt, reloadRequired, saveThenReload, shownToPlayer, typingHeld, updateLine,
} from '../public/js/update-check.js?v=8f525d95';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

function builtCopy() {
  const dir = mkdtempSync(join(tmpdir(), 'groddle-build-id-'));
  for (const p of PLAY_PAGES) {
    mkdirSync(join(dir, p, '..'), { recursive: true });
    writeFileSync(join(dir, p), read(`public/${p}`));
  }
  return dir;
}

/** Fake timers: run(ms) moves the clock and fires what is due, in order. */
function clock(start = 1_000_000) {
  let t = start;
  let seq = 0;
  const timers = new Map();
  return {
    now: () => t,
    setTimeout: (fn, ms) => { const id = ++seq; timers.set(id, { fn, at: t + Math.max(0, ms) }); return id; },
    clearTimeout: (id) => { timers.delete(id); },
    pending: () => [...timers.values()].map((x) => x.at - t),
    async run(ms) {
      const end = t + ms;
      for (;;) {
        const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        timers.delete(next[0]);
        t = next[1].at;
        next[1].fn();
        await new Promise((r) => setImmediate(r));
      }
      t = end;
      await new Promise((r) => setImmediate(r));
    },
  };
}

function fakeFetch(answer) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const a = typeof answer === 'function' ? answer(calls.length) : answer;
    if (a instanceof Error) throw a;
    return { ok: a.status ? a.status < 400 : true, status: a.status || 200, json: async () => a.body };
  };
  fn.calls = calls;
  return fn;
}

describe('the build id written at deploy', () => {
  it('stamps both play pages and play/build.json with one id, and the page knows its own', () => {
    const dir = builtCopy();
    try {
      const out = stampBuild(dir, { version: 'v9.9.9', at: 1763100000 });
      assert.match(out.build, /^[0-9a-f]{12}$/);
      const file = JSON.parse(readFileSync(join(dir, BUILD_FILE), 'utf8'));
      assert.deepEqual(file, { build: out.build, version: 'v9.9.9', at: 1763100000 });
      assert.ok(readFileSync(join(dir, BUILD_FILE)).length < 200, 'a few dozen bytes');
      for (const p of PLAY_PAGES) {
        const html = readFileSync(join(dir, p), 'utf8');
        assert.equal(pageBuildId(html), out.build, p);
        assert.equal((html.match(/name="groddle-build"/g) || []).length, 1, `${p}: one stamp`);
        assert.ok(html.indexOf('groddle-build') < html.indexOf('</head>'), `${p}: in the head`);
        // What the browser reads: ownBuild on the stamped page.
        const doc = { querySelector: (sel) => (sel === 'meta[name="groddle-build"]' ? { getAttribute: () => pageBuildId(html) } : null) };
        assert.equal(ownBuild(doc), file.build);
      }
      // Idempotent: a second run reads the pages without their stamp and writes the same id.
      assert.equal(stampBuild(dir, { version: 'v9.9.9' }).build, out.build);
      for (const p of PLAY_PAGES) assert.equal(unstamp(readFileSync(join(dir, p), 'utf8')), read(`public/${p}`), `${p}: unstamp gives the page back`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('changes with any content key in the pages and only then', () => {
    const solo = read('public/play/index.html');
    const online = read('public/play/online/index.html');
    const id = buildIdOf([solo, online]);
    assert.equal(buildIdOf([solo, online]), id);
    assert.equal(buildIdOf([stamp(solo, 'abc'), stamp(online, 'def')]), id, 'the stamp is not part of the id');
    const m = /game\.js\?v=([0-9a-f]{8})/.exec(solo);
    assert.ok(m, 'the solo page loads game.js by its content key');
    assert.notEqual(buildIdOf([solo.replace(m[0], 'game.js?v=00000000'), online]), id, 'a module change');
    const d = /data-versions\.js\?v=([0-9a-f]{8})/.exec(online);
    assert.notEqual(buildIdOf([solo, online.replace(d[0], 'data-versions.js?v=00000000')]), id, 'a data change');
  });

  it('kinsta.sh stamps last, after the page edits and before the upload, with the release', () => {
    const deploy = read('tools/deploy/kinsta.sh');
    const at = deploy.indexOf('tools/deploy/build-id.mjs" "$GAME" --version="$GAME_REF"');
    assert.ok(at > 0);
    for (const before of ['tools/deploy/fathom.mjs" "$GAME"', 'tools/deploy/social.mjs" "$GAME"', 'site-nav/apply.mjs', 'module-keys/build.mjs)', 'data-versions/build.mjs --built']) {
      assert.ok(deploy.indexOf(before) > 0 && deploy.indexOf(before) < at, `after ${before}`);
    }
    assert.ok(at < deploy.indexOf('"$GAME/" "$HOST:web/game.next/"'), 'before the game rsync');
    assert.match(deploy, /for p in [^\n]*\/play\/build\.json/, 'the check step fetches it');
  });

  it('the repo\'s own pages carry no stamp and no build file', () => {
    for (const p of PLAY_PAGES) assert.equal(pageBuildId(read(`public/${p}`)), '', p);
    assert.throws(() => read(`public/${BUILD_FILE}`));
  });
});

describe('the check', () => {
  const baseUri = 'https://groddleafternoon.com/';

  it('asks for the file uncached, with a buster, from the site root', async () => {
    assert.equal(buildUrl(baseUri, 1234), 'https://groddleafternoon.com/play/build.json?t=1234');
    assert.equal(buildUrl('http://127.0.0.1:9/play/', 5), 'http://127.0.0.1:9/play/play/build.json?t=5');
    const c = clock();
    const fetch = fakeFetch({ body: { build: 'aaa', version: 'v1' } });
    const check = createUpdateCheck({ own: 'aaa', url: (at) => buildUrl(baseUri, at), fetch, ...c, random: () => 0.5 });
    await check.check();
    assert.equal(fetch.calls.length, 1);
    assert.equal(fetch.calls[0].init.cache, 'no-store');
    assert.match(fetch.calls[0].url, /\/play\/build\.json\?t=\d+$/);
  });

  it('a page with no stamp never checks', async () => {
    const c = clock();
    const fetch = fakeFetch({ body: { build: 'bbb' } });
    const check = createUpdateCheck({ own: '', url: () => 'x', fetch, ...c });
    assert.equal(check.start(), false);
    await check.check();
    assert.equal(check.shown(), false);
    await c.run(CHECK_EVERY_MS * 3);
    assert.equal(fetch.calls.length, 0);
  });

  it('the same build: nothing; a different build: announced once per build, and checking goes on (R80)', async () => {
    const c = clock();
    let build = 'aaa';
    const fetch = fakeFetch(() => ({ body: { build, version: 'v0.7.1' } }));
    const seen = [];
    const check = createUpdateCheck({ own: 'aaa', url: (at) => `b?t=${at}`, fetch, ...c, random: () => 0.5, onUpdate: (u) => seen.push(u) });
    check.start();
    await c.run(CHECK_EVERY_MS);
    assert.equal(fetch.calls.length, 1);
    assert.deepEqual(seen, []);
    build = 'bbb';
    await c.run(CHECK_EVERY_MS);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].build, 'bbb');
    assert.equal(seen[0].version, 'v0.7.1');
    assert.equal(seen[0].mustReload, false, 'an unmarked release: the soft pill only');
    assert.equal(check.latest.build, 'bbb');
    assert.equal(check.mustReload, false);
    assert.equal(check.scheduled, true, 'still checking: a later release may be marked (#1149)');
    await c.run(CHECK_EVERY_MS * 3);
    assert.equal(fetch.calls.length, 5);
    assert.equal(seen.length, 1, 'the same newer build is announced once');
    build = 'ccc';
    await c.run(CHECK_EVERY_MS);
    assert.equal(seen.length, 2, 'a second release while the pill waited: announced too');
    assert.equal(check.latest.build, 'ccc');
  });

  it('failures are silent and back off, up to the cap; a success resets', async () => {
    const c = clock();
    let fail = true;
    const fetch = fakeFetch(() => (fail ? new Error('offline') : { body: { build: 'aaa' } }));
    const seen = [];
    const check = createUpdateCheck({ own: 'aaa', url: () => 'b', fetch, ...c, random: () => 0.5, onUpdate: (u) => seen.push(u) });
    check.start();
    await c.run(CHECK_EVERY_MS);
    assert.equal(check.failures, 1);
    assert.deepEqual(c.pending(), [CHECK_EVERY_MS * 2]);
    await c.run(CHECK_EVERY_MS * 2);
    assert.equal(check.failures, 2);
    assert.deepEqual(c.pending(), [CHECK_EVERY_MS * 4]);
    fail = true;
    for (let i = 0; i < 6; i++) await c.run(BACKOFF_MAX_MS);
    assert.ok(c.pending()[0] <= BACKOFF_MAX_MS);
    fail = false;
    await c.run(c.pending()[0]);
    assert.equal(check.failures, 0);
    assert.deepEqual(c.pending(), [CHECK_EVERY_MS]);
    assert.deepEqual(seen, []);
    // A 404 and a body with no build are failures too, never an update.
    const bad = createUpdateCheck({ own: 'aaa', url: () => 'b', fetch: fakeFetch({ status: 404, body: null }), ...clock(), onUpdate: (u) => seen.push(u) });
    await bad.check();
    const empty = createUpdateCheck({ own: 'aaa', url: () => 'b', fetch: fakeFetch({ body: { version: 'v1' } }), ...clock(), onUpdate: (u) => seen.push(u) });
    await empty.check();
    assert.equal(bad.failures + empty.failures, 2);
    assert.deepEqual(seen, []);
  });

  it('the interval is about five minutes, jittered either way, so a deploy does not bring everyone at once', () => {
    assert.equal(CHECK_EVERY_MS, 300_000);
    assert.equal(nextDelay({ random: () => 0 }), CHECK_EVERY_MS * (1 - JITTER));
    assert.equal(nextDelay({ random: () => 1 }), CHECK_EVERY_MS * (1 + JITTER));
    assert.equal(nextDelay({ random: () => 0.5 }), CHECK_EVERY_MS);
    assert.equal(nextDelay({ random: () => 0.5, failures: 1 }), CHECK_EVERY_MS * 2);
    assert.equal(nextDelay({ random: () => 1, failures: 20 }), BACKOFF_MAX_MS);
    const c = clock();
    const check = createUpdateCheck({ own: 'aaa', url: () => 'b', fetch: fakeFetch({ body: { build: 'aaa' } }), ...c, random: () => 0.1 });
    check.start();
    assert.deepEqual(c.pending(), [Math.round(CHECK_EVERY_MS * (1 - JITTER + 2 * JITTER * 0.1))], 'the first check waits a jittered interval');
  });

  it('shown again: checks, but not twice within a minute', async () => {
    const c = clock();
    const fetch = fakeFetch({ body: { build: 'aaa' } });
    const check = createUpdateCheck({ own: 'aaa', url: () => 'b', fetch, ...c, random: () => 0.5 });
    check.start();
    assert.equal(check.shown(), false, 'the page just loaded');
    await c.run(MIN_GAP_MS);
    assert.equal(check.shown(), true);
    await c.run(0);
    assert.equal(fetch.calls.length, 1);
    assert.equal(check.shown(), false);
    await c.run(MIN_GAP_MS - 1);
    assert.equal(check.shown(), false);
    await c.run(1);
    assert.equal(check.shown(), true);
    await c.run(0);
    assert.equal(fetch.calls.length, 2);
  });

  it('a reconnect checks after a random wait, once, so a server restart is spread out', async () => {
    const c = clock();
    const fetch = fakeFetch({ body: { build: 'ccc' } });
    const seen = [];
    const check = createUpdateCheck({ own: 'aaa', url: () => 'b', fetch, ...c, random: () => 0.25, onUpdate: (u) => seen.push(u) });
    check.start();
    await c.run(MIN_GAP_MS);
    assert.equal(check.reconnected(), true);
    assert.equal(check.reconnected(), false, 'one wait at a time');
    assert.ok(c.pending().includes(RECONNECT_SPREAD_MS * 0.25));
    await c.run(RECONNECT_SPREAD_MS * 0.25 - 1);
    assert.equal(fetch.calls.length, 0);
    await c.run(1);
    assert.equal(fetch.calls.length, 1);
    assert.equal(seen[0].reason, 'reconnect');
  });
});

describe('the pill', () => {
  const engine = (o = {}) => ({ inScene: () => false, questDialogueOpen: () => false, ...o });
  // A window: a box at 100,100 (300 x 200) in a 1280 x 800 window unless `rect` says otherwise; `style`
  // its computed style, `parent` the element it sits in.
  const node = ({ id = '', className = '', hidden = false, rect = { left: 100, top: 100, width: 300, height: 200 }, style = {}, parent = null } = {}) => {
    const r = rect && { ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height };
    return {
      id, className, hidden, nodeType: 1, parentElement: parent, style: { display: 'block', visibility: 'visible', opacity: '1', ...style },
      getClientRects: () => (r ? [r] : []),
      closest(sel) {
        for (let n = this; n; n = n.parentElement) if (sel === `#${n.id}`) return n;
        return null;
      },
    };
  };
  const win = { innerWidth: 1280, innerHeight: 800, getComputedStyle: (n) => n.style };
  const doc = ({ trade = null, panels = [], modals = [] } = {}) => ({
    getElementById: (id) => (id === 'trade-window' ? trade : null),
    querySelectorAll: (sel) => (sel.includes('glitch-modal') ? panels : modals),
  });
  const why = (e, d) => blockingUi(e, d, win);

  it('waits for a race, a trade, a modal or a dialogue to clear', () => {
    assert.equal(why(engine(), doc()), '');
    assert.equal(why(engine({ inScene: () => true }), doc()), 'scene');
    assert.equal(why(engine({ questDialogueOpen: () => true }), doc()), 'dialogue');
    assert.equal(why(engine(), doc({ trade: node({ id: 'trade-window' }) })), 'trade');
    assert.equal(why(engine(), doc({ trade: node({ id: 'trade-window', hidden: true }) })), '');
    assert.equal(why(engine(), doc({ panels: [node({ id: 'make-panel' })] })), 'panel');
    assert.equal(why(engine(), doc({ modals: [node({ id: 'note' })] })), 'modal');
    assert.equal(why(engine(), doc({ modals: [node({ rect: null })] })), '', 'a modal not on screen');
    assert.equal(blockingUi(null, null), '');
    assert.deepEqual(blockingDetail(engine(), doc({ panels: [node({ className: 'glitch-modal craftybot-panel' })] }), win), { reason: 'panel', what: '.glitch-modal' });
    assert.deepEqual(blockingDetail(engine(), doc({ modals: [node({ id: 'snaps' })] }), win), { reason: 'modal', what: '#snaps' });
  });

  it('2026-11-19: only a window a player can see holds the pill back', () => {
    const shown = (o) => shownToPlayer(node(o), win);
    assert.equal(shown({}), true);
    assert.equal(shown({ hidden: true }), false);
    assert.equal(shown({ rect: null }), false, 'no box (display: none here or above)');
    assert.equal(shown({ rect: { left: -900, top: 100, width: 300, height: 200 } }), false, 'moved off the left');
    assert.equal(shown({ rect: { left: 1300, top: 100, width: 300, height: 200 } }), false, 'moved off the right (a transform)');
    assert.equal(shown({ rect: { left: 100, top: 900, width: 300, height: 200 } }), false, 'below the window');
    assert.equal(shown({ rect: { left: 100, top: 100, width: 0, height: 0 } }), false, 'scaled to nothing');
    assert.equal(shown({ rect: { left: -200, top: 100, width: 300, height: 200 } }), true, 'partly on screen');
    assert.equal(shown({ style: { visibility: 'hidden' } }), false);
    assert.equal(shown({ style: { opacity: '0' } }), false, 'faded out');
    assert.equal(shown({ style: { opacity: String(SHOWN_OPACITY / 2) } }), false);
    assert.equal(shown({ style: { opacity: '0.5' } }), true);
    assert.equal(shown({ parent: node({ style: { opacity: '0' } }) }), false, 'its parent faded out');
    assert.equal(shown({ parent: node({ parent: node({ style: { display: 'none' } }) }) }), false);
    assert.equal(shownToPlayer(null, win), false);
    // The old test held a .glitch-modal without [hidden] whatever it looked like, and any modal with a box.
    assert.equal(why(engine(), doc({ panels: [node({ style: { opacity: '0' } })] })), '');
    assert.equal(why(engine(), doc({ modals: [node({ style: { visibility: 'hidden' } })] })), '');
    assert.equal(why(engine(), doc({ trade: node({ id: 'trade-window', rect: { left: 2000, top: 0, width: 300, height: 200 } }) })), '');
  });

  it('the Reports window never holds it back: its pictures leave it out and showed the bar with no pill', () => {
    assert.deepEqual([...UPDATE_IGNORES], ['bug-report-panel', 'report-shutter']);
    const reports = node({ id: 'bug-report-panel' });
    assert.equal(why(engine(), doc({ modals: [reports] })), '');
    assert.equal(why(engine(), doc({ modals: [node({ id: 'confirm', parent: reports })] })), '', 'a dialog inside it');
    assert.equal(why(engine(), doc({ modals: [reports, node({ id: 'note' })] })), 'modal', 'another window still counts');
  });

  it('the fallback: hidden five minutes in a row while an update waits, the news once more, once', () => {
    let t = 0;
    const nudge = createHiddenNudge({ now: () => t });
    assert.equal(HIDDEN_NUDGE_MS, 5 * 60_000);
    assert.equal(nudge.update(false), false);
    t = HIDDEN_NUDGE_MS - 1;
    assert.equal(nudge.update(false), false);
    t += 1000;
    assert.equal(nudge.update(true), false, 'it showed: the count starts again');
    assert.equal(nudge.hiddenFor, 0);
    assert.equal(nudge.update(false), false);
    t += HIDDEN_NUDGE_MS;
    assert.equal(nudge.hiddenFor, HIDDEN_NUDGE_MS);
    assert.equal(nudge.update(false), true, 'due');
    assert.equal(nudge.said, true);
    t += HIDDEN_NUDGE_MS * 20;
    assert.equal(nudge.update(false), false, 'once');
    assert.equal(nudge.update(true), false);
    t += HIDDEN_NUDGE_MS * 2;
    assert.equal(nudge.update(false), false);
    assert.ok(!UPDATE_TEXT.waiting.includes('—') && UPDATE_TEXT.waiting.startsWith('A new version is ready.'));
  });

  it('the report\'s update line: this build, the newer one, and what held the pill back', () => {
    assert.equal(updateLine({}), '', 'no stamp');
    assert.equal(updateLine({ own: 'd35e7518' }), 'upd d35e7518 current');
    assert.equal(updateLine({ own: 'd35e7518', latest: 'f0e1d2c3', shown: true }), 'upd d35e7518>f0e1d2c3 shown');
    assert.equal(updateLine({ own: 'd35e7518', latest: 'f0e1d2c3', hiddenMs: 63 * 60_000 + 5, reason: 'modal', what: '#craftybot-label' }), 'upd d35e7518>f0e1d2c3 hidden 63m modal #craftybot-label');
    assert.equal(updateLine({ own: 'd35e7518', latest: 'f0e1d2c3', hiddenMs: 0 }), 'upd d35e7518>f0e1d2c3 hidden 0m');
  });

  it('saves, then reloads: solo at once, online once the cloud save is written', async () => {
    const order = [];
    const eng = { save: () => order.push('save') };
    assert.equal(await saveThenReload({ engine: eng, reload: () => order.push('reload') }), true);
    assert.deepEqual(order, ['save', 'reload']);

    order.length = 0;
    let resolveFlush;
    const store = { flush: () => { order.push('flush'); return new Promise((r) => { resolveFlush = r; }); } };
    const going = saveThenReload({ engine: eng, store, reload: () => order.push('reload') });
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(order, ['save', 'flush'], 'no reload before the write answers');
    resolveFlush('saved');
    assert.equal(await going, true);
    assert.deepEqual(order, ['save', 'flush', 'reload']);

    for (const state of ['pending']) {
      order.length = 0;
      assert.equal(await saveThenReload({ engine: eng, store: { flush: async () => state }, reload: () => order.push('reload') }), true, state);
    }
    for (const state of ['offline', 'error', 'signed-out', 'conflict']) {
      const said = [];
      order.length = 0;
      assert.equal(await saveThenReload({ engine: eng, store: { flush: async () => state }, reload: () => order.push('reload'), say: (t) => said.push(t) }), false, state);
      assert.deepEqual(order, ['save'], `${state}: never reloads`);
      assert.deepEqual(said, [UPDATE_TEXT.notSaved]);
    }
    const said = [];
    assert.equal(await saveThenReload({ engine: { save: () => { throw new Error('quota'); } }, reload: () => order.push('x'), say: (t) => said.push(t) }), false);
    assert.ok(!order.includes('x'));
    assert.deepEqual(said, [UPDATE_TEXT.notSaved]);
  });

  it('plain words, no em dashes, never the old game\'s name', () => {
    for (const t of Object.values(UPDATE_TEXT)) {
      assert.ok(!t.includes('—'), t);
      assert.ok(!/glitch/i.test(t), t);
    }
    assert.equal(UPDATE_TEXT.pill, 'Update ready');
  });

  it('the feature: registered (before street objects, realtime and the account backup, which keep their places at the end), a keyboard-reachable button in the top bar in both skins, the three triggers', () => {
    const index = read('public/js/features/index.js');
    assert.match(index, /import \{ updateReadyFeature \} from '\.\/update-ready-feature\.js\?v=[0-9a-f]{8}'; FEATURES\.push\(updateReadyFeature\);/);
    const src = read('public/js/features/update-ready-feature.js');
    assert.match(src, /document\.createElement\('button'\)/, 'a real button, in the tab order');
    assert.match(src, /btn\.type = 'button'/);
    assert.match(src, /btn\.hidden = true/, 'hidden until a new build');
    assert.match(src, /querySelector\('\.top-bar \.top-actions'\)/, 'in the top bar');
    assert.match(src, /\[data-ui="modern"\] \.top-bar \.update-ready-btn/, 'Modern');
    assert.match(read('public/css/classic.css'), /:root\[data-ui="classic"\] \.top-bar \.hud-actions > \.update-ready-btn \{/, 'Classic (its palette lives in classic.css)');
    assert.match(src, /addEventListener\('visibilitychange'[\s\S]{0,120}check\.shown\(\)/, 'shown again');
    assert.match(src, /query\?\.\('realtimeClient'\)[\s\S]{0,300}client\.on\('hello'[\s\S]{0,80}if \(seenOnline\) check\.reconnected\(\)/, 'a reconnect, not the first connect');
    assert.match(src, /check\.start\(\)/, 'the interval');
    assert.match(src, /saveThenReload\(\{[\s\S]{0,200}reload: \(\) => location\.reload\(\)/, 'save, then reload');
    assert.match(src, /saveStore\?\.kind === 'multiplayer' \? saveStore : null/, 'online flushes the cloud save');
    assert.match(src, /announced !== build[\s\S]{0,260}pushActivity\?\.\(UPDATE_TEXT\.activity\)/, 'one Activity line per build');
    assert.match(src, /blockingDetail\(engine\)/, 'waits for blocking UI');
    assert.match(src, /if \(ready && nudge\.update\(show\)\) \{\s*engine\.toast\?\.\(UPDATE_TEXT\.waiting, 6000\);\s*engine\.pushActivity\?\.\(UPDATE_TEXT\.waiting\);/, 'the fallback line, a toast and Activity');
    assert.match(src, /updateState\(\) \{\s*return session \? session\.line\(\) : null;/, 'the report asks for the update line');
    assert.equal(src.split('location.reload(').length - 1, 1, 'reloads only from the click');
  });
});

// G926 (#455): upright on a phone the pill pushed the Menu off the bar, so there it waits in the Menu (the
// phone's Now group, first) with a dot on the Menu button; sideways and on a computer the bar keeps it.
describe('the offer on an upright phone (G926, #455)', () => {
  it('a Menu row that mirrors the pill, first in the phone\'s Now group, and the pill off the upright bar', async () => {
    const src = read('public/js/features/update-ready-feature.js');
    assert.match(src, /row\.id = 'menu-update-btn'/);
    assert.match(src, /getElementById\('more-list'\)\?\.append\(row\)/, 'in the Menu');
    assert.match(src, /if \(btn\.hidden === show\) btn\.hidden = !show;\n\s+if \(row\.hidden === show\) row\.hidden = !show;/, 'shown and hidden with the pill (blocking UI too)');
    assert.match(src, /row\.addEventListener\('click', update\)/, 'the same save and reload');
    const portrait = src.slice(src.indexOf('@media (orientation: portrait) {'), src.indexOf('`;', src.indexOf('@media (orientation: portrait) {')));
    assert.match(portrait, /:root\.touch-phone\[data-ui="modern"\] \.top-bar \.update-ready-btn \{ display: none; \}/);
    assert.match(portrait, /\.more-list #menu-update-btn:not\(\[hidden\]\) \{ display: flex;/);
    assert.match(portrait, /\.more-menu:has\(#menu-update-btn:not\(\[hidden\]\)\) #more-btn::before \{ content: '';/, 'a dot on the Menu');
    assert.match(src, /^#menu-update-btn \{ display: none; \}$/m, 'off a phone held upright the row never shows');
    const { menuRowFor } = await import('../public/js/ui/topbar.js?v=df4d60f3');
    assert.deepEqual(menuRowFor('menu-update-btn', { phone: true }), { group: 'now', rank: -1 });
  });
});

// #307/#308 (G703): a tab left open across releases got "You need to be closer" beside shared rocks the
// server had moved; the server's line says a reload fixes it, and a page that already knows a newer
// build says its Update ready notice again. Never a reload by itself.
describe('the reach reminder', () => {
  it('says the notice again on a reach refusal once a newer build is known, at most once a minute', async () => {
    const c = clock();
    let build = 'aaa';
    const fetch = fakeFetch(() => ({ body: { build, version: 'v0.37.1' } }));
    const check = createUpdateCheck({ own: 'aaa', url: (at) => `b?t=${at}`, fetch, ...c, random: () => 0.5 });
    const said = [];
    const reminder = createReachReminder({ check, now: c.now, say: (t) => said.push(t) });
    check.start();
    await c.run(CHECK_EVERY_MS);
    assert.equal(reminder.reached(), false, 'the same build: nothing to say');
    assert.deepEqual(said, []);

    build = 'bbb';
    await c.run(CHECK_EVERY_MS);
    assert.equal(check.latest.build, 'bbb');
    assert.equal(reminder.reached(), true);
    assert.deepEqual(said, [UPDATE_TEXT.reach]);
    assert.equal(reminder.reached(), false, 'a second swing at once says nothing more');
    await c.run(REMIND_GAP_MS);
    assert.equal(reminder.reached(), true, 'a minute on, again');
    assert.equal(reminder.count, 2);
    assert.equal(said.length, 2);
  });

  it('with no newer build known yet, a reach refusal checks now (after the shown-again gap)', async () => {
    const c = clock();
    const fetch = fakeFetch({ body: { build: 'bbb' } });
    const seen = [];
    const check = createUpdateCheck({ own: 'aaa', url: (at) => `b?t=${at}`, fetch, ...c, random: () => 0.5, onUpdate: (u) => seen.push(u) });
    const reminder = createReachReminder({ check, now: c.now });
    check.start();
    assert.equal(reminder.reached(), false);
    assert.equal(fetch.calls.length, 0, 'the page just loaded: within the gap, no check');
    await c.run(MIN_GAP_MS);
    assert.equal(reminder.reached(), false, 'the check runs; the pill announces the build as ever');
    await c.run(0);
    assert.equal(fetch.calls.length, 1);
    assert.equal(seen.length, 1);
    assert.equal(fetch.calls[0].url.startsWith('b?t='), true);
  });

  it('plain words that point at the pill', () => {
    assert.match(UPDATE_TEXT.reach, /older version/);
    assert.match(UPDATE_TEXT.reach, /Update ready/);
    assert.ok(!UPDATE_TEXT.reach.includes('\u2014'));
  });

  it('the wiring: street objects ask on a far refusal of a rock, tree, node or dust; the feature says the notice, never reloads', () => {
    const objects = read('public/js/features/street-objects-feature.js');
    assert.match(objects, /if \(!ok && reachRefusal\(msg\)\) engine\.query\?\.\('updateReminder', 'far', engine\)/);
    // Fireflies (f49e65a845c): a firefly caught too far has flown off, no sign of an old page, so a catch is left out.
    assert.match(objects, /function reachRefusal\(msg\) \{\s*if \(msg\?\.code !== 'far'(?: \|\| msg\.verb === 'catch')?\) return false;\s*return msg\.verb === 'dust' \|\| \['rock', 'tree', 'node'\]\.includes\(idKind\(msg\.id\)\);/);
    const src = read('public/js/features/update-ready-feature.js');
    assert.match(src, /updateReminder\(reason, engine\) \{\s*return session\?\.remind\(\) \? true : null;/);
    assert.match(src, /createReachReminder\(\{\s*check,\s*say: \(text\) => \{\s*engine\.toast\?\.\(text, 6000\);\s*engine\.pushActivity\?\.\(text\);/);
    assert.equal(src.split('location.reload(').length - 1, 1, 'reloads only from the click');
  });
});

// R80 (Austin 2026-12-10): a release marked as changing data old pages read (build.json reloadBefore, a
// build time) saves and reloads older pages at their next street change, as Glitch's
// /force_reload_at_next_move did (GSJS main.js 2128-2138, glitch-client NCMsgHandler.as 818-833).
// Ordinary releases stay a soft Update ready.
describe('marked releases: the deploy (R80)', () => {
  const AT = 1763100000;

  it('unmarked by default; a mark writes reloadBefore, held to the build\'s own time', () => {
    const dir = builtCopy();
    try {
      const plain = stampBuild(dir, { version: 'v9.9.9', at: AT });
      assert.equal('reloadBefore' in plain, false);
      assert.equal('reloadBefore' in JSON.parse(readFileSync(join(dir, BUILD_FILE), 'utf8')), false, 'unmarked: no field');
      const marked = stampBuild(dir, { version: 'v9.9.9', at: AT, reloadBefore: AT });
      assert.deepEqual(JSON.parse(readFileSync(join(dir, BUILD_FILE), 'utf8')), { build: plain.build, version: 'v9.9.9', at: AT, reloadBefore: AT });
      assert.equal(marked.build, plain.build, 'the mark is not part of the id');
      const carried = stampBuild(dir, { version: 'v9.9.10', at: AT + 500, reloadBefore: AT });
      assert.equal(carried.reloadBefore, AT, 'a later release carries the earlier mark as it is');
      const rolledBack = stampBuild(dir, { version: 'v9.9.8', at: AT - 500, reloadBefore: AT });
      assert.equal(rolledBack.reloadBefore, AT - 500, 'a mark later than the build (a rollback) is held to the build');
      assert.equal('reloadBefore' in stampBuild(dir, { at: AT, reloadBefore: -3 }), false);
      assert.equal('reloadBefore' in stampBuild(dir, { at: AT, reloadBefore: 1.5 }), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('--reload-old is this build\'s time; --reload-before is seconds or a tag\'s commit time; nothing unknown ships', () => {
    assert.equal(resolveReloadBefore({}), 0);
    assert.equal(resolveReloadBefore({ at: AT }), 0, 'no flag: unmarked');
    assert.equal(resolveReloadBefore({ old: true, at: AT }), AT);
    assert.throws(() => resolveReloadBefore({ old: true, at: 0 }), /no build time/);
    assert.equal(resolveReloadBefore({ before: '1763000000', at: AT }), 1763000000);
    assert.equal(resolveReloadBefore({ before: '1763000000', old: true, at: AT }), 1763000000, 'an explicit floor wins');
    const head = Number(execFileSync('git', ['log', '-1', '--format=%ct'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }).trim());
    assert.equal(resolveReloadBefore({ before: 'HEAD' }), head, 'a ref is read through git');
    assert.throws(() => resolveReloadBefore({ before: 'v0.0.0-no-such-release' }), /no such tag/);
  });

  it('the command line: the flags and the environment', () => {
    const tool = new URL('../tools/deploy/build-id.mjs', import.meta.url).pathname;
    const dir = builtCopy();
    const run = (args, env = {}) => {
      const r = spawnSync(process.execPath, [tool, dir, `--at=${AT}`, '--version=v9.9.9', ...args], { encoding: 'utf8', env: { ...process.env, GRODDLE_RELOAD_OLD: '', GRODDLE_RELOAD_BEFORE: '', ...env } });
      assert.equal(r.status, 0, r.stderr);
      return JSON.parse(readFileSync(join(dir, BUILD_FILE), 'utf8'));
    };
    try {
      assert.equal(run([]).reloadBefore, undefined, 'unmarked by default');
      assert.equal(run(['--reload-old']).reloadBefore, AT);
      assert.equal(run(['--reload-before=1763000000']).reloadBefore, 1763000000);
      assert.equal(run([], { GRODDLE_RELOAD_OLD: '1' }).reloadBefore, AT, 'the local sync passes no flags');
      assert.equal(run([], { GRODDLE_RELOAD_BEFORE: '1763000001' }).reloadBefore, 1763000001);
      const bad = spawnSync(process.execPath, [tool, dir, `--at=${AT}`, '--reload-before=v0.0.0-no-such-release'], { encoding: 'utf8' });
      assert.equal(bad.status, 1, 'an unknown mark stops the deploy');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('kinsta.sh marks through the release json\'s reloadOld, only when it is there, and documents it', () => {
    const deploy = read('tools/deploy/kinsta.sh');
    assert.match(deploy, /RELOAD_OLD=\$\(node -e '[^']*r\.reloadOld[^']*' "\$RELEASE"\)/, 'an optional field of the release json');
    assert.match(deploy, /\[ -n "\$RELOAD_OLD" \] && \{ resolve "\$here" "\$RELOAD_OLD"/, 'a tag git knows, checked before the build');
    assert.match(deploy, /build-id\.mjs" "\$GAME" --version="\$GAME_REF" \$\{RELOAD_OLD:\+--reload-before="\$RELOAD_OLD"\}/, 'passed on only when set');
    assert.match(deploy, /^# {3}Marking a release \(Austin 2026-12-10, R80\): "reloadOld": "<game tag>"/m);
    const tool = read('tools/deploy/build-id.mjs');
    assert.match(tool, /Marked releases \(Austin 2026-12-10, R80\)\. By default a build is unmarked/);
    assert.match(tool, /--reload-old marks this build/);
    const live = JSON.parse(read('tools/deploy/live.json'));
    if ('reloadOld' in live) assert.match(live.reloadOld, /^v\d+\.\d+\.\d+$/, 'a game tag');
  });
});

describe('marked releases: the page (R80)', () => {
  it('the rule: a page built before reloadBefore reloads; at or after it, or with no mark, the soft pill', () => {
    assert.equal(reloadRequired({ ownAt: 100, reloadBefore: 0 }), false, 'unmarked');
    assert.equal(reloadRequired({ ownAt: 100 }), false);
    assert.equal(reloadRequired({ ownAt: 100, reloadBefore: 200, latestAt: 200 }), true, 'older than the marked release');
    assert.equal(reloadRequired({ ownAt: 200, reloadBefore: 200, latestAt: 200 }), false, 'the marked release itself (a resync of its commit)');
    assert.equal(reloadRequired({ ownAt: 300, reloadBefore: 200, latestAt: 400 }), false, 'built after the mark, a later release carrying it');
    assert.equal(reloadRequired({ ownAt: 150, reloadBefore: 200, latestAt: 400 }), true, 'asleep through the marked release, woken by a later one');
    assert.equal(reloadRequired({ ownAt: 0, reloadBefore: 200 }), true, 'no build time: older than the stamp\'s time');
    assert.equal(reloadRequired({ ownAt: 250, reloadBefore: 300, latestAt: 200 }), false, 'a mark later than the file\'s build (rollback) is held to that build');
    assert.equal(reloadRequired({ ownAt: 150, reloadBefore: 300, latestAt: 200 }), true);
    assert.equal(reloadRequired({ ownAt: 100, reloadBefore: 'x' }), false);
  });

  it('the page knows its own build time from the stamp', () => {
    const doc = (at) => ({ querySelector: (sel) => (sel === 'meta[name="groddle-build"]' ? { getAttribute: (k) => (k === 'data-at' ? at : 'abc') } : null) });
    assert.equal(ownBuildAt(doc('1763100000')), 1763100000);
    assert.equal(ownBuildAt(doc(null)), 0);
    assert.equal(ownBuildAt(doc('soon')), 0);
    assert.equal(ownBuildAt({ querySelector: () => null }), 0);
    const html = stamp(read('public/play/index.html'), 'abcdef123456', 1763100000);
    const at = /<meta name="groddle-build" content="[^"]*" data-at="(\d+)"/.exec(html)?.[1];
    assert.equal(ownBuildAt(doc(at)), 1763100000, 'the deploy\'s stamp, read back');
  });

  it('a marked build: announced as requiring a reload, and checking stops', async () => {
    const c = clock();
    const fetch = fakeFetch({ body: { build: 'bbb', version: 'v0.103.0', at: 200, reloadBefore: 200 } });
    const seen = [];
    const check = createUpdateCheck({ own: 'aaa', ownAt: 100, url: () => 'b', fetch, ...c, random: () => 0.5, onUpdate: (u) => seen.push(u) });
    check.start();
    await c.run(CHECK_EVERY_MS);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].mustReload, true);
    assert.equal(seen[0].reloadBefore, 200);
    assert.equal(check.mustReload, true);
    assert.equal(check.scheduled, false, 'nothing more to learn');
    await c.run(CHECK_EVERY_MS * 5);
    await check.check();
    check.shown();
    check.reconnected();
    await c.run(RECONNECT_SPREAD_MS * 2);
    assert.equal(fetch.calls.length, 1, 'nothing fetched after');
    assert.equal(seen.length, 1);
  });

  it('a page built at or after the mark gets the soft pill; one found soft first still learns of a marked release', async () => {
    const c = clock();
    let body = { build: 'bbb', version: 'v0.103.0', at: 200, reloadBefore: 200 };
    const fetch = fakeFetch(() => ({ body }));
    const seen = [];
    const fresh = createUpdateCheck({ own: 'aaa', ownAt: 200, url: () => 'b', fetch, ...c, random: () => 0.5, onUpdate: (u) => seen.push(u) });
    fresh.start();
    await c.run(CHECK_EVERY_MS);
    assert.equal(seen[0].mustReload, false, 'its own release, resynced: soft');
    fresh.stop();

    const c2 = clock();
    body = { build: 'bbb', version: 'v0.102.0', at: 150 };
    const seen2 = [];
    const check = createUpdateCheck({ own: 'aaa', ownAt: 100, url: () => 'b', fetch: fakeFetch(() => ({ body })), ...c2, random: () => 0.5, onUpdate: (u) => seen2.push(u) });
    check.start();
    await c2.run(CHECK_EVERY_MS);
    assert.deepEqual(seen2.map((u) => [u.build, u.mustReload]), [['bbb', false]], 'an ordinary release: soft');
    body = { build: 'ccc', version: 'v0.103.0', at: 200, reloadBefore: 200 };
    await c2.run(CHECK_EVERY_MS);
    assert.deepEqual(seen2.map((u) => [u.build, u.mustReload]), [['bbb', false], ['ccc', true]], 'the marked one while the pill waited');
    assert.equal(check.scheduled, false);
    body = { build: 'ddd', version: 'v0.104.0', at: 300, reloadBefore: 200 };
    await c2.run(CHECK_EVERY_MS * 3);
    assert.equal(seen2.length, 2, 'stopped');
  });

  it('a later unmarked release that carries the mark still reloads a page asleep through the marked one', async () => {
    const c = clock();
    const seen = [];
    const check = createUpdateCheck({ own: 'aaa', ownAt: 100, url: () => 'b', fetch: fakeFetch({ body: { build: 'eee', at: 400, reloadBefore: 200 } }), ...c, random: () => 0.5, onUpdate: (u) => seen.push(u) });
    await check.check();
    assert.equal(seen[0].mustReload, true);
    // A page with no build time (unstamped data-at) is counted older.
    const seen2 = [];
    await createUpdateCheck({ own: 'aaa', url: () => 'b', fetch: fakeFetch({ body: { build: 'eee', at: 400, reloadBefore: 200 } }), ...clock(), onUpdate: (u) => seen2.push(u) }).check();
    assert.equal(seen2[0].mustReload, true);
  });

  it('the line says why, plainly, and the reload waits for the next street change', () => {
    assert.equal(UPDATE_TEXT.mustReload, "This update changes the game's data, so your game will save and reload when you next change streets.");
    for (const t of [UPDATE_TEXT.mustReload, UPDATE_TEXT.reloading]) {
      assert.ok(!t.includes('—') && !/glitch/i.test(t) && !/\b(I|we)\b/.test(t), t);
      assert.ok(t.length < 120, t);
    }
  });
});

describe('marked releases: the street change (R80)', () => {
  const ticker = () => {
    let t = 0;
    const r = createStreetChangeReload({ now: () => t });
    return { r, step: (ms, o) => { t += ms; return r.observe(o); } };
  };

  it('fires once the player has changed streets and the new one has shown a moment, not before', () => {
    const { r, step } = ticker();
    assert.equal(step(0, { tsid: 'LA5101HF7F429V5' }), false, 'not armed: never');
    assert.equal(r.arm('LA5101HF7F429V5'), true);
    assert.equal(r.arm('LA5101HF7F429V5'), false, 'armed once');
    for (let i = 0; i < 50; i++) assert.equal(step(100, { tsid: 'LA5101HF7F429V5' }), false, 'standing on the same street');
    assert.equal(step(100, { tsid: 'LIF12PMQ5121D68', ready: false }), false, 'the new street is still arriving');
    assert.equal(step(5000, { tsid: 'LIF12PMQ5121D68', ready: false }), false, 'a slow load is no settle');
    assert.equal(step(0, { tsid: 'LIF12PMQ5121D68' }), false, 'its card just went');
    assert.equal(step(STREET_SETTLE_MS - 1, { tsid: 'LIF12PMQ5121D68' }), false);
    assert.equal(step(1, { tsid: 'LIF12PMQ5121D68' }), true, 'due');
    assert.equal(r.fired, 1);
    assert.equal(step(5000, { tsid: 'LIF12PMQ5121D68' }), false, 'once per street change');
  });

  it('a save that failed reloads nothing; the next street change tries again', () => {
    const { r, step } = ticker();
    r.arm('A');
    step(0, { tsid: 'B' });
    assert.equal(step(STREET_SETTLE_MS, { tsid: 'B' }), true);
    // (the save failed: the page is still here) and the player walks on
    assert.equal(r.armed, true);
    assert.equal(r.from, 'B');
    step(0, { tsid: 'C' });
    assert.equal(step(STREET_SETTLE_MS, { tsid: 'C' }), true);
    assert.equal(r.fired, 2);
  });

  it('doors, teleports and homes are street changes; a room rebuilt in place is not', () => {
    const { r, step } = ticker();
    r.arm('LHV_HOME_STREET');
    assert.equal(step(STREET_SETTLE_MS * 3, { tsid: 'LHV_HOME_STREET' }), false, 'decorating in place keeps the id');
    step(0, { tsid: 'LHV_HOME_INTERIOR' });
    assert.equal(step(STREET_SETTLE_MS, { tsid: 'LHV_HOME_INTERIOR' }), true, 'in through the front door');
  });

  it('a street change with something open that a reload would lose is let go; the next one fires', () => {
    const { r, step } = ticker();
    r.arm('A');
    step(0, { tsid: 'B', held: 'dialogue' });
    assert.equal(step(STREET_SETTLE_MS, { tsid: 'B', held: 'dialogue' }), false);
    assert.equal(r.passed, 1);
    assert.equal(step(STREET_SETTLE_MS * 4, { tsid: 'B' }), false, 'closing it on the same street is no street change');
    step(0, { tsid: 'C' });
    assert.equal(step(STREET_SETTLE_MS, { tsid: 'C' }), true);
  });

  it('armed before the street is known (boot), the first street is the start, not a change', () => {
    const { r, step } = ticker();
    r.arm('');
    assert.equal(step(STREET_SETTLE_MS * 2, { tsid: '' }), false);
    assert.equal(step(STREET_SETTLE_MS * 2, { tsid: 'A' }), false);
    assert.equal(r.from, 'A');
    step(0, { tsid: 'B' });
    assert.equal(step(STREET_SETTLE_MS, { tsid: 'B' }), true);
  });

  it('typed text holds it: a focused field with words in it', () => {
    const doc = (el) => ({ activeElement: el, body: { tagName: 'BODY' } });
    assert.equal(typingHeld(doc(null)), '');
    assert.equal(typingHeld(doc({ tagName: 'INPUT', type: 'text', value: 'hello' })), 'typing');
    assert.equal(typingHeld(doc({ tagName: 'INPUT', type: 'text', value: '  ' })), '');
    assert.equal(typingHeld(doc({ tagName: 'INPUT', type: 'checkbox', value: 'on' })), '');
    assert.equal(typingHeld(doc({ tagName: 'TEXTAREA', value: 'a letter' })), 'typing');
    assert.equal(typingHeld(doc({ tagName: 'DIV', isContentEditable: true, textContent: 'note' })), 'typing');
    assert.equal(typingHeld(doc({ tagName: 'BUTTON' })), '');
    assert.equal(typingHeld(null), '');
  });

  it('the feature: armed by a marked build, watched every frame, the click\'s own save and reload', () => {
    const src = read('public/js/features/update-ready-feature.js');
    assert.match(src, /Austin 2026-12-10, R80/, 'the header states the rule');
    assert.ok(!/Nothing ever reloads by itself/.test(src), 'the old rule is gone from the header');
    assert.match(src, /createSession\(engine, own, ownBuildAt\(document\)\)/, 'the page\'s own build time');
    assert.match(src, /if \(mustReload\) \{\s*engine\.toast\?\.\(UPDATE_TEXT\.mustReload, 8000\);\s*engine\.pushActivity\?\.\(UPDATE_TEXT\.mustReload\);/, 'the line saying why, a toast and Activity');
    assert.match(src, /if \(mustReload && streetReload\.arm\(engine\.streetTsid\)\)/, 'armed at the street the player stands on');
    assert.match(src, /session\.watchStreet\(\);\s*if \(now - lastTick < 1000\) return;/, 'every frame, before the once-a-second work');
    assert.match(src, /const ready = engine\.started !== false && !engine\.streetCardUp\?\.\(\);/, 'after the loading card');
    assert.match(src, /held: ready \? \(blockingDetail\(engine\)\.reason \|\| typingHeld\(document\)\) : ''/, 'nothing open is lost');
    assert.match(src, /if \(!due\) return;[\s\S]{0,200}engine\.toast\?\.\(UPDATE_TEXT\.reloading, 5200\);\s*update\(\);/, 'the same save and reload as the click');
    assert.match(src, /if \(!reloaded\) \{\s*busy = false;/, 'a failed save keeps the pill');
    assert.equal(src.split('location.reload(').length - 1, 1, 'one reload, behind saveThenReload');
    const check = read('public/js/update-check.js');
    assert.match(check, /Marked releases \(Austin 2026-12-10, R80\)/);
  });
});
