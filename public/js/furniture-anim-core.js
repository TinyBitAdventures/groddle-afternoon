/**
 * Animated furniture styles (idea I394, #1060): the rules every drawer shares (js/furniture-anim.js in
 * a room, js/furniture-anim-img.js on a page): which styles loop, the one clock, the atlas cell of a
 * frame, the density to load, the still round the moving band, and when nothing plays (reduced
 * motion, lite graphics; #1898: there a fire still flickers, slowly). Pure but for matchMedia; no Pixi, no textures.
 */

import { FURNITURE_ANIM } from './furniture-anim-data.js?v=bdb23c9e';
import { FURNITURE_ANIM_MADE } from './furniture-anim-made.js?v=f0681c48';

/** A plain piece's loop (no upgrade) is keyed "<class>/base" (tools/furniture-anim/render.py BASE_ID). */
export const BASE_ANIM_ID = 'base';

/**
 * The animation row for a style, or null when its art is still. No upgrade (null or '') is the plain
 * piece: the plain Fireplace's hearth flickers (animitems), every other plain piece is still.
 */
export function furnitureAnim(classTsid, upgradeId) {
  if (!classTsid) return null;
  const id = upgradeId == null || upgradeId === '' ? BASE_ANIM_ID : upgradeId;
  const key = `${classTsid}/${id}`;
  return FURNITURE_ANIM[key] || FURNITURE_ANIM_MADE[key] || null;
}

/** The loop frame (an index into row.seq) the shared clock shows at `now` ms. */
export function animFrameAt(row, now) {
  const n = row.seq.length;
  return n ? Math.floor((Math.max(0, now) * row.fps) / 1000) % n : 0;
}

/** The atlas cell (x, y, w, h at 1x, from the sheet's top left) that loop frame `i` draws. */
export function animCell(row, i) {
  const c = row.seq[i] ?? 0;
  return { x: (c % row.cols) * row.band[2], y: Math.floor(c / row.cols) * row.band[3], w: row.band[2], h: row.band[3] };
}

/**
 * The atlas for a back buffer of `resolution` device px per world px: the nearest density (1x up to
 * 1.5, 2x up to 2.5, 3x above), else the next one down that exists. Nearest, not the next one up:
 * a 1280 px window draws the 960 px view at 1.33, where 1x frames cost a third of 2x's memory (the
 * demo room's eight pieces: about 29 MB against 83 MB) for a softness the moving part hides.
 */
export function animSheetUrl(row, resolution = 1) {
  const want = resolution > 2.5 ? 3 : resolution > 1.5 ? 2 : 1;
  for (let n = want; n >= 1; n -= 1) if (row.sheets[n - 1]) return row.sheets[n - 1];
  return null;
}

/**
 * The still with the band cut out, as up to four rectangles of the still (x, y, w, h at 1x):
 * above, below, left and right of the band, inside the still's own box.
 */
export function stillAroundBand(row) {
  const [W, H] = row.still;
  const [bx, by, bw, bh] = row.band;
  const x0 = Math.max(0, bx), y0 = Math.max(0, by);
  const x1 = Math.min(W, bx + bw), y1 = Math.min(H, by + bh);
  if (x1 <= x0 || y1 <= y0) return [{ x: 0, y: 0, w: W, h: H }];
  return [
    { x: 0, y: 0, w: W, h: y0 },
    { x: 0, y: y1, w: W, h: H - y1 },
    { x: 0, y: y0, w: x0, h: y1 - y0 },
    { x: x1, y: y0, w: W - x1, h: y1 - y0 },
  ].filter((r) => r.w > 0 && r.h > 0);
}

// ---------------------------------------------------------------------------
// Settings: reduced motion and lite graphics
// ---------------------------------------------------------------------------

let liteOn = false;
/** Lite graphics (game.js LITE_MEMORY): the still frame only, nothing loaded; but a fire in a room (isFireAnim) flickers slowly. */
export function setFurnitureAnimLite(on) {
  liteOn = Boolean(on);
}

export function furnitureAnimLite() {
  return liteOn;
}

let reducedOverride = null;
/** QA and tests: force reduced motion on or off (null: the system setting). */
export function setFurnitureAnimReducedMotion(on) {
  reducedOverride = on == null ? null : Boolean(on);
}

let reducedMm = null;
let reducedMql = null;

export function reducedMotion() {
  if (reducedOverride != null) return reducedOverride;
  try {
    const mm = globalThis.matchMedia;
    if (typeof mm !== 'function') return false;
    if (mm !== reducedMm || !reducedMql) {
      reducedMm = mm;
      reducedMql = mm.call(globalThis, '(prefers-reduced-motion: reduce)');
    }
    return Boolean(reducedMql?.matches);
  } catch {
    return false;
  }
}

/** Whether pieces play at all now. */
export function furnitureAnimAllowed() {
  return !liteOn && !reducedMotion();
}

/** #1898 (Austin 2026-12-26, "fires only"): the fires beside every Fireplace's: the Tabletop Fire (in most hearths too), the Firebog Fire Bowl and the Lab's Fire Egg. */
const FIRE_ANIMS = Object.freeze(['furniture_tabledeco/708', 'furniture_tabledeco/358', 'furniture_roomdeco/9324']);
/** How many times a second a fire changes in lite graphics. */
export const LITE_FIRE_FPS = 8;

/** PURE (#1898): is the loop keyed `key` ("<class>/<upgradeId>") a fire's? Candles, lamps and fish are not. */
export function isFireAnim(key) {
  return String(key).startsWith('furniture_fireplace/') || FIRE_ANIMS.includes(key);
}

/** #1898: whether a fire in a room plays now: in lite graphics too, never under reduced motion. */
export function fireAnimAllowed() {
  return !reducedMotion();
}

/** #1898: the clock (ms) loops are drawn by: in lite graphics it steps LITE_FIRE_FPS times a second. */
export function furnitureAnimClock(now) {
  const step = 1000 / LITE_FIRE_FPS;
  return liteOn ? Math.floor(now / step) * step : now;
}

