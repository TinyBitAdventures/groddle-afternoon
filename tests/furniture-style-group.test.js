/** I1307: one change of style for every piece like it in the room: the rules, the price and the undo. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { STYLE_GROUP_TEXT as T, applyGroupStyle, groupButtonText, groupQuote, matchingPieces } from '../public/js/furniture-style-group.js?v=303c0783';
import { listUpgrades } from '../public/js/furniture-upgrades.js?v=bf3ea7df';

const SDB = 'bag_furniture_sdb';
const box = (id, more = {}) => ({ id, classTsid: SDB, slot: 'wall', x: id * 80, y: 300, upgradeId: '', upgradeHistory: [], ...more });
const row = (id, piece = box(1)) => listUpgrades(piece).find((r) => r.id === id);
const free = listUpgrades(box(1)).find((r) => r.id !== '0' && !r.paid).id;
const paid = listUpgrades(box(1)).find((r) => r.paid);

describe('changing every piece like it at once (I1307)', () => {
  it('takes the same class in the same style indoors, and leaves out another style, the yard and what is held', () => {
    const placed = [box(1), box(2), box(3, { upgradeId: free }), box(4, { yard: true }), box(5), { id: 6, classTsid: 'furniture_chair', upgradeId: '' }];
    assert.deepEqual(matchingPieces({ placed }, placed[0]).map((p) => p.id), [1, 2, 5]);
    assert.deepEqual(matchingPieces({ placed }, placed[0], { held: (p) => p.id === 5 }).map((p) => p.id), [1, 2]);
    assert.deepEqual(matchingPieces({ placed }, placed[2]).map((p) => p.id), [3]);
    assert.deepEqual(matchingPieces({ placed }, placed[3]).map((p) => p.id), [4], 'a yard piece changes alone');
  });
  it('says the full price before anything is paid, and that a piece which has the style pays nothing', () => {
    const three = [box(1), box(2), box(3)];
    assert.equal(groupButtonText(three, row(free)).text, 'Change 3 boxes for FREE!');
    const b = groupButtonText(three, paid, { currants: paid.currants * 3 });
    assert.equal(b.text, `Change 3 boxes for ${(paid.currants * 3).toLocaleString('en-US')} currants`);
    assert.equal(b.disabled, false);
    assert.equal(groupButtonText(three, paid, { currants: paid.currants * 3 - 1 }).disabled, true);
    const had = { upgradeHistory: [{ from: '0', to: paid.id, when: 1 }] };
    assert.deepEqual(groupQuote([box(1), box(2, had), box(3)], paid), { count: 3, cost: paid.currants * 2, toPay: 2, had: 1 });
    // The opened piece has it and the others do not: they are still charged.
    const first = box(1, had);
    assert.equal(groupQuote([first, box(2)], row(paid.id, first)).cost, paid.currants);
    assert.equal(groupButtonText([first, box(2, had)], row(paid.id, first)).text, 'Change 2 boxes');
    assert.equal(T.tick(4, 'furniture_chair'), 'All 4 pieces like this in the room');
  });
  it('is all or none, and pays once: going back and choosing it again is free', () => {
    const three = [box(1), box(2), box(3)];
    const was = JSON.stringify(three);
    assert.equal(applyGroupStyle(three, paid.id, { currants: paid.currants * 3 - 1 }).reason, 'currants');
    assert.equal(applyGroupStyle([...three, box(4, { upgradeId: free })], paid.id, { currants: 1e9 }).reason, 'gone');
    assert.equal(JSON.stringify(three), was);
    const done = applyGroupStyle(three, paid.id, { currants: paid.currants * 3 });
    assert.deepEqual([done.ok, done.cost], [true, paid.currants * 3]);
    assert.ok(three.every((p) => p.upgradeId === paid.id));
    for (const p of three) p.upgradeId = ''; // as Undo puts them
    assert.equal(applyGroupStyle(three, paid.id, { currants: 0 }).cost, 0);
  });
  it('the words are plain and have no long dashes', () => {
    const words = [T.tick(2, SDB), T.free(2, SDB), T.owned(2, SDB), T.paid(2, SDB, 5), T.each(SDB), T.some(1, SDB), T.some(2, SDB), T.done(2, SDB), T.doneOutside(2, SDB), T.paidFor(2, SDB, 5, 'x'), T.sending, T.gone, T.failed, T.old];
    for (const w of words) assert.doesNotMatch(w, /[\u2013\u2014]|Glitch|\b(I|we)\b/);
  });
  it('the site has the same price for every style to buy', async () => {
    const { hallFurniture } = await import('../tools/build-hall-furniture.mjs');
    const { prices } = await hallFurniture();
    for (const r of listUpgrades(box(1)).filter((x) => x.paid)) assert.equal(prices[SDB][r.id], r.currants, r.label);
    assert.equal(prices[SDB][free], undefined);
  });
  it('the game\'s undo keeps the styles of every piece beside where they stand', () => {
    const src = readFileSync(new URL('../public/js/features/homes-feature.js', import.meta.url), 'utf8');
    assert.match(src, /styles: snapshotRows\(decor\?\.placed, STYLE_FIELDS\)/);
    assert.match(src, /applySnapshot\(decor\.placed, styles, STYLE_FIELDS\)/);
  });
});
