/**
 * #995, Austin 2026-12-06: "let's allow eligible players be able to purchase an additional vine radio",
 * then "Let's remove the radio cap. Players can buy more as needed." More House Radios
 * (js/house-radio.js), one standing in each place.
 *
 * 1. Eligible: an owner of the House Radio (the only way to have one is the first purchase, which
 *    needs the Vine Radio from Tunes for Crabs); others are offered the first only, and only with the
 *    Vine Radio. No cap.
 * 2. Bought where the first is: the House Radio row in the Vine Radio's Choose music sheet ("Another
 *    House Radio" whenever one is owned, even while one waits in storage), and the House Radio's own
 *    sheet; HOUSE_RADIO_MORE_PRICE currants each, into furniture storage.
 * 3. The ledger: the site's LedgerMath sees a lower purse, nothing else (the House Radio is no
 *    tradeable class), so the write stands with nothing clamped.
 * 4. One stands in each place (the house, the apartment); each place plays its own choice, "Same as my
 *    street radio" in either; visitors hear each where it stands; the save keeps both.
 *
 * Run: node --test tests/house-radio-second-995.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  HOUSE_RADIO_CLASS,
  HOUSE_RADIO_MORE_PRICE,
  HOUSE_RADIO_PRICE,
  HOUSE_RADIO_TEXT,
  SAME_AS_STREET,
  houseRadioBuyCheck,
  houseRadioCount,
  houseRadioPlaceRefusal,
  houseRadioRowState,
  houseRadioWaiting,
  normalizeHouseRadio,
  visitHouseRadio,
} from '../public/js/house-radio.js?v=38b3635f';
import { setAmbientMusicConfig } from '../public/js/ambient-music.js?v=e3e11f77';
import { createHomeDecorState } from '../public/js/home-decor.js?v=4a327967';
import { homesFeature, visitorHomeState } from '../public/js/features/homes-feature.js?v=8339dc9d';
import { radioFeature } from '../public/js/features/vine-radio-feature.js?v=3f264a3b';
import { RADIO_PANEL_ID } from '../public/js/vine-radio.js?v=73986513';
import { page } from './social-fake-dom.js';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
setAmbientMusicConfig(JSON.parse(readFileSync(join(root, 'public/assets/content/ambient-music.json'), 'utf8')));

const APT = 'RH_HOME_APT';
const INT = 'RH_HOME_INT';
const playing = { on: true, pick: 'region:76' };
const row = (id, x = 330) => ({ id, classTsid: HOUSE_RADIO_CLASS, slot: 'floor', x, y: 590, plat: 'chair', facingRight: true, z: 1 });

/** A home with two House Radios: one in the house (same as the street), one in the apartment (its own pick). */
const twoRadios = () => ({
  decor: createHomeDecorState({ starterKit: true, houseRadio: { owned: true, count: 2, on: true, pick: SAME_AS_STREET }, placed: [row(1, 500)] }),
  cult: { radioOut: true, radio: playing },
  apartment: { placed: [row(2)], houseRadio: { owned: true, on: true, pick: 'region:27' } },
});

/** An engine standing in a room of your home, the real homes-feature answering the radio's questions. */
function homeEngine(tsid) {
  const data = {};
  const lines = [];
  const engine = {
    data,
    lines,
    started: true,
    streetTsid: tsid,
    street: { tsid },
    inv: {},
    pc: { currants: 0 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', place: tsid === APT ? 'apartment' : 'house' }),
    query(name, ...args) {
      if (name === 'homeHouseRadio') return homesFeature.homeHouseRadio(engine);
      if (name === 'homeHouseRadioSet') return homesFeature.homeHouseRadioSet(args[0], engine);
      if (name === 'homeHouseRadioState') return homesFeature.homeHouseRadioState(engine);
      if (name === 'homeHouseRadioBuy') return homesFeature.homeHouseRadioBuy(engine);
      return null;
    },
    setData(k, v) { data[k] = String(v); },
    param: () => null,
    refreshStreetMusic() {},
    streetMusicNow: () => null,
    setStreetMusicNear() {},
    pushActivity(line) { lines.push(line); },
    toast() {},
    playSound() {},
    updateHud() {},
    say() {},
    save() {},
  };
  return engine;
}

const plays = (tsid) => radioFeature.streetMusicOverride({ tsid }, homeEngine(tsid))?.key || null;

describe('1. eligible: owners of the House Radio, no cap', () => {
  it('the check: the first needs the Vine Radio; each after it needs the first, not the Vine Radio; no limit', () => {
    assert.equal(HOUSE_RADIO_MORE_PRICE, 2000);
    assert.equal(houseRadioBuyCheck({ vineOwned: false, currants: 99999 }).reason, 'vine', 'no House Radio, no Vine Radio: nothing for sale');
    assert.deepEqual(houseRadioBuyCheck({ vineOwned: true, currants: 99999 }), { ok: true, reason: '', text: '', price: HOUSE_RADIO_PRICE, more: false });
    assert.deepEqual(houseRadioBuyCheck({ vineOwned: false, owned: true, count: 1, currants: 99999 }), { ok: true, reason: '', text: '', price: HOUSE_RADIO_MORE_PRICE, more: true });
    assert.equal(houseRadioBuyCheck({ owned: true, count: 1, currants: HOUSE_RADIO_MORE_PRICE - 1 }).reason, 'short');
    for (const count of [2, 3, 12]) assert.deepEqual(houseRadioBuyCheck({ owned: true, count, currants: 99999 }), { ok: true, reason: '', text: '', price: HOUSE_RADIO_MORE_PRICE, more: true }, `owning ${count}`);
  });

  it('the count saves from 2 up (an older save reads as one), with no cap', () => {
    assert.equal(houseRadioCount({ owned: true }), 1);
    assert.equal(houseRadioCount({ owned: true, count: 2 }), 2);
    assert.equal(houseRadioCount({ owned: true, count: 9 }), 9);
    assert.equal(houseRadioCount({ owned: true, count: 'x' }), 1);
    assert.equal(houseRadioCount({ owned: false, count: 2 }), 0);
    assert.deepEqual(normalizeHouseRadio({ owned: true, count: 1 }), { owned: true, on: true, pick: SAME_AS_STREET });
  });

  it('homes-feature: an owner buys more at its price each, into furniture storage; a third and fourth too', () => {
    homesFeature.restore({ decor: createHomeDecorState({ starterKit: true, houseRadio: { owned: true, on: true, pick: SAME_AS_STREET }, placed: [row(1, 500)] }) }, null);
    const engine = { ...homeEngine(INT), pc: { currants: 2500 } };
    // No Vine Radio asked (query answers null for vineOwned): owning the House Radio is what counts.
    assert.deepEqual(homesFeature.homeHouseRadioBuy(engine), { ok: true });
    assert.equal(engine.pc.currants, 2500 - HOUSE_RADIO_MORE_PRICE);
    const st = homesFeature._state().houseDecor;
    assert.equal(st.houseRadio.count, 2);
    assert.equal(st.storage[HOUSE_RADIO_CLASS], 1, 'into furniture storage');
    assert.equal(engine.inv[HOUSE_RADIO_CLASS], undefined, 'never the pack');
    assert.ok(engine.lines.includes(HOUSE_RADIO_TEXT.anotherBoughtLine(HOUSE_RADIO_MORE_PRICE)));
    const rich = { ...engine, pc: { currants: 99999 } };
    assert.deepEqual(homesFeature.homeHouseRadioBuy(rich), { ok: true });
    assert.deepEqual(homesFeature.homeHouseRadioBuy(rich), { ok: true });
    assert.equal(rich.pc.currants, 99999 - 2 * HOUSE_RADIO_MORE_PRICE);
    assert.equal(homesFeature._state().houseDecor.houseRadio.count, 4);
    assert.equal(homesFeature._state().houseDecor.storage[HOUSE_RADIO_CLASS], 3);
    // The count survives a save.
    homesFeature.restore(JSON.parse(JSON.stringify(homesFeature.save())), null);
    assert.equal(homesFeature.homeHouseRadioState().owned, 4);
  });

  it('a player without one cannot buy a second (nor a first without the Vine Radio)', () => {
    homesFeature.restore({ decor: createHomeDecorState({ starterKit: true }) }, null);
    const engine = { ...homeEngine(INT), pc: { currants: 99999 } };
    assert.equal(homesFeature.homeHouseRadioBuy(engine).reason, 'vine');
    assert.equal(engine.pc.currants, 99999);
    assert.equal(homesFeature._state().houseDecor.houseRadio, undefined);
  });
});

describe('2. the Buy row offers Another House Radio to every owner', () => {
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

  it('the rows: offer, then another, whether some wait in storage or all stand', () => {
    assert.equal(houseRadioRowState({ owned: false }), 'offer');
    assert.equal(houseRadioRowState({ owned: true, placed: true, count: 1, stored: 0 }), 'another');
    assert.equal(houseRadioRowState({ owned: true, placed: true, count: 2, stored: 1 }), 'another');
    assert.equal(houseRadioRowState({ owned: true, placed: true, count: 2, stored: 0 }), 'another');
    assert.equal(houseRadioWaiting({ owned: true, placed: false }), 1);
    assert.equal(houseRadioWaiting({ owned: true, placed: true }), 0);
    assert.equal(houseRadioWaiting({ owned: true, placed: true, stored: 2 }), 2);
    assert.equal(houseRadioWaiting({ owned: false, stored: 2 }), 0);
  });

  it('in the House Radio\'s own sheet: Another House Radio, its price, Buy puts it in storage, and it stays for sale', () => {
    homesFeature.restore({ decor: createHomeDecorState({ starterKit: true, houseRadio: { owned: true, on: true, pick: SAME_AS_STREET }, placed: [row(1, 500)] }), cult: { radioOut: true, radio: playing } }, null);
    const engine = homeEngine(INT);
    engine.pc = { currants: 5000 };
    engine.panelShell = null;
    radioFeature.restore({ hubs: ['76', '27'] });
    assert.equal(radioFeature._verb(engine, 'radio_choose'), true);
    const panel = document.getElementById(RADIO_PANEL_ID);
    const buyRow = panel.querySelector('[data-vr-buy]');
    assert.equal(buyRow.hidden, false);
    assert.equal(buyRow.dataset.state, 'another');
    assert.ok(buyRow.textContent.includes(HOUSE_RADIO_TEXT.anotherTitle));
    assert.ok(buyRow.textContent.includes(HOUSE_RADIO_MORE_PRICE.toLocaleString('en-US')));
    assert.ok(buyRow.textContent.includes(HOUSE_RADIO_TEXT.anotherLead));
    assert.equal(buyRow.querySelector('[data-vr-buy-decorate]'), null, 'none waits: no Decorate button');
    buyRow.querySelector('[data-vr-buy-go]').click();
    assert.equal(engine.pc.currants, 5000 - HOUSE_RADIO_MORE_PRICE);
    assert.equal(homesFeature._state().houseDecor.storage[HOUSE_RADIO_CLASS], 1);
    // One waits in storage: the row says so, and still sells another, with no Decorate-first gate.
    const after = panel.querySelector('[data-vr-buy]');
    assert.equal(after.dataset.state, 'another');
    assert.equal(after.hidden, false);
    assert.ok(after.textContent.includes(HOUSE_RADIO_TEXT.anotherTitle));
    assert.ok(after.textContent.includes(HOUSE_RADIO_TEXT.waiting(1)));
    assert.ok(!after.querySelector('[data-vr-buy-go]').disabled, 'Buy stays live');
    assert.ok(after.querySelector('[data-vr-buy-decorate]'), 'and a way to go and place it');
    after.querySelector('[data-vr-buy-go]').click();
    assert.equal(engine.pc.currants, 5000 - 2 * HOUSE_RADIO_MORE_PRICE);
    assert.equal(homesFeature._state().houseDecor.storage[HOUSE_RADIO_CLASS], 2);
    assert.ok(panel.querySelector('[data-vr-buy]').textContent.includes(HOUSE_RADIO_TEXT.waiting(2)));
    panel.querySelector('#vine-radio-close').click();
  });
});

describe('3. one in each place, each with its own music', () => {
  it('a place with one standing refuses another (two in one room would fight over the music); a Tower floor allows one (#1923)', () => {
    assert.equal(houseRadioPlaceRefusal({ standingHere: true }), HOUSE_RADIO_TEXT.oneHere);
    assert.equal(HOUSE_RADIO_TEXT.oneHere, 'One House Radio stands here already.');
    assert.equal(houseRadioPlaceRefusal({ tower: true }), '');
    assert.equal(houseRadioPlaceRefusal({}), '');
  });

  it('#1923: visitors to a Tower hear the Tower\'s own House Radio across its floors', () => {
    const towerView = {
      decor: { placed: [], houseRadio: { owned: true, on: true, pick: 'region:27' } },
      towerDecor: [
        { layout: 'tower', placed: [], houseRadio: { owned: true, on: true, pick: 'region:76' } },
        { layout: 'tower', placed: [{ id: 2, classTsid: HOUSE_RADIO_CLASS, slot: 'floor', x: 400, y: 590 }] },
      ],
      cult: { radioOut: false },
    };
    const out = visitHouseRadio(towerView, { owner: 'Sporkbender', ownerId: 595, room: 'tower' });
    assert.deepEqual(out, {
      owner: 'Sporkbender',
      ownerId: '595',
      house: { owned: true, on: true, pick: 'region:76' },
      street: { on: false, pick: '' },
      streetOut: false,
    });
    assert.equal(visitHouseRadio({ ...towerView, towerDecor: [{ layout: 'tower', placed: [], houseRadio: { owned: true, on: true, pick: 'region:76' } }] }, { owner: 'Sporkbender', ownerId: 595, room: 'tower' }), null);
  });

  it('both play at once: the house the same as the street radio, the apartment its own pick', () => {
    homesFeature.restore(twoRadios(), null);
    assert.equal(plays(INT), 'region:76');
    assert.equal(plays(APT), 'region:27');
    const st = homesFeature.homeHouseRadioState();
    assert.deepEqual({ owned: st.owned, standing: st.standing, stored: st.stored }, { owned: 2, standing: 2, stored: 0 });
  });

  it('each switch and choice is its own place\'s: stopping the apartment\'s leaves the house playing', () => {
    homesFeature.restore(twoRadios(), null);
    const apt = homeEngine(APT);
    radioFeature._verb(apt, 'radio_stop');
    assert.equal(plays(APT), null);
    assert.equal(plays(INT), 'region:76');
    // "Same as my street radio" in the apartment too.
    homesFeature.homeHouseRadioSet({ on: true, pick: SAME_AS_STREET }, apt);
    assert.equal(plays(APT), 'region:76');
    homesFeature.homeHouseRadioSet({ pick: 'region:27' }, homeEngine(INT));
    assert.equal(plays(INT), 'region:27');
    assert.equal(plays(APT), 'region:76');
  });

  it('the save keeps both, their choices, and the count', () => {
    homesFeature.restore(twoRadios(), null);
    const saved = JSON.parse(JSON.stringify(homesFeature.save()));
    assert.deepEqual(saved.decor.houseRadio, { owned: true, on: true, pick: SAME_AS_STREET, count: 2 });
    assert.deepEqual(saved.apartment.houseRadio, { owned: true, on: true, pick: 'region:27' });
    assert.equal(saved.decor.placed.filter((r) => r.classTsid === HOUSE_RADIO_CLASS).length, 1);
    assert.equal(saved.apartment.placed.filter((r) => r.classTsid === HOUSE_RADIO_CLASS).length, 1);
    homesFeature.restore(saved, null);
    assert.equal(plays(INT), 'region:76');
    assert.equal(plays(APT), 'region:27');
    assert.equal(homesFeature.homeHouseRadioState().owned, 2);
  });

  it('visitors hear each where it stands, with that place\'s music', () => {
    homesFeature.restore(twoRadios(), null);
    const saved = JSON.parse(JSON.stringify(homesFeature.save()));
    const v = visitorHomeState({ owner: { id: 42, name: 'Pip' }, homes: saved });
    const house = visitHouseRadio(v, { owner: 'Pip', ownerId: 42 });
    const apt = visitHouseRadio(v, { owner: 'Pip', ownerId: 42, room: 'apartment' });
    assert.equal(house.house.pick, SAME_AS_STREET);
    assert.equal(apt.house.pick, 'region:27');
    const visitor = (tsid, houseRadio) => radioFeature.streetMusicOverride({ tsid, houseRadio }, { ...homeEngine(tsid), homeContext: () => ({ inHome: false }) })?.key;
    assert.equal(visitor('MPH_42_IN', house), 'region:76');
    assert.equal(visitor('MPH_42_APT', apt), 'region:27');
  });
});

describe('4. the ledger takes the purchase (site LedgerMath)', { skip: skipWithoutSite || (!HAS_PHP && 'no php') }, () => {
  it('the write after another House Radio reads as a lower purse only, nothing clamped', () => {
    const state = (currants, homes) => ({ playerState: JSON.stringify({ player: { currants }, inventory: { apple: 3 }, systems: { features: { homes } } }) });
    const one = { decor: { storage: {}, placed: [row(1, 500)], houseRadio: { owned: true } } };
    const two = { decor: { storage: { [HOUSE_RADIO_CLASS]: 1 }, placed: [row(1, 500)], houseRadio: { owned: true, count: 2 } } };
    const code = `
      foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
      use Groddle\\Minn\\{Economy, LedgerMath};
      $e = Economy::shared();
      $a = LedgerMath::holdings(json_decode($argv[1], true), $e);
      $b = LedgerMath::holdings(json_decode($argv[2], true), $e);
      $r = LedgerMath::reconcile($a, $b, 0.0, 50000.0, $e);
      echo json_encode([$a['currants'], $b['currants'], array_key_exists(${JSON.stringify(HOUSE_RADIO_CLASS)}, $b['items']), $r['delta']['currants'], $r['clamped']['currants'], $r['clamped']['items'] ?? []]);`;
    const out = JSON.parse(String(execFileSync(PHP, ['-r', code, '--', JSON.stringify(state(5000, one)), JSON.stringify(state(5000 - HOUSE_RADIO_MORE_PRICE, two))])));
    const [before, afterBuy, seen, delta, clamped, clampedItems] = out;
    assert.equal(before, 5000);
    assert.equal(afterBuy, 5000 - HOUSE_RADIO_MORE_PRICE);
    assert.equal(seen, false, 'the House Radio is no tradeable class');
    assert.equal(delta, -HOUSE_RADIO_MORE_PRICE);
    assert.equal(clamped, 0);
    assert.equal(Object.keys(clampedItems).length, 0);
  });
});

after(() => {
  homesFeature.restore(null, null);
});
