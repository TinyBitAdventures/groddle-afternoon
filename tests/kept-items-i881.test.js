/** I881 Keep this (Austin 2026-12-28): what you keep cannot leave the pack by mistake, and what you do not keep still can. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { KEPT_TEXT, LEAVING_VERB, keptFree, keptReason, normalizeKept, pruneKept } from '../public/js/kept-items.js?v=7c85f85a';
import { layoutPack, normalizePrefs } from '../public/js/pack-slots.js?v=faee49b7';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=f2b875a0';

const read = (p) => readFileSync(new URL(`../public/js/${p}`, import.meta.url), 'utf8');
const opts = { catalog: ITEM_CATALOG };
/** Planks in a kept bag (b1) and outside, and a second bag (b2) with an apple in it. */
const inv = { bag_generic: 2, plank: 30, apple: 2 };
const prefs = normalizePrefs({
  bags: [{ key: 'b1', cls: 'bag_generic' }, { key: 'b2', cls: 'bag_generic' }],
  place: { pack: ['@b1', '@b2', 'plank'], b1: ['plank'], b2: ['apple'] },
  n: { pack: [0, 0, 10], b1: [20], b2: [2] },
});
const layout = layoutPack(inv, prefs, opts);
const kept = normalizeKept({ cls: ['apple'], bags: { b1: 'bag_generic' } });

describe('what may leave the pack', () => {
  it('nothing kept, everything may', () => {
    assert.equal(keptFree(normalizeKept(null), layout, inv, 'apple'), 2);
    assert.equal(keptReason(normalizeKept(null), layout, inv, 'apple', { n: 2 }), '');
  });

  it('a kept item stays, all of it, and says why', () => {
    assert.equal(keptFree(kept, layout, inv, 'apple'), 0);
    assert.equal(keptReason(kept, layout, inv, 'apple'), KEPT_TEXT.why);
  });

  it('a kept bag keeps what is in it; the same thing outside it may go', () => {
    assert.equal(keptFree(kept, layout, inv, 'plank'), 10);
    assert.equal(keptReason(kept, layout, inv, 'plank', { n: 10 }), '');
    assert.equal(keptReason(kept, layout, inv, 'plank', { n: 11 }), KEPT_TEXT.whySome(10));
    assert.equal(keptReason(kept, layout, inv, 'plank', { container: 'b1' }), KEPT_TEXT.whyIn);
  });

  it('a kept bag stays, and so does a bag with something kept in it', () => {
    assert.equal(keptReason(kept, layout, inv, 'bag_generic', { bag: 'b1' }), KEPT_TEXT.whyBag);
    assert.equal(keptReason(kept, layout, inv, 'bag_generic', { bag: 'b2' }), KEPT_TEXT.whyHolds);
    assert.equal(keptFree(kept, layout, inv, 'bag_generic'), 0);
  });

  it('of things that differ, the copy decides', () => {
    const tools = { hasCopies: (c) => c === 'plank' };
    // The bag comes first in the pack, so copies 0 to 19 are in it.
    assert.equal(keptFree(kept, layout, inv, 'plank', { ...tools, copy: 3 }), 0);
    assert.equal(keptFree(kept, layout, inv, 'plank', { ...tools, copy: 25 }), 1);
    assert.equal(keptFree(kept, layout, inv, 'plank', tools), 0, 'not said which: none');
  });
});

describe('the pack takes the others first', () => {
  it('ten planks leave from outside the kept bag, though the bag comes first', () => {
    const count = (l) => [l.bags.b1.slots[0]?.count, l.pack.slots[2]?.count];
    assert.deepEqual(count(layoutPack({ ...inv, plank: 20 }, prefs, opts)), [10, 10], 'as before with nothing kept');
    const after = layoutPack({ ...inv, plank: 20 }, prefs, { ...opts, keptBags: ['b1'] });
    assert.equal(after.bags.b1.slots[0].count, 20);
  });

  it('a kept bag is the last of its kind to go', () => {
    const after = layoutPack({ bag_generic: 1 }, normalizePrefs({ bags: [{ key: 'b1', cls: 'bag_generic' }, { key: 'b2', cls: 'bag_generic' }], place: { pack: ['@b2', '@b1'] } }), { ...opts, keptBags: ['b2'] });
    assert.deepEqual(Object.keys(after.bags), ['b2']);
  });
});

describe('the marks in the save', () => {
  it('are cleaned, and a bag that is gone takes its mark with it', () => {
    assert.deepEqual(normalizeKept({ cls: ['apple', 'apple', 'bag_generic', '<b>'], bags: { b1: 'bag_generic', b2: 'apple' } }), { cls: ['apple'], bags: { b1: 'bag_generic' } });
    assert.deepEqual(pruneKept(kept, [{ key: 'b2', cls: 'bag_generic' }]), { cls: ['apple'], bags: {} });
    assert.equal(pruneKept(kept, prefs.bags), kept);
  });
});

describe('every way out asks', () => {
  for (const f of ['trade', 'gifts', 'player-mail', 'butler', 'neighbours-mp', 'home-storage', 'group-hall-social', 'hall-goals', 'pot-luck-feast', 'street-jobs']) {
    it(`${f}`, () => assert.match(read(`features/${f}-feature.js`), /keptWhy\(/));
  }
  it('auctions, the hall hopper and Rube are not offered it', () => {
    assert.match(read('features/auctions-feature.js'), /keptLeaves\(c\)/);
    assert.match(read('features/hall-extras-feature.js'), /keptLeaves\(c/);
    assert.match(read('features/rube-feature.js'), /keptGives\(engine\.inv\)/);
  });
  it('the game: Drop, a vendor and a shrine', () => {
    const game = read('../game.js');
    for (const fn of ['packDropBlockReason', 'packBagDropBlockReason', 'dropPackItem', 'stageVendorSell', 'sellToVendor', 'doShrineDonation', 'openShrinePanel']) {
      const at = game.indexOf(`function ${fn}(`);
      assert.ok(at > 0 && /keptWhy\(/.test(game.slice(at, at + 4200)), fn);
    }
    assert.match(game, /const shrineGives = \(\) => keptGives\(/);
    assert.doesNotMatch(game, /goods = shrineStock\(inv,/, 'the shrine lists what may go, not all you carry');
  });
  it('the item menu greys the verbs that send it away, and only those', () => {
    for (const id of ['gift_give_to', 'auctions_sell', 'trade_add', 'cubimal-free', 'donate:1', 'donate:count']) assert.ok(LEAVING_VERB.test(id), id);
    for (const id of ['auctions_find', 'bags_put:b1', 'gift_unwrap', 'cabinet_put', 'bags_keep']) assert.ok(!LEAVING_VERB.test(id), id);
  });
});
