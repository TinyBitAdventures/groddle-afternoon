/**
 * #1027: a vendor's Max bought a whole pack. game.js set Max to floor(currants / unit) with no cap, so with
 * currants to spare it filled every free slot. Glitch's Buy pane (StoreBuyUI.as 598-601) set
 * Max = min(floor(currants / cost), stock), then 999, and its server sold only what fit (inc_stores.js
 * 168-196, the room Buy keeps to: G152 packRoom). Now Max = min(what you can afford, what fits in your pack
 * and bags now, 999), in the count chooser and the shelf tile's "Buy max", and the Buy button says how many
 * slots a buy fills when more than one ("Buy: 400 for 2,000₡ · fills 10 slots", ours: inventions
 * vendor-buy-fills-slots).
 * Run: node --test tests/vendor-buy-max-1027.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VENDOR_MAX_BUY, vendorBuyMax } from '../public/js/vendor.js?v=1bf7f08a';
import { roomFor, slotsFilled, stackMaxOf } from '../public/js/pack-slots.js?v=6fbee0de';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=56d825b3';
import { priceText } from '../public/js/price.js?v=35cd2331';

const game = readFileSync(join(import.meta.dirname, '..', 'public/game.js'), 'utf8');
const vendorGoLabel = new Function('priceText', `${game.slice(game.indexOf('function vendorGoLabel('), game.indexOf('\n}\n', game.indexOf('function vendorGoLabel(')) + 2)}; return vendorGoLabel;`)(priceText);

describe('#1027: a vendor\'s Max', () => {
  it('is what you can afford, what fits now and 999, whichever is least', () => {
    assert.equal(VENDOR_MAX_BUY, 999);
    assert.equal(vendorBuyMax(5, 2000, VENDOR_MAX_BUY), 400, 'afford');
    assert.equal(vendorBuyMax(5, 2000, 120), 120, 'fits');
    assert.equal(vendorBuyMax(1, 1e6, VENDOR_MAX_BUY), 999, 'the 999 cap');
    assert.equal(vendorBuyMax(1, 1e6, null), 999, 'room not known: 999');
    assert.equal(vendorBuyMax(0, 0, 50), 50, 'free: what fits');
    assert.equal(vendorBuyMax(5, 2, 50), 1, 'at least one, so Buy can say why not');
    assert.equal(vendorBuyMax(5, 2000, 0), 1);
  });

  it('a pack with two free slots: Max is two stacks, not every currant\'s worth', () => {
    const per = stackMaxOf('apple');
    assert.ok(per > 1);
    // 14 of the 16 slots taken by one-per-slot things, so two stacks of apples fit.
    const inv = {};
    const fillers = ['hoe', 'shovel', 'pick', 'fancy_pick', 'watering_can', 'knife_and_board', 'frying_pan', 'saucepan', 'blender', 'cocktail_shaker', 'awesome_pot', 'grinder', 'hatchet', 'bean_seasoner'];
    for (const c of fillers) inv[c] = 1;
    const room = roomFor(inv, null, 'apple', VENDOR_MAX_BUY);
    assert.equal(room, 2 * per, `two stacks fit (${room})`);
    assert.equal(vendorBuyMax(3, 100000, room), 2 * per);
    assert.equal(bagsFeature.packRoom('apple', VENDOR_MAX_BUY, { inv }), room, 'the same room Buy keeps to');
  });

  it('a buy says how many new slots it fills', () => {
    const per = stackMaxOf('apple');
    assert.equal(slotsFilled({}, null, 'apple', 4 * per), 4);
    assert.equal(slotsFilled({}, null, 'apple', 1), 1);
    assert.equal(slotsFilled({ apple: per - 5 }, null, 'apple', 5), 0, 'tops up the stack held');
    assert.equal(slotsFilled({ apple: per - 5 }, null, 'apple', 6), 1);
    assert.equal(slotsFilled({}, null, 'apple', 0), 0);
    assert.equal(bagsFeature.packSlotsFilled('apple', 2 * per, { inv: {} }), 2);
  });

  it('the Buy button: "Buy: 400 for 2,000₡ · fills 10 slots", only when more than one slot', () => {
    assert.equal(vendorGoLabel(true, 400, 5, 10), `Buy: 400 for ${priceText(2000)} · fills 10 slots`);
    assert.equal(vendorGoLabel(true, 3, 5, 1), `Buy: 3 for ${priceText(15)}`);
    assert.equal(vendorGoLabel(true, 3, 5), `Buy: 3 for ${priceText(15)}`);
    assert.equal(vendorGoLabel(false, 3, 5, 9), `Sell: 3 for ${priceText(15)}`, 'a sale says no slots');
    assert.doesNotMatch(vendorGoLabel(true, 400, 5, 10), /—/, 'no em-dash');
  });

  it('game.js: the count chooser and the shelf tile\'s Buy max both take vendorBuyMax with the pack\'s room', () => {
    const uses = game.match(/vendorBuyMax\(unit, pc\.currants, buyRoom\)/g) || [];
    assert.equal(uses.length, 2, 'renderVendorList and openVendorTileMenu');
    assert.equal((game.match(/const fitRoom = (?:isBuy \? )?features\.query\('packRoom', (vendorSelected|cls), VENDOR_MAX_BUY, engine\)(?: : null)?;/g) || []).length, 2, 'both query packRoom');
    assert.equal((game.match(/const buyRoom = fitRoom == null \? null : fitRoom \+ rockRoom;/g) || []).length, 2, 'both add magic rock overflow room');
    assert.doesNotMatch(game, /Math\.floor\(\(pc\.currants \|\| 0\) \/ unit\)/, 'no uncapped Max left');
    assert.match(game, /vendorGoLabel\(isBuy, vendorQty, unit, buySlots\(vendorQty\)\)/);
    assert.match(game, /vendorGoLabel\(isBuy, n, unit, buySlots\(n\)\)/);
  });
});
