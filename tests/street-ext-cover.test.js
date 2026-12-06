/**
 * STREET EXTENSIONS COVER ALPHA (lane ext7, v0.96): for the streets in tools/street-ext/cover.json, COVER
 * (a copy goes when the street hides it under pieces in front that do not come along) reads the art's
 * solid px, not the boxes. A tree that is never copied stands in a big, mostly open box: COVER read it
 * as hiding the earth behind it, and Indulcet Fames lost its window's dirt, mounds and bushes (past the
 * end the far layer's own edge stood against the sky). BACKSTOP OPEN (tools/street-ext/open.json): no
 * backstop under an end that is open under its ground line (Room 16's void stood as a brown block).
 * Every street not listed keeps its bytes.
 * Run: node --test tests/street-ext-cover.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COVER_ALPHA_VERSION, OPEN_END_SHARE, OPEN_END_VERSION, coverKeep, decoBox, endSolidShare, extensionFile, readCover, readCut, readMend, readOpen, readRepair, readSeam, solidCoveredShare } from '../tools/street-ext/build.mjs';

const root = join(import.meta.dirname, '..');
const manifest = new Set(JSON.parse(readFileSync(join(root, 'public/assets/decos/manifest.json'), 'utf8')));
const HECHEY = 'GLI2V0UN7RD1T2J';
const INDULCET = 'GA5GNCQ4T3137M7';
const ROOM_16 = 'GTJ11V9DK812UNL';

const piece = (sprite, x, y, w, h, z, index) => {
  const deco = { sprite, x, y, w, h, z };
  return { deco, index, at: { x, y }, box: decoBox(deco, { x, y }) };
};
// A 10 x 10 mask: the trunk is the middle column, the slab and the dirt are solid.
const mask = (on) => ({ w: 10, h: 10, data: Uint8Array.from({ length: 100 }, (_, i) => (on(i % 10, Math.floor(i / 10)) ? 1 : 0)) });
const ALPHA = { dirt: mask(() => true), tree: mask((u) => u === 5), slab: mask(() => true) };
const alphaOf = (sprite) => ALPHA[sprite] || null;

describe('COVER ALPHA', () => {
  // The end at 1000; the dirt (300 to 900) copied 500 px on, so its part from 500 shows; a tree in front
  // of that part (box 500 to 900, 400 to 1000), never copied.
  const dirt = piece('dirt', 600, 1000, 600, 100, 1, 0);
  const tree = piece('tree', 700, 1000, 400, 600, 2, 1);
  const copies = [{ p: dirt, x: 1100, y: 1000, z: 1 }];

  it('reads the share of a piece\'s solid px under solid px in front', () => {
    const shows = { ...dirt.box, x0: 500 };
    assert.ok(solidCoveredShare(dirt, shows, [tree], alphaOf) <= 0.15, 'the trunk hides a tenth of it');
    const slab = piece('slab', 700, 1000, 400, 600, 2, 1);
    assert.equal(solidCoveredShare(dirt, shows, [slab], alphaOf), 1);
  });

  it('keeps a copy behind an open box that the boxes dropped', () => {
    assert.equal(coverKeep(copies, [dirt, tree], 1000).length, 0, 'COVER on the boxes: the tree\'s box hid it');
    assert.equal(coverKeep(copies, [dirt, tree], 1000, alphaOf).length, 1);
  });

  it('still drops a copy that solid art in front hides', () => {
    const slab = piece('slab', 700, 1000, 400, 600, 2, 1);
    assert.equal(coverKeep(copies, [dirt, slab], 1000, alphaOf).length, 0);
  });
});

describe('COVER list', () => {
  it('carries Indulcet Fames\' window earth on, and says so only in a listed street\'s file', () => {
    const args = [manifest, readRepair(), readCut(), readMend(), readSeam()];
    const off = JSON.parse(extensionFile(INDULCET, ...args, new Set()));
    const on = JSON.parse(extensionFile(INDULCET, ...args, new Set([INDULCET])));
    assert.equal(on.cover, COVER_ALPHA_VERSION);
    assert.equal(off.cover, undefined);
    const names = (ext) => new Set((ext.right.layers.middleground || []).map((d) => d.sprite));
    assert.ok(!names(off).has('dirt_horizon') && names(on).has('dirt_horizon'), 'the dirt horizon behind the trees comes along');
    assert.ok(!readCover().has(HECHEY));
    assert.equal(extensionFile(HECHEY, manifest), extensionFile(HECHEY, ...args, new Set()));
  });
});

describe('BACKSTOP OPEN', () => {
  const at = (d) => ({ deco: d, at: { x: d.x, y: d.y } });
  it('reads how much of the end\'s last columns its own art fills under the line', () => {
    const ground = at({ sprite: 'dirt', x: 900, y: 1000, w: 400, h: 300 });
    const ledge = at({ sprite: 'dirt', x: 900, y: 760, w: 400, h: 60 });
    assert.equal(endSolidShare([ground], 1000, 1000, 700, alphaOf), 1);
    assert.ok(endSolidShare([ledge], 1000, 1000, 700, alphaOf) < OPEN_END_SHARE, 'a ledge over a void');
  });

  it('drops Room 16\'s backstop, and says so only in a listed street\'s file', () => {
    const args = [manifest, readRepair(), readCut(), readMend(), readSeam(), readCover()];
    const off = JSON.parse(extensionFile(ROOM_16, ...args, new Set()));
    const on = JSON.parse(extensionFile(ROOM_16, ...args, new Set([ROOM_16])));
    assert.ok(off.right.backstop.length > 1);
    assert.deepEqual(on.right.backstop, []);
    assert.equal(on.open, OPEN_END_VERSION);
    assert.equal(off.open, undefined);
    assert.ok(!readOpen().has(HECHEY));
    assert.equal(extensionFile(HECHEY, manifest), extensionFile(HECHEY, ...args, new Set()));
  });
});
