#!/usr/bin/env node
/**
 * The Snap Frame's art (#897, register G332), drawn from Tiny Speck's own CC0 item SWF
 * (glitch-items furniture/furniture_base/furniture_snap_frame/furniture_snap_frame.swf and its .as).
 * The SWF has no bitmap: it is two flat shapes the item's script sizes round the picture, so the
 * piece is redrawn here from their numbers, at the size the server asked for:
 *
 * - DefineShape 1, `snap_frame` (maincontainer_mc depth 1): one solid fill, #000033.
 * - DefineShape 3, `snap_matte` (depth 3): solid #fff9f5, with an inner DropShadowFilter on its
 *   PlaceObject3: black, alpha 1, blur 2 x 2, angle 90 degrees, distance 1, strength 1, 2 passes.
 * - furniture_snap_frame.as initializehead: frame_w 5, matte_w 10 (border 15); the frame is the
 *   picture plus the border each way, its bottom centre on the item's point (y -height, x -width/2);
 *   the matte is the frame less frame_w each way.
 * - items/furniture_snap_frame.js getExtraConfig 382-407: snap_w 144, snap_h 70 (one of the .as's
 *   own config_options), the picture centred 15 + 70/2 = 50 px over the point (delta_y).
 *
 * So the frame is 174 x 100, the matte 164 x 90 inset 5, the picture 144 x 70 inset 15
 * (js/snap-frame.js SNAP_FRAME). The shadow is the filter worked out for a rectangle: the blurred
 * outside (two box passes of width 2, a triangle kernel 4 px wide), moved 1 px down, inside the matte.
 *
 * Writes public/assets/sprites/furniture/furniture_snap_frame.webp (1x, as every furniture frame) and
 * its @3x render beside it, registered as tools/quoin-art registers its sheet: an entry in
 * tools/vector-sprites/results.json (first drawn at 3x, as the other furniture stills) and the
 * generated public/js/sprite-hires.js. The pack icon is the item's own iconic frame (the OGA icon
 * and its 3x render, js/icon-hires.js), the SWF at its default 100 x 100 config, so it is left as it is.
 *
 * I342: also the Small and Large frames (sizeFrames), the same shapes round their own picture sizes.
 *
 *   node tools/snap-frame/build.mjs           write them (then node tools/module-keys/build.mjs)
 *   node tools/snap-frame/build.mjs --check   exit 1 when a file or the results entry differs from a fresh render
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePng } from '../builder/art-image.mjs';
import { pngBufferToWebp, writeLosslessWebp } from '../webp-lossless.mjs';
import { SNAP_FRAME_SIZES, snapFrameGeometry, snapFrameSizeArt } from '../../public/js/snap-frame.js?v=74b8dfd1';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The numbers read from the SWF and its script (see the header). */
export const SNAP_FRAME_SOURCE = Object.freeze({
  swf: 'glitch-items/furniture/furniture_base/furniture_snap_frame/furniture_snap_frame.swf',
  as: 'glitch-items/furniture/furniture_base/furniture_snap_frame/furniture_snap_frame.as',
  frameW: 5,
  matteW: 10,
  snapW: 144,
  snapH: 70,
  frameColor: [0x00, 0x00, 0x33],
  matteColor: [0xff, 0xf9, 0xf5],
  shadow: Object.freeze({ alpha: 1, blur: 2, passes: 2, distance: 1, angle: 90, strength: 1 }),
});

const S = SNAP_FRAME_SOURCE;
const BORDER = S.frameW + S.matteW;
export const SNAP_FRAME_ART_W = S.snapW + BORDER * 2;
export const SNAP_FRAME_ART_H = S.snapH + BORDER * 2;
export const ART_PATH = 'public/assets/sprites/furniture/furniture_snap_frame.webp';
export const HIRES_PATH = 'public/assets/sprites/furniture/furniture_snap_frame@3x.webp';
const RESULTS = join(root, 'tools/vector-sprites/results.json');
const SHEET = ART_PATH.replace(/^public\//, '');

/**
 * PURE: the share of a triangle kernel 2 * blur wide (two box passes of width `blur`) at or left
 * of t, centred on 0.
 */
function kernelCdf(t, half) {
  if (t <= -half) return 0;
  if (t >= half) return 1;
  const h2 = 2 * half * half;
  return t < 0 ? (t + half) ** 2 / h2 : 1 - (half - t) ** 2 / h2;
}

/** PURE: the matte's inner shadow alpha at a point (art px), the filter worked out for its rectangle. */
export function matteShadow(x, y, artW = SNAP_FRAME_ART_W, artH = SNAP_FRAME_ART_H) {
  const half = (S.shadow.blur * S.shadow.passes) / 2;
  const l = S.frameW;
  const r = artW - S.frameW;
  const t = S.frameW;
  const b = artH - S.frameW;
  // angle 90: the shadow falls straight down by `distance`, so the outside is read 1 px up.
  const dy = S.shadow.distance * Math.sin((S.shadow.angle * Math.PI) / 180);
  const dx = S.shadow.distance * Math.cos((S.shadow.angle * Math.PI) / 180);
  const sx = x - dx;
  const sy = y - dy;
  const inX = kernelCdf(sx - l, half) - kernelCdf(sx - r, half);
  const inY = kernelCdf(sy - t, half) - kernelCdf(sy - b, half);
  return Math.max(0, Math.min(1, (1 - inX * inY) * S.shadow.alpha * S.shadow.strength));
}

/** PURE: the colour of the art at a point (art px) of a frame artW x artH (the Medium's by default): [r, g, b]. */
export function artColour(x, y, artW = SNAP_FRAME_ART_W, artH = SNAP_FRAME_ART_H) {
  const inMatte = x >= S.frameW && x < artW - S.frameW && y >= S.frameW && y < artH - S.frameW;
  if (!inMatte) return S.frameColor;
  const a = matteShadow(x, y, artW, artH);
  return S.matteColor.map((c) => c * (1 - a));
}

/**
 * PURE: the frame drawn `w` x `h` px (4 x 4 samples a pixel): { w, h, px } RGBA, opaque, as the
 * SWF's two shapes cover the whole piece.
 */
export function renderSnapFrame(w = SNAP_FRAME_ART_W, h = SNAP_FRAME_ART_H, artW = SNAP_FRAME_ART_W, artH = SNAP_FRAME_ART_H) {
  const px = new Uint8Array(w * h * 4);
  const kx = artW / w;
  const ky = artH / h;
  const n = 4;
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const sum = [0, 0, 0];
      for (let a = 0; a < n; a += 1) {
        for (let b = 0; b < n; b += 1) {
          const c = artColour((i + (a + 0.5) / n) * kx, (j + (b + 0.5) / n) * ky, artW, artH);
          sum[0] += c[0];
          sum[1] += c[1];
          sum[2] += c[2];
        }
      }
      const o = (j * w + i) * 4;
      px[o] = Math.round(sum[0] / (n * n));
      px[o + 1] = Math.round(sum[1] / (n * n));
      px[o + 2] = Math.round(sum[2] / (n * n));
      px[o + 3] = 255;
    }
  }
  return { w, h, px };
}

/**
 * I342 (Austin 2026-12-11): the Small and Large frames (js/snap-frame.js SNAP_FRAME_SIZES), the same two
 * shapes drawn round their picture sizes with the border at its own width, as the SWF's script drew the
 * frame round whatever snap_w and snap_h the server sent. Each: { key, artW, artH, art, hires } (paths
 * under public/); Medium is the plain frame above.
 */
export function sizeFrames() {
  return SNAP_FRAME_SIZES.filter((s) => s.key !== 'medium').map((s) => {
    const g = snapFrameGeometry(s.id);
    const art = `public/${snapFrameSizeArt(s.key)}`;
    return { key: s.key, artW: g.artW, artH: g.artH, art, hires: art.replace(/\.webp$/, '@3x.webp') };
  });
}

function outputs() {
  return [
    [ART_PATH, encodePng(renderSnapFrame())],
    [HIRES_PATH, encodePng(renderSnapFrame(SNAP_FRAME_ART_W * 3, SNAP_FRAME_ART_H * 3))],
    ...sizeFrames().flatMap((f) => [
      [f.art, encodePng(renderSnapFrame(f.artW, f.artH, f.artW, f.artH))],
      [f.hires, encodePng(renderSnapFrame(f.artW * 3, f.artH * 3, f.artW, f.artH))],
    ]),
  ];
}

/** PURE: how near the 3x render's 3:1 box downscale is to the 1x (1 - mean absolute channel error / 255). */
export function downscaleScore(one, three) {
  let err = 0;
  for (let y = 0; y < one.h; y += 1) {
    for (let x = 0; x < one.w; x += 1) {
      for (let c = 0; c < 3; c += 1) {
        let sum = 0;
        for (let j = 0; j < 3; j += 1) for (let i = 0; i < 3; i += 1) sum += three.px[((y * 3 + j) * three.w + x * 3 + i) * 4 + c];
        err += Math.abs(sum / 9 - one.px[(y * one.w + x) * 4 + c]);
      }
    }
  }
  return Math.round((1 - err / (one.w * one.h * 3 * 255)) * 10000) / 10000;
}

/**
 * The results.json entry (tools/vector-sprites) that lists the 3x frame in js/sprite-hires.js; with a
 * size frame (sizeFrames), that frame's.
 */
export function resultsEntry(size = null) {
  const w = size?.artW || SNAP_FRAME_ART_W;
  const h = size?.artH || SNAP_FRAME_ART_H;
  const score = downscaleScore(renderSnapFrame(w, h, w, h), renderSnapFrame(w * 3, h * 3, w, h));
  return {
    animal: size ? `furniture_snap_frame_${size.key}` : 'furniture_snap_frame',
    source: 'tools/snap-frame',
    swf: SNAP_FRAME_SOURCE.swf.replace(/^glitch-items\//, ''),
    status: 'ok',
    hires: (size?.hires || HIRES_PATH).replace(/^public\//, ''),
    cells: 1,
    fw: w,
    fh: h,
    scoreKind: 'the SWF shapes drawn at 3x vs at 1x (3:1 box downscale)',
    score,
    minFrame: score,
    drift: [],
    firstDraw: true,
    frameScores: [score],
  };
}

async function main() {
  const check = process.argv.includes('--check');
  let stale = 0;
  for (const [rel, png] of outputs()) {
    const file = join(root, rel);
    if (check) {
      const same = existsSync(file) && pngBufferToWebp(png).equals(readFileSync(file));
      if (!same) {
        stale += 1;
        console.error(`stale: ${rel}`);
      }
    } else {
      writeLosslessWebp(file, png);
      console.log(`wrote ${rel}`);
    }
  }
  const results = JSON.parse(readFileSync(RESULTS, 'utf8'));
  const entries = [[SHEET, resultsEntry()], ...sizeFrames().map((f) => [f.art.replace(/^public\//, ''), resultsEntry(f)])];
  if (check) {
    for (const [sheet, entry] of entries) {
      if (JSON.stringify(results[sheet]) !== JSON.stringify(entry)) {
        stale += 1;
        console.error(`stale: tools/vector-sprites/results.json ${sheet}`);
      }
    }
    if (stale) process.exit(1);
    console.log('snap frame art is current');
    return;
  }
  for (const [sheet, entry] of entries) results[sheet] = entry;
  writeFileSync(RESULTS, `${JSON.stringify(results, null, 1)}\n`);
  const { writeModule } = await import('../vector-sprites/build.mjs');
  writeModule(results);
  console.log('registered in tools/vector-sprites/results.json and public/js/sprite-hires.js');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
