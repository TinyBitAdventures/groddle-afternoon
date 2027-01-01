/**
 * I1608: Mental Space's shadow (box_blur_1) is as soft as Flash drew it. Its SWF puts a 75 px blur, three
 * passes, on a black box; FFDec drew that blur at a third of the size, so tools/deco-pipeline/build.py now
 * draws a deco's own blur itself. Run: node --test tests/deco-own-blur-i1608.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { python311 } from './python311.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const skip = !existsSync(python311) && 'needs python3.11';
const run = (code) => JSON.parse(execFileSync(python311, ['-I', '-c', `import sys, json, struct, os, tempfile
sys.dont_write_bytecode = True
sys.path.insert(0, ${JSON.stringify(`${root}tools/deco-pipeline`)})
import build, numpy as np
from PIL import Image
${code}`], { encoding: 'utf8', timeout: 60000 }));

/** box_blur_1's own placement: the box at 102, 102, scaled 2.31 x 2.09, BlurFilter 75 x 75, quality 3. */
const PLACE = '060101000200cd27c5217f631fe1fe00' + '0101' + '00004b00'.repeat(2) + '18';
const SWF = `
def swf(path, tags):
    body = b'\\x08\\x00' + b'\\x00\\x18\\x01\\x00'
    for code, data in tags:
        body += struct.pack('<HI', (code << 6) | 0x3f, len(data)) + data
    open(path, 'wb').write(b'FWS\\x0a' + struct.pack('<I', len(body) + 8) + body)
    return path
d = tempfile.mkdtemp()
place = bytes.fromhex('${PLACE}')
plain = bytes.fromhex('0602000200') + b'\\x00'
`;

describe('a deco\'s own blur is as wide as Flash\'s (I1608)', () => {
  it('the shipped shadow fades over Flash\'s 37.5 px, from a box edge at 102', { skip }, () => {
    const r = run(`
a = np.asarray(Image.open(${JSON.stringify(`${root}public/assets/decos/groddle/box_blur_1.webp`)}).convert('RGBA'), float)[..., 3]
def fade(line):
    half = line[:len(line) // 2] / line.max()
    g = np.diff(half); x = np.arange(len(g)) + 1; m = (g * x).sum() / g.sum()
    return [m / 2, ((g * (x - m) ** 2).sum() / g.sum()) ** .5 / 2]
print(json.dumps([list(a.shape), fade(a[a.shape[0] // 2]), fade(a[:, a.shape[1] // 2])]))`);
    assert.deepEqual(r[0], [1266, 1354]);
    for (const [edge, spread] of r.slice(1)) {
      assert.ok(Math.abs(edge - 102) < 0.6, `edge ${edge}`);
      assert.ok(Math.abs(spread - 37.5) < 0.8, `spread ${spread}`);
    }
    const row = JSON.parse(readFileSync(`${root}tools/deco-pipeline/plan.json`, 'utf8')).decos.find((d) => d.name === 'box_blur_1');
    assert.deepEqual([row.mode, row.blur], ['swf', [[75, 75, 3]]]);
  });

  it('box_blur: each pass is a centred box of that width, part pixels counted', { skip }, () => {
    const r = run(`
a = np.zeros((1, 61, 1)); a[0, 30, 0] = 1
out = []
for w, p in ((5, 1), (7.5, 1), (7.5, 3), (1, 3)):
    b = build.box_blur(a, w, p, 1)[0, :, 0]; x = np.arange(61) - 30
    out.append([b.sum(), (b * x).sum(), (b * x * x).sum(), float(b.max())])
print(json.dumps(out))`);
    for (const [sum, mean] of r) { assert.ok(Math.abs(sum - 1) < 1e-9); assert.ok(Math.abs(mean) < 1e-9); }
    assert.ok(Math.abs(r[0][2] - 2) < 1e-9, 'five wide');
    assert.ok(Math.abs(r[2][2] - 3 * r[1][2]) < 1e-9, 'three passes, three times the variance');
    assert.equal(r[3][3], 1, 'one wide changes nothing');
  });

  it('a blurred child is taken out on its own, without its filter; what it can\'t take apart is left to FFDec', { skip }, () => {
    const r = run(`${SWF}
T = build.swfinfo.tags
def layers(name, tags):
    p = swf(os.path.join(d, name + '.swf'), tags + [(1, b''), (0, b'')])
    return p, build.blur_layers(name, p)
p, both = layers('both', [(26, plain), (70, place)])
files = build.layer_swfs('both', p, both, d)
seen = []
for f in files:
    b, _ = build.swfinfo.swf_body(f)
    seen.append([[c, build.place_filters(b, q)['blurs'] if c == 70 else None] for c, q, n in T(b, build.swfinfo.rect_len(b) + 4, len(b)) if c in (26, 70)])
masked = bytes([place[0] | 0x40]) + place[1:16] + b'\\x03\\x00' + place[16:]
child = struct.pack('<HH', 9, 1) + struct.pack('<HI', (70 << 6) | 0x3f, len(place)) + place + b'\\x40\\x00\\x00\\x00'
print(json.dumps([[b for _, b in both], seen, layers('plain', [(26, plain)])[1], layers('masked', [(70, masked)])[1], layers('inside', [(39, child), (26, plain)])[1], build.blur_pad(both)]))
import shutil; shutil.rmtree(d)`);
    assert.deepEqual(r[0], [[75, 75, 3], null], 'back to front by depth');
    assert.deepEqual(r[1], [[[70, []]], [[26, null]]], 'one child a layer, its blur gone');
    assert.deepEqual(r.slice(2, 5), [null, null, null]);
    assert.deepEqual(r[5], [115, 115]);
  });
});
