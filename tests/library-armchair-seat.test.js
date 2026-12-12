/**
 * Lane library408 follow-up (Austin 2026-12-11, previewing the Library: "I'd like to be able to sit on this red
 * chair"): the Library's Reading Armchair is a seat, sat in as a house Armchair, on the seat line its own
 * furniture row carries (js/group-hall-furniture.js); the Library's other pieces stay no seats.
 *
 * Run: node --test tests/library-armchair-seat.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { LIBRARY_FURNITURE_DECOR } from '../public/js/group-hall-furniture.js?v=79a83af8';
import { SEAT_CLASSES, hasSeat, seatFor, seatVerbs } from '../public/js/sit-lie.js?v=c581a1c4';

const CHAIR = 'library_furniture_armchair';

describe('the Library\'s Reading Armchair is a seat', () => {
  it('offers Sit, as a house Armchair', () => {
    assert.deepEqual(SEAT_CLASSES[CHAIR], SEAT_CLASSES.furniture_armchair);
    assert.deepEqual(seatVerbs(CHAIR).map((v) => v.id), ['seat_sit']);
  });

  it('sits you on its own seat line, in the armchair pose', () => {
    const row = { id: 3, classTsid: CHAIR, x: 900, y: 640 };
    assert.equal(hasSeat(row), true);
    const at = seatFor(row, 'seat_sit', { fromX: 880, fromY: 620, facing: 1 });
    assert.ok(at, 'a seat');
    assert.equal(at.pose, 'sit_armchair');
    const [x1, y1, x2] = LIBRARY_FURNITURE_DECOR[CHAIR].seat[0];
    assert.equal(at.y, 640 + y1, 'on the cushion');
    assert.ok(at.x >= 900 + Math.min(x1, x2) && at.x <= 900 + Math.max(x1, x2), `on the cushion's width (${at.x})`);
  });

  it('the Library\'s other pieces are no seats', () => {
    for (const cls of Object.keys(LIBRARY_FURNITURE_DECOR)) {
      if (cls !== CHAIR) assert.equal(hasSeat({ classTsid: cls, x: 0, y: 0 }), false, cls);
    }
  });
});
