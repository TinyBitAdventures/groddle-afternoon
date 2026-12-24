#!/usr/bin/env node
/**
 * The character builder's bracelet (I325): Tiny Speck's own fuzzy bracelet, glitch-avatars
 * wardrobe/bracelet/bracelet_B010.swf (pink) and bracelet_B010_grey.swf (the same drawing in plain grey, to be
 * coloured). Glitch's client could draw one (AvatarSwf.as addBracelet 1820), but its clothing had no place for a
 * bracelet (GSJS config_base.js clothing_slots), so nobody ever wore it: research/wardrobe/README.md.
 *
 * One article from the grey file. Its back clip is named color_1, as every clip Glitch coloured was; its side clip
 * never was, so both are coloured by that name here. The first colour gives the pink file's own pink. The others are
 * ours to put here, each a colour filter from Glitch's own clothes (`from`).
 *
 *   public/assets/avatar/articles/bracelet/fuzzy_bracelet.json (+ .idle.json)
 *   public/assets/avatar/catalog.json                                          types.bracelet
 *
 *   node tools/bracelets/build.mjs            # needs glitch-avatars and FFDec, as tools/avatar-compositor does
 *   node tools/bracelets/build.mjs --check    # the catalog's rows and that the files are there
 *
 * tools/avatar-compositor/build.mjs data, which rebuilds that folder and the catalog, adds it through addBracelets().
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { flattenPart, shapeIds } from '../avatar-compositor/rig.mjs';
import { exportShapes } from '../avatar-compositor/shapes.mjs';
import { readSwf } from '../avatar-compositor/swf.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'public', 'assets', 'avatar');
const SWF = 'wardrobe/bracelet/bracelet_B010_grey.swf';
const PARTS = ['braceletClose', 'backBraceletRight'];

/** Glitch's packed colour filters (avatar-looks.js COLOR_FIELDS). */
export const BRACELETS = Object.freeze([{
  name: 'fuzzy_bracelet',
  label: 'Fuzzy bracelet',
  colours: [
    { is: 'pink', from: 'bracelet_B010.swf', filter: 'FFA7A9 0 0 32 100 100' }, // its fur, 253 152 154
    { is: 'cream', from: 'dress/spring_dress 416', filter: 'E8E6DC 32 21 18 100 100' },
    { is: 'sky blue', from: 'hat/bunny_suit_hat 298', filter: '8ADEFF 0 0 0 100 100' },
    { is: 'gold', from: 'shoes/bunny_slippers 473', filter: 'FFBB00 34 -6 0 100 100' },
    { is: 'purple', from: 'shirt/chaulkywhite_coatshirtvest 1201', filter: 'AF7AFF 0 -8 0 100 100' },
    { is: 'charcoal', from: 'shirt/glitchfashionShirt 1340', filter: '565A69 0 0 0 100 100' },
  ],
}]);

/** The rows in the catalog. `swfOnly`: GSJS never listed it, and no seeded look picks one (avatar-looks.js). `firstAsDrawn`: its first colour is
    Tiny Speck's and the rest are ours (the Encyclopedia says so). */
export const braceletRows = () => BRACELETS.map((b) => ({ name: b.name, label: b.label, parts: PARTS, groups: ['color_1'], variants: b.colours.map((c) => ({ colors: { color_1: c.filter } })), swfOnly: true, firstAsDrawn: true }));

/** PURE: the catalog with the bracelet in it. */
export const withBracelets = (catalog) => ({ ...catalog, types: { ...catalog.types, bracelet: braceletRows() } });

const files = (b) => [join('articles', 'bracelet', `${b.name}.json`), join('articles', 'bracelet', `${b.name}.idle.json`)];

/** Writes the bracelet from Tiny Speck's file and answers the catalog with it. */
export function writeBracelets(out = OUT) {
  const file = join(ROOT, '..', 'glitch-avatars', SWF);
  const swf = readSwf(file);
  const work = mkdtempSync(join(tmpdir(), 'bracelets-'));
  try {
    const drawn = exportShapes(file, work, swf.shapeBounds).shapes;
    const parts = {}; const ids = new Set();
    for (const part of PARTS) {
      const flat = flattenPart(swf, swf.classes.get(part), [1]); // one still drawing, whatever the frame
      const ops = flat.variants[0].map((o) => ({ ...o, g: ['color_1'] }));
      shapeIds(ops, ids);
      parts[part] = { frames: 0, variants: [ops] };
    }
    const shapes = Object.fromEntries([...ids].sort((a, b) => a - b).map((id) => [id, drawn.get(id)]));
    for (const b of BRACELETS) {
      const [core, idle] = files(b).map((f) => join(out, f));
      mkdirSync(dirname(core), { recursive: true });
      writeFileSync(core, `${JSON.stringify({ name: b.name, type: 'bracelet', source: `glitch-avatars/${SWF} (CC0)`, parts, groups: ['color_1'], shapes, bitmaps: {} })}\n`);
      writeFileSync(idle, `${JSON.stringify({ parts: {}, shapes: {}, bitmaps: {} })}\n`);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** Writes the files and answers the catalog with them (tools/avatar-compositor/build.mjs). */
export function addBracelets(catalog, out = OUT) {
  writeBracelets(out);
  return withBracelets(catalog);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = join(OUT, 'catalog.json');
  const was = readFileSync(file, 'utf8');
  const text = `${JSON.stringify(withBracelets(JSON.parse(was)))}\n`;
  if (process.argv.includes('--check')) {
    if (was !== text || BRACELETS.some((b) => files(b).some((f) => !existsSync(join(OUT, f))))) { console.error('The bracelet is stale: run node tools/bracelets/build.mjs'); process.exit(1); }
    console.log('The bracelet is current');
  } else {
    writeBracelets();
    writeFileSync(file, text);
    console.log('fuzzy_bracelet -> public/assets/avatar/articles/bracelet/, catalog.json');
  }
}
