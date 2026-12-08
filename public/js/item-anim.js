/**
 * Street items whose resting state Glitch looped (lane animitems, 2026-12-08), drawn the way
 * js/furniture-anim.js draws a furniture style: the item's still stays its body, cut round the band
 * that moves, and the band's frame is laid over it on the one shared clock.
 *
 * The first is the Hyperspacetime Portal Door's "closed" state: its SWF's loopers ["closed", "open"]
 * made the client loop the label's 29 frames at 30 fps (SSCollection.as figureDefaultActionForFrameCollection
 * 117-127), the rays turning behind the shut door; the remake drew SWF frame 1. Data and atlases:
 * tools/item-anim/render.py (js/item-anim-data.js).
 *
 * The rules are furniture-anim-core's: the frames load the first tick the item is on screen and are
 * given back when the last item using them goes; off screen and in a hidden tab an item keeps its
 * frame; reduced motion and lite graphics (phones) keep the still and load nothing. The still sprite
 * stays the body for the pointer (js/pick.js `drawnBy`), so hit areas do not change.
 */

import { animCell, animFrameAt, animSheetUrl, furnitureAnimAllowed, stillAroundBand } from './furniture-anim-core.js?v=eba4657f';
import { ITEM_ANIM } from './item-anim-data.js?v=3e298536';
import { frameTexture, holdTexture, isLoaded, releaseTexture } from './textures.js?v=ea404052';

/** How often (ms) an item looks again at whether it is on screen. */
const ON_SCREEN_CHECK_MS = 250;

/** The loop row for "<class>/<state>", or null. */
export function itemAnim(key) {
  return ITEM_ANIM[key] || null;
}

/** key -> { url, texture, users, frames } */
const sheets = new Map();
const stats = { loads: 0, frees: 0 };

function takeSheet(key, url) {
  let s = sheets.get(key);
  if (s && s.url !== url) s = null;
  if (!s) {
    s = { url, texture: holdTexture(url), users: 0, frames: [] };
    sheets.set(key, s);
    stats.loads += 1;
  }
  s.users += 1;
  return s;
}

function giveSheet(key, s) {
  if (!s) return;
  s.users -= 1;
  if (s.users > 0) return;
  if (sheets.get(key) === s) sheets.delete(key);
  for (const t of s.frames) t?.destroy(false);
  s.frames = [];
  releaseTexture(s.texture);
  stats.frees += 1;
}

const views = new Set();

/**
 * Let the still sprite `spr` (a cell of the row's still sheet, as the item draws it at rest) play
 * `key`'s loop while `playing()` says so. Nothing loads here. Returns the handle, or null.
 */
export function attachItemAnim(PIXI, spr, key, { playing = () => true } = {}) {
  const row = itemAnim(key);
  if (!row || !PIXI || !spr) return null;
  const v = { PIXI, spr, row, key, playing, layer: null, band: null, pieces: [], sheet: null, frame: -1, seen: -Infinity, onScreen: false };
  spr.itemAnim = v;
  views.add(v);
  return v;
}

function dropLayer(v) {
  for (const t of v.pieces) t?.destroy?.(false);
  v.pieces = [];
  if (v.layer && !v.layer.destroyed) v.layer.destroy({ children: true });
  v.layer = null;
  v.band = null;
  v.frame = -1;
  if (v.spr && !v.spr.destroyed) {
    v.spr.renderable = true;
    v.spr.drawnBy = null;
  }
  giveSheet(v.key, v.sheet);
  v.sheet = null;
}

/** Stop and free one item's loop (the still shows again). */
export function detachItemAnim(spr) {
  const v = spr?.itemAnim;
  if (v) {
    dropLayer(v);
    views.delete(v);
  }
  if (spr) spr.itemAnim = null;
}

function onScreen(v, screen) {
  for (let c = v.spr; c; c = c.parent) if (c.visible === false) return false;
  if (!screen) return true;
  const b = v.spr.getBounds?.();
  if (!b) return true;
  return b.maxX > 0 && b.maxY > 0 && b.minX < screen.width && b.minY < screen.height;
}

/** The still's pieces round the band and the band sprite, in the still's 1x px from its top left. */
function buildLayer(v) {
  const { PIXI, spr, row } = v;
  const layer = new PIXI.Container();
  layer.label = 'item-anim';
  layer.eventMode = 'none';
  const d = row.stillDensity;
  const [cx, cy] = row.stillCell;
  for (const r of stillAroundBand(row)) {
    const t = frameTexture(spr.texture.source, new PIXI.Rectangle(cx + r.x * d, cy + r.y * d, r.w * d, r.h * d));
    const piece = new PIXI.Sprite(t);
    piece.x = r.x;
    piece.y = r.y;
    piece.scale.set(1 / d);
    v.pieces.push(t);
    layer.addChild(piece);
  }
  const band = new PIXI.Sprite(PIXI.Texture.EMPTY);
  band.x = row.band[0];
  band.y = row.band[1];
  layer.addChild(band);
  v.band = band;
  v.layer = layer;
  const parent = spr.parent;
  parent.addChildAt(layer, parent.getChildIndex(spr) + 1);
}

function placeLayer(v) {
  const { spr, layer, row } = v;
  // The still cell's world size is its texture's times the sprite's scale; the layer counts 1x px of it.
  const kx = (spr.texture.width * spr.scale.x) / row.still[0];
  const ky = (spr.texture.height * spr.scale.y) / row.still[1];
  layer.scale.set(kx, ky);
  layer.x = spr.x - spr.anchor.x * spr.texture.width * spr.scale.x;
  layer.y = spr.y - spr.anchor.y * spr.texture.height * spr.scale.y;
  layer.zIndex = spr.zIndex;
  layer.alpha = spr.alpha;
  layer.visible = spr.visible;
}

function showFrame(v, i) {
  if (v.frame === i) return;
  const c = animCell(v.row, i);
  const cell = v.row.seq[i] ?? 0;
  v.band.texture = v.sheet.frames[cell] ||= frameTexture(v.sheet.texture.source, new v.PIXI.Rectangle(c.x, c.y, c.w, c.h));
  v.frame = i;
}

/**
 * Advance every item loop to the shared clock. `screen` the canvas size in CSS px, `hidden` the tab's
 * visibility, `resolution` the back buffer's px per world px (the atlas density, animSheetUrl).
 */
export function tickItemAnims(now, { screen = null, hidden = Boolean(globalThis.document?.hidden), resolution = 1 } = {}) {
  if (!views.size) return;
  const allowed = furnitureAnimAllowed();
  for (const v of [...views]) {
    if (v.spr.destroyed || v.spr.itemAnim !== v || !v.spr.parent) {
      dropLayer(v);
      if (v.spr.destroyed || v.spr.itemAnim !== v) views.delete(v);
      continue;
    }
    if (!allowed || !v.playing()) {
      // Reduced motion, lite graphics, or the item is in another state: the still, the frames let go.
      if (v.sheet || v.layer) dropLayer(v);
      continue;
    }
    if (hidden) continue;
    if (now - v.seen >= ON_SCREEN_CHECK_MS) {
      v.seen = now;
      v.onScreen = onScreen(v, screen);
    }
    if (!v.onScreen) continue;
    if (!v.sheet) v.sheet = takeSheet(v.key, animSheetUrl(v.row, resolution));
    if (!isLoaded(v.sheet.texture) || !isLoaded(v.spr.texture)) continue;
    if (!v.layer) buildLayer(v);
    placeLayer(v);
    showFrame(v, animFrameAt(v.row, now));
    v.spr.renderable = false;
    v.spr.drawnBy = 'item-anim';
  }
}

/** QA: what plays now. */
export function itemAnimState() {
  const list = [...views];
  return {
    items: list.length,
    playing: list.filter((v) => v.layer && v.spr.renderable === false).length,
    sheets: sheets.size,
    sheetBytes: [...sheets.values()].reduce((n, s) => n + (s.texture?.source?.pixelWidth || 0) * (s.texture?.source?.pixelHeight || 0) * 4, 0),
    loads: stats.loads,
    frees: stats.frees,
    frames: list.map((v) => `${v.key}:${v.frame}`),
  };
}
