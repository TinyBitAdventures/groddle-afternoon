/**
 * #2153 Part A: Apartment / House / Street Vine Radio `Listen` preview & save CTA flow, saved footer
 * confirmation, and extra Quarter lot copy parity.
 *
 * Repro (montuos): newly placed Apartment House Radio defaults to `pick: 'street'` (Same as my street
 * radio). Opening Choose music -> clicking "Its own music" -> clicking "Listen" on a song previously
 * left `sheetPick = ''` so the footer CTA ("Play in my apartment") stayed hidden; closing the drawer
 * cancelled the preview and reverted music back to the street/house music.
 *
 * Run: node --test tests/vine-radio-apartment-2153.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HOUSE_RADIO_CLASS, HOUSE_RADIO_TEXT, SAME_AS_STREET, normalizeHouseRadio } from '../public/js/house-radio.js?v=38b3635f';
import { RADIO_PANEL_ID, RADIO_TEXT } from '../public/js/vine-radio.js?v=73986513';
import { setAmbientMusicConfig } from '../public/js/ambient-music.js?v=e3e11f77';
import { createHomeDecorState } from '../public/js/home-decor.js?v=17036bfa';
import { homesFeature } from '../public/js/features/homes-feature.js?v=1490434b';
import { radioFeature, visitHomeKey } from '../public/js/features/vine-radio-feature.js?v=3e0cc62f';
import { page } from './social-fake-dom.js';

const root = join(import.meta.dirname, '..');
setAmbientMusicConfig(JSON.parse(readFileSync(join(root, 'public/assets/content/ambient-music.json'), 'utf8')));

const APT = 'RH_HOME_APT';
const LOT1 = 'RH_HOME_LOT_1';
const EXT = 'RH_HOME_EXT';
const streetPlaying = { on: true, pick: 'region:76' };
const radioRow = (id = 7) => ({ id, classTsid: HOUSE_RADIO_CLASS, slot: 'floor', x: 320, y: 590, plat: 'chair', facingRight: true, z: 1 });

function homeEngine(tsid) {
  const data = {};
  const lines = [];
  let refreshed = 0;
  const engine = {
    data,
    lines,
    get refreshed() { return refreshed; },
    started: true,
    streetTsid: tsid,
    street: { tsid },
    inv: {},
    pc: { currants: 0 },
    panelShell: null,
    homeContext: () => ({ inHome: true, owned: true, room: tsid === EXT ? 'street' : 'interior', place: tsid === APT ? 'apartment' : 'house' }),
    query(name, ...args) {
      if (name === 'homeHouseRadio') return homesFeature.homeHouseRadio(engine);
      if (name === 'homeHouseRadioSet') return homesFeature.homeHouseRadioSet(args[0], engine);
      if (name === 'homeHouseRadioState') return homesFeature.homeHouseRadioState(engine);
      return null;
    },
    setData(k, v) { data[k] = String(v); },
    param: () => null,
    refreshStreetMusic() { refreshed += 1; },
    streetMusicNow: () => null,
    setStreetMusicNear() {},
    pushActivity(line) { lines.push(line); },
    playSound() {},
    say() {},
    save() {},
  };
  return engine;
}

function streetEngine(initial = { on: false, pick: '' }) {
  const data = {};
  const lines = [];
  const home = { state: { ...initial } };
  const engine = {
    data,
    lines,
    home,
    started: true,
    streetTsid: EXT,
    street: { tsid: EXT },
    inv: {},
    pc: { currants: 0 },
    panelShell: null,
    homeContext: () => ({ inHome: true, owned: true, room: 'street' }),
    query(name, ...args) {
      if (name === 'homeRadio') return home;
      if (name === 'homeRadioSet') {
        home.state = { ...args[0] };
        return home.state;
      }
      return null;
    },
    setData(k, v) { data[k] = String(v); },
    param: () => null,
    refreshStreetMusic() {},
    streetMusicNow: () => null,
    setStreetMusicNear() {},
    pushActivity(line) { lines.push(line); },
    playSound() {},
    say() {},
    save() {},
  };
  return engine;
}

describe('#2153 Part A: House/Apartment/Street Radio Listen preview, save CTA & saved confirmation', () => {
  let savedDoc;
  before(() => {
    savedDoc = globalThis.document;
    const { doc } = page();
    doc.documentElement = { dataset: { ui: 'modern' } };
    globalThis.document = doc;
  });
  after(() => {
    const panel = globalThis.document?.getElementById?.(RADIO_PANEL_ID);
    if (panel && !panel.hidden) panel.querySelector('#vine-radio-close')?.click();
    homesFeature.restore(null, null);
    radioFeature.restore(undefined);
    globalThis.document = savedDoc;
  });

  it('montuos repro: newly placed Apartment House Radio -> Its own music -> Listen -> Play in my apartment saves & persists after closing', () => {
    homesFeature.restore({
      decor: createHomeDecorState({ starterKit: true, houseRadio: { owned: true, on: true, pick: SAME_AS_STREET } }),
      cult: { radioOut: true, radio: streetPlaying },
      apartment: { placed: [radioRow(7)] },
    }, null);
    radioFeature.restore({ hubs: ['76', '27'] });
    const engine = homeEngine(APT);

    // Initially follows street radio (region:76, Alakol).
    assert.equal(homesFeature.homeHouseRadio(engine).state.pick, SAME_AS_STREET);
    assert.equal(radioFeature.streetMusicOverride({ tsid: APT }, engine)?.key, 'region:76');

    // Open Choose music in the apartment.
    assert.equal(radioFeature._verb(engine, 'radio_choose'), true);
    const panel = document.getElementById(RADIO_PANEL_ID);
    assert.equal(panel.hidden, false);
    const playBtn = panel.querySelector('[data-vr-play]');
    const savedEl = panel.querySelector('[data-vr-saved]');
    assert.equal(playBtn.hidden, true);
    assert.equal(savedEl.hidden, true);

    // Select "Its own music" (sheetPick starts empty).
    panel.querySelector('[data-vr-choice-mode="own"]').click();
    assert.equal(playBtn.hidden, true, 'no song staged yet');
    assert.equal(savedEl.hidden, true);

    // Click "Listen" on Ix (region:27): previews Ix AND stages it so the save CTA appears.
    const listenBtn = panel.querySelector('[data-vr-listen="region:27"]');
    assert.ok(listenBtn, 'Listen button is rendered for unlocked region');
    listenBtn.click();
    assert.equal(engine.data.radioPreview, 'region:27');
    assert.equal(engine.data.radioPick, 'region:27');
    assert.equal(radioFeature.streetMusicOverride({ tsid: APT }, engine)?.key, 'region:27');
    assert.equal(playBtn.hidden, false, 'footer CTA appears for the auditioned song');
    assert.equal(playBtn.disabled, false);
    assert.equal(playBtn.textContent, HOUSE_RADIO_TEXT.playInApartment);
    assert.equal(savedEl.hidden, true, 'not saved yet while auditioning');

    // Click "Play in my apartment": saves apartment houseRadio.pick, clears preview, shows saved confirmation.
    playBtn.click();
    assert.equal(homesFeature.save().apartment.houseRadio.pick, 'region:27');
    assert.equal(engine.data.radioPreview, '');
    assert.equal(playBtn.hidden, true, 'CTA hides once saved and playing');
    assert.equal(savedEl.hidden, false, 'saved confirmation is shown in the footer');
    assert.equal(savedEl.textContent, 'Saved · Playing Ix in your apartment');

    // Close the drawer: apartment keeps playing Ix (does NOT revert to street Alakol).
    panel.querySelector('#vine-radio-close').click();
    assert.equal(panel.hidden, true);
    assert.equal(homesFeature.save().apartment.houseRadio.pick, 'region:27');
    assert.equal(radioFeature.streetMusicOverride({ tsid: APT }, engine)?.key, 'region:27');
  });

  it('auditioning a new song when another is already saved stages the auditioned song (not the stale saved pick), and closing without saving keeps the original', () => {
    homesFeature.restore({
      decor: createHomeDecorState({ starterKit: true, houseRadio: { owned: true, on: true, pick: SAME_AS_STREET } }),
      cult: { radioOut: true, radio: streetPlaying },
      apartment: { placed: [radioRow(7)], houseRadio: { owned: true, on: true, pick: 'region:76' } },
    }, null);
    radioFeature.restore({ hubs: ['76', '27'] });
    const engine = homeEngine(APT);

    assert.equal(radioFeature._verb(engine, 'radio_choose'), true);
    const panel = document.getElementById(RADIO_PANEL_ID);
    const playBtn = panel.querySelector('[data-vr-play]');
    const savedEl = panel.querySelector('[data-vr-saved]');

    // Already playing saved region:76 -> saved confirmation visible in footer.
    assert.equal(playBtn.hidden, true);
    assert.equal(savedEl.hidden, false);
    assert.equal(savedEl.textContent, 'Saved · Playing Alakol in your apartment');

    // Listen on region:27 stages region:27.
    panel.querySelector('[data-vr-listen="region:27"]').click();
    assert.equal(engine.data.radioPick, 'region:27');
    assert.equal(playBtn.hidden, false);
    assert.equal(savedEl.hidden, true);

    // Stop listening without saving -> CTA still offers region:27, closing reverts playback to saved region:76.
    panel.querySelector('[data-vr-listen="region:27"]').click();
    assert.equal(engine.data.radioPreview, '');
    assert.equal(playBtn.hidden, false);
    panel.querySelector('#vine-radio-close').click();
    assert.equal(homesFeature.save().apartment.houseRadio.pick, 'region:76');
    assert.equal(radioFeature.streetMusicOverride({ tsid: APT }, engine)?.key, 'region:76');

    // Reopen, Listen on region:27, click Play in my apartment -> saves region:27 (not stale region:76).
    assert.equal(radioFeature._verb(engine, 'radio_choose'), true);
    panel.querySelector('[data-vr-listen="region:27"]').click();
    panel.querySelector('[data-vr-play]').click();
    assert.equal(homesFeature.save().apartment.houseRadio.pick, 'region:27');
    panel.querySelector('#vine-radio-close').click();
    assert.equal(radioFeature.streetMusicOverride({ tsid: APT }, engine)?.key, 'region:27');
  });

  it('clicking a song row directly (.vr-pick) saves immediately and confirms in the footer', () => {
    homesFeature.restore({
      decor: createHomeDecorState({ starterKit: true, houseRadio: { owned: true, on: true, pick: SAME_AS_STREET } }),
      cult: { radioOut: true, radio: streetPlaying },
      apartment: { placed: [radioRow(7)] },
    }, null);
    radioFeature.restore({ hubs: ['76', '27'] });
    const engine = homeEngine(APT);

    assert.equal(radioFeature._verb(engine, 'radio_choose'), true);
    const panel = document.getElementById(RADIO_PANEL_ID);
    panel.querySelector('[data-vr-choice-mode="own"]').click();
    panel.querySelector('[data-vr-pick="region:27"]').querySelector('.vr-pick').click();

    assert.equal(homesFeature.save().apartment.houseRadio.pick, 'region:27');
    assert.equal(panel.querySelector('[data-vr-play]').hidden, true);
    assert.equal(panel.querySelector('[data-vr-saved]').hidden, false);
    assert.equal(panel.querySelector('[data-vr-saved]').textContent, 'Saved · Playing Ix in your apartment');
    panel.querySelector('#vine-radio-close').click();
  });

  it('street Vine Radio: Listen stages the song, shows "Play on my street", and confirms after saving', () => {
    radioFeature.restore({ hubs: ['76', '27'] });
    const engine = streetEngine({ on: false, pick: '' });

    assert.equal(radioFeature._verb(engine, 'radio_choose'), true);
    const panel = document.getElementById(RADIO_PANEL_ID);
    const playBtn = panel.querySelector('[data-vr-play]');
    const savedEl = panel.querySelector('[data-vr-saved]');
    assert.equal(playBtn.hidden, true);
    assert.equal(savedEl.hidden, true);

    panel.querySelector('[data-vr-listen="region:27"]').click();
    assert.equal(playBtn.hidden, false);
    assert.equal(playBtn.textContent, RADIO_TEXT.playOnStreet);
    assert.equal(savedEl.hidden, true);

    playBtn.click();
    assert.deepEqual(engine.home.state, { on: true, pick: 'region:27', blocks: [] });
    assert.equal(playBtn.hidden, true);
    assert.equal(savedEl.hidden, false);
    assert.equal(savedEl.textContent, 'Saved · Playing Ix on your street');

    panel.querySelector('#vine-radio-close').click();
    assert.equal(radioFeature.streetMusicOverride({ tsid: EXT }, engine)?.key, 'region:27');
  });

  it('extra Quarter lot (RH_HOME_LOT1): houseHere propagates lot: true and uses lot-appropriate copy instead of "Not the Tower"', () => {
    homesFeature.restore({
      decor: createHomeDecorState({ starterKit: true, houseRadio: { owned: true, on: true, pick: SAME_AS_STREET } }),
      cult: { radioOut: true, radio: streetPlaying },
      lotRooms: {
        1: { placed: [radioRow(11)], houseRadio: normalizeHouseRadio({ owned: true, on: true, pick: SAME_AS_STREET }) },
      },
    }, null);
    radioFeature.restore({ hubs: ['76', '27'] });
    const engine = homeEngine(LOT1);

    assert.equal(homesFeature.homeHouseRadio(engine).lot, true);
    assert.equal(visitHomeKey('MPH_42_LOT1'), 'MPH_42');

    assert.equal(radioFeature._verb(engine, 'radio_choose'), true);
    const panel = document.getElementById(RADIO_PANEL_ID);

    // Lead and chips use extra Quarter lot copy, never "Not the Tower".
    assert.match(panel.querySelector('[data-vr-lead]').textContent, /Quarter lot/);
    const chipText = panel.querySelector('[data-vr-chips]').querySelectorAll('.vr-chip').map((c) => c.textContent);
    assert.deepEqual(chipText, ['This Quarter lot', 'Its yard', 'Not the house']);
    assert.ok(!chipText.includes('Not the Tower'), 'extra Quarter lot does not show starter-house "Not the Tower" chip');

    // Listen -> CTA says "Play on this lot" -> save -> confirmation says "on this lot".
    panel.querySelector('[data-vr-choice-mode="own"]').click();
    panel.querySelector('[data-vr-listen="region:27"]').click();
    const playBtn = panel.querySelector('[data-vr-play]');
    assert.equal(playBtn.hidden, false);
    assert.equal(playBtn.textContent, 'Play on this lot');
    playBtn.click();
    assert.equal(panel.querySelector('[data-vr-saved]').hidden, false);
    assert.equal(panel.querySelector('[data-vr-saved]').textContent, 'Saved · Playing Ix on this lot');

    // Switching off shows lot-appropriate offSub and stopLine.
    panel.querySelector('[data-vr-house-on]').click();
    assert.ok(engine.lines.some((l) => /Your Quarter lot plays its own music/.test(l)), engine.lines.join(' | '));
    assert.match(panel.querySelector('[data-vr-house]').textContent, /Off: your Quarter lot plays its own music/);

    panel.querySelector('#vine-radio-close').click();
  });
});
