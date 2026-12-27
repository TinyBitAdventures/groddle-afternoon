/**
 * R99 (#1746, #1747; Austin 2026-12-23: "Give every home its own room"): each apartment and treehouse a player holds
 * has its own furniture, floor, garden, animals and door setting. The first bought keeps the room the save always had.
 *
 * Run: node --test tests/home-rooms-r99.test.js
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
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };


const R = await import('../public/js/home-rooms.js?v=f1178dbc');
const { quarterFeature, _resetQuarter, _quarterState, roomsGiven } = await import('../public/js/features/quarter-feature.js?v=1a36ce9f');
const { homesFeature, treehouseGiveBack } = await import('../public/js/features/homes-feature.js?v=5a5a1908');
const N = await import('../public/js/neighbours-mp.js?v=34e52d25');
const Y = await import('../public/js/yard-verbs-mp.js?v=2615934d');
const { boxPlaceOf, boxSiteUid } = await import('../public/js/home-storage.js?v=4813826d');
const { restoreJobId } = await import('../public/js/home-cultivation.js?v=d725757a');
const { homeLiveParts } = await import('../public/js/home-live.js?v=ec152a75');
const { abodeRows } = await import('../public/js/ui/abode-slots.js?v=84e7b944');
const { homeRoomKey: finderKey } = await import('../public/js/features/item-finder-feature.js?v=202a21b0');

const { joinableStreet } = await import('../public/js/shared-street.js?v=6b2c4ba4');
const { arrivalInside } = await import('../public/js/arrival-line.js?v=92c59307');
const { indoorReason } = await import('../public/js/indoors.js?v=2471f53d');
const { visitHomeKey } = await import('../public/js/features/vine-radio-feature.js?v=09b40e48');

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const BOG = 'GQF0100000001'; // Froughtful Villa Apartments

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

/** An apartment floor as quarter-feature sees it (tests/apartments.test.js's fake, with its home travel logged). */
function hallEngine(tsid, { mode = 'solo', me = -1, query = null } = {}) {
  const s = street(tsid);
  const decoViews = new Map();
  for (const d of s.layers.flatMap((l) => l.decos)) {
    if (!String(d.id || '').startsWith('apt_')) continue;
    const v = new Display();
    Object.assign(v, { x: d.x - s.bounds.l, y: d.y - s.bounds.t });
    decoViews.set(d.id, v);
  }
  const targets = new Set();
  const log = { toasts: [], home: [], queries: [], data: {} };
  return {
    log,
    targets,
    mode,
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    decoViews,
    street: s,
    streetTsid: tsid,
    pc: { name: 'Ur', currants: 100000 }, // enough for an apartment (2026-11-30: apartments cost currants)
    me,
    setData: (k, v) => { log.data[k] = v; },
    param: () => null,
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    playSound() {},
    homeContext: () => ({ owned: true, style: 'meadow' }),
    homeTravel: (a, o) => { log.home.push([a, o]); return Promise.resolve({ ok: true }); },
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: (hook, ...args) => { log.queries.push([hook, ...args]); return query ? query(hook, ...args) : null; },
  };
}
const doorOf = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);

/** The home scene's engine (homes-feature's own drawing, on the fake Pixi). */
function homeEngine() {
  const registered = [];
  const travels = [];
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    setData() {},
    toast() {},
    playSound() {},
    pushActivity() {},
    inv: {},
    player: { x: 0, y: 620 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister() {},
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: (a, o) => { travels.push([a, o]); return Promise.resolve({ ok: true }); },
    registered,
    travels,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}


const chair = (id = 1, x = 400) => ({ id, classTsid: 'furniture_chair', slot: 'floor', x, y: 620, upgradeId: '' });
const at = (lot, room = 0, tsid = GT2) => ({ street: tsid, lot, label: `${lot} Gregarious Towers`, hall: 'Gregarious Towers, floor 2', ...(room ? { room } : {}) });
const go = (spot, engine = homeEngine()) => homesFeature.enterApartment(spot, engine);
const placed = (decor) => (decor?.placed || []).map((p) => p.id);
const roomsNow = () => [0, 1, 2].map((n) => placed(homesFeature._state().roomParts('apartment', n)?.decor));

beforeEach(() => {
  _resetQuarter();
  homesFeature.restore(undefined, homeEngine());
});

describe('room numbers and their names (js/home-rooms.js)', () => {
  it('0 is the first home; anything odd is 0; a new one takes the smallest free', () => {
    assert.deepEqual([1, '2', 99, 100, -1, 1.5, null, 'x', {}].map(R.cleanRoomNo), [1, 2, 99, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual([[], [0], [undefined, 1], [1, 2], [0, 2]].map(R.freeRoomNo), [0, 1, 2, 0, 1]);
    assert.deepEqual([R.placeName('apartment'), R.placeName('treehouse', 2)], ['apartment', 'treehouse:2']);
    assert.deepEqual(['apartment', 'apartment:1', 'treehouse:12', 'apartment:0', 'apartment:01', 'house', 'apartment:100'].map((p) => R.readPlaceName(p)), [
      { kind: 'apartment', room: 0 }, { kind: 'apartment', room: 1 }, { kind: 'treehouse', room: 12 }, null, null, null, null,
    ]);
  });

  it('the plain key is the room shown; _0 names the first whichever is shown', () => {
    assert.equal(R.placeKey('RH_HOME_APT'), 'RH_HOME_APT');
    R.setHomeRoomNo('apartment', 1);
    assert.deepEqual(['RH_HOME_APT', 'RH_HOME_APT_0', 'RH_HOME_APT_1', 'RH_HOME_TREE', 'RH_HOME_INT'].map(R.placeKey), ['RH_HOME_APT_1', 'RH_HOME_APT', 'RH_HOME_APT_1', 'RH_HOME_TREE', 'RH_HOME_INT']);
    R.setHomeRoomNo('apartment', 0);
  });
});

describe('each apartment keeps its own room', () => {
  it('a save from before: the furniture is the first home\'s, the second starts empty, and both are kept from then on', async () => {
    homesFeature.restore({ decor: { storage: { furniture_chair: 2 } }, apartment: { placed: [chair(1), chair(2, 700)], floor: 'x' } }, homeEngine());
    assert.deepEqual(roomsNow(), [[1, 2], [], []]);
    await go(at(303, 1, BOG));
    assert.deepEqual(roomsNow(), [[1, 2], [], []], 'nothing of the first home came along');
    homesFeature._state().roomParts('apartment', 1);
    homesFeature.homeScene('interior', homeEngine());
    const st = homesFeature._state();
    assert.deepEqual(placed(st.aptDecor), []);
    assert.equal(st.aptDecor.storage, st.houseDecor.storage, 'one furniture storage for every home');
    st.aptDecor.placed.push(chair(7));
    await go(at(240));
    assert.deepEqual(placed(homesFeature._state().aptDecor), [1, 2]);
    const saved = JSON.parse(JSON.stringify(homesFeature.save()));
    assert.deepEqual(saved.apartment.placed.map((p) => p.id), [1, 2], 'the first where an older page reads it');
    assert.deepEqual(saved.apartmentRooms['1'].placed.map((p) => p.id), [7]);
    assert.equal(saved.apartmentRooms['1'].storage, undefined, 'the storage is saved once, with the house');
    homesFeature.restore(saved, homeEngine());
    assert.deepEqual(roomsNow(), [[1, 2], [7], []]);
  });

  it('a save made in the second home opens in it, and the first is still whole', async () => {
    homesFeature.restore({ apartment: { placed: [chair(1)] }, apartmentRooms: { 1: { placed: [chair(5)] } }, apartmentAt: at(303, 1, BOG) }, homeEngine());
    assert.deepEqual(placed(homesFeature._state().aptDecor), [5]);
    assert.equal(R.homeRoomNo('apartment'), 1);
    const saved = JSON.parse(JSON.stringify(homesFeature.save()));
    assert.deepEqual([saved.apartment.placed[0].id, saved.apartmentRooms['1'].placed[0].id, saved.apartmentAt.room], [1, 5, 1]);
  });

  it('with one of each the save is as it was, with two empty lists beside it', () => {
    homesFeature.restore({ apartment: { placed: [chair(1)] }, treehouse: { placed: [chair(2)] } }, homeEngine());
    const saved = homesFeature.save();
    assert.deepEqual([saved.apartmentRooms, saved.treehouseRooms], [{}, {}]);
    assert.deepEqual([saved.apartment.placed[0].id, saved.treehouse.placed[0].id], [1, 2]);
  });

  it('nonsense room numbers in a save are dropped, never read over the first', () => {
    homesFeature.restore({ apartment: { placed: [chair(1)] }, apartmentRooms: { 0: { placed: [chair(9)] }, '-1': { placed: [chair(9)] }, 100: { placed: [chair(9)] }, 1: 'x', constructor: { placed: [chair(9)] } } }, homeEngine());
    assert.deepEqual(roomsNow(), [[1], [], []]);
    assert.deepEqual(homesFeature.save().apartmentRooms, {});
  });

  it('what lies on its floor has its own key', async () => {
    assert.equal(homesFeature.dropTsid('RH_HOME_APT'), null);
    await go(at(303, 1, BOG));
    assert.equal(homesFeature.dropTsid('RH_HOME_APT'), 'RH_HOME_APT_1');
    await go(at(240));
    assert.equal(homesFeature.dropTsid('RH_HOME_APT'), null);
  });

  it('two gardens never share a restoration project', () => {
    const item = { id: 3, cycle: 2 };
    assert.equal(restoreJobId(item, { yard: 'balcony' }), 'home-proto-apt-3-2');
    assert.equal(restoreJobId(item, { yard: 'balcony', homeRoom: 1 }), 'home-proto-apt1-3-2');
  });
});

describe('selling one home packs that home only', () => {
  const two = { decor: { storage: {} }, apartment: { placed: [chair(1)] }, apartmentRooms: { 1: { placed: [chair(5), chair(6, 700)] } }, treehouse: { placed: [chair(2)] }, treehouseRooms: { 1: { placed: [chair(8)] } } };
  const chairs = () => homesFeature._state().houseDecor.storage.furniture_chair || 0;

  it('the second apartment, from outside, while the first was the one last seen', () => {
    const engine = homeEngine();
    homesFeature.restore(structuredClone(two), engine);
    const res = homesFeature.homeApartmentGiveBack(engine, { room: 1, street: GT2 });
    assert.equal(res.pieces, 2);
    assert.equal(chairs(), 2);
    assert.deepEqual(roomsNow(), [[1], [], []]);
  });

  it('the first: the second keeps everything', () => {
    const engine = homeEngine();
    homesFeature.restore(structuredClone(two), engine);
    assert.equal(homesFeature.homeApartmentGiveBack(engine, { room: 0, street: GT2 }).pieces, 1);
    assert.deepEqual(roomsNow(), [[], [5, 6], []]);
  });

  it('a treehouse the same way', () => {
    const engine = homeEngine();
    homesFeature.restore(structuredClone(two), engine);
    assert.equal(treehouseGiveBack(engine, { room: 1 }).pieces, 1);
    const st = homesFeature._state();
    assert.deepEqual([placed(st.roomParts('treehouse', 0)?.decor), placed(st.roomParts('treehouse', 1)?.decor)], [[2], []]);
  });

  it('the try before a sale moves nothing', () => {
    const engine = homeEngine();
    homesFeature.restore(structuredClone(two), engine);
    homesFeature.homeApartmentGiveBack(engine, { room: 1, street: GT2, dryRun: true });
    assert.deepEqual(roomsNow(), [[1], [5, 6], []]);
    assert.equal(chairs(), 0);
  });

  it('only what lies on that home\'s floor goes', () => {
    const engine = homeEngine();
    homesFeature.restore(structuredClone(two), engine);
    engine.droppedItems = { version: 1, nextId: 9, streets: { RH_HOME_APT: [{ id: 'a', classTsid: 'plank', count: 2, x: 500, y: 620 }], RH_HOME_APT_1: [{ id: 'b', classTsid: 'apple', count: 3, x: 500, y: 620 }] } };
    const packed = [];
    engine.query = (hook, box) => { if (hook === 'movingBoxPack') { packed.push(box); return { ok: true }; } return null; };
    homesFeature.homeApartmentGiveBack(engine, { room: 1, street: GT2 });
    assert.match(JSON.stringify(packed), /apple/);
    assert.doesNotMatch(JSON.stringify(packed), /plank/);
    assert.ok(engine.droppedItems.streets.RH_HOME_APT, 'the first home\'s floor is untouched');
  });
});

describe('the doors (solo)', () => {
  const held = { street: '', lot: 0, apartment: { street: GT2, lot: 240, paid: 1500 }, extra: [{ street: GT2, lot: 210, kind: 'apartment', paid: 1500 }], bonusUnlocked: 1 };

  it('a save from before gives the later homes the next numbers', () => {
    assert.deepEqual(roomsGiven([{ kind: 'apartment', lot: 1 }, { kind: 'lot', lot: 2 }, { kind: 'apartment', lot: 3 }], { lot: 9 }).map((e) => e.room), [1, undefined, 2]);
    assert.deepEqual(roomsGiven([{ kind: 'apartment', lot: 1, room: 0 }], { lot: 9, room: 2 }).map((e) => e.room || 0), [0]);
  });

  it('each door opens its own room, and selling the first leaves the second its room', async () => {
    const engine = hallEngine(GT2);
    homesFeature.restore({ decor: { storage: {} }, apartment: { placed: [chair(1)] }, apartmentRooms: { 1: { placed: [chair(5)] } } }, engine);
    quarterFeature.restore(structuredClone(held), engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    quarterFeature.runVerb(doorOf(engine, 210), 'quarter_apt_enter', engine);
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual([homesFeature._state().aptAt?.lot, homesFeature._state().aptAt?.room, placed(homesFeature._state().aptDecor)], [210, 1, [5]]);
    quarterFeature.runVerb(doorOf(engine, 240), 'quarter_apt_enter', engine);
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual([homesFeature._state().aptAt?.lot, homesFeature._state().aptAt?.room, placed(homesFeature._state().aptDecor)], [240, undefined, [1]]);

    quarterFeature.runVerb(doorOf(engine, 240), 'quarter_release', engine);
    assert.deepEqual(roomsNow(), [[], [5], []]);
    const saved = quarterFeature.save(engine);
    assert.deepEqual([saved.apartment.lot, saved.apartment.room, saved.extra], [210, 1, undefined]);
    // Read back, it is still room 1; the next one bought takes the free first number.
    quarterFeature.restore(structuredClone(saved), engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    quarterFeature.runVerb(doorOf(engine, 240), 'quarter_claim', engine);
    assert.equal(_quarterState?.().slice?.apartment?.room ?? saved.apartment.room, 1);
  });

  it('the Your places rows carry the room for the door setting', () => {
    const rows = abodeRows([{ kind: 'apartment', street: GT2, lot: 240, label: '240 A' }, { kind: 'apartment', street: GT2, lot: 210, label: '210 A', room: 1 }]);
    assert.deepEqual(rows.map((r) => R.placeName(r.kind, r.room)), ['apartment:1', 'apartment']);
  });
});

describe('online: streets, visits and doors', () => {
  it('the realtime street and the visit scene name the room', () => {
    assert.deepEqual([N.homeStreetFor(7, 'apartment'), N.homeStreetFor(7, 'apartment', 1), N.homeStreetFor(7, 'treehouse', 2)], ['APT_7', 'APT_7_1', 'TREE_7_2']);
    assert.equal(N.sharedHomeStreet({ me: 7, inHome: true, apartment: true, roomNo: 1 }), 'APT_7_1');
    for (const [room, n] of [['apartment', 0], ['apartment', 1], ['treehouse', 12]]) assert.deepEqual(N.readVisitScene(N.visitSceneTsid(7, room, n)), { owner: 7, room, floor: n });
  });

  it('every place that reads such a name knows a further room\'s', () => {
    const streetExists = () => false;
    for (const kind of ['apartment', 'treehouse']) {
      for (const n of [0, 1, 12, 99]) {
        // Found with two players 2026-12-23: this one said no, so the owner never joined their own second apartment.
        assert.equal(joinableStreet(N.homeStreetFor(7, kind, n), { streetExists }), true, `${kind} ${n}`);
        const scene = N.visitSceneTsid(7, kind, n);
        assert.equal(arrivalInside({ tsid: scene }), true, scene);
        assert.equal(indoorReason({ street: { tsid: scene } }), "a visited home's room", scene);
        assert.equal(visitHomeKey(scene), 'MPH_7', scene);
      }
    }
    for (const bad of ['APT_7_0', 'APT_7_100', 'APT_7_01', 'APT_7_1_1', 'HOME_7_1']) assert.equal(joinableStreet(bad, { streetExists }), false, bad);
  });

  const answer = {
    owner: { id: 7, name: 'Ada' }, home: { owned: true, style: 'meadow' }, insideApartment: true, access: {},
    homes: { apartment: { placed: [chair(1)] }, apartmentRooms: { 1: { placed: [chair(5)] } }, treehouseRooms: { 3: { placed: [chair(9)] } } },
    rooms: [{ at: 'apartment:1', kind: 'apartment', room: 1, street: GT2, lot: 210 }],
  };
  it('a visit shows the room behind the door used, and no other', () => {
    const first = N.normalizeHomeView(answer, 'apartment');
    assert.deepEqual([placed(first.homes.apartment), first.insideApartment, first.homes.apartmentRooms], [[1], true, undefined]);
    const second = N.normalizeHomeView(answer, 'apartment:1');
    assert.deepEqual([placed(second.homes.apartment), second.insideApartment], [[5], true]);
    const shut = N.normalizeHomeView(answer, 'apartment:2');
    assert.deepEqual([shut.homes.apartment, shut.insideApartment], [undefined, false], 'let into one, not into another');
    // A room the site names no right to (no `rooms` row) is not entered even if its things came along.
    assert.equal(N.normalizeHomeView(answer, 'treehouse:3').insideTreehouse, false);
  });

  it('a let-in at one door is no way into another', () => {
    const proof = (place) => `${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 60, at: place })).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')}.sig`;
    assert.equal(N.rememberInside(7, proof('apartment:1')), true);
    assert.ok(N.insideProof(7, Date.now(), 'apartment:1'));
    assert.equal(N.insideProof(7, Date.now(), 'apartment'), '');
    assert.equal(N.insideProof(7), '');
    N.forgetInside(7);
    assert.equal(N.insideProof(7, Date.now(), 'apartment:1'), '');
  });

  it('each door has its own setting', () => {
    const state = N.normalizePlaceAccess({ access: { apartment: 'open', 'apartment:1': 'locked', 'apartment:0': 'open', evil: 'open' }, places: { apartment: true, 'apartment:1': true, 'apartment:0': true, evil: true } });
    assert.deepEqual(Object.keys(state.places), ['house', 'apartment', 'treehouse', 'apartment:1']);
    const c = N.placeDoorControl('apartment:1', state);
    assert.deepEqual([c.place, c.label, c.options.find((o) => o.on).value], ['apartment:1', 'Who can come into your apartment', 'locked']);
    assert.equal(N.placeDoorControl('apartment', state).options.find((o) => o.on).value, 'open');
    assert.equal(N.placeDoorControl('treehouse:1', state), null);
  });

  it('cabinets, garden help and animals name the room', () => {
    for (const [o, uid] of [[{ apartment: true }, 100000005], [{ apartment: true, room: 1 }, 101000005], [{ treehouse: true, room: 2 }, 202000005]]) {
      assert.equal(boxSiteUid(5, null, o), uid);
      const back = boxPlaceOf(uid);
      assert.deepEqual([back.id, back.apartment, back.treehouse, back.room || 0], [5, o.apartment === true, o.treehouse === true, o.room || 0]);
    }
    assert.deepEqual([Y.placePrefix('treehouse:1'), Y.placePrefix('apartment'), Y.placePrefix('street')], ['t1:', 'p:', null]);
    assert.deepEqual(['t1:a3', 'p:a3', 'a3', 'b:a3', 't01:a3'].map((id) => Y.placeOfId(id).place), ['treehouse:1', 'apartment', 'street', 'yard', 'street']);
    assert.deepEqual([N.mayTendYard('balcony:1', true, false), N.mayTendYard('balcony:1', false, true), N.mayTendYard('tree:1', true), N.mayTendYard('tree:1', false)], [false, true, true, false]);
    const acts = N.normalizeTendActs([{ id: '1', yard: 'tree:1', garden: '1', plot: '0-0', act: 'water' }, { id: '2', yard: 'tree:x', garden: '1', plot: '0-0', act: 'water' }]);
    assert.deepEqual(acts.map((a) => a.yard), ['tree:1'], 'no such yard: no act');
    assert.equal(finderKey({ zone: 'apartment', floor: 1 }), 'RH_HOME_APT_1');
  });

  it('garden help lands on that room\'s garden, shown or not', () => {
    homesFeature.restore({ apartment: { placed: [], balcony: { items: [] } }, apartmentRooms: { 1: { placed: [], balcony: { items: [], gardens: { 5: { plots: {} } } } } } }, homeEngine());
    const st = homesFeature._state();
    assert.ok(N.tendGardensFor(st, 'balcony:1'));
    assert.notEqual(N.tendGardensFor(st, 'balcony:1'), N.tendGardensFor(st, 'balcony'));
    assert.equal(N.tendGardensFor(st, 'balcony:2'), null);
  });

  it('a change in any room is told to whoever is visiting', () => {
    const save = (rooms) => ({ systems: { home: { owned: true }, features: { homes: { apartment: { placed: [] }, apartmentRooms: rooms, treehouseRooms: {} } } }, world: { streets: { RH_HOME_APT_1: { features: { 'animal-husbandry': { animals: [{ id: 'a1' }] } } } } } });
    assert.notDeepEqual(homeLiveParts(save({ 1: { placed: [chair(1)] } })).home, homeLiveParts(save({ 1: { placed: [] } })).home);
    assert.ok(homeLiveParts(save({})).yard.places.RH_HOME_APT_1);
  });
});
