/**
 * I1670: a thing carried from the floor or out of a cabinet lands in the pack slot or bag it is let go over, as in Glitch
 * (GSJS main.js doLocationMove 5148-5208, doInventoryMove 5210-5248, bag.js addItemStack 241-258).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { giveBag, layoutPack, normalizePrefs, seatStack } from '../public/js/pack-slots.js?v=0b3145e8';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=f2b875a0';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=8d180be8';
import { packAimWords, packPlaceOf } from '../public/js/ui/pack-aim.js?v=88cd6659';

const o = (packing = 'fixed') => ({ catalog: ITEM_CATALOG, isTool: (c) => c === 'saucepan' || c === 'hoe', packing });
const put = (list) => normalizePrefs(list);
const after = (inv, res, cls, opts) => layoutPack({ ...inv, [cls]: (inv[cls] || 0) + res.seated }, res.prefs, opts);
const earth = 'earth';
const counts = (box, cls) => box.slots.map((s) => (s.cls === cls ? s.count : 0));

describe('seatStack (I1670)', () => {
  const inv = { bag_bigger_green: 1, [earth]: 89, apple: 4 };
  const prefs = put({ bags: [{ key: 'b1', cls: 'bag_bigger_green' }], place: { pack: ['@b1', 'apple'], b1: [earth, earth] }, n: { pack: [0, 4], b1: [50, 39] } });

  it('one lump on the fourth slot of the open bag is a stack of its own, and the others keep their counts', () => {
    const opts = o();
    const res = seatStack(inv, prefs, { container: 'b1', index: 3 }, earth, 1, opts);
    assert.equal(res.ok, true);
    assert.equal(res.seated, 1);
    assert.deepEqual(counts(after(inv, res, earth, opts).bags.b1, earth), [50, 39, 0, 1]);
  });

  it('packed tightly it goes on the end of that bag, still its own stack', () => {
    const opts = o('tight');
    const res = seatStack(inv, prefs, { container: 'b1', index: 9 }, earth, 1, opts);
    assert.deepEqual(counts(after(inv, res, earth, opts).bags.b1, earth), [50, 39, 1]);
  });

  it('on its own kind it tops that stack up, and what does not fit is left behind', () => {
    const opts = o();
    const res = seatStack(inv, prefs, { container: 'b1', index: 1 }, earth, 20, opts);
    assert.equal(res.seated, 11);
    assert.deepEqual(counts(after(inv, res, earth, opts).bags.b1, earth), [50, 50]);
  });

  it('a bag\'s picture tops up first, then takes a free slot; a slot of the pack is the pack\'s', () => {
    const opts = o();
    const bag = seatStack(inv, prefs, { bag: 'b1' }, earth, 20, opts);
    assert.equal(bag.seated, 20);
    assert.deepEqual(counts(after(inv, bag, earth, opts).bags.b1, earth), [50, 50, 9]);
    const root = seatStack(inv, prefs, { container: 'pack', index: 5 }, earth, 3, opts);
    const l = after(inv, root, earth, opts);
    assert.equal(l.pack.slots[5].count, 3);
    assert.deepEqual(counts(l.bags.b1, earth), [50, 39]);
  });

  it('a slot with something else in it, a full stack and the pack itself settle nothing', () => {
    for (const to of [{ container: 'pack', index: 1 }, { container: 'b1', index: 0 }, { container: 'pack' }, { container: 'gone', index: 0 }]) assert.equal(seatStack(inv, prefs, to, earth, 1, o()).any, true, JSON.stringify(to));
  });

  it('a toolbox takes a Saucepan in the very slot, and refuses Earth with its reason', () => {
    const inv2 = { bag_toolbox_red: 1, hoe: 1 };
    const p2 = put({ bags: [{ key: 'b1', cls: 'bag_toolbox_red' }], place: { pack: ['@b1'], b1: ['hoe'] }, n: { pack: [0], b1: [1] } });
    const res = seatStack(inv2, p2, { container: 'b1', index: 4 }, 'saucepan', 1, o());
    assert.equal(after(inv2, res, 'saucepan', o()).bags.b1.slots[4].cls, 'saucepan');
    const no = seatStack(inv2, p2, { container: 'b1', index: 4 }, earth, 1, o());
    assert.equal(no.ok, false);
    assert.ok(no.reason && no.bag);
    assert.equal(packAimWords(no).no, true);
  });

  it('a full bag refuses', () => {
    const cap = 16;
    const inv3 = { bag_bigger_green: 1, apple: cap };
    const p3 = put({ bags: [{ key: 'b1', cls: 'bag_bigger_green' }], place: { pack: ['@b1'], b1: Array(cap).fill('apple') }, n: { pack: [0], b1: Array(cap).fill(1) } });
    const no = seatStack(inv3, p3, { bag: 'b1' }, earth, 1, o());
    assert.equal(no.ok, false);
    assert.match(packAimWords(no).parts.map((p) => p.b ?? p).join(''), /is full$/);
  });

  it('a whole bag takes the free root slot it was let go over, and never goes in a bag', () => {
    const res = giveBag(inv, prefs, 'bag_toolbox_red', [{ cls: 'hoe', count: 1 }], o(), '', {}, 6);
    const l = layoutPack({ ...inv, bag_toolbox_red: 1, hoe: 1 }, res.prefs, o());
    assert.equal(l.pack.slots[6].key, res.key);
    assert.equal(l.bags[res.key].slots[0].cls, 'hoe');
    assert.equal(seatStack(inv, prefs, { container: 'b1', index: 5 }, 'bag_toolbox_red', 1, o()).ok, false);
  });
});

describe('the place under the pointer (I1670)', () => {
  const el = (dataset, classes = [], parent = null) => {
    const e = { dataset, parentElement: parent, classList: { contains: (c) => classes.includes(c) } };
    e.closest = (sel) => {
      for (let n = e; n; n = n.parentElement) {
        if (sel.includes('#pack-bar') ? n.id === 'pack-bar' : sel.startsWith('[data-pack-container]') ? n.dataset.packContainer : n.dataset.packContainer || n.classList.contains('pack-slot')) return n;
      }
      return null;
    };
    return e;
  };
  const bar = el({});
  bar.id = 'pack-bar';
  it('a slot, a shut bag, the open tray and the floor', () => {
    const tray = el({ packContainer: 'b1', packBag: 'b1' }, ['pack-bag-row'], bar);
    assert.deepEqual(packPlaceOf(el({ packContainer: 'b1', packIndex: '3' }, ['pack-slot'], tray)).to, { container: 'b1', index: 3 });
    assert.deepEqual(packPlaceOf(tray).to, { bag: 'b1' });
    assert.deepEqual(packPlaceOf(el({ packBag: 'b2', packContainer: 'pack', packIndex: '2' }, ['pack-slot'], bar)).to, { bag: 'b2' });
    assert.equal(packPlaceOf(el({ packContainer: 'pack', packIndex: '2' }, ['pack-slot'])), null, 'not in the pack');
    assert.equal(packPlaceOf(null), null);
  });
  it('the tag: Pick up for the pack, Put in for a bag', () => {
    assert.deepEqual(packAimWords({ ok: true, bag: '' }).parts, ['Pick up']);
    assert.deepEqual(packAimWords({ ok: true, bag: 'Gathering' }).parts, ['Put in ', { b: 'Gathering' }]);
    assert.deepEqual(packAimWords({ ok: false, any: true }).parts, ['Pick up']);
  });
});

describe('the units that come take the place (I1670)', () => {
  const start = (packing = 'fixed') => {
    const e = {
      mode: 'solo', started: true, inv: { bag_bigger_green: 1, earth: 89, apple: 4 }, pc: {},
      setData() {}, pushActivity() {}, toast() {}, param: () => null, save() {}, updateHud() {}, refreshPack() {}, playSound() {},
      query(hook, ...args) { return typeof bagsFeature[hook] === 'function' ? bagsFeature[hook](...args) : null; },
    };
    const prefs = { bags: [{ key: 'b1', cls: 'bag_bigger_green' }], place: { pack: ['@b1', 'apple'], b1: ['earth', 'earth'] }, n: { pack: [0, 4], b1: [50, 39] } };
    bagsFeature.restore(JSON.parse(JSON.stringify({ v: 1, prefs, rock: {}, open: 'b1', migrated: true, starter: 'none', packing })), e);
    bagsFeature.packLayout(e);
    return e;
  };
  const bag = (e, key = 'b1') => bagsFeature.packLayout(e).bags[key].slots.map((s) => (s.cls ? `${s.cls}:${s.count}` : '')).join(',').replace(/,+$/, '');

  it('picked up over the fourth slot: its own stack there', () => {
    const e = start();
    const to = { container: 'b1', index: 3 };
    const t = bagsFeature.packAimTry('earth', 1, to, e);
    assert.deepEqual([t.ok, t.n, Boolean(t.bag)], [true, 1, true]);
    bagsFeature.packAim('earth', 1, to, e);
    e.inv.earth += 1;
    assert.equal(bag(e), 'earth:50,earth:39,,earth:1');
    e.inv.earth += 1;
    assert.equal(bag(e), 'earth:50,earth:40,,earth:1', 'the next one goes by the pack\'s own rule');
  });

  it('refused, or the place filled before the server\'s answer: the pack\'s own rule, and nothing lost', () => {
    const e = start();
    bagsFeature.packAim('earth', 1, { container: 'b1', index: 3 }, e, { wait: 15000 });
    bagsFeature.packAimOff('earth');
    e.inv.earth += 1;
    assert.equal(bag(e), 'earth:50,earth:40');
    bagsFeature.packAim('earth', 1, { container: 'pack', index: 2 }, e, { wait: 15000 });
    e.inv.meat = 2; // something else landed in that slot meanwhile
    bagsFeature.packLayout(e);
    bagsFeature.packMoveTry?.({ container: 'pack', index: 0 }, { container: 'pack', index: 0 }, e);
    e.inv.earth += 1;
    const l = bagsFeature.packLayout(e);
    const all = [l.pack, ...Object.values(l.bags)].flatMap((b) => b.slots).filter((s) => s.cls === 'earth').reduce((n, s) => n + s.count, 0);
    assert.equal(all, 91);
  });

  it('a whole bag comes into the free slot of the pack it was let go over, with what it holds', () => {
    const e = start();
    bagsFeature.packAim('bag_toolbox_red', 1, { container: 'pack', index: 5 }, e);
    const res = bagsFeature.packGiveBag('bag_toolbox_red', [{ classTsid: 'hoe', count: 1 }], e);
    assert.ok(res);
    if (e.inv.bag_toolbox_red !== 1) { e.inv.bag_toolbox_red = 1; e.inv.hoe = 1; }
    const slot = bagsFeature.packLayout(e).pack.slots[5];
    assert.equal(slot.cls, 'bag_toolbox_red');
    assert.match(bag(e, slot.key), /^hoe:1$/);
  });
});
