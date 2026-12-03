/**
 * The anti-aliasing audit's scores (issue #3; tools/art-aa/audit.py): a picture whose shapes leave a seam of
 * partial alpha where they meet (FFDec's plain renderer, the cheese) is `seamed`, one with hard 0/255 outlines
 * (the cubimals) is `aliased`, the same picture drawn whole (MSAA, Flash) is `clean`. Synthetic pictures, so
 * the test needs no art: two coloured halves of a disc, with and without the seam, with and without a soft rim.
 * Run: node --test tests/art-aa-audit.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const TOOLS = join(import.meta.dirname, '..', 'tools', 'art-aa');

const SCRIPT = `
import json, sys
sys.path.insert(0, ${JSON.stringify(TOOLS)})
import numpy as np
import audit

def disc(seam, soft):
    n = 120
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) + 0.5
    r = np.hypot(x - 60, y - 60)
    cover = np.clip(50 - r + 0.5, 0, 1) if soft else (r <= 50).astype(np.float32)
    a = np.zeros((n, n, 4), np.float32)
    left = x < 60 + (y - 60) * 0.37  # a slanted edge between the two colours
    a[..., 0] = np.where(left, 230, 60)
    a[..., 1] = np.where(left, 180, 90)
    a[..., 2] = np.where(left, 40, 200)
    a[..., 3] = 255 * cover
    if seam:  # each half covers the shared edge pixel only partly: about 190 left
        edge = np.abs(x - (60 + (y - 60) * 0.37)) < 0.75
        a[..., 3] = np.where(edge & (cover > 0.99), 190, a[..., 3])
    return a

out = {k: audit.score_rgba(disc(*v))['verdict'] for k, v in
       {'plain': (True, True), 'msaa': (False, True), 'hard': (False, False)}.items()}
out['tile'] = audit.score_rgba(np.full((64, 64, 4), 200, np.float32) * [1, 1, 1, 0] + [0, 0, 0, 255])['verdict']
print(json.dumps(out))
`;

describe('issue #3: the audit tells seams and missing anti-aliasing from clean art', () => {
  it('seamed, clean, aliased; a plain full tile has no outline, so it is not called aliased', () => {
    let out;
    try {
      out = JSON.parse(execFileSync('python3', ['-I', '-c', SCRIPT], { encoding: 'utf8' }));
    } catch (e) {
      if (e.code === 'ENOENT' || /No module named '(numpy|PIL)'/.test(String(e.stderr))) return; // no python3 + numpy here
      throw e;
    }
    assert.deepEqual(out, { plain: 'seamed', msaa: 'clean', hard: 'aliased', tile: null });
  });
});
