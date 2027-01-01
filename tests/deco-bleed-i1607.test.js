/**
 * I1607: nine of Tiny Speck's drawings run past the edge of their own page. Glitch drew all of them;
 * our files had kept only the page. Now the files are whole (tools/deco-pipeline/bleeds.json) and a
 * street draws the page exactly where it was, with the rest outside the deco's w x h box.
 * Run: node --test tests/deco-bleed-i1607.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decoBleed, wholeDecoRow } from '../public/js/deco-bleed.js?v=4b66b688';
import { DECO_BLEEDS } from '../public/js/deco-bleed-data.js?v=56295166';
import { blurFix } from '../public/js/deco-blur.js?v=4f5d88ea';
import { imageSize } from '../tools/deco-pipeline/sizes.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const art = (f) => join(root, 'public/assets/decos/groddle', f);
const read = (f) => readFileSync(join(root, f), 'utf8');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);

/** Where a street draws a deco's page: its file's box at the sprite's size and anchor, less what runs past the page. */
function pageBox(name, d) {
  const [pw, ph, l, t, r, b] = DECO_BLEEDS[name];
  const at = decoBleed(name);
  const w = d.w * at.w;
  const h = d.h * at.h;
  const left = d.x - at.ax * w;
  const top = d.y - at.ay * h;
  return { left: left + (l * d.w) / pw, top: top + (t * d.h) / ph, right: left + w - (r * d.w) / pw, bottom: top + h - (b * d.h) / ph };
}

describe('the whole drawings', () => {
  it('the game\'s table is the tool\'s, for the nine drawings', () => {
    const { decos } = JSON.parse(read('tools/deco-pipeline/bleeds.json'));
    assert.equal(Object.keys(decos).length, 9);
    assert.deepEqual(Object.keys(DECO_BLEEDS).sort(), Object.keys(decos).sort());
    for (const [name, v] of Object.entries(DECO_BLEEDS)) assert.deepEqual(v.slice(2), decos[name], name);
  });

  it('every file of theirs is the page and what runs past it, at 2x, 3x and as an SVG', () => {
    for (const [name, [pw, ph, l, t, r, b]] of Object.entries(DECO_BLEEDS)) {
      assert.deepEqual(imageSize(art(`${name}.webp`)), [pw + l + r, ph + t + b], name);
      if (existsSync(art(`${name}@1.5x.webp`))) assert.deepEqual(imageSize(art(`${name}@1.5x.webp`)), [(pw + l + r) * 1.5, (ph + t + b) * 1.5], `${name} 3x`);
      if (!existsSync(art(`${name}.svg`))) continue;
      const svg = readFileSync(art(`${name}.svg`), 'utf8');
      const [x, y, w, h] = /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number);
      // The game draws an SVG at the page's pixel size and stretches it over the whole box.
      assert.match(svg, /preserveAspectRatio="none"/);
      near(w / h, (pw + l + r) / (ph + t + b), 0.01);
      near(-x / w, l / (pw + l + r), 1e-3);
      near(-y / h, t / (ph + t + b), 1e-3);
    }
  });

  it('the sandy road edge is 1,253 px long on a page of 205, and the ladder tops two steps tall', () => {
    const curb = decoBleed('ground_curb_1');
    near(204.65 * curb.w, 1253, 2);
    near(87.45 * curb.h, 149, 2);
    near(50 * decoBleed('ladder_tile_cap_1_interior').h, 99, 1);
    near(50 * decoBleed('ladder_tile_center_01_interior').h, 103, 1);
  });
});

describe('where a street draws them', () => {
  const d = { x: 392, y: -265, w: 204, h: 87 };
  it('the page stays exactly on the deco\'s w x h box', () => {
    for (const name of Object.keys(DECO_BLEEDS)) {
      const box = pageBox(name, d);
      near(box.left, d.x - d.w / 2, 1e-6);
      near(box.right, d.x + d.w / 2, 1e-6);
      near(box.top, d.y - d.h, 1e-6);
      near(box.bottom, d.y, 1e-6);
    }
  });

  it('a deco that stays on its page is left alone', () => {
    assert.equal(decoBleed('cloud_fluffy_1'), null);
    assert.equal(decoBleed(undefined), null);
    assert.equal(decoBleed('toString'), null);
    const row = { sprite: 'ladder_interior_3steps', x: 1, y: 2, w: 3, h: 4 };
    assert.equal(wholeDecoRow(row), row);
  });

  it('wholeDecoRow gives the whole picture\'s bottom-centre box, mirrored about the page\'s middle', () => {
    const row = { sprite: 'ground_curb_1', ...d };
    const one = wholeDecoRow(row);
    near(one.x - one.w / 2, d.x - d.w / 2, 1e-6); // starts where the page does
    near(one.y - one.h, d.y - d.h, 1e-6);
    const two = wholeDecoRow({ ...row, flip: true });
    near(two.x + two.w / 2, d.x + d.w / 2, 1e-6); // and mirrored it ends where the page does
    assert.deepEqual([two.w, two.h, two.y], [one.w, one.h, one.y]);
  });

  it('street-render places a deco by the table once, when it is made, and sizes it by the whole drawing', () => {
    const src = read('public/js/street-render.js');
    assert.match(src, /const bleed = own \? null : decoBleed\(sprite\);/);
    assert.match(src, /spr\.anchor\.set\(bleed\.ax, bleed\.ay\);/);
    assert.match(src, /bleed \? deco\.w \* bleed\.w : deco\.w/);
    assert.match(src, /bleed \? deco\.h \* bleed\.h : deco\.h/);
    assert.equal(src.match(/decoBleed\(/g).length, 1);
    // None of them carries a blur of its own (js/deco-blur.js draws the page only).
    for (const name of Object.keys(DECO_BLEEDS)) assert.equal(blurFix(name, 1, 1), null, name);
  });
});
