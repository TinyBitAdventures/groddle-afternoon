/**
 * Report #1581, reopened: "I went to deposit, had to bring menu up again" (a home storage box on a
 * computer, online). Online the storage feature asks the site for its boxes every 30 seconds (and after a
 * sale) and draws every box and cabinet again with the answer (features/home-storage-feature.js loadOwn,
 * redraw forced). The redraw destroyed the target an open menu was on, and public/game.js requestVerb does
 * nothing for a thing whose sprite is gone, so the row picked closed the menu and did nothing. A picked
 * row's 800 ms action was let go the same way (updateCurrentAction).
 *
 * The real feature on a fake Pixi and a fake site. Run: node --test tests/storage-menu-redraw-1581.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { redrawnTarget } from '../public/js/redrawn-target.js?v=73ac5b9f';
import { homeStorageFeature } from '../public/js/features/home-storage-feature.js?v=5f2b715c';
import { homesFeature } from '../public/js/features/homes-feature.js?v=b7fa9577';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
const ME = { id: 1, name: 'Bo' };
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('a box drawn again under an open menu (#1581)', () => {
  const saved = {};
  let engine;
  let asked = 0;
  let boxes = [];
  const BOX = 101;
  const CABINET = 102;
  const target = (uid) => engine.interactables.find((t) => t.classId === 'home_storage' && t.state.uid === uid);
  /** public/game.js requestVerb: a pick on a thing whose sprite is gone does nothing. */
  const pick = (t, verb) => (t.sprite.destroyed ? false : homeStorageFeature.runVerb(t, verb, engine));

  before(async () => {
    for (const k of ['document', 'fetch', 'GRODDLE_MP_BOOT', 'PIXI', 'Image']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, addEventListener() {}, removeEventListener() {} };
    globalThis.Image ??= class { set src(_) {} };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = testPixi;
    globalThis.fetch = async (url) => {
      if (String(url).endsWith('/homes/boxes')) asked += 1;
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ boxes, ops: [] }) };
    };
    const client = { state: 'online', me: ME, on: () => () => {}, send: () => true };
    const base = {
      mode: 'multiplayer', started: true, PIXI: testPixi, entityLayer: new Display(), streetTsid: 'RH_HOME_INT', player: { x: 100, y: 620 },
      inv: { cherry: 5 }, pc: { name: ME.name }, interactables: [],
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      param: () => null, homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }), setData() {}, toast() {}, pushActivity() {}, playSound() {}, refreshPack() {}, updateHud() {}, save() {},
      register(t) { this.interactables.push(t); return t; },
      unregister(t) { this.interactables = this.interactables.filter((x) => x !== t); if (!t.sprite.destroyed) t.sprite.destroy(); },
    };
    engine = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
    homesFeature.homeScene('interior', engine).spawnTargets();
    homesFeature._state().houseDecor.placed.push(
      { id: BOX, classTsid: 'bag_furniture_sdb', slot: 'floor', x: 520, y: 620, facingRight: true, z: 1, on: null, display: { classTsid: 'cherry', count: 2 } },
      { id: CABINET, classTsid: 'bag_furniture_cabinet', slot: 'floor', x: 720, y: 620, facingRight: true, z: 1, on: null, contents: [] },
    );
    homeStorageFeature.onStreetEnter({}, engine);
    homeStorageFeature.onTick(16, 1, engine);
    await wait(5);
  });

  after(() => {
    homeStorageFeature.onStreetClear(engine);
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  /** The site's answer to homes/boxes, as every 30 s, on a sale, on a key-holder's move. */
  async function siteAnswers() {
    const n = asked;
    homeStorageFeature.onStreetEnter({}, engine);
    await wait(5);
    assert.ok(asked > n, 'the site was asked');
  }

  it('Deposit picked after the site answered still runs', async () => {
    const open = target(BOX);
    assert.ok(open, 'the box is there');
    const box = open.sprite;
    await siteAnswers();
    assert.equal(box.destroyed, true, 'it was drawn again');
    assert.equal(open.sprite.destroyed, false, 'the open menu\'s target is still the box');
    assert.equal(target(BOX), open);
    assert.equal(engine.interactables.filter((t) => t.state.uid === BOX).length, 1, 'once');
    const had = homesFeature._state().houseDecor.placed.find((p) => p.id === BOX).display.count;
    engine.inv.cherry = 1; // one held: no How many, it goes straight in
    assert.equal(pick(open, 'sdb_deposit'), true);
    assert.equal(homesFeature._state().houseDecor.placed.find((p) => p.id === BOX).display.count, had + 1);
    assert.equal(target(BOX), open, 'and after the deposit\'s own redraw');
  });

  it('the target says what the box holds now', async () => {
    const open = target(BOX);
    boxes = [{ uid: BOX, price: 7, selling: true, stock: 3, income: 0, class: 'cherry' }];
    const row = homesFeature._state().houseDecor.placed.find((p) => p.id === BOX);
    Object.assign(row, { selling: true, price: 7 });
    await siteAnswers();
    assert.match(open.subtitle, /at 7/);
  });

  it('a cabinet\'s Open too', async () => {
    const open = target(CABINET);
    assert.ok(open, 'the cabinet is there');
    await siteAnswers();
    assert.equal(open.sprite.destroyed, false);
    assert.equal(target(CABINET), open);
  });
});

describe('redrawnTarget (js/redrawn-target.js)', () => {
  it('only the same thing keeps its target', () => {
    const was = { featureId: 'f', classId: 'c', state: { uid: 1, owner: true, itemClass: 'x' }, sprite: { destroyed: true } };
    const spec = (over = {}) => ({ featureId: 'f', classId: 'c', state: { uid: 1, owner: true, itemClass: 'x' }, sprite: {}, ...over });
    const same = spec();
    assert.equal(redrawnTarget(was, same), was);
    assert.equal(was.sprite, same.sprite);
    for (const other of [spec({ classId: 'd' }), spec({ featureId: 'g' }), spec({ state: { uid: 1, owner: false, itemClass: 'x' } }), spec({ state: { uid: 1, owner: true, itemClass: 'y' } }), spec({ state: { uid: 2, owner: true, itemClass: 'x' } })]) {
      assert.equal(redrawnTarget(was, other), other);
    }
    assert.equal(redrawnTarget(null, same), same);
  });
});
