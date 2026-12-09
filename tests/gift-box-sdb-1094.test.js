/**
 * Report #1094: wrapped Gift Boxes stowed in the house's Storage Display Box came back empty. What is
 * inside a wrapped box lived in the gifts slice tied to the pack only by how many wrapped boxes it held,
 * and each tick trimmed the slice to that count, newest first (features/gifts-feature.js). #1073 kept the
 * box out of a cabinet in home-storage-feature only, so the house's own display box paths (a drag, the
 * Display picker, homes-feature's deposit) still took it, and the tick threw away the newest box's
 * contents.
 *
 * Now (as Glitch): a display box refuses every bag (bag_furniture_sdb.js 631 stack.is_bag; a wrapped box
 * is one, bag_gift_box_wrapped.js 18) in home-decor.js displayRefusal, which every way in asks; each
 * wrapped copy in the pack carries its box's id (js/gifts.js giftTag on js/tools.js tags), so a cabinet,
 * a bag, the floor or a Moving Box keeps the box's contents by its id; and the tick never trims the slice.
 *
 * These run with the gifts session started (a page from tests/social-fake-dom.js), so the tick is real.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { page } from './social-fake-dom.js';
import { GIFT_WRAPPED, giftTag, giftTagId } from '../public/js/gifts.js?v=e35a82d1';
import { giftsFeature } from '../public/js/features/gifts-feature.js?v=471a187e';
import { DISPLAY_TEXT, createHomeDecorState, displayDeposit, displayQuestReward, displayRefusal, isDisplayBag, placeFurniture } from '../public/js/home-decor.js?v=02ecfe25';
import { ITEM_CATALOG, addItem, countItem, removeItem } from '../public/js/inventory.js?v=a765eb41';
import { isBagClass } from '../public/js/pack-slots.js?v=be7cf866';
import { boxLoses } from '../public/js/box-copies.js?v=dd3908a4';
import { cabinetPut, cabinetTake, normalizeContents } from '../public/js/home-storage.js?v=b05b3b5e';
import { bindToolInventory, copyTagKind, copyTags, createToolConditionState, normalizeToolConditionState, receiveToolCopy, setCopyTag, takeToolCopy } from '../public/js/tools.js?v=8e4a8635';
import { createDroppedItemState, parseDroppedItemState, placeWholeStack, serializeDroppedItemState, takeDroppedRecord } from '../public/js/world-items.js?v=7a9a39a1';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

// The gifts session needs a page (gifts-feature ensure); without one its tick never runs.
globalThis.document = page().doc;
globalThis.fetch = async () => ({ ok: false, json: async () => null });
const client = { state: 'offline', players: [], on() { return () => {}; }, off() {}, send() { return false; } };

// homes-feature.js displayMeta (the drag onto a box and the Display picker), taken from the file itself:
// the module needs Pixi to import.
const homes = read('public/js/features/homes-feature.js');
const metaSrc = homes.slice(homes.indexOf('function displayMeta('), homes.indexOf('/** The Storage Display Box under a room point'));
const displayMeta = new Function('ITEM_CATALOG', 'displayQuestReward', 'isBagClass', 'boxLoses', `${metaSrc}; return displayMeta;`)(ITEM_CATALOG, displayQuestReward, isBagClass, boxLoses);

const ADA = { id: 7, name: 'Ada' };
const W1 = { id: 'w1', items: [{ c: 'cherry', n: 3 }], from: ADA, at: 1 };
const W2 = { id: 'w2', items: [{ c: 'apple', n: 2 }, { c: 'plank', n: 1 }], at: 2 };
const items = (list) => list.map((b) => [b.id, b.items]);

// One engine for every test: the session binds to the first engine it sees (one per page).
const engine = {};
let stored = [];
let ground = createDroppedItemState();
function fresh(inv, boxes, { tags = null } = {}) {
  stored = [];
  ground = createDroppedItemState();
  const toolState = bindToolInventory(createToolConditionState(), inv);
  Object.assign(engine, {
    mode: 'multiplayer',
    started: true,
    inv,
    toolState,
    query: (k) => (k === 'realtimeClient' ? client : null),
    collect: (k, cls) => (k === 'storedStacksOf' ? stored.filter((s) => s.classTsid === cls || Array.isArray(s.contents)) : []),
    get droppedItems() { return ground; },
    refreshPack() {},
    save() {},
  });
  if (tags) tags.forEach((t, i) => setCopyTag(toolState, GIFT_WRAPPED, i, t));
  giftsFeature.init(engine);
  giftsFeature.restore({ boxes: structuredClone(boxes), next: 3 }, engine);
  return engine;
}
const tick = () => giftsFeature.onTick(16, 0, engine);
const ids = () => copyTags(engine.toolState, GIFT_WRAPPED).map(giftTagId);
const held = () => giftsFeature.giftBoxList(engine).map((b) => b.id);
const sliceBoxes = () => giftsFeature.save()?.boxes || [];

/** Into a cabinet as home-storage-feature cabinetPutFromPack does: the chosen copy moves last, its words go in. */
function cabinetIn(row, copy) {
  takeToolCopy(engine.toolState, GIFT_WRAPPED, { copy });
  const tags = copyTags(engine.toolState, GIFT_WRAPPED).slice(-1);
  const put = cabinetPut(row.contents, GIFT_WRAPPED, 1, { max: 1, points: [0], tags });
  removeItem(engine.inv, GIFT_WRAPPED, put);
  return put;
}
/** Out again as cabinetTakeToPack does: the count, then the words on the newest copy. */
function cabinetOut(row, slot) {
  const out = cabinetTake(row.contents, GIFT_WRAPPED, 1, { slot });
  addItem(engine.inv, GIFT_WRAPPED, out.taken);
  for (const p of out.points) receiveToolCopy(engine.toolState, GIFT_WRAPPED, p, 1);
  const n = countItem(engine.inv, GIFT_WRAPPED);
  out.tags?.forEach((t, i) => { if (t != null) setCopyTag(engine.toolState, GIFT_WRAPPED, n - out.tags.length + i, t); });
  return out.taken;
}

describe('#1094: a wrapped Gift Box is its own box, by its id', () => {
  it('the gifts session runs here (the tick is exercised)', () => {
    fresh({ [GIFT_WRAPPED]: 2 }, [W1, W2]);
    tick();
    assert.ok(globalThis.groddleGifts, 'session made');
    assert.equal(copyTagKind(GIFT_WRAPPED), 'gift', 'its copies keep words of their own');
  });

  it('an older save: the list maps to the boxes in pack order', () => {
    fresh({ [GIFT_WRAPPED]: 2 }, [W1, W2]);
    tick();
    assert.deepEqual(ids(), ['w1', 'w2']);
    assert.deepEqual(copyTags(engine.toolState, GIFT_WRAPPED)[0], giftTag(W1));
    assert.deepEqual(held(), ['w1', 'w2']);
  });

  it('every display box path refuses it, with the display box words (Glitch: no bag goes in)', () => {
    fresh({ [GIFT_WRAPPED]: 2, apple: 4, bag_furniture_sdb: 1 }, [W1, W2]);
    const decor = createHomeDecorState();
    assert.ok(placeFurniture(decor, engine.inv, 'bag_furniture_sdb', { x: 400 }).ok);
    const box = decor.placed.find((r) => r.classTsid === 'bag_furniture_sdb');
    const refused = { reason: 'bad_item', msg: DISPLAY_TEXT.badItem };
    // A drag onto the box (homes-feature displayDropAt) and its drop (depositInBox): displayMeta.
    assert.deepEqual(displayRefusal(box, GIFT_WRAPPED, displayMeta(GIFT_WRAPPED, engine, 2)), refused);
    // Whatever a caller says of it (home-storage-feature boxMeta, or nothing at all).
    assert.deepEqual(displayRefusal(box, GIFT_WRAPPED, {}), refused);
    assert.deepEqual(displayRefusal(box, 'bag_gift_box', {}), refused, 'the empty Wrappable Gift Box is a bag too');
    // The Display picker (homes-feature, home-storage-feature depositChoices): it is not offered.
    const offered = Object.keys(engine.inv).filter((c) => engine.inv[c] > 0 && !displayRefusal(box, c, displayMeta(c, engine)));
    assert.deepEqual(offered, ['apple']);
    // runFurnitureAction 'deposit' (displayDeposit, no meta): refused, nothing leaves the pack.
    const dep = displayDeposit(decor, engine.inv, box.id, GIFT_WRAPPED, 2, {});
    assert.equal(dep.ok, false);
    assert.equal(dep.reason, 'bad_item');
    assert.equal(engine.inv[GIFT_WRAPPED], 2);
    assert.equal(box.display, undefined);
    assert.ok(isDisplayBag('bag_generic') && isDisplayBag(GIFT_WRAPPED) && !isDisplayBag('apple'));
    // ... and through a tick, a save and a load, both boxes still hold what they held.
    tick();
    giftsFeature.restore(JSON.parse(JSON.stringify(giftsFeature.save())), engine);
    tick();
    assert.deepEqual(giftsFeature.giftBoxList(engine).map((b) => b.items), [W1.items, W2.items]);
  });

  it('a cabinet takes it whole and gives it back whole, through ticks, a save and a load', () => {
    fresh({ [GIFT_WRAPPED]: 2 }, [W1, W2]);
    tick();
    const row = { id: 9, classTsid: 'bag_furniture_cabinet', contents: normalizeContents('bag_furniture_cabinet', [], () => 1) };
    stored = row.contents.filter(Boolean);
    assert.equal(cabinetIn(row, 0), 1, 'the first box (w1) goes in');
    stored = row.contents.filter(Boolean);
    assert.equal(giftTagId(stored[0].tags[0]), 'w1', 'the slot keeps the box id');
    assert.deepEqual(ids(), ['w2']);
    for (let i = 0; i < 5; i += 1) tick();
    assert.deepEqual(items(sliceBoxes()), items([W1, W2]), 'the tick keeps the box in the cabinet');
    assert.deepEqual(held(), ['w2'], 'only the pack\'s box can be given or unwrapped');
    // Save and load: the slice, the pack's copies and the cabinet.
    const saved = JSON.parse(JSON.stringify({ gifts: giftsFeature.save(), tools: engine.toolState, cabinet: row.contents }));
    const inv = { [GIFT_WRAPPED]: 1 };
    Object.assign(engine, { inv, toolState: bindToolInventory(normalizeToolConditionState(saved.tools), inv) });
    giftsFeature.restore(saved.gifts, engine);
    row.contents = saved.cabinet;
    stored = row.contents.filter(Boolean);
    tick();
    assert.deepEqual(ids(), ['w2']);
    // Take out: the same box, what is inside with it.
    const slot = row.contents.findIndex(Boolean);
    assert.equal(cabinetOut(row, slot), 1);
    stored = [];
    tick();
    assert.deepEqual(ids(), ['w2', 'w1']);
    assert.deepEqual(giftsFeature.giftBoxList(engine).map((b) => [b.id, b.items, b.from]), [['w2', W2.items, null], ['w1', W1.items, ADA]]);
  });

  it('a box that came into the pack with no id never takes one that lies in a cabinet', () => {
    fresh({ [GIFT_WRAPPED]: 1 }, [W1, W2], { tags: [giftTag(W2)] });
    stored = [{ classTsid: GIFT_WRAPPED, count: 1, tags: [giftTag(W1)] }];
    // One with no id comes in (an older display box's Take out): there is no box for it.
    addItem(engine.inv, GIFT_WRAPPED, 1);
    tick();
    assert.deepEqual(ids(), ['w2', '']);
    assert.deepEqual(held(), ['w2']);
    assert.deepEqual(items(sliceBoxes()), items([W1, W2]));
  });

  it('the tick never throws a box away; a box a count-only move left behind waits for its copy', () => {
    fresh({ [GIFT_WRAPPED]: 2 }, [W1, W2]);
    tick();
    // A path that only lowers the count (the last copy, w2, goes): the box stays in the slice.
    removeItem(engine.inv, GIFT_WRAPPED, 1);
    for (let i = 0; i < 3; i += 1) tick();
    assert.deepEqual(items(sliceBoxes()), items([W1, W2]));
    assert.deepEqual(held(), ['w1']);
    // It comes back by a count-only move too (no id): it is that box again.
    addItem(engine.inv, GIFT_WRAPPED, 1);
    tick();
    assert.deepEqual(held(), ['w1', 'w2']);
  });

  it('a give or a Butler parcel takes the very box it names, and the rest keep theirs', () => {
    fresh({ [GIFT_WRAPPED]: 2 }, [W1, W2]);
    tick();
    assert.equal(giftsFeature.giftBoxOut('w1', W1.items, engine), true);
    assert.deepEqual(ids(), ['w2']);
    assert.deepEqual(held(), ['w2']);
    assert.equal(giftsFeature.giftBoxIn({ id: 'w2', items: [{ c: 'cherry', n: 1 }], at: 5 }, engine), true);
    const list = giftsFeature.giftBoxList(engine);
    assert.equal(new Set(list.map((b) => b.id)).size, 2, 'never two boxes with one id');
    assert.deepEqual(list.map((b) => b.items), [W2.items, [{ c: 'cherry', n: 1 }]]);
  });

  it('dropped and picked up, the same box comes back with what is inside', () => {
    fresh({ [GIFT_WRAPPED]: 2 }, [W1, W2]);
    tick();
    const stack = giftsFeature.packWholeOut(GIFT_WRAPPED, engine);
    assert.equal(giftTagId(stack.tags[0]), 'w2', 'the last copy, with its own box');
    assert.equal(stack.contents.length, 2);
    assert.deepEqual(ids(), ['w1']);
    assert.ok(placeWholeStack(ground, 'LIF101', stack, { x: 10, y: 0 }, { now: 1 }).ok);
    ground = parseDroppedItemState(serializeDroppedItemState(ground));
    tick();
    assert.deepEqual(held(), ['w1']);
    const record = takeDroppedRecord(ground, 'LIF101', ground.streets.LIF101[0].id);
    assert.deepEqual(giftsFeature.packWholeIn(record, engine), { ok: true });
    tick();
    assert.deepEqual(ids(), ['w1', 'w2']);
    assert.deepEqual(giftsFeature.giftBoxList(engine).map((b) => b.items), [W1.items, W2.items]);
  });

  it('a box set down by its id only (a Moving Box unpacked) is picked up as that box, not a copy of it', () => {
    fresh({ [GIFT_WRAPPED]: 1 }, [W1, W2], { tags: [giftTag(W1)] });
    const row = { classTsid: GIFT_WRAPPED, count: 1, tags: [giftTag(W2)] };
    assert.ok(placeWholeStack(ground, 'LIF101', row, { x: 10, y: 0 }, { now: 1 }).ok);
    tick();
    assert.deepEqual(items(sliceBoxes()), items([W1, W2]), 'its box waits in the slice while it lies there');
    const record = takeDroppedRecord(ground, 'LIF101', ground.streets.LIF101[0].id);
    giftsFeature.packWholeIn(record, engine);
    tick();
    assert.deepEqual(ids(), ['w1', 'w2']);
    assert.equal(sliceBoxes().length, 2);
  });

  it('a key-holder moves no wrapped box in or out of someone else\'s cabinet (the site moves counts only)', () => {
    const src = read('public/js/features/home-storage-feature.js');
    assert.match(src, /win\?\.owner && cls === GIFT_WRAPPED\) return T\.ownerBags/);
    assert.match(src, /if \(win\.owner && s\.classTsid === GIFT_WRAPPED\) \{\n\s+win\.handle\.note\(T\.ownerBags, true\);/);
    assert.doesNotMatch(src.slice(src.indexOf('function metaOf'), src.indexOf('const isTool')), /GIFT_WRAPPED/, 'a cabinet takes it (Glitch canContain 437-444)');
  });
});
