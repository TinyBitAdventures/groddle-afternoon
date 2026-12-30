/**
 * Every home on its own (Austin 2026-12-26: "Every house needs a unique key and spaces. Doing something in one house
 * shouldn't affect the other house."): every name, prefix and number the game's modules make for a home belongs to that
 * home alone and reads back to it, for every kind in js/home-kinds.js at its first room, 1, 2 and 99. A kind or a room
 * that does not exist is refused, never read as another home. The numbers in the titles are the rows of plan K2
 * (research/plans/own-a-model-home). The site's half is tests/home-kinds-site.test.js, the realtime server's
 * home_kinds_test.go; a file that names a kind without the table answers in tests/home-kinds-register.test.js.
 *
 * Run: node --test tests/home-kinds-matrix.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { HOME_KINDS, HOME_KIND_NAMES, ROOM_KINDS, isRoomOf, placeOf } from '../public/js/home-kinds.js?v=c82a73fb';
import * as R from '../public/js/home-rooms.js?v=6bb87bd6';
import * as K from '../public/js/home-keys.js?v=2961566e';
import * as N from '../public/js/neighbours-mp.js?v=aab987b5';
import * as Y from '../public/js/yard-verbs-mp.js?v=733ad2a1';
import * as L from '../public/js/home-live.js?v=c9f42b66';
import * as S from '../public/js/home-storage.js?v=f43eb34f';
import * as H from '../public/js/homes.js?v=517cec7b';
import { joinableStreet, publicStreet } from '../public/js/shared-street.js?v=db8ffbbe';
import { indoorReason } from '../public/js/indoors.js?v=a44a7888';
import { arrivalInside } from '../public/js/arrival-line.js?v=b1e45f2c';
import { NUDGERY_FLOAT_ROOMS, isOwnedHomeFloatStreet } from '../public/js/nudgery.js?v=a3bb1e8a';
import { FINDER_ZONES, finderGoLabel, finderWhere } from '../public/js/item-finder.js?v=87471188';
import { homeShotState } from '../public/js/home-shot.js?v=d093837b';
import { visitHouseRadio } from '../public/js/house-radio.js?v=5a0a31db';
import { HOUSE_RADIO_CLASS } from '../public/js/house-radio-rule.js?v=94bae63a';
import { polCardTitle } from '../public/js/screen-fx.js?v=77a52322';
import { HOME_INTERIOR_PLACES } from '../public/js/snap-subjects.js?v=4cfc3d46';

const ME = 7;
/** Every home there is to test: { kind, room, place }. */
const HOMES = HOME_KIND_NAMES.flatMap((kind) => [...new Set([HOME_KINDS[kind].firstRoom, 1, 2, 99])]
  .filter((room) => isRoomOf(kind, room)).map((room) => ({ kind, room, place: placeOf(kind, room) })));
const ROOMS = HOMES.filter((h) => HOME_KINDS[h.kind].rooms);
/** Places that are no home, and kinds: a bare 'model' among them. */
const NO_PLACES = ['model', 'model:0', 'model:100', 'lot', 'lot:0', 'lot:100', 'apartment:0', 'apartment:100', 'house:1', 'shed', 'shed:1', 'constructor', '__proto__'];
const NO_KINDS = ['shed', 'tower', 'constructor', '__proto__'];
const say = (h) => h.place;

/** One name a home from `make`, none shared; `read` gives each back as `{ kind, room }` or its place. */
function ownNames(homes, make, read) {
  const seen = new Map();
  for (const h of homes) {
    const name = make(h);
    assert.ok(name || name === 0, `${say(h)} has no name`);
    assert.ok(!seen.has(name), `${say(h)} and ${seen.get(name)} share ${name}`);
    seen.set(name, say(h));
    if (read) {
      const back = read(name);
      if (typeof back === 'string') assert.equal(back, h.place, String(name));
      else assert.deepEqual({ kind: back?.kind, room: back?.room }, { kind: h.kind, room: h.room }, String(name));
    }
  }
  return [...seen.keys()];
}

describe('every home has names of its own, in the game', () => {
  it('there is something to test: a first, a second and a last home of every kind with rooms', () => {
    assert.deepEqual(HOMES.map(say), ['house', 'apartment', 'apartment:1', 'apartment:2', 'apartment:99', 'treehouse', 'treehouse:1', 'treehouse:2', 'treehouse:99', 'model:1', 'model:2', 'model:99', 'lot:1', 'lot:2', 'lot:99']);
  });

  it('1, 7, 14: the save\'s key for its floor, herd and Patches, whichever room is shown', () => {
    for (const shown of [0, 1, 2]) {
      for (const kind of ROOM_KINDS) R.setHomeRoomNo(kind, shown);
      ownNames(ROOMS, (h) => R.homeRoomKey(h.kind, h.room));
      for (const h of ROOMS) {
        const key = R.homeRoomKey(h.kind, h.room);
        assert.equal(R.placeKey(Y.placeStreet(h.place)), key, `${say(h)}, room ${shown} shown`);
        if (h.room) assert.deepEqual(R.homeRoomOfKey(key), { kind: h.kind, room: h.room });
      }
      // The scene with no number is the room shown: never another kind's, never a model home there is not.
      for (const kind of ROOM_KINDS) {
        const at = R.homeRoomOfKey(HOME_KINDS[kind].scene);
        assert.deepEqual(at, { kind, room: Math.max(HOME_KINDS[kind].firstRoom, shown) });
        assert.equal(R.placeKey(HOME_KINDS[kind].scene), R.homeRoomKey(kind, at.room));
      }
    }
    for (const kind of ROOM_KINDS) R.setHomeRoomNo(kind, 0);
    assert.deepEqual(ROOM_KINDS.map(R.homeRoomNo), ROOM_KINDS.map((k) => HOME_KINDS[k].firstRoom));
    for (const kind of [...NO_KINDS, 'model']) assert.equal(R.homeRoomKey(kind, 0), '', kind);
    for (const key of ['RH_HOME_MODEL_0', 'RH_HOME_SHED_1', 'RH_HOME_INT', 'RH_HOME_EXT', 'constructor']) assert.equal(R.homeRoomOfKey(key), null, key);
  });

  it('2: a new home\'s room number is the first free one its kind has', () => {
    assert.deepEqual(ROOM_KINDS.map((k) => R.freeRoomNo([], k)), [0, 0, 1, 1]);
    assert.deepEqual(ROOM_KINDS.map((k) => R.freeRoomNo([0, 1], k)), [2, 2, 2, 2]);
    assert.equal(R.freeRoomNo([2], 'model'), 1);
    assert.equal(R.freeRoomNo([2], 'lot'), 1);
    for (const kind of [...NO_KINDS, 'house']) assert.equal(R.freeRoomNo([], kind), null, kind);
  });

  it('21, 22, 23: its place: the door\'s setting, the let-in and the key', () => {
    ownNames(HOMES, (h) => R.placeName(h.kind, h.room));
    ownNames(ROOMS, (h) => R.placeName(h.kind, h.room), R.readPlaceName);
    ownNames(HOMES, (h) => K.keyPlace(h.place), (p) => p);
    for (const p of NO_PLACES) {
      assert.equal(R.readPlaceName(p), null, p);
      assert.equal(K.keyPlace(p), '', p);
      assert.equal(K.homeKind(p), '', p);
      assert.equal(K.homeName(null, p).label, '', p);
      assert.equal(N.placeLockedText(p), '', p);
      assert.equal(N.roommateText(p), '', p);
    }
    for (const kind of NO_KINDS) assert.equal(R.placeName(kind, 1), '', kind);
    assert.equal(K.keyPlace(undefined), 'house', 'a site from before keys had places');
  });

  it('21: each door is set alone', () => {
    const places = Object.fromEntries([...HOMES.map(say), ...NO_PLACES].map((p) => [p, true]));
    for (const h of HOMES) {
      const state = N.normalizePlaceAccess({ access: { [h.place]: 'open' }, places });
      assert.deepEqual(Object.keys(state.places).sort(), HOMES.map(say).sort(), 'every home and nothing else');
      assert.deepEqual(Object.keys(state.access).filter((p) => state.access[p] === 'open'), [h.place]);
      const on = (p) => N.placeDoorControl(p, state)?.options.find((o) => o.on)?.value;
      for (const o of HOMES) assert.equal(on(o.place), o.place === h.place ? 'open' : 'knock', `${say(o)}, ${say(h)} open`);
    }
    const all = N.normalizePlaceAccess({ access: {}, places });
    for (const p of NO_PLACES) assert.equal(N.placeDoorControl(p, { ...all, places }), null, p);
  });

  it('22: a let-in proof opens the home it names and no other', () => {
    const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + 600;
    const proof = (at) => `${b64({ k: 'house_in', o: ME, exp, at })}.${Buffer.from(at).toString('base64url')}`;
    const now = Date.now();
    for (const h of HOMES) {
      N.forgetInside(ME);
      assert.equal(N.rememberInside(ME, proof(h.place)), true, say(h));
      assert.deepEqual(HOMES.filter((o) => N.insideProof(ME, now, o.place)).map(say), [h.place]);
    }
    N.forgetInside(ME);
    for (const p of NO_PLACES) {
      assert.equal(N.rememberInside(ME, proof(p)), false, p);
      assert.equal(N.insideProof(ME, now, p), '', p);
    }
    assert.deepEqual(HOMES.filter((o) => N.insideProof(ME, now, o.place)), []);
    N.rememberInside(ME, proof('house'));
    for (const p of NO_PLACES) assert.equal(N.insideQuery(ME, '?', now, p), '', `the house's proof is none for ${p}`);
    N.forgetInside(ME);
  });

  it('23: a key opens the home it names and no other', () => {
    for (const h of HOMES) {
      const row = [{ id: 9, name: 'Bo', at: '', place: h.place }, ...NO_PLACES.map((place) => ({ id: 9, name: 'Bo', at: '', place }))];
      const keys = N.normalizeKeys({ homeKeys: { given: row, received: row }, homes: [...HOMES.map(({ place }) => ({ place })), ...NO_PLACES.map((place) => ({ place }))] });
      assert.deepEqual(keys.received.map((k) => k.place), [h.place], 'a key to no home is none');
      assert.deepEqual(HOMES.filter((o) => N.holdsKeyFrom(keys, 9, o.place)).map(say), [h.place]);
      assert.deepEqual(HOMES.filter((o) => N.keysGivenTo(keys, o.place).length).map(say), [h.place]);
      for (const p of NO_PLACES) assert.deepEqual([N.holdsKeyFrom(keys, 9, p), N.keysGivenTo(keys, p).length, K.holdsHome(keys, p)], [false, 0, false], p);
      assert.deepEqual(K.keyHomes(keys).map((k) => k.place), HOMES.map(say), 'in order, none doubled');
      // At a visit: the keys the site and the server name.
      const visit = { room: h.kind === 'house' ? 'interior' : h.kind, roomNo: h.room };
      const opens = HOMES.filter((o) => { const at = N.passKeys({ keys: [o.place] }, visit); return h.kind === 'apartment' ? at.aptKey : at.key; }).map(say);
      assert.deepEqual(opens, [h.place], `what opens ${say(h)}`);
    }
    // Before each home had a key, the house's opened every treehouse; it never opened a model home.
    const old = N.normalizeKeys({ received: [{ id: 9, name: 'Bo', place: 'house' }, { id: 9, name: 'Bo', place: 'apartment' }], given: [] });
    assert.deepEqual(ROOMS.filter((h) => N.holdsKeyFrom(old, 9, h.place)).map((h) => h.kind).filter((k) => k === 'model'), []);
    assert.deepEqual(['key', 'aptKey'].map((k) => N.visitKeyPlaces({ room: 'model', roomNo: 0 })[k]), ['', 'apartment']);
    assert.equal(N.visitKeyPlaces({ room: 'shed', roomNo: 1 }).key, '');
    assert.equal(N.visitKeyFlag({ at: 'model' }, { room: 'interior' }), '');
  });

  it('28: its street on the realtime server, which others may join', () => {
    const streets = ownNames(HOMES, (h) => N.homeStreetFor(ME, h.kind === 'house' ? 'interior' : h.kind, h.room), null);
    ownNames(ROOMS, (h) => R.roomStreet(ME, h.kind, h.room), R.readRoomStreet);
    assert.ok(streets.includes('MODEL_7_1'));
    const engine = { streetExists: () => false };
    for (const s of streets) assert.equal(joinableStreet(s, engine), true, s);
    for (const s of ['MODEL_7', 'MODEL_7_0', 'MODEL_7_100', 'MODEL_0_1', 'SHED_7_1', 'APT_7_0']) {
      assert.equal(R.readRoomStreet(s), null, s);
      assert.equal(joinableStreet(s, engine), false, s);
    }
    for (const room of [...NO_KINDS.filter((k) => k !== 'tower'), 'model']) assert.equal(N.homeStreetFor(ME, room), '', room);
    // Your own, by its place: and a name that is no home is no street, not your home street.
    for (const h of ROOMS) assert.equal(N.sharedHomeStreet({ me: ME, inHome: true, place: h.place }), R.roomStreet(ME, h.kind, h.room));
    for (const p of NO_PLACES) assert.equal(N.sharedHomeStreet({ me: ME, inHome: true, place: p }), '', p);
    // The scene of one of your homes is never a public street.
    for (const h of ROOMS) assert.equal(publicStreet({ player: {}, streetTsid: R.homeRoomKey(h.kind, h.room) }), '');
  });

  it('30: its scene on a visit: indoors, "in" it, and found again', () => {
    ownNames(ROOMS, (h) => N.visitSceneTsid(ME, h.kind, h.room), R.readRoomVisit);
    for (const h of ROOMS) {
      const tsid = N.visitSceneTsid(ME, h.kind, h.room);
      assert.deepEqual(N.readVisitScene(tsid), { owner: ME, room: h.kind, floor: h.room });
      assert.equal(indoorReason({ street: { tsid } }), 'a visited home\'s room', tsid);
      assert.equal(arrivalInside({ tsid }), true, tsid);
      assert.equal(N.visitReloadPlan(N.readVisitScene(tsid)), null, 'back to the street the visit came from');
    }
    for (const s of ['MPH_7_MODEL', 'MPH_7_MODEL0', 'MPH_7_MODEL100', 'MPH_7_SHED1']) {
      assert.equal(N.readVisitScene(s), null, s);
      assert.equal(indoorReason({ street: { tsid: s } }), null, s);
    }
    for (const room of [...NO_KINDS.filter((k) => k !== 'tower'), 'model']) assert.equal(N.visitSceneTsid(ME, room), '', room);
  });

  it('30: things may float in every one of your homes, and in nobody\'s else', () => {
    for (const h of ROOMS) {
      assert.ok(NUDGERY_FLOAT_ROOMS.includes(h.kind));
      assert.equal(isOwnedHomeFloatStreet(R.roomStreet(ME, h.kind, h.room)), true, say(h));
      assert.equal(isOwnedHomeFloatStreet(R.homeRoomKey(h.kind, h.room)), true, say(h));
      assert.equal(isOwnedHomeFloatStreet(N.visitSceneTsid(ME, h.kind, h.room)), false, say(h));
    }
    for (const s of ['MODEL_7', 'RH_HOME_MODEL_0', 'RH_HOME_SHED_1']) assert.equal(isOwnedHomeFloatStreet(s), false, s);
  });

  it('31: where you are, and the way back', () => {
    const at = (tsid) => H.homePlaceOf({ owned: true, inHome: true }, { tsid });
    for (const kind of HOME_KIND_NAMES) {
      const tsid = kind === 'model' ? 'RH_HOME_MODEL_2' : kind === 'lot' ? 'RH_HOME_LOT_2' : HOME_KINDS[kind].scene;
      assert.equal(at(tsid), kind);
      assert.equal(H.isHomePlaceTsid(tsid), true, tsid);
      assert.ok(H.HOME_PLACE_TEXT[kind], `${kind} has words`);
      assert.equal(H.atHomeProper(kind), kind === 'house');
    }
    for (const tsid of ['RH_HOME_SHED', 'RH_HOME_MODEL_0', 'GSHED']) assert.deepEqual([at(tsid), H.isHomePlaceTsid(tsid)], [null, false], tsid);
    // No way back leads into a treehouse or a model home: the street at its door does.
    for (const tsid of ['RH_HOME_TREE', 'RH_HOME_MODEL_1']) assert.equal(H.normalizeHomeState({ owned: true, inHome: true, returnLocation: { tsid } }).returnLocation, null, tsid);
  });

  it('12: its garden is tended in that home alone', () => {
    const yards = ROOMS.flatMap((h) => Object.keys(HOME_KINDS[h.kind].yards).map((yard) => ({ h, yard, name: `${yard}${h.room ? `:${h.room}` : ''}` })));
    assert.equal(new Set(yards.map((y) => y.name)).size, yards.length);
    // The owner's state and a visit's view, with a garden in every yard of every home that says whose it is.
    const plots = (name) => ({ gardens: { 1: { plots: { '0-0': { of: name } } } } });
    const row = (h) => (h.kind === 'apartment' ? { balcony: plots(`${h.place} balcony`), bogCellar: plots(`${h.place} bog_cellar`) } : { yard: plots(`${h.place} ${Object.keys(HOME_KINDS[h.kind].yards)[0]}`) });
    const homes = { cult: plots('street'), backYard: plots('back') };
    for (const h of ROOMS) if (h.room) (homes[HOME_KINDS[h.kind].savedRooms] ??= {})[h.room] = row(h); else homes[HOME_KINDS[h.kind].saved] = row(h);
    const st = { cult: 'street', backCult: 'back', roomParts: (kind, n) => ({ cult: `${kind} ${n} cult`, bog: `${kind} ${n} bog` }) };
    const owned = new Set();
    for (const { h, yard, name } of yards) {
      assert.deepEqual(R.readRoomYard(name), { yard, kind: h.kind, room: h.room });
      assert.equal(N.normalizeTendActs([{ id: 'a', yard: name, garden: '1', plot: '0-0', act: 'water' }])[0]?.yard, name);
      assert.equal(N.tendGardensFor(st, name), `${h.kind} ${h.room} ${yard === 'bog_cellar' ? 'bog' : 'cult'}`);
      owned.add(N.tendGardensFor(st, name));
      assert.equal(L.visitGardenPlots({ homes }, name, 1)?.['0-0'].of, `${h.place} ${yard}`, name);
      assert.equal(N.mayTendYard(name, h.kind !== 'apartment', h.kind === 'apartment'), true, name);
      assert.equal(N.mayTendYard(name, h.kind === 'apartment', h.kind !== 'apartment'), false, `${name}, by the other key`);
    }
    assert.equal(owned.size, yards.length);
    for (const yard of ['model', 'model:0', 'model:100', 'tree:0', 'shed', 'shed:1', 'house', 'apartment:1', 'constructor']) {
      assert.equal(R.readRoomYard(yard), null, yard);
      assert.deepEqual(N.normalizeTendActs([{ id: 'a', yard, garden: '1', plot: '0-0', act: 'water' }]), [], yard);
      assert.equal(N.tendGardensFor(st, yard), null, `${yard} is not the home street`);
      assert.equal(L.visitGardenPlots({ homes }, yard, 1), null, yard);
      assert.equal(N.mayTendYard(yard, true, true), false, yard);
    }
  });

  it('13, 15: its animals and trees', () => {
    ownNames(ROOMS, (h) => Y.placePrefix(h.place), (prefix) => Y.placeOfId(`${prefix}a3`).place);
    assert.equal(Y.placeOfId('b:a3').place, 'yard');
    for (const h of ROOMS) {
      const prefix = Y.placePrefix(h.place);
      assert.deepEqual(Y.placeOfId(`${prefix}patch:0`), { place: h.place, id: 'patch:0' });
      const act = (over) => ({ id: 'yd-0123456789abcdef', kind: 'animal', target: `${prefix}a3`, verb: 'pet', from: { id: 9 }, at: 1, ...over });
      assert.deepEqual(
        Y.normalizeYardActs([act(), act({ kind: 'plot', target: `${prefix}patch:0`, verb: 'dig' })]).map((a) => [a.place, a.target]),
        h.kind === 'lot' ? [[h.place, 'a3'], [h.place, 'patch:0']] : [[h.place, 'a3']],
        'digging a Patch in an apt/treehouse/model is the owner\'s; a Quarter lot back yard allows full patch verbs',
      );
      assert.equal(Y.barePlaceAnswer({ place: h.place, animals: [{ id: `${prefix}a3` }, { id: 'a4' }, { id: 'x1:a5' }] }).animals.length, 1);
    }
    ownNames(ROOMS, (h) => Y.placeStreet(h.place));
    for (const p of NO_PLACES) assert.deepEqual([Y.placePrefix(p), Y.placeStreet(p)], [null, ''], p);
    // A prefix no home has names nothing, on the street either.
    for (const target of ['m:a3', 'm0:a3', 'x1:a3', 'm100:a3']) {
      assert.equal(Y.placeOfId(target).id, target);
      assert.deepEqual(Y.normalizeYardActs([{ id: 'yd-0123456789abcdef', kind: 'animal', target, verb: 'pet' }]), [], target);
    }
  });

  it('9: its cabinets', () => {
    const last = S.TOWER_BOX_UID_BASE - 1;
    for (const id of [1, 5, last]) ownNames(HOMES, (h) => S.boxSiteUid(id, null, { place: h.place }), S.boxHomeName);
    for (const h of ROOMS) assert.deepEqual([S.boxPlaceOf(S.boxSiteUid(5, null, { place: h.place })).id, S.boxPlaceOf(S.boxSiteUid(5, null, { place: h.place })).room || 0], [5, h.room]);
    // The older way of saying it is the same number.
    for (const h of ROOMS.filter((r) => r.kind !== 'model')) assert.equal(S.boxSiteUid(5, null, { [h.kind]: true, room: h.room }), S.boxSiteUid(5, null, { place: h.place }));
    // Between two kinds' last and first rooms, and past them all, there is no home; nor is a model home's or lot's 0.
    for (const uid of [200000000 - 5, 300000000 - 5, 300000005, 400000005, 500000005, 99e9]) assert.deepEqual([S.boxHomeName(uid), S.boxPlaceOf(uid).id], uid === 200000000 - 5 || uid === 300000000 - 5 ? [uid < 200000000 ? 'apartment:99' : 'treehouse:99', 999995] : ['', -1], String(uid));
    for (const p of NO_PLACES) assert.equal(S.boxSiteUid(5, null, { place: p }), 0, p);
    // A Tower floor's stay the Tower's.
    for (let f = 0; f < S.TOWER_BOX_FLOORS; f += 1) assert.deepEqual([S.boxPlaceOf(S.boxSiteUid(5, f)).tower, S.boxHomeName(S.boxSiteUid(5, f))], [f, 'house']);
  });

  it('27: a change in one home is told to its visitors, and only that home\'s part changes', () => {
    const save = () => {
      const homes = { decor: { placed: [] } };
      const streets = {};
      for (const h of HOMES) {
        const row = { placed: [{ id: 1, classTsid: 'x', contents: [] }] };
        if (h.kind === 'house') homes.decor = row; else if (h.room) (homes[HOME_KINDS[h.kind].savedRooms] ??= {})[h.room] = row; else homes[HOME_KINDS[h.kind].saved] = row;
        streets[h.kind === 'house' ? HOME_KINDS.house.scene : R.homeRoomKey(h.kind, h.room)] = { features: { 'animal-husbandry': { animals: [{ id: 'a1', classId: 'npc_piggy' }] }, patches: { plots: { 'patch:0': { stage: 'empty' } } } } };
      }
      return { systems: { home: { owned: true }, features: { homes } }, world: { streets } };
    };
    const rowOf = (s, h) => (h.kind === 'house' ? s.systems.features.homes.decor : h.room ? s.systems.features.homes[HOME_KINDS[h.kind].savedRooms][h.room] : s.systems.features.homes[HOME_KINDS[h.kind].saved]);
    const slotOf = (s, h) => s.world.streets[h.kind === 'house' ? HOME_KINDS.house.scene : R.homeRoomKey(h.kind, h.room)].features;
    const before = L.homeLivePrints(save());
    const seen = { home: new Set(), boxes: new Set(), yard: new Set() };
    for (const h of HOMES) {
      for (const [kind, change] of [
        ['home', (s) => { rowOf(s, h).placed[0].x = 5; }],
        ['boxes', (s) => { rowOf(s, h).placed[0].contents = [{ classTsid: 'apple', count: 2 }]; }],
        ['yard', (s) => { slotOf(s, h)['animal-husbandry'].animals.push({ id: 'a2', classId: 'npc_piggy' }); }],
        ...(h.kind === 'house' ? [] : [['yard', (s) => { slotOf(s, h).patches.plots['patch:0'].stage = 'tree'; }]]),
      ]) {
        const s = save();
        change(s);
        const after = L.homeLivePrints(s);
        assert.deepEqual(L.changedHomeKinds(before, after), [kind], `${say(h)} ${kind}`);
        assert.ok(!seen[kind].has(after[kind]), `${say(h)}: the same print as another home's change`);
        seen[kind].add(after[kind]);
      }
    }
  });

  it('25: a visit shows the one home it is at', () => {
    const homes = {};
    for (const h of ROOMS) if (h.room) (homes[HOME_KINDS[h.kind].savedRooms] ??= {})[h.room] = { of: h.place }; else homes[HOME_KINDS[h.kind].saved] = { of: h.place };
    const answer = { owner: { id: ME, name: 'Ada' }, home: { owned: true }, homes, keys: [], insideApartment: true, insideTreehouse: true, rooms: ROOMS.filter((h) => h.room).map((h) => ({ at: h.place, street: 'GTESTBLOCK1', lot: 100 + h.room })) };
    for (const h of ROOMS) {
      const view = N.normalizeHomeView(answer, h.place);
      assert.equal(view.homes[h.kind]?.of, h.place);
      assert.equal(view.at, h.place);
      assert.equal(view[`inside${h.kind[0].toUpperCase()}${h.kind.slice(1)}`], true, say(h));
      assert.deepEqual(Object.keys(view.homes).filter((k) => /Rooms$/.test(k)), [], 'the other rooms are not in this copy');
      if (h.kind === 'model') assert.deepEqual(view.model, { street: 'GTESTBLOCK1', lot: 100 + h.room, style: '' });
    }
    for (const p of [...NO_PLACES, 'model:3']) {
      const view = N.normalizeHomeView(answer, p);
      assert.deepEqual([view.insideModel, view.homes.model, view.model], [false, undefined, null], p);
    }
    // A model home's garden out of its own view, and not out of another's.
    const garden = { yard: { gardens: { 1: { plots: { '0-0': { state: 'crop' } } } } } };
    const view = { at: 'model:1', homes: { model: garden } };
    assert.equal(L.visitGardenPlots(view, 'model:1', 1)?.['0-0'].state, 'crop');
    assert.equal(L.visitGardenPlots(view, 'model:2', 1), null);
  });

  it('33, 34: the finder and the camera know every kind', () => {
    for (const kind of HOME_KIND_NAMES) {
      assert.equal(FINDER_ZONES.filter((z) => z.id === kind).length, 1, kind);
      assert.ok(finderWhere({ zone: kind }) && finderGoLabel({ zone: kind }), kind);
      assert.ok(HOME_INTERIOR_PLACES.includes(kind), kind);
    }
    assert.equal(new Set(FINDER_ZONES.map((z) => z.label)).size, FINDER_ZONES.length);
    assert.deepEqual([finderWhere({ zone: 'shed' }), finderGoLabel({ zone: 'shed' }), HOME_INTERIOR_PLACES.includes('shed')], ['', '', false]);
  });

  it('34: the whole-home picture is of the home you stand in, and of none where that is no home', () => {
    const own = { inHome: true, owned: true, room: 'interior' };
    for (const kind of HOME_KIND_NAMES) assert.equal(homeShotState({ ctx: own, place: kind })?.kind, kind);
    assert.equal(homeShotState({ ctx: own }).kind, 'house', 'none named: the house, as before');
    for (const kind of ['shed', 'constructor', 'street']) assert.equal(homeShotState({ ctx: own, place: kind }), null, kind);
  });

  it('19: a House Radio heard on a visit is that home\'s own', () => {
    const radio = (pick) => ({ placed: [{ classTsid: HOUSE_RADIO_CLASS }], houseRadio: { owned: true, on: true, pick } });
    const v = { decor: radio('track:1'), apartment: radio('track:2'), treehouse: radio('track:3'), model: radio('track:4') };
    assert.deepEqual(['interior', 'apartment', 'treehouse', 'model'].map((room) => visitHouseRadio(v, { room }).house.pick), ['track:1', 'track:2', 'track:3', 'track:4']);
    for (const room of ['shed', 'constructor', 'street', 'tower']) assert.equal(visitHouseRadio(v, { room }), null, room);
  });

  it('10: the house\'s key opens the cabinets of the house, and of no other home', () => {
    assert.equal(S.houseKeyOpens({}, { key: true }), true);
    assert.equal(S.houseKeyOpens({}, { key: false }), false);
    for (const kind of ROOM_KINDS) assert.equal(S.houseKeyOpens({ [kind]: true }, { key: true }), false, kind);
  });

  it('32: the loading card and the Map\'s home card name the home you are in', () => {
    const card = (place) => polCardTitle({ type: 'interior', door: 'X', place }).street;
    assert.deepEqual(['', 'house', 'apartment', 'treehouse', 'model', 'shed', 'constructor'].map(card), ['(Your House)', '(Your House)', '(Your Apartment)', '(Your Treehouse)', '(Your Estate)', '(Your Home)', '(Your Home)']);
    assert.deepEqual(['apartment', 'treehouse', 'model'].map(H.inRoomTitle), ['You are in your apartment', 'You are in your treehouse', 'You are in your estate']);
    for (const place of ['house', 'street', 'tower', 'shed', 'constructor', null]) assert.equal(H.inRoomTitle(place), '', String(place));
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.match(game, /const inRoom = homeState\.owned \? inRoomTitle\(place\) : '';/);
    assert.match(game, /\} else if \(inRoom\) \{\n {4}if \(shortcutWay\) box\.classList\.add\('map-home-return'\);\n {4}title\.textContent = inRoom;/);
  });

  it('the words name the home: never the kind\'s id, never another kind', () => {
    const T = N.NEIGHBOURS_TEXT;
    for (const h of HOMES) {
      const noun = HOME_KINDS[h.kind].noun;
      const lines = [T.revokeConfirm('Bo', h.place), T.keyGiven('Bo', h.place), T.keyTaken('Bo', h.place), T.outRevoked('Ada', h.place), N.outText('locked', 'Ada', h.kind), N.roommateText(h.place), N.placeLockedText(h.place), K.yourHome(null, h.place), K.receivedWords({ place: h.place })];
      for (const line of lines) {
        assert.ok(line.includes(noun), `${say(h)}: ${line}`);
        assert.doesNotMatch(line, /model(?! home)|undefined|:\d/, line);
        for (const other of HOME_KIND_NAMES) if (other !== h.kind) assert.ok(!new RegExp(`\\b${HOME_KINDS[other].noun}\\b`).test(line), `${say(h)}: ${line}`);
        assert.doesNotMatch(line, /[–—]/);
      }
    }
    assert.equal(N.outText('gone', 'Ada', 'model'), 'Ada gave up their estate, so you are outside again.');
    assert.deepEqual(['model:1', 'model:2', 'apartment', 'apartment:1'].map((p) => K.homeName(null, p).label), ['Estate', 'Estate 2', 'Apartment', 'Apartment 2']);
  });
});
