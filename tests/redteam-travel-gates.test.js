/**
 * Red-team security hardening tests for:
 * - BLOCKER-1: enterTesterLab and rideFromLab respect engine.travelGate (via: 'teleport'),
 *   and rideFromLab omits bypassFeatureGates so enterGate runs on public streets.
 * - LOW-1: neighbours-mp-feature visitBlock refuses home visits while carrying Contraband
 *   (engine.hasBuff('dont_get_caught')).
 *
 * Run: node --test tests/redteam-travel-gates.test.js
 */

import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy(
  { ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } },
  { get: (t, k) => (k in t ? t[k] : fakePixi[k]) },
);
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };

const docBefore = globalThis.document;
const body = new FakeEl('body');
const menu = new FakeEl('div');
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body,
  getElementById: (id) => (id === 'more-list' ? menu : null),
  querySelector: () => null,
};

const {
  TESTER_LAB_TSID,
  TESTER_LAB_WEIRD_ROOMS,
} = await import('../public/js/tester-lab.js?v=eeb6b6ee');
const { LAB_HOMES, MODEL_STREET } = await import('../public/js/model-home.js?v=2721a098');
const {
  enterLabHome,
  enterTesterLab,
  enterWeirdRoom,
  returnFromWeirdRoom,
  rideFromLab,
  testerLabFeature,
} = await import('../public/js/features/tester-lab-feature.js?v=107cf73f');
const { neighboursMpFeature } = await import('../public/js/features/neighbours-mp-feature.js?v=1c4fd368');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

function makeLabEngine({ streetTsid = 'GLI2V0UN7RD1T2J', gateResult = null, instanceHold = null } = {}) {
  const toasts = [];
  const entered = [];
  const gateCalls = [];
  const engine = {
    mode: 'multiplayer',
    streetTsid,
    street: { tsid: streetTsid, label: 'Test Street', hubId: '56', hubName: 'Groddle Forest' },
    player: { x: 100, y: 200 },
    instanceHold,
    param: () => null,
    query: () => null,
    transientInstance: () => false,
    setData() {},
    save() {},
    toast(msg) { toasts.push(msg); },
    pushActivity() {},
    playSound() {},
    travelGate(tsid, meta) {
      gateCalls.push({ tsid, meta });
      return typeof gateResult === 'function' ? gateResult(tsid, meta) : gateResult;
    },
    async enter(tsid, opts) {
      entered.push({ tsid, opts });
      engine.streetTsid = tsid;
      engine.street = { tsid };
      return true;
    },
  };
  return { engine, toasts, entered, gateCalls };
}

describe('BLOCKER-1: Testers\' Lab travelGate and enterGate enforcement', () => {
  const bootBefore = globalThis.GRODDLE_MP_BOOT;

  after(() => {
    if (bootBefore === undefined) delete globalThis.GRODDLE_MP_BOOT;
    else globalThis.GRODDLE_MP_BOOT = bootBefore;
    testerLabFeature._reset();
  });

  it('enterTesterLab blocks when travelGate refuses (dead/Hell, Pooped, Contraband, held instance, tutorial)', async () => {
    globalThis.GRODDLE_MP_BOOT = { testerPoints: 600, testerTier: 4 };
    const cases = [
      { label: 'Hell / dead', gate: { ok: false, msg: 'You are dead.' }, expectedToast: 'You are dead.' },
      { label: 'Pooped', gate: { ok: false, msg: 'You are too pooped to teleport.' }, expectedToast: 'You are too pooped to teleport.' },
      { label: 'Contraband smuggling', gate: { ok: false, msg: 'You cannot teleport while carrying contraband.' }, expectedToast: 'You cannot teleport while carrying contraband.' },
      { label: 'Held Quest Room / Race', gate: { ok: false, msg: 'Finish what you are doing first.' }, expectedToast: 'Finish what you are doing first.' },
      { label: 'Empty message fallback', gate: { ok: false }, expectedToast: 'You cannot travel right now.' },
    ];

    for (const tc of cases) {
      testerLabFeature._reset();
      const { engine, toasts, entered, gateCalls } = makeLabEngine({ gateResult: tc.gate });
      const ok = await enterTesterLab(engine);
      assert.equal(ok, false, `${tc.label}: enterTesterLab must return false`);
      assert.deepEqual(gateCalls, [{ tsid: TESTER_LAB_TSID, meta: { via: 'teleport' } }], `${tc.label}: must query travelGate with via: teleport`);
      assert.equal(entered.length, 0, `${tc.label}: must not call engine.enter`);
      assert.equal(engine.instanceHold, null, `${tc.label}: must not set instanceHold`);
      assert.equal(toasts[0], tc.expectedToast, `${tc.label}: must toast gate message`);
    }
  });

  it('enterTesterLab / returnFromWeirdRoom still returns from Lab side rooms (Weird Door and Lab Home)', async () => {
    globalThis.GRODDLE_MP_BOOT = { testerPoints: 600, testerTier: 4 };
    testerLabFeature._reset();
    let blockGate = false;
    const { engine, entered, gateCalls } = makeLabEngine({
      gateResult: () => (blockGate ? { ok: false, msg: 'Blocked' } : null),
    });

    // Enter Lab normally, then step into a Weird Door room.
    assert.equal(await enterTesterLab(engine), true);
    const weirdTsid = TESTER_LAB_WEIRD_ROOMS[0].tsid;
    assert.equal(await enterWeirdRoom(engine, weirdTsid), true);
    assert.equal(engine.streetTsid, weirdTsid);

    // Returning from Weird Door skips travelGate because inSideRoom(engine) is true.
    gateCalls.length = 0;
    entered.length = 0;
    blockGate = true;
    assert.equal(await returnFromWeirdRoom(engine), true);
    assert.equal(gateCalls.length, 0, 'returning from Weird Door must not be blocked by travelGate');
    assert.equal(engine.streetTsid, TESTER_LAB_TSID);

    // Step into a Lab Home and return: also allowed because inSideRoom(engine) is true.
    const labHomeTsid = LAB_HOMES[0].tsid;
    assert.equal(await enterLabHome(engine, labHomeTsid), true);
    assert.equal(engine.streetTsid, labHomeTsid);
    gateCalls.length = 0;
    assert.equal(await enterTesterLab(engine), true);
    assert.equal(gateCalls.length, 0, 'returning from Lab Home must not be blocked by travelGate');
    assert.equal(engine.streetTsid, TESTER_LAB_TSID);
  });

  it('rideFromLab checks travelGate before clearing instanceHold and refuses cleanly when blocked', async () => {
    globalThis.GRODDLE_MP_BOOT = { testerPoints: 600, testerTier: 4 };
    testerLabFeature._reset();
    const { engine, toasts, entered, gateCalls } = makeLabEngine({
      streetTsid: TESTER_LAB_TSID,
      instanceHold: 'tester_lab',
      gateResult: { ok: false, msg: 'Cannot ride right now.' },
    });

    const ok = await rideFromLab(engine, { tsid: MODEL_STREET.tsid, x: 100, y: 200 });
    assert.equal(ok, false);
    assert.deepEqual(gateCalls, [{ tsid: MODEL_STREET.tsid, meta: { via: 'teleport' } }]);
    assert.equal(engine.instanceHold, 'tester_lab', 'instanceHold must stay intact when travelGate refuses');
    assert.equal(entered.length, 0, 'engine.enter must not be called when travelGate refuses');
    assert.equal(toasts[0], 'Cannot ride right now.');
  });

  it('rideFromLab omits bypassFeatureGates on engine.enter so enterGate runs on public streets', async () => {
    globalThis.GRODDLE_MP_BOOT = { testerPoints: 600, testerTier: 4 };
    testerLabFeature._reset();
    const { engine, entered, gateCalls } = makeLabEngine({
      streetTsid: TESTER_LAB_TSID,
      instanceHold: 'tester_lab',
      gateResult: null,
    });

    const ok = await rideFromLab(engine, { tsid: MODEL_STREET.tsid, x: 120, y: 340 });
    assert.equal(ok, true);
    assert.deepEqual(gateCalls, [{ tsid: MODEL_STREET.tsid, meta: { via: 'teleport' } }]);
    assert.equal(entered.length, 1);
    assert.equal(entered[0].tsid, MODEL_STREET.tsid);
    assert.equal(entered[0].opts.spawnX, 120);
    assert.equal(entered[0].opts.spawnY, 340);
    assert.equal(entered[0].opts.teleport, true);
    assert.equal('bypassFeatureGates' in entered[0].opts, false, 'rideFromLab must NOT set bypassFeatureGates');
    assert.equal(engine.instanceHold, null);
  });
});

describe('LOW-1: neighbours-mp-feature visitBlock refuses home visits while carrying Contraband', () => {
  const before = {
    fetch: globalThis.fetch,
    boot: globalThis.GRODDLE_MP_BOOT,
    buddies: globalThis.groddleBuddies,
  };

  after(() => {
    globalThis.fetch = before.fetch;
    for (const [k, v] of [['GRODDLE_MP_BOOT', before.boot], ['groddleBuddies', before.buddies]]) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('blocks visitHome when engine.hasBuff("dont_get_caught") is true and does not fetch the home', async () => {
    globalThis.GRODDLE_MP_BOOT = {
      api: 'https://groddle.localhost/wp-json/groddle/v1/',
      nonce: 'n',
      player: { id: 5, name: 'Me' },
    };
    globalThis.groddleBuddies = { list: () => [] };

    const homeFetches = [];
    const ok = (body) => ({ ok: true, status: 200, json: async () => body });
    globalThis.fetch = async (url) => {
      const full = String(url);
      if (full.includes('/homes/7')) homeFetches.push(full);
      if (full.includes('/homes/visitors')) return ok({ allow: false, can: { ok: true } });
      return ok({ given: [], received: [], hasHouse: true, hasApartment: false });
    };

    const client = {
      state: 'online',
      me: { id: 5, name: 'Me' },
      on: () => () => {},
      send: () => true,
    };
    const toasts = [];
    let carryingContraband = true;
    const engine = new Proxy({
      mode: 'multiplayer',
      started: true,
      streetTsid: 'GLI2V0UN7RD1T2J',
      player: { x: 200, y: 500 },
      PIXI: testPixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      inv: {},
      hasBuff: (id) => id === 'dont_get_caught' && carryingContraband,
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      homeContext: () => ({ inHome: false }),
      homeOwned: () => true,
      transientInstance: () => false,
      setData() {},
      toast: (t) => toasts.push(t),
      pushActivity() {},
      playSound() {},
      register: (t) => t,
      unregister() {},
      redrawDroppedStacks() {},
      param: () => null,
      save() {},
      streetSlot: () => ({}),
    }, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });

    neighboursMpFeature.onTick(16, 0, engine);
    await new Promise((r) => setTimeout(r, 10));
    const session = globalThis.groddleNeighbours;
    assert.ok(session, 'multiplayer neighbours session must initialize');

    const blocked = await session.visitHome(7, { name: 'Ada' });
    assert.equal(blocked, false, 'visitHome must refuse when carrying contraband');
    assert.equal(homeFetches.length, 0, 'must not fetch target home when blocked by contraband');
    assert.ok(
      toasts.some((m) => /contraband/i.test(String(m))),
      `expected contraband refusal toast, got: ${JSON.stringify(toasts)}`,
    );

    // Also blocks visitApartment while carrying contraband.
    toasts.length = 0;
    const aptBlocked = await session.visitApartment(7, { name: 'Ada', door: '240 Gregarious Towers' });
    assert.equal(aptBlocked, false, 'visitApartment must refuse when carrying contraband');
    assert.equal(homeFetches.length, 0, 'must not fetch apartment when blocked by contraband');
    assert.ok(
      toasts.some((m) => /contraband/i.test(String(m))),
      `expected contraband refusal toast for apartment, got: ${JSON.stringify(toasts)}`,
    );

    // Once contraband buff clears, visitHome passes visitBlock and attempts to fetch the home.
    carryingContraband = false;
    toasts.length = 0;
    await session.visitHome(7, { name: 'Ada' });
    assert.equal(homeFetches.length, 1, 'visitHome should fetch target home once contraband is gone');
  });
});
