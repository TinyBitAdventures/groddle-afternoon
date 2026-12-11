/**
 * The Book's pack icons (lane hallbooks1203, js/books.js BOOK_ART), from Tiny Speck's own book: the
 * k04_book_01_blue deco (public/assets/decos/groddle/k04_book_01_blue.webp, the closed blue book on
 * the giant's living room floor, Eesti; CC0 tinyspeck/glitch-locations). No item in glitch-items or
 * the OGA dump is a book, so the deco is the art: trimmed to its edges and scaled, nothing drawn.
 *
 * Cover colours (lane bookcraft, I428, #1182): the blue book is the default cover; eight more are the
 * same picture with only its blue cover repainted, the shelf books of the hall library's brief (art
 * job 27, picture D: burgundy, forest green, navy, ochre, plum, teal, cream, chestnut). Nothing is
 * drawn: each pixel of the deco is weighed by how near it is to the cover's own blue (its OKLCH hue and
 * chroma), so the page edges, the gilt bands and their soft edges keep their own colours, and the cover
 * pixels are moved in OKLCH: the hue turned by the same angle, the chroma scaled, and the lightness
 * mapped so each pixel is as much lighter or darker than the cover's middle tone as it was (darkness
 * scaled toward black for a darker cover, lightness toward white for a lighter one), which keeps the
 * deco's shading. A made-art edit of CC0 art: tools/provenance/made-sprites.json book_cover_<colour>.
 *
 * Writes (lossless WebP, tools/webp-lossless.mjs):
 *   public/assets/sprites/icons/book.webp              48 x 24 (the blue pack icon, the deco as it is)
 *   public/assets/sprites/icons/book@3x.webp           144 x 72 (js/icon-hires.js serves it)
 *   public/assets/sprites/books/book-<colour>.webp     48 x 24, and @3x 144 x 72, for the eight others
 * and tools/book-art/built.json (the deco's sha256, each file's size and sha256).
 *
 * Run from the game repo root (ImageMagick's `magick`):
 *   node tools/book-art/build.mjs
 *   node tools/book-art/build.mjs --check    the deco is unchanged and each file is there with its recorded hash
 *   node tools/book-art/build.mjs --sheet=<out.png>   the nine covers side by side at 3x (for a look)
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pngBufferToWebp } from '../webp-lossless.mjs';
import { imageSize } from '../image-size.mjs';
import { BOOK_COVERS, BOOK_COVER_DEFAULT } from '../../public/js/copy-tags.js?v=e64db6b6';

const here = dirname(fileURLToPath(import.meta.url));
const PUB = join(here, '../../public');
const RECORD = join(here, 'built.json');

export const SOURCE = 'assets/decos/groddle/k04_book_01_blue.webp';

/** Each cover's target colour (sRGB), the cover's middle tone repainted to it. Blue is the deco as it is. */
export const COVER_COLOURS = Object.freeze({
  burgundy: '#7c2433',
  forest: '#2f5f3b',
  navy: '#283f75',
  ochre: '#c38d2a',
  plum: '#6c3b70',
  teal: '#2f7268',
  cream: '#ede1bf',
  chestnut: '#7d4628',
});

/** The icon files of a cover: blue keeps the first icon's names. */
export function coverFiles(cover) {
  const base = cover === BOOK_COVER_DEFAULT ? 'assets/sprites/icons/book' : `assets/sprites/books/book-${cover}`;
  return [
    { path: `${base}.webp`, w: 48, h: 24 },
    { path: `${base}@3x.webp`, w: 144, h: 72 },
  ];
}

export const OUT = Object.freeze(BOOK_COVERS.flatMap((c) => coverFiles(c).map((o) => Object.freeze({ ...o, cover: c }))));

/** The cover's own blue in the deco (OKLCH: its commonest hue and chroma), and how far the mask reaches. */
export const COVER_KEY = Object.freeze({ hue: 200, hueFull: 30, hueNone: 60, chromaFull: 0.045, chromaNone: 0.018 });

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

// —— OKLab (Björn Ottosson) ——
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function rgbToOklab(r, g, b) {
  const R = toLin(r / 255);
  const G = toLin(g / 255);
  const B = toLin(b / 255);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

export function oklabToRgb(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return lin.map((c) => Math.round(255 * Math.min(1, Math.max(0, toSrgb(Math.min(1, Math.max(0, c)))))));
}

const hexLab = (hex) => rgbToOklab(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16));
const hueOf = (a, b) => ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
const hueGap = (h1, h2) => Math.abs(((h1 - h2 + 540) % 360) - 180);
const ramp = (x, none, full) => Math.min(1, Math.max(0, (x - none) / (full - none)));

/** How much a pixel is the cover (0 to 1): near the cover's hue, and coloured enough to be cloth, not page or shadow. */
export function coverWeight(L, a, b) {
  const C = Math.hypot(a, b);
  const byHue = 1 - ramp(hueGap(hueOf(a, b), COVER_KEY.hue), COVER_KEY.hueFull, COVER_KEY.hueNone);
  return byHue * ramp(C, COVER_KEY.chromaNone, COVER_KEY.chromaFull);
}

/** The deco's pixels (RGBA) and size. */
function readRgba(src) {
  const size = imageSize(readFileSync(src));
  const raw = execFileSync('magick', [src, '-depth', '8', 'rgba:-'], { maxBuffer: 256 * 1024 * 1024 });
  return { w: size.w, h: size.h, raw };
}

/** The cover's middle tone: the median lightness and chroma of the pixels that are fully cover. */
export function coverMiddle({ raw }) {
  const Ls = [];
  const Cs = [];
  for (let i = 0; i < raw.length; i += 4) {
    if (raw[i + 3] < 250) continue;
    const [L, a, b] = rgbToOklab(raw[i], raw[i + 1], raw[i + 2]);
    if (coverWeight(L, a, b) < 1) continue;
    Ls.push(L);
    Cs.push(Math.hypot(a, b));
  }
  const mid = (xs) => xs.sort((x, y) => x - y)[Math.floor(xs.length / 2)];
  return { L: mid(Ls), C: mid(Cs), hue: COVER_KEY.hue, count: Ls.length };
}

/** The deco with its cover repainted to `hex` (RGBA bytes, same size); the rest of it untouched. */
export function repaint(img, hex, mid = coverMiddle(img)) {
  const [tL, ta, tb] = hexLab(hex);
  const tC = Math.hypot(ta, tb);
  const tH = hueOf(ta, tb);
  const out = Buffer.from(img.raw);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    const [L, a, b] = rgbToOklab(out[i], out[i + 1], out[i + 2]);
    const w = coverWeight(L, a, b);
    if (w <= 0) continue;
    // Lightness: as much lighter or darker than the middle tone as it was, in proportion.
    const nL = L <= mid.L ? (tL * L) / mid.L : 1 - ((1 - tL) * (1 - L)) / (1 - mid.L);
    const nC = (tC * Math.hypot(a, b)) / mid.C;
    const nH = ((tH + (hueOf(a, b) - mid.hue)) * Math.PI) / 180;
    const pL = L + (nL - L) * w;
    const pa = a + (nC * Math.cos(nH) - a) * w;
    const pb = b + (nC * Math.sin(nH) - b) * w;
    const [r, g, bl] = oklabToRgb(pL, pa, pb);
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = bl;
  }
  return out;
}

/** PNG bytes of RGBA pixels. */
function rgbaToPng(raw, w, h) {
  return execFileSync('magick', ['-size', `${w}x${h}`, '-depth', '8', 'rgba:-', 'png32:-'], { input: raw, maxBuffer: 256 * 1024 * 1024 });
}

/** A picture (a path, or '-' with PNG bytes in `input`) trimmed to its edges and fitted, centred, on a transparent w x h canvas (PNG bytes). */
function render(src, w, h, input = undefined) {
  return execFileSync('magick', [src === '-' ? 'png:-' : src, '-trim', '+repage', '-filter', 'Lanczos', '-resize', `${w}x${h}`, '-background', 'none', '-gravity', 'center', '-extent', `${w}x${h}`, 'png32:-'], { input, maxBuffer: 256 * 1024 * 1024 });
}

/** Each cover's full-size picture (PNG bytes); blue is the deco itself (null: rendered from its file). */
function coverSources(src) {
  const img = readRgba(src);
  const mid = coverMiddle(img);
  const out = { [BOOK_COVER_DEFAULT]: null };
  for (const c of BOOK_COVERS) if (c !== BOOK_COVER_DEFAULT) out[c] = rgbaToPng(repaint(img, COVER_COLOURS[c], mid), img.w, img.h);
  return out;
}

function build() {
  const src = join(PUB, SOURCE);
  const record = { source: SOURCE, sourceSha256: sha(readFileSync(src)), colours: COVER_COLOURS, files: {} };
  const sources = coverSources(src);
  for (const o of OUT) {
    const big = sources[o.cover];
    const webp = pngBufferToWebp(big ? render('-', o.w, o.h, big) : render(src, o.w, o.h));
    writeFileSync(join(PUB, o.path), webp);
    record.files[o.path] = { cover: o.cover, w: o.w, h: o.h, sha256: sha(webp) };
  }
  writeFileSync(RECORD, `${JSON.stringify(record, null, 2)}\n`);
  console.log(`book icons: ${BOOK_COVERS.length} covers, ${OUT.length} files`);
}

/** The nine covers at 3x side by side on a light card (a picture to look at, not shipped). */
function sheet(out) {
  const files = BOOK_COVERS.map((c) => join(PUB, coverFiles(c)[1].path));
  execFileSync('magick', ['-background', '#f4efe4', ...files, '-bordercolor', '#f4efe4', '-border', '12', '+append', out]);
  console.log(`sheet: ${out}`);
}

function check() {
  const record = JSON.parse(readFileSync(RECORD, 'utf8'));
  const problems = [];
  if (record.sourceSha256 !== sha(readFileSync(join(PUB, SOURCE)))) problems.push(`${SOURCE} changed: run node tools/book-art/build.mjs`);
  if (JSON.stringify(record.colours) !== JSON.stringify(COVER_COLOURS)) problems.push('the cover colours changed: run node tools/book-art/build.mjs');
  for (const c of BOOK_COVERS) if (c !== BOOK_COVER_DEFAULT && !COVER_COLOURS[c]) problems.push(`no colour for the ${c} cover`);
  for (const o of OUT) {
    const file = join(PUB, o.path);
    if (!existsSync(file)) {
      problems.push(`${o.path} is missing`);
      continue;
    }
    const buf = readFileSync(file);
    const size = imageSize(buf);
    if (size.w !== o.w || size.h !== o.h) problems.push(`${o.path} is ${size.w}x${size.h}, not ${o.w}x${o.h}`);
    if (record.files?.[o.path]?.sha256 !== sha(buf)) problems.push(`${o.path} is not the one built`);
  }
  if (Object.keys(record.files || {}).length !== OUT.length) problems.push('built.json lists other files: run node tools/book-art/build.mjs');
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log(`book icons: current (${BOOK_COVERS.length} covers)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sheetArg = process.argv.find((a) => a.startsWith('--sheet='));
  if (process.argv.includes('--check')) check();
  else if (sheetArg) sheet(sheetArg.slice('--sheet='.length));
  else build();
}
