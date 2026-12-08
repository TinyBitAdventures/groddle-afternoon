/**
 * #1042 (a player, Switchback GLI4HC7IO2E1U31 at 3440 x 1323, M2 Max): a flat orange block over the floor
 * in the lower left of the view, near the right end with the Social drawer open. Not the extension:
 * the EDGE REACH slide (street-render parallaxSlideWidth, v0.90.0) moved the far cave layer `sky` about
 * 130 px right of Glitch's slide, so where the front ground row ends the far layer's ground piece no
 * longer covered and the street's sky gradient (its bottom colour FFB44A) showed through, ~132 x 40
 * world px. #969 on Pitika Parse was the same kind of hole. A far layer now takes only the share of
 * the reach js/edge-reach-caps.js gives it (measured by tools/edge-sweep/holes.mjs: the largest share
 * with no sky its Glitch position covered, at 1920, 2560 and 3440 wide, the drawer open and as the rail).
 * Run: node --test tests/edge-reach-caps-1042.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EDGE_REACH_CAPS, edgeReachCap } from '../public/js/edge-reach-caps.js?v=8088107e';
import { edgeMirrorWidths, parallaxLayerOffset, parallaxLayerReaches, parallaxSlideWidth } from '../public/js/street-render.js?v=166427d7';
import { holeScore } from '../tools/edge-sweep/score.mjs';

const root = join(import.meta.dirname, '..');
const SWITCHBACK = 'GLI4HC7IO2E1U31';
const street = (t) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${t}.json`), 'utf8'));

describe('#1042: the edge reach never uncovers sky a far layer covered on Glitch\'s slide', () => {
  // Switchback at 3440 x 1323 (scale 2.45): a 1404 px view, 160 px of reserve with the drawer open.
  const VIEW = 1404;
  const REACH = 160;
  const W = 6000;
  const cave = { w: street(SWITCHBACK).layers.find((l) => l.id === 'sky').w, far: true };

  it('caps Switchback\'s far cave layer', () => {
    assert.ok(parallaxLayerReaches(cave, W, VIEW), 'the far cave is a layer the reach moves');
    assert.ok(edgeReachCap(SWITCHBACK, 'sky') < 1);
    assert.equal(edgeReachCap(SWITCHBACK, 'no-such-layer'), 1);
    assert.equal(edgeReachCap('GLI32G3NUTD100I', 'sky'), 1, 'a street not listed takes the whole reach');
  });

  it('slides a capped layer only its share past Glitch\'s position', () => {
    const end = W - VIEW + REACH;
    const shift = (cap, cam = end) => parallaxLayerOffset({ ...cave, h: 700, reachCap: cap }, cam, 0, VIEW, 700, W, 700, Number.NaN, REACH).x - parallaxLayerOffset({ ...cave, h: 700 }, cam, 0, VIEW, 700, W, 700, Number.NaN, 0).x;
    assert.ok(shift(1) > 100, `the whole reach: ${shift(1).toFixed(0)} px right of Glitch's slide (the hole's 130)`);
    assert.equal(shift(0), 0, 'cap 0: Glitch\'s slide');
    // Past its own end (Glitch's end plus its share of the reach) every capped layer stands at its right
    // end; a share tells in the ease before that, as at Glitch's own end camera.
    const at = W - VIEW;
    assert.ok(shift(0.5, at) > 0 && shift(0.5, at) < shift(1, at), `${shift(0.5, at)} < ${shift(1, at)}`);
    assert.equal(parallaxSlideWidth({ ...cave, reachCap: 0 }, end, VIEW, W, REACH), W - VIEW);
    const capped = edgeReachCap(SWITCHBACK, 'sky');
    assert.ok(shift(capped) <= shift(1) * capped + 1e-6);
  });

  it('gives a capped far layer its edge mirror strip back on a street without an extension', () => {
    const open = edgeMirrorWidths({ layerW: cave.w, far: true, streetW: W, vpW: VIEW, maxInset: REACH });
    const capped = edgeMirrorWidths({ layerW: cave.w, far: true, reachCap: 0, streetW: W, vpW: VIEW, maxInset: REACH });
    assert.equal(open.right, 0, 'the reach meets the view\'s edge');
    assert.ok(capped.right > 0, 'Glitch\'s slide ends short: the strip fills it');
  });

  it('lists only real streets and far layers the reach moves, each share in 0..1', () => {
    for (const [tsid, layers] of Object.entries(EDGE_REACH_CAPS)) {
      const s = street(tsid);
      const W = s.bounds.r - s.bounds.l;
      const mid = s.layers.findIndex((l) => l.id === 'middleground');
      const midZ = s.layers[mid].z ?? mid;
      for (const [id, k] of Object.entries(layers)) {
        const i = s.layers.findIndex((l) => l.id === id);
        assert.ok(i >= 0, `${tsid} ${id}: no such layer`);
        const l = s.layers[i];
        assert.ok((l.z ?? i) < midZ && l.w < W, `${tsid} ${id}: not a far layer narrower than the street`);
        assert.ok(k >= 0 && k < 1, `${tsid} ${id}: ${k}`);
      }
    }
  });

  it('finds a hole: sky in the view as drawn, art on Glitch\'s slide, under the walk line', () => {
    const w = 240;
    const h = 160;
    const pic = (fill) => {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) data.set(fill(i % w, Math.floor(i / w)), i * 4);
      return { data, width: w, height: h };
    };
    const SKY = [255, 180, 74, 255];
    const ART = [90, 50, 30, 255];
    const sky = pic(() => SKY).data;
    const glitch = pic((x, y) => (y > 60 ? ART : SKY));
    // Switchback: the far cave layer runs out and the sky shows in a 120 x 60 block over the floor.
    const drawn = pic((x, y) => (y > 60 && !(x >= 40 && x < 160 && y >= 90 && y < 150) ? ART : SKY));
    const geo = { x0: 0, endX: 230, y0: 0, y1: h, ppw: 1, horizonY: 80, reach: 30 };
    const s = holeScore(drawn, glitch, sky, geo);
    assert.equal(s.holes.length, 1);
    assert.equal(s.holes[0].enclosed, true);
    assert.ok(s.area >= 120 * 60 * 0.9, JSON.stringify(s));
    assert.equal(holeScore(glitch, glitch, sky, geo).area, 0, 'Glitch\'s slide against itself');
    // A far hill's edge moving over open sky is no hole: it touches sky on Glitch's slide too.
    const hillG = pic((x, y) => (x < 120 && y < 60 && y > 20 ? ART : y > 60 ? ART : SKY));
    const hillA = pic((x, y) => (x < 80 && y < 60 && y > 20 ? ART : y > 60 ? ART : SKY));
    assert.equal(holeScore(hillA, hillG, sky, geo).area, 0);
    // A far forest moved: the gaps between its trunks move with it, opening as much sky as they close.
    const trunks = (shift) => pic((x, y) => (y > 60 && Math.floor((x + shift) / 40) % 2 === 0 ? ART : y > 140 ? ART : SKY));
    assert.equal(holeScore(trunks(20), trunks(0), sky, geo).area, 0, 'moved gaps are no hole');
  });
});
