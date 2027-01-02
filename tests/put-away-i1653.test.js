/**
 * I1653: Put away, what you carry into the Storage Display Boxes that show it, a whole room's in one go. Glitch filled
 * one box at a time (bag_furniture_sdb.js deposit 611-802); a box that shows something takes only that (624-636).
 *
 * Run: node --test tests/put-away-i1653.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, it } from 'node:test';

// The feature's own copies of the modules it keeps its state in.
const here = new URL('../public/js/features/home-storage-feature.js', import.meta.url);
const src = readFileSync(here, 'utf8');
const from = (name) => import(new URL(src.match(new RegExp(`from '(\\.[\\w./-]*/${name}\\.js[^']*)'`))[1], here));
const { putAway, putAwayHere } = await import('../public/js/features/home-storage-feature.js?v=5ddec189');
const { homesFeature } = await from('homes-feature');
const { putAwayRows, sdbVerbs, STORAGE_TEXT: T } = await from('home-storage');

describe('what goes in which box (putAwayRows)', () => {
  const box = (id, cls, count, more = {}) => ({ id, cls, count, selling: false, forSale: false, ...more });
  const carry = { silvertongue: 15, rookswort: 5, purple_flower: 9, hoe: 2, apple: 3 };
  const held = (c) => carry[c] || 0;
  it('a row a kind, with what its box holds; what you do not carry is not there', () => {
    assert.deepEqual(putAwayRows([box(1, 'silvertongue', 120), box(2, 'rookswort', 64), box(3, 'gandlevery', 38)], held), [
      { cls: 'silvertongue', id: 1, inBox: 120, have: 15, stays: '' }, { cls: 'rookswort', id: 2, inBox: 64, have: 5, stays: '' }]);
  });
  it('a selling box keeps its row and its reason; a tool has none', () => {
    const rows = putAwayRows([box(4, 'purple_flower', 30, { selling: true }), box(5, 'hoe', 1), box(6, 'apple', 1, { forSale: true })], held, (c) => c === 'hoe');
    assert.deepEqual(rows.map((r) => [r.cls, r.stays]), [['purple_flower', 'selling'], ['apple', 'sale']]);
  });
  it('two boxes of one kind fill the first, or the one that does not sell', () => {
    assert.equal(putAwayRows([box(1, 'apple', 4), box(2, 'apple', 9)], held)[0].id, 1);
    assert.equal(putAwayRows([box(1, 'apple', 4, { selling: true }), box(2, 'apple', 9)], held)[0].id, 2);
  });
  it('the menu has it from two boxes on, for the owner only, and its words are plain', () => {
    const row = { classTsid: 'bag_furniture_sdb', display: { classTsid: 'apple', count: 2 } };
    const ids = (o) => sdbVerbs(row, o).map((v) => v.id);
    assert.ok(!ids({ owner: true, putAway: 1 }).includes('sdb_put_away'));
    assert.ok(ids({ owner: true, putAway: 2 }).includes('sdb_put_away'));
    assert.ok(!ids({ owner: false, putAway: 5 }).includes('sdb_put_away'));
    for (const w of [T.putAway, T.putAwayTip, T.putAwayGo(22), T.inItsBox(3), T.staysPack, T.staysSelling, T.staysForSale, T.putAwayDone(1, 1), T.putAwayDone(22, 3)]) assert.doesNotMatch(w, /[\u2013\u2014]|glitch/i);
    assert.equal(T.putAwayDone(1, 1), 'You put away 1 thing in 1 box.');
  });
});

describe('the whole wall, one save', () => {
  let e;
  let decor;
  let saves;
  const sdb = (id, cls, count, more = {}) => ({ id, classTsid: 'bag_furniture_sdb', slot: 'wall', x: id * 100, y: 400, display: { classTsid: cls, count }, ...more });
  beforeEach(() => {
    saves = 0;
    decor = { placed: [sdb(1, 'silvertongue', 120), sdb(2, 'rookswort', 64), sdb(3, 'gandlevery', 38), sdb(4, 'purple_flower', 30, { selling: true, price: 9 }), sdb(5, 'hoe', 1, { display: { classTsid: 'hoe', count: 1, points: [40] } })] };
    homesFeature._state = () => ({ decor, houseDecor: decor, scene: { room: 'interior', background: { houseX: 0, houseY: 0 } }, mode: null });
    homesFeature.refreshFurniture = () => {};
    e = {
      mode: 'solo', started: true, inv: { silvertongue: 15, rookswort: 5, gandlevery: 2, purple_flower: 9, hoe: 1, apple: 3 }, pc: {}, questState: { completed: [] },
      homeContext: () => ({ inHome: true }), save() { saves += 1; }, refreshPack() {}, playSound() {}, toast() {}, pushActivity() {}, setData() {}, updateHud() {}, query: () => null, register: () => null, unregister() {},
    };
  });
  it('three kinds into three boxes, some kept back; the selling box and the tool are left alone', () => {
    const rows = putAwayHere(e);
    assert.deepEqual(rows.map((r) => [r.cls, r.stays]), [['silvertongue', ''], ['rookswort', ''], ['gandlevery', ''], ['purple_flower', 'selling']]);
    assert.equal(putAway(e, [{ cls: 'silvertongue', n: 15 }, { cls: 'rookswort', n: 3 }, { cls: 'gandlevery', n: 99 }, { cls: 'purple_flower', n: 9 }, { cls: 'hoe', n: 1 }, { cls: 'apple', n: 3 }]), 20);
    assert.deepEqual(decor.placed.map((p) => p.display.count), [135, 67, 40, 30, 1]);
    assert.deepEqual({ ...e.inv, silvertongue: e.inv.silvertongue || 0, gandlevery: e.inv.gandlevery || 0 }, { silvertongue: 0, rookswort: 2, gandlevery: 0, purple_flower: 9, hoe: 1, apple: 3 });
    assert.equal(saves, 1);
    assert.equal(putAway(e, [{ cls: 'silvertongue', n: 15 }]), 0, 'asked twice, nothing more goes');
  });
});
