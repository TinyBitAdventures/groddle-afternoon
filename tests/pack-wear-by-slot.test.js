/**
 * A tool's wear and a Cubimal's name stay with it whatever slot it is in (found with #1885).
 * js/tools.js keeps them one per copy in pack order (pack-slots.js unitPlaces), so whatever moves a
 * stack or a bag must say which copy moved by its real slot. With Fixed slots a bag can hold an empty
 * slot before a tool: dropped, the tool's wear was lost (a free repair) and another of its class took
 * its place. The same mistake: a bag dragged along the row, a stack put in a bag with a gap, the other
 * half of a swap, and Magic Sort packed tightly.
 * Run: node --test tests/pack-wear-by-slot.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { addItem, countItem, createInventory, removeItem } from '../public/js/inventory.js?v=f2b875a0';
import { TOOL_CONDITION_CATALOG, bindToolInventory, copyTag, createToolConditionState, setCopyTag, toolCopies } from '../public/js/tools.js?v=0ee68ad3';
import { ensureCubimalItems } from '../public/js/cubimals.js?v=82649e36';
import { unitPlaces } from '../public/js/pack-slots.js?v=1e02af52';
import { createDroppedItemState, placeDroppedBag, takeDroppedRecord } from '../public/js/world-items.js?v=39908513';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=56c76b94';

ensureCubimalItems();
const CHICK = 'npc_cubimal_chick';
const MODES = ['tight', 'fixed'];

/** `layout` as { pack: ['pick:5', '@b1', 'npc_cubimal_chick:Ada'], b1: ['', 'meat'] }: wear or a name after the colon. */
function game(layout, { packing, cls = {}, sort = {}, cards = [] } = {}) {
  const inv = createInventory({});
  for (const c of Object.keys(inv)) delete inv[c];
  const toolState = bindToolInventory(createToolConditionState(), inv);
  const prefs = { bags: [], place: {}, n: {} };
  const words = [];
  const stack = (e) => {
    const [c, w] = e.split(':');
    if (!c) return '';
    if (w) words.push([c, countItem(inv, c), w]);
    addItem(inv, c, 1);
    return c;
  };
  prefs.place.pack = layout.pack.map((e) => {
    if (!e.startsWith('@')) return stack(e);
    const key = e.slice(1);
    const bag = cls[key] || 'bag_bigger';
    prefs.bags.push({ key, cls: bag, ...(sort[key] ? { sort: sort[key] } : {}) });
    addItem(inv, bag, 1);
    prefs.place[key] = layout[key].map(stack);
    return e;
  });
  for (const [k, list] of Object.entries(prefs.place)) prefs.n[k] = list.map((e) => (e && !e.startsWith('@') ? 1 : 0));
  for (const [c, at, w] of words) {
    if (TOOL_CONDITION_CATALOG[c].tags) setCopyTag(toolState, c, at, w);
    else { toolCopies(toolState, c); toolState.condition[c].copies[at] = Number(w); }
  }
  const engine = { inv, toolState, started: true, pc: { imaginationUpgrades: cards }, setData() {}, query: () => null, updateHud() {}, refreshPack() {}, save() {}, toast() {}, pushActivity() {}, playSound() {} };
  bagsFeature.init(engine);
  bagsFeature.restore({ v: 1, prefs, migrated: true, starter: 'none', ...(packing === 'fixed' ? { packing } : {}) });
  const slots = () => {
    const l = bagsFeature.packLayout(engine);
    const at = {};
    for (const c of Object.keys(TOOL_CONDITION_CATALOG)) {
      if (!countItem(inv, c)) continue;
      const wear = toolCopies(toolState, c);
      unitPlaces(l, c).forEach((p, r) => { at[`${p.container}:${p.index}`] = TOOL_CONDITION_CATALOG[c].tags ? copyTag(toolState, c, r) : wear[r].remaining; });
    }
    const list = (k, b) => b.slots.map((s, i) => (s.kind === 'bag' ? `@${s.key}` : s.kind === 'empty' ? '' : at[`${k}:${i}`] != null ? `${s.cls}:${at[`${k}:${i}`]}` : s.cls));
    return Object.fromEntries([['pack', list('pack', l.pack)], ...Object.entries(l.bags).map(([k, b]) => [k, list(k, b)])]);
  };
  return { engine, inv, slots };
}
/** Packed tightly, `list` has no gaps. */
const as = (packing, list) => (packing === 'tight' ? list.filter(Boolean) : list);

for (const packing of MODES) {
  describe(`wear and names by the real slot (${packing})`, () => {
    const LAYOUT = {
      pack: ['pick:5', '@b1', 'pick:8', `${CHICK}:Zed`],
      b1: ['', 'meat', 'pick:3', '', `${CHICK}:Ada`, 'pick:4', `${CHICK}:Bob`],
    };
    const HELD = ['meat', 'pick:3', `${CHICK}:Ada`, 'pick:4', `${CHICK}:Bob`];

    it('a bag dropped and picked up: its things keep theirs, and so do the ones left in the pack', () => {
      const g = game(LAYOUT, { packing });
      const ground = createDroppedItemState();
      const out = bagsFeature.packTakeBag('b1', g.engine);
      assert.deepEqual(out.contents.map((c) => [c.cls, c.points?.[0] ?? null, c.tags?.[0] ?? null]).filter(([c]) => c !== CHICK), [['meat', null, null], ['pick', 3, null], ['pick', 4, null]]);
      assert.deepEqual(out.contents.filter((c) => c.cls === CHICK).map((c) => c.tags[0]), ['Ada', 'Bob']);
      assert.deepEqual(g.slots().pack, as(packing, ['pick:5', '', 'pick:8', `${CHICK}:Zed`]));
      const { stack } = placeDroppedBag(ground, 'GTEST', out.cls, out.contents, { x: 1, y: 1 }, { now: 1 });
      const record = takeDroppedRecord(ground, 'GTEST', stack.id);
      assert.equal(bagsFeature.packGiveBag(record.classTsid, record.contents, g.engine).ok, true);
      const after = g.slots();
      assert.deepEqual(after.b1, HELD);
      assert.deepEqual(after.pack.filter((e) => e && !e.startsWith('@')), ['pick:5', 'pick:8', `${CHICK}:Zed`]);
    });

    it('a bag given to someone who has the same tools: theirs keep their wear, the bag its own', () => {
      const out = bagsFeature.packTakeBag.call(null, 'b1', game(LAYOUT, { packing }).engine);
      const to = game({ pack: ['pick:50', '@b1', 'pick:60', `${CHICK}:Moe`], b1: ['', 'pick:70'] }, { packing });
      const { key } = bagsFeature.packGiveBag(out.cls, out.contents, to.engine);
      const after = to.slots();
      assert.deepEqual(after[key], HELD);
      assert.deepEqual(after.b1, as(packing, ['', 'pick:70']));
      assert.deepEqual(after.pack.filter((e) => e && !e.startsWith('@')), ['pick:50', 'pick:60', `${CHICK}:Moe`]);
    });

    it('an empty content row in a bag that arrives moves nothing along', () => {
      const g = game({ pack: ['pick:5'] }, { packing });
      const { key } = bagsFeature.packGiveBag('bag_bigger', [{ cls: 'meat', count: 0 }, { cls: 'pick', count: 1, points: [3] }], g.engine);
      assert.deepEqual([g.slots().pack[0], g.slots()[key]], ['pick:5', ['pick:3']]);
    });

    it('an empty bag whose drop the server answers late: every tool left keeps its own', () => {
      const g = game({ pack: ['pick:5', '@b1', '@b2', 'pick:8'], b1: [], b2: ['', 'pick:3'] }, { packing });
      assert.equal(bagsFeature.packBagLeaves('b1', g.engine, { drop: true }), true);
      g.slots();
      removeItem(g.inv, 'bag_bigger', 1);
      assert.equal(bagsFeature.packBagGoes('b1', g.engine), true);
      assert.deepEqual(g.slots(), { pack: as(packing, ['pick:5', '', '@b2', 'pick:8']), b2: as(packing, ['', 'pick:3']) });
    });

    it('a bag dragged along the row takes its tools with their wear', () => {
      const g = game({ pack: ['@b1', 'pick:5', '@b2'], b1: ['pick:3', `${CHICK}:Ada`], b2: ['pick:9', `${CHICK}:Bob`] }, { packing });
      assert.equal(bagsFeature.packMove({ container: 'pack', index: 2 }, { container: 'pack', index: 0 }, g.engine).ok, true);
      assert.deepEqual(g.slots(), {
        pack: packing === 'tight' ? ['@b2', '@b1', 'pick:5'] : ['@b2', 'pick:5', '@b1'],
        b1: ['pick:3', `${CHICK}:Ada`], b2: ['pick:9', `${CHICK}:Bob`],
      });
    });

    it('a stack put in a bag, or taken out, lands with its own wear', () => {
      const g = game({ pack: ['pick:5', '@b1'], b1: ['pick:3', '', 'meat', 'pick:9'] }, { packing });
      assert.equal(bagsFeature.packMove({ container: 'pack', index: 0 }, { bag: 'b1' }, g.engine).ok, true);
      assert.deepEqual(g.slots().b1, packing === 'tight' ? ['pick:3', 'meat', 'pick:9', 'pick:5'] : ['pick:3', 'pick:5', 'meat', 'pick:9']);
      const h = game({ pack: ['', 'pick:5', '@b1', 'pick:7'], b1: ['pick:3'] }, { packing });
      assert.equal(bagsFeature.packMove({ container: 'b1', index: 0 }, { container: 'pack' }, h.engine).ok, true);
      assert.deepEqual(h.slots().pack, packing === 'tight' ? ['pick:5', '@b1', 'pick:7', 'pick:3'] : ['pick:3', 'pick:5', '@b1', 'pick:7']);
    });

    it('both halves of a swap keep theirs', () => {
      const full = Array(14).fill('meat');
      const g = game({ pack: ['pick:5', 'hoe:2', '@b1'], b1: ['pick:3', 'hoe:7', ...full] }, { packing });
      const res = bagsFeature.packMove({ container: 'pack', index: 0 }, { container: 'b1', index: 1 }, g.engine);
      assert.equal(res.swapped, true);
      assert.deepEqual(g.slots(), { pack: ['hoe:7', 'hoe:2', '@b1'], b1: ['pick:3', 'pick:5', ...full] });
    });

    it('a drag along one container', () => {
      const g = game({ pack: ['hoe:2', 'hoe:4', 'hoe:6', 'meat'] }, { packing });
      bagsFeature.packMove({ container: 'pack', index: 0 }, { container: 'pack', index: 3 }, g.engine);
      assert.deepEqual(g.slots().pack, packing === 'tight' ? ['hoe:4', 'hoe:6', 'meat', 'hoe:2'] : ['meat', 'hoe:4', 'hoe:6', 'hoe:2']);
    });

    it('one stack of Gazettes put on another, or in with it: every issue keeps its words', () => {
      const GAZ = 'groddle_gazette';
      const issues = (g) => { g.slots(); return [0, 1, 2].map((i) => copyTag(g.engine.toolState, GAZ, i)); };
      for (const [from, to, want] of [
        [{ container: 'pack', index: 0 }, { bag: 'b1' }, ['two', 'one', 'three']],
        [{ container: 'pack', index: 0 }, { container: 'pack', index: 2 }, ['two', 'three', 'one']],
        [{ container: 'pack', index: 2 }, { container: 'pack', index: 0 }, ['one', 'three', 'two']],
      ]) {
        const g = game({ pack: [`${GAZ}:one`, '@b1', `${GAZ}:three`], b1: ['meat', `${GAZ}:two`] }, { packing });
        assert.deepEqual(issues(g), ['one', 'two', 'three']);
        assert.equal(bagsFeature.packMove(from, to, g.engine).ok, true);
        assert.deepEqual(issues(g), want, JSON.stringify(to));
      }
    });

    it('Magic Sort: tools it moves, and tools it passes over, keep theirs', () => {
      const g = game(
        { pack: ['metal_rock', 'plain_metal', 'sparkly', 'pick:5', '@b1'], b1: ['pick:3', 'pick:4'] },
        { packing, sort: { b1: 'sort_mining' }, cards: ['pack_magic_sort', 'pack_internal_sortitude'] },
      );
      bagsFeature.packBagMenu('b1');
      assert.equal(bagsFeature.runPackVerb('bag_bigger', 'bags_magic_sort', g.engine), true);
      const { pack, b1 } = g.slots();
      assert.ok(!JSON.stringify(b1).includes('pick'), 'the picks went to the row');
      assert.deepEqual(pack, as(packing, ['pick:4', 'pick:3', '', 'pick:5', '@b1']));
    });
  });
}

describe('wear by slot: any run of moves', () => {
  const rng = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (const packing of MODES) {
    it(`300 runs: only the stacks a move names change place, each with its own wear (${packing})`, () => {
      for (let seed = 1; seed <= 300; seed += 1) {
        const r = rng(seed);
        const int = (n) => Math.floor(r() * n);
        let id = 0;
        const some = (n) => Array.from({ length: n }, () => ['', 'meat', `pick:${id += 1}`, `hoe:${id += 1}`][int(4)]);
        const g = game({ pack: ['@b1', ...some(4), '@b2', ...some(3), '@b3'], b1: some(5), b2: some(16), b3: some(6) }, { packing, cls: { b3: 'bag_generic' } });
        for (let i = 0; i < 12; i += 1) {
          const was = g.slots();
          const boxes = Object.keys(was);
          const from = { container: boxes[int(boxes.length)] };
          from.index = int(was[from.container].length || 1);
          const dest = boxes[int(boxes.length)];
          const to = int(3) ? { container: dest, index: int(16) } : dest === 'pack' ? { container: dest } : { bag: dest };
          const what = was[from.container][from.index];
          const res = bagsFeature.packMove(from, to, g.engine);
          const now = g.slots();
          const why = `seed ${seed} move ${i}: ${JSON.stringify({ from, to, was, now })}`;
          const all = (s) => Object.values(s).flat().filter((e) => e.includes(':') || e.startsWith('@')).sort();
          assert.deepEqual(all(now), all(was), why);
          if (!res.ok) { assert.deepEqual(now, was, why); continue; }
          const other = res.swapped ? was[dest][to.index] : null;
          // Everything but what moved is in the same container, in the same order.
          const left = (s, k) => s[k].filter((e) => e && e.includes(':') && e !== what && e !== other);
          for (const k of boxes) assert.deepEqual(left(now, k), left(was, k), why);
          if (what?.includes(':')) assert.ok(now[dest].includes(what), why);
          if (packing === 'fixed' && what?.includes(':') && to.index < (dest === 'b3' ? 10 : 16)) assert.equal(now[dest][to.index], what, why);
          if (other) assert.equal(now[from.container][from.index], other, why);
        }
      }
    });
  }
});
