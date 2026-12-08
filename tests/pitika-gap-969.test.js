/**
 * #969 Pitika Parse (GHVE9CULH652BV2), the Social drawer open: a bright gap mid-street. bg_1 (5400 wide)
 * has a notch with nothing above y 888 between its dirt_horizon decos at x 2602 (ends) and 2643
 * (starts), and nothing behind it draws that low, so the street's gradient bottom (FFDE59) shows
 * wherever the nearer ground leaves it uncovered (middleground x 3060-3140). Glitch's parallax
 * (LocationRenderer.as recomputeParallax, a layer sliding over W - vpW) only lines the notch up with
 * that opening once the opening is off the left of the view. The edge reach (root R34) slowed far
 * layers across the whole street with the drawer open and brought the line-up on screen; now the
 * slower slide only eases in near the right end (street-render parallaxSlideWidth, EDGE_REACH_EASE).
 * Run: node --test tests/pitika-gap-969.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parallaxLayerOffset, parallaxSlideWidth } from '../public/js/street-render.js?v=8901d83b';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const street = JSON.parse(readFileSync(join(root, 'public/assets/streets/GHVE9CULH652BV2.json'), 'utf8'));
const bg1 = street.layers.find((l) => l.name === 'bg_1');
const W = street.bounds.r - street.bounds.l;
const HOLE = [3060, 3140];
const NOTCH = [2602, 2643];

/** Camera x values at which the notch and the opening overlap on screen. */
function gapCams(vpW, reach) {
  const out = [];
  for (let cam = 0; cam <= W - vpW + reach; cam += 4) {
    const off = parallaxLayerOffset({ w: bg1.w, h: bg1.h, far: true }, cam, 400, vpW, 408, W, 1000, NaN, reach).x;
    const a = Math.max(NOTCH[0] + off, HOLE[0], cam);
    const b = Math.min(NOTCH[1] + off, HOLE[1], cam + vpW);
    if (b - a > 4) out.push(cam);
  }
  return out;
}

describe('#969 Pitika Parse: the far layer lines up as Glitch\'s did', () => {
  it('the street is the reported one', () => {
    assert.equal(W, 6000);
    assert.equal(bg1.w, 5400);
  });
  it('Glitch\'s slide (no reserve) never shows the gap', () => {
    assert.deepEqual(gapCams(1000, 0), []);
    assert.deepEqual(gapCams(1128, 0), []);
  });
  it('the drawer open (1128 view, 192 reserve; 1280x800: 1000 view, 322 reserve) never shows it either', () => {
    for (const [vpW, reach] of [[1128, 192], [1000, 322]]) {
      const cams = gapCams(vpW, reach);
      assert.deepEqual(cams, [], `${vpW}/${reach}: the gap shows for camera x ${cams[0]}..${cams.at(-1)}`);
    }
  });
  it('mid-street a far layer keeps Glitch\'s slide; only the last stretch is slower, and it never turns back', () => {
    const layer = { w: bg1.w, h: bg1.h, far: true };
    for (const cam of [0, 1000, 3000, 4000]) assert.equal(parallaxSlideWidth(layer, cam, 1000, W, 322), W - 1000, String(cam));
    let last = -Infinity;
    for (let cam = 0; cam <= W - 1000 + 322 + 60; cam += 2) {
      const x = parallaxLayerOffset(layer, cam, 0, 1000, 408, W, 1000, NaN, 322).x - cam;
      // On screen the layer only ever moves left (never back) as the camera goes right.
      assert.ok(-x >= last - 1e-9, `${cam}`);
      last = -x;
    }
  });
});
