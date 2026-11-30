/**
 * The storage the 2011 houses came with, from Tiny Speck's GameServerJS (CC0): the 8 trophy cases
 * (items/bag_trophycase_*.js), the 13 cabinets (items/bag_cabinet_*.js), the old Storage Display Box
 * (items/bag_sdb.js) and the Moving Box (items/bag_moving_box.js). Writes
 * public/js/old-house-storage-data.js (labels, words and sizes as the files have them) and the
 * pieces' room art, public/assets/sprites/furniture/<class>.webp: the OGA x1 frame ('1', the closed
 * state; glitch-assets/<class>/<class>__x1_1_png_*.png, opengameart glitch-assets-1.7z, extracted
 * to opengameart/extracted_g174) trimmed to what is drawn, so its bottom is where it stands.
 *
 *   node tools/old-house-storage/build.mjs           write the module and the art
 *   node tools/old-house-storage/build.mjs --check   exit 1 when the module is stale
 *
 * What each file gives:
 * - bag_trophycase_base: classProps width 5, height 1 (the case shows 5), and verbs.open's
 *   trophy_start sends private_cols 7, private_rows 10 (the hidden Private Trophy Storage).
 * - bag_cabinet_base: classProps width (cols), height (rows), rows_display, style (onCreate:
 *   capacity = width * height).
 * - bag_sdb: classProps placement_set "wall"; no art survives (no SWF in tinyspeck/glitch-items and
 *   no OGA folder), so the remake draws it with the Storage Display Box's own frame
 *   (inventions: old-sdb-art).
 * - bag_moving_box: label, plural, description, capacity 1000; its art is the shipped world frame
 *   (tools/world-art, assets/sprites/world/bag_moving_box/1@3x.webp).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadItem } from '../../build-recipes.mjs';
import { encodeLosslessWebp } from '../webp-lossless.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const AUDIT = join(process.env.HOME || '', 'Documents/glitch-audit');
const GSJS = process.env.GLITCH_GSJS || join(AUDIT, 'glitch-GameServerJS');
const OGA = process.env.OGA_OLD_STORAGE || join(AUDIT, 'opengameart/extracted_g174/glitch-assets');
const OUT = join(root, 'public/js/old-house-storage-data.js');
const ART_DIR = join(root, 'public/assets/sprites/furniture');

const CASES = ['bag_trophycase_crap', 'bag_trophycase_ok', 'bag_trophycase_nice', 'bag_trophycase_fancy', 'bag_trophycase_alakol', 'bag_trophycase_bottletree', 'bag_trophycase_heights', 'bag_trophycase_treehouse'];
const CABINETS = [
  'bag_cabinet_crap_2_3', 'bag_cabinet_crap_3_3', 'bag_cabinet_ok_2_3', 'bag_cabinet_ok_3_3', 'bag_cabinet_ok_3_4', 'bag_cabinet_ok_4_4',
  'bag_cabinet_nice_3_4', 'bag_cabinet_nice_4_4', 'bag_cabinet_fancy_4_4', 'bag_cabinet_alakol_4_4', 'bag_cabinet_bottletree_3_3',
  'bag_cabinet_heights_3_3', 'bag_cabinet_treehouse_3_3', 'bag_cabinet_barrel',
];

function ogaFrame(cls) {
  const dir = join(OGA, cls);
  if (!existsSync(dir)) return null;
  const file = readdirSync(dir).find((n) => /__x1_1_png_/.test(n));
  return file ? join(dir, file) : null;
}

/** The trimmed frame's size. */
function measure(file) {
  const [w, h] = execFileSync('magick', [file, '-trim', '+repage', '-format', '%w %h', 'info:']).toString().trim().split(' ').map(Number);
  return { w, h };
}

function writeArt(cls, file, tmp) {
  const png = join(tmp, `${cls}.png`);
  execFileSync('magick', [file, '-trim', '+repage', '-strip', png]);
  encodeLosslessWebp(png, join(ART_DIR, `${cls}.webp`));
}

function need(cls) {
  const row = loadItem(cls, GSJS);
  if (!row) throw new Error(`no GameServerJS item ${cls}`);
  return row;
}

export function buildOldHouseStorage({ art = false } = {}) {
  const tmp = art ? mkdtempSync(join(tmpdir(), 'old-storage-')) : null;
  if (art) mkdirSync(ART_DIR, { recursive: true });
  const piece = (cls) => {
    const file = ogaFrame(cls);
    if (!file) throw new Error(`no OGA frame for ${cls} under ${OGA}`);
    if (art) writeArt(cls, file, tmp);
    return measure(file);
  };
  const cases = {};
  for (const cls of CASES) {
    const row = need(cls);
    const { w, h } = piece(cls);
    cases[cls] = {
      label: row.label,
      cols: Number(row.classProps.width),
      rows: Number(row.classProps.height),
      art: { path: `assets/sprites/furniture/${cls}.webp`, w, h },
    };
  }
  const cabinets = {};
  for (const cls of CABINETS) {
    const row = need(cls);
    const { w, h } = piece(cls);
    cabinets[cls] = {
      label: row.label,
      ...(row.description ? { desc: row.description } : {}),
      style: String(row.classProps.style || ''),
      cols: Number(row.classProps.width),
      rows: Number(row.classProps.height),
      rowsDisplay: Number(row.classProps.rows_display),
      art: { path: `assets/sprites/furniture/${cls}.webp`, w, h },
    };
  }
  const sdbRow = need('bag_sdb');
  const sdb = { label: sdbRow.label, plural: sdbRow.namePlural, placementSet: String(sdbRow.classProps.placement_set || '').split(',').filter(Boolean) };
  const boxRow = need('bag_moving_box');
  const box = { label: boxRow.label, plural: boxRow.namePlural, desc: boxRow.description, tags: boxRow.tags };
  if (tmp) rmSync(tmp, { recursive: true, force: true });
  return { cases, cabinets, sdb, box };
}

export function oldHouseStorageModule(data) {
  const j = (v) => JSON.stringify(v, null, 2);
  return `/**
 * Generated by tools/old-house-storage/build.mjs from glitch-GameServerJS (CC0) and the OGA frames.
 * Do not edit by hand: the rules are js/old-house-storage.js.
 */

/** items/bag_trophycase_*.js: label, classProps width x height (the slots it shows) and its art. */
export const OLD_TROPHY_CASES = Object.freeze(${j(data.cases)});

/** bag_trophycase_base verbs.open trophy_start: the Private Trophy Storage's grid. */
export const PRIVATE_TROPHY_GRID = Object.freeze({ cols: 7, rows: 10 });

/** items/bag_cabinet_*.js: label, classProps style, width (cols), height (rows), rows_display, and its art. */
export const OLD_CABINETS = Object.freeze(${j(data.cabinets)});

/** items/bag_sdb.js. */
export const OLD_SDB = Object.freeze(${j(data.sdb)});

/** items/bag_moving_box.js. */
export const MOVING_BOX = Object.freeze(${j(data.box)});
`;
}

function main() {
  const check = process.argv.includes('--check');
  const text = oldHouseStorageModule(buildOldHouseStorage({ art: !check }));
  if (check) {
    const had = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
    if (had !== text) {
      console.error('public/js/old-house-storage-data.js is stale: node tools/old-house-storage/build.mjs');
      process.exit(1);
    }
    console.log('old-house-storage-data.js is current');
    return;
  }
  writeFileSync(OUT, text);
  console.log(`old house storage: ${CASES.length} trophy cases, ${CABINETS.length} cabinets`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
