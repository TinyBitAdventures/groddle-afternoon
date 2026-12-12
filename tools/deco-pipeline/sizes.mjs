#!/usr/bin/env node
/**
 * The canvas of every street deco and house wallpaper picture, kept so a re-render can never move
 * one (issue #3, lane smooth2, 2026-12-03: decos and wallpaper rendered again with FFDec's MSAA
 * renderer, each on its exact old canvas).
 *
 * tools/deco-pipeline/sizes.json lists, for every file under public/assets/decos/ and
 * public/assets/homes/wallpaper/, its width x height in pixels; for an animated deco's strip data
 * (decos/animated/<name>.json) its logical size and every strip's frame rects (where each trimmed
 * frame sits on the deco's canvas: the anchoring). A street places a deco by its file's size (the
 * 2x file is the deco's logical size; the others carry their resolution in the name), so the same
 * sizes and rects mean no placement moves. A sharp copy (sharp.py's <name>@<res>x.webp) may give way
 * to the deco's own SVG, which is drawn at the same logical size.
 *
 *   node tools/deco-pipeline/sizes.mjs           write sizes.json from the files as they are
 *   node tools/deco-pipeline/sizes.mjs --check   exit 1 when a listed file is gone or its size or
 *                                                rects changed (tests/deco-sizes.test.js)
 *
 * Written from main at 3a2eb830cb3 (v0.92.0); regenerate only for a deliberate change of canvas.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const OUT = join(ROOT, 'tools/deco-pipeline/sizes.json');
export const FOLDERS = ['public/assets/decos', 'public/assets/homes/wallpaper'];

/** [width, height] of a WebP (VP8, VP8L or VP8X) or PNG, from its header; null for anything else. */
export function imageSize(file) {
  const b = readFileSync(file);
  if (b.toString('ascii', 1, 4) === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return null; // not a picture (a placeholder text file)
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return [1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff)];
  }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

/** The animated strip data that places frames: logical size and each strip's frame rects. */
function animShape(file) {
  const j = JSON.parse(readFileSync(file, 'utf8'));
  return { size: j.size, strips: (j.strips || []).map((s) => ({ file: s.file, res: s.res, w: s.w, h: s.h, rects: s.rects })) };
}

/** { path: [w, h] | {size, strips} } for every picture and animated strip file, as the files are now. */
export function measure(root = ROOT) {
  const out = {};
  for (const folder of FOLDERS) {
    const dir = join(root, folder);
    if (!existsSync(dir)) continue;
    for (const p of walk(dir)) {
      const rel = relative(join(root, 'public/assets'), p);
      if (/\.(webp|png)$/.test(p)) {
        const size = imageSize(p);
        if (size) out[rel] = size;
      }
      else if (rel.startsWith('decos/animated/') && p.endsWith('.json')) out[rel] = animShape(p);
    }
  }
  return out;
}

export function sizesText(rows) {
  const keys = Object.keys(rows).sort();
  return `{"format":"groddle-deco-sizes/1","count":${keys.length},"files":{\n${keys.map((k) => `${JSON.stringify(k)}:${JSON.stringify(rows[k])}`).join(',\n')}\n}}\n`;
}

/** PURE: whether `have` holds another sized sharp copy of `name` whose logical size is `logical` [w, h], to a pixel. */
export function resizedSharp(have, name, logical) {
  const re = new RegExp(`^decos/groddle/${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}@([\\d.]+)x\\.webp$`);
  return Object.entries(have).some(([rel, size]) => {
    const m = re.exec(rel);
    if (!m || m[1] === '1.5' || !Array.isArray(size)) return false;
    const res = Number(m[1]);
    return size.every((n, i) => Math.abs(n / res - logical[i]) <= 1);
  });
}

/** Problems: listed files gone, or with another size (or other strip rects), against sizes.json. */
export function sizeDrift(root = ROOT) {
  const want = JSON.parse(readFileSync(OUT, 'utf8')).files;
  const have = measure(root);
  const out = [];
  for (const [rel, w] of Object.entries(want)) {
    // A sized sharp copy (tools/deco-pipeline/sharp.py, <name>@<res>x.webp) that the deco's own vector
    // SVG replaced: js/deco-hires.js draws either at the deco's logical size, so nothing moves.
    const sharp = /^decos\/groddle\/(.+)@([\d.]+)x\.webp$/.exec(rel);
    if (!(rel in have) && sharp && sharp[2] !== '1.5' && existsSync(join(root, 'public/assets/decos/groddle', `${sharp[1]}.svg`))) continue;
    // One sharp.py sized again at another resolution (its rule moved with the deco's placements): the new
    // copy carries its resolution in its name, so it is the same logical canvas when its size over that
    // resolution is the old size over the old one (to a pixel), and nothing moves.
    if (!(rel in have) && sharp && sharp[2] !== '1.5' && Array.isArray(w) && resizedSharp(have, sharp[1], w.map((n) => n / Number(sharp[2])))) continue;
    if (!(rel in have)) out.push(`${rel}: gone`);
    else if (JSON.stringify(have[rel]) !== JSON.stringify(w)) {
      out.push(Array.isArray(w) ? `${rel}: ${w.join('x')} -> ${have[rel].join('x')}` : `${rel}: its strips' size or frame rects changed`);
    }
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--check')) {
    const bad = sizeDrift();
    for (const b of bad.slice(0, 50)) console.log(b);
    console.log(bad.length ? `${bad.length} changed` : 'ok');
    process.exit(bad.length ? 1 : 0);
  }
  const rows = measure();
  writeFileSync(OUT, sizesText(rows));
  console.log(`${Object.keys(rows).length} files -> ${relative(ROOT, OUT)}`);
}
