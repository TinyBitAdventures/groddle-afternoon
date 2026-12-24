/**
 * #1362 (R74): Tabletop Blocks (TEST Blocko) hide avatar's feet on front depth + allow stacking.
 *
 * - PLACED_NORMALLY (furniture_tabledeco, furniture_tablelamp — Glitch's !is_special_furniture)
 *   never draws in home-furniture-front over the avatar, even when placed on the front plat.
 * - Dynamic depth generalizes to standable front-plat furniture so standing on or jumping over
 *   a front-plat table/chair/bed draws the piece behind the avatar's feet.
 * - TEST Blocko styles (furniture_tabledeco:373-378) are removed from STYLE_SURFACE_EXCEPTIONS
 *   so they stack cleanly via their platform_item_perm: -1 surfaces, riders inherit proper depth
 *   and move/pick up cleanly, and tall stacks survive normalizeHomeDecorState.
 * Run: node --test tests/blocko-depth-stack-1362.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  INTERIOR,
  PLACED_NORMALLY,
  STYLE_SURFACE_EXCEPTIONS,
  createHomeDecorState,
  furnitureDepthFront,
  furnitureDrawsInFront,
  furniturePlatforms,
  hasDynamicFurnitureDepth,
  moveFurniture,
  normalizeHomeDecorState,
  pickUpFurniture,
  placeFurniture,
  platLineY,
  renderOrder,
  restLines,
  styleHoldsItems,
  surfaceHeight,
} from '../public/js/home-decor.js?v=61fa3d1f';
import { applyUpgrade } from '../public/js/furniture-upgrades.js?v=1deb2b4f';

const FLOOR = INTERIOR.floorY;
const BLOCKO_IDS = ['373', '374', '375', '376', '377', '378'];

function makeBlocko(state, upgradeId, at) {
  state.storage.furniture_tabledeco = (state.storage.furniture_tabledeco || 0) + 1;
  const res = placeFurniture(state, {}, 'furniture_tabledeco', at);
  assert.equal(res.ok, true);
  assert.equal(applyUpgrade(res.item, upgradeId, { labTier: 1 }).ok, true);
  // Re-snap in the upgraded style so stacking / plat alignment reflects the Blocko dimensions.
  const moved = moveFurniture(state, res.item.id, at);
  assert.equal(moved.ok, true);
  return moved.item;
}

describe('#1362: front-depth visibility for PLACED_NORMALLY and standable front pieces', () => {
  it('PLACED_NORMALLY (furniture_tabledeco including Blocko, furniture_tablelamp) never draws in front over the avatar', () => {
    const st = createHomeDecorState({
      storage: { furniture_tabledeco: 2, furniture_tablelamp: 1 },
    });
    const deco = placeFurniture(st, {}, 'furniture_tabledeco', { x: 400, y: platLineY('front') }).item;
    assert.equal(deco.plat, 'front');
    assert.equal(furnitureDrawsInFront(deco), false, 'plain tabledeco on front plat stays behind avatar');

    const blocko = makeBlocko(st, '373', { x: 520, y: platLineY('front') });
    assert.equal(blocko.plat, 'front');
    assert.equal(furnitureDrawsInFront(blocko), false, 'Blocko on front plat stays behind avatar');
    assert.equal(hasDynamicFurnitureDepth(blocko), false);

    const lamp = placeFurniture(st, {}, 'furniture_tablelamp', { x: 640, y: platLineY('front') }).item;
    assert.equal(lamp.plat, 'front');
    assert.equal(furnitureDrawsInFront(lamp), false, 'tablelamp on front plat stays behind avatar');
    assert.deepEqual([...PLACED_NORMALLY], ['furniture_tabledeco', 'furniture_tablelamp', 'library_furniture_lamp']);
  });

  it('standable special furniture on the front plat (e.g. Fish Tank) dynamically switches behind the avatar when standing on its top plat', () => {
    const st = createHomeDecorState({ storage: { furniture_roomdeco: 1, furniture_chair: 1 } });
    const tank = placeFurniture(st, {}, 'furniture_roomdeco', { x: 500, plat: 'front' }).item;
    assert.equal(applyUpgrade(tank, '193', { currants: 100000 }).ok, true);
    moveFurniture(st, tank.id, { x: 500, plat: 'front' });
    assert.equal(tank.plat, 'front');
    assert.equal(furnitureDrawsInFront(tank), true, 'front Fish Tank normally draws in front of floor-level avatar');
    assert.equal(hasDynamicFurnitureDepth(tank), true, 'standable front Fish Tank has dynamic depth');

    const [plat] = furniturePlatforms(st, 0);
    assert.ok(plat, 'Fish Tank emits a standable top plat');
    const midX = Math.round((plat.x1 + plat.x2) / 2);

    // Walking on the floor behind the front Fish Tank -> draws in front of avatar.
    assert.equal(furnitureDepthFront(tank, midX, FLOOR, 0), true);
    // Standing on top of the front Fish Tank -> draws behind avatar so feet stay visible.
    assert.equal(furnitureDepthFront(tank, midX, plat.y1, 0), false);
    // Jumping over the front Fish Tank -> draws behind avatar.
    assert.equal(furnitureDepthFront(tank, midX, plat.y1 - 30, 0), false);
    // Far across the room horizontally (even at high y) -> stays in front.
    assert.equal(furnitureDepthFront(tank, midX + 300, plat.y1 - 20, 0), true);

    // Same piece on chair/bookshelf plat does NOT draw in front and needs no dynamic flip.
    const chair = placeFurniture(st, {}, 'furniture_chair', { x: 300, plat: 'chair' }).item;
    assert.equal(furnitureDrawsInFront(chair), false);
    assert.equal(hasDynamicFurnitureDepth(chair), false);
    assert.equal(furnitureDepthFront(chair, 300, FLOOR, 0), null);
  });
});

describe('#1362: TEST Blocko styles (373-378) stack cleanly with proper depth and movement', () => {
  it('removes 373-378 from STYLE_SURFACE_EXCEPTIONS so all 6 Blocko styles expose item surfaces', () => {
    for (const id of BLOCKO_IDS) {
      assert.equal(Object.prototype.hasOwnProperty.call(STYLE_SURFACE_EXCEPTIONS, `furniture_tabledeco:${id}`), false);
      assert.equal(styleHoldsItems('furniture_tabledeco', id), true, `tabledeco:${id} holds items`);
      assert.ok(surfaceHeight('furniture_tabledeco', id) > 0, `tabledeco:${id} has positive surfaceHeight`);
    }
  });

  it('stacks 5 Blocko blocks vertically, preserves bottom-to-top renderOrder & back depth, moves & picks up cleanly', () => {
    const st = createHomeDecorState({});
    const b1 = makeBlocko(st, '373', { x: 500, y: platLineY('front') });
    assert.equal(b1.on, null);
    assert.equal(b1.plat, 'front');
    const [top1] = restLines(b1);
    assert.ok(top1, 'b1 has a restLine');

    const b2 = makeBlocko(st, '374', { x: 500, y: top1.top - 5 });
    assert.equal(b2.on, b1.id, 'b2 stacks onto b1');
    assert.equal(b2.y, top1.top);
    const [top2] = restLines(b2);

    const b3 = makeBlocko(st, '375', { x: 500, y: top2.top - 5 });
    assert.equal(b3.on, b2.id, 'b3 stacks onto b2');
    assert.equal(b3.y, top2.top);
    const [top3] = restLines(b3);

    const b4 = makeBlocko(st, '378', { x: 500, y: top3.top - 5 });
    assert.equal(b4.on, b3.id, 'b4 stacks onto b3');
    assert.equal(b4.y, top3.top);
    const [top4] = restLines(b4);

    const b5 = makeBlocko(st, '376', { x: 500, y: top4.top - 5 });
    assert.equal(b5.on, b4.id, 'b5 stacks onto b4');
    assert.equal(b5.y, top4.top);

    const stack = [b1, b2, b3, b4, b5];
    // Render order is strictly bottom-to-top and every block stays behind the avatar.
    assert.deepEqual(renderOrder(st).map((r) => r.id), stack.map((r) => r.id));
    for (const b of stack) assert.equal(furnitureDrawsInFront(b), false);

    // Every block in the stack emits a standable platform at ascending heights.
    const plats = furniturePlatforms(st, 0);
    assert.equal(plats.length, 5);
    for (let i = 1; i < plats.length; i += 1) {
      assert.ok(plats[i].y1 < plats[i - 1].y1, `plat ${i} higher than plat ${i - 1}`);
    }

    // Moving the base block (both with x+y and x-only) moves all 4 stacked riders cleanly with zero cycle!
    const yBefore = stack.map((b) => b.y);
    assert.equal(moveFurniture(st, b1.id, { x: 640 }).ok, true, 'x-only move on base block');
    for (let i = 0; i < stack.length; i += 1) {
      assert.equal(stack[i].x, 640, `block ${i + 1} moved to x=640`);
      assert.equal(stack[i].y, yBefore[i], `block ${i + 1} kept height`);
    }
    assert.equal(b1.on, null, 'base block did not stack onto its own rider');

    // Moving the base block to a different plat (chair) shifts all 4 riders by exact dy.
    const chairY = platLineY('chair');
    const dyExpected = chairY - b1.y;
    assert.equal(moveFurniture(st, b1.id, { x: 640, y: chairY }).ok, true);
    for (let i = 0; i < stack.length; i += 1) {
      assert.equal(stack[i].y, yBefore[i] + dyExpected, `block ${i + 1} shifted vertically with base`);
    }

    // Round-trip through normalizeHomeDecorState preserves the full 5-block stack.
    const reloaded = normalizeHomeDecorState(st);
    assert.equal(reloaded.placed.length, 5);
    assert.deepEqual(reloaded.placed.map((r) => r.on), [null, b1.id, b2.id, b3.id, b4.id]);

    // Picking up the base block lifts the entire stack cleanly back into storage with styles preserved.
    const picked = pickUpFurniture(st, b1.id);
    assert.equal(picked.ok, true);
    assert.equal(picked.lifted.length, 5);
    assert.equal(st.placed.length, 0);
    assert.equal(st.storage.furniture_tabledeco, 5);
  });
});
