/**
 * #1572 (Osprey), Austin 2026-12-19, Explainer dec-19-evening-check call 11 A: a Fen (Bog) apartment's built-in
 * lights hide per pod ("This room"), kept as `bogHideLightPods[layout] = [podIds]`. `bogHideLights` stays the
 * all-at-once toggle (every pod of every layout), so saves that hid all read the same. A pod's lantern goes with
 * its light; the wall switch stays while any lantern of the layout shows. "Turn all lights in this room off"
 * (home-lights.js) can count the built-in lanterns (`builtIn`).
 *
 * Run: node --test tests/bog-pod-lights-1572.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
class FakeContainer extends Display { constructor() { super(); delete this.anchor; } }
const testPixi = new Proxy(
  {
    Container: FakeContainer,
    ImageSource: FakeSource,
    Texture: FakeTexture,
    Sprite: FakeTexSprite,
    Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } },
  },
  { get: (t, k) => (k in t ? t[k] : fakePixi[k]) },
);
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
};

const { FROUGHTFUL_VILLA_TSID } = await import('../public/js/bog-apartments.js?v=1f5b2a60');
const { setBogApartment } = await import('../public/js/apartment.js?v=07f8cccc');
const {
  BOG_APARTMENT,
  BOG_APARTMENT_STYLES,
  bogAllLightsHidden,
  bogHiddenLightPods,
  bogLanternPods,
  setActiveBogStyle,
} = await import('../public/js/bog-apartment.js?v=d14db16c');
const {
  BOG_APARTMENT_LAYOUTS,
  normalizeHomeDecorState,
  toggleBogPodLights,
  toggleBogStockFixture,
} = await import('../public/js/home-decor.js?v=a0946168');
const { lightPickerRows, onlyThisWouldChange, roomLightState } = await import('../public/js/home-lights.js?v=080f451a');
const { LIGHT_SWITCH_CLASS, LIGHT_SWITCH_TEXT, flipSwitch, switchIsOn, switchWorks } = await import('../public/js/home-light-switch.js?v=c43843b7');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=d8f76b49');

after(() => {
  setBogApartment(false);
  setActiveBogStyle('twin');
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const nodes = (node, out = []) => {
  if (!node) return out;
  out.push(node);
  for (const c of node.children || []) nodes(c, out);
  return out;
};
const byLabel = (root, label) => nodes(root).filter((n) => n.label === label);
const apt = (more = {}) => normalizeHomeDecorState({ place: 'apartment', starterKit: true, ...more });
const rt = (state) => normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));

function homeEngine() {
  const registered = [];
  const data = {};
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    refreshHomeScene() {},
    setData: (k, v) => { data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity() {},
    inv: {},
    pc: { level: 60, imagination: 1_000_000 },
    player: { x: BOG_APARTMENT.arriveX, y: BOG_APARTMENT.floorY },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'firebog' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister(t) { const i = registered.indexOf(t); if (i >= 0) registered.splice(i, 1); },
    spawnGarden(opts) { return { sprite: new Display(), state: { garden: opts.garden || {} } }; },
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: () => Promise.resolve({ ok: true }),
    registered,
    data,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

function ownerScene(apartment) {
  const eng = homeEngine();
  homesFeature.restore({
    apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: 101, label: '101 Froughtful Villa Apartments', hall: 'Froughtful Villa Apartments' },
    apartment,
  }, eng);
  const built = homesFeature.homeScene('interior', eng);
  built.spawnTargets();
  built.enter();
  return { eng, built };
}

describe('#1572 per-pod built-in lights: the rules', () => {
  it('a lantern names its pod; every layout lists its lantern pods', () => {
    assert.deepEqual(bogLanternPods('twin'), ['right']);
    assert.deepEqual(bogLanternPods('stacked'), ['upper', 'lower']);
    assert.deepEqual(bogLanternPods('grand'), ['lowerLeft', 'upperRight']);
    assert.deepEqual(bogLanternPods('loft'), ['left', 'right']);
    assert.deepEqual(bogLanternPods('den'), ['mainLeft', 'mainRight', 'downstairs']);
    for (const layout of BOG_APARTMENT_STYLES) assert.ok(bogLanternPods(layout).length >= 1, layout);
  });

  it('hides one pod only, per layout, and round-trips a save', () => {
    const d = apt({ bogLayout: 'loft' });
    const r = toggleBogPodLights(d, 'loft', 'left');
    assert.equal(r.ok, true);
    assert.equal(r.hidden, true);
    assert.deepEqual(d.bogHideLightPods, { loft: ['left'] });
    assert.equal('bogHideLights' in d, false);
    assert.deepEqual(bogHiddenLightPods(d, 'loft'), ['left']);
    assert.deepEqual(bogHiddenLightPods(d, 'twin'), [], 'other layouts keep their lights');
    assert.equal(bogAllLightsHidden(d, 'loft'), false);
    const back = rt(d);
    assert.deepEqual(back.bogHideLightPods, { loft: ['left'] }, 'a reload keeps it');
    assert.equal(toggleBogPodLights(back, 'loft', 'left').hidden, false);
    assert.equal('bogHideLightPods' in back, false, 'nothing kept when every pod shows');
  });

  it('refuses a pod with no lantern, an unknown layout, and a room that is not an apartment', () => {
    const d = apt({ bogLayout: 'grand' });
    assert.equal(toggleBogPodLights(d, 'grand', 'upperLeft').reason, 'no_lights');
    assert.equal(toggleBogPodLights(d, 'nope', 'left').reason, 'unknown_layout');
    assert.equal(toggleBogPodLights(normalizeHomeDecorState({ layout: 'house' }), 'twin', 'right').reason, 'not_apartment');
  });

  it('an old save that hid all reads as every pod hidden; showing one pod moves the rest into per-pod lists', () => {
    const old = rt({ place: 'apartment', bogLayout: 'den', bogHideLights: true });
    assert.equal(old.bogHideLights, true, 'old saves unchanged');
    for (const layout of BOG_APARTMENT_LAYOUTS) assert.equal(bogAllLightsHidden(old, layout), true, layout);
    const r = toggleBogPodLights(old, 'den', 'downstairs', false);
    assert.equal(r.ok, true);
    assert.equal('bogHideLights' in old, false);
    assert.deepEqual(old.bogHideLightPods.den, ['mainLeft', 'mainRight']);
    for (const layout of ['twin', 'stacked', 'grand', 'loft']) assert.deepEqual(old.bogHideLightPods[layout], bogLanternPods(layout), layout);
    // Hiding it again: every pod of every layout hidden is the all-at-once flag again.
    toggleBogPodLights(old, 'den', 'downstairs', true);
    assert.equal(old.bogHideLights, true);
    assert.equal('bogHideLightPods' in old, false);
  });

  it('the all-at-once toggle still works and clears per-pod lists', () => {
    const d = apt({ bogLayout: 'loft' });
    toggleBogPodLights(d, 'loft', 'right');
    assert.equal(toggleBogStockFixture(d, 'lights').hidden, true);
    assert.equal(d.bogHideLights, true);
    assert.equal('bogHideLightPods' in d, false);
    assert.equal(toggleBogStockFixture(d, 'lights').hidden, false);
    assert.equal('bogHideLights' in d, false);
    assert.deepEqual(bogHiddenLightPods(d, 'loft'), []);
  });

  it('a saved value is cleaned: known layouts and lantern pods only, once each, in order', () => {
    const d = rt({ place: 'apartment', bogHideLightPods: { den: ['downstairs', 'mainLeft', 'downstairs', 'nope', 7], grand: ['upperLeft'], zzz: ['left'], loft: 'left' } });
    assert.deepEqual(d.bogHideLightPods, { den: ['mainLeft', 'downstairs'] });
    const none = rt({ place: 'apartment', bogHideLightPods: ['left'] });
    assert.equal('bogHideLightPods' in none, false);
    const all = rt({ place: 'apartment', bogHideLightPods: Object.fromEntries(BOG_APARTMENT_LAYOUTS.map((l) => [l, bogLanternPods(l)])) });
    assert.equal(all.bogHideLights, true, 'every pod hidden collapses to the all-at-once flag');
    assert.equal('bogHideLightPods' in all, false);
    const house = rt({ layout: 'house', bogHideLightPods: { loft: ['left'] } });
    assert.equal('bogHideLightPods' in house, false, 'only an apartment keeps it');
  });
});

describe('#1572 per-pod built-in lights: drawn for owner and visitor', () => {
  it('hides only that pod\'s lantern and light; the switch stays while another lantern shows', () => {
    const { eng, built } = ownerScene({ place: 'apartment', bogLayout: 'loft', starterKit: true, bogHideLightPods: { loft: ['left'] } });
    const bg = built.background;
    assert.equal(byLabel(bg, 'bog-lantern-left')[0]?.visible, false, 'left lantern hidden');
    assert.notEqual(byLabel(bg, 'bog-lantern-right')[0]?.visible, false, 'right lantern shows');
    assert.equal(byLabel(bg, 'bog-lantern-light-left').length, 0, 'no light in the hidden pod');
    assert.equal(byLabel(bg, 'bog-lantern-light-right').length, 1, 'the other pod keeps its light');
    assert.equal(byLabel(bg, 'bog-switch-plate').length, 1, 'switch plate stays');
    assert.ok(eng.registered.some((t) => t.classId === 'apartment_switch'), 'switch still works');
    assert.equal(bg.bulbOn, true);
    assert.equal(eng.data.homeAptBulb, 'on');
  });

  it('every lantern of the layout hidden one by one takes the switch too', () => {
    const { eng, built } = ownerScene({ place: 'apartment', bogLayout: 'den', starterKit: true, bogHideLightPods: { den: ['mainLeft', 'mainRight', 'downstairs'] } });
    const bg = built.background;
    assert.equal(byLabel(bg, 'bog-switch-plate').length, 0);
    assert.equal(nodes(bg).filter((n) => String(n.label || '').startsWith('bog-lantern-light-')).length, 0);
    assert.equal(eng.registered.some((t) => t.classId === 'apartment_switch'), false);
    assert.equal(eng.data.homeAptBulb, 'hidden');
  });

  it('a visitor sees the same pods hidden', () => {
    const vis = visitorHomeScene(homeEngine(), {
      owner: { id: 42, name: 'BogHost' },
      apartment: { street: FROUGHTFUL_VILLA_TSID, lot: 101 },
      homes: { apartment: { place: 'apartment', bogLayout: 'loft', starterKit: true, bogHideLightPods: { loft: ['right'] } } },
    }, 'apartment');
    assert.equal(byLabel(vis.background, 'bog-lantern-right')[0]?.visible, false);
    assert.notEqual(byLabel(vis.background, 'bog-lantern-left')[0]?.visible, false);
    assert.equal(byLabel(vis.background, 'bog-lantern-light-right').length, 0);
    assert.equal(byLabel(vis.background, 'bog-lantern-light-left').length, 1);
  });
});

describe('#1572 a Light Switch can work built-in lights', () => {
  it('counts them as one light, flips them with its wired lamps, and works them unwired', () => {
    const sw = { id: 9, classTsid: LIGHT_SWITCH_CLASS, wires: [1] };
    const lamp = { id: 1, classTsid: 'furniture_floorlamp', light: 0 };
    assert.equal(switchWorks(sw, [lamp, sw], { on: true }), 2);
    assert.equal(switchIsOn(sw, [lamp, sw], { on: true }), true);
    const r = flipSwitch(sw, [lamp, sw], { on: true });
    assert.deepEqual([r.ok, r.on, r.builtIn], [true, false, false]);
    const bare = { id: 10, classTsid: LIGHT_SWITCH_CLASS };
    assert.equal(flipSwitch(bare, [bare]).reason, 'unwired');
    assert.deepEqual(flipSwitch(bare, [bare], { on: false }), { ok: true, on: true, changed: 1, builtIn: true });
  });
});

describe('#1572 the room\'s switch can count built-in lights', () => {
  const lamp = { id: 1, classTsid: 'furniture_floorlamp', slot: 'floor', x: 300, y: 620, light: 0 };
  it('no built-in lights: as before', () => {
    assert.deepEqual(roomLightState([lamp]), { off: false, on: true });
    const lit = { ...lamp, light: 1 };
    assert.equal(onlyThisWouldChange([lit], lit), false);
  });
  it('lanterns on: the room has a light to turn off, and Only this one would turn them off', () => {
    const on = { on: true };
    assert.deepEqual(roomLightState([lamp], on), { off: true, on: true });
    const lit = { ...lamp, light: 1 };
    assert.equal(onlyThisWouldChange([lit], lit, on), true);
    const ids = lightPickerRows(lit, [lit], on).map((r) => r.id);
    assert.ok(ids.includes('room:off') && ids.includes('room:only'), ids.join());
  });
  it('lanterns off: the room has a light to turn on', () => {
    const lit = { ...lamp, light: 1 };
    assert.deepEqual(roomLightState([lit], { on: false }), { off: true, on: true });
    assert.ok(lightPickerRows(lit, [lit], { on: false }).some((r) => r.id === 'room:on'));
  });
});

describe('#1572 in the owner\'s apartment (homes-feature)', () => {
  const lanternShown = (bg, id) => byLabel(bg, `bog-lantern-${id}`)[0]?.visible !== false;
  const stockSwitch = (eng) => eng.registered.find((t) => t.classId === 'apartment_switch');

  it('hides and shows one room\'s lights; the stock switch goes only with the last lantern', () => {
    const { eng, built } = ownerScene({ place: 'apartment', bogLayout: 'loft', starterKit: true });
    const bg = built.background;
    const sw = stockSwitch(eng);
    assert.ok(sw);
    const r1 = homesFeature.toggleBogPodLights('left', eng);
    assert.equal(r1.ok && r1.hidden, true);
    assert.equal(lanternShown(bg, 'left'), false);
    assert.equal(lanternShown(bg, 'right'), true);
    assert.ok(stockSwitch(eng), 'switch kept while the right lantern shows');
    assert.deepEqual(homesFeature.verbsFor(stockSwitch(eng), eng).map((v) => v.id), ['apartment_light_toggle', 'home_light'], 'the flip, and Brightness (#1896)');
    homesFeature.toggleBogPodLights('right', eng);
    assert.equal(stockSwitch(eng), undefined, 'switch gone with the last lantern');
    assert.deepEqual(homesFeature.verbsFor(sw, eng), []);
    assert.equal(homesFeature.runVerb(sw, 'apartment_light_toggle', eng), false);
    homesFeature.toggleBogPodLights('right', eng, false);
    assert.ok(stockSwitch(eng), 'switch back');
    assert.equal(lanternShown(bg, 'right'), true);
    assert.equal(homesFeature.toggleBogPodLights('upperLeft', eng).ok, false, 'not a pod of this layout with a lantern');
  });

  it('a placed Light Switch in a pod with a lantern works the stock lanterns, unwired or wired', () => {
    const { eng, built } = ownerScene({
      place: 'apartment', bogLayout: 'loft', starterKit: true,
      placed: [{ id: 900, classTsid: LIGHT_SWITCH_CLASS, slot: 'wall', x: 900, y: 450, facingRight: true, z: 1, on: null }],
    });
    const target = eng.registered.find((t) => t.classId === 'home_light_switch' && t.state?.uid === 900);
    assert.ok(target, 'the placed switch is a target');
    const verb = homesFeature.verbsFor(target, eng)[0];
    assert.equal(verb.label, LIGHT_SWITCH_TEXT.turnOff, 'lanterns on: Turn off');
    assert.equal(homesFeature.runVerb(target, verb.id, eng), true);
    assert.equal(built.background.bulbOn, false, 'lanterns off');
    assert.equal(eng.data.homeAptBulb, 'off');
    assert.equal(homesFeature.verbsFor(target, eng)[0].label, LIGHT_SWITCH_TEXT.turnOn);
    homesFeature.runVerb(target, verb.id, eng);
    assert.equal(built.background.bulbOn, true, 'lanterns on again');
    // Its pod's lantern hidden: the switch works nothing (unwired).
    homesFeature.toggleBogPodLights('right', eng, true);
    const t2 = eng.registered.find((t) => t.classId === 'home_light_switch' && t.state?.uid === 900);
    assert.equal(homesFeature.verbsFor(t2, eng)[0].label, LIGHT_SWITCH_TEXT.press);
  });
});
