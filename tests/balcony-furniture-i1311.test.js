/**
 * I1311 (Austin 2026-12-30: "Balconies take furniture from then on"): a tower apartment's balcony takes the pieces that
 * may stand outdoors (js/yard-furniture-data.js), on the stone between its garden bed and the step into the room. It is the yard
 * furniture of #1189 (js/home-campfire.js) with a floor of its own: a piece never stands in a garden, and a balcony with
 * no room left refuses.
 *
 * Run: node --test tests/balcony-furniture-i1311.test.js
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

const { BALCONY_BED, cultivate } = await import('../public/js/home-cultivation.js?v=51290121');
const { APARTMENT, APARTMENT_TSID } = await import('../public/js/apartment.js?v=e4fdee87');
const { apartmentGiveBack, homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=f11ed419');
const { BALCONY_MAX_PIECES, YARD_PIECE_TEXT, isYardPiece, yardRefusal, yardRefusalText, yardSpan, yardX } = await import('../public/js/home-campfire.js?v=70227af3');
const { furnitureSize, moveFurniture, normalizeHomeDecorState, placeFurniture, snapPlacement } = await import('../public/js/home-decor.js?v=5f46d8b6');
const { furnitureReadout } = await import('../public/js/home-arrange.js?v=cbba5fc8');
const { createGarden } = await import('../public/js/garden.js?v=61c570c5');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const AT = { street: 'GDOBRNDMU2V2Q34', lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' };
const rich = () => ({ level: 60, imagination: 1_000_000 });
const LOG = '629'; // Mossy Uralia Log Bench: stands outdoors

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

const seed = (placed, extra = {}) => homesFeature.restore({ apartmentAt: AT, apartment: { placed, ...extra } }, homeEngine());
const bench = (id, x, more = {}) => ({ id, classTsid: 'furniture_bench', upgradeId: LOG, slot: 'floor', x, y: 620, ...more });
const carry = (id, out) => globalThis.groddleCampfire.carry(id, out);
/** The balcony as the scene gives it: room x, its floor, its one garden. */
const balcony = (spans = [{ x1: 240, x2: 360 }]) => ({ ...yardSpan({ left: APARTMENT.walkLeft, right: APARTMENT.balcony.stepFrom, y: APARTMENT.balcony.y, spans }, APARTMENT.x0, 12), max: BALCONY_MAX_PIECES, strict: true });

describe('the rule (pure)', () => {
  const room = () => normalizeHomeDecorState({ layout: 'house', wallSegments: 7, starterKit: true, storage: { furniture_bench: 4, furniture_chair: 1, furniture_fireplace: 1 } });
  it('a piece let go over the balcony stands on its floor, clear of the garden and short of the step', () => {
    const yard = balcony();
    const half = Math.ceil(furnitureSize('furniture_bench', LOG).w / 2);
    const at = snapPlacement(room(), 'furniture_bench', { x: 300 - APARTMENT.x0, y: 600, yard }, null, LOG);
    assert.equal(at.yard, true);
    assert.ok(at.x - half >= 360 - APARTMENT.x0, `beside the garden, not in it (${at.x})`);
    assert.ok(at.x + half <= APARTMENT.balcony.stepFrom - APARTMENT.x0);
    assert.equal(snapPlacement(room(), 'furniture_bench', { x: 200, y: 600, yard }, null, LOG).yard, undefined, 'in the room it is a piece of the room');
  });
  it('a piece that stays indoors is refused there, with why', () => {
    const at = snapPlacement(room(), 'furniture_chair', { x: -150, y: 600, yard: balcony() });
    assert.equal(at.yardRefused, 'indoor');
    assert.equal(at.msg, YARD_PIECE_TEXT.staysIndoors);
  });
  it('with no room left it refuses: nothing is set in a garden, nor on another piece', () => {
    const st = room();
    const yard = balcony();
    let put = 0;
    for (let i = 0; i < 4; i += 1) {
      const r = placeFurniture(st, {}, 'furniture_bench', { x: -120, y: 600, yard }, { from: 'storage' });
      if (r.ok) put += 1;
      else assert.equal(r.msg, YARD_PIECE_TEXT.balconyFull);
    }
    assert.ok(put >= 1 && put <= BALCONY_MAX_PIECES, String(put));
    assert.equal(st.storage.furniture_bench, 4 - put, 'a refused one is still in storage');
    const spans = st.placed.filter(isYardPiece).map((r) => [r.x - furnitureSize(r.classTsid, r.upgradeId).w / 2, r.x + furnitureSize(r.classTsid, r.upgradeId).w / 2]).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < spans.length; i += 1) assert.ok(spans[i][0] >= spans[i - 1][1] - 1, JSON.stringify(spans));
    assert.equal(yardX(balcony([{ x1: 200, x2: 600 }]), -100, 40), null);
    assert.equal(yardRefusalText(yardRefusal([{ id: 1, yard: true }, { id: 2, yard: true }, { id: 3, yard: true }], 'furniture_bench', LOG, null, yard), yard), YARD_PIECE_TEXT.balconyFull);
  });
  it('a yard keeps its own rules: six pieces, and where asked when nothing is clear', () => {
    const yard = yardSpan({ left: 200, right: 572, y: 650, spans: [{ x1: 200, x2: 600 }] }, 600, 12);
    assert.notEqual(yardX(yard, -100, 40), null);
    assert.equal(yardRefusal([1, 2, 3].map((id) => ({ id, yard: true })), 'furniture_bench', LOG, null, yard), '');
  });
});

describe('in your apartment (homes-feature)', () => {
  it('its menu carries a bench out and back, saved with the apartment', () => {
    seed([bench(1, 500)]);
    const eng = homeEngine();
    enterApartment(eng);
    const out = carry(1, true);
    assert.equal(out.ok, true, out.msg);
    assert.equal(out.yard, true);
    const saved = JSON.parse(JSON.stringify(homesFeature.save()));
    const row = saved.apartment.placed.find((r) => r.id === 1);
    assert.equal(row.yard, true);
    assert.ok(row.x < 0, 'left of the room');
    homesFeature.restore(saved, homeEngine());
    const again = homeEngine();
    enterApartment(again);
    const kept = homesFeature.save().apartment.placed.find((r) => r.id === 1);
    assert.deepEqual([kept.yard, kept.x], [true, row.x], 'there after a reload');
    const back = carry(1, false);
    assert.equal(back.ok, true, back.msg);
    const inside = homesFeature.save().apartment.placed.find((r) => r.id === 1);
    assert.equal(inside.yard, undefined);
    assert.ok(inside.x > 0);
  });
  it('a chair has no such row, and a balcony with a bench on it says it is full', () => {
    seed([bench(1, 500), bench(2, 700), bench(3, 900), { id: 4, classTsid: 'furniture_chair', slot: 'floor', x: 300, y: 620 }]);
    const eng = homeEngine();
    enterApartment(eng);
    assert.equal(carry(4, true).reason, 'indoor');
    const said = [1, 2, 3].map((id) => carry(id, true));
    assert.ok(said[0].ok, said[0].msg);
    const no = said.find((r) => !r.ok);
    assert.equal(no?.msg, YARD_PIECE_TEXT.balconyFull);
    for (const r of homesFeature.save().apartment.placed.filter((q) => !q.yard)) assert.ok(r.x > 0, 'a refused piece stays in the room');
  });
  it('giving the apartment up brings it home with the rest', () => {
    seed([bench(1, -100, { yard: true }), { id: 2, classTsid: 'furniture_chair', slot: 'floor', x: 300, y: 620 }]);
    const eng = homeEngine();
    enterApartment(eng);
    apartmentGiveBack(eng, { where: AT.label });
    const kept = homesFeature.save();
    assert.equal(kept.apartment?.placed?.length || 0, 0);
    const stored = JSON.stringify(homesFeature._state().houseDecor?.storage || homesFeature._state().decor.storage);
    assert.match(stored, /furniture_bench/);
    assert.match(stored, /furniture_chair/);
  });
  it('Decorate says where it is', () => {
    const st = normalizeHomeDecorState({ layout: 'house', wallSegments: 7, storage: {} });
    assert.equal(furnitureReadout(st, bench(1, -100, { yard: true }), null, '', { bogStyle: false, balcony: true }).text, 'Out on the balcony');
    assert.match(furnitureReadout(st, bench(1, -100, { yard: true })).text, /out in the yard$/);
  });
  it('a visitor sees it out there', () => {
    const view = {
      owner: { id: 7, name: 'Ada' }, home: { owned: true, style: 'meadow' },
      homes: { decor: { placed: [] }, cult: { items: [] }, apartment: { placed: [bench(1, -100, { yard: true, y: 640 })], balcony: { yard: 'balcony', items: [] } } },
      key: false, inside: false, insideApartment: true,
    };
    const eng = homeEngine();
    const spots = visitorHomeScene(eng, view, 'apartment').populate(eng);
    assert.deepEqual(spots.pieces.map((p) => [p.item.classTsid, p.item.x]), [['furniture_bench', -100]]);
  });
});
