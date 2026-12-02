/**
 * The Book's pack icon (lane hallbooks1203, js/books.js BOOK_ART), from Tiny Speck's own book: the
 * k04_book_01_blue deco (public/assets/decos/groddle/k04_book_01_blue.webp, the closed blue book on
 * the giant's living room floor, Eesti; CC0 tinyspeck/glitch-locations). No item in glitch-items or
 * the OGA dump is a book, so the deco is the art: trimmed to its edges and scaled, nothing drawn.
 *
 * Writes (lossless WebP, tools/webp-lossless.mjs):
 *   public/assets/sprites/icons/book.webp      48 x 24 (the pack icon)
 *   public/assets/sprites/icons/book@3x.webp   144 x 72 (js/icon-hires.js serves it)
 * and tools/book-art/built.json (the deco's sha256, each file's size and sha256).
 *
 * Run from the game repo root (ImageMagick's `magick`):
 *   node tools/book-art/build.mjs
 *   node tools/book-art/build.mjs --check    the deco is unchanged and each file is there with its recorded hash
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pngBufferToWebp } from '../webp-lossless.mjs';
import { imageSize } from '../image-size.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const PUB = join(here, '../../public');
const RECORD = join(here, 'built.json');

export const SOURCE = 'assets/decos/groddle/k04_book_01_blue.webp';
export const OUT = Object.freeze([
  Object.freeze({ path: 'assets/sprites/icons/book.webp', w: 48, h: 24 }),
  Object.freeze({ path: 'assets/sprites/icons/book@3x.webp', w: 144, h: 72 }),
]);

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

/** The deco trimmed to its edges and fitted, centred, on a transparent w x h canvas (PNG bytes). */
function render(src, w, h) {
  return execFileSync('magick', [src, '-trim', '+repage', '-filter', 'Lanczos', '-resize', `${w}x${h}`, '-background', 'none', '-gravity', 'center', '-extent', `${w}x${h}`, 'png32:-'], { maxBuffer: 64 * 1024 * 1024 });
}

function build() {
  const src = join(PUB, SOURCE);
  const record = { source: SOURCE, sourceSha256: sha(readFileSync(src)), files: {} };
  for (const o of OUT) {
    const webp = pngBufferToWebp(render(src, o.w, o.h));
    writeFileSync(join(PUB, o.path), webp);
    record.files[o.path] = { w: o.w, h: o.h, sha256: sha(webp) };
  }
  writeFileSync(RECORD, `${JSON.stringify(record, null, 2)}\n`);
  console.log(`book icon: ${OUT.map((o) => o.path).join(', ')}`);
}

function check() {
  const record = JSON.parse(readFileSync(RECORD, 'utf8'));
  const problems = [];
  if (record.sourceSha256 !== sha(readFileSync(join(PUB, SOURCE)))) problems.push(`${SOURCE} changed: run node tools/book-art/build.mjs`);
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
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log('book icon: current');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) check();
  else build();
}
