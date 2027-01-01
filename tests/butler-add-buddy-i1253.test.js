/**
 * I1253: add a home's owner to your friends from their home street: a row on their Butler's menu
 * (features/neighbours-mp-feature.js butlerVerbs, the buddies feature's own rule), and with no Butler the home's
 * name at the top opens their player menu. Never for an owner who hides their name, or for someone you block;
 * gone once they are a buddy.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { neighboursMpFeature } from '../public/js/features/neighbours-mp-feature.js?v=be6302ae';
import { buddiesFeature } from '../public/js/features/buddies-feature.js?v=b815ff75';
import { locationLinkLabel } from '../public/js/ui/topbar.js?v=72cf3730';
import { LOCATION_NAME_EVENT } from '../public/js/location-name.js?v=6c24fd9d';
import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { page } from './social-fake-dom.js';

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const view = (id, over = {}) => ({ owner: { id, name: { 7: 'Ada', 8: 'Bo', 9: 'Cy', 11: 'Dee' }[id] }, home: { owned: true, style: 'meadow' }, homes: { decor: { placed: [] }, cult: { items: [] } }, key: false, pass: { token: 'pass.sig', expiresIn: 1800 }, butler: { owned: true, name: 'Pip', parts: {}, post: null }, ...over });
const VIEWS = {
  7: view(7),
  8: view(8),
  9: view(9),
  500: view(500, { owner: { id: 500, name: null, hidden: true } }),
  11: view(11, { butler: null }),
  501: view(501, { owner: { id: 501, name: null, hidden: true }, butler: null }),
};

describe('adding a home\'s owner to your friends (I1253)', () => {
  const saved = {};
  const posted = [];
  const menus = [];
  const lists = { limit: 1000, buddies: [{ id: 8, name: 'Bo' }], reverse: [], ignoring: [{ id: 9, name: 'Cy' }] };
  const heard = {};
  let engine;
  let name;

  before(async () => {
    for (const k of ['document', 'fetch', 'groddleNeighbours', 'groddleBuddies', 'GRODDLE_MP_BOOT', 'PIXI', 'addEventListener', 'innerWidth', 'innerHeight']) saved[k] = globalThis[k];
    const t = page();
    name = t.doc.createElement('span');
    name.id = 'street-name';
    name.dataset.tip = 'Open the Map';
    name.dataset.key = 'M';
    t.doc.body.append(name);
    t.doc.documentElement = { classList: { contains: () => false } };
    const make = t.doc.createElement.bind(t.doc);
    t.doc.createElement = (tag) => (tag === 'canvas' ? new FakeEl(tag) : make(tag)); // the scene's gradients
    t.doc.addEventListener = (type, fn) => { heard[type] = fn; };
    globalThis.document = t.doc;
    globalThis.addEventListener = () => {};
    globalThis.innerWidth = 1400;
    globalThis.innerHeight = 800;
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123', player: { id: 1, name: 'Eve' } };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url, init = {}) => {
      if (!String(url).includes('/wp-json/')) return { status: 404, ok: false, headers: { get: () => null }, json: async () => null };
      const path = String(url).replace(/^.*\/groddle\/v1\//, '');
      let out = { given: [], received: [] };
      if (path === 'buddies' && init.method === 'POST') {
        const { id } = JSON.parse(init.body);
        posted.push(id);
        lists.buddies.push({ id, name: 'Ada' });
        out = lists;
      } else if (path === 'buddies') out = lists;
      else if (path === 'homes/visitors') out = { allow: false };
      else if (/^homes\/\d+$/.test(path)) out = VIEWS[path.slice(6)];
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };
    const client = { state: 'online', me: { id: 1, name: 'Eve' }, players: [], on: () => () => {}, send: () => true };
    const entityLayer = new Display();
    engine = {
      mode: 'multiplayer', started: true, PIXI: fakePixi, entityLayer, groundY: 870, streetTsid: 'GLI32N0F1UD114O', street: { label: 'Archimedes Acres', hubName: 'Groddle Meadow' },
      player: { x: 100, y: 870 }, interactables: [],
      query: (hook, ...args) => (hook === 'realtimeClient' ? client : buddiesFeature[hook]?.(...args) ?? null),
      param: () => null, homeContext: () => ({ inHome: false, room: 'street' }), transientInstance: () => false,
      setData() {}, toast() {}, pushActivity() {}, achievement() {}, say() {}, resetAchievementCounter() {},
      register(x) { engine.interactables.push(x); return x; },
      clear() { for (const s of [...entityLayer.children]) entityLayer.removeChild(s); neighboursMpFeature.onStreetClear?.(engine); engine.interactables = []; },
      enterScene(scene) { engine.clear(); engine.streetTsid = scene.tsid; },
      async enter(tsid) { engine.clear(); engine.streetTsid = tsid; neighboursMpFeature.onStreetEnter(engine.street, engine); },
      openPlayerMenu: (o) => { menus.push(o); return true; },
    };
    neighboursMpFeature.onTick(16, 0, engine);
    buddiesFeature.onTick(16, 0, engine);
    await wait(10);
  });
  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  const session = () => globalThis.groddleNeighbours;
  async function visit(id) {
    engine.streetTsid = 'GLI32N0F1UD114O';
    assert.equal(await session().visitHome(id), true);
    neighboursMpFeature.onTick(500, 0, engine);
    return session().butlerVerbs();
  }
  const row = (verbs) => verbs.find((v) => v.id === 'mp_butler_add_buddy');
  /** The name at the top, clicked: true when the visit took the click from the Map. */
  function clickName(from = { type: 'click', clientX: 300, clientY: 20 }) {
    let taken = false;
    heard[LOCATION_NAME_EVENT]({ detail: { name, from }, preventDefault: () => { taken = true; } });
    return taken;
  }

  it('the Butler offers Add <owner> to Friends, last, once; then it is gone', async () => {
    const verbs = await visit(7);
    assert.equal(verbs.at(-1), row(verbs));
    assert.deepEqual([row(verbs).label, row(verbs).tooltip, row(verbs).enabled], ['Add Ada to Friends', 'Add this person to your contact list', true]);
    assert.equal(session().runButler('mp_butler_add_buddy'), true);
    await wait(10);
    assert.deepEqual(posted, [7]);
    assert.equal(row(session().butlerVerbs()), undefined);
    session().runButler('mp_butler_add_buddy');
    await wait(10);
    assert.deepEqual(posted, [7], 'never twice');
  });

  it('no row for a buddy, for someone you block, or for an owner who hides their name (running it does nothing)', async () => {
    assert.equal(row(await visit(8)), undefined);
    assert.equal(row(await visit(9)), undefined);
    const hidden = await visit(500);
    assert.equal(row(hidden), undefined);
    assert.equal(hidden.length, 4, 'and nothing says why');
    session().runButler('mp_butler_add_buddy');
    await wait(10);
    assert.deepEqual(posted, [7]);
  });

  it('at the limit the row is there and says why', () => {
    const was = globalThis.groddleBuddies.list.limit;
    globalThis.groddleBuddies.list.limit = 1;
    const v = buddiesFeature.buddyAddVerb({ id: 11, name: 'Dee' });
    globalThis.groddleBuddies.list.limit = was;
    assert.equal(v.enabled, false);
    assert.match(v.reason, /maximum number of friends/);
  });

  it('with a Butler there, the name at the top is still the Map', async () => {
    await visit(7);
    assert.equal(clickName(), false);
    assert.equal(name.dataset.tip, 'Open the Map');
  });

  it('with no Butler, the name opens the owner\'s menu, at the pointer or beside it for the keys', async () => {
    await visit(11);
    assert.equal(name.dataset.tip, "Dee's menu");
    assert.equal(name.dataset.key, undefined);
    assert.equal(locationLinkLabel("Dee's Home Street", name.dataset.tip), "Dee's Home Street. Dee's menu");
    assert.equal(clickName(), true);
    assert.deepEqual([menus.at(-1).id, menus.at(-1).name, menus.at(-1).at, menus.at(-1).keys], [11, 'Dee', { x: 300, y: 20 }, false]);
    assert.equal(clickName({ type: 'keydown' }), true);
    assert.deepEqual([menus.at(-1).at, menus.at(-1).keys], [null, true]);
  });

  it('with no Butler and a hidden name, or back in Ur, it is the Map again', async () => {
    await visit(501);
    assert.equal(clickName(), false);
    assert.deepEqual([name.dataset.tip, name.dataset.key], ['Open the Map', 'M']);
    await visit(11);
    await session().goBack();
    neighboursMpFeature.onTick(500, 0, engine);
    assert.equal(clickName(), false);
    assert.equal(name.dataset.tip, 'Open the Map');
    assert.equal(menus.length, 2);
  });
});
