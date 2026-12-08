// Live chat 2026-12-02 (a player): "it was a whole thing, getting the fire in the fireplace."
// The Fire Tabletop Decoration (furniture_tabledeco 708) landed on a Fireplace's hearth only when the
// pointer x was inside the source firebox plat's ends (25 px on the plain and Solid Stone styles), though
// the drawn firebox opening is about 60 px wide (Solid Stone: 413@3x.webp x 225-410 of 648).
// Glitch did the same (HandOfDecorator.as 1003-1008, PlatformLine.as getClosestToXYObject: x must be
// inside the plat). Austin 2026-12-04: widen it to each style's visible opening (ours: the inventions
// register, firebox-opening-drop). Fails 4/4 at the plat centre +/- 20 before (to the floor).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FIREBOX_OPENING, INTERIOR, createHomeDecorState, extraSurfaceLines, placeFurniture, restLines, snapPlacement } from '../public/js/home-decor.js?v=1b110ef9';

function fireplace(style, facingRight = true) {
  const st = createHomeDecorState({ storage: { furniture_fireplace: 1 } });
  const fp = placeFurniture(st, {}, 'furniture_fireplace', { x: 600 }).item;
  if (style) fp.upgradeId = style;
  fp.facingRight = facingRight;
  return { st, fp, hearth: restLines(fp)[1] };
}

const drop = (st, x, hearth) => snapPlacement(st, 'furniture_tabledeco', { x, y: hearth.top - 20 }, null, '708');

describe('the Fire over the firebox opening, off the plat centre', () => {
  for (const style of ['', '413']) {
    for (const dx of [-20, 20]) {
      it(`fireplace ${style || 'plain'}, ${dx} px from the firebox centre, lands on the hearth`, () => {
        const { st, fp, hearth } = fireplace(style);
        const mid = Math.round((hearth.left + hearth.right) / 2);
        const snap = drop(st, mid + dx, hearth);
        assert.equal(snap.on, fp.id, `went to y ${snap.y} on ${snap.on} (hearth ${hearth.left}-${hearth.right} at ${hearth.top})`);
        assert.equal(snap.y, hearth.top);
      });
    }
  }

  it('every style with a hearth: across its drawn opening, either way it faces, and not past it', () => {
    const styles = Object.keys(FIREBOX_OPENING);
    assert.deepEqual(styles.sort(), ['', '269', '413', '713', '714', '716', '717', '719', '720'].sort());
    for (const style of styles) {
      const [o1, o2] = FIREBOX_OPENING[style];
      const plat = extraSurfaceLines('furniture_fireplace', style)[0];
      assert.ok(o1 <= plat.x1 && o2 >= plat.x2, `${style || 'plain'}: the opening holds the source plat`);
      assert.ok(o2 - o1 <= 150, `${style || 'plain'}: an opening, not the whole piece`);
      for (const facingRight of [true, false]) {
        const { st, fp, hearth } = fireplace(style, facingRight);
        const dir = facingRight ? 1 : -1;
        for (const o of [o1 + 1, o2 - 1]) {
          const snap = drop(st, 600 + dir * o, hearth);
          assert.equal(snap.y, hearth.top, `${style || 'plain'} facing ${facingRight ? 'right' : 'left'}: x ${o} is in the opening`);
        }
        for (const o of [o1 - 6, o2 + 6]) {
          const snap = drop(st, 600 + dir * o, hearth);
          assert.notEqual(snap.y, hearth.top, `${style || 'plain'}: x ${o} is past the opening`);
        }
      }
    }
  });

  it('the styles with no hearth plat still have none', () => {
    for (const style of ['395', '715', '721']) {
      const { fp } = fireplace(style);
      assert.equal(restLines(fp).length, 1, style);
    }
    assert.ok(INTERIOR.floorY > 0);
  });
});
