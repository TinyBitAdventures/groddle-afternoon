#!/usr/bin/env node
/**
 * #1060 follow-up (Austin 2026-12-07 on the porch shot: "the text on the sign isn't quite rotated enough to look
 * straight on the sign itself"): the slant of the name plank's board (Tiny Speck's groddle_sign_blank_plank,
 * CC0), measured from the art, and the middle of its face between the nails. js/treehouse-name-plank.js keeps
 * the answer (TREEHOUSE_PLANK.angle, faceX, faceY); --check says when it differs.
 *
 * - The edges: in each column across the board's middle 84% (clear of its ragged ends), the topmost and the
 *   bottommost wood pixel (opaque, brown: red well over blue; the soft grey shadow round the board is not wood).
 *   A least-squares line through each (once more without the points over 3 px off it); the angle the mean of the
 *   two (radians, y down: negative rises to the right).
 * - The nails: the grey heads (opaque, red near blue, not dark) inside the board, left and right clusters; the face's
 *   middle x halfway between their middles, its y halfway between the two edges there. As parts of the art's size.
 *
 * Pixels from `dwebp -pam` (libwebp's tools).
 *
 *   node tools/measure-plank-angle.mjs           print the measure
 *   node tools/measure-plank-angle.mjs --check   exit 1 when js/treehouse-name-plank.js differs
 */
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { GAME_DIR } from './repos.mjs';

export const PLANK_ART = join(GAME_DIR, 'public/assets/decos/groddle/groddle_sign_blank_plank@1.5x.webp');

/** RGBA pixels of a WebP ({ w, h, d }), via dwebp; null without dwebp. */
export function webpPixels(file) {
  let b;
  try {
    b = execFileSync('dwebp', ['-quiet', '-pam', file, '-o', '-'], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
  const head = b.toString('latin1', 0, 200);
  const end = head.indexOf('ENDHDR\n') + 'ENDHDR\n'.length;
  return { w: Number(/WIDTH (\d+)/.exec(head)[1]), h: Number(/HEIGHT (\d+)/.exec(head)[1]), d: b.subarray(end) };
}

const isWood = (r, g, b, a) => a >= 200 && r - b >= 25 && r >= 40;
const isNail = (r, g, b, a) => a >= 200 && r >= 90 && g >= 85 && r - b <= 40;

/** A least-squares line y = m x + c through points, refit once without those over `cut` px off. PURE. */
export function fitLine(pts, cut = 3) {
  const fit = (p) => {
    const n = p.length;
    const sx = p.reduce((s, q) => s + q.x, 0);
    const sy = p.reduce((s, q) => s + q.y, 0);
    const sxx = p.reduce((s, q) => s + q.x * q.x, 0);
    const sxy = p.reduce((s, q) => s + q.x * q.y, 0);
    const m = (n * sxy - sx * sy) / (n * sxx - sx * sx);
    return { m, c: (sy - m * sx) / n };
  };
  const a = fit(pts);
  const kept = pts.filter((q) => Math.abs(q.y - (a.m * q.x + a.c)) <= cut);
  return kept.length >= pts.length / 2 ? fit(kept) : a;
}

/** The board's edges, slant and face middle from its pixels. PURE. */
export function measurePlank({ w, h, d }) {
  const at = (x, y) => {
    const i = (y * w + x) * 4;
    return [d[i], d[i + 1], d[i + 2], d[i + 3]];
  };
  const cols = [];
  for (let x = 0; x < w; x += 1) {
    let top = -1;
    let bottom = -1;
    for (let y = 0; y < h; y += 1) {
      if (!isWood(...at(x, y))) continue;
      if (top < 0) top = y;
      bottom = y;
    }
    if (top >= 0) cols.push({ x, top, bottom });
  }
  const x0 = cols[0].x;
  const x1 = cols[cols.length - 1].x;
  const mid = cols.filter((c) => c.x >= x0 + 0.08 * (x1 - x0) && c.x <= x1 - 0.08 * (x1 - x0));
  const top = fitLine(mid.map((c) => ({ x: c.x, y: c.top })));
  const bottom = fitLine(mid.map((c) => ({ x: c.x, y: c.bottom })));
  const angle = (Math.atan(top.m) + Math.atan(bottom.m)) / 2;
  // The nails: light grey heads between the edges.
  const nails = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!isNail(...at(x, y))) continue;
      if (y < top.m * x + top.c + 2 || y > bottom.m * x + bottom.c - 2) continue;
      nails.push(x);
    }
  }
  const half = (x0 + x1) / 2;
  const meanOf = (a) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
  const left = nails.filter((x) => x < half);
  const right = nails.filter((x) => x >= half);
  const fx = left.length && right.length ? (meanOf(left) + meanOf(right)) / 2 : half;
  const fy = (top.m * fx + top.c + bottom.m * fx + bottom.c) / 2;
  return {
    angle,
    top,
    bottom,
    topDeg: (Math.atan(top.m) * 180) / Math.PI,
    bottomDeg: (Math.atan(bottom.m) * 180) / Math.PI,
    nails: { left: meanOf(left), right: meanOf(right), n: nails.length },
    faceX: fx / w,
    faceY: fy / h,
  };
}

async function main(argv) {
  const px = webpPixels(PLANK_ART);
  if (!px) {
    console.error('needs dwebp (libwebp)');
    process.exit(2);
  }
  const m = measurePlank(px);
  const r = (v, k = 4) => Number(v.toFixed(k));
  const want = { angle: r(m.angle), faceX: r(m.faceX, 3), faceY: r(m.faceY, 3) };
  console.log(`top edge ${m.topDeg.toFixed(2)} deg, bottom ${m.bottomDeg.toFixed(2)} deg; nails at x ${m.nails.left.toFixed(1)} and ${m.nails.right.toFixed(1)} (${m.nails.n} px)`);
  console.log(`TREEHOUSE_PLANK angle ${want.angle} (${((want.angle * 180) / Math.PI).toFixed(2)} deg), faceX ${want.faceX}, faceY ${want.faceY}`);
  if (argv.includes('--check')) {
    const { TREEHOUSE_PLANK } = await import('../public/js/treehouse-name-plank.js?v=dff9b5e9');
    const have = { angle: TREEHOUSE_PLANK.angle, faceX: TREEHOUSE_PLANK.faceX, faceY: TREEHOUSE_PLANK.faceY };
    if (JSON.stringify(have) !== JSON.stringify(want)) {
      console.error(`js/treehouse-name-plank.js has ${JSON.stringify(have)}; the art says ${JSON.stringify(want)}`);
      process.exit(1);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main(process.argv.slice(2));
