/**
 * Regression test: Crafty Bot online whole-house storage polling (/homes/crafty/storage).
 *
 * Ensures:
 *  1. When the bot is idle (empty queue, all jobs complete, or all jobs paused) and the
 *     Crafty Bot panel is closed, onTick() does NOT poll /homes/crafty/storage.
 *  2. When the queue has an unfinished, unpaused job, onTick() syncs storage and respects
 *     the 30s background cadence (instead of polling every 10s unconditionally).
 *  3. When /homes/crafty/storage fails (network error or 5xx), syncHouseStorage() backs
 *     off via attemptedAt instead of spinning every animation frame.
 *
 * Run: node --test tests/craftybot-storage-polling.test.js
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as C from '../public/js/craftybot.js?v=b6c0ba8b';
import { craftybotFeature } from '../public/js/features/craftybot-feature.js?v=36b09446';
import { homesFeature } from '../public/js/features/homes-feature.js?v=abdb792f';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SPECS = JSON.parse(readFileSync(join(ROOT, 'public/assets/content/craftybot-specs.json'), 'utf8')).specs;

function makeEngine({ streetTsid = 'GRODDLE_FOREST_1', inHome = false } = {}) {
  return {
    mode: 'multiplayer',
    started: true,
    streetTsid,
    dropTsid: streetTsid,
    inv: {},
    pc: { xp: 0, imagination: 0 },
    toolState: {},
    groundY: 620,
    droppedItems: { version: 1, nextId: 10, streets: {} },
    learnedSkills: [],
    questState: { completed: [] },
    unlockedAchievements: [],
    player: { x: 700, y: 620 },
    param: () => null,
    homeContext: () => ({ inHome, owned: inHome }),
    query: () => null,
    collect: () => [],
    save() {},
    refreshPack() {},
    refreshHomeScene() {},
    droppedItemsChanged() {},
    redrawDroppedStacks() {},
    setData() {},
    toast() {},
    pushActivity() {},
    playSound() {},
    floatText() {},
    say() {},
    prompt() {},
    achievement() {},
  };
}

const flush = () => new Promise((r) => setTimeout(r, 15));

describe('Crafty Bot online whole-house storage polling', () => {
  const prevDoc = globalThis.document;
  const prevBoot = globalThis.GRODDLE_MP_BOOT;
  const prevFetch = globalThis.fetch;

  before(() => {
    C.setCraftybotSpecs(SPECS);
  });

  beforeEach(() => {
    globalThis.document = { baseURI: 'https://groddle.localhost/', hidden: false };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    homesFeature.restore({ decor: { starterKit: true, placed: [] } });
    craftybotFeature._resetRemoteHouse();
  });

  after(() => {
    homesFeature.restore({});
    craftybotFeature._resetRemoteHouse();
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevBoot === undefined) delete globalThis.GRODDLE_MP_BOOT;
    else globalThis.GRODDLE_MP_BOOT = prevBoot;
    if (prevFetch === undefined) delete globalThis.fetch;
    else globalThis.fetch = prevFetch;
  });

  it('does not need or issue background storage polls when idle, all jobs complete, or all jobs paused', async () => {
    let storageCalls = 0;
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.endsWith('/craftybot-specs.json')) {
        return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ specs: SPECS }) };
      }
      if (u.endsWith('/homes/crafty/storage')) {
        storageCalls += 1;
        return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ owner: 7, place: 'house', floors: 1, version: 1, items: [] }) };
      }
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}) };
    };

    const engine = makeEngine({ streetTsid: 'GRODDLE_FOREST_1', inHome: false });
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 0, x: 700, clock: 1000 });
    // Ensure specsReady is initialized via init (loads specs mock).
    craftybotFeature.init?.(engine);
    await flush();

    // 1. Empty queue, panel closed, player out in Ur -> ZERO storage calls.
    assert.equal(craftybotFeature._needsRemoteHouseSync(), false);
    craftybotFeature.onTick(16, 1016, engine);
    craftybotFeature.onTick(16, 1032, engine);
    await flush();
    assert.equal(storageCalls, 0, 'idle bot with closed panel must not poll /homes/crafty/storage');

    // 2. All queued jobs already complete (waiting for Collect) -> ZERO storage calls.
    const b = craftybotFeature._state().bot;
    b.queue.push({ item: 'apple', count: 2, crafted: 2, paused: false, locked: false, halted: false, holder: {}, seq: [] });
    assert.equal(craftybotFeature._needsRemoteHouseSync(), false);
    craftybotFeature.onTick(16, 1048, engine);
    await flush();
    assert.equal(storageCalls, 0, 'completed queue waiting for Collect must not poll');

    // 3. Unfinished job that is paused -> ZERO storage calls.
    b.queue[0].crafted = 0;
    b.queue[0].paused = true;
    assert.equal(craftybotFeature._needsRemoteHouseSync(), false);
    craftybotFeature.onTick(16, 1064, engine);
    await flush();
    assert.equal(storageCalls, 0, 'paused queue must not poll');

    // 4. Unpause the unfinished job -> needsRemoteHouseSync becomes true and sync runs once!
    b.queue[0].paused = false;
    assert.equal(craftybotFeature._needsRemoteHouseSync(), true);
    craftybotFeature.onTick(16, 1080, engine);
    await flush();
    assert.equal(storageCalls, 1, 'unfinished unpaused job triggers initial sync');

    // 5. Subsequent tick within 30s background window does NOT re-poll.
    craftybotFeature.onTick(16, 1096, engine);
    await flush();
    assert.equal(storageCalls, 1, 'respects 30s background cadence');
  });

  it('backs off after a failed storage fetch instead of retrying every animation frame', async () => {
    let storageCalls = 0;
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.endsWith('/craftybot-specs.json')) {
        return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ specs: SPECS }) };
      }
      if (u.endsWith('/homes/crafty/storage')) {
        storageCalls += 1;
        return { ok: false, status: 500, headers: { get: () => null }, json: async () => ({ error: 'boom' }) };
      }
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({}) };
    };

    const engine = makeEngine({ streetTsid: 'GRODDLE_FOREST_1', inHome: false });
    craftybotFeature.restore({ owned: true, where: 'interior', floor: 0, x: 700, clock: 1000 });
    craftybotFeature._state().bot.queue.push({ item: 'apple', count: 1, crafted: 0, paused: false, locked: false, halted: false, holder: {}, seq: [] });

    const ok1 = await craftybotFeature._syncHouseStorage(engine);
    assert.equal(ok1, false);
    assert.equal(storageCalls, 1);
    assert.ok(craftybotFeature._remoteHouse().attemptedAt > 0);

    // Immediate non-forced retry (as onTick would do 16ms later) backs off cleanly.
    const ok2 = await craftybotFeature._syncHouseStorage(engine);
    assert.equal(ok2, false);
    assert.equal(storageCalls, 1, 'failed fetch backs off instead of tight-looping');

    // Explicit force: true still retries immediately when the player opens the panel.
    const ok3 = await craftybotFeature._syncHouseStorage(engine, { force: true });
    assert.equal(ok3, false);
    assert.equal(storageCalls, 2, 'forced retry still runs');
  });
});
