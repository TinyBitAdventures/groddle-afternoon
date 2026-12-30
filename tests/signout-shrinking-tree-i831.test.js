/**
 * I831 (The Catface, #1835): while the game saves at sign-out, the loading screen's tree shrinks back to a seedling
 * (js/boot-scene.js shrinkBootTree). The save decides when to leave: nothing waits for the tree.
 * Run: node --test tests/signout-shrinking-tree-i831.test.js
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOOT_SIZES, SHRINK_MS, shrinkAt, shrinkSize } from '../public/js/boot-scene.js?v=ab8a0d88';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** The loading screen's tree in a small stand-in page; `load(size)` says how a picture arrives. */
function page(load = () => Promise.resolve()) {
  const seen = [];
  const classes = () => { const s = new Set(); return { add: (c) => s.add(c), remove: (c) => s.delete(c), contains: (c) => s.has(c), toggle: (c) => (s.has(c) ? s.delete(c) : s.add(c)) }; };
  const node = () => ({ style: { setProperty() {} }, append() {}, addEventListener() {}, classList: classes(), dataset: {} });
  const tree = { ...node(), dataset: { tree: 'egg' }, firstElementChild: {}, parentElement: node(), replaceChildren(img) { seen.push(Number(/-(\d+)\.webp$/.exec(img.src)[1])); } };
  const body = node();
  body.classList.add('is-booting');
  const loader = node();
  const doc = {
    body,
    documentElement: { dataset: {} },
    createElement: () => ({ ...node(), decode() { return load(Number(/-(\d+)\.webp$/.exec(this.src)[1])); } }),
    getElementById: (id) => ({ 'boot-tree': tree, 'boot-loader': loader }[id] || null),
  };
  return { doc, tree, body, seen };
}

let n = 0;
/** A fresh copy of the module with its tree full grown, the game started. */
async function grown(load) {
  n += 1;
  const m = await import(`../public/js/boot-scene.js?i831=${n}`);
  let slow = null;
  const p = page((size) => (slow ? slow(size) : Promise.resolve()));
  m.mountBootScene(p.doc);
  m.showGrownTree(p.doc);
  await wait(20);
  assert.equal(p.tree.dataset.size, '10');
  p.body.classList.remove('is-booting');
  p.seen.length = 0;
  slow = load;
  return { m, ...p };
}

describe('I831 the tree shrinks back at sign-out', () => {
  afterEach(() => { delete globalThis.matchMedia; });

  it('evenly from the biggest to the seedling over two seconds', () => {
    assert.equal(SHRINK_MS, 2000);
    assert.deepEqual([0, 500, 1000, 1999, 2000, 9000].map((ms) => shrinkSize(BOOT_SIZES, ms)), [10, 8, 6, 2, 1, 1]);
    for (let s = 1; s <= 10; s += 1) assert.equal(shrinkSize(10, shrinkAt(10, s)), s);
    assert.equal(shrinkSize(6, 0), 6);
  });

  it('shows every size on the way down, then stays a seedling', async () => {
    const { m, doc, seen, tree } = await grown();
    m.shrinkBootTree(doc);
    m.shrinkBootTree(doc); // a second call starts nothing over
    await wait(900);
    assert.ok(seen.length >= 3 && seen.length <= 5, String(seen));
    await wait(1400);
    assert.deepEqual(seen, [9, 8, 7, 6, 5, 4, 3, 2, 1]);
    assert.ok(tree.classList.contains('is-shrinking'));
  });

  it('slow pictures skip sizes; lost ones are passed over; a stuck one leaves the tree standing', async () => {
    const slow = await grown(() => wait(500));
    slow.m.shrinkBootTree(slow.doc);
    const lost = await grown((s) => (s % 2 ? Promise.reject(new Error('offline')) : Promise.resolve()));
    lost.m.shrinkBootTree(lost.doc);
    const stuck = await grown(() => new Promise(() => {}));
    stuck.m.shrinkBootTree(stuck.doc);
    await wait(3000);
    assert.equal(slow.seen.at(-1), 1);
    assert.ok(slow.seen.length < 7, String(slow.seen));
    assert.deepEqual(lost.seen, [8, 6, 4, 2]);
    assert.deepEqual(stuck.seen, []);
  });

  it('less motion: the full-grown tree stands still', async () => {
    const { m, doc, seen } = await grown();
    globalThis.matchMedia = () => ({ matches: true });
    m.shrinkBootTree(doc);
    await wait(400);
    assert.deepEqual(seen, []);
  });

  it('Sign out asks for it and never waits: it returns nothing, and the save goes straight on', () => {
    const f = read('js/features/account-backup-feature.js');
    assert.match(f, /showLeavingCard\(document, \{ title: SIGNOUT_COPY\.title, copy: SIGNOUT_COPY\.saving, shrink: true \}\);/);
    assert.match(f, /\(shrink \? shrinkBootTree : showGrownTree\)\(doc\);/);
    assert.doesNotMatch(f, /await[^;\n]*(shrinkBootTree|SHRINK_MS)/);
    assert.doesNotMatch(f, /SWITCH_COPY\.saving, shrink/);
    assert.match(read('style.css'), /\.boot-tree\.is-shrinking \{ --boot-pop: 1\.05; \}/);
  });
});
