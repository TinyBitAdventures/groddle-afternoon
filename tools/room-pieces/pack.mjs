#!/usr/bin/env node
/**
 * A measured layout as the module the game draws (public/js/measured-room.js).
 *
 *   node tools/room-pieces/pack.mjs <work> <out.js> --about "one line for the header" [--front 900]
 *
 * <work>/layout.json and fit.json are measure.py's. A run of pieces with one colour is one layer. A piece with `"front": 1`
 * goes in a layer before players, `"skip": 1` is left out (a player, a sign's words), `"id"` is kept for the code to find.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [work, out] = process.argv.slice(2);
const about = process.argv[process.argv.indexOf('--about') + 1];
const read = (f) => JSON.parse(readFileSync(join(work, f), 'utf8'));
const fit = read('fit.json');
const raw = read('layout.json');
const decos = (Array.isArray(raw) ? raw : raw.decos).filter((d) => !d.skip);
const png = readFileSync(join(work, fit.target));
const size = [png.readUInt32BE(16), png.readUInt32BE(20)];
const n = (v, k = 1) => Math.round(v * 10 ** k) / 10 ** k;
/** brightness, contrast, saturation, tint r g b (0-1), amount (0-1): as a street file's filters. */
export const filters = ([b = 0, c = 0, s = 0, r = 1, g = 1, u = 1, a = 0] = []) => ({
  ...(b ? { brightness: n(b) } : {}),
  ...(c ? { contrast: n(c) } : {}),
  ...(s ? { saturation: n(s) } : {}),
  ...(a ? { tintColor: (Math.round(r * 255) << 16) + (Math.round(g * 255) << 8) + Math.round(u * 255), tintAmount: n(a * 100) } : {}),
});
const layers = [];
for (const d of [...decos.filter((q) => !q.front), ...decos.filter((q) => q.front)]) {
  const key = `${d.front ? 'front' : ''}${d.g}`;
  if (layers.at(-1)?.key !== key) layers.push({ key, front: d.front, filters: filters(fit.filters[d.g]), decos: [] });
  const row = [d.n, n(d.x), n(d.b), n(d.w), n(d.h), n(d.r || 0), d.flip ? 1 : 0];
  if (d.id) row.push(d.id);
  layers.at(-1).decos.push(row);
}
const q = (v) => JSON.stringify(v).replace(/"([a-zA-Z_]\w*)":/g, '$1: ').replace(/"/g, "'").replace(/,(?=[^ ])/g, ', ');
writeFileSync(out, `/**
 * ${about}
 *
 * Measured from a players' whole-street picture (reference only) by tools/room-pieces: ${decos.length} of Tiny Speck's own CC0 pieces.
 * Written by pack.mjs; the format is in js/measured-room.js.
 */
export const LAYOUT = Object.freeze({
  size: [${size.join(', ')}],
  sky: ['${fit.sky[0]}', '${fit.sky[1]}'],
  layers: [
${layers.map((l) => `    {${l.front ? ' front: true,' : ''} filters: ${q(l.filters)}, decos: [\n${l.decos.map((r) => `      ${q(r)},`).join('\n')}\n    ] },`).join('\n')}
  ],
});
`);
console.log(`${out}: ${decos.length} pieces in ${layers.length} layers, ${new Set(decos.map((d) => d.n)).size} kinds`);
