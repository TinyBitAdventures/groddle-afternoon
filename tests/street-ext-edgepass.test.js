/**
 * EDGE PASS (lane edgepass, root R34, #993): street ends placed by hand (tools/street-ext/hand) after the
 * rail review (1912 x 914, the Social drawer folded to its rail). Each is the street's own Tiny Speck
 * decos from the same layer (the invention rule in js/street-ext.js), was swept before and after at all
 * six gate screens and passed (tools/street-ext/gate.json), and reads better by eye.
 * Run: node --test tests/street-ext-edgepass.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileHash, readGate } from '../tools/street-ext/build.mjs';
import { GATE_SCREENS } from '../tools/street-ext/gate.mjs';

const root = join(import.meta.dirname, '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

export const EDGEPASS = Object.freeze({
  GA94O989H3D3RN7: "High Jumper's Gully",
  GCR10UJQ1922K16: 'Motala Dun',
  GA510OD56BH2CBJ: 'Balbemo Ghee',
  GA9TIJ7S4JA2CNF: 'Pandu Chepa',
});

const ext = (tsid) => json(`public/assets/street-ext/${tsid}.json`);
const street = (tsid) => json(`public/assets/streets/${tsid}.json`);
const decos = (tsid, layerId) => ext(tsid).right.layers[layerId] || [];

describe('edge pass: hand street ends', () => {
  for (const [tsid, name] of Object.entries(EDGEPASS)) {
    it(`${name} ships its hand file, gated at every screen`, () => {
      const text = readFileSync(join(root, `public/assets/street-ext/${tsid}.json`), 'utf8');
      const e = JSON.parse(text);
      assert.equal(e.made, 'hand');
      const g = readGate().streets[tsid];
      assert.equal(g.pass, true);
      assert.equal(g.file, fileHash(text));
      for (const sc of GATE_SCREENS) assert.ok(g.screens[sc] && !g.screens[sc].missing, `${sc} swept`);
    });

    it(`${name}: every picture is the street's own deco on the same layer`, () => {
      const s = street(tsid);
      for (const [id, list] of Object.entries(ext(tsid).right.layers)) {
        const own = new Set((s.layers.find((l) => l.id === id)?.decos || []).map((d) => d.sprite));
        for (const d of list) assert.ok(own.has(d.sprite), `${d.sprite} on ${id}`);
      }
    });
  }

  it("High Jumper's Gully: the cliff carries on level, with no bonsai standing twice", () => {
    const tsid = 'GA94O989H3D3RN7';
    for (const list of Object.values(ext(tsid).right.layers)) {
      assert.equal(list.filter((d) => /bonsai|tree/.test(d.sprite)).length, 0);
    }
    // The front cliff faces past the end stand at the heights of the end's own faces (no lift).
    const s = street(tsid);
    const own = new Set(s.layers.find((l) => l.id === 'T_1342119902301').decos.filter((d) => /cliff_face_mountaineering/.test(d.sprite)).map((d) => d.y));
    const faces = decos(tsid, 'T_1342119902301').filter((d) => /cliff_face_mountaineering/.test(d.sprite));
    assert.ok(faces.length >= 8);
    for (const d of faces) assert.ok(own.has(d.y), `${d.sprite} at y ${d.y}`);
    assert.ok(faces.some((d) => d.x - d.w / 2 <= 3140), 'a face behind the end face that stopped square 134 px past the end');
  });

  it('Motala Dun: the lit wall stands once, framed by a dripstone column in front of its square side', () => {
    const tsid = 'GCR10UJQ1922K16';
    assert.equal(decos(tsid, 'middleground').filter((d) => /ug_wall_heights|light_ray/.test(d.sprite)).length, 0);
    const wall = street(tsid).layers.find((l) => l.id === 'middleground').decos.find((d) => d.sprite === 'ug_wall_heights' && d.x > 2900);
    const rightSide = wall.x + wall.w / 2 - street(tsid).bounds.l;
    const column = decos(tsid, 'middleplus').filter((d) => /heights_bandaid/.test(d.sprite));
    assert.equal(column.length, 2);
    for (const d of column) assert.ok(Math.abs(d.x - rightSide) < 40, `${d.sprite} at ${d.x}, the wall's side at ${rightSide}`);
    assert.deepEqual(ext(tsid).right.backstop, []);
  });

  it('Balbemo Ghee: no backstop block in the cave window; the far layers carry on past their own ends', () => {
    const tsid = 'GA510OD56BH2CBJ';
    assert.deepEqual(ext(tsid).right.backstop, []);
    for (const id of ['T_1317338073609', 'T_1317338073611', 'T_1317338073612']) assert.ok(decos(tsid, id).length >= 3, `${id} carries on`);
  });

  it('Pandu Chepa: no backstop band over the far hills past the end', () => {
    assert.deepEqual(ext('GA9TIJ7S4JA2CNF').right.backstop, []);
  });
});
