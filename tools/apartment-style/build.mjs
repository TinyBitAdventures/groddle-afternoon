#!/usr/bin/env node
/**
 * Apt Suite's pieces (js/apartment-style.js; Austin 2026-12-01, #854): the apartment's default walls,
 * floor and ceiling cut segment by segment from Tiny Speck's apartment_room deco (bldg_int_apt.swf,
 * CC0), so the rebuilt room draws the picture it always was.
 *
 *   node tools/apartment-style/build.mjs           cut every piece into public/assets/homes/apartment/
 *   node tools/apartment-style/build.mjs --check   exit 1 when a source or a piece differs from plan.json
 *
 * Sources: the shipped 2x and 3x renders of the deco, public/assets/decos/groddle/apartment_room.webp
 * (3314 x 1454) and apartment_room@1.5x.webp (4971 x 2181), both from the deco pipeline's FFDec MSAA
 * render (issue #3: the old 2x export, assets-src/decos/groddle/apartment_room.png, had a hairline
 * seam along every shape the room is drawn with); the end walls take the
 * shape of a house end wall (white_stucco_left, home_wallpaper.swf), stretched band by band as
 * apartment-style.js aptStrips draws a house piece. Each crop is aptPieceCrops()' rectangle in world
 * px, art px = (x, y - artTop) x scale. Needs ImageMagick (magick) and cwebp.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APT_PIECE_DIR, APT_ROOM, aptPieceCrops, aptStrips } from '../../public/js/apartment-style.js?v=01485fb3';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PLAN = join(root, 'tools/apartment-style/plan.json');
const OUT = join(root, 'public', APT_PIECE_DIR);
const SOURCES = {
  2: 'public/assets/decos/groddle/apartment_room.webp',
  3: 'public/assets/decos/groddle/apartment_room@1.5x.webp',
};
const MASKS = {
  2: 'public/assets/homes/wallpaper/white_stucco_left@2x.webp',
  3: 'public/assets/homes/wallpaper/white_stucco_left@3x.webp',
};
/** The right end wall between its beams' outer edges, measured on the art (world px from the piece's corner). */
const RIGHT_WALL = [[0, 70], [150, 6], [150, 566], [133, 553], [118, 538], [43, 475], [0, 431]];
const sha16 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16);

function sourceShas() {
  const out = {};
  for (const [s, f] of Object.entries(SOURCES)) out[`art@${s}x`] = sha16(join(root, f));
  for (const [s, f] of Object.entries(MASKS)) out[`mask@${s}x`] = sha16(join(root, f));
  return out;
}

function check() {
  const plan = JSON.parse(readFileSync(PLAN, 'utf8'));
  const bad = [];
  for (const [k, v] of Object.entries(sourceShas())) if (plan.sources[k] !== v) bad.push(`source ${k}`);
  const want = new Set();
  for (const crop of aptPieceCrops()) for (const s of crop.swatch ? [2] : [2, 3]) want.add(`${crop.piece}@${s}x.webp`);
  for (const name of want) {
    const f = join(OUT, name);
    if (!existsSync(f)) bad.push(`missing ${name}`);
    else if (plan.files[name] !== sha16(f)) bad.push(`differs ${name}`);
  }
  for (const name of Object.keys(plan.files)) if (!want.has(name)) bad.push(`not planned ${name}`);
  if (bad.length) {
    console.log(`stale: ${bad.join(', ')}`);
    process.exit(1);
  }
  console.log(`ok: ${want.size} pieces`);
}

const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'] });

function build() {
  const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'apt-style-'));
  mkdirSync(OUT, { recursive: true });
  const files = {};
  try {
    // An end wall's shape at each scale: the house end wall's alpha, band by band (0..50, 50..350, 350..458).
    const masks = {};
    for (const s of [2, 3]) {
      const strips = aptStrips(205, 458);
      const top = strips[0].y;
      const parts = [];
      strips.forEach((st, i) => {
        const y0 = Math.round(st.sy0 * 458 * s);
        const y1 = Math.round(st.sy1 * 458 * s);
        const d0 = Math.round((st.y - top) * s);
        const d1 = Math.round((st.y + st.h - top) * s);
        const part = join(tmp, `mask${s}_${i}.png`);
        run('magick', [join(root, MASKS[s]), '-alpha', 'extract', '-crop', `${150 * s}x${y1 - y0}+0+${y0}`, '+repage', '-resize', `${150 * s}x${d1 - d0}!`, part]);
        parts.push(part);
      });
      masks[s] = join(tmp, `mask${s}.png`);
      run('magick', [...parts, '-append', '+repage', masks[s]]);
    }
    for (const crop of aptPieceCrops()) {
      for (const s of crop.swatch ? [2] : [2, 3]) {
        const name = `${crop.piece}@${s}x.webp`;
        const png = join(tmp, `${crop.piece}@${s}x.png`);
        const geo = `${Math.round(crop.w * s)}x${Math.round(crop.h * s)}+${Math.round(crop.x * s)}+${Math.round((crop.y - APT_ROOM.artTop) * s)}`;
        const args = [join(root, SOURCES[s]), '-crop', geo, '+repage'];
        if (crop.mask) {
          // #2005: the right wall stops at its own beams: a house wall's shape is wider there, and a sliver of the
          // art's flagstones and ceiling came with it onto another floor.
          const beams = RIGHT_WALL.map(([x, y]) => `${x * s},${y * s}`).join(' ');
          const mask = crop.mask === 'right'
            ? ['(', masks[s], '-flop', '(', '-size', `${150 * s}x${Math.round(crop.h * s)}`, 'xc:black', '-fill', 'white', '-draw', `polygon ${beams}`, ')', '-compose', 'Multiply', '-composite', ')']
            : [masks[s]];
          args.push('-alpha', 'off', ...mask, '-resize', `${Math.round(crop.w * s)}x${Math.round(crop.h * s)}!`, '-compose', 'CopyOpacity', '-composite');
        }
        run('magick', [...args, png]);
        const dst = join(OUT, name);
        run('cwebp', ['-quiet', '-metadata', 'none', '-q', '90', '-m', '4', '-sharp_yuv', '-alpha_q', '100', png, '-o', dst]);
        files[name] = sha16(dst);
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  writeFileSync(PLAN, `${JSON.stringify({ about: 'tools/apartment-style/build.mjs: Apt Suite pieces cut from apartment_room (Tiny Speck, CC0)', sources: sourceShas(), files }, null, 2)}\n`);
  console.log(`wrote ${Object.keys(files).length} pieces`);
}

if (process.argv.includes('--check')) check();
else build();
