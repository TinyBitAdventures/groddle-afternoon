/**
 * #1359 (Option A): Apartment balcony free 2-slot Cultivate swap + default new gardens to front spots[1].
 *
 * Verifies:
 *  (a) brand-new apartment balconies place the starter 2x2 crop garden in front spots[1] ({ x: 236, y: 676 }),
 *      so adding a Patch / tree lands in rear spots[0] ({ x: 300, y: 650 }) behind the garden;
 *  (b) dragging / swapping a balcony Patch / tree onto a balcony garden (and vice versa) swaps their rx
 *      cleanly WITHOUT Nudgery I or Nudgery II, while skipping grid/guides on balconies and keeping
 *      non-balcony yards gated on Nudgery I + II;
 *  (c) already-saved balconies keep their saved spots intact (not forcibly moved) and can swap freely.
 *
 * Run: node --test tests/balcony-swap-1359.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({
  ImageSource: FakeSource,
  Texture: FakeTexture,
  Sprite: FakeTexSprite,
  Point: class { constructor(x = 0, y = 0) { this.x = x; this.y = y; } },
  Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } },
}, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };

const docBefore = globalThis.document;
const winBefore = globalThis.window;

function makeEventHost() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type, evt) {
      for (const fn of [...(listeners.get(type) || [])]) fn(evt);
    },
  };
}

let fakeCanvas = null;
let fakeRoot = null;
let fakeWindow = null;

function installDom() {
  fakeWindow = makeEventHost();
  const makeEl = (t) => {
    const el = new FakeEl(t);
    el.tagName = String(t).toUpperCase();
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 });
    el.style.getPropertyValue = () => '';
    el.style.setProperty = () => {};
    el.style.removeProperty = () => {};
    return el;
  };
  fakeCanvas = Object.assign(makeEl('canvas'), makeEventHost(), {
    dataset: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 800, right: 960, bottom: 800 }),
  });
  fakeRoot = Object.assign(makeEl('div'), makeEventHost(), {
    id: 'game-root',
    querySelector: (sel) => (sel === 'canvas' ? fakeCanvas : null),
    querySelectorAll: () => [],
  });
  globalThis.window = Object.assign(fakeWindow, {
    innerWidth: 960,
    innerHeight: 600,
    ResizeObserver: class { observe() {} disconnect() {} },
  });
  globalThis.document = {
    baseURI: 'https://groddle.localhost/',
    documentElement: Object.assign(makeEl('html'), { dataset: {} }),
    createElement: (t) => makeEl(t),
    createTextNode: (t) => ({ text: t }),
    head: makeEl('head'),
    body: makeEl('body'),
    getElementById: (id) => (id === 'game-root' ? fakeRoot : null),
    querySelector: (sel) => (String(sel).includes('canvas') ? fakeCanvas : sel === '#game-root' ? fakeRoot : null),
    querySelectorAll: () => [],
  };
}

installDom();

const {
  BALCONY_BED,
  balconySpotDepth,
  createBalconyState,
  createCultivationState,
  cultivate,
  normalizeCultivationState,
} = await import('../public/js/home-cultivation.js?v=371c4eaa');
const {
  ARRANGE_TEXT,
  cultivationUnder,
  swapCultivations,
} = await import('../public/js/home-arrange.js?v=11372934');
const { APARTMENT_TSID } = await import('../public/js/apartment.js?v=9acdc1e8');
const { homesFeature } = await import('../public/js/features/homes-feature.js?v=1ec55292');
const { createGarden } = await import('../public/js/garden.js?v=97f04419');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
  if (winBefore === undefined) delete globalThis.window;
  else globalThis.window = winBefore;
});

const AT = { street: 'GDOBRNDMU2V2Q34', lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' };
const [REAR, FRONT] = BALCONY_BED.spots;

function homeEngine({ learnedSkills = [], pc = { level: 60, imagination: 1_000_000 } } = {}) {
  const entityLayer = new Display();
  entityLayer.toLocal = (pt) => ({ x: pt.x, y: pt.y });
  entityLayer.toGlobal = (pt) => ({ x: pt.x, y: pt.y });
  const gardens = [];
  const slots = new Map();
  const activities = [];
  let refreshCount = 0;
  const base = {
    PIXI: testPixi,
    entityLayer,
    fxLayer: new Display(),
    camera: { x: 0, y: 0, w: 960, h: 600 },
    param: () => null,
    save() {},
    data: {},
    setData(k, v) { this.data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity(msg) { activities.push(msg); },
    floatText() {},
    updateHud() {},
    refreshHomeScene() { refreshCount += 1; },
    get refreshCount() { return refreshCount; },
    inv: {},
    pc,
    learnedSkills,
    player: { x: 400, y: 650 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register(t) { return t; },
    unregister() {},
    query: () => null,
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
    gardens,
    activities,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

function enterApartment(engine) {
  const sc = homesFeature.homeScene('interior', engine);
  assert.equal(sc.tsid, APARTMENT_TSID);
  sc.spawnTargets();
  sc.enter();
  return sc;
}

function pointerEvt(x, y, overrides = {}) {
  return {
    target: fakeCanvas,
    button: 0,
    pointerId: 1,
    pointerType: 'mouse',
    clientX: x,
    clientY: y,
    altKey: false,
    shiftKey: false,
    ctrlKey: false,
    preventDefault() {},
    stopPropagation() {},
    stopImmediatePropagation() {},
    ...overrides,
  };
}

beforeEach(() => {
  const eng = homeEngine();
  if (homesFeature.homeEditMode()) homesFeature.cultivateKey(eng);
  homesFeature.restore({ apartmentAt: AT }, eng);
});

describe('#1359 (a) brand-new apartment balcony defaults starter garden to front spots[1]', () => {
  it('places starter crop garden in front spots[1] ({ x: 236, y: 676 }) so a newly added Patch lands behind in spots[0] ({ x: 300, y: 650 })', () => {
    const st = createBalconyState();
    assert.equal(REAR.x, 300);
    assert.equal(REAR.y, 650);
    assert.equal(FRONT.x, 236);
    assert.equal(FRONT.y, 676);
    assert.deepEqual(st.items.map((r) => [r.protoClass, r.rx]), [['proto_crop_garden_small', FRONT.x]]);
    assert.deepEqual(balconySpotDepth(st.items[0].rx), { rank: 1, of: 2 }, 'starter garden starts in front');

    const pc = { level: 60, imagination: 100_000 };
    const added = cultivate(st, pc, 'proto_patch', REAR.x, { now: 10, rng: () => 0 });
    assert.equal(added.ok, true);
    assert.equal(added.item.rx, REAR.x, 'Patch lands in rear spots[0] behind the garden');
    assert.deepEqual(balconySpotDepth(added.item.rx), { rank: 0, of: 2 }, 'Patch/tree stands behind garden');
  });
});

describe('#1359 (b) balcony 2-slot Cultivate swap works freely WITHOUT Nudgery II (or Nudgery I)', () => {
  it('pure swapCultivations & cultivationUnder swap garden and Patch on a balcony with no Nudgery skills', () => {
    const st = createBalconyState();
    const pc = { level: 60, imagination: 100_000 };
    const patch = cultivate(st, pc, 'proto_patch', REAR.x, { now: 10, rng: () => 0 }).item;
    const garden = st.items[0];
    assert.equal(garden.rx, FRONT.x);
    assert.equal(patch.rx, REAR.x);

    // Spot-aware cultivationUnder distinguishes rear (300) vs front (236) cleanly despite wide garden footprint.
    assert.equal(cultivationUnder(st, FRONT.x, garden.id), null, 'hovering over own front spot does not falsely target rear Patch');
    assert.equal(cultivationUnder(st, REAR.x, garden.id)?.id, patch.id, 'dragging garden onto rear spot targets Patch');
    assert.equal(cultivationUnder(st, REAR.x, patch.id), null, 'hovering over own rear spot does not falsely target front garden');
    assert.equal(cultivationUnder(st, FRONT.x, patch.id)?.id, garden.id, 'dragging Patch onto front spot targets garden');

    // Free swap with learnedSkills = [] (neither Nudgery I nor II).
    const res1 = swapCultivations(st, patch.id, garden.id, []);
    assert.equal(res1.ok, true, res1.msg);
    assert.equal(patch.rx, FRONT.x);
    assert.equal(garden.rx, REAR.x);

    // Swap back with only Nudgery I (still no Nudgery II).
    const res2 = swapCultivations(st, garden.id, patch.id, ['nudgery_1']);
    assert.equal(res2.ok, true, res2.msg);
    assert.equal(garden.rx, FRONT.x);
    assert.equal(patch.rx, REAR.x);

    // Non-balcony home street still requires Nudgery I + II.
    const street = createCultivationState({
      items: [
        { id: 1, protoClass: 'proto_patch', rx: 600 },
        { id: 2, protoClass: 'proto_patch', rx: 1000 },
      ],
    });
    assert.equal(swapCultivations(street, 1, 2, []).reason, 'skill');
    assert.equal(swapCultivations(street, 1, 2, ['nudgery_1']).msg, ARRANGE_TEXT.needsNudgery);
  });

  it('dragging a balcony tree/Patch onto the balcony garden (and vice versa) shows swap preview and swaps cleanly WITHOUT Nudgery II', () => {
    const eng = homeEngine({ learnedSkills: [] });
    enterApartment(eng);
    homesFeature.cultivateKey(eng);
    assert.equal(homesFeature.homeEditMode(), 'cultivate');

    const added = homesFeature.cultivateAt('proto_patch', REAR.x, eng);
    assert.equal(added.ok, true);
    const st = homesFeature._state().aptCult;
    const garden = st.items.find((r) => r.protoClass === 'proto_crop_garden_small');
    const patch = st.items.find((r) => r.protoClass === 'proto_patch');
    assert.equal(garden.rx, FRONT.x);
    assert.equal(patch.rx, REAR.x);

    // Drag the rear Patch onto the front garden with no Nudgery skills at all.
    fakeRoot.dispatch('pointerdown', pointerEvt(REAR.x, REAR.y));
    fakeWindow.dispatch('pointermove', pointerEvt(REAR.x - 20, REAR.y));
    fakeWindow.dispatch('pointermove', pointerEvt(FRONT.x, FRONT.y));
    assert.equal(eng.data.homeSwapTarget, garden.id, 'swap preview targets the front garden');
    assert.equal(eng.data.homeGuide, '', 'balcony still skips grid/guides');
    fakeWindow.dispatch('pointerup', pointerEvt(FRONT.x, FRONT.y));

    assert.equal(patch.rx, FRONT.x, 'Patch moved to front spot');
    assert.equal(garden.rx, REAR.x, 'garden moved to rear spot');
    assert.equal(eng.data.homeArrangeLast, 'swap:ok');
    assert.ok(eng.activities.some((m) => /swapped places/i.test(m)));

    // Drag the garden (now rear) back onto the front Patch to swap them back!
    fakeRoot.dispatch('pointerdown', pointerEvt(REAR.x, REAR.y));
    fakeWindow.dispatch('pointermove', pointerEvt(REAR.x - 20, REAR.y));
    fakeWindow.dispatch('pointermove', pointerEvt(FRONT.x, FRONT.y));
    assert.equal(eng.data.homeSwapTarget, patch.id, 'swap preview targets the front Patch');
    fakeWindow.dispatch('pointerup', pointerEvt(FRONT.x, FRONT.y));

    assert.equal(garden.rx, FRONT.x, 'garden swapped back to front spot');
    assert.equal(patch.rx, REAR.x, 'Patch swapped back to rear spot');
  });
});

describe('#1359 (c) existing saved balconies stay intact and can swap freely', () => {
  it('does not forcibly move already-saved balconies whose garden is in rear spots[0], and allows free swapping', () => {
    const legacySave = {
      apartmentAt: AT,
      apartment: {
        placed: [],
        balcony: {
          yard: 'balcony',
          items: [
            { id: 1, protoClass: 'proto_crop_garden_small', rx: REAR.x, placedAt: 100, wear: 0 },
            { id: 2, protoClass: 'proto_patch', rx: FRONT.x, placedAt: 200, wear: 0 },
          ],
          gardens: { 1: { plots: { '1-1': { state: 'seeds', seed: 'seed_spinach' } } } },
        },
      },
    };
    const normalized = normalizeCultivationState(legacySave.apartment.balcony);
    assert.deepEqual(
      normalized.items.map((r) => [r.protoClass, r.rx]),
      [['proto_crop_garden_small', REAR.x], ['proto_patch', FRONT.x]],
      'legacy saved balcony keeps its saved spots unchanged',
    );

    const eng = homeEngine({ learnedSkills: [] });
    homesFeature.restore(legacySave, eng);
    enterApartment(eng);
    const st = homesFeature._state().aptCult;
    assert.deepEqual(
      st.items.map((r) => [r.protoClass, r.rx]),
      [['proto_crop_garden_small', REAR.x], ['proto_patch', FRONT.x]],
    );

    homesFeature.cultivateKey(eng);
    assert.equal(homesFeature.homeEditMode(), 'cultivate');
    const swapped = homesFeature.homeArrange('swap', 'cultivation', 1, 2, eng);
    assert.equal(swapped.ok, true, swapped.msg || swapped.reason || 'swap failed');
    assert.deepEqual(
      st.items.map((r) => [r.protoClass, r.rx]),
      [['proto_crop_garden_small', FRONT.x], ['proto_patch', REAR.x]],
      'existing saved balcony swaps cleanly without Nudgery II',
    );
    assert.equal(st.gardens['1'].plots['1-1'].seed, 'seed_spinach', 'garden plot data preserved across swap');
  });
});
