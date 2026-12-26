#!/usr/bin/env node
/**
 * How a dress of Tiny Speck's moves, for drawn ones to follow (js/skirt-sway.js). For each frame of the avatar it reads the
 * outline of the dress drawn for that frame (public/assets/avatar/articles, CC0): how far its rear and front edges are from
 * where they are when standing, at SWAY_LEVELS heights from the waist to the hem, and how far the hem rises or drops at
 * the rear, the middle and the front. Frames that differ from each other by nothing you would see share a row.
 *
 *   fitted the player's own hips and legs (assets/avatar/base.json)
 *   slim   Duotone strapped dress   full   Dinner dress   long   Modern evening gown
 *
 *   node tools/skirt-sway/build.mjs [--check]      writes public/js/skirt-sway-data.js
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPath } from '../../public/js/outfit-svg.js?v=d3925df4';
import { expandRig, mergeIdleRig } from '../../public/js/avatar-rig.js?v=c3559f28';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const A = join(root, 'public', 'assets', 'avatar');
const OUT = join(root, 'public', 'js', 'skirt-sway-data.js');
const J = (f) => JSON.parse(readFileSync(join(A, f), 'utf8'));
const LEVELS = 7;
/** The waist in the dress's own units, side and back (about 1000 on the clothing guide). */
const WAIST = -13;
const SOURCES = process.env.SWAY_TRY ? Object.fromEntries(process.env.SWAY_TRY.split(',').map((n) => [n, n])) : { slim: 'duotone_strapped_dress', full: 'dinner_dress', long: 'modern_evening_gown' };
/** The dress at rest: from the side, standing still; from behind, the middle of the climb (every frame there has a knee up). */
const REST = { side: 801, back: 1145 };
const PARTS = { side: 'dress', back: 'backDress' };

const mul = (p, c) => [p[0] * c[0] + p[2] * c[1], p[1] * c[0] + p[3] * c[1], p[0] * c[2] + p[2] * c[3], p[1] * c[2] + p[3] * c[3], p[0] * c[4] + p[2] * c[5] + p[4], p[1] * c[4] + p[3] * c[5] + p[5]];
/** A path's edges as short lines. */
function edges(d, m, out) {
  let x = 0; let y = 0; let sx = 0; let sy = 0;
  const P = (a, b) => [m[0] * a + m[2] * b + m[4], m[1] * a + m[3] * b + m[5]];
  const line = (a, b) => { out.push([...P(x, y), ...P(a, b)]); x = a; y = b; };
  for (const [c, ...n] of readPath(d)) {
    const [x0, y0] = [x, y];
    if (c === 'M') { [x, y] = n; [sx, sy] = n; } else if (c === 'L') line(n[0], n[1]);
    else if (c === 'Q') for (let k = 1; k <= 4; k += 1) { const s = k / 4; const u = 1 - s; line(u * u * x0 + 2 * u * s * n[0] + s * s * n[2], u * u * y0 + 2 * u * s * n[1] + s * s * n[3]); }
    else if (c === 'C') for (let k = 1; k <= 5; k += 1) { const s = k / 5; const u = 1 - s; line(u ** 3 * x0 + 3 * u * u * s * n[0] + 3 * u * s * s * n[2] + s ** 3 * n[4], u ** 3 * y0 + 3 * u * u * s * n[1] + 3 * u * s * s * n[3] + s ** 3 * n[5]); }
    else line(sx, sy);
  }
}
/** The drawing's outline: a clipped group counts by what clips it. */
function outline(ops, shapes) {
  const out = [];
  const add = (s, m) => { for (const q of shapes[s]?.p || []) edges(q.d, m, out); };
  const walk = (list, m) => { for (const o of list) { if (o.clip) for (const c of o.clip) add(c.s, mul(m, c.m || [1, 0, 0, 1, 0, 0])); else if (o.ops) walk(o.ops, m); else add(o.s, mul(m, o.m || [1, 0, 0, 1, 0, 0])); } };
  walk(ops, [1, 0, 0, 1, 0, 0]);
  return out;
}
const spanAt = (E, y) => { let l = Infinity; let r = -Infinity; for (const [x0, y0, x1, y1] of E) if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) { const x = x0 + ((y - y0) / (y1 - y0)) * (x1 - x0); l = Math.min(l, x); r = Math.max(r, x); } return r > l ? [l, r] : null; };
const lowAt = (E, x) => { let b = -Infinity; for (const [x0, y0, x1, y1] of E) if ((x0 <= x && x1 > x) || (x1 <= x && x0 > x)) b = Math.max(b, y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)); return b; };
const hemOf = (E) => Math.max(...E.map((e) => Math.max(e[1], e[3])));

/** One edge's moves: no loose thread or veil (more than MOST), and each height settled with its neighbours. */
const MOST = 6;
const soft = (row) => { const c = row.map((x) => Math.max(-MOST, Math.min(MOST, x))); return c.map((x, i) => (i ? r1((c[i - 1] + 2 * x + (c[i + 1] ?? x)) / 4) : 0)); };
const r1 = (v) => Math.round(v * 10) / 10 + 0;
function tableFor(name, view) {
  const base = J('base.json'); const idle = J('base.idle.json');
  const data = J(`articles/dress/${name}.json`); const extra = J(`articles/dress/${name}.idle.json`);
  const part = data.parts[PARTS[view]]; const more = extra.parts?.[PARTS[view]] || { frames: 0, variants: [] };
  const frames = [...base.frames, ...idle.frames];
  const pick = [...(part.frames || base.frames.map(() => 0)), ...(more.frames || idle.frames.map(() => 0))];
  const shapes = { ...data.shapes, ...(extra.shapes || {}) }; const variants = [...part.variants, ...(more.variants || [])];
  const drawn = new Map(); const outlineOf = (i) => { if (!drawn.has(i)) drawn.set(i, variants[i]?.length ? outline(variants[i], shapes) : null); return drawn.get(i); };
  const rest = outlineOf(pick[frames.indexOf(REST[view])]);
  const waist = WAIST; const hem = hemOf(rest);
  const profile = (E) => { const h = hemOf(E); const L = []; const R = []; for (let k = 0; k < LEVELS; k += 1) { const t = (k / (LEVELS - 1)) * 0.86; const s = spanAt(E, waist + (h - waist) * t); L.push(s ? s[0] : null); R.push(s ? s[1] : null); } return { L, R, low: [0.12, 0.5, 0.88].map((u) => { const s = spanAt(E, waist + (h - waist) * 0.85); return s ? lowAt(E, s[0] + (s[1] - s[0]) * u) : h; }) }; };
  const all = view === 'back' ? [...new Set(pick)].map(outlineOf).filter(Boolean).map(profile) : [profile(rest)];
  const mean = (key, i) => { const v = all.map((p) => p[key][i]).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const P0 = { L: all[0].L.map((_, i) => mean('L', i)), R: all[0].R.map((_, i) => mean('R', i)), low: all[0].low.map((_, i) => mean('low', i)) };
  const rows = []; const seen = new Map();
  const idx = pick.map((v) => {
    const E = outlineOf(v); if (!E) return -1;
    const P = profile(E); const d = (a, b) => a.map((x, i) => (x == null || b[i] == null ? 0 : r1((x - b[i]) * Math.min(1, i / 2))));
    const row = [soft(d(P.L, P0.L)), soft(d(P.R, P0.R)), P.low.map((y, i) => r1(Math.max(-6, Math.min(4, y - P0.low[i]))))];
    if (row.flat().every((x) => Math.abs(x) < 0.25)) return -1;
    for (const [i, was] of rows.entries()) if (row.flat().every((x, k) => Math.abs(x - was.flat()[k]) < 0.7)) return i;
    const key = JSON.stringify(row); if (!seen.has(key)) seen.set(key, rows.push(row) - 1); return seen.get(key);
  });
  return { waist, hem: r1(hem), rows, frames: idx };
}
const inv = (m) => { const d = m[0] * m[3] - m[1] * m[2]; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };
const BODY = { side: { at: 'sideDressContainer_mc', of: ['sideTorso_mc', 'sideLegUpperClose_mc', 'sideLegUpperOffside_mc', 'sideLegLowerClose_mc', 'sideLegLowerOffside_mc'] }, back: { at: 'backDressContainer_mc', of: ['backTorso_mc', 'backLegUpperLeft_mc', 'backLegUpperRight_mc', 'backLegLowerLeft_mc', 'backLegLowerRight_mc'] } };
/** A fitted one, cut to the body: its edges go where the player's own hips, thighs and shins do. Heights are the figure's own (`fixed`), not the piece's. */
function fitted(view, { rows: theirs, frames: theirFrames }) {
  const rig = expandRig(J('base.json')); mergeIdleRig(rig, J('base.idle.json'));
  const { at, of } = BODY[view]; const nodes = of.map((n) => rig.nodes.findIndex((x) => x.name === n)); const HEM = 26;
  const spans = rig.table.map((t) => {
    const place = t.find((x) => x.slot === at); if (!place) return null;
    const E = [];
    for (const n of nodes) { const r = t.find((x) => x.n === n); if (r) for (const op of rig.nodes[n].ops) for (const q of rig.shapes[op.s].p) edges(q.d, mul(inv(place.m), mul(r.m, op.m)), E); }
    if (!E.length) return null;
    const L = []; const R = []; for (let k = 0; k < LEVELS; k += 1) { const s = spanAt(E, WAIST + (HEM - WAIST) * (k / (LEVELS - 1))); L.push(s ? s[0] : null); R.push(s ? s[1] : null); }
    return { L, R };
  });
  const all = view === 'back' ? spans.filter(Boolean) : [spans[rig.frames.indexOf(REST.side)]];
  const mean = (key, i) => { const v = all.map((p) => p[key][i]).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const P0 = { L: all[0].L.map((_, i) => mean('L', i)), R: all[0].R.map((_, i) => mean('R', i)) };
  const rows = [];
  const idx = spans.map((P, f) => {
    if (!P) return -1;
    // Below where a lifted leg ends the cloth hangs from it: the last height that has a leg.
    const d = (a, b) => { let was = 0; return a.map((x, i) => { if (x != null && b[i] != null) was = x - b[i]; return was; }); };
    const low = theirFrames[f] < 0 ? [0, 0, 0] : theirs[theirFrames[f]][2];
    const row = [soft(d(P.L, P0.L)), soft(d(P.R, P0.R)), low];
    if (row.flat().every((x) => Math.abs(x) < 0.25)) return -1;
    for (const [i, r] of rows.entries()) if (row.flat().every((x, k) => Math.abs(x - r.flat()[k]) < 0.7)) return i;
    return rows.push(row) - 1;
  });
  return { waist: WAIST, hem: HEM, fixed: true, rows, frames: idx };
}
const slim = Object.fromEntries(['side', 'back'].map((v) => [v, tableFor(SOURCES.slim, v)]));
const SWAY = { fitted: { side: fitted('side', slim.side), back: fitted('back', slim.back) }, ...Object.fromEntries(Object.entries(SOURCES).map(([kind, name]) => [kind, { side: tableFor(name, 'side'), back: tableFor(name, 'back') }])) };
const text = `/**\n * GENERATED by tools/skirt-sway/build.mjs. Do not edit.\n *\n * How the outline of a Tiny Speck dress (CC0: ${Object.entries(SOURCES).map(([k, v]) => `${k} ${v}`).join(', ')}) moves in each frame of the avatar:\n * frames[i] the row of the i-th frame (-1 standing still), rows [rear edge, front edge, hem at the rear, middle and front], rig units.\n */\nexport const SWAY_LEVELS = ${LEVELS};\nexport const SWAY = Object.freeze(${JSON.stringify(SWAY)});\n`;
if (process.argv.includes('--check')) { if (readFileSync(OUT, 'utf8') !== text) { console.error('public/js/skirt-sway-data.js is stale: run node tools/skirt-sway/build.mjs'); process.exit(1); } console.log('skirt sway is current'); }
else { writeFileSync(OUT, text); console.log(Object.entries(SWAY).map(([k, t]) => `${k}: ${t.side.rows.length} side, ${t.back.rows.length} back, hem ${t.side.hem}, frames ${t.side.frames.length}`).join('; '), Math.round(text.length / 1000) + ' KB'); }
