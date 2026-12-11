#!/usr/bin/env node
/**
 * #1185, #1155, idea I348 (Austin 2026-12-11): "I can put things on my bookshelf, but not in it." The
 * shelves a piece's art draws hold things, not only its top. Glitch gave the Bookcase no item plats at
 * all (items/furniture_bookcase.js, placement_set "bookshelf"; GSJS include/furniture.js 201-209 and
 * glitch-client HandOfDecorator.as 956-967, 1003 set a stack only on a plat), so nothing rested in it.
 * Ours (tools/inventions/inventions.json shelf-lines), the hearth ledge's way generalised
 * (tools/hearth-ledges/build.mjs): each line measured on the piece's drawn @3x art, not typed.
 *
 * Two kinds of piece:
 *   - case: a piece with an open front between side posts (the Bookcases, the Wine Cabinet's glass
 *     shelf, the Danish Modern Side Table's cubby). Over the middle 30% of the art's columns (35% to
 *     65%), each 1x row is a plank row when at least PLANK of its pixels are the piece's frame, else
 *     an opening row. A frame pixel is opaque (alpha >= ALPHA) and, when the case has a drawn back
 *     panel (the middle is mostly opaque), more than DELTA in colour from the panel (the colour most
 *     rows' middles share, or the darkest: SHELF_PIECES `back`); a see-through back (the plain Bookcase's faint one, the
 *     Brass & Pipe and Groddle Branch frames) counts by alpha alone. An opening is a run of at least
 *     MIN_OPEN opening rows with a plank run over it and under it; the plank under it is the shelf.
 *       - the line: TOP_IN px under the shelf plank's top row (on its top face, near the back);
 *       - its ends: from each side of the art in, past the first EDGE_RUN columns running that are
 *         frame in at least POST of the lower half of the opening's rows (a side post), facing right;
 *       - its ceiling: the opening's top row (under the plank or top over it), where what stands on
 *         the shelf is cut off, as are the posts' sides (js/home-decor.js shelfClip).
 *     The top plank holds things already (js/home-decor.js surfaceHeight) and is not a line here.
 *   - riser: a raised shelf over the piece's top (the Student Glass Desk's glass riser): from the art's
 *     first drawn row (alpha >= RISER_ALPHA) down while the drawn width holds at least half its widest;
 *     the line at the middle of those rows, across the drawn width there. It is open
 *     above, so what stands on it is not cut (ceiling 0).
 * A piece in SHELF_PIECES whose art shows no shelf is an error, so a redrawn picture can't quietly
 * drop one.
 *
 * Each line is [h, x1, x2, ceil] in the art's 1x px: h and ceil over the art's bottom edge, x1 <= x2
 * the opening's (or riser's) ends from the art's middle, facing right. The game scales them by the
 * piece's scale, mirrors them for a piece facing left and rests things SHELF_INSET inside the ends
 * (js/home-decor.js shelfLines, restLines).
 *
 *   node tools/shelf-lines/build.mjs           measure and write public/js/shelf-lines-data.js
 *   node tools/shelf-lines/build.mjs --check   exit 1 when the data differs from the art
 *   node tools/shelf-lines/build.mjs --draw=<out.png>   every piece with its measured lines
 *   node tools/shelf-lines/build.mjs --survey=<class>[:<id>]   what the case measure finds on any piece
 *
 * Needs ImageMagick (`magick`); with none it says so and exits 0 (the test skips its art check).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasMagick } from '../furniture-upgrades/tops.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
export const OUT = join(root, 'public/js/shelf-lines-data.js');

/**
 * The pieces whose art draws shelves (Austin 2026-12-11): [class, upgrade id ('' for the plain piece),
 * kind, options]. Options: `band`, the rows searched as [from, to] shares of the art's height from its
 * bottom (the whole art when left out); `back: 'dark'` for a back panel that is the darkest thing in
 * the search (the Wine Cabinet's, behind its hanging glasses), not the colour most rows share. The
 * Wine Cabinet's search keeps to its glass shelf (its doors above and below are shut); the Danish
 * Modern Side Table's to its cubby under the top.
 * Left out: the Wood Side Table (67), whose slot over its drawer is too low to hold anything (MIN_OPEN).
 */
export const SHELF_PIECES = Object.freeze([
  ['furniture_bookcase', '', 'case'],
  ['furniture_bookcase', '32', 'case'],
  ['furniture_bookcase', '9101', 'case'],
  ['furniture_bookcase', '9102', 'case'],
  ['furniture_bookcase', '9103', 'case'],
  ['furniture_bookcase', '9104', 'case'],
  ['furniture_bookcase', '9105', 'case'],
  ['bag_furniture_cabinet', '305', 'case', { band: [0.5, 0.72], back: 'dark' }],
  ['furniture_desk', '68', 'riser'],
  ['furniture_sidetable', '242', 'case', { band: [0.3, 0.85] }],
].map((row) => Object.freeze(row)));

/** Alpha (0-255) that counts as the drawn piece. */
export const ALPHA = 128;
/** Alpha that counts as a glass riser's drawn top. */
export const RISER_ALPHA = 100;
/** Colour distance (RGB, 0-441) from a back panel that counts as the frame (25: the Warped Wooden Bookcase's crown, 26 from its back, is frame). */
export const DELTA = 25;
/** Share of a row's middle that must be frame for a plank row. */
export const PLANK = 0.8;
/** Share of an opening's rows a column must be frame in for a side post. */
export const POST = 0.8;
/** 1x px of post columns in a row that end an opening. */
export const EDGE_RUN = 2;
/** 1x px an opening must be tall to hold anything. */
export const MIN_OPEN = 10;
/** 1x px under the shelf plank's top row where things rest. */
export const TOP_IN = 2;
/** The middle columns read for rows (shares of the width). */
export const MIDDLE = Object.freeze([0.35, 0.65]);
/** File px per art px (the @3x art). */
const K = 3;

/** The @3x art of a piece: its upgrade's, else the plain class frame's. */
export async function pieceArtPath(cls, id) {
  const { FURNITURE_CATALOG } = await import(join(root, 'public/js/homes-catalog.js'));
  const { FURNITURE_UPGRADES } = await import(join(root, 'public/js/furniture-upgrades.js'));
  if (!id) return FURNITURE_CATALOG[cls].art.path.replace(/\.(png|webp)$/, '@3x.webp');
  return FURNITURE_UPGRADES[cls].upgrades[id].art.path;
}

/** A picture's RGBA: { w, h, px } (px a Buffer, 4 bytes a pixel). */
export function readRgba(path) {
  const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', path]).toString().trim().split(' ').map(Number);
  const px = execFileSync('magick', [path, '-depth', '8', 'rgba:-'], { maxBuffer: 1 << 28 });
  return { w, h, px };
}

const median = (xs) => {
  const s = [...xs].sort((p, q) => p - q);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

/**
 * PURE: a case's shelves on a picture ({ w, h, px } at K times 1x), as [[h, x1, x2, ceil], ...] in 1x
 * px, lowest first; `band` and `back` as in SHELF_PIECES.
 * Also returns what it saw, for --survey.
 */
export function measureCase({ w, h, px }, { band = [0, 1], back: backHint = '' } = {}) {
  const H = Math.round(h / K);
  const c0 = Math.floor(w * MIDDLE[0]);
  const c1 = Math.ceil(w * MIDDLE[1]);
  const at = (x, y) => (y * w + x) * 4;
  // 1x row r counts from the bottom: r = 1 is the art's bottom row. Its middle file row:
  const fileY = (r) => Math.min(h - 1, Math.max(0, (H - r) * K + Math.floor(K / 2)));
  const lo = Math.max(1, Math.floor(H * band[0]) + 1);
  const hi = Math.min(H, Math.ceil(H * band[1]));
  // The back: see-through when the middle is mostly clear, else a panel: the colour most of the
  // searched rows' middles share (each row's mean opaque colour; the one with the most rows within
  // DELTA / 2 of it), so the opening's back, which fills most rows, not the planks or posts.
  const alphas = [];
  const means = [];
  for (let r = lo; r <= hi; r += 1) {
    const y = fileY(r);
    const sum = [0, 0, 0];
    let n = 0;
    for (let x = c0; x < c1; x += 1) {
      const i = at(x, y);
      alphas.push(px[i + 3]);
      if (px[i + 3] < ALPHA) continue;
      for (let c = 0; c < 3; c += 1) sum[c] += px[i + c];
      n += 1;
    }
    if (n > (c1 - c0) / 2) means.push(sum.map((v) => v / n));
  }
  const clear = median(alphas) < ALPHA;
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= DELTA / 2;
  let back = [0, 0, 0];
  let most = -1;
  const lum = (m) => 0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2];
  for (const m of means) {
    const n = means.filter((o) => near(m, o)).length;
    // 'dark': the darkest colour at least EDGE_RUN rows share; else the one most rows share.
    const better = backHint === 'dark' ? n >= EDGE_RUN && (most < 0 || lum(m) < lum(back)) : n > most;
    if (better) {
      most = n;
      back = m.map(Math.round);
    }
  }
  const frame = (x, y) => {
    const i = at(x, y);
    if (px[i + 3] < ALPHA) return false;
    if (clear) return true;
    const d = Math.hypot(px[i] - back[0], px[i + 1] - back[1], px[i + 2] - back[2]);
    return d > DELTA;
  };
  const plank = [];
  for (let r = lo; r <= hi; r += 1) {
    const y = fileY(r);
    let n = 0;
    for (let x = c0; x < c1; x += 1) if (frame(x, y)) n += 1;
    plank[r] = n / (c1 - c0) >= PLANK;
  }
  // Runs from the top down: [{ plank, top, bottom }] in 1x rows over the bottom (top >= bottom).
  const runs = [];
  for (let r = hi; r >= lo; r -= 1) {
    const last = runs[runs.length - 1];
    if (last && last.plank === plank[r]) last.bottom = r;
    else runs.push({ plank: plank[r], top: r, bottom: r });
  }
  // An opening too low to count joins the planks round it.
  for (let i = 1; i < runs.length - 1; i += 1) {
    const run = runs[i];
    if (!run.plank && run.top - run.bottom + 1 < MIN_OPEN && runs[i - 1].plank && runs[i + 1].plank) {
      runs[i - 1].bottom = runs[i + 1].bottom;
      runs.splice(i, 2);
      i -= 1;
    }
  }
  const lines = [];
  const openings = [];
  for (let i = 1; i < runs.length - 1; i += 1) {
    const open = runs[i];
    if (open.plank || !runs[i - 1].plank || !runs[i + 1].plank) continue;
    const tall = open.top - open.bottom + 1;
    openings.push({ top: open.top, bottom: open.bottom, tall });
    if (tall < MIN_OPEN) continue;
    const shelf = runs[i + 1];
    // Side posts: columns that are frame through the lower half of the opening's rows (where things
    // stand; an arched top, the Warped Wooden Bookcase's, curves in above), walked from the middle out.
    const upTo = open.bottom + Math.floor((tall - 1) / 2);
    const post = (x) => {
      let n = 0;
      for (let r = open.bottom; r <= upTo; r += 1) if (frame(x, fileY(r))) n += 1;
      return n / (upTo - open.bottom + 1) >= POST;
    };
    // From each side of the art in: through the first post (EDGE_RUN columns or more) to the first
    // column past it, the opening's edge (what hangs in the opening, the Wine Cabinet's glasses,
    // is never reached).
    const mid = Math.floor(w / 2);
    const edge = (from, step) => {
      let run = 0;
      for (let x = from; x !== mid; x += step) {
        if (post(x)) run += 1;
        else if (run >= EDGE_RUN * K) return x;
        else run = 0;
      }
      return null;
    };
    const left = edge(0, 1);
    const right = edge(w - 1, -1);
    if (left == null || right == null) continue;
    const x1 = Math.round(left / K - w / K / 2);
    const x2 = Math.round((right + 1) / K - w / K / 2);
    lines.push([shelf.top - TOP_IN, x1, x2, open.top]);
  }
  return { lines: lines.reverse(), clear, back, runs, openings };
}

/** PURE: a riser's line, [[h, x1, x2, 0]], or [] when the art draws none. */
export function measureRiser({ w, h, px }) {
  const H = Math.round(h / K);
  const row = (r) => {
    const y = Math.min(h - 1, (H - r) * K + Math.floor(K / 2));
    let l = -1;
    let rt = -1;
    for (let x = 0; x < w; x += 1) {
      if (px[(y * w + x) * 4 + 3] >= RISER_ALPHA) {
        if (l < 0) l = x;
        rt = x;
      }
    }
    return l < 0 ? null : { l: l / K - w / K / 2, r: (rt + 1) / K - w / K / 2, w: (rt + 1 - l) / K };
  };
  let top = H;
  while (top > 0 && !row(top)) top -= 1;
  if (!top) return [];
  let widest = 0;
  let r = top;
  for (; r > 0; r -= 1) {
    const it = row(r);
    if (!it || it.w < widest / 2) break;
    widest = Math.max(widest, it.w);
  }
  const bottom = r + 1;
  if (top - bottom + 1 < 3) return [];
  const mid = Math.round((top + bottom) / 2);
  const at = row(mid);
  return [[mid, Math.round(at.l), Math.round(at.r), 0]];
}

/** Every listed piece measured: { class: { id: [[h, x1, x2, ceil], ...] } }; throws on one with no shelf. */
export async function measureAll() {
  const out = {};
  for (const [cls, id, kind, opts] of SHELF_PIECES) {
    const path = await pieceArtPath(cls, id);
    const pic = readRgba(join(root, 'public', path));
    const lines = kind === 'riser' ? measureRiser(pic) : measureCase(pic, opts).lines;
    if (!lines.length) throw new Error(`${cls} ${id || 'plain'}: no shelf on ${path}`);
    (out[cls] ||= {})[id] = lines;
  }
  return out;
}

/** PURE: the data module's text. */
export function render(all) {
  const out = [
    '// Generated by tools/shelf-lines/build.mjs from the furniture art: do not edit.',
    '// #1185 (Austin 2026-12-11): the shelves each piece\'s art draws, [h, x1, x2, ceil] in the art\'s 1x px:',
    '// h (where things rest) and ceil (the opening\'s top; 0 for a shelf open above) over the art\'s bottom',
    '// edge, x1..x2 the opening\'s ends from its middle, facing right. Keyed by class, then upgrade id (\'\' plain).',
    'export const SHELF_LINES = Object.freeze({',
  ];
  for (const cls of Object.keys(all)) {
    out.push(`  ${cls}: Object.freeze({`);
    for (const id of Object.keys(all[cls])) {
      const lines = all[cls][id].map((l) => `Object.freeze([${l.join(', ')}])`).join(', ');
      out.push(`    ${JSON.stringify(id)}: Object.freeze([${lines}]),`);
    }
    out.push('  }),');
  }
  out.push('});', '');
  return out.join('\n');
}

/** Every piece side by side with its lines (red) and openings (yellow box), a PNG of the @3x art. */
async function draw(all, out) {
  const tiles = [];
  for (const [cls, id] of SHELF_PIECES) {
    const file = join(root, 'public', await pieceArtPath(cls, id));
    const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', file]).toString().trim().split(' ').map(Number);
    const args = [file, '-background', '#eef', '-flatten', '-fill', 'none', '-strokewidth', '3'];
    for (const [lh, x1, x2, ceil] of all[cls][id]) {
      const y = h - lh * K;
      if (ceil) args.push('-stroke', 'gold', '-draw', `rectangle ${w / 2 + x1 * K},${h - ceil * K} ${w / 2 + x2 * K},${y}`);
      args.push('-stroke', 'red', '-draw', `line ${w / 2 + x1 * K},${y} ${w / 2 + x2 * K},${y}`);
    }
    const tile = join(dirname(out), `shelf-${cls}-${id || 'plain'}.png`);
    execFileSync('magick', [...args, '-gravity', 'east', '-splice', '24x0', tile]);
    tiles.push(tile);
  }
  execFileSync('magick', [...tiles, '-background', 'white', '-gravity', 'south', '+append', out]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!hasMagick()) {
    console.log('shelf-lines: no ImageMagick (magick); nothing measured');
    process.exit(0);
  }
  const survey = process.argv.find((a) => a.startsWith('--survey='))?.slice(9);
  if (survey) {
    const [cls, id = ''] = survey.split(':');
    const opts = SHELF_PIECES.find(([c, i]) => c === cls && i === id)?.[3];
    const got = measureCase(readRgba(join(root, 'public', await pieceArtPath(cls, id))), opts);
    console.log(JSON.stringify({ lines: got.lines, clear: got.clear, openings: got.openings }));
    process.exit(0);
  }
  const all = await measureAll();
  const text = render(all);
  const drawTo = process.argv.find((a) => a.startsWith('--draw='))?.slice(7);
  if (drawTo) await draw(all, drawTo);
  if (process.argv.includes('--check')) {
    const now = readFileSync(OUT, 'utf8');
    if (now !== text) {
      console.error('shelf-lines: public/js/shelf-lines-data.js is stale; run node tools/shelf-lines/build.mjs');
      process.exit(1);
    }
    console.log('shelf-lines: up to date');
  } else {
    writeFileSync(OUT, text);
    console.log(JSON.stringify(all));
  }
}
