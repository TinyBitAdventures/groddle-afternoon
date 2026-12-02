/**
 * Homes review 12-02 (after #873): on a phone (402 x 812) a bag unpacked from a Moving Box landed off
 * the left edge of the screen: unpackSpots spread the box's stacks over the room's floor (Glitch's
 * bag_moving_box.js unpack 220-239, up to 600 px each way), wider than a phone's view. Now the spread
 * keeps to the part of the floor on screen (the camera's span), 40 px in from its edges.
 *
 * Run: node --test tests/unpack-on-screen.test.js
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { UNPACK_MARGIN, unpackSpots } from '../public/js/old-house-storage.js?v=4008ab67';

const box = { items: [{ classTsid: 'apple', count: 3 }, { classTsid: 'plank', count: 2 }, { classTsid: 'bag_generic', count: 1, contents: [{ classTsid: 'cherry', count: 4 }] }] };
const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };

it('every stack lands on the floor that is on screen', () => {
  const view = { l: 1000, r: 1450 }; // a phone's narrow view of a 3,000 px room
  for (const x of [1010, 1200, 1440]) {
    const spots = unpackSpots(box, { x, l: 0, r: 3000, view, rand: seq([0, 0.5, 1]) });
    assert.equal(spots.length, 3);
    for (const s of spots) assert.ok(s.x >= view.l + 40 && s.x <= view.r - 40, `box at ${x}: ${s.classTsid} at ${s.x}`);
  }
});

it('still keeps Glitch\'s 150 px from a wall in view', () => {
  const spots = unpackSpots(box, { x: 120, l: 0, r: 3000, view: { l: -100, r: 350 }, rand: seq([0, 1]) });
  for (const s of spots) assert.ok(s.x >= UNPACK_MARGIN && s.x <= 310, `${s.x}`);
});

it('a wide view keeps the source spread', () => {
  const wide = unpackSpots(box, { x: 1500, l: 0, r: 3000, view: { l: 500, r: 2500 }, rand: seq([0, 1]) });
  const none = unpackSpots(box, { x: 1500, l: 0, r: 3000, rand: seq([0, 1]) });
  assert.deepEqual(wide.map((s) => s.x), none.map((s) => s.x));
});

it('Unpack gives the camera\'s span as the view', () => {
  const src = readFileSync(join(import.meta.dirname, '../public/js/features/moving-box-feature.js'), 'utf8');
  assert.match(src, /const view = Number\.isFinite\(cam\?\.x\) && cam\?\.w > 0 \? \{ l: cam\.x, r: cam\.x \+ cam\.w \} : null;/);
  assert.match(src, /unpackSpots\(box, \{[^}]*\bview \}\)/);
});
