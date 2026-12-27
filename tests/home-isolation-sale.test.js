/**
 * Homes a player holds are separate (Austin 2026-12-26: "Every house needs a unique key and spaces. Doing something
 * in one house shouldn't affect the other house"). What the two-browser run of 2026-12-26 found
 * (research/sessions/2026-12-26/home-isolation): each of these failed when it was written.
 *
 * Run: node --test tests/home-isolation-sale.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };

const root = join(import.meta.dirname, '..');
const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const TREES = 'GTRDW1100BLOCK1'; // Doon Way Treehouses, 1100 block

// The site: what the owner holds, as GET groddle/v1/quarter/<street> says it after the sale.
let site = () => ({});
const fetchBefore = globalThis.fetch;
globalThis.fetch = async (url) => {
  if (String(url).includes('/groddle/v1/')) {
    const data = site(String(url));
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => data, text: async () => JSON.stringify(data) };
  }
  try {
    const body = readFileSync(join(root, 'public', String(url).split('?')[0].replace(/^.*?assets\//, 'assets/')), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
  } catch {
    return { ok: false, status: 404, json: async () => null, text: async () => '' };
  }
};

/** A module under the cache key the game's own files load it by, so this is the same instance. */
const keyed = (from, name) => {
  const src = readFileSync(join(root, 'public/js', from), 'utf8');
  const m = new RegExp(`${name.replace(/[.]/g, '\\.')}\\?v=[0-9a-f]+`).exec(src);
  assert.ok(m, `${from} imports ${name}`);
  return m[0];
};
const { quarterFeature, _resetQuarter } = await import(`../public/js/features/${keyed('features/index.js', 'quarter-feature.js')}`);
const { homesFeature, treehouseGiveBack } = await import(`../public/js/features/${keyed('features/index.js', 'homes-feature.js')}`);
const { treehouseFeature, resetTreehouseForTests } = await import(`../public/js/features/${keyed('features/index.js', 'treehouse-feature.js')}`);
const { homeSaleLines } = await import(`../public/js/${keyed('features/quarter-feature.js', 'home-sale.js')}`);

after(() => {
  globalThis.fetch = fetchBefore;
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

/** The realtime client: `owed` keeps the handlers for what the server still owes this page (realtime-client.js owed). */
function fakeClient() {
  const on = {};
  const owed = {};
  return {
    me: { id: 9 },
    sent: [],
    on(kind, fn) { (on[kind] ||= []).push(fn); return () => {}; },
    owed(kind, fn) { (owed[kind] ||= []).push(fn); return () => {}; },
    emote() {},
    send(kind, payload = {}) { this.sent.push({ t: kind, ...payload }); return true; },
    give(kind, msg) { for (const fn of owed[kind] || []) fn(msg); },
  };
}

function page(tsid, client = null) {
  const street = JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
  const decoViews = new Map();
  for (const d of street.layers.flatMap((l) => l.decos)) {
    const v = new Display();
    Object.assign(v, { x: d.x - street.bounds.l, y: d.y - street.bounds.t });
    decoViews.set(d.id, v);
  }
  const packed = [];
  const slots = {};
  const base = {
    PIXI: testPixi, mode: client ? 'multiplayer' : 'solo', started: true, entityLayer: new Display(), fxLayer: new Display(), decoViews, street, streetTsid: tsid,
    pc: { name: 'Ur', currants: 100000 }, inv: {}, player: { x: 0, y: 620 }, packed, slots,
    param: () => null, save() {}, setData() {}, toast() {}, playSound() {}, pushActivity() {}, updateHud() {},
    homeContext: () => ({ owned: true, style: 'meadow', inHome: false }), homeOwned: () => true,
    register: (t) => t, unregister() {},
    streetSlot: (id, street2) => ((slots[street2] ||= {})[id] ||= {}),
    droppedItems: { version: 1, nextId: 9, streets: {} },
    query: (hook, ...args) => {
      if (hook === 'realtimeClient') return client;
      if (hook === 'ledgerReceipt') return true;
      if (hook === 'movingBoxPack') { if (!args[0].dryRun) packed.push(...args[0].stacks); return [{ items: args[0].stacks }]; }
      if (hook === 'treehouseGiveBack') return treehouseGiveBack(args[0], args[1]);
      return null;
    },
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

const chair = (id) => ({ id, classTsid: 'furniture_chair', slot: 'floor', x: 400, y: 620, upgradeId: '' });
const two = (kind) => ({ decor: { storage: {} }, [kind]: { placed: [chair(1)] }, [`${kind}Rooms`]: { 1: { placed: [chair(5)] } } });
const placed = (kind, n) => (homesFeature._state().roomParts(kind, n)?.decor?.placed || []).map((p) => p.id);
const settle = () => new Promise((r) => setTimeout(r, 20));

beforeEach(() => {
  _resetQuarter();
  resetTreehouseForTests?.();
  homesFeature.restore(undefined, page(GT2));
});

describe('a home sold while the page misses the answer (a reload, a dropped socket)', () => {
  // The site has let the home go and paid for it. Its things must come back with that owed answer: left in the save
  // under the freed room number they are out of reach, and the next home bought gets that number and all of them.
  it('an apartment: its furniture is packed when the owed answer comes', async () => {
    const client = fakeClient();
    const engine = page(GT2, client);
    site = () => ({ street: GT2, lots: [], held: { lot: null, apartment: { street: GT2, lot: 210, paid: 1500 }, treehouse: null }, holdings: [{ street: GT2, lot: 210, kind: 'apartment', room: 0, paid: 1500 }] });
    homesFeature.restore(two('apartment'), engine);
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    await settle();
    client.give('quarter_released', { t: 'quarter_released', op: 'q-1', street: GT2, lot: 240, room: 1, status: 'settled', currants: 1200 });
    await settle();
    assert.deepEqual(placed('apartment', 0), [1], 'the home still held keeps its own');
    assert.deepEqual(placed('apartment', 1), [], 'nothing is left in the room of the home that was sold');
    assert.equal(homesFeature._state().houseDecor.storage.furniture_chair, 1, 'its chair is in the Furniture tab');
  });

  it('a treehouse the same way', async () => {
    const client = fakeClient();
    const engine = page(TREES, client);
    site = () => ({ street: TREES, lots: [], held: { lot: null, apartment: null, treehouse: { street: TREES, lot: 1115, paid: 2000 } }, holdings: [{ street: TREES, lot: 1115, kind: 'treehouse', room: 0, paid: 2000 }] });
    homesFeature.restore(two('treehouse'), engine);
    treehouseFeature.restore?.(undefined, engine);
    treehouseFeature.onStreetEnter(engine.street, engine);
    await settle();
    client.give('quarter_released', { t: 'quarter_released', op: 'q-2', street: TREES, lot: 1125, room: 1, status: 'settled', currants: 1600 });
    await settle();
    assert.deepEqual(placed('treehouse', 0), [1]);
    assert.deepEqual(placed('treehouse', 1), [], 'nothing is left in the room of the home that was sold');
  });
});

describe('the next home with a sold one\'s room number', () => {
  it('an apartment starts without the old one\'s brightness, radio choice and saved layouts (its walls stay: the sale says so)', () => {
    const engine = page(GT2);
    homesFeature.restore({ decor: { storage: {}, houseRadio: { owned: true, count: 1 } }, apartment: { placed: [chair(1)] }, apartmentRooms: { 1: { placed: [chair(5)], bulb: 0.25, houseRadio: { owned: true, on: true, pick: 'where' }, layouts: [{ name: 'Layout 1', rows: { 5: { x: 400, y: 620 } } }] } } }, engine);
    assert.equal(homesFeature._state().roomParts('apartment', 1).decor.bulb, 0.25);
    assert.equal(homesFeature.homeApartmentGiveBack(engine, { room: 1, street: GT2 }).ok, true);
    const left = homesFeature._state().roomParts('apartment', 1)?.decor || {};
    assert.deepEqual({ bulb: left.bulb ?? true, radioOn: left.houseRadio?.pick === 'where', layouts: (left.layouts || []).filter(Boolean).length }, { bulb: true, radioOn: false, layouts: 0 });
  });
});

describe('animals in a home that is sold', () => {
  it('are packed, or the question before the sale says they go', () => {
    for (const kind of ['apartment', 'treehouse']) {
      const engine = page(kind === 'apartment' ? GT2 : TREES);
      homesFeature.restore(two(kind), engine);
      const key = kind === 'apartment' ? 'RH_HOME_APT_1' : 'RH_HOME_TREE_1';
      engine.slots[key] = { 'animal-husbandry': { animals: [{ id: 'a1', classId: 'npc_piggy', x: 400 }], seq: 1 } };
      if (kind === 'apartment') homesFeature.homeApartmentGiveBack(engine, { room: 1, street: GT2 });
      else treehouseGiveBack(engine, { room: 1 });
      const back = engine.packed.some((s) => /piggy|piglet/.test(s.classTsid)) || (engine.slots[key]['animal-husbandry'].animals || []).length > 0;
      assert.ok(back || /animal/i.test(homeSaleLines(kind).join(' ')), `${kind}: the Piggy is gone and nothing said so`);
    }
  });
});

describe('Play where I am on a House Radio', () => {
  it('is heard in the home it stands in whichever home was visited last', async () => {
    const engine = page(GT2);
    const radio = { id: 3, classTsid: 'furniture_house_radio', slot: 'floor', x: 500, y: 620, upgradeId: '' };
    const save = { decor: { storage: {}, houseRadio: { owned: true, count: 1, on: false } }, apartment: { placed: [chair(1)] }, apartmentRooms: { 1: { placed: [radio], houseRadio: { owned: true, on: true, pick: 'where' } } } };
    homesFeature.restore({ ...save, apartmentAt: { street: GT2, lot: 240, room: 1, label: '240', hall: 'x' } }, engine);
    assert.equal(homesFeature.homeRadioWhereOn(), true, 'the apartment with the radio was the last one shown');
    homesFeature.restore(save, engine);
    assert.equal(homesFeature.homeRadioWhereOn(), true, 'the other apartment was');
  });
});
