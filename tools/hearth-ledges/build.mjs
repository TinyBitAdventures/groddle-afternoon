#!/usr/bin/env node
/**
 * #1095 (Austin 2026-12-08, "Yes, on all five"): the stone ledge a Fireplace draws in front of its
 * firebox is a surface things rest on. Glitch gave a Fireplace two item plats only, the mantel and the
 * firebox floor (items/furniture_fireplace.js 387; each style's plats in items/catalog_furniture.js
 * add_furniture_16, e.g. Rustic 269: y -5 x -21..14 and the mantel), so a gift box let go over the slab
 * beside the firebox fell to the floor. Ours (tools/inventions/inventions.json hearth-ledge-surface).
 *
 * The ledge is measured on each style's drawn art, not typed: on the @3x picture, row by row, the width
 * of the drawn piece (alpha >= ALPHA). A hearth ledge is drawn as a slab wider than the body above it,
 * its top face in perspective: from its back edge (where it first sticks out past the body) to its front
 * edge (where it is widest) the piece widens at least SLOPE px every two rows.
 *   - front: the first row of the bottom 40% within FRONT_GIVE px of the widest row there;
 *   - back: from the front, up two rows at a time while the width shrinks by SLOPE or more, then one
 *     more row when that one still shrinks by SLOPE / 2;
 *   - the line: the middle row of that top face, across the drawn width there less INSET a side.
 * A style in LEDGE_STYLES whose art shows no such step (less than MIN_STEP wider at the front than at
 * the back) is an error, so a redrawn picture can't quietly drop its ledge.
 *
 *   node tools/hearth-ledges/build.mjs           measure and write public/js/hearth-ledges-data.js
 *   node tools/hearth-ledges/build.mjs --check   exit 1 when the data differs from the art
 *   node tools/hearth-ledges/build.mjs --draw=<out.png>   the five styles with their measured lines
 *
 * Needs ImageMagick (`magick`); with none it says so and exits 0 (the test skips its art check).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasMagick, readAlpha } from '../furniture-upgrades/tops.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
export const OUT = join(root, 'public/js/hearth-ledges-data.js');

/** The Fireplace styles that draw a hearth ledge (Austin 2026-12-08: the plain Fireplace, Rustic, Solid Stone, Cozy Country Oven, Modern). */
export const LEDGE_STYLES = Object.freeze(['', '269', '413', '716', '717']);
/** Alpha (0-255) that counts as the drawn piece. */
export const ALPHA = 128;
/** 1x px the front edge may be narrower than the widest row. */
export const FRONT_GIVE = 2;
/** 1x px the top face widens over two rows. */
export const SLOPE = 2;
/** 1x px the front must stick out past the back for a ledge. */
export const MIN_STEP = 8;
/** 1x px left off each end of the line (as a piece's top surface leaves 6 px a side). */
export const INSET = 6;
/** Share of the art's height, from the top, where the search for the ledge starts. */
export const BAND = 0.6;

/** The art each ledge style draws: { id, path } with path under public/ (the @3x file). */
export async function ledgeArt() {
  const { FURNITURE_CATALOG } = await import(join(root, 'public/js/homes-catalog.js'));
  const { FURNITURE_UPGRADES } = await import(join(root, 'public/js/furniture-upgrades-data.js'));
  return LEDGE_STYLES.map((id) => {
    if (!id) return { id, path: FURNITURE_CATALOG.furniture_fireplace.art.path.replace(/\.(png|webp)$/, '@3x.webp') };
    return { id, path: FURNITURE_UPGRADES.furniture_fireplace.upgrades[id].art.path };
  });
}

/**
 * PURE: the hearth ledge on a picture's alpha ({ w, h, a } at k times 1x), as [h, x1, x2] in 1x px:
 * h over the art's bottom edge, x from its middle; null when the art draws no ledge.
 */
export function measureLedge({ w, h, a }, k = 3) {
  const W = w / k;
  const H = Math.round(h / k);
  const row = (r) => {
    const y = Math.min(h - 1, r * k + Math.floor(k / 2));
    let l = -1;
    let rt = -1;
    for (let x = 0; x < w; x += 1) {
      if (a[y * w + x] >= ALPHA) {
        if (l < 0) l = x;
        rt = x;
      }
    }
    return l < 0 ? null : { l: l / k - W / 2, r: (rt + 1) / k - W / 2, w: (rt + 1 - l) / k };
  };
  const rows = [];
  for (let r = 0; r < H; r += 1) rows.push(row(r));
  const start = Math.floor(H * BAND);
  let widest = 0;
  for (let r = start; r < H; r += 1) if (rows[r]) widest = Math.max(widest, rows[r].w);
  let front = -1;
  for (let r = start; r < H; r += 1) {
    if (rows[r] && rows[r].w >= widest - FRONT_GIVE) {
      front = r;
      break;
    }
  }
  if (front < 0) return null;
  let back = front;
  while (back - 2 >= start && rows[back - 2] && rows[back].w - rows[back - 2].w >= SLOPE) back -= 2;
  if (rows[back - 1] && rows[back].w - rows[back - 1].w >= SLOPE / 2) back -= 1;
  if (rows[front].w - rows[back].w < MIN_STEP) return null;
  const mid = Math.round((back + front) / 2);
  const at = rows[mid];
  return [H - mid, Math.round(at.l + INSET), Math.round(at.r - INSET)];
}

/** Every ledge style measured: { id: [h, x1, x2] }; throws on a style whose art shows none. */
export async function measureAll() {
  const out = {};
  for (const { id, path } of await ledgeArt()) {
    const got = measureLedge(readAlpha(join(root, 'public', path)));
    if (!got) throw new Error(`furniture_fireplace ${id || 'plain'}: no hearth ledge on ${path}`);
    out[id] = got;
  }
  return out;
}

/** PURE: the data module's text. */
export function render(ledges) {
  const rows = LEDGE_STYLES.map((id) => `  ${JSON.stringify(id)}: Object.freeze([${ledges[id].join(', ')}]),`);
  return [
    '// Generated by tools/hearth-ledges/build.mjs from the Fireplace art: do not edit.',
    '// #1095 (Austin 2026-12-08): each style\'s drawn hearth ledge, [h, x1, x2] in the art\'s 1x px: h over the',
    '// art\'s bottom edge, x from its middle, facing right. Keyed by upgrade id, \'\' for the plain Fireplace.',
    'export const HEARTH_LEDGES = Object.freeze({',
    ...rows,
    '});',
    '',
  ].join('\n');
}

/** The five styles side by side with the measured line drawn in red (a PNG of the @3x art). */
function draw(ledges, art, out) {
  const tiles = [];
  for (const { id, path } of art) {
    const file = join(root, 'public', path);
    const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', file]).toString().trim().split(' ').map(Number);
    const [lh, x1, x2] = ledges[id];
    const y = h - lh * 3;
    const tile = join(dirname(out), `ledge-${id || 'plain'}.png`);
    execFileSync('magick', [file, '-background', '#eef', '-flatten', '-stroke', 'red', '-strokewidth', '3',
      '-draw', `line ${w / 2 + x1 * 3},${y} ${w / 2 + x2 * 3},${y}`, '-gravity', 'south', '-crop', `${w}x${Math.min(h, 360)}+0+0`, '+repage',
      '-gravity', 'east', '-splice', '24x0', tile]);
    tiles.push(tile);
  }
  execFileSync('magick', [...tiles, '-background', 'white', '-gravity', 'south', '+append', out]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!hasMagick()) {
    console.log('hearth-ledges: no ImageMagick (magick); nothing measured');
    process.exit(0);
  }
  const ledges = await measureAll();
  const text = render(ledges);
  const drawTo = process.argv.find((a) => a.startsWith('--draw='))?.slice(7);
  if (drawTo) draw(ledges, await ledgeArt(), drawTo);
  if (process.argv.includes('--check')) {
    const now = readFileSync(OUT, 'utf8');
    if (now !== text) {
      console.error('hearth-ledges: public/js/hearth-ledges-data.js is stale; run node tools/hearth-ledges/build.mjs');
      process.exit(1);
    }
    console.log('hearth-ledges: up to date');
  } else {
    writeFileSync(OUT, text);
    console.log(JSON.stringify(ledges));
  }
}
