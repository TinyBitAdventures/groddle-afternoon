/**
 * I1286 (Austin 2026-12-31): the Group Hall's long table and bench and the Library's reading table have a
 * top to stand on, as a house Table has. A jump gets you up; walking past never does.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HALL_FURNITURE_DECOR, HALL_FURNITURE_PLATS, LIBRARY_FURNITURE_DECOR } from '../public/js/group-hall-furniture.js?v=c772d853';
import { FRONT_STEP_CLEAR, INTERIOR, createHomeDecorState, furniturePlatforms, piecePlatRows, placeFurniture } from '../public/js/home-decor.js?v=4291f3fa';
import { hallRoomDecor } from '../public/js/group-hall-social.js?v=6dc4a4b1';
import { hasSeat, seatVerbs } from '../public/js/sit-lie.js?v=8af034e8';

const DEFS = { ...HALL_FURNITURE_DECOR, ...LIBRARY_FURNITURE_DECOR };
const roomWith = (cls, plat) => {
  const decor = createHomeDecorState(hallRoomDecor({ placed: [], storage: { [cls]: 1 } }));
  const item = placeFurniture(decor, {}, cls, { x: 600, plat }).item;
  return { item, lines: furniturePlatforms(decor, 0) };
};

describe('I1286: stand on the hall tables', () => {
  it('each line lies on the drawn top, inside its ends', () => {
    assert.deepEqual(Object.keys(HALL_FURNITURE_PLATS).sort(), ['hall_furniture_bench', 'hall_furniture_table', 'library_furniture_table']);
    for (const [cls, [[x1, y1, x2, y2]]] of Object.entries(HALL_FURNITURE_PLATS)) {
      const { w, h } = DEFS[cls].art;
      assert.equal(y1, y2, cls);
      assert.ok(-x1 < w / 2 && x2 < w / 2 && x2 > w / 2 - 14, `${cls}: ${x1} to ${x2} of ${w}`);
      assert.ok(-y1 < h && -y1 > h - 25, `${cls}: ${y1} on a board that starts at ${-h}`);
      assert.deepEqual(piecePlatRows(cls), HALL_FURNITURE_PLATS[cls]);
    }
  });

  it('every row of the room gives one line, too high for a step and low enough for a jump', () => {
    for (const cls of Object.keys(HALL_FURNITURE_PLATS)) {
      for (const plat of ['bookshelf', 'chair', 'front']) {
        const { item, lines } = roomWith(cls, plat);
        assert.equal(lines.length, 1, `${cls} on ${plat}`);
        const up = INTERIOR.floorY - lines[0].y1;
        assert.ok(up >= FRONT_STEP_CLEAR && up < 160, `${cls} on ${plat}: ${up} over the floor`);
        assert.equal(lines[0].furnitureId, item.id);
        assert.equal(lines[0].pc_perm, -1);
      }
    }
  });

  it('the bench is still sat on, and the other hall pieces hold nobody', () => {
    assert.ok(hasSeat({ classTsid: 'hall_furniture_bench' }));
    assert.ok(seatVerbs('hall_furniture_bench').length > 0);
    assert.equal(hasSeat({ classTsid: 'hall_furniture_table' }), false);
    for (const cls of Object.keys(DEFS)) if (!HALL_FURNITURE_PLATS[cls]) assert.deepEqual(piecePlatRows(cls), [], cls);
  });
});
