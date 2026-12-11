/**
 * #1076 (live report): Wine of the Dead could not be poured on the apartment's balcony garden.
 * homes-feature.js pourTargets allowed the home street or the house only, while Cultivate works on
 * the balcony too (inYard), so a worn-out balcony bed mid-restore could not be poured on either.
 * Now pourTargets follows inYard / activeCult. Fake scene (tests/fake-scene.js), no browser.
 * Run: node --test tests/wine-pour-balcony-1076.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const { BALCONY_BED } = await import('../public/js/home-cultivation.js?v=cbb07cc1');
const { APARTMENT_TSID } = await import('../public/js/apartment.js?v=a1c76e8c');
const { homesFeature } = await import('../public/js/features/homes-feature.js?v=233d8139');
const { createGarden } = await import('../public/js/garden.js?v=1e5887ed');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const AT = { street: GT2, lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' };
const rich = () => ({ level: 60, imagination: 1_000_000 });
const [SPOT_A] = BALCONY_BED.spots;

/** The home scene's engine (homes-feature's own drawing on the fake Pixi), its gardens made for real. */
function homeEngine({ pc = rich(), query = () => null } = {}) {
  const registered = [];
  const gardens = [];
  const slots = new Map();
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    data: {},
    setData(k, v) { this.data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity() {},
    floatText() {},
    updateHud() {},
    refreshHomeScene() {},
    inv: {},
    pc,
    learnedSkills: [],
    player: { x: 0, y: 650 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister() {},
    query,
    streetWorld: () => null,
    streetSlot: (id, tsid) => {
      const k = `${id}:${tsid}`;
      if (!slots.has(k)) slots.set(k, {});
      return slots.get(k);
    },
    spawnGarden(opts) {
      const garden = opts.garden || createGarden({ cols: opts.cols, rows: opts.rows, gardenType: opts.gardenType });
      const target = { classId: 'garden_new', opts, sprite: new Display(), state: { garden } };
      target.sprite.x = opts.x;
      gardens.push(target);
      return target;
    },
    registered,
    gardens,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

/** Into the apartment as its owner: the scene built, its targets and what grows on the balcony. */
function enterApartment(engine) {
  const scene = homesFeature.homeScene('interior', engine);
  assert.equal(scene.tsid, APARTMENT_TSID);
  scene.spawnTargets();
  scene.enter();
  return scene;
}
beforeEach(() => {
  homesFeature.restore({ apartmentAt: AT }, homeEngine());
});

describe('#1076 Wine of the Dead on the apartment balcony', () => {
  it('pour is offered at the balcony garden, as on the home street and back yard', () => {
    const eng = homeEngine();
    eng.inv = { wine_of_the_dead: 1 };
    eng.player = { x: SPOT_A.x, y: SPOT_A.y };
    const scene = enterApartment(eng);
    assert.equal(scene.tsid, APARTMENT_TSID);
    const verbs = homesFeature.packVerbs('wine_of_the_dead', eng);
    const pour = verbs.find((v) => v.id === 'pour');
    assert.ok(pour, 'pour verb listed');
    assert.equal(pour.enabled, true, `pour disabled: "${pour.reason}"`);
  });
});

describe('#1076 the pour on the balcony', () => {
  it('runs: the confirm opens, as on the home street', async () => {
    const eng = homeEngine();
    eng.inv = { wine_of_the_dead: 1 };
    eng.player = { x: SPOT_A.x, y: SPOT_A.y };
    enterApartment(eng);
    const ok = homesFeature.runPackVerb('wine_of_the_dead', 'pour', eng);
    assert.ok(ok, 'pour ran (confirm opened)');
  });
});
