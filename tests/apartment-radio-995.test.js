/**
 * #995 (I374, Austin 2026-12-06: "Let's get vine radio working in apartments"): the House Radio, the
 * Vine Radio's cutting a player places in Decorate (js/house-radio.js, #782), works in your apartment
 * as it does in your house. Ours: Glitch had no radio a player could own (glitch-GameServerJS items:
 * none; vine_radio is only a Tiny Speck deco) and its apartments had no Decorate at all.
 *
 * - Placement: the same piece, placed in Decorate in the apartment's room (its furniture storage is
 *   the house's). There is one House Radio: it plays where it stands, the house (every floor and the
 *   back yard) or the apartment (the room and its balcony, one scene).
 * - Verbs and music: the House Radio's own (Stop / Play, Choose music, Examine; Same as my street
 *   radio by default, or its own pick).
 * - Visitors let into the apartment hear it, as visitors let into the house do: the site sends them
 *   the apartment (Neighbours::homesSlice `apartment`) and the cultivations, so the apartment's slice
 *   carries the radio's state; their "Hear street music instead" covers the whole visit.
 *
 * Run: node --test tests/apartment-radio-995.test.js
 */
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HOUSE_RADIO_CLASS, SAME_AS_STREET, normalizeHouseRadio, visitHouseRadio } from '../public/js/house-radio.js?v=38b3635f';
import { setAmbientMusicConfig } from '../public/js/ambient-music.js?v=e3e11f77';
import { createHomeDecorState } from '../public/js/home-decor.js?v=a0946168';
import { homesFeature, visitorHomeState } from '../public/js/features/homes-feature.js?v=6109ed4d';
import { radioFeature, visitHomeKey } from '../public/js/features/vine-radio-feature.js?v=ae15be5c';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
setAmbientMusicConfig(JSON.parse(read('public/assets/content/ambient-music.json')));

const APT = 'RH_HOME_APT';
const playing = { on: true, pick: 'region:76' };
const owned = { owned: true, on: true, pick: SAME_AS_STREET };
const radioRow = { id: 7, classTsid: HOUSE_RADIO_CLASS, slot: 'floor', x: 300, y: 590, plat: 'chair', facingRight: true, z: 1 };

/** The radio feature's engine, standing in a room of your home or on a visit (as tests/house-radio.test.js). */
function fakeEngine({ tsid = APT, house = null, street = null } = {}) {
  const data = {};
  const lines = [];
  return {
    data,
    lines,
    started: true,
    streetTsid: tsid,
    street: street || { tsid },
    inv: {},
    pc: { currants: 0 },
    homeContext: () => ({ inHome: tsid.startsWith('RH_'), room: tsid === 'RH_HOME_EXT' ? 'street' : 'interior', place: tsid === APT ? 'apartment' : 'house', owned: true }),
    query(name, ...args) {
      if (name === 'homeHouseRadio') return house;
      if (name === 'homeHouseRadioSet') {
        if (!house) return null;
        house.state = normalizeHouseRadio({ ...house.state, ...args[0], owned: true });
        return house.state;
      }
      return null;
    },
    setData(k, v) { data[k] = String(v); },
    param: () => null,
    refreshStreetMusic() {},
    streetMusicNow: () => null,
    setStreetMusicNear() {},
    pushActivity(line) { lines.push(line); },
    say() {},
    save() {},
  };
}

const ownApt = (over = {}) => ({ state: { ...owned }, owned: true, placed: true, here: true, tower: false, street: playing, streetOut: true, piece: null, ...over });

/** homes-feature's engine: at home, in the room `tsid` names. */
const homeEngine = (tsid) => ({ streetTsid: tsid, homeContext: () => ({ inHome: true, owned: true, room: 'interior' }), setData() {}, query: () => null, save() {} });

describe('#995 your apartment plays your House Radio where it stands', () => {
  it('in your apartment it replaces the apartment\'s music with the radio\'s', () => {
    const out = radioFeature.streetMusicOverride({ tsid: APT }, fakeEngine({ house: ownApt() }));
    assert.ok(out, 'the apartment plays the radio');
    assert.equal(out.key, 'region:76');
  });

  it('homes-feature: a House Radio standing in the apartment plays there; one standing in the house does not', () => {
    homesFeature.restore({ decor: createHomeDecorState({ starterKit: true, houseRadio: owned }), cult: { radioOut: true, radio: playing }, apartment: { placed: [radioRow] } }, null);
    const there = homesFeature.homeHouseRadio(homeEngine(APT));
    assert.equal(there.here, true, 'the apartment is a place it plays');
    assert.equal(there.placed, true, 'it stands in the apartment');
    assert.equal(homesFeature.homeHouseRadio(homeEngine('RH_HOME_INT')).placed, false, 'the house keeps its own music while the radio stands in the apartment');
    assert.equal(homesFeature.homeHouseRadioState().placed, true, 'the Vine Radio sheet reads it as standing (owned)');
    // Moved back to the house: the house plays it, the apartment does not.
    homesFeature.restore({ decor: createHomeDecorState({ starterKit: true, houseRadio: owned, placed: [radioRow] }), cult: { radioOut: true, radio: playing }, apartment: { placed: [] } }, null);
    assert.equal(homesFeature.homeHouseRadio(homeEngine(APT)).placed, false);
    assert.equal(homesFeature.homeHouseRadio(homeEngine('RH_HOME_INT')).placed, true);
  });

  it('Decorate in the apartment offers it (it still never goes on a Tower floor)', () => {
    const src = read('public/js/features/homes-feature.js');
    const tray = src.slice(src.indexOf('const list = listPlaceable(decor, engine.inv)'));
    const line = tray.slice(0, tray.indexOf('\n'));
    assert.ok(!/inApartment\(\)\) && row\.classTsid === HOUSE_RADIO_CLASS/.test(line), line);
    assert.match(line, /row\.classTsid === HOUSE_RADIO_CLASS && houseRadioRefusalHere\(\)/);
  });

  it('its owner\'s menu in the apartment is the House Radio\'s: Stop and Play keep its switch', () => {
    const house = ownApt();
    const engine = fakeEngine({ house });
    assert.equal(radioFeature._verb(engine, 'radio_stop'), true);
    assert.equal(house.state.on, false);
    assert.equal(radioFeature.streetMusicOverride({ tsid: APT }, engine), null);
    radioFeature._verb(engine, 'radio_play');
    assert.equal(radioFeature.streetMusicOverride({ tsid: APT }, engine).key, 'region:76');
  });

  it('the save carries the apartment\'s own choice with the apartment, so a visitor let into the apartment reads it', () => {
    homesFeature.restore({ decor: createHomeDecorState({ starterKit: true, houseRadio: { owned: true, on: true, pick: 'region:27' } }), apartment: { placed: [radioRow] } }, null);
    // A save without one: the apartment's choice starts at the default (on, the same as the street radio).
    const saved = JSON.parse(JSON.stringify(homesFeature.save()));
    assert.deepEqual(saved.apartment.houseRadio, { owned: true, on: true, pick: SAME_AS_STREET });
    // Its own choice, set there, keeps with the apartment; the house's stays the house's.
    homesFeature.homeHouseRadioSet({ pick: 'region:76' }, homeEngine(APT));
    const again = JSON.parse(JSON.stringify(homesFeature.save()));
    assert.deepEqual(again.apartment.houseRadio, { owned: true, on: true, pick: 'region:76' });
    assert.deepEqual(again.decor.houseRadio, { owned: true, on: true, pick: 'region:27' });
    homesFeature.restore(again, null);
    assert.equal(homesFeature.homeHouseRadio(homeEngine(APT)).state.pick, 'region:76');
  });
});

describe('#995 visitors let into the apartment hear it', () => {
  // What the site sends one let into the apartment only (Neighbours::forVisitor: no house decor).
  const view = {
    owner: { id: 42, name: 'Pip' },
    homes: { cult: { radioOut: true, radio: playing }, apartment: { placed: [radioRow], houseRadio: owned } },
  };

  it('the apartment\'s visit scene carries the House Radio when it stands there', () => {
    const v = visitorHomeState(view);
    const out = visitHouseRadio(v, { owner: 'Pip', ownerId: 42, room: 'apartment' });
    assert.deepEqual(out, { owner: 'Pip', ownerId: '42', house: owned, street: playing, streetOut: true });
    // Standing in the house instead: the apartment keeps its own music, and the house plays it.
    const inHouse = visitorHomeState({ ...view, homes: { ...view.homes, decor: { placed: [radioRow], houseRadio: owned }, apartment: { placed: [], houseRadio: owned } } });
    assert.equal(visitHouseRadio(inHouse, { owner: 'Pip', ownerId: 42, room: 'apartment' }), null);
    assert.ok(visitHouseRadio(inHouse, { owner: 'Pip', ownerId: 42 }));
    // And the house is quiet while it stands in the apartment.
    assert.equal(visitHouseRadio(visitorHomeState({ ...view, homes: { ...view.homes, decor: { placed: [], houseRadio: owned } } }), { owner: 'Pip', ownerId: 42 }), null);
    const nb = read('public/js/features/neighbours-mp-feature.js');
    assert.match(nb, /houseRadio: room === 'interior' \|\| room === 'tower' \|\| room === 'apartment' \|\| room === 'treehouse' \|\| room === 'model' \|\| room === 'lot' \? visitHouseRadio\(visitorHomeState\(visit\.view\), \{ owner: visit\.name, ownerId: visit\.owner, room \}\) : null,/);
    assert.match(nb, /const housePiece = room === 'interior' \|\| room === 'tower' \|\| room === 'apartment' \|\| room === 'treehouse' \|\| room === 'model' \|\| room === 'lot' \?/);
  });

  it('the visitor hears it in the apartment, and "Hear street music instead" covers the visit', () => {
    const houseRadio = visitHouseRadio(visitorHomeState(view), { owner: 'Pip', ownerId: 42, room: 'apartment' });
    const apt = { tsid: 'MPH_42_APT', houseRadio };
    const engine = fakeEngine({ tsid: 'MPH_42_APT', street: apt });
    assert.equal(radioFeature.streetMusicOverride(apt, engine).key, 'region:76');
    assert.equal(visitHomeKey('MPH_42_APT'), 'MPH_42', 'one visit key for the apartment too');
    radioFeature._verb(engine, 'radio_optout');
    assert.equal(engine.data.radioOptOut, '1');
    assert.equal(radioFeature.streetMusicOverride(apt, engine), null, 'the apartment\'s own music for this visit');
    radioFeature._verb(engine, 'radio_optin');
    assert.equal(radioFeature.streetMusicOverride(apt, engine).key, 'region:76');
  });
});

after(() => {
  homesFeature.restore(null, null);
});

describe('#995 the apartment\'s own words', () => {
  it('its menu and lines name the apartment, not the house', () => {
    const house = ownApt({ apartment: true });
    const engine = fakeEngine({ house });
    radioFeature._verb(engine, 'radio_stop');
    assert.ok(engine.lines.some((l) => /Your apartment plays its own music/.test(l)), engine.lines.join(' | '));
    radioFeature._verb(engine, 'radio_play');
  });
});
