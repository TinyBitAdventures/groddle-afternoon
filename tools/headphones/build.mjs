#!/usr/bin/env node
/**
 * CrabPod Headphones to wear (I808, Austin 2026-12-29: free in the Hat tab for everyone). Glitch's were an item only
 * (items/crabphones.js), lent by a crab for one tune (js/crabs.js) and never worn; that pair is untouched. This is a
 * piece of our own for the character builder, drawn here in code in the colours of the item's own picture
 * (public/assets/page-art/sprites/icons/crabphones@9x.webp): brown band, silver shells, dark cushions.
 *
 * It is a hat that lets every hair style show (catalog hatHair): the band and the near cup lie over the
 * hair, in the container Glitch's headdresses use for their near side (sideHeaddressClose), whose space is the head's own. The band
 * follows the skull, not the hair, so it sits on a bald head and presses into a big style, and past the crown it
 * narrows and turns away over the top. The part of it on the far side is behind the head (sideHeaddressOffside).
 *
 *   public/assets/avatar/articles/hat/crabpod_headphones.json (+ .idle.json)
 *   public/assets/avatar/catalog.json                          a row of types.hat, hatHair.crabpod_headphones
 *
 *   node tools/headphones/build.mjs [--check]
 *
 * tools/avatar-compositor/build.mjs data, which rebuilds that folder and the catalog, adds it again (addHeadphones).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'assets', 'avatar');
export const HEADPHONES = Object.freeze({ name: 'crabpod_headphones', label: 'CrabPod Headphones', words: 'The sound quality is fabulous, but they really pinch your earlobes.' });

// —— The item picture's colours ——
const hex = (h, a = 1) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(a);
const EDGE = hex('#2e231c'); const DARK = hex('#43342a'); const BROWN = hex('#5a4638'); const LIGHT = hex('#7b6250'); const SHEEN = hex('#a08672');
const PAD = hex('#352820'); const RIB = hex('#83695a');
const SILVER = hex('#cfcfd1'); const SHADE = hex('#8f8c8e'); const BRIGHT = hex('#f4f3f0'); const ROD = hex('#b3a79d');

// —— Shapes ——
const r2 = (v) => Math.round(v * 100) / 100;
const P = (...parts) => parts.map((p) => (typeof p === 'number' ? r2(p) : p)).join(' ');
const K = 0.5523;
const oval = (cx, cy, rx, ry) => P('M', cx + rx, cy, 'C', cx + rx, cy + ry * K, cx + rx * K, cy + ry, cx, cy + ry, 'C', cx - rx * K, cy + ry, cx - rx, cy + ry * K, cx - rx, cy,
  'C', cx - rx, cy - ry * K, cx - rx * K, cy - ry, cx, cy - ry, 'C', cx + rx * K, cy - ry, cx + rx, cy - ry * K, cx + rx, cy, 'Z');
const fill = (d, f) => ({ d, fill: f });
const line = (d, c, w, cap = 'round') => ({ d, line: c, w, cap });

/** Points along cubic segments [[p0, c1, c2, p1], ...], n a segment, with each one's normal. */
function along(segments, n = 14) {
  const out = [];
  segments.forEach(([a, b, c, d], s) => {
    for (let i = s ? 1 : 0; i <= n; i++) {
      const t = i / n; const u = 1 - t;
      const at = [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]);
      const v = [0, 1].map((k) => 3 * u * u * (b[k] - a[k]) + 6 * u * t * (c[k] - b[k]) + 3 * t * t * (d[k] - c[k]));
      const len = Math.hypot(...v) || 1;
      out.push({ at, n: [-v[1] / len, v[0] / len], t: (s + t) / segments.length });
    }
  });
  return out;
}
/** A strap along a path: `from` and `to` are how far each edge lies from it (functions of 0 to 1). */
function strap(points, from, to) {
  const edge = (f) => points.map((p) => [p.at[0] + p.n[0] * f(p.t), p.at[1] + p.n[1] * f(p.t)]);
  const pts = [...edge(from), ...edge(to).reverse()];
  return P(...pts.flatMap(([x, y], i) => [i ? 'L' : 'M', x, y]), 'Z');
}

/** The near side: the cup over the ear and the band up to the crown and over it. The head's own space (tools/glasses). */
function near() {
  const path = along([[[-16.6, -23], [-18, -34.5], [-10.4, -46.9], [3.6, -49.2]], [[3.6, -49.2], [7.6, -49.8], [11.6, -49.4], [15.4, -47.8]]]);
  // Wide where it is padded by the cup, narrow over the crown, and to nothing where it turns down the far side.
  const half = (t) => (t < 0.5 ? 2.7 - 1.1 * (t / 0.5) ** 1.4 : 1.6 * Math.cos(((t - 0.5) / 0.5) * (Math.PI / 2)) ** 0.6);
  const cx = -17; const cy = -11.6;
  const ribs = [];
  for (let i = -4; i <= 4; i++) {
    const a = (i / 4.7) * (Math.PI / 2);
    const y = cy + 0.2 + Math.sin(a) * 10.3; const x = cx + 3 + Math.cos(a) * 7.2;
    ribs.push(line(P('M', x - 2.9, y + Math.sin(a) * -0.5, 'Q', x - 1.4, y, x - 0.5, y + Math.sin(a) * 0.3), RIB, 0.75));
  }
  return [
    // the rods the cup hangs from
    line(P('M', -18.2, -26, 'L', -19, -18), EDGE, 1.7), line(P('M', -18.2, -26, 'L', -19, -18), ROD, 0.9),
    line(P('M', -14.9, -26, 'L', -14.9, -18), EDGE, 1.7), line(P('M', -14.9, -26, 'L', -14.9, -18), ROD, 0.9),
    // the band
    fill(strap(path, (t) => -half(t) - 0.55, (t) => half(t) + 0.55 * Math.min(1, half(t) * 2)), EDGE),
    fill(strap(path, (t) => -half(t), (t) => half(t)), BROWN),
    fill(strap(path, (t) => -half(t), (t) => -half(t) * 0.1), DARK),
    fill(strap(path.slice(3, 25), (t) => half(t) * 0.42, (t) => half(t) * 0.8), SHEEN),
    // the cushion against the head, ribbed
    fill(oval(cx + 3, cy + 0.2, 8, 11.6), EDGE), fill(oval(cx + 3, cy + 0.1, 7.4, 11), BROWN),
    fill(oval(cx + 1.4, cy + 0.6, 7, 10.4), DARK), ...ribs,
    // the silver shell, and the knob on it
    fill(oval(cx - 1.4, cy, 7.4, 9.9), EDGE), fill(oval(cx - 1.4, cy, 6.8, 9.3), SHADE), fill(oval(cx - 1.9, cy - 0.7, 6.1, 8.3), SILVER),
    fill(oval(cx - 3.1, cy - 2.6, 4.2, 5.6), BRIGHT),
    fill(oval(cx - 2.6, cy + 0.2, 3.3, 4.5), EDGE), fill(oval(cx - 2.8, cy, 2.7, 3.9), BROWN), fill(oval(cx - 3.3, cy - 0.9, 1.5, 2.1), LIGHT),
  ];
}

/** The far side, behind the head: the band going down over the crown. Only its edge shows, on a bald head. */
function far() {
  const path = along([[[2, -48.6], [14, -51], [24.6, -45.4], [27, -31]]]);
  return [line(P('M', ...path[0].at, ...path.slice(1).flatMap((p) => ['L', ...p.at])), EDGE, 3.4, 'none'), line(P('M', ...path[0].at, ...path.slice(1).flatMap((p) => ['L', ...p.at])), DARK, 2.2, 'none')];
}

/** From behind: both cups edge on, and the whole band. */
function back() {
  const right = [[[0, -50.4], [14.5, -50.4], [25.4, -40.5], [26, -23]]];
  const side = (m) => {
    const x = (v) => v * m;
    const path = along(right.map((s) => s.map(([a, b]) => [x(a), b])), 22);
    const w = (t) => 1.5 + 1 * t ** 1.6;
    const out = m; // the normal points inward on one side and outward on the other
    const cup = (cx, cy, rx, ry, c) => fill(oval(x(cx), cy, rx, ry), c);
    const ribs = [-3, -2, -1, 0, 1, 2, 3].map((i) => line(P('M', x(20.9), -11.6 + i * 2.7, 'L', x(24.4), -11.6 + i * 2.85), RIB, 0.7));
    return [
      line(P('M', x(26), -25, 'L', x(27.2), -18), EDGE, 1.7), line(P('M', x(26), -25, 'L', x(27.2), -18), ROD, 0.9),
      cup(28.2, -11.6, 5.2, 8.9, EDGE), cup(28.2, -11.6, 4.6, 8.3, SHADE), cup(28.4, -12.4, 3.9, 7.2, SILVER), cup(28.8, -14.6, 2.2, 4, BRIGHT),
      cup(33, -11.5, 2.1, 3.6, EDGE), cup(33.1, -11.7, 1.5, 3, BROWN),
      cup(23.4, -11.5, 5, 11.4, EDGE), cup(23.4, -11.6, 4.4, 10.8, DARK), cup(23, -12.2, 3.5, 9.6, BROWN), ...ribs,
      fill(strap(path, (t) => -w(t) - 0.55, (t) => w(t) + 0.55), EDGE), fill(strap(path, (t) => -w(t), (t) => w(t)), DARK),
      fill(strap(path, (t) => -out * w(t), (t) => -out * w(t) * 0.05), BROWN),
      fill(strap(path.slice(0, 15), (t) => -out * w(t) * 0.8, (t) => -out * w(t) * 0.45), SHEEN),
    ];
  };
  return [...side(-1), ...side(1)];
}

const boundsOf = (d, w) => {
  const v = d.match(/-?\d+(\.\d+)?/g).map(Number); const x = v.filter((_, i) => i % 2 === 0); const y = v.filter((_, i) => i % 2);
  return [Math.min(...x) - w, Math.min(...y) - w, Math.max(...x) + w, Math.max(...y) + w].map(r2);
};

/** PURE: the piece as an article file (js/avatar-compositor.js loadArticles). */
export function headphonesArticle() {
  const shapes = {}; const parts = {}; let id = 0;
  for (const [part, list] of [['backHat', back()], ['sideHeaddressOffside', far()], ['sideHeaddressClose', near()]]) {
    const ops = list.map((l) => {
      shapes[++id] = { b: boundsOf(l.d, l.line ? l.w / 2 : 0), p: [l.line ? { d: l.d, s: { w: l.w, c: l.line, cap: l.cap, join: 'round' } } : { d: l.d, f: l.fill }] };
      return { s: id, m: [1, 0, 0, 1, 0, 0] };
    });
    parts[part] = { frames: 0, variants: [ops] };
  }
  return { name: HEADPHONES.name, type: 'hat', source: 'ours (tools/headphones/build.mjs)', parts, groups: [], shapes, bitmaps: {} };
}

/** Its row in the catalog. `words`: a line of the item's own description (GSJS items/crabphones.js 8), shown under the search when it is worn. `swfOnly`: a random or seeded look (js/avatar-looks.js, the street's Glitches) never picks it. One pair, in its own colours. */
export const headphonesRow = () => ({ name: HEADPHONES.name, label: HEADPHONES.label, words: HEADPHONES.words, parts: ['backHat', 'sideHeaddressOffside', 'sideHeaddressClose'], groups: [], variants: [{ colors: {} }], swfOnly: true, ours: true });

/** PURE: the catalog with the headphones last in the Hat list, over every hair style. */
export const withHeadphones = (catalog) => ({
  ...catalog,
  types: { ...catalog.types, hat: [...catalog.types.hat.filter((h) => h.name !== HEADPHONES.name), headphonesRow()] },
  hatHair: { ...catalog.hatHair, [HEADPHONES.name]: catalog.types.hair.map((h) => h.name) },
});

const files = () => ({
  [`articles/hat/${HEADPHONES.name}.json`]: `${JSON.stringify(headphonesArticle())}\n`,
  [`articles/hat/${HEADPHONES.name}.idle.json`]: `${JSON.stringify({ parts: {}, shapes: {}, bitmaps: {} })}\n`,
});

/** Writes the piece and answers the catalog with it (tools/avatar-compositor/build.mjs). */
export function addHeadphones(catalog, out = OUT) {
  for (const [f, text] of Object.entries(files())) { mkdirSync(dirname(join(out, f)), { recursive: true }); writeFileSync(join(out, f), text); }
  return withHeadphones(catalog);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = join(OUT, 'catalog.json');
  const catalog = JSON.parse(readFileSync(file, 'utf8'));
  if (process.argv.includes('--check')) {
    const want = { ...files(), 'catalog.json': `${JSON.stringify(withHeadphones(catalog))}\n` };
    const stale = Object.entries(want).filter(([f, text]) => !existsSync(join(OUT, f)) || readFileSync(join(OUT, f), 'utf8') !== text).map(([f]) => f);
    if (stale.length) { console.error(`The headphones are stale (${stale.join(', ')}): run node tools/headphones/build.mjs`); process.exit(1); }
    console.log('The headphones are current');
  } else {
    writeFileSync(file, `${JSON.stringify(addHeadphones(catalog))}\n`);
    console.log('CrabPod Headphones -> public/assets/avatar/articles/hat/, catalog.json');
  }
}
