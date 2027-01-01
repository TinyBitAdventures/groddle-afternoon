/**
 * I1324 (Austin 2026-12-30: "Yes, with a switch that starts off"): Make uses what is in your cabinets, after the pack,
 * the Refrigerator and the display boxes, and only a cabinet whose own Use for making switch is on: by the page
 * (js/making-larder.js, js/features/making-larder-feature.js) and by the site (src/CraftyStorage.php "making").
 * Run: node --test tests/make-from-cabinets-i1324.test.js
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { REFRIGERATOR_CLASS } from '../public/js/refrigerator.js?v=80989f10';
import { SDB_CLASS } from '../public/js/home-storage.js?v=2365e9e0';
import { larderCounts, larderLine, larderPlan } from '../public/js/making-larder.js?v=2edce6e6';
import { LARDER_TEXT, makingLarderFeature as larder } from '../public/js/features/making-larder-feature.js?v=456a7b77';
import { homesFeature } from '../public/js/features/homes-feature.js?v=5bb76b20';
import { normalizeHomeDecorState } from '../public/js/home-decor.js?v=dde7b7b5';
import { HAS_SITE } from '../tools/repos.mjs';
import { HAS_PHP } from './php.js';
import { runPhpHarness } from './crafty-storage-harness.js';

const CABINET = 'bag_furniture_cabinet';
const s = (classTsid, count, more = {}) => ({ classTsid, count, ...more });
const cab = (id, contents, making) => ({ id, classTsid: CABINET, x: 300, y: 560, contents, ...(making === undefined ? {} : { making }) });
const RECIPE = { key: 'plate', inputs: [{ classTsid: 'cheese', qty: 3 }] };
const wait = () => new Promise((r) => setTimeout(r, 15));
const settle = async () => { for (let i = 0; i < 6; i += 1) await wait(); };

let st;
const real = homesFeature._state;
function stand(placed) {
  st = { houseDecor: { placed }, floors: { upper: [] }, towerDecor: [], scene: { room: 'interior' } };
  st.decor = st.houseDecor;
  larder._reset();
}
function engineWith(inv, extra = {}) {
  const e = {
    mode: 'solo', inv, said: [], data: {}, homeContext: () => ({ inHome: true }), query: () => null,
    toast(t) { e.said.push(t); }, pushActivity(t) { e.said.push(t); }, setData(k, v) { e.data[k] = v; }, save() {}, playSound() {}, refreshPack() {}, updateHud() {}, ...extra,
  };
  larder.init(e);
  return e;
}
before(() => { homesFeature._state = () => st; });
beforeEach(() => stand([]));
after(() => { homesFeature._state = real; larder._setSiteTake(null); });

describe('I1324 rules', () => {
  it('last of all, and only a cabinet that says so', () => {
    const decor = { placed: [
      cab(1, [s('cheese', 50)]), cab(2, [s('cheese', 40)], false), cab(3, [s('cheese', 30)], 1), cab(4, [s('cheese', 4), null, s('cheese', 3), s('cheese', 9, { name: 'Mine' }), s('cheese', 9, { contents: [s('cheese', 1)] })], true),
      { id: 5, classTsid: SDB_CLASS, display: s('cheese', 2) }, { id: 6, classTsid: REFRIGERATOR_CLASS, contents: [s('cheese', 1)] },
    ] };
    assert.deepEqual(larderCounts(decor), { cheese: { fridge: 1, boxes: 2, cabinets: 7 } });
    assert.deepEqual(larderPlan(decor, { cheese: 5 }).map((p) => [p.kind, p.pid, p.slot, p.n, p.making]), [['cab', 6, 0, 1, undefined], ['sdb', 5, null, 2, undefined], ['cab', 4, 2, 2, true]]);
    assert.equal(larderPlan(decor, { cheese: 11 }), null, 'the ones that are off are never reached into');
  });

  it('says where the rest comes from', () => {
    assert.deepEqual(larderLine(1, { fridge: 2, boxes: 0, cabinets: 5 }, 8), { here: 'You have 1 here, ', there: '2 in the Refrigerator, 5 in your cabinets', short: false });
    assert.deepEqual(larderLine(0, { cabinets: 5 }, 8), { here: 'None here, ', there: '5 in your cabinets', short: true });
  });

  it('the switch is kept with a cabinet, starts off, and a Refrigerator has none', () => {
    const kept = (row) => normalizeHomeDecorState({ placed: [row] }).placed[0].making;
    assert.equal(kept({ id: 1, classTsid: CABINET, x: 300, y: 560 }), undefined);
    assert.equal(kept({ id: 1, classTsid: CABINET, x: 300, y: 560, making: true }), true);
    assert.equal(kept({ id: 1, classTsid: CABINET, x: 300, y: 560, making: 'yes' }), undefined);
    assert.equal(kept({ id: 1, classTsid: REFRIGERATOR_CLASS, x: 300, y: 560, making: true }), undefined);
  });
});

describe('I1324 making', () => {
  it('on your own: only what is short comes out', () => {
    stand([cab(1, [s('cheese', 9)]), cab(2, [s('cheese', 5)], true)]);
    const e = engineWith({ cheese: 1 });
    assert.equal(larder.makingLarderPull(RECIPE, 2, () => assert.fail('goes straight on'), e), null);
    assert.deepEqual([e.inv.cheese, st.houseDecor.placed[0].contents[0].count, st.houseDecor.placed[1].contents.some(Boolean)], [6, 9, false]);
    assert.equal(e.said[0], 'You took 5 Cheeses out of your cabinets.');
  });

  it('online: one take, named as a make, and two presses make one batch', async () => {
    stand([cab(7, [s('cheese', 6)], true)]);
    const e = engineWith({}, { mode: 'multiplayer' });
    const asked = [];
    let again = 0;
    larder._setSiteTake(async (q) => { asked.push(q); await wait(); return { ok: true, taken: q.n }; }, async () => true);
    larder.makingLarderPull(RECIPE, 1, () => { again += 1; }, e);
    larder.makingLarderPull(RECIPE, 1, () => { again += 1; }, e);
    await settle();
    assert.deepEqual(asked.map((q) => [q.kind, q.pid, q.slot, q.n, q.expectedCount, q.making]), [['cab', 7, 0, 3, 6, true]]);
    assert.deepEqual([again, e.inv.cheese, st.houseDecor.placed[0].contents[0].count], [1, 3, 3]);
  });

  it('online, refused or out of reach: nothing moves, nothing is made, and it says so', async () => {
    for (const [res, text] of [[{ ok: false, why: 'switch' }, LARDER_TEXT.changed.cabinets], [{ ok: false, why: 'stale', available: 2 }, LARDER_TEXT.changed.cabinets], [{ ok: false, why: 'offline' }, LARDER_TEXT.offline]]) {
      stand([cab(7, [s('cheese', 6)], true)]);
      const e = engineWith({}, { mode: 'multiplayer' });
      larder._setSiteTake(async () => res, async () => true);
      larder.makingLarderPull(RECIPE, 1, () => assert.fail('not made'), e);
      await settle();
      assert.deepEqual([e.inv.cheese || 0, st.houseDecor.placed[0].contents[0].count, e.said.at(-1)], [0, 6, text]);
    }
  });
});

describe('I1324 at the site', () => {
  it('only a cabinet whose stored row is switched on, once, and nothing with words or a bag', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const r = runPhpHarness('make_from_cabinets');
    assert.deepEqual([r.on, r.room].map((x) => [x.status, x.taken, x.remaining]), [['settled', 2, 6], ['settled', 2, 6]]);
    assert.deepEqual([r.again.again, r.again.taken], [true, 2], 'the same press twice settles once');
    assert.deepEqual([r.stale.why, r.stale.available], ['stale', 6]);
    assert.deepEqual([r.off, r.kept], [['switch', 'switch', 'switch'], ['gone', 'gone']]);
    assert.equal(r.bot, 'settled', 'the Crafty Bot reaches a house cabinet as before');
    assert.deepEqual([r.keyTook.why, r.keyTook.available], ['stale', 1], 'what a key-holder took is not there to use');
    assert.deepEqual([r.pack, r.left, r.switch], [7, [6, 7, 7, 6, 5, 6, 9], true], 'nothing made, nothing lost');
  });
});
