#!/usr/bin/env node
/**
 * The character builder's lines (I767; Austin 2026-12-26): an older face, drawn here in code. Glitch had grey hair and one
 * Old mouth, and nothing for the rest of the face, so the slot (public/js/avatar-rig.js LINES_SLOTS) and the drawings
 * are ours: inventions entry avatar-face-lines.
 *
 * A line is a fold, not a pen stroke: a tapered dark crease, a wide soft shade it lies in, and a pale edge under it where
 * the skin turns to the light again. Each fades out at its sides and tips (rings, #1897: the first ones had a pen's hard edge). All of it is grey and takes the skin's own colour matrix, as the ears do, so it is a
 * darker tone of any skin.
 *
 * Drawn on the picture of the head standing still (frame 801, at 18 px a rig unit: research/made/face-lines), and turned
 * into the head's own space, where the near eye is at (4.8, -19.8) and the far one at (26.7, -19.3).
 *
 *   public/assets/avatar/articles/lines/<name>.json (+ .idle.json)   the sets
 *   public/assets/avatar/catalog.json                                types.lines
 *
 *   node tools/face-lines/build.mjs [--check]
 *
 * tools/avatar-compositor/build.mjs data, which rebuilds that folder and the catalog, adds them again (addLines).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'assets', 'avatar');
const SOURCE = 'ours (tools/face-lines/build.mjs)';
const r2 = (v) => Math.round(v * 100) / 100;

// —— From the picture to the head ——
const SEEN = Object.freeze({ s: 18, x: -36, y: -60, near: [622, 590], eye: [4.8, -19.8], turn: (7.2 * Math.PI) / 180, k: 0.9135 });
/** A point on the picture (px) in the head's own space. */
function head([px, py]) {
  const dx = (px - SEEN.near[0]) / SEEN.s / SEEN.k;
  const dy = (py - SEEN.near[1]) / SEEN.s / SEEN.k;
  const c = Math.cos(SEEN.turn); const s = Math.sin(SEEN.turn);
  return [r2(SEEN.eye[0] + dx * c - dy * s), r2(SEEN.eye[1] + dx * s + dy * c)];
}

// —— Shapes ——
/** Points along a smooth curve through the given ones (Catmull-Rom). */
function along(pts, n = 10) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let j = i ? 1 : 0; j <= n; j += 1) {
      const t = j / n; const t2 = t * t; const t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3)));
    }
  }
  return out;
}
const path = (pts) => `${pts.map((p, i) => `${i ? 'L' : 'M'} ${head(p).join(' ')}`).join(' ')} Z`;
/** A line's spine: its points, the way to its lower side at each, and how far along its swell each is (0 at the tips, 1 where it is widest). */
function spine(pts, peak) {
  const line = along(pts, 7);
  // One side for the whole fold: the lower one, or the outer (left) one of an upright fold.
  const [p0, p1] = [line[0], line.at(-1)]; const span = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
  const mean = [-(p1[1] - p0[1]) / span, (p1[0] - p0[0]) / span];
  const side = (Math.abs(mean[1]) > 0.35 ? mean[1] < 0 : mean[0] > 0) ? -1 : 1;
  return line.map((p, i) => {
    const t = i / (line.length - 1);
    const u = t < peak ? t / peak : (1 - t) / (1 - peak);
    const a = line[Math.max(0, i - 1)]; const b = line[Math.min(line.length - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { p, n: [(-(b[1] - a[1]) / len) * side, ((b[0] - a[0]) / len) * side], swell: Math.sin((Math.PI / 2) * Math.min(1, Math.max(0.04, u))) ** 0.6 };
  });
}
/** The outline `half(swell)` px either side of a spine, moved `off` px to its lower side; '' where nothing of it is left. It ends where it narrows to nothing. */
function outline(line, half, off) {
  const on = line.map((q) => half(q.swell)); const first = on.findIndex((h) => h > 0);
  if (first < 0) return '';
  const last = on.findLastIndex((h) => h > 0);
  const kept = line.slice(Math.max(0, first - 1), last + 2).map((q, i) => ({ ...q, h: Math.max(0, on[Math.max(0, first - 1) + i]) }));
  const edge = (k) => kept.map(({ p, n, h }) => [p[0] + n[0] * (off + k * h), p[1] + n[1] * (off + k * h)]);
  return path([...edge(1), ...edge(-1).reverse()]);
}

// —— Paint ——
const DARK = (a) => [28, 24, 26, r2(a)];
const PALE = (a) => [255, 252, 246, r2(a)];
/** How dark step `i` of `n` is, from the soft edge (0) to the heart (n - 1), as a share of the whole. */
const rise = (i, n) => { const t = (i + 0.5) / n; return t * t * (3 - 2 * t); };
/**
 * Outlines one inside the other, painted as rings: each a little darker than the one round it, so the edge fades into
 * the skin (#1897). Rings do not lie over each other, so a depth (DEPTHS) is the same share of every one of them.
 */
const rings = (outlines, paint, a) => outlines.map((d, i) => ({ d: `${d} ${outlines[i + 1] || ''}`.trim(), f: paint(a * rise(i, outlines.length)), r: 'evenodd' })).filter((p) => p.d && p.f[3] > 0);
/** A soft stroke that swells to `w` px and fades at its sides and tips; `peak` (0 to 1): where it is widest; `off`: moved that far to its lower side. */
function stroke(pts, w, paint, a, { peak = 0.45, off = 0, steps = 5 } = {}) {
  const line = spine(pts, peak); const half = w / 2;
  return rings(Array.from({ length: steps }, (_, i) => outline(line, (s) => half * (s - i / steps), off)).filter(Boolean), paint, a);
}
/** A soft patch, `rx` by `ry` px, fading from its middle. */
function patch([x, y], rx, ry, turn, a, steps = 4) {
  const c = Math.cos(turn); const s = Math.sin(turn);
  const oval = (k) => path(Array.from({ length: 20 }, (_, i) => { const t = (i / 20) * Math.PI * 2; const u = Math.cos(t) * rx * k; const v = Math.sin(t) * ry * k; return [x + u * c - v * s, y + u * s + v * c]; }));
  return rings(Array.from({ length: steps }, (_, i) => oval(1 - (i / steps) * 0.7)), DARK, a);
}
/** A fold: its shade, the light under it, its crease. `k`: how strong (1 a full one). */
const fold = (pts, w, k = 1, o = {}) => [
  stroke(pts, w * 3.6, DARK, 0.2 * k, { ...o, off: w * 0.5, steps: 3 }),
  stroke(pts, w * 1.5, PALE, 0.2 * k, { ...o, off: w * 1.25, steps: 3 }),
  stroke(pts, w * 2.2, DARK, 0.82 * k, o),
];
const shade = (pts, w, a) => [stroke(pts, w * 1.2, DARK, a * 1.8, { peak: 0.5 })];
const spot = (at, rx, ry, turn, a = 0.2) => [patch(at, rx * 1.12, ry * 1.12, turn, a * 1.4)];

// —— The folds, each on the part of the face it moves with ——
const crow = (k, n = 3) => [
  [[[516, 536], [484, 506], [438, 488]], 10], [[[508, 586], [466, 578], [412, 584]], 11], [[[514, 640], [478, 660], [446, 696]], 10],
].filter((_, i) => n > 2 || i !== 0 || n === 1).slice(n === 1 ? 1 : 0, n === 1 ? 2 : 3).flatMap(([p, w]) => fold(p, w, k, { peak: 0.3 }));
const crowFar = (k) => [...fold([[1034, 500], [1044, 488], [1052, 470]], 6, k), ...fold([[1038, 606], [1046, 616], [1054, 634]], 6, k)];
/** The soft pouch under an eye: a shade over its lower half. */
const pouch = (edge, k) => [[{ d: path(along(edge)), f: DARK(0.09 * k) }]];
const bag = (k, two = false) => [
  ...pouch([[530, 640], [552, 700], [620, 734], [688, 716], [718, 664], [690, 700], [622, 712], [556, 684], [530, 640]], k),
  ...fold([[536, 676], [566, 716], [620, 734], [676, 722], [712, 688]], 9, k, { peak: 0.5 }),
  ...(two ? fold([[566, 744], [606, 766], [656, 762], [694, 738]], 7, k * 0.75, { peak: 0.5 }) : []),
];
const bagFar = (k) => fold([[930, 640], [950, 666], [984, 676], [1016, 660], [1032, 634]], 7, k, { peak: 0.5 });
const lid = (k) => fold([[512, 548], [530, 498], [574, 464], [630, 456], [684, 472], [722, 508]], 9, k, { peak: 0.35 });
const lidFar = (k) => fold([[916, 500], [936, 458], [972, 436], [1010, 446], [1036, 478]], 7, k, { peak: 0.5 });
const smile = (k) => [
  ...fold([[730, 744], [694, 768], [664, 812], [652, 862], [660, 906]], 13, k, { peak: 0.4 }),
  ...fold([[974, 756], [1000, 774], [1018, 800]], 8, k, { peak: 0.4 }),
];
const droop = (k) => fold([[704, 908], [694, 930], [696, 956]], 8, k * 0.8, { peak: 0.3 });
const cheek = (k) => [...shade([[520, 770], [556, 850], [604, 916], [648, 950]], 58, 0.09 * k), ...fold([[570, 792], [562, 838], [578, 888]], 9, k * 0.75, { peak: 0.45 })];
const jowl = (k) => fold([[668, 948], [628, 962], [580, 948], [538, 912]], 10, k * 0.8, { peak: 0.45 });
const chin = (k) => [...fold([[760, 944], [806, 960], [858, 950]], 7, k * 0.8, { peak: 0.5 })];
const BROW = [
  [[470, 422], [540, 390], [630, 378], [716, 392], [786, 402], [860, 380], [940, 362], [1000, 372]],
  [[520, 362], [600, 334], [684, 330], [764, 344], [838, 330], [914, 312], [966, 318]],
  [[592, 302], [664, 282], [744, 288], [820, 276], [888, 264]],
];
const brow = (k, n = 3) => BROW.slice(0, n).flatMap((p, i) => fold(p, 10 - i, k * (1 - i * 0.12), { peak: 0.45 }));
const frown = (k) => [...fold([[786, 446], [796, 478], [790, 516]], 9, k), ...fold([[842, 436], [846, 462], [840, 492]], 7, k)];
const SPOTS = [[[452, 742], 15, 12, 0.3], [[404, 702], 9, 8, 0], [[500, 790], 9, 8, 0.4], [[424, 794], 7, 6, 0], [[548, 806], 6, 6, 0], [[366, 640], 12, 10, 0.4], [[392, 432], 13, 10, -0.4], [[350, 484], 8, 7, 0], [[438, 392], 7, 6, 0], [[560, 402], 8, 7, 0], [[812, 176], 13, 9, 0.3], [[872, 216], 8, 6, 0], [[760, 140], 7, 5, 0]];
const spots = (a = 0.2) => SPOTS.flatMap(([at, rx, ry, turn]) => spot(at, rx, ry, turn, a));

/** Austin's list (2026-12-26): one thing at a time first, then whole faces from a few years to a great many. */
export const LINES = Object.freeze([
  { name: 'lines_laugh', label: 'Laugh lines', near: crow(0.7, 2), mouth: smile(0.9) },
  { name: 'lines_crow', label: "Crow's feet", near: crow(1), far: crowFar(0.9) },
  { name: 'lines_tired', label: 'Tired eyes', near: [...bag(0.95, true), ...lid(0.8)], far: [...bagFar(0.9), ...lidFar(0.75)] },
  { name: 'lines_brow', label: "Thinker's brow", face: [...brow(0.9), ...frown(0.85)] },
  { name: 'lines_spots', label: 'Sun spots', face: spots(0.3), near: crow(0.6, 2) },
  { name: 'lines_soft', label: 'A few good years', face: brow(0.55, 1), near: [...crow(0.65, 2), ...bag(0.6)], far: bagFar(0.55), mouth: smile(0.65) },
  { name: 'lines_lived', label: 'Well lived in', face: [...cheek(0.8), ...brow(0.8, 2)], near: [...crow(0.9), ...bag(0.85)], far: [...crowFar(0.8), ...bagFar(0.8)], mouth: [...smile(0.95), ...droop(0.8)] },
  { name: 'lines_ancient', label: 'Older than the hills', face: [...spots(0.2), ...cheek(1.1), ...jowl(1), ...brow(1), ...frown(0.85)], near: [...crow(1.05), ...bag(1, true), ...lid(0.85)], far: [...crowFar(1), ...bagFar(1), ...lidFar(0.8)], mouth: [...smile(1.1), ...droop(1), ...chin(1)] },
]);

/**
 * How deep they are drawn, in the picker's order (a catalog filter's alpha). A newly picked set is Deep, so it shows. A look
 * keeps the place in this list, so a new depth goes at the end; a game too old to know it draws the last one it has
 * (js/avatar-looks.js articleColors), which is why they run from strong to weak. Faint: #1897.
 */
export const DEPTHS = Object.freeze([{ label: 'Deep', alpha: 100 }, { label: 'Medium', alpha: 72 }, { label: 'Soft', alpha: 46 }, { label: 'Faint', alpha: 28 }]);
const GROUP = 'color_1';
const variants = () => DEPTHS.map((d) => ({ label: d.label, colors: { [GROUP]: ` 0 0 0 0 ${d.alpha}` } }));

const PARTS = Object.freeze({ face: 'linesFace', far: 'linesEyeOffside', near: 'linesEyeClose', mouth: 'linesMouth' });
const boundsOf = (d) => {
  const v = d.match(/-?\d+(\.\d+)?/g).map(Number); const x = v.filter((_, i) => i % 2 === 0); const y = v.filter((_, i) => i % 2);
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)].map(r2);
};

/** PURE: a set as an article file (js/avatar-compositor.js loadArticles). */
export function linesArticle(l) {
  const shapes = {}; const parts = {}; let n = 0;
  for (const [key, part] of Object.entries(PARTS)) {
    if (!l[key]?.length) continue;
    const ops = l[key].filter((p) => p.length).map((p) => { n += 1; shapes[n] = { b: boundsOf(p.map(({ d }) => d).join(' ')), p }; return { s: n, m: [1, 0, 0, 1, 0, 0], g: [GROUP] }; });
    parts[part] = { frames: 0, variants: [ops] };
  }
  return { name: l.name, type: 'lines', source: SOURCE, parts, groups: [GROUP], shapes, bitmaps: {} };
}

/** Their rows in the catalog. `swfOnly`: a random or seeded look (js/avatar-looks.js, the street's Glitches) never picks one. */
export const linesRows = () => LINES.map((l) => ({ name: l.name, label: l.label, parts: Object.entries(PARTS).filter(([k]) => l[k]?.length).map(([, p]) => p), groups: [GROUP], variants: variants(), swfOnly: true, ours: true }));
/** PURE: the catalog with the lines in it. */
export const withLines = (catalog) => ({ ...catalog, types: { ...catalog.types, lines: linesRows() } });

const IDLE = { parts: {}, shapes: {}, bitmaps: {} };
/** path under assets/avatar/ -> text, for every set. */
export const linesFiles = () => Object.fromEntries(LINES.flatMap((l) => [[`articles/lines/${l.name}.json`, `${JSON.stringify(linesArticle(l))}\n`], [`articles/lines/${l.name}.idle.json`, `${JSON.stringify(IDLE)}\n`]]));

/** Writes the sets and answers the catalog with them (tools/avatar-compositor/build.mjs). */
export function addLines(catalog, out = OUT) {
  for (const [f, text] of Object.entries(linesFiles())) { mkdirSync(dirname(join(out, f)), { recursive: true }); writeFileSync(join(out, f), text); }
  return withLines(catalog);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = join(OUT, 'catalog.json');
  const catalog = JSON.parse(readFileSync(file, 'utf8'));
  if (process.argv.includes('--check')) {
    const files = { ...linesFiles(), 'catalog.json': `${JSON.stringify(withLines(catalog))}\n` };
    const stale = Object.entries(files).filter(([f, text]) => !existsSync(join(OUT, f)) || readFileSync(join(OUT, f), 'utf8') !== text).map(([f]) => f);
    if (stale.length) { console.error(`Face lines are stale (${stale.join(', ')}): run node tools/face-lines/build.mjs`); process.exit(1); }
    console.log(`Face lines are current (${LINES.length} sets)`);
  } else {
    writeFileSync(file, `${JSON.stringify(addLines(catalog))}\n`);
    console.log(`${LINES.length} sets of lines -> public/assets/avatar/articles/lines/, catalog.json`);
  }
}
