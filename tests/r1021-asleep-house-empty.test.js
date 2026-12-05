/**
 * Report #1021 (iPhone, Your House): after a phone sleep the window waits on Play here ('asleep',
 * G1324). The player kept playing for 20 min, went home and into the house: no floor stacks, no machines.
 * #733 froze only the floor of the place the window slept in; machines are never drawn while
 * client.me is null. Both asserts below fail on main 233abe6ff46 (v0.94.0).
 * Run: node --test <this file>
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
const S = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const { createFeatureHost } = await import(`${S}/public/js/feature-host.js`);
const { createDroppedItemState } = await import(`${S}/public/js/world-items.js`);
const { dropsMpFeature } = await import(`${S}/public/js/features/drops-mp-feature.js?fresh=t1021`);
const { homeMachinesFeature } = await import(`${S}/public/js/features/home-machines-feature.js?fresh=t1021`);
const { Display, FakeEl, fakePixi } = await import(`${S}/tests/fake-scene.js`);

const TABLE = { items: { apple: { max: 40 } }, untradeable: {} };
const FLOOR = Array.from({ length: 16 }, (_, i) => ({ id: `drop-${(i + 1).toString(16).padStart(16, '0')}`, c: 'apple', n: 3, x: 100 + i * 40, y: 620, by: { id: 7, name: 'Owner' }, at: 1 }));
const settle = () => new Promise((r) => setTimeout(r, 30));

function fakeClient(street) {
  const h = {};
  return {
    state: 'online', street, me: { id: 7, name: 'Owner' }, sent: [],
    on(ev, fn) { (h[ev] ||= []).push(fn); return () => {}; },
    send(k, p) { this.sent.push([k, p]); return true; },
    emit(ev, m) { for (const fn of h[ev] || []) fn(m); },
    to(state, s = '') { this.street = s; this.state = state; if (state !== 'online') this.me = null; this.emit('state', { state }); },
  };
}

describe('#1021 own house entered while the window waits on Play here', () => {
  const client = fakeClient('HOUSE_7');
  let host;
  let room = 'interior';
  const engine = {
    mode: 'multiplayer', started: true, streetTsid: 'RH_HOME_INT', dropTsid: 'RH_HOME_INT', inv: {}, player: { x: 200, y: 680 },
    droppedItems: createDroppedItemState({ streets: {} }),
    query(hook, ...a) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'homeDropOrigin') return { owner: 7, room, floor: 0, houseX: 0, own: true };
      return host.query(hook, ...a);
    },
    collect: () => [], redrawDroppedStacks() {}, setData() {}, toast() {}, pushActivity() {}, playSound() {}, refreshPack() {}, save() {},
  };
  const shown = () => (host.query('sharedDroppedStacks', engine.streetTsid, engine) || []).length;
  const tick = () => dropsMpFeature.onTick(16, 0, engine);
  before(async () => {
    globalThis.document = { baseURI: 'https://groddle.localhost/' };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123', player: { id: 7 } };
    globalThis.fetch = async (url) => { const b = String(url).includes('trade-items.json') ? TABLE : { drops: [] }; return { status: 200, ok: true, headers: { get: () => null }, json: async () => b, text: async () => JSON.stringify(b) }; };
    host = createFeatureHost([dropsMpFeature]);
    dropsMpFeature.init(engine);
    tick(); await settle();
    client.emit('msg:ground_state', { street: 'HOUSE_7', stacks: FLOOR });
  });
  after(() => { for (const k of ['document', 'GRODDLE_MP_BOOT', 'fetch', 'groddleDrops']) delete globalThis[k]; });

  it('online in the house: 16 stacks', () => assert.equal(shown(), 16));
  it('slept on the home street, woke, walked back into the house: the floor is still drawn', () => {
    // She went out to the home street before the phone slept (the frozen floor is the street's).
    room = 'street'; engine.streetTsid = 'RH_HOME_EXT'; engine.dropTsid = 'RH_HOME_EXT';
    client.to('online', 'HOME_7');
    client.emit('msg:ground_state', { street: 'HOME_7', stacks: [] });
    client.to('asleep');
    room = 'interior'; engine.streetTsid = 'RH_HOME_INT'; engine.dropTsid = 'RH_HOME_INT';
    tick();
    assert.equal(shown(), 16, 'the house floor drew empty: only the place the window slept in is frozen');
  });
});

describe('#1021 machines while asleep (client.me null)', () => {
  const ROOM = 'GCR101Q98A12EHH';
  const saved = {};
  let fetches = [];
  let engine;
  before(() => {
    for (const k of ['document', 'fetch', 'GRODDLE_MP_BOOT', 'groddleHomeMachines', 'PIXI']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), body: new FakeEl('body'), head: new FakeEl('head'), getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123', player: { id: 5 } };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => { fetches.push(String(url)); return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ now: Date.now(), machines: [{ id: 'hm-00000000000000a1', class: 'blockmaker', place: 'mr:meadow', rx: 300, fuel: 10 }], placed: [], taken: [] }) }; };
    const client = { state: 'asleep', me: null, on() { return () => {}; }, send() { return true; } };
    const targets = new Set();
    engine = { mode: 'multiplayer', started: true, PIXI: { Sprite: Display, Graphics: Display }, entityLayer: new Display(), streetTsid: ROOM, platforms: [], inv: {},
      query: (h) => (h === 'realtimeClient' ? client : null), param: () => null, transientInstance: () => false, homeContext: () => ({ inHome: false }),
      setData() {}, toast() {}, register(t) { targets.add(t); return t; }, unregister(t) { targets.delete(t); }, targets };
    homeMachinesFeature._reset();
  });
  after(() => { homeMachinesFeature._reset(); for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; } });
  it('a machine place entered while asleep fetches and draws its machines', async () => {
    homeMachinesFeature.onTick(16, Date.now(), engine);
    await settle();
    homeMachinesFeature.onTick(16, Date.now(), engine);
    assert.ok(fetches.some((u) => u.includes('/machines')), 'no machine fetch at all: home-machines-feature returns while client.me is null');
    assert.equal(engine.targets.size, 1);
  });
});
