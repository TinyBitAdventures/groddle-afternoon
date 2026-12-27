/**
 * Animated furniture styles (idea I394, #1060): the Fish Tank Coffee Table's goldfish, the firefly
 * jars, the Lava Lamp and the rest of the upgrade SWFs Glitch played in rooms, drawn as loops where
 * the remake drew their frame 1.
 *
 * Glitch played a placed piece's scene "1" one frame per stage frame at 30 fps, looping
 * (ItemSSManager.onEnterFrame, SSCollection.as figureDefaultActionForFrameCollection with the SWF's
 * loopers), and stopped a view that was not worth rendering (AbstractItemstackView.animate 318-320).
 * tools/furniture-anim/render.py renders each loop and keeps only the band that moves, at 2x and 3x
 * (js/furniture-anim-data.js). The piece's still stays drawn with that band cut out of it (four
 * frames of the same picture, no copy), and the band's frame is drawn over it.
 *
 * Keeping it cheap:
 * - one clock: every piece shows frame floor(now * fps / 1000) of its loop, so two Fish Tanks swim
 *   together and nothing keeps a timer of its own; tickFurnitureAnims runs from the homes feature's
 *   tick and swaps a texture only when the frame changes;
 * - frames load on the first tick a piece is on screen (the still shows until then), one hold per
 *   style however many pieces use it, given back when the last piece of that style is gone
 *   (leaving the room frees the frames, js/textures.js releaseTexture, R30);
 * - a piece off screen, or every piece while the tab is hidden, stays on its frame;
 * - reduced motion (the system setting) and lite graphics (phones, js/lite-memory.js) keep the still
 *   frame and load nothing. But a fire (#1898, Austin 2026-12-26: isFireAnim) flickers in lite graphics too,
 *   on a slow clock (LITE_FIRE_FPS); reduced motion keeps it still as well.
 * The rules are js/furniture-anim-core.js (re-exported here); pictures on a page (the style picker's
 * preview, a cabinet's window, the encyclopedia) are js/furniture-anim-img.js.
 */

import { BASE_ANIM_ID, animCell, animFrameAt, animSheetUrl, fireAnimAllowed, furnitureAnim, furnitureAnimAllowed, furnitureAnimClock, furnitureAnimLite, isFireAnim, reducedMotion, stillAroundBand } from './furniture-anim-core.js?v=45b69bc4';
import { frameTexture, holdTexture, isLoaded, releaseTexture } from './textures.js?v=fd83a729';

export * from './furniture-anim-core.js?v=45b69bc4';
export { animateStyleImg, animateStyleImgs } from './furniture-anim-img.js?v=d8734b79';

/** How often (ms) a piece looks again at whether it is on screen. */
export const ON_SCREEN_CHECK_MS = 250;

// ---------------------------------------------------------------------------
// The atlases: one hold per style while any piece uses it
// ---------------------------------------------------------------------------

/** key -> { url, texture, users } */
const sheets = new Map();
const stats = { loads: 0, frees: 0 };

function takeSheet(key, url) {
  let s = sheets.get(key);
  if (s && s.url !== url) s = null;
  if (!s) {
    // frames: each atlas cell's Texture, cut the first time a piece shows it and shared by every piece.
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

// ---------------------------------------------------------------------------
// Pieces in a Pixi room
// ---------------------------------------------------------------------------

/** Every animated piece drawn now. */
const views = new Set();

/**
 * Make a furniture view's still `spr` (anchored, scaled and flipped as the room draws it) play its
 * style's loop. Nothing loads here: the first tick the piece is on screen does that. Returns the
 * handle, or null when the style is still. `row` plays a loop of its own in place of the style's
 * (#1173: a lit Fireplace's fire, js/fireplace-view.js), keyed "<class>/<upgradeId>" as any other.
 */
export function attachFurnitureAnim(PIXI, box, spr, classTsid, upgradeId, { row: own = null } = {}) {
  const row = own || furnitureAnim(classTsid, upgradeId);
  if (!row || !PIXI || !box || !spr) return null;
  const key = `${classTsid}/${upgradeId || BASE_ANIM_ID}`;
  const v = { PIXI, box, spr, row, key, fire: isFireAnim(key), layer: null, band: null, cells: [], sheet: null, frame: -1, seen: -Infinity, onScreen: false };
  box.furnitureAnim = v;
  views.add(v);
  return v;
}

function dropView(v) {
  views.delete(v);
  // The still's pieces cut here are this module's own (destroy(false): never their source, R30).
  for (const t of v.cells) t?.destroy?.(false);
  v.cells = [];
  if (v.layer && !v.layer.destroyed) v.layer.destroy({ children: true });
  v.layer = null;
  v.band = null;
  v.frame = -1;
  if (v.spr && !v.spr.destroyed) v.spr.renderable = true;
  giveSheet(v.key, v.sheet);
  v.sheet = null;
}

/** Stop and free one piece's loop (the still shows again). */
export function detachFurnitureAnim(box) {
  const v = box?.furnitureAnim;
  if (v) dropView(v);
  if (box) box.furnitureAnim = null;
}

function onScreen(v, screen) {
  const { box } = v;
  // Hidden itself or under a hidden holder (a floor not shown): off screen.
  for (let c = box; c; c = c.parent) if (c.visible === false) return false;
  if (!screen) return true;
  const b = box.getBounds?.();
  if (!b) return true;
  return b.maxX > 0 && b.maxY > 0 && b.minX < screen.width && b.minY < screen.height;
}

/** The still's pieces round the band and the band sprite, in the still's 1x pixels from its top left. */
function buildLayer(v) {
  const { PIXI, spr, row } = v;
  const layer = new PIXI.Container();
  layer.label = 'furniture-anim';
  layer.eventMode = 'none';
  const still = spr.texture.source;
  for (const r of stillAroundBand(row)) {
    const piece = new PIXI.Sprite(frameTexture(still, new PIXI.Rectangle(r.x, r.y, r.w, r.h)));
    piece.x = r.x;
    piece.y = r.y;
    v.cells.push(piece.texture);
    layer.addChild(piece);
  }
  const band = new PIXI.Sprite(PIXI.Texture.EMPTY);
  band.x = row.band[0];
  band.y = row.band[1];
  layer.addChild(band);
  v.band = band;
  v.layer = layer;
  v.box.addChild(layer);
  placeLayer(v);
}

function placeLayer(v) {
  const { spr, layer, row } = v;
  layer.scale.copyFrom(spr.scale);
  layer.x = spr.x - spr.anchor.x * row.still[0] * spr.scale.x;
  layer.y = spr.y - spr.anchor.y * row.still[1] * spr.scale.y;
  layer.alpha = spr.alpha;
  layer.visible = spr.visible;
  for (const c of layer.children) c.tint = spr.tint;
}

function showFrame(v, i) {
  if (v.frame === i) return;
  const { PIXI } = v;
  const c = animCell(v.row, i);
  const cell = v.row.seq[i] ?? 0;
  v.band.texture = v.sheet.frames[cell] ||= frameTexture(v.sheet.texture.source, new PIXI.Rectangle(c.x, c.y, c.w, c.h));
  v.frame = i;
}

/**
 * Advance every animated piece to the shared clock (the homes feature's tick). `screen` is the
 * canvas size in CSS px (pieces outside it stay put); `hidden` is the tab's visibility;
 * `resolution` the back buffer's px per world px (picks the atlas density, animSheetUrl).
 */
export function tickFurnitureAnims(now, { screen = null, hidden = Boolean(globalThis.document?.hidden), resolution = 1 } = {}) {
  if (!views.size) return;
  const allowed = furnitureAnimAllowed();
  const fires = allowed || fireAnimAllowed();
  const clock = furnitureAnimClock(now);
  for (const v of [...views]) {
    if (v.box.destroyed || v.spr.destroyed || v.box.furnitureAnim !== v) {
      dropView(v);
      continue;
    }
    if (!(v.fire ? fires : allowed)) {
      // Reduced motion, or lite graphics for all but a fire: the still, and the frames let go.
      if (v.sheet || v.layer) {
        dropView(v);
        views.add(v);
      }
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
    showFrame(v, animFrameAt(v.row, clock));
    v.spr.renderable = false;
    // Still the piece's body for the pointer (js/pick.js shown).
    v.spr.drawnBy = 'furniture-anim';
  }
}

/** QA: what plays now ({ pieces, playing, sheets, loads, frees, frames: [key:frame] }). */
export function furnitureAnimState() {
  const list = [...views];
  return {
    pieces: list.length,
    playing: list.filter((v) => v.layer && v.spr.renderable === false).length,
    sheets: sheets.size,
    sheetBytes: [...sheets.values()].reduce((n, s) => n + (s.texture?.source?.pixelWidth || 0) * (s.texture?.source?.pixelHeight || 0) * 4, 0),
    loads: stats.loads,
    frees: stats.frees,
    frames: list.map((v) => `${v.key}:${v.frame}`),
    reducedMotion: reducedMotion(),
    lite: furnitureAnimLite(),
  };
}

