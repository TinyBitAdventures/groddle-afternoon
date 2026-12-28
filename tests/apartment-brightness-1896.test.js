/**
 * #1896 (The Catface), Austin 2026-12-26: the lights an apartment comes with, the Tower's ceiling bulb and the Bog's
 * lanterns, have one Brightness for all of them together, in the wall switch's menu: a placed lamp's words and steps
 * (js/home-lights.js). It is kept on the room as `bulb` (true Full, false Off, else the step's number), checked by the
 * site as it is saved (src/ApartmentFixtures.php), and a visitor sees the room as its owner set it.
 *
 * Run: node --test tests/apartment-brightness-1896.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
class FakeContainer extends Display { constructor() { super(); delete this.anchor; } }
const testPixi = new Proxy(
  { Container: FakeContainer, ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } },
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

const { FROUGHTFUL_VILLA_TSID } = await import('../public/js/bog-apartments.js?v=6451e660');
const { APARTMENT_ROOM_TEXT, setBogApartment, apartmentDecorSeed } = await import('../public/js/apartment.js?v=4bdacb64');
const { BOG_APARTMENT, BOG_APARTMENT_STYLES, setActiveBogStyle } = await import('../public/js/bog-apartment.js?v=7f3a8f71');
const { normalizeHomeDecorState } = await import('../public/js/home-decor.js?v=ced6eaac');
const { LIGHT_STEPS, LIGHT_TEXT, bulbLevel, bulbSetting, lightPickerRows, lightStepRows } = await import('../public/js/home-lights.js?v=54591cab');
const { LIGHT_SWITCH_CLASS, LIGHT_SWITCH_TEXT } = await import('../public/js/home-light-switch.js?v=5d11f865');
const { enableHomeNight } = await import('../public/js/home-night.js?v=3d70d161');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=de531f35');

after(() => {
  setBogApartment(false);
  setActiveBogStyle('twin');
  enableHomeNight(false);
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const TOWER = { street: 'GDOBRNDMU2V2Q34', lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers' };
const BOG = { street: FROUGHTFUL_VILLA_TSID, lot: 101, label: '101 Froughtful Villa Apartments', hall: 'Froughtful Villa Apartments' };
const json = (v) => JSON.parse(JSON.stringify(v));

function homeEngine(context = { inHome: true, owned: true, room: 'interior', style: 'firebog' }) {
  const registered = [];
  const data = {};
  let saves = 0;
  const base = {
    PIXI: testPixi, entityLayer: new Display(), fxLayer: new Display(), param: () => null, refreshHomeScene() {}, toast() {}, playSound() {}, pushActivity() {},
    save() { saves += 1; },
    saves: () => saves,
    setData: (k, v) => { data[k] = v; },
    inv: {},
    pc: { level: 60, imagination: 1_000_000 },
    player: { x: BOG_APARTMENT.arriveX, y: BOG_APARTMENT.floorY },
    homeContext: () => context,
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

function ownerScene(at, apartment, context) {
  enableHomeNight(true);
  const eng = homeEngine(context);
  homesFeature.restore({ apartmentAt: at, apartment: { ...apartmentDecorSeed(), placed: [], ...apartment } }, eng);
  const built = homesFeature.homeScene('interior', eng);
  built.spawnTargets();
  built.enter();
  return { eng, built, sw: eng.registered.find((t) => t.classId === 'apartment_switch') };
}

const lights = (bg) => {
  const out = [];
  const walk = (n) => {
    if (/^(apartment-bulb-light|bog-lantern-light-)/.test(n.label || '')) out.push(n);
    for (const c of n.children || []) walk(c);
  };
  walk(bg);
  return out;
};

describe('#1896 the setting', () => {
  it('on and off read as Full and Off, a step as itself, anything else as Full', () => {
    assert.deepEqual([true, false, undefined, null].map(bulbLevel), [1, 0, 1, 1]);
    for (const s of LIGHT_STEPS) assert.equal(bulbLevel(bulbSetting(s.level)), s.level, s.label);
    assert.deepEqual(LIGHT_STEPS.map((s) => bulbSetting(s.level)), [true, 0.75, 0.5, 0.25, false], 'Full and Off are saved as they always were');
    for (const odd of ['0.5', '', 'low', 0.3, -1, 7, NaN, Infinity, {}, [0.5]]) assert.equal(bulbLevel(odd), 1, String(odd));
  });

  it('a dimmed level is there after a save and a reload, in a Tower and in every Bog layout', () => {
    for (const layout of [null, ...BOG_APARTMENT_STYLES]) {
      for (const bulb of [true, 0.75, 0.5, 0.25, false]) {
        const room = normalizeHomeDecorState({ ...apartmentDecorSeed(), ...(layout ? { bogLayout: layout } : {}), bulb });
        assert.equal(normalizeHomeDecorState(json(room)).bulb, bulb, `${layout || 'tower'}: ${bulb}`);
      }
    }
    assert.equal(normalizeHomeDecorState({ ...apartmentDecorSeed(), bulb: 'x' }).bulb, true);
    assert.equal(normalizeHomeDecorState(apartmentDecorSeed()).bulb, true);
    assert.equal('bulb' in normalizeHomeDecorState({ bulb: 0.5 }), false, 'a house has none');
  });

  it('a page from before reads a dimmed level as on, and Off as off', () => {
    // v0.126.0 home-decor.js, and its `state?.bulb !== false` where the lights are drawn.
    const before = (seed) => (seed?.bulb === false ? false : true);
    assert.deepEqual(LIGHT_STEPS.map((s) => before({ bulb: bulbSetting(s.level) })), [true, true, true, true, false]);
  });

  it('home-lights.js does not reach home-decor.js, which imports it', () => {
    const dir = join(import.meta.dirname, '../public/js');
    const seen = new Set();
    const walk = (file) => {
      if (seen.has(file)) return;
      seen.add(file);
      for (const [, spec] of readFileSync(file, 'utf8').matchAll(/^(?:import|export)\b[^;]*?from '([^'?]+)/gm)) walk(join(dirname(file), spec));
    };
    walk(join(dir, 'home-lights.js'));
    assert.ok(seen.size > 2, [...seen].join());
    assert.equal([...seen].some((f) => /home-decor\.js$/.test(f)), false);
  });
});

describe('#1896 the room', () => {
  for (const [name, at, extra] of [['a Tower', TOWER, {}], ['a Bog (Grand)', BOG, { bogLayout: 'grand' }], ['a Bog (Den)', BOG, { bogLayout: 'den' }]]) {
    it(`${name}: every built-in light at the one level, saved, and drawn again after a reload`, () => {
      const full = lights(ownerScene(at, extra).built.background).map((l) => l.homeLight.strength);
      assert.ok(full.length >= 1);
      for (const step of LIGHT_STEPS) {
        const { eng, built, sw } = ownerScene(at, extra);
        const bg = built.background;
        const saves = eng.saves();
        assert.deepEqual(homesFeature.setBuiltInLight(eng, step.level), { ok: true, level: step.level });
        assert.equal(bg.bulbLevel, step.level);
        lights(bg).forEach((l, i) => {
          if (step.level === 0) assert.equal(l.homeLight, null, 'Off: no light');
          else assert.ok(Math.abs(l.homeLight.strength - full[i] * step.level ** 2) < 1e-9, `${step.label}: dimmed as a placed lamp is`);
        });
        assert.equal(eng.data.homeAptBulb, step.level ? 'on' : 'off');
        assert.match(sw.subtitle, step.level ? /off$/ : /on$/);
        assert.ok(eng.saves() > saves);
        const saved = json(homesFeature.save().apartment);
        assert.equal(saved.bulb, bulbSetting(step.level));
        // The owner back later, and a visitor, both see it.
        assert.equal(ownerScene(at, saved).built.background.bulbLevel, step.level);
        const visit = visitorHomeScene(homeEngine(), { owner: { id: 7, name: 'Host' }, apartment: { street: at.street, lot: at.lot }, homes: { apartment: saved } }, 'apartment');
        assert.equal(visit.background.bulbLevel, step.level);
        assert.equal(lights(visit.background).filter((l) => l.homeLight).length, step.level ? full.length : 0);
      }
    });
  }

  it('the switch: a click flips it, its menu has Brightness, and turning it on is Full', () => {
    const { eng, built, sw } = ownerScene(BOG, { bogLayout: 'den' });
    const verbs = homesFeature.verbsFor(sw, eng);
    assert.deepEqual(verbs.map((v) => v.label), [APARTMENT_ROOM_TEXT.switchOffVerb, LIGHT_TEXT.verb]);
    assert.deepEqual(verbs.map((v) => v.primary === true), [true, false]);
    homesFeature.setBuiltInLight(eng, 0.25);
    assert.equal(homesFeature.verbsFor(sw, eng)[0].label, APARTMENT_ROOM_TEXT.switchOffVerb, 'dimmed is on');
    homesFeature.runVerb(sw, 'apartment_light_toggle', eng);
    assert.equal(built.background.bulbLevel, 0);
    homesFeature.runVerb(sw, 'apartment_light_toggle', eng);
    assert.equal(built.background.bulbLevel, 1);
  });

  it('the picker is a placed lamp\'s five steps', () => {
    const rows = lightStepRows(0.5);
    assert.deepEqual(rows.map((r) => r.label), ['Full', 'Bright', 'Soft', 'Low', 'Off']);
    assert.deepEqual(rows.filter((r) => r.current).map((r) => r.label), ['Soft']);
    assert.deepEqual(lightPickerRows({ classTsid: 'furniture_tablelamp', light: 0.5 }, []).slice(0, 5), rows);
  });

  it('only the owner: no Brightness and no change for anyone else, nor with the lights hidden', () => {
    const visiting = ownerScene(TOWER, { bulb: 0.5 }, { inHome: true, owned: true, visiting: true, room: 'interior' });
    assert.deepEqual(homesFeature.verbsFor(visiting.sw, visiting.eng).map((v) => v.id), ['apartment_light_toggle']);
    assert.equal(homesFeature.setBuiltInLight(visiting.eng, 1).ok, false);
    assert.equal(homesFeature.save().apartment.bulb, 0.5);
    // A visit's own scene has no switch to press at all.
    const eng = homeEngine();
    const visit = visitorHomeScene(eng, { owner: { id: 7, name: 'Host' }, apartment: { street: BOG.street, lot: 101 }, homes: { apartment: { ...apartmentDecorSeed(), bulb: 0.5, placed: [] } } }, 'apartment');
    visit.populate(eng);
    assert.equal(eng.registered.some((t) => t.classId === 'apartment_switch'), false);
    const hidden = ownerScene(BOG, { bogLayout: 'den', bogHideLights: true });
    assert.equal(homesFeature.setBuiltInLight(hidden.eng, 0.5).ok, false);
  });

  it('a placed Light Switch reads dimmed lanterns as on', () => {
    const placed = [{ id: 900, classTsid: LIGHT_SWITCH_CLASS, slot: 'wall', x: 900, y: 450, facingRight: true, z: 1, on: null }];
    const { eng, built } = ownerScene(BOG, { bogLayout: 'loft', bulb: 0.25, placed });
    const target = eng.registered.find((t) => t.classId === 'home_light_switch');
    assert.equal(homesFeature.verbsFor(target, eng)[0].label, LIGHT_SWITCH_TEXT.turnOff);
    homesFeature.runVerb(target, 'home_switch_flip', eng);
    assert.equal(built.background.bulbLevel, 0);
  });
});

describe('#1896 the site', () => {
  const skip = skipWithoutSite || phpSkip();
  const file = join(SITE_DIR, 'src/ApartmentFixtures.php');
  const php = (code, input) => JSON.parse(execFileSync(PHP, ['-r', `require ${JSON.stringify(file)}; use Groddle\\Minn\\ApartmentFixtures as F; $in = stream_get_contents(STDIN); ${code}`], { input, encoding: 'utf8' }));
  const save = (first, second) => JSON.stringify({ inv: { bulb: 5 }, n: 1.5, systems: { features: { homes: { apartment: { ...first, empty: {} }, apartmentRooms: { 1: { ...second, placed: [] } } } } } });
  const kept = (text) => php("echo json_encode(F::cleanSave(['playerState' => $in]));", text).playerState;

  it('its steps are the game\'s', { skip }, () => {
    assert.deepEqual(php('echo json_encode(F::LEVELS);', ''), LIGHT_STEPS.map((s) => bulbSetting(s.level)).filter((v) => typeof v === 'number'));
  });

  it('a dimmed level goes into the save and comes back to the game as it was, in every apartment', { skip }, () => {
    for (const s of LIGHT_STEPS) {
      const text = save({ bulb: bulbSetting(s.level) }, { bulb: bulbSetting(s.level) });
      const back = JSON.parse(kept(text)).systems.features.homes;
      assert.equal(kept(text), text, `${s.label}: the save untouched`);
      for (const room of [back.apartment, back.apartmentRooms[1]]) assert.equal(bulbLevel(normalizeHomeDecorState({ ...apartmentDecorSeed(), ...room }).bulb), s.level);
    }
  });

  it('anything else is left out, the rest of the save as it was', { skip }, () => {
    for (const odd of [0.3, 1, 0, 99, -0.5, '0.5', null, [], {}, { a: 1 }, 'x'.repeat(50)]) {
      const out = JSON.parse(kept(save({ bulb: odd }, { bulb: 0.5 })));
      assert.deepEqual(out, JSON.parse(save({}, { bulb: 0.5 })), JSON.stringify(odd));
    }
    // And for a visitor, with a room's built-ins.
    assert.deepEqual(php("echo json_encode(F::cleanRoom(json_decode($in)));", '{"bulb":7,"bogFixtures":{"den":{"exit":"ladder"}}}'), { bogFixtures: { den: { exit: 'ladder' } } });
    assert.deepEqual(php("echo json_encode(F::cleanRoom(json_decode($in)));", '{"bulb":0.25,"bogFixtures":{"den":{"exit":"ladder"}}}').bulb, 0.25);
  });
});
