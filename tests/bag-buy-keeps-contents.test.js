/**
 * A bag that arrives never moves what the other bags hold (player report on
 * v0.7.0: buying a bag tipped every bag's contents out into random bags).
 *
 * Cause: layoutPack gave a new bag the first key no bag of an EARLIER class
 * had taken yet, so it could take the key of a bag held already (a Generic
 * Bag took the Red Toolbox's key b1); the new, empty bag then replaced that
 * bag's box and its stacks were laid out again into whatever had room. Bags
 * come in catalog order (vendor.js ensureVendorItems adds them in store
 * order), then inventory order, so most buys hit it, solo and online alike.
 *
 * Where the new bag goes (report #786, Austin's pick: Glitch's fixed slots): the
 * first empty pack slot (items/bag.js firstEmptySlot 37-50), a gap left by
 * something that went included; nothing else moves. (Until #786 it went beside
 * the bags at the front and took the leftmost stack in with it: Austin
 * 2026-10-31.) In a full pack it still takes the leftmost stack it can hold
 * into itself, in that stack's slot (the remake's own, so a full pack takes a
 * bag); with nothing it can hold the magic rock holds it and a vendor won't
 * sell it (pack-slots.js arrivalSlot). Bags held, and everything in them,
 * never move.
 *
 * The source (glitch-GameServerJS, CC0), for comparison: a vendor buy is
 * inc_stores.js:169 createItemFromSource, which is inc_items.js:521-562
 * addItemStack on the pack; bag.js:89-238 only adds the stack (the pack itself
 * is the only candidate for a bag, :120, since bag_generic.js:588-590 refuses
 * a bag in a bag) to the first free pack slot, and refuses a full pack
 * (inc_stores.js:170-173); nothing held moves.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ITEM_CATALOG, addItem, isToolItem } from '../public/js/inventory.js?v=3be7988a';
import { BAG_DEFS, PACK_CAPACITY, PACK_COPY, arrangeIntoBags, bagAccepts, layoutPack, moveStack, roomFor } from '../public/js/pack-slots.js?v=db784d43';
import { TOOL_CLASSES } from '../public/js/pack-slots-data.js?v=800f664c';
import { vendorBuy } from '../public/js/vendor.js?v=039e915e';
import { applyStarter, bagsFeature } from '../public/js/features/bags-feature.js?v=1e195459';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GSJS = join(ROOT, '..', 'glitch-GameServerJS');
const OPTS = { capacity: PACK_CAPACITY, catalog: ITEM_CATALOG, isTool: isToolItem, order: Object.keys(ITEM_CATALOG) };
const TOOLS = [...TOOL_CLASSES].filter((c) => isToolItem(c)).slice(0, BAG_DEFS.bag_toolbox_red.capacity);

/** n distinct one-stack classes. */
const singles = (n, prefix = 'zz_bagbuy_') => Array.from({ length: n }, (_, i) => `${prefix}${i}`);

/** What each held bag holds, by key: class and the stacks in slot order. */
function contents(layout) {
  return Object.fromEntries(Object.values(layout.bags).map((b) => [b.key, { cls: b.cls, slots: b.slots.map((s) => `${s.cls}:${s.count}`) }]));
}
/** The pack slot by slot (game.js renderPackBar draws it so): '@key:cls', 'cls:count', or '' for an empty slot. */
const slotRow = (layout) => Array.from({ length: PACK_CAPACITY }, (_, i) => {
  const s = layout.pack.slots[i];
  if (!s || s.kind === 'empty') return '';
  return s.kind === 'bag' ? `@${s.key}:${s.cls}` : `${s.cls}:${s.count}`;
});
const bagRow = (layout) => slotRow(layout).filter((e) => e.startsWith('@'));

/**
 * A pack laid out by hand (as drags leave it): a Bigger Bag, a Red Toolbox and
 * a Generic Bag, each holding its own stacks, and stacks loose: a tool saved
 * in the pack's second slot, then items.
 * full: the Bigger Bag and the toolbox are full to the last slot.
 */
function fixture(full) {
  const boxTools = full ? TOOLS.slice(0, BAG_DEFS.bag_toolbox_red.capacity) : TOOLS.slice(0, 3);
  const bigger = full ? singles(BAG_DEFS.bag_bigger.capacity, 'zz_big_') : ['cherry', 'apple', 'zz_big_0'];
  const generic = ['grain', 'meat'];
  const inv = {};
  // Bigger Bag listed first, the toolbox after it: an order the key bug needed.
  addItem(inv, 'bag_bigger', 1);
  addItem(inv, 'bag_toolbox_red', 1);
  addItem(inv, 'bag_generic', 1);
  for (const c of boxTools) addItem(inv, c, 1);
  for (const c of [...bigger, ...generic, 'orange', 'zz_loose_0', 'all_spice']) addItem(inv, c, c === 'cherry' ? 12 : 1);
  const looseTool = full ? null : TOOLS[3];
  if (looseTool) addItem(inv, looseTool, 1);
  const prefs = {
    bags: [{ key: 'b1', cls: 'bag_bigger' }, { key: 'b2', cls: 'bag_toolbox_red' }, { key: 'b3', cls: 'bag_generic' }],
    place: { pack: ['@b1', ...(looseTool ? [looseTool] : []), '@b2', 'orange', '@b3', 'zz_loose_0', 'all_spice'], b1: bigger, b2: boxTools, b3: generic },
  };
  const layout = layoutPack(inv, prefs, OPTS);
  assert.equal(layout.rockStacks, 0, 'the fixture fits');
  assert.deepEqual(contents(layout).b2.slots, boxTools.map((c) => `${c}:1`), 'the fixture lays out as saved');
  return { inv, prefs: layout.prefs, layout, looseTool };
}

/** The slot of the stack a new bag of this class takes in, in a full pack: the leftmost it can hold, else -1. */
function expectedSwallow(before, cls) {
  const def = BAG_DEFS[cls];
  return slotRow(before).findIndex((e) => e && !e.startsWith('@') && bagAccepts(def, e.split(':')[0], OPTS));
}

/** #786: the new bag in the first empty slot (or, the pack full, the slot of the stack it took in), every other slot as it was. */
function assertArrived(before, after, cls) {
  const was = contents(before);
  const now = contents(after);
  for (const [key, bag] of Object.entries(was)) assert.deepEqual(now[key], bag, `${key} (${bag.cls}) keeps its stacks in their slots`);
  const row = slotRow(before);
  const rowNow = slotRow(after);
  const changed = rowNow.map((e, i) => (e !== row[i] ? i : -1)).filter((i) => i >= 0);
  assert.equal(changed.length, 1, 'one slot changes, the new bag\'s; nothing else moves');
  const at = changed[0];
  const [key, landedCls] = rowNow[at].slice(1).split(':');
  assert.equal(landedCls, cls);
  assert.ok(!was[key], 'with a key of its own');
  if (before.used < PACK_CAPACITY) {
    assert.equal(at, row.indexOf(''), 'the first empty slot (bag.js firstEmptySlot 37-50)');
    assert.deepEqual(now[key].slots, [], 'it arrives empty');
    assert.equal(after.used, before.used + 1);
  } else {
    assert.equal(at, expectedSwallow(before, cls), 'a full pack: the slot of the leftmost stack it can hold');
    assert.deepEqual(now[key].slots, [row[at]], `that stack (${row[at]}) moves into it`);
    assert.equal(after.used, before.used, 'it takes that stack\'s slot');
  }
  assert.equal(after.rockStacks, before.rockStacks, 'nothing goes to the magic rock');
}

describe('buying a bag keeps every bag\'s contents', () => {
  for (const full of [true, false]) {
    for (const cls of Object.keys(BAG_DEFS)) {
      it(`${full ? 'full' : 'partly full'} bags, buying a ${cls}`, () => {
        const { inv, prefs, layout } = fixture(full);
        const pc = { currants: 10000 };
        assert.equal(roomFor(inv, prefs, cls, 1, OPTS), 1);
        const r = vendorBuy(pc, inv, [{ classTsid: cls, label: cls, buyPrice: 10 }], cls, 1);
        assert.equal(r.ok, true);
        const after = layoutPack(inv, prefs, OPTS);
        assertArrived(layout, after, cls);
        // And the next look (the saved arrangement) is the same again.
        const again = layoutPack(inv, after.prefs, OPTS);
        assert.deepEqual(contents(again), contents(after));
        assert.deepEqual(again.pack.slots, after.pack.slots);
      });
    }
  }

  it('a free slot: the new bag takes the first empty one, after the stacks, and the orange stays loose', () => {
    const { inv, prefs, layout } = fixture(false);
    assert.equal(layout.used, 7);
    addItem(inv, 'bag_generic_blue', 1);
    const after = layoutPack(inv, prefs, OPTS);
    const fresh = Object.values(after.bags).find((b) => b.cls === 'bag_generic_blue');
    assert.deepEqual(fresh.slots, []);
    assert.equal(after.pack.slots[7].key, fresh.key);
    assert.ok(after.pack.slots.some((s) => s.cls === 'orange'));
    assertArrived(layout, after, 'bag_generic_blue');
  });

  it('a gap left by a stack that went is the first empty slot: the bag fills it (#786)', () => {
    const { inv, prefs, layout } = fixture(false);
    const orangeAt = layout.pack.slots.findIndex((s) => s.cls === 'orange');
    inv.orange = 0;
    const gap = layoutPack(inv, prefs, OPTS);
    assert.equal(gap.pack.slots[orangeAt].kind, 'empty', 'the orange\'s slot stays empty');
    assert.equal(gap.pack.slots[orangeAt + 1].key, 'b3', 'and nothing slides into it');
    addItem(inv, 'bag_bigger', 1);
    const after = layoutPack(inv, gap.prefs, OPTS);
    assert.equal(after.pack.slots[orangeAt].cls, 'bag_bigger');
    assertArrived(gap, after, 'bag_bigger');
  });

  it('a full pack: a toolbox takes the leftmost tool, past the items it can\'t hold, in the tool\'s slot', () => {
    const inv = {};
    const fill = singles(15, 'zz_full_');
    for (const c of fill) addItem(inv, c, 1);
    addItem(inv, TOOLS[0], 1);
    const order = [...fill.slice(0, 10), TOOLS[0], ...fill.slice(10)];
    const before = layoutPack(inv, { place: { pack: order } }, OPTS);
    assert.equal(before.free, 0);
    addItem(inv, 'bag_toolbox_green', 1);
    const after = layoutPack(inv, before.prefs, OPTS);
    const fresh = Object.values(after.bags).find((b) => b.cls === 'bag_toolbox_green');
    assert.deepEqual(fresh.slots.map((s) => s.cls), [TOOLS[0]]);
    assert.equal(after.pack.slots[10].key, fresh.key);
    assertArrived(before, after, 'bag_toolbox_green');
  });

  it('an empty slot leftmost (no stack loose): the bag takes it and arrives empty', () => {
    const inv = { bag_bigger: 1, cherry: 3 };
    const prefs = { bags: [{ key: 'b1', cls: 'bag_bigger' }], place: { pack: ['@b1'], b1: ['cherry'] } };
    const before = layoutPack(inv, prefs, OPTS);
    assert.equal(before.used, 1);
    addItem(inv, 'bag_generic', 1);
    const after = layoutPack(inv, before.prefs, OPTS);
    assertArrived(before, after, 'bag_generic');
    assert.deepEqual(bagRow(after).map((e) => e.split(':')[1]), ['bag_bigger', 'bag_generic']);
  });

  it('a new bag is not put beside the bags held (#786 undid the 2026-10-31 rule): it takes the first empty slot', () => {
    const { inv, prefs, layout } = fixture(false);
    addItem(inv, 'bag_bigger_pink', 1);
    const after = layoutPack(inv, prefs, OPTS);
    assert.deepEqual(bagRow(after).map((e) => e.split(':')[1]), ['bag_bigger', 'bag_toolbox_red', 'bag_generic', 'bag_bigger_pink']);
    assert.equal(after.pack.slots.findLastIndex((x) => x.kind === 'bag'), layout.used, 'in the slot after the last one used');
    assertArrived(layout, after, 'bag_bigger_pink');
  });

  it('a full pack of stacks still takes a bag: the leftmost stack goes into it, nothing leaves', () => {
    const inv = {};
    for (const c of singles(16, 'zz_fill_')) addItem(inv, c, 1);
    const before = layoutPack(inv, null, OPTS);
    assert.equal(before.free, 0);
    assert.equal(roomFor(inv, before.prefs, 'bag_generic', 1, OPTS), 1);
    addItem(inv, 'bag_generic', 1);
    const after = layoutPack(inv, before.prefs, OPTS);
    assertArrived(before, after, 'bag_generic');
    assert.deepEqual(Object.values(after.bags)[0].slots.map((s) => s.cls), ['zz_fill_0']);
  });

  it('no non-bag slot it can take: the magic rock holds it, and a vendor refuses the sale', () => {
    // Sixteen bags: no slot that is not a bag.
    const bags = {};
    for (let i = 0; i < PACK_CAPACITY; i += 1) addItem(bags, i % 2 ? 'bag_generic' : 'bag_bigger', 1);
    const allBags = layoutPack(bags, null, OPTS);
    assert.equal(allBags.free, 0);
    assert.equal(roomFor(bags, allBags.prefs, 'bag_bigger', 1, OPTS), 0, 'the shop says there is no room (inc_stores.js:170-173)');
    addItem(bags, 'bag_bigger', 1);
    const rocked = layoutPack(bags, allBags.prefs, OPTS);
    assert.equal(rocked.rockBags.length, 1, 'a reward or gift bag waits in the magic rock');
    for (const [key, bag] of Object.entries(contents(allBags))) assert.deepEqual(contents(rocked)[key], bag);
    // A full pack of food and a toolbox: nothing it can hold, no empty slot.
    const food = {};
    for (const c of singles(16, 'zz_food_')) addItem(food, c, 1);
    const foodPack = layoutPack(food, null, OPTS);
    assert.equal(roomFor(food, foodPack.prefs, 'bag_toolbox_red', 1, OPTS), 0);
    assert.equal(PACK_COPY.buyNone, "You can't buy that -- there's no more room in your inventory!");
  });

  it('whatever order the inventory lists its bags in', () => {
    const { inv, prefs, layout } = fixture(true);
    const bagKeys = ['bag_bigger', 'bag_toolbox_red', 'bag_generic'];
    const rest = Object.keys(inv).filter((c) => !bagKeys.includes(c));
    const orders = [bagKeys, [...bagKeys].reverse(), ['bag_generic', 'bag_bigger', 'bag_toolbox_red'], [...bagKeys].sort()];
    for (const buy of ['bag_bigger', 'bag_toolbox_red', 'bag_generic', 'bag_bigger_green', 'bag_elemental_pouch']) {
      for (const order of orders) {
        const held = { ...inv, [buy]: (inv[buy] || 0) + 1 };
        const listed = Object.fromEntries([...order, buy, ...rest].map((c) => [c, held[c]]));
        assertArrived(layout, layoutPack(listed, prefs, OPTS), buy);
      }
    }
  });

  it('two bags at once, then a third: each takes the next empty slot', () => {
    const { inv, prefs, layout } = fixture(false);
    addItem(inv, 'bag_bigger', 2);
    const two = layoutPack(inv, prefs, OPTS);
    for (const [key, bag] of Object.entries(contents(layout))) assert.deepEqual(contents(two)[key], bag);
    const fresh = Object.values(two.bags).filter((b) => !contents(layout)[b.key]);
    assert.deepEqual(fresh.map((b) => b.slots.map((s) => s.cls)), [[], []]);
    assert.deepEqual(fresh.map((b) => two.pack.slots.findIndex((s) => s.key === b.key)), [layout.used, layout.used + 1]);
    assert.deepEqual(slotRow(two).slice(0, layout.used), slotRow(layout).slice(0, layout.used), 'the slots held are as they were');
    addItem(inv, 'bag_toolbox_red', 1);
    const three = layoutPack(inv, two.prefs, OPTS);
    assertArrived(two, three, 'bag_toolbox_red');
  });

  it('a stack moved by hand stays put when a bag arrives after it', () => {
    const { inv, prefs } = fixture(false);
    const at = layoutPack(inv, prefs, OPTS).pack.slots.findIndex((s) => s.cls === 'orange');
    const moved = moveStack(inv, prefs, { container: 'pack', index: at }, { bag: 'b1' }, OPTS);
    assert.equal(moved.ok, true);
    const before = layoutPack(inv, moved.prefs, OPTS);
    assert.ok(contents(before).b1.slots.includes('orange:1'));
    addItem(inv, 'bag_generic', 1);
    assertArrived(before, layoutPack(inv, moved.prefs, OPTS), 'bag_generic');
  });

  it('a bag that leaves frees its key for nothing held: the others keep theirs', () => {
    const { inv, prefs, layout } = fixture(false);
    inv.bag_toolbox_red = 0;
    const gone = layoutPack(inv, prefs, OPTS);
    assert.deepEqual(contents(gone).b1, contents(layout).b1);
    assert.deepEqual(contents(gone).b3, contents(layout).b3);
    addItem(inv, 'bag_bigger', 1);
    const back = layoutPack(inv, gone.prefs, OPTS);
    assert.deepEqual(contents(back).b1, contents(layout).b1);
    assert.deepEqual(contents(back).b3, contents(layout).b3);
  });
});

/** The page's own path: the bags feature's layout before and after, solo and online. */
describe('through the bags feature (every way a bag arrives adds it to the pack)', () => {
  const engineFor = (mode, inv) => ({
    mode, inv, started: true, data: {}, said: [], applied: new Set(),
    setData(k, v) { this.data[k] = v; }, pushActivity(t) { this.said.push(t); }, toast() {}, param: () => null, save() {}, updateHud() {}, refreshPack() {},
    query(name, id) { if (name !== 'ledgerReceipt') return null; if (this.applied.has(id)) return false; this.applied.add(id); return true; },
  });

  for (const mode of ['solo', 'multiplayer']) {
    for (const how of ['vendor', 'quest reward', 'gift', 'mail', 'pick up', 'made']) {
      it(`${mode}: a Bigger Bag by ${how}`, async () => {
        const { inv, prefs } = fixture(true);
        // Online the save comes back through the site; its inventory may list classes in any order.
        const listed = mode === 'multiplayer' ? Object.fromEntries(Object.keys(inv).sort().map((c) => [c, inv[c]])) : inv;
        const e = engineFor(mode, listed);
        bagsFeature.restore(JSON.parse(JSON.stringify({ v: 1, prefs, rock: {}, open: 'b2', migrated: true, starter: 'none' })), e);
        const before = bagsFeature.packLayout(e);
        if (how === 'vendor') assert.equal(vendorBuy({ currants: 500 }, e.inv, [{ classTsid: 'bag_bigger', label: 'Bigger Bag', buyPrice: 100 }], 'bag_bigger', 1).ok, true);
        else addItem(e.inv, 'bag_bigger', 1);
        const after = bagsFeature.packLayout(e);
        assertArrived(before, after, 'bag_bigger');
        assert.equal(bagsFeature.packOpenBag(), 'b2', 'the open bag stays open on the same bag');
        // Saved and loaded again: still the same.
        const saved = JSON.parse(JSON.stringify(bagsFeature.save()));
        bagsFeature.restore(saved, e);
        assert.deepEqual(contents(bagsFeature.packLayout(e)), contents(after));
        await Promise.resolve();
        assert.ok(!e.said.some((t) => /magic rock/.test(t)), 'nothing goes to the magic rock');
      });
    }
  }

  it('starter bags for a character who already had a bag keep that bag\'s contents', () => {
    const inv = {};
    addItem(inv, 'bag_generic', 1);
    for (const c of singles(30, 'zz_start_')) addItem(inv, c, 1);
    const e = engineFor('multiplayer', inv);
    const held = singles(10, 'zz_start_').slice(5).concat(['zz_start_29']);
    bagsFeature.restore({ v: 1, migrated: true, prefs: { bags: [{ key: 'b1', cls: 'bag_generic' }], place: { pack: ['@b1'], b1: held } } }, e);
    const before = bagsFeature.packLayout(e);
    assert.deepEqual(contents(before).b1.slots.slice(0, held.length), held.map((c) => `${c}:1`));
    assert.equal(applyStarter(e, { status: 'granted', trade: 'starter-bags-7', got: { items: [{ c: 'bag_bigger', n: 2 }], currants: 0 } }), true);
    const after = bagsFeature.packLayout(e);
    assert.deepEqual(contents(after).b1, contents(before).b1, 'the Generic Bag keeps what it held');
    assert.equal(after.pack.slots[0].key, 'b1', 'and its pack slot');
    assert.equal(after.rockStacks, 0);
    const fresh = Object.values(after.bags).filter((b) => b.key !== 'b1');
    assert.deepEqual(fresh.map((b) => b.cls), ['bag_bigger', 'bag_bigger']);
    const inFresh = fresh.flatMap((b) => b.slots.map((s) => s.cls));
    const inB1 = contents(before).b1.slots.map((s) => s.split(':')[0]);
    assert.ok(!inFresh.some((c) => inB1.includes(c)), 'the new bags take only what was outside a bag');
  });

  it('starter bags with no bag held lay out as before (b1, b2 in mint order)', () => {
    const inv = {};
    for (const c of ['pick', 'hoe', 'watering_can', 'hatchet']) addItem(inv, c, 1);
    for (const c of singles(20)) addItem(inv, c, 1);
    addItem(inv, 'bag_toolbox_red', 1);
    addItem(inv, 'bag_bigger', 1);
    const plain = arrangeIntoBags(inv, ['bag_toolbox_red', 'bag_bigger'], OPTS);
    assert.deepEqual(arrangeIntoBags(inv, ['bag_toolbox_red', 'bag_bigger'], OPTS, { bags: [], place: { pack: ['zz_bagbuy_0'] } }), plain);
    assert.deepEqual(plain.bags, [{ key: 'b1', cls: 'bag_toolbox_red' }, { key: 'b2', cls: 'bag_bigger' }]);
  });
});

describe('the source', () => {
  it('a vendor buy only adds the bag to a free pack slot (inc_stores.js:169, bag.js:89-238)', (t) => {
    if (!existsSync(join(GSJS, 'items/bag.js'))) return t.skip('no glitch-GameServerJS');
    const stores = readFileSync(join(GSJS, 'players/inc_stores.js'), 'utf8');
    assert.match(stores, /var remainder = this\.createItemFromSource\(msg\.class_tsid, count, item, true\);/);
    const items = readFileSync(join(GSJS, 'players/inc_items.js'), 'utf8');
    assert.match(items, /function createItemFromSource\(class_id, num, sourceItem, destroy_remainder, props\)\{[\s\S]*?var remaining = this\.addItemStack\(s\);/);
    const bag = readFileSync(join(GSJS, 'items/bag.js'), 'utf8');
    assert.match(bag, /items\[this\.path\] = this; \/\/ Don't forget us!/);
    const generic = readFileSync(join(GSJS, 'items/bag_generic.js'), 'utf8');
    assert.match(generic, /function canContain\(stack\)\{[^\n]*\n\treturn stack\.getProp\('is_bag'\)[^\n]*\? 0/);
  });
});
