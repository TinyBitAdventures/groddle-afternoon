#!/usr/bin/env node
/**
 * The pictures of the Our additions section of /restoration/ (Austin 2026-11-25, #699, G1308:
 * "a compare section ... so we can document the original artwork next to our addition"): each
 * addition of ours beside the Tiny Speck original it stands in for. Written to
 * public/assets/made-art/compare/ and recorded in tools/made-art/compare.json `files` (sha256, size,
 * what it shows and how it was made), which tools/made-art/build-data.mjs checks against the files.
 *
 * Groups:
 *   stats     the six stat icons (js/stat-icons.js) as SVG, from the code itself, one per stat and a
 *             grid of all six; Tiny Speck's six slug_<stat>_pos pictures (public/assets/classic/) in a
 *             grid, each at 4x with its pixels kept; the Imagination cards' icon_currant vector
 *             cropped to the icon (the card's own SVG, a new viewBox; the cards' iMG mark is shipped
 *             cropped already, assets/imagination/ui/moment_icon_imagination.svg).
 *   wardrobe  the reimagined wardrobe (G52): each article on the default look, Tiny Speck's
 *             greyscale file beside our first colourway, from the bare figures of
 *             tools/avatar-compositor/showcase.mjs --figures --max 1 (Chrome), and two side by side for the card.
 *
 *   places    the places picker (Austin 2026-12-02): the game's Home window with a house and an apartment,
 *             drawn by the game in Chrome at device scale 2 and cut to the window (needs the browser lock).
 *
 *   treename  the treehouse name plank (#1060, Austin 2026-12-07): a solo test treehouse on Doon Way Treehouses
 *             with a name on the plank under its porch, drawn by the game in Chrome at device scale 2 and cut to
 *             the house and the plank (needs the browser lock).
 *
 *   houselights  homes at night (lane madeshow, Austin 2026-12-10): the furnished demo house room from one camera
 *             spot by day and at night with its lamps lit (one dimmed, an under-shelf light), drawn by the game in
 *             Chrome at device scale 2 with nothing over the room (needs the browser lock).
 *
 *   bookcases the five Bookcase styles 9101-9105 (I410, kept by Austin 2026-12-11, one card for the five): Tiny
 *             Speck's plain Bookcase and its one upgrade, the Warped Wooden Bookcase (32), side by side, and the five
 *             styles side by side, each the game's shipped 3x file as it is, standing on one line (no Chrome).
 *
 *   node tools/made-art/compare-art.mjs [--only stats,wardrobe,places,treename,houselights,bookcases] [--wardrobe <showcase out dir>] [--port <n>]
 *
 * --only recomposes those groups and keeps every other record. Only Tiny Speck's CC0 art and our
 * own: never a player's snap, footage or video frame.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { GAME_DIR } from '../repos.mjs';
import { imageSize } from '../image-size.mjs';
import { statIconInner, statIconSvg } from '../../public/js/stat-icons.js?v=bda12122';

export const COMPARE = join(GAME_DIR, 'tools/made-art/compare.json');
export const DIR = 'public/assets/made-art/compare';

/** The stats in the top bar's order, then favor. */
export const STATS = Object.freeze(['energy', 'mood', 'xp', 'imagination', 'currants', 'favor']);
/** Each stat icon at 4x its 16 px box, in a grid of three by two: cells wide enough for the widest slug at 4x. */
const ICON = 64;
const CELL = Object.freeze({ w: 80, h: 72, gap: 16, cols: 3 });
/** Tiny Speck's slugs at 4x, nearest neighbour, so every pixel shows. */
const SLUG_SCALE = 4;
const GRID = Object.freeze({ w: CELL.cols * CELL.w + (CELL.cols - 1) * CELL.gap, h: 2 * CELL.h + CELL.gap });
/** The top-left corner of stat i's cell. */
const cellAt = (i) => [(i % CELL.cols) * (CELL.w + CELL.gap), Math.floor(i / CELL.cols) * (CELL.h + CELL.gap)];

/** One stat icon as a file of its own (64 px, the code's 16 px box at 4x). */
export const oursIconSvg = (type) => `${statIconSvg(type, { size: ICON })}\n`;

/** The six stat icons in a grid of three by two (the slugs' grid), the code's shapes at 4x, each centred in its cell. */
export function oursGridSvg() {
  const groups = STATS.map((t, i) => {
    const [x, y] = cellAt(i);
    return `<g transform="translate(${x + (CELL.w - ICON) / 2} ${y + (CELL.h - ICON) / 2}) scale(${ICON / 16})">${statIconInner(t)}</g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GRID.w} ${GRID.h}" width="${GRID.w}" height="${GRID.h}">${groups}</svg>\n`;
}

/** A Tiny Speck card vector cropped to its icon: the same file with a viewBox round its drawing. */
export function croppedSvg(svg, [x, y, w, h]) {
  const head = /<svg\b[^>]*>/.exec(svg)?.[0];
  if (!head) throw new Error('not an SVG');
  const r = (v) => String(Math.round(v * 100) / 100);
  const next = head
    .replace(/\swidth="[^"]*"/, ` width="${r(w)}"`)
    .replace(/\sheight="[^"]*"/, ` height="${r(h)}"`)
    .replace(/\sviewBox="[^"]*"/, ` viewBox="${r(x)} ${r(y)} ${r(w)} ${r(h)}"`);
  return svg.replace(head, next);
}

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const rel = (name) => `${DIR}/${name}`;
const abs = (file) => join(GAME_DIR, file);
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'] }).toString();

/** The drawing's box in a vector's own units: rendered at 10x, trimmed, padded by one unit. */
function vectorBox(file) {
  const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'compare-'));
  try {
    const png = join(tmp, 'big.png');
    run('rsvg-convert', ['-z', '10', abs(file), '-o', png]);
    const [w, h, x, y] = run('magick', [png, '-trim', '-format', '%w %h %X %Y', 'info:']).trim().split(/\s+/).map((v) => Number(v.replace('+', '')));
    // Whole units round the drawing, one unit of margin, so the file has a whole width and height.
    const x0 = Math.floor(x / 10) - 1;
    const y0 = Math.floor(y / 10) - 1;
    return [x0, y0, Math.ceil((x + w) / 10) + 1 - x0, Math.ceil((y + h) / 10) + 1 - y0];
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function record(files, name, buf, what, made, from = []) {
  const file = rel(name);
  writeFileSync(abs(file), buf);
  const size = /\.svg$/.test(name) ? svgSize(buf.toString('utf8')) : imageSize(buf);
  files[file] = { what, w: size.w, h: size.h, sha256: sha(buf), made, ...(from.length ? { from } : {}) };
}

/** An SVG file's width and height (its root's width and height). */
export function svgSize(svg) {
  const head = /<svg\b[^>]*>/.exec(svg)?.[0] || '';
  const w = Number(/\swidth="([\d.]+)"/.exec(head)?.[1]);
  const h = Number(/\sheight="([\d.]+)"/.exec(head)?.[1]);
  if (!(w > 0 && h > 0)) throw new Error('an SVG with no width and height');
  return { w, h };
}

function stats(files) {
  for (const t of STATS) {
    record(files, `stat-${t}-ours.svg`, Buffer.from(oursIconSvg(t)), `Our ${t} icon (js/stat-icons.js statIconSvg at 64 px)`, 'written from the code by compare-art.mjs');
  }
  record(files, 'stat-icons-ours.svg', Buffer.from(oursGridSvg()), 'Our six stat icons, three by two: energy, mood, xp, then iMG, currants, favor', 'written from the code by compare-art.mjs (statIconInner at 4x)');
  // Tiny Speck's six slugs at 4x with their pixels, each centred in the same cell as our icon.
  const slugs = STATS.map((t) => `public/assets/classic/slug_${t}_pos.webp`);
  const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'compare-'));
  try {
    const out = join(tmp, 'grid.png');
    const args = ['-size', `${GRID.w}x${GRID.h}`, 'xc:none'];
    for (const [i, s] of slugs.entries()) {
      const size = imageSize(abs(s));
      const [x, y] = cellAt(i);
      const ox = x + Math.round((CELL.w - size.w * SLUG_SCALE) / 2);
      const oy = y + Math.round((CELL.h - size.h * SLUG_SCALE) / 2);
      args.push('(', abs(s), '-filter', 'point', '-resize', `${SLUG_SCALE * 100}%`, ')', '-geometry', `+${ox}+${oy}`, '-composite');
    }
    run('magick', [...args, out]);
    const webp = join(tmp, 'grid.webp');
    run('cwebp', ['-quiet', '-lossless', '-exact', out, '-o', webp]);
    record(files, 'stat-icons-original.webp', readFileSync(webp), "Tiny Speck's six slugs, three by two: slug_energy_pos, slug_mood_pos, slug_xp_pos, then slug_imagination_pos, slug_currants_pos, slug_favor_pos",
      `each shipped slug at ${SLUG_SCALE}x nearest neighbour, centred in the cell our icon takes (magick -composite), cwebp -lossless -exact`,
      slugs.map((s) => ({ file: s, sha256: sha(readFileSync(abs(s))) })));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  for (const card of ['currant']) {
    const src = `public/assets/imagination/cards/icon_${card}.svg`;
    const box = vectorBox(src);
    record(files, `card-${card}-original.svg`, Buffer.from(croppedSvg(readFileSync(abs(src), 'utf8'), box)), `Tiny Speck's icon_${card} vector from the Imagination cards, cropped to the icon`,
      `the card's own SVG with its viewBox set round the drawing (rsvg-convert at 10x, trimmed, one unit of margin)`, [{ file: src, sha256: sha(readFileSync(abs(src))) }]);
  }
}

/** The articles side by side on the card (the popup steps through every one): a hat and a dress. */
export const WARDROBE_STRIP = Object.freeze(['banana_hat', 'teaport']);

function wardrobe(files, dir) {
  if (!dir || !existsSync(join(dir, 'figures'))) throw new Error('--wardrobe <dir>: the out dir of tools/avatar-compositor/showcase.mjs --figures --max 1');
  const catalog = JSON.parse(readFileSync(abs('public/assets/avatar/catalog.json'), 'utf8'));
  const items = Object.values(catalog.types).flat().filter((i) => i.reimagined).map((i) => i.name);
  const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'compare-'));
  try {
    const webp = (png, name, what) => {
      const out = join(tmp, `${name}.webp`);
      run('cwebp', ['-quiet', '-q', '90', '-alpha_q', '100', png, '-o', out]);
      record(files, name.endsWith('.webp') ? name : `${name}.webp`, readFileSync(out), what,
        'tools/avatar-compositor/showcase.mjs --figures --max 1 (the default look at the stand frame, scale 3), cwebp -q 90');
    };
    for (const name of items) {
      for (const [n, side] of [[0, 'original'], [1, 'ours']]) {
        const png = join(dir, 'figures', `${name}-${n}.png`);
        if (!existsSync(png)) throw new Error(`${png} is missing`);
        webp(png, `wardrobe-${name}-${side}`, `${name} on the default look: ${side === 'original' ? "Tiny Speck's greyscale file as it is" : 'our first colourway'}`);
      }
    }
    for (const [n, side] of [[0, 'original'], [1, 'ours']]) {
      const strip = join(tmp, `strip-${side}.png`);
      run('magick', [...WARDROBE_STRIP.map((name) => join(dir, 'figures', `${name}-${n}.png`)), '-background', 'none', '+append', strip]);
      webp(strip, `wardrobe-strip-${side}`, `${WARDROBE_STRIP.join(', ')} side by side: ${side === 'original' ? "Tiny Speck's greyscale files" : 'our colourways'}`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/**
 * The places picker (Austin 2026-12-02, lane promo1202): the game's own Home window as a player with a
 * house and an apartment sees it out in the world (X then H), drawn by the game in Chrome at twice the
 * pixels and cut to the window, nothing behind it. The QA route seeds a Meadow home and 240 Gregarious
 * Towers on a Quarter street (the same route tests/home-places-picker-1202.test.js walks).
 */
export const PLACES_ROUTE = '/play/?autostart=1&questoffer=off&hstip=0&awardautoclose=1&resetgame=1&streetdemo=GQRMM1100BLOCK1&homedemo=owned&homeapt=1';

async function places(files, port) {
  await import('../qa/playwright-env.mjs');
  const { openBrowser } = await import('../qa/browser.mjs');
  const { startServer } = await import('../qa/serve.mjs');
  const server = await startServer({ root: abs('public'), port: Number(port) || 0 });
  const chrome = await openBrowser({ label: 'compare-art-places', waitMs: 20 * 60_000 });
  const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'compare-'));
  try {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${server.port}${PLACES_ROUTE}`);
    await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 90_000 });
    await page.waitForFunction(() => window.groddleQA?.snapshot?.()?.street?.tsid, null, { timeout: 30_000 });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
    await page.evaluate(() => document.activeElement?.blur?.());
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('x');
      if (await page.waitForFunction(() => document.querySelector('[data-hub-tile="home"]')?.offsetParent, null, { timeout: 1000 }).then(() => true, () => false)) break;
    }
    await page.keyboard.press('h');
    await page.waitForFunction(() => document.querySelectorAll('#home-body [data-home-place]').length === 2, null, { timeout: 15_000 });
    await page.waitForTimeout(800);
    // Only the window: the street, the bars and the window's own shadow and focus ring left out.
    await page.addStyleTag({ content: 'html, body { background: transparent !important; } body * { visibility: hidden !important; } #home-panel .home-card, #home-panel .home-card * { visibility: visible !important; } #home-panel .home-card { box-shadow: none !important; }' });
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.waitForTimeout(300);
    const png = join(tmp, 'places.png');
    await page.locator('#home-panel .home-card').screenshot({ path: png, omitBackground: true, animations: 'disabled' });
    await ctx.close();
    const out = join(tmp, 'places.webp');
    run('cwebp', ['-quiet', '-q', '90', '-alpha_q', '100', png, '-o', out]);
    record(files, 'places-picker-ours.webp', readFileSync(out), 'The Home window out in the world with a house and an apartment (Your places: Your Meadow home, 240 Gregarious Towers), as X then H opens it',
      `the game's own window in Chrome at 1280x800, device scale 2, cut to .home-card with nothing behind it (${PLACES_ROUTE}), cwebp -q 90`);
  } finally {
    await chrome.close();
    await server.stop();
    rmSync(tmp, { recursive: true, force: true });
  }
}

/**
 * The treehouse name plank (#1060, Austin 2026-12-07): a solo test treehouse (?qa=treehouse, lot 1125) with an
 * invented name on its plank (groddleTreehouse.soloName), the avatar stepped off along the porch, the street's
 * notices hidden, cut to the house, its porch and the plank. Day light (timedemo=day).
 */
export const TREENAME_ROUTE = '/play/?autostart=1&fresh=1&qa=treehouse&timedemo=day&hstip=0&awardautoclose=1';
export const TREENAME_WORDS = 'Wren Bramblefoot';

async function treename(files, port) {
  await import('../qa/playwright-env.mjs');
  const { openBrowser } = await import('../qa/browser.mjs');
  const { startServer } = await import('../qa/serve.mjs');
  const server = await startServer({ root: abs('public'), port: Number(port) || 0 });
  const chrome = await openBrowser({ label: 'compare-art-treename', waitMs: 20 * 60_000 });
  const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'compare-'));
  try {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${server.port}${TREENAME_ROUTE}`);
    await page.waitForFunction(() => document.querySelector('#game-root canvas')?.dataset?.treehouseQa === 'grant:done', null, { timeout: 90_000 });
    await page.evaluate((n) => window.groddleTreehouse.soloName(n), TREENAME_WORDS);
    await page.waitForFunction(() => /^1125:/.test(document.querySelector('#game-root canvas')?.dataset?.treehousePlanks || ''), null, { timeout: 10_000 });
    await page.addStyleTag({ content: '[aria-label="Notices"] { visibility: hidden !important; }' });
    // Step off the door, left along the porch.
    await page.mouse.move(5, 400);
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(260);
    await page.keyboard.up('ArrowLeft');
    await page.waitForTimeout(1800);
    const door = await page.evaluate((label) => window.groddleQA.snapshot().interactables.find((t) => t.classId === 'treehouse_door' && t.label === label)?.page || null, `${TREENAME_WORDS}'s treehouse`);
    if (!door) throw new Error('treename: no door on the page');
    const clip = { x: Math.max(0, door.x - 330), y: Math.max(0, door.y - 480), width: 600, height: 470 };
    const png = join(tmp, 'treename.png');
    await page.screenshot({ path: png, clip, animations: 'disabled' });
    await ctx.close();
    const out = join(tmp, 'treename.webp');
    run('cwebp', ['-quiet', '-q', '90', png, '-o', out]);
    record(files, 'treename-plank-ours.webp', readFileSync(out), `A treehouse on Doon Way Treehouses with its owner's name (an invented name, ${TREENAME_WORDS}) on the plank under its porch`,
      `the game in Chrome at 1280x800, device scale 2, cut round the house and the plank (${TREENAME_ROUTE}, groddleTreehouse.soloName), cwebp -q 90`);
  } finally {
    await chrome.close();
    await server.stop();
    rmSync(tmp, { recursive: true, force: true });
  }
}

/**
 * Homes at night (lane madeshow, Austin 2026-12-10: "a screenshot comparison showing a house during the day and the
 * night with their lights turned on"): the furnished demo house room (homedemo=decorate: Tiny Speck's table lamp,
 * floor lamp, ceiling lamp and wall lamp, a Shelf and a Storage Display Box) from one camera spot, by day and at
 * night, Decorate closed. The two boxes get their under-shelf lights and the wall lamp is dimmed to Soft, so the
 * night shows each kind; the avatar stands in front of the window. Drawn at device scale 2, cut to the room (ceiling to
 * floor, above the pack bar and under the notices) and scaled to 1200 px wide.
 */
export const HOUSELIGHTS_ROUTE = '/play/?resetgame=1&fresh=1&autostart=1&questoffer=off&hstip=0&prompt=off&awardautoclose=1&homedemo=decorate';
/** The room on the 1280 x 900 page: the ceiling's top edge to under the floor, wall to wall (no yard, no night outside). */
const HOUSELIGHTS_CLIP = Object.freeze({ x: 8, y: 165, width: 1216, height: 610 });
/** Where the avatar stands: in front of the window, which also centres the camera on the room. */
const HOUSELIGHTS_AVATAR_X = 1300;
export const HOUSELIGHTS_W = 1200;

async function houseLights(files, port) {
  await import('../qa/playwright-env.mjs');
  const { openBrowser } = await import('../qa/browser.mjs');
  const { startServer } = await import('../qa/serve.mjs');
  const server = await startServer({ root: abs('public'), port: Number(port) || 0 });
  const chrome = await openBrowser({ label: 'compare-art-houselights', waitMs: 120 * 60_000, pollMs: 200 });
  const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'compare-'));
  try {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    const page = await ctx.newPage();
    for (const [when, what] of [['day', 'by day'], ['night', 'at night with its lamps lit']]) {
      const route = `${HOUSELIGHTS_ROUTE}&timedemo=${when}`;
      await page.goto(`http://127.0.0.1:${server.port}${route}`);
      await page.waitForFunction(() => document.querySelector('#game-root canvas')?.dataset.homePlace && globalThis.groddleHomePieces, null, { timeout: 60_000 });
      if (when === 'night') await page.waitForFunction(() => /^on /.test(document.querySelector('#game-root canvas')?.dataset.homeNight || ''), null, { timeout: 15_000 });
      await page.waitForTimeout(1500);
      const set = await page.evaluate(() => {
        const pieces = globalThis.groddleHomePieces;
        const of = (cls) => pieces.list().find((r) => r.classTsid === cls)?.id;
        pieces.underLight(of('furniture_shelf'), true);
        pieces.underLight(of('bag_furniture_sdb'), true);
        pieces.light(of('furniture_walllamp'), 0.5);
        return pieces.list().filter((r) => r.underLight || r.light !== 1).map((r) => `${r.classTsid}:${r.light}${r.underLight ? '+under' : ''}`);
      });
      if (set.length !== 3) throw new Error(`houselights: the room's lights were not set (${set})`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      await page.evaluate((x) => window.groddleQA.placeAvatar(x, 620), HOUSELIGHTS_AVATAR_X);
      // The reach rims (the pale outline on a chair or the sofa in reach) are a pointer hint, not the room: held off as
      // any open window holds them off (game.js reachGlowOff), the window itself not shown.
      await page.addStyleTag({ content: '#mail-panel { visibility: hidden !important; }' });
      await page.evaluate(() => { const m = document.getElementById('mail-panel'); if (m) m.hidden = false; });
      await page.mouse.move(5, 890);
      await page.waitForTimeout(2500);
      const png = join(tmp, `${when}.png`);
      await page.screenshot({ path: png, clip: HOUSELIGHTS_CLIP, animations: 'disabled' });
      const out = join(tmp, `${when}.webp`);
      run('cwebp', ['-quiet', '-q', '90', '-resize', String(HOUSELIGHTS_W), '0', png, '-o', out]);
      record(files, `houselights-${when}.webp`, readFileSync(out), `The furnished demo house room ${what} (the Shelf and the Storage Display Box with under-shelf lights, the wall lamp at Soft), from one camera spot`,
        `the game in Chrome at 1280x900, device scale 2, cut to the room (${route}, Decorate closed, the avatar placed in front of the window), cwebp -q 90 -resize ${HOUSELIGHTS_W}`);
    }
    await ctx.close();
  } finally {
    await chrome.close();
    await server.stop();
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** The Bookcase's files at 3x: Tiny Speck's plain one and its Warped Wooden upgrade, then our five styles in id order. */
export const BOOKCASE_DIR = 'public/assets/sprites/furniture/upgrades/furniture_bookcase';
export const BOOKCASES_ORIGINAL = Object.freeze(['public/assets/sprites/furniture/furniture_bookcase@3x.webp', `${BOOKCASE_DIR}/32@3x.webp`]);
export const BOOKCASES_OURS = Object.freeze(['9101', '9102', '9103', '9104', '9105'].map((id) => `${BOOKCASE_DIR}/${id}@3x.webp`));
/** The room between two bookcases on a strip, at 3x. */
const BOOKCASE_GAP = 36;

/** Files side by side on one baseline (their bottoms on one line), BOOKCASE_GAP apart, lossless WebP. */
function strip(sources, tmp, name) {
  const sizes = sources.map((s) => imageSize(abs(s)));
  const h = Math.max(...sizes.map((z) => z.h));
  const w = sizes.reduce((n, z) => n + z.w, 0) + BOOKCASE_GAP * (sources.length - 1);
  const args = ['-size', `${w}x${h}`, 'xc:none'];
  let x = 0;
  for (const [i, s] of sources.entries()) {
    args.push(abs(s), '-geometry', `+${x}+${h - sizes[i].h}`, '-composite');
    x += sizes[i].w + BOOKCASE_GAP;
  }
  const png = join(tmp, `${name}.png`);
  run('magick', [...args, png]);
  const webp = join(tmp, `${name}.webp`);
  run('cwebp', ['-quiet', '-lossless', '-exact', png, '-o', webp]);
  return readFileSync(webp);
}

function bookcases(files) {
  const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'compare-'));
  const from = (list) => list.map((s) => ({ file: s, sha256: sha(readFileSync(abs(s))) }));
  const how = `each shipped 3x file as it is, side by side on one baseline ${BOOKCASE_GAP} px apart (magick -composite), cwebp -lossless -exact`;
  try {
    record(files, 'bookcases-original.webp', strip(BOOKCASES_ORIGINAL, tmp, 'original'), "Tiny Speck's plain Bookcase and its one upgrade, the Warped Wooden Bookcase (32)", how, from(BOOKCASES_ORIGINAL));
    record(files, 'bookcases-ours.webp', strip(BOOKCASES_OURS, tmp, 'ours'), 'Our five Bookcase styles: Oak Library (9101), Painted Cottage (9102), Mahogany Parlor (9103), Brass & Pipe Workshop (9104), Groddle Branch (9105)', how, from(BOOKCASES_OURS));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** Which recorded files a group writes. */
const GROUP_FILES = Object.freeze({ stats: /\/(?:stat|card)-/, wardrobe: /\/wardrobe-/, places: /\/places-/, treename: /\/treename-/, houselights: /\/houselights-/, bookcases: /\/bookcases-/ });

async function main(argv) {
  const opt = (name) => (argv.includes(`--${name}`) ? argv[argv.indexOf(`--${name}`) + 1] : null);
  const only = opt('only')?.split(',') || ['stats', 'wardrobe', 'places', 'treename', 'houselights', 'bookcases'];
  const compare = JSON.parse(readFileSync(COMPARE, 'utf8'));
  mkdirSync(abs(DIR), { recursive: true });
  const keep = Object.fromEntries(Object.entries(compare.files || {}).filter(([file]) => !only.some((g) => GROUP_FILES[g]?.test(file))));
  const files = { ...keep };
  if (only.includes('stats')) stats(files);
  if (only.includes('wardrobe')) wardrobe(files, opt('wardrobe'));
  if (only.includes('places')) await places(files, opt('port'));
  if (only.includes('treename')) await treename(files, opt('port'));
  if (only.includes('houselights')) await houseLights(files, opt('port'));
  if (only.includes('bookcases')) bookcases(files);
  compare.files = Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(COMPARE, `${JSON.stringify(compare, null, 1)}\n`);
  console.log(`wrote ${Object.keys(files).length - Object.keys(keep).length} picture(s) to ${DIR}, recorded in tools/made-art/compare.json`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main(process.argv.slice(2));
