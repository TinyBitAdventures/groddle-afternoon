/**
 * #940 hand pass (Austin 2026-12-05, "build it"): Marylpole Mount Quarter, 1200 block's right end, made
 * by hand (tools/street-ext/hand/GQRMM1200BLOCK1.json). The generated cut end joined its copies 110 px
 * up at the end and left a second, unlifted row of slabs under them, so the dirt bank stepped down and
 * a block of grass stood beside it at the join. The hand end carries the street's own middleground end
 * window (Tiny Speck's CC0 grass, dirt bank and rough patches from this street, nothing else) 450 px on
 * and 80 px up, the rise of its bank and grass lip, so they run on unbroken past the end; trees and
 * the shed stay behind. Run: node --test tests/street-ext-hand-940.test.js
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

  it('every piece is one of the street\'s own middleground decos, moved by the shift and the lift, and none a tree or the shed', () => {
    const { shift, dy } = hand.right;
    const pieces = hand.right.layers.middleground;
    assert.ok(pieces.length >= 20, `${pieces.length} pieces`);
    const manifest = new Set(json('public/assets/decos/manifest.json'));
    for (const p of pieces) {
      assert.ok(manifest.has(p.sprite), p.sprite);
      assert.ok(!/tree|house|shed|trunk|stump|bush/.test(p.sprite), p.sprite);
      assert.ok(mg.some((d) => same(d, p) && Math.abs(d.x + shift - p.x) <= 0.5 && Math.abs(d.y + dy - p.y) <= 0.5), `${p.sprite} at ${p.x},${p.y} is the street's own, moved`);
      const b = decoBox(p, { x: p.x - street.bounds.l, y: p.y });
      assert.ok(b.x1 > W - street.bounds.l && b.x0 < W - street.bounds.l + hand.right.w, `${p.sprite} reaches past the end, within the extension`);
    }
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
