/**
 * #1609: feet showed outside the Bog apartment pod frames ("most of the styles": Open Loft, Grand 3-Pod).
 * The dark pod frames draw over the avatar, and the walk floors run on past each frame's opening, so where
 * an avatar walks behind a frame any of it past the frame's art showed against the cave: the notch between
 * two pods' rounded bottoms at a seam, and the ends of a floor. #1467's divider lips sat below foot height.
 *
 * For every layout this walks an avatar (BOG_AVATAR_BOXES, measured off the live one) along each pod floor
 * and checks every point of it is either inside a frame (art or room) or under a seal, and that the seals
 * stay off every pod's room. The same check with only the old lips finds the gaps.
 *
 * Run: node --test tests/bog-frame-feet-1609.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { fakePixi } from './fake-scene.js';
import {
  BOG_APARTMENT_STYLES,
  BOG_AVATAR_BOXES,
  bogApartmentHoleForeground,
  bogFrameGaps,
  bogFrameSeals,
  bogPodFrameRow,
  bogStyleSpec,
} from '../public/js/bog-apartment.js?v=2bbb8ed4';

function inPoly(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [points[i], points[i + 1], points[j], points[j + 1]];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const inFrame = (spec, x, y) => spec.pods.some((p) => {
  const row = bogPodFrameRow(p, y);
  return row && x >= row.outer[0] && x <= row.outer[1];
});

const inRoom = (spec, x, y) => spec.pods.some((p) => {
  const room = bogPodFrameRow(p, y)?.opening;
  return room && x > room[0] && x < room[1];
});

/** The pod floors (the same rule the seals use: the floor's middle inside a pod). */
const podFloors = (spec) => spec.floors.filter((f) => spec.pods.some((p) => {
  const mx = (f.x1 + f.x2) / 2;
  const my = (f.y1 + f.y2) / 2;
  return mx >= p.x && mx <= p.x + p.w && my >= p.y && my <= p.y + p.h;
}));

/** Every avatar point along every pod floor (2 px grid) that neither a frame nor `covered` hides. */
function showing(spec, covered) {
  const out = [];
  for (const f of podFloors(spec)) {
    for (let x = f.x1; x <= f.x2; x += 2) {
      const feet = f.y1 + ((x - f.x1) * (f.y2 - f.y1)) / (f.x2 - f.x1 || 1);
      // Only where the floor runs behind a frame (outside every room at foot height).
      if (inRoom(spec, x, feet - 1)) continue;
      for (const b of BOG_AVATAR_BOXES) {
        for (let y = feet - b.top; y <= feet + b.bottom; y += 2) {
          for (let px = x - b.left; px <= x + b.right; px += 2) {
            if (!inFrame(spec, px, y) && !covered(px, y)) out.push({ floor: f.id, x, px, y: Math.round(y) });
          }
        }
      }
    }
  }
  return out;
}

describe('#1609 pod frames hide the feet of an avatar walking behind them', () => {
  it('the walk floors do run behind frames (seams and floor ends) in every layout', () => {
    for (const style of BOG_APARTMENT_STYLES) {
      const spec = bogStyleSpec(style);
      const behind = podFloors(spec).some((f) => {
        for (let x = f.x1; x <= f.x2; x += 2) {
          const feet = f.y1 + ((x - f.x1) * (f.y2 - f.y1)) / (f.x2 - f.x1 || 1);
          if (!inRoom(spec, x, feet - 1)) return true;
        }
        return false;
      });
      assert.ok(behind, `${style}: a floor runs behind a frame`);
    }
  });

  it("the old #1467 lips alone left feet showing at the Open Loft and Grand 3-Pod seams", () => {
    for (const style of ['loft', 'grand']) {
      const spec = bogStyleSpec(style);
      const lips = spec.dividerLips || [];
      const shown = showing(spec, (x, y) => lips.some((l) => x >= l.x && x <= l.x + l.w && y >= l.y && y <= l.y + l.h));
      assert.ok(shown.length > 0, `${style}: the lips alone leave the avatar showing`);
      const seam = style === 'loft' ? [690, 760] : [620, 690];
      assert.ok(shown.some((p) => p.px > seam[0] && p.px < seam[1]), `${style}: at the seam between its pods`);
    }
  });

  it('with the seals, no part of the avatar shows past a frame anywhere it walks behind one (all 5 layouts)', () => {
    for (const style of BOG_APARTMENT_STYLES) {
      const spec = bogStyleSpec(style);
      const seals = bogFrameSeals(spec);
      const shown = showing(spec, (x, y) => seals.some((s) => inPoly(s.points, x, y)));
      assert.deepEqual(shown.slice(0, 5), [], `${style}: ${shown.length} avatar point(s) show outside the frames`);
      assert.deepEqual(bogFrameGaps(spec).filter((g) => !seals.some((s) => inPoly(s.points, (g.x1 + g.x2) / 2, g.y + 0.5))), [], `${style}: every gap row sealed`);
    }
  });

  it('seals the seams where the reports saw feet: Open Loft x 720, Grand 3-Pod x 650 (upper floor)', () => {
    const at = (style, x, y) => bogFrameSeals(bogStyleSpec(style)).some((s) => inPoly(s.points, x, y));
    // Open Loft: the notch between the two pods' rounded bottoms, at the feet (floor 496).
    assert.ok(at('loft', 722, 494) && at('loft', 712, 499) && at('loft', 735, 499));
    // Grand 3-Pod: between the upper-left and upper-right pods, at the feet (floor 294..304).
    assert.ok(at('grand', 655, 296) && at('grand', 670, 302));
  });

  it("seals never reach into a pod's room (its floor, walls or furniture)", () => {
    for (const style of BOG_APARTMENT_STYLES) {
      const spec = bogStyleSpec(style);
      for (const s of bogFrameSeals(spec)) {
        for (let y = Math.floor(s.y1); y <= s.y2; y += 1) {
          for (let x = Math.floor(s.x1); x <= s.x2; x += 1) {
            if (inPoly(s.points, x, y)) assert.ok(!inRoom(spec, x, y), `${style} ${s.id}: (${x}, ${y}) is inside a pod's room`);
          }
        }
        // Each seal stays a small patch beside a frame, not a band across a room.
        assert.ok(s.x2 - s.x1 < 90 && s.y2 - s.y1 < 70, `${style} ${s.id}: ${s.x2 - s.x1} x ${s.y2 - s.y1}`);
      }
    }
  });

  it('bogPodFrameRow follows the frame art: straight sides up top, the room closed off along the bottom', () => {
    const pod = bogStyleSpec('loft').pods[0]; // x 75..765, y 110..540, room_frame4a
    const mid = bogPodFrameRow(pod, pod.y + pod.h * 0.6);
    assert.ok(Math.abs(mid.outer[0] - 76) < 3 && Math.abs(mid.outer[1] - 765) < 3);
    assert.ok(mid.opening[0] > 115 && mid.opening[0] < 130 && mid.opening[1] > 715 && mid.opening[1] < 730);
    assert.equal(bogPodFrameRow(pod, pod.y + pod.h * 0.95).opening, null);
    assert.equal(bogPodFrameRow(pod, pod.y + pod.h + 5), null);
    // Twin-Pod's left frame is cut at x 576 (its mask), so its art stops there.
    const left = bogStyleSpec('twin').pods[0];
    assert.ok(bogPodFrameRow(left, 300).outer[1] <= left.frameClipRight);
  });

  it('mounts each seal in the pod-frame foreground, over the frames and under the hole aprons', () => {
    const polys = [];
    const PIXI = new Proxy(fakePixi, {
      get(t, k) {
        if (k !== 'Graphics') return t[k];
        return class extends t.Graphics {
          poly(pts) { polys.push(this); this.pts = pts; return this; }
        };
      },
    });
    const deps = { textureFromUrl: () => ({}), decoUrl: (s) => s, isLoaded: () => true, onLoaded: () => {} };
    for (const style of BOG_APARTMENT_STYLES) {
      polys.length = 0;
      const fg = bogApartmentHoleForeground({ PIXI }, deps, style);
      const seals = (fg.children || []).filter((n) => String(n.label || '').startsWith('bog-pod-seal-'));
      assert.equal(seals.length, bogFrameSeals(bogStyleSpec(style)).length, `${style}: one node per seal`);
      for (const n of seals) assert.equal(n.zIndex, 2);
      assert.ok(seals.every((n) => polys.includes(n)), `${style}: seals drawn as polygons`);
    }
  });
});
