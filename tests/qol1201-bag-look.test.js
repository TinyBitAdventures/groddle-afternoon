/**
 * #870 (Austin 2026-12-01: look only, no taking out): "ability to view items inside of a bag that
 * has been dropped and bags that are inside of your storage cabinets ... at least the option to
 * examine/inspect what items are in it without having to place it in your inventory."
 *
 * Glitch had no verb for it: a bag's verbs were its sorts, magic sort, stack up, rename, pick up,
 * give and drop (glitch-GameServerJS items/bag_bigger.js 30-567, bag_generic.js the same), and a
 * cabinet's slots only dragged (glitch-client port/CabinetDialog.as onSlotMouseDown 448-470).
 * Ours (js/bag-look.js): "look inside" on a bag of your own on the ground (features/bags-feature.js)
 * and "Look inside" on a bag's row in a cabinet of your own (js/ui/storage-windows.js,
 * features/home-storage-feature.js), a read-only list: names, counts, icons, a bag inside listed
 * with what it holds. Only the owner looks: a shared stack (another player's) is never offered it,
 * and neither is a key-holder in someone else's house.
 *
 * Run: node --test tests/qol1201-bag-look.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { page } from './social-fake-dom.js';
import { BAG_LOOK_TEXT, bagLookRows, bagLookView, canLookInCabinetSlot } from '../public/js/bag-look.js?v=933fec04';
import { createDroppedItemState, placeDroppedBag, dropInventoryStack } from '../public/js/world-items.js?v=c398d593';
import { isBagClass } from '../public/js/pack-slots.js?v=db784d43';
import { BAG_LOOK_VERB, bagsFeature, groundBagLook } from '../public/js/features/bags-feature.js?fresh=qol1201-870';
import { cabinetBagLook } from '../public/js/features/home-storage-feature.js?fresh=qol1201-870';
import { openCabinetWindow, closeStorageWindow, storageWindowKind } from '../public/js/ui/storage-windows.js?fresh=qol1201-870';

// One fake page for the whole file (the windows focus their buttons a moment after opening).
const t = page();
t.doc.removeEventListener = () => {};
globalThis.document = t.doc;

const view = (cls) => ({ label: { cherry: 'Cherry', pick: 'Pick', bag_generic: 'Generic Bag' }[cls] || cls, plural: { cherry: 'Cherries' }[cls] || `${cls}s`, icon: `icons/${cls}.png` });

describe('#870: the list a bag shows (js/bag-look.js)', () => {
  it('names, counts and icons in the bag\'s order; one of a thing by its name', () => {
    const rows = bagLookRows([{ cls: 'cherry', count: 12 }, { classTsid: 'pick', count: 1 }], view);
    assert.deepEqual(rows.map((r) => [r.name, r.icon]), [['12 Cherries', 'icons/cherry.png'], ['Pick', 'icons/pick.png']]);
  });

  it('a bag inside is listed with what it holds under it', () => {
    const rows = bagLookRows([{ classTsid: 'bag_generic', count: 1, name: 'Lunch', contents: [{ classTsid: 'cherry', count: 3 }] }], view);
    assert.deepEqual(rows.map((r) => [r.name, r.note]), [['Lunch', '1 stack inside'], ['3 Cherries', 'in Lunch']]);
  });

  it('the window: the bag\'s name, how many stacks, and an empty bag says so', () => {
    const full = bagLookView('Lunchbox', [{ cls: 'cherry', count: 2 }], view);
    assert.equal(full.title, 'Lunchbox');
    assert.equal(full.sub, '1 stack inside');
    assert.equal(full.last, BAG_LOOK_TEXT.groundLast);
    assert.equal(bagLookView('Bag', [{ cls: 'cherry', count: 2 }], view, { where: 'cabinet' }).last, BAG_LOOK_TEXT.cabinetLast);
    const empty = bagLookView('Generic Bag', [], view);
    assert.equal(empty.rows.length, 0);
    assert.equal(empty.last, BAG_LOOK_TEXT.empty);
    for (const w of [BAG_LOOK_TEXT.tooltip, BAG_LOOK_TEXT.empty, BAG_LOOK_TEXT.groundLast, BAG_LOOK_TEXT.cabinetLast]) assert.doesNotMatch(w, /—|\bwe\b/i);
  });

  it('a cabinet slot: only a bag, only in your own cabinet', () => {
    const bag = { classTsid: 'bag_generic', count: 1, contents: [{ classTsid: 'cherry', count: 1 }] };
    assert.equal(canLookInCabinetSlot(bag, 0, isBagClass), true);
    assert.equal(canLookInCabinetSlot(bag, 42, isBagClass), false, 'a key-holder in the owner\'s house is not offered it');
    assert.equal(canLookInCabinetSlot({ classTsid: 'cherry', count: 4 }, 0, isBagClass), false);
    assert.equal(canLookInCabinetSlot(null, 0, isBagClass), false);
  });
});

describe('#870: a bag on the ground (features/bags-feature.js)', () => {
  let engine;
  let bag;
  let plain;
  let shared;
  const data = {};
  before(() => {
    engine = { mode: 'solo', inv: {}, droppedItems: createDroppedItemState(), dropTsid: 'LSTREET1', setData: (k, v) => { data[k] = v; }, playSound() {} };
    const placed = placeDroppedBag(engine.droppedItems, 'LSTREET1', 'bag_bigger', [{ cls: 'cherry', count: 12 }, { cls: 'pick', count: 1, points: [80] }], { x: 0, y: 0 }, { name: 'Lunchbox' });
    bag = { classId: 'dropped_item', label: 'Lunchbox', state: { id: placed.stack.id, classTsid: 'bag_bigger', count: 1, label: 'Lunchbox', contents: placed.stack.contents, name: 'Lunchbox' }, worldItemId: placed.stack.id };
    const inv = { cherry: 5 };
    const dropped = dropInventoryStack(engine.droppedItems, inv, 'LSTREET1', 'cherry', 5, { x: 200, y: 0 });
    plain = { classId: 'dropped_item', label: 'Cherry', state: { id: dropped.stack.id, classTsid: 'cherry', count: 5 }, worldItemId: dropped.stack.id };
    // Online: a stack on the shared ground (another player's, or one the server keeps), never looked into.
    shared = { classId: 'dropped_item', label: 'Bigger Bag', state: { id: 'shared-1', classTsid: 'bag_bigger', count: 1, shared: true }, worldItemId: 'shared-1' };
  });

  const verbs = (target) => bagsFeature.decorateVerbs(target, [{ id: 'pickup', label: 'pick up', enabled: true }], engine) || [];

  it('your own dropped bag has "look inside"; a plain stack and a shared stack do not', () => {
    const look = verbs(bag).find((v) => v.id === BAG_LOOK_VERB);
    assert.ok(look, 'the bag offers it');
    assert.equal(look.label, BAG_LOOK_TEXT.verb);
    assert.equal(look.enabled, true);
    assert.equal(look.durationMs, 0, 'it opens at once (no action bar: action-timing.js gives an unknown verb 800 ms)');
    assert.ok(!verbs(plain).some((v) => v.id === BAG_LOOK_VERB), 'Cherries are no bag');
    assert.ok(!verbs(shared).some((v) => v.id === BAG_LOOK_VERB), 'a shared stack is not yours to look into');
  });

  it('what it shows: the bag\'s own name and what it holds', () => {
    const v = groundBagLook(bag, engine);
    assert.equal(v.title, 'Lunchbox');
    assert.equal(v.sub, '2 stacks inside');
    assert.deepEqual(v.rows.map((r) => r.name), ['12 Cherries', 'Pick']);
    assert.equal(groundBagLook(shared, engine), null);
  });

  it('running it opens the list to read, and nothing leaves the bag', () => {
    const before = JSON.stringify(engine.droppedItems);
    assert.equal(bagsFeature.runVerbOverride(bag, BAG_LOOK_VERB, engine), true);
    const win = t.doc.body.querySelector('[data-hst="list"]');
    assert.ok(win, 'the list window is open');
    assert.deepEqual(win.querySelectorAll('[data-hst-row]').map((r) => r.querySelector('.hst-name').textContent), ['12 Cherries', 'Pick']);
    assert.equal(win.querySelectorAll('[data-hst-take]').length, 0, 'no Take out: look only');
    assert.equal(data.bagLook, `ground:bag_bigger:2`);
    assert.equal(JSON.stringify(engine.droppedItems), before, 'the ground is as it was');
    assert.equal(bagsFeature.runVerbOverride(bag, 'pickup', engine), null, 'other verbs are not its');
    assert.equal(bagsFeature.runVerbOverride(shared, BAG_LOOK_VERB, engine), null);
    closeStorageWindow();
  });
});

describe('#870: a bag in a cabinet (js/ui/storage-windows.js, features/home-storage-feature.js)', () => {
  const looked = [];
  const slots = [{ classTsid: 'bag_generic', count: 1, name: 'Seeds', contents: [{ classTsid: 'cherry', count: 3 }] }, { classTsid: 'cherry', count: 4 }, null];
  after(() => {
    try { closeStorageWindow(); } catch { /* the fake DOM */ }
  });

  it('a bag\'s row in your cabinet has Look inside beside Take out; a stack\'s row does not', () => {
    const h = openCabinetWindow({
      title: 'Cabinet', cols: 4, rowsDisplay: 2, slots,
      item: (cls) => ({ label: cls, icon: '' }), accepts: () => null, stackmax: () => 10,
      put() {}, take() {}, move() {},
      canLook: (s) => canLookInCabinetSlot(s, 0, isBagClass),
      lookLabel: BAG_LOOK_TEXT.button,
      look: (i) => looked.push(i),
    });
    h.root.querySelector('[data-hst-slot="0"]').click();
    const look = h.root.querySelector('[data-hst-look]');
    assert.ok(look, 'Look inside shows for the bag');
    assert.equal(look.textContent, 'Look inside');
    assert.ok(h.root.querySelector('[data-hst-take]'), 'Take out stays');
    look.click();
    assert.deepEqual(looked, [0]);
    h.root.querySelector('[data-hst-slot="1"]').click();
    assert.equal(h.root.querySelector('[data-hst-look]'), null, 'Cherries have no inside');
    closeStorageWindow();
  });

  it('what it shows: the bag\'s name and contents; a key-holder visiting gets nothing', () => {
    const v = cabinetBagLook(slots[0], 0);
    assert.equal(v.title, 'Seeds');
    assert.equal(v.rows.length, 1);
    assert.equal(v.rows[0].cls, 'cherry');
    assert.equal(v.last, BAG_LOOK_TEXT.cabinetLast);
    assert.equal(cabinetBagLook(slots[0], 7), null, 'not the owner');
    assert.equal(cabinetBagLook(slots[1], 0), null, 'not a bag');
    assert.equal(storageWindowKind(), '');
  });
});
