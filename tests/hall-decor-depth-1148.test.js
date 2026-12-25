/**
 * #1148 (and #1134 part 1): a group hall's Decorate window moved and placed furniture by x only, so
 * every piece landed on its first plat (the back-wall "bookshelf" line) though the hall pieces may stand
 * on bookshelf, chair or front (group-hall-furniture.js placementSet), as a house's do by pointer y.
 *
 * Austin's decision (2026-12-10): drag furniture in the hall to pick back, middle, or front (like houses),
 * sending both x and y/depth so pieces stay at the chosen depth.
 *
 * Run: node --test tests/hall-decor-depth-1148.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import {
  HALL_TEXT,
  hallDragSnap,
  hallPieceBounds,
  hallPiecesAt,
  hallPlaceAt,
  hallRoomDecor,
} from '../public/js/group-hall-social.js?v=895b213f';
import {
  INTERIOR,
  moveFurniture,
  normalizeHomeDecorState,
  placeFurniture,
  platLineY,
  restY,
  standingSets,
} from '../public/js/home-decor.js?v=1e6d1d0a';
import { moveGrabOffset } from '../public/js/features/homes-feature.js?v=8c8d4a87';

describe('#1148 hall furniture depth', () => {
  it('hall pieces are allowed three depths', () => {
    assert.deepEqual(standingSets('hall_furniture_table'), ['bookshelf', 'chair', 'front']);
  });

  it('the starter room stands every piece on the back line (where the player found them)', () => {
    const s = hallRoomDecor({});
    assert.ok(s.placed.length >= 6);
    assert.deepEqual([...new Set(s.placed.map((r) => r.plat))], ['bookshelf']);
  });

  it("Move here (the window's call: x only) keeps a piece standing forward on its plat", () => {
    // decorEdit (group-hall-social-feature.js) edits a normalized copy of the room.
    const s = normalizeHomeDecorState(hallRoomDecor({ placed: [], storage: { hall_furniture_table: 1 } }));
    const put = placeFurniture(s, {}, 'hall_furniture_table', { x: 900, plat: 'front' });
    assert.equal(put.item.plat, 'front');
    assert.equal(moveFurniture(s, put.item.id, { x: 1000 }).ok, true);
    assert.equal(s.placed[0].plat, 'front', 'moved back to the wall line');
    assert.equal(s.placed[0].y, restY('hall_furniture_table', 'front'));
    // Middle depth and wall pieces also keep their chosen depth / height on an x-only move.
    assert.equal(moveFurniture(s, put.item.id, { x: 950, y: platLineY('chair') }).ok, true);
    assert.equal(s.placed[0].plat, 'chair');
    assert.equal(moveFurniture(s, put.item.id, { x: 850 }).ok, true);
    assert.equal(s.placed[0].plat, 'chair');
    const shelf = placeFurniture(s, { furniture_shelf: 1 }, 'furniture_shelf', { x: 700, y: 420 }, { from: 'pack' }).item;
    assert.equal(shelf.y, 420);
    assert.equal(moveFurniture(s, shelf.id, { x: 760 }).ok, true);
    assert.equal(shelf.y, 420);
  });

  it('the Decorate feature passes y or plat when moving/dragging furniture', () => {
    const src = readFileSync(new URL('../public/js/features/group-hall-social-feature.js', import.meta.url), 'utf8');
    const calls = src.match(/(?:moveFurniture|placeFurniture|hallMoveFurniture)\([^;]*\{ x: [^}]*\}/g) || [];
    assert.ok(calls.length >= 2);
    assert.ok(calls.some((c) => /\by:|plat:/.test(c)), `every call is x-only:\n${calls.join('\n')}`);
    assert.ok(HALL_TEXT.decorateDragHint.length > 10);
    assert.doesNotMatch(HALL_TEXT.decorateDragHint, /—/);
  });

  it('dragging a hall piece snaps cleanly between back (bookshelf), middle (chair) and front, keeping grab offset', () => {
    const s = normalizeHomeDecorState(hallRoomDecor({ placed: [], storage: { hall_furniture_banner: 1 } }));
    // Clear of the Hall Room's middle door (lane hallobby: x 750, kept clear by hallDragSnap).
    const banner = placeFurniture(s, {}, 'hall_furniture_banner', { x: 1000, plat: 'bookshelf' }).item;
    assert.equal(banner.plat, 'bookshelf');
    assert.equal(banner.y, restY('hall_furniture_banner', 'bookshelf'));
    const b = hallPieceBounds(banner);
    // Grab by the middle of the tall banner (HandOfDecorator.as 1280-1286 drag_offset_pt).
    const start = { x: banner.x, y: b.y + b.h / 2 };
    const grab = moveGrabOffset(banner, b, start, 0, true);
    // Horizontal drag keeps it on the back line (no vertical jump).
    const horiz = hallDragSnap(s, banner, { x: start.x + 80, y: start.y }, grab);
    assert.equal(horiz.snap.plat, 'bookshelf');
    assert.equal(horiz.snap.x, 1080);
    // Drag down 35 px to the middle (chair) line.
    const mid = hallDragSnap(s, banner, { x: start.x + 80, y: start.y + 35 }, grab);
    assert.equal(mid.snap.plat, 'chair');
    assert.equal(mid.snap.y, restY('hall_furniture_banner', 'chair'));
    // Drag down 85 px to the front line.
    const front = hallDragSnap(s, banner, { x: start.x + 120, y: start.y + 85 }, grab);
    assert.equal(front.snap.plat, 'front');
    assert.equal(front.snap.y, restY('hall_furniture_banner', 'front'));
    // Applying the drop via moveFurniture persists both x and y/plat.
    assert.equal(moveFurniture(s, banner.id, { x: front.at.x, y: front.at.y }).ok, true);
    assert.equal(banner.plat, 'front');
    assert.equal(banner.x, 1120);
    assert.equal(banner.y, restY('hall_furniture_banner', 'front'));
    // Drag back up to back wall.
    const back = hallDragSnap(s, banner, { x: start.x, y: start.y - 20 }, moveGrabOffset(banner, hallPieceBounds(banner), { x: banner.x, y: banner.y - 80 }, 0, true));
    assert.equal(back.snap.plat, 'bookshelf');
    assert.equal(back.snap.y, restY('hall_furniture_banner', 'bookshelf'));
  });

  it('hit-testing picks front pieces ahead of back pieces when they overlap', () => {
    const s = normalizeHomeDecorState(hallRoomDecor({ placed: [], storage: { hall_furniture_table: 2 } }));
    const back = placeFurniture(s, {}, 'hall_furniture_table', { x: 800, plat: 'bookshelf' }).item;
    const front = placeFurniture(s, {}, 'hall_furniture_table', { x: 800, plat: 'front' }).item;
    // Back table spans y 477..567, front table spans y 562..652: at y = back.y - 2 (565) both overlap and front wins.
    const hits = hallPiecesAt(s, { x: 800, y: back.y - 2 });
    assert.equal(hits.length, 2);
    assert.equal(hits[0].id, front.id);
    assert.equal(hits[1].id, back.id);
  });

  it('dragging a table carries tabletop decor along, and wall/ceiling pieces snap cleanly', () => {
    const s = normalizeHomeDecorState(hallRoomDecor({ placed: [], storage: { hall_furniture_table: 1 } }));
    // Clear of the Hall Room's middle door (lane hallobby: x 750, kept clear by hallDragSnap).
    const table = placeFurniture(s, {}, 'hall_furniture_table', { x: 1000, plat: 'bookshelf' }).item;
    const lamp = placeFurniture(s, { furniture_tablelamp: 1 }, 'furniture_tablelamp', { x: 1020 }, { from: 'pack' }).item;
    assert.equal(lamp.on, table.id);
    const drag = hallDragSnap(s, table, { x: 1160, y: platLineY('front') });
    assert.equal(drag.snap.plat, 'front');
    moveFurniture(s, table.id, { x: drag.at.x, y: drag.at.y });
    assert.equal(table.plat, 'front');
    assert.equal(lamp.x, 1180);
    assert.equal(lamp.y, table.y - 84);

    const shelf = placeFurniture(s, { furniture_shelf: 1 }, 'furniture_shelf', { x: 500, y: 460 }, { from: 'pack' }).item;
    const shelfDrag = hallDragSnap(s, shelf, { x: 640, y: 390 });
    assert.equal(shelfDrag.snap.slot, 'wall');
    assert.equal(shelfDrag.snap.y, 390);

    const ceil = placeFurniture(s, { furniture_ceilinglamp: 1 }, 'furniture_ceilinglamp', { x: 500 }, { from: 'pack' }).item;
    const ceilDrag = hallDragSnap(s, ceil, { x: 720, y: 300 });
    assert.equal(ceilDrag.snap.slot, 'ceiling');
    assert.equal(ceilDrag.snap.y, INTERIOR.ceilingY);
  });

  it('hallPlaceAt keeps explicit depth (y or plat) and falls back cleanly to x', () => {
    assert.deepEqual(hallPlaceAt(420), { x: 420 });
    assert.deepEqual(hallPlaceAt(420, { x: 700, y: platLineY('front') }), { x: 700, y: platLineY('front') });
    assert.deepEqual(hallPlaceAt(420, { plat: 'chair' }), { x: 420, plat: 'chair' });
  });
});
