/**
 * A home given up loses nothing (#873; own-a-model-home, 2026-12-27): an apartment, a treehouse and a model home, each full
 * of furniture (on a piece too), a cabinet, a display box, a trophy case, bags with things in them, stacks on the floor,
 * crops ripe and unripe, animals, a collector, sticks and Plops. Every item is counted before and after, by a count of this
 * file's own, through the game's real Moving Box; every other home stays byte for byte as it was; and the home's number
 * starts clean. Also what is left of a home no longer held (E7), the sale asked twice, and a garden numbered as the Tower.
 *
 * Run: node --test tests/home-giveback-lossless.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {} };
const root = join(import.meta.dirname, '..');
const fetchBefore = globalThis.fetch;
globalThis.fetch = async (url) => {
  try {
    const body = readFileSync(join(root, 'public', String(url).split('?')[0].replace(/^.*?assets\//, 'assets/')), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
  } catch {
    return { ok: false, status: 404, json: async () => null, text: async () => '' };
  }
};
after(() => {
  globalThis.fetch = fetchBefore;
  if (docBefore === undefined) delete globalThis.document; else globalThis.document = docBefore;
});

/** A module under the cache key the game's own files load it by, so this is the same instance. */
const keyed = (from, name) => {
  const m = new RegExp(`${name.replace(/[.]/g, '\\.')}\\?v=[0-9a-f]+`).exec(readFileSync(join(root, 'public/js', from), 'utf8'));
  assert.ok(m, `${from} imports ${name}`);
  return m[0];
};
const { homesFeature, treehouseGiveBack } = await import(`../public/js/features/${keyed('features/index.js', 'homes-feature.js')}`);
const box = await import(`../public/js/features/${keyed('features/index.js', 'moving-box-feature.js')}`);
const { HOME_KINDS } = await import(`../public/js/${keyed('features/homes-feature.js', 'home-kinds.js')}`);
const { loadModelHome } = await import(`../public/js/${keyed('features/homes-feature.js', 'model-home-scene.js')}`);
const { resolveAnimalBounds } = await import(`../public/js/${keyed('features/animal-husbandry-feature.js', 'yard-wander.js')}`);
const { countHomeVisit } = await import(`../public/js/${keyed('features/homes-feature.js', 'exploration.js')}`);

const TOWER_STREET = 'GDOBRNDMU2V2Q34';
const KINDS = ['apartment', 'treehouse', 'model'];
const FIRST = { apartment: 0, treehouse: 0, model: 1 };
const keyOf = (kind, n) => (n ? `${HOME_KINDS[kind].scene}_${n}` : HOME_KINDS[kind].scene);

/** The room of one home, as the save keeps it. */
function fullRoom(kind) {
  const Y = kind === 'model' ? 912 : 620;
  const at = (x) => (kind === 'model' ? 2300 + x : x);
  const piece = (id, classTsid, x, more = {}) => ({ id, classTsid, slot: 'floor', x: at(x), y: Y, upgradeId: '', ...more });
  const plot = (crop, ripe) => ({ state: ripe ? 'crop' : 'seeds', seed: `seed_${crop}`, plantedAt: 1 });
  const yard = { items: [{ id: 1, protoClass: 'proto_crop_garden_small', rx: kind === 'model' ? 1560 : 400, placedAt: 1, wear: 0 }], nextId: 2, gardens: { 1: { gardenType: 'default', plots: { 'r0-c0': plot('corn', true), 'r0-c1': plot('tomato', false) } } } };
  const room = {
    geo: 2,
    placed: [
      piece(1, 'furniture_chair', 100),
      piece(2, 'furniture_table', 300),
      piece(3, 'furniture_tabledeco', 300, { on: 2 }),
      piece(4, 'bag_cabinet_ok_3_3', 520, { contents: [{ classTsid: 'apple', count: 12 }, null, { classTsid: 'bag_generic', count: 1, name: 'Snacks', contents: [{ classTsid: 'cherry', count: 7 }, { classTsid: 'hoe', count: 1, points: [33] }] }] }),
      piece(5, 'bag_furniture_sdb', 640, { display: { classTsid: 'plank', count: 40 } }),
      piece(6, 'bag_trophycase_ok', 740, { trophies: ['trophy_gem'] }),
    ],
    bulb: 0.25,
    houseRadio: { owned: true, on: false, pick: 'where' },
    layouts: [{ name: 'A', pieces: [{ id: 1, classTsid: 'furniture_chair', x: 100, y: Y }] }],
    quietDecor: true,
  };
  if (kind === 'apartment') room.balcony = yard;
  else room.yard = yard;
  if (kind === 'model') room.layout = 'alakol-large';
  return room;
}

const HERD = {
  animals: [{ id: 'a1', classId: 'npc_piggy', x: 400 }, { id: 'a2', classId: 'npc_chicken', x: 420, state: { incubatingEgg: 'butterfly_egg' } }, { id: 'a3', classId: 'npc_butterfly', x: 440 }],
  sticks: [{ classTsid: 'magic_pig_stick', x: 1 }],
  machines: [{ classTsid: 'meat_collector', x: 5, inside: 9 }],
  plops: [{ seedClass: 'seed_corn', seedCount: 3, x: 1 }],
  starved: [{ x: 1, at: 1 }],
  seq: 3,
};
/** HERD as it goes home: each animal its egg, the egg the Chicken sat on, the collector's Meat and a starved Piggy's. */
const HERD_HOME = { piggy_egg: 1, chicken_egg: 1, butterfly_egg: 2, magic_pig_stick: 1, meat_collector: 1, meat: 19, plop: 2 };

const add = (into, cls, n = 1) => { if (cls && n) into[cls] = (into[cls] || 0) + n; };
function countStacks(rows, into) {
  for (const s of rows || []) if (s) { add(into, s.classTsid, Number(s.count) || 0); countStacks(s.contents, into); }
}
/** Every item in the rooms given, the Furniture tab, the floors given and the Moving Boxes. */
function census(rooms, storage, floors) {
  const out = {};
  for (const [cls, n] of Object.entries(storage || {})) add(out, cls, n);
  for (const d of rooms) {
    for (const p of d?.placed || []) {
      add(out, p.classTsid);
      countStacks(p.contents, out);
      countStacks(p.display ? [p.display] : [], out);
      for (const t of p.trophies || []) add(out, t);
    }
  }
  for (const rows of floors) countStacks(rows, out);
  for (const b of box._movingBoxState().boxes) {
    countStacks(b.items, out);
    for (const [cls, n] of Object.entries(b.furniture || {})) add(out, cls, n);
  }
  return out;
}

function page({ mode = 'solo', held = undefined } = {}) {
  const world = {};
  const floor = {};
  const toasts = [];
  let dialog = null;
  const base = {
    PIXI: testPixi, mode, started: true, entityLayer: new Display(), fxLayer: new Display(), streetTsid: TOWER_STREET, data: {}, toasts, world, floor,
    pc: { level: 60, currants: 100000, imagination: 1e6 }, inv: {}, player: { x: 0, y: 620 }, learnedSkills: [], interactables: [], platforms: [],
    param: () => null, save() {}, setData(k, v) { this.data[k] = v; }, toast: (t) => toasts.push(t), playSound() {}, pushActivity() {}, floatText() {}, updateHud() {}, refreshHomeScene() {}, droppedItemsChanged() {},
    homeContext: () => ({ owned: true, style: 'meadow', inHome: true, room: 'interior' }), homeOwned: () => true, register: (t) => t, unregister() {},
    scriptedDialogue: (d) => { dialog = d; }, yes: () => dialog.onComplete(),
    streetWorld: () => null,
    streetSlot: (id, tsid) => ((world[tsid] ||= {})[id] ||= {}),
    visitedStreets: () => Object.keys(world),
    forgetHomeRoom: (key) => delete world[key],
    droppedItems: { version: 1, nextId: 99, streets: floor },
    buildStreetScene: () => Object.assign(new Display(), { platformsScreen: [] }),
    spawnGarden: () => ({ sprite: new Display(), state: {} }),
    collect: () => [],
    query: (hook, ...args) => {
      if (hook === 'movingBoxPack') return box.movingBoxFeature.movingBoxPack(args[0], proxy);
      if (hook === 'homeRoomsHeld') return held === undefined ? null : held;
      return null;
    },
  };
  const proxy = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain), set: (t, k, v) => { t[k] = v; return true; } });
  return proxy;
}

/** Two homes of every kind, all full. */
function save() {
  const out = { decor: { storage: { furniture_chair: 2 }, houseRadio: { owned: true, count: 1 } }, modelRooms: { 1: fullRoom('model'), 2: fullRoom('model') } };
  for (const kind of ['apartment', 'treehouse']) Object.assign(out, { [kind]: fullRoom(kind), [`${kind}Rooms`]: { 1: fullRoom(kind) } });
  return out;
}
const homesOf = () => KINDS.flatMap((kind) => [FIRST[kind], FIRST[kind] + 1].map((n) => ({ kind, n, key: keyOf(kind, n) })));
function furnish(engine) {
  homesFeature.restore(save(), engine);
  for (const { key } of homesOf()) {
    engine.world[key] = { 'animal-husbandry': structuredClone(HERD), patches: { plots: { 'patch:0': { stage: 'tree' } } }, 'street-visits': { visits: 12, lastAt: 5, own: true } };
    engine.floor[key] = [{ id: 1, classTsid: 'bean_plain', count: 30, x: 200, y: 620 }, { id: 2, classTsid: 'bag_generic', count: 1, name: 'Floor bag', contents: [{ classTsid: 'gem_ruby', count: 3 }], x: 260, y: 620 }];
  }
}
const parts = (kind, n) => homesFeature._state().roomParts(kind, n);
const sell = (engine, kind, n, opts = {}) => ({
  apartment: () => homesFeature.homeApartmentGiveBack(engine, { room: n, street: TOWER_STREET, where: 'a home', ...opts }),
  treehouse: () => treehouseGiveBack(engine, { room: n, ...opts }),
  model: () => homesFeature.homeModelGiveBack(engine, { room: n, where: 'a home', ...opts }),
})[kind]();
/** One home as anything of it is kept: its room, its gardens, its world slots, its floor. */
const picture = (engine, { kind, n, key }) => {
  const { storage, styles, ...d } = parts(kind, n)?.decor || {};
  return JSON.stringify([d, parts(kind, n)?.cult, parts(kind, n)?.bog, engine.world[key], engine.floor[key]]);
};
const everything = (engine) => census(homesOf().map(({ kind, n }) => parts(kind, n)?.decor), homesFeature._state().houseDecor.storage, Object.values(engine.floor));

let engine;
beforeEach(async () => {
  box._resetMovingBox();
  engine = page();
  furnish(engine);
});

describe('a full home sold: every item counted before and after', () => {
  for (const kind of KINDS) {
    for (const n of [FIRST[kind], FIRST[kind] + 1]) {
      it(`${kind} ${n}: nothing lost, nothing made, and no other home touched`, () => {
        const key = keyOf(kind, n);
        const others = homesOf().filter((h) => h.key !== key);
        const was = others.map((h) => picture(engine, h));
        const before = everything(engine);
        const crops = parts(kind, n).cult.gardens[1].plots;
        assert.equal(Object.keys(crops).length, 2, 'the garden is in the test');
        const dry = sell(engine, kind, n, { dryRun: true });
        assert.equal(dry.ok, true, JSON.stringify(dry));
        assert.deepEqual(everything(engine), before, 'asking first moves nothing');
        const res = sell(engine, kind, n);
        assert.equal(res.ok, true);
        assert.deepEqual([res.pieces, res.items], [dry.pieces, dry.items]);
        assert.equal(res.pieces, 6);
        const after = everything(engine);
        // The herd and the garden are no items while they stand there: they come home as these.
        const grew = Object.fromEntries(Object.keys({ ...after, ...before }).map((c) => [c, (after[c] || 0) - (before[c] || 0)]).filter(([, d]) => d));
        const { seed_tomato: seed, corn, ...herd } = grew;
        assert.deepEqual(herd, HERD_HOME, 'animals as eggs, what stood there, and not one item more or less');
        assert.ok(corn > 0 || grew.seed_corn > 0, 'the ripe plot is picked');
        assert.ok(seed === 1, 'the unripe one is its seed again');
        others.forEach((h, i) => assert.equal(picture(engine, h), was[i], `${h.key} is as it was`));
      });

      it(`${kind} ${n}: its number starts clean, and selling it again finds nothing`, () => {
        const key = keyOf(kind, n);
        sell(engine, kind, n);
        const left = parts(kind, n);
        assert.deepEqual(left?.decor?.placed || [], []);
        assert.equal(left?.cult ?? null, null);
        assert.deepEqual([left?.decor?.bulb ?? true, left?.decor?.houseRadio?.pick, left?.decor?.layouts, left?.decor?.quietDecor], [true, undefined, undefined, undefined]);
        assert.deepEqual(engine.floor[key] || [], []);
        assert.deepEqual(engine.world[key]?.['animal-husbandry'] || {}, {});
        assert.deepEqual(engine.world[key]?.patches || {}, {});
        assert.equal(engine.world[key]?.['street-visits']?.visits || 0, 0, 'nor its visits');
        const once = everything(engine);
        const again = sell(engine, kind, n);
        assert.deepEqual([again.ok, again.pieces, again.items], [true, 0, 0]);
        assert.deepEqual(everything(engine), once, 'packed exactly once');
      });
    }

    it(`${kind}: refused, and nothing moved, when one thing would be lost`, () => {
      const h = { kind, n: FIRST[kind] + 1, key: keyOf(kind, FIRST[kind] + 1) };
      const was = picture(engine, h);
      const before = everything(engine);
      const lossy = (rows) => rows.filter(Boolean).map(({ contents, ...s }) => s);
      const res = sell(engine, kind, h.n, { copy: lossy });
      assert.equal(res.ok, false);
      assert.ok(res.msg && res.short.some((s) => s.classTsid === 'cherry' && s.missing === 7));
      engine.world[h.key]['animal-husbandry'].animals.push({ id: 'a9', classId: 'npc_yeti', x: 1 });
      assert.deepEqual(sell(engine, kind, h.n).short, [{ classTsid: 'npc_yeti', missing: 1 }], 'an animal that can go in as nothing');
      engine.world[h.key]['animal-husbandry'].animals.pop();
      assert.equal(picture(engine, h), was);
      assert.deepEqual(everything(engine), before);
    });
  }

  it('the bag comes back with its name and what it held, and the tool with its wear', () => {
    sell(engine, 'model', 1);
    const items = box._movingBoxState().boxes.flatMap((b) => b.items);
    assert.deepEqual(items.find((s) => s.name === 'Snacks'), { classTsid: 'bag_generic', count: 1, name: 'Snacks', contents: [{ classTsid: 'cherry', count: 7 }, { classTsid: 'hoe', count: 1, points: [33] }] });
    assert.deepEqual(items.filter((s) => s.tags).map((s) => s.tags), [[{ seed: 'seed_corn', n: 3 }]], 'the Plop keeps its seeds');
  });
});

describe('what is left of a home no longer held (E7): the page closed between the sale and the packing', () => {
  let clock = 1e9;
  const tick = (e) => homesFeature.onTick(16, clock += 6000, e);
  const heldBut = (gone) => homesOf().filter((h) => h.key !== gone).map((h) => ({ kind: h.kind, room: h.n, street: 'X', lot: 1 }));
  for (const kind of KINDS) {
    it(`${kind}: packed once as soon as it is known, and only that one`, () => {
      const key = keyOf(kind, FIRST[kind] + 1);
      engine = page({ mode: 'multiplayer', held: heldBut(key) });
      furnish(engine);
      const others = homesOf().filter((h) => h.key !== key);
      const was = others.map((h) => picture(engine, h));
      tick(engine);
      assert.deepEqual(parts(kind, FIRST[kind] + 1)?.decor?.placed || [], []);
      const once = everything(engine);
      tick(engine);
      assert.deepEqual(everything(engine), once);
      others.forEach((h, i) => assert.equal(picture(engine, h), was[i], h.key));
      assert.equal(engine.toasts.length, 1, 'said once');
      assert.match(engine.toasts[0], new RegExp(`the ${HOME_KINDS[kind].noun} you no longer own`));
    });
  }
  it('never on a guess: null (the site has not said), and never solo', () => {
    for (const e of [page({ mode: 'multiplayer', held: null }), page({ mode: 'solo', held: [] })]) {
      furnish(e);
      const before = everything(e);
      tick(e);
      assert.deepEqual(everything(e), before);
      assert.equal(e.toasts.length, 0);
    }
  });
});

describe('a garden numbered as the Tower on the home street', () => {
  const PLACES = [
    ['apartment', { apartmentAt: { street: TOWER_STREET, lot: 180, label: '180', hall: 'x' } }],
    ['treehouse', { treehouseAt: { street: 'GTRDW1100BLOCK1', x: 100, label: 'x' } }],
    ['model', { modelAt: { street: 'GQRAM1100BLOCK1', lot: 1116, room: 1, layout: 'alakol-large' } }],
    ['house', {}],
  ];
  for (const [kind, at] of PLACES) {
    it(`${kind}: Remove takes the garden, and the Tower stands`, async () => {
      if (kind === 'model') await loadModelHome('alakol-large');
      const s = save();
      s.cult = { items: [{ id: 1, protoClass: 'proto_furniture_tower_chassis', rx: 900, placedAt: 1, wear: 0 }], nextId: 2 };
      s.backYard = { items: [{ id: 1, protoClass: 'proto_crop_garden_small', rx: 300, placedAt: 1, wear: 0 }], nextId: 2 };
      const e = page();
      homesFeature.restore({ ...s, ...at }, e);
      homesFeature.homeScene('interior', e).spawnTargets();
      assert.equal(homesFeature.confirmRemoveCultivation(1, e), true);
      e.yes();
      const st = homesFeature._state();
      assert.deepEqual(st.cult.items.map((r) => r.protoClass), ['proto_furniture_tower_chassis'], 'the Tower is untouched');
      const yard = kind === 'house' ? st.backCult : st.roomParts(kind, FIRST[kind]).cult;
      assert.deepEqual(yard.items.filter((r) => r.id === 1), [], 'the garden is gone');
    });
  }
});

describe('small rules of a home of one\'s own', () => {
  it('food in a Piggy Feeder can\'t come back (it keeps how much, never which): the question before the sale says so, for that home alone', async () => {
    const { HOME_SALE_FEEDER, homeSaleText } = await import(`../public/js/${keyed('features/quarter-feature.js', 'home-sale.js')}`);
    for (const kind of KINDS) {
      const e = page();
      furnish(e);
      const n = FIRST[kind] + 1;
      const { machines } = e.world[keyOf(kind, n)]['animal-husbandry'];
      machines.push({ classTsid: 'piggy_feeder', x: 1, inside: 0 });
      assert.deepEqual(homesFeature.homeSaleLeft(e, { kind, room: n }), [], 'an empty one says nothing');
      machines[1].inside = 12;
      assert.deepEqual(homesFeature.homeSaleLeft(e, { kind, room: n }), [HOME_SALE_FEEDER]);
      assert.deepEqual(homesFeature.homeSaleLeft(e, { kind, room: FIRST[kind] }), [], 'not for the other');
      const text = homeSaleText({ kind, label: 'x', back: 5, paid: 10, left: [HOME_SALE_FEEDER] });
      assert.equal(text.split(HOME_SALE_FEEDER).length, 2);
      if (kind === 'model') assert.ok(text.indexOf(HOME_SALE_FEEDER) < text.indexOf('What you keep:'), 'with what is lost');
      assert.equal(sell(e, kind, n).ok, true, 'and the feeder itself comes home');
      assert.equal(box._movingBoxState().boxes.flatMap((b) => b.items).filter((q) => q.classTsid === 'piggy_feeder').length, 1);
      box._resetMovingBox();
    }
  });

  it('each home counts its own visits; the first of a kind already lived in keeps the old shared count, once', () => {
    const first = {};
    assert.equal(countHomeVisit(first, { now: 1, shared: 40 }).visitCount, 40);
    assert.equal(countHomeVisit(first, { now: 2, shared: 90 }).visitCount, 41, 'then by itself');
    const second = {};
    assert.equal(countHomeVisit(second, { now: 1 }).firstVisit, true);
    for (const kind of KINDS) {
      const e = page();
      const at = { apartment: { apartmentAt: { street: TOWER_STREET, lot: 180, room: 1, label: '1', hall: 'x' } }, treehouse: { treehouseAt: { street: 'GTRDW1100BLOCK1', x: 1, label: 'x', room: 1 } }, model: { modelAt: { street: 'GQRAM1100BLOCK1', lot: 1116, room: 1 } } }[kind];
      homesFeature.restore({ ...save(), ...at }, e);
      assert.deepEqual(homesFeature.homeVisitPlace(), { key: keyOf(kind, 1), usedFirst: false });
    }
    homesFeature.restore({ ...save(), apartmentAt: { street: TOWER_STREET, lot: 180, label: '1', hall: 'x' } }, page());
    assert.deepEqual(homesFeature.homeVisitPlace(), { key: 'RH_HOME_APT_0', usedFirst: true });
    homesFeature.restore(save(), page());
    assert.equal(homesFeature.homeVisitPlace(), null, 'the house keeps its own as ever');
  });

  it('an animal set free anywhere in a model home is in its pen', async () => {
    await loadModelHome('alakol-large');
    const { homeAnimalBoundsFor } = await import(`../public/js/features/${keyed('features/index.js', 'homes-feature.js')}`);
    const bounds = homeAnimalBoundsFor('RH_HOME_MODEL_1', { modelLayout: 'alakol-large' });
    assert.deepEqual(bounds, { left: 30, wall: 665, yardFloorY: 1288, pen: true });
    assert.deepEqual(homeAnimalBoundsFor('MPH_7_MODEL2', { modelLayout: 'alakol-large' }), bounds);
    assert.deepEqual(resolveAnimalBounds({ homeX: 3000, homeY: 912 }, { bounds }), { worldLeft: 30, wall: 665, yardSide: true, spawnRefY: 1288 });
  });
});
