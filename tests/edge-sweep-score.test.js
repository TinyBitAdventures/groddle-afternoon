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

describe('edge sweep: a step at the join is a seam', () => {
  const W = 400;
  const H = 300;
  const geo = { endX: 200, stripX1: 399, y0: 0, y1: H };
  /** Ground bands: a lip at `lip`, soil below it, with a little texture. */
  const ground = (lip) => (x, y) => (y < lip ? [120, 170, 210] : y < lip + 12 ? [70, 120, 40] : [120 + ((x * 3 + y * 7) % 20), 70, 40]);

  it('scores Hechey Track\'s kind of join: the lip and soil 22 px lower past the end', () => {
    const img = picture(W, H, (x, y) => (x < 200 ? ground(140)(x, y) : ground(162)(x, y)));
    const s = scoreEdge(img, { ...geo, stepY0: 60, stepY1: 260 });
    assert.equal(scoreEdge(img, { ...geo, stepY0: 0, stepY1: 100 }).steps, 0, 'only round the ground is a step looked for');
    assert.ok(s.steps >= 1 && Math.abs(s.step - 22) <= 2, JSON.stringify({ step: s.step, steps: s.steps }));
    assert.ok(edgeDefects(s).includes('seam'));
  });

  it('does not score ground that carries on level', () => {
    const s = scoreEdge(picture(W, H, ground(140)), geo);
    assert.equal(s.steps, 0);
    assert.ok(!edgeDefects(s).includes('seam'));
  });
});

describe('edge sweep: a slope is not a step', () => {
  it('lets a slanted edge past the end be (a grass patch, a sloping lip)', () => {
    const W = 400;
    const H = 300;
    const img = picture(W, H, (x, y) => {
      const lip = x < 200 ? 140 : 140 + (x - 200) * 1.5;
      return y < lip ? [120, 170, 210] : y < lip + 12 ? [70, 120, 40] : [120 + ((x * 3 + y * 7) % 20), 70, 40];
    });
    const s = scoreEdge(img, { endX: 200, stripX1: 399, y0: 0, y1: H, stepY0: 60, stepY1: 260 });
    assert.equal(s.steps, 0, JSON.stringify({ step: s.step, steps: s.steps }));
  });
});
