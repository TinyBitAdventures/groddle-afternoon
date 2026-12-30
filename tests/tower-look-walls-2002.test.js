/**
 * #2002, #2003, #2005 (flask): Hall Plaster, Library Shelves and Apartment Plaster on a Tower floor. The right wall brought
 * the picture's own floor and ceiling with it, a bookcase was cut in half beside it, and the apartment's corners stood 7 px
 * off the back wall's.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { lookCut, roomPieces } from '../public/js/home-wallpaper.js?v=91b61c3d';

const HALL = { prefix: 'hall_room', apt: false };
const LIBRARY = { prefix: 'library_room', apt: false };
const APT = { prefix: 'apt_suite', apt: true };
const row = (look, kind, n, opts) => [...Array(n).keys()].map((i) => lookCut(look, kind, i, n, opts));
const tower = (wall, floor = 'bacon_floor') => roomPieces({ layout: 'tower', wall, walls: Array(7).fill(wall), floor, ceiling: 'whitewood_ceiling' }, { floorY: 620 });
const house = (wall, floor = 'bacon_floor') => roomPieces({ layout: 'house', wall, walls: Array(7).fill(wall), floor, ceiling: 'whitewood_ceiling' }, { floorY: 620 });

describe('a hall look on a Tower floor', () => {
  it('ends on the picture\'s last two cuts, joined where it matches itself: no half bookcase', () => {
    const t = { tower: true };
    assert.deepEqual(row(HALL, 'wall', 8, t), [0, 1, 2, 3, 4, 5, 8, 9]);
    assert.deepEqual(row(LIBRARY, 'wall', 8, t), [0, 1, 2, 3, 4, 7, 8, 9], 'the second bookcase is whole, a little wider');
    assert.deepEqual(row(APT, 'wall', 8, t), [0, 1, 2, 2, 3, 4, 5, 6]);
    for (const look of [HALL, LIBRARY, APT]) for (const kind of ['wall', 'floor', 'ceiling']) {
      const cuts = row(look, kind, 8, t);
      assert.equal(cuts.at(-1) - cuts.at(-2), 1, `${look.prefix} ${kind}: the last wall stands beside its own neighbour`);
    }
  });

  it('a house keeps its order, so nothing hung on its walls has moved', () => {
    assert.deepEqual(row(LIBRARY, 'wall', 7), [0, 1, 2, 3, 4, 5, 9]);
    assert.deepEqual(row(HALL, 'floor', 10), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('the hall\'s boards line up with its walls, which start 145 px in', () => {
    const r = tower('hall_room', 'hall_room_floor');
    const wall = r.pieces.find((p) => p.piece === 'hall_room_wall_3' && !p.above);
    assert.equal(r.pieces.find((p) => p.piece === 'hall_room_floor_3').x, wall.x);
  });
});

describe('the end walls', () => {
  it('Apartment Plaster\'s meet the back wall\'s corners and reach under it', () => {
    const r = tower('apt_suite');
    const end = r.pieces.find((p) => p.piece === 'apt_suite_wall_6');
    const back = r.pieces.find((p) => p.piece === 'apt_suite_wall_5');
    const at = (artY) => end.y + (artY * end.h) / 576;
    assert.ok(Math.abs(at(71) - back.y) < 1, 'its beam at the back wall\'s top');
    assert.ok(Math.abs(at(431) - (back.y + back.h)) < 1, 'and at its foot');
    assert.ok(end.x < back.x + back.w, 'under the wall beside it');
  });

  it('a hall end lets the room\'s own floor through: the floor goes on under the left one too', () => {
    const own = (r) => r.pieces.filter((p) => p.target === 'floor').map((p) => p.piece);
    assert.doesNotMatch(own(house('hall_room'))[0], /left/, 'no corner cut for a house paper\'s wall');
    assert.match(own(house('hall_room', 'woodpanel_1'))[0], /^(?!.*left).+/);
  });

  it('the pieces are cut to the wall\'s shape (the builders\' records match the files)', () => {
    for (const tool of ['hall-art', 'hall-library-art']) {
      assert.match(readFileSync(new URL(`../tools/${tool}/build.py`, import.meta.url), 'utf8'), /wall = end_shape\(strip\(x0, x1, 205, 663, pw\), i, \(\d+, \d+\)\) if end/);
    }
    assert.match(readFileSync(new URL('../tools/apartment-style/build.mjs', import.meta.url), 'utf8'), /polygon \$\{beams\}/);
  });
});
