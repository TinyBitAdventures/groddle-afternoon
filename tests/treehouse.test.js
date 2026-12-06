/**
 * The treehouse, a solo test only (Austin 2026-12-05: "Let's start restoring the treehouse. I'd like to add
 * support for it which we can test in solo mode. We won't unlock it as a thing that is purchasable until a
 * later release."). js/treehouse.js (the room, the door, the save slice, the QA links),
 * features/treehouse-feature.js (the door on Doon Way, the QA steps), homes-feature treehouseScene (the
 * room as a home place, furniture through the house's machinery), js/qa-treehouse.js.
 *
 * Run: node --test tests/treehouse.test.js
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
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
const root = join(import.meta.dirname, '..');
// The deco manifest the door's art is checked against (street-render.js loadDecoManifest), from disk.
const fetchBefore = globalThis.fetch;
globalThis.fetch = async (url) => {
  const path = String(url).split('?')[0].replace(/^.*?assets\//, 'assets/');
  try {
    const body = readFileSync(join(root, 'public', path), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
  } catch {
    return { ok: false, status: 404, json: async () => null, text: async () => '' };
  }
};

const {
  GLITCH_TREEHOUSE_COST,
  TREEHOUSE,
  TREEHOUSE_FURNISHED_AT,
  TREEHOUSE_FURNISHINGS,
  TREEHOUSE_SLICE_VERSION,
  TREEHOUSE_SPOT,
  TREEHOUSE_STYLES,
  TREEHOUSE_TSID,
  grantTestTreehouse,
  normalizeTreehouseSlice,
  treehouseDoor,
  treehouseDoorArrivalX,
  treehouseFloorLines,
  treehouseQaAsk,
  treehouseSliceSave,
} = await import('../public/js/treehouse.js?v=a1fd301d');
const { HOME_TREEHOUSE_TSID, homePlaceOf, isHomePlaceTsid } = await import('../public/js/homes.js?v=8c42cc3c');
const { treehouseFeature, resetTreehouseForTests } = await import('../public/js/features/treehouse-feature.js?v=18e3a227');
const { homesFeature, normalizeTreehouseAt } = await import('../public/js/features/homes-feature.js?v=fbb12a9d');
const { expandQaTreehouse } = await import('../public/js/qa-treehouse.js?v=90048865');
const { placementRoom, INTERIOR, SEGMENT_W } = await import('../public/js/home-decor.js?v=28555b3b');
const { DOOR_SALE_ART } = await import('../public/js/door-sign-art.js?v=3731d873');
const { groundYAt } = await import('../public/js/quarter.js?v=066b6528');

const DOON = JSON.parse(readFileSync(join(root, 'public/assets/streets/GLIF37ASJFE1AVQ.json'), 'utf8'));
const manifest = new Set(JSON.parse(readFileSync(join(root, 'public/assets/decos/manifest.json'), 'utf8')));

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
  globalThis.fetch = fetchBefore;
});

/** Doon Way as features/treehouse-feature.js sees it (a fake engine; `mode` 'solo' or 'multiplayer'). */
function streetEngine({ mode = 'solo', qa = null, query = null } = {}) {
  const targets = new Set();
  const log = { toasts: [], queries: [], data: {}, saves: 0, entered: [] };
  return {
    log,
    targets,
    mode,
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    street: DOON,
    player: { x: 0, y: 0, vx: 0, vy: 0 },
    param: (k) => (k === 'qa' ? qa : null),
    setData: (k, v) => { log.data[k] = v; },
    save() { log.saves += 1; },
    toast: (t) => log.toasts.push(t),
    playSound() {},
    busy: () => false,
    acting: () => false,
    homeContext: () => ({ inHome: false, owned: true }),
    homeTravel: () => Promise.resolve({ ok: true }),
    enter(tsid) { log.entered.push(tsid); },
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: (hook, ...args) => { log.queries.push(hook); return query ? query(hook, ...args) : null; },
  };
}

/** The home scene's engine (homes-feature's own drawing, on the fake Pixi). */
function homeEngine({ mode = 'solo' } = {}) {
  const registered = [];
  const travels = [];
  const base = {
    mode,
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    setData() {},
    toast() {},
    playSound() {},
    pushActivity() {},
    inv: {},
    player: { x: 0, y: 620 },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister() {},
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: (a, o) => { travels.push([a, o]); return Promise.resolve({ ok: true }); },
    registered,
    travels,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

const settle = () => new Promise((r) => setTimeout(r, 0));
const doorTarget = (engine) => [...engine.targets].find((t) => t.classId === 'treehouse_door');

beforeEach(() => {
  resetTreehouseForTests();
  homesFeature.restore({}, homeEngine());
});

describe('the save slice: versioned, solo, nothing saved when nothing is held', () => {
  it('a grant holds the test treehouse at the Doon Way spot, once', () => {
    const res = grantTestTreehouse(null);
    assert.equal(res.ok, true);
    assert.deepEqual(res.slice, { v: TREEHOUSE_SLICE_VERSION, held: { street: 'GLIF37ASJFE1AVQ', x: 760, style: 'gf07', qa: true } });
    assert.equal(grantTestTreehouse(res.slice).ok, false, 'one treehouse');
    assert.deepEqual(treehouseSliceSave(res.slice), res.slice);
    assert.deepEqual(normalizeTreehouseSlice(JSON.parse(JSON.stringify(treehouseSliceSave(res.slice)))), res.slice, 'reads back');
  });

  it('nothing held saves nothing; a bad row reads as nothing held', () => {
    assert.equal(treehouseSliceSave(normalizeTreehouseSlice(null)), undefined);
    for (const held of [{ street: 'nope', x: 1, style: 'gf07' }, { street: 'GLIF37ASJFE1AVQ', x: 'x', style: 'gf07' }, { street: 'GLIF37ASJFE1AVQ', x: 1, style: 'gf99' }, { street: 'GLIF37ASJFE1AVQ', x: 1e9, style: 'gf07' }]) {
      assert.equal(normalizeTreehouseSlice({ v: 1, held }).held, null, JSON.stringify(held));
    }
    // A slice from a newer build keeps what this one can read.
    assert.deepEqual(normalizeTreehouseSlice({ v: 9, held: { street: 'GLIF37ASJFE1AVQ', x: 760, style: 'gf03', extra: 1 } }), { v: 1, held: { street: 'GLIF37ASJFE1AVQ', x: 760, style: 'gf03' } });
  });

  it('the feature saves it solo and restores it solo; online it reads, keeps and writes nothing', () => {
    const solo = streetEngine();
    treehouseFeature.restore({ v: 1, held: { street: 'GLIF37ASJFE1AVQ', x: 760, style: 'gf07' } }, solo);
    assert.deepEqual(treehouseFeature.save(), { v: 1, held: { street: 'GLIF37ASJFE1AVQ', x: 760, style: 'gf07' } });
    assert.deepEqual(treehouseFeature.treehouseHeld(solo), { street: 'GLIF37ASJFE1AVQ', x: 760, style: 'gf07' });
    assert.equal(treehouseFeature.treehouseHeld(streetEngine({ mode: 'multiplayer' })), null, 'never answered online');
    const mp = streetEngine({ mode: 'multiplayer' });
    treehouseFeature.restore({ v: 1, held: { street: 'GLIF37ASJFE1AVQ', x: 760, style: 'gf07' } }, mp);
    assert.equal(treehouseFeature.save(), undefined, 'an online save has no treehouse');
  });
});

describe('the solo-only gate: the multiplayer page never shows or grants a treehouse', () => {
  it('the QA links answer nothing online, whatever they say', () => {
    assert.equal(treehouseQaAsk('treehouse', 'solo'), 'grant');
    assert.equal(treehouseQaAsk('treehouse-inside'), 'inside');
    assert.equal(treehouseQaAsk('treehouse-furnished'), 'furnished');
    assert.equal(treehouseQaAsk('treehouse-sale'), 'sale');
    assert.equal(treehouseQaAsk('treehouse-clear'), 'clear');
    assert.equal(treehouseQaAsk('roofs'), null);
    for (const q of ['treehouse', 'treehouse-inside', 'treehouse-furnished', 'treehouse-sale', 'treehouse-clear']) {
      assert.equal(treehouseQaAsk(q, 'multiplayer'), null, q);
      assert.equal(expandQaTreehouse(`?qa=${q}`, { mode: 'multiplayer' }), `?qa=${q}`, `${q}: online the link is left as it is`);
    }
    assert.equal(expandQaTreehouse('?qa=treehouse', { mode: 'solo' }), '?qa=treehouse&homedemo=owned&questoffer=off');
    assert.equal(expandQaTreehouse('?qa=treehouse&homedemo=interior', { mode: 'solo' }), '?qa=treehouse&homedemo=interior&questoffer=off', "the link's own settings win");
    assert.equal(expandQaTreehouse('?qa=roofs', { mode: 'solo' }), '?qa=roofs');
  });

  it('online, ?qa=treehouse grants nothing, saves nothing and draws no door, even on Doon Way', async () => {
    const mp = streetEngine({ mode: 'multiplayer', qa: 'treehouse' });
    treehouseFeature.init(mp);
    treehouseFeature.restore(undefined, mp);
    for (let t = 0; t < 20; t += 1) treehouseFeature.onTick(16, 1e6 + t * 5000, mp);
    treehouseFeature.onStreetEnter(DOON, mp);
    await settle();
    assert.equal(treehouseFeature.save(), undefined);
    assert.equal(mp.log.saves, 0);
    assert.deepEqual(mp.log.toasts, []);
    assert.equal(doorTarget(mp), undefined, 'no treehouse door online');
    assert.equal(mp.entityLayer.children.length, 0);
    assert.ok(!mp.log.queries.some((q) => /treehouse/i.test(q)), 'no treehouse hook asked');
    assert.equal(mp.log.data.treehouseHeld, '');
    assert.equal(mp.log.data.treehouseDoor, '');
    // A treehouse in an online save (it never writes one) is not drawn either.
    treehouseFeature.restore({ v: 1, held: { street: 'GLIF37ASJFE1AVQ', x: 760, style: 'gf07' } }, mp);
    treehouseFeature.onStreetEnter(DOON, mp);
    await settle();
    assert.equal(doorTarget(mp), undefined);
  });

  it('online, the home keeps no treehouse room and cannot enter one', async () => {
    const mp = homeEngine({ mode: 'multiplayer' });
    homesFeature.restore({ treehouse: { placed: [] }, treehouseAt: { street: 'GLIF37ASJFE1AVQ', x: 760, label: 'Doon Way' } }, mp);
    assert.equal(homesFeature._state().treeDecor, null);
    assert.equal(homesFeature._state().treeAt, null);
    assert.equal(await homesFeature.enterTreehouse({ street: 'GLIF37ASJFE1AVQ', x: 760, label: 'Doon Way' }, mp), false);
    assert.deepEqual(mp.travels, []);
    assert.notEqual(homesFeature.homeScene('interior', mp)?.tsid, TREEHOUSE_TSID);
  });

  it('no vendor, Realty, price or buy verb: the for-sale door only looks', async () => {
    const solo = streetEngine({ qa: 'treehouse-sale' });
    treehouseFeature.init(solo);
    treehouseFeature.restore(undefined, solo);
    treehouseFeature.onStreetEnter(DOON, solo);
    await settle();
    const door = doorTarget(solo);
    assert.ok(door, 'the QA view shows the door for sale');
    const verbs = treehouseFeature.verbsFor(door, solo);
    assert.deepEqual(verbs.map((v) => v.id), ['treehouse_look']);
    treehouseFeature.runVerb(door, 'treehouse_look', solo);
    assert.equal(treehouseFeature.save(), undefined, 'looking holds nothing');
    assert.equal(GLITCH_TREEHOUSE_COST, 4000, "Glitch's price, kept as a fact; nothing here charges it");
    const src = ['public/js/treehouse.js', 'public/js/features/treehouse-feature.js'].map((p) => readFileSync(join(root, p), 'utf8')).join('\n');
    assert.ok(!/currants\s*[-+]?=|spendCurrants|realty|familiar/i.test(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), 'no price or seller in the code');
  });
});

describe('the door on its street', () => {
  it('the nine styles are the nine door decos, each with a For Sale board and its plain art', () => {
    assert.equal(Object.keys(TREEHOUSE_STYLES).length, 9);
    for (const [id, st] of Object.entries(TREEHOUSE_STYLES)) {
      assert.match(id, /^gf0[1-9]$/);
      assert.ok(manifest.has(st.sprite), `${st.sprite} drawn`);
      assert.ok(DOOR_SALE_ART[st.sprite], `${st.sprite} has its For Sale twin`);
      assert.ok(st.w > 200 && st.h > 200);
    }
    assert.ok(manifest.has(TREEHOUSE.art) && manifest.has(TREEHOUSE.door.sprite), 'the room and its door drawn');
  });

  it("stands on Doon Way's forest floor, clear of the street's ends; owned plain, the QA view for sale", async () => {
    const g = groundYAt(DOON.platforms, TREEHOUSE_SPOT.x);
    assert.ok(Number.isFinite(g), 'a floor under the spot');
    const door = treehouseDoor(TREEHOUSE_SPOT, { bounds: DOON.bounds, groundY: g - DOON.bounds.t });
    assert.equal(door.x, TREEHOUSE_SPOT.x - DOON.bounds.l);
    assert.equal(door.y, g - DOON.bounds.t + 6);
    assert.equal(door.for_sale, false);
    assert.ok(TREEHOUSE_SPOT.x - door.w / 2 > DOON.bounds.l + 400 && TREEHOUSE_SPOT.x + door.w / 2 < DOON.bounds.r - 400);
    assert.equal(treehouseDoor(TREEHOUSE_SPOT, { bounds: DOON.bounds, groundY: null }), null, 'no floor, no door');
    assert.equal(treehouseDoorArrivalX(door), door.x + Math.round(door.w * 0.12));

    const solo = streetEngine({ query: (hook) => (hook === 'enterTreehouse' ? true : null) });
    treehouseFeature.restore({ v: 1, held: { street: 'GLIF37ASJFE1AVQ', x: 760, style: 'gf07' } }, solo);
    treehouseFeature.onStreetEnter(DOON, solo);
    await settle();
    const t = doorTarget(solo);
    assert.ok(t);
    assert.equal(solo.log.data.treehouseDoor, 'owned');
    assert.equal(t.sprite.label, 'treehouse-door');
    assert.deepEqual(treehouseFeature.verbsFor(t, solo).map((v) => v.id), ['treehouse_enter']);
    treehouseFeature.runVerb(t, 'treehouse_enter', solo);
    assert.ok(solo.log.queries.includes('enterTreehouse'));
    // Another street: no door.
    const other = streetEngine();
    other.street = { ...DOON, tsid: 'GA5101HF7F429V5' };
    treehouseFeature.onStreetEnter(other.street, other);
    await settle();
    assert.equal(doorTarget(other), undefined);
  });

  it('?qa=treehouse grants it, saves, takes you to Doon Way and stands you at its door', async () => {
    const solo = streetEngine({ qa: 'treehouse' });
    solo.street = { ...DOON, tsid: 'GA5101HF7F429V5' };
    treehouseFeature.init(solo);
    treehouseFeature.restore(undefined, solo);
    treehouseFeature.onTick(16, 1000, solo);
    assert.equal(solo.log.saves, 1);
    assert.ok(solo.log.queries.includes('treehouseFurnish'));
    treehouseFeature.onTick(16, 2000, solo);
    assert.deepEqual(solo.log.entered, ['GLIF37ASJFE1AVQ']);
    solo.street = DOON;
    treehouseFeature.onStreetEnter(DOON, solo);
    await settle();
    treehouseFeature.onTick(16, 5000, solo);
    assert.equal(solo.log.data.treehouseQa, 'grant:done');
    assert.equal(solo.player.x, treehouseDoorArrivalX(doorTarget(solo) && treehouseDoor(TREEHOUSE_SPOT, { bounds: DOON.bounds, groundY: groundYAt(DOON.platforms, 760) - DOON.bounds.t })));
  });
});

describe('the room: walk lines, walls, the door out and furniture', () => {
  it('one deck at the house floor, walk limits inside the art, furniture between them', () => {
    const lines = treehouseFloorLines(INTERIOR.floorY);
    assert.deepEqual(lines.map((l) => [l.id, l.x1, l.y1, l.x2, l.y2]), [['home-floor', 0, 620, TREEHOUSE.width, 620]]);
    assert.ok(TREEHOUSE.walkLeft >= 0 && TREEHOUSE.walkRight <= TREEHOUSE.artW, 'walls inside the art');
    assert.ok(TREEHOUSE.door.x > TREEHOUSE.walkRight - 20 && TREEHOUSE.door.x < TREEHOUSE.artW, 'the door at the walk line\'s end');
    assert.ok(TREEHOUSE.arriveX > TREEHOUSE.walkLeft && TREEHOUSE.arriveX < TREEHOUSE.walkRight, 'in by the door, on the deck');
    // The deck's line lies on the art's deck (art y 405 back edge to 478 front plank).
    assert.ok(INTERIOR.floorY - TREEHOUSE.artTop > 405 && INTERIOR.floorY - TREEHOUSE.artTop < 478);
    const room = placementRoom({ wallSegments: TREEHOUSE.wallSegments });
    const x1 = TREEHOUSE.x0 + room.start;
    const x2 = TREEHOUSE.x0 + room.end;
    assert.equal(room.end - room.start, (TREEHOUSE.wallSegments - 2) * SEGMENT_W);
    assert.ok(x1 >= TREEHOUSE.walkLeft && x2 <= TREEHOUSE.walkRight, `furniture ${x1}-${x2} inside the walls`);
    for (const cls of TREEHOUSE_FURNISHINGS) {
      const x = TREEHOUSE_FURNISHED_AT[cls];
      assert.ok(x >= room.start && x <= room.end, `${cls} set out on the deck`);
    }
  });

  it('a home place of its own: its tsid, the interior scene, its door out, and the save keeps where you are', async () => {
    assert.equal(HOME_TREEHOUSE_TSID, TREEHOUSE_TSID);
    assert.equal(isHomePlaceTsid(TREEHOUSE_TSID), true);
    assert.equal(homePlaceOf({ owned: true, inHome: true }, { tsid: TREEHOUSE_TSID }), 'treehouse');
    const at = { street: 'GLIF37ASJFE1AVQ', x: 760, label: 'Doon Way' };
    assert.deepEqual(normalizeTreehouseAt({ ...at, label: 'Doon\u0000 Way' }), { ...at, label: 'Doon Way' });
    assert.equal(normalizeTreehouseAt({ street: 'x', x: 1 }), null);

    const eng = homeEngine();
    assert.equal(await homesFeature.enterTreehouse(at, eng), true);
    assert.deepEqual(eng.travels, [['teleport-inside', { door: 'Your Treehouse' }]]);
    const scene = homesFeature.homeScene('interior', homeEngine());
    assert.equal(scene.tsid, TREEHOUSE_TSID);
    assert.equal(scene.width, TREEHOUSE.width);
    assert.ok(scene.background.platformsScreen.some((l) => l.id === 'home-floor' && l.y1 === INTERIOR.floorY));
    const hx = homeEngine();
    const s2 = homesFeature.homeScene('interior', hx);
    s2.spawnTargets();
    const door = hx.registered.find((t) => t.classId === 'treehouse_room_door');
    assert.ok(door, 'a door out');
    assert.deepEqual(homesFeature.verbsFor(door, hx).map((v) => v.id), ['treehouse_leave']);
    homesFeature.runVerb(door, 'treehouse_leave', hx);
    assert.deepEqual(hx.travels.at(-1), ['return', undefined], "Leave: the home's way back, its street");
    // Furniture as a house room's, sharing the house's storage; no Expand.
    assert.equal(homesFeature._state().decor.storage, homesFeature._state().houseDecor.storage);
    const saved = homesFeature.save();
    assert.deepEqual(saved.treehouseAt, at);
    // The home street ends it.
    homesFeature.homeScene('street', homeEngine());
    assert.equal(homesFeature._state().treeAt, null);
  });
});
