/**
 * The storage the 2011 houses came with, from Tiny Speck's GameServerJS (CC0): the 8 trophy cases
 * (items/bag_trophycase_*.js) and the 13 cabinets (items/bag_cabinet_*.js); with them the first
 * Storage Display Box (items/bag_sdb.js, from new housing, the March 2012 home beta: the 2011
 * houses had no display box) and the Moving Box (items/bag_moving_box.js). Writes
 * public/js/old-house-storage-data.js (labels, words and sizes as the files have them) and the
 * pieces' room art, public/assets/sprites/furniture/<class>.webp: the OGA x1 frame ('1', the closed
 * state; glitch-assets/<class>/<class>__x1_1_png_*.png, opengameart glitch-assets-1.7z, extracted
 * to opengameart/extracted_g174) trimmed to what is drawn, so its bottom is where it stands.
 *
 * Each piece's `foot` comes from its SWF (glitch-items/furniture/<class>/<class>.swf), measured as
 * tools/furniture-upgrades/render.py --base measures the 2012 pieces (tools/old-house-storage/feet.py:
 * frame 1 at zoom 1, trimmed): how far the art's bottom sits above the SWF stage's bottom centre, the
 * point the original stood a piece by (LocationItemstackView.as _positionViewDO 853-854). The trimmed
 * art loses that point, so js/home-decor.js restY stands a piece `foot` under its plat line, as it
 * does every 2012 piece. The measurements are kept in feet.json beside this file (with each SWF's
 * hash), so --check needs no Java. The trophy cases take theirs.
 *
 * The cabinets stand by the 2012 Cabinet's foot instead (ours, Austin 2026-11-30, inventions
 * old-cabinet-foot): read from bag_furniture_cabinet's art in js/homes-catalog.js (its base SWF's
 * foot, tools/furniture-upgrades/base.json), so the two stay one number. Their own SWFs measure 0 to
 * 6 (art.swfFoot): drawn for the 2011 houses, they stood their art's bottom on their point, and
 * Glitch never put one on a 2012 house's bookshelf line, where that bottom sat on the wall's base and
 * the cabinet looked like it floated (global chat 2026-11-30). By the 2012 Cabinet's foot an old
 * cabinet stands against the wall where a 2012 Cabinet does.
 *
 *   node tools/old-house-storage/build.mjs           measure the feet, write the module and the art
 *   node tools/old-house-storage/build.mjs --no-art  write the module only (the art and feet.json as they are)
 *   node tools/old-house-storage/build.mjs --check   exit 1 when the module or feet.json is stale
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
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadItem } from '../../build-recipes.mjs';
import { FURNITURE_CATALOG } from '../../public/js/homes-catalog.js?v=021ff424';
import { encodeLosslessWebp } from '../webp-lossless.mjs';
import { cabinetTop, readAlpha } from '../furniture-upgrades/tops.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const AUDIT = join(process.env.HOME || '', 'Documents/glitch-audit');
const GSJS = process.env.GLITCH_GSJS || join(AUDIT, 'glitch-GameServerJS');
const OGA = process.env.OGA_OLD_STORAGE || join(AUDIT, 'opengameart/extracted_g174/glitch-assets');
const OUT = join(root, 'public/js/old-house-storage-data.js');
const ART_DIR = join(root, 'public/assets/sprites/furniture');
const FEET = join(root, 'tools/old-house-storage/feet.json');
const SWF_DIR = process.env.GLITCH_ITEMS_FURNITURE || join(AUDIT, 'glitch-items/furniture');
/** How far (px) a SWF's trimmed frame 1 may differ from its OGA frame (edge antialiasing) before it is the wrong SWF. */
const SIZE_SLACK = 3;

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

/**
 * #1161 (ours, inventions cabinet-tops; Austin 2026-12-10: "Give every cabinet style a top"): how far
 * under the art's top edge (tools/furniture-upgrades/tops.mjs cabinetTop) things set on a cabinet rest,
 * as js/home-decor.js REST_INSET sinks them into a piece's visible top.
 */
export const CABINET_REST_INSET = 2;
function writeArt(cls, file, tmp) {
  const png = join(tmp, `${cls}.png`);
  execFileSync('magick', [file, '-trim', '+repage', '-strip', png]);
  encodeLosslessWebp(png, join(ART_DIR, `${cls}.webp`));
}

/** sha256 (16 hex) of a class's SWF, or null when the SWF is not beside the game. */
function swfSha(cls) {
  const file = join(SWF_DIR, cls, `${cls}.swf`);
  return existsSync(file) ? createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16) : null;
}

/** Measure every piece's foot from its SWF (feet.py, Java + FFDec) into feet.json. */
function measureFeet() {
  const tmp = join(mkdtempSync(join(tmpdir(), 'old-storage-feet-')), 'feet.json');
  execFileSync('python3', ['-I', join(root, 'tools/old-house-storage/feet.py'), tmp, ...CASES, ...CABINETS], { stdio: ['ignore', 'inherit', 'inherit'] });
  const rows = JSON.parse(readFileSync(tmp, 'utf8'));
  rmSync(dirname(tmp), { recursive: true, force: true });
  const sorted = Object.fromEntries([...CASES, ...CABINETS].map((cls) => [cls, rows[cls]]));
  writeFileSync(FEET, `${JSON.stringify(sorted, null, 1)}\n`);
  return sorted;
}

/** feet.json, checked against the SWFs (when they are here) and the OGA frames' sizes. */
function readFeet(sizes) {
  const feet = existsSync(FEET) ? JSON.parse(readFileSync(FEET, 'utf8')) : {};
  const problems = [];
  for (const cls of [...CASES, ...CABINETS]) {
    const row = feet[cls];
    if (!row || !Number.isFinite(row.foot)) { problems.push(`${cls}: no foot in feet.json`); continue; }
    const sha = swfSha(cls);
    if (sha && sha !== row.sha) problems.push(`${cls}: its SWF changed since feet.json was measured`);
    const oga = sizes[cls];
    if (oga && (Math.abs(oga.w - row.w) > SIZE_SLACK || Math.abs(oga.h - row.h) > SIZE_SLACK)) {
      problems.push(`${cls}: the SWF's frame 1 is ${row.w}x${row.h}, its OGA frame ${oga.w}x${oga.h}`);
    }
  }
  return { feet, problems };
}

function need(cls) {
  const row = loadItem(cls, GSJS);
  if (!row) throw new Error(`no GameServerJS item ${cls}`);
  return row;
}

export function buildOldHouseStorage({ art = false, measureSwfs = false } = {}) {
  const tmp = art ? mkdtempSync(join(tmpdir(), 'old-storage-')) : null;
  if (art) mkdirSync(ART_DIR, { recursive: true });
  const sizes = {};
  for (const cls of [...CASES, ...CABINETS]) {
    const file = ogaFrame(cls);
    if (!file) throw new Error(`no OGA frame for ${cls} under ${OGA}`);
    if (art) writeArt(cls, file, tmp);
    sizes[cls] = measure(file);
  }
  if (measureSwfs) measureFeet();
  const { feet, problems } = readFeet(sizes);
  if (problems.length) throw new Error(`feet.json: ${problems.join('; ')} (node tools/old-house-storage/build.mjs measures them again)`);
  const piece = (cls) => ({ ...sizes[cls], foot: feet[cls].foot });
  // Ours (Austin 2026-11-30, inventions old-cabinet-foot): the cabinets stand by the 2012 Cabinet's foot.
  const cabinetFoot = Number(FURNITURE_CATALOG.bag_furniture_cabinet?.art?.foot);
  if (!Number.isFinite(cabinetFoot)) throw new Error('the 2012 Cabinet (bag_furniture_cabinet) has no foot in js/homes-catalog.js');
  const cases = {};
  for (const cls of CASES) {
    const row = need(cls);
    const { w, h, foot } = piece(cls);
    cases[cls] = {
      label: row.label,
      cols: Number(row.classProps.width),
      rows: Number(row.classProps.height),
      art: { path: `assets/sprites/furniture/${cls}.webp`, w, h, foot },
    };
  }
  const cabinets = {};
  for (const cls of CABINETS) {
    const row = need(cls);
    const { w, h, foot } = piece(cls);
    // #1161: the top read off the room art as shipped (written above when building the art).
    const img = readAlpha(join(ART_DIR, `${cls}.webp`));
    if (img.w !== w || img.h !== h) throw new Error(`${cls}: its room art is ${img.w} x ${img.h}, its OGA frame trims to ${w} x ${h} (node tools/old-house-storage/build.mjs writes the art again)`);
    const top = cabinetTop(img);
    if (top == null) throw new Error(`${cls}: nothing drawn along its top`);
    cabinets[cls] = {
      label: row.label,
      ...(row.description ? { desc: row.description } : {}),
      style: String(row.classProps.style || ''),
      cols: Number(row.classProps.width),
      rows: Number(row.classProps.height),
      rowsDisplay: Number(row.classProps.rows_display),
      art: { path: `assets/sprites/furniture/${cls}.webp`, w, h, foot: cabinetFoot, swfFoot: foot, top },
      surface: h - top - CABINET_REST_INSET,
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

/**
 * items/bag_trophycase_*.js: label, classProps width x height (the slots it shows) and its art. art.foot
 * is how far the art's bottom sits above its SWF stage's bottom centre, the point Glitch stood a
 * piece by (tools/old-house-storage/feet.json).
 */
export const OLD_TROPHY_CASES = Object.freeze(${j(data.cases)});

/** bag_trophycase_base verbs.open trophy_start: the Private Trophy Storage's grid. */
export const PRIVATE_TROPHY_GRID = Object.freeze({ cols: 7, rows: 10 });

/**
 * items/bag_cabinet_*.js: label, classProps style, width (cols), height (rows), rows_display, and its
 * art. art.foot is the 2012 Cabinet's (ours, Austin 2026-11-30: they stand against the wall where it
 * does); art.swfFoot is the cabinet's own SWF's (feet.json). art.top is the art's top edge (px from its
 * top) and surface how high over the art's bottom things set on it rest (#1161, cabinetTop).
 */
export const OLD_CABINETS = Object.freeze(${j(data.cabinets)});

/** items/bag_sdb.js. */
export const OLD_SDB = Object.freeze(${j(data.sdb)});

/** items/bag_moving_box.js. */
export const MOVING_BOX = Object.freeze(${j(data.box)});
`;
}

function main() {
  const check = process.argv.includes('--check');
  // --no-art: write the module from the art and feet.json already here (no OGA art written, no SWFs measured).
  const build = !check && !process.argv.includes('--no-art');
  let text;
  try {
    text = oldHouseStorageModule(buildOldHouseStorage({ art: build, measureSwfs: build }));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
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
