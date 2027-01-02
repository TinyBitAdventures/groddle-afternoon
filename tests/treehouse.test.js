/**
 * The treehouse, the small home (Austin 2026-12-05 solo test; 2026-12-06 online: "Can we add the treehouses
 * to this release?", "Doon Way Treehouses with 7 lots"): bought from today's listing (js/treehouse-listing.js),
 * one each beside a Quarter lot and an apartment, 2,000 currants, 80% back. js/treehouse.js (the room, the door, the save slice, the QA links),
 * features/treehouse-feature.js (the quarter's lots, the QA steps), homes-feature treehouseScene (the
 * room as a home place, furniture through the house's machinery), js/qa-treehouse.js. Round 2 (Austin
 * 2026-12-05: "Shouldn't it be up in the trees?", "Can we walk out of the treehouse and fall down?"):
 * js/treehouse-quarter.js, Doon Way Treehouses, a street of the index signposted from Doon Way.
 *
 * Run: node --test tests/treehouse.test.js
 */
import { homeSaleText } from '../public/js/home-sale.js?v=6590b348';
import { treehouseStoreLadder } from '../public/js/treehouse-store.js?v=f6203f08';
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
  LEGACY_TREEHOUSE_TSID,
  TREEHOUSE_BLOCKS,
  TREEHOUSE_LOTS,
  TREEHOUSE_PRICE,
  TREEHOUSE_QUARTER,
  TREEHOUSE_SLICE_VERSION,
  TREEHOUSE_SPOT,
  TREEHOUSE_STYLES,
  TREEHOUSE_TEXT,
  TREEHOUSE_TSID,
  grantTestTreehouse,
  normalizeTreehouseSlice,
  treehouseCameraLeft,
  treehouseFloorLines,
  treehouseInYard,
  treehouseSteps,
  treehouseYardWalls,
  treehouseLedge,
  treehouseLedgeY,
  treehouseLotName,
  treehouseOutside,
  treehouseQaAsk,
  treehouseQaSpot,
  treehouseSliceSave,
  treehouseWayThere,
  TREEHOUSE_GROUND_YARD,
  setTreehouseGround,
  treehouseEdgePieces,
} = await import('../public/js/treehouse.js?v=9294dde3');
const { HOME_TREEHOUSE_TSID, homePlaceOf, isHomePlaceTsid } = await import('../public/js/homes.js?v=4984e897');
const { treehouseFeature, resetTreehouseForTests, _treehouseOnline, _treehouseStreetForTests, buyTreehouse, sellTreehouse } = await import('../public/js/features/treehouse-feature.js?v=5bd8590a');
const { homesFeature, normalizeTreehouseAt } = await import('../public/js/features/homes-feature.js?v=8e0cbb5e');
const { expandQaTreehouse } = await import('../public/js/qa-treehouse.js?v=ee5132e9');
const { placementRoom, INTERIOR, SEGMENT_W } = await import('../public/js/home-decor.js?v=715632c8');
const { DOOR_SALE_ART } = await import('../public/js/door-sign-art.js?v=e9759562');
const { groundYAt } = await import('../public/js/quarter.js?v=ad7593a3');

const { HANG_ART, PORCH_RISE, floorYAt, lotDoorSpot, treehouseQuarterSignpost, treehouseQuarterStreet } = await import('../public/js/treehouse-quarter.js?v=08ba91d0');
const { buildTreehouseQuarter } = await import('../tools/build-treehouse-quarter.mjs');
const { LISTING_DAY_MS, LISTING_EPOCH_MS, fnv1a, heldKey, isListed, listingDay, listingDayEnds, normalizeListing, treehouseListing } = await import('../public/js/treehouse-listing.js?v=34ac8358');
const { ladderTopDeck } = await import('../public/js/street-model.js?v=f049b36b');
const { HAS_SERVER, serverPath } = await import('../tools/repos.mjs');
const { balconyJumpFeature, _resetBalconyJump } = await import('../public/js/features/balcony-jump-feature.js?v=5496e160');
const { BALCONY_JUMP } = await import('../public/js/balcony-jump.js?v=08b0b73a');
const { QUARTERS } = await import('../public/js/quarter.js?v=ad7593a3');

const DOON = JSON.parse(readFileSync(join(root, 'public/assets/streets/GLIF37ASJFE1AVQ.json'), 'utf8'));
const QUARTER = JSON.parse(readFileSync(join(root, 'public/assets/streets', `${TREEHOUSE_BLOCKS[0].tsid}.json`), 'utf8'));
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

const BLOCK = TREEHOUSE_BLOCKS[0].tsid;
const HELD = { street: BLOCK, lot: 1125, style: 'gf02' };
const doorTargets = (engine) => [...engine.targets].filter((t) => t.classId === 'treehouse_door');
const doorOf = (engine, lot) => doorTargets(engine).find((t) => t.state.lot === lot);
/** The day the tests stand in (a fixed Groddle day, its listing known). */
const NOW = LISTING_EPOCH_MS + 38750 * LISTING_DAY_MS + 1000;
const DAY = listingDay(NOW);
const realNow = Date.now;

/** A solo page on the 1100 block with `currants`, a home street and a dialogue that says yes. */
async function soloBlock({ held = null, currants = 5000, owned = true, block = QUARTER } = {}) {
  const solo = streetEngine();
  solo.pc = { currants };
  solo.updateHud = () => {};
  solo.homeContext = () => ({ inHome: false, owned });
  solo.dialogs = [];
  solo.scriptedDialogue = (o) => { solo.dialogs.push(o); o.onComplete(); };
  solo.query = (hook, ...args) => { solo.log.queries.push([hook, ...args.filter((a) => a !== solo)]); return hook === 'treehouseGiveBack' ? { ok: true } : null; };
  treehouseFeature.init(solo);
  treehouseFeature.restore(held ? { v: 2, held } : undefined, solo);
  solo.street = block;
  treehouseFeature.onStreetEnter(block, solo);
  await settle();
  return solo;
}

/** An online page: a fake realtime client (its handlers, what was sent) and the site's block answer. */
async function onlineBlock({ answer, currants = 5000, me = 7, receipts = true } = {}) {
  const mp = streetEngine({ mode: 'multiplayer' });
  const handlers = {};
  const sent = [];
  const client = { me: { id: me }, on: (k, fn) => { handlers[k] = fn; return () => {}; }, owed: (k, fn) => { handlers[`owed:${k}`] = fn; return () => {}; }, send: (t, body) => { sent.push([t, body]); return true; } };
  mp.pc = { currants };
  mp.updateHud = () => {};
  mp.refreshPack = () => {};
  mp.dialogs = [];
  mp.scriptedDialogue = (o) => { mp.dialogs.push(o); o.onComplete(); };
  mp.query = (hook, ...args) => {
    mp.log.queries.push([hook, ...args.filter((a) => a !== mp)]);
    if (hook === 'realtimeClient') return client;
    if (hook === 'ledgerReceipt') return receipts;
    if (hook === 'treehouseGiveBack') return { ok: true };
    return null;
  };
  const looks = [];
  treehouseFeature.init(mp);
  treehouseFeature.restore(undefined, mp);
  const o = _treehouseOnline(mp);
  o.account = { quarter: async (street) => { looks.push(street); return typeof answer === 'function' ? answer() : answer; }, quarterLook: async (change) => { looks.push(change); return { status: 'saved' }; } };
  mp.street = QUARTER;
  treehouseFeature.onStreetEnter(QUARTER, mp);
  await settle();
  await settle();
  return {
    mp, handlers, sent, looks,
    deliver: async (kind, msg) => { handlers[`msg:${kind}`]?.({ t: kind, ...msg }); await settle(); await settle(); },
    // R3: a settled claim or sale comes owed (an oid), to the owed handlers only (js/realtime-client.js takeOwed).
    deliverOwed: async (kind, msg) => { handlers[`owed:${kind}`]?.({ t: kind, oid: `${kind}:${msg.op}`, ...msg }); await settle(); await settle(); },
  };
}

describe('the save slice: versioned, one treehouse, what it cost and the day it was bought', () => {
  it('a grant holds the test lot of Doon Way Treehouses, once', () => {
    const res = grantTestTreehouse(null);
    assert.equal(res.ok, true);
    assert.deepEqual(res.slice, { v: TREEHOUSE_SLICE_VERSION, held: { ...HELD, qa: true } });
    assert.equal(TREEHOUSE_SLICE_VERSION, 2);
    assert.equal(grantTestTreehouse(res.slice).ok, false, 'one treehouse');
    assert.deepEqual(normalizeTreehouseSlice(JSON.parse(JSON.stringify(treehouseSliceSave(res.slice)))), res.slice, 'reads back');
  });

  it('nothing held saves nothing; a bad row reads as nothing held; rounds 1 and 2 move to the 1100 block', () => {
    assert.equal(treehouseSliceSave(normalizeTreehouseSlice(null)), undefined);
    for (const held of [{ ...HELD, street: 'GLIF37ASJFE1AVQ' }, { ...HELD, lot: 1120 }, { ...HELD, lot: 'x' }, { ...HELD, street: 'GTRDW1200BLOCK1' }]) {
      assert.equal(normalizeTreehouseSlice({ v: 2, held }).held, null, JSON.stringify(held));
    }
    // The lot's own style wins (each lot stands as one treehouse).
    assert.equal(normalizeTreehouseSlice({ v: 2, held: { ...HELD, style: 'gf06' } }).held.style, 'gf02');
    assert.deepEqual(normalizeTreehouseSlice({ v: 1, held: { street: 'GLIF37ASJFE1AVQ', x: 760, style: 'gf07', qa: true } }), { v: 2, held: { ...HELD, qa: true } });
    assert.deepEqual(normalizeTreehouseSlice({ v: 2, held: { ...HELD, street: LEGACY_TREEHOUSE_TSID } }).held, HELD, "round 2's one street is the 1100 block");
    // What it cost, the day bought and the hidden name ride along; nonsense is dropped.
    const full = { ...HELD, paid: 2000, day: DAY, showName: false };
    assert.deepEqual(normalizeTreehouseSlice({ v: 2, held: full }).held, full);
    assert.deepEqual(normalizeTreehouseSlice({ v: 9, held: { ...HELD, paid: -5, day: 'x', showName: 'no', extra: 1 } }).held, HELD);
  });

  it('the feature saves it and restores it in both modes; a test treehouse never goes online', () => {
    const solo = streetEngine();
    treehouseFeature.restore({ v: 2, held: { ...HELD, paid: 2000 } }, solo);
    assert.deepEqual(treehouseFeature.save(), { v: 2, held: { ...HELD, paid: 2000 } });
    const mp = streetEngine({ mode: 'multiplayer' });
    treehouseFeature.restore({ v: 2, held: { ...HELD, paid: 2000 } }, mp);
    assert.deepEqual(treehouseFeature.treehouseHeld(mp), { ...HELD, paid: 2000 }, 'online the save is a cache of the site');
    treehouseFeature.restore({ v: 2, held: { ...HELD, qa: true } }, mp);
    assert.equal(treehouseFeature.treehouseHeld(mp), null);
  });
});

describe('Doon Way Treehouses: three blocks of seven lots in a row, streets of the index (the 1100 as it was)', () => {
  it('the built blocks are current (tools/build-treehouse-quarter.mjs) and in the street index, never in the Quarters', () => {
    const files = buildTreehouseQuarter();
    for (const [f, text] of Object.entries(files)) assert.equal(text, readFileSync(join(root, 'public/assets/streets', f), 'utf8'), f);
    assert.deepEqual(treehouseQuarterStreet({ ...doonCopy(), signposts: DOON.signposts.filter((s) => s.id !== 'signpost_treehouses') }, TREEHOUSE_BLOCKS[0]), QUARTER);
    // Austin 2026-12-06: "Doon Way Treehouses with 7 lots"; 2026-12-07: "Maybe 2 more blocks of 7 each?"; 2026-12-30 (dec-30-evening-check): a fourth.
    assert.deepEqual(TREEHOUSE_QUARTER.blocks.map((b) => [b.tsid, b.x, b.y, b.lots.length]), [['GTRDW1100BLOCK1', 1, 1, 7], ['GTRDW1200BLOCK1', 1, 2, 7], ['GTRDW1300BLOCK1', 1, 3, 7], ['GTRDW1400BLOCK1', 1, 4, 7]]);
    // Lane treeq: Doon Way's four blocks first, then Pasha's Place's, Fairgower Lane's, Tii Street's four (#1687, W316) and Vuos Bosca's.
    assert.deepEqual(TREEHOUSE_BLOCKS.slice(0, 4), TREEHOUSE_QUARTER.blocks);
    assert.equal(TREEHOUSE_LOTS.length, 28 + 28 + 14 + 12 + 14 + 7);
    assert.equal(BLOCK, 'GTRDW1100BLOCK1');
    const index = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8'));
    for (const b of TREEHOUSE_BLOCKS) assert.equal(index.streets[b.tsid].file, `assets/streets/${b.tsid}.json`);
    assert.ok(!QUARTERS.some((q) => q.label === TREEHOUSE_QUARTER.label), 'not one of the Quarters');
  });

  it("its `quarter` is the site's and the realtime server's: kind treehouse, 2,000 currants, the seven lots", () => {
    assert.equal(TREEHOUSE_PRICE, 2000);
    assert.equal(GLITCH_TREEHOUSE_COST, 4000, "Glitch's price, a fact; ours is half");
    assert.equal(QUARTER.quarter.style, 'treehouse');
    assert.equal(QUARTER.quarter.price, TREEHOUSE_PRICE);
    assert.deepEqual(QUARTER.quarter.lots.map((l) => [l.lot, l.style]), [[1105, 'gf01'], [1115, 'gf04'], [1125, 'gf02'], [1135, 'gf05'], [1145, 'gf03'], [1155, 'gf06'], [1165, 'gf01']], 'the 1100 block unchanged');
    assert.deepEqual(TREEHOUSE_LOTS.filter((l) => l.street === BLOCK).map((l) => [l.street, l.lot]), QUARTER.quarter.lots.map((l) => [BLOCK, l.lot]));
    // Three blocks: the way there names the block (its place on the signpost's list).
    assert.equal(treehouseWayThere(BLOCK, 1125), 'Doon Way Treehouses, 1st block, the third tree from the signpost');
    assert.equal(treehouseWayThere('GTRDW1300BLOCK1', 1365), 'Doon Way Treehouses, 3rd block, the seventh tree from the signpost');
    assert.equal(treehouseWayThere(BLOCK, 1120), null);
  });

  it("Doon Way's QUARTER signpost to it is in Doon Way's own file, once; the block's way back lands beside it", () => {
    const signs = DOON.signposts.filter((s) => s.id === 'signpost_treehouses');
    assert.equal(signs.length, 1);
    assert.deepEqual(signs[0], treehouseQuarterSignpost({ ...DOON, signposts: DOON.signposts.filter((s) => s.id !== 'signpost_treehouses') }), 'as built');
    assert.equal(signs[0].x, TREEHOUSE_QUARTER.parentSignX);
    assert.equal(signs[0].y, floorYAt(DOON.platforms, TREEHOUSE_QUARTER.parentSignX), "on Doon Way's floor");
    assert.deepEqual(signs[0].quarter, { style: 'normal', label: 'Doon Way Treehouses', cols: 1, rows: 4 });
    assert.deepEqual(signs[0].connects.map((c) => [c.tsid, c.label]), [1100, 1200, 1300, 1400].map((n) => [`LTRDW${n}BLOCK1`, `Doon Way Treehouses, ${n} block`]));
    assert.equal(signs[0].connects[0].arrive.x + DOON.bounds.l, QUARTER.signposts[0].x + 110, "by the block's own signpost");
    assert.equal(DOON.stats.signpostCount, DOON.signposts.length);
    const back = QUARTER.signposts[0].connects.at(-1);
    assert.equal(back.tsid.slice(1), TREEHOUSE_QUARTER.parent.slice(1));
    assert.equal(back.arrive.x + DOON.bounds.l, TREEHOUSE_QUARTER.parentSignX + 90);
    // Round 2's street goes to the 1100 block.
    assert.equal(treehouseFeature.enterGate(LEGACY_TREEHOUSE_TSID)?.tsid, BLOCK);
    assert.equal(treehouseFeature.reloadLocation({ tsid: LEGACY_TREEHOUSE_TSID, x: 1, y: 2 })?.tsid, BLOCK);
    assert.equal(treehouseFeature.enterGate(BLOCK), null);
  });

  it('the hanging styles are door decos with For Sale twins; lots numbered x5, apart, clear of the ends', () => {
    assert.equal(Object.keys(TREEHOUSE_STYLES).length, 9);
    for (const [id, st] of Object.entries(TREEHOUSE_STYLES)) {
      assert.ok(manifest.has(st.sprite), `${st.sprite} drawn`);
      assert.ok(DOOR_SALE_ART[st.sprite], `${st.sprite} has its For Sale twin`);
      assert.match(id, /^gf0[1-9]$/);
    }
    const lots = QUARTER.treehouses.lots;
    assert.deepEqual(lots.map((l) => l.lot), TREEHOUSE_LOTS.filter((l) => l.street === BLOCK).map((l) => l.lot));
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
        const under = QUARTER.platforms.filter((p) => x >= Math.min(p.x1, p.x2) && x <= Math.max(p.x1, p.x2));
        assert.ok(under.length && under.every((p) => !p.id.startsWith('plat_treehouse_')), `${l.lot} at ${x}: only the floor under`);
        assert.ok(Number.isFinite(floorYAt(floors, x)), `${l.lot}: a floor to land on`);
      }
      const ladder = QUARTER.ladders.find((d) => d.id === `ladder_treehouse_${l.lot}`);
      assert.ok(ladder && ladder.x > lo && ladder.x < hi, `${l.lot}: the vine under the porch`);
      assert.ok(Math.abs(ladder.y - floorYAt(floors, ladder.x)) <= 4, `${l.lot}: the vine from the floor`);
      assert.ok(Number.isFinite(ladderTopDeck(QUARTER.platforms, ladder.x, ladder.y - ladder.h + 4, ladder.y)), `${l.lot}: off the vine's top onto the porch`);
    }
  });
});

/**
 * The listing vector the realtime server's TestTreehouseListingMatchesTheGamesVector (quarter_treehouses_test.go)
 * holds too, word for word: the three blocks' 21 lots, 1125 bought on day D, 1215 the day before; listed every
 * other lot by street then lot, sold the one bought on D.
 */
const LISTING_VECTOR = Object.freeze({
  day: 40000,
  held: { 'TRDW1100BLOCK1#1125': 40000, 'TRDW1200BLOCK1#1215': 39999 },
  listed: 'GTRDW1100BLOCK1#1105,GTRDW1100BLOCK1#1115,GTRDW1100BLOCK1#1135,GTRDW1100BLOCK1#1145,GTRDW1100BLOCK1#1155,GTRDW1100BLOCK1#1165,'
    + 'GTRDW1200BLOCK1#1205,GTRDW1200BLOCK1#1225,GTRDW1200BLOCK1#1235,GTRDW1200BLOCK1#1245,GTRDW1200BLOCK1#1255,GTRDW1200BLOCK1#1265,'
    + 'GTRDW1300BLOCK1#1305,GTRDW1300BLOCK1#1315,GTRDW1300BLOCK1#1325,GTRDW1300BLOCK1#1335,GTRDW1300BLOCK1#1345,GTRDW1300BLOCK1#1355,GTRDW1300BLOCK1#1365,'
    + 'GTRDW1400BLOCK1#1405,GTRDW1400BLOCK1#1415,GTRDW1400BLOCK1#1425,GTRDW1400BLOCK1#1435,GTRDW1400BLOCK1#1445,GTRDW1400BLOCK1#1455,GTRDW1400BLOCK1#1465',
  sold: 'GTRDW1100BLOCK1#1125',
});

describe('the listing: every treehouse nobody holds is for sale (Austin 2026-12-07: no daily limit)', () => {
  it('FNV-1a 32 as the realtime server has it (the Gazette spot); the day is four real hours', () => {
    assert.equal(fnv1a(''), 2166136261);
    assert.equal(fnv1a('a'), 3826002220);
    assert.equal(fnv1a('groddle-online|12345|GTRDW1100BLOCK1|1105'), 2308024306);
    assert.equal(LISTING_EPOCH_MS, 1238562000000);
    assert.equal(LISTING_DAY_MS, 4 * 3600 * 1000);
    assert.equal(listingDay(LISTING_EPOCH_MS + 3 * LISTING_DAY_MS - 1), 2);
    assert.equal(listingDayEnds(2), LISTING_EPOCH_MS + 3 * LISTING_DAY_MS);
  });

  it('every free lot listed, any day; one held from before is never listed; one bought today shows as sold', () => {
    const a = treehouseListing({ day: DAY });
    // But Pasha's 3100 block's, open to walk round and not for sale yet (Austin 2027-01-01).
    const byStreet = TREEHOUSE_LOTS.filter((l) => l.street !== 'GTRPP3100BLOCK1').sort((x, y) => (x.street < y.street ? -1 : x.street > y.street ? 1 : x.lot - y.lot));
    assert.deepEqual(a.listed, byStreet.map((l) => ({ street: l.street, lot: l.lot })), 'all of them, by street then lot');
    assert.deepEqual(treehouseListing({ day: DAY + 1 }).listed, a.listed, 'no daily pick');
    assert.deepEqual(a.sold, []);
    assert.equal(a.endsAt, listingDayEnds(DAY));
    const first = a.listed[0];
    const sold = treehouseListing({ day: DAY, held: { [heldKey(first.street, first.lot)]: DAY } });
    assert.deepEqual(sold.sold, [first], 'bought today: sold, for the Gazette');
    assert.equal(isListed(sold, first.street, first.lot), false);
    assert.equal(sold.listed.length, a.listed.length - 1);
    const before = treehouseListing({ day: DAY, held: new Map([[heldKey(first.street, first.lot), DAY - 3]]) });
    assert.ok(!before.listed.concat(before.sold).some((l) => l.street === first.street && l.lot === first.lot), 'held from before: neither');
    // The realtime server's message read back, bad rows dropped.
    const msg = normalizeListing({ day: DAY, listed: [{ street: 'LTRDW1100BLOCK1', lot: 1105 }, { street: 'x', lot: 1 }], sold: [{ street: BLOCK, lot: 1115 }], endsIn: 5000 }, NOW);
    assert.deepEqual(msg, { day: DAY, listed: [{ street: BLOCK, lot: 1105 }], sold: [{ street: BLOCK, lot: 1115 }], endsAt: NOW + 5000 });
  });

  it("the realtime server's vector, and its treehouse lots are this game's (data/quarters.json)", { skip: !HAS_SERVER && 'no groddle-afternoon-server clone beside the game' }, () => {
    // The server test's fixture is Doon Way's three blocks (lane treeq: its own data holds all four quarters, below).
    const L = treehouseListing({ day: LISTING_VECTOR.day, held: LISTING_VECTOR.held, lots: TREEHOUSE_LOTS.filter((l) => l.street.startsWith('GTRDW')) });
    const words = (rows) => rows.map((r) => `${r.street}#${r.lot}`).join(',');
    assert.equal(words(L.listed), LISTING_VECTOR.listed);
    assert.equal(words(L.sold), LISTING_VECTOR.sold);
    const go = readFileSync(serverPath('quarter_treehouses_test.go'), 'utf8');
    assert.ok(go.includes(`"${LISTING_VECTOR.listed}"`), 'the server test holds the same listed vector');
    assert.ok(go.includes(`"${LISTING_VECTOR.sold}"`), 'and the same sold');
    const q = JSON.parse(readFileSync(serverPath('data/quarters.json'), 'utf8')).streets;
    const theirs = Object.entries(q).filter(([, b]) => b.kind === 'treehouse').flatMap(([street, b]) => b.lots.map((lot) => `${street}#${lot}`)).sort();
    assert.deepEqual(theirs, TREEHOUSE_LOTS.map((l) => `${l.street}#${l.lot}`).sort(), 'TREEHOUSE_LOTS = the server\'s treehouse lots');
  });
});

describe('buying and selling solo: the familiar offers a listed lot, one treehouse each, 80% back', () => {
  beforeEach(() => { Date.now = () => NOW; });
  after(() => { Date.now = realNow; });

  it('every lot nobody holds carries the For Sale board', async () => {
    const solo = await soloBlock();
    const L = treehouseFeature.treehouseListing(solo);
    assert.equal(L.day, DAY);
    for (const d of doorTargets(solo)) {
      const listed = L.listed.some((l) => l.lot === d.state.lot);
      assert.equal(d.state.sale, listed, `${d.state.lot}`);
      assert.equal(d.sprite.label, listed ? 'treehouse-door-sale' : 'treehouse-door-shut');
      assert.deepEqual(treehouseFeature.verbsFor(d, solo).map((v) => v.id), listed ? ['treehouse_buy', 'treehouse_look'] : ['treehouse_look']);
    }
    assert.equal(solo.log.data.treehouseListing.split('|')[0], `${DAY}:${L.listed.map((l) => l.lot).join(',')}`);
  });

  it('the For Sale board: the familiar asks, the purse pays 2,000, the room furnished; the lot leaves the listing', async () => {
    const solo = await soloBlock();
    const lot = treehouseFeature.treehouseListing(solo).listed[0].lot;
    const door = doorOf(solo, lot);
    treehouseFeature.runVerb(door, 'treehouse_buy', solo);
    assert.equal(solo.dialogs.length, 1);
    assert.equal(solo.dialogs[0].title, 'This location is for sale!');
    assert.equal(solo.dialogs[0].primaryLabel, 'Purchase location for 2,000 currants');
    assert.equal(solo.dialogs[0].cancelLabel, 'Just walk away');
    assert.equal(solo.pc.currants, 3000);
    assert.deepEqual(treehouseFeature.treehouseHeld(solo), { street: BLOCK, lot, style: TREEHOUSE_LOTS.find((l) => l.lot === lot).style, paid: 2000, day: DAY });
    assert.ok(solo.log.queries.some((q) => q[0] === 'treehouseFurnish'));
    await settle();
    assert.ok(treehouseFeature.treehouseListing(solo).sold.some((l) => l.lot === lot), 'sold today');
    assert.equal(doorOf(solo, lot).state.owned, true);
    assert.deepEqual(treehouseFeature.verbsFor(doorOf(solo, lot), solo).map((v) => v.id), ['treehouse_enter', 'treehouse_name', 'treehouse_style', 'treehouse_sell'], '#1123: Sell last (danger), never next to Enter');
    assert.equal(treehouseFeature.verbsFor(doorOf(solo, lot), solo).at(-1).danger, true);
  });

  it('a block that sells none yet (Austin 2027-01-01, Pasha\'s 3100): Coming soon on every door, no For Sale board, no Buy, and a purchase refused', async () => {
    const solo = await soloBlock({ block: JSON.parse(readFileSync(new URL('../public/assets/streets/GTRPP3100BLOCK1.json', import.meta.url), 'utf8')) });
    const doors = doorTargets(solo);
    assert.equal(doors.length, 12);
    for (const d of doors) {
      assert.deepEqual([d.state.sale, d.state.soon, d.subtitle, d.sprite.label], [false, true, 'Coming soon', 'treehouse-door-shut'], `${d.state.lot}`);
      assert.deepEqual(treehouseFeature.verbsFor(d, solo).map((v) => v.id), ['treehouse_look']);
    }
    buyTreehouse(solo, 3134);
    assert.match(solo.log.data.treehouseLast, /^Coming soon\. This treehouse is not for sale yet/);
    assert.equal(solo.pc.currants, 5000);
    assert.equal(solo.dialogs.length, 0);
  });

  it('refused: a second treehouse, too few currants, no home street (every free lot is listed)', async () => {
    const L = treehouseListing({ day: DAY });
    const [a, b] = L.listed.map((l) => l.lot);
    const unlisted = TREEHOUSE_LOTS.filter((l) => l.street === BLOCK).map((l) => l.lot).find((n) => !L.listed.some((l) => l.street === BLOCK && l.lot === n));
    const have = await soloBlock({ held: { street: BLOCK, lot: a, paid: 2000, day: DAY } });
    buyTreehouse(have, b);
    assert.equal(have.log.data.treehouseLast, "This location is for sale. You already own a treehouse, which you'll need to sell before you can buy a new one.");
    assert.equal(unlisted, undefined, 'solo: every free lot is listed (no daily limit)');
    const poor = await soloBlock({ currants: 1999 });
    buyTreehouse(poor, a);
    assert.match(poor.log.data.treehouseLast, /for sale for 2,000 currants \(more than you have right now!\)/);
    // The Groddle Gazette (features/gazette-feature.js): without today's copy, the region to look in.
    const paperless = await soloBlock();
    paperless.query = (hook) => (hook === 'gazetteToday' ? false : hook === 'gazetteHint' ? 'Groddle Meadow' : null);
    buyTreehouse(paperless, a);
    assert.equal(paperless.log.data.treehouseLast, "Buying a treehouse takes a Groddle Gazette. Today's copy blew somewhere into Groddle Meadow.");
    assert.equal(treehouseFeature.treehouseHeld(paperless), null);
    const homeless = await soloBlock({ owned: false });
    buyTreehouse(homeless, a);
    assert.equal(homeless.log.data.treehouseLast, 'You need a home street first.');
    assert.equal(treehouseFeature.treehouseHeld(homeless), null);
    assert.equal(homeless.pc.currants, 5000);
  });

  it('selling back pays 80% of what it cost and packs the room; a test one brings nothing', async () => {
    const solo = await soloBlock({ held: { street: BLOCK, lot: 1125, paid: 2000, day: DAY - 1 } });
    treehouseFeature.runVerb(doorOf(solo, 1125), 'treehouse_sell', solo);
    // #1123: the question names what goes with it (js/home-sale.js), its Sell red and slow to arm.
    assert.equal(solo.dialogs[0].beats[0].text, homeSaleText({ kind: 'treehouse', label: '1125 Doon Way Treehouses', back: 1600 }));
    assert.ok(solo.dialogs[0].beats[0].text.startsWith('Sell 1125 Doon Way Treehouses back for 1,600 currants?<br><br>'));
    assert.deepEqual([solo.dialogs[0].danger, solo.dialogs[0].primaryLabel, solo.dialogs[0].cancelLabel], [true, 'Sell for 1,600 currants', 'Keep it']);
    assert.equal(solo.pc.currants, 6600);
    assert.equal(treehouseFeature.treehouseHeld(solo), null);
    assert.deepEqual(solo.log.queries.filter((q) => q[0] === 'treehouseGiveBack').map((q) => q[1]?.dryRun === true), [true, false]);
    assert.equal(solo.log.data.treehouseLast, 'You sold 1125 Doon Way Treehouses for 1,600 currants.');
    const qa = await soloBlock({ held: { ...HELD, qa: true } });
    sellTreehouse(qa);
    assert.equal(qa.pc.currants, 5000);
    assert.equal(treehouseFeature.treehouseHeld(qa), null);
  });

  it('your name on its door hides and shows (solo: the save keeps it)', async () => {
    const solo = await soloBlock({ held: { street: BLOCK, lot: 1125, paid: 2000 } });
    const door = doorOf(solo, 1125);
    assert.equal(treehouseFeature.verbsFor(door, solo)[1].label, 'Hide my name on the porch');
    treehouseFeature.runVerb(door, 'treehouse_name', solo);
    await settle();
    assert.equal(treehouseFeature.treehouseHeld(solo).showName, false);
    assert.equal(treehouseFeature.verbsFor(door, solo)[1].label, 'Show my name on the porch');
    assert.equal(treehouseFeature.save().held.showName, false);
  });
});

describe('online: the site keeps who holds it, the realtime server lists and sells', () => {
  beforeEach(() => { Date.now = () => NOW; });
  after(() => { Date.now = realNow; });
  const answer = (extra = {}) => ({
    lots: [
      { lot: 1115, owner: { id: 9, name: 'Neighbour' } },
      { lot: 1135, owner: { id: 11, name: '', hidden: true } },
    ],
    held: { lot: null, apartment: null, treehouse: null },
    ...extra,
  });

  it("on the block: the site's owners and the server's listing; others' doors name them unless hidden", async () => {
    const { mp, sent, looks, deliver } = await onlineBlock({ answer: answer() });
    assert.deepEqual(looks, [BLOCK]);
    assert.deepEqual(sent, [['treehouse_listing', {}]]);
    assert.ok(doorTargets(mp).every((d) => !d.state.sale), 'no listing heard yet: nothing for sale');
    await deliver('treehouse_listing', { day: DAY, listed: [{ street: BLOCK, lot: 1105 }], sold: [{ street: BLOCK, lot: 1115 }], endsIn: 60000 });
    assert.equal(mp.log.data.treehouseLots, '1105$,1115@,1125,1135@,1145,1155,1165');
    // #1060: a shown name is the door's hint (and a plank under the porch); "Owned by" only when the label does not name them.
    assert.equal(doorOf(mp, 1115).label, "Neighbour's treehouse");
    assert.equal(doorOf(mp, 1115).subtitle, '');
    assert.equal(doorOf(mp, 1135).subtitle, '', 'a hidden name shows nothing');
    // Someone's door: a knock (or Go inside, which neighbours-mp-feature offers a house key's holder).
    assert.deepEqual(treehouseFeature.verbsFor(doorOf(mp, 1115), mp).map((v) => v.id), ['treehouse_knock']);
    treehouseFeature.runVerb(doorOf(mp, 1115), 'treehouse_knock', mp);
    const visit = mp.log.queries.find((q) => q[0] === 'visitTreehouse');
    assert.deepEqual(visit[1], { owner: { id: 9, name: 'Neighbour', hidden: false }, lot: 1115, street: BLOCK, inside: false, roomNo: 0 });
  });

  it('buying sends quarter_claim; the settled answer moves the purse once and holds the lot', async () => {
    const site = answer();
    const { mp, sent, deliver } = await onlineBlock({ answer: () => site });
    await deliver('treehouse_listing', { day: DAY, listed: [{ street: BLOCK, lot: 1105 }], sold: [], endsIn: 60000 });
    treehouseFeature.runVerb(doorOf(mp, 1105), 'treehouse_buy', mp);
    // The site's word once the ledger has moved (read again after the answer).
    site.held = { lot: null, apartment: null, treehouse: { street: BLOCK, lot: 1105, style: TREEHOUSE_LOTS[0].style, paid: 2000 } };
    site.lots = [...site.lots, { lot: 1105, owner: { id: 7, name: 'Me' } }];
    assert.deepEqual(sent.at(-1), ['quarter_claim', { lot: 1105 }]);
    assert.equal(mp.pc.currants, 5000, 'nothing moves before the answer');
    await deliver('quarter_claimed', { status: 'settled', lot: 1105, currants: 2000, op: 'op1' });
    assert.equal(mp.pc.currants, 3000);
    assert.deepEqual(treehouseFeature.treehouseHeld(mp), { street: BLOCK, lot: 1105, style: TREEHOUSE_LOTS[0].style, paid: 2000, day: DAY });
    assert.equal(mp.log.data.treehouseLast, '1105 Doon Way Treehouses is yours! You paid 2,000 currants.');
    assert.ok(sent.filter((s) => s[0] === 'treehouse_listing').length >= 2, 'the listing asked again');
  });

  it('refusals in the treehouse words: unlisted, have; and the claim never mistaken for a Quarter lot', async () => {
    const { mp, sent, deliver } = await onlineBlock({ answer: answer() });
    await deliver('treehouse_listing', { day: DAY, listed: [{ street: BLOCK, lot: 1105 }], sold: [], endsIn: 60000 });
    buyTreehouse(mp, 1125);
    assert.equal(mp.log.data.treehouseLast, "That treehouse isn't for sale.", 'not in the listing heard (an older server): never even asked');
    assert.ok(!sent.some((s) => s[0] === 'quarter_claim'));
    buyTreehouse(mp, 1105);
    await deliver('quarter_claimed', { status: 'refused', why: 'unlisted', text: 'x' });
    assert.equal(mp.log.data.treehouseLast, "That treehouse isn't for sale.", "an older server's refusal still reads");
    buyTreehouse(mp, 1105);
    await deliver('quarter_claimed', { status: 'refused', why: 'have', text: 'x' });
    assert.match(mp.log.data.treehouseLast, /You already own a treehouse/);
    assert.equal(treehouseFeature.treehouseHeld(mp), null);
    // An answer nobody here asked for is not ours.
    await deliver('quarter_claimed', { status: 'settled', lot: 1105, currants: 2000, op: 'op9' });
    assert.equal(treehouseFeature.treehouseHeld(mp), null);
    assert.equal(mp.pc.currants, 5000);
  });

  it("what you hold is the site's word (held.treehouse); selling sends quarter_release kind treehouse; the name to the site", async () => {
    const mine = { street: BLOCK, lot: 1145, style: TREEHOUSE_LOTS[4].style, paid: 2000 };
    const site = answer({ lots: [{ lot: 1145, owner: { id: 7, name: 'Me' } }], held: { lot: null, apartment: null, treehouse: mine } });
    const { mp, sent, looks, deliver } = await onlineBlock({ answer: () => site });
    assert.deepEqual(treehouseFeature.treehouseHeld(mp), mine);
    assert.equal(doorOf(mp, 1145).state.owned, true);
    treehouseFeature.runVerb(doorOf(mp, 1145), 'treehouse_name', mp);
    await settle();
    assert.deepEqual(looks.at(-1), { kind: 'treehouse', showName: false });
    assert.equal(treehouseFeature.treehouseHeld(mp).showName, false);
    treehouseFeature.runVerb(doorOf(mp, 1145), 'treehouse_sell', mp);
    assert.deepEqual(sent.at(-1), ['quarter_release', { kind: 'treehouse' }]);
    site.held = { lot: null, apartment: null, treehouse: null };
    site.lots = [];
    await deliver('quarter_released', { status: 'settled', lot: 1145, currants: 1600, op: 'op2' });
    assert.equal(mp.pc.currants, 6600);
    assert.equal(treehouseFeature.treehouseHeld(mp), null);
    assert.equal(mp.log.data.treehouseLast, 'You sold 1145 Doon Way Treehouses for 1,600 currants.');
  });

  it('R3: a settled claim or sale comes owed; its own ask is answered so, and a missed sale moves the purse once and reads the block again', async () => {
    const site = answer();
    const { mp, sent, looks, deliver, deliverOwed } = await onlineBlock({ answer: () => site });
    await deliver('treehouse_listing', { day: DAY, listed: [{ street: BLOCK, lot: 1105 }], sold: [], endsIn: 60000 });
    treehouseFeature.runVerb(doorOf(mp, 1105), 'treehouse_buy', mp);
    site.held = { lot: null, apartment: null, treehouse: { street: BLOCK, lot: 1105, style: TREEHOUSE_LOTS[0].style, paid: 2000 } };
    await deliverOwed('quarter_claimed', { status: 'settled', lot: 1105, currants: 2000, op: 'op1' });
    assert.equal(mp.pc.currants, 3000);
    assert.equal(treehouseFeature.treehouseHeld(mp).lot, 1105);
    assert.equal(mp.log.data.treehouseLast, '1105 Doon Way Treehouses is yours! You paid 2,000 currants.');
    // A sale this page never asked for (another browser, or a reload mid-ask): the purse once, the block read again.
    const reads = looks.length;
    const asks = sent.filter((x) => x[0] === 'treehouse_listing').length;
    site.held = { lot: null, apartment: null, treehouse: null };
    await deliverOwed('quarter_released', { status: 'settled', lot: 1105, currants: 1600, op: 'op2' });
    assert.equal(mp.pc.currants, 4600);
    assert.ok(looks.length > reads, 'the block is read again');
    assert.ok(sent.filter((x) => x[0] === 'treehouse_listing').length > asks, 'and the listing asked again');
    // A refusal never comes owed; one owed answer of no settled kind moves nothing.
    await deliverOwed('quarter_claimed', { status: 'refused', why: 'taken', op: 'op3' });
    assert.equal(mp.pc.currants, 4600);
    // quarter-feature leaves a treehouse block's claims to this feature unless it asked itself.
    const quarterSrc = readFileSync(join(root, 'public/js/features/quarter-feature.js'), 'utf8');
    const owedFn = quarterSrc.slice(quarterSrc.indexOf('const owedAnswer = (msg) => {'));
    assert.match(owedFn.slice(0, 300), /if \(!pending && isTreehouseBlock\(engine\.street\?\.tsid\)\) return;/);
  });

  it('a receipt already applied moves nothing twice', async () => {
    const { mp, deliver } = await onlineBlock({ answer: answer(), receipts: false });
    await deliver('treehouse_listing', { day: DAY, listed: [{ street: BLOCK, lot: 1105 }], sold: [], endsIn: 60000 });
    buyTreehouse(mp, 1105);
    await deliver('quarter_claimed', { status: 'settled', lot: 1105, currants: 2000, op: 'op1' });
    assert.equal(mp.pc.currants, 5000);
    assert.equal(mp.log.data.treehouseLast, '1105 Doon Way Treehouses is yours! You paid 2,000 currants.');
  });

  it('online, the home keeps its treehouse room and enters it', async () => {
    const mp = homeEngine({ mode: 'multiplayer' });
    const at = { street: BLOCK, x: -650, label: 'Doon Way Treehouses' };
    homesFeature.restore({ treehouse: { placed: [] }, treehouseAt: at }, mp);
    assert.ok(homesFeature._state().treeDecor);
    assert.deepEqual(homesFeature._state().treeAt, at);
    assert.equal(await homesFeature.enterTreehouse(at, mp), true);
    assert.equal(homesFeature.homeScene('interior', mp)?.tsid, TREEHOUSE_TSID);
  });
});

describe('QA links (solo only)', () => {
  it('the QA links answer nothing online, whatever they say', () => {
    assert.equal(treehouseQaAsk('treehouse', 'solo'), 'grant');
    assert.equal(treehouseQaAsk('treehouse-inside'), 'inside');
    assert.equal(treehouseQaAsk('treehouse-furnished'), 'furnished');
    assert.equal(treehouseQaAsk('treehouse-quarter'), 'quarter');
    assert.equal(treehouseQaAsk('treehouse-clear'), 'clear');
    assert.equal(treehouseQaAsk('roofs'), null);
    // Lane treeq: the same links for a Ground treehouse (Tii Street's 1115).
    assert.equal(treehouseQaAsk('treehouse-ground'), 'grant');
    assert.equal(treehouseQaAsk('treehouse-ground-inside'), 'inside');
    assert.equal(treehouseQaAsk('treehouse-ground', 'multiplayer'), null);
    assert.deepEqual(treehouseQaSpot('treehouse-ground-inside'), { street: 'GTRTS1100BLOCK1', lot: 1115, style: 'gf08' });
    assert.equal(treehouseQaSpot('treehouse-inside'), TREEHOUSE_SPOT);
    assert.match(expandQaTreehouse('?qa=treehouse-ground-inside', { mode: 'solo' }), /homedemo=owned/);
    for (const q of ['treehouse', 'treehouse-inside', 'treehouse-quarter', 'treehouse-clear']) {
      assert.equal(treehouseQaAsk(q, 'multiplayer'), null, q);
      assert.equal(expandQaTreehouse(`?qa=${q}`, { mode: 'multiplayer' }), `?qa=${q}`);
    }
    assert.equal(expandQaTreehouse('?qa=treehouse', { mode: 'solo' }), '?qa=treehouse&homedemo=owned&questoffer=off');
  });

  it('?qa=treehouse grants the test lot, saves and takes you onto its porch', async () => {
    const solo = streetEngine({ qa: 'treehouse' });
    solo.street = { ...DOON, tsid: 'GA5101HF7F429V5' };
    _treehouseStreetForTests(QUARTER);
    treehouseFeature.init(solo);
    treehouseFeature.restore(undefined, solo);
    treehouseFeature.onTick(16, 1000, solo);
    assert.equal(solo.log.saves, 1);
    assert.ok(solo.log.queries.includes('treehouseFurnish'));
    treehouseFeature.onTick(16, 2000, solo);
    assert.deepEqual(solo.log.entered, [[BLOCK, lotDoorSpot(QUARTER, HELD.lot)]]);
    solo.street = QUARTER;
    treehouseFeature.onStreetEnter(QUARTER, solo);
    await settle();
    treehouseFeature.onTick(16, 5000, solo);
    assert.equal(solo.log.data.treehouseQa, 'grant:done');
  });

  it('?qa=treehouse-quarter grants nothing and takes you to Doon Way by its signpost', async () => {
    const solo = streetEngine({ qa: 'treehouse-quarter' });
    solo.street = { ...DOON, tsid: 'GA5101HF7F429V5' };
    _treehouseStreetForTests(QUARTER);
    treehouseFeature.init(solo);
    treehouseFeature.restore(undefined, solo);
    treehouseFeature.onTick(16, 1000, solo);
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
    const B = TREEHOUSE.back;
    const doorY = INTERIOR.floorY + B.doorDip;
    const lines = treehouseFloorLines(INTERIOR.floorY);
    assert.deepEqual(
      lines.filter((l) => !l.id.startsWith('treehouse-back-ledge-') && l.id !== 'treehouse-yard-floor').map((l) => [l.id, l.x1, l.y1, l.x2, l.y2]),
      [
        ['treehouse-door-porch', 0, doorY, B.porchEnd, doorY],
        ['treehouse-door-ramp', B.porchEnd, doorY, B.rampEnd, INTERIOR.floorY],
        ['home-floor', B.rampEnd, INTERIOR.floorY, TREEHOUSE.width, INTERIOR.floorY],
        // I883: the store under the deck (tests/treehouse-store-i883.test.js).
        ['treehouse-store', 386, 823, 1180, 823],
      ],
    );
    // The doorway porch dips onto the art's left porch slab (world y 638 back edge to 664 front lip).
    assert.ok(doorY > 638 && doorY < 664, `doorway porch ${doorY} sits on the porch slab (638..664)`);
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
    assert.equal(await homesFeature.enterTreehouse({ street: BLOCK, x: -650, label: 'Doon Way Treehouses' }, homeEngine()), true);
    const scene = homesFeature.homeScene('interior', homeEngine());
    const edges = scene.background.edges;
    // W311: the wall is the art's last piece turned over and over (one column drawn out read as streaks), first a mirror of the end.
    const pieces = treehouseEdgePieces();
    assert.deepEqual(edges.map((e) => e.label), [...pieces.map(() => 'treehouse-room-edge'), 'treehouse-room-edge-low']);
    assert.ok(pieces[0].x < TREEHOUSE.artW && pieces[0].x >= TREEHOUSE.artW - 4, 'over the soft last pixels');
    assert.equal(pieces[0].flip, true);
    pieces.forEach((p, i) => assert.ok(!i || (p.x === pieces[i - 1].x + p.w && p.flip !== pieces[i - 1].flip), 'each meets the one before it'));
    assert.ok(pieces.at(-1).x + pieces[0].w >= TREEHOUSE.artW - 1 + TREEHOUSE.edge.w, 'to the end');
    const low = edges.at(-1);
    assert.ok(low.x < TREEHOUSE.artW - 80 && low.zIndex < scene.background.art.zIndex, 'the low strip behind the curved underside');
    assert.ok(TREEHOUSE.edge.w >= 760, 'wider than the drawer and a wide window can show');
    assert.ok(TREEHOUSE.sky.x1 >= TREEHOUSE.artW + TREEHOUSE.edge.w, 'sky behind it all');
  });

  it('every treehouse you hold brings its own cabinet and trophy case, a further one once (#1749)', async () => {
    const eng = homeEngine();
    let homes = 1;
    const ask = eng.query;
    eng.query = (hook, ...a) => (hook === 'treehouseCount' ? homes : ask?.(hook, ...a));
    const said = [];
    eng.toast = (t) => said.push(t);
    homesFeature.restore({}, eng);
    const storage = () => homesFeature.save(eng).decor.storage;
    const count = () => TREEHOUSE_FURNISHINGS.map((cls) => Number(storage()[cls]) || 0);
    assert.deepEqual(homesFeature.treehouseFurnish({ homes: 1 }, eng), [...TREEHOUSE_FURNISHINGS]);
    assert.deepEqual(homesFeature.treehouseFurnish({ homes: 1 }, eng), [], 'the first set once');
    // A second one bought before each came with its set: it comes when you go in, and says where it is.
    homes = 2;
    const at = { street: BLOCK, x: -650, label: 'Doon Way Treehouses', room: 1 };
    assert.equal(await homesFeature.enterTreehouse(at, eng), true);
    assert.deepEqual(count(), [2, 2]);
    assert.deepEqual(said.filter((t) => t === TREEHOUSE_TEXT.furnished).length, 1);
    await homesFeature.enterTreehouse(at, eng);
    assert.deepEqual(count(), [2, 2]);
    // Got rid of one: it stays gone, after a reload too.
    const kept = JSON.parse(JSON.stringify(homesFeature.save(eng)));
    kept.decor.storage[TREEHOUSE_FURNISHINGS[0]] = 1;
    homesFeature.restore(kept, eng);
    await homesFeature.enterTreehouse(at, eng);
    assert.deepEqual(count(), [1, 2]);
    // Sold and bought again: no third set; a third treehouse has one.
    assert.deepEqual(homesFeature.treehouseFurnish({ homes: 2 }, eng), []);
    homesFeature.treehouseFurnish({ homes: 3 }, eng);
    assert.deepEqual(count(), [2, 3]);
    homesFeature.restore({}, eng);
  });

  it('a home place of its own: its tsid, the interior scene, its door out, and the save keeps where you are', async () => {
    assert.equal(HOME_TREEHOUSE_TSID, TREEHOUSE_TSID);
    assert.equal(isHomePlaceTsid(TREEHOUSE_TSID), true);
    assert.equal(homePlaceOf({ owned: true, inHome: true }, { tsid: TREEHOUSE_TSID }), 'treehouse');
    const at = { street: BLOCK, x: -650, label: 'Doon Way Treehouses' };
    assert.deepEqual(normalizeTreehouseAt({ ...at, label: 'Doon\u0000 Way Treehouses' }), at);
    assert.equal(normalizeTreehouseAt({ street: 'x', x: 1 }), null);

    const eng = homeEngine();
    assert.equal(await homesFeature.enterTreehouse(at, eng), true);
    assert.deepEqual(eng.travels, [['teleport-inside', { door: 'Your Treehouse', throughDoor: true }]]);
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

describe('the open back (round 3) and the garden yard (lane treeyard): the landing, the steps, the yard', () => {
  const AT = { street: BLOCK, x: -650, label: 'Doon Way Treehouses' };
  const B = TREEHOUSE.back;
  const Y = TREEHOUSE.yard;

  it("a landing of the porches' branch boards past the round door; its ragged end over the yard", async () => {
    const L = treehouseLedge(620);
    const ledge = treehouseFloorLines(620).filter((l) => l.id.startsWith('treehouse-back-ledge-'));
    assert.equal(L.sprite, 'platform_branch_boards_01_g1', "the quarter porches' boards (round 4: \"Use the branch boards\")");
    assert.ok(manifest.has(L.sprite));
    assert.equal(ledge[0].x1, L.endX);
    assert.ok(L.endX < B.wallX - 250, 'well out past the round wall');
    assert.deepEqual([ledge.at(-1).x2, ledge.at(-1).y2], [0, 620 + B.doorDip], "joins the doorway porch's floor at its end");
    for (let i = 1; i < ledge.length; i += 1) assert.equal(ledge[i].x1, ledge[i - 1].x2, 'one walk line, no gaps');
    for (const l of ledge) assert.ok(Math.abs(l.y2 - l.y1) <= 0.9 * Math.abs(l.x2 - l.x1), `${l.id}: walkable`);
    assert.ok(L.x - L.w / 2 < L.endX && L.x + L.w / 2 > 0, 'the boards drawn under the whole line');
    assert.equal(treehouseLedgeY(B.stepX), Math.round(treehouseLedgeY(B.stepX)), 'a height where the round door steps you out');
    assert.equal(treehouseLedgeY(L.endX - 1), null);
    assert.equal(treehouseOutside({ x: B.wallX - 1, y: 620 }), true);
    assert.equal(treehouseOutside({ x: TREEHOUSE.walkLeft, y: 620 }), false);
    const under = treehouseFloorLines(620).filter((l) => Math.min(l.x1, l.x2) <= L.endX - 10 && Math.max(l.x1, l.x2) >= L.endX - 10);
    assert.deepEqual(under.map((l) => l.id), ['treehouse-yard-floor'], 'past the landing only the yard, far below');
  });

  it("the yard exists: the render's forest floor about 1,750 px to the left, well below the deck, walled at both ends", () => {
    const floor = treehouseFloorLines(620).find((l) => l.id === 'treehouse-yard-floor');
    assert.deepEqual([floor.x1, floor.y1, floor.x2, floor.y2], [Y.left, Y.floorY, Y.right, Y.floorY], 'one flat floor');
    assert.ok(-Y.left >= 1700 && -Y.left <= 2000, "about the render's 57% of GF_POL (~1,750 px) left of the room");
    assert.ok(Y.floorY - 620 >= 250 && Y.floorY - 620 <= 450, 'the render: the yard a trunk below the deck');
    assert.ok(Y.right < 420, "it ends at the room's trunk (x 393), under the deck");
    assert.ok(Y.bottom > Y.floorY + 150, 'the forest floor and bushes under the walk line');
    const walls = treehouseYardWalls(620);
    const left = walls.find((w) => w.id === 'treehouse-yard-left');
    const trunk = walls.find((w) => w.id === 'treehouse-yard-trunk');
    assert.equal(left.x, Y.left);
    assert.ok(left.y + left.h >= Y.floorY && left.y < 0, 'the forest edge: no walking or jumping out of it');
    assert.equal(trunk.x, Y.right);
    // #1163: down to the scene foot, past the yard floor. I883: from the store's plank, which is open to the yard
    // over it and has a floor of its own, so nothing under the deck is floorless.
    assert.ok(trunk.y === 823 && trunk.y + trunk.h === Y.bottom, 'from the store to the scene foot');
    assert.equal(Y.jumpOff, undefined, 'no switch: off the landing is a plain fall (Austin 2026-12-07)');
    // #1271: and the room's right end by its door (owner and guest alike), above the deck only.
    assert.deepEqual(walls.map((w) => w.id), ['treehouse-yard-left', 'treehouse-yard-trunk', 'treehouse-right-wall', 'treehouse-store-end'], 'nothing walls the landing\'s end');
    const right = walls.find((w) => w.id === 'treehouse-right-wall');
    assert.equal(right.x, TREEHOUSE.walkRight + 1);
    assert.equal(right.y + right.h, 620, 'down to the deck\'s floor, no lower');
    assert.equal(treehouseInYard({ x: -900, y: Y.floorY }), true);
    assert.equal(treehouseInYard({ x: -100, y: 620 }), false, 'the landing is not the yard');
    assert.equal(treehouseCameraLeft(), Y.left);
    // Every yard piece is Tiny Speck's (the deco catalog), laid out in the yard's span.
    for (const p of [...Y.pieces, { s: Y.steps.tree.sprite }, { s: Y.steps.plank.sprite }]) assert.ok(manifest.has(p.s), `${p.s}: a Tiny Speck deco`);
    for (const p of Y.pieces) assert.ok(['far', 'floor', 'front'].includes(p.layer), p.s);
  });

  it('the steps connect: one ladder from the landing down the step tree to the yard floor, planks all the way', () => {
    const st = treehouseSteps(620);
    const L = treehouseLedge(620);
    assert.ok(Y.steps.x > L.endX + 40 && Y.steps.x < B.wallX - 40, 'the step tree stands under the landing');
    assert.equal(st.wall.x, Y.steps.x);
    assert.equal(st.wall.yTop, treehouseLedgeY(Y.steps.x), "its top on the landing's walk line");
    assert.equal(st.wall.yBot, Y.floorY, 'its foot on the yard floor');
    // game.js: Up at its foot climbs; at its top the climber mounts the landing (street-model ladderTopDeck).
    assert.ok(Math.abs(ladderTopDeck(treehouseFloorLines(620), st.wall.x, st.wall.yTop + 2, st.wall.yBot) - st.wall.yTop) <= 1, 'off the top onto the landing');
    assert.ok(st.planks.length >= 4, 'planks down the trunk');
    assert.ok(st.planks[0].y - Y.steps.plank.h <= st.top + 4 && st.planks.at(-1).y >= Y.floorY - Y.steps.plank.step, 'from the landing to the floor');
  });

  it('the scene: the yard and its steps drawn, the camera over the whole place, the steps a climb wall, the walls barriers', async () => {
    assert.equal(await homesFeature.enterTreehouse(AT, homeEngine()), true);
    const bg = homesFeature.homeScene('interior', homeEngine()).background;
    assert.equal(bg.room.backOpen, true);
    assert.equal(bg.worldLeft, Y.left);
    assert.equal(bg.worldH, Y.bottom);
    assert.equal(bg.cameraLeftFor({ x: 600, y: 620 }), Y.left, 'one location: the yard in view from the room too');
    assert.ok(!Number.isFinite(bg.sourceWorldH), 'the camera follows the feet up and down');
    assert.deepEqual(bg.walls, [treehouseSteps(620).wall, treehouseStoreLadder(620)]);
    assert.deepEqual(bg.barriers, treehouseYardWalls(620));
    assert.ok(bg.platformsScreen.some((l) => l.id === 'treehouse-yard-floor'));
    assert.equal(bg.stepPlanks.length, treehouseSteps(620).planks.length);
    assert.equal(bg.ledge.label, 'treehouse-back-ledge');
    assert.ok(bg.ledge.zIndex < bg.art.zIndex, "behind the room: the deck's end in front");
    assert.equal(bg.yardGround.label, 'treehouse-yard-ground');
    assert.ok(bg.stepTree.zIndex > bg.yardGround.zIndex, 'the step tree stands on the floor');
  });

  it('?homex past the landing stands you in the yard, on its floor; a rebuild in place keeps you out there', async () => {
    assert.equal(await homesFeature.enterTreehouse(AT, homeEngine()), true);
    const hx = homeEngine();
    const scene = homesFeature.homeScene('interior', hx);
    assert.equal(scene.spawnFor({ arrive: 'exact', spawnX: -900 }), -900, 'not pulled back into the room');
    assert.equal(scene.spawnYFor(-900), Y.floorY);
    assert.equal(scene.spawnYFor(600), undefined, 'the room: its own floor');
    assert.equal(scene.spawnYFor(-900, { spawnY: 700 }), 700);
  });

  it('both doors answer Enter from where you stand by them: the round one out onto the landing, the other Leave', async () => {
    assert.equal(await homesFeature.enterTreehouse(AT, homeEngine()), true);
    const hx = homeEngine();
    hx.player = { x: TREEHOUSE.walkLeft, y: 620, vx: 0, vy: 0 };
    const scene = homesFeature.homeScene('interior', hx);
    const t = scene.spawnTargets();
    assert.ok(Math.abs(t.backDoor.sprite.x - TREEHOUSE.walkLeft) < 100 && Math.abs(t.backDoor.sprite.y - (620 + B.doorDip)) <= 10, 'the round door by the left end');
    assert.ok(Math.abs(t.door.sprite.x - TREEHOUSE.walkRight) < 100 && Math.abs(t.door.sprite.y - 620) <= 10, 'the door out by the right end');
    assert.ok(Math.abs(t.backDoor.sprite.x - 68) < 60, "over the art's round door (x 20-115)");
    assert.deepEqual(homesFeature.verbsFor(t.backDoor, hx).map((v) => v.id), ['treehouse_back']);
    assert.equal(homesFeature.runVerb(t.backDoor, 'treehouse_back', hx), true);
    assert.equal(hx.player.x, B.stepX);
    assert.equal(hx.player.y, treehouseLedgeY(B.stepX), 'on the boards');
    assert.equal(treehouseOutside(hx.player), true, 'out on the landing');
    assert.deepEqual(hx.travels, [], 'not a trip: the landing is part of the room');
    assert.deepEqual(homesFeature.verbsFor(t.door, hx).map((v) => v.id), ['treehouse_leave']);
  });

  it("lane treeq: a Ground treehouse's yard is the same yard at floor level: the round door opens straight onto it", async () => {
    // Austin 2026-12-08 ("Tii Street on the ground"): a Ground treehouse stands on the forest floor; ours.
    const G = TREEHOUSE_GROUND_YARD;
    assert.equal(G.floorY, 620, "the yard's floor at the deck's walk line");
    assert.deepEqual([G.left, G.garden, G.patches], [Y.left, Y.garden, Y.patches], 'the same yard: its garden and Patches where they were');
    assert.equal(G.steps, null, 'no steps down a tree');
    assert.deepEqual(G.pieces.map((p) => [p.s, p.x, p.y - (G.floorY - Y.floorY)]), Y.pieces.map((p) => [p.s, p.x, p.y]), 'every piece raised with it');
    const lines = treehouseFloorLines(620, true);
    assert.deepEqual(lines.map((l) => l.id), ['treehouse-door-porch', 'treehouse-door-ramp', 'home-floor', 'treehouse-store', 'treehouse-yard-ramp', 'treehouse-yard-floor'], 'no landing; dips cleanly onto the doorway porch');
    const yard = lines.find((l) => l.id === 'treehouse-yard-floor');
    assert.deepEqual([yard.x1, yard.y1, yard.x2, yard.y2], [Y.left, 620, B.groundRampStart, 620], 'flat yard up to the doorway approach');
    const yardRamp = lines.find((l) => l.id === 'treehouse-yard-ramp');
    assert.deepEqual([yardRamp.x1, yardRamp.y1, yardRamp.x2, yardRamp.y2], [B.groundRampStart, 620, 0, 620 + B.doorDip], 'dips from yard into doorway porch');
    assert.ok(Math.abs(yardRamp.y2 - yardRamp.y1) <= 0.9 * Math.abs(yardRamp.x2 - yardRamp.x1), 'ground doorway approach is walkable');
    assert.deepEqual(treehouseYardWalls(620, true).map((w) => w.id), ['treehouse-yard-left', 'treehouse-right-wall', 'treehouse-store-earth', 'treehouse-store-end'], 'no trunk under the deck: earth');
    // Your treehouse is a Ground one: the scene, the round door, where you stand out there.
    assert.equal(await homesFeature.enterTreehouse({ street: 'GTRTS1100BLOCK1', x: -1283, label: 'Tii Street Treehouses' }, homeEngine()), true);
    const hx = homeEngine();
    hx.query = (hook) => (hook === 'treehouseHeld' ? { street: 'GTRTS1100BLOCK1', lot: 1115, style: 'gf08' } : null);
    hx.player = { x: TREEHOUSE.walkLeft, y: 620, vx: 0, vy: 0 };
    try {
      const scene = homesFeature.homeScene('interior', hx);
      assert.equal(scene.background.groundTreehouse, true);
      assert.deepEqual(scene.background.walls, [treehouseStoreLadder(620)], 'no steps to climb, the store\'s ladder only');
      assert.equal(scene.background.ledge.visible, false);
      assert.equal(scene.background.stepTree.visible, false);
      assert.equal(scene.background.worldH, G.bottom);
      assert.equal(scene.spawnYFor(-900), 620, 'out there is the floor');
      const t = scene.spawnTargets();
      assert.equal(t.backDoor.subtitle, TREEHOUSE_TEXT.backTipGround);
      assert.equal(homesFeature.runVerb(t.backDoor, 'treehouse_back', hx), true);
      assert.deepEqual([hx.player.x, hx.player.y], [B.stepX, 620], 'straight out onto the yard');
      assert.equal(treehouseInYard({ x: -900, y: 620 }), true);
      // A hanging treehouse's (Doon Way's) is as it was.
      const hang = homesFeature.homeScene('interior', homeEngine());
      assert.equal(hang.background.groundTreehouse, false);
      assert.equal(hang.background.walls.length, 2);
      assert.equal(hang.spawnYFor(-900), Y.floorY);
    } finally {
      setTreehouseGround(false);
    }
  });

  /** The balcony jump's engine, in your treehouse (features/balcony-jump-feature.js). */
  function jumpEngine() {
    const log = { data: {}, enters: [], sounds: [], activity: [] };
    const engine = {
      log,
      mode: 'solo',
      player: { x: treehouseLedge().endX - 30, y: 600, vx: -2, vy: -8, onGround: false },
      streetTsid: TREEHOUSE_TSID,
      param: () => null,
      setData: (k, v) => { log.data[k] = v; },
      toast() {},
      pushActivity: (t) => log.activity.push(t),
      save() {},
      snapCamera() {},
      playSound: (k) => log.sounds.push(k),
      playEmotion() {},
      travelGate: () => ({ ok: true }),
      enter: async (tsid, opts) => { log.enters.push([tsid, opts]); return true; },
      query: (hook) => (hook === 'treehouseHere' ? AT : null),
    };
    return engine;
  }

  it('a jump off the landing is a plain fall into the yard: no hand-over, no thump, no fade (one place)', async () => {
    _resetBalconyJump();
    const e = jumpEngine();
    balconyJumpFeature.onTick(16, 0, e);
    Object.assign(e.player, { y: Y.floorY - 120, vy: 9 });
    balconyJumpFeature.onTick(16, 16, e);
    Object.assign(e.player, { y: Y.floorY, vy: 0, onGround: true });
    balconyJumpFeature.onTick(16, 32, e);
    await settle();
    assert.equal(e.log.data.balconyJump, undefined, 'nothing of the balcony jump');
    assert.deepEqual(e.log.sounds, []);
    assert.deepEqual(e.log.activity, []);
    assert.deepEqual(e.log.enters, [], 'no trip, no scene change: the yard is the same place');
    // The scene is one walkable place: the yard floor lies under the landing's end (the fall is game.js physics).
    const L = treehouseLedge(620);
    const under = treehouseFloorLines(620).filter((l) => Math.min(l.x1, l.x2) <= L.endX - 30 && Math.max(l.x1, l.x2) >= L.endX - 30);
    assert.deepEqual(under.map((l) => [l.id, l.y1]), [['treehouse-yard-floor', Y.floorY]]);
    _resetBalconyJump();
  });

  it('down the steps or a hop in the yard is no drop', () => {
    _resetBalconyJump();
    const e = jumpEngine();
    // Climbing down: not on the ground, at the ladder's speed.
    Object.assign(e.player, { x: Y.steps.x, y: 700, vy: 4.4, onGround: false });
    balconyJumpFeature.onTick(16, 0, e);
    Object.assign(e.player, { y: Y.floorY, vy: 0, onGround: true });
    balconyJumpFeature.onTick(16, 16, e);
    // A hop in the yard.
    Object.assign(e.player, { x: -900, y: Y.floorY - 90, vy: -6, onGround: false });
    balconyJumpFeature.onTick(16, 32, e);
    Object.assign(e.player, { y: Y.floorY, vy: 0, onGround: true });
    balconyJumpFeature.onTick(16, 48, e);
    assert.equal(e.log.data.balconyJump, undefined);
    assert.equal(e.log.sounds.length, 0);
    _resetBalconyJump();
  });
});

describe('Three homes (lane treehome1206): the Home window and the Map list your treehouse', () => {
  it('treehouseShortcut: none without a treehouse or a home; with both its lot, its house and a tip', () => {
    const e = streetEngine();
    treehouseFeature.restore({ v: 2, held: null }, e);
    assert.equal(treehouseFeature.treehouseShortcut(e), null);
    treehouseFeature.restore({ v: 2, held: { ...HELD, paid: 2000 } }, e);
    const card = treehouseFeature.treehouseShortcut(e);
    assert.equal(card.label, treehouseLotName(HELD.lot));
    assert.equal(card.sub, TREEHOUSE_TEXT.yourTreehouse);
    assert.equal(card.sprite, TREEHOUSE_STYLES.gf02.sprite);
    assert.match(card.tip, /porch/);
    const homeless = { ...e, homeContext: () => ({ owned: false }) };
    assert.equal(treehouseFeature.treehouseShortcut(homeless), null, 'a treehouse is not your home: no card without one');
  });

  it("treehouseShortcutGo: Teleport home's refusals first, then to your porch", async () => {
    const e = streetEngine();
    treehouseFeature.restore({ v: 2, held: { ...HELD, paid: 2000 } }, e);
    const refused = { ...e, homeTripBlock: () => ({ msg: 'Not while you are busy.' }) };
    assert.equal(treehouseFeature.treehouseShortcutGo(refused), false);
    assert.deepEqual(e.log.toasts, ['Not while you are busy.']);
    assert.equal(e.log.entered.length, 0);
    assert.equal(treehouseFeature.treehouseShortcutGo(e), true);
    for (let i = 0; i < 50 && !e.log.entered.length; i++) await settle();
    assert.equal(e.log.entered[0]?.[0], HELD.street, 'to its block');
  });

  it('game.js: a treehouse place card, its picture and trip, counted; the Map card button', () => {
    const read = (rel) => readFileSync(join(root, rel), 'utf8');
    const game = read('public/game.js');
    assert.match(game, /features\.query\('treehouseShortcut', engine\) && !multi\.has\('treehouse'\) \? 1 : 0/);
    assert.match(game, /id: 'treehouse', pic: 'treehouse'/);
    assert.match(game, /else if \(action === 'treehouse'\) features\.query\('treehouseShortcutGo', engine\);/);
    assert.match(game, /treehouse && place !== 'treehouse' \? \[mapTreehouseButton\(treehouse\)\]/);
  });
});
