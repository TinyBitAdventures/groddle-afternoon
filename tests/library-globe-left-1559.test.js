/**
 * #1559: in the Library, dragging the globe left past the exit door showed the ghost at x 97 (outside the
 * room's span, left wall 140), saved it at 183 (in front of the door), and the next decor load
 * (libraryRoomDecor -> libraryClearOfDoor) put it back at 305. Ghost, drop, nudge and reload now share one
 * rule (group-hall-social.js hallRowClearX: the door's side the piece fits on inside its plat's span).
 * The Hall Room's doors keep to the same rule (hallDoorClearX with a span, its nudges).
 *
 * Run: node --test tests/library-globe-left-1559.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { LIBRARY_EXIT, libraryDoorClearX, libraryRoomDecor } from '../public/js/group-hall-library.js?v=98022b7b';
import { DOOR_KEEP_CLEAR, HALL_TEXT, hallDoorClearX, hallDragSnap, hallRoomDecor, hallRoomDoors } from '../public/js/group-hall-social.js?v=895b213f';
import { furnitureSize, interiorWidth, moveFurniture, normalizeHomeDecorState, placementSpan } from '../public/js/home-decor.js?v=1e6d1d0a';
import { nudgeFurniture } from '../public/js/home-arrange.js?v=fea47c8f';

const copy = (o) => JSON.parse(JSON.stringify(o));
const freshLibrary = () => normalizeHomeDecorState(copy(libraryRoomDecor(undefined)));
const freshHall = () => normalizeHomeDecorState(copy(hallRoomDecor(undefined)));
const byClass = (s, cls) => s.placed.find((r) => r.classTsid === cls);
const globe = (s) => byClass(s, 'library_furniture_globe');
const halfOf = (row) => Math.ceil(furnitureSize(row.classTsid, row.upgradeId).w / 2);

describe('#1559 Library: the globe left of the exit door', () => {
  it('a globe dragged left of the Library door stands where its ghost showed, after a reload too', () => {
    const s = freshLibrary();
    const item = globe(s);
    const r = hallDragSnap(s, item, { x: 150, y: item.y - 40 }, { dx: 0, dy: -40 }, { library: true });
    const span = placementSpan(s, item.classTsid, r.snap.plat);
    assert.ok(r.snap.x - halfOf(item) >= span.left, `ghost x ${r.snap.x} inside the room (left ${span.left})`);
    assert.ok(Math.abs(r.snap.x - LIBRARY_EXIT.x) >= LIBRARY_EXIT.w / 2 + 12 + halfOf(item), 'ghost clear of the door');
    moveFurniture(s, item.id, { x: r.at.x, y: r.at.y });
    assert.equal(globe(s).x, r.snap.x, 'saved where the ghost stood');
    const again = libraryRoomDecor(copy(s));
    assert.equal(globe(again).x, globe(s).x, 'a reload keeps it');
  });

  it('arrow nudges never leave the globe on the Library door', () => {
    const s = freshLibrary();
    const item = globe(s);
    item.x = 305;
    let n = 0;
    while (nudgeFurniture(s, item.id, [-1, 0], 10).ok && n < 500) n += 1;
    const again = libraryRoomDecor(copy(s));
    assert.equal(globe(again).x, globe(s).x, `nudged to ${globe(s).x}, reload moved it to ${globe(again).x}`);
    // One px at a time too: it stops at the door's edge.
    while (nudgeFurniture(s, item.id, [-1, 0], 1).ok && n < 2000) n += 1;
    assert.equal(globe(libraryRoomDecor(copy(s))).x, globe(s).x);
  });

  it('libraryDoorClearX picks a side only where the piece fits inside the span, either side first', () => {
    const half = 33;
    const span = { left: 140, right: 1360 };
    const right = Math.ceil(LIBRARY_EXIT.x + LIBRARY_EXIT.w / 2 + 12 + half);
    assert.equal(libraryDoorClearX(150, half, 1500, 'near', span), right, 'the left side is past the wall');
    assert.equal(libraryDoorClearX(150, half, 1500, 'left', span), right);
    assert.equal(libraryDoorClearX(250, half, 1500, 'right', span), right);
    // With room on the left (no span given: the room's width), the near side.
    assert.equal(libraryDoorClearX(150, half, 1500, 'near'), Math.floor(LIBRARY_EXIT.x - LIBRARY_EXIT.w / 2 - 12 - half));
    // Clear of the door: untouched.
    assert.equal(libraryDoorClearX(700, half, 1500, 'near', span), 700);
    // Neither side fits: it stays.
    assert.equal(libraryDoorClearX(201, half, 1500, 'near', { left: 150, right: 260 }), 201);
  });
});

describe('#1559 Hall Room: the same rule at its doors', () => {
  it('hallDoorClearX takes the other side of the middle door when the near one is past the span', () => {
    const w = 1500;
    const mid = hallRoomDoors(w)[1];
    const half = 40;
    const reach = mid.w / 2 + DOOR_KEEP_CLEAR + half;
    const left = Math.floor(mid.x - reach);
    const right = Math.ceil(mid.x + reach);
    assert.equal(hallDoorClearX(mid.x - 5, half, w, 'near'), left);
    assert.equal(hallDoorClearX(mid.x - 5, half, w, 'near', null, { left: left, right: 1350 }), right, 'the left side is past the span');
    assert.equal(hallDoorClearX(mid.x + 5, half, w, 'left'), left, 'a nudge left passes the door');
    assert.equal(hallDoorClearX(mid.x - 5, half, w, 'right'), right);
    assert.equal(hallDoorClearX(mid.x, half, w, 'near', null, { left: mid.x - 10, right: mid.x + 10 }), mid.x, 'no side free: it stays');
  });

  it('arrow nudges carry a hall piece past the middle door, never onto it, and a reload keeps it', () => {
    const s = freshHall();
    const w = interiorWidth(s);
    const mid = hallRoomDoors(w, s)[1];
    const item = byClass(s, 'hall_furniture_lectern');
    const reach = mid.w / 2 + DOOR_KEEP_CLEAR + halfOf(item);
    moveFurniture(s, item.id, { x: Math.ceil(mid.x + reach) + 3 });
    const seen = [];
    for (let i = 0; i < 40; i += 1) {
      if (!nudgeFurniture(s, item.id, [-1, 0], 10).ok) break;
      seen.push(item.x);
      assert.ok(Math.abs(item.x - mid.x) >= reach, `nudged onto the door at ${item.x}`);
      assert.equal(byClass(hallRoomDecor(copy(s)), 'hall_furniture_lectern').x, item.x, 'a reload keeps it');
    }
    assert.ok(seen.some((x) => x < mid.x), `passed the door: ${seen.join(', ')}`);
  });

  it('a drag onto the middle door drops where the ghost showed', () => {
    const s = freshHall();
    const mid = hallRoomDoors(interiorWidth(s), s)[1];
    const item = byClass(s, 'hall_furniture_plinth');
    const r = hallDragSnap(s, item, { x: mid.x + 10, y: item.y }, { dx: 0, dy: 0 });
    assert.notEqual(r.snap.x, mid.x + 10, 'moved off the door');
    moveFurniture(s, item.id, { x: r.at.x, y: r.at.y });
    assert.equal(item.x, r.snap.x);
    assert.equal(byClass(hallRoomDecor(copy(s)), 'hall_furniture_plinth').x, item.x);
  });
});

describe('#1559 Decorate window wording', () => {
  it("the hall's put-away pieces read as stored in the room, not as the player's own", () => {
    assert.doesNotMatch(HALL_TEXT.decorateStore, /own furniture/i);
    assert.doesNotMatch(HALL_TEXT.decorateStore, /[–—]/);
  });
});
