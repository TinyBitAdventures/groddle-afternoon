/**
 * Report #1145: lying down on a flipped sofa or loveseat follows the piece's flip (facingRight),
 * like beds, instead of ignoring the flip and choosing the head end from where you walked in.
 * Sitting facing is untouched (#1147 is separate).
 *
 * Run: node --test tests/sitlie-flip-1145.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { seatFor, seatLines, seatRun } from '../public/js/sit-lie.js?v=69719d4a';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=2441a970';

describe('#1145 flipped sofa and loveseat follow flip when lying down, like beds', () => {
  for (const cls of ['furniture_sofa', 'furniture_loveseat']) {
    it(`${cls}: facingRight decides the head end and facing regardless of approach side`, () => {
      const right = { classTsid: cls, upgradeId: '', x: 500, y: 600, facingRight: true };
      const left = { classTsid: cls, upgradeId: '', x: 500, y: 600, facingRight: false };

      const rFromL = seatFor(right, 'seat_lie', { fromX: 300, fromY: 600 });
      const rFromR = seatFor(right, 'seat_lie', { fromX: 700, fromY: 600 });
      const lFromL = seatFor(left, 'seat_lie', { fromX: 300, fromY: 600 });
      const lFromR = seatFor(left, 'seat_lie', { fromX: 700, fromY: 600 });

      // Unflipped: same head end and facing from either side.
      assert.equal(rFromL.side, rFromR.side, `${cls} unflipped side ignores approach`);
      assert.equal(rFromL.facing, rFromR.facing, `${cls} unflipped facing ignores approach`);
      assert.equal(rFromL.x, rFromR.x, `${cls} unflipped x ignores approach`);

      // Flipped: mirrors head end and facing, also independent of approach side.
      assert.equal(lFromL.side, lFromR.side, `${cls} flipped side ignores approach`);
      assert.equal(lFromL.facing, lFromR.facing, `${cls} flipped facing ignores approach`);
      assert.equal(lFromL.x, lFromR.x, `${cls} flipped x ignores approach`);

      assert.equal(lFromL.side, -rFromL.side, `${cls} flipping reverses head end`);
      assert.equal(lFromL.facing, -rFromL.facing, `${cls} flipping reverses facing`);
      assert.equal(rFromL.facing, 1, `${cls} facingRight true lies facing right (head left)`);
      assert.equal(lFromL.facing, -1, `${cls} facingRight false lies facing left (head right)`);
    });
  }

  it('every visible sofa and loveseat style mirrors cleanly when flipped and stays on its seat line', () => {
    for (const cls of ['furniture_sofa', 'furniture_loveseat']) {
      const ups = FURNITURE_UPGRADES[cls]?.upgrades || {};
      for (const id of ['', ...Object.keys(ups).filter((k) => ups[k].visible !== false)]) {
        const unflipped = { classTsid: cls, upgradeId: id, x: 500, y: 600, facingRight: true };
        const flipped = { classTsid: cls, upgradeId: id, x: 500, y: 600, facingRight: false };
        const a = seatFor(unflipped, 'seat_lie', { fromX: 800, fromY: 600 });
        const b = seatFor(flipped, 'seat_lie', { fromX: 200, fromY: 600 });
        assert.ok(a && b, `${cls}:${id} supports lying`);
        assert.equal(a.side, -1, `${cls}:${id} unflipped head on left`);
        assert.equal(b.side, 1, `${cls}:${id} flipped head on right`);
        assert.equal(a.facing, 1);
        assert.equal(b.facing, -1);
        const runA = seatRun(seatLines(unflipped));
        const runB = seatRun(seatLines(flipped));
        assert.ok(a.x > Math.min(...runA.map((l) => l[0])) && a.x < Math.max(...runA.map((l) => l[2])), `${cls}:${id} unflipped on line`);
        assert.ok(b.x > Math.min(...runB.map((l) => l[0])) && b.x < Math.max(...runB.map((l) => l[2])), `${cls}:${id} flipped on line`);
      }
    }
  });

  it('sitting facing on a sofa is untouched (#1147 is separate)', () => {
    const sofa = { classTsid: 'furniture_sofa', upgradeId: '', x: 500, y: 600, facingRight: false };
    assert.equal(seatFor(sofa, 'seat_sit', { fromX: 300, fromY: 600 }).facing, 1);
    assert.equal(seatFor(sofa, 'seat_sit', { fromX: 700, fromY: 600 }).facing, -1);
  });
});
