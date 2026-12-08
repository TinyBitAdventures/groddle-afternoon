/**
 * Embedded bitmaps drawn sharp (tools/swf-bitmaps, lane sharpart 2026-12-08: "the artwork in this
 * picture is a bit blurry"). The Painting's portrait is a 51 x 70 JPEG in its SWF; the 3x render blew
 * it up nearest-neighbour into 3 x 3 blocks, which the game then scaled again. The renderers now draw
 * every bitmap they would magnify from a copy resampled once to its drawn size (the FLA's lossless
 * pixels where the SWF holds a JPEG), and sweep.py --check holds every style, icon and sheet to it.
 * Run: node --test tests/swf-bitmaps.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { python311 } from './python311.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tool = join(root, 'tools/swf-bitmaps');
const items = join(homedir(), 'Documents/glitch-audit/glitch-items');
const painting = join(items, 'furniture/furniture_base/furniture_painting/furniture_painting.swf');
const noItems = !existsSync(painting) && 'needs glitch-items';
const noPython = !existsSync(python311) && 'needs python3.11';

const py = (code, ...args) => JSON.parse(execFileSync(python311, ['-I', '-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(tool)}); import bitmaps\n${code}`, ...args], { encoding: 'utf8', timeout: 120000 }));

describe('the Painting portrait', () => {
  it('is a 51 x 70 JPEG drawn about 2.9x its pixels at zoom 3, never smoothed', { skip: noItems || noPython }, () => {
    const [b] = py('print(json.dumps(bitmaps.scan(sys.argv[1], 3)))', painting);
    assert.deepEqual([b.w, b.h, b.kind, b.smooth], [51, 70, 'jpeg', false]);
    assert.ok(b.mag > 2.9 && b.mag < 2.95, `mag ${b.mag}`);
    assert.deepEqual([Math.round(b.drawn_w), Math.round(b.drawn_h)], [50, 68]);
  });

  it('prepares to its drawn size from the FLA lossless copy, drawn 1:1 at zoom 3', { skip: noItems || noPython }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'swfbm-'));
    try {
      const out = join(dir, 'p.swf');
      const r = py('rows = bitmaps.prepare(sys.argv[1], sys.argv[2], 3)\nprint(json.dumps({"rows": rows, "after": bitmaps.scan(sys.argv[2], 3)}))', painting, out);
      assert.deepEqual(r.rows, [{ id: 1, w: 51, h: 70, W: 149, H: 205, source: 'fla' }]);
      const [b] = r.after;
      assert.deepEqual([b.w, b.h, b.kind], [149, 205, 'lossless']);
      assert.ok(b.mag > 0.99 && b.mag <= 1.01, `drawn at ${b.mag}x its pixels`);
      // The picture's place is unchanged: same drawn size on the stage.
      assert.deepEqual([Math.round(b.drawn_w), Math.round(b.drawn_h)], [50, 68]);
      // A SWF with nothing to prepare is copied as is (nothing to do at zoom 1).
      assert.deepEqual(py('print(json.dumps(bitmaps.prepare(sys.argv[1], sys.argv[2], 1)))', painting, join(dir, 'z1.swf')), []);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('ships without nearest-neighbour blocks in the portrait', { skip: noPython }, () => {
    // Share of 3 x 3 cells whose nine pixels are one colour, inside the portrait, on the worst grid
    // phase (the nearest-neighbour render of v0.99.0: 15%; resampled once: under 1%).
    const share = py(`from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
x0, y0, x1, y1 = 45, 45, 180, 240
best = 0
for ox in range(3):
    for oy in range(3):
        n = same = 0
        for y in range(y0 + oy, y1 - 3, 3):
            for x in range(x0 + ox, x1 - 3, 3):
                px = {im.getpixel((x + i, y + j)) for i in range(3) for j in range(3)}
                n += 1
                same += len(px) == 1
        best = max(best, same / n)
print(json.dumps(best))`, join(root, 'public/assets/sprites/furniture/furniture_painting@3x.webp'));
    assert.ok(share < 0.05, `${(share * 100).toFixed(1)}% of the portrait is flat 3 x 3 blocks`);
  });
});

describe('MATRIX records', () => {
  it('round-trip through write_matrix and read_matrix', { skip: noPython }, () => {
    const cases = [[1, 0, 0, 1, 0, 0], [0.336, 0, 0, 0.3412, -1020, 700], [0.05, 0.0125, -0.0125, 0.05, 31, -9], [2.5, 0, 0, -1.25, 0, 12000]];
    const back = py(`out = []
for m in json.loads(sys.argv[1]):
    b = bitmaps.write_matrix(*m)
    out.append(list(bitmaps.read_matrix(bitmaps.Bits(b, 0))))
print(json.dumps(out))`, JSON.stringify(cases));
    for (let i = 0; i < cases.length; i++) {
      cases[i].forEach((v, k) => assert.ok(Math.abs(back[i][k] - v) < 1e-4, `case ${i} field ${k}: ${back[i][k]} vs ${v}`));
    }
  });
});

describe('every renderer', () => {
  it('prepares bitmaps before FFDec draws them', () => {
    const src = (p) => readFileSync(join(root, p), 'utf8');
    assert.match(src('tools/furniture-upgrades/render.py'), /bitmaps\.prepare\(os\.path\.join\(src_dir, name\), os\.path\.join\(src_dir, name\), ZOOM, origin=src\)/);
    assert.match(src('tools/icon-hires/hires.py'), /jobs = \[\(i, \{\*\*j, 'swf': sharp_swf\(i, j\)\}\) for i, j in jobs\]/);
    assert.match(src('tools/vector-sprites/build.mjs'), /const bm = sharpBitmaps\(source, zoom, job\.sprite, swf\);/);
  });

  it('sweep.py --check: no style, icon or sheet draws a bitmap through a needless second resample', { skip: noItems || (!existsSync('/usr/bin/python3') && 'needs python3'), timeout: 600000 }, () => {
    const out = execFileSync('python3', ['-I', join(tool, 'sweep.py'), '--check'], { encoding: 'utf8', timeout: 600000 });
    assert.match(out, /: ok$/m);
  });

  it('sweep.json lists the Painting as prepared', () => {
    const sweep = JSON.parse(readFileSync(join(tool, 'sweep.json'), 'utf8'));
    const row = sweep.rows.find((r) => r.key === 'stills:assets/sprites/furniture/furniture_painting.webp');
    assert.ok(row, 'the Painting still is swept');
    assert.equal(row.prepared, true);
    assert.deepEqual([row.bitmaps[0].w, row.bitmaps[0].h], [51, 70]);
    assert.equal(sweep.counts.prepared, sweep.counts.outputs);
  });
});
