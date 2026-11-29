#!/usr/bin/env node
/**
 * COMMUNITY MAPS, agent access (scratchpad maps-agent-keys.md): one picture from an image model made
 * ready to upload into a player's map, the work /groddle-make's art-intake.mjs does for an
 * administrator's pack, for one file at a time and with no pack (docs/maps/agents.md, "Making the
 * art"). The site's intake checks a picture but cuts nothing out, so this runs first:
 *
 *   1. the background: the picture's own transparency, or a flat magenta (#FF00FF, or the magenta
 *      the model really painted) keyed out from the border in; a painted grey checkerboard (fake
 *      transparency) is refused;
 *   2. trimmed to what shows;
 *   3. a strip or a floor's ends (a support's, wall's or stream's top and bottom) crossfaded when
 *      they do not meet;
 *   4. scaled to twice the size it is drawn at in the street (art is 2x: the game draws a piece at
 *      half its file's pixels), strips and ledges by width, everything else to fit the box;
 *   5. written as PNG (here, no other program) or WebP (through ImageMagick's `magick`).
 *
 *   node tools/maps/prepare-art.mjs <picture> --out <file.png|file.webp> --kind <kind> --w <drawn w> --h <drawn h> [--json]
 *
 * kind: object (the default), strip, topper, ground, support, wall, stream or particle (the piece
 * kinds table in the readme). Exit 1 when the picture cannot be used (the reason is printed).
 */
import { writeFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readImage, encodePng, encodeWebp } from '../builder/art-image.mjs';
import { prepare } from '../builder/art-intake.mjs';

export const KINDS = Object.freeze(['object', 'strip', 'topper', 'ground', 'support', 'wall', 'stream', 'particle']);
/** The most a side may be (the site's intake, BuilderIntake MAX_SIDE). */
export const MAX_SIDE = 4096;

/** PURE: the file size a piece drawn w x h in a street is kept at (2x art). */
export function fileSize(w, h) {
  return { w: Math.round(Number(w) * 2), h: Math.round(Number(h) * 2) };
}

/** PURE (on the picture): prepare(img) for one piece of `kind` drawn w x h. { img, report } or { refused, report }. */
export function preparePiece(img, { kind = 'object', w, h }) {
  if (!KINDS.includes(kind)) throw new Error(`--kind is one of ${KINDS.join(', ')}.`);
  if (!(Number(w) > 0 && Number(h) > 0)) throw new Error('--w and --h are the size the piece is drawn at in the street, in px.');
  return prepare(img, { kind, target: fileSize(w, h) }, { snap: 0 });
}

function parse(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') out.json = true;
    else if (a.startsWith('--')) out[a.slice(2)] = argv[++i];
    else out._.push(a);
  }
  return out;
}

export function main(argv = process.argv.slice(2)) {
  const a = parse(argv);
  const [file] = a._;
  if (!file || !a.out) {
    process.stderr.write('node tools/maps/prepare-art.mjs <picture> --out <file.png|file.webp> --kind object --w <drawn w> --h <drawn h>\n');
    return 2;
  }
  let r;
  try {
    r = preparePiece(readImage(resolve(file)), { kind: a.kind || 'object', w: a.w, h: a.h });
  } catch (e) {
    process.stderr.write(`${e.message}\n`);
    return 2;
  }
  if (r.refused) {
    process.stdout.write(a.json ? `${JSON.stringify({ ok: false, report: r.report })}\n` : `Refused: ${r.report.refused}\n`);
    return 1;
  }
  const out = resolve(a.out);
  const webp = extname(out).toLowerCase() === '.webp';
  const bytes = webp ? encodeWebp(r.img) : encodePng(r.img);
  writeFileSync(out, bytes);
  const report = { ok: true, file: out, w: r.img.w, h: r.img.h, drawn: { w: Math.round(r.img.w / 2), h: Math.round(r.img.h / 2) }, bytes: bytes.length, steps: r.report.steps, warnings: r.report.warnings };
  process.stdout.write(a.json ? `${JSON.stringify(report)}\n` : [`${out}: ${report.w} x ${report.h} px (drawn ${report.drawn.w} x ${report.drawn.h}), ${(report.bytes / 1024).toFixed(0)} KB`, ...report.steps.map((s) => `  ${s}`), ...report.warnings.map((w) => `  warning: ${w}`)].join('\n') + '\n');
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) process.exit(main());
