// #815: a Tabletop Decoration (the Fire style, 708) set down in a Fireplace's firebox went on the mantel, never
// the hearth. Glitch placed the pieces tagged furniture_placed_normally (catalog_tags.js 1372-1375: Tabletop
// Decoration, Table Lamp) like an ordinary item (HandOfDecorator.as 962-965 +
// calculateTargetPlatformLineForRegStackFromPt): the surface under the pointer, so the hearth held it, as it
// holds trophies (#203, #792). Wall shelves stay off for them behind PLACED_NORMALLY_ON_WALL_SHELVES (Austin's call).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  INTERIOR, PLACED_NORMALLY, PLACED_NORMALLY_ON_WALL_SHELVES, createHomeDecorState, placeFurniture, restLines, snapPlacement,
} from '../public/js/home-decor.js?v=23d946c5';

const FLOOR = INTERIOR.floorY;

function fireplace(style) {
  const st = createHomeDecorState({ storage: { furniture_fireplace: 1 } });
  const fp = placeFurniture(st, {}, 'furniture_fireplace', { x: 600 }).item;
  if (style) fp.upgradeId = style;
  const [mantel, hearth] = restLines(fp);
  return { st, fp, mantel, hearth, x: Math.round((hearth.left + hearth.right) / 2) };
}

describe('#815 a Tabletop Decoration or Table Lamp goes where the pointer is', () => {
  it('the tag list is GSJS furniture_placed_normally plus Library Reading Lamp', () => {
    assert.deepEqual([...PLACED_NORMALLY], ['furniture_tabledeco', 'furniture_tablelamp', 'library_furniture_lamp']);
  });

  for (const style of ['', '413']) {
    it(`Fire tabletop deco in the firebox rests on the hearth (fireplace ${style || 'plain'})`, () => {
      const { st, fp, mantel, hearth, x } = fireplace(style);
      const snap = snapPlacement(st, 'furniture_tabledeco', { x, y: hearth.top - 20 }, null, '708');
      assert.equal(snap.y, hearth.top, `on the hearth (got ${snap.y}, mantel ${mantel.top}, hearth ${hearth.top})`);
      assert.equal(snap.on, fp.id);
      const lamp = snapPlacement(st, 'furniture_tablelamp', { x, y: hearth.top - 20 });
      assert.equal(lamp.y, hearth.top, 'a Table Lamp too');
    });
  }

  it('over the mantel it still goes on the mantel; a Small Tabletop Decoration keeps the top surface', () => {
    const { st, fp, mantel, hearth, x } = fireplace('');
    assert.equal(snapPlacement(st, 'furniture_tabledeco', { x, y: mantel.top - 10 }, null, '708').y, mantel.top);
    const small = snapPlacement(st, 'furniture_smalltabledeco', { x, y: hearth.top - 20 });
    assert.equal(small.y, mantel.top, 'not tagged furniture_placed_normally in GSJS');
    assert.equal(small.on, fp.id);
  });

  it('with nothing under the pointer it stands on the floor as before', () => {
    const st = createHomeDecorState({});
    const snap = snapPlacement(st, 'furniture_tablelamp', { x: 600, y: FLOOR - 5 });
    assert.equal(snap.on, null);
    assert.ok(snap.y >= FLOOR - 60, `on the floor's lines (got ${snap.y})`);
  });

  it('a wall Shelf does not take a Table Lamp while PLACED_NORMALLY_ON_WALL_SHELVES is off', () => {
    const st = createHomeDecorState({ storage: { furniture_shelf: 1 } });
    const sh = placeFurniture(st, {}, 'furniture_shelf', { x: 600, y: FLOOR - 150 }).item;
    const [line] = restLines(sh);
    const snap = snapPlacement(st, 'furniture_tablelamp', { x: 600, y: line.top - 5 });
    if (PLACED_NORMALLY_ON_WALL_SHELVES) assert.equal(snap.y, line.top, 'on the wall shelf');
    else assert.notEqual(snap.on, sh.id, 'kept off the wall shelf (Austin\'s call)');
  });
});
