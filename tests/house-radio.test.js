/**
 * The House Radio (report #782; Austin's rulings 2026-11-28; ours: Glitch had no music item for
 * homes). js/house-radio.js holds the rules, features/vine-radio-feature.js plays it and runs its
 * menu and sheet, features/homes-feature.js keeps it with the house's decor and places it.
 *
 * 1. What it plays: the same as the Vine Radio by default, its own pick, and every fallback to the
 *    house's own music.
 * 2. Where: every house floor and the back yard, never the Tower; the door keeps the same music.
 * 3. Getting it: 2,000 currants, only with the Vine Radio, one per house, into furniture storage.
 * 4. Placing it in Decorate: a piece of its own pane, never on a Tower floor, never from a house file.
 * 5. Visitors let in hear it on every floor; their street-music switch covers the whole visit.
 * 6. Never traded (Austin 2026-11-28, a hard rule): every sell, auction, mail, give, trade and drop
 *    path refuses it.
 * 7. Its art: built by tools/house-radio-art from CC0 sources, feet on the floor line.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  HOUSE_RADIO_ART,
  HOUSE_RADIO_CLASS,
  HOUSE_RADIO_DECOR,
  HOUSE_RADIO_PRICE,
  HOUSE_RADIO_TEXT,
  SAME_AS_STREET,
  houseRadioBuyCheck,
  houseRadioPick,
  houseRadioPlaceRefusal,
  houseRadioPlaced,
  houseRadioPlaysHere,
  houseRadioRefusal,
  houseRadioRowState,
  normalizeHouseRadio,
  visitHouseRadio,
} from '../public/js/house-radio.js?v=5a0a31db';
import { radioPlaylist } from '../public/js/vine-radio.js?v=73986513';
import { setAmbientMusicConfig } from '../public/js/ambient-music.js?v=b22467eb';
import { createHomeDecorState, displayRefusal, furnitureDef, isFurniture, listPlaceable, placeFurniture } from '../public/js/home-decor.js?v=e708da46';
import { furniturePane, trayFilters } from '../public/js/ui/home-builder.js?v=51e69495';
import { validateHouseFile } from '../public/js/house-file.js?v=5b33e6ad';
import { untradeableReason, addToGoods } from '../public/js/trade.js?v=c643b09d';
import { giveReason, boxReason } from '../public/js/gifts.js?v=aee49910';
import { MAIL_REFUSED, mailAttachSlots, sendMail, createMailboxState } from '../public/js/mailbox.js?v=4d3ac590';
import { shareReason } from '../public/js/drops-mp.js?v=8bc07f57';
import { canSellClass } from '../public/js/home-street-mp.js?v=4559c746';
import { vendorSell, vendorSellValue } from '../public/js/vendor.js?v=ca08a43b';
import { auctionable } from '../public/js/auctions.js?v=d47622da';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=f2b875a0';
import { ensureFurnitureItems, homesFeature } from '../public/js/features/homes-feature.js?v=5b4a8917';
import { radioFeature, visitHomeKey } from '../public/js/features/vine-radio-feature.js?v=bbaa9ece';
import { RADIO_PANEL_ID } from '../public/js/vine-radio.js?v=73986513';
import { page } from './social-fake-dom.js';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));
const ambient = json('public/assets/content/ambient-music.json');
setAmbientMusicConfig(ambient);
const trade = json('public/assets/content/trade-items.json');

const playing = { on: true, pick: 'region:76' };
const owned = { owned: true, on: true, pick: SAME_AS_STREET };

describe('1. what it plays, and each fallback to the house\'s own music', () => {
  it('starts on, set to the same as the street radio; unknown picks read as that default', () => {
    assert.deepEqual(normalizeHouseRadio(), { owned: false, on: true, pick: SAME_AS_STREET });
    assert.deepEqual(normalizeHouseRadio({ owned: true, on: false, pick: 'nonsense' }), { owned: true, on: false, pick: SAME_AS_STREET });
    assert.deepEqual(normalizeHouseRadio({ owned: true, pick: 'region:27' }), { owned: true, on: true, pick: 'region:27' });
    assert.deepEqual(normalizeHouseRadio({ owned: true, pick: 'blocks', blocks: ['musicblock_d_blue_01', 'bad id'] }).blocks, ['musicblock_d_blue_01']);
  });

  it('"Same as my street radio" follows the Vine Radio\'s pick, live', () => {
    assert.deepEqual(houseRadioPick({ house: owned, placed: true, street: playing, streetOut: true }), { pick: 'region:76', same: true });
    assert.deepEqual(houseRadioPick({ house: owned, placed: true, street: { on: true, pick: 'track:Tubamaphone_1292397289' }, streetOut: true }), { pick: 'track:Tubamaphone_1292397289', same: true });
    assert.deepEqual(houseRadioPick({ house: owned, placed: true, street: { on: true, pick: 'blocks', blocks: ['musicblock_d_blue_01'] }, streetOut: true }), { pick: 'blocks', blocks: ['musicblock_d_blue_01'], same: true });
  });

  it('its own pick plays whatever the street radio does', () => {
    const own = { owned: true, on: true, pick: 'region:27' };
    assert.deepEqual(houseRadioPick({ house: own, placed: true, street: { on: false, pick: '' }, streetOut: false }), { pick: 'region:27', same: false });
    assert.deepEqual(houseRadioPick({ house: { ...own, pick: 'blocks', blocks: ['musicblock_d_red_02'] }, placed: true }), { pick: 'blocks', blocks: ['musicblock_d_red_02'], same: false });
  });

  it('falls back to the house\'s own music: street radio stopped, on street style music or put away', () => {
    assert.equal(houseRadioPick({ house: owned, placed: true, street: { on: false, pick: 'region:76' }, streetOut: true }), null, 'stopped');
    assert.equal(houseRadioPick({ house: owned, placed: true, street: { on: false, pick: '' }, streetOut: true }), null, 'street style music');
    assert.equal(houseRadioPick({ house: owned, placed: true, street: playing, streetOut: false }), null, 'put away');
    assert.equal(houseRadioPick({ house: owned, placed: true, street: null, streetOut: true }), null, 'never chosen');
  });

  it('falls back when switched off, not bought, or not standing in the house', () => {
    assert.equal(houseRadioPick({ house: { ...owned, on: false }, placed: true, street: playing, streetOut: true }), null, 'off');
    assert.equal(houseRadioPick({ house: { ...owned, owned: false }, placed: true, street: playing, streetOut: true }), null, 'not bought');
    assert.equal(houseRadioPick({ house: owned, placed: false, street: playing, streetOut: true }), null, 'in storage');
  });

  it('the same pick makes the same playlist key, so the door never restarts it (#474)', () => {
    const street = radioPlaylist('region:76', { config: ambient });
    const pick = houseRadioPick({ house: owned, placed: true, street: playing, streetOut: true });
    const house = radioPlaylist(pick.pick, { config: ambient });
    assert.equal(house.key, street.key);
    assert.deepEqual(house.tracks, street.tracks);
    // game.js keeps a playlist already playing when the theme is the same radio:<key>.
    assert.match(read('public/game.js'), /if \(!opts\.force && playing && \(!list\.loop \|\| ambientTrackUrl === list\.tracks\[0\]\)\) \{/);
  });
});

/** A small engine for the radio feature, standing somewhere at home or on a visit. */
function fakeEngine({ tsid = 'RH_HOME_INT', house = null, street = null, houseScene = null } = {}) {
  const data = {};
  let refreshed = 0;
  const lines = [];
  return {
    data,
    lines,
    get refreshed() { return refreshed; },
    started: true,
    streetTsid: tsid,
    street: street || { tsid },
    inv: {},
    pc: { currants: 0 },
    homeContext: () => ({ inHome: tsid.startsWith('RH_'), room: tsid === 'RH_HOME_EXT' ? 'street' : 'interior', owned: true }),
    query(name, ...args) {
      if (name === 'homeHouseRadio') return house;
      if (name === 'homeHouseRadioSet') {
        if (!house) return null;
        house.state = normalizeHouseRadio({ ...house.state, ...args[0], owned: true });
        return house.state;
      }
      if (name === 'homeHouseRadioState') return houseScene;
      return null;
    },
    setData(k, v) { data[k] = String(v); },
    param: () => null,
    refreshStreetMusic() { refreshed += 1; },
    streetMusicNow: () => null,
    setStreetMusicNear() {},
    pushActivity(line) { lines.push(line); },
    say() {},
    save() {},
  };
}

const ownHouse = (over = {}) => ({ state: { ...owned }, owned: true, placed: true, here: true, tower: false, street: playing, streetOut: true, piece: null, ...over });

describe('2. every house floor, the back yard, and the Tower (#1923)', () => {
  it('plays in indoor home scenes (house, Tower, apartment, treehouse, estate)', () => {
    assert.equal(houseRadioPlaysHere({ room: 'interior' }), true);
    assert.equal(houseRadioPlaysHere({ room: 'interior', tower: true }), true);
    assert.equal(houseRadioPlaysHere({ room: 'street' }), false);
  });

  it('in your house it replaces the house music with the street radio\'s, on any floor', () => {
    const out = radioFeature.streetMusicOverride({ tsid: 'RH_HOME_INT' }, fakeEngine({ house: ownHouse() }));
    assert.equal(out.key, 'region:76');
    assert.equal(out.tracks.length, 7);
  });

  it('in your Tower it plays the Tower radio\'s music (#1923); a radio in storage or switched off leaves default music', () => {
    const towerOut = radioFeature.streetMusicOverride({ tsid: 'RH_HOME_INT' }, fakeEngine({ house: ownHouse({ here: true, tower: true }) }));
    assert.equal(towerOut.key, 'region:76');
    assert.equal(radioFeature.streetMusicOverride({ tsid: 'RH_HOME_INT' }, fakeEngine({ house: ownHouse({ here: true, tower: true, placed: false }) })), null);
    assert.equal(radioFeature.streetMusicOverride({ tsid: 'RH_HOME_INT' }, fakeEngine({ house: ownHouse({ placed: false }) })), null);
    assert.equal(radioFeature.streetMusicOverride({ tsid: 'RH_HOME_INT' }, fakeEngine({ house: ownHouse({ state: { ...owned, on: false } }) })), null);
    assert.equal(radioFeature.streetMusicOverride({ tsid: 'RH_HOME_INT' }, fakeEngine({ house: null })), null, 'no House Radio bought');
  });

  it('homes-feature tells a house floor from a Tower floor by the room being entered (asked mid-build)', () => {
    const src = read('public/js/features/homes-feature.js');
    assert.match(src, /const tower = towerApi\.currentFloor\(\) != null;\n\s+const apartment = engine\.streetTsid === APARTMENT_TSID;\n\s+const treehouse = engine\.streetTsid === TREEHOUSE_TSID;\n\s+const model = modelRoomOfTsid\(engine\.streetTsid\);\n\s+const lotRoom = lotRoomOfTsid\(engine\.streetTsid\);\n\s+const here = engine\.streetTsid === HOME_INTERIOR_TSID \|\| apartment \|\| treehouse \|\| Boolean\(model\) \|\| Boolean\(lotRoom\);/);
  });

  it('its owner\'s menu is Stop (Play when off), Choose music, Examine; Stop and Play keep the switch', () => {
    const house = ownHouse();
    const engine = fakeEngine({ house });
    assert.equal(radioFeature._verb(engine, 'radio_stop'), true);
    assert.equal(house.state.on, false);
    assert.equal(radioFeature.streetMusicOverride({ tsid: 'RH_HOME_INT' }, engine), null);
    radioFeature._verb(engine, 'radio_play');
    assert.equal(house.state.on, true);
    assert.equal(radioFeature.streetMusicOverride({ tsid: 'RH_HOME_INT' }, engine).key, 'region:76');
    assert.ok(engine.lines.includes(HOUSE_RADIO_TEXT.stopLine));
  });
});

describe('3. getting it: 2,000 currants, only with the Vine Radio; #995 then as many more as wanted', () => {
  it('the check: the Vine Radio first, then the price; no cap (tests/house-radio-second-995.test.js)', () => {
    assert.equal(HOUSE_RADIO_PRICE, 2000);
    assert.equal(houseRadioBuyCheck({ vineOwned: false, currants: 9999 }).reason, 'vine');
    assert.equal(houseRadioBuyCheck({ vineOwned: true, owned: true, count: 2, currants: 9999 }).ok, true);
    assert.deepEqual(houseRadioBuyCheck({ vineOwned: true, currants: 1999 }), { ok: false, reason: 'short', text: 'You need 2,000 currants', price: 2000, more: false });
    assert.equal(houseRadioBuyCheck({ vineOwned: true, currants: 2000 }).ok, true);
  });

  it('the row reads offer, then Another House Radio (#995) once one is owned, placed or not', () => {
    assert.equal(houseRadioRowState({ owned: false }), 'offer');
    assert.equal(houseRadioRowState({ owned: true, placed: false }), 'another');
    assert.equal(houseRadioRowState({ owned: true, placed: true }), 'another');
    assert.equal(houseRadioRowState({ owned: true, placed: true, count: 2, stored: 0 }), 'another');
  });

  it('buying takes 2,000 from the purse once and puts one House Radio in furniture storage, never the pack', () => {
    homesFeature.restore({ decor: createHomeDecorState({ starterKit: true }) }, null);
    const engine = { pc: { currants: 2500 }, inv: {}, query: (n) => (n === 'vineRadioOwned' ? true : null), homeContext: () => ({ inHome: false, owned: true }), toast() {}, pushActivity() {}, playSound() {}, updateHud() {}, save() {}, setData() {} };
    assert.deepEqual(homesFeature.homeHouseRadioBuy(engine), { ok: true });
    assert.equal(engine.pc.currants, 500);
    const st = homesFeature._state();
    assert.equal(st.houseDecor.storage[HOUSE_RADIO_CLASS], 1);
    assert.equal(st.houseDecor.houseRadio.owned, true);
    assert.equal(engine.inv[HOUSE_RADIO_CLASS], undefined);
    // #995: another is for sale to an owner, and another after that.
    const rich = { ...engine, pc: { currants: 9000 } };
    assert.deepEqual(homesFeature.homeHouseRadioBuy(rich), { ok: true });
    assert.equal(rich.pc.currants, 7000);
    assert.deepEqual(homesFeature.homeHouseRadioBuy(rich), { ok: true }, 'no cap');
    assert.equal(rich.pc.currants, 5000);
    assert.equal(engine.pc.currants, 500);
    // The state saves with the house's decor and comes back.
    const saved = JSON.parse(JSON.stringify(homesFeature.save()));
    homesFeature.restore(saved, null);
    assert.equal(homesFeature._state().houseDecor.houseRadio.owned, true);
  });

  it('without the Vine Radio, or short of currants, nothing is spent', () => {
    homesFeature.restore({ decor: createHomeDecorState({ starterKit: true }) }, null);
    const base = { inv: {}, homeContext: () => ({ owned: true }), toast() {}, pushActivity() {}, playSound() {}, updateHud() {}, save() {}, setData() {} };
    const noVine = { ...base, pc: { currants: 5000 }, query: () => null };
    assert.equal(homesFeature.homeHouseRadioBuy(noVine).reason, 'vine');
    assert.equal(noVine.pc.currants, 5000);
    const poor = { ...base, pc: { currants: 1999 }, query: (n) => (n === 'vineRadioOwned' ? true : null) };
    assert.equal(homesFeature.homeHouseRadioBuy(poor).reason, 'short');
    assert.equal(poor.pc.currants, 1999);
  });

  it('pays as a furniture style does: the purse in the save, no new money path', () => {
    const src = read('public/js/features/homes-feature.js');
    const buy = src.slice(src.indexOf('function buyHouseRadio('), src.indexOf('async function decorateHouseRadio('));
    assert.match(buy, /engine\.pc\.currants = Math\.max\(0, purse - check\.price\);/);
    assert.ok(!/fetch|account\.|ledger\//.test(buy));
  });
});

describe('4. placing it in Decorate', () => {
  it('is a placeable floor piece with its own "radio" filter in the tray', () => {
    assert.equal(furnitureDef(HOUSE_RADIO_CLASS), HOUSE_RADIO_DECOR);
    assert.equal(isFurniture(HOUSE_RADIO_CLASS), true);
    assert.equal(furniturePane(HOUSE_RADIO_CLASS), 'radios');
    const state = createHomeDecorState({ storage: { [HOUSE_RADIO_CLASS]: 1 } });
    const rows = listPlaceable(state, {});
    assert.ok(rows.some((r) => r.classTsid === HOUSE_RADIO_CLASS && r.stored === 1));
    assert.ok(trayFilters(rows).some((f) => f.id === 'radios' && f.label === '1 radio'));
  });

  it('stands on the floor and comes off it like other furniture; its state keeps on house and Tower floors (#1923)', () => {
    const state = createHomeDecorState({ storage: { [HOUSE_RADIO_CLASS]: 1 }, houseRadio: { owned: true, pick: 'region:27' } });
    const out = placeFurniture(state, {}, HOUSE_RADIO_CLASS, { x: 500 });
    assert.equal(out.ok, true);
    assert.equal(out.item.slot, 'floor');
    assert.ok(houseRadioPlaced([state]));
    assert.equal(state.storage[HOUSE_RADIO_CLASS], undefined);
    assert.deepEqual(state.houseRadio, { owned: true, on: true, pick: 'region:27' });
    assert.deepEqual(createHomeDecorState({ layout: 'tower', houseRadio: { owned: true, pick: 'region:76' } }).houseRadio, { owned: true, on: true, pick: 'region:76' });
  });

  it('may be placed on a Tower floor (#1923), and refuses a second radio in the same place', () => {
    const src = read('public/js/features/homes-feature.js');
    assert.equal(houseRadioPlaceRefusal({ tower: true }), '');
    assert.equal(houseRadioPlaceRefusal({ standingHere: true }), HOUSE_RADIO_TEXT.oneHere);
    assert.match(src, /const radioNo = classTsid === HOUSE_RADIO_CLASS \? houseRadioRefusalHere\(\) : '';\n\s+if \(radioNo\) \{\n\s+engine\.toast\?\.\(radioNo, 2600\);\n\s+return;/);
    assert.match(src, /filter\(\(row\) => !\(row\.classTsid === HOUSE_RADIO_CLASS && houseRadioRefusalHere\(\)\)/);
    assert.match(src, /return houseRadioPlaceRefusal\(\{ standingHere:/);
  });

  it('a house file cannot make one', () => {
    const out = validateHouseFile({ format: 'groddle-house', version: 1, segments: 9, floors: [{ pieces: [{ class: HOUSE_RADIO_CLASS, x: 400 }] }] });
    assert.ok(out.problems.some((p) => /House Radio/.test(p.msg)));
    assert.ok(!JSON.stringify(out.house || {}).includes(HOUSE_RADIO_CLASS));
  });

  it('a Storage Display Box will not hold it (it is furniture)', () => {
    assert.equal(displayRefusal({ classTsid: 'bag_furniture_sdb' }, HOUSE_RADIO_CLASS).reason, 'bad_item');
  });
});

describe('5. visitors let in hear it on every floor; their switch covers the whole visit', () => {
  const view = {
    decor: { placed: [{ id: 1, classTsid: HOUSE_RADIO_CLASS, slot: 'floor', x: 500, y: 590 }], houseRadio: { owned: true, on: true, pick: SAME_AS_STREET } },
    floors: { upper: [] },
    cult: { radioOut: true, radio: playing },
  };

  it('a visit scene carries the House Radio only when it is owned and stands in the house', () => {
    assert.deepEqual(visitHouseRadio(view, { owner: 'Pip', ownerId: 42 }), { owner: 'Pip', ownerId: '42', house: { owned: true, on: true, pick: SAME_AS_STREET }, street: playing, streetOut: true });
    assert.equal(visitHouseRadio({ ...view, decor: { ...view.decor, placed: [] } }), null);
    assert.equal(visitHouseRadio({ ...view, decor: { ...view.decor, houseRadio: { owned: false } } }), null);
    // Upstairs counts too: it plays on every floor wherever it stands.
    assert.ok(visitHouseRadio({ ...view, decor: { ...view.decor, placed: [] }, floors: { upper: [{ placed: view.decor.placed }] } }));
    // Lane treehome1206: one standing in the owner's treehouse plays for a visitor let in there, with the treehouse's own choice.
    const tree = { ...view, decor: { ...view.decor, placed: [] }, treehouse: { placed: view.decor.placed, houseRadio: { owned: true, on: false, pick: SAME_AS_STREET } } };
    assert.deepEqual(visitHouseRadio(tree, { owner: 'Pip', ownerId: 42, room: 'treehouse' })?.house, { owned: true, on: false, pick: SAME_AS_STREET });
    assert.equal(visitHouseRadio(tree, { owner: 'Pip', ownerId: 42 }), null, 'not in the house');
    assert.equal(visitHouseRadio(view, { owner: 'Pip', ownerId: 42, room: 'treehouse' }), null, 'none in the treehouse');
    // ... and the owner's: the treehouse is a place of its own in houseRadioPlaces (one each), its choice kept with it.
    const hf = read('public/js/features/homes-feature.js');
    assert.match(hf, /\{ place: 'treehouse', here: inTreehouse\(\), standing: houseRadioInTreehouse\(\) \}/);
    assert.match(hf, /\{ place: 'house', here: !builtToSize\(\) && !inTower\(\) && !inLotHome\(\), standing: houseRadioInHouse\(\) \}/);
    // #2071: a second Quarter lot of yours is a place of its own, not the house again.
    assert.match(hf, /\(\{ place: 'lot', here: inLotHome\(\) && scene\.lotRoom === n, standing: houseRadioPlaced\(\[l\.decor\]\) \}\)/);
    assert.match(hf, /function builtToSize\(\) \{\n\s+return inApartment\(\) \|\| inTreehouse\(\) \|\| inModelHome\(\);/);
    assert.match(hf, /if \(engine\?\.streetTsid === TREEHOUSE_TSID\) \{\n\s+const tree = treehouseDecor\(\);/);
    const nb = read('public/js/features/neighbours-mp-feature.js');
    assert.match(nb, /houseRadio: room === 'interior' \|\| room === 'tower' \|\| room === 'apartment' \|\| room === 'treehouse' \|\| room === 'model' \|\| room === 'lot' \? visitHouseRadio\(visitorHomeState\(visit\.view\), \{ owner: visit\.name, ownerId: visit\.owner, room \}\) : null,/);
    assert.match(read('public/game.js'), /houseRadio: scene\.houseRadio \|\| null,/);
  });

  it('the visitor hears it in the house, opts out on the street for the whole visit, then opts back in', () => {
    const houseRadio = visitHouseRadio(view, { owner: 'Pip', ownerId: 42 });
    const house = { tsid: 'MPH_42_IN', houseRadio };
    const upstairs = { tsid: 'MPH_42_IN1', houseRadio };
    const engine = fakeEngine({ tsid: 'MPH_42_IN', street: house });
    assert.equal(radioFeature.streetMusicOverride(house, engine).key, 'region:76');
    assert.equal(radioFeature.streetMusicOverride(upstairs, { ...engine, streetTsid: 'MPH_42_IN1' }).key, 'region:76', 'every floor');
    // "Hear street music instead", chosen on the street, holds in the house.
    const streetEngine = fakeEngine({ tsid: 'MPH_42', street: { tsid: 'MPH_42', homeRadio: { owner: 'Pip', ownerId: '42', state: playing } } });
    radioFeature._verb(streetEngine, 'radio_optout');
    assert.equal(radioFeature.streetMusicOverride(house, engine), null, 'the house\'s own music for this visit');
    assert.equal(radioFeature.streetMusicOverride(upstairs, { ...engine, streetTsid: 'MPH_42_IN1' }), null);
    radioFeature._verb(engine, 'radio_optin');
    assert.equal(radioFeature.streetMusicOverride(house, engine).key, 'region:76');
    // And from inside the house, too.
    radioFeature._verb(engine, 'radio_optout');
    assert.equal(engine.data.radioOptOut, '1');
    assert.equal(radioFeature.streetMusicOverride(house, engine), null);
    radioFeature._verb(engine, 'radio_optin');
  });

  it('a visit\'s rooms share one home key (street, house floors, Tower floors)', () => {
    assert.equal(visitHomeKey('MPH_42'), 'MPH_42');
    assert.equal(visitHomeKey('MPH_42_IN'), 'MPH_42');
    assert.equal(visitHomeKey('MPH_42_IN2'), 'MPH_42');
    assert.equal(visitHomeKey('MPH_42_T3'), 'MPH_42');
  });

  it('a visitor\'s menu is the street-music switch and Examine only', () => {
    const feature = read('public/js/features/vine-radio-feature.js');
    const visitor = feature.slice(feature.indexOf('function visitorVerbs('), feature.indexOf('function runRadioVerb('));
    assert.ok(!/radio_choose|radio_stop|radio_next/.test(visitor));
    assert.equal(HOUSE_RADIO_TEXT.streetInsteadTip, 'Just for you, for this visit. The radio comes back next time.');
  });

  it('the site sends decor (and so the House Radio) only to a visitor allowed inside', () => {
    const site = (() => { try { return readFileSync(join(process.env.GRODDLE_SITE_DIR || join(root, '..', 'groddle-afternoon-site'), 'src/Neighbours.php'), 'utf8'); } catch { return null; } })();
    if (!site) return;
    assert.match(site, /unset\(\$homes->decor, \$homes->floors, \$homes->backYard, \$homes->yardStyle(, \$homes->apartment)?\);/);
  });
});

describe('6. never sold, auctioned, mailed, given, traded or dropped (a hard rule)', () => {
  before(() => ensureFurnitureItems());

  it('the rule itself', () => {
    assert.equal(houseRadioRefusal(HOUSE_RADIO_CLASS), HOUSE_RADIO_TEXT.noTrade);
    assert.equal(houseRadioRefusal('furniture_chair'), '');
    assert.equal(HOUSE_RADIO_DECOR.noTrade, true);
  });

  it('vendors: never in a sell list, and a sale is refused', () => {
    assert.equal(ITEM_CATALOG[HOUSE_RADIO_CLASS].sellable, false);
    assert.deepEqual(vendorSellValue(HOUSE_RADIO_CLASS, 1), { unit: 0, total: 0 });
    const inv = { [HOUSE_RADIO_CLASS]: 1 };
    const pc = { currants: 0 };
    const out = vendorSell(pc, inv, [], HOUSE_RADIO_CLASS, 1);
    assert.equal(out.ok, false);
    assert.equal(inv[HOUSE_RADIO_CLASS], 1);
    assert.equal(pc.currants, 0);
  });

  it('the Auction House: not auctionable, even with a table that names it', () => {
    assert.equal(auctionable(HOUSE_RADIO_CLASS, trade), false);
    assert.equal(auctionable(HOUSE_RADIO_CLASS, { items: { [HOUSE_RADIO_CLASS]: { max: 1 } } }), false);
    assert.equal(auctionable(HOUSE_RADIO_CLASS, null), false);
    assert.equal(auctionable('apple', trade), true);
    assert.match(read('public/js/features/auctions-feature.js'), /if \(!auctionable\(c, haveMine \? null : table\)\) continue;/);
  });

  it('mail: never attached, and a letter carrying it is refused', () => {
    // The site's own list (data/mail.json) stays as it is: its ledger carries no such class, so it refuses it too.
    assert.ok(!Object.hasOwn(MAIL_REFUSED, HOUSE_RADIO_CLASS));
    assert.deepEqual(mailAttachSlots([{ classTsid: HOUSE_RADIO_CLASS, count: 1 }, { classTsid: 'apple', count: 2 }]).map((s) => s.classTsid), ['apple']);
    const state = createMailboxState();
    const inv = { [HOUSE_RADIO_CLASS]: 1 };
    const out = sendMail(state, { currants: 100 }, inv, { recipient: 'Amp', text: 'Here', attachment: { classTsid: HOUSE_RADIO_CLASS, count: 1 } });
    assert.equal(out.ok, false);
    assert.equal(inv[HOUSE_RADIO_CLASS], 1);
  });

  it('giving: refused, and a Gift Box will not hold it', () => {
    assert.equal(giveReason(HOUSE_RADIO_CLASS, { items: { [HOUSE_RADIO_CLASS]: { max: 1 } } }), HOUSE_RADIO_TEXT.noTrade);
    assert.ok(boxReason(HOUSE_RADIO_CLASS, trade));
  });

  it('the trade window: refused, even with a table that names it', () => {
    assert.equal(untradeableReason(HOUSE_RADIO_CLASS, { items: { [HOUSE_RADIO_CLASS]: { max: 1 } } }), HOUSE_RADIO_TEXT.noTrade);
    assert.equal(addToGoods({ items: [], currants: 0 }, HOUSE_RADIO_CLASS, 1, trade).added, 0);
  });

  it('the realtime server and the site\'s ledger carry no such class (their trade and economy tables)', () => {
    assert.equal(trade.items[HOUSE_RADIO_CLASS], undefined);
    assert.ok(!read('tools/build-economy.mjs').includes(HOUSE_RADIO_CLASS));
  });

  it('ground drops: never shared where another player could take it', () => {
    assert.equal(shareReason(HOUSE_RADIO_CLASS, { items: { [HOUSE_RADIO_CLASS]: { max: 1 } } }, { street: 'GLI2V0UN7RD1T2J' }), 'kept');
  });

  it('furniture for sale in the house: never offered', () => {
    assert.equal(canSellClass(HOUSE_RADIO_CLASS), false);
    assert.equal(canSellClass('furniture_chair'), true);
  });
});

describe('7. its art', () => {
  it('is built by tools/house-radio-art from CC0 sources, every file as recorded', () => {
    const rec = json('tools/house-radio-art/built.json');
    for (const [file, row] of Object.entries(rec.files)) assert.ok(existsSync(join(root, 'public', file)), file);
    assert.ok(rec.sources.every((s) => /CC0/.test(s)));
    assert.equal(rec.size.feetGap3x, 0, 'the feet are on the art\'s bottom edge');
    assert.equal(HOUSE_RADIO_ART.w, rec.size.w);
    assert.equal(HOUSE_RADIO_ART.h, rec.size.h);
    assert.ok(Object.keys(rec.files).some((f) => f.endsWith('@1.5x.webp')) && Object.keys(rec.files).some((f) => f.endsWith('@3x.webp')));
  });

  it('plain words, no em dashes', () => {
    const words = JSON.stringify(HOUSE_RADIO_TEXT, (k, v) => (typeof v === 'function' ? v('Pip', 'Alakol') : v));
    assert.ok(!/—/.test(words));
    assert.equal(HOUSE_RADIO_TEXT.examine, 'A cutting from your Vine Radio. It took root indoors.');
  });
});

describe('8. the House Radio\'s sheet and the Vine Radio\'s Buy row', () => {
  let saved;
  before(() => {
    saved = globalThis.document;
    const { doc } = page();
    doc.documentElement = { dataset: { ui: 'modern' } };
    globalThis.document = doc;
  });
  after(() => {
    globalThis.document = saved;
  });

  it('Choose music on the House Radio opens its own sheet: Radio on, Same as my street radio, Its own music, Play where I am', () => {
    const house = ownHouse();
    const engine = fakeEngine({ house });
    engine.panelShell = null;
    radioFeature.restore({ hubs: ['76', '27'] });
    assert.equal(radioFeature._verb(engine, 'radio_choose'), true);
    const panel = document.getElementById(RADIO_PANEL_ID);
    assert.equal(panel.hidden, false);
    assert.equal(panel.querySelector('.ui-sheet-title').textContent, HOUSE_RADIO_TEXT.name);
    assert.equal(engine.data.radioSheetMode, 'house');
    const choices = panel.querySelectorAll('[data-vr-choice-mode]');
    assert.deepEqual(choices.map((c) => c.dataset.vrChoiceMode), [SAME_AS_STREET, 'own', 'where']); // I375: Play where I am, the third
    assert.equal(choices[0].getAttribute('aria-checked'), 'true');
    // Its own music: the Vine Radio's lists, without its Street style row.
    choices[1].click();
    const rows = panel.querySelectorAll('[data-vr-pick]');
    assert.ok(!rows.some((r) => r.dataset.vrPick === 'street'));
    rows.find((r) => r.dataset.vrPick === 'region:27').querySelector('.vr-pick').click();
    panel.querySelector('[data-vr-play]').click();
    assert.equal(house.state.pick, 'region:27');
    assert.equal(radioFeature.streetMusicOverride({ tsid: 'RH_HOME_INT' }, engine).key, 'region:27');
    // Back to the same as the street.
    panel.querySelectorAll('[data-vr-choice-mode]')[0].click();
    assert.equal(house.state.pick, SAME_AS_STREET);
    // The switch: off means the house's own music.
    panel.querySelector('[data-vr-house-on]').click();
    assert.equal(house.state.on, false);
    assert.equal(radioFeature.streetMusicOverride({ tsid: 'RH_HOME_INT' }, engine), null);
    panel.querySelector('#vine-radio-close').click();
  });
});

after(() => {
  homesFeature.restore(null, null);
});
