/**
 * I581 (ours): Decorate's one "Built-in things" list for a Bog apartment: rugs, lights, logs, wall shelves, hanging
 * charms (and a ladder's Exit sign). A shelf with something on it can't be hidden, a hidden one holds nothing,
 * and a visitor sees the same.
 *
 * Run: node --test tests/bog-builtins-list-i581.test.js
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';

import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';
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

const { FROUGHTFUL_VILLA_TSID } = await import('../public/js/bog-apartments.js?v=6451e660');
const { setBogApartment } = await import('../public/js/apartment.js?v=c97b6d7a');
const { FIXTURE_TEXT, fixtureBoxes } = await import('../public/js/apartment-fixtures.js?v=a7728a7d');
const { BOG_APARTMENT, BOG_APARTMENT_STYLES, bogBuiltInShelves, bogStyleSpec, setActiveBogStyle } = await import('../public/js/bog-apartment.js?v=1f7f2b49');
const { bogShelvesShown, clearBogApartmentFields, normalizeHomeDecorState, settleStacks, snapPlacement, toggleBogStockFixture } = await import('../public/js/home-decor.js?v=18d33cfb');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=2e8ad676');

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
const labelled = (root, start) => nodes(root).filter((n) => String(n.label || '').startsWith(start));
const apt = (more = {}) => normalizeHomeDecorState({ place: 'apartment', starterKit: true, ...more });
const rt = (state) => normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));
const POT = '684';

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
    collect: () => [],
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

describe('I581 the two new switches', () => {
  it('are kept with the room, left out when shown, and an old save is as it was', () => {
    const d = apt({ bogLayout: 'twin' });
    const plain = JSON.stringify(rt(d));
    for (const [kind, key] of [['shelves', 'bogHideShelves'], ['charms', 'bogHideCharms']]) {
      assert.deepEqual(toggleBogStockFixture(d, kind, true), { ok: true, kind, key, hidden: true });
      assert.equal(rt(d)[key], true);
      toggleBogStockFixture(d, kind, false);
      assert.equal(key in d, false);
      assert.equal(key in apt({ [key]: 'yes' }), false, 'only true counts');
    }
    assert.equal(JSON.stringify(rt(d)), plain);
    const t = apt({ bogHideShelves: true, bogHideCharms: true });
    clearBogApartmentFields(t);
    assert.deepEqual([t.bogHideShelves, t.bogHideCharms], [undefined, undefined], 'never left on a Tower apartment');
  });

  it('a shelf that holds a piece is not hidden, and the player is asked to take it off', () => {
    for (const layout of BOG_APARTMENT_STYLES) {
      const d = apt({ bogLayout: layout });
      d.placed = [];
      const [s] = bogBuiltInShelves(layout);
      const at = snapPlacement(d, 'furniture_roomdeco', { x: (s.left + s.right) / 2, y: s.top - 10, bogStyle: layout }, null, POT);
      assert.equal(at.builtInShelf, true, layout);
      d.placed = [{ id: 1, classTsid: 'furniture_roomdeco', upgradeId: POT, z: 1, facingRight: true, ...at }];
      const no = toggleBogStockFixture(d, 'shelves');
      assert.deepEqual([no.ok, no.reason, no.msg, 'bogHideShelves' in d], [false, 'holding', FIXTURE_TEXT.shelfHolds, false]);
      d.placed = [];
      assert.equal(toggleBogStockFixture(d, 'shelves').ok, true);
    }
  });

  it('a hidden shelf holds nothing: no furniture, no stack, nothing to take hold of', () => {
    for (const layout of BOG_APARTMENT_STYLES) {
      const d = apt({ bogLayout: layout, bogHideShelves: true });
      d.placed = [];
      assert.deepEqual(bogShelvesShown(d, layout), []);
      const spec = bogStyleSpec(layout);
      const [s] = bogBuiltInShelves(layout);
      const x = (s.left + s.right) / 2;
      for (const [cls, style] of [['furniture_roomdeco', POT], ['furniture_tabledeco', '']]) {
        assert.equal(snapPlacement(d, cls, { x, y: s.top - 10, bogStyle: layout }, null, style).builtInShelf, undefined);
      }
      const stack = { id: 'a', classTsid: 'apple', count: 1, x: s.worldLeft + 40, y: s.worldTop - 1, on: 99 };
      settleStacks(d, [stack], spec.x0, spec.y0);
      assert.ok(stack.y > s.worldTop + 20, `${layout}: a stack whose table is gone falls past it`);
      assert.equal(fixtureBoxes(spec, { noShelves: true }).some((b) => b.key.startsWith('shelf:')), false);
    }
  });

  it('player words have no dashes', () => {
    assert.equal(/[—–]/.test(JSON.stringify(FIXTURE_TEXT)), false);
    assert.deepEqual(Object.keys(FIXTURE_TEXT.shows), Object.keys(FIXTURE_TEXT.showTips));
  });
});

describe('I581 the room itself', () => {
  const seen = (background, start) => labelled(background, start).map((n) => n.visible !== false);
  const plats = (background) => background.platformsScreen.filter((p) => String(p.id).startsWith('bog-shelf-')).length;

  it('hides and shows the shelves and charms for the owner', () => {
    const { eng, built } = ownerScene({ place: 'apartment', bogLayout: 'den', starterKit: true });
    assert.deepEqual([...seen(built.background, 'bog-wall-shelf'), ...seen(built.background, 'bog-window-charm')], [true, true, true]);
    assert.equal(plats(built.background), 2);
    homesFeature._setMode(eng, 'decorate');
    assert.equal(homesFeature.toggleBogStockFixture('charms', eng).hidden, true);
    assert.deepEqual(seen(built.background, 'bog-window-charm'), [false]);
    const res = homesFeature.toggleBogStockFixture('shelves', eng);
    assert.equal(res.hidden, true, res.reason);
    assert.equal(homesFeature.save(eng).apartment.bogHideShelves, true);
    const again = homesFeature.homeScene('interior', eng);
    assert.deepEqual(seen(again.background, 'bog-wall-shelf'), [false, false]);
    assert.equal(plats(again.background), 0);
    homesFeature._setMode(eng, null);
  });

  it('a visitor sees the owner\'s choice, in the first apartment and in a further one', { skip: skipWithoutSite || phpSkip() || false }, () => {
    const room = { place: 'apartment', bogLayout: 'den', starterKit: true, bogHideShelves: true, bogHideCharms: true };
    const save = JSON.stringify({ systems: { features: { homes: { decor: { placed: [] }, apartment: room, apartmentRooms: { 1: room } } } } });
    const files = ['WordFilter', 'ApartmentFixtures', 'Neighbours'].map((c) => `require ${JSON.stringify(join(SITE_DIR, 'src', `${c}.php`))};`).join('');
    const slice = JSON.parse(execFileSync(PHP, ['-r', `${files} echo json_encode(Groddle\\Minn\\Neighbours::homesSlice(json_decode(stream_get_contents(STDIN))));`], { input: save, encoding: 'utf8' }));
    for (const sent of [slice.apartment, slice.apartmentRooms['1']]) {
      assert.deepEqual([sent.bogHideShelves, sent.bogHideCharms], [true, true]);
      const built = visitorHomeScene(homeEngine(), { owner: { id: 42, name: 'Host' }, apartment: { street: FROUGHTFUL_VILLA_TSID, lot: 101 }, homes: { apartment: sent } }, 'apartment');
      assert.deepEqual([...seen(built.background, 'bog-wall-shelf'), ...seen(built.background, 'bog-window-charm')], [false, false, false]);
      assert.equal(plats(built.background), 0);
    }
  });
});
