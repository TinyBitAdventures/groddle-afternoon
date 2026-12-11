/**
 * Austin 2026-12-11 (his ruling): visitors see a house change only when the owner saves, as in Glitch. Every
 * Customize step (a style card, a part's back / next, Flip, Randomize) was kept and saved at once (applyHouse ->
 * engine.setHomeHouse -> savePlayerState), and home-live sent visitors a home_refresh for each, so a visitor's
 * view redrew about 45 times in 2.5 minutes while the owner tried looks. Glitch's ChassisManager kept the tries
 * on the local itemstack (changeConfigOptions / changeConfigOnLocalItemstack, ChassisManager.as 383-434) and sent
 * the server one furniture_set_user_config on Save (saveConfigAndClose 416-428); closeAndDiscard put it back.
 * Now a try is shown only to the owner (engine.tryHomeHouse: homeContext().house, never homeState.house, so no
 * save carries it), and the window keeps the last one once when it shuts (Save changes, the close button, Esc);
 * Cancel keeps nothing and sends nothing.
 * Run: node --test tests/house-customize-save-once-1211.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { homeLivePrints } from '../public/js/home-live.js?v=ea5b9cc6';
import { createHomeState, homeHouseTry, setHomeHouse, setHomeLotHouse } from '../public/js/homes.js?v=1db978ad';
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

// Mia's house as the report showed it (purple brick siding, black shingle roof, dark trim).
const MIA = { chassis: 'creepy', config: { door: 4, fence: 1, platform: 3, roof: 4, window: 2, stairsdeco: 4, siding: 6, topdeco: 5 }, facingRight: false };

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
const { quarterFeature, _resetQuarter } = await import('../public/js/features/quarter-feature.js?v=4356a4a8');
const { closeHousePicker, housePickerOpen } = await import('../public/js/ui/house-picker.js?v=49d87b54');
const { openHouseCustomize, visitorHomeState } = await import('../public/js/features/homes-feature.js?v=233d8139');
globalThis.window = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) };
after(() => {
  closeHousePicker();
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
  if (!hadImage) delete globalThis.Image;
});

const ME = 608;
const ROOT = join(import.meta.dirname, '..');

function fakeEngine(where, { online = false, fetchHeld = null } = {}) {
  const home = createHomeState({ owned: true, style: 'meadow', house: MIA });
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
    // As game.js: a try is shown (homeContext) and kept by nothing until endHomeHouseTry.
    homeContext: () => {
      const h = engine.trial || home.house;
      return { inHome: Boolean(engine.atHome), owned: true, style: 'meadow', house: { ...h, config: { ...h.config } }, lotHouse: home.lotHouse ? { ...home.lotHouse } : null };
    },
    setHomeHouse: (h) => { engine.houseSaves += 1; return setHomeHouse(home, h); },
    trial: null,
    tryHomeHouse: (h) => {
      const r = homeHouseTry(home, h);
      if (r.ok) engine.trial = r.house;
      return r;
    },
    endHomeHouseTry: ({ keep = true } = {}) => {
      const t = engine.trial;
      engine.trial = null;
      if (!keep || !t || JSON.stringify(t) === JSON.stringify(home.house)) return { ok: true, changed: false, house: home.house };
      engine.houseSaves += 1;
      const r = setHomeHouse(home, t);
      return { ...r, changed: r.ok };
    },
    houseSaves: 0,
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
const picker = () => doc.body.querySelector('#house-picker');
const card = (id) => picker()?.querySelector(`[data-hp-style="${id}"]`) || null;
const open = (engine) => openHouseCustomize(engine, { away: { onChange() {} } });
/** What a visitor is shown from the owner's save as it stands (the site's homes/<id> home.house). */
const visitorSees = (engine) => visitorHomeState({ home: { owned: true, style: 'meadow', house: engine.home.house }, homes: {} }).house;

const button = (sel) => picker()?.querySelector(sel) || null;
/** The house print home-live sends visitors from (a change in it is one home_refresh "home"). */
const print = (engine) => homeLivePrints({ systems: { home: { owned: true, style: 'meadow', house: engine.home.house } } }).home;
const nextPart = (key) => picker().querySelector(`[data-hp-part="${key}"]`).querySelectorAll('button').at(-1);

describe('Customize: the owner\'s tries stay local until saved', () => {
  beforeEach(() => {
    closeHousePicker();
    _resetQuarter();
  });

  it('tries draw for the owner but are not saved, and visitors are sent nothing', () => {
    const engine = fakeEngine(null);
    const first = print(engine);
    assert.equal(open(engine), true);
    card('cottage').click();
    nextPart('roof').click();
    card('hominid').click();
    button('[data-hp-flip]').click();
    button('[data-hp-random]').click();
    assert.equal(engine.trial.chassis, 'hominid', 'the owner sees the last try');
    assert.equal(engine.homeContext().house.chassis, 'hominid');
    assert.deepEqual(engine.home.house, MIA, 'the kept house is the one before');
    assert.equal(engine.houseSaves, 0, 'no save while trying');
    assert.equal(print(engine), first, 'no change for visitors while trying');
    assert.equal(engine.data.homeHouseTries, '5');
  });

  it('Save changes keeps the last try once', () => {
    const engine = fakeEngine(null);
    const first = print(engine);
    open(engine);
    assert.equal(button('[data-hp-save]').disabled, true, 'nothing to save yet');
    card('cottage').click();
    nextPart('roof').click();
    card('hominid').click();
    assert.ok(!button('[data-hp-save]').disabled);
    const shown = { ...engine.trial, config: { ...engine.trial.config } };
    button('[data-hp-save]').click();
    assert.equal(housePickerOpen(), false);
    assert.equal(engine.houseSaves, 1, 'one save');
    assert.deepEqual(engine.home.house, shown, 'the house the owner last saw');
    assert.notEqual(print(engine), first, 'one change for visitors');
    assert.equal(engine.trial, null);
    assert.equal(engine.data.homeHouseKept, 'saved');
  });

  it('the close button and Esc keep it too', () => {
    const engine = fakeEngine(null);
    open(engine);
    card('cottage').click();
    button('[data-hp-close]').click();
    assert.equal(engine.home.house.chassis, 'cottage');
    assert.equal(engine.houseSaves, 1);
  });

  it('Cancel puts the house back and sends nothing', () => {
    const engine = fakeEngine(null);
    const first = print(engine);
    open(engine);
    card('cottage').click();
    nextPart('roof').click();
    button('[data-hp-cancel]').click();
    assert.equal(housePickerOpen(), false);
    assert.deepEqual(engine.home.house, MIA);
    assert.deepEqual(engine.homeContext().house, MIA, 'the owner sees the house as it was');
    assert.equal(engine.houseSaves, 0);
    assert.equal(print(engine), first);
    assert.equal(engine.data.homeHouseKept, 'cancelled');
  });

  it('tried and put back as it was: nothing to save', () => {
    const engine = fakeEngine(null);
    open(engine);
    card('cottage').click();
    card('creepy').click();
    assert.equal(button('[data-hp-save]').disabled, true);
    button('[data-hp-save]').click();
    assert.equal(engine.houseSaves, 0);
    assert.equal(engine.data.homeHouseKept, 'same');
  });
});

describe('Customize: game.js keeps the try out of every save', () => {
  const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
  it('the home context shows the try; homeState.house (what saves carry) changes only in endHomeHouseTry', () => {
    assert.match(game, /house: \(homeHouseTrial \|\| homeState\.house\) \? \{ \.\.\.\(homeHouseTrial \|\| homeState\.house\)/);
    assert.match(game, /tryHomeHouse\(house\) \{\n\s+const result = homeHouseTry\(homeState, house\);\n\s+if \(result\.ok\) homeHouseTrial = result\.house;\n\s+return result;/);
    const end = game.slice(game.indexOf('  endHomeHouseTry({ keep = true } = {}) {'));
    assert.match(end.slice(0, 600), /const result = setHomeHouse\(homeState, trial\);\n\s+if \(result\.ok\) savePlayerState\(\);/);
  });

  it('homeHouseTry checks a house without keeping it', () => {
    const home = createHomeState({ owned: true, style: 'meadow', house: MIA });
    const r = homeHouseTry(home, { chassis: 'cottage', config: {}, facingRight: true });
    assert.equal(r.ok, true);
    assert.equal(r.house.chassis, 'cottage');
    assert.deepEqual(home.house, MIA);
    assert.equal(homeHouseTry(createHomeState({ owned: false }), MIA).reason, 'not_owned');
  });
});
