/**
 * I440 (Austin 2026-12-11: "Glow and embers"; ours, Glitch's flames were still): the Firebog House's
 * flames are cut out of its branches (tools/house-flames), drawn behind the cut branches on the street
 * (home-house.js composeHouse { flames: true }) and moved by js/house-flames.js.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOUSE_ART } from '../public/js/home-house-art.js?v=404470df';
import { HOUSE_FLAMES } from '../public/js/home-house-flames.js?v=d86cc795';
import { composeHouse, defaultHouseConfig, houseBounds, housePicture } from '../public/js/home-house.js?v=2cf3365b';
import { EMBER_CAP, emberLook, flamePhase, flameShape, glowAlpha, spawnEmbers, stepEmbers } from '../public/js/house-flames.js?v=ee0dbd75';
import { HOUSE_FLAMES_FILE } from '../tools/house-flames/files.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(root, 'public/assets/sprites/home-house');
const read = (p) => readFileSync(join(root, p), 'utf8');
let magick = true;
try { execFileSync('magick', ['-version'], { stdio: 'ignore' }); } catch { magick = false; }

/** Straight RGBA bytes of an image file (ImageMagick). */
function pixels(file) {
  const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', file], { encoding: 'utf8' }).trim().split(' ').map(Number);
  const raw = execFileSync('magick', [file, '-depth', '8', 'rgba:-'], { maxBuffer: w * h * 4 + 1024 });
  return { w, h, raw };
}

/** `top` drawn over `base` (straight alpha, 0..255 floats) at (dx, dy), in place on `base`. */
function over(base, top, dx, dy) {
  for (let y = 0; y < top.h; y++) for (let x = 0; x < top.w; x++) {
    const bx = x + dx, by = y + dy;
    if (bx < 0 || by < 0 || bx >= base.w || by >= base.h) continue;
    const s = (y * top.w + x) * 4, d = (by * base.w + bx) * 4;
    const sa = top.raw[s + 3] / 255;
    if (sa <= 0) continue;
    const da = base.p[d + 3] / 255;
    const oa = sa + da * (1 - sa);
    for (let k = 0; k < 3; k++) base.p[d + k] = (top.raw[s + k] * sa + base.p[d + k] * da * (1 - sa)) / oa;
    base.p[d + 3] = oa * 255;
  }
}

describe('the Firebog House flames (I440)', () => {
  const branches = HOUSE_ART.firebog.layers.find((l) => l.part === 'branches');

  it('every branches choice with a picture has its flames cut out; the empty one has none', () => {
    const row = HOUSE_FLAMES.firebog;
    assert.equal(row.part, 'branches');
    assert.equal(row.choices.length, branches.art.length);
    branches.art.forEach((art, i) => {
      const c = row.choices[i];
      if (!art) return assert.equal(c, null, `choice ${i + 1}`);
      // Same size and registration as the picture it was cut from.
      assert.deepEqual(c.cut.slice(1), art.slice(1), `choice ${i + 1}`);
      assert.ok(c.flames.length >= 9 && c.flames.length <= 12, `choice ${i + 1}: ${c.flames.length} flames`);
      for (const f of [c.cut, ...c.flames]) {
        assert.match(f[0], HOUSE_FLAMES_FILE);
        assert.ok(existsSync(join(DIR, f[0])) && existsSync(join(DIR, f[0].replace('.webp', '@3x.webp'))), f[0]);
      }
    });
  });

  it('the street draws a Firebog House\'s flames behind its cut branches; the picker and every measure keep the one picture', () => {
    for (const facing of [false, true]) {
      const cfg = defaultHouseConfig('firebog');
      const still = composeHouse('firebog', cfg, facing);
      const lit = composeHouse('firebog', cfg, facing, { flames: true });
      const flames = lit.filter((op) => op.part === 'flame');
      const cut = lit.find((op) => op.part === 'branches');
      assert.ok(flames.length >= 9);
      assert.match(cut.file, /_cut\.webp$/);
      // Every flame just before the cut branches, at their depth.
      const at = lit.indexOf(cut);
      assert.deepEqual(lit.slice(at - flames.length, at), flames);
      for (const f of flames) {
        assert.equal(f.depth, cut.depth);
        assert.equal(f.anchorX, 0.5);
        assert.equal(f.anchorY, 1);
        assert.equal(f.scaleX, still.find((op) => op.part === 'branches').scaleX);
      }
      // The rest is the still house, piece for piece; its box, door and lot do not move.
      assert.deepEqual(lit.filter((op) => op.part !== 'flame' && op.part !== 'branches'), still.filter((op) => op.part !== 'branches'));
      const b0 = houseBounds(still), b1 = houseBounds(lit);
      for (const k of ['l', 'r', 't', 'b']) assert.ok(Math.abs(b0[k] - b1[k]) < 1e-6, `${k}: ${b0[k]} vs ${b1[k]}`);
    }
    assert.equal(composeHouse('firebog', { branches: 10 }, false, { flames: true }).filter((op) => op.part === 'flame').length, 0);
    assert.equal(composeHouse('cottage', null, false, { flames: true }).some((op) => op.part === 'flame'), false);
    assert.ok(housePicture({ chassis: 'firebog', config: defaultHouseConfig('firebog') }).pieces.every((p) => !/flame|_cut/.test(p.file)));
  });

  it('drawn still, the flames behind the cut branches are the old picture (1x and 3x)', { skip: magick ? false : 'needs ImageMagick' }, () => {
    const bad = [];
    for (const [i, c] of HOUSE_FLAMES.firebog.choices.entries()) {
      if (!c) continue;
      const [, ox, oy] = c.cut;
      for (const z of [1, 3]) {
        const name = (f) => join(DIR, z === 3 ? f.replace('.webp', '@3x.webp') : f);
        const old = pixels(name(branches.art[i][0]));
        const base = { w: old.w, h: old.h, p: new Float32Array(old.w * old.h * 4) };
        for (const [f, ax, ay, w, h] of c.flames) over(base, pixels(name(f)), Math.round((ox + ax - w / 2) * z), Math.round((oy + ay - h) * z));
        over(base, pixels(name(c.cut[0])), 0, 0);
        // Premultiplied difference per channel, over the pixels either draws.
        let sum = 0, n = 0, big = 0;
        for (let k = 0; k < old.w * old.h; k++) {
          const a0 = old.raw[k * 4 + 3], a1 = base.p[k * 4 + 3];
          if (a0 === 0 && a1 < 0.5) continue;
          n += 1;
          for (let ch = 0; ch < 3; ch++) {
            const d = Math.abs((old.raw[k * 4 + ch] * a0) / 255 - (base.p[k * 4 + ch] * a1) / 255);
            sum += d;
            if (d > 24) big += 1;
          }
          const da = Math.abs(a0 - a1);
          sum += da;
          if (da > 24) big += 1;
        }
        const mean = sum / (n * 4);
        if (mean > 1.5 || big / n > 0.002) bad.push(`choice ${i + 1} @${z}x: mean ${mean.toFixed(2)}, ${(100 * big / n).toFixed(3)}% over 24`);
      }
    }
    assert.deepEqual(bad, []);
  });

  it('flickers as the mockup: a small lean and stretch, a phase per flame and per house, mirrored facing left', () => {
    let maxLean = 0, maxStretch = 0;
    for (let t = 0; t < 20; t += 0.05) {
      const s = flameShape(t, flamePhase(3, 1.5));
      maxLean = Math.max(maxLean, Math.abs(s.lean));
      maxStretch = Math.max(maxStretch, Math.abs(s.sy - 1));
      assert.ok(s.lit >= 0 && s.lit <= 0.35);
      assert.equal(flameShape(t, 2, true).lean, -flameShape(t, 2, false).lean);
      const g = glowAlpha(t, 2);
      assert.ok(g >= 0.13 - 1e-9 && g <= 0.27 + 1e-9);
    }
    assert.ok(maxLean > 0.03 && maxLean <= 0.06, `lean ${maxLean}`);
    assert.ok(maxStretch > 0.04 && maxStretch <= 0.085, `stretch ${maxStretch}`);
    assert.notEqual(flamePhase(0, 0), flamePhase(1, 0));
    assert.notEqual(flamePhase(0, 0), flamePhase(0, 7));
  });

  it('embers rise from the flame tops, fade, and never pass the cap a house', () => {
    const boxes = Array.from({ length: 11 }, (_, k) => ({ l: k * 50, t: -300, w: 40, h: 60 }));
    const list = [];
    let seed = 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let most = 0;
    for (let f = 0; f < 600; f++) {
      stepEmbers(list, 1 / 60);
      spawnEmbers(list, boxes, 1 / 60, { rand });
      most = Math.max(most, list.length);
      for (const e of list) assert.ok(e.age <= e.life);
    }
    assert.ok(most > 5 && most <= EMBER_CAP, `${most} embers`);
    const e = { x: 0, y: 0, vx: 0, vy: -30, age: 0, life: 2, r: 2, wob: 0 };
    stepEmbers([e], 0.5);
    assert.ok(e.y < 0);
    assert.ok(emberLook({ ...e, age: 1.9 }).alpha < emberLook({ ...e, age: 0.1 }).alpha);
  });

  it('stops when off screen or the tab is hidden, and keeps Glitch\'s still flames under reduced motion', () => {
    const src = read('public/js/house-flames.js');
    assert.match(src, /furnitureAnimAllowed\(\)/);
    assert.match(src, /if \(hidden\)/);
    assert.match(src, /if \(!v\.onScreen\)/);
    const feat = read('public/js/features/homes-feature.js');
    assert.match(feat, /composeHouse\(house\.chassis, house\.config, house\.facingRight, \{ flames: true \}\)/);
    assert.match(feat, /tickHouseFlames\(now/);
  });
});
