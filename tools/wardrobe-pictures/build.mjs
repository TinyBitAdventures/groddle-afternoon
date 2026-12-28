#!/usr/bin/env node
/**
 * The Encyclopedia's Wardrobe and Vanity pictures (tools/encyclopedia/wardrobe.mjs): every article of
 * the character builder's catalog (public/assets/avatar/catalog.json) worn on a plain Glitch, one
 * picture per colourway, drawn by the game's own avatar renderer (js/avatar-compositor.js through
 * ./harness.html in headless Chrome), standing still in the frame the builder's mirror shows.
 *
 * One sheet per article: its colourways in catalog order, COLS across, each CELL px square (2x the
 * 120 css px the article page draws them at). The pages show one cell at a time with the
 * Encyclopedia's crop (tools/encyclopedia/parts.mjs img, pic.crop), so a page loads one file for all
 * of an article's colourways. Lossy WebP at quality 90 (Austin 2026-11-24: website-only pictures).
 *
 *   public/assets/encyclopedia/wardrobe/<type>/<name>.webp   one sheet per article
 *   tools/wardrobe-pictures/manifest.json                     what each sheet was drawn from (sourceKey)
 *
 *   node tools/wardrobe-pictures/build.mjs           draw the sheets that are missing or stale
 *   node tools/wardrobe-pictures/build.mjs --all     draw every sheet
 *   node tools/wardrobe-pictures/build.mjs --check   exit 1 if a sheet is missing, stale, the wrong size or a stray
 *   node tools/wardrobe-pictures/build.mjs hat/cat_ear dress/rook_dress   draw those
 *
 * A sheet is stale when its source changes: the catalog entry, the article's art files, the body
 * (base.json) or the plain look below. The browser is the shared one (tools/qa/browser.mjs, its
 * lock taken a batch at a time, BATCH articles a hold); PNGs pass through a temporary folder
 * (--tmp=<dir>, else the system's) and are deleted. Needs cwebp.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { imageSize } from '../image-size.mjs';
import { starterFields } from '../../public/js/avatar-starter.js?v=2ba02b11';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUB = join(ROOT, 'public');
const AVATAR = join(PUB, 'assets', 'avatar');
const MANIFEST = join(ROOT, 'tools', 'wardrobe-pictures', 'manifest.json');

/** Where the sheets are, under public/. */
export const SHEET_DIR = 'assets/encyclopedia/wardrobe';
/** A cell's side in file px (the article page draws it at half: 120 css px, sharp at 2x). */
export const CELL = 240;
/** Cells across a sheet (an article has up to 16 colourways: two rows; every sheet fits 4096). */
export const COLS = 8;
/** Bump to redraw every sheet when the drawing itself changes. */
export const DRAWING = 1;

/** The builder's slots in the Encyclopedia's order: the Wardrobe's, then the Vanity's. */
export const WARDROBE_TYPES = Object.freeze(['hat', 'glasses', 'bracelet', 'coat', 'shirt', 'dress', 'pants', 'skirt', 'shoes']);
export const VANITY_TYPES = Object.freeze(['hair', 'eyes', 'nose', 'mouth', 'ears']);
const CLOTHES = WARDROBE_TYPES;

/**
 * The square of the rig each slot's pictures show ([x0, y0, side], rig units; the standing Glitch of
 * frame 801 spans about x -46..27, y -75..58 with its feet at 58). The whole Glitch for clothes; the
 * arm for a bracelet; the
 * head, a little bigger than the Vanity's own tiles, for hats, hair and the face. One square per slot,
 * so every article of a slot is drawn at the same size and they compare.
 */
export const VIEWS = Object.freeze({
  body: Object.freeze([-85, -92, 156]),
  head: Object.freeze([-66, -102, 114]),
  arm: Object.freeze([-37, -9, 60]),
});
export const VIEW_OF = Object.freeze({
  hat: 'head', glasses: 'head', hair: 'head', eyes: 'head', nose: 'head', mouth: 'head', ears: 'head',
  bracelet: 'arm', coat: 'body', shirt: 'body', dress: 'body', pants: 'body', skirt: 'body', shoes: 'body',
});

/**
 * The plain Glitch every article is worn on: Tiny Speck's new-player look as the "Start fresh"
 * picker opens on it (js/avatar-starter.js starterFields: inc_data_default_avatars.js and
 * main.js default_options), with every clothing slot empty but the article's. A hat that does not
 * allow the hair hides it, as in the game (catalog.json hatHair).
 */
export function plainFields(type, name, variant = 0) {
  const f = starterFields();
  // The starter look has no glasses and no bracelet: unsaid, so no other article's sheet reads as stale (sourceKey).
  for (const t of CLOTHES) if (t !== 'glasses' && t !== 'bracelet') f.outfit[t] = 'none';
  f.outfit[type] = name;
  f.variant = { [type]: variant };
  f.tint = {};
  return f;
}

/** A sheet's public path. */
export const sheetPath = (type, name) => `${SHEET_DIR}/${type}/${name}.webp`;

/** How many cells an article draws: one per colourway, one for an article without any (a face part, hair). */
export const cellCount = (article) => Math.max(1, article.variants?.length || 0);

/** The sheet's size in px for n cells. */
export const sheetSize = (n) => ({ w: Math.min(n, COLS) * CELL, h: Math.ceil(n / COLS) * CELL });

/** Cell i's square in the sheet, as the Encyclopedia's crop ({ x, y, s } in file px). */
export const cellCrop = (i) => ({ x: (i % COLS) * CELL, y: Math.floor(i / COLS) * CELL, s: CELL });

/** Every catalog article as [type, article], in the Encyclopedia's slot order. */
export function catalogArticles(catalog) {
  return [...WARDROBE_TYPES, ...VANITY_TYPES].flatMap((t) => (catalog.types[t] || []).map((a) => [t, a]));
}

export const loadCatalog = () => JSON.parse(readFileSync(join(AVATAR, 'catalog.json'), 'utf8'));

const sha = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 16);
const fileSha = (abs) => (existsSync(abs) ? sha(readFileSync(abs)) : '-');

/** What a sheet is drawn from: changes when the picture would. */
export function sourceKey(type, article, catalog) {
  const art = join(AVATAR, 'articles', type, `${article.name}.json`);
  // What each colour slot covers (tools/avatar-compositor/slot-share.mjs) is for the builder's chips: it draws nothing here.
  const { seen: _seen, ...drawn } = article;
  return sha(JSON.stringify([DRAWING, CELL, COLS, VIEWS[VIEW_OF[type]], drawn, catalog.defaultLook, catalog.hatHair?.[article.name] || null,
    fileSha(art), fileSha(join(AVATAR, 'base.json')), plainFields(type, article.name)]));
}

const readManifest = () => (existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {});

/** Problems with the sheets as they are: [{ key, why }]. */
export function checkSheets(catalog = loadCatalog()) {
  const manifest = readManifest();
  const out = [];
  const want = new Set();
  for (const [type, a] of catalogArticles(catalog)) {
    const key = `${type}/${a.name}`;
    const rel = sheetPath(type, a.name);
    want.add(rel);
    const abs = join(PUB, rel);
    if (!existsSync(abs)) { out.push({ key, why: 'missing' }); continue; }
    const size = imageSize(abs);
    const need = sheetSize(cellCount(a));
    if (!size || size.w !== need.w || size.h !== need.h) out.push({ key, why: `${size?.w}x${size?.h}, not ${need.w}x${need.h}` });
    else if (manifest[key]?.source !== sourceKey(type, a, catalog)) out.push({ key, why: 'stale' });
    else if (manifest[key]?.file !== fileSha(abs)) out.push({ key, why: 'changed by hand' });
  }
  const base = join(PUB, SHEET_DIR);
  if (existsSync(base)) {
    for (const t of readdirSync(base)) {
      const dir = join(base, t);
      if (!statSync(dir).isDirectory()) { out.push({ key: `${SHEET_DIR}/${t}`, why: 'stray' }); continue; }
      for (const f of readdirSync(dir)) if (!want.has(`${SHEET_DIR}/${t}/${f}`)) out.push({ key: `${SHEET_DIR}/${t}/${f}`, why: 'stray' });
    }
  }
  return out;
}

/* -- Drawing ------------------------------------------------------------------ */

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.css': 'text/css' };

/** A static server for public/ (and tools/wardrobe-pictures/ for the harness). */
function serve() {
  return new Promise((resolve) => {
    const s = createServer((req, res) => {
      const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const file = url.startsWith('/tools/wardrobe-pictures/') ? join(ROOT, url) : join(PUB, url);
      if (!file.startsWith(ROOT) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(readFileSync(file));
    });
    s.listen(0, '127.0.0.1', () => resolve(s));
  });
}

/** Lossy WebP at quality 90, alpha kept whole (as tools/avatar-compositor/npcs.mjs encodes its NPCs). */
function encode(png, out) {
  const tmp = `${out}.tmp-${process.pid}.webp`;
  execFileSync('cwebp', ['-quiet', '-metadata', 'none', '-q', '90', '-alpha_q', '100', '-m', '6', '-sharp_yuv', png, '-o', tmp], { stdio: ['ignore', 'ignore', 'pipe'] });
  renameSync(tmp, out);
}

/** Articles drawn a browser hold at a time. */
export const BATCH = 120;

async function draw(jobs, catalog, scratch = tmpdir()) {
  if (!jobs.length) return;
  const { openBrowser } = await import('../qa/browser.mjs');
  const server = await serve();
  mkdirSync(scratch, { recursive: true });
  const tmp = mkdtempSync(join(scratch, 'wardrobe-pictures-'));
  const manifest = readManifest();
  try {
    for (let at = 0; at < jobs.length; at += BATCH) {
      const batch = jobs.slice(at, at + BATCH);
      const { browser, close } = await openBrowser({ label: `wardrobe pictures ${at + 1}-${at + batch.length} of ${jobs.length}` });
      const pngs = [];
      try {
        const page = await browser.newPage();
        page.on('pageerror', (err) => console.error('harness:', err.message));
        await page.goto(`http://127.0.0.1:${server.address().port}/tools/wardrobe-pictures/harness.html`);
        await page.waitForFunction(() => window.harnessReady === true, null, { timeout: 60_000 });
        for (const [type, a] of batch) {
          const list = Array.from({ length: cellCount(a) }, (_, i) => plainFields(type, a.name, i));
          const url = await page.evaluate(([l, cols, cell, view]) => window.paintSheet(l, cols, cell, view), [list, COLS, CELL, VIEWS[VIEW_OF[type]]]);
          const png = join(tmp, `${type}-${a.name}.png`);
          writeFileSync(png, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
          pngs.push([type, a, png]);
        }
      } finally {
        await close();
      }
      for (const [type, a, png] of pngs) {
        const out = join(PUB, sheetPath(type, a.name));
        mkdirSync(dirname(out), { recursive: true });
        encode(png, out);
        rmSync(png);
        manifest[`${type}/${a.name}`] = { source: sourceKey(type, a, catalog), file: fileSha(out) };
      }
      console.log(`  ${Math.min(at + BATCH, jobs.length)} of ${jobs.length} articles drawn`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    server.close();
    const keys = new Set(catalogArticles(catalog).map(([t, a]) => `${t}/${a.name}`));
    const kept = Object.fromEntries(Object.entries(manifest).filter(([k]) => keys.has(k)).sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(MANIFEST, `${JSON.stringify(kept, null, 1)}\n`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const catalog = loadCatalog();
  const all = catalogArticles(catalog);
  if (args.includes('--check')) {
    const bad = checkSheets(catalog);
    if (bad.length) {
      console.error(`Wardrobe pictures are stale (${bad.length}, e.g. ${bad.slice(0, 5).map((b) => `${b.key} ${b.why}`).join(', ')}): run node tools/wardrobe-pictures/build.mjs`);
      process.exit(1);
    }
    const bytes = all.reduce((n, [t, a]) => n + statSync(join(PUB, sheetPath(t, a.name))).size, 0);
    console.log(`Wardrobe pictures are current (${all.length} sheets, ${all.reduce((n, [, a]) => n + cellCount(a), 0)} pictures, ${(bytes / 1048576).toFixed(1)} MB)`);
  } else {
    const named = args.filter((a) => !a.startsWith('--'));
    const stale = new Set(checkSheets(catalog).map((b) => b.key));
    const jobs = all.filter(([t, a]) => (named.length ? named.includes(`${t}/${a.name}`) : args.includes('--all') || stale.has(`${t}/${a.name}`)));
    for (const b of checkSheets(catalog)) if (b.why === 'stray') rmSync(join(PUB, b.key), { recursive: true, force: true });
    await draw(jobs, catalog, args.find((a) => a.startsWith('--tmp='))?.slice(6) || tmpdir());
    console.log(`${jobs.length} sheets drawn -> ${relative(ROOT, join(PUB, SHEET_DIR))}/`);
  }
}
