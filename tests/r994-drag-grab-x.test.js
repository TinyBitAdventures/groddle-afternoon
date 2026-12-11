/**
 * #994: moving a placed piece (here the Alakol Willow Plant, a Room Decoration whose pot sits at the
 * left of a wide box) centred it on the pointer in x: beginMove kept where it was grabbed in y only
 * (grabDy, floor pieces only), so a piece picked up by its pot jumped half its width and could not be
 * laid over a wall seam where the player wanted it. Glitch kept the grab point in x and y for any
 * furniture (glitch-client HandOfDecorator.as 1280-1286 drag_offset_pt.x/.y, added back to the
 * mouse on every move at 2171). snapPlacement never snaps x (checked here too).
 * Run: node --test tests/r994-drag-grab-x.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { grabbedPoint, moveGrabOffset } from '../public/js/features/homes-feature.js?v=e8f2e07e';
import { createHomeDecorState, snapPlacement } from '../public/js/home-decor.js?v=af59b7f6';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const X0 = 300; // the room's world x
// A piece whose foot is at room x 600 (bottom-centre), 126 wide and 170 tall, standing on y 560.
const item = { x: 600, y: 560, slot: 'floor' };
const box = { x: 600 - 63, y: 560 - 170, w: 126, h: 170 };

describe('#994 a moved piece keeps where it was grabbed', () => {
  it('grabbed by its left edge (the pot), the piece does not jump to centre on the pointer', () => {
    const press = { x: X0 + 545, y: 540 }; // 55 px left of the foot, 20 px above it
    const off = moveGrabOffset(item, box, press, X0, true);
    assert.deepEqual(off, { dx: 55, dy: 20 });
    // At the press itself the carried foot is where the piece already stands.
    const foot = grabbedPoint(press, off);
    assert.deepEqual({ x: foot.x - X0, y: foot.y }, { x: 600, y: 560 });
    // Each pixel the pointer moves moves the piece one pixel, the pot staying under it.
    for (const step of [1, 7, -30]) {
      const p = grabbedPoint({ x: press.x + step, y: press.y }, off);
      assert.equal(p.x - X0, 600 + step);
    }
  });

  it('a wall piece keeps its grab in x and y too (Glitch set drag_offset_pt for every class)', () => {
    const wall = { x: 400, y: 300, slot: 'wall' };
    const b = { x: 340, y: 180, w: 120, h: 120 };
    const off = moveGrabOffset(wall, b, { x: X0 + 450, y: 200 }, X0, false);
    assert.deepEqual(off, { dx: -50, dy: 100 });
  });

  it('the pointer off the piece (the Move button) carries it by its foot, as before', () => {
    assert.equal(moveGrabOffset(item, box, { x: X0 + 900, y: 100 }, X0, false), null);
    assert.deepEqual(grabbedPoint({ x: 5, y: 6 }, null), { x: 5, y: 6 });
  });

  it('snapPlacement keeps every x across a wall-segment boundary (no seam snap)', () => {
    const st = createHomeDecorState({ layout: 'house', wallSegments: 7, starterKit: true, place: 'apartment' });
    const xs = [];
    for (let x = 580; x <= 620; x += 1) xs.push(snapPlacement(st, 'furniture_roomdeco', { x, y: 560 }, null, '137').x);
    assert.deepEqual(xs, Array.from({ length: 41 }, (_, i) => 580 + i));
  });

  it('beginMove records the grab in x, for every slot', () => {
    const src = readFileSync(join(ROOT, 'public/js/features/homes-feature.js'), 'utf8');
    const begin = src.slice(src.indexOf('function beginMove('), src.indexOf('function beginCultivate('));
    assert.ok(/grabDx/.test(begin), 'beginMove keeps grabDx');
    assert.ok(!/item\.slot === 'floor' && \(grab/.test(begin), 'not for floor pieces only');
  });
});
