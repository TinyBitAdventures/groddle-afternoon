/**
 * EDGE SWEEP scoring (tools/edge-sweep/score.mjs; street extensions phase 2, lane ext2): the `bare`
 * class (rows past a street's end that are its plain sky where the street beside them has art) and
 * the per-screen known list the sweep's --check reads.
 * Run: node --test tests/edge-sweep-score.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { edgeDefects, knownFor, scoreEdge } from '../tools/edge-sweep/score.mjs';

/** A test picture: `paint(x, y)` gives [r, g, b] per pixel. */
function picture(width, height, paint) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [r, g, b] = paint(x, y);
    data.set([r, g, b, 255], (y * width + x) * 4);
  }
  return { data, width, height };
}

const SKY = (x, y) => [120, 170, 220 - Math.floor(y / 4)];
/** Art: a busy pattern no sky pixel matches. */
const ART = (x, y) => [60 + ((x * 7 + y * 3) % 40), 90 + ((x * 5) % 30), 40];

describe('edge sweep: bare', () => {
  const W = 400;
  const H = 200;
  const geo = { endX: 200, stripX1: 399, y0: 0, y1: H };
  const sky = picture(W, H, SKY).data;

  it('counts rows past the end that show only the sky while the street beside them has art', () => {
    const img = picture(W, H, (x, y) => (x < 200 || y < 100 ? (x < 200 ? ART(x, y) : SKY(x, y)) : ART(x, y)));
    const s = scoreEdge(img, { ...geo, sky });
    assert.equal(s.bare, 50, 'the top half past the end is bare sky beside art');
    assert.ok(edgeDefects(s).includes('bare'));
  });

  it('does not count sky past the end beside sky inside (open sky above the ground), nor art carried on', () => {
    const open = picture(W, H, (x, y) => (y < 100 ? SKY(x, y) : ART(x, y)));
    assert.equal(scoreEdge(open, { ...geo, sky }).bare, 0);
    const carried = picture(W, H, ART);
    assert.equal(scoreEdge(carried, { ...geo, sky }).bare, 0);
    assert.equal(scoreEdge(carried, geo).bare, 0, 'no sky shot: nothing counted');
  });
});

describe('edge sweep: known defects per screen', () => {
  it('adds a screen\'s own list to the screen-blind one', () => {
    const known = { streets: { A: ['flat'], B: { classes: ['seam'], why: 'cave wall' } }, screens: { austin: { A: ['bare'], C: ['doubles'] } } };
    assert.deepEqual(knownFor(known, 'austin'), { A: ['flat', 'bare'], B: ['seam'], C: ['doubles'] });
    assert.deepEqual(knownFor(known, 'phone'), { A: ['flat'], B: ['seam'] });
    assert.deepEqual(knownFor({ streets: {} }), {});
  });
});
