/**
 * I919: Make uses what is in your own Storage Display Boxes on the floor you stand on, after the pack and the
 * Refrigerator (js/making-larder.js, js/features/making-larder-feature.js). A box that is for sale is left alone, by
 * the page and by the site (site src/CraftyStorage.php "unsold"). Nothing is made twice and nothing is lost.
 * Run: node --test tests/make-from-display-boxes-i919.test.js
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REFRIGERATOR_CLASS } from '../public/js/refrigerator.js?v=80989f10';
import { SDB_CLASS } from '../public/js/home-storage.js?v=288c03d1';
import { larderCounts, larderLine, larderPlan } from '../public/js/making-larder.js?v=11688a8e';
import { LARDER_TEXT, makingLarderFeature as larder } from '../public/js/features/making-larder-feature.js?v=fe5a239b';
import { homesFeature } from '../public/js/features/homes-feature.js?v=eebd7972';
import { homeStorageFeature } from '../public/js/features/home-storage-feature.js?v=be21f54d';
import { HAS_SITE, sitePath } from '../tools/repos.mjs';
import { HAS_PHP } from './php.js';
import { runPhpHarness } from './crafty-storage-harness.js';

const s = (classTsid, count, more = {}) => ({ classTsid, count, ...more });
const box = (id, display, more = {}) => ({ id, classTsid: SDB_CLASS, x: 300, y: 560, display, ...more });
const fridge = (id, contents) => ({ id, classTsid: REFRIGERATOR_CLASS, x: 300, y: 560, contents });
const RECIPE = { key: 'plate', inputs: [{ classTsid: 'cheese', qty: 3 }] };
const wait = () => new Promise((r) => setTimeout(r, 15));
const settle = async () => { for (let i = 0; i < 6; i += 1) await wait(); };

let st;
const real = homesFeature._state;
function stand(placed, scene = { room: 'interior' }) {
  st = { houseDecor: { placed }, floors: { upper: [] }, towerDecor: [], scene };
  st.decor = st.houseDecor;
  larder._reset();
}
function engineWith(inv, extra = {}) {
  const e = {
    mode: 'solo', inv, said: [], data: {}, asked: [], homeContext: () => ({ inHome: true }),
    query(h) { e.asked.push(h); return null; },
    toast(t) { e.said.push(t); }, pushActivity(t) { e.said.push(t); }, setData(k, v) { e.data[k] = v; }, save() {}, playSound() {}, refreshPack() {}, updateHud() {}, ...extra,
  };
  larder.init(e);
  return e;
}
const inBoxes = (cls = 'cheese') => st.houseDecor.placed.reduce((n, p) => n + (p.display?.classTsid === cls ? p.display.count : 0), 0);

before(() => { homesFeature._state = () => st; });
beforeEach(() => stand([]));
after(() => { homesFeature._state = real; larder._setSiteTake(null); });

describe('I919 rules', () => {
  it('the Refrigerator first, then the boxes; not one for sale, not copies of their own', () => {
    const decor = { placed: [
      box(1, s('cheese', 6)), fridge(2, [s('cheese', 2)]), box(3, s('cheese', 9), { selling: true, price: 5 }), box(4, s('cheese', 4, { tags: [null, { name: 'Old' }] })),
      box(5, null), { id: 6, classTsid: 'bag_furniture_cabinet', contents: [s('cheese', 50)] },
    ] };
    assert.deepEqual(larderCounts(decor), { cheese: { fridge: 2, boxes: 6 } });
    assert.deepEqual(larderPlan(decor, { cheese: 5 }).map((p) => [p.kind, p.pid, p.n, p.count]), [['cab', 2, 2, 2], ['sdb', 1, 3, 6]]);
    assert.equal(larderPlan(decor, { cheese: 9 }), null, 'never reaches into the shop');
  });

  it('says where the rest comes from', () => {
    assert.deepEqual(larderLine(0, { boxes: 6 }, 3), { here: 'None here, ', there: '6 in your display boxes', short: false });
    assert.deepEqual(larderLine(1, { fridge: 2, boxes: 6 }, 30), { here: 'You have 1 here, ', there: '2 in the Refrigerator, 6 in your display boxes', short: true });
  });
});

describe('I919 on your own', () => {
  it('moves only what is short into the pack, empties the box cleanly, and tells the room', () => {
    stand([box(1, s('cheese', 5))]);
    const e = engineWith({ cheese: 1 });
    assert.equal(larder.makingLarderPull(RECIPE, 2, () => assert.fail('goes straight on'), e), null);
    assert.deepEqual([e.inv.cheese, inBoxes(), st.houseDecor.placed[0].display], [6, 0, undefined]);
    assert.equal(e.said[0], 'You took 5 Cheeses out of your display boxes.');
    assert.ok(e.asked.includes('displayBoxesUsed'));
  });

  it('no room in the pack, or not enough: nothing moves', () => {
    stand([box(1, s('cheese', 5))]);
    let e = engineWith({}, { query: (h) => (h === 'packRoom' ? 0 : null) });
    assert.equal(larder.makingLarderPull(RECIPE, 1, null, e), true);
    assert.deepEqual([e.said, inBoxes()], [[LARDER_TEXT.noRoom('your display boxes')], 5]);
    e = engineWith({});
    assert.equal(larder.makingLarderPull(RECIPE, 2, null, e), null);
    assert.deepEqual([e.inv.cheese || 0, inBoxes()], [0, 5]);
  });

  it('asks the storage feature whether a box is for sale, and takes its word', () => {
    stand([box(1, s('cheese', 5))]);
    const e = engineWith({}, { query: (h) => (h === 'displayBoxForSale' ? true : null) });
    assert.equal(larder.makingLarderLine('cheese', 3, e), null);
    assert.equal(larder.makingLarderPull(RECIPE, 1, null, e), null);
    assert.equal(inBoxes(), 5);
    assert.equal(homeStorageFeature.displayBoxForSale(box(1, s('cheese', 5), { selling: true, price: 4 }), { mode: 'solo', query: () => null }), true);
    assert.equal(homeStorageFeature.displayBoxForSale(box(1, s('cheese', 5)), { mode: 'solo', query: () => null }), false);
  });
});

describe('I919 online', () => {
  const online = (inv, extra) => engineWith(inv, { mode: 'multiplayer', ...extra });

  it('one take a box, with the count this page saw; two presses make one batch', async () => {
    stand([box(7, s('cheese', 6))]);
    const e = online({});
    const asked = [];
    let again = 0;
    larder._setSiteTake(async (q) => { asked.push(q); await wait(); return { ok: true, taken: q.n }; }, async () => true);
    assert.equal(larder.makingLarderPull(RECIPE, 1, () => { again += 1; }, e), true);
    assert.equal(larder.makingLarderPull(RECIPE, 1, () => { again += 1; }, e), true);
    await settle();
    assert.deepEqual(asked.map((q) => [q.kind, q.place, q.floor, q.pid, q.cls, q.n, q.expectedCount]), [['sdb', 'house', 0, 7, 'cheese', 3, 6]]);
    assert.deepEqual([again, e.inv.cheese, inBoxes()], [1, 3, 3]);
  });

  it('the count changed: refused, nothing moves, and the row then says what is really there', async () => {
    stand([box(7, s('cheese', 6))]);
    const e = online({});
    larder._setSiteTake(async () => ({ ok: false, why: 'stale', available: 4 }), async () => true);
    larder.makingLarderPull(RECIPE, 1, () => assert.fail('not made'), e);
    await settle();
    assert.deepEqual([e.inv.cheese || 0, inBoxes(), e.said.at(-1)], [0, 6, LARDER_TEXT.changed.boxes]);
    assert.ok(e.asked.includes('displayBoxesAsk'), 'and it asks for the sale it had not heard of');
    larder.onSceneEnter();
    assert.equal(larder.makingLarderLine('cheese', 3, e).there, '4 in your display boxes');
    let expected = 0;
    larder._setSiteTake(async (q) => { expected = q.expectedCount; return { ok: true, taken: q.n }; }, async () => true);
    larder.makingLarderPull(RECIPE, 1, () => {}, e);
    await settle();
    assert.deepEqual([expected, e.inv.cheese, inBoxes()], [4, 3, 3], 'the next press asks for what the site has');
  });

  it('put up for sale from another page: refused, nothing moves', async () => {
    stand([box(7, s('cheese', 6))]);
    const e = online({});
    larder._setSiteTake(async () => ({ ok: false, why: 'for_sale', available: 0 }), async () => true);
    larder.makingLarderPull(RECIPE, 1, () => assert.fail('not made'), e);
    await settle();
    assert.deepEqual([e.inv.cheese || 0, inBoxes()], [0, 6]);
  });

  it('Removed by hand while the site was asked: not in the pack twice', async () => {
    stand([box(7, s('cheese', 3))]);
    const e = online({});
    larder._setSiteTake(async (q) => { delete st.houseDecor.placed[0].display; e.inv.cheese = 3; return { ok: true, taken: q.n }; }, async () => true);
    larder.makingLarderPull(RECIPE, 1, () => {}, e);
    await settle();
    assert.equal(e.inv.cheese, 3);
  });

  it('the request itself names the box and asks for one that is not for sale', () => {
    const src = readFileSync(new URL('../public/js/features/craftybot-feature.js', import.meta.url), 'utf8');
    assert.match(src, /box \? \{ unsold: true \} : \{ slot \}/);
  });
});

describe('I919 at the site', () => {
  it('refuses a selling box, a changed count and another player\'s box; takes the rest once', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('make_from_boxes');
    assert.deepEqual([r.selling.status, r.selling.why], ['refused', 'for_sale']);
    assert.equal(r.bot.status, 'settled', 'the Crafty Bot still reaches it, as before');
    assert.deepEqual([r.first.status, r.first.taken, r.first.remaining], ['settled', 3, 5]);
    assert.deepEqual([r.again.again, r.again.taken], [true, 3]);
    assert.deepEqual([r.stale.why, r.stale.available], ['stale', 5]);
    assert.deepEqual(r.other, { error: 'forbidden' });
    assert.deepEqual([r.pack.grain, r.left], [3, 5], 'once, and nothing lost');
    assert.ok(sitePath('src/CraftyStorage.php'));
  });
});
