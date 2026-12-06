/**
 * The treehouse, a solo test only (Austin 2026-12-05: "Let's start restoring the treehouse. I'd like to add
 * support for it which we can test in solo mode. We won't unlock it as a thing that is purchasable until a
 * later release."). js/treehouse.js (the room, the door, the save slice, the QA links),
 * features/treehouse-feature.js (the quarter's lots, the QA steps), homes-feature treehouseScene (the
 * room as a home place, furniture through the house's machinery), js/qa-treehouse.js. Round 2 (Austin
 * 2026-12-05: "Shouldn't it be up in the trees?", "Can we walk out of the treehouse and fall down?"):
 * js/treehouse-quarter.js, Doon Way Treehouses, registered and signposted on a solo page only.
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
  TREEHOUSE_QUARTER,
  TREEHOUSE_SLICE_VERSION,
  TREEHOUSE_SPOT,
  TREEHOUSE_STYLES,
  TREEHOUSE_TSID,
  grantTestTreehouse,
  normalizeTreehouseSlice,
  fallenOffTreehouse,
  treehouseCameraLeft,
  treehouseFloorLines,
  treehouseLedge,
  treehouseLedgeY,
  treehouseOutside,
  treehouseQaAsk,
  treehouseSliceSave,
} = await import('../public/js/treehouse.js?v=466bd82b');
const { HOME_TREEHOUSE_TSID, homePlaceOf, isHomePlaceTsid } = await import('../public/js/homes.js?v=8c42cc3c');
const { treehouseFeature, resetTreehouseForTests } = await import('../public/js/features/treehouse-feature.js?v=09b25df0');
const { homesFeature, normalizeTreehouseAt } = await import('../public/js/features/homes-feature.js?v=e7da4f2b');
const { expandQaTreehouse } = await import('../public/js/qa-treehouse.js?v=f901fff0');
const { placementRoom, INTERIOR, SEGMENT_W } = await import('../public/js/home-decor.js?v=28555b3b');
const { DOOR_SALE_ART } = await import('../public/js/door-sign-art.js?v=3731d873');
const { groundYAt } = await import('../public/js/quarter.js?v=066b6528');

const { HANG_ART, PORCH_RISE, floorYAt, lotDoorSpot, treehouseQuarterStreet } = await import('../public/js/treehouse-quarter.js?v=81aad6ec');
const { buildTreehouseQuarter } = await import('../tools/build-treehouse-quarter.mjs');
const { isDraftStreet, STREET_INDEX } = await import('../public/js/street-loader.js?v=27d96846');
const { ladderTopDeck } = await import('../public/js/street-model.js?v=c2032552');
const { balconyJumpFeature, _resetBalconyJump } = await import('../public/js/features/balcony-jump-feature.js?v=8ac576d1');
const { BALCONY_JUMP } = await import('../public/js/balcony-jump.js?v=67a047bd');
const { QUARTERS } = await import('../public/js/quarter.js?v=066b6528');

const DOON = JSON.parse(readFileSync(join(root, 'public/assets/streets/GLIF37ASJFE1AVQ.json'), 'utf8'));
const QUARTER = JSON.parse(readFileSync(join(root, 'public', TREEHOUSE_QUARTER.file), 'utf8'));
const doonCopy = () => JSON.parse(JSON.stringify(DOON));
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
    enter(tsid, spot) { log.entered.push(spot ? [tsid, spot] : tsid); },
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

const HELD = { street: 'GTRDOONWAYTREES', lot: 1125, style: 'gf02' };
const doorTargets = (engine) => [...engine.targets].filter((t) => t.classId === 'treehouse_door');
/** The quarter as a solo page with a treehouse link registers it (the fake fetch reads it from disk). */
async function openQuarter(qa = 'treehouse') {
  const solo = streetEngine({ qa });
  treehouseFeature.init(solo);
  treehouseFeature.restore(undefined, solo);
  assert.equal(await treehouseFeature.bootStreets(solo), true);
  return solo;
}

describe('the save slice: versioned, solo, nothing saved when nothing is held', () => {
  it('a grant holds the test lot of Doon Way Treehouses, once', () => {
    const res = grantTestTreehouse(null);
    assert.equal(res.ok, true);
    assert.deepEqual(res.slice, { v: TREEHOUSE_SLICE_VERSION, held: { ...HELD, qa: true } });
    assert.equal(TREEHOUSE_SLICE_VERSION, 2);
    assert.equal(grantTestTreehouse(res.slice).ok, false, 'one treehouse');
    assert.deepEqual(treehouseSliceSave(res.slice), res.slice);
    assert.deepEqual(normalizeTreehouseSlice(JSON.parse(JSON.stringify(treehouseSliceSave(res.slice)))), res.slice, 'reads back');
  });

  it('nothing held saves nothing; a bad row reads as nothing held; round 1 moves to the test lot', () => {
    assert.equal(treehouseSliceSave(normalizeTreehouseSlice(null)), undefined);
    for (const held of [{ ...HELD, street: 'GLIF37ASJFE1AVQ' }, { ...HELD, lot: 1120 }, { ...HELD, lot: 'x' }, { ...HELD, style: 'gf99' }]) {
      assert.equal(normalizeTreehouseSlice({ v: 2, held }).held, null, JSON.stringify(held));
    }
    // Round 1's door on Doon Way's floor (v1): up the trees to the test lot.
    assert.deepEqual(normalizeTreehouseSlice({ v: 1, held: { street: 'GLIF37ASJFE1AVQ', x: 760, style: 'gf07', qa: true } }), { v: 2, held: { ...HELD, qa: true } });
    // A slice from a newer build keeps what this one can read.
    assert.deepEqual(normalizeTreehouseSlice({ v: 9, held: { ...HELD, extra: 1 } }), { v: 2, held: HELD });
  });

  it('the feature saves it solo and restores it solo; online it reads, keeps and writes nothing', () => {
    const solo = streetEngine();
    treehouseFeature.restore({ v: 2, held: HELD }, solo);
    assert.deepEqual(treehouseFeature.save(), { v: 2, held: HELD });
    assert.deepEqual(treehouseFeature.treehouseHeld(solo), HELD);
    assert.equal(treehouseFeature.treehouseHeld(streetEngine({ mode: 'multiplayer' })), null, 'never answered online');
    const mp = streetEngine({ mode: 'multiplayer' });
    treehouseFeature.restore({ v: 2, held: HELD }, mp);
    assert.equal(treehouseFeature.save(), undefined, 'an online save has no treehouse');
  });
});

describe('the solo-only gate: online never sees the quarter, its signpost or a treehouse', () => {
  it('the QA links answer nothing online, whatever they say', () => {
    assert.equal(treehouseQaAsk('treehouse', 'solo'), 'grant');
    assert.equal(treehouseQaAsk('treehouse-inside'), 'inside');
    assert.equal(treehouseQaAsk('treehouse-furnished'), 'furnished');
    assert.equal(treehouseQaAsk('treehouse-quarter'), 'quarter');
    assert.equal(treehouseQaAsk('treehouse-sale'), 'quarter');
    assert.equal(treehouseQaAsk('treehouse-clear'), 'clear');
    assert.equal(treehouseQaAsk('roofs'), null);
    for (const q of ['treehouse', 'treehouse-inside', 'treehouse-furnished', 'treehouse-quarter', 'treehouse-sale', 'treehouse-clear']) {
      assert.equal(treehouseQaAsk(q, 'multiplayer'), null, q);
      assert.equal(expandQaTreehouse(`?qa=${q}`, { mode: 'multiplayer' }), `?qa=${q}`, `${q}: online the link is left as it is`);
    }
    assert.equal(expandQaTreehouse('?qa=treehouse', { mode: 'solo' }), '?qa=treehouse&homedemo=owned&questoffer=off');
    assert.equal(expandQaTreehouse('?qa=treehouse-quarter', { mode: 'solo' }), '?qa=treehouse-quarter&homedemo=owned&questoffer=off');
    assert.equal(expandQaTreehouse('?qa=treehouse&homedemo=interior', { mode: 'solo' }), '?qa=treehouse&homedemo=interior&questoffer=off', "the link's own settings win");
    assert.equal(expandQaTreehouse('?qa=roofs', { mode: 'solo' }), '?qa=roofs');
  });

  it('the quarter is in no street index, no quarter list and no street file: only the solo feature registers it', () => {
    assert.ok(!QUARTERS.some((q) => q.tsid === TREEHOUSE_QUARTER.tsid || q.label === TREEHOUSE_QUARTER.label), 'not a server quarter');
    const index = readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8');
    assert.ok(!index.includes(TREEHOUSE_QUARTER.tsid.slice(1)) && !index.includes(TREEHOUSE_QUARTER.label), 'not in the street index');
    assert.ok(!readFileSync(join(root, 'public/assets/streets/GLIF37ASJFE1AVQ.json'), 'utf8').includes(TREEHOUSE_QUARTER.tsid.slice(1)), "Doon Way's file has no signpost to it");
    assert.equal(STREET_INDEX.streets[TREEHOUSE_QUARTER.tsid], undefined, 'not a street before the feature registers it');
  });

  it('online, ?qa=treehouse registers no quarter, adds no signpost, grants and draws nothing, and a trip there goes to Doon Way', async () => {
    const mp = streetEngine({ mode: 'multiplayer', qa: 'treehouse' });
    treehouseFeature.init(mp);
    treehouseFeature.restore({ v: 2, held: HELD }, mp);
    let fetched = 0;
    let registered = 0;
    assert.equal(await treehouseFeature.bootStreets(mp, { fetchImpl: async () => { fetched += 1; return { ok: true, json: async () => QUARTER }; }, register: () => { registered += 1; } }), false);
    assert.equal(fetched + registered, 0, 'not even fetched');
    for (let t = 0; t < 20; t += 1) treehouseFeature.onTick(16, 1e6 + t * 5000, mp);
    await settle();
    const doon = doonCopy();
    treehouseFeature.prepareStreet(doon, mp);
    assert.ok(!doon.signposts.some((s) => s.id === 'signpost_treehouses'), 'no signpost online');
    mp.street = QUARTER;
    treehouseFeature.onStreetEnter(QUARTER, mp);
    await settle();
    assert.equal(treehouseFeature.save(), undefined);
    assert.equal(mp.log.saves, 0);
    assert.deepEqual(mp.log.toasts, []);
    assert.deepEqual(mp.log.entered, []);
    assert.equal(doorTarget(mp), undefined, 'no treehouse door online');
    assert.equal(mp.entityLayer.children.length, 0);
    assert.ok(!mp.log.queries.some((q) => /treehouse/i.test(q)), 'no treehouse hook asked');
    assert.equal(mp.log.data.treehouseHeld, '');
    assert.equal(mp.log.data.treehouseQuarter, '');
    assert.deepEqual(treehouseFeature.enterGate(TREEHOUSE_QUARTER.tsid, mp)?.tsid, TREEHOUSE_QUARTER.parent, 'a trip to it lands on Doon Way');
    assert.equal(treehouseFeature.reloadLocation({ tsid: TREEHOUSE_QUARTER.tsid, x: 1, y: 1 }, mp)?.tsid, TREEHOUSE_QUARTER.parent);
    assert.equal(treehouseFeature.enterGate('GLIF37ASJFE1AVQ', mp), null, 'other trips untouched');
  });

  it('online stays shut even after a solo page in the same process opened it', async () => {
    await openQuarter();
    const mp = streetEngine({ mode: 'multiplayer' });
    const doon = doonCopy();
    treehouseFeature.prepareStreet(doon, mp);
    assert.ok(!doon.signposts.some((s) => s.id === 'signpost_treehouses'));
    assert.equal(treehouseFeature.enterGate(TREEHOUSE_QUARTER.tsid, mp)?.tsid, TREEHOUSE_QUARTER.parent);
  });

  it('solo with no treehouse link and none held: no quarter, no signpost', async () => {
    const solo = streetEngine();
    treehouseFeature.init(solo);
    treehouseFeature.restore(undefined, solo);
    assert.equal(await treehouseFeature.bootStreets(solo, { fetchImpl: async () => assert.fail('fetched') }), false);
    const doon = doonCopy();
    treehouseFeature.prepareStreet(doon, solo);
    assert.ok(!doon.signposts.some((s) => s.id === 'signpost_treehouses'));
  });

  it('solo with a link (or a test treehouse held): the quarter a street, Doon Way signposted to it once, the trip allowed', async () => {
    const solo = await openQuarter('treehouse-quarter');
    assert.equal(isDraftStreet(TREEHOUSE_QUARTER.tsid), true);
    assert.equal(solo.log.data.treehouseQuarter, 'ready');
    const doon = doonCopy();
    treehouseFeature.prepareStreet(doon, solo);
    treehouseFeature.prepareStreet(doon, solo);
    const signs = doon.signposts.filter((s) => s.id === 'signpost_treehouses');
    assert.equal(signs.length, 1, 'once');
    assert.equal(signs[0].x, TREEHOUSE_QUARTER.parentSignX);
    assert.equal(signs[0].y, floorYAt(DOON.platforms, TREEHOUSE_QUARTER.parentSignX), "on Doon Way's floor");
    assert.deepEqual(signs[0].connects.map((c) => [c.tsid, c.label]), [[`L${TREEHOUSE_QUARTER.tsid.slice(1)}`, 'Doon Way Treehouses']]);
    // The quarter's way back lands beside that signpost.
    const back = QUARTER.signposts[0].connects[0];
    assert.equal(back.tsid.slice(1), TREEHOUSE_QUARTER.parent.slice(1));
    assert.equal(back.arrive.x + DOON.bounds.l, TREEHOUSE_QUARTER.parentSignX + 90);
    assert.equal(treehouseFeature.enterGate(TREEHOUSE_QUARTER.tsid, solo), null);
    assert.equal(treehouseFeature.reloadLocation({ tsid: TREEHOUSE_QUARTER.tsid, x: 1, y: 1 }, solo), null);
    // Another street gets nothing.
    const other = { ...doonCopy(), tsid: 'GA5101HF7F429V5' };
    treehouseFeature.prepareStreet(other, solo);
    assert.ok(!other.signposts.some((s) => s.id === 'signpost_treehouses'));
  });

  it('online, the home keeps no treehouse room and cannot enter one', async () => {
    const mp = homeEngine({ mode: 'multiplayer' });
    homesFeature.restore({ treehouse: { placed: [] }, treehouseAt: { street: TREEHOUSE_QUARTER.tsid, x: -650, label: 'Doon Way Treehouses' } }, mp);
    assert.equal(homesFeature._state().treeDecor, null);
    assert.equal(homesFeature._state().treeAt, null);
    assert.equal(await homesFeature.enterTreehouse({ street: TREEHOUSE_QUARTER.tsid, x: -650, label: 'Doon Way Treehouses' }, mp), false);
    assert.deepEqual(mp.travels, []);
    assert.notEqual(homesFeature.homeScene('interior', mp)?.tsid, TREEHOUSE_TSID);
  });

  it('no vendor, Realty, price or buy verb: a lot for sale only looks', async () => {
    const solo = await openQuarter('treehouse-quarter');
    solo.street = QUARTER;
    treehouseFeature.onStreetEnter(QUARTER, solo);
    await settle();
    const doors = doorTargets(solo);
    assert.equal(doors.length, TREEHOUSE_QUARTER.lots.length, 'every lot drawn');
    assert.ok(doors.every((d) => !d.state.owned), 'nothing held, all for sale');
    for (const d of doors) assert.deepEqual(treehouseFeature.verbsFor(d, solo).map((v) => v.id), ['treehouse_look']);
    treehouseFeature.runVerb(doors[0], 'treehouse_look', solo);
    assert.equal(treehouseFeature.save(), undefined, 'looking holds nothing');
    assert.equal(GLITCH_TREEHOUSE_COST, 4000, "Glitch's price, kept as a fact; nothing here charges it");
    const src = ['public/js/treehouse.js', 'public/js/treehouse-quarter.js', 'public/js/features/treehouse-feature.js'].map((p) => readFileSync(join(root, p), 'utf8')).join('\n');
    assert.ok(!/currants\s*[-+]?=|spendCurrants|realty|familiar/i.test(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), 'no price or seller in the code');
  });
});

describe('Doon Way Treehouses: lots up in the pines', () => {
  it('the built street is current (tools/build-treehouse-quarter.mjs)', () => {
    assert.equal(buildTreehouseQuarter(), readFileSync(join(root, 'public', TREEHOUSE_QUARTER.file), 'utf8'));
    assert.deepEqual(treehouseQuarterStreet(doonCopy()), QUARTER);
  });

  it('the hanging styles are door decos with For Sale twins; 5 to 9 lots numbered x5, the test lot among them', () => {
    assert.equal(Object.keys(TREEHOUSE_STYLES).length, 9);
    for (const [id, st] of Object.entries(TREEHOUSE_STYLES)) {
      assert.ok(manifest.has(st.sprite), `${st.sprite} drawn`);
      assert.ok(DOOR_SALE_ART[st.sprite], `${st.sprite} has its For Sale twin`);
      assert.match(id, /^gf0[1-9]$/);
    }
    const lots = QUARTER.treehouses.lots;
    assert.ok(lots.length >= 5 && lots.length <= 9, `${lots.length} lots`);
    assert.deepEqual(lots.map((l) => l.lot), TREEHOUSE_QUARTER.lots.map((l) => l.lot));
    lots.forEach((l, i) => {
      assert.equal(l.lot % 10, 5, 'numbered x5');
      if (i) assert.ok(l.lot > lots[i - 1].lot && l.x > lots[i - 1].x + 500, 'in order, apart');
      assert.ok(HANG_ART[l.style], `${l.style} hangs`);
      assert.equal(l.sprite, TREEHOUSE_STYLES[l.style].sprite);
      assert.ok(l.x - l.w / 2 > QUARTER.bounds.l + 300 && l.x + l.w / 2 < QUARTER.bounds.r - 300, 'clear of the ends');
    });
    assert.ok(lots.some((l) => l.lot === HELD.lot && l.style === HELD.style), 'the test lot');
    for (const d of QUARTER.layers.flatMap((l) => l.decos)) assert.ok(manifest.has(d.sprite), `${d.sprite} drawn`);
  });

  it('yours plain with Enter, the rest For Sale; Enter goes in with the porch as the way back', async () => {
    const solo = await openQuarter();
    treehouseFeature.restore({ v: 2, held: HELD }, solo);
    const entered = [];
    solo.query = (hook, arg) => { solo.log.queries.push(hook); if (hook === 'enterTreehouse') entered.push(arg); return hook === 'enterTreehouse'; };
    solo.street = QUARTER;
    treehouseFeature.onStreetEnter(QUARTER, solo);
    await settle();
    const doors = doorTargets(solo);
    assert.equal(doors.length, QUARTER.treehouses.lots.length);
    const mine = doors.filter((d) => d.state.owned);
    assert.deepEqual(mine.map((d) => d.state.lot), [HELD.lot]);
    assert.equal(mine[0].sprite.label, 'treehouse-door');
    assert.ok(doors.filter((d) => !d.state.owned).every((d) => d.sprite.label === 'treehouse-door-sale' && /^11\d5 Doon Way Treehouses$/.test(d.label)));
    assert.equal(solo.log.data.treehouseDoor, 'owned');
    assert.equal(solo.log.data.treehouseLots, '1105,1115,1125*,1135,1145,1155,1165');
    assert.deepEqual(treehouseFeature.verbsFor(mine[0], solo).map((v) => v.id), ['treehouse_enter']);
    treehouseFeature.runVerb(mine[0], 'treehouse_enter', solo);
    const lot = QUARTER.treehouses.lots.find((l) => l.lot === HELD.lot);
    assert.deepEqual(entered, [{ street: TREEHOUSE_QUARTER.tsid, x: lot.door.x, label: 'Doon Way Treehouses' }]);
    // Doon Way itself: no treehouse door any more (round 1's on its floor is gone).
    solo.street = DOON;
    treehouseFeature.onStreetEnter(DOON, solo);
    await settle();
    assert.equal(doorTargets(solo).length, 0);
  });

  it('each door opens onto its porch, high in its pine: a walk line along the boards, the house over it', () => {
    for (const l of QUARTER.treehouses.lots) {
      const porch = QUARTER.platforms.filter((p) => p.id.startsWith(`plat_treehouse_${l.lot}_`));
      assert.ok(porch.length >= 5, `${l.lot}: a porch`);
      const deck = floorYAt(porch, l.door.x);
      assert.ok(Number.isFinite(deck) && Math.abs(deck - l.door.y) <= 12, `${l.lot}: the door's foot on the porch (${deck} vs ${l.door.y})`);
      assert.ok(l.floorY - deck >= PORCH_RISE - 60, `${l.lot}: ${l.floorY - deck} px up`);
      const spot = lotDoorSpot(QUARTER, l.lot);
      assert.ok(Math.abs(floorYAt(porch, spot.spawnX + QUARTER.bounds.l) - (spot.spawnY + QUARTER.bounds.t)) <= 12, `${l.lot}: QA lands on the porch`);
      const pine = QUARTER.layers.find((x) => x.name === 'middleground' || x.id === 'middleground').decos.find((d) => d.id === `treehouse_pine_${l.lot}`);
      assert.ok(pine && pine.h > l.floorY - deck, `${l.lot}: its pine taller than the porch is high`);
    }
  });

  it('walk off a porch and you drop to the forest floor; the vine takes you back up onto it', () => {
    const floors = QUARTER.platforms.filter((p) => !p.id.startsWith('plat_treehouse_'));
    for (const l of QUARTER.treehouses.lots) {
      const porch = QUARTER.platforms.filter((p) => p.id.startsWith(`plat_treehouse_${l.lot}_`));
      const xs = porch.flatMap((p) => [p.x1, p.x2]);
      const [lo, hi] = [Math.min(...xs), Math.max(...xs)];
      for (const x of [lo - 20, hi + 20]) {
        // Nothing to stand on past either end until the forest floor.
        const under = QUARTER.platforms.filter((p) => x >= Math.min(p.x1, p.x2) && x <= Math.max(p.x1, p.x2));
        assert.ok(under.length && under.every((p) => !p.id.startsWith('plat_treehouse_')), `${l.lot} at ${x}: only the floor under`);
        assert.ok(Number.isFinite(floorYAt(floors, x)), `${l.lot}: a floor to land on`);
      }
      const ladder = QUARTER.ladders.find((d) => d.id === `ladder_treehouse_${l.lot}`);
      assert.ok(ladder && ladder.x > lo && ladder.x < hi, `${l.lot}: the vine under the porch`);
      assert.ok(Math.abs(ladder.y - floorYAt(floors, ladder.x)) <= 4, `${l.lot}: the vine from the floor`);
      const top = ladder.y - ladder.h;
      assert.ok(Number.isFinite(ladderTopDeck(QUARTER.platforms, ladder.x, top + 4, ladder.y)), `${l.lot}: off the vine's top onto the porch`);
      assert.ok(QUARTER.layers.flatMap((x) => x.decos).some((d) => d.id?.startsWith(`treehouse_vine_${l.lot}`)), `${l.lot}: the vine drawn`);
    }
  });

  it('?qa=treehouse grants the test lot, saves, registers the quarter and takes you onto its porch', async () => {
    const solo = streetEngine({ qa: 'treehouse' });
    solo.street = { ...DOON, tsid: 'GA5101HF7F429V5' };
    treehouseFeature.init(solo);
    treehouseFeature.restore(undefined, solo);
    treehouseFeature.onTick(16, 1000, solo);
    assert.equal(solo.log.saves, 1);
    assert.ok(solo.log.queries.includes('treehouseFurnish'));
    for (let i = 0; i < 20 && solo.log.data.treehouseQuarter !== 'ready'; i += 1) await new Promise((r) => setTimeout(r, 5));
    treehouseFeature.onTick(16, 2000, solo);
    assert.deepEqual(solo.log.entered, [[TREEHOUSE_QUARTER.tsid, lotDoorSpot(QUARTER, HELD.lot)]]);
    solo.street = QUARTER;
    treehouseFeature.onStreetEnter(QUARTER, solo);
    await settle();
    treehouseFeature.onTick(16, 5000, solo);
    assert.equal(solo.log.data.treehouseQa, 'grant:done');
  });

  it('?qa=treehouse-quarter grants nothing and takes you to Doon Way by its signpost', async () => {
    const solo = streetEngine({ qa: 'treehouse-quarter' });
    solo.street = { ...DOON, tsid: 'GA5101HF7F429V5' };
    treehouseFeature.init(solo);
    treehouseFeature.restore(undefined, solo);
    treehouseFeature.onTick(16, 1000, solo);
    for (let i = 0; i < 20 && solo.log.data.treehouseQuarter !== 'ready'; i += 1) await new Promise((r) => setTimeout(r, 5));
    treehouseFeature.onTick(16, 2000, solo);
    assert.equal(solo.log.saves, 0);
    assert.deepEqual(solo.log.entered.map((e) => e[0]), [TREEHOUSE_QUARTER.parent]);
    assert.equal(solo.log.entered[0][1].spawnX + DOON.bounds.l, TREEHOUSE_QUARTER.parentSignX + 90);
    solo.street = DOON;
    treehouseFeature.onTick(16, 4000, solo);
    assert.equal(solo.log.data.treehouseQa, 'quarter:done');
  });
});

describe('the room: walk lines, walls, the door out and furniture', () => {
  it('one deck at the house floor, walk limits inside the art, furniture between them', () => {
    const lines = treehouseFloorLines(INTERIOR.floorY);
    assert.deepEqual(lines.filter((l) => !l.id.startsWith('treehouse-back-ledge-')).map((l) => [l.id, l.x1, l.y1, l.x2, l.y2]), [['home-floor', 0, 620, TREEHOUSE.width, 620]]);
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

  it("past the art's straight right end: its own columns drawn on, the sky behind past them", async () => {
    assert.equal(await homesFeature.enterTreehouse({ street: TREEHOUSE_QUARTER.tsid, x: -650, label: 'Doon Way Treehouses' }, homeEngine()), true);
    const scene = homesFeature.homeScene('interior', homeEngine());
    const edges = scene.background.edges;
    assert.deepEqual(edges.map((e) => e.label), ['treehouse-room-edge', 'treehouse-room-edge-low']);
    assert.equal(edges[0].x, TREEHOUSE.artW - 1);
    assert.ok(edges[1].x < TREEHOUSE.artW - 80 && edges[1].zIndex < scene.background.art.zIndex, 'the low strip behind the curved underside');
    assert.ok(TREEHOUSE.edge.w >= 760, 'wider than the drawer and a wide window can show');
    assert.ok(TREEHOUSE.sky.x1 >= TREEHOUSE.artW + TREEHOUSE.edge.w, 'sky behind it all');
  });

  it('a home place of its own: its tsid, the interior scene, its door out, and the save keeps where you are', async () => {
    assert.equal(HOME_TREEHOUSE_TSID, TREEHOUSE_TSID);
    assert.equal(isHomePlaceTsid(TREEHOUSE_TSID), true);
    assert.equal(homePlaceOf({ owned: true, inHome: true }, { tsid: TREEHOUSE_TSID }), 'treehouse');
    const at = { street: TREEHOUSE_QUARTER.tsid, x: -650, label: 'Doon Way Treehouses' };
    assert.deepEqual(normalizeTreehouseAt({ ...at, label: 'Doon\u0000 Way Treehouses' }), at);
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

describe('the open back (round 3): out past the round door, off the ledge, down under your lot', () => {
  const AT = { street: TREEHOUSE_QUARTER.tsid, x: -650, label: 'Doon Way Treehouses' };
  const B = TREEHOUSE.back;

  it("a ledge of the porches' branch boards past the round door, nothing under its ragged end; the walls hold only the front", async () => {
    const L = treehouseLedge(620);
    const ledge = treehouseFloorLines(620).filter((l) => l.id.startsWith('treehouse-back-ledge-'));
    assert.equal(L.sprite, 'platform_branch_boards_01_g1', "the quarter porches' boards (round 4: \"Use the branch boards\")");
    assert.ok(manifest.has(L.sprite));
    assert.equal(ledge[0].x1, L.endX);
    assert.ok(L.endX < B.wallX - 250, 'well out past the round wall');
    assert.deepEqual([ledge.at(-1).x2, ledge.at(-1).y2], [0, 620], "joins the deck's floor at its end");
    for (let i = 1; i < ledge.length; i += 1) assert.equal(ledge[i].x1, ledge[i - 1].x2, 'one walk line, no gaps');
    for (const l of ledge) assert.ok(Math.abs(l.y2 - l.y1) <= 0.9 * Math.abs(l.x2 - l.x1), `${l.id}: walkable`);
    assert.ok(L.x - L.w / 2 < L.endX && L.x + L.w / 2 > 0, 'the boards drawn under the whole line');
    assert.equal(treehouseLedgeY(B.stepX), Math.round(treehouseLedgeY(B.stepX)), 'a height where the round door steps you out');
    assert.equal(treehouseLedgeY(L.endX - 1), null);
    assert.equal(treehouseOutside({ x: B.wallX - 1, y: 620 }), true);
    assert.equal(treehouseOutside({ x: TREEHOUSE.walkLeft, y: 620 }), false);
    assert.equal(treehouseCameraLeft({ x: 600, y: 620 }), 0, 'inside: the room framed as before');
    assert.equal(treehouseCameraLeft({ x: L.endX, y: 620 }), B.air.left, 'out there: the open air');
    assert.equal(fallenOffTreehouse({ x: L.endX - 50, y: B.air.handoffY - 1 }), false);
    assert.equal(fallenOffTreehouse({ x: L.endX - 50, y: B.air.handoffY }), true);
    assert.equal(fallenOffTreehouse({ x: 600, y: 5000 }), false, 'never from inside');
    assert.ok(B.air.handoffY > 620 + 200, 'a fall you see first');
    assert.equal(await homesFeature.enterTreehouse(AT, homeEngine()), true);
    const bg = homesFeature.homeScene('interior', homeEngine()).background;
    assert.equal(bg.room.backOpen, true);
    assert.equal(bg.worldLeft, B.air.left);
    assert.equal(bg.worldH, TREEHOUSE.height + B.air.depth);
    assert.equal(bg.cameraLeftFor({ x: 600, y: 620 }), 0);
    assert.equal(bg.sourceWorldH, TREEHOUSE.height, 'inside: the room bottom');
    assert.equal(bg.cameraLeftFor({ x: B.stepX, y: 620 }), B.air.left);
    assert.equal(bg.sourceWorldH, undefined, 'out there: down past the room');
    const end = bg.platformsScreen.filter((l) => Math.min(l.x1, l.x2) <= L.endX - 10 && Math.max(l.x1, l.x2) >= L.endX - 10);
    assert.deepEqual(end, [], 'nothing to stand on past the ledge');
    assert.equal(bg.ledge.label, 'treehouse-back-ledge');
    assert.deepEqual([bg.ledge.x, bg.ledge.y], [L.x, L.y], 'the boards where the walk line is');
    assert.ok(bg.ledge.zIndex < bg.art.zIndex, "behind the room: the deck's end in front");
  });

  it('both doors answer Enter from where you stand by them: the round one out onto the ledge, the other Leave', async () => {
    assert.equal(await homesFeature.enterTreehouse(AT, homeEngine()), true);
    const hx = homeEngine();
    hx.player = { x: TREEHOUSE.walkLeft, y: 620, vx: 0, vy: 0 };
    const scene = homesFeature.homeScene('interior', hx);
    const t = scene.spawnTargets();
    // In reach (game.js nearestInteractable(100)) from the walk line's ends, feet on the deck.
    assert.ok(Math.abs(t.backDoor.sprite.x - TREEHOUSE.walkLeft) < 100 && Math.abs(t.backDoor.sprite.y - 620) <= 10, 'the round door by the left end');
    assert.ok(Math.abs(t.door.sprite.x - TREEHOUSE.walkRight) < 100 && Math.abs(t.door.sprite.y - 620) <= 10, 'the door out by the right end');
    assert.ok(Math.abs(t.backDoor.sprite.x - 68) < 60, "over the art's round door (x 20-115)");
    assert.deepEqual(homesFeature.verbsFor(t.backDoor, hx).map((v) => v.id), ['treehouse_back']);
    assert.equal(homesFeature.runVerb(t.backDoor, 'treehouse_back', hx), true);
    assert.equal(hx.player.x, B.stepX);
    assert.equal(hx.player.y, treehouseLedgeY(B.stepX), 'on the boards');
    assert.equal(treehouseOutside(hx.player), true, 'out on the ledge');
    assert.deepEqual(hx.travels, [], 'not a trip: the ledge is part of the room');
    assert.deepEqual(homesFeature.verbsFor(t.door, hx).map((v) => v.id), ['treehouse_leave']);
  });

  it('the landing: the forest floor of Doon Way Treehouses under your lot, solo only', async () => {
    const solo = await openQuarter();
    assert.equal(treehouseFeature.treehouseJumpLanding(solo), null, 'nothing held');
    treehouseFeature.restore({ v: 2, held: HELD }, solo);
    const land = treehouseFeature.treehouseJumpLanding(solo);
    const lot = QUARTER.treehouses.lots.find((l) => l.lot === HELD.lot);
    assert.equal(land.tsid, TREEHOUSE_QUARTER.tsid);
    assert.equal(land.x + QUARTER.bounds.l, lot.x, 'under your house');
    assert.equal(land.y + QUARTER.bounds.t, floorYAt(QUARTER.platforms.filter((p) => !p.id.startsWith('plat_treehouse_')), lot.x), 'on the floor, not the porch');
    assert.ok(land.y + QUARTER.bounds.t > lot.door.y + 300, 'well below the porch');
    assert.equal(treehouseFeature.treehouseJumpLanding(streetEngine({ mode: 'multiplayer' })), null, 'online: none');
  });

  /** The balcony jump's engine, in your treehouse (features/balcony-jump-feature.js). */
  function jumpEngine(landing) {
    const log = { data: {}, enters: [], gates: [], sounds: [], toasts: [], activity: [] };
    const engine = {
      log,
      mode: 'solo',
      player: { x: treehouseLedge().endX - 60, y: B.air.handoffY + 5, vx: -2, vy: 4, onGround: false },
      streetTsid: TREEHOUSE_TSID,
      inTree: true,
      param: () => null,
      setData: (k, v) => { log.data[k] = v; },
      toast: (t) => log.toasts.push(t),
      pushActivity: (t) => log.activity.push(t),
      save() {},
      snapCamera() {},
      playSound: (k) => log.sounds.push(k),
      playEmotion() {},
      travelGate: (tsid, meta) => { log.gates.push([tsid, meta]); return { ok: true }; },
      enter: async (tsid, opts) => { log.enters.push([tsid, opts]); engine.streetTsid = tsid; engine.inTree = false; return true; },
      query: (hook) => {
        if (hook === 'treehouseHere') return engine.inTree ? AT : null;
        if (hook === 'treehouseJumpLanding') return landing;
        return null;
      },
    };
    return engine;
  }

  it("off the ledge, the apartment balcony's hand-over drops you onto the quarter under your lot", async () => {
    _resetBalconyJump();
    const landing = { tsid: TREEHOUSE_QUARTER.tsid, label: 'Doon Way Treehouses', x: 2400, y: 960 };
    const e = jumpEngine(landing);
    e.player.y = B.air.handoffY - 40;
    balconyJumpFeature.onTick(16, 0, e);
    assert.equal(e.log.data.balconyJump, 'falling-air', 'falling, not yet handed over');
    assert.deepEqual(e.log.enters, []);
    e.player.y = B.air.handoffY + 5;
    balconyJumpFeature.onTick(16, 16, e);
    for (let i = 0; i < 50 && !e.log.enters.length; i += 1) await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(e.log.enters, [[TREEHOUSE_QUARTER.tsid, { spawnX: 2400, spawnY: 960 - BALCONY_JUMP.drop }]]);
    assert.deepEqual(e.log.gates.map((g) => g[0]), [TREEHOUSE_QUARTER.tsid], 'the usual blocks asked, as a door out');
    await settle();
    balconyJumpFeature.onStreetEnter({ tsid: TREEHOUSE_QUARTER.tsid }, e);
    Object.assign(e.player, { onGround: true, y: 960 });
    balconyJumpFeature.onTick(16, 100, e);
    assert.equal(e.log.data.balconyJump, 'landed');
    assert.ok(e.log.sounds.includes('FOX_BAIT_LAND'), 'no damage: a thump and a happy face');
    _resetBalconyJump();
  });

  it('no landing (online, or the quarter not registered): back on the deck, safe', async () => {
    _resetBalconyJump();
    const e = jumpEngine(null);
    balconyJumpFeature.onTick(16, 0, e);
    for (let i = 0; i < 50 && !String(e.log.data.balconyJump || '').startsWith('refused'); i += 1) await new Promise((r) => setTimeout(r, 5));
    assert.equal(e.log.data.balconyJump, 'refused:noway');
    assert.deepEqual(e.log.enters, []);
    assert.equal(e.player.x, B.safe.x);
    assert.equal(e.player.y, B.safe.y);
    assert.equal(treehouseOutside(e.player), false, 'inside again');
    _resetBalconyJump();
  });
});
