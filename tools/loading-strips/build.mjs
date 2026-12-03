#!/usr/bin/env node
/**
 * Loading-card strips rendered from each street's own CC0 layers (G316, #543).
 *
 * The card's 840 x 160 street picture used to be Tiny Speck's loading_image
 * from the c2.glitch.bz CDN (Wayback), which is in no CC0 release. This draws
 * the same kind of picture with the game's own street renderer
 * (public/js/street-render.js over the CC0 glitch-locations decos): the whole
 * street, every parallax layer scaled to the street's width and stood on its
 * bottom, the bottom band of it at 840 px wide (tools/loading-strips/render.html),
 * written at SCALE times that size so the card stays sharp on a Retina screen.
 *
 * Until #543 only the 82 streets that had a CDN strip got one. Now every street in
 * assets/streets/index.json does, except the ones listed in skipped.json with the
 * reason (the render failed or drew nothing worth showing); their card has no picture,
 * as before.
 *
 * #749 on the card (2026-12-02): the strip leaves the sky out (transparent) and a far map goes
 * with it, how much of each part is a layer behind the middleground weighted by its depth
 * (render.html), so the card paints the destination's sky at the hour behind it (js/loading-sky.js).
 * By day, and wherever the sky keeps its own colours, the card, the Imagination hub's Back to
 * world tile and the encyclopedia's street pages draw the strip over the street's own day sky
 * (the map row's `day`: its two colours and where the strip's top row sits on the gradient), which
 * is the picture the painted .jpg strips were.
 *
 * Writes public/assets/loading-strips/<street>.webp (the picture, 1680 x 320) and
 * <street>.far.webp (the far map, 210 x 40, grey, lossless), tools/loading-strips/skipped.json and
 * public/assets/content/loading-images.json (street tsid -> { local, tsid, far, day }; the game
 * looks a card up by the street's G or L tsid).
 *
 *   node tools/loading-strips/build.mjs [--only <tsid,...>] [--missing] [--port 8797]
 *       [--scale 2] [--quality 70] [--out <dir>] [--batch 15]
 *   node tools/loading-strips/build.mjs --check   (map, skip list and files agree; no browser)
 *
 * --missing renders only streets with no strip and no skip entry (resume a stopped run).
 * --out writes the pictures somewhere else and leaves the map and skip list alone (trials).
 * Takes the shared browser lock (tools/qa/browser-lock.mjs; BROWSER_LOCK or
 * GRODDLE_BROWSER_LOCK) one batch at a time, so other browser work gets turns.
 */
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const PUBLIC = join(ROOT, 'public');
export const STRIP_DIR = 'assets/loading-strips';
const MAP = join(PUBLIC, 'assets/content/loading-images.json');
const SKIPPED = join(HERE, 'skipped.json');
/** The whole set stays under this (#543: about 70 to 90 MB for every street). */
export const BUDGET_BYTES = 95 * 1024 * 1024;
/** A strip whose thumbnail's luma spread is under this is a flat sky: nothing to show. */
export const MIN_SPREAD = 4;
/** The strip on the card, in card px (the picture is SCALE times it). */
export const STRIP_W = 840;
export const STRIP_H = 160;
/** The renderer's sky where a street has no gradient (render.html). */
export const NO_GRADIENT_SKY = '8ec8e8';

const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
/**
 * #543: 2x the card's 840 x 160 (1680 x 320), so the card (980 css px wide) scales it up only
 * 1.17x on a 2x screen. #749: WebP by cwebp (-m 6) at QUALITY for colour and for the alpha edge
 * (the six sample streets: 381 KB against 422 KB of .jpg).
 */
export const SCALE = Number(arg('--scale', '2'));
export const QUALITY = Number(arg('--quality', '70'));

const tmpFile = (name) => join(process.env.TMPDIR || tmpdir(), `strip-${process.pid}-${name}`);

/** The render's lossless PNG as the shipped WebP picture. */
function encodePicture(png, file) {
  const tmp = tmpFile('picture.png');
  writeFileSync(tmp, png);
  const r = spawnSync('cwebp', ['-quiet', '-m', '6', '-q', String(QUALITY), '-alpha_q', String(QUALITY), tmp, '-o', file]);
  rmSync(tmp, { force: true });
  if (r.status !== 0) throw new Error(`cwebp failed: ${String(r.stderr || r.error || '').trim()}`);
  return statSync(file).size;
}

/**
 * The far map as a lossless WebP (the six sample streets: 23 KB against 25 KB as grey PNGs, and
 * 76 KB at full size).
 */
function encodeFar(png, file) {
  const tmp = tmpFile('far.png');
  writeFileSync(tmp, png);
  const r = spawnSync('cwebp', ['-quiet', '-lossless', '-z', '9', tmp, '-o', file]);
  rmSync(tmp, { force: true });
  if (r.status !== 0) throw new Error(`cwebp failed: ${String(r.stderr || r.error || '').trim()}`);
  return statSync(file).size;
}

/** Every street the index lists, sorted. */
export function allStreets() {
  return Object.keys(streetIndex()).sort();
}

let indexCache = null;
function streetIndex() {
  indexCache ||= JSON.parse(readFileSync(join(PUBLIC, 'assets/streets/index.json'), 'utf8')).streets;
  return indexCache;
}

/** street tsid -> { label, why } for the streets with no strip. */
export function skippedStreets() {
  return existsSync(SKIPPED) ? JSON.parse(readFileSync(SKIPPED, 'utf8')).streets : {};
}

const hex6 = (v) => (/^[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : null);

/**
 * PURE: the day sky a strip of `street` (its JSON) is drawn over: the gradient's two colours (the
 * renderer's stock blue where it has none) and where the strip's top row sits on it (t0; the strip
 * shows the bottom band of the street with the gradient stretched over the street's height, so
 * its bottom row is at 1; under 0 the strip reaches above the street, into the top colour).
 */
export function stripDaySky(street) {
  const top = hex6(street?.gradient?.top) && hex6(street?.gradient?.bottom) ? hex6(street.gradient.top) : NO_GRADIENT_SKY;
  const bottom = top === NO_GRADIENT_SKY && !hex6(street?.gradient?.bottom) ? NO_GRADIENT_SKY : hex6(street?.gradient?.bottom) || NO_GRADIENT_SKY;
  const W = street.bounds.r - street.bounds.l;
  const H = street.bounds.b - street.bounds.t;
  const t0 = W > 0 && H > 0 ? 1 - (STRIP_H / STRIP_W) * (W / H) : 0;
  return { top, bottom, t0: Math.round(t0 * 10000) / 10000 };
}

/** street tsid -> { local, tsid, far, day } for every street that has a strip. */
export function stripMap() {
  const skipped = skippedStreets();
  const index = streetIndex();
  const out = {};
  for (const t of allStreets()) {
    if (skipped[t]) continue;
    if (!existsSync(join(PUBLIC, STRIP_DIR, `${t}.webp`))) {
      // Not rendered since #749: its painted strip.
      out[t] = { local: `${STRIP_DIR}/${t}.jpg`, tsid: t };
      continue;
    }
    const street = JSON.parse(readFileSync(join(PUBLIC, index[t].file), 'utf8'));
    out[t] = { local: `${STRIP_DIR}/${t}.webp`, tsid: t, far: `${STRIP_DIR}/${t}.far.webp`, day: stripDaySky(street) };
  }
  return out;
}

function check() {
  const map = JSON.parse(readFileSync(MAP, 'utf8'));
  const want = stripMap();
  const problems = [];
  const streets = new Set(allStreets());
  for (const t of Object.keys(skippedStreets())) if (!streets.has(t)) problems.push(`skipped.json names ${t}, not a street`);
  if (JSON.stringify(map) !== JSON.stringify(want)) problems.push('loading-images.json is not the strip map (run build.mjs)');
  const files = (r) => [r.local, r.far].filter(Boolean);
  for (const row of Object.values(want)) for (const f of files(row)) if (!existsSync(join(PUBLIC, f))) problems.push(`missing ${f}`);
  const shipped = new Set(Object.values(want).flatMap((r) => files(r).map((f) => f.split('/').pop())));
  let bytes = 0;
  for (const f of readdirSync(join(PUBLIC, STRIP_DIR))) {
    if (!shipped.has(f)) problems.push(`stray ${STRIP_DIR}/${f}`);
    bytes += statSync(join(PUBLIC, STRIP_DIR, f)).size;
  }
  if (bytes > BUDGET_BYTES) problems.push(`strips total ${(bytes / 1048576).toFixed(1)} MB, over the ${BUDGET_BYTES / 1048576} MB budget`);
  for (const p of problems) console.log(`  ${p}`);
  console.log(`${Object.keys(want).length} strips (${(bytes / 1048576).toFixed(1)} MB), ${Object.keys(skippedStreets()).length} skipped; ${problems.length} problems`);
  process.exit(problems.length ? 1 : 0);
}

const withTimeout = (p, ms) => {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`timed out after ${ms / 1000} s`)), ms); });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
};

async function build() {
  const { chromium } = await import('playwright');
  const { acquireLock, lockPath } = await import('../qa/browser-lock.mjs');
  const lockDir = process.env.BROWSER_LOCK ? resolve(process.env.BROWSER_LOCK) : lockPath();
  const out = arg('--out') ? resolve(arg('--out')) : join(PUBLIC, STRIP_DIR);
  const trial = Boolean(arg('--out'));
  const index = JSON.parse(readFileSync(join(PUBLIC, 'assets/streets/index.json'), 'utf8')).streets;
  const only = arg('--only') ? new Set(arg('--only').split(',')) : null;
  const skipped = trial ? {} : skippedStreets();
  let streets = allStreets().filter((t) => !only || only.has(t));
  if (process.argv.includes('--missing')) streets = streets.filter((t) => !skipped[t] && !existsSync(join(out, `${t}.webp`)));
  // 15 a batch holds the shared browser lock under a minute (about 3 s a street).
  const batch = Number(arg('--batch', '15'));
  const port = Number(arg('--port', '8797'));
  // The installed Chrome, as tools/qa/browser.mjs uses (GRODDLE_BROWSER_CHANNEL= for Playwright's own).
  const channel = process.env.GRODDLE_BROWSER_CHANNEL ?? 'chrome';
  mkdirSync(out, { recursive: true });
  const saveSkipped = () => {
    if (trial) return;
    const sorted = Object.fromEntries(Object.entries(skipped).sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(SKIPPED, `${JSON.stringify({ about: 'Streets with no loading-card strip and why (tools/loading-strips/build.mjs, #543). Their card shows no picture.', streets: sorted }, null, 1)}\n`);
  };
  // The static server the renderer loads from; started again if it goes (a long run outlived it once).
  let server = null;
  const startServer = async () => {
    server?.kill();
    server = spawn(process.execPath, [join(ROOT, 'tools/serve-static.mjs'), ROOT, String(port)], { stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 500));
  };
  await startServer();
  const serverGone = (e) => /Failed to fetch|ERR_CONNECTION_REFUSED/.test(String(e?.message || e));
  let done = 0;
  try {
    await new Promise((r) => setTimeout(r, 500));
    for (let at = 0; at < streets.length; at += batch) {
      const lock = await acquireLock({ path: lockDir, label: 'loading-strips render', waitMs: Infinity });
      let browser = null;
      try {
        browser = await chromium.launch({ ...(channel ? { channel } : {}), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
        const context = await browser.newContext({ viewport: { width: 900, height: 300 } });
        let page = null;
        const open = async () => {
          await page?.close().catch(() => {});
          page = await context.newPage();
          page.on('pageerror', (e) => console.log(`pageerror: ${e.message}`));
          await page.goto(`http://127.0.0.1:${port}/tools/loading-strips/render.html?scale=${SCALE}`).catch(async (e) => {
            if (!serverGone(e)) throw e;
            await startServer();
            await page.goto(`http://127.0.0.1:${port}/tools/loading-strips/render.html?scale=${SCALE}`);
          });
          await page.waitForFunction(() => window.stripReady === true, null, { timeout: 60000 });
        };
        await open();
        for (const tsid of streets.slice(at, at + batch)) {
          const label = String(index[tsid].label || '').trim();
          const skip = (why) => {
            delete skipped[tsid];
            skipped[tsid] = { label, why };
            if (!trial) for (const e of ['jpg', 'webp', 'far.webp']) rmSync(join(out, `${tsid}.${e}`), { force: true });
            console.log(`${tsid} ${label}: skipped, ${why}`);
          };
          const render = () => withTimeout(page.evaluate((file) => window.renderStrip(file), index[tsid].file), 120000);
          let r = null;
          let err = null;
          try {
            r = await render();
          } catch (e) {
            err = e;
          }
          if (err && serverGone(err)) {
            // Not the street's fault: the server went. Start it again and try once more.
            await startServer();
            await open();
            err = null;
            try {
              r = await render();
            } catch (e) {
              err = e;
            }
          }
          if (err) {
            skip(`render failed: ${String(err.message || err).split('\n')[0].slice(0, 160)}`);
            await open();
            continue;
          }
          done += 1;
          if (!r.drawn) { skip('nothing drawn (no deco of the street loaded)'); continue; }
          if (r.spread < MIN_SPREAD) { skip(`blank picture (luma spread ${r.spread})`); continue; }
          delete skipped[tsid];
          const bytes = encodePicture(Buffer.from(r.url.split(',')[1], 'base64'), join(out, `${tsid}.webp`));
          const farBytes = encodeFar(Buffer.from(r.farUrl.split(',')[1], 'base64'), join(out, `${tsid}.far.webp`));
          // The painted strip it replaces (before #749 on the card) goes.
          if (!trial) rmSync(join(out, `${tsid}.jpg`), { force: true });
          console.log(`${tsid} ${label}: ${r.W}x${r.H}, ${r.drawn} decos${r.missing ? `, ${r.missing} textures never loaded` : ''}, spread ${r.spread}, ${bytes} + ${farBytes} bytes`);
        }
        await context.close();
      } finally {
        await browser?.close().catch(() => {});
        lock.release();
      }
      saveSkipped();
      // The map after each batch, so a stopped run leaves files and map agreeing (--missing resumes).
      if (!trial) writeFileSync(MAP, `${JSON.stringify(stripMap())}\n`);
      // Let a waiting lane take the lock between batches (waiters poll every 2 s).
      if (at + batch < streets.length) await new Promise((r) => setTimeout(r, 8000));
    }
  } finally {
    server.kill();
  }
  if (!trial) {
    saveSkipped();
    writeFileSync(MAP, `${JSON.stringify(stripMap())}\n`);
  }
  console.log(`rendered ${done} of ${streets.length}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) check();
  else await build();
}
