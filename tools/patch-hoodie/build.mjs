#!/usr/bin/env node
/**
 * The Patch Hoodie's article (lane devlook, Austin 2026-12-12: a unique look for the administrator;
 * inventions patch-hoodie). Tiny Speck's plain hoodie (glitch-avatars/wardrobe/coat/plain_hoodie.swf, CC0,
 * as converted in public/assets/avatar/articles/coat/plain_hoodie.json) with one more shape on its front
 * (coatClose, the side of the hoodie facing us): the chest print, a bitmap fill of
 * public/assets/avatar/team/patch-print.png placed where Tiny Speck's star hoodie puts its star.
 *
 * Writes public/assets/avatar/team/patch_hoodie.json and patch_hoodie.idle.json, never under
 * assets/avatar/articles/ (tools/avatar-compositor/build.mjs rebuilds that folder from the SWFs, and nothing
 * there may name the hoodie: it is in no catalog). The game draws it through js/patch-hoodie.js.
 *
 * Swapping the print is a file drop: a new patch-print.png (square, transparent), then this script, which
 * fits the PNG's own size into the print's box (PRINT.box) and keeps a transparent edge round it.
 *
 *   node tools/patch-hoodie/build.mjs           write both files
 *   node tools/patch-hoodie/build.mjs --check   exit 1 when they are not what plain_hoodie and the PNG give
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const AVATAR = join(ROOT, 'public/assets/avatar');
const BASE = join(AVATAR, 'articles/coat/plain_hoodie');
const OUT = join(AVATAR, 'team/patch_hoodie');

/**
 * The print: its bitmap id and file (from assets/avatar/), and its box in the hoodie front's own units: the
 * star hoodie's star (star_hoodie.json coatClose shape 22 at 1.3, -20, 10.65 x 11.05) on the same front,
 * a touch smaller so a leaf reads as a badge.
 */
export const PRINT = Object.freeze({
  id: 9001,
  shape: 9001,
  file: 'team/patch-print.png',
  box: Object.freeze([2.2, -19.4, 9.4, 9.4]),
});

/** A PNG's width and height from its IHDR. */
export function pngSize(bytes) {
  const b = Buffer.from(bytes);
  if (b.length < 24 || b.toString('latin1', 1, 4) !== 'PNG') throw new Error('not a PNG');
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const r4 = (n) => Math.round(n * 10000) / 10000;

/** The article: plain_hoodie's, its front carrying the print on every frame. */
export function buildArticle(base, png) {
  const { w, h } = pngSize(png);
  const [x, y, bw, bh] = PRINT.box;
  const data = JSON.parse(JSON.stringify(base));
  data.name = 'patch_hoodie';
  data.source = `${base.source}; chest print team/patch-print.png (ours, tools/patch-hoodie/build.mjs)`;
  data.shapes[String(PRINT.shape)] = {
    b: [0, 0, bw, bh],
    p: [{ d: `M0 0L${bw} 0L${bw} ${bh}L0 ${bh}Z`, f: { t: 'b', id: PRINT.id, m: [r4(bw / w), 0, 0, r4(bh / h), 0, 0] } }],
  };
  data.bitmaps = { ...(data.bitmaps || {}), [String(PRINT.id)]: PRINT.file };
  const front = data.parts.coatClose;
  if (!front?.variants?.length) throw new Error('plain_hoodie has no coatClose');
  front.variants = front.variants.map((ops) => [...ops, { s: PRINT.shape, m: [1, 0, 0, 1, x, y] }]);
  return data;
}

/** The idle file: plain_hoodie's (its idle frames reuse the front's core variants, so they carry the print). */
export function buildIdle(baseIdle) {
  return JSON.parse(JSON.stringify(baseIdle));
}

function main() {
  const check = process.argv.includes('--check');
  const base = JSON.parse(readFileSync(`${BASE}.json`, 'utf8'));
  const baseIdle = JSON.parse(readFileSync(`${BASE}.idle.json`, 'utf8'));
  const png = readFileSync(join(AVATAR, PRINT.file));
  const files = [[`${OUT}.json`, JSON.stringify(buildArticle(base, png))], [`${OUT}.idle.json`, JSON.stringify(buildIdle(baseIdle))]];
  let stale = 0;
  for (const [file, text] of files) {
    let had = '';
    try { had = readFileSync(file, 'utf8'); } catch { /* new */ }
    if (had === text) continue;
    if (check) {
      console.error(`stale: ${file.slice(ROOT.length + 1)} (run node tools/patch-hoodie/build.mjs)`);
      stale += 1;
    } else {
      writeFileSync(file, text);
      console.log(`wrote ${file.slice(ROOT.length + 1)}`);
    }
  }
  if (check && stale) process.exit(1);
  if (check) console.log('patch hoodie up to date');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
