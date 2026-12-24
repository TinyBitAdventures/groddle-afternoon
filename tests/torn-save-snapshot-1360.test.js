/**
 * #1360 (R95 — SAFETY P0): Torn multi-entry save snapshot clamping Musicblocks.
 *
 * When a player moved a bag of Musicblocks from a cabinet into their pack, dropped it, and picked
 * it back up rapidly, `saveDroppedItems()` wrote `droppedItems` synchronously to `saveStore` while
 * `playerState` waited behind `savePace` (up to 2 s). If `createMultiplayerSaveStore`'s debounced
 * `flush()` fired in that gap, `PUT /groddle/v1/save` sent the new `droppedItems` paired with a
 * stale `playerState` — either double-counting the bag+contents (causing the ledger to clamp the
 * "extra" Musicblocks) or omitting the bag from both entries.
 *
 * Fix:
 * 1. `createMultiplayerSaveStore` settles (`whenLeaving`, flushing `savePace` / `savePlayerState()`)
 *    inside `flush()` BEFORE checking `dirty` or building `payload()`.
 * 2. `game.js` calls `savePlayerState()` synchronously alongside `saveDroppedItems()` on every
 *    pack <-> ground transfer.
 *
 * Run: node --test tests/torn-save-snapshot-1360.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { createMultiplayerSaveStore } from '../public/js/save-store.js?v=e1f2ae91';
import { createSavePace } from '../public/js/save-pace.js?v=7d154f78';

const gameSrc = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');

function fakeClock() {
  let t = 1_000_000;
  const due = [];
  const idles = [];
  return {
    now: () => t,
    advance(ms) {
      t += ms;
      for (;;) {
        due.sort((a, b) => a.at - b.at);
        if (!due.length || due[0].at > t) break;
        due.shift().fn();
      }
    },
    timers: {
      setTimeout(fn, ms) { const d = { fn, at: t + Math.max(0, ms) }; due.push(d); return d; },
      clearTimeout(d) { const i = due.indexOf(d); if (i >= 0) due.splice(i, 1); },
    },
    idle: (cb, opts) => idles.push({ cb, opts }),
    runIdle() { const list = idles.splice(0); for (const x of list) x.cb(); return list.length; },
  };
}

function makeScope() {
  const listeners = {};
  return {
    listeners,
    scope: {
      document: {
        documentElement: { dataset: {} },
        visibilityState: 'visible',
        addEventListener(type, fn) { (listeners[`doc:${type}`] ||= []).push(fn); },
      },
      CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
      addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
      dispatchEvent() { return true; },
    },
  };
}

/** Count bag + musicblock holdings across cabinet, pack, and droppedItems in one PUT body. */
function holdingsInPayload(putBody) {
  const ps = JSON.parse(putBody.data.entries.playerState);
  const di = JSON.parse(putBody.data.entries.droppedItems);
  const packBags = Number(ps.inventory.bag_musicblock || 0);
  const packBlocks = Number(ps.inventory.musicblock_b_brown_01 || 0);
  const cabBags = Number(ps.cabinet.bag_musicblock || 0);
  const cabBlocks = Number(ps.cabinet.musicblock_b_brown_01 || 0);
  let groundBags = 0;
  let groundBlocks = 0;
  for (const row of di.streets.RH_HOME_INT || []) {
    if (row.classTsid === 'bag_musicblock') groundBags += row.count;
    for (const c of row.contents || []) {
      if (c.classTsid === 'musicblock_b_brown_01') groundBlocks += c.count;
    }
  }
  return {
    packBags,
    packBlocks,
    cabBags,
    cabBlocks,
    groundBags,
    groundBlocks,
    totalBags: packBags + cabBags + groundBags,
    totalBlocks: packBlocks + cabBlocks + groundBlocks,
  };
}

describe('#1360: multiplayer save flush never sends a torn playerState + droppedItems snapshot', () => {
  it('rapid cabinet -> drop -> pickup with debounced PUT firing mid-sequence never double-counts or loses the bag', async () => {
    const clock = fakeClock();
    const { scope } = makeScope();
    const puts = [];
    let version = 10;

    // Live in-memory game state: 1 Musicblock Bag holding 5 Musicblocks starts inside a cabinet.
    const live = {
      inventory: { bag_musicblock: 0, musicblock_b_brown_01: 0 },
      cabinet: { bag_musicblock: 1, musicblock_b_brown_01: 5 },
      dropped: { streets: { RH_HOME_INT: [] } },
    };

    const boot = {
      saveUrl: 'https://groddle.localhost/wp-json/groddle/v1/save',
      nonce: 'aaaaaaaaaa',
      version,
      player: { id: 7, name: 'Ada' },
      entries: {
        playerState: JSON.stringify({ inventory: live.inventory, cabinet: live.cabinet }),
        droppedItems: JSON.stringify(live.dropped),
      },
    };

    const store = createMultiplayerSaveStore({
      boot,
      scope,
      timers: clock.timers,
      now: clock.now,
      debounceMs: 500,
      maxWaitMs: 1500,
      fetch: async (_url, init) => {
        const body = JSON.parse(init.body);
        puts.push(body);
        version += 1;
        return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ version }), text: async () => '' };
      },
    });

    const savePlayerState = () => {
      store.set('playerState', JSON.stringify({ inventory: { ...live.inventory }, cabinet: { ...live.cabinet } }));
      pace.done(true);
    };
    const saveDroppedItems = () => {
      store.set('droppedItems', JSON.stringify(live.dropped));
    };
    const pace = createSavePace({
      save: savePlayerState,
      now: clock.now,
      timers: clock.timers,
      idle: clock.idle,
      minGapMs: 2000,
      soonMs: 1000,
    });
    store.whenLeaving(() => { savePlayerState(); });

    // 1. Cabinet -> pack: playerState deferred via savePace (simulating a recent prior save).
    live.cabinet.bag_musicblock = 0;
    live.cabinet.musicblock_b_brown_01 = 0;
    live.inventory.bag_musicblock = 1;
    live.inventory.musicblock_b_brown_01 = 5;
    savePlayerState(); // cabinet withdraw saves playerState, resetting savePace minGapMs window

    // 2. Immediately drop bag onto floor: live pack drops to 0, droppedItems gets the bag+5 blocks,
    //    and ONLY saveDroppedItems() + savePace.request() ran (worst case: savePace has NOT flushed yet).
    clock.advance(100);
    live.inventory.bag_musicblock = 0;
    live.inventory.musicblock_b_brown_01 = 0;
    live.dropped.streets.RH_HOME_INT.push({
      id: 'drop-bag-1',
      classTsid: 'bag_musicblock',
      count: 1,
      contents: [{ classTsid: 'musicblock_b_brown_01', count: 5 }],
    });
    saveDroppedItems();
    pace.request(); // deferred for ~1900 ms!

    // Debounce fires at +500 ms (BEFORE savePace's 2000 ms minGap!).
    // Previously this sent the new droppedItems (bag on floor) + stale playerState (bag in pack) -> 2 bags, 10 blocks!
    clock.advance(500);
    for (let i = 0; i < 10; i += 1) await Promise.resolve();

    assert.equal(puts.length, 1, 'debounced PUT fired');
    const afterDrop = holdingsInPayload(puts[0]);
    assert.equal(afterDrop.totalBags, 1, 'bag is not double-counted after drop');
    assert.equal(afterDrop.totalBlocks, 5, 'musicblocks are not double-counted after drop');
    assert.equal(afterDrop.groundBags, 1);
    assert.equal(afterDrop.packBags, 0);

    // 3. Immediately pick the bag back up before savePace's next minGap expires.
    clock.advance(100);
    live.dropped.streets.RH_HOME_INT.length = 0;
    live.inventory.bag_musicblock = 1;
    live.inventory.musicblock_b_brown_01 = 5;
    saveDroppedItems();
    pace.request(); // deferred again!

    // Debounce fires at +500 ms (BEFORE savePace fires).
    // Previously this sent empty droppedItems + stale playerState (bag not in pack) -> 0 bags, 0 blocks!
    clock.advance(500);
    for (let i = 0; i < 10; i += 1) await Promise.resolve();

    assert.equal(puts.length, 2, 'second debounced PUT fired');
    const afterPickup = holdingsInPayload(puts[1]);
    assert.equal(afterPickup.totalBags, 1, 'bag is not missing after pickup');
    assert.equal(afterPickup.totalBlocks, 5, 'musicblocks are not missing after pickup');
    assert.equal(afterPickup.packBags, 1);
    assert.equal(afterPickup.groundBags, 0);
  });

  it('keepalive sidecar during an in-flight write also settles deferred playerState before building payload', async () => {
    const clock = fakeClock();
    const { scope, listeners } = makeScope();
    const bodies = [];
    let releaseFirst;

    const live = {
      inventory: { bag_musicblock: 1, musicblock_b_brown_01: 5 },
      cabinet: { bag_musicblock: 0, musicblock_b_brown_01: 0 },
      dropped: { streets: { RH_HOME_INT: [] } },
    };
    const store = createMultiplayerSaveStore({
      boot: {
        saveUrl: 'https://groddle.localhost/wp-json/groddle/v1/save',
        nonce: 'aaaaaaaaaa',
        version: 1,
        player: { id: 7, name: 'Ada' },
        entries: {
          playerState: JSON.stringify({ inventory: live.inventory, cabinet: live.cabinet }),
          droppedItems: JSON.stringify(live.dropped),
        },
      },
      scope,
      timers: clock.timers,
      now: clock.now,
      debounceMs: 500,
      fetch: (_url, init) => {
        bodies.push({ keepalive: init.keepalive, json: JSON.parse(init.body) });
        if (bodies.length === 1) {
          return new Promise((resolve) => {
            releaseFirst = () => resolve({ status: 200, ok: true, headers: { get: () => null }, json: async () => ({ version: 2 }), text: async () => '' });
          });
        }
        return Promise.resolve({ status: 200, ok: true, headers: { get: () => null }, json: async () => ({ version: 3 }), text: async () => '' });
      },
    });
    store.whenLeaving(() => {
      store.set('playerState', JSON.stringify({ inventory: { ...live.inventory }, cabinet: { ...live.cabinet } }));
    });

    // Kick off first PUT so inFlight is active.
    store.set('location', '{"tsid":"RH_HOME_INT"}');
    const first = store.flush();
    assert.equal(bodies.length, 1);

    // Mid-write, drop the bag and only write droppedItems (playerState still deferred), then hide page.
    live.inventory.bag_musicblock = 0;
    live.inventory.musicblock_b_brown_01 = 0;
    live.dropped.streets.RH_HOME_INT.push({
      id: 'drop-bag-2',
      classTsid: 'bag_musicblock',
      count: 1,
      contents: [{ classTsid: 'musicblock_b_brown_01', count: 5 }],
    });
    store.set('droppedItems', JSON.stringify(live.dropped));

    scope.document.visibilityState = 'hidden';
    for (const fn of listeners['doc:visibilitychange']) fn();

    assert.equal(bodies.length, 2, 'keepalive sidecar sent');
    assert.equal(bodies[1].keepalive, true);
    const h = holdingsInPayload(bodies[1].json);
    assert.equal(h.totalBags, 1, 'sidecar has exact bag count');
    assert.equal(h.totalBlocks, 5, 'sidecar has exact musicblock count');

    releaseFirst();
    await first;
  });

  it('game.js calls savePlayerState() synchronously alongside saveDroppedItems() on every pack <-> ground transfer', () => {
    const fns = [
      ['dropPackBag', /\nfunction dropPackBag\(/],
      ['pickupDroppedBag', /\nfunction pickupDroppedBag\(/],
      ['dropPackItem', /\nfunction dropPackItem\(/],
      ['dropWholeStack', /\nfunction dropWholeStack\(/],
      ['pickupWholeStack', /\nfunction pickupWholeStack\(/],
      ['placeWorldStack', /\n  placeWorldStack\(/],
      ['dropPackStackAt', /\n  dropPackStackAt\(/],
      ['shareOwnStack', /\n  shareOwnStack\(/],
      ['placeOwnStack', /\n  placeOwnStack\(/],
      ['dropPackBagAt', /\nfunction dropPackBagAt\(/],
      ['pickupDroppedWorldItem', /\nfunction pickupDroppedWorldItem\(/],
      ['droppedItemsChanged', /\n  droppedItemsChanged\(/],
    ];
    for (const [name, re] of fns) {
      const at = gameSrc.search(re);
      assert.ok(at >= 0, `${name} not found in game.js`);
      const open = gameSrc.indexOf('{', gameSrc.indexOf(')', at));
      let body = '';
      for (let depth = 0, j = open; j < gameSrc.length; j += 1) {
        if (gameSrc[j] === '{') depth += 1;
        else if (gameSrc[j] === '}' && --depth === 0) { body = gameSrc.slice(open, j + 1); break; }
      }
      const droppedCalls = (body.match(/saveDroppedItems\(\);/g) || []).length;
      const pairedCalls = (body.match(/savePlayerState\(\);\s+saveDroppedItems\(\);/g) || []).length;
      assert.ok(droppedCalls >= 1, `${name} calls saveDroppedItems()`);
      assert.equal(pairedCalls, droppedCalls, `${name} pairs every saveDroppedItems() with savePlayerState()`);
    }
  });
});
