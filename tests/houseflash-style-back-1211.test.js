/**
 * houseflash (Austin 2026-12-11, live, desktop Chrome, Modern: "As a visitor I'm seeing flashing as the
 * home style change"): visiting a home while its owner had the Customize window open, the visitor saw the
 * Creepy house flash between its plain start parts and the owner's own parts, again and again. Each
 * Customize change is kept and sent to visitors at once (applyHouse, home-live "home" print), so a visitor
 * sees every step; a style pick (ui/house-picker.js pick -> setHouseStyle) threw the parts away, so an
 * owner trying another style and coming back got the style's start parts and set their own again, and the
 * visitor watched the house swing between the two. Glitch's ChassisManager kept each upgrade's config as
 * set in the window (changeConfigOptions: dm.chosen_upgrade.furniture.config), and the server sent the
 * house's own user_config for its own chassis (items/include/furniture.js 291-330): coming back to a
 * style gives back its parts. Now the window keeps them too.
 * Failing on main (8ce6ed4e535), passing on houseflash.
 * Run: node --test tests/houseflash-style-back-1211.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';

import { defaultHouseConfig } from '../public/js/home-house.js?v=385b1f46';
import { homeLivePrints } from '../public/js/home-live.js?v=ea5b9cc6';
import { createHomeState, setHomeHouse, setHomeLotHouse } from '../public/js/homes.js?v=ce9c6b6d';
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
const { quarterFeature, _resetQuarter } = await import('../public/js/features/quarter-feature.js?v=6040bdd6');
const { closeHousePicker, housePickerOpen } = await import('../public/js/ui/house-picker.js?v=682e18de');
const { openHouseCustomize, visitorHomeState } = await import('../public/js/features/homes-feature.js?v=e27ce753');
globalThis.window = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) };
after(() => {
  closeHousePicker();
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
  if (!hadImage) delete globalThis.Image;
});

const ME = 608;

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
    homeContext: () => ({ inHome: Boolean(engine.atHome), owned: true, style: 'meadow', house: { ...home.house, config: { ...home.house.config } }, lotHouse: home.lotHouse ? { ...home.lotHouse } : null }),
    setHomeHouse: (h) => { engine.houseSaves += 1; return setHomeHouse(home, h); },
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

describe('houseflash: a style tried and left gives the house its own parts back', () => {
  beforeEach(() => {
    closeHousePicker();
    _resetQuarter();
  });

  it('another style and back: the owner\'s parts, never the style\'s start parts', () => {
    const engine = fakeEngine(null);
    assert.equal(open(engine), true);
    assert.equal(housePickerOpen(), true);
    card('cottage').click();
    assert.equal(engine.home.house.chassis, 'cottage');
    card('creepy').click();
    assert.equal(engine.home.house.chassis, 'creepy');
    assert.deepEqual(engine.home.house.config, MIA.config, 'the parts the owner had, not defaultHouseConfig');
    assert.notDeepEqual(MIA.config, defaultHouseConfig('creepy'));
    assert.deepEqual(visitorSees(engine).config, MIA.config, 'a visitor sees the owner\'s parts again');
  });

  it('a part changed on another style comes back with that style too, while the window is open', () => {
    const engine = fakeEngine(null);
    open(engine);
    card('cottage').click();
    const row = picker().querySelector('[data-hp-part="roof"]');
    const next = row.querySelectorAll('button').at(-1);
    next.click();
    const cottage = { ...engine.home.house.config };
    assert.notDeepEqual(cottage, defaultHouseConfig('cottage'));
    card('creepy').click();
    assert.deepEqual(engine.home.house.config, MIA.config);
    card('cottage').click();
    assert.deepEqual(engine.home.house.config, cottage);
  });

  it('a style never set in the window starts from its start parts', () => {
    const engine = fakeEngine(null);
    open(engine);
    card('hominid').click();
    assert.deepEqual(engine.home.house.config, defaultHouseConfig('hominid'));
  });

  it('the visitor\'s print changes once per step: back on the owner\'s style, the print is the one before', () => {
    const engine = fakeEngine(null);
    const print = () => homeLivePrints({ systems: { home: { owned: true, style: 'meadow', house: engine.home.house } } }).home;
    const first = print();
    open(engine);
    card('cottage').click();
    assert.notEqual(print(), first);
    card('creepy').click();
    assert.equal(print(), first, 'the house visitors are sent is the one they saw before');
  });
});
