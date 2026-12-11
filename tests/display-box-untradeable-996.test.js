/**
 * #996: a Greeter Twig (soulbound) taken out of a Storage Display Box could not go back
 * in: displayRefusal refused anything js/tradeable.js marks soulbound or no_trade (#868, as Glitch's
 * drop_ok_code, bag_furniture_sdb.js 624-636). Austin 2026-12-04, "Allow display-only": an
 * untradeable item may go into a display box, shown and kept there as Not for sale (the calls1203
 * view), never sold or bought through the box, only taken back by its owner. It differs from Glitch
 * (tools/inventions/inventions.json ours-sdb-display-only). The site's half (LedgerBoxes::buy refuses
 * the class, ::shown and BoxSellers::find leave it out) is tests/r64-untradeable-box.test.js.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import '../public/js/features/index.js?v=739b2477'; // the item catalog (the Greeter Twig's name)
import { createHomeDecorState, displayDeposit, displayRefusal, displayWithdraw, isFurniture } from '../public/js/home-decor.js?v=e6ed926e';
import { SDB_CLASS, sdbSelling, sdbUntradeable, sdbVerbs, setSdbPrice } from '../public/js/home-storage.js?v=12ef7ca1';
import { UNTRADEABLE } from '../public/js/untradeable-data.js?v=f250228c';
import { NO_BAG_CLASSES } from '../public/js/pack-slots-data.js?v=800f664c';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const WHY = "Not for sale: Greeter Twigs can't be traded.";

function room() {
  const state = createHomeDecorState({});
  state.placed.length = 0;
  state.placed.push({ id: 8, classTsid: SDB_CLASS, slot: 'wall', x: 767, y: 524, facingRight: true, z: 8, on: null });
  return state;
}

describe('#996 an untradeable item goes in a display box, display only', () => {
  it('the Greeter Twig goes back in its box, and comes back out to its owner', () => {
    const state = room();
    const inv = { greeter_twig: 1 };
    const res = displayDeposit(state, inv, 8, 'greeter_twig', 1);
    assert.equal(res.ok, true, JSON.stringify(res));
    assert.deepEqual(res.display, { classTsid: 'greeter_twig', count: 1 });
    assert.equal(inv.greeter_twig, 0);
    const out = displayWithdraw(state, inv, 8);
    assert.deepEqual([out.ok, out.classTsid, out.qty, inv.greeter_twig], [true, 'greeter_twig', 1, 1]);
  });

  it('every untradeable class a box could hold is taken (not furniture, a bag, a trophy or no_bag)', () => {
    const box = { classTsid: SDB_CLASS };
    // #1055: a copy with words goes in too (with them); no_bag (the Crafty Bot) stays out, as drop_ok_code.
    const refused = Object.keys(UNTRADEABLE)
      .filter((cls) => !isFurniture(cls) && !/^bag_/.test(cls) && !NO_BAG_CLASSES.has(cls) && !/^trophy_/.test(cls))
      .filter((cls) => displayRefusal(box, cls) !== null);
    assert.deepEqual(refused, []);
    assert.notEqual(displayRefusal(box, 'greeter_twig', { blocked: true }), null, 'what may not leave the pack still stays out');
  });

  it('it is never for sale: put on sale it is not selling, a price is refused', () => {
    const state = room();
    displayDeposit(state, { greeter_twig: 1 }, 8, 'greeter_twig', 1);
    const box = { ...state.placed[0], selling: true, price: 50 };
    assert.equal(sdbUntradeable(box), true);
    assert.equal(sdbSelling(box), false);
    const r = setSdbPrice({ ...box }, 9);
    assert.deepEqual([r.ok, r.reason, r.msg], [false, 'untradeable', WHY]);
  });

  it('its owner may take it back; the pricer is off with the reason', () => {
    const box = { classTsid: SDB_CLASS, display: { classTsid: 'greeter_twig', count: 1, plural: 'Greeter Twigs' } };
    const verbs = sdbVerbs(box, { owner: true, online: true });
    assert.ok(verbs.find((v) => v.id === 'sdb_remove')?.enabled, 'Remove');
    const set = verbs.find((v) => v.id === 'sdb_set_price');
    assert.deepEqual([set.enabled, set.reason], [false, WHY]);
  });

  it('a visitor sees it as not for sale and cannot buy it', () => {
    const box = { classTsid: SDB_CLASS, display: { classTsid: 'greeter_twig', count: 1, plural: 'Greeter Twigs' }, selling: true, price: 5 };
    const verbs = sdbVerbs(box, { owner: false });
    assert.deepEqual(verbs.map((v) => [v.id, v.enabled, v.reason]), [['sdb_purchase', false, WHY]]);
    const feature = read('public/js/features/home-storage-feature.js');
    assert.match(feature, /notForSale: sdbUntradeable\(row\)/, 'the hover says not for sale to everyone');
    assert.match(feature, /if \(isSdbClass\(row\.classTsid\) && sdbUntradeable\(row\)\) subtitle \+=/, 'and the world label');
  });

  it('an inventions entry says it differs from Glitch', () => {
    const inv = JSON.parse(read('tools/inventions/inventions.json'));
    const list = Array.isArray(inv) ? inv : inv.entries || inv.inventions || [];
    const e = list.find((x) => x.id === 'ours-sdb-display-only');
    assert.ok(e, 'ours-sdb-display-only');
    assert.match(e.why, /bag_furniture_sdb\.js/);
  });
});
