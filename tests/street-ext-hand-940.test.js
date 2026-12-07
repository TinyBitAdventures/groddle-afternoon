/**
 * #940 hand pass (Austin 2026-12-05, "build it"): Marylpole Mount Quarter, 1200 block's right end, made
 * by hand (tools/street-ext/hand/GQRMM1200BLOCK1.json). The generated cut end joined its copies 110 px
 * up at the end and left a second, unlifted row of slabs under them, so the dirt bank stepped down and
 * a block of grass stood beside it at the join. The hand end carries the street's own middleground end
 * window (Tiny Speck's CC0 grass, dirt bank and rough patches from this street, nothing else) 450 px on
 * and 80 px up; trees and the shed stay behind.
 * Release review (2026-12-06): a seam still stood at the end, as the end cut halves the street's own
 * pieces there and no shifted copy lines up with those halves (the bank and grass met with a step, the
 * stones cut in half). Over the copies the hand end now draws the pieces that cross the end whole,
 * where they stand (the same art both sides of the end), and carries the grass lip on piece by piece
 * at the street's own last step (120 px on, 26 up), with the stony chunks Tiny Speck set about each
 * lip piece and plain bank under them.
 * Lane ext8 (Austin after v0.96.0: "a small edge remains in the grass up the hill"): the copy of a light
 * grass patch crossed the end and was cut square there, and the hill top's copy stood 13 px over the
 * street's own top at the end. That copy is left out; the hill top's copy and the patch on it sit 14 px
 * lower. Run: node --test tests/street-ext-hand-940.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decoBox, extensionFile, fileHash, readRepair } from '../tools/street-ext/build.mjs';

const root = join(import.meta.dirname, '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const MARYLPOLE = 'GQRMM1200BLOCK1';
const street = json(`public/assets/streets/${MARYLPOLE}.json`);
const hand = json(`tools/street-ext/hand/${MARYLPOLE}.json`);
const W = street.bounds.r;
const mg = street.layers.find((l) => l.id === 'middleground').decos;
/** HILL TOP (lane ext8): how much lower than the window's lift the hill top's copy sits (its top -324 either side of the end). */
const HILL_TOP_DROP = 14;
const same = (a, b) => a.sprite === b.sprite && a.w === b.w && a.h === b.h && a.z === b.z && (a.r || 0) === (b.r || 0) && Boolean(a.flip) === Boolean(b.flip);

describe('#940: Marylpole Mount Quarter, 1200 block carries its bank on past its end by hand', () => {
  it('is a hand end of the middleground alone, cut at the end, lifted along the bank\'s rise', () => {
    assert.equal(hand.made, 'hand');
    assert.deepEqual(Object.keys(hand.right.layers), ['middleground']);
    assert.deepEqual(hand.right.cut, ['middleground']);
    const { shift, dy } = hand.right;
    assert.deepEqual([shift, dy], [450, -80]);
    assert.equal(hand.right.lifts.middleground, dy);
    // The walk line through the end rises 0.22 (3231,-109 to 4122,-305); the art's lip a little less.
    const walk = street.platforms.find((p) => p.x1 === 4122);
    const rise = (walk.y1 - walk.y2) / (walk.x1 - walk.x2);
    assert.ok(dy / shift < 0 && dy / shift > rise, `${dy / shift} vs the walk line's ${rise}`);
  });

  it('every piece is the street\'s own art: its window moved by the shift and the lift, its pieces across the end whole, or its lip carried on; none a tree or the shed', () => {
    const { shift, dy } = hand.right;
    const pieces = hand.right.layers.middleground;
    const manifest = new Set(json('public/assets/decos/manifest.json'));
    const at = (p, x, y, z) => mg.find((d) => same(d, { ...p, z }) && Math.abs(d.x + x - p.x) <= 0.5 && Math.abs(d.y + y - p.y) <= 0.5);
    const moved = [], whole = [], carried = [], hillTop = [];
    for (const p of pieces) {
      assert.ok(manifest.has(p.sprite), p.sprite);
      assert.ok(!/tree|house|shed|trunk|stump|bush/.test(p.sprite), p.sprite);
      const box = decoBox(p, { x: p.x - street.bounds.l, y: p.y });
      assert.ok(box.x1 > W - street.bounds.l && box.x0 < W - street.bounds.l + hand.right.w, `${p.sprite} reaches past the end, within the extension`);
      if (p.z < 1000) {
        const top = !at(p, shift, dy, p.z) && at(p, shift, dy + HILL_TOP_DROP, p.z);
        assert.ok(at(p, shift, dy, p.z) || top, `${p.sprite} at ${p.x},${p.y} is the street's own, moved`);
        moved.push(p);
        if (top) hillTop.push(p);
      } else if (at(p, 0, 0, p.z - 1000)) {
        // Over the copies, where the street has it, crossing the end.
        assert.ok(box.x0 < W - street.bounds.l, `${p.sprite} at ${p.x} crosses the end`);
        whole.push(p);
      } else {
        // The lip carried on: a sprite the street's middleground draws at this size, its stony chunks at their turn.
        assert.ok(mg.some((d) => d.sprite === p.sprite && d.w === p.w && d.h === p.h || p.sprite === 'ug_exface3' && d.sprite === p.sprite), `${p.sprite} ${p.w}x${p.h} is the street's own`);
        assert.ok(/^(groddle_grassSlice_h1|corey3_grassSlice_dirtEdge|ug_exface3)$/.test(p.sprite), p.sprite);
        if (p.sprite === 'corey3_grassSlice_dirtEdge') assert.equal(p.r, -5);
        carried.push(p);
      }
    }
    assert.ok(moved.length >= 20, `${moved.length} moved`);
    // HILL TOP (lane ext8): the hill top's copy and the grass patch on it sit 14 px lower, so the top meets the street's at the end.
    assert.deepEqual(hillTop.map((p) => `${p.sprite} ${p.x - shift},${p.y - dy - HILL_TOP_DROP}`).sort(), ['patch_hilite1 3914,-274', 'patch_rough4 3877,-167']);
    // No copy is cut square by the end: the light grass patch at 3625,-242 crossed it once moved on (a lighter step up the hill by day).
    assert.ok(!pieces.some((p) => p.z < 1000 && p.sprite === 'patch_hilite1' && p.x - shift === 3625), 'the copy that crossed the end is left out');
    // The street's last lip piece and the bank under it are among those drawn whole.
    assert.ok(whole.some((p) => p.sprite === 'groddle_grassSlice_h1' && p.x === 3937 && p.y === -164));
    assert.ok(whole.some((p) => p.sprite === 'ug_exface3' && p.r === -18));
    // Its lip steps on as the street's own last step does (3817,-138 to 3937,-164), over the bank fill.
    const lip = carried.filter((p) => p.sprite === 'groddle_grassSlice_h1').sort((p, q) => p.x - q.x);
    const step = [[3817, -138], [3937, -164]].map(([x, y]) => mg.find((d) => d.sprite === 'groddle_grassSlice_h1' && d.x === x && d.y === y));
    assert.ok(step.every(Boolean), 'the street\'s last two lip pieces');
    const [sx, sy] = [step[1].x - step[0].x, step[1].y - step[0].y];
    assert.equal(lip.length, 5);
    lip.forEach((p, i) => assert.deepEqual([p.x, p.y], [3937 + sx * (i + 1), -164 + sy * (i + 1)]));
    const fill = Math.max(...carried.filter((p) => p.sprite === 'ug_exface3').map((p) => p.z));
    assert.ok(carried.filter((p) => p.sprite !== 'ug_exface3').every((p) => p.z > fill));
  });

  it('its ground fill rises with it, and the file ships as the hand made it, passed by the sweep', () => {
    const b = hand.right.backstop;
    assert.equal(b.length, 13);
    for (let i = 1; i < b.length; i++) assert.ok(b[i] <= b[i - 1], `backstop ${i} rises`);
    assert.equal(hand.right.groundTop, Math.min(...b));
    const text = extensionFile(MARYLPOLE, undefined, readRepair());
    assert.equal(readFileSync(join(root, `public/assets/street-ext/${MARYLPOLE}.json`), 'utf8'), text);
    const g = json('tools/street-ext/gate.json').streets[MARYLPOLE];
    assert.equal(g.pass, true);
    assert.equal(g.file, fileHash(text));
    assert.ok(g.screens.rail, 'gated at the Social rail screen');
  });
});
