/**
 * Austin 2026-12-09: the Imitation Grichmas Yeti, 99 for the world (js/rare-stock.js,
 * features/rare-stock-feature.js; the server's count is rare_stock.go).
 * Glitch: catalog_stores.js store 25 (1628-1631) {limited_edition_imitation_grichmas_yeti, cost
 * 3000000, total_quantity 99}, counted by players/inc_stores.js (getStoreItems 520-541,
 * storeAdjustInventory 568-582, storeBuy 208-214), no season gate.
 * Run: node --test tests/rare-stock.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { RARE_STOCK, RARE_STOCK_TEXT, giveBackRareStock, rareStockLine, rareStockOf, readRareStockFrame, readRareStockTook, takeRareStock } from '../public/js/rare-stock.js?v=e33d3e71';
import { rareStockFeature } from '../public/js/features/rare-stock-feature.js?v=ea5718dd';
import { ANSWER_WAIT_FALLBACK_MS } from '../public/js/online-request.js?v=5fa7a635';
import { RARE_STORE, ensureRareItems, rareStoreProfile } from '../public/js/quest-rooms/penalty.js?v=4c2fe819';
import { RARE_VENDOR_OFFERS } from '../public/js/rare-vendor.js?v=f0bb869c';
import { vendorBuy } from '../public/js/vendor.js?v=aaba3578';
import { createInventory, countItem } from '../public/js/inventory.js?v=f2b875a0';

const YETI = 'limited_edition_imitation_grichmas_yeti';
const root = join(import.meta.dirname, '..');
const STORES = join(root, '..', 'glitch-GameServerJS', 'items', 'catalog_stores.js');

function soloEngine() {
  const data = {};
  return { mode: 'solo', data, saves: 0, setData(k, v) { data[k] = v; }, save() { this.saves++; } };
}

/** A multiplayer engine whose realtime client records what is sent and lets the test answer. */
function onlineEngine() {
  const handlers = {};
  const sent = [];
  const client = { on(k, fn) { handlers[k] = fn; }, send(t, p) { sent.push({ t, ...p }); return true; } };
  const engine = { mode: 'multiplayer', data: {}, refreshed: 0, setData(k, v) { this.data[k] = v; }, query: (k) => (k === 'realtimeClient' ? client : undefined), refreshShop() { this.refreshed++; }, save() {} };
  return { engine, sent, hear: (t, m) => handlers[`msg:${t}`]?.({ t, ...m }) };
}

describe('the Imitation Grichmas Yeti at the Extremely Rare Items Vendor', () => {
  it('is Glitch\'s row: 3,000,000 currants, 99 for sale', { skip: !existsSync(STORES) && 'needs ../glitch-GameServerJS' }, () => {
    const sandbox = {};
    vm.runInNewContext(`${readFileSync(STORES, 'utf8')}\nthis.stores = stores;`, sandbox);
    const row = sandbox.stores[25].items.find((r) => r.class_tsid === YETI);
    assert.equal(row.cost, 3000000);
    assert.equal(row.total_quantity, 99);
    assert.equal(RARE_STOCK[YETI].total, 99);
    assert.equal(RARE_STORE.offers.find((o) => o.classTsid === YETI).cost, 3000000);
  });

  it('is on both store 25 shelves at 3,000,000, in any season (Glitch had no season gate)', () => {
    for (const profile of [rareStoreProfile(), rareStoreProfile(RARE_VENDOR_OFFERS)]) {
      const o = profile.offers.find((x) => x.classTsid === YETI);
      assert.equal(o.buyPrice, 3000000);
      assert.equal(profile.storeId, 25);
    }
  });

  it('a buy takes 3,000,000 currants and gives the yeti', () => {
    ensureRareItems();
    const pc = { currants: 3_500_000 };
    const inv = createInventory();
    const r = vendorBuy(pc, inv, rareStoreProfile(RARE_VENDOR_OFFERS).offers, YETI, 1);
    assert.equal(r.ok, true);
    assert.equal(pc.currants, 500_000);
    assert.equal(countItem(inv, YETI), 1);
  });

  it('counts as getStoreItems did: at most what is left, and none past 99', () => {
    const sold = {};
    assert.deepEqual(rareStockOf(YETI, sold), { left: 99, total: 99 });
    assert.equal(rareStockOf('antique_spigot', sold), null, 'the other rows stay uncounted');
    sold[YETI] = 97;
    assert.deepEqual(takeRareStock(sold, YETI, 5), { ok: true, n: 2, left: 0 });
    assert.deepEqual(takeRareStock(sold, YETI, 1), { ok: false, text: RARE_STOCK_TEXT.gone, left: 0 });
    assert.equal(takeRareStock(sold, YETI, 0).text, RARE_STOCK_TEXT.zero);
    giveBackRareStock(sold, YETI, 1);
    assert.equal(sold[YETI], 98);
    assert.equal(rareStockLine({ left: 12, total: 99 }), '<b>12 left</b> of 99 for sale');
  });
});

describe('solo: each save its own 99', () => {
  it('sells the 99th, refuses the 100th, and keeps the count in the save', async () => {
    const engine = soloEngine();
    rareStockFeature._reset();
    rareStockFeature.restore({ sold: { [YETI]: 98, bogus_class: 4 } });
    assert.deepEqual(rareStockFeature.vendorStock(YETI, engine), { left: 1, total: 99 });
    assert.equal(rareStockFeature.vendorStock('apple', engine), null);
    assert.equal(rareStockFeature.vendorStockTake('apple', 1, engine), null, 'an uncounted class is not asked');
    assert.deepEqual(await rareStockFeature.vendorStockTake(YETI, 1, engine), { ok: true, n: 1, left: 0 });
    const no = await rareStockFeature.vendorStockTake(YETI, 1, engine);
    assert.equal(no.ok, false);
    assert.equal(no.text, 'This store no longer sells that item.');
    assert.deepEqual(rareStockFeature.save(), { sold: { [YETI]: 99 } });
    assert.ok(engine.saves >= 1);
    assert.equal(engine.data.rareStock, `${YETI}:0/99`);
    // Another save starts with its own 99.
    rareStockFeature.restore({});
    assert.deepEqual(rareStockFeature.vendorStock(YETI, engine), { left: 99, total: 99 });
    // A take the buy then refused goes back.
    await rareStockFeature.vendorStockTake(YETI, 1, engine);
    rareStockFeature.vendorStockGiveBack(YETI, 1, engine);
    assert.deepEqual(rareStockFeature.save(), { sold: { [YETI]: 0 } });
    rareStockFeature._reset();
  });
});

describe('online: the server\'s count', () => {
  it('asks the server before a buy and buys only on its yes', async () => {
    rareStockFeature._reset();
    rareStockFeature._persist = async () => {};
    const { engine, sent, hear } = onlineEngine();
    rareStockFeature.onStreetEnter(null, engine);
    assert.equal(rareStockFeature.vendorStock(YETI, engine), null, 'nothing shown before the server says');
    // Store 25 opens: the page asks how many are left.
    engine.shopOpen = (k) => k === 'rare_items';
    rareStockFeature.onTick(16, 0, engine);
    assert.deepEqual(sent.at(-1), { t: 'rare_stock_sync' });
    hear('rare_stock', { stock: { [YETI]: { left: 3, total: 99 } } });
    assert.deepEqual(rareStockFeature.vendorStock(YETI, engine), { left: 3, total: 99 });
    assert.ok(engine.refreshed >= 1);
    // A take: yes.
    const p = rareStockFeature.vendorStockTake(YETI, 1, engine);
    await new Promise((r) => setTimeout(r, 0));
    const ask = sent.at(-1);
    assert.equal(ask.t, 'rare_stock_take');
    assert.equal(ask.c, YETI);
    assert.equal(ask.n, 1);
    hear('rare_stock_took', { req: ask.req, c: YETI, ok: true, n: 1, left: 2, total: 99 });
    assert.deepEqual(await p, { req: ask.req, c: YETI, ok: true, n: 1, left: 2, total: 99 });
    assert.deepEqual(rareStockFeature.vendorStock(YETI, engine), { left: 2, total: 99 });
    // The 100th: the server's no is the answer.
    const q = rareStockFeature.vendorStockTake(YETI, 1, engine);
    await new Promise((r) => setTimeout(r, 0));
    hear('rare_stock_took', { req: sent.at(-1).req, c: YETI, ok: false, text: 'This store no longer sells that item.', left: 0, total: 99 });
    const no = await q;
    assert.equal(no.ok, false);
    assert.equal(no.text, 'This store no longer sells that item.');
    assert.equal(rareStockFeature.vendorStockGiveBack(YETI, 1, engine), null, 'online nothing is given back by the page');
    rareStockFeature._persist = null;
    rareStockFeature._reset();
  });

  it('a take with no answer is refused in the same words, on the shared request wait (R26)', async () => {
    rareStockFeature._reset();
    rareStockFeature._persist = async () => {};
    let t = 1_000_000;
    rareStockFeature._now = () => t;
    const { engine, sent, hear } = onlineEngine();
    rareStockFeature.onStreetEnter(null, engine);
    hear('rare_stock', { stock: { [YETI]: { left: 5, total: 99 } } });
    const p = rareStockFeature.vendorStockTake(YETI, 1, engine);
    await new Promise((r) => setTimeout(r, 0));
    const ask = sent.at(-1);
    assert.equal(ask.t, 'rare_stock_take');
    let settled = null;
    p.then((r) => { settled = r; });
    // Not yet: just under the wait (no hello: js/online-request.js ANSWER_WAIT_FALLBACK_MS).
    t += ANSWER_WAIT_FALLBACK_MS - 1;
    rareStockFeature.onTick(16, 0, engine);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(settled, null, 'still waiting');
    t += 1;
    rareStockFeature.onTick(16, 0, engine);
    assert.deepEqual(await p, { ok: false, text: "The vendor didn't answer. Try again in a moment." });
    assert.equal(engine.data.rareStockLast, `refused:${YETI}:The vendor didn't answer. Try again in a moment.`);
    // Its answer, late: the count is kept, the refusal stands.
    hear('rare_stock_took', { req: ask.req, c: YETI, ok: true, n: 1, left: 4, total: 99 });
    assert.deepEqual(rareStockFeature.vendorStock(YETI, engine), { left: 4, total: 99 });
    assert.equal(engine.data.rareStockLast, `refused:${YETI}:The vendor didn't answer. Try again in a moment.`);
    // A take the socket cannot send is refused at once, in the same words.
    const down = onlineEngine();
    rareStockFeature._reset();
    rareStockFeature._persist = async () => {};
    down.engine.query = (k) => (k === 'realtimeClient' ? { on() {}, send() { return false; } } : undefined);
    assert.deepEqual(await rareStockFeature.vendorStockTake(YETI, 1, down.engine), { ok: false, text: "The vendor didn't answer. Try again in a moment." });
    rareStockFeature._persist = null;
    rareStockFeature._now = null;
    rareStockFeature._reset();
  });

  it('reads only well-formed frames', () => {
    assert.deepEqual(readRareStockFrame({ stock: { [YETI]: { left: 4, total: 99 }, apple: { left: 1, total: 2 } } }), { [YETI]: { left: 4, total: 99 } });
    assert.equal(readRareStockFrame({}), null);
    assert.equal(readRareStockTook({ c: YETI, ok: true, n: 1 }), null, 'no req');
    assert.equal(readRareStockTook({ req: 'x', c: YETI, ok: true, n: 0 }), null);
  });
});

describe('the store asks the count before it sells a counted row (game.js)', () => {
  it('takes first, buys what was given, gives a refused buy back; shows the left line and "all out!"', () => {
    const src = readFileSync(join(root, 'public/game.js'), 'utf8');
    const take = src.indexOf("features.query('vendorStockTake', cls, want, engine)");
    const buy = src.indexOf('r = noteVendor(vendorBuy(pc, inv, offers, cls, took.n));');
    assert.ok(take > 0 && buy > take);
    assert.match(src, /if \(!r\.ok\) features\.query\('vendorStockGiveBack', cls, took\.n, engine\);/);
    assert.match(src, /<p class="vendor-stock">\$\{rareStockLine\(stock\)\}<\/p>/);
    assert.match(src, /allOut \? RARE_STOCK_TEXT\.shelf : priceText\(row\.price\)/);
  });
});
