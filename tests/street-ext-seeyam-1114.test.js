/**
 * #1114 (Seeyam Far's right end, Social drawer folded to its rail): a hard vertical seam at the end.
 * The street's front layer (T_1309822669315) is open air over its ground at the end, so the far cliff
 * layers show there; its extension copied cliff faces from 600 px back (heights_face_1 and the rest)
 * that stood past the end in front of those far cliffs, lighter, and met them in a straight line at
 * the end. The gate had passed the file on the four drawer-open screens only (no rail record).
 * Now: a hand file (tools/street-ext/hand/GIFJ9M178082JAO.json) holding the REPAIR build, with no
 * backstop (its soft edge dulled the far cliffs' sky gap past the end in pale columns at 1000 x 650),
 * swept and passed at all five gate screens, the rail too.
 * Run: node --test tests/street-ext-seeyam-1114.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SEAM_NEAR, decoBox, fileHash, readGate, spriteAlpha, straddleKeep } from '../tools/street-ext/build.mjs';
import { GATE_SCREENS } from '../tools/street-ext/gate.mjs';

const root = join(import.meta.dirname, '..');
const SEEYAM = 'GIFJ9M178082JAO';
const FRONT = 'T_1309822669315';
const text = readFileSync(join(root, 'public/assets/street-ext', `${SEEYAM}.json`), 'utf8');
const ext = JSON.parse(text);
const street = JSON.parse(readFileSync(join(root, 'public/assets/streets', `${SEEYAM}.json`), 'utf8'));
const index = JSON.parse(readFileSync(join(root, 'public/assets/street-ext/index.json'), 'utf8'));

describe('#1114: Seeyam Far ends without a seam', () => {
  it('ships its extension', () => {
    assert.equal(index.streets[SEEYAM], 1);
    assert.ok(ext.right.layers[FRONT].length > 0, 'its ground still carries on past the end');
  });

  it('carries no copy that stands as a straight wall at the end where the end itself is open', () => {
    // The builder's own reader (STRADDLE with NEAR STRADDLE, from the sprites' alpha): a copy whose
    // art stands at the join over a run of rows the end's own front art leaves open goes.
    const layer = street.layers.find((l) => l.id === FRONT);
    const own = layer.decos.map((deco, index) => ({ deco, index, at: { x: deco.x, y: deco.y }, box: decoBox(deco, { x: deco.x, y: deco.y }) }));
    const copies = ext.right.layers[FRONT].map((deco, index) => {
      const at = { x: deco.x, y: deco.y };
      return { p: { deco, index, at, box: decoBox(deco, at) }, x: at.x, y: at.y, z: deco.z };
    });
    const kept = straddleKeep(copies, own, layer.w, spriteAlpha, null, SEAM_NEAR);
    const walls = copies.filter((c) => !kept.includes(c)).map((c) => `${c.p.deco.sprite}@${c.p.deco.x},${c.p.deco.y}`);
    assert.deepEqual(walls, [], 'copies that meet the far cliffs in a straight line at the end');
  });

  it('draws no backstop over the far cliffs\' sky gap past the end', () => {
    assert.deepEqual(ext.right.backstop, []);
  });

  it('passed the edge sweep at every gate screen, the Social rail too, as this very file', () => {
    const g = readGate().streets[SEEYAM];
    assert.equal(g.file, fileHash(text));
    assert.equal(g.pass, true);
    for (const sc of GATE_SCREENS) {
      assert.ok(g.screens[sc] && !g.screens[sc].missing, `swept at ${sc}`);
      assert.deepEqual(g.screens[sc].after, [], `nothing wrong past the end at ${sc}`);
    }
  });
});
