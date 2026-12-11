/**
 * #1086 (the green Bigger Bag clamps, 2026-12-07 22:22-22:23 UTC): a ledger receipt's stamping write went
 * before the caller had applied the receipt. trade-feature ledgerReceipt -> confirmStamps -> persist ran
 * engine.save() at once (0056cbfe, live since v0.97.0), so the write listed the drop's op as applied with
 * the pack as it was: the site counted the drop (Ledger.php pending) and still saw the bag, one more than
 * it could account for, and clamped it once the budget ran out; the game then took a real bag out
 * (ledger-feature applyCorrection). A pickup did the same the other way (a loss that stands, then a gain
 * clamped). Every caller applies right after a true answer (drops-mp-feature apply removeItem), so the
 * write now waits for that: the first write that lists the op holds the changed pack.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { addItem, countItem, removeItem } from '../public/js/inventory.js?v=a765eb41';
import { tradeFeature } from '../public/js/features/trade-feature.js?v=6c6e97e7';

const GREEN = 'bag_bigger_green';

function engineWithWrites() {
  const inv = {};
  addItem(inv, GREEN, 3);
  const writes = [];
  const engine = {
    mode: 'multiplayer',
    inv,
    save() {
      writes.push({ green: countItem(inv, GREEN), applied: [...(tradeFeature.save()?.applied || [])] });
    },
  };
  tradeFeature.restore(undefined, engine);
  return { engine, inv, writes };
}

describe('#1086 a receipt is stamped by a write that holds what it changed', () => {
  it('a drop answered: the first write listing its op holds one bag fewer', async () => {
    const { engine, inv, writes } = engineWithWrites();
    // drops-mp-feature apply: the receipt, then the pack.
    assert.equal(tradeFeature.ledgerReceipt('drop-36c35160aaaaaaaa', engine), true);
    removeItem(inv, GREEN, 1);
    await new Promise((r) => setTimeout(r, 5));
    const first = writes.find((w) => w.applied.includes('drop-36c35160aaaaaaaa'));
    assert.ok(first, 'a write lists it');
    assert.equal(first.green, 2, 'and holds the pack after the drop (was 3: the phantom bag the site clamped)');
  });

  it('a pickup answered: the first write listing its op holds the bag picked up', async () => {
    const { engine, inv, writes } = engineWithWrites();
    assert.equal(tradeFeature.ledgerReceipt('drop-d280902abbbbbbbb-t1', engine), true);
    addItem(inv, GREEN, 1);
    await new Promise((r) => setTimeout(r, 5));
    const first = writes.find((w) => w.applied.includes('drop-d280902abbbbbbbb-t1'));
    assert.ok(first);
    assert.equal(first.green, 4);
  });

  it('a receipt already applied is still refused at once', () => {
    const { engine } = engineWithWrites();
    assert.equal(tradeFeature.ledgerReceipt('drop-0000000000001086', engine), true);
    assert.equal(tradeFeature.ledgerReceipt('drop-0000000000001086', engine), false);
  });
});
