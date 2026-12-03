#!/usr/bin/env node
/**
 * The rooks that walk onto the screen in a Rook attack and scratch and peck it (Tiny Speck's
 * glitch-overlays, CC0): rook_attack.swf (the overlay the client loaded as rook_attack_test,
 * inc_data_overlays.js 27) and rook_attack_fx.swf (rook_attack_fx_test, line 28). The client
 * played them with ArbitrarySWFView (RookAttackView, RookScratchDamageView, RookPeckDamageView);
 * public/js/rook-scratch.js runs them now.
 *
 * rook_attack.swf: sprite 265 ("rook", body 259 and feet 264 on the same labels) on a 600 x 600
 * stage, the labels scratchAttack walk1-3 hop1-2 shortFlyUp shortFly shortFlyDown creepy1-2
 * standStill idle1-2 peck1-6 scratch1-3 bite1-2. rook_attack_fx.swf: sprite 77 ("damage") with
 * empty, scratchAttack (the tear drawn as the rook rakes in), scratchFX (the tear), scratchFXHeal1-4
 * (7 frames each), peckFXEMPTY and peckFXA1-F8 (six holes, eight stages each).
 *
 * What is shipped (decoded memory is the budget, not the files):
 *  - Rook frames: only the clips js/rook-scratch.js plays (ROOK_CLIPS below), every second frame
 *    (the client ran them at 30 fps, these are 15), drawn at ROOK_ZOOM or FLY_ZOOM texels per stage px, each
 *    cut to its own box, identical pictures kept once, packed into pages of at most PAGE_MAX px.
 *  - The tear: one picture, scratchFX. fx scratchAttack frames 2-76 and the four heals are that
 *    tear cut back (measured: every heal frame equals scratchFX left of its own right edge, mean
 *    difference under 0.3 of 255), so they ship as numbers: the tear's left edge per frame while
 *    it is raked in, its right edge per frame while it heals. The runtime masks the one picture.
 *  - The 48 peck holes (peckFXA1-F8), each cut to its box.
 * Every offset is in stage px from the stage centre (ArbitrarySWFView 'center' registration: the
 * 600 px stage scaled to the view's wh and centred on its x, y), after the sprite's place on the
 * stage (PlaceObject2 matrix, read from the SWF).
 *
 * Writes public/assets/sprites/rooks/rook-scratch-rook-<n>.webp, rook-scratch-fx.webp and the
 * generated public/js/rook-scratch-art.js (cells, clips, edges, files with bytes and sha256, the
 * SWFs' sha1). Needs Java for FFDec (tools/java.mjs; GRODDLE_JAVA), ImageMagick and cwebp.
 *
 * Usage: node tools/rook-scratch/build.mjs [--work <dir>]
 *        node tools/rook-scratch/build.mjs --check   (the files match the module; the SWFs when beside)
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { swfSprites } from '../vector-sprites/swf-labels.mjs';
import { ffdec as runFfdec } from '../ffdec.mjs'; // the tools' one FFDec, Java and render setting (tools/ffdec.json)

const here = dirname(fileURLToPath(import.meta.url));
const spike = join(here, '../..');
const PUBLIC = join(spike, 'public');
const OUT_DIR = 'assets/sprites/rooks';
export const MODULE = join(PUBLIC, 'js/rook-scratch-art.js');
const SWFS = Object.freeze({
  rook: { file: join(spike, '../glitch-overlays/rook_attack.swf'), sprite: 265 },
  fx: { file: join(spike, '../glitch-overlays/rook_attack_fx.swf'), sprite: 77 },
});
/**
 * Texels per stage px. The view draws a rook at wh/600 of the stage, wh 260-340 (js/rook-scratch.js
 * ROOK_SCRATCH_SETTINGS), so about 0.5. A rook on the ground (walking, pecking, standing) is drawn
 * at ROOK_ZOOM; one in flight (shortFly, shortFlyDown and scratchAttack until it lands, frame 58)
 * moves fast and spreads its wings over four times the area, so at FLY_ZOOM.
 */
export const ROOK_ZOOM = 0.45;
export const FLY_ZOOM = 0.35;
export const FX_ZOOM = 0.45;
/** clip -> zoom, or [[firstFrame, zoom], ...] by the clip's own 1-based frame. */
const CLIP_ZOOM = Object.freeze({ scratchAttack: [[1, FLY_ZOOM], [58, ROOK_ZOOM]], shortFly: FLY_ZOOM, shortFlyDown: FLY_ZOOM });
const zoomOf = (clip, k) => {
  const z = CLIP_ZOOM[clip];
  if (z == null) return ROOK_ZOOM;
  if (typeof z === 'number') return z;
  let out = z[0][1];
  for (const [from, zz] of z) if (k + 1 >= from) out = zz;
  return out;
};
/** Every STEP-th source frame is drawn (30 fps in the client, 15 here). */
export const STEP = 2;
const PAGE_MAX = 2048;
/** Few files: no page narrower than this. */
const PAGE_MIN = 1536;
const WEBP_Q = 88;
/** The clips js/rook-scratch.js plays (its CLIP_USE), in that order. */
export const ROOK_CLIPS = Object.freeze(['scratchAttack', 'walk1', 'walk2', 'hop2', 'shortFly', 'shortFlyDown', 'standStill', 'idle1', 'peck1', 'peck2', 'peck4', 'peck6']);
const PECK_IDS = Object.freeze(['A', 'B', 'C', 'D', 'E', 'F']);

const sha = (buf, algo = 'sha256') => createHash(algo).update(buf).digest('hex');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};

/** The MATRIX after a PlaceObject2's flags, depth and id (SWF spec): { sx, sy, tx, ty } in stage px. */
export function decodeMatrix(bytes) {
  const bits = bytes.map((b) => b.toString(2).padStart(8, '0')).join('');
  let i = 0;
  const take = (n) => { const v = bits.slice(i, i + n); i += n; return v; };
  const signed = (v) => (v.length ? parseInt(v, 2) - (v[0] === '1' ? 2 ** v.length : 0) : 0);
  let sx = 1;
  let sy = 1;
  if (take(1) === '1') { const n = parseInt(take(5), 2); sx = signed(take(n)) / 65536; sy = signed(take(n)) / 65536; }
  if (take(1) === '1') { const n = parseInt(take(5), 2); take(n); take(n); }
  const n = parseInt(take(5), 2);
  return { sx, sy, tx: signed(take(n)) / 20, ty: signed(take(n)) / 20 };
}

/** Where the main timeline places `sprite` (its origin on the 600 px stage), from FFDec's tag dump. */
function placement(swf, sprite) {
  const dump = runFfdec(['-dumpSWF', swf], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const line = dump.split('\n').find((l) => new RegExp(`PlaceObject2 \\(chid: ${sprite},`).test(l));
  if (!line) throw new Error(`${swf}: sprite ${sprite} is not placed`);
  const hex = line.trim().split(/len=\s*\d+\s+/)[1].split(/\s+/).map((h) => parseInt(h, 16));
  // flags (0x26: name, matrix, character), depth (2), character id (2), then the matrix.
  if ((hex[0] & 0x04) === 0) throw new Error(`${swf}: sprite ${sprite} placed without a matrix`);
  return decodeMatrix(hex.slice(5));
}

/** FFDec export of a sprite's frames at `zoom`, plus the sprite origin in that canvas (from frame 1 as SVG). */
function exportFrames(work, key, swf, sprite, zoom, range) {
  const dir = join(work, `${key}_z${zoom}_${range[0]}-${range[1]}`);
  const done = join(dir, '.done');
  if (!existsSync(done)) {
    mkdirSync(dir, { recursive: true });
    console.log(`  ffdec: ${key} sprite ${sprite} frames ${range[0]}-${range[1]} @${zoom}`);
    runFfdec(['-zoom', String(zoom), '-select', `${sprite}:${range[0]}-${range[1]}`, '-selectid', String(sprite), '-format', 'sprite:png', '-export', 'sprite', join(dir, 'png'), swf], { stdio: 'ignore' });
    runFfdec(['-zoom', String(zoom), '-select', `${sprite}:${range[0]}-${range[0]}`, '-selectid', String(sprite), '-format', 'sprite:svg', '-export', 'sprite', join(dir, 'svg'), swf], { stdio: 'ignore' });
    writeFileSync(done, '');
  }
  const pngDir = join(dir, 'png', `DefineSprite_${sprite}`);
  const svgDir = join(dir, 'svg', `DefineSprite_${sprite}`);
  const svg = readFileSync(join(svgDir, readdirSync(svgDir).find((n) => n.endsWith('.svg'))), 'utf8');
  // The first group carries the zoom and the origin: matrix(zoom, 0, 0, zoom, x, y).
  const m = /<g transform="matrix\([-\d.]+, 0\.0, 0\.0, [-\d.]+, ([-\d.]+), ([-\d.]+)\)"/.exec(svg);
  if (!m) throw new Error(`${key}: no origin in the SVG export`);
  return { pngDir, origin: { x: Number(m[1]), y: Number(m[2]) } };
}

/** A PNG as raw RGBA through ImageMagick. */
function readRgba(file) {
  const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', file], { encoding: 'utf8' }).trim().split(' ').map(Number);
  const raw = execFileSync('magick', [file, '-depth', '8', 'rgba:-'], { maxBuffer: 1 << 28 });
  return { w, h, raw };
}

/** The picture cut to its painted box (alpha > 2), or null when empty. */
function trim(img) {
  let x0 = img.w;
  let y0 = img.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (img.raw[(y * img.w + x) * 4 + 3] > 2) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const raw = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) img.raw.copy(raw, y * w * 4, ((y0 + y) * img.w + x0) * 4, ((y0 + y) * img.w + x0 + w) * 4);
  return { x: x0, y: y0, w, h, raw };
}

/** Shelf packing in pages of at most PAGE_MAX px a side, tallest first; 1 px apart. */
export function pack(boxes, max = PAGE_MAX) {
  const order = boxes.map((b, i) => i).sort((a, b) => boxes[b].h - boxes[a].h || boxes[b].w - boxes[a].w);
  const pages = [];
  const at = new Array(boxes.length);
  let page = null;
  for (const i of order) {
    const b = boxes[i];
    if (b.w > max || b.h > max) throw new Error(`a frame of ${b.w} x ${b.h} is bigger than a page`);
    if (!page || (page.x + b.w > max && page.y + page.rowH + 1 + b.h > max)) {
      page = { x: 0, y: 0, rowH: 0, w: 0, h: 0 };
      pages.push(page);
    }
    if (page.x + b.w > max) { page.y += page.rowH + 1; page.x = 0; page.rowH = 0; }
    at[i] = { page: pages.length - 1, x: page.x, y: page.y };
    page.x += b.w + 1;
    page.rowH = Math.max(page.rowH, b.h);
    page.w = Math.max(page.w, page.x - 1);
    page.h = Math.max(page.h, page.y + page.rowH);
  }
  return { pages: pages.map((p) => ({ w: p.w, h: p.h })), at };
}

/** pack() at the page width (PAGE_MIN-PAGE_MAX, steps of 32) that leaves the least decoded area. */
export function packBest(boxes) {
  let best = null;
  const widest = Math.max(...boxes.map((b) => b.w));
  for (let max = Math.max(PAGE_MIN, widest); max <= PAGE_MAX; max += 32) {
    let r;
    try { r = pack(boxes, max); } catch { continue; }
    const area = r.pages.reduce((a, p) => a + p.w * p.h, 0);
    if (r.pages.some((p) => p.h > PAGE_MAX)) continue;
    if (!best || area < best.area) best = { ...r, area };
  }
  return best;
}

function writeWebp(work, name, W, H, boxes, at, pageIndex) {
  const out = Buffer.alloc(W * H * 4);
  boxes.forEach((b, i) => {
    if (at[i].page !== pageIndex) return;
    for (let y = 0; y < b.h; y++) b.raw.copy(out, ((at[i].y + y) * W + at[i].x) * 4, y * b.w * 4, (y + 1) * b.w * 4);
  });
  const png = join(work, `${name}.tmp.png`);
  execFileSync('magick', ['-size', `${W}x${H}`, '-depth', '8', 'rgba:-', '-strip', `PNG32:${png}`], { input: out, maxBuffer: 1 << 28 });
  const rel = `${OUT_DIR}/${name}.webp`;
  const tmp = join(work, `${name}.tmp.webp`);
  execFileSync('cwebp', ['-quiet', '-q', String(WEBP_Q), '-alpha_q', '100', '-m', '6', '-exact', png, '-o', tmp]);
  renameSync(tmp, join(PUBLIC, rel));
  unlinkSync(png);
  return rel;
}

const round2 = (n) => Math.round(n * 100) / 100;

function build(work) {
  mkdirSync(work, { recursive: true });
  mkdirSync(join(PUBLIC, OUT_DIR), { recursive: true });
  const result = { sources: {}, zoom: { rook: ROOK_ZOOM, fly: FLY_ZOOM, fx: FX_ZOOM }, step: STEP, files: {} };

  // --- the rook ---
  const rookSwf = SWFS.rook;
  const rookSprite = swfSprites(rookSwf.file).find((s) => s.id === rookSwf.sprite);
  const label = (s, name) => {
    const l = s.labels.find((x) => x.name === name);
    if (!l) throw new Error(`no label ${name} in sprite ${s.id}`);
    return l;
  };
  const used = ROOK_CLIPS.map((n) => label(rookSprite, n));
  const range = [Math.min(...used.map((l) => l.start)), Math.max(...used.map((l) => l.end))];
  const rookPlace = placement(rookSwf.file, rookSwf.sprite);
  const exports = new Map();
  const exportAt = (z) => {
    if (!exports.has(z)) exports.set(z, exportFrames(work, 'rook', rookSwf.file, rookSwf.sprite, z, range));
    return exports.get(z);
  };
  result.sources.rook = { swf: 'glitch-overlays/rook_attack.swf', sha1: sha(readFileSync(rookSwf.file), 'sha1'), sprite: rookSwf.sprite, place: rookPlace };
  const rookCells = [];
  const byHash = new Map();
  const cellFor = (frame, z) => {
    const exp = exportAt(z);
    const t = trim(readRgba(join(exp.pngDir, `${frame - range[0] + 1}.png`)));
    if (!t) return -1;
    const h = sha(t.raw, 'sha1');
    if (byHash.has(h)) return byHash.get(h);
    rookCells.push({ ...t, z, ox: round2((t.x - exp.origin.x) / z + rookPlace.tx - 300), oy: round2((t.y - exp.origin.y) / z + rookPlace.ty - 300) });
    byHash.set(h, rookCells.length - 1);
    return rookCells.length - 1;
  };
  const clips = {};
  for (const l of used) {
    // One cell per source frame: frame k shows the drawn frame at or before it (every STEP-th).
    const frames = [];
    for (let k = 0; k < l.count; k++) {
      const drawn = l.start + Math.floor(k / STEP) * STEP;
      frames.push(k % STEP === 0 ? cellFor(drawn, zoomOf(l.name, k)) : frames[k - 1]);
    }
    clips[l.name] = frames;
  }
  const rookPack = packBest(rookCells);
  // Pages of an earlier build that this one does not write.
  for (const n of readdirSync(join(PUBLIC, OUT_DIR))) {
    const m = /^rook-scratch-rook-(\d+)\.webp$/.exec(n);
    if (m && Number(m[1]) > rookPack.pages.length) unlinkSync(join(PUBLIC, OUT_DIR, n));
  }
  const rookPages = rookPack.pages.map((p, i) => ({ ...p, path: writeWebp(work, `rook-scratch-rook-${i + 1}`, p.w, p.h, rookCells, rookPack.at, i) }));
  result.rook = {
    pages: rookPages.map((p) => ({ path: p.path, w: p.w, h: p.h })),
    cells: rookCells.map((c, i) => [rookPack.at[i].page, rookPack.at[i].x, rookPack.at[i].y, c.w, c.h, c.ox, c.oy, c.z]),
    clips,
  };

  // --- the damage ---
  const fxSwf = SWFS.fx;
  const fxSprite = swfSprites(fxSwf.file).find((s) => s.id === fxSwf.sprite);
  const fxPlace = placement(fxSwf.file, fxSwf.sprite);
  const fxExp = exportFrames(work, 'fx', fxSwf.file, fxSwf.sprite, FX_ZOOM, [1, fxSprite.frames]);
  result.sources.fx = { swf: 'glitch-overlays/rook_attack_fx.swf', sha1: sha(readFileSync(fxSwf.file), 'sha1'), sprite: fxSwf.sprite, place: fxPlace };
  const stageX = (x) => round2((x - fxExp.origin.x) / FX_ZOOM + fxPlace.tx - 300);
  const stageY = (y) => round2((y - fxExp.origin.y) / FX_ZOOM + fxPlace.ty - 300);
  const fxFrame = (n) => trim(readRgba(join(fxExp.pngDir, `${n}.png`)));
  const fxCells = [];
  const addFx = (t) => {
    fxCells.push({ ...t, ox: stageX(t.x), oy: stageY(t.y) });
    return fxCells.length - 1;
  };
  const tear = fxFrame(label(fxSprite, 'scratchFX').start);
  const tearCell = addFx(tear);
  const tearRight = stageX(tear.x + tear.w);
  // Edges per source frame: the raked-in tear's left edge (null before it shows), each heal's right edge.
  const attack = label(fxSprite, 'scratchAttack');
  const reveal = [];
  for (let f = attack.start; f <= attack.end; f++) {
    const t = fxFrame(f);
    reveal.push(t ? stageX(t.x) : null);
  }
  const heals = [1, 2, 3, 4].map((k) => {
    const l = label(fxSprite, `scratchFXHeal${k}`);
    const edges = [];
    for (let f = l.start; f <= l.end; f++) {
      const t = fxFrame(f);
      edges.push(t ? stageX(t.x + t.w) : stageX(tear.x));
    }
    return edges;
  });
  const pecks = {};
  for (const id of PECK_IDS) {
    pecks[id] = [];
    for (let n = 1; n <= 8; n++) {
      const t = fxFrame(label(fxSprite, `peckFX${id}${n}`).start);
      pecks[id].push(t ? addFx(t) : -1);
    }
  }
  const fxPack = packBest(fxCells);
  if (fxPack.pages.length !== 1) throw new Error('the damage takes more than one page');
  const fxPath = writeWebp(work, 'rook-scratch-fx', fxPack.pages[0].w, fxPack.pages[0].h, fxCells, fxPack.at, 0);
  result.fx = {
    page: { path: fxPath, w: fxPack.pages[0].w, h: fxPack.pages[0].h },
    cells: fxCells.map((c, i) => [0, fxPack.at[i].x, fxPack.at[i].y, c.w, c.h, c.ox, c.oy, FX_ZOOM]),
    tear: { cell: tearCell, right: tearRight, reveal, heals },
    pecks,
  };
  for (const rel of [...rookPages.map((p) => p.path), fxPath]) {
    const buf = readFileSync(join(PUBLIC, rel));
    result.files[rel] = { bytes: buf.length, sha256: sha(buf) };
  }
  const decoded = [...result.rook.pages, result.fx.page].reduce((a, p) => a + p.w * p.h * 4, 0);
  result.decodedBytes = decoded;
  writeModule(result);
  console.log(`rook: ${rookCells.length} pictures on ${rookPages.length} page(s); damage: ${fxCells.length} pictures; decoded ${(decoded / 1048576).toFixed(1)} MB; files ${(Object.values(result.files).reduce((a, f) => a + f.bytes, 0) / 1024).toFixed(0)} KB`);
}

/** Pretty JSON with every array of plain values on one line. */
export function compactJson(v) {
  return JSON.stringify(v, null, 1).replace(/\[[^\[\]{}]*\]/g, (m) => m.replace(/\s+/g, ''));
}

function writeModule(r) {
  const body = `/**
 * GENERATED by tools/rook-scratch/build.mjs: do not edit. The screen rooks' art (rook_attack.swf
 * sprite 265 and rook_attack_fx.swf sprite 77, glitch-overlays, CC0), read by js/rook-scratch.js.
 * cells: [page, x, y, w, h, ox, oy, zoom]: a picture's place on its page (texels), its top-left in
 * stage px from the 600 px stage's centre, and its texels per stage px. clips: one cell per source frame (30 fps; -1 = nothing).
 * tear: the scratch picture, its right edge, its left edge per scratchAttack frame (null: not yet
 * drawn) and its right edge per frame of each heal. pecks: the cells of peckFXA1-F8.
 */
export const ROOK_SCRATCH_ART = Object.freeze(${compactJson(r)});
`;
  writeFileSync(MODULE, body);
}

/** The module matches the files (and the SWFs when glitch-overlays is beside the game). */
export async function check() {
  const bad = [];
  if (!existsSync(MODULE)) return ['public/js/rook-scratch-art.js is missing'];
  const { ROOK_SCRATCH_ART: art } = await import(pathToFileURL(MODULE).href);
  for (const [rel, f] of Object.entries(art.files)) {
    const p = join(PUBLIC, rel);
    if (!existsSync(p)) { bad.push(`${rel} is missing`); continue; }
    const buf = readFileSync(p);
    if (buf.length !== f.bytes || sha(buf) !== f.sha256) bad.push(`${rel} differs from the module`);
  }
  for (const [key, src] of Object.entries(art.sources)) {
    const file = SWFS[key].file;
    if (existsSync(file) && sha(readFileSync(file), 'sha1') !== src.sha1) bad.push(`${src.swf} changed: rebuild`);
  }
  return bad;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--check')) {
    const bad = await check();
    if (bad.length) {
      console.error(bad.join('\n'));
      process.exit(1);
    }
    console.log('rook-scratch art: ok');
  } else {
    build(arg('--work', join(os.homedir(), '.cache/groddle/rook-scratch-work')));
  }
}
