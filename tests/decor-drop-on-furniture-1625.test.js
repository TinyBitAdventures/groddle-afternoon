/**
 * #1625 (a player on an Android phone, 411x810, in their own house online): "In decorating mode, I tried
 * to place my newly complete wooden apple on top of the fridge, and now it seems to have disappeared. It
 * said I dropped it in my house. Can an object fall behind furniture?"
 *
 * Yes. A stack let go in the room rests on the nearest line under the point (home-decor.js stackSurfaceAt,
 * as HandOfDecorator.as calculateTargetPlatformLineForRegStackFromPt 972-1004 chose the closest item plat
 * under it). A wall Shelf hung behind a Refrigerator, lower than the fridge's top, still offered its plank:
 * let go a little under the fridge's top (over its upper door) and the stack went onto the Shelf, drawn
 * with the Shelf behind the fridge. Nothing showed it and nothing could reach it (a tap hits the fridge).
 * Glitch picked plats the same way; ours (inventions hidden-rest-lines): a line a piece drawn in front
 * covers is never a resting place, and a saved stack already lost there comes out onto the top of the
 * piece that hid it when the room loads (settleStacks).
 *
 * Run: node --test tests/decor-drop-on-furniture-1625.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  INTERIOR,
  STACK_PEEK,
  createHomeDecorState,
  dropSurfaceAt,
  furnitureSize,
  placeFurniture,
  settleStacks,
  stackHiddenBy,
  stackSurfaceAt,
  surfaceHeight,
} from '../public/js/home-decor.js?v=e68154aa';

const FRIDGE = 'bag_furniture_refrigerator';
const SHELF = 'furniture_shelf';

/** A house room with a wall Shelf hung at (shelfX, shelfY) and a Refrigerator standing at fridgeX. */
function room({ shelfX = 600, shelfY = 470, fridgeX = 600 } = {}) {
  const st = createHomeDecorState({});
  st.layout = 'house';
  st.storage = { [FRIDGE]: 1, [SHELF]: 1 };
  const shelf = placeFurniture(st, {}, SHELF, { x: shelfX, y: shelfY });
  assert.equal(shelf.ok, true, `the Shelf hangs: ${shelf.msg || ''}`);
  const fridge = placeFurniture(st, {}, FRIDGE, { x: fridgeX });
  assert.equal(fridge.ok, true, `the Refrigerator stands: ${fridge.msg || ''}`);
  return { st, shelf: shelf.item, fridge: fridge.item };
}

/** Whether a stack resting on world y `y` at room x `x` is inside the fridge's picture (hidden by it), told by its art box alone. */
function insideFridge(fridge, x, y) {
  const { w, h } = furnitureSize(fridge.classTsid, fridge.upgradeId || '');
  const artTop = fridge.y - h;
  return Math.abs(x - fridge.x) < w / 2 - 6 && y >= artTop + STACK_PEEK && y < fridge.y - 2;
}

describe('#1625 a stack let go over a fridge never rests behind it', () => {
  it('the room as the player had it: the Shelf behind the fridge, lower than its top', () => {
    const { shelf, fridge } = room();
    const shelfLine = shelf.y - surfaceHeight(SHELF);
    const top = fridge.y - surfaceHeight(FRIDGE);
    assert.ok(shelfLine > top + STACK_PEEK && shelfLine < fridge.y, `the Shelf's plank (${shelfLine}) is behind the fridge's door (top ${top}, foot ${fridge.y})`);
  });

  it('let go anywhere over the fridge, the stack lands somewhere it shows (its top or the floor), never on the Shelf behind it', () => {
    const { st, shelf, fridge } = room();
    const top = fridge.y - surfaceHeight(FRIDGE);
    for (let y = top - 60; y <= fridge.y + 30; y += 2) {
      for (const dx of [-40, 0, 40]) {
        const at = stackSurfaceAt(st, fridge.x + dx, y);
        assert.notEqual(at.on, shelf.id, `let go at (${fridge.x + dx}, ${y}): not onto the Shelf behind the fridge`);
        assert.equal(insideFridge(fridge, at.x, at.y), false, `let go at (${fridge.x + dx}, ${y}): rests at ${at.y}, not inside the fridge`);
        assert.equal(stackHiddenBy(st, at.on, at.y, at.x), null, `let go at (${fridge.x + dx}, ${y}): nothing hides it`);
      }
    }
  });

  it('the player\'s way: a little under the fridge\'s top (over its upper door) it still lands somewhere it shows', () => {
    const { st, fridge } = room();
    const top = fridge.y - surfaceHeight(FRIDGE);
    const at = stackSurfaceAt(st, fridge.x, top + 40);
    assert.equal(insideFridge(fridge, at.x, at.y), false, `rests at ${at.y} (on ${at.on}), not inside the fridge`);
    // Over its top, on its top, as before.
    assert.deepEqual(stackSurfaceAt(st, fridge.x, top - 20), { x: fridge.x, y: top, on: fridge.id });
    // The Drop key over it the same way (game.js packDropPoint, dropSurfaceAt).
    const drop = dropSurfaceAt(st, fridge.x, top + 40, INTERIOR.floorY);
    assert.ok(drop == null || !insideFridge(fridge, fridge.x, drop.y), 'the Drop key never lands it behind the fridge');
  });

  it('a Shelf beside the fridge, or over it, still holds things', () => {
    const beside = room({ shelfX: 300, shelfY: 470, fridgeX: 600 });
    const line = beside.shelf.y - surfaceHeight(SHELF);
    assert.deepEqual(stackSurfaceAt(beside.st, beside.shelf.x, line - 10), { x: beside.shelf.x, y: line, on: beside.shelf.id });
    const over = room({ shelfX: 600, shelfY: 330, fridgeX: 600 });
    const overLine = over.shelf.y - surfaceHeight(SHELF);
    assert.deepEqual(stackSurfaceAt(over.st, over.shelf.x, overLine - 10), { x: over.shelf.x, y: overLine, on: over.shelf.id });
  });

  it('a stack saved on the Shelf behind the fridge comes out onto the fridge\'s top when the room loads', () => {
    const { st, shelf, fridge } = room();
    const x0 = 750;
    const line = shelf.y - surfaceHeight(SHELF);
    const top = fridge.y - surfaceHeight(FRIDGE);
    const rows = [
      { id: 'lost', classTsid: 'artifact_wooden_apple', count: 1, x: x0 + fridge.x + 10, y: line, on: shelf.id, decor: true },
      // Out from behind the fridge on the same Shelf: it stays put.
      { id: 'seen', classTsid: 'apple', count: 1, x: x0 + shelf.x + 90, y: line, on: shelf.id, decor: true },
    ];
    const moved = settleStacks(st, rows, x0);
    assert.equal(moved, 1, 'only the hidden one moved');
    assert.deepEqual({ x: rows[0].x, y: rows[0].y, on: rows[0].on }, { x: x0 + fridge.x + 10, y: top, on: fridge.id }, 'the apple sits on the fridge, where it was meant to go');
    assert.equal(rows[0].decor, true, 'still the owner\'s own');
    assert.deepEqual({ x: rows[1].x, y: rows[1].y, on: rows[1].on }, { x: x0 + shelf.x + 90, y: line, on: shelf.id });
    assert.equal(settleStacks(st, rows, x0), 0, 'settled once, it stays');
  });
});
