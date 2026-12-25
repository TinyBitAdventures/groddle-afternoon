/**
 * Report #1073: a wrapped Gift Box could not be dropped without unwrapping it ("Give it to someone,
 * or unwrap it first."), so a player could not set presents on their hearth for a snap. In Glitch
 * bag_gift_box_wrapped is takeable (items/bag_gift_box_wrapped.js parent_classes, verbs.drop
 * 174-193, verbs.pickup 78-98): it went down unopened and came back up still wrapped, with what was
 * inside (takeable_drop moves the bag with its hiddenItems).
 *
 * Root: the box's contents and giver live in the gifts slice (features/gifts-feature.js), tied to the
 * pack only by the count of bag_gift_box_wrapped, so any way the pack's box left without the slice's
 * box going too orphaned it (the tick trims the slice to the pack's count). Drop was refused for that
 * reason. Now the box goes down whole (js/gifts.js boxStack: the stack holds what was wrapped and the
 * box's own words, id, giver and when), the player's own as a bag with things in it is (the shared
 * ground carries single stacks), and comes back up the same box (stackBox). The site counts a wrapped
 * stack on the ground or in a Moving Box as the box and what is in it, as the slice's box is
 * (LedgerMath::holdings), so the drop and the pick up are moves.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { GIFT_BOX, GIFT_WRAPPED, boxStack, giftTag, stackBox } from '../public/js/gifts.js?v=57ce9c0c';
import { giftsFeature } from '../public/js/features/gifts-feature.js?v=400add21';
import { createDroppedItemState, placeWholeStack, takeDroppedRecord, parseDroppedItemState, serializeDroppedItemState } from '../public/js/world-items.js?v=09176fcf';
import { wholeStack } from '../public/js/whole-stack.js?v=34b0f50b';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { page } from './social-fake-dom.js';
import { bindToolInventory, createToolConditionState } from '../public/js/tools.js?v=0bf4588a';
import { DISPLAY_TEXT, displayRefusal } from '../public/js/home-decor.js?v=ec345cb3';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=922fe837';
import { packPickupFull, packPickupRoom } from '../public/js/pickup-room.js?v=e0863824';

// #1094: the gifts session needs a page (gifts-feature ensure), or its tick never runs and a check of
// it tests nothing.
globalThis.document = page().doc;
globalThis.fetch = async () => ({ ok: false, json: async () => null });
const client = { state: 'offline', players: [], on() { return () => {}; }, off() {}, send() { return false; } };

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;

const ADA = { id: 7, name: 'Ada' };
const BOX = { id: 'gift-00000000000000a1', items: [{ c: 'cherry', n: 3 }, { c: 'pick', n: 1, r: 40 }, { c: 'npc_cubimal_chick', n: 1, t: 'Pip' }], from: ADA, at: 1700000000000 };

// One engine for every test: the session binds to the first engine it sees (one per page).
const engine0 = {};
function mpEngine(boxes, wrapped = boxes.length) {
  const inv = { [GIFT_WRAPPED]: wrapped };
  const engine = Object.assign(engine0, { mode: 'multiplayer', started: true, inv, toolState: bindToolInventory(createToolConditionState(), inv), query: (k) => (k === 'realtimeClient' ? client : null), refreshPack() {}, save() {} });
  giftsFeature.init(engine);
  giftsFeature.restore({ boxes, next: 5 }, engine);
  return engine;
}

describe('#1073: a wrapped Gift Box goes down and comes back up wrapped', () => {
  it('can be dropped in multiplayer (takeable verbs.drop)', () => {
    mpEngine([BOX]);
    assert.equal(giftsFeature.packDropBlockReason(GIFT_WRAPPED), null);
  });

  it('is one whole stack holding what was wrapped, its giver and its id, and back again', () => {
    const stack = boxStack(BOX);
    assert.equal(stack.classTsid, GIFT_WRAPPED);
    assert.equal(stack.count, 1);
    assert.deepEqual(stack.contents.map((c) => [c.classTsid, c.count]), [['cherry', 3], ['pick', 1], ['npc_cubimal_chick', 1]]);
    assert.deepEqual(stack.tags[0].gift.from, ADA);
    // Copied whole (every store's move, js/whole-stack.js) it is still the same box.
    assert.deepEqual(stackBox(wholeStack(stack)), BOX);
    assert.equal(stackBox({ classTsid: 'apple', count: 1 }), null);
  });

  it('leaves the pack and the slice together and comes back to both, nothing lost or made', () => {
    const other = { id: 'w2', items: [{ c: 'apple', n: 2 }], at: 5 };
    const engine = mpEngine([other, BOX]);
    const stack = giftsFeature.packWholeOut(GIFT_WRAPPED, engine);
    assert.ok(stack, 'the box goes down whole');
    assert.equal(engine.inv[GIFT_WRAPPED], 1);
    assert.deepEqual(giftsFeature.giftBoxList(engine).map((b) => b.id), ['w2'], 'the box on the ground is no longer in the slice');
    // On the ground (the save's droppedItems) through a save and a load.
    const ground = createDroppedItemState();
    const placed = placeWholeStack(ground, 'LIF101', stack, { x: 100, y: -20 }, { now: 1 });
    assert.equal(placed.ok, true);
    const loaded = parseDroppedItemState(serializeDroppedItemState(ground));
    const row = loaded.streets.LIF101[0];
    assert.deepEqual(row.tags, stack.tags, 'the box keeps its giver and id on the ground');
    assert.equal(row.contents.length, 3);
    // The tick (the session runs: a page is here) leaves the pack's box and the one on the ground alone.
    giftsFeature.onTick(16, 0, engine);
    assert.ok(globalThis.groddleGifts, 'the gifts session runs');
    assert.deepEqual(giftsFeature.giftBoxList(engine).map((b) => b.id), ['w2']);
    const record = takeDroppedRecord(loaded, 'LIF101', row.id);
    assert.deepEqual(giftsFeature.packWholeIn(record, engine), { ok: true });
    assert.equal(engine.inv[GIFT_WRAPPED], 2);
    const back = giftsFeature.giftBoxList(engine).find((b) => b.id === BOX.id);
    assert.deepEqual(back, { id: BOX.id, items: BOX.items, from: ADA });
  });

  it('answers nothing for other classes, in solo, or without a box', () => {
    const engine = mpEngine([BOX]);
    assert.equal(giftsFeature.packWholeOut(GIFT_BOX, engine), null);
    assert.equal(giftsFeature.packKeepsWhole(GIFT_WRAPPED, engine), true);
    assert.equal(giftsFeature.packKeepsWhole('apple', engine), null);
    assert.equal(giftsFeature.packWholeIn({ classTsid: 'apple', count: 1 }, engine), null);
    const solo = { mode: 'solo', inv: { [GIFT_WRAPPED]: 1 }, query: () => null };
    giftsFeature.init(solo);
    giftsFeature.restore(null, solo);
    assert.equal(giftsFeature.packWholeOut(GIFT_WRAPPED, solo), null);
    assert.equal(giftsFeature.packKeepsWhole(GIFT_WRAPPED, solo), null);
  });

  it('a stack with no box (one that lost it before) comes back as just the wrapped item, making no box', () => {
    const engine = mpEngine([], 1);
    const stack = giftsFeature.packWholeOut(GIFT_WRAPPED, engine);
    assert.deepEqual(stack, { classTsid: GIFT_WRAPPED, count: 1 });
    assert.equal(engine.inv[GIFT_WRAPPED], 0);
    assert.deepEqual(giftsFeature.packWholeIn(stack, engine), { ok: true });
    assert.equal(engine.inv[GIFT_WRAPPED], 1);
    assert.deepEqual(giftsFeature.giftBoxList(engine), []);
  });

  it('game.js sends every pack drop and the pick up of a wrapped box through the feature', () => {
    const game = read('public/game.js');
    const drop = game.slice(game.indexOf('function dropPackItem('), game.indexOf('function dropPackBag('));
    assert.match(drop, /dropWholeStack\(/);
    // Austin 2026-12-25: a street is asked first (whoever finds a present has it, tests/street-presents.test.js); any other drop of one is whole.
    const whole = drop.indexOf('const whole = dropWholeStack(');
    assert.ok(drop.indexOf("features.query('packKeepsWhole', classTsid, engine)") < whole);
    assert.ok(whole < drop.indexOf("features.query('sharedDrop', { classTsid, count, x, y, copy: dropCopy"), 'never as a plain stack');
    const at = game.slice(game.indexOf('dropPackStackAt(classTsid, count'), game.indexOf('takeDroppedStack(id) {'));
    assert.match(at, /dropWholeStack\(/);
    const pick = game.slice(game.indexOf('function pickupDroppedWorldItem('), game.indexOf('function quoinFrames('));
    assert.ok(pick.indexOf('pickupWholeStack(') > 0 && pick.indexOf('pickupWholeStack(') < pick.indexOf('pickupDroppedBag(target)'));
  });

  it('a display box does not take it (a bag, Glitch); a cabinet does, by its id (#1094, tests/gift-box-sdb-1094.test.js)', () => {
    assert.deepEqual(displayRefusal({ classTsid: 'bag_furniture_sdb' }, GIFT_WRAPPED, {}), { reason: 'bad_item', msg: DISPLAY_TEXT.badItem });
    const src = read('public/js/features/home-storage-feature.js');
    assert.doesNotMatch(src.slice(src.indexOf('function metaOf'), src.indexOf('const isTool')), /GIFT_WRAPPED/);
  });
});

describe('#1412: dropped wrapped Gift Box pickup room and subtitle', () => {
  const stack = boxStack(BOX);
  const droppedTarget = {
    classId: 'dropped_item',
    worldItemId: 'world-item-gift-1412',
    state: {
      id: 'world-item-gift-1412',
      classTsid: GIFT_WRAPPED,
      count: 1,
      contents: stack.contents,
      tags: stack.tags,
    },
  };
  const baseVerbs = [{ id: 'pickup', label: 'pick up', enabled: true, reason: '' }];

  function bagsEngine(inv) {
    bagsFeature.restore(null);
    const engine = {
      inv,
      query(name, ...args) {
        if (typeof bagsFeature[name] === 'function') return bagsFeature[name](...args);
        return null;
      },
    };
    return engine;
  }

  it('bagsFeature.decorateVerbs keeps Pick up enabled with 14 bags + 2 free main-pack slots', () => {
    const engine = bagsEngine({ bag_generic_gray: 14 });
    const decorated = bagsFeature.decorateVerbs(droppedTarget, baseVerbs, engine);
    const pickup = (decorated || baseVerbs).find((v) => v.id === 'pickup');
    assert.equal(pickup.enabled, true);
  });

  it('bagsFeature.decorateVerbs disables Pick up with Gift Box main-pack message when 16 bags fill the bar', () => {
    const engine = bagsEngine({ bag_generic_gray: 16 });
    const decorated = bagsFeature.decorateVerbs(droppedTarget, baseVerbs, engine);
    assert.ok(decorated, 'expected verbs to be decorated when main pack is full');
    const pickup = decorated.find((v) => v.id === 'pickup');
    assert.equal(pickup.enabled, false);
    assert.equal(pickup.reason, "Gift Boxes can't go inside bags. Free a slot in your main pack bar.");
  });

  it('packPickupRoom / packPickupFull allow wrapped Gift Box with contents when a main-pack slot is free and refuse when full', () => {
    const take = { cls: GIFT_WRAPPED, count: 1, contents: stack.contents };
    const freeEngine = bagsEngine({ bag_generic_gray: 14 });
    assert.equal(packPickupRoom(freeEngine, take), 1);
    assert.equal(packPickupFull(freeEngine, take), '');

    const fullEngine = bagsEngine({ bag_generic_gray: 16 });
    assert.equal(packPickupRoom(fullEngine, take), 0);
    assert.equal(packPickupFull(fullEngine, take), "Gift Boxes can't go inside bags. Free a slot in your main pack bar.");
  });

  it('game.js gates dropped-bag subtitle and pickupDroppedBag on isBagClass', () => {
    const game = read('public/game.js');
    const spawn = game.slice(game.indexOf('function spawnDroppedItemStack('), game.indexOf('function spawnDroppedItemStack(') + 3200);
    assert.match(spawn, /isBagClass\(stack\.classTsid\)\s*&&\s*stack\.contents\?\.length/);
    const pick = game.slice(game.indexOf('function pickupDroppedWorldItem('), game.indexOf('function quoinFrames('));
    assert.match(pick, /if \(isBagClass\(target\?\.state\?\.classTsid\)\)/);
  });
});

describe('#1073: the site counts a wrapped box on the ground as the box and what is in it', { skip: skipSite }, () => {
  it('drop, pick up and a Moving Box are moves (LedgerMath::holdings)', () => {
    const stack = boxStack(BOX);
    const state = (boxes) => JSON.stringify({ inventory: { [GIFT_WRAPPED]: boxes.length }, systems: { features: { gifts: { boxes } } } });
    const inPack = { playerState: state([BOX]) };
    const onGround = { playerState: state([]), droppedItems: JSON.stringify({ streets: { LIF101: [{ id: 'world-item-1', ...stack, x: 1, y: 2 }] } }) };
    const inMovingBox = { playerState: JSON.stringify({ inventory: {}, systems: { features: { gifts: { boxes: [] }, 'moving-box': { boxes: [{ items: [stack] }] } } } }) };
    const code = `foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\{Economy, LedgerMath};
      $e = Economy::shared();
      echo json_encode(array_map(fn ($x) => LedgerMath::holdings($x, $e)['items'], json_decode($argv[1], true)));`;
    // #1094: packed or set down by its id only (out of a cabinet), the box stays in the slice and counts once.
    const idOnly = { classTsid: GIFT_WRAPPED, count: 1, tags: [giftTag(BOX)] };
    const idInMovingBox = { playerState: JSON.stringify({ inventory: {}, systems: { features: { gifts: { boxes: [BOX] }, 'moving-box': { boxes: [{ items: [idOnly] }] } } } }) };
    const idOnGround = { playerState: state([BOX]), droppedItems: JSON.stringify({ streets: { LIF101: [{ id: 'world-item-2', ...idOnly, x: 1, y: 2 }] } }) };
    const out = JSON.parse(execFileSync(PHP, ['-r', code, JSON.stringify([inPack, onGround, inMovingBox, idInMovingBox, idOnGround])]).toString());
    assert.ok(out[0].bag_gift_box === 1 && out[0].cherry === 3, JSON.stringify(out[0]));
    assert.deepEqual(out[1], out[0], 'on the ground');
    assert.deepEqual(out[2], out[0], 'in a Moving Box');
    assert.deepEqual(out[3], out[0], 'in a Moving Box by its id only');
    assert.deepEqual(out[4], out[0], 'on the ground by its id only');
  });
});
