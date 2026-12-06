/**
 * STREET EXTENSIONS SEAM (lane ext7, v0.96): the streets still failing the edge sweep with a seam at the
 * join after the MEND rules (tools/street-ext/seam.json) are rebuilt with them, NEAR STRADDLE (a copy
 * whose own edge stands just past the end is read like one cut at it) and SEAM JOIN (the shift also
 * weighs how alike the art is either side of the join). Every street not listed keeps its bytes.
 * Run: node --test tests/street-ext-seam.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MEND_VERSION, SEAM_NEAR, SEAM_VERSION, chooseShift, decoBox, extensionFile, joinLikeness, readCut, readMend, readRepair, readSeam, straddleKeep } from '../tools/street-ext/build.mjs';

const root = join(import.meta.dirname, '..');
const manifest = new Set(JSON.parse(readFileSync(join(root, 'public/assets/decos/manifest.json'), 'utf8')));
const HECHEY = 'GLI2V0UN7RD1T2J';

const piece = (sprite, x, y, w, h, z, index) => {
  const deco = { sprite, x, y, w, h, z };
  return { deco, index, at: { x, y }, box: decoBox(deco, { x, y }) };
};
const solid = () => null;

describe('SEAM: NEAR STRADDLE', () => {
  // The end's own ground runs to the end (lw 1200) low down; over it the end is open sky. A cliff's copy
  // stands 10 px past the end, its own straight side against that sky.
  const ground = piece('ground', 900, 1000, 600, 100, 1, 0);
  const cliff = piece('cliff', 700, 1000, 200, 500, 2, 1);
  const copies = [{ p: cliff, x: 1310, y: 1000, z: 2 }];

  it('reads a copy whose edge stands within SEAM_NEAR px past the end', () => {
    assert.equal(straddleKeep(copies, [ground, cliff], 1200, solid).length, 1, 'STRADDLE alone reads only copies cut at the end');
    assert.equal(straddleKeep(copies, [ground, cliff], 1200, solid, null, SEAM_NEAR).length, 0, 'its straight side at the join stood against the open sky');
  });

  it('leaves one standing further on, and one beside the end\'s own art there', () => {
    assert.equal(straddleKeep([{ p: cliff, x: 1300 + SEAM_NEAR + 20, y: 1000, z: 2 }], [ground, cliff], 1200, solid, null, SEAM_NEAR).length, 1);
    const wall = piece('wall', 1100, 1000, 200, 500, 1, 2);
    assert.equal(straddleKeep(copies, [ground, wall, cliff], 1200, solid, null, SEAM_NEAR).length, 1, 'the end has a wall at that height: no open run');
  });
});

describe('SEAM: SEAM JOIN', () => {
  // A bank that ends with grass over dirt; 700 px back the same, 900 px back only dirt.
  const bank = [piece('grass', 1150, 900, 100, 100, 1, 0), piece('dirt', 1150, 1000, 100, 100, 1, 1), piece('grass', 455, 900, 100, 100, 1, 2), piece('dirt', 455, 1000, 100, 100, 1, 3), piece('dirt', 255, 1000, 100, 200, 1, 4)];

  it('reads how alike the art is across the join, row by row', () => {
    assert.equal(joinLikeness(bank, 1200, 700, 0, 950, solid), 1);
    assert.ok(joinLikeness(bank, 1200, 900, 0, 950, solid) < 0.6);
  });

  it('weighs it in the shift', () => {
    const plain = chooseShift({ W: 1200, gy: 950 });
    const alike = chooseShift({ W: 1200, gy: 950, artJoin: (P) => (P === 700 ? 1 : 0) });
    assert.equal(plain.shift, 600);
    assert.equal(alike.shift, 700);
  });
});

describe('SEAM list', () => {
  it('says so only in a listed street\'s file, with the MEND rules; every other street keeps its bytes', () => {
    const listed = readSeam();
    assert.ok(listed.size > 0);
    for (const tsid of [...listed].slice(0, 6)) {
      const ext = JSON.parse(extensionFile(tsid, manifest));
      assert.equal(ext.seam, SEAM_VERSION, tsid);
      assert.equal(ext.mend, MEND_VERSION, tsid);
    }
    assert.ok(!listed.has(HECHEY));
    assert.equal(extensionFile(HECHEY, manifest), extensionFile(HECHEY, manifest, readRepair(), readCut(), readMend(), new Set()));
  });
});
