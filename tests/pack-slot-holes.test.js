/**
 * Report #786 (Austin's picks, 2026-11-28): the pack row and every bag go back to Glitch's fixed
 * slots. Dropping a bag from slot 3 of 16 leaves slot 3 empty and slot 4's bag in slot 4; nothing
 * slides left, in the row or inside a bag. A new stack or bag takes the first empty slot. This undid
 * the 2026-10-31 rule that new bags went to the front, beside the other bags. Ours (pack-slot-swap):
 * a stack dropped on a slot holding a different item swaps places with it.
 *
 * Glitch (CC0): glitch-GameServerJS items/bag.js 6 "Hash keys are the slot numbers", firstEmptySlot
 * 37-50; glitch-client PackContainerView.as 75-78 builds the 16 slots once, 193-199 places each stack
 * by its own slot; PackDisplayManager.as 684-712 offers an empty slot as a drop target and skips one
 * holding another class.
 *
 * The browser check plays it at the reporter's 1669x953 in Modern and Classic: sixteen bags, the
 * third dropped from its own menu, the gap drawn where it is, a new item filling it, a stack dragged
 * onto an empty slot landing there, then the same inside an open bag (a tool out of its slot onto the
 * row, two tools swapped).
 * Since 2026-11-29 (Austin) this is the Settings choice "Fixed slots", and Pack tightly is the default
 * (tests/bag-packing.test.js): the rules here are pack-slots.js with no opts.packing, and the browser
 * check chooses Fixed slots first.
 * Run: node --test tests/pack-slot-holes.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { bagLeavesLast, giveBag, layoutPack, moveStack, normalizePrefs, takeBag, magicSort, stackUp } from '../public/js/pack-slots.js?v=1e02af52';

const root = join(import.meta.dirname, '..');
const GSJS_BAG = join(root, '../glitch-GameServerJS/items/bag.js');
const CLIENT_VIEW = join(root, '../glitch-client/com/tinyspeck/engine/pack/PackContainerView.as');

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {
  chromium = null;
}

// The picture: a full row of 16 bags (Generic, Bigger, toolboxes), each holding something.
const CLASSES = ['bag_generic_gray', 'bag_bigger', 'bag_bigger_blue', 'bag_bigger_green', 'bag_bigger_pink', 'bag_bigger',
  'bag_toolbox_red', 'bag_generic', 'bag_bigger_gray', 'bag_bigger', 'bag_bigger_green', 'bag_bigger_gray',
  'bag_generic_green', 'bag_generic_pink', 'bag_generic_blue', 'bag_bigger'];
function full16({ emptyThird = false } = {}) {
  const inv = {};
  const prefs = { bags: [], place: { pack: [] }, n: { pack: [] } };
  CLASSES.forEach((cls, i) => {
    const key = `b${i + 1}`;
    inv[cls] = (inv[cls] || 0) + 1;
    prefs.bags.push({ key, cls });
    prefs.place.pack.push(`@${key}`);
    prefs.n.pack.push(0);
    const stuff = cls === 'bag_toolbox_red' ? 'hoe' : 'plank';
    if (emptyThird && i === 2) {
      prefs.place[key] = [];
      prefs.n[key] = [];
      return;
    }
    inv[stuff] = (inv[stuff] || 0) + 1;
    prefs.place[key] = [stuff];
    prefs.n[key] = [1];
  });
  return { inv, prefs };
}
const keyAt = (layout, i) => layout.pack.slots[i]?.key ?? null;
/** The pack slot by slot: '@key', 'cls:count', or '' for an empty slot. */
const text = (s) => (s.kind === 'bag' ? `@${s.key}` : s.kind === 'empty' ? '' : `${s.cls}:${s.count}`);
const row = (layout) => layout.pack.slots.map(text);
const inBag = (layout, key) => layout.bags[key].slots.map(text);

describe('#786 pack slots keep their places when a bag leaves', () => {
  it('a bag with things in it dropped from slot 3: slot 3 stays empty, slot 4 stays at 4', () => {
    const { inv, prefs } = full16();
    const before = layoutPack(inv, prefs);
    assert.equal(before.used, 16);
    assert.equal(keyAt(before, 3), 'b4');
    const res = takeBag(inv, before.prefs, 'b3');
    assert.ok(res.ok);
    const after = { ...inv, [res.cls]: inv[res.cls] - 1 };
    for (const c of res.contents) after[c.cls] -= c.count;
    const out = layoutPack(after, res.prefs);
    assert.equal(out.used, 15);
    assert.equal(out.free, 1);
    assert.equal(keyAt(out, 2), null, 'slot 3 is left empty');
    assert.equal(out.pack.slots[2].kind, 'empty');
    for (let i = 3; i < 16; i += 1) assert.equal(keyAt(out, i), `b${i + 1}`, `slot ${i + 1} keeps its bag`);
    assert.equal(out.prefs.place.pack[2], '', 'the save keeps the empty slot');
  });

  it('an empty bag dropped from slot 3 (bagLeavesLast + count drop): slot 4 stays at 4', () => {
    const { inv, prefs } = full16({ emptyThird: true });
    const before = layoutPack(inv, prefs);
    const p = bagLeavesLast(before.prefs, 'b3');
    const out = layoutPack({ ...inv, bag_bigger_blue: 0 }, p);
    assert.equal(out.pack.slots[2].kind, 'empty');
    assert.equal(keyAt(out, 3), 'b4', 'slot 4 keeps the bag that was in slot 4');
  });

  it('a plain stack dropped whole from slot 3: slot 4 stays at 4', () => {
    const inv = {};
    const prefs = { place: { pack: [] }, n: { pack: [] } };
    const cls = ['apple', 'plank', 'cherry', 'meat', 'grain', 'paper'];
    cls.forEach((c) => {
      inv[c] = 1;
      prefs.place.pack.push(c);
      prefs.n.pack.push(1);
    });
    const out = layoutPack({ ...inv, cherry: 0 }, prefs);
    assert.deepEqual(row(out), ['apple:1', 'plank:1', '', 'meat:1', 'grain:1', 'paper:1']);
  });

  it('the empty slots after the last one used are not kept; the ones before it are', () => {
    const inv = { apple: 1, meat: 1 };
    const out = layoutPack({ ...inv, meat: 0 }, { place: { pack: ['apple', '', 'meat'] }, n: { pack: [1, 0, 1] } });
    assert.deepEqual(row(out), ['apple:1']);
    assert.deepEqual(out.prefs.place.pack, ['apple']);
    const gap = layoutPack({ apple: 1, meat: 1 }, { place: { pack: ['', 'apple', '', 'meat', '', ''] }, n: { pack: [0, 1, 0, 1, 0, 0] } });
    assert.deepEqual(gap.prefs.place.pack, ['', 'apple', '', 'meat']);
  });
});

describe('#786 something new takes the first empty slot (bag.js firstEmptySlot 37-50)', () => {
  it('a new stack fills the gap, not the end of the row', () => {
    const prefs = { place: { pack: ['apple', '', 'meat'] }, n: { pack: [1, 0, 1] } };
    const out = layoutPack({ apple: 1, meat: 1, cherry: 4 }, prefs);
    assert.deepEqual(row(out), ['apple:1', 'cherry:4', 'meat:1']);
  });

  it('a new bag fills the gap too, wherever the other bags are (not beside them)', () => {
    const prefs = { bags: [{ key: 'b1', cls: 'bag_bigger' }], place: { pack: ['@b1', 'apple', '', 'meat'], b1: [] }, n: { pack: [0, 1, 0, 1], b1: [] } };
    const out = layoutPack({ bag_bigger: 1, apple: 1, meat: 1, bag_generic: 1 }, prefs);
    assert.equal(out.pack.slots[2].cls, 'bag_generic');
    assert.deepEqual(out.bags[out.pack.slots[2].key].slots, [], 'it arrives empty: nothing goes into it');
    assert.deepEqual(row(out).filter((e, i) => i !== 2), ['@b1', 'apple:1', 'meat:1']);
  });

  it('a dropped bag picked up again (giveBag) takes the first empty slot, here the one it left', () => {
    const { inv, prefs } = full16();
    const res = takeBag(inv, layoutPack(inv, prefs).prefs, 'b3');
    const left = { ...inv, bag_bigger_blue: 0, plank: inv.plank - 1 };
    const back = giveBag(left, res.prefs, res.cls, res.contents);
    assert.ok(back.ok);
    const out = layoutPack({ ...left, bag_bigger_blue: 1, plank: inv.plank }, back.prefs);
    assert.equal(out.pack.slots[2].key, back.key);
    assert.deepEqual(out.bags[back.key].slots.map((s) => s.cls), ['plank']);
    for (let i = 3; i < 16; i += 1) assert.equal(keyAt(out, i), `b${i + 1}`);
  });
});

describe('#786 a bag\'s slots are fixed too (Austin 2026-11-28)', () => {
  const bagKit = () => ({
    inv: { bag_bigger: 1, apple: 1, meat: 2, cherry: 3, plank: 4 },
    prefs: { bags: [{ key: 'b1', cls: 'bag_bigger' }], place: { pack: ['@b1', 'plank'], b1: ['apple', 'meat', 'cherry'] }, n: { pack: [0, 4], b1: [1, 2, 3] } },
  });

  it('a stack that leaves a bag leaves its slot empty; the stacks after it stay where they are', () => {
    const { inv, prefs } = bagKit();
    const out = layoutPack({ ...inv, meat: 0 }, prefs);
    assert.deepEqual(inBag(out, 'b1'), ['apple:1', '', 'cherry:3']);
    assert.equal(out.bags.b1.used, 2);
    assert.deepEqual(out.prefs.place.b1, ['apple', '', 'cherry']);
    // Moved out to the row: the same.
    const moved = moveStack(inv, prefs, { container: 'b1', index: 0 }, { container: 'pack' });
    assert.deepEqual(inBag(layoutPack(inv, moved.prefs), 'b1'), ['', 'meat:2', 'cherry:3']);
  });

  it('a new item fills the bag\'s first empty slot', () => {
    const { inv, prefs } = bagKit();
    const gap = layoutPack({ ...inv, meat: 0 }, prefs);
    // Put in (no slot named): the first empty slot.
    const put = moveStack({ ...inv, meat: 0 }, gap.prefs, { container: 'pack', index: 1 }, { bag: 'b1' });
    assert.deepEqual(inBag(layoutPack({ ...inv, meat: 0 }, put.prefs), 'b1'), ['apple:1', 'plank:4', 'cherry:3']);
    // Something new that the pack has no room for goes into the bag's gap too (bag.js addItemStack 208-232).
    const full = { ...inv, meat: 0 };
    const place = ['@b1', 'plank'];
    for (let i = 0; i < 14; i += 1) {
      full[`zz_hole_fill_${i}`] = 1;
      place.push(`zz_hole_fill_${i}`);
    }
    const packed = layoutPack(full, { ...gap.prefs, place: { ...gap.prefs.place, pack: place }, n: { ...gap.prefs.n, pack: place.map((e) => (e.startsWith('@') ? 0 : e === 'plank' ? 4 : 1)) } });
    assert.equal(packed.free, 0);
    const more = layoutPack({ ...full, grain: 5 }, packed.prefs);
    assert.deepEqual(inBag(more, 'b1'), ['apple:1', 'grain:5', 'cherry:3']);
  });

  it('an old bag save loads as it is, and Stack Up and Magic Sort leave gaps where stacks went', () => {
    const { inv, prefs } = bagKit();
    assert.deepEqual(inBag(layoutPack(inv, prefs), 'b1'), ['apple:1', 'meat:2', 'cherry:3']);
    const two = { bag_bigger: 1, meat: 5 };
    const up = stackUp(two, { bags: [{ key: 'b1', cls: 'bag_bigger' }], place: { pack: ['@b1'], b1: ['meat', 'apple', 'meat'] }, n: { pack: [0], b1: [2, 0, 3] } });
    assert.deepEqual(inBag(layoutPack(two, up.prefs), 'b1'), ['meat:5']);
    const tools = { bag_toolbox_red: 1, bag_bigger: 1, hoe: 1, apple: 1, meat: 1 };
    const sorted = magicSort(tools, {
      bags: [{ key: 'b1', cls: 'bag_toolbox_red' }, { key: 'b2', cls: 'bag_bigger' }],
      place: { pack: ['@b1', '@b2'], b1: [], b2: ['apple', 'hoe', 'meat'] },
      n: { pack: [0, 0], b1: [], b2: [1, 1, 1] },
    }, 'b1');
    const after = layoutPack(tools, sorted.prefs);
    assert.deepEqual(inBag(after, 'b1'), ['hoe:1']);
    assert.deepEqual(inBag(after, 'b2'), ['apple:1', '', 'meat:1']);
  });

  it('inside a bag: onto an empty slot it goes there, onto another item they swap', () => {
    const { inv, prefs } = bagKit();
    const empty = moveStack(inv, prefs, { container: 'b1', index: 0 }, { container: 'b1', index: 6 });
    assert.deepEqual(inBag(layoutPack(inv, empty.prefs), 'b1'), ['', 'meat:2', 'cherry:3', '', '', '', 'apple:1']);
    const swap = moveStack(inv, prefs, { container: 'b1', index: 0 }, { container: 'b1', index: 2 });
    assert.equal(swap.swapped, true);
    assert.deepEqual(inBag(layoutPack(inv, swap.prefs), 'b1'), ['cherry:3', 'meat:2', 'apple:1']);
  });
});

describe('#786 an old save and a drag', () => {
  it('a gapless save from before loads as it is: its order becomes the fixed slots, nothing lost', () => {
    const old = { bags: [{ key: 'b1', cls: 'bag_bigger' }], place: { pack: ['@b1', 'apple', 'meat', 'cherry'], b1: ['plank'] }, n: { pack: [0, 3, 2, 5], b1: [10] } };
    const inv = { bag_bigger: 1, apple: 3, meat: 2, cherry: 5, plank: 10 };
    const out = layoutPack(inv, old);
    assert.deepEqual(row(out), ['@b1', 'apple:3', 'meat:2', 'cherry:5']);
    assert.deepEqual(out.prefs.place, old.place);
    assert.deepEqual(out.prefs.n, old.n);
    assert.equal(out.rockStacks, 0);
    // And a save with gaps reads back the same through the save's normalizer.
    assert.deepEqual(normalizePrefs({ place: { pack: ['apple', '', null, 'meat'] }, n: { pack: [1, 0, 0, 2] } }).place.pack, ['apple', '', '', 'meat']);
  });

  it('dragging a stack onto an empty slot puts it there; its own slot stays empty', () => {
    const inv = { apple: 1, meat: 2, cherry: 3 };
    const before = layoutPack(inv, { place: { pack: ['apple', 'meat', 'cherry'] }, n: { pack: [1, 2, 3] } });
    const moved = moveStack(inv, before.prefs, { container: 'pack', index: 0 }, { container: 'pack', index: 9 });
    assert.equal(moved.ok, true);
    const out = layoutPack(inv, moved.prefs);
    assert.deepEqual(row(out), ['', 'meat:2', 'cherry:3', '', '', '', '', '', '', 'apple:1']);
  });

  it('dropped on a slot holding a different item, the two swap places (pack-slot-swap, Austin 2026-11-28)', () => {
    const inv = { apple: 1, meat: 2, cherry: 3 };
    const before = layoutPack(inv, { place: { pack: ['apple', 'meat', 'cherry'] }, n: { pack: [1, 2, 3] } });
    const r = moveStack(inv, before.prefs, { container: 'pack', index: 0 }, { container: 'pack', index: 2 });
    assert.equal(r.ok, true);
    assert.equal(r.swapped, true);
    assert.deepEqual(row(layoutPack(inv, r.prefs)), ['cherry:3', 'meat:2', 'apple:1']);
    // The same item with room still joins it; a full one of the same item is still no target.
    const two = { meat: 65 };
    const m = layoutPack(two, null);
    assert.equal(moveStack(two, m.prefs, { container: 'pack', index: 1 }, { container: 'pack', index: 0 }).ok, false);
  });

  it('a swap between a bag and the row, both ways; refused when the bag would not hold what comes back', () => {
    const inv = { bag_bigger: 1, bag_toolbox_red: 1, apple: 1, meat: 2, hoe: 1, pick: 1 };
    const prefs = {
      bags: [{ key: 'b1', cls: 'bag_bigger' }, { key: 'b2', cls: 'bag_toolbox_red' }],
      place: { pack: ['@b1', '@b2', 'apple', 'pick'], b1: ['meat'], b2: ['hoe'] },
      n: { pack: [0, 0, 1, 1], b1: [2], b2: [1] },
    };
    const r = moveStack(inv, prefs, { container: 'b1', index: 0 }, { container: 'pack', index: 2 });
    assert.equal(r.ok, true);
    let out = layoutPack(inv, r.prefs);
    assert.deepEqual(row(out), ['@b1', '@b2', 'meat:2', 'pick:1']);
    assert.deepEqual(inBag(out, 'b1'), ['apple:1']);
    // A tool from the row onto the toolbox's hoe: they swap.
    const t = moveStack(inv, r.prefs, { container: 'pack', index: 3 }, { container: 'b2', index: 0 });
    assert.equal(t.ok, true);
    out = layoutPack(inv, t.prefs);
    assert.deepEqual(row(out), ['@b1', '@b2', 'meat:2', 'hoe:1']);
    assert.deepEqual(inBag(out, 'b2'), ['pick:1']);
    // The toolbox's pick onto the row's meat: the toolbox can't hold meat, so nothing moves.
    const no = moveStack(inv, t.prefs, { container: 'b2', index: 0 }, { container: 'pack', index: 2 });
    assert.equal(no.ok, false);
    assert.deepEqual(row(layoutPack(inv, no.prefs)), row(out));
  });

  it('a stack taken out of the pack into a bag leaves its slot empty', () => {
    const inv = { bag_bigger: 1, apple: 1, meat: 2 };
    const prefs = { bags: [{ key: 'b1', cls: 'bag_bigger' }], place: { pack: ['@b1', 'apple', 'meat'], b1: [] }, n: { pack: [0, 1, 2], b1: [] } };
    const moved = moveStack(inv, prefs, { container: 'pack', index: 1 }, { bag: 'b1' });
    assert.equal(moved.ok, true);
    const out = layoutPack(inv, moved.prefs);
    assert.deepEqual(row(out), ['@b1', '', 'meat:2']);
    // And back out of the bag with no slot named: the first empty one.
    const back = moveStack(inv, moved.prefs, { container: 'b1', index: 0 }, { container: 'pack' });
    assert.deepEqual(row(layoutPack(inv, back.prefs)), ['@b1', 'apple:1', 'meat:2']);
  });

  it('the sources say so', { skip: !(existsSync(GSJS_BAG) && existsSync(CLIENT_VIEW)) && 'needs glitch-GameServerJS and glitch-client beside the repo' }, () => {
    const bag = readFileSync(GSJS_BAG, 'utf8');
    assert.match(bag, /Hash keys are the slot numbers/);
    assert.match(bag, /function firstEmptySlot\(/);
    const view = readFileSync(CLIENT_VIEW, 'utf8');
    assert.match(view, /pack_slotsA/);
  });
});

/** The reporter's window: 16 bags, the third dropped from its own menu, in each skin. */
describe('#786 in Chrome at 1669x953', { skip: !chromium && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  let base = '';
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await openBrowser({ label: 'pack slot holes test (#786)', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop?.();
  });

  const BAGS = ['bag_generic_gray', 'bag_bigger_blue', 'bag_bigger_green', 'bag_bigger_pink', 'bag_generic', 'bag_bigger_gray',
    'bag_bigger', 'bag_bigger_green', 'bag_bigger_gray', 'bag_generic_green', 'bag_generic_pink', 'bag_generic_blue'];
  /** The pack row as drawn: a bag's key or a stack's class with its slot, '_<slot>' for an empty slot. */
  const drawn = (page) => page.evaluate(() => [...document.querySelectorAll('#pack-items > .pack-slot')]
    .map((e) => (e.classList.contains('pack-empty') ? `_${e.dataset.packIndex}` : `${e.dataset.packBag || e.dataset.tsid}@${e.dataset.packIndex}`)));

  for (const ui of ['modern', 'classic']) {
    it(`${ui}: the gap stays where the bag was, a new item fills it, a drag onto an empty slot lands there`, { timeout: 120_000 }, async () => {
      const ctx = await chrome.browser.newContext({ viewport: { width: 1669, height: 953 } });
      await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      try {
        await page.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&discovery=off&fresh=1&resetgame=1&ui=${ui}`);
        await page.waitForFunction(() => window.groddlePack?.grant && document.querySelectorAll('#pack-items .pack-slot').length >= 16, null, { timeout: 60_000 });
        await page.waitForTimeout(1200);
        await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (/^(Got it|OK|Close)$/.test(b.textContent.trim()) && b.offsetParent) b.click(); });
        // Fixed slots, Glitch's, is the Settings choice (Austin 2026-11-29 made Pack tightly the default).
        await page.evaluate(() => window.groddlePack.packing('fixed'));
        // The fresh game's four bags, then twelve more: the row's 16 slots all bags.
        for (const c of BAGS) await page.evaluate((cls) => window.groddlePack.grant(cls, 1), c);
        await page.waitForFunction(() => document.querySelectorAll('#pack-items .pack-slot.pack-bag').length === 16, null, { timeout: 10_000 });
        const full = await drawn(page);
        assert.equal(full.length, 16, 'sixteen cells in the row');
        assert.ok(full.every((e) => !e.startsWith('_')), 'no empty slot');
        const third = full[2].split('@')[0];
        const fourth = full[3];
        // The third bag (it holds things) dropped from its own menu, as a player does.
        await page.locator('#pack-items .pack-slot[data-pack-index="2"]').click({ button: 'right' });
        await page.waitForFunction(() => !document.getElementById('pack-popover')?.hidden, null, { timeout: 5000 });
        await page.evaluate(() => [...document.querySelectorAll('#pack-popover button')].find((b) => /Drop$/.test(b.textContent.trim()))?.click());
        await page.waitForTimeout(300);
        // A bag with things in it asks once more.
        await page.evaluate(() => [...document.querySelectorAll('#pack-popover button')].find((b) => /^\d?Drop/.test(b.textContent.trim()))?.click());
        await page.waitForFunction(() => document.querySelector('#pack-items .pack-slot[data-pack-index="2"]')?.classList.contains('pack-empty'), null, { timeout: 10_000 });
        const gap = await drawn(page);
        assert.equal(gap[2], '_2', 'slot 3 is drawn empty, where the bag was');
        assert.equal(gap[3], fourth, 'slot 4 keeps its bag');
        assert.deepEqual(gap.filter((e, i) => i !== 2), full.filter((e, i) => i !== 2), 'nothing else moved');
        assert.ok(!gap.includes(`${third}@2`));
        assert.equal(await page.evaluate(() => document.querySelector('#pack-items .pack-ghost')), null, 'no "+N" ghost');
        assert.equal(await page.evaluate(() => document.getElementById('pack-count')?.textContent), '15/16');
        // A new item takes the first empty slot (one the pack holds none of, so it tops up no stack).
        await page.evaluate(() => {
          const have = window.groddlePack.counts?.() || {};
          const cls = ['plum', 'lemon', 'orange', 'pinch_of_salt', 'spinach', 'grain'].find((c) => !(have[c] > 0)) || 'plum';
          window.groddlePack.grant(cls, 3);
        });
        await page.waitForFunction(() => !document.querySelector('#pack-items .pack-slot[data-pack-index="2"]')?.classList.contains('pack-empty'), null, { timeout: 10_000 });
        const filled = await drawn(page);
        assert.match(filled[2], /@2$/);
        assert.ok(!filled[2].startsWith('bag_'), 'a stack in slot 3');
        const at = 2;
        // Drag it onto an empty slot: the bag in slot 16 goes down first, so slot 16 empties.
        await page.locator('#pack-items .pack-slot[data-pack-index="15"]').click({ button: 'right' });
        await page.waitForFunction(() => !document.getElementById('pack-popover')?.hidden, null, { timeout: 5000 });
        await page.evaluate(() => [...document.querySelectorAll('#pack-popover button')].find((b) => /Drop$/.test(b.textContent.trim()))?.click());
        await page.waitForTimeout(300);
        await page.evaluate(() => [...document.querySelectorAll('#pack-popover button')].find((b) => /^\d?Drop/.test(b.textContent.trim()))?.click());
        await page.waitForFunction(() => document.querySelector('#pack-items .pack-slot[data-pack-index="15"]')?.classList.contains('pack-empty'), null, { timeout: 10_000 });
        await page.mouse.click(5, 5);
        // The real drag: the stack's button onto the empty cell (the drop registry, game.js setupPackDrops).
        await page.locator(`#pack-items .pack-slot[data-pack-index="${at}"]`).dragTo(page.locator('#pack-items .pack-slot[data-pack-index="15"]'));
        await page.waitForFunction((from) => document.querySelector(`#pack-items .pack-slot[data-pack-index="${from}"]`)?.classList.contains('pack-empty'), at, { timeout: 10_000 });
        const dragged = await drawn(page);
        assert.equal(dragged[at], `_${at}`, 'its own slot is empty');
        assert.equal(dragged[15].split('@')[0], filled[at].split('@')[0], 'it is in slot 16, where it was dropped');
        // Inside a bag too (Austin 2026-11-28): the toolbox's first tool dragged onto the row's empty slot 3
        // leaves its slot in the open bag empty; two tools in the bag dropped one on the other swap.
        const box = full[0].split('@')[0];
        await page.evaluate((k) => window.groddlePack.toggle(k), box);
        const tray = `#pack-bag .pack-slot[data-pack-container="${box}"]`;
        await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 16, tray, { timeout: 10_000 });
        const trayRow = () => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => (e.classList.contains('pack-empty') ? '' : e.dataset.tsid)), tray);
        const tools = await trayRow();
        assert.ok(tools.every(Boolean), 'the toolbox is full');
        await page.locator(`${tray}[data-pack-index="0"]`).dragTo(page.locator('#pack-items .pack-slot[data-pack-index="2"]'));
        await page.waitForFunction((sel) => document.querySelector(`${sel}[data-pack-index="0"]`)?.classList.contains('pack-empty'), tray, { timeout: 10_000 });
        const out1 = await trayRow();
        assert.deepEqual(out1, ['', ...tools.slice(1)], 'its slot in the bag stays empty, nothing slides');
        assert.equal((await drawn(page))[2], `${tools[0]}@2`, 'the tool is in the row\'s slot 3');
        await page.locator(`${tray}[data-pack-index="1"]`).dragTo(page.locator(`${tray}[data-pack-index="2"]`));
        await page.waitForFunction(([sel, t]) => document.querySelector(`${sel}[data-pack-index="1"]`)?.dataset.tsid === t, [tray, tools[2]], { timeout: 10_000 });
        const out2 = await trayRow();
        assert.deepEqual(out2, ['', tools[2], tools[1], ...tools.slice(3)], 'the two tools swapped');
        assert.deepEqual(errors, []);
        await page.screenshot({ path: join(root, 'test-results', `pack-slot-holes-${ui}.png`) }).catch(() => {});
      } finally {
        await ctx.close();
      }
    });
  }
});
