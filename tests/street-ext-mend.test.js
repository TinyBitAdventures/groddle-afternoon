/**
 * STREET EXTENSIONS MEND (lane ext6, v0.95): the streets left over after the REPAIR rules
 * (tools/street-ext/mend.json) are rebuilt with them and STRADDLE COLOUR: a copy cut at the end against
 * the end's own art in another colour stood as a straight wall (the Enchanted streets' bark wall, Magha
 * Pleat). Every street not listed keeps its bytes.
 * Run: node --test tests/street-ext-mend.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MEND_VERSION, buildExtension, decoBox, extensionFile, readCut, readMend, readRepair, straddleKeep } from '../tools/street-ext/build.mjs';

const root = join(import.meta.dirname, '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const manifest = new Set(json('public/assets/decos/manifest.json'));
const street = (tsid) => json(`public/assets/streets/${tsid}.json`);
const MAGHA_PLEAT = 'GUVNMB7AOOS28EK';
const HECHEY = 'GLI2V0UN7RD1T2J';

const piece = (sprite, x, y, w, h, z, index) => {
  const deco = { sprite, x, y, w, h, z };
  return { deco, index, at: { x, y }, box: decoBox(deco, { x, y }) };
};
const RGB = { rock: [128, 128, 128], grey_rock: [134, 126, 130], boulder: [140, 90, 40], moss: [60, 120, 50] };
const solid = () => null;
const colourOf = (sprite) => ({ w: 1, h: 1, data: Uint8Array.from(RGB[sprite]) });

describe('MEND: STRADDLE COLOUR', () => {
  // The end's own rock runs to the end (lw 1200); a boulder's copy reaches back over it, cut at the clip.
  const rock = piece('rock', 900, 1000, 600, 400, 1, 0);
  const boulder = piece('boulder', 700, 1000, 300, 400, 2, 1);
  const copies = [{ p: boulder, x: 1250, y: 1000, z: 2 }];

  it('drops a copy cut at the end against the end\'s own art in another colour', () => {
    assert.equal(straddleKeep(copies, [rock, boulder], 1200, solid).length, 1, 'STRADDLE alone: the end is solid there, the copy stays');
    assert.equal(straddleKeep(copies, [rock, boulder], 1200, solid, colourOf).length, 0, 'mended: its cut stood as a wall of another colour');
  });

  it('keeps it where the colours read on, or where the layer\'s own art hangs over the clip', () => {
    const grey = piece('grey_rock', 700, 1000, 300, 400, 2, 1);
    assert.equal(straddleKeep([{ p: grey, x: 1250, y: 1000, z: 2 }], [rock, grey], 1200, solid, colourOf).length, 1);
    const moss = piece('moss', 1200, 1000, 120, 400, 3, 2);
    assert.equal(straddleKeep(copies, [rock, boulder, moss], 1200, solid, colourOf).length, 1, 'the own moss over the clip hides the cut');
  });

  it('takes Magha Pleat\'s bark wall copies off its dark end (seam over the whole height at 1000 x 650)', () => {
    const s = street(MAGHA_PLEAT);
    const bark = s.layers.find((l) => l.id === 'T_ench_bark');
    const cut = (e) => (e.right.layers.T_ench_bark || []).filter((d) => d.sprite === 'tree_background_tile_01a_et1' && decoBox(d, d).x0 < bark.w - 2).length;
    assert.ok(cut(buildExtension(s, { available: manifest, repair: true })) > 0, 'repaired: bark tiles cut at the end');
    const mended = buildExtension(s, { available: manifest, mend: true });
    assert.equal(cut(mended), 0);
    assert.equal(mended.mend, MEND_VERSION);
    assert.ok(mended.repair, 'mend carries the repair rules');
  });
});

describe('MEND list', () => {
  it('says so only in a listed street\'s file; every other street keeps its bytes', () => {
    const listed = readMend();
    for (const tsid of [...listed].slice(0, 12)) assert.equal(JSON.parse(extensionFile(tsid, manifest)).mend, MEND_VERSION, tsid);
    assert.ok(!listed.has(HECHEY));
    assert.equal(extensionFile(HECHEY, manifest), extensionFile(HECHEY, manifest, readRepair(), readCut(), new Set()));
    assert.equal(JSON.parse(extensionFile(HECHEY, manifest)).mend, undefined);
  });
});
