/**
 * EDGE SWEEP scoring (tools/edge-sweep/score.mjs; street extensions phase 2, lane ext2): the `bare`
 * class (rows past a street's end that are its plain sky where the street beside them has art) and
 * the per-screen known list the sweep's --check reads.
 * Run: node --test tests/edge-sweep-score.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { FOREIGN_MIN, STEP_OK_MAX, edgeDefects, endClipX, foreignShare, knownFor, scoreEdge } from '../tools/edge-sweep/score.mjs';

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

describe('edge sweep: LEVEL RUN, a clump is not a step (lane ext6, v0.95)', () => {
  // Snowy bushes, roots and patch lobes past an extended end (Amerran Huddles, Lacier Landare, Tree
  // Mas): an edge that lines up with a shifted neighbour for a gap and bends away is no lip.
  const W = 400;
  const H = 300;
  const clump = (run) => picture(W, H, (x, y) => {
    const lip = x < 200 ? (x >= 200 - run ? 140 : 140 - (200 - run - x) * 2) : (x < 200 + run ? 162 : 162 + (x - 200 - run) * 2);
    return y < lip ? [120, 170, 210] : y < lip + 12 ? [70, 120, 40] : [120 + ((x * 3 + y * 7) % 20), 70, 40];
  });
  const geo = { endX: 200, stripX1: 399, y0: 0, y1: H, stepY0: 60, stepY1: 260 };
  it('scores no step where the edge is level for only a gap or two either side', () => {
    const img = clump(24);
    assert.ok(scoreEdge(img, { ...geo, stepLevel: 1 }).step >= 20, 'the join\'s neighbours alone read it as a step');
    const s = scoreEdge(img, geo);
    assert.equal(s.step, 0, JSON.stringify({ step: s.step, steps: s.steps }));
  });
  it('still scores a lip that runs on level either side (Hechey Track)', () => {
    const s = scoreEdge(clump(120), geo);
    assert.ok(Math.abs(s.step - 22) <= 2, JSON.stringify({ step: s.step }));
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

describe('foreign: colours past the end the street never had (Gregarious Towers, 2026-12-03)', () => {
  // A picture `w` x `h` (RGB) painted by fill(x, y) -> [r, g, b].
  const pic = (w, h, fill) => {
    const data = new Uint8Array(w * h * 3);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) data.set(fill(x, y), (y * w + x) * 3);
    return { width: w, height: h, data };
  };
  const brick = [120, 60, 50];
  const wall = [90, 90, 90];
  const sky = [120, 190, 235];
  const room = (x, y) => ((x + y) % 7 ? brick : wall);

  it('scores outdoor sky past the end of a room', () => {
    const before = pic(200, 200, room);
    const after = pic(200, 200, (x, y) => (x >= 100 && y < 120 ? sky : room(x, y)));
    const share = foreignShare(before, after, 100, { top: 0 });
    assert.ok(share >= 0.5, String(share));
    assert.ok(share >= FOREIGN_MIN);
  });

  it('does not score the street\'s own colours carried on, or the HUD band', () => {
    const before = pic(200, 200, room);
    assert.equal(foreignShare(before, pic(200, 200, room), 100, { top: 0 }), 0);
    const toast = pic(200, 200, (x, y) => (y < 40 ? sky : room(x, y)));
    assert.equal(foreignShare(before, toast, 100, { top: 40 }), 0);
    const lighter = pic(200, 200, (x, y) => (x >= 100 ? [130, 66, 55] : room(x, y)));
    assert.equal(foreignShare(before, lighter, 100, { top: 0 }), 0, 'a near shade is the same colour');
  });

  it('counts the street\'s colours at its other screens as its own (OWN COLOURS, ANY SCREEN, lane ext7)', () => {
    const moss = [70, 150, 60];
    const before = pic(200, 200, room);
    const after = pic(200, 200, (x, y) => (x >= 100 && y > 100 ? moss : room(x, y)));
    assert.ok(foreignShare(before, after, 100, { top: 0 }) >= FOREIGN_MIN, 'a bush from further back reads foreign on the narrow screen alone');
    const wider = pic(400, 200, (x, y) => (x < 60 ? moss : room(x, y)));
    assert.equal(foreignShare(before, after, 100, { top: 0, more: [wider] }), 0);
    const elsewhere = pic(400, 200, room);
    assert.ok(foreignShare(before, pic(200, 200, (x, y) => (x >= 100 && y < 120 ? sky : room(x, y))), 100, { top: 0, more: [elsewhere] }) >= 0.5, 'a colour no screen shows stays foreign');
  });

  it('reads the end picture where the sweep clipped it', () => {
    assert.equal(endClipX({ endCss: 678 }, 1000), 450);
    assert.equal(endClipX({ endCss: 1000 }, 1000), 0, 'an end at the view\'s edge: the whole view');
    assert.equal(endClipX({ endCss: 1500 }, 1920), Math.round(1920 * 0.45));
  });
});

/** An 8-bit greyscale PNG (tests/fixtures/edge-sweep) as RGBA, grey in each channel (the doubles check reads light only). */
function greyPng(path) {
  const buf = readFileSync(path);
  let pos = 8;
  let width = 0;
  let height = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const body = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      assert.equal(body[8], 8, 'bit depth 8');
      assert.equal(body[9], 0, 'greyscale');
    } else if (type === 'IDAT') idat.push(body);
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const px = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (width + 1)];
    for (let x = 0; x < width; x++) {
      const v = raw[y * (width + 1) + 1 + x];
      const a = x > 0 ? px[y * width + x - 1] : 0;
      const b = y > 0 ? px[(y - 1) * width + x] : 0;
      const c = x > 0 && y > 0 ? px[(y - 1) * width + x - 1] : 0;
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      px[y * width + x] = (v + pred) & 255;
    }
  }
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < px.length; i++) data.set([px[i], px[i], px[i], 255], i * 4);
  return { data, width, height };
}

describe('doubles over ground (Austin 2026-12-04): past an extension, only above the walk line', () => {
  const W = 400;
  const H = 300;
  /** Busy art above the walk line (no mirror match past the end), level strata below it (they match their mirror). */
  const art = picture(W, H, (x, y) => (y < 200 ? [60 + ((x * 13 + y * 7) % 90), 90 + ((x * 31 + y * 3) % 60), 40] : [100 + 40 * Math.sin(y / 3), 70 + 30 * Math.sin(y / 5), 40]));
  const geo = { endX: 200, stripX1: 399, y0: 0, y1: H };
  it('counts level ground carried on below the walk line as doubles without an extension, not with one', () => {
    const plain = scoreEdge(art, geo);
    assert.ok(plain.doubles >= 3, `strata match their mirror (${plain.doubles})`);
    const ext = scoreEdge(art, { ...geo, ext: true, groundY: 200 });
    assert.equal(ext.doubles, 0);
    assert.equal(ext.overGround, true);
    assert.equal(scoreEdge(art, { ...geo, ext: false, groundY: 200 }).doubles, plain.doubles, 'no extension drawn: every block counts');
  });
  it('still counts a thing standing twice above the walk line', () => {
    const twice = picture(W, H, (x, y) => {
      const m = x >= 200 ? 400 - x : x;
      return y < 200 ? [60 + ((m * 13 + y * 7) % 90), 90 + ((m * 31 + y * 3) % 60), 40] : [90, 70, 40];
    });
    assert.ok(scoreEdge(twice, { ...geo, ext: true, groundY: 200 }).doubles >= 3);
  });
  it('LEVEL ART (lane ext6): art level across above the walk line (a plaster wall\'s trim, savanna grass bands) is no double', () => {
    // Bands level across above the walk line: each block matches its mirror and itself moved along.
    const bands = picture(W, H, (x, y) => (y < 200 ? [100 + 50 * Math.sin(y / 4), 90 + 40 * Math.sin(y / 7), 60] : [90, 70, 40]));
    const g = { ...geo, ext: true, groundY: 200 };
    assert.ok(scoreEdge(bands, { ...g, doublesLevel: false }).doubles >= 3, 'they match their mirror');
    assert.equal(scoreEdge(bands, g).doubles, 0);
    assert.ok(scoreEdge(bands, geo).doubles >= 3, 'no extension drawn (the old edge): counted as before');
  });
  // The call sheet's examples (lane ext3, 2026-12-04): the sweep's end pictures, grey, cropped round the end.
  const fx = JSON.parse(readFileSync(new URL('./fixtures/edge-sweep/doubles.json', import.meta.url), 'utf8'));
  for (const [name, f] of Object.entries(fx)) {
    it(`${f.label} at ${f.screen}: ${name === 'greedy-theatre-fhd' ? 'still doubles (its curtain stands twice above the walk line)' : 'ground below the walk line no longer counts'}`, () => {
      const img = greyPng(new URL(`./fixtures/edge-sweep/${name}.png`, import.meta.url));
      const g = { endX: f.endX, stripX1: f.width - 1, y0: 0, y1: f.height };
      const all = scoreEdge(img, g);
      // DOUBLES OVER GROUND alone (LEVEL ART, below, off).
      const over = scoreEdge(img, { ...g, ext: true, groundY: f.groundY, doublesLevel: false });
      assert.ok(all.doubles >= 3, `without the rule: ${all.doubles} doubles`);
      if (name === 'greedy-theatre-fhd') {
        assert.ok(over.doubles >= 3, `over the walk line: ${over.doubles}`);
        // LEVEL ART (lane ext6): what stood twice there is its brick wall carried on, courses level across.
        const level = scoreEdge(img, { ...g, ext: true, groundY: f.groundY });
        assert.ok(level.doubles < 3, `level brick courses: ${level.doubles}`);
      }
      else assert.ok(over.doubles < 3, `over the walk line: ${over.doubles}`);
    });
  }
});

describe('small steps at a clean end (Austin 2026-12-04): 8 to 15 px is no seam', () => {
  const base = { rows: 650, streaks: 0, flat: 0, seam: 12, step: 12, steps: 1, doubles: 0, bare: 0 };
  it('accepts a step of 8 to STEP_OK_MAX px with no hard edge run and nothing else wrong', () => {
    assert.equal(STEP_OK_MAX, 15);
    for (const step of [8, 12, 15]) assert.deepEqual(edgeDefects({ ...base, step }), []);
  });
  it('still a seam: a bigger step, a hard edge run, or the end wrong another way', () => {
    assert.deepEqual(edgeDefects({ ...base, step: 16 }), ['seam']);
    assert.deepEqual(edgeDefects({ ...base, seam: 60 }), ['seam']);
    assert.deepEqual(edgeDefects({ ...base, doubles: 4 }), ['seam', 'doubles']);
    assert.deepEqual(edgeDefects({ ...base, bare: 30 }), ['seam', 'bare']);
  });
  // The call sheet's examples (the sweep's scores of their ends after the extension).
  const examples = [
    ['Chueo Vegae fhd-wide', { rows: 475, streaks: 0, flat: 0, seam: 10, step: 13, steps: 1, doubles: 0, bare: 21 }, []],
    ['Chettia Churns austin', { rows: 650, streaks: 0, flat: 0, seam: 6, step: 9, steps: 2, doubles: 0, bare: 6 }, []],
    ['Oktyabrya austin', { rows: 650, streaks: 0, flat: 0, seam: 12, step: 12, steps: 1, doubles: 0, bare: 0 }, []],
    ['Kazaka Boviss austin', { rows: 650, streaks: 0, flat: 0, seam: 42, step: 12, steps: 2, doubles: 0, bare: 0 }, []],
    ['Kattil Natron austin', { rows: 650, streaks: 0, flat: 0, seam: 16, step: 12, steps: 1, doubles: 0, bare: 7 }, []],
    ['Mira Mesh austin (doubles too: not clean)', { rows: 650, streaks: 0, flat: 7, seam: 12, step: 13, steps: 1, doubles: 4, bare: 0 }, ['seam', 'doubles']],
  ];
  for (const [name, score, want] of examples) it(name, () => assert.deepEqual(edgeDefects(score), want));
});
