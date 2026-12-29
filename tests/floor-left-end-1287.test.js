/**
 * #1287: a house's first floor segment (js/home-wallpaper.js floorSprite, segment 0) is the
 * floor's `left` piece, Tiny Speck's cut end that stops at the open left wall's post
 * (homes_get_floor_sprite). Starry Sky Floor named its plain tile as `left` in
 * inc_data_homes.js, so the stars ran the full 150 px past the opening into the yard.
 * home_wallpaper.swf holds the floor's cut end as `sky_dark_left`; tools/home-wallpaper/configs.mjs
 * (UNHIDDEN_FINISHES `set`) points the config at it.
 *
 * Every shipped floor's segment-0 piece must be a cut end, not a full rectangle: its outer
 * column and the top of its outer quarter empty, about half the piece drawn. A new floor whose
 * `left` is a full tile fails here.
 *
 * Pixels come from `dwebp -pam` (libwebp's decoder); the pixel check skips where it is not installed.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WALLPAPER_MAPS, WALLPAPER_PIECES } from '../public/js/home-wallpaper-art.js?v=a8b5d165';
import { floorSprite, roomPieces } from '../public/js/home-wallpaper.js?v=2b6ae97e';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(root, 'public', 'assets', 'homes', 'wallpaper');

let dwebp = true;
try {
  execFileSync('dwebp', ['-version'], { stdio: 'ignore' });
} catch {
  dwebp = false;
}

function alpha(file) {
  const buf = execFileSync('dwebp', ['-quiet', '-pam', file, '-o', '-'], { maxBuffer: 16 * 1024 * 1024 });
  const end = buf.indexOf('ENDHDR\n');
  const head = buf.subarray(0, end).toString('latin1');
  const num = (key) => Number(new RegExp(`^${key} (\\d+)$`, 'm').exec(head)?.[1]);
  const w = num('WIDTH');
  const h = num('HEIGHT');
  assert.equal(num('DEPTH'), 4, 'dwebp -pam writes RGBA');
  const rgba = buf.subarray(end + 7);
  return { w, h, at: (x, y) => rgba[(y * w + x) * 4 + 3] };
}

/** Share of opaque pixels (alpha over 128) in columns [x0, x1) and rows [y0, y1). */
function opaque(img, x0, x1, y0, y1) {
  let n = 0;
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) if (img.at(x, y) > 128) n += 1;
  return n / ((x1 - x0) * (y1 - y0));
}

const floors = Object.entries(WALLPAPER_MAPS.floors);

describe('#1287: every floor starts with a cut left end that stops at the opening', () => {
  it('segment 0 is the left piece, never the main tile', () => {
    assert.ok(floors.length >= 26, `${floors.length} floors`);
    for (const [key, hash] of floors) {
      const first = String(floorSprite(0, hash)).split(',')[0];
      assert.ok(WALLPAPER_PIECES[first], `${key}: ${first} ships`);
      assert.notEqual(first, String(hash.main).split(',')[0], `${key}: segment 0 is its plain tile`);
    }
    assert.equal(WALLPAPER_MAPS.floors.sky_dark_floor.left, 'sky_dark_left');
  });

  it('Starry Sky Floor lays its cut end first in a house with an open left wall', () => {
    const state = { walls: Array(5).fill('star_darksky'), floor: 'sky_dark_floor', ceiling: 'dark_start' };
    const floor = roomPieces(state, { leftOpen: true }).pieces.filter((p) => p.target === 'floor').sort((a, b) => a.x - b.x);
    assert.equal(floor[0].x, 0);
    assert.equal(floor[0].piece, 'sky_dark_left');
    assert.ok(floor.slice(1).every((p) => p.piece === 'sky_dark_floor'), floor.map((p) => p.piece).join());
  });

  it('every left piece is cut at 2x and 3x', { skip: dwebp ? false : 'no dwebp (libwebp)' }, () => {
    const full = [];
    let checked = 0;
    for (const [key, hash] of floors) {
      const [piece, flag] = String(hash.left).split(',');
      for (const scale of [2, 3]) {
        if (scale === 3 && WALLPAPER_PIECES[piece]?.[2] !== 1) continue;
        const file = join(DIR, `${piece}@${scale}x.webp`);
        assert.ok(existsSync(file), `${piece}@${scale}x.webp`);
        const img = alpha(file);
        // The outer side is the left edge, or the right edge of a piece drawn mirrored.
        const outer = flag === 'FLIP' ? [img.w - 1, img.w] : [0, 1];
        const quarter = flag === 'FLIP' ? [img.w - (img.w >> 2), img.w] : [0, img.w >> 2];
        const col = opaque(img, outer[0], outer[1], 0, img.h);
        const corner = opaque(img, quarter[0], quarter[1], 0, img.h >> 1);
        const all = opaque(img, 0, img.w, 0, img.h);
        checked += 1;
        if (col > 0.05 || corner > 0.05 || all > 0.7) {
          full.push(`${key} ${piece}@${scale}x: outer column ${col.toFixed(2)}, top outer quarter ${corner.toFixed(2)}, drawn ${all.toFixed(2)}`);
        }
      }
    }
    assert.ok(checked >= 52, `${checked} files`);
    assert.deepEqual(full, [], 'a floor whose left piece is a full tile runs past the open left wall (#1287)');
  });
});
