/**
 * Dec 30 night fixes (#2204, #2205):
 * - #2204 (Yen):
 *   1. Camera pack item offers "Take a picture" (random-snap teleport) and allows snap travel inside
 *      visited neighbour homes (`readVisitScene`) and free-exit scenes (`sceneLeavesFree`), while
 *      still blocking genuine transient instances (quest rooms, races, hosted events).
 *   2. `visitHome` snapshots `visit` before `await show(...)` and bails out cleanly if `visit` was
 *      cleared or replaced during the async transition instead of throwing on `visit.name`.
 * - #2205 (The Catface):
 *   1. `normalizeOwnerStacks` preserves `float: true` so `ownerStacksFor` forwards it and visitors
 *      see floated bags/items in mid-air instead of settled onto the floor.
 *   2. `home-live.js` `stackLook` includes `Boolean(r.float)` in the stack fingerprint so toggling
 *      `float` at the same `(x, y)` triggers a live `'home'` refresh for visitors.
 *
 * Run: node --test tests/dec30-night-2204-2205.test.js
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { snapsFeature, snapTravelBlocked, snapTravelGateOk } from '../public/js/features/snaps-feature.js?fresh=2204';
import { neighboursMpFeature } from '../public/js/features/neighbours-mp-feature.js?fresh=2204';
import { normalizeHomeView, normalizeOwnerStacks, ownerStacksFor, visitSceneTsid } from '../public/js/neighbours-mp.js?fresh=2205';
import { changedHomeKinds, homeLiveParts, homeLivePrints } from '../public/js/home-live.js?fresh=2205';
import { Display, FakeEl as SceneEl, fakePixi } from './fake-scene.js';

class FakeEl {
  constructor(tag) {
    this.tag = tag;
    this.attrs = {};
    this.children = [];
    this.listeners = {};
    this.parent = null;
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.value = '';
    this.src = '';
    this.id = '';
    const cls = new Set();
    this.classList = {
      add: (c) => cls.add(c),
      remove: (c) => cls.delete(c),
      contains: (c) => cls.has(c),
    };
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'hidden') this.hidden = true;
    if (k === 'disabled') this.disabled = true;
    if (k === 'id') this.id = String(v);
  }
  append(...kids) { for (const k of kids) { if (k && typeof k === 'object') { k.parent = this; this.children.push(k); } } }
  insertBefore(k) { this.append(k); }
  replaceChildren(...kids) { this.children = []; this.append(...kids); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  fire(type, e = {}) { for (const fn of this.listeners[type] || []) fn({ target: this, stopPropagation() {}, preventDefault() {}, ...e }); }
  focus() {}
  querySelector(sel) { return this.all().find((n) => matches(n, sel)) || null; }
  all() { return this.children.flatMap((c) => [c, ...c.all()]); }
}

const matches = (n, sel) => {
  if (sel.startsWith('[')) return Object.hasOwn(n.attrs, sel.slice(1, -1).split('=')[0]);
  if (sel.startsWith('.')) return String(n.attrs.class || '').split(' ').includes(sel.slice(1));
  if (sel.startsWith('#')) return n.id === sel.slice(1);
  return n.tag === sel;
};

function fakeDocument() {
  const body = new FakeEl('body');
  const head = new FakeEl('head');
  const gameRoot = new FakeEl('div');
  gameRoot.id = 'game-root';
  const more = new FakeEl('div');
  more.id = 'more-list';
  body.append(gameRoot, more);
  return {
    baseURI: 'https://groddle.localhost/',
    body,
    head,
    createElement: (tag) => new FakeEl(tag),
    createTextNode: (t) => Object.assign(new FakeEl('#text'), { textContent: t }),
    getElementById: (id) => [body, head, ...body.all(), ...head.all()].find((n) => n.id === id) || null,
  };
}

describe('#2204: Camera snap travel inside visited homes and free-exit scenes', () => {
  const saved = {};

  beforeEach(() => {
    for (const k of ['document', 'requestAnimationFrame', 'GRODDLE_MP_BOOT', 'fetch', 'groddleSnaps']) {
      saved[k] = globalThis[k];
    }
    globalThis.document = fakeDocument();
    globalThis.requestAnimationFrame = (fn) => fn();
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url) => {
      const path = new URL(url).pathname.replace(/^\/wp-json\/groddle\/v1\//, '');
      if (path === 'snaps/random') {
        return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ snap: null }), text: async () => '' };
      }
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ snaps: [], max: 60 }), text: async () => '' };
    };
  });

  afterEach(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  function makeEngine(over = {}) {
    const queries = [];
    const toasts = [];
    const gates = [];
    const engine = {
      mode: 'multiplayer',
      started: true,
      inv: { camera: 1 },
      pc: { imaginationUpgrades: ['snapshotting'], level: 7 },
      player: { x: 100, y: 0 },
      street: { label: 'Ada\'s House', hubName: '' },
      streetTsid: 'MPH_42_IN',
      dropTsid: 'MPH_42_IN',
      buffs: new Set(),
      hasBuff(id) { return this.buffs.has(id); },
      transientInstance: () => true,
      sceneLeavesFree: () => false,
      travelGate: (tsid, meta) => { gates.push([tsid, meta]); return { ok: true }; },
      toast: (msg) => toasts.push(msg),
      pushActivity() {},
      playSound() {},
      setData() {},
      query(name, ...args) {
        queries.push([name, args]);
        return name === 'openCameraMode' ? { ok: true } : null;
      },
      ...over,
    };
    return { engine, queries, toasts, gates };
  }

  it('snapTravelBlocked allows ordinary streets, visited neighbour homes, and free-exit scenes, while blocking genuine transient instances', () => {
    assert.equal(snapTravelBlocked({ streetTsid: 'GLI2V0UN7RD1T2J', transientInstance: () => false }), false);

    for (const visitTsid of [
      visitSceneTsid(42, 'street'),
      visitSceneTsid(42, 'interior', 0),
      visitSceneTsid(42, 'interior', 1),
      visitSceneTsid(42, 'interior', 2),
      visitSceneTsid(42, 'tower', 0),
      visitSceneTsid(42, 'tower', 3),
      visitSceneTsid(42, 'apartment', 0),
      visitSceneTsid(42, 'treehouse', 0),
      visitSceneTsid(42, 'lot', 1),
      visitSceneTsid(42, 'model', 1),
    ]) {
      assert.equal(
        snapTravelBlocked({ streetTsid: visitTsid, transientInstance: () => true, sceneLeavesFree: () => false }),
        false,
        `allowed in ${visitTsid}`,
      );
    }

    assert.equal(
      snapTravelBlocked({ streetTsid: 'HALL_3', transientInstance: () => true, sceneLeavesFree: () => true }),
      false,
      'allowed when sceneLeavesFree() is true',
    );

    for (const blockedTsid of ['QI_X', 'RACE_SCENE', 'EVENT_1', 'NB_dorrit', 'HALL_3']) {
      assert.equal(
        snapTravelBlocked({ streetTsid: blockedTsid, transientInstance: () => true, sceneLeavesFree: () => false }),
        true,
        `blocked in ${blockedTsid}`,
      );
    }
  });

  it('snapTravelGateOk permits visited homes and free-exit scenes through travelGate, while refusing quest rooms', () => {
    const visit = makeEngine({ streetTsid: 'MPH_42_IN', transientInstance: () => true });
    assert.equal(snapTravelGateOk(visit.engine, { tsid: 'GCR10NQRPKJ16H6' }), true);
    assert.deepEqual(visit.gates, [['GCR10NQRPKJ16H6', { via: 'snap' }]]);
    assert.deepEqual(visit.toasts, []);

    const closed = makeEngine({
      streetTsid: 'MPH_42_IN',
      transientInstance: () => true,
      travelGate: () => ({ ok: false, msg: 'That street is closed.' }),
    });
    assert.equal(snapTravelGateOk(closed.engine, { tsid: 'GCR10NQRPKJ16H6' }), false);
    assert.deepEqual(closed.toasts, ['That street is closed.']);

    const free = makeEngine({ streetTsid: 'HALL_3', transientInstance: () => true, sceneLeavesFree: () => true });
    assert.equal(snapTravelGateOk(free.engine, { tsid: 'GCR10NQRPKJ16H6' }), true);
    assert.equal(free.gates.length, 1);

    const quest = makeEngine({ streetTsid: 'QI_QUEST_1', transientInstance: () => true, sceneLeavesFree: () => false });
    assert.equal(snapTravelGateOk(quest.engine, { tsid: 'GCR10NQRPKJ16H6' }), false);
    assert.deepEqual(quest.gates, [], 'quest room does not bypass transient block');
    assert.deepEqual(quest.toasts, ['You cannot teleport right now.']);
  });

  it('packVerbs and runPackVerb offer and run "Take a picture" in visited homes and free-exit scenes, but only Camera Mode in quest rooms', () => {
    const visit = makeEngine({ streetTsid: 'MPH_42_IN', transientInstance: () => true });
    snapsFeature.init(visit.engine);

    const visitVerbs = snapsFeature.packVerbs('camera', visit.engine);
    assert.deepEqual(visitVerbs.map((v) => v.id), ['take_picture', 'camera_mode']);
    assert.equal(visitVerbs[0].label, 'Take a picture');
    assert.equal(visitVerbs[0].primary, true);

    assert.equal(snapsFeature.runPackVerb('camera', 'take_picture', visit.engine), true);
    assert.equal(visit.queries.filter(([q]) => q === 'openCameraMode').length, 0, 'does not divert to Camera Mode');
    assert.ok(globalThis.document.getElementById('game-root').querySelector('[data-snap-travel]'), 'opens snap travel screen');
    snapsFeature.onStreetClear(visit.engine);

    const free = makeEngine({ streetTsid: 'HALL_3', transientInstance: () => true, sceneLeavesFree: () => true });
    snapsFeature.init(free.engine);
    assert.deepEqual(snapsFeature.packVerbs('camera', free.engine).map((v) => v.id), ['take_picture', 'camera_mode']);
    assert.equal(snapsFeature.runPackVerb('camera', 'take_picture', free.engine), true);
    assert.equal(free.queries.filter(([q]) => q === 'openCameraMode').length, 0);
    assert.ok(globalThis.document.getElementById('game-root').querySelector('[data-snap-travel]'));
    snapsFeature.onStreetClear(free.engine);

    const quest = makeEngine({ streetTsid: 'QI_QUEST_1', transientInstance: () => true, sceneLeavesFree: () => false });
    snapsFeature.init(quest.engine);
    assert.deepEqual(snapsFeature.packVerbs('camera', quest.engine).map((v) => v.id), ['camera_mode']);
    assert.equal(snapsFeature.runPackVerb('camera', 'take_picture', quest.engine), true);
    assert.equal(quest.queries.filter(([q]) => q === 'openCameraMode').length, 1, 'quest room diverts to Camera Mode');
    assert.equal(globalThis.document.getElementById('game-root').querySelector('[data-snap-travel]'), null);
  });
});

describe('#2204: visitHome guards against visit being cleared during await show(...)', () => {
  const saved = {};

  before(() => {
    for (const k of ['document', 'fetch', 'groddleNeighbours', 'GRODDLE_MP_BOOT', 'PIXI']) saved[k] = globalThis[k];
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('returns false without throwing TypeError when visit is cleared mid-transition', async () => {
    const body = new SceneEl('body');
    globalThis.document = {
      baseURI: 'https://groddle.localhost/',
      createElement: (t) => new SceneEl(t),
      createTextNode: (t) => ({ text: t }),
      head: new SceneEl('head'),
      body,
      getElementById: () => null,
      querySelector: () => null,
    };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    const view = {
      owner: { id: 7, name: 'Yen' },
      home: { owned: true, style: 'meadow' },
      homes: { decor: { placed: [] }, cult: { items: [] } },
      key: false,
      random: true,
      pass: { token: 'pass.sig', expiresIn: 1800 },
    };
    globalThis.fetch = async (url) => {
      if (!String(url).startsWith('https://groddle.localhost/wp-json/')) {
        return { status: 404, ok: false, headers: { get: () => null }, json: async () => null };
      }
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      const out = path.startsWith('homes/7') ? view : path === 'homes/visitors' ? { allow: false } : { given: [], received: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };

    const listeners = new Map();
    const client = {
      state: 'online',
      me: { id: 1, name: 'Bo' },
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      send() { return true; },
    };
    const toasts = [];
    const achievements = [];
    const entityLayer = new Display();
    const engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer,
      groundY: 870,
      streetTsid: 'GLI32N0F1UD114O',
      street: { label: 'Archimedes Acres', hubName: 'Groddle Meadow' },
      player: { x: 100, y: 870 },
      interactables: [],
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      param: () => null,
      homeContext: () => ({ inHome: false, room: 'street' }),
      transientInstance: () => false,
      setData(k, v) {
        // Simulate another navigation (e.g. teleport / snap travel) clearing the visit during await show().
        if (k === 'neighboursVisit' && v && engine.streetTsid !== 'GLI32N0F1UD114O') {
          engine.streetTsid = 'GLI32N0F1UD114O';
          neighboursMpFeature.onStreetEnter(engine.street, engine);
        }
      },
      toast: (msg) => toasts.push(msg),
      pushActivity() {},
      achievement: (id) => achievements.push(id),
      say() {},
      register(t) { engine.interactables.push(t); return t; },
      enterScene(scene) {
        engine.streetTsid = scene.tsid;
      },
      async enter(tsid) {
        engine.streetTsid = tsid;
        neighboursMpFeature.onStreetEnter(engine.street, engine);
      },
    };

    neighboursMpFeature.onTick(16, 0, engine);
    await new Promise((r) => setTimeout(r, 5));
    const session = globalThis.groddleNeighbours;
    assert.ok(session, 'neighbours session started');

    const ok = await session.visitHome(7);
    assert.equal(ok, false, 'visitHome returns false cleanly when visit was cleared mid-show');
    assert.equal(achievements.some((id) => id.startsWith('visit_random:')), false, 'does not record stale visit_random achievement');
    assert.equal(toasts.some((m) => m.includes('Yen')), false, 'does not toast stale visited notice');
  });
});

describe('#2205: floated owner stacks preserved for visitors and live refresh', () => {
  it('normalizeOwnerStacks preserves float: true and omits falsy/non-boolean float', () => {
    const rows = normalizeOwnerStacks([
      { id: 'f1', place: 'house', c: 'bag_generic_blue', n: 1, x: 420, y: 260, float: true },
      { id: 'f2', place: 'house:1', c: 'cherry', n: 3, x: 310, y: 180, rot: -15, flip: true, float: true },
      { id: 'g1', place: 'house', c: 'apple', n: 2, x: 480, y: 600, float: false },
      { id: 'g2', place: 'tower:0', c: 'lemon', n: 1, x: 200, y: 500, float: 1 },
      { id: 'g3', place: 'street', c: 'plank', n: 4, x: 700, y: 800, float: 'true' },
    ]);
    assert.equal(rows.length, 5);
    assert.equal(rows[0].float, true);
    assert.equal(rows[1].float, true);
    assert.equal(rows[1].rot, -15);
    assert.equal(rows[1].flip, true);
    assert.equal('float' in rows[2], false);
    assert.equal('float' in rows[3], false);
    assert.equal('float' in rows[4], false);
  });

  it('normalizeHomeView -> ownerStacksFor delivers float: true to visitor rendering', () => {
    const view = normalizeHomeView({
      owner: { id: 9, name: 'The Catface' },
      home: { owned: true, style: 'meadow' },
      homes: {},
      stacks: [
        { id: 'bag1', place: 'house', c: 'bag_generic_blue', n: 1, x: 420, y: 260, float: true },
        { id: 'floor1', place: 'house', c: 'apple', n: 2, x: 480, y: 600 },
      ],
    });
    const stacks = ownerStacksFor(view, 'interior', { floor: 0, roomX: 100, tsid: 'MPH_9_IN' });
    assert.equal(stacks.length, 2);
    assert.equal(stacks[0].classTsid, 'bag_generic_blue');
    assert.equal(stacks[0].x, 520);
    assert.equal(stacks[0].y, 260);
    assert.equal(stacks[0].float, true);
    assert.equal('float' in stacks[1], false);
  });

  it('home-live.js stackLook triggers a "home" refresh when float toggles at the same (x, y)', () => {
    const save = {
      systems: { home: { owned: true, style: 'meadow' }, features: { homes: { decor: {} } } },
      world: { streets: {} },
    };
    const grounded = { RH_HOME_INT: [{ id: 'b1', classTsid: 'bag_generic_blue', count: 1, x: 420, y: 260 }] };
    const floated = { RH_HOME_INT: [{ id: 'b1', classTsid: 'bag_generic_blue', count: 1, x: 420, y: 260, float: true }] };
    const posedGrounded = { RH_HOME_INT: [{ id: 'b1', classTsid: 'bag_generic_blue', count: 1, x: 420, y: 260, rot: 12, flip: true, band: 'front' }] };
    const posedFloated = { RH_HOME_INT: [{ id: 'b1', classTsid: 'bag_generic_blue', count: 1, x: 420, y: 260, rot: 12, flip: true, band: 'front', float: true }] };

    const pGrounded = homeLivePrints(save, grounded);
    const pFloated = homeLivePrints(save, floated);
    const pPosedGrounded = homeLivePrints(save, posedGrounded);
    const pPosedFloated = homeLivePrints(save, posedFloated);

    assert.deepEqual(changedHomeKinds(pGrounded, pFloated), ['home'], 'ground -> float triggers refresh');
    assert.deepEqual(changedHomeKinds(pFloated, pGrounded), ['home'], 'float -> ground triggers refresh');
    assert.deepEqual(changedHomeKinds(pPosedGrounded, pPosedFloated), ['home'], 'posed ground -> posed float triggers refresh');
    assert.deepEqual(changedHomeKinds(pPosedFloated, pPosedGrounded), ['home'], 'posed float -> posed ground triggers refresh');

    assert.deepEqual(homeLiveParts(save, grounded).home.stacks.RH_HOME_INT[0], ['b1', 'bag_generic_blue', 1, 420, 260, null]);
    assert.deepEqual(homeLiveParts(save, floated).home.stacks.RH_HOME_INT[0], ['b1', 'bag_generic_blue', 1, 420, 260, null, 0, false, '', true]);
    assert.deepEqual(homeLiveParts(save, posedGrounded).home.stacks.RH_HOME_INT[0], ['b1', 'bag_generic_blue', 1, 420, 260, null, 12, true, 'front']);
    assert.deepEqual(homeLiveParts(save, posedFloated).home.stacks.RH_HOME_INT[0], ['b1', 'bag_generic_blue', 1, 420, 260, null, 12, true, 'front', true]);
  });
});
