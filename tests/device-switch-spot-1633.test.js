/**
 * #1633 / #1635 (R97): switching between devices (phone <-> computer) rolled the player's
 * street/house location back to the stale tab's sessionStorage spot (`save-claim.js`
 * `leaveSpot`/`newerSpot`) whenever the stale tab's device clock `savedAt` was newer than the
 * other device's save — leaving the player with the phone's pack/projects/energy but back on the
 * computer's old street.
 *
 * Comparing by monotonic server save revision (`version`) fixes this structurally:
 * - If the server save's revision is strictly greater than the tab spot's recorded revision,
 *   another device or window saved since — the server save's location ALWAYS wins (even with a
 *   skewed/future device clock on the stale tab), and the stale tab spot is cleared.
 * - If the server save's revision is equal (same revision — this tab's own unload/reload before
 *   its last spot reached the server, G1202), the tab spot still wins.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createMultiplayerSaveStore } from '../public/js/save-store.js?v=c5aa5326';
import { SPOT_KEY, leaveSpot, newerSpot } from '../public/js/save-claim.js?v=079df520';

const spot = (tsid, x, savedAt, extra = {}) => JSON.stringify({ tsid, x, y: -100, ...extra, savedAt });

function tabStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function pageScope(tab) {
  return {
    sessionStorage: tab,
    document: { documentElement: { dataset: {} }, visibilityState: 'visible', addEventListener() {} },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    addEventListener() {},
    dispatchEvent() { return true; },
  };
}

const timers = { setTimeout: () => 0, clearTimeout() {} };

/** Account save mock with MultiplayerSave.php claim & revision rules. */
function accountSite(entries, initialVersion = 10) {
  const row = { version: initialVersion, writer: '', seq: 0, entries: { ...entries } };
  const res = (ok, status, json) => ({ ok, status, headers: { get: () => null }, json: async () => json });
  const fetch = async (_url, init) => {
    const b = JSON.parse(init.body);
    if (b.writer === row.writer && b.seq > row.seq) {
      row.version += 1;
      row.seq = b.seq;
      row.entries = { ...b.data.entries };
      return res(true, 200, { version: row.version, updatedAt: '2026-12-20T12:00:00Z' });
    }
    return res(false, 409, { code: 'groddle_save_elsewhere', data: { version: row.version } });
  };
  const read = (writer, playerId = 620) => {
    row.writer = writer;
    row.seq = 0;
    return {
      saveUrl: 'https://groddle.localhost/wp-json/groddle/v1/save',
      nonce: 'aaaaaaaaaa',
      version: row.version,
      writer,
      entries: { ...row.entries },
      player: { id: playerId, name: 'Tester' },
    };
  };
  return { row, fetch, read };
}

describe('#1633/#1635 (R97) device-switch spot rollback', () => {
  it('device B save (rev 11) always beats device A sessionStorage spot from rev 10, even with a future-skewed clock', async () => {
    const s = accountSite(
      { playerState: '{"savedAt":1000,"pack":"night"}', location: spot('BABY_STEPPES', 100, 1000, { inHome: true }) },
      9,
    );
    const desktopTab = tabStorage();

    // Device A (computer) boots at rev 9, moves, and flushes -> rev 10.
    const desktop = createMultiplayerSaveStore({ boot: s.read('desktop1desktop1'), scope: pageScope(desktopTab), fetch: s.fetch, timers });
    desktop.set('location', spot('BABY_STEPPES', 100, 2000, { inHome: true }));
    await desktop.flush();
    assert.equal(s.row.version, 10);
    assert.equal(desktop.version, 10);

    // Device B (phone) boots at rev 10, plays (moves to Tamila), and saves -> rev 11.
    const phone = createMultiplayerSaveStore({ boot: s.read('phonephonephone1'), scope: pageScope(tabStorage()), fetch: s.fetch, timers });
    phone.set('playerState', '{"savedAt":5000,"pack":"morning"}');
    phone.set('location', spot('TAMILA', 50, 5000, { inHome: false }));
    await phone.flush();
    assert.equal(s.row.version, 11);
    assert.equal(JSON.parse(s.row.entries.location).tsid, 'TAMILA');

    // Device A wakes with a fast/skewed clock far in the future, writes a spot, and gets 409 elsewhere.
    desktop.set('location', spot('BABY_STEPPES', 101, 9_999_999_999, { inHome: true }));
    await desktop.flush();
    assert.equal(desktop.state, 'elsewhere');
    assert.equal(desktop.version, 10, 'refused save must not advance local revision to server version 11');
    // Another spot saved after elsewhere is still stamped with rev 10.
    desktop.set('location', spot('BABY_STEPPES', 102, 9_999_999_999 + 1000, { inHome: true }));
    assert.equal(JSON.parse(desktopTab.getItem(SPOT_KEY)).version, 10);

    // Device A reloads at rev 11: Device B's server location MUST win and stale tab spot is cleared.
    const reloaded = createMultiplayerSaveStore({ boot: s.read('desktop2desktop2'), scope: pageScope(desktopTab), fetch: s.fetch, timers });
    assert.equal(JSON.parse(reloaded.get('playerState')).pack, 'morning', 'pack is from Device B');
    assert.equal(JSON.parse(reloaded.get('location')).tsid, 'TAMILA', 'server location from Device B must win');
    assert.equal(JSON.parse(reloaded.get('location')).inHome, false);
    assert.equal(desktopTab.getItem(SPOT_KEY), null, 'stale tab spot is cleared');
    assert.equal(reloaded.state, 'saved', 'reload does not mark save dirty when server spot wins');
  });

  it('device A never wakes up before reload, yet its skewed clock from rev 10 still loses to device B rev 11', async () => {
    const s = accountSite(
      { playerState: '{"savedAt":1000}', location: spot('BABY_STEPPES', 100, 1000) },
      9,
    );
    const desktopTab = tabStorage();

    // Device A saves with a clock 1 hour ahead -> rev 10.
    const desktop = createMultiplayerSaveStore({ boot: s.read('desktop1desktop1'), scope: pageScope(desktopTab), fetch: s.fetch, timers });
    desktop.set('location', spot('BABY_STEPPES', 250, 90_000_000));
    await desktop.flush();
    assert.equal(s.row.version, 10);

    // Device B (accurate clock, lower timestamp) moves to Ilmenskie and saves -> rev 11.
    const phone = createMultiplayerSaveStore({ boot: s.read('phonephonephone1'), scope: pageScope(tabStorage()), fetch: s.fetch, timers });
    phone.set('location', spot('ILMENSKIE', 400, 5_000_000));
    await phone.flush();
    assert.equal(s.row.version, 11);

    // User refreshes Device A directly without triggering any extra writes on Device A.
    const reloaded = createMultiplayerSaveStore({ boot: s.read('desktop2desktop2'), scope: pageScope(desktopTab), fetch: s.fetch, timers });
    assert.equal(JSON.parse(reloaded.get('location')).tsid, 'ILMENSKIE');
    assert.equal(desktopTab.getItem(SPOT_KEY), null);
  });

  it('brand-new save at rev 0 is not treated as falsy when device B advances to rev 1', async () => {
    const s = accountSite({ playerState: '{"savedAt":1}', location: spot('START_STREET', 10, 1000) }, 0);
    const tabA = tabStorage();
    const deviceA = createMultiplayerSaveStore({ boot: s.read('devA0000devA0000'), scope: pageScope(tabA), fetch: s.fetch, timers });
    deviceA.set('location', spot('START_STREET', 50, 999_999));
    assert.equal(JSON.parse(tabA.getItem(SPOT_KEY)).version, 0);

    const deviceB = createMultiplayerSaveStore({ boot: s.read('devB0000devB0000'), scope: pageScope(tabStorage()), fetch: s.fetch, timers });
    deviceB.set('location', spot('NEW_STREET', 200, 2000));
    await deviceB.flush();
    assert.equal(s.row.version, 1);

    const reloaded = createMultiplayerSaveStore({ boot: s.read('devA0001devA0001'), scope: pageScope(tabA), fetch: s.fetch, timers });
    assert.equal(JSON.parse(reloaded.get('location')).tsid, 'NEW_STREET');
  });

  it('same-tab reload when server is STILL at rev 10 preserves G1202 tab spot', async () => {
    const s = accountSite({ location: spot('GRODDLE_LANE', 100, 1000) }, 10);
    const tab = tabStorage();

    // Tab boots at rev 10 and moves, but unloads/reloads before its last spot reaches the server.
    const before = createMultiplayerSaveStore({ boot: s.read('tab1tab1tab1tab1'), scope: pageScope(tab), fetch: s.fetch, timers });
    before.set('location', spot('GRODDLE_LANE', 2400, 4000));
    // Intentionally do NOT flush (simulating Safari/iOS unload or offline drop before server got it).
    assert.equal(s.row.version, 10);

    const after = createMultiplayerSaveStore({ boot: s.read('tab2tab2tab2tab2'), scope: pageScope(tab), fetch: s.fetch, timers });
    assert.equal(JSON.parse(after.get('location')).x, 2400, 'G1202 tab spot still wins at the same revision');
  });

  it('spot moved while an earlier write is in flight gets updated to the acknowledged revision', async () => {
    const tab = tabStorage();
    let resolveFlush;
    const fetch = async () => new Promise((resolve) => {
      resolveFlush = () => resolve({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({ version: 11, updatedAt: '2026-12-20T12:00:00Z' }),
      });
    });

    const boot10 = {
      saveUrl: 'https://groddle.localhost/wp-json/groddle/v1/save',
      nonce: 'aaaaaaaaaa',
      version: 10,
      writer: 'tab1tab1tab1tab1',
      entries: { location: spot('STREET_A', 100, 1000) },
      player: { id: 620, name: 'Tester' },
    };
    const store = createMultiplayerSaveStore({ boot: boot10, scope: pageScope(tab), fetch, timers });
    store.set('location', spot('STREET_A', 500, 2000));
    const flushing = store.flush();

    // Player keeps walking while the first flush is still in flight.
    store.set('location', spot('STREET_A', 900, 3000));
    assert.equal(JSON.parse(tab.getItem(SPOT_KEY)).version, 10);

    // First flush lands on server as rev 11 (carrying x=500).
    resolveFlush();
    await flushing;
    assert.equal(store.version, 11);
    assert.equal(JSON.parse(tab.getItem(SPOT_KEY)).version, 11, 'tab spot revision advances with own ack');

    // Tab reloads before x=900 reaches the server: server has rev 11 with x=500.
    const reloaded = createMultiplayerSaveStore({
      boot: { ...boot10, version: 11, writer: 'tab2tab2tab2tab2', entries: { location: spot('STREET_A', 500, 2000) } },
      scope: pageScope(tab),
      fetch: async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ version: 12 }) }),
      timers,
    });
    assert.equal(JSON.parse(reloaded.get('location')).x, 900, 'in-flight move still survives same-tab reload');
  });

  it('G1329 takeover reload does not stamp tab spot with the new server revision', async () => {
    const tab = tabStorage();
    let step = 0;
    const fetch = async () => {
      step += 1;
      if (step === 1) {
        return { ok: false, status: 409, headers: { get: () => null }, json: async () => ({ code: 'groddle_save_elsewhere', data: { version: 11 } }) };
      }
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ version: 12, took: true, reload: true, updatedAt: '2026-12-20T12:00:00Z' }) };
    };
    let reloadCount = 0;
    const boot10 = {
      saveUrl: 'https://groddle.localhost/wp-json/groddle/v1/save',
      nonce: 'aaaaaaaaaa',
      version: 10,
      writer: 'tab1tab1tab1tab1',
      entries: { location: spot('OLD_STREET', 100, 1000) },
      player: { id: 620, name: 'Tester' },
    };
    const store = createMultiplayerSaveStore({ boot: boot10, scope: pageScope(tab), fetch, timers, reload: () => { reloadCount += 1; } });
    store.set('location', spot('OLD_STREET', 200, 999_999));
    await store.flush();
    assert.equal(store.state, 'elsewhere');

    await store.takeover();
    assert.equal(reloadCount, 1);
    assert.equal(store.reloading, true);
    assert.equal(JSON.parse(tab.getItem(SPOT_KEY)).version, 10, 'takeover reload leaves tab spot at pre-reload revision');

    // Any late location set while reloading must not stamp rev 12 either.
    store.set('location', spot('OLD_STREET', 300, 999_999 + 500));
    assert.equal(JSON.parse(tab.getItem(SPOT_KEY)).version, 10);

    // Reloading at rev 12 takes the server's merged location.
    const reloaded = createMultiplayerSaveStore({
      boot: { ...boot10, version: 12, writer: 'tab2tab2tab2tab2', entries: { location: spot('MERGED_STREET', 50, 2000) } },
      scope: pageScope(tab),
      fetch,
      timers,
    });
    assert.equal(JSON.parse(reloaded.get('location')).tsid, 'MERGED_STREET');
  });

  it('leaveSpot/newerSpot unit rules: revision comparison, rev alias, and backward compatibility', () => {
    const tab = tabStorage();
    const scope = { sessionStorage: tab };

    // Strict revision check beats future clock and clears stale spot.
    assert.equal(leaveSpot({ scope, player: 1, location: spot('A', 10, 9_999_999), version: 10 }), true);
    assert.equal(newerSpot({ scope, player: 1, location: spot('B', 20, 1000), version: 11 }), null);
    assert.equal(tab.getItem(SPOT_KEY), null, 'stale spot cleared on strict revision advance');

    // Same revision allows newer spot; rev alias works too.
    assert.equal(leaveSpot({ scope, player: 1, location: spot('A', 10, 5000), rev: 10 }), true);
    assert.equal(newerSpot({ scope, player: 1, location: spot('B', 20, 1000), rev: 10 }), spot('A', 10, 5000));
    // Another player never matches or clears player 1's spot.
    assert.equal(newerSpot({ scope, player: 2, location: spot('B', 20, 1000), rev: 99 }), null);
    assert.ok(tab.getItem(SPOT_KEY), 'other player must not clear player 1 spot');

    // Backward compatibility: omitting version/rev on either side falls back to savedAt.
    assert.equal(leaveSpot({ scope, player: 1, location: spot('A', 10, 5000) }), true);
    assert.equal(newerSpot({ scope, player: 1, location: spot('B', 20, 1000), version: 11 }), spot('A', 10, 5000));
    assert.equal(leaveSpot({ scope, player: 1, location: spot('A', 10, 5000), version: 10 }), true);
    assert.equal(newerSpot({ scope, player: 1, location: spot('B', 20, 1000) }), spot('A', 10, 5000));
  });
});
