/**
 * I1304 (Austin 2026-12-31): Eat more counts every stack of a food in the pack and bags, the clicked one first, and
 * its line says how many stacks go. Glitch stopped at the stack clicked (main.js doVerb 3243-3246).
 * Run: node --test tests/eat-all-stacks-i1304.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const game = read('public/game.js');
const key = (name, src = game) => src.match(new RegExp(`${name.replace(/[.]/g, '\\.')}\\?v=[0-9a-f]{8}`))[0];
const load = (name, src) => import(`../public/js/${key(name, src)}`);
const { classStacks, stacksTaken, eatCountWords, eatQuickPicks, consumeCountCap, useItemMany } = await load('eat-many.js');
const { layoutHeld } = await load('pack-slots.js');
const bagsSrc = read('public/js/features/index.js');
const { bagsFeature } = await import(`../public/js/features/${key('bags-feature.js', bagsSrc)}`);

const engineFor = (inv) => ({
  mode: 'solo', inv, started: true, data: {},
  setData(k, v) { this.data[k] = v; }, pushActivity() {}, toast() {}, param: () => null, save() {}, updateHud() {}, refreshPack() {}, query: () => null,
});
/** Apples: 5 in the pack, then 60 and 40 in a bag. */
function start(kept) {
  const e = engineFor({ bag_bigger_gray: 1, apple: 105, cherry: 4 });
  const prefs = {
    bags: [{ key: 'b1', cls: 'bag_bigger_gray' }],
    place: { pack: ['apple', '@b1', 'cherry'], b1: ['apple', 'cherry', 'apple'] },
    n: { pack: [5, 0, 2], b1: [60, 2, 40] },
  };
  bagsFeature.restore({ v: 1, prefs, rock: {}, open: 'b1', migrated: true, starter: 'none', packing: 'fixed', ...(kept ? { kept } : {}) }, e);
  return e;
}
const counts = (e) => {
  const l = bagsFeature.packLayout(e);
  return [l.pack.slots[0], l.bags.b1.slots[0], l.bags.b1.slots[2]].map((s) => (s?.cls === 'apple' ? s.count : 0));
};

describe('the stacks an Eat more counts', () => {
  it('every one in the pack and bags, the clicked one first', () => {
    const l = bagsFeature.packLayout(start());
    assert.deepEqual(classStacks(l, 'apple', { container: 'b1', index: 2 }), [40, 5, 60]);
    assert.deepEqual(classStacks(l, 'apple', { container: 'pack', index: 0 }), [5, 60, 40]);
    assert.deepEqual(classStacks(l, 'meat', { container: 'pack', index: 0 }), []);
  });

  it('a bag you are keeping goes last, and a drop waiting on its answer is not counted', () => {
    const l = bagsFeature.packLayout(start());
    assert.deepEqual(classStacks(l, 'cherry', { container: 'pack', index: 2 }, () => true), [2, 2]);
    assert.deepEqual(classStacks({ pack: { slots: [{ kind: 'bag', key: 'b1' }, { kind: 'stack', cls: 'apple', count: 3 }] }, bags: { b1: l.bags.b1 } }, 'apple', null, (k) => k === 'b1'), [3, 60, 40]);
    const drawn = layoutHeld(l, { apple: 60 }, [{ cls: 'apple', container: 'b1', index: 0, n: 60 }]);
    assert.deepEqual(classStacks(drawn, 'apple', { container: 'pack', index: 0 }), [5, 40]);
  });

  it('the line says how many stacks go', () => {
    assert.deepEqual(eatCountWords(30, [60, 60]), { text: '30 of 120', many: false });
    assert.deepEqual(eatCountWords(90, [60, 60]), { text: '90 of 120, from 2 stacks', many: true });
    assert.deepEqual(eatCountWords(120, [60, 60]), { text: 'All 120, from 2 stacks', many: true });
    assert.deepEqual(eatCountWords(60, [60]), { text: '60 of 60', many: false });
    assert.equal(stacksTaken([40, 5, 60], 45), 2);
  });

  it('the quick picks stay this stack\'s; Max is the way past it', () => {
    assert.deepEqual(eatQuickPicks(120, [60, 60]), [1, 10, 20, 30, 60]);
    assert.deepEqual(eatQuickPicks(40, [60, 60]), [1, 10, 20, 30, 40]);
    assert.deepEqual(eatQuickPicks(15, [15]), [1, 3, 5, 10, 15]);
  });
});

describe('eating past one stack', () => {
  it('takes the clicked stack first, then the others, and exactly what was asked', () => {
    const e = start();
    assert.equal(bagsFeature.packVerbOn({ cls: 'apple', container: 'b1', index: 2 }, e), true);
    const pc = { energy: 0, mood: 0, energyMax: 5000, moodMax: 5000 };
    const r = useItemMany(e.inv, pc, 'apple', 50);
    assert.equal(r.ok, true);
    assert.equal(e.inv.apple, 55);
    assert.deepEqual(counts(e), [0, 55, 0]);
  });

  it('never more than owned, and never past a full tank', () => {
    const inv = { apple: 105 };
    assert.equal(useItemMany(inv, { energy: 0 }, 'apple', 106).ok, false);
    assert.equal(inv.apple, 105);
    const info = { kind: 'food', effects: { energy: 8 } };
    assert.equal(consumeCountCap(info, { energy: 20 }, 105, { energyMax: 100 }).max, 10);
    assert.equal(consumeCountCap(info, { energy: 100 }, 105, { energyMax: 100 }).max, 0);
  });

  it('game.js: the chooser counts all of them; the eat cuts it again against what is held then', () => {
    assert.match(game, /packEatManyInfo\(classTsid, useInfo, eatStacks\.reduce\(\(a, b\) => a \+ b, 0\)\)/);
    assert.match(game, /data-pack-eat-count>\$\{of\.text\}<\/output>/, 'the line as the chooser opens');
    assert.match(game, /of\.textContent = words\.text;/, 'and as the number changes');
    assert.match(game, /consumeCountCap\(ordinaryInfo, pc, countItem\(from, classTsid\), \{ energyMax: energyCap\(\) \}\)/);
    assert.match(game, /const n = Math\.max\(1, Math\.min\(Math\.floor\(Number\(count\) \|\| 1\), countItem\(inv, classTsid\)\)\);/);
  });
});
