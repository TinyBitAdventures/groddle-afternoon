/**
 * A home sold whose answer the page missed, and the number it leaves behind (found by tests/home-isolation-sale.test.js,
 * 2026-12-26): its things are packed once, only from a home no longer held, wherever the player stands; and a home bought
 * never has an old one's things in it. features/quarter-feature.js, features/treehouse-feature.js.
 *
 * Run: node --test tests/home-sale-missed.test.js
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

const hold = (...rows) => ({ street: GT2, lots: [], held: { lot: null, apartment: null, treehouse: null }, holdings: rows });
const apt = (room, lot) => ({ street: GT2, lot, kind: 'apartment', room, paid: 1500 });
const chairs = () => homesFeature._state().houseDecor.storage.furniture_chair || 0;
async function start(tsid, save, rows) {
  const client = fakeClient();
  const engine = page(tsid, client);
  site = () => hold(...rows);
  homesFeature.restore(save, engine);
  quarterFeature.restore(undefined, engine);
  quarterFeature.onStreetEnter(engine.street, engine);
  await settle();
  return { client, engine };
}
const released = (more) => ({ t: 'quarter_released', op: 'q-1', lot: 240, status: 'settled', currants: 1200, ...more });

describe('a give-up heard of late', () => {
  it('a number another home has since taken is not touched', async () => {
    const { client } = await start(GT2, two('apartment'), [apt(0, 210), apt(1, 220)]);
    client.give('quarter_released', released({ room: 1 }));
    await settle();
    assert.deepEqual([placed('apartment', 0), placed('apartment', 1), chairs()], [[1], [5], 0]);
  });

  it('heard twice, packed once', async () => {
    const { client } = await start(GT2, two('apartment'), [apt(0, 210)]);
    for (let i = 0; i < 3; i += 1) client.give('quarter_released', released({ room: 1 }));
    await settle();
    client.give('quarter_released', released({ room: 1 }));
    await settle();
    assert.deepEqual([placed('apartment', 0), chairs()], [[1], 1]);
  });

  it('a treehouse sold is packed though you stand on a tower floor by then', async () => {
    const { client } = await start(GT2, two('treehouse'), [{ street: TREES, lot: 1115, kind: 'treehouse', room: 0, paid: 2000 }]);
    client.give('quarter_released', released({ lot: 1125, room: 1 }));
    await settle();
    assert.deepEqual([placed('treehouse', 0), placed('treehouse', 1), chairs()], [[1], [], 1]);
  });

  it('a Bottletree apartment\'s cellar comes back too, though the answer does not say which kind it was', async () => {
    const cellar = { yard: 'bog_cellar', items: [{ id: 1, protoClass: 'proto_crop_garden_small', rx: 900, placedAt: 0, wear: 0 }], nextId: 2, gardens: { 1: { cols: 1, rows: 1, gardenType: 'default', plots: { '1-1': { state: 'crop', seed: 'seed_spinach', ripeAt: 1 } } } } };
    const save = two('apartment');
    save.apartmentRooms[1].bogCellar = cellar;
    const { client, engine } = await start(GT2, save, [apt(0, 210)]);
    client.give('quarter_released', released({ lot: 303, room: 1 }));
    await settle();
    assert.equal(chairs(), 1);
    assert.ok(engine.packed.some((r) => /spinach/.test(r.classTsid)), JSON.stringify(engine.packed));
  });

  it('the site out of reach: nothing is packed on a guess, and homes-feature is told when it is known', async () => {
    const { client, engine } = await start(GT2, two('apartment'), [apt(0, 210)]);
    const good = site;
    site = () => { throw new Error('offline'); };
    client.give('quarter_released', released({ room: 1 }));
    await settle();
    assert.deepEqual([placed('apartment', 1), chairs()], [[5], 0]);
    assert.equal(quarterFeature.homeRoomsHeld(engine), null);
    site = good;
    quarterFeature.homeRoomsChanged(engine);
    quarterFeature.homeRoomsHeld(engine);
    await settle();
    assert.deepEqual(quarterFeature.homeRoomsHeld(engine), [{ kind: 'apartment', room: 0, street: GT2, lot: 210 }]);
  });

  it('a list that names no homes is not a list: null, so nothing is packed', async () => {
    const { engine } = await start(GT2, two('apartment'), []);
    site = () => ({ street: GT2, lots: [], held: { lot: null, apartment: null } });
    quarterFeature.homeRoomsChanged(engine);
    quarterFeature.homeRoomsHeld(engine);
    await settle();
    assert.equal(quarterFeature.homeRoomsHeld(engine), null);
  });
});

describe('a home bought', () => {
  it('what an old one left under its number is packed before the claim is sent', async () => {
    const { client, engine } = await start(GT2, { decor: { storage: {} }, apartment: { placed: [chair(1)] } }, []);
    assert.deepEqual(placed('apartment', 0), [1]);
    engine.scriptedDialogue = (o) => o.onComplete();
    quarterFeature.runVerb({ quarterLot: 240 }, 'quarter_claim', engine);
    assert.deepEqual(client.sent.filter((m) => m.t === 'quarter_claim'), [{ t: 'quarter_claim', lot: 240 }]);
    assert.deepEqual([placed('apartment', 0), chairs()], [[], 1]);
    assert.equal(quarterFeature.homeRoomsHeld(engine), null, 'not known while the claim is on its way');
  });
});

describe('what a late answer says', () => {
  const claimed = (more) => ({ t: 'quarter_claimed', op: 'q-9', status: 'settled', currants: 1500, ...more });
  async function hears(kind, msg, rows, { fail = false, at = GT2 } = {}) {
    _resetQuarter();
    const { client, engine } = await start(at, { decor: { storage: {} } }, rows);
    const said = [];
    engine.toast = (t) => said.push(t);
    if (fail) site = () => { throw new Error('offline'); };
    client.give(kind, msg);
    await settle();
    return said;
  }

  it('a home bought: its own address in its own kind\'s words, wherever you stand', async () => {
    const MODEL = 'GQRAM1100BLOCK1';
    assert.deepEqual(await hears('quarter_claimed', claimed({ lot: 1116, room: 1, currants: 200000 }), [{ street: MODEL, lot: 1116, kind: 'model', room: 1, paid: 200000 }]),
      ['1116 Alakol Model Homes is yours! You paid 200,000 currants. Its door leads inside.']);
    assert.deepEqual(await hears('quarter_claimed', claimed({ lot: 1105, currants: 4000 }), [{ street: 'GQRME1100BLOCK1', lot: 1105, kind: 'lot', room: 0, paid: 4000 }]),
      ['1105 Mien Evoke Quarter is yours! You paid 4,000 currants. Its front leads to your home street.']);
    assert.deepEqual(await hears('quarter_claimed', claimed({ lot: 240, room: 0 }), [apt(0, 240)]), ['240 Gregarious Towers is yours! You paid 1,500 currants. Its door leads to your apartment.']);
    assert.match((await hears('quarter_claimed', claimed({ lot: 1125, room: 0 }), [{ street: TREES, lot: 1125, kind: 'treehouse', room: 0, paid: 1500 }]))[0], /^1125 Doon Way Treehouses is yours! You paid 1,500 currants\.$/);
  });

  it('with no address known it names none, least of all the street you stand on', async () => {
    assert.deepEqual(await hears('quarter_claimed', claimed({ lot: 1116, room: 1, currants: 200000 }), [], { fail: true }), ['Your new home is yours! You paid 200,000 currants.']);
    assert.deepEqual(await hears('quarter_released', released({ lot: 1116, room: 1, currants: 100000 }), []), ['Your home is sold for 100,000 currants. It is for sale again.']);
    assert.deepEqual(await hears('quarter_released', released({ lot: 1116, room: 1, currants: 0 }), []), ['You gave up your home. It is for sale again.']);
  });

  it('two heard at once are each said', async () => {
    const { client, engine } = await start(GT2, two('apartment'), [apt(0, 210)]);
    const said = [];
    engine.toast = (t) => said.push(t);
    client.give('quarter_released', released({ room: 1 }));
    client.give('quarter_claimed', claimed({ lot: 210, room: 0 }));
    await settle();
    assert.ok(said.some((t) => t.startsWith('210 Gregarious Towers is yours!')), said.join(' | '));
    assert.ok(said.some((t) => /sold/.test(t)) && chairs() === 1, said.join(' | '));
  });
});
