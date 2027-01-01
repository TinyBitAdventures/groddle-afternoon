/**
 * The sign by your front doors (#2261), drawn in code: a board of two planks on a stake for 2 to 12 homes, and
 * the outline of each kind of home as cream lettering, in the wood of Glitch's Fox Brushing Preserve sign. Original
 * work, CC0. Baked at three times street size with ImageMagick into public/assets/ui/places/.
 * Run: node tools/places-sign/build.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MARK_BOX, PLACE_MARKS, HUNG_BOARDS, SIGN_BOARDS, SIGN_MARK, SIGN_TILT, boardFile, markFile } from '../../public/js/places-marks.js?v=0626b16c';

const ROOT = join(import.meta.dirname, '../..');
const OUT = join(ROOT, 'public');
// Drawn at 0.55 to 0.6 of these sizes (SIGN_SCALE, HUNG_SCALE).
const TIMES = 2;
const C = { plank: '#705a40', dark: '#574430', deep: '#3f3021', lit: '#a8845b', log: '#7a5c42', logDark: '#5b4431', logLit: '#a27d59', cream: '#d9cf9f', nail: '#b9b4a6' };

const f = (n) => n.toFixed(1);
/** A hand that draws the same each time. */
const hand = (seed) => { let s = seed; return (a, b) => { s = (s * 16807) % 2147483647; return a + ((b - a) * s) / 2147483647; }; };

function plank(r, x, y, w, h) {
  const n = (a) => r(-a, a);
  const edge = [[x + n(1), y + n(0.5)], [x + w / 2, y + n(0.6)], [x + w + n(1), y + n(0.5)], [x + w + n(1.2), y + h / 2], [x + w + n(1), y + h], [x + w * 0.45, y + h + n(0.4)], [x + n(1), y + h], [x + 1.2 + n(1), y + h * 0.55]];
  let s = `<path d="M${edge.map((p) => p.map(f).join(' ')).join('L')}Z" fill="${C.plank}"/><path d="M${f(x + 1)} ${f(y + 0.9)}H${f(x + w - 1)}" stroke="${C.lit}" stroke-width="1.3" opacity=".75"/>`;
  for (let i = 0; i < h / 2.2; i += 1) {
    const a = r(x + 2, x + w * 0.7);
    const l = Math.min(r(w * 0.12, w * 0.4), x + w - a - 2);
    s += `<path d="M${f(a)} ${f(r(y + 2.5, y + h - 2))}q${f(l / 2)} ${f(n(1))} ${f(l)} 0" stroke="${C.dark}" stroke-width="${f(r(0.5, 1.3))}" fill="none" stroke-linecap="round"/>`;
  }
  return `${s}<path d="M${f(x)} ${f(y + h - 0.4)}H${f(x + w)}M${f(x + w - 0.8)} ${f(y + 1)}V${f(y + h - 1)}" stroke="${C.deep}" stroke-width="1.1" opacity=".8"/>`;
}

function stake(r, h) {
  const w = 13;
  let s = `<path d="M${-w / 2} ${-h}V0q${w / 2} 3 ${w} 0V${-h}Z" fill="${C.log}"/><path d="M${w * 0.22} ${-h}V1q2 -.4 ${w * 0.28} -1V${-h}Z" fill="${C.logDark}"/>`;
  for (let i = 0; i < 3; i += 1) s += `<path d="M${f(r(-0.38, 0.16) * w)} ${f(r(-h * 0.45, -h * 0.3))}v${f(r(6, 13))}" stroke="${i ? C.logDark : C.logLit}" stroke-width="1" stroke-linecap="round"/>`;
  return s;
}

function boardSvg({ cols, rows, w, h, mid }, seed) {
  const r = hand(seed);
  const bw = cols * (SIGN_MARK.w + SIGN_MARK.gap) + 14;
  const planks = rows * 2;
  const ph = (rows * (SIGN_MARK.h + 4) + 6) / planks;
  const top = (-planks * ph) / 2;
  const nail = (x) => `<circle cx="${x}" cy="${f(top + 7)}" r="1.8" fill="${C.nail}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * TIMES}" height="${h * TIMES}" viewBox="${-w / 2} ${-h + 4} ${w} ${h}">
<ellipse cx="2" cy="0" rx="19" ry="3.6" fill="#20330f" opacity=".28"/>${stake(r, mid)}<g transform="translate(0 ${-mid}) rotate(${SIGN_TILT})">${Array.from({ length: planks }, (_, i) => plank(r, -bw / 2 + (i % 2) * 1.5, top + i * ph, bw - (i % 2) * 2.5, ph)).join('')}${nail(-bw / 2 + 5)}${nail(bw / 2 - 5)}</g></svg>`;
}

/** One plank a row on two cords, no stake. */
function hungSvg({ cols, rows, w, h }, seed) {
  const r = hand(seed);
  const bw = cols * 37 + 14;
  const cord = (x) => `<path d="M${x} 0L${f(x + r(-1, 1))} 27" stroke="${C.deep}" stroke-width="4.4"/><path d="M${x} 0L${f(x)} 27" stroke="${C.lit}" stroke-width="2.2"/>`;
  const at = bw / 2 - 15;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * TIMES}" height="${h * TIMES}" viewBox="${-w / 2} 0 ${w} ${h}">${Array.from({ length: rows }, (_, i) => plank(r, -bw / 2, 20 + i * (36 + 6 / rows), bw, 36 + 6 / rows)).join('')}${cord(-at)}${cord(at)}<circle cx="${-at}" cy="27" r="2.6" fill="${C.nail}"/><circle cx="${at}" cy="27" r="2.6" fill="${C.nail}"/></svg>`;
}

/** The outline over an apartment's door, as its number is cut: cream with a dark edge all round, for a pale wall or a dark one. */
function wallSvg(path) {
  const line = (c, w) => `<path d="${path}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIGN_MARK.w * TIMES}" height="${SIGN_MARK.h * TIMES}" viewBox="-4 -3 ${MARK_BOX.w + 8} ${MARK_BOX.h + 7.5}">${line(C.deep, 10.5)}${line(C.cream, 4.6)}</svg>`;
}

function markSvg(path) {
  const line = (c, w, dx, dy) => `<path d="${path}" transform="translate(${dx} ${dy})" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIGN_MARK.w * TIMES}" height="${SIGN_MARK.h * TIMES}" viewBox="-1.5 -1 ${MARK_BOX.w + 3} ${MARK_BOX.h + 2}">${line(C.deep, 6.2, -1.6, 1.8)}${line(C.cream, 4.6, 0, 0)}</svg>`;
}

const dir = mkdtempSync(join(tmpdir(), 'places-sign-'));
const bake = (svg, file) => {
  const at = join(dir, 'a.svg');
  writeFileSync(at, svg);
  execFileSync('magick', ['-background', 'none', at, '-strip', '-define', 'webp:lossless=true', join(OUT, file)]);
};
SIGN_BOARDS.forEach((b, i) => bake(boardSvg(b, 5 + i * 11), boardFile(b.id)));
HUNG_BOARDS.forEach((b, i) => bake(hungSvg(b, 7 + i * 13), boardFile(b.id)));
for (const [kind, path] of Object.entries(PLACE_MARKS)) {
  bake(markSvg(path), markFile(kind));
  bake(wallSvg(path), markFile(kind, 'wall'));
}
rmSync(dir, { recursive: true });
console.log(`places-sign: ${SIGN_BOARDS.length} boards, ${Object.keys(PLACE_MARKS).length} outlines`);
