/**
 * #1095 (repeat of #792): a Rustic Fireplace took things in its firebox but not on the stone slab either
 * side, though the slab is drawn about 210 px wide. Glitch had only the firebox and mantel plats
 * (items/catalog_furniture.js add_furniture_16, Rustic 269). Austin 2026-12-08, "Yes, on all five": the
 * drawn hearth ledge of the plain Fireplace, Rustic, Solid Stone, Cozy Country Oven and Modern is a
 * surface too, measured on the art (tools/hearth-ledges/build.mjs, public/js/hearth-ledges-data.js).
 * Before: every drop over the slab beside the firebox went to the floor.
 * Run: node --test tests/hearth-ledge-1095.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { HEARTH_LEDGES } from '../public/js/hearth-ledges-data.js?v=eee087db';
import {
  INTERIOR, createHomeDecorState, hearthLedgeLines, placeFurniture, restLines, snapPlacement, stackSurfaceAt,
} from '../public/js/home-decor.js?v=982d5ad4';
import { LEDGE_STYLES } from '../tools/hearth-ledges/build.mjs';
import { hasMagick } from '../tools/furniture-upgrades/tops.mjs';

const FLOOR = INTERIOR.floorY;
const FIVE = ['', '269', '413', '716', '717'];

function fireplace(style, facingRight = true) {
  const st = createHomeDecorState({ storage: { furniture_fireplace: 1 } });
  const fp = placeFurniture(st, {}, 'furniture_fireplace', { x: 600 }).item;
  if (style) fp.upgradeId = style;
  fp.facingRight = facingRight;
  return { st, fp };
}

describe('#1095 a Fireplace\'s drawn hearth ledge holds things', () => {
  it('Rustic: a gift box let go over the slab left and right of the firebox rests on the slab, not the floor', () => {
    const { st, fp } = fireplace('269');
    const ledge = fp.y - HEARTH_LEDGES['269'][0];
    for (const dx of [-80, -50, 50, 80]) {
      const got = stackSurfaceAt(st, 600 + dx, fp.y - 44);
      assert.equal(got.on, fp.id, `x ${600 + dx}: went to y ${got.y} (floor ${FLOOR})`);
      assert.equal(got.y, ledge, `x ${600 + dx}`);
    }
    // Over the firebox the firebox floor still wins (it is the higher line there).
    assert.equal(stackSurfaceAt(st, 600, fp.y - 44).y, fp.y - 34);
  });

  it('all five styles, either way they face: on the ledge beside the firebox, the floor past its ends', () => {
    assert.deepEqual([...LEDGE_STYLES].sort(), [...FIVE].sort());
    for (const style of FIVE) {
      const [h, x1, x2] = HEARTH_LEDGES[style];
      assert.ok(h > 0 && h < 40 && x1 < -50 && x2 > 50, `${style || 'plain'}: a low, wide ledge ${HEARTH_LEDGES[style]}`);
      for (const facingRight of [true, false]) {
        const { st, fp } = fireplace(style, facingRight);
        const lines = restLines(fp);
        assert.equal(lines.length, 3, `${style || 'plain'}: mantel, firebox and ledge`);
        const dir = facingRight ? 1 : -1;
        for (const o of [x1 + 1, x2 - 1]) {
          const got = stackSurfaceAt(st, 600 + dir * o, fp.y - h - 10);
          assert.equal(got.y, fp.y - h, `${style || 'plain'} facing ${facingRight ? 'right' : 'left'}: x ${o} on the ledge`);
          assert.equal(got.on, fp.id);
        }
        for (const o of [x1 - 4, x2 + 4]) {
          assert.equal(stackSurfaceAt(st, 600 + dir * o, fp.y - h - 10).y, FLOOR, `${style || 'plain'}: x ${o} is past the ledge`);
        }
      }
    }
  });

  it('a Fire tabletop decoration set on the ledge stands there too', () => {
    const { st, fp } = fireplace('269');
    const [h, , x2] = HEARTH_LEDGES['269'];
    const snap = snapPlacement(st, 'furniture_tabledeco', { x: 600 + x2 - 10, y: fp.y - h - 10 }, null, '708');
    assert.equal(snap.on, fp.id);
    assert.equal(snap.y, fp.y - h);
  });

  it('the other styles draw no ledge and get none', () => {
    for (const style of ['395', '713', '714', '715', '719', '720', '721']) {
      assert.deepEqual(hearthLedgeLines('furniture_fireplace', style), [], style);
    }
    assert.deepEqual(hearthLedgeLines('furniture_table', ''), []);
  });

  it('the data is measured from the art (tools/hearth-ledges/build.mjs --check)', { skip: !hasMagick() && 'needs ImageMagick' }, () => {
    execFileSync(process.execPath, ['tools/hearth-ledges/build.mjs', '--check'], { stdio: 'pipe' });
  });
});
