// #812: "there used to be an indicator when making things or buying them how many would fit in a slot".
// Glitch's Buy pane (StoreBuyUI.as 534-538) carried ItemInfoUI's pack_slot line (ItemInfoUI.as 225-227):
// 'Fits ' + (max_stack == 1 ? '<b>only one</b>' : 'up to <b>' + max_stack + '</b>') + ' in a backpack slot'.
// The Make panel is left as it is (Austin's call).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { slotFitHtml, stackMaxOf } from '../public/js/pack-slots.js?v=db784d43';

const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');

describe('#812 the Buy pane says how many fit in a backpack slot', () => {
  it('the line reads as ItemInfoUI wrote it', () => {
    assert.equal(stackMaxOf('black_pepper'), 200);
    assert.equal(slotFitHtml('black_pepper'), 'Fits up to <b>200</b> in a backpack slot');
    assert.equal(slotFitHtml('x', { x: { stackMax: 1 } }), 'Fits <b>only one</b> in a backpack slot');
    assert.equal(slotFitHtml('no_such_class'), '', 'no stack size, no line');
  });

  it("the vendor's Buy pane draws it, the Sell pane does not", () => {
    const a = game.indexOf("detail.setAttribute('aria-label', `${isBuy ? 'Buy' : 'Sell'} how many");
    const b = game.indexOf('const applyQ = (n) =>', a);
    assert.ok(a > 0 && b > a);
    const pane = game.slice(game.lastIndexOf('function renderVendorList', a), b);
    assert.match(pane, /const slotFit = isBuy \? slotFitHtml\(vendorSelected, ITEM_CATALOG\) : ''/);
    assert.match(pane, /<p class="vendor-slot-fit">\$\{slotFit\}<\/p>/);
  });
});
