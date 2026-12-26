/**
 * Live reports 12-18 (#1530, #1532, #1533 and more): every tower visit logged
 * "images failed: assets/decos/groddle/apt_light_fixture.png" because the lobby's preload
 * (js/features/quarter-feature.js) still asked for the ceiling fixture's old decos/groddle copy.
 * Every file the preload asks for must exist in the build.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APARTMENT } from '../public/js/apartment.js?v=30744251';
import { aptPieceUrl } from '../public/js/apartment-style.js?v=6ccc40d5';

const pub = join(import.meta.dirname, '..', 'public');

describe('apartment preload asks only for files that exist', () => {
  it('finds the room art and door under decos/groddle (png or the webp textureFromUrl swaps in)', () => {
    for (const name of [APARTMENT.art, APARTMENT.door.sprite]) {
      const png = join(pub, 'assets/decos/groddle', `${name}.png`);
      const webp = join(pub, 'assets/decos/groddle', `${name}.webp`);
      assert.ok(existsSync(png) || existsSync(webp), name);
    }
  });

  it('loads the ceiling fixture from its Apt Suite file at 2x and 3x', () => {
    for (const hires of [false, true]) {
      const url = aptPieceUrl(APARTMENT.lightFixture.piece, hires);
      assert.ok(existsSync(join(pub, url)), url);
    }
    const src = readFileSync(join(pub, 'js/features/quarter-feature.js'), 'utf8');
    assert.doesNotMatch(src, /lightFixture\.piece\]\)/);
    assert.match(src, /aptPieceUrl\(APARTMENT\.lightFixture\.piece/);
  });
});
