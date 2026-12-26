/**
 * W14 (security / dupe bug via #1655 follow-up):
 * - Putting `bag_greeter_badge` into a house cabinet while `greeters-feature.js` `syncBadge()`
 *   only counted `engine.inv` minted a duplicate 16-slot Greeter Badge on next sync/reload.
 * - Fix:
 *   1. `cabinetRefusal` / `metaOf` refuse putting `bag_greeter_badge` (no takeable include,
 *      bag_furniture_cabinet.js:441) and soulbound `greeter_twig` into cabinets, while normal
 *      bags (`bag_generic`, `bag_bigger_green`) still behave identically and Storage Display Box
 *      display-only for `greeter_twig` (#996) stays intact.
 *   2. Taking a legacy `bag_greeter_badge` (or `greeter_twig`) OUT of a cabinet still works cleanly.
 *   3. `syncBadge()` counts `bag_greeter_badge` across BOTH `engine.inv` AND owned storage
 *      (`storedStacksOf` across home cabinets/display boxes + Moving Boxes, and `homeItemsHeld`),
 *      so an already-stored badge never mints a duplicate in `engine.inv`, while unrelated bags
 *      stored in cabinets never suppress granting a legitimate badge.
 *   4. If an opted-out player later takes a legacy `bag_greeter_badge` out of a cabinet into their
 *      pack, `greetersFeature.onTick` removes the stale badge while preserving its unpacked items.
 *
 * Run: node --test tests/greeter-badge-cabinet-dupe-w14.test.js
 */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import '../public/js/features/index.js?v=00588f96';
import { BADGE, TWIG } from '../public/js/greeters.js?v=4e79254e';
import { greetersFeature } from '../public/js/features/greeters-feature.js?v=62d6ef98';
import { depositChoices, metaOf } from '../public/js/features/home-storage-feature.js?v=cdb1ac5c';
import {
  STORAGE_TEXT,
  cabinetPut,
  cabinetRefusal,
  cabinetTake,
  homeHeldCounts,
  normalizeContents,
} from '../public/js/home-storage.js?v=3228dfcb';

function fakeClient() {
  const listeners = new Map();
  const sent = [];
  return {
    state: 'online',
    me: { id: 7 },
    sent,
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      return () => listeners.get(type)?.delete(fn);
    },
    send(t, payload = {}) {
      if (this.state !== 'online') return false;
      sent.push({ t, ...payload });
      return true;
    },
    emit(type, msg) {
      for (const fn of listeners.get(type) || []) fn(msg);
    },
  };
}

function fakeEngine(inv = {}, { hooks = {}, collect = null } = {}) {
  const calls = { saves: 0, refreshes: 0, toasts: [], activity: [], prompts: [], data: {} };
  const engine = {
    mode: 'multiplayer',
    started: true,
    inv,
    calls,
    streetTsid: 'GA5101HF7F429V5',
    player: { x: 300, y: -90 },
    prompt(opts) { calls.prompts.push(opts); return ''; },
    removePrompt() {},
    toast(text) { calls.toasts.push(text); },
    pushActivity(text) { calls.activity.push(text); },
    setData(k, v) { calls.data[k] = v; },
    save() { calls.saves += 1; },
    refreshPack() { calls.refreshes += 1; },
    transientInstance: () => false,
    homeContext: () => ({ inHome: false }),
    query(name, ...args) {
      if (typeof hooks[name] === 'function') return hooks[name](...args);
      return hooks[name] ?? null;
    },
  };
  if (collect) engine.collect = collect;
  return engine;
}

function fakeSite(state = {}) {
  const base = {
    opted: true,
    graduated: true,
    trainee: false,
    great: 3,
    meh: 0,
    eligible: true,
    why: '',
    text: '',
    level: 12,
    need: 10,
    barredUntil: 0,
  };
  let now = { ...base, ...state };
  return {
    set(next) { now = { ...base, ...next }; },
    async greeterState() { return { ...now }; },
    async optInGreeter() { now = { ...now, opted: true }; return { ...now }; },
    async optOutGreeter() { now = { ...now, opted: false, trainee: false }; return { ...now }; },
    async greet() { return { status: 'recorded' }; },
  };
}

beforeEach(() => greetersFeature._reset());
afterEach(() => greetersFeature._reset());

describe('W14 / #1682: cabinets refuse Greeter Badge (legacy copies still come out) while allowing Greeter Twig', () => {
  it('cabinetRefusal refuses bag_greeter_badge with or without metaOf', () => {
    assert.deepEqual(cabinetRefusal(BADGE), { reason: 'cant', msg: STORAGE_TEXT.cantGoIn }, 'badge without meta');
    assert.equal(metaOf(BADGE).noCabinet, true, 'badge metaOf.noCabinet');
    assert.deepEqual(cabinetRefusal(BADGE, metaOf(BADGE)), { reason: 'cant', msg: STORAGE_TEXT.cantGoIn }, 'badge with metaOf');
    assert.deepEqual(
      cabinetRefusal(BADGE, metaOf(BADGE), 'bag_furniture_cabinet'),
      { reason: 'cant', msg: STORAGE_TEXT.cantGoIn },
      'badge in standard cabinet',
    );
  });

  it('#1682: greeter_twig is allowed to store and retrieve in standard cabinets (matching Glitch takeable.js)', () => {
    assert.equal(metaOf(TWIG).noCabinet, false, 'twig metaOf.noCabinet');
    assert.equal(cabinetRefusal(TWIG), null, 'twig without meta');
    assert.equal(cabinetRefusal(TWIG, metaOf(TWIG), 'bag_furniture_cabinet'), null, 'twig in standard cabinet');
    const slots = normalizeContents('bag_furniture_cabinet', []);
    assert.equal(cabinetPut(slots, TWIG, 1), 1);
    assert.deepEqual(cabinetTake(slots, TWIG, 1, { slot: 0 }), { taken: 1, points: [] });
    assert.equal(slots[0], null);
  });

  it('normal bags (bag_generic, bag_bigger_green) are still accepted by cabinets and round-trip whole', () => {
    for (const cls of ['bag_generic', 'bag_bigger_green']) {
      assert.equal(metaOf(cls).noCabinet, false, `${cls} metaOf.noCabinet`);
      assert.equal(cabinetRefusal(cls, metaOf(cls), 'bag_furniture_cabinet'), null, `${cls} allowed`);
      const slots = normalizeContents('bag_furniture_cabinet', []);
      const held = [{ classTsid: 'apple', count: 5 }];
      assert.equal(cabinetPut(slots, cls, 1, { contents: held, name: 'My Bag' }), 1);
      const out = cabinetTake(slots, cls, 1, { slot: 0 });
      assert.deepEqual(out, { taken: 1, points: [], contents: held, name: 'My Bag' });
      assert.equal(slots[0], null);
    }
  });

  it('a legacy bag_greeter_badge already in a cabinet can still be taken OUT cleanly with its contents', () => {
    const held = [{ classTsid: 'spinach', count: 5 }, { classTsid: 'fruity_juice', count: 5 }];
    const slots = normalizeContents('bag_furniture_cabinet', [
      { classTsid: BADGE, count: 1, contents: held },
    ]);
    assert.deepEqual(slots[0], { classTsid: BADGE, count: 1, contents: held });
    const out = cabinetTake(slots, BADGE, 1, { slot: 0 });
    assert.deepEqual(out, { taken: 1, points: [], contents: held });
    assert.equal(slots[0], null);
  });

  it('empty legacy bag_greeter_badge and greeter_twig in a cabinet can still be taken OUT cleanly', () => {
    const slots = normalizeContents('bag_furniture_smallcabinet', [
      { classTsid: BADGE, count: 1 },
      { classTsid: TWIG, count: 1 },
    ]);
    assert.deepEqual(cabinetTake(slots, BADGE, 1, { slot: 0 }), { taken: 1, points: [] });
    assert.deepEqual(cabinetTake(slots, TWIG, 1, { slot: 1 }), { taken: 1, points: [] });
    assert.equal(slots[0], null);
    assert.equal(slots[1], null);
  });

  it('#996 display-only SDB rule for greeter_twig is preserved (metaOf.blocked stays false)', () => {
    assert.equal(metaOf(TWIG).blocked, false);
    const choices = depositChoices({ inv: { [TWIG]: 1, [BADGE]: 1 }, mode: 'multiplayer' }, { id: 1, classTsid: 'bag_furniture_sdb' });
    assert.deepEqual(choices.map((c) => c.cls), [TWIG], 'twig still allowed in SDB for display only, badge refused as a bag');
  });
});

describe('W14: syncBadge never mints a duplicate Greeter Badge when one is in storage', () => {
  it('does not mint a second badge when one is already in a cabinet (via collect storedStacksOf)', async () => {
    const cabinetSlot = { classTsid: BADGE, count: 1, contents: [{ classTsid: 'spinach', count: 5 }] };
    const engine = fakeEngine({}, {
      collect: (hook, cls) => (hook === 'storedStacksOf' && cls === BADGE ? [cabinetSlot] : []),
    });
    const s = greetersFeature._session(engine, fakeClient(), { account: fakeSite({ opted: true }) });
    await s.load();
    assert.equal(engine.inv[BADGE] || 0, 0, 'no duplicate badge minted in engine.inv');
  });

  it('does not mint a second badge when one is already in a cabinet (via homeItemsHeld)', async () => {
    const decors = [{ placed: [{ id: 1, classTsid: 'bag_furniture_cabinet', contents: [{ classTsid: BADGE, count: 1 }] }] }];
    const engine = fakeEngine({}, {
      hooks: { homeItemsHeld: () => homeHeldCounts(decors) },
    });
    const s = greetersFeature._session(engine, fakeClient(), { account: fakeSite({ opted: true }) });
    await s.load();
    assert.equal(engine.inv[BADGE] || 0, 0, 'no duplicate badge minted when homeItemsHeld reports one');
  });

  it('does not mint a second badge when one is in a packed Moving Box (storedStacksOf)', async () => {
    const engine = fakeEngine({}, {
      hooks: {
        storedStacksOf: (cls) => (cls === BADGE ? [{ classTsid: BADGE, count: 1 }] : []),
      },
    });
    const s = greetersFeature._session(engine, fakeClient(), { account: fakeSite({ opted: true }) });
    await s.load();
    assert.equal(engine.inv[BADGE] || 0, 0, 'no duplicate badge minted when Moving Box holds one');
  });

  it('still grants a badge when cabinets hold unrelated bags (e.g. bag_generic with apples)', async () => {
    // homes-feature storedStacksOf returns all stored bags that have contents so callers can inspect nested stacks.
    const unrelatedBag = { classTsid: 'bag_generic', count: 1, contents: [{ classTsid: 'apple', count: 10 }] };
    const engine = fakeEngine({}, {
      collect: (hook) => (hook === 'storedStacksOf' ? [unrelatedBag] : []),
      hooks: { homeItemsHeld: () => ({ bag_generic: 1, apple: 10 }) },
    });
    const s = greetersFeature._session(engine, fakeClient(), { account: fakeSite({ opted: true }) });
    await s.load();
    assert.equal(engine.inv[BADGE], 1, 'unrelated cabinet bags never suppress granting a legitimate badge');
  });

  it('opting out and later taking a legacy badge out of a cabinet removes the stale badge on tick without losing unpacked items', async () => {
    const cabinet = normalizeContents('bag_furniture_cabinet', [
      { classTsid: BADGE, count: 1, contents: [{ classTsid: 'spinach', count: 5 }] },
    ]);
    const engine = fakeEngine({}, {
      collect: (hook) => (hook === 'storedStacksOf' ? cabinet.filter(Boolean) : []),
    });
    const site = fakeSite({ opted: true });
    const s = greetersFeature._session(engine, fakeClient(), { account: site });
    await s.load();
    assert.equal(engine.inv[BADGE] || 0, 0);

    await s.optOut();
    assert.equal(s.state.opted, false);

    // Player later takes the legacy badge out of the cabinet into their pack (its contents enter engine.inv).
    const out = cabinetTake(cabinet, BADGE, 1, { slot: 0 });
    assert.equal(out.taken, 1);
    engine.inv[BADGE] = (engine.inv[BADGE] || 0) + 1;
    for (const item of out.contents) engine.inv[item.classTsid] = (engine.inv[item.classTsid] || 0) + item.count;

    greetersFeature.onTick(16, Date.now(), engine);
    assert.equal(engine.inv[BADGE] || 0, 0, 'stale badge removed after leaving cabinet');
    assert.equal(engine.inv.spinach, 5, 'items that were inside the legacy badge are safely preserved');
  });
});
