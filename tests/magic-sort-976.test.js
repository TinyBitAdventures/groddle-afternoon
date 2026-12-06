/**
 * #976: Magic Sort as Glitch's card says: it "swaps items around across all your bags so that the
 * distribution of items most closely matches your bags' specializations" (inc_data_imagination.js
 * 5706). One click sorts every sorted bag; what a sorted bag is not for goes to a bag sorted for it,
 * then the pack, then a bag not sorted (bag.js addItemStack 129-146), topping up a partial stack of
 * its class where it lands. On main a sorted bag kept its strays unless a bag sorted for them had
 * room (pack-slots.js magicSort), and only the clicked bag was sorted.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { layoutPack, magicSort, normalizePrefs } from '../public/js/pack-slots.js?v=9add268f';
import { ITEM_CATALOG, isToolItem } from '../public/js/inventory.js?v=3be7988a';

const OPTS = { catalog: ITEM_CATALOG, isTool: isToolItem, order: Object.keys(ITEM_CATALOG) };
const EMB = ['emblem_alph', 'emblem_cosma', 'emblem_friendly', 'emblem_grendaline', 'emblem_humbaba', 'emblem_lem', 'emblem_mab', 'emblem_pot', 'emblem_spriggan', 'emblem_ti', 'emblem_zille', 'emblem_alph', 'emblem_cosma'];
const STRAYS = ['cherry', 'beryl', 'plank'];
const stacks = (box) => box.slots.filter((s) => s.kind === 'stack');
const total = (L, cls) => [...L.pack.slots, ...Object.values(L.bags).flatMap((b) => b.slots)].filter((s) => s.cls === cls).reduce((a, s) => a + s.count, 0);

describe('#976 Magic Sort across all bags', () => {
  it('moves what a sorted bag is not for to free room in the pack (the player report)', () => {
    const inv = { bag_bigger: 1, bag_generic: 1, cherry: 5, beryl: 5, plank: 5 };
    for (const e of EMB) inv[e] = (inv[e] || 0) + 1;
    const prefs = {
      bags: [{ key: 'b1', cls: 'bag_bigger', sort: 'sort_emblems', sortNamed: true }, { key: 'b2', cls: 'bag_generic' }],
      place: { pack: ['@b1', '@b2'], b1: [...EMB, ...STRAYS], b2: [] },
      n: { pack: [0, 0], b1: [...EMB.map(() => 1), 5, 5, 5], b2: [] },
    };
    const before = layoutPack(inv, prefs, OPTS);
    assert.equal(stacks(before.bags.b1).length, 16);
    const res = magicSort(inv, before.prefs, 'b1', OPTS);
    assert.equal(res.ok, true);
    const after = layoutPack(inv, res.prefs, OPTS);
    const inB1 = stacks(after.bags.b1).map((s) => s.cls);
    assert.deepEqual(inB1.filter((c) => STRAYS.includes(c)), []);
    assert.equal(inB1.length, 13);
    // The pack comes before a bag not sorted (bag.js 129-146 with Internal Sortitude).
    for (const c of STRAYS) assert.ok(after.pack.slots.some((s) => s.cls === c), `${c} in the pack`);
    assert.equal(stacks(after.bags.b2).length, 0);
    for (const c of [...STRAYS, 'emblem_alph']) assert.equal(total(after, c), total(before, c), `${c} count kept`);
  });

  it('one click sorts every sorted bag, and a stray goes to the bag sorted for it first', () => {
    const inv = { bag_generic: 2, beryl: 5, cherry: 3, emblem_lem: 1, emblem_mab: 1 };
    const prefs = {
      bags: [
        { key: 'b1', cls: 'bag_generic', sort: 'sort_emblems', sortNamed: true },
        { key: 'b2', cls: 'bag_generic', sort: 'sort_mining', sortNamed: true },
      ],
      place: { pack: ['@b1', '@b2', 'emblem_mab'], b1: ['emblem_lem', 'beryl'], b2: ['cherry'] },
      n: { pack: [0, 0, 1], b1: [1, 5], b2: [3] },
    };
    const res = magicSort(inv, layoutPack(inv, prefs, OPTS).prefs, 'b1', OPTS);
    const L = layoutPack(inv, res.prefs, OPTS);
    assert.deepEqual(stacks(L.bags.b1).map((s) => s.cls).sort(), ['emblem_lem', 'emblem_mab']);
    assert.deepEqual(stacks(L.bags.b2).map((s) => s.cls), ['beryl'], 'the beryl went to the mining bag, the cherry out of it');
    assert.ok(L.pack.slots.some((s) => s.cls === 'cherry'));
  });

  it('a stray tops up a partial stack of its class where it lands', () => {
    const inv = { bag_generic: 1, emblem_lem: 1, cherry: 12 };
    const prefs = {
      bags: [{ key: 'b1', cls: 'bag_generic', sort: 'sort_emblems', sortNamed: true }],
      place: { pack: ['@b1', 'cherry'], b1: ['emblem_lem', 'cherry'] },
      n: { pack: [0, 10], b1: [1, 2] },
    };
    const res = magicSort(inv, layoutPack(inv, prefs, OPTS).prefs, 'b1', OPTS);
    const L = layoutPack(inv, res.prefs, OPTS);
    assert.deepEqual(L.pack.slots.filter((s) => s.cls === 'cherry').map((s) => s.count), [12]);
    assert.deepEqual(stacks(L.bags.b1).map((s) => s.cls), ['emblem_lem']);
  });

  it('goes to a bag not sorted when the pack is full, and stays when there is nowhere', () => {
    const inv = { bag_generic: 2, emblem_lem: 1, beryl: 5 };
    const fill = Array.from({ length: layoutPack(inv, { bags: [], place: { pack: [] }, n: { pack: [] } }, OPTS).pack.capacity - 2 }, (_, i) => `musicblock_d_green_0${(i % 5) + 1}`);
    for (const c of fill) inv[c] = (inv[c] || 0) + 1;
    const prefs = {
      bags: [{ key: 'b1', cls: 'bag_generic', sort: 'sort_emblems', sortNamed: true }, { key: 'b2', cls: 'bag_generic' }],
      place: { pack: ['@b1', '@b2', ...fill], b1: ['emblem_lem', 'beryl'], b2: [] },
      n: { pack: [0, 0, ...fill.map(() => 1)], b1: [1, 5], b2: [] },
    };
    const start = layoutPack(inv, prefs, OPTS);
    const res = magicSort(inv, start.prefs, 'b1', OPTS);
    const L = layoutPack(inv, res.prefs, OPTS);
    assert.deepEqual(stacks(L.bags.b2).map((s) => s.cls), ['beryl']);
    assert.equal(total(L, 'beryl'), 5);
  });

  it('the sorted prefs survive the save (normalizePrefs, what the online save keeps)', () => {
    const inv = { bag_bigger: 1, cherry: 5, emblem_lem: 1 };
    const prefs = {
      bags: [{ key: 'b1', cls: 'bag_bigger', sort: 'sort_emblems', sortNamed: true }],
      place: { pack: ['@b1'], b1: ['emblem_lem', 'cherry'] },
      n: { pack: [0], b1: [1, 5] },
    };
    const res = magicSort(inv, layoutPack(inv, prefs, OPTS).prefs, 'b1', OPTS);
    const saved = normalizePrefs(JSON.parse(JSON.stringify(res.prefs)));
    const a = layoutPack(inv, res.prefs, OPTS);
    const b = layoutPack(inv, saved, OPTS);
    const shape = (L) => JSON.stringify([L.pack.slots.map((s) => `${s.cls}:${s.count}`), stacks(L.bags.b1).map((s) => `${s.cls}:${s.count}`)]);
    assert.equal(shape(b), shape(a));
  });
});
