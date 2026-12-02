/**
 * Report #868: the Greeter Twig and the Greeter Badge.
 * (a) Find Sellers and the Storage Display Box ask one rule, js/tradeable.js canBeTraded (root R5):
 *     nothing soulbound or tagged no_trade is looked for or displayed (GetInfoDialog.as 1004-1006).
 * (c) Top up makes its stacks in the badge (bag_greeter_badge.js 98-168 this.createItem) and says
 *     what came; the player's own stacks stay where they are.
 * (f) The encyclopedia's Greeter Twig says what the twig is for.
 * Run: node --test tests/greeter-twig-868.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=3be7988a';
import '../public/js/features/index.js?v=4948f0be';
import { findSellersFeature } from '../public/js/features/find-sellers-feature.js?v=0cf86331';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=917a0cbb';
import { greetersFeature, topUp } from '../public/js/features/greeters-feature.js?v=af384239';
import { displayRefusal } from '../public/js/home-decor.js?v=3bc0dd4a';
import { canBeTraded, tradeRefusal } from '../public/js/tradeable.js?v=d0a29cb4';
import { UNTRADEABLE } from '../public/js/untradeable-data.js?v=f250228c';
import { toppedUpText } from '../public/js/greeters.js?v=b9cb8379';

const spike = join(import.meta.dirname, '..');
const mp = { mode: 'multiplayer' };
const box = { classTsid: 'bag_furniture_sdb' };

describe('#868 (a) one "can be traded" rule for Find Sellers and the display box', () => {
  it('the Greeter Twig carries its GSJS tags (greeter_twig.js 227-231) and cannot be traded', () => {
    assert.deepEqual(ITEM_CATALOG.greeter_twig.tags, ['no_rube', 'no_trade', 'no_auction']);
    assert.equal(tradeRefusal('greeter_twig'), 'soulbound');
    assert.equal(canBeTraded('homestreet_ticket'), false);
    assert.equal(canBeTraded('apple'), true);
  });

  it('the Greeter Twig and the Homestreet Ticket offer no Find Sellers', () => {
    assert.equal(findSellersFeature.packVerbs('greeter_twig', mp), null);
    assert.equal(findSellersFeature.packVerbs('homestreet_ticket', mp), null);
    assert.ok(findSellersFeature.packVerbs('apple', mp)?.length, 'an ordinary item still has it');
  });

  it('no item that can never be traded, or sold, offers Find Sellers', () => {
    const offered = Object.entries(ITEM_CATALOG)
      .filter(([cls, m]) => (m.sellable === false || !canBeTraded(cls)) && findSellersFeature.packVerbs(cls, mp))
      .map(([cls]) => cls);
    assert.deepEqual(offered, []);
  });

  it('a Storage Display Box refuses the twig and every untradeable item, and still takes an apple', () => {
    assert.notEqual(displayRefusal(box, 'greeter_twig', {}), null);
    assert.notEqual(displayRefusal(box, 'homestreet_ticket', {}), null);
    for (const cls of Object.keys(UNTRADEABLE)) assert.notEqual(displayRefusal(box, cls, {}), null, cls);
    assert.equal(displayRefusal(box, 'apple', {}), null);
  });

  it('untradeable-data.js holds the same rows as the trade table the trade windows read', () => {
    const table = JSON.parse(readFileSync(join(spike, 'public/assets/content/trade-items.json'), 'utf8'));
    assert.deepEqual({ ...UNTRADEABLE }, table.untradeable);
  });
});

function realEngine(inv) {
  return {
    mode: 'multiplayer', started: true, inv, toasts: [], activity: [], data: {},
    toast(t) { this.toasts.push(t); }, pushActivity(t) { this.activity.push(t); },
    setData(k, v) { this.data[k] = v; }, save() {}, refreshPack() {}, updateHud() {},
    query(name, ...args) { return typeof bagsFeature[name] === 'function' ? bagsFeature[name](...args) : null; },
  };
}

function containers(engine) {
  const layout = bagsFeature.packLayout(engine);
  const of = (slots) => slots.filter((s) => s.kind === 'stack').map((s) => `${s.cls}x${s.count}`);
  return { pack: of(layout.pack.slots), badge: of(Object.values(layout.bags).find((b) => b.cls === 'bag_greeter_badge').slots) };
}

describe('#868 (c) Greeter Badge top up', () => {
  before(() => bagsFeature.restore?.(null));

  it('says what it gave, in plain words', () => {
    greetersFeature._reset();
    const engine = realEngine({ bag_greeter_badge: 1, greeter_twig: 1 });
    assert.equal(topUp(engine, { pick: () => 'musicblock_d_blue_01' }).ok, true);
    const line = engine.activity.at(-1);
    assert.match(line, /^You topped up your Greeter Badge with 5 Spinach, 5 Fruity Juices, 5 Fruit Tree Beans, a Musicblock DB-1, /);
    assert.match(line, /, a Butterfly Lotion, a Gameshow Ticket, 2 Awesome Stews, 2 Cosma-politans and a Note\.$/);
    assert.doesNotMatch(line, /_|—/);
    assert.equal(toppedUpText([]), 'Your Greeter Badge already has everything a top up gives.');
  });

  it('makes its stacks in the badge and never moves or tops up the player\'s own (full pack)', () => {
    greetersFeature._reset();
    bagsFeature.restore?.(null);
    const own = ['apple', 'cherry', 'banana', 'plum', 'lemon', 'orange', 'grapes', 'pineapple', 'strawberry', 'mangosteen', 'cloudberry', 'spinach', 'butterfly_lotion'];
    const inv = { bag_greeter_badge: 1, greeter_twig: 1 };
    for (const c of own) inv[c] = 1;
    const engine = realEngine(inv);
    const before = containers(engine);
    assert.deepEqual(before.badge, []);
    assert.equal(topUp(engine, { pick: () => 'musicblock_d_blue_01' }).ok, true);
    const after = containers(engine);
    // The pack is as it was: the player's Spinach and Lotion are still one each, in their slots.
    assert.deepEqual(after.pack, before.pack);
    assert.deepEqual(after.badge, ['spinachx5', 'fruity_juicex5', 'bean_fruitx5', 'musicblock_d_blue_01x1', 'butterfly_lotionx1', 'gameshow_ticketx1', 'awesome_stewx2', 'cosmapolitanx2', 'notex1']);
  });
});

describe('#868 (f) the encyclopedia\'s Greeter Twig', () => {
  it('says what the twig is for, not "nothing uses it"', () => {
    const uses = JSON.parse(readFileSync(join(spike, 'tools/catalog/uses.json'), 'utf8'));
    assert.equal(uses.greeter_twig?.none, undefined);
    assert.ok(uses.greeter_twig.lines.some((l) => /Check availability calls a Greeter/.test(l)));
    const page = readFileSync(join(spike, 'public/encyclopedia/items/greeter_twig/index.html'), 'utf8');
    assert.doesNotMatch(page, /nothing in the remake uses it/);
  });
});
