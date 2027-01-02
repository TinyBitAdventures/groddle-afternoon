/**
 * Doon Way Treehouses' 1200 and 1300 blocks (Austin 2026-12-07: "Let's expand the treehouses. Maybe 2 more blocks of
 * 7 each?"), built as the 1100 block is (js/treehouse.js TREEHOUSE_QUARTER rows 3, js/treehouse-quarter.js, node
 * tools/build-treehouse-quarter.mjs): their streets load, the blocks lead to each other in a row (1100, 1200, 1300)
 * and Doon Way's signpost offers all three, every lot of a new block can be bought from the listing while the 1100
 * block is full, and a Groddle Gazette picked up while every lot was held still buys one when the new blocks open
 * (Austin 2026-12-07: "The paper is still good for treehouse purpose, even on a different day").
 *
 * Run: node --test tests/treehouse-blocks-1200.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, FakeEl, fakePixi } from './fake-scene.js';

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

const { TREEHOUSE_QUARTER, TREEHOUSE_LOTS: ALL_LOTS } = await import('../public/js/treehouse.js?v=9294dde3');
// Lane treeq: Doon Way's three blocks (the other quarters' have tests of their own, treehouse-quarters-treeq).
const TREEHOUSE_BLOCKS = TREEHOUSE_QUARTER.blocks;
const TREEHOUSE_LOTS = ALL_LOTS.filter((l) => TREEHOUSE_BLOCKS.some((b) => b.tsid === l.street));
const { floorYAt, lotDoorSpot } = await import('../public/js/treehouse-quarter.js?v=08ba91d0');
const { treehouseFeature, resetTreehouseForTests, _treehouseOnline, buyTreehouse } = await import('../public/js/features/treehouse-feature.js?v=5bd8590a');
const { LISTING_DAY_MS, LISTING_EPOCH_MS, listingDay, treehouseListing } = await import('../public/js/treehouse-listing.js?v=34ac8358');
const { loadStreetData } = await import('../public/js/street-loader.js?v=59ab0eb2');
const { gazetteFeature } = await import('../public/js/features/gazette-feature.js?v=b64c42eb');
const { GAZETTE_CLASS } = await import('../public/js/gazette.js?v=0491cadf');
const { addItem, countItem } = await import('../public/js/inventory.js?v=f2b875a0');
const { bindToolInventory, copyTags, createToolConditionState, setCopyTag } = await import('../public/js/tools.js?v=b7d8e78e');
const { ladderTopDeck } = await import('../public/js/street-model.js?v=f049b36b');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
  globalThis.fetch = fetchBefore;
});

const file = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid.replace(/^L/, 'G')}.json`), 'utf8'));
const [B1100, B1200, B1300, B1400] = TREEHOUSE_BLOCKS.map((b) => b.tsid);
const DOON = file(TREEHOUSE_QUARTER.parent);
const settle = () => new Promise((r) => setTimeout(r, 0));
const NOW = LISTING_EPOCH_MS + 38750 * LISTING_DAY_MS + 1000;
const DAY = listingDay(NOW);
const realNow = Date.now;
/** Where an arrival lands, world px, on the street it lands on. */
const landing = (street, arrive) => ({ x: arrive.x + street.bounds.l, y: arrive.y + street.bounds.t });

beforeEach(() => resetTreehouseForTests());

describe('the 1200 and 1300 blocks: streets of the index, built as the 1100', () => {
  it('each loads through the street loader, with its seven lots on porches up their pines', async () => {
    for (const b of TREEHOUSE_BLOCKS) {
      const s = await loadStreetData(b.tsid);
      assert.equal(s.tsid, b.tsid);
      assert.equal(s.label, `Doon Way Treehouses, ${b.x}${b.y}00 block`);
      assert.equal(s.hubId, '56');
      assert.deepEqual(s.quarter.block, { x: 1, y: b.y });
      assert.equal(s.quarter.price, 2000);
      assert.deepEqual(s.quarter.lots.map((l) => l.lot), b.lots.map((l) => l.lot));
      for (const l of s.treehouses.lots) {
        const porch = s.platforms.filter((p) => p.id.startsWith(`plat_treehouse_${l.lot}_`));
        assert.ok(Math.abs(floorYAt(porch, l.door.x) - l.door.y) <= 12, `${l.lot}: the door on its porch`);
        const spot = lotDoorSpot(s, l.lot);
        assert.ok(Math.abs(floorYAt(porch, spot.spawnX + s.bounds.l) - (spot.spawnY + s.bounds.t)) <= 12, `${l.lot}: a trip lands on the porch`);
        const ladder = s.ladders.find((d) => d.id === `ladder_treehouse_${l.lot}`);
        assert.ok(Number.isFinite(ladderTopDeck(s.platforms, ladder.x, ladder.y - ladder.h + 4, ladder.y)), `${l.lot}: the vine reaches the porch`);
      }
    }
  });

  it('the seven houses vary by block from the same six hanging treehouses, the same for a lot every time', () => {
    const styles = (b) => b.lots.map((l) => l.style).join(' ');
    assert.equal(styles(TREEHOUSE_BLOCKS[0]), 'gf01 gf04 gf02 gf05 gf03 gf06 gf01', 'the 1100 as it was');
    assert.equal(styles(TREEHOUSE_BLOCKS[1]), 'gf02 gf05 gf03 gf06 gf01 gf04 gf02');
    assert.equal(styles(TREEHOUSE_BLOCKS[2]), 'gf03 gf06 gf01 gf04 gf02 gf05 gf03');
    assert.equal(styles(TREEHOUSE_BLOCKS[3]), 'gf01 gf04 gf02 gf05 gf03 gf06 gf01');
    for (const b of TREEHOUSE_BLOCKS) assert.deepEqual(file(b.tsid).treehouses.lots.map((l) => l.style), b.lots.map((l) => l.style));
    assert.equal(new Set(TREEHOUSE_LOTS.map((l) => l.lot)).size, 28, 'no lot number twice');
    assert.deepEqual(TREEHOUSE_LOTS.map((l) => l.lot), [1105, 1115, 1125, 1135, 1145, 1155, 1165, 1205, 1215, 1225, 1235, 1245, 1255, 1265, 1305, 1315, 1325, 1335, 1345, 1355, 1365, 1405, 1415, 1425, 1435, 1445, 1455, 1465]);
  });
});

describe('the blocks in a row: 1100, 1200, 1300, and the way in from Doon Way', () => {
  it("Doon Way's QUARTER signpost offers the three blocks, each landing by its own signpost back", async () => {
    const sign = DOON.signposts.find((s) => s.id === 'signpost_treehouses');
    assert.deepEqual(sign.quarter, { style: 'normal', label: 'Doon Way Treehouses', cols: 1, rows: 4 });
    assert.deepEqual(sign.connects.map((c) => c.tsid), [B1100, B1200, B1300, B1400].map((t) => `L${t.slice(1)}`));
    for (const c of sign.connects) {
      const s = file(c.tsid);
      const back = s.signposts.find((p) => p.id === 'signpost_treehouses_exit');
      assert.equal(landing(s, c.arrive).x, back.x + 110);
      assert.equal(back.connects.at(-1).tsid, `L${TREEHOUSE_QUARTER.parent.slice(1)}`, 'its last way leads back to Doon Way');
      assert.equal(landing(DOON, back.connects.at(-1).arrive).x, sign.x + 90, 'landing beside the signpost that leads here');
    }
  });

  it('each signpost on leads to the next block, and the next one leads back, landing beside each other', async () => {
    const pairs = [[B1100, B1200], [B1200, B1300], [B1300, B1400]];
    for (const [a, b] of pairs) {
      const A = await loadStreetData(a);
      const B = await loadStreetData(b);
      const on = A.signposts.find((p) => p.id === 'signpost_treehouses_next');
      assert.ok(on, `${a}: a signpost on, after the loader`);
      const ways = (t) => [...[B1100, B1200, B1300, B1400].filter((x) => x !== t), TREEHOUSE_QUARTER.parent].map((x) => `L${x.slice(1)}`);
      assert.deepEqual(on.connects.map((c) => c.tsid), ways(a), `${a}: every other block, and back to Doon Way`);
      const back = B.signposts.find((p) => p.id === 'signpost_treehouses_exit');
      assert.deepEqual(back.connects.map((c) => c.tsid), ways(b), `${b}: the same`);
      const there = landing(B, on.connects.find((c) => c.tsid.slice(1) === b.slice(1)).arrive);
      const home = landing(A, back.connects.find((c) => c.tsid.slice(1) === a.slice(1)).arrive);
      assert.equal(there.x, back.x + 110, 'beside the next block\'s signpost back');
      assert.equal(home.x, on.x - 110, 'beside the signpost on');
      assert.ok(Math.abs(floorYAt(B.platforms, there.x) - there.y) <= 20, 'on the floor');
      assert.ok(Math.abs(floorYAt(A.platforms, home.x) - home.y) <= 20, 'on the floor');
    }
    const last = file(B1400);
    const lastRight = last.signposts.find((p) => p.id === 'signpost_treehouses_next');
    assert.ok(lastRight, '#1139: the 1400 right end has an exit signpost back to Doon Way');
    assert.equal(lastRight.connects.at(-1).tsid, `L${TREEHOUSE_QUARTER.parent.slice(1)}`);
    const graph = JSON.parse(readFileSync(join(root, 'public/assets/content/signpost-graph.json'), 'utf8'));
    const edges = graph.streets;
    for (const [a, b] of [...pairs, ...pairs.map(([x, y]) => [y, x])]) assert.ok((edges[a] || []).includes(b), `the route ${a} to ${b}`);
  });
});

/** A page on a block (`tsid`): solo or online, with `currants`, a home street and a dialogue that says yes. */
async function blockPage(tsid, { mode = 'solo', answer = null, query = null, currants = 5000 } = {}) {
  const street = await loadStreetData(tsid);
  const targets = new Set();
  const handlers = {};
  const sent = [];
  const client = { me: { id: 7 }, on: (k, fn) => { handlers[k] = fn; return () => {}; }, owed: (k, fn) => { handlers[`owed:${k}`] = fn; return () => {}; }, send: (t, body) => { sent.push([t, body]); return true; } };
  const log = { data: {}, toasts: [] };
  const e = {
    mode, started: true, PIXI: testPixi, entityLayer: new Display(), street, log, sent, handlers,
    player: { x: 0, y: 0, vx: 0, vy: 0 },
    pc: { currants },
    inv: {},
    param: () => null,
    setData: (k, v) => { log.data[k] = v; },
    save() {},
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    playSound() {},
    updateHud() {},
    refreshPack() {},
    busy: () => false,
    acting: () => false,
    homeContext: () => ({ inHome: false, owned: true }),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    targets,
    scriptedDialogue: (o) => o.onComplete(),
    query: (hook, ...args) => {
      if (query) { const v = query(hook, ...args); if (v !== undefined) return v; }
      if (hook === 'realtimeClient') return client;
      if (hook === 'ledgerReceipt') return true;
      if (hook === 'treehouseGiveBack') return { ok: true };
      return null;
    },
  };
  treehouseFeature.init(e);
  treehouseFeature.restore(undefined, e);
  if (mode === 'multiplayer') {
    _treehouseOnline(e).account = { quarter: async () => (typeof answer === 'function' ? answer() : answer), quarterLook: async () => ({ status: 'saved' }) };
  }
  treehouseFeature.onStreetEnter(street, e);
  await settle();
  await settle();
  e.deliver = async (kind, msg) => { handlers[`msg:${kind}`]?.({ t: kind, ...msg }); await settle(); await settle(); };
  return e;
}

const doors = (e) => [...e.targets].filter((t) => t.classId === 'treehouse_door');

/** A pack with Gazette copies of `days` (pack order), and a query that answers the Gazette's hooks and counts
 * packTakeUnit (the pack sync Drop and Recycle use). */
function gazettePack(days) {
  const inv = {};
  const toolState = bindToolInventory(createToolConditionState(), inv);
  for (const d of days) {
    addItem(inv, GAZETTE_CLASS, 1);
    setCopyTag(toolState, GAZETTE_CLASS, countItem(inv, GAZETTE_CLASS) - 1, String(d));
  }
  const taken = [];
  const query = (hook, ...args) => {
    const eng = args.at(-1);
    if (hook === 'gazetteToday') return gazetteFeature.gazetteToday(eng);
    if (hook === 'gazetteHint') return 'Groddle Meadow';
    if (hook === 'gazetteUseForPurchase') return gazetteFeature.gazetteUseForPurchase(eng);
    if (hook === 'packTakeUnit') { taken.push(args.slice(0, 3)); return true; }
    return undefined;
  };
  return { inv, toolState, taken, query, attach(e) { e.inv = inv; e.toolState = toolState; const acts = []; e.pushActivity = (l) => acts.push(l); e.acts = acts; return e; } };
}

describe('buying in the new blocks', () => {
  beforeEach(() => { Date.now = () => NOW; });
  after(() => { Date.now = realNow; });

  it('solo: every lot of the 1200 and 1300 blocks is listed and can be bought', async () => {
    for (const b of TREEHOUSE_BLOCKS.slice(1)) {
      for (const l of b.lots) {
        resetTreehouseForTests();
        const e = await blockPage(b.tsid);
        assert.equal(doors(e).find((d) => d.state.lot === l.lot)?.state.sale, true, `${l.lot}: its For Sale board`);
        buyTreehouse(e, l.lot);
        await settle();
        assert.deepEqual(treehouseFeature.treehouseHeld(e), { street: b.tsid, lot: l.lot, style: l.style, paid: 2000, day: DAY }, `${l.lot} bought`);
        assert.equal(e.pc.currants, 3000);
      }
    }
  });

  it('online, two blocks: with the 1100 block full, a lot of the 1200 is listed and sells; the full one sells nothing', async () => {
    const full = { lots: TREEHOUSE_BLOCKS[0].lots.map((l, i) => ({ lot: l.lot, owner: { id: 20 + i, name: `Owner ${i}` } })), held: { lot: null, apartment: null, treehouse: null } };
    const empty = { lots: [], held: { lot: null, apartment: null, treehouse: null } };
    // The realtime server's listing: every free lot (treehouse_listing.go), here the 1200 and 1300 blocks'.
    const held = Object.fromEntries(TREEHOUSE_BLOCKS[0].lots.map((l) => [`${B1100.slice(1)}#${l.lot}`, DAY - 1]));
    const L = treehouseListing({ day: DAY, held });
    // Doon Way's 21 open lots plus Tii Street's 28, Pasha's Place's 14 (its tall block's 12 sell later), Vuos Bosca's 14, and Fairgower Lane's 7.
    assert.equal(L.listed.length, 21 + 28 + 14 + 14 + 7);
    const listing = { day: DAY, listed: L.listed, sold: [], endsIn: 60000 };

    const old = await blockPage(B1100, { mode: 'multiplayer', answer: full });
    await old.deliver('treehouse_listing', listing);
    assert.ok(doors(old).every((d) => !d.state.sale && d.state.other), 'every 1100 lot held, none for sale');

    resetTreehouseForTests();
    const site = { ...empty };
    const e = await blockPage(B1200, { mode: 'multiplayer', answer: () => site });
    await e.deliver('treehouse_listing', listing);
    assert.deepEqual(doors(e).map((d) => [d.state.lot, d.state.sale]), TREEHOUSE_BLOCKS[1].lots.map((l) => [l.lot, true]));
    buyTreehouse(e, 1235);
    assert.deepEqual(e.sent.at(-1), ['quarter_claim', { lot: 1235 }]);
    site.held = { ...site.held, treehouse: { street: B1200, lot: 1235, style: 'gf06', paid: 2000 } };
    site.lots = [{ lot: 1235, owner: { id: 7, name: 'Me' } }];
    await e.deliver('quarter_claimed', { status: 'settled', lot: 1235, currants: 2000, op: 'op-1200' });
    assert.equal(e.pc.currants, 3000);
    assert.deepEqual(treehouseFeature.treehouseHeld(e), { street: B1200, lot: 1235, style: 'gf06', paid: 2000, day: DAY });
  });

  it('a settled purchase uses up one Gazette, the oldest, through the pack sync; solo the same', async () => {
    const used = 'Your Groddle Gazette went with the paperwork.';
    // Solo: two copies (D-2, D); the oldest goes.
    const solo = gazettePack([DAY, DAY - 2]);
    const s = solo.attach(await blockPage(B1200, { query: solo.query }));
    buyTreehouse(s, 1215);
    await settle();
    assert.equal(treehouseFeature.treehouseHeld(s)?.lot, 1215);
    assert.equal(countItem(s.inv, GAZETTE_CLASS), 1);
    assert.deepEqual(copyTags(s.toolState, GAZETTE_CLASS), [String(DAY)], 'the older copy went');
    assert.deepEqual(solo.taken, [[GAZETTE_CLASS, 1, 1]]);
    assert.ok(s.acts.includes(used) && s.log.toasts.includes(used));

    // Online: nothing goes when the claim is sent, one copy once it settles.
    resetTreehouseForTests();
    const site = { lots: [], held: { lot: null, apartment: null, treehouse: null } };
    const on = gazettePack([DAY - 1]);
    const e = on.attach(await blockPage(B1300, { mode: 'multiplayer', answer: () => site, query: on.query }));
    const L = treehouseListing({ day: DAY, held: {} });
    await e.deliver('treehouse_listing', { day: DAY, listed: L.listed, sold: [], endsIn: 60000 });
    buyTreehouse(e, 1325);
    assert.deepEqual(e.sent.at(-1), ['quarter_claim', { lot: 1325 }]);
    assert.equal(countItem(e.inv, GAZETTE_CLASS), 1, 'kept while the claim is out');
    site.held = { ...site.held, treehouse: { street: B1300, lot: 1325, style: 'gf01', paid: 2000 } };
    await e.deliver('quarter_claimed', { status: 'settled', lot: 1325, currants: 2000, op: 'op-1325' });
    assert.equal(countItem(e.inv, GAZETTE_CLASS), 0);
    assert.deepEqual(on.taken, [[GAZETTE_CLASS, 0, 1]]);
    assert.ok(e.acts.includes(used));
  });

  it('a refused claim keeps the Gazette', async () => {
    const site = { lots: [], held: { lot: null, apartment: null, treehouse: null } };
    const on = gazettePack([DAY]);
    const e = on.attach(await blockPage(B1200, { mode: 'multiplayer', answer: () => site, query: on.query }));
    const L = treehouseListing({ day: DAY, held: {} });
    await e.deliver('treehouse_listing', { day: DAY, listed: L.listed, sold: [], endsIn: 60000 });
    buyTreehouse(e, 1245);
    assert.deepEqual(e.sent.at(-1), ['quarter_claim', { lot: 1245 }]);
    await e.deliver('quarter_claimed', { status: 'refused', why: 'taken', lot: 1245, text: 'Someone else bought that lot first.' });
    assert.equal(treehouseFeature.treehouseHeld(e), null);
    assert.equal(countItem(e.inv, GAZETTE_CLASS), 1, 'the copy stays');
    assert.deepEqual(on.taken, []);
    assert.equal(e.pc.currants, 5000);
  });

  it("a Gazette picked up while every lot was held still buys one when the new blocks open, the next day too", async () => {
    // Day D: the 1100 block full, nothing listed (as live before the new blocks); the player picks up D's copy.
    const allHeld = Object.fromEntries(TREEHOUSE_BLOCKS[0].lots.map((l) => [`${B1100.slice(1)}#${l.lot}`, DAY - 1]));
    assert.equal(treehouseListing({ day: DAY, held: allHeld, lots: TREEHOUSE_LOTS.filter((l) => l.street === B1100) }).listed.length, 0, 'nothing for sale then');
    const inv = {};
    addItem(inv, GAZETTE_CLASS, 1);
    // The new blocks open the next Groddle day: that copy is a day old and still buys.
    Date.now = () => NOW + LISTING_DAY_MS;
    const e = await blockPage(B1300, { query: (hook, eng) => (hook === 'gazetteToday' ? gazetteFeature.gazetteToday(eng) : hook === 'gazetteHint' ? 'Groddle Meadow' : undefined) });
    e.inv = inv;
    buyTreehouse(e, 1305);
    await settle();
    assert.equal(treehouseFeature.treehouseHeld(e)?.lot, 1305, e.log.data.treehouseLast);
    // Without any copy the board says where today's blew.
    resetTreehouseForTests();
    const none = await blockPage(B1300, { query: (hook, eng) => (hook === 'gazetteToday' ? gazetteFeature.gazetteToday(eng) : hook === 'gazetteHint' ? 'Groddle Meadow' : undefined) });
    buyTreehouse(none, 1315);
    assert.equal(none.log.data.treehouseLast, "Buying a treehouse takes a Groddle Gazette. Today's copy blew somewhere into Groddle Meadow.");
    assert.equal(treehouseFeature.treehouseHeld(none), null);
  });
});
