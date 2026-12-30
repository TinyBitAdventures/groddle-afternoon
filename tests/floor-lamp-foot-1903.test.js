/**
 * #1903: a two-frame lamp was measured from its iconic (unlit, pack) frame, whose body sits higher on the
 * SWF stage than the frame a room places: 11 floor lamp styles hung 9 to 28 px over the floor. A lamp that
 * stands takes its placed frame's foot (tools/furniture-upgrades/render.py drops), as Glitch placed the
 * shown frame by its stage bottom (LocationItemstackView.as _positionViewDO 853-854).
 * Run: node --test tests/floor-lamp-foot-1903.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { pieceArt, platLineY, restY } from '../public/js/home-decor.js?v=db15f807';

const art = JSON.parse(readFileSync(join(import.meta.dirname, '../tools/furniture-upgrades/art.json'), 'utf8'));
// The placed frames' solid bottoms (px over the stage bottom), measured apart from the builder.
const PLACED = { 83: -13.6, 91: -10, 116: -17, 155: -15.4, 487: -13, 535: -18.7, 597: -20.4, 598: -3.8, 638: -6.9, 639: -14.9, 659: -9.9 };

describe('#1903 a lamp stands where Glitch stood it', () => {
  for (const [id, over] of Object.entries(PLACED)) {
    it(`floor lamp ${id}`, () => {
      const under = restY('furniture_floorlamp', 'bookshelf', id) - platLineY('bookshelf');
      assert.ok(under >= -over - 1 && under <= -over + 10, `its art ends ${under} px under its line, Glitch's body ${-over}`);
      assert.equal(pieceArt('furniture_floorlamp', id).foot, art[`furniture_floorlamp/${id}`].foot);
    });
  }
  it('every lit lamp that stands was measured from its placed frame', () => {
    const missing = Object.entries(art).filter(([k, a]) => /^furniture_(floor|table)lamp\//.test(k) && a.lit && !Number.isFinite(a.drop)).map(([k]) => k);
    assert.deepEqual(missing, []);
  });
});
