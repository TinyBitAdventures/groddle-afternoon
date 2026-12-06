/**
 * SLAB (lane ext9, 2026-12-06): flat filled blocks past a street's end. Nightshade Woods' olive slab
 * (box COVER dropped its ground copies, so the extension's backstop stood bare ~124 to 320 px past the
 * end at 1920 and 2560) passed every class the edge sweep had: its rows were not one colour end to end.
 * The sweep now shoots the end again without the backstop (sweep.mjs, street-ext-backstop hidden) and
 * score.mjs slabScore measures the backstop as it shows; gate.mjs fails a street on a new `slab`.
 * Run: node --test tests/street-ext-slab.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SLAB_MIN_H, SLAB_MIN_W, slabDefect, slabScore } from '../tools/edge-sweep/score.mjs';
import { GATE_CLASSES, GATE_SCREENS, verdict } from '../tools/street-ext/gate.mjs';

const W = 240;
const H = 160;
/** A busy picture (art), with `fill(x, y)` painting over it. */
const pic = (fill = () => null) => {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      data.set(fill(x, y) || [(x * 7 + y * 13) % 200, (x * 3) % 150, (y * 5) % 120], i);
      data[i + 3] = 255;
    }
  }
  return { data, width: W, height: H };
};
const geo = { endX: 120, stripX1: 239, y0: 0, y1: H, ppw: 1 };
const OLIVE = [120, 110, 40];

describe('slabScore', () => {
  it('measures the backstop as it shows past the end, and an even block with no match inside', () => {
    const slab = (x, y) => (x >= 150 && x < 230 && y >= 80 && y < 140 ? OLIVE : null);
    const s = slabScore(pic(slab), pic().data, geo);
    assert.ok(s.back.w >= 76 && s.back.h >= 56, JSON.stringify(s.back));
    assert.equal(s.back.x0 >= 28 && s.back.x0 <= 32, true);
    assert.equal(slabDefect(s), true);
    assert.deepEqual(s.flat.rgb, OLIVE);
    assert.equal(s.flat.inside, 0);
  });

  it('lets a sliver of backstop by (it fills small gaps under the carried ground)', () => {
    const sliver = (x, y) => (x >= 150 && x < 230 && y >= 120 && y < 132 ? OLIVE : null);
    assert.equal(slabDefect(slabScore(pic(sliver), pic().data, geo)), false);
    assert.ok(SLAB_MIN_W >= 40 && SLAB_MIN_H >= 24);
  });

  it('finds the same even colour inside: a plain wall carrying on', () => {
    const wall = (x, y) => (y >= 80 ? OLIVE : null);
    const s = slabScore(pic(wall), pic(wall).data, geo);
    assert.equal(s.back.area, 0, 'nothing changes without the backstop');
    assert.ok(s.flat.inside >= s.flat.area, 'the wall stands inside too');
  });
});

describe('the gate weighs a slab (gate.mjs)', () => {
  it('fails a street whose backstop shows as a block, never one swept before the measure', () => {
    assert.ok(GATE_CLASSES.includes('slab'));
    const rec = { score: { rows: 100, streaks: 0, flat: 0, seam: 0, doubles: 0, bare: 0 } };
    const per = Object.fromEntries(GATE_SCREENS.map((sc) => [sc, { before: rec, after: rec }]));
    assert.equal(verdict(per).pass, true, 'no slab measure: as before');
    per['fhd-wide'] = { before: rec, after: { ...rec, slab: { back: { area: 12000, w: 200, h: 60, x0: 124, total: 12000 } } } };
    assert.deepEqual(verdict(per).fails, ['fhd-wide:slab']);
  });

  it('measures it in the sweep with the backstop hidden', () => {
    const src = readFileSync(join(import.meta.dirname, '..', 'tools/edge-sweep/sweep.mjs'), 'utf8');
    assert.match(src, /edgeSweepHideLabel\?\.\('street-ext-backstop', true\)/);
    assert.match(src, /ultra: \{ viewport: \{ width: 3440, height: 1323 \}/);
  });
});
