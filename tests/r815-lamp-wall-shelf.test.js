/**
 * #815: a Table Lamp or Tabletop Decoration may sit on a wall shelf, as in Glitch (Austin 2026-11-29,
 * calls: "yes"). items/furniture_shelf.js 387 gives a wall Shelf an item plat (platform_item_perm -1)
 * and HandOfDecorator.as 962-965 set the furniture_placed_normally pieces (catalog_tags.js 1372-1375)
 * down on the surface under the pointer, wall shelves included.
 * Remake: home-decor.js PLACED_NORMALLY_ON_WALL_SHELVES (true), snapPlacement.
 * Run: node --test tests/r815-lamp-wall-shelf.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { INTERIOR, PLACED_NORMALLY_ON_WALL_SHELVES, createHomeDecorState, placeFurniture, restLines, snapPlacement } from '../public/js/home-decor.js?v=4a6a1c3a';

const FLOOR = INTERIOR.floorY;

describe('#815 wall shelves take tabletop decorations and lamps', () => {
  it('the switch is on', () => {
    assert.equal(PLACED_NORMALLY_ON_WALL_SHELVES, true);
  });

  for (const cls of ['furniture_tablelamp', 'furniture_tabledeco']) {
    it(`a ${cls} over a wall Shelf lands on the shelf`, () => {
      const st = createHomeDecorState({ storage: { furniture_shelf: 1 } });
      const sh = placeFurniture(st, {}, 'furniture_shelf', { x: 600, y: FLOOR - 150 }).item;
      const [line] = restLines(sh);
      assert.ok(line, 'the shelf has a line to stand on');
      const snap = snapPlacement(st, cls, { x: 600, y: line.top - 5 });
      assert.equal(snap.y, line.top, `on the wall shelf (got ${snap.y}, shelf ${line.top}, floor ${FLOOR})`);
      assert.equal(snap.on, sh.id);
    });
  }
});
