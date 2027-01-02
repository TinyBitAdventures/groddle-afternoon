/**
 * Dec 31 targeted non-UI bug fixes:
 * 1. Report #2214 (Dr Flavius): clicking restore/remove/pour_wotd on a stale proto_* verb menu
 *    after restoration finishes fell through to content.js ("No handler for proto_patch.restore").
 *    - `finishRestore` must synchronously close the verb menu before `setTimeout(..., 0)`.
 *    - `homesFeature.runVerb` must consume `restore`, `remove`, and `pour_wotd` for all 17
 *      `proto_*` classes (or any `cultivationId` target) when `!item?.depleted`, close the
 *      verb menu, and show a friendly toast.
 * 2. Chat bug (Zad the Destroyer): stale `slots` cache after `quarter_released` / `quarter_claimed`
 *    when selling a house, model estate, apartment, or treehouse.
 *    - `quarter-feature.js` `answered()` must synchronously recompute `slots` from updated
 *      `holdings` (preserving `bonusUnlocked` and unlocked deed tiers) without waiting for async
 *      HTTP refresh.
 *    - Selling/claiming a treehouse on a treehouse block or settling off-block (`!onBlock`) must
 *      update cached `holdings`, recompute `slots`, and invalidate `heldAt` so `askHeld` refreshes.
 *    - `treehouse-feature.js` clears stale `treeSlots` on settlement so `buyWhy` sees freed slots.
 *
 * Run: node --test tests/dec31-proto-restore-slots-2214.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

const savedGlobals = {};
for (const k of ['PIXI', 'Image', 'document', 'window', 'fetch', 'GRODDLE_MP_BOOT']) {
  savedGlobals[k] = globalThis[k];
}

globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
};

const { CULTIVATION_CLASSES } = await import('../public/js/homes-catalog.js?v=b0793a8f');
const { TOWER_PROTO, cultivationDef, restoreJobId } = await import('../public/js/home-cultivation.js?v=cfa5b080');
const { streetJobsFeature, projectApi } = await import('../public/js/features/street-jobs-feature.js?v=bdb2b9f1');
const { homesFeature } = await import('../public/js/features/homes-feature.js?v=1490434b');
const { quarterFeature, getAbodeSlots, _quarterState, _resetQuarter } = await import('../public/js/features/quarter-feature.js?v=759da0ec');
const { treehouseFeature, resetTreehouseForTests } = await import('../public/js/features/treehouse-feature.js?v=e9ccc9c8');

after(() => {
  for (const [k, v] of Object.entries(savedGlobals)) {
    if (v === undefined) delete globalThis[k];
    else globalThis[k] = v;
  }
});

const ALL_17_PROTOS = [...Object.keys(CULTIVATION_CLASSES), TOWER_PROTO];

function homesEngine(overrides = {}) {
  const toasts = [];
  let closed = 0;
  let refreshed = 0;
  const base = {
    mode: 'solo',
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    streetTsid: 'HOME_7',
    street: { tsid: 'HOME_7' },
    param: () => null,
    save() {},
    data: {},
    setData(k, v) { this.data[k] = v; },
    toast(msg) { toasts.push(String(msg)); },
    closeVerbMenu() { closed += 1; },
    playSound() {},
    pushActivity() {},
    achievement() {},
    refreshHomeScene() { refreshed += 1; },
    inv: {},
    pc: { level: 60, imagination: 1_000_000 },
    learnedSkills: [],
    player: { x: 0, y: 650 },
    homeContext: () => ({ inHome: true, owned: true, style: 'meadow' }),
    homeOwned: () => true,
    register(t) { return t; },
    unregister() {},
    query: () => null,
    streetWorld: () => null,
    streetSlot: () => ({}),
    toasts,
    get closed() { return closed; },
    get refreshed() { return refreshed; },
    ...overrides,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

describe('Report #2214: proto_* stale menu & finishRestore synchronous menu close', () => {
  it('covers all 17 proto_* classes across restore, remove, and pour_wotd when already restored', () => {
    assert.equal(ALL_17_PROTOS.length, 17, '16 cultivation protos + proto_furniture_tower_chassis');
    for (const [i, protoClass] of ALL_17_PROTOS.entries()) {
      const id = 100 + i;
      const eng = homesEngine();
      // Item exists in yard with depleted = false (already restored).
      homesFeature.restore({ cult: { items: [{ id, protoClass, rx: 400, depleted: false, cycle: 1 }] } }, eng);
      const label = cultivationDef(protoClass)?.label || '';
      const target = { classId: protoClass, state: { cultivationId: id } };

      for (const verbId of ['restore', 'remove', 'pour_wotd']) {
        const beforeClose = eng.closed;
        const beforeToasts = eng.toasts.length;
        const handled = homesFeature.runVerb(target, verbId, eng);
        assert.equal(handled, true, `${protoClass}.${verbId} must be consumed (return true)`);
        assert.equal(eng.closed, beforeClose + 1, `${protoClass}.${verbId} must close verb menu`);
        assert.equal(eng.toasts.length, beforeToasts + 1, `${protoClass}.${verbId} must show toast`);
        const msg = eng.toasts.at(-1);
        assert.ok(!/[—–]/.test(msg), `no em/en-dash in toast: ${msg}`);
        if (label) assert.equal(msg, `Your ${label} is already restored.`);
        else assert.equal(msg, 'That restoration project is already finished.');
      }
    }
  });

  it('consumes restore, remove, and pour_wotd even when item is missing (stale proto target)', () => {
    const eng = homesEngine();
    homesFeature.restore({ cult: { items: [] } }, eng);
    for (const protoClass of ['proto_patch', 'proto_crop_garden_small', 'proto_dullite_rock', TOWER_PROTO]) {
      const target = { classId: protoClass, state: { cultivationId: 999 } };
      for (const verbId of ['restore', 'remove', 'pour_wotd']) {
        const beforeClose = eng.closed;
        const handled = homesFeature.runVerb(target, verbId, eng);
        assert.equal(handled, true, `stale ${protoClass}.${verbId} must return true`);
        assert.equal(eng.closed, beforeClose + 1);
        assert.equal(eng.toasts.at(-1), 'That restoration project is already finished.');
      }
    }
  });

  it('does not swallow unrelated verbs on a non-depleted cultivated item', () => {
    const eng = homesEngine();
    homesFeature.restore({ cult: { items: [{ id: 1, protoClass: 'proto_dullite_rock', rx: 400, depleted: false }] } }, eng);
    assert.equal(homesFeature.runVerb({ classId: 'rock_dullite_1', state: { cultivationId: 1 } }, 'mine', eng), false);
    assert.equal(eng.closed, 0);
  });

  it('finishRestore synchronously calls engine.closeVerbMenu() before setTimeout redraw', async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      try {
        const clean = String(url).split('?')[0].replace(/^https?:\/\/[^/]+/, '').replace(/^\//, '');
        return { ok: true, status: 200, json: async () => readJson(join('public', clean)) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };
    try {
      const eng = homesEngine();
      streetJobsFeature.init(eng);
      streetJobsFeature.restore({}, eng);
      await projectApi.ready();

      const item = { id: 77, protoClass: 'proto_patch', rx: 500, depleted: true, cycle: 1 };
      eng.streetTsid = 'RH_HOME_EXT';
      eng.street = { tsid: 'RH_HOME_EXT', bounds: { l: -1500, r: 1500, t: -1000, b: 0 } };
      homesFeature.restore({ cult: { items: [item] } }, eng);
      // Enter the home street scene so spawnProtos -> registerRestores wires onDone -> finishRestore.
      const sc = homesFeature.homeScene('street', eng);
      sc.spawnTargets();
      sc.enter();
      await projectApi.ready();
      await new Promise((r) => setTimeout(r, 15));

      const jobId = restoreJobId(item);
      assert.equal(projectApi.registered(jobId), true, 'restore project registered');

      const closeBefore = eng.closed;
      const refreshBefore = eng.refreshed;
      // Trigger finishRestore via projectApi.restored (synchronous onDone invocation).
      assert.equal(projectApi.restored(eng, jobId, { byMe: true }), true);

      // Synchronously BEFORE setTimeout(..., 0) fires:
      assert.equal(eng.closed, closeBefore + 1, 'finishRestore must synchronously call engine.closeVerbMenu()');
      assert.equal(eng.refreshed, refreshBefore, 'refreshHomeScene is still deferred in setTimeout(..., 0)');
      const updated = homesFeature._state().cult.items.find((r) => r.id === 77);
      assert.equal(updated.depleted, undefined, 'item is now restored');

      // And if a stale proto_patch.restore click still races in before the timeout, runVerb consumes it cleanly.
      assert.equal(homesFeature.runVerb({ classId: 'proto_patch', state: { cultivationId: 77 } }, 'restore', eng), true);
      assert.equal(eng.toasts.at(-1), 'Your Patch is already restored.');

      // Let the deferred setTimeout flush cleanly.
      await new Promise((r) => setTimeout(r, 15));
    } finally {
      globalThis.fetch = prevFetch;
    }
  });
});

/* ------------------------------------------------------------------ */
/* Chat bug (Zad the Destroyer): stale slots cache after release/claim */
/* ------------------------------------------------------------------ */

const MODEL_BLOCK = 'GQRAM1100BLOCK1';
const TREE_BLOCK = 'GTRDW1100BLOCK1';
const modelStreet = readJson(`public/assets/streets/${MODEL_BLOCK}.json`);
const treeStreet = readJson(`public/assets/streets/${TREE_BLOCK}.json`);

function fakeRealtimeClient(meId = 42) {
  const map = new Map();
  const owed = new Map();
  const sent = [];
  return {
    me: { id: meId, name: 'Zad' },
    sent,
    on(event, fn) {
      if (!map.has(event)) map.set(event, []);
      map.get(event).push(fn);
      return () => {
        const list = map.get(event);
        if (list) map.set(event, list.filter((f) => f !== fn));
      };
    },
    owed(kind, fn) {
      if (!owed.has(kind)) owed.set(kind, []);
      owed.get(kind).push(fn);
      return () => {};
    },
    send(t, payload = {}) {
      sent.push({ t, ...payload });
      return true;
    },
    emit(event, msg) {
      for (const fn of [...(map.get(event) || [])]) fn(msg);
    },
    emitOwed(kind, msg) {
      for (const fn of [...(owed.get(kind) || [])]) fn(msg);
    },
  };
}

function mpEngine(street, client, { currants = 500000, queryExtra } = {}) {
  const targets = new Set();
  const toasts = [];
  const base = {
    mode: 'multiplayer',
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    platforms: [],
    climbWalls: [],
    decoViews: new Map(),
    streetTsid: street.tsid,
    street,
    pc: { name: 'Zad', currants, level: 45, quests: { completed: ['real_estate_deed_1'] } },
    param: () => null,
    save() {},
    updateHud() {},
    refreshPack() {},
    homeShortcutsChanged() {},
    setData() {},
    toast(m) { toasts.push(String(m)); },
    scriptedDialogue: undefined,
    pushActivity() {},
    homeContext: () => ({ owned: true, style: 'meadow', house: { chassis: 'frog', config: {}, facingRight: false } }),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query(hook, ...args) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'ledgerReceipt') return true;
      if (hook === 'abodeSlots') return quarterFeature.abodeSlots(base);
      if (hook === 'homeRoomsChanged') return quarterFeature.homeRoomsChanged();
      if (hook === 'gazetteToday') return true;
      if (hook === 'gazetteUseForPurchase') return true;
      if (hook === 'treehouseGiveBack') return { ok: true, pieces: 0, items: 0 };
      if (hook === 'treehouseFurnish') return true;
      return queryExtra ? queryExtra(hook, ...args) : null;
    },
    targets,
    toasts,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

describe('Chat bug (Zad): synchronous slots recompute on quarter_released / quarter_claimed', () => {
  let prevFetch;
  let siteReply;
  let fetchCalls;

  before(() => {
    prevFetch = globalThis.fetch;
    globalThis.GRODDLE_MP_BOOT = { player: { id: 42, name: 'Zad' }, nonce: 'test' };
  });

  after(() => {
    globalThis.fetch = prevFetch;
    if (savedGlobals.GRODDLE_MP_BOOT === undefined) delete globalThis.GRODDLE_MP_BOOT;
    else globalThis.GRODDLE_MP_BOOT = savedGlobals.GRODDLE_MP_BOOT;
  });

  beforeEach(() => {
    _resetQuarter();
    resetTreehouseForTests?.();
    fetchCalls = [];
    siteReply = () => ({ street: MODEL_BLOCK, lots: [], held: { lot: null, apartment: null, model: null }, holdings: [], slots: { bonusUnlocked: 0, bonusUsed: 0, bonusRemaining: 0 } });
    globalThis.fetch = async (url) => {
      const u = String(url);
      fetchCalls.push(u);
      const data = typeof siteReply === 'function' ? await siteReply(u) : siteReply;
      return new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } });
    };
  });

  const settle = () => new Promise((r) => setTimeout(r, 20));

  it('recomputes slots synchronously on settled quarter_released and quarter_claimed on a Quarter block without waiting for HTTP refresh', async () => {
    const client = fakeRealtimeClient(42);
    const engine = mpEngine(modelStreet, client);
    const estate = { street: MODEL_BLOCK, lot: 1116, kind: 'model', room: 1, paid: 200000, showName: true };
    siteReply = () => ({
      street: MODEL_BLOCK,
      lots: [{ lot: 1116, owner: { id: 42, name: 'Zad' }, room: 1, showName: true }],
      held: { lot: null, apartment: null, model: estate },
      holdings: [estate],
      slots: {
        bonusUnlocked: 1,
        counts: { lot: 2, apartment: 0, treehouse: 0 },
        bonusUsed: 1,
        bonusRemaining: 0,
        tiers: [{ tier: 1, unlocked: true }, { tier: 2, unlocked: false }],
      },
      signKinds: ['lot', 'apartment', 'treehouse', 'model'],
      moves: true,
    });

    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(modelStreet, engine);
    await settle();

    // Initially holding 1 estate with 1 bonus slot -> bonusRemaining is 0, cannot claim another estate.
    assert.equal(getAbodeSlots(engine).bonusUnlocked, 1);
    assert.equal(getAbodeSlots(engine).bonusUsed, 1);
    assert.equal(getAbodeSlots(engine).bonusRemaining, 0);
    assert.equal(getAbodeSlots(engine).canClaim.model, false);
    assert.deepEqual(getAbodeSlots(engine).tiers.map((t) => t.unlocked), [true, false]);

    const otherTarget = [...engine.targets].find((t) => t.quarterLot === 1138);
    assert.ok(otherTarget, 'lot 1138 target exists');
    assert.equal(quarterFeature.verbsFor(otherTarget, engine)[0].enabled, false, 'claim blocked before release');

    // Freeze subsequent HTTP fetches so we prove slots updates SYNCHRONOUSLY before refresh() returns!
    let unblockRefresh;
    siteReply = () => new Promise((resolve) => { unblockRefresh = resolve; });

    const ownTarget = [...engine.targets].find((t) => t.quarterLot === 1116);
    quarterFeature.runVerb(ownTarget, 'quarter_release', engine);
    assert.equal(client.sent.at(-1)?.t, 'quarter_release');

    // Server settles the release -> synchronously frees the bonus slot!
    client.emit('msg:quarter_released', { t: 'quarter_released', op: 'op-rel-1', lot: 1116, room: 1, status: 'settled', currants: 100000 });

    const afterRelease = _quarterState().slots;
    assert.equal(afterRelease.bonusUnlocked, 1, 'bonusUnlocked preserved');
    assert.equal(afterRelease.bonusUsed, 0, 'bonusUsed recomputed synchronously');
    assert.equal(afterRelease.bonusRemaining, 1, 'bonusRemaining immediately freed without waiting for HTTP');
    assert.equal(afterRelease.canClaim.model, true, 'canClaim.model immediately true');
    assert.deepEqual(afterRelease.tiers.map((t) => t.unlocked), [true, false], 'unlocked tiers preserved');
    assert.equal(quarterFeature.verbsFor(otherTarget, engine)[0].enabled, true, 'claim verb immediately enabled');

    // Now claim lot 1138 while HTTP is still pending -> synchronously consumes the bonus slot again!
    quarterFeature.runVerb(otherTarget, 'quarter_claim', engine);
    client.emit('msg:quarter_claimed', { t: 'quarter_claimed', op: 'op-clm-1', lot: 1138, room: 1, status: 'settled', currants: 200000 });
    const afterClaim = _quarterState().slots;
    assert.equal(afterClaim.bonusUnlocked, 1);
    assert.equal(afterClaim.bonusUsed, 1);
    assert.equal(afterClaim.bonusRemaining, 0, 'bonusRemaining synchronously decremented on claim');
    assert.equal(afterClaim.canClaim.model, false);

    // Unblock pending fetch cleanly.
    unblockRefresh?.({ street: MODEL_BLOCK, lots: [], held: { lot: null, apartment: null, model: null }, holdings: [] });
    await settle();
  });

  it('updates cached holdings/slots and invalidates heldAt when a treehouse quarter_released settles on a treehouse block', async () => {
    const client = fakeRealtimeClient(42);
    const engine = mpEngine(modelStreet, client);
    const th1 = { street: TREE_BLOCK, lot: 1105, kind: 'treehouse', room: 0, paid: 2000, showName: true };
    const th2 = { street: TREE_BLOCK, lot: 1115, kind: 'treehouse', room: 1, paid: 2000, showName: true };
    const initialAnswer = {
      street: MODEL_BLOCK,
      lots: [],
      held: { lot: null, apartment: null, model: null, treehouse: th1 },
      holdings: [th1, th2],
      slots: {
        bonusUnlocked: 1,
        counts: { lot: 1, apartment: 0, treehouse: 2 },
        bonusUsed: 1,
        bonusRemaining: 0,
        tiers: [{ tier: 1, unlocked: true }, { tier: 2, unlocked: false }],
      },
      signKinds: ['lot', 'apartment', 'treehouse', 'model'],
      moves: true,
    };
    siteReply = (url) => {
      if (url.includes('listing')) return { day: 1, lots: [{ street: TREE_BLOCK, lot: 1125 }] };
      if (url.includes(TREE_BLOCK)) {
        return {
          ...initialAnswer,
          street: TREE_BLOCK,
          lots: [
            { lot: 1105, owner: { id: 42, name: 'Zad' }, room: 0, showName: true },
            { lot: 1115, owner: { id: 42, name: 'Zad' }, room: 1, showName: true },
          ],
        };
      }
      return initialAnswer;
    };

    // Prime quarter-feature cache (e.g. visited a Quarter block earlier).
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(modelStreet, engine);
    await settle();
    assert.equal(_quarterState().slots.bonusRemaining, 0);
    assert.equal(_quarterState().holdings.length, 2);

    // Move to the treehouse block!
    engine.street = treeStreet;
    engine.streetTsid = TREE_BLOCK;
    quarterFeature.onStreetClear?.(engine);
    quarterFeature.onStreetEnter(treeStreet, engine);
    treehouseFeature.restore?.(undefined, engine);
    treehouseFeature.onStreetEnter(treeStreet, engine);
    await settle();

    // Freeze subsequent fetches to verify synchronous update in BOTH quarter-feature and treehouse-feature.
    let unblock;
    siteReply = () => new Promise((resolve) => { unblock = resolve; });

    // Start selling treehouse lot 1115 via treehouseFeature.
    const thTarget1115 = [...engine.targets].find((t) => t.classId === 'treehouse_door' && t.state?.lot === 1115);
    assert.ok(thTarget1115, 'treehouse lot 1115 door exists');
    treehouseFeature.runVerb(thTarget1115, 'treehouse_sell', engine);
    assert.equal(client.sent.at(-1)?.t, 'quarter_release');

    const fetchesBeforeSettle = fetchCalls.length;
    client.emit('msg:quarter_released', { t: 'quarter_released', op: 'op-th-rel-1', lot: 1115, room: 1, status: 'settled', currants: 1600 });

    // Synchronously in quarter-feature: holding removed, slots recomputed!
    const qState = _quarterState();
    assert.equal(qState.holdings.length, 1, 'sold treehouse removed from quarter-feature holdings');
    assert.equal(qState.holdings[0].lot, 1105);
    assert.equal(qState.slots.counts.treehouse, 1);
    assert.equal(qState.slots.bonusUnlocked, 1);
    assert.equal(qState.slots.bonusUsed, 0);
    assert.equal(qState.slots.bonusRemaining, 1, 'bonus slot immediately freed in quarter-feature');
    assert.deepEqual(qState.slots.tiers.map((t) => t.unlocked), [true, false]);

    // And in treehouse-feature: stale treeSlots was cleared so a listed sale door immediately allows buying!
    const saleDoor = [...engine.targets].find((t) => t.classId === 'treehouse_door' && t.state?.lot === 1125 && t.state?.sale);
    if (saleDoor) {
      assert.equal(treehouseFeature.verbsFor(saleDoor, engine)[0].enabled, true, 'treehouse buy verb immediately enabled via freed slot');
    }

    // And calling getAbodeSlots(engine) triggers a fresh askHeld() because heldAt was invalidated!
    const refreshedSlots = getAbodeSlots(engine);
    assert.equal(refreshedSlots.bonusRemaining, 1);
    await Promise.resolve();
    assert.ok(fetchCalls.length > fetchesBeforeSettle, 'heldAt invalidated so askHeld fetches fresh holdings');

    unblock?.({ ...initialAnswer, holdings: [th1], slots: { bonusUnlocked: 1, counts: { lot: 1, apartment: 0, treehouse: 1 }, bonusUsed: 0, bonusRemaining: 1 } });
    await settle();
  });

  it('updates cached holdings/slots and invalidates heldAt when quarter_released settles off-block', async () => {
    const client = fakeRealtimeClient(42);
    const engine = mpEngine(modelStreet, client);
    const estate = { street: MODEL_BLOCK, lot: 1116, kind: 'model', room: 1, paid: 200000, showName: true };
    siteReply = () => ({
      street: MODEL_BLOCK,
      lots: [{ lot: 1116, owner: { id: 42, name: 'Zad' }, room: 1, showName: true }],
      held: { lot: null, apartment: null, model: estate },
      holdings: [estate],
      slots: {
        bonusUnlocked: 1,
        counts: { lot: 2, apartment: 0, treehouse: 0 },
        bonusUsed: 1,
        bonusRemaining: 0,
        tiers: [{ tier: 1, unlocked: true }, { tier: 2, unlocked: false }],
      },
    });

    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(modelStreet, engine);
    await settle();
    assert.equal(_quarterState().slots.bonusRemaining, 0);

    // Walk away to a non-Quarter street before settlement arrives.
    engine.street = { tsid: 'GCR100000000001' };
    engine.streetTsid = 'GCR100000000001';
    quarterFeature.onStreetClear?.(engine);

    const fetchesBefore = fetchCalls.length;
    siteReply = () => ({
      street: MODEL_BLOCK,
      lots: [],
      held: { lot: null, apartment: null, model: null },
      holdings: [],
      slots: { bonusUnlocked: 1, counts: { lot: 1, apartment: 0, treehouse: 0 }, bonusUsed: 0, bonusRemaining: 1 },
    });

    client.emit('msg:quarter_released', { t: 'quarter_released', op: 'op-off-1', lot: 1116, room: 1, status: 'settled', currants: 100000 });

    assert.equal(_quarterState().holdings.length, 0, 'matching holding removed off-block');
    assert.equal(_quarterState().slots.bonusRemaining, 1, 'slots recomputed synchronously off-block');
    assert.equal(_quarterState().slots.bonusUnlocked, 1, 'bonusUnlocked preserved off-block');

    // heldAt was invalidated to 0 so getAbodeSlots triggers askHeld immediately instead of waiting 60s.
    getAbodeSlots(engine);
    await Promise.resolve();
    assert.ok(fetchCalls.length > fetchesBefore, 'heldAt invalidated off-block so askHeld triggers');
    await settle();
  });
});
