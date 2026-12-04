/**
 * STREET EXTENSIONS REPAIR (lane ext4, 2026-12-04): the streets whose builder-5 extension failed the
 * edge sweep (tools/street-ext/repair.json) are rebuilt with the repair rules (tools/street-ext/build.mjs
 * REPAIR: LANDMARK, BACKSTOP, STRADDLE, COVER); every other street keeps the bytes its gate record names.
 * Run: node --test tests/street-ext-repair.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPAIR_VERSION, STRADDLE_RUN, buildExtension, coverKeep, coveredShare, decoBox, decoKind, extensionFile, readRepair, straddleKeep } from '../tools/street-ext/build.mjs';

const root = join(import.meta.dirname, '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const manifest = new Set(json('public/assets/decos/manifest.json'));
const street = (tsid) => json(`public/assets/streets/${tsid}.json`);
const build = (tsid, repair) => buildExtension(street(tsid), { available: manifest, repair });
const FJARCKE = 'GTJ12E6VSFQ1V4E';
const VADA_WIDENS = 'GHV140E5N352BGF';
const GOPCHAN = 'GA5KC1SHA8T2AL7';
const HECHEY = 'GLI2V0UN7RD1T2J';
const GRANGE = 'GLI32G3NUTD100I';

describe('street extension repair rules (only the streets the sweep failed)', () => {
  it('lists only streets the rules change, and only they say so in their file', () => {
    const listed = readRepair();
    assert.ok(listed.size > 0);
    for (const tsid of [...listed].slice(0, 40)) {
      const plain = build(tsid, false);
      const fixed = build(tsid, true);
      assert.equal(fixed.repair, REPAIR_VERSION);
      delete fixed.repair;
      assert.notDeepEqual(fixed, plain, `${tsid}: listed, so the rules change it`);
      assert.equal(JSON.parse(extensionFile(tsid, manifest)).repair, REPAIR_VERSION);
    }
  });

  it('leaves every street not listed as builder 5 made it (its gate record stays valid)', () => {
    const listed = readRepair();
    for (const tsid of [HECHEY, GRANGE]) {
      assert.ok(!listed.has(tsid));
      const file = JSON.parse(extensionFile(tsid, manifest));
      assert.equal(file.repair, undefined);
      const { street: _hash, ...ext } = file;
      assert.deepEqual(ext, build(tsid, false));
    }
  });

  it('LANDMARK: carries no big non-ground piece on a walking layer, repeated or not (Fjarcke\'s mossy legs)', () => {
    const legs = (e) => Object.values(e.right.layers).flat().filter((d) => d.sprite === 'legs_moss_1').length;
    assert.ok(legs(build(FJARCKE, false)) > 0, 'builder 5 carried them (they repeat)');
    assert.equal(legs(build(FJARCKE, true)), 0);
    assert.equal(decoKind({ sprite: 'legs_moss_1', w: 657, h: 888 }, { far: false, repeats: 3 }), 'carry');
    assert.equal(decoKind({ sprite: 'legs_moss_1', w: 657, h: 888 }, { far: false, repeats: 3, repair: true }), 'object');
    assert.equal(decoKind({ sprite: 'legs_moss_1', w: 657, h: 888 }, { far: true, repeats: 3, repair: true }), 'carry', 'a far layer\'s backdrop still carries');
  });

  it('BACKSTOP: a savanna\'s acacia never raises the earth fill past the end (Vada Widens)', () => {
    const s = street(VADA_WIDENS);
    const H = s.bounds.b - s.bounds.t;
    const plain = build(VADA_WIDENS, false).right.backstop;
    const fixed = build(VADA_WIDENS, true).right.backstop;
    assert.ok(Math.min(...plain) < H / 4, `builder 5 stood the fill at the tree's top (${Math.min(...plain)})`);
    assert.ok(Math.min(...fixed) > H / 2, `repaired, it stays at the ground (${Math.min(...fixed)})`);
  });

  it('STRADDLE: no copy cut off at the end against open air (Gopchan Habitat\'s cliff face stood as a wall)', () => {
    const s = street(GOPCHAN);
    const W = s.bounds.r - s.bounds.l;
    const cutFaces = (e) => (e.right.layers.middleground || []).filter((d) => d.sprite === 'heights_face_1' && decoBox(d, { x: d.x - s.bounds.l, y: d.y - s.bounds.t }).x0 < W - 2).length;
    assert.ok(cutFaces(build(GOPCHAN, false)) > 0, 'builder 5 cut a cliff face at the end');
    assert.equal(cutFaces(build(GOPCHAN, true)), 0);
    // Read on boxes (no alpha): a copy cut at the end over open air goes; one the end's art stands beside stays.
    const piece = (sprite, x, y, w, h, index) => {
      const deco = { sprite, x, y, w, h };
      return { deco, index, at: { x, y }, box: decoBox(deco, { x, y }) };
    };
    const ground = piece('dirt', 900, 1000, 400, 100, 0);
    const wall = piece('cliff', 700, 1000, 300, 400, 1);
    const copies = [{ p: ground, x: 1500, y: 1000 }, { p: wall, x: 1250, y: 1000 }];
    const kept = straddleKeep(copies, [ground, wall], 1200, () => null);
    assert.deepEqual(kept.map((c) => c.p.deco.sprite), ['dirt'], `the wall's cut (${400 - 100} px of open air over ${STRADDLE_RUN}) goes`);
  });

  it('COVER: a copy the street keeps hidden goes when what hid it is not carried', () => {
    const piece = (sprite, x, y, w, h, z, index) => {
      const deco = { sprite, x, y, w, h, z };
      return { deco, index, at: { x, y }, box: decoBox(deco, { x, y }) };
    };
    const slab = piece('green_slab', 1000, 500, 400, 60, 1, 0);
    const lid = piece('house_front', 1000, 520, 420, 120, 2, 1);
    const other = piece('dirt', 1400, 520, 200, 60, 1, 2);
    const copies = [{ p: slab, x: 1600, y: 500, z: 1 }, { p: other, x: 2000, y: 520, z: 1 }];
    assert.ok(coveredShare(slab.box, [lid.box]) > 0.9);
    const kept = coverKeep(copies, [slab, lid, other], 1300);
    assert.deepEqual(kept.map((c) => c.p.deco.sprite), ['dirt'], 'the slab went, the open piece stayed');
    // Its cover carried along, it stays.
    const both = coverKeep([...copies, { p: lid, x: 1600, y: 520, z: 2 }], [slab, lid, other], 1300);
    assert.equal(both.length, 3);
  });
});
