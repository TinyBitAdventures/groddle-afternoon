/**
 * #1185 (also #1155, idea I348): "I can put things on my bookshelf, but not in it. is that fixable?"
 * A book let go in front of a Bookcase's middle shelf landed on the chair standing before it or on the
 * floor: only the top held things (js/home-decor.js surfaceHeight), and Glitch gave the Bookcase no
 * plats at all (items/furniture_bookcase.js; HandOfDecorator.as 956-967, 1003). Austin 2026-12-11: the
 * shelves the art draws hold things on all the pieces that draw them, measured from the art
 * (tools/shelf-lines/build.mjs -> public/js/shelf-lines-data.js), read by the one placement rule
 * (restLines / stackSurfaceAt); a thing on an inner shelf is drawn inside the opening (shelfClipAt);
 * saved houses move nothing on load. Ours: inventions shelf-lines.
 * Run: node --test tests/shelf-lines-1185.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { SHELF_LINES } from '../public/js/shelf-lines-data.js?v=2300f440';
import {
  INTERIOR, SHELF_INSET, createHomeDecorState, furnitureSize, pieceScale, placeFurniture, restLines, scaleShelfRows,
  settleStacks, shelfClipAt, shelfLines, snapPlacement, stackSurfaceAt, surfaceHeight,
} from '../public/js/home-decor.js?v=3d770027';
import { SHELF_PIECES } from '../tools/shelf-lines/build.mjs';
import { hasMagick } from '../tools/furniture-upgrades/tops.mjs';

const FLOOR = INTERIOR.floorY;
const BOOKCASES = ['', '32', '9101', '9102', '9103', '9104', '9105'];
/** [class, style, shelves]: the pieces whose art draws shelves (Austin 2026-12-11). */
const PIECES = [
  ...BOOKCASES.map((id) => ['furniture_bookcase', id, 3]),
  ['bag_furniture_cabinet', '305', 1],
  ['furniture_desk', '68', 1],
  ['furniture_sidetable', '242', 1],
];

function room(cls, style = '', { x = 400, facingRight = true } = {}) {
  const st = createHomeDecorState({ storage: { [cls]: 1, furniture_chair: 1 } });
  const piece = placeFurniture(st, {}, cls, { x }).item;
  if (style) piece.upgradeId = style;
  piece.facingRight = facingRight;
  return { st, piece };
}

describe('#1185 the shelves a piece draws hold things', () => {
  it('each of the pieces has its measured lines, and only those', () => {
    assert.deepEqual(SHELF_PIECES.map(([c, i]) => `${c}:${i}`).sort(), PIECES.map(([c, i]) => `${c}:${i}`).sort());
    for (const [cls, id, n] of PIECES) {
      const rows = SHELF_LINES[cls]?.[id];
      assert.equal(rows?.length, n, `${cls} ${id || 'plain'}: ${n} shelves`);
      const { h: H, w: W } = furnitureSize(cls, id);
      const top = surfaceHeight(cls, id);
      for (const [h, x1, x2, ceil] of rows) {
        // The desk's riser stands over its top (the desk top is its source plat); every other shelf is under it.
        if (cls === 'furniture_desk') assert.ok(h > top && h <= H, `the riser ${h} over the desk top ${top}`);
        else assert.ok(h > 0 && h < top, `${cls} ${id || 'plain'}: shelf ${h} under the top ${top}`);
        assert.ok(x1 < 0 && x2 > 0 && x2 - x1 > 2 * SHELF_INSET && x2 - x1 < W, `${cls} ${id || 'plain'}: ends ${x1}..${x2} inside ${W}`);
        if (cls === 'furniture_desk') assert.equal(ceil, 0, 'the desk riser is open above');
        else assert.ok(ceil - h >= 10 && ceil <= H, `${cls} ${id || 'plain'}: opening ${h}..${ceil}`);
      }
      assert.equal(restLines(room(cls, id).piece).filter((l) => l.shelf).length, n);
    }
    // The Wood Side Table's slot over its drawer is too low to hold anything; other pieces have none.
    for (const [cls, id] of [['furniture_sidetable', '67'], ['furniture_sidetable', ''], ['furniture_table', ''], ['bag_furniture_cabinet', '']]) {
      assert.deepEqual(shelfLines(cls, id), [], `${cls} ${id || 'plain'}`);
    }
  });

  it('the report: a book let go at the plain Bookcase\'s middle shelf rests there, not on the chair in front', () => {
    const { st, piece } = room('furniture_bookcase');
    const h = furnitureSize('furniture_bookcase').h;
    // Each shelf, the low one too, and the top as before.
    for (const [sh] of SHELF_LINES.furniture_bookcase['']) {
      assert.equal(stackSurfaceAt(st, 410, piece.y - sh - 12).y, piece.y - sh);
    }
    assert.equal(stackSurfaceAt(st, 400, piece.y - h - 5).y, piece.y - surfaceHeight('furniture_bookcase'));
    // The report's room: a chair before the Bookcase. Its middle shelf takes the book, not the chair.
    const chair = placeFurniture(st, {}, 'furniture_chair', { x: 420 }).item;
    const mid = SHELF_LINES.furniture_bookcase[''][1][0];
    assert.deepEqual(stackSurfaceAt(st, 385, piece.y - Math.round(h * 0.47)), { x: 385, y: piece.y - mid, on: piece.id });
    // Just over the chair's seat (drawn in front of the low shelf) the chair keeps it, as before.
    const seat = chair.y - surfaceHeight('furniture_chair');
    for (const dy of [2, 10, 20]) assert.equal(stackSurfaceAt(st, 410, seat - dy).on, chair.id, `${dy} px over the seat`);
  });

  it('every piece: a thing let go just over each shelf rests on it, either way the piece faces', () => {
    for (const [cls, id] of PIECES) {
      for (const facingRight of [true, false]) {
        const { st, piece } = room(cls, id, { facingRight });
        const dir = facingRight ? 1 : -1;
        for (const [h, x1, x2] of SHELF_LINES[cls][id]) {
          for (const o of [x1 + SHELF_INSET + 1, x2 - SHELF_INSET - 1]) {
            const got = stackSurfaceAt(st, piece.x + dir * o, piece.y - h - 6);
            assert.equal(got.y, piece.y - h, `${cls} ${id || 'plain'} facing ${facingRight ? 'right' : 'left'}: x ${o}`);
            assert.equal(got.on, piece.id);
          }
        }
      }
    }
  });

  it('a flipped piece mirrors its shelves; a scaled piece scales them', () => {
    const right = restLines(room('furniture_bookcase', '9105').piece).filter((l) => l.shelf);
    const left = restLines(room('furniture_bookcase', '9105', { facingRight: false }).piece).filter((l) => l.shelf);
    for (let i = 0; i < right.length; i += 1) {
      assert.equal(left[i].top, right[i].top);
      assert.equal(left[i].left, 800 - right[i].right, '9105\'s opening is off-centre, so the flip shows');
      assert.equal(left[i].clip.left, 800 - right[i].clip.right);
    }
    assert.deepEqual(scaleShelfRows([[70, -40, 39, 106]], 1.5), [{ h: 105, x1: -60, x2: 59, ceil: 159 }]);
    assert.deepEqual(scaleShelfRows([[82, -28, 32, 0]], 0.5), [{ h: 41, x1: -14, x2: 16, ceil: 0 }]);
    for (const [cls, id] of PIECES) assert.deepEqual(shelfLines(cls, id), scaleShelfRows(SHELF_LINES[cls][id], pieceScale(cls, id)));
  });

  it('a thing on an inner shelf is drawn inside the opening; on the top, a hearth or the riser, whole', () => {
    const { st, piece } = room('furniture_bookcase');
    const spot = stackSurfaceAt(st, 380, piece.y - 80);
    const clip = shelfClipAt(piece, spot.x, spot.y);
    const [, x1, x2, ceil] = SHELF_LINES.furniture_bookcase[''][1];
    assert.deepEqual(clip, { left: 400 + x1, right: 400 + x2, top: piece.y - ceil, bottom: spot.y });
    assert.equal(shelfClipAt(piece, 400, piece.y - surfaceHeight('furniture_bookcase')), null, 'the top');
    const desk = room('furniture_desk', '68');
    const riser = stackSurfaceAt(desk.st, 400, desk.piece.y - 95);
    assert.equal(riser.y, desk.piece.y - SHELF_LINES.furniture_desk['68'][0][0], 'on the riser');
    assert.equal(shelfClipAt(desk.piece, riser.x, riser.y), null);
  });

  it('a trophy or a Table Lamp (drawn as furniture) keeps off the inner shelves', () => {
    const { st, piece } = room('furniture_bookcase');
    const lamp = snapPlacement(st, 'furniture_tablelamp', { x: 400, y: piece.y - 80 });
    assert.notEqual(lamp.y, piece.y - SHELF_LINES.furniture_bookcase[''][1][0]);
    assert.equal(stackSurfaceAt(st, 400, piece.y - 80, { innerShelves: false }).on, null);
  });

  it('saved houses: nothing moves on load; a moved or restyled piece keeps its things on its shelves', () => {
    const { st, piece } = room('furniture_bookcase');
    const top = piece.y - surfaceHeight('furniture_bookcase');
    const mid = piece.y - SHELF_LINES.furniture_bookcase[''][1][0];
    const rows = [
      { x: 390, y: top, on: piece.id }, // on the top before this
      { x: 380, y: mid, on: piece.id }, // on a shelf
      { x: 410, y: mid - 20 }, // an old stack from before `on`, in the air before a shelf
      { x: 300, y: FLOOR }, // on the floor
    ];
    const before = JSON.parse(JSON.stringify(rows));
    assert.equal(settleStacks(st, rows, 0), 1);
    assert.deepEqual([rows[0], rows[1], rows[3]], [before[0], before[1], before[3]], 'the top, shelf and floor stacks did not move');
    // The stack from before `on` is taken onto the top, as before #1185, never onto a shelf.
    assert.deepEqual(rows[2], { x: 410, y: top, on: piece.id });
    assert.equal(settleStacks(st, rows, 0), 0, 'and nothing moves on the next load');
    // Moved 60 px right (homes-feature carries x and y by the move): the shelf stack stays on its shelf.
    piece.x += 60;
    rows[0].x += 60;
    rows[1].x += 60;
    assert.equal(settleStacks(st, rows, 0), 0);
    assert.deepEqual([rows[0].y, rows[1].y], [top, mid]);
    // Restyled to Oak Library: onto that style's nearest shelf and top.
    piece.upgradeId = '9101';
    settleStacks(st, rows, 0);
    assert.equal(rows[1].y, piece.y - SHELF_LINES.furniture_bookcase['9101'][1][0]);
    assert.equal(rows[0].y, piece.y - surfaceHeight('furniture_bookcase', '9101'));
  });

  it('the builder: the data matches the art (--check)', { skip: !hasMagick() && 'no ImageMagick' }, () => {
    const out = execFileSync('node', ['tools/shelf-lines/build.mjs', '--check'], { cwd: new URL('..', import.meta.url).pathname }).toString();
    assert.match(out, /up to date/);
  });

  it('is registered as ours', () => {
    const inv = JSON.parse(readFileSync(new URL('../tools/inventions/inventions.json', import.meta.url), 'utf8'));
    const row = inv.entries.find((r) => r.id === 'shelf-lines');
    assert.ok(row, 'inventions shelf-lines');
    assert.match(row.ruling, /Austin 2026-12-11/);
  });
});
