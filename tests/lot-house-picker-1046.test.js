/**
 * #1046: a player bought a lot in an Alakol Quarter block for its Alakol House but found no way to change
 * their house. The house picker (ui/house-picker.js, its Alakol card) opened only from "customize" on the
 * house door of their own home street; their lot offered nothing, and the Change Style button they found
 * changes the street. Now:
 * - the owner's own Quarter lot offers Change your house: the same picker, the same one house style (a pick
 *   changes the lot and the home street alike), the lot drawn again at once; never on an apartment's door,
 *   someone else's lot or one for sale (a treehouse's door has its own verbs, not the lot's);
 * - the Change Style window says it is the street's and links to Change your house;
 * - when the site says what you hold (askHeld), an open picker draws again, so the lot's card shows.
 * Failing on main (9ed3053416c), passing on lothouse1206.
 * Run: node --test tests/lot-house-picker-1046.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { shownHouse, HOUSE_STYLE_IDS } from '../public/js/home-house.js?v=836c4cca';
import { createHomeState, setHomeHouse, setHomeLotHouse } from '../public/js/homes.js?v=d576373e';
import { lotHouseOf } from '../public/js/quarter.js?v=9da78b9f';
import { STYLE_TEXT } from '../public/js/home-styles.js?v=b142872e';
import { Display, fakePixi } from './fake-scene.js';
import { FakeEl } from './social-fake-dom.js';

/** FakeEl with appendChild and an innerHTML that builds its tags (the picker's skeleton is written as HTML). */
const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ctx2d) });
class PageEl extends FakeEl {
  appendChild(k) { this.append(k); return k; }
  getContext() { return ctx2d; }
  set innerHTML(html) {
    this.replaceChildren();
    const stack = [this];
    for (const m of String(html).matchAll(/<(\/?)([a-z0-9]+)([^>]*)>|([^<]+)/gi)) {
      if (m[4] != null) { if (m[4].trim()) stack.at(-1).append(m[4].trim()); continue; }
      if (m[1]) { stack.pop(); continue; }
      const node = new PageEl(m[2]);
      for (const a of m[3].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) node.setAttribute(a[1], a[2] ?? '');
      stack.at(-1).append(node);
      stack.push(node);
    }
  }
}

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeSprite extends Display { constructor(texture) { super(); this.texture = texture; this.visible = true; } }
class FakeText extends Display { constructor(o = {}) { super(); this.text = o.text; this.style = o.style; this.width = String(o.text || '').length * 8; this.anchor = { set() {} }; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeSprite, Text: FakeText, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

const saved = {};
for (const k of ['document', 'window', 'fetch', 'GRODDLE_MP_BOOT', 'PIXI']) saved[k] = globalThis[k];
const hadImage = 'Image' in globalThis;
const doc = {
  baseURI: 'https://groddle.localhost/play/online/',
  createElement: (t) => new PageEl(t),
  createTextNode: (t) => ({ textContent: String(t) }),
  head: new PageEl('head'),
  body: new PageEl('body'),
  documentElement: new PageEl('html'),
  getElementById: (id) => doc.body.all().find((n) => n.id === id) || doc.head.all().find((n) => n.id === id) || null,
  querySelector: (sel) => doc.body.querySelector(sel),
  addEventListener() {},
};
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
globalThis.document = doc;
const { drawnHouse, quarterFeature, _quarterState, _resetQuarter } = await import('../public/js/features/quarter-feature.js?v=3a5ba5e9');
const { closeHousePicker, housePickerOpen } = await import('../public/js/ui/house-picker.js?v=252ab433');
const { homesFeature, openHouseCustomize } = await import('../public/js/features/homes-feature.js?v=bc2fc103');
globalThis.window = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) };
after(() => {
  closeHousePicker();
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
  if (!hadImage) delete globalThis.Image;
});

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const street = (tsid) => JSON.parse(read(`public/assets/streets/${tsid}.json`));
// Isalan Interval's 1100 block: Alakol houses (the report's quarter).
const II = 'GQRII1100BLOCK1';
const APT = 'GNV6ECKIS2V26JU'; // Sabudana Drama Towers, floor 2 (floor 1 is kept for a coffee shop and sells nothing, Austin 2026-12-12)
const ME = 608;
const settle = (ms = 30) => new Promise((r) => setTimeout(r, ms));

function fakeEngine(where, { online = false, fetchHeld = null } = {}) {
  const home = createHomeState({ owned: true, style: 'meadow', house: { chassis: 'whimsy' } });
  const targets = new Set();
  const data = {};
  const client = { me: { id: ME }, on: () => () => {}, send: () => true, emote() {} };
  const engine = {
    home, targets, data,
    mode: online ? 'multiplayer' : 'solo',
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    platforms: [],
    decoViews: new Map(),
    street: where,
    streetTsid: where?.tsid,
    pc: { name: 'Ur', currants: 100000 },
    setData: (k, v) => { data[k] = v; },
    param: () => null,
    save() {},
    toast() {},
    pushActivity() {},
    playSound() {},
    homeContext: () => ({ inHome: Boolean(engine.atHome), owned: true, style: 'meadow', house: { ...home.house, config: { ...home.house.config } }, lotHouse: home.lotHouse ? { ...home.lotHouse } : null }),
    setHomeHouse: (h) => setHomeHouse(home, h),
    setHomeLotHouse: (row) => setHomeLotHouse(home, row),
    refreshHomeScene: () => false,
    homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: (hook, ...args) => {
      if (hook === 'quarterHouseCard') return quarterFeature.quarterHouseCard(args[0]);
      if (hook === 'quarterHouseShown') return quarterFeature.quarterHouseShown(args[0], args[1]);
      if (hook === 'realtimeClient') return online ? client : null;
      return null;
    },
  };
  if (online) {
    globalThis.GRODDLE_MP_BOOT = { nonce: 'n' };
    globalThis.fetch = async (url) => {
      const body = fetchHeld ? fetchHeld(String(url)) : { lots: [] };
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    };
  }
  return engine;
}
const lotTarget = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);
const enter = (engine, s) => { quarterFeature.onStreetClear(engine); engine.street = s; engine.streetTsid = s.tsid; quarterFeature.onStreetEnter(s, engine); };
const atHome = (engine) => {
  const h = shownHouse(engine.home.house, engine.home.lotHouse);
  return h.chassis === 'lot' ? { sprite: h.config.sprite } : { chassis: h.chassis };
};
const onLot = (engine, lot) => {
  const spot = engine.street.quarter.lots.find((l) => l.lot === lot);
  const d = drawnHouse(spot, _quarterState().lots.get(lot));
  return d.house ? { chassis: d.house.chassis } : { sprite: d.sprite };
};
const picker = () => doc.body.querySelector('#house-picker');
const card = (id) => picker()?.querySelector(`[data-hp-style="${id}"]`) || null;

describe('#1046: Change your house from your own Quarter lot', () => {
  beforeEach(() => {
    closeHousePicker();
    _resetQuarter();
  });

  it('the owner\'s lot offers it; it opens the house picker with the Alakol card', () => {
    const block = street(II);
    const engine = fakeEngine(block);
    quarterFeature.restore(undefined, engine);
    enter(engine, block);
    quarterFeature.runVerb(lotTarget(engine, 1151), 'quarter_claim', engine);
    const verbs = quarterFeature.verbsFor(lotTarget(engine, 1151), engine);
    const house = verbs.find((v) => v.id === 'quarter_house');
    assert.ok(house, 'the owner\'s lot has a Change your house verb');
    assert.equal(house.label, 'Change your house');
    assert.equal(house.enabled, true);
    assert.deepEqual(verbs.map((v) => v.id), ['quarter_visit', 'quarter_house', 'quarter_name', 'quarter_sign', 'quarter_release']);
    assert.equal(quarterFeature.runVerb(lotTarget(engine, 1151), 'quarter_house', engine), true);
    assert.equal(housePickerOpen(), true, 'the house picker is open on the lot');
    assert.equal(engine.data.homeHousePicker, 'lot');
    const lotCard = card('lot');
    assert.ok(lotCard, 'the lot\'s own house is a card');
    assert.match(lotCard.textContent, /Alakol House/);
  });

  it('a pick changes the lot and the home street alike, the lot drawn again at once', async () => {
    const block = street(II);
    const engine = fakeEngine(block);
    quarterFeature.restore(undefined, engine);
    enter(engine, block);
    quarterFeature.runVerb(lotTarget(engine, 1151), 'quarter_claim', engine);
    quarterFeature.runVerb(lotTarget(engine, 1151), 'quarter_house', engine);
    assert.deepEqual(onLot(engine, 1151), { chassis: 'whimsy' });
    const other = HOUSE_STYLE_IDS.find((id) => id !== 'whimsy');
    card(other).click();
    assert.deepEqual(atHome(engine), { chassis: other }, 'the home street\'s house');
    assert.deepEqual(onLot(engine, 1151), { chassis: other }, 'the lot shows it too, no new visit needed');
    assert.ok(lotTarget(engine, 1151).sprite, 'the lot is drawn');
    // The Alakol card: the lot's own house, here and at home.
    const sprite = lotHouseOf(II, 1151);
    card('lot').click();
    await settle();
    assert.deepEqual(onLot(engine, 1151), { sprite });
    assert.deepEqual(atHome(engine), { sprite });
    assert.equal(card('lot').getAttribute('aria-pressed'), 'true');
    assert.equal(quarterFeature.save().homeHouse, true);
    // Leaving the block shuts the window.
    homesFeature.onStreetEnter({ tsid: 'LIF102FDNU11314' }, engine);
    assert.equal(housePickerOpen(), false);
  });

  it('Save changes wakes for the lot\'s house too, and Cancel puts back the one it opened on', async () => {
    const block = street(II);
    const engine = fakeEngine(block);
    quarterFeature.restore(undefined, engine);
    enter(engine, block);
    quarterFeature.runVerb(lotTarget(engine, 1151), 'quarter_claim', engine);
    const sprite = lotHouseOf(II, 1151);
    const saveButton = () => picker().querySelector('[data-hp-save]');
    const open = () => quarterFeature.runVerb(lotTarget(engine, 1151), 'quarter_house', engine);
    open();
    assert.equal(Boolean(saveButton().disabled), true, 'nothing changed yet');
    card('lot').click();
    await settle();
    assert.equal(Boolean(saveButton().disabled), false, 'the lot\'s house picked');
    closeHousePicker({ discard: true });
    await settle();
    assert.deepEqual([onLot(engine, 1151), atHome(engine)], [{ chassis: 'whimsy' }, { chassis: 'whimsy' }], 'Cancel');
    open();
    card('lot').click();
    await settle();
    closeHousePicker();
    await settle();
    assert.deepEqual([onLot(engine, 1151), atHome(engine)], [{ sprite }, { sprite }], 'Save changes');
    // From the lot's house to a Glitch one: awake, back again: asleep, for that is the house it opened on.
    open();
    card('whimsy').click();
    await settle();
    assert.equal(Boolean(saveButton().disabled), false);
    card('lot').click();
    await settle();
    assert.equal(Boolean(saveButton().disabled), true);
    card('frog').click();
    await settle();
    closeHousePicker({ discard: true });
    await settle();
    assert.deepEqual([onLot(engine, 1151), atHome(engine)], [{ sprite }, { sprite }], 'Cancel, from the lot\'s house');
  });

  it('never on someone else\'s lot, a lot for sale, an apartment\'s door or a treehouse\'s door', () => {
    const block = street(II);
    const engine = fakeEngine(block);
    quarterFeature.restore(undefined, engine);
    enter(engine, block);
    const ids = (lot) => quarterFeature.verbsFor(lotTarget(engine, lot), engine).map((v) => v.id);
    assert.ok(!ids(1151).includes('quarter_house'), 'for sale');
    assert.equal(quarterFeature.runVerb(lotTarget(engine, 1151), 'quarter_house', engine), false);
    // A treehouse's door (features/treehouse-feature.js) is no Quarter lot target.
    assert.deepEqual(quarterFeature.verbsFor({ classId: 'treehouse_door', state: { owned: true, lot: 1 } }, engine), []);
    // Your apartment's door: its own verbs, no house to change.
    _resetQuarter();
    const apt = street(APT);
    const e2 = fakeEngine(apt);
    quarterFeature.restore(undefined, e2);
    enter(e2, apt);
    const door = apt.quarter.lots[0].lot;
    quarterFeature.runVerb(lotTarget(e2, door), 'quarter_claim', e2);
    const aptIds = quarterFeature.verbsFor(lotTarget(e2, door), e2).map((v) => v.id);
    assert.ok(aptIds.includes('quarter_apt_enter'), 'the apartment is held');
    assert.ok(!aptIds.includes('quarter_house'));
    assert.equal(quarterFeature.runVerb(lotTarget(e2, door), 'quarter_house', e2), false);
    assert.equal(housePickerOpen(), false);
  });

  it('online: someone else\'s lot has no such verb, your own has', async () => {
    const block = street(II);
    const answer = {
      street: II,
      lots: [
        { lot: 1151, owner: { id: ME, name: 'Me' }, house: { chassis: 'whimsy', config: {}, facingRight: false }, style: 'meadow', homeHouse: false, showName: true, name: '' },
        { lot: 1164, owner: { id: 77, name: 'Them' }, house: { chassis: 'whimsy', config: {}, facingRight: false }, style: 'meadow', homeHouse: false, showName: true, name: '' },
      ],
      held: { lot: { street: II, lot: 1151, paid: 0, homeHouse: false }, apartment: { street: '', lot: 0, paid: 0 } },
      signKinds: ['lot', 'apartment'],
    };
    const engine = fakeEngine(block, { online: true, fetchHeld: () => answer });
    quarterFeature.restore(undefined, engine);
    enter(engine, block);
    await settle();
    const ids = (lot) => quarterFeature.verbsFor(lotTarget(engine, lot), engine).map((v) => v.id);
    assert.ok(ids(1151).includes('quarter_house'));
    assert.ok(!ids(1164).includes('quarter_house'), 'not on someone else\'s lot');
    quarterFeature.runVerb(lotTarget(engine, 1151), 'quarter_house', engine);
    const other = HOUSE_STYLE_IDS.find((id) => id !== 'whimsy');
    card(other).click();
    assert.deepEqual(onLot(engine, 1151), { chassis: other }, 'your row takes your house now');
    assert.deepEqual(onLot(engine, 1164), { chassis: 'whimsy' }, 'nobody else\'s');
  });
});

describe('#1046: an open picker draws again when the site says what you hold', () => {
  beforeEach(() => {
    closeHousePicker();
    _resetQuarter();
  });

  it('the lot\'s card comes in without reopening the window', async () => {
    let release;
    const gate = new Promise((r) => { release = r; });
    const engine = fakeEngine({ tsid: 'LHOME1' }, {
      online: true,
      fetchHeld: () => ({ lots: [], held: { lot: { street: II, lot: 1151, paid: 0, homeHouse: false }, apartment: { street: '', lot: 0, paid: 0 } } }),
    });
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (...a) => { await gate; return realFetch(...a); };
    engine.atHome = true;
    // At home: the window opens before the site has answered.
    assert.equal(openHouseCustomize(engine, { away: {} }), true);
    quarterFeature.onStreetEnter({ tsid: 'LHOME1' }, engine);
    assert.equal(card('lot'), null, 'no lot known yet');
    release();
    await settle();
    assert.ok(card('lot'), 'the Alakol card is in the open window');
    assert.match(card('lot').textContent, /Alakol House/);
  });
});

describe('#1046: Change Style says it is the street\'s, and links to Change your house', () => {
  it('its words and its link', () => {
    assert.equal(STYLE_TEXT.houseLink, 'Change your house');
    assert.match(STYLE_TEXT.houseNote, /street/);
    assert.match(STYLE_TEXT.houseNote, /house is separate/);
    assert.doesNotMatch(STYLE_TEXT.houseNote, /—/);
    const homes = read('public/js/features/homes-feature.js');
    // Only in the street's window (inside the house it is the yard's, where the house can't be changed).
    assert.match(homes, /const house = styleRoom\(\) === 'street'\n\s+\? el\('p', \{ class: 'hs-house' \}/);
    assert.match(homes, /id: 'homes-style-house', class: 'hs-house-link', text: STYLE_TEXT\.houseLink, onclick: \(\) => openHouseFromStyle\(engine\)/);
    assert.match(homes, /function openHouseFromStyle\(engine\) \{\n\s+closeStyleDialog\(engine\);\n\s+return openHouseCustomize\(engine\);/);
  });
});
