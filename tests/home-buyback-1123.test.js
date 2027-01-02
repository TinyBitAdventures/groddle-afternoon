/**
 * #1123 part 2: a player sold their apartment by accident and asked that buying it straight back put it
 * back as it was. The promise for v0.102.0: "buy the same home back within 1 game day and layout,
 * wallpaper and settings come back (not balcony/yard builds; cabinets via the Moving Box)."
 *
 * Glitch sold homes only through admin routes (GameServerJS locations/inc_admin.js admin_sell ->
 * inc_pols.js pols_sellHouse), so this is the remake's own (inventions: home-buyback). The sale keeps a
 * snapshot in the save (homes-feature `buyback`, js/home-buyback.js): where each piece stood, the room's
 * walls, floor and ceiling, and the home's settings. Buying the same home back within one game day
 * (js/game-day.js GAME_DAY_MS, four real hours) sets out again the pieces still in the Furniture tab;
 * anything the player no longer has there is skipped, never made. The balcony, the yard and what the
 * Moving Box holds are not undone.
 *
 * Drives the real sell and buy paths: features/quarter-feature.js (an apartment, a Quarter lot) and
 * features/treehouse-feature.js, each with features/homes-feature.js behind it.
 * Run: node --test tests/home-buyback-1123.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
class FakeSprite extends Display { constructor() { super(); this.visible = true; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
const pixiBefore = globalThis.PIXI;
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
// The deco manifest and block streets the doors are drawn from (street-render.js, street-loader.js), from disk.
// Online the site's routes (groddle/v1/...) answer from `site` when a test sets it (minn-account-core fetches them).
let site = null;
const fetchBefore = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  if (site && String(url).includes('/groddle/v1/')) {
    const data = await site(String(url), init.method || 'GET', init.body ? JSON.parse(init.body) : null);
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => data, text: async () => JSON.stringify(data) };
  }
  const path = String(url).split('?')[0].replace(/^.*?assets\//, 'assets/');
  try {
    const body = readFileSync(join(root, 'public', path), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
  } catch {
    return { ok: false, status: 404, json: async () => null, text: async () => '' };
  }
};

const { HOME_SALE_KINDS, homeSaleLines } = await import('../public/js/home-sale.js?v=6590b348');
const { QUARTER_TSID } = await import('../public/js/quarter.js?v=ad7593a3');
const { quarterFeature, _quarterState, _resetQuarter } = await import('../public/js/features/quarter-feature.js?v=45874bb2');
const { homesFeature } = await import('../public/js/features/homes-feature.js?v=8e0cbb5e');
const { TREEHOUSE_BLOCKS } = await import('../public/js/treehouse.js?v=9294dde3');
const { treehouseFeature, resetTreehouseForTests } = await import('../public/js/features/treehouse-feature.js?v=5bd8590a');
const { LISTING_DAY_MS, LISTING_EPOCH_MS, listingDay } = await import('../public/js/treehouse-listing.js?v=34ac8358');
const { GAME_DAY_MS } = await import('../public/js/game-day.js?v=fbd5cf0d');
const mb = await import('../public/js/features/moving-box-feature.js?v=5df67ea5');
const { createDroppedItemState } = await import('../public/js/world-items.js?v=e8a25446');

const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const BLOCK = TREEHOUSE_BLOCKS[0].tsid;
const streetJson = (tsid) => JSON.parse(read(`public/assets/streets/${tsid}.json`));
const settle = () => new Promise((r) => setTimeout(r, 0));

/** The game's clock, held still (a game day is GAME_DAY_MS of it). */
const realNow = Date.now;
const T0 = LISTING_EPOCH_MS + 38750 * LISTING_DAY_MS + 1000;
let clock = T0;

before(() => { Date.now = () => clock; });
after(() => {
  Date.now = realNow;
  globalThis.PIXI = pixiBefore;
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
  globalThis.fetch = fetchBefore;
});

/**
 * One solo page for every feature here: the street's doors (quarter-feature, treehouse-feature), the
 * home's rooms (homes-feature), the Moving Box; dialogues say yes (Sell, Buy).
 */
function pageOn(tsid) {
  const s = streetJson(tsid);
  const decoViews = new Map();
  for (const d of (s.layers || []).flatMap((l) => l.decos || [])) {
    if (!/^(apt_|lot_|quarter)/.test(String(d.id || ''))) continue;
    const v = new FakeSprite();
    Object.assign(v, { x: d.x - s.bounds.l, y: d.y - s.bounds.t });
    decoViews.set(d.id, v);
  }
  const targets = new Set();
  const slots = new Map();
  const log = { toasts: [], data: {} };
  const base = {
    log, targets, decoViews, mode: 'solo', started: true, PIXI: testPixi, entityLayer: new Display(), fxLayer: new Display(), street: s,
    pc: { name: 'Ur', currants: 100000, level: 60, imagination: 1_000_000 },
    me: -1,
    inv: {},
    learnedSkills: [],
    player: { x: 0, y: 0, vx: 0, vy: 0 },
    droppedItems: createDroppedItemState(),
    droppedItemsChanged() {},
    setData: (k, v) => { log.data[k] = v; },
    param: () => null,
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {}, updateHud() {}, playSound() {}, floatText() {}, refreshHomeScene() {}, refreshPack() {},
    busy: () => false,
    acting: () => false,
    homeContext: () => ({ owned: true, style: 'meadow' }),
    homeOwned: () => true,
    // Homesteader is had already (quarter-feature settleHomestead gives a first home's furnishings once).
    grantAchievement: () => false,
    homeTravel: () => Promise.resolve(true),
    enter() {},
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    streetSlot: (id, t) => {
      const k = `${id}:${t}`;
      if (!slots.has(k)) slots.set(k, {});
      return slots.get(k);
    },
    // What a feature asks the others (game.js features.query): the Moving Box, and homes-feature's hooks.
    query(hook, ...args) {
      if (hook === 'movingBoxPack') return mb.movingBoxFeature.movingBoxPack(args[0], page);
      if (typeof homesFeature[hook] === 'function') return homesFeature[hook](...args);
      return null;
    },
    scriptedDialogue(o) { o.onComplete(); },
  };
  // Anything else the features ask of the page answers as a no-op (never as a promise: no `then`).
  const page = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || k === 'then' ? undefined : chain) });
  return page;
}

const lotTarget = (page, lot) => [...page.targets].find((t) => t.quarterLot === lot);
const treeDoor = (page, lot) => [...page.targets].find((t) => t.classId === 'treehouse_door' && t.state.lot === lot);

/** A room's arrangement, ids aside: each piece's place, facing, depth, and what it stands on (by class). */
function arrangement(room) {
  const byId = new Map((room?.placed || []).map((r) => [r.id, r]));
  return (room?.placed || [])
    .map((r) => ({ classTsid: r.classTsid, slot: r.slot, x: r.x, y: r.y, facingRight: r.facingRight, z: r.z, plat: r.plat || null, on: r.on ? byId.get(r.on)?.classTsid || '?' : null }))
    .sort((a, b) => a.classTsid.localeCompare(b.classTsid) || a.x - b.x);
}

/** Every piece of `cls` the player has: in the Furniture tab and set out in any room. */
function owned(cls) {
  const st = homesFeature._state();
  const rooms = [st.houseDecor, ...(st.floors?.upper || []), ...st.towerDecor, st.aptDecor, st.treeDecor].filter(Boolean);
  return (Number(st.houseDecor.storage?.[cls]) || 0) + rooms.reduce((n, r) => n + r.placed.filter((p) => p.classTsid === cls).length, 0);
}

const CHERRIES = [{ classTsid: 'cherry', count: 3 }];

/** The apartment as the player left it: a cabinet with cherries, a chair facing left, a wall lamp, a ceiling lamp, a table with a lamp on it. */
const APT_ROOM = {
  placed: [
    { id: 1, classTsid: 'bag_cabinet_crap_3_3', x: 300, z: 6, contents: CHERRIES },
    { id: 2, classTsid: 'furniture_chair', x: 520, facingRight: false, z: 3 },
    { id: 3, classTsid: 'furniture_walllamp', x: 660, y: 300, z: 1 },
    { id: 4, classTsid: 'furniture_ceilinglamp', x: 820, z: 2 },
    { id: 5, classTsid: 'furniture_table', x: 1000, z: 4 },
    { id: 6, classTsid: 'furniture_tablelamp', x: 1000, z: 5, on: 5 },
  ],
  nextId: 7,
  wall: 'color_brick',
  walls: [],
  floor: 'leopard_skin',
  ceiling: 'bacon_ceiling',
  // The balcony's bed: what grows there is not put back (the promise: not balcony builds).
  balcony: { items: [{ protoClass: 'proto_patch', rx: 0, cost: 100 }] },
};

/** A solo page in Gregarious Towers holding apartment 240 (paid 1,500) set out as APT_ROOM, its plaque hidden. */
function aptPage() {
  const page = pageOn(GT2);
  homesFeature.restore({ decor: { storage: { furniture_rug: 1 } }, apartment: JSON.parse(JSON.stringify(APT_ROOM)) }, page);
  quarterFeature.restore({ apartment: { street: GT2, lot: 240, paid: 1500, showName: false } }, page);
  quarterFeature.onStreetEnter(page.street, page);
  return page;
}
const sellApt = (page) => quarterFeature.runVerb(lotTarget(page, _quarterState().slice.apartment.lot), 'quarter_release', page);
const buyApt = (page, lot) => quarterFeature.runVerb(lotTarget(page, lot), 'quarter_claim', page);

beforeEach(() => {
  clock = T0;
  site = null;
  _resetQuarter();
  resetTreehouseForTests();
  mb._resetMovingBox();
  homesFeature.restore({}, pageOn(GT2));
});

describe('#1123 part 2: an apartment bought back within a game day', () => {
  it('its furniture goes back where it stood (place, facing, depth, what it stands on), and its door plaque as it was', () => {
    const page = aptPage();
    const before = arrangement(homesFeature._state().aptDecor);
    assert.equal(before.length, 6);
    sellApt(page);
    assert.deepEqual(_quarterState().slice.apartment, { street: '', lot: 0, paid: 0 }, 'sold');
    assert.equal(homesFeature._state().aptDecor.placed.length, 0, 'the sale lifts every piece into the Furniture tab');
    clock += GAME_DAY_MS - 60_000; // a minute short of a game day
    buyApt(page, 240);
    assert.equal(_quarterState().slice.apartment.lot, 240, 'bought back');
    assert.deepEqual(arrangement(homesFeature._state().aptDecor), before, 'set out again as it was');
    for (const cls of ['furniture_chair', 'furniture_table', 'furniture_tablelamp', 'bag_cabinet_crap_3_3']) {
      assert.equal(Number(homesFeature._state().houseDecor.storage[cls]) || 0, 0, `${cls} came out of the Furniture tab`);
      assert.equal(owned(cls), 1, `${cls}: one, as before (none made)`);
    }
    assert.equal(homesFeature._state().houseDecor.storage.furniture_rug, 1, 'a piece that was not out stays in the tab');
    // The cabinet stands where it was, empty: what it held stays in the Moving Box.
    const cab = homesFeature._state().aptDecor.placed.find((p) => p.classTsid === 'bag_cabinet_crap_3_3');
    assert.equal(cab.contents, undefined, 'the cabinet comes back empty');
    assert.deepEqual(mb._movingBoxState().boxes.flatMap((b) => b.items).map((s) => [s.classTsid, s.count]), [['cherry', 3]], 'the cherries wait in the Moving Box');
    assert.equal(quarterFeature.save().apartment.showName, false, 'the door plaque stays hidden, as it was');
    assert.equal(homesFeature.save().buyback?.apartment, undefined, 'used once: the snapshot is gone');
  });

  it('not after a game day: the furniture stays in the Furniture tab and the snapshot is dropped', () => {
    const page = aptPage();
    sellApt(page);
    clock += GAME_DAY_MS + 1000;
    buyApt(page, 240);
    assert.equal(_quarterState().slice.apartment.lot, 240, 'bought');
    assert.equal(homesFeature._state().aptDecor.placed.length, 0, 'nothing set out');
    assert.equal(homesFeature._state().houseDecor.storage.furniture_chair, 1);
    assert.notEqual(quarterFeature.save().apartment.showName, false, 'a fresh plaque');
    assert.equal(homesFeature.save().buyback?.apartment, undefined);
  });

  it('a different apartment is bought: it starts bare, and the first apartment keeps its own per-address snapshot', () => {
    const page = aptPage();
    const before = arrangement(homesFeature._state().aptDecor);
    sellApt(page);
    buyApt(page, 230);
    assert.equal(_quarterState().slice.apartment.lot, 230);
    assert.equal(homesFeature._state().aptDecor.placed.length, 0, 'the other apartment starts bare');
    assert.notEqual(quarterFeature.save().apartment.showName, false);
    sellApt(page);
    buyApt(page, 240);
    assert.deepEqual(arrangement(homesFeature._state().aptDecor), before, 'per-address buyback still restores 240 within one game day');
  });

  it('furniture no longer in the Furniture tab is skipped, never made again; what stood on it stays in the tab', () => {
    const page = aptPage();
    sellApt(page);
    const st = homesFeature._state();
    // Meanwhile the chair went into the house, and the table was given away.
    st.houseDecor.storage.furniture_chair -= 1;
    st.houseDecor.placed.push({ id: 900, classTsid: 'furniture_chair', slot: 'floor', x: 600, y: st.houseDecor.placed[0]?.y ?? 560, facingRight: true, z: 1, on: null });
    delete st.houseDecor.storage.furniture_table;
    buyApt(page, 240);
    const now = arrangement(homesFeature._state().aptDecor).map((r) => r.classTsid);
    assert.deepEqual(now, ['bag_cabinet_crap_3_3', 'furniture_ceilinglamp', 'furniture_walllamp'], 'only what was still in the tab');
    assert.equal(owned('furniture_chair'), 1, 'one chair, in the house: no copy made');
    assert.equal(owned('furniture_table'), 0, 'no table made');
    assert.equal(homesFeature._state().houseDecor.storage.furniture_tablelamp, 1, 'the lamp that stood on the table stays in the tab');
  });

  it('the balcony is not put back (its bed is the template\'s again)', () => {
    const page = aptPage();
    assert.equal(homesFeature._state().aptCult?.items?.length, 1, 'something grew there');
    sellApt(page);
    buyApt(page, 240);
    assert.ok(!homesFeature._state().aptCult?.items?.length, 'nothing back on the balcony');
  });
});

describe('#1123 part 2: a treehouse bought back within a game day', () => {
  const TREE_ROOM = {
    placed: [
      { id: 1, classTsid: 'bag_cabinet_treehouse_3_3', x: 560, z: 2, contents: CHERRIES },
      { id: 2, classTsid: 'furniture_chair', x: 400, facingRight: false, z: 3 },
      { id: 3, classTsid: 'furniture_walllamp', x: 760, y: 320, z: 1 },
    ],
    nextId: 4,
    wall: 'grey_brick',
    walls: [],
    floor: 'beige_carpet',
    ceiling: 'darkconcrete',
    yard: { items: [{ protoClass: 'proto_patch', rx: 0, cost: 100 }] },
  };

  async function treePage() {
    const page = pageOn(BLOCK);
    homesFeature.restore({ decor: { storage: { bag_trophycase_treehouse: 1 } }, treehouse: JSON.parse(JSON.stringify(TREE_ROOM)) }, page);
    treehouseFeature.init(page);
    treehouseFeature.restore({ v: 2, held: { street: BLOCK, lot: 1125, paid: 2000, day: listingDay(T0) - 1, showName: false, treeStyle: 'gf03' } }, page);
    treehouseFeature.onStreetEnter(page.street, page);
    await settle();
    return page;
  }

  it('its furniture, walls, floor, ceiling, style and hidden name come back; the yard does not', async () => {
    const page = await treePage();
    const room = homesFeature._state().treeDecor;
    const before = arrangement(room);
    const looks = { wall: room.wall, floor: room.floor, ceiling: room.ceiling, walls: [...room.walls] };
    assert.deepEqual([looks.wall, looks.floor, looks.ceiling], ['grey_brick', 'beige_carpet', 'darkconcrete']);
    treehouseFeature.runVerb(treeDoor(page, 1125), 'treehouse_sell', page);
    assert.equal(treehouseFeature.treehouseHeld(page), null, 'sold');
    assert.equal(homesFeature._state().treeDecor, null, 'the room goes back to the start');
    await settle(); // the block's doors drawn again, 1125 for sale
    clock += 60 * 60 * 1000;
    treehouseFeature.runVerb(treeDoor(page, 1125), 'treehouse_buy', page);
    const held = treehouseFeature.treehouseHeld(page);
    assert.equal(held?.lot, 1125, 'bought back');
    assert.equal(held.showName, false, 'its name stays hidden');
    assert.equal(held.treeStyle, 'gf03', 'its style as picked');
    const after = homesFeature._state().treeDecor;
    assert.deepEqual(arrangement(after), before, 'set out again as it was');
    assert.deepEqual({ wall: after.wall, floor: after.floor, ceiling: after.ceiling, walls: after.walls }, looks, 'its walls, floor and ceiling');
    assert.equal(owned('furniture_chair'), 1);
    assert.equal(owned('bag_cabinet_treehouse_3_3'), 1, 'its cabinet once (the purchase gives none, one is held)');
    assert.ok(!homesFeature._state().treeCult?.items?.length, 'the yard is not put back');
  });
});

describe('#1123 part 2: a Quarter lot bought back within a game day', () => {
  it('its name sign and its house as your house style come back', () => {
    const page = pageOn(QUARTER_TSID);
    homesFeature.restore({}, page);
    quarterFeature.restore({ street: QUARTER_TSID, lot: 1105, paid: 1000, showName: false, name: 'Mossy Corner', homeHouse: true }, page);
    quarterFeature.onStreetEnter(page.street, page);
    assert.deepEqual([quarterFeature.save().showName, quarterFeature.save().name, quarterFeature.save().homeHouse], [false, 'Mossy Corner', true]);
    quarterFeature.runVerb(lotTarget(page, 1105), 'quarter_release', page);
    assert.equal(_quarterState().slice.lot.lot, 0, 'sold');
    quarterFeature.runVerb(lotTarget(page, 1105), 'quarter_claim', page);
    assert.equal(_quarterState().slice.lot.lot, 1105, 'bought back');
    const saved = quarterFeature.save();
    assert.deepEqual([saved.showName, saved.name, saved.homeHouse], [false, 'Mossy Corner', true]);
  });
});

describe('#1123 part 2: the sale question says a rebuy within a game day puts it back (js/home-sale.js)', () => {
  it('no line says the arrangement is lost; each kind says what a rebuy brings back and what it does not', () => {
    const apt = homeSaleLines('apartment').join(' ');
    assert.doesNotMatch(apt, /not kept/);
    assert.match(apt, /Buy this apartment back within one game day \(4 hours\)/);
    assert.match(apt, /balcony and the Moving Box/);
    const tree = homeSaleLines('treehouse').join(' ');
    assert.doesNotMatch(tree, /not kept/);
    assert.match(tree, /Buy this treehouse back within one game day \(4 hours\)/);
    assert.match(tree, /yard and the Moving Box/);
    assert.match(homeSaleLines('lot').join(' '), /Buy this lot back within one game day \(4 hours\)/);
    for (const kind of HOME_SALE_KINDS) for (const line of homeSaleLines(kind)) assert.doesNotMatch(line, /—|\bwe\b|\bI\b/, `plain words: ${line}`);
    assert.equal(GAME_DAY_MS, 4 * 60 * 60 * 1000, 'a game day is four real hours (the words say so)');
  });
});

describe('#1123 part 2 online (/play/online/): the same save, the site keeps the plaque', () => {
  /** The realtime client as quarter-feature uses it (on, send; emit stands for the server). */
  function fakeClient() {
    const handlers = {};
    return {
      sent: [],
      me: { id: 9 },
      on(kind, fn) { (handlers[kind] ||= []).push(fn); return () => {}; },
      owed() { return () => {}; },
      emote() {},
      send(kind, payload = {}) { this.sent.push({ t: kind, ...payload }); return true; },
      emit(kind, msg) { for (const fn of handlers[kind] || []) fn(msg); },
    };
  }

  it('sold and bought back by the server and the site: the room from the save, the plaque through the look route', async () => {
    const client = fakeClient();
    const page = pageOn(GT2);
    page.mode = 'multiplayer';
    const homes = page.query;
    page.query = (hook, ...args) => (hook === 'realtimeClient' ? client : hook === 'ledgerReceipt' ? true : homes.call(page, hook, ...args));
    // The site: apartment 240 held by player 9 with the plaque hidden, until the server settles the sale.
    let mine = true;
    const looks = [];
    site = (url, method, body) => {
      if (url.includes('quarter/look')) {
        looks.push(body);
        return { status: 'saved', street: GT2, lot: 240, showName: body.showName !== false, name: '' };
      }
      return {
        street: GT2,
        lots: mine ? [{ lot: 240, owner: { id: 9, name: 'Ur' }, style: 'meadow', showName: false, name: '' }] : [],
        held: { lot: null, apartment: mine ? { street: GT2, lot: 240, paid: 1500 } : null },
        signKinds: ['lot', 'apartment', 'treehouse'],
      };
    };
    homesFeature.restore({ apartment: JSON.parse(JSON.stringify(APT_ROOM)) }, page);
    quarterFeature.restore(undefined, page);
    quarterFeature.onStreetEnter(page.street, page);
    await new Promise((r) => setTimeout(r, 20));
    const before = arrangement(homesFeature._state().aptDecor);
    quarterFeature.runVerb(lotTarget(page, 240), 'quarter_release', page);
    assert.deepEqual(client.sent.at(-1), { t: 'quarter_release', kind: 'apartment' });
    mine = false;
    client.emit('msg:quarter_released', { t: 'quarter_released', op: 'q-1', lot: 240, status: 'settled', currants: 1200 });
    assert.equal(homesFeature._state().aptDecor.placed.length, 0, 'the sale lifts the room');
    const bbKey = `apartment:${GT2.slice(1)}:240`;
    assert.deepEqual(homesFeature.save().buyback?.[bbKey]?.settings, { showName: false }, 'the snapshot rides in the save (the same save object online)');
    await new Promise((r) => setTimeout(r, 20));
    quarterFeature.runVerb(lotTarget(page, 240), 'quarter_claim', page);
    assert.deepEqual(client.sent.at(-1), { t: 'quarter_claim', lot: 240 });
    mine = true;
    client.emit('msg:quarter_claimed', { t: 'quarter_claimed', op: 'q-2', lot: 240, status: 'settled', currants: 1500 });
    assert.deepEqual(arrangement(homesFeature._state().aptDecor), before, 'set out again as it was');
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(looks, [{ kind: 'apartment', showName: false }], 'the plaque hidden again at the site');
  });
});
