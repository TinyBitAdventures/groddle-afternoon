/**
 * Tiny Speck's overlay animations, recovered from the CC0 authoring files in
 * glitch-overlays/ by tools/overlay-art/build.mjs (register G237, G194,
 * G251):
 *
 * - fireworks_1/2/3 (the loneliness party, items/include/loneliness.js
 *   345-430) are vector frames (<key>.frames.json: the SVG of each frame,
 *   the outlines and gradient ramps they share kept once, assembleFrames):
 *   each is 1500-2200 px across at 1:1, too big for a bitmap sheet, and the
 *   browser draws them sharp at any scale.
 * - play_glitch (the Game's Play verb, items/game_box.js 137-149) is a
 *   bitmap sheet (play_glitch@2x.webp), 15 fps.
 * - overlay_sneezing_powder (Sneezing Fit's tick, catalog_buffs.js 2446-2510,
 *   from Señor Funpickle, G209) is a bitmap sheet, 30 fps.
 * - G251, WebP sheets played in the world by playSheetOverlay: the Rook
 *   fight's focusing_orb_laser_beam and shrine_laser_beam_1/2/3, the
 *   rainbow_youdidit / rainbow_fullyrevived / rainbow_secretspot arcs, the
 *   smoke_puff a critter vanishes in and proto_puff (a box opening).
 * - G446: the four 400 px rainbows (winner, you did it, fully revived, secret
 *   spot) also keep SVG frames; on a dense screen playSheetOverlay draws
 *   those (the same path as js/overlays.js, vectorDensity / holdVectorTexture).
 * - G448: the decoded SVG frames are held only while an overlay draws them
 *   (holdVectorArt), and let go VECTOR_LINGER_MS after the last one ends.
 * - G272/G273: rainbow_winner (a race win), poisoned (a poisoned tree),
 *   rooked (a fallen swoonerfly), and two overlays with states (the
 *   client's annc.state, a frame label the SWF's start() jumps to):
 *   secret_location_marker (active, off) and the stun orb
 *   focusing_orb_attack (orb1-4, orbBreak). play_glitch and the sneeze are
 *   WebP sheets now.
 *
 * Placement follows the client (ArbitrarySWFView.as 312-343 scale()): with no
 * width or height the Flash stage shows at 1:1, else it is fitted into a
 * square of the larger of the two. A window overlay (vp_overlay) is centred
 * on its point (overlayPlacement); an overlay in the street (pc_overlay,
 * itemstack_overlay, location_overlay) stands on it, registration
 * 'center_bottom' (InLocationAnnouncementOverlay.as 448, standPlacement).
 * `box` is the part of the stage the art covers.
 * Timing: the SWF's main timeline (30 fps) loops for the overlay's duration
 * unless it stop()s; the overlay fades in over 0.2 s and out over 0.4 s,
 * each at most a third of the duration, the fade out starting at duration
 * minus the fade in (Announcement.as 149-150, AbstractAnnouncementOverlay.as
 * 251-255, 539, 686-700).
 */

import { fetchRetry } from './load-retry.js?v=477aa7a7';
import { frameTexture, holdSource, releaseTexture, sourceFromUrl, whenLoaded } from './textures.js?v=fd83a729';
import { queueUpload, uploadSource } from './upload-pump.js?v=93c3c2ff';

export const OVERLAY_BASE = 'assets/sprites/overlays/';
export const OVERLAY_MANIFEST_URL = `${OVERLAY_BASE}overlays.json?v=g448-2`;
/** Announcement.as 149-150. */
export const OVERLAY_FADE = Object.freeze({ inMs: 200, outMs: 400 });

let manifestPromise = null;
const framePromises = new Map();

/*
 * G309: a move takes every overlay down. TSMainView.moveMoveStarted (1611-1612) and
 * LocationView.dispose (50) call AnnouncementController.cancelAllOverlaysWeCan (193-215), which
 * removes every in-window overlay (vp_overlay, window_overlay) and every in-location one
 * (location_, itemstack_, pc_overlay), even one already fading out; no annc flag exempts one
 * (Announcement.as has none). What it leaves are not overlays: the quoin fly-up and lightning
 * (getQuoinAnimation, getLightningBolt) and the vp_canvas, which the loading screen hides. Indicators
 * (announce_add_indicator) come back because GSJS sends them again on arrival
 * (players/inc_announcements.js 666-683), not because they survive.
 *
 * Every player below registers here while it runs; game.js calls cancelAllOverlays() where a
 * street change starts (endStreetOverlays). A cancelled sheet overlay's handle gets
 * `cancelled: true` (its `stopped` stays the caller's own stop()) and `done` resolves false; a
 * cancelled vector overlay resolves null.
 */
const liveOverlays = new Set();
let overlayEpoch = 0;

/** Cancel every overlay playing or still loading; returns how many were live. */
export function cancelAllOverlays() {
  overlayEpoch += 1;
  const live = [...liveOverlays];
  liveOverlays.clear();
  for (const h of live) h.cancel();
  return live.length;
}

/**
 * G311: a player that runs its own loop (the loneliness fireworks drawn under the fx layer, Señor
 * Funpickle's sneeze and the Game's play_glitch standing on the avatar) joins the same cancel:
 * `cancel()` runs once, at the next street change. Returns release(), to call when it ends.
 */
export function trackOverlay(cancel) {
  const h = { cancel };
  liveOverlays.add(h);
  return () => liveOverlays.delete(h);
}

/** How many overlays are playing (QA and tests). */
export function liveOverlayCount() {
  return liveOverlays.size;
}

/** overlays.json, once. */
export function loadOverlayManifest() {
  manifestPromise ||= fetchRetry(OVERLAY_MANIFEST_URL)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`overlays.json ${r.status}`))))
    .catch((err) => {
      manifestPromise = null;
      throw err;
    });
  return manifestPromise;
}

/** Opacity at `ms` into an overlay shown for `durationMs` (0 once it is gone). */
export function overlayAlpha(ms, durationMs, fade = OVERLAY_FADE) {
  const d = Math.max(0, Number(durationMs) || 0);
  const fin = Math.min(fade.inMs, d / 3);
  const fout = Math.min(fade.outMs, d / 3);
  const outAt = d - fin;
  if (ms < 0) return 0;
  if (fin > 0 && ms < fin) return ms / fin;
  if (ms < outAt) return 1;
  if (fout <= 0) return 0;
  return Math.max(0, 1 - (ms - outAt) / fout);
}

/** How long the overlay is on screen, fade out included. */
export function overlayLifeMs(durationMs, fade = OVERLAY_FADE) {
  const d = Math.max(0, Number(durationMs) || 0);
  return d - Math.min(fade.inMs, d / 3) + Math.min(fade.outMs, d / 3);
}

/** Timeline frame at `ms`: looping (vp_overlay SWFs) or held on the last frame. */
export function overlayFrameAt(meta, ms, { loop = true } = {}) {
  const n = Math.max(1, meta?.frames || 1);
  const f = Math.max(0, Math.floor((Math.max(0, ms) * (meta?.fps || 30)) / 1000));
  return loop ? f % n : Math.min(n - 1, f);
}

/**
 * Where the art's box lands when the stage centre sits at (cx, cy) and one
 * stage px is `scale` screen units: { left, top, width, height }.
 */
export function overlayPlacement(meta, cx, cy, scale = 1) {
  const [sw, sh] = meta.stage;
  const [bx, by, bw, bh] = meta.box;
  return { left: cx + (bx - sw / 2) * scale, top: cy + (by - sh / 2) * scale, width: bw * scale, height: bh * scale };
}

/**
 * An overlay in the street (InLocationAnnouncementOverlay.as 448, registration
 * 'center_bottom'): the stage fitted into a wh square (wh = the larger of the
 * announcement's width and height, 0 for 1:1), its bottom centre on (x, y),
 * then multiplied by `zoom` about that point (an overlay_scale message,
 * AbstractAnnouncementOverlay.as 162-166). { left, top, width, height, scale }.
 */
export function standPlacement(meta, x, y, wh = 0, zoom = 1) {
  const [sw, sh] = meta.stage;
  const [bx, by, bw, bh] = meta.box;
  const scale = (wh > 0 ? wh / Math.max(sw, sh) : 1) * zoom;
  const left = x - (sw * scale) / 2;
  const top = y - sh * scale;
  return { left: left + bx * scale, top: top + by * scale, width: bw * scale, height: bh * scale, scale };
}

/**
 * A stack's display top in world px (LocationItemstackView.as 633-655
 * getYAboveDisplay: the top of its art), from a Pixi sprite or container.
 */
export function displayTopOf(spr) {
  if (!spr) return 0;
  const b = spr.getLocalBounds?.();
  const minY = b ? (b.minY ?? b.y) : null;
  return Number.isFinite(minY) ? spr.y + minY * (spr.scale?.y ?? 1) : (spr.y || 0) - (spr.height || 0);
}

/** Where an itemstack_overlay stands: the stack's display top plus delta_y (InLocationAnnouncementOverlay.as 74-110). */
export function itemstackOverlayPoint(x, displayTop, { dx = 0, dy = 0 } = {}) {
  return { x: x + dx, y: displayTop + dy };
}

/** Tweener easeOutBack (overlay_scale tweens, AbstractAnnouncementOverlay.as 165). */
export function easeOutBack(t, s = 1.70158) {
  const u = Math.max(0, Math.min(1, t)) - 1;
  return u * u * ((s + 1) * u + s) + 1;
}

/** A sheet cell's rect, in logical (stage) px of the sheet: { x, y, w, h }, and `page` (meta.pages index) on a paged sheet. */
export function cellRect(meta, cell) {
  const w = meta.cell[0] / meta.scale;
  const h = meta.cell[1] / meta.scale;
  const row = Math.floor(cell / meta.cols);
  if (!(meta.pageRows > 0)) return { x: (cell % meta.cols) * w, y: row * h, w, h };
  // G765: a paged sheet (tools/overlays/build.mjs `pages`): the cell's page and its place on it.
  const page = Math.floor(row / meta.pageRows);
  return { x: (cell % meta.cols) * w, y: (row - page * meta.pageRows) * h, w, h, page };
}

/**
 * The timeline frame a state shows `ms` after it began (G273): its frames
 * run from meta.states[state].from, looping or held on the last. Without
 * states (or an unknown state) the whole timeline, `loop` as given.
 */
export function stateFrameAt(meta, state, ms, { loop = true } = {}) {
  const st = state ? meta?.states?.[state] : null;
  if (!st) return overlayFrameAt(meta, ms, { loop });
  return st.from + overlayFrameAt({ frames: st.frames, fps: meta.fps }, ms, { loop: st.loop });
}

/** The cell a timeline frame shows (identical frames share one). */
export function sheetCell(meta, frame) {
  return cellRect(meta, meta.order[Math.max(0, Math.min(meta.order.length - 1, frame))]);
}

/**
 * The SVG text of each vector frame from a <key>.frames.json: an array of
 * whole SVGs, or { defs, frames } with the outlines and gradient ramps the
 * frames share kept once (tools/overlay-art/build.mjs shareFrames, G251),
 * put back into each frame's <defs>.
 */
export function assembleFrames(data) {
  if (Array.isArray(data)) return data;
  const defs = String(data?.defs || '');
  return (data?.frames || []).map((f) => (f.includes('<defs>') ? f.replace('<defs>', `<defs>${defs}`) : f.replace(/^(<svg[^>]*>)/, `$1<defs>${defs}</defs>`)));
}

/** Vector frames as decoded images (blob URLs), cached per overlay. */
export function loadVectorFrames(key) {
  if (framePromises.has(key)) return framePromises.get(key);
  const p = loadOverlayManifest().then(async (manifest) => {
    const meta = manifest[key];
    if (!meta || meta.kind !== 'svg') throw new Error(`no vector overlay ${key}`);
    const res = await fetchRetry(`${OVERLAY_BASE}${meta.file}?v=${meta.fla.slice(0, 8)}`);
    if (!res.ok) throw new Error(`${meta.file} ${res.status}`);
    const svgs = assembleFrames(await res.json());
    const urls = svgs.map((svg) => URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })));
    const imgs = await Promise.all(urls.map(async (url) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      try {
        await img.decode();
      } catch {
        /* drawn when it arrives */
      }
      return img;
    }));
    return { meta, urls, imgs };
  });
  p.catch(() => framePromises.delete(key));
  framePromises.set(key, p);
  return p;
}

/**
 * Play a vector overlay over a viewport rect inside `root` (clipped to it):
 * the stage centre at (x, y) as fractions of the rect (or its top edge at
 * `topY`, an announcement's top_y), `scale` screen px per stage px, looping
 * (or held on its last frame, `loop: false`) for `durationMs` with the
 * client's fades (`fade`: { inMs, outMs }, fade_in_sec / fade_out_sec). Each frame is
 * drawn into one canvas the size of the rect (drawing a decoded SVG costs a
 * few ms; swapping an <img> between SVG frames fell behind). Resolves with
 * true once it has played, false when the art could not load, null when a
 * street change cancelled it (cancelAllOverlays), loading or playing.
 */
/**
 * The 2D context an SVG overlay frame is drawn into: a CPU-backed one (willReadFrequently). Drawing these
 * frames on a GPU canvas took Chrome's GPU process down on Intel's Mesa driver (Vulkan and GL ANGLE, a
 * 1660 x 891 window, the Qurazy banner on a fresh street): "SharedContextState context lost via Skia",
 * the GPU process restarting every 2 s, and the game's WebGL context lost for good (Chrome gives up
 * restoring it), the world white. A CPU canvas draws the same frames (0.4 ms a draw either way).
 */
function frameContext(canvas) {
  return canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
}

export async function playVectorOverlay(root, key, { rect, x = 0.5, y = 0.5, topY = null, scale = 1, durationMs = 2000, fade = OVERLAY_FADE, loop = true, className = 'overlay-art' } = {}) {
  if (!root || !rect || typeof document === 'undefined') return false;
  const epoch = overlayEpoch;
  let art;
  try {
    art = await loadVectorFrames(key);
  } catch {
    return false;
  }
  if (epoch !== overlayEpoch) return null;
  const { meta, imgs } = art;
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.className = className;
  canvas.dataset.overlay = key;
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
  Object.assign(canvas.style, {
    position: 'absolute', left: `${rect.left}px`, top: `${rect.top}px`, pointerEvents: 'none', opacity: '0',
  });
  // Its layer is style.css's #game-root > canvas.overlay-art (--z-overlay: under the windows).
  // The game's stylesheet sizes canvases in #game-root; this one keeps the rect's size.
  canvas.style.setProperty('width', `${rect.width}px`, 'important');
  canvas.style.setProperty('height', `${rect.height}px`, 'important');
  canvas.style.setProperty('display', 'block', 'important');
  root.appendChild(canvas);
  let cancelled = false;
  const live = { cancel() { cancelled = true; canvas.remove(); } };
  liveOverlays.add(live);
  const ctx = frameContext(canvas);
  // top_y (InWindowAnnouncementOverlay.as 286-295): the stage's top edge at that fraction, not its centre.
  const cy = topY == null ? rect.height * y : rect.height * topY + (meta.stage[1] * scale) / 2;
  const at = overlayPlacement(meta, rect.width * x, cy, scale);
  const life = overlayLifeMs(durationMs, fade);
  const t0 = performance.now();
  let shown = -1;
  await new Promise((resolve) => {
    const step = (t) => {
      const ms = t - t0;
      if (ms >= life || !canvas.isConnected) {
        resolve();
        return;
      }
      const f = overlayFrameAt(meta, ms, { loop });
      if (f !== shown && imgs[f]?.complete) {
        shown = f;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, rect.width, rect.height);
        ctx.drawImage(imgs[f], at.left, at.top, at.width, at.height);
      }
      canvas.style.opacity = String(overlayAlpha(ms, durationMs, fade));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  liveOverlays.delete(live);
  canvas.remove();
  return cancelled ? null : true;
}

/* ------------------------------------------------------------------ */
/* Sheets in the street (Pixi)                                          */
/* ------------------------------------------------------------------ */

const sheetFrames = new Map(); // `${key}:${cell}` -> Texture

/** The Texture of one sheet cell (cut once per overlay and cell). */
/** #2020: ref-count sheet overlay GPU sources per key so big Rook sheets are released when done instead of leaking forever on iPad. */
const sheetUses = new Map();
const sheetUrls = new Map();
const sheetTimers = new Map();

function holdSheetOverlay(key, meta) {
  const prevTimer = sheetTimers.get(key);
  if (prevTimer) {
    clearTimeout(prevTimer);
    sheetTimers.delete(key);
  }
  const count = (sheetUses.get(key) || 0) + 1;
  sheetUses.set(key, count);
  if (count === 1 && meta) {
    const files = new Set([meta.file, ...(meta.pages || []).map((p) => p?.file)].filter(Boolean));
    const held = [];
    for (const file of files) {
      const url = `${OVERLAY_BASE}${file}?v=${meta.fla.slice(0, 8)}`;
      held.push(holdSource(url));
    }
    sheetUrls.set(key, held);
  }
}

function releaseSheetOverlay(key) {
  const next = Math.max(0, (sheetUses.get(key) || 1) - 1);
  if (next > 0) {
    sheetUses.set(key, next);
    return;
  }
  sheetUses.delete(key);
  const drop = () => {
    sheetTimers.delete(key);
    if ((sheetUses.get(key) || 0) > 0) return;
    const held = sheetUrls.get(key) || [];
    sheetUrls.delete(key);
    for (const [id, tex] of sheetFrames) {
      if (id.startsWith(`${key}:`)) {
        if (!tex?.destroyed) tex?.destroy?.(false);
        sheetFrames.delete(id);
      }
    }
    for (const src of held) releaseTexture(src);
  };
  if (vectorOverlaysOff) drop();
  else sheetTimers.set(key, setTimeout(drop, 4000));
}

/**
 * I1109: a big sheet that plays once in a room (Esquibeth's walks). Its holder waits for it and frees it:
 * sheetTexture cuts from the held picture, so nothing keeps it for good (sourceFromUrl's callers do).
 * Resolves true once loaded, false when it cannot load; give it back with releaseOwnSheet either way.
 */
const ownSheets = new Map(); // key -> { uses, sources: Map(file -> source) }

export function holdOwnSheet(key, meta) {
  let own = ownSheets.get(key);
  if (!own) {
    const files = (meta.pages || [meta]).map((p) => p.file);
    own = { uses: 0, sources: new Map(files.map((file) => [file, holdSource(`${OVERLAY_BASE}${file}?v=${meta.fla.slice(0, 8)}`)])) };
    ownSheets.set(key, own);
  }
  own.uses += 1;
  return Promise.all([...own.sources.values()].map((src) => whenLoaded(src))).then(() => true, () => false);
}

export function releaseOwnSheet(key) {
  const own = ownSheets.get(key);
  if (!own) return;
  own.uses -= 1;
  if (own.uses > 0) return;
  ownSheets.delete(key);
  for (const [id, tex] of sheetFrames) {
    if (!id.startsWith(`${key}:`)) continue;
    if (!tex.destroyed) tex.destroy(false);
    sheetFrames.delete(id);
  }
  for (const src of own.sources.values()) releaseTexture(src);
}

export function sheetTexture(PIXI, key, meta, cell) {
  const id = `${key}:${cell}`;
  let t = sheetFrames.get(id);
  if (!t || t.destroyed) {
    const c = cellRect(meta, cell);
    const file = c.page ? meta.pages[c.page].file : meta.file;
    const source = ownSheets.get(key)?.sources.get(file) || sourceFromUrl(`${OVERLAY_BASE}${file}?v=${meta.fla.slice(0, 8)}`);
    t = frameTexture(source, new PIXI.Rectangle(c.x, c.y, c.w, c.h));
    sheetFrames.set(id, t);
  }
  return t;
}

/* ------------------------------------------------------------------ */
/* SVG frames on dense screens (G441, G446)                             */
/* ------------------------------------------------------------------ */

/**
 * G441: an overlay with SVG frames (a sheet row's `vector`, <key>.frames.json,
 * built by tools/overlays and tools/overlay-art) draws them, at the screen's
 * own density into one canvas the sprite shows, once the screen asks for more
 * than this many device px per sheet texel (meta.scale texels per stage px).
 */
export const VECTOR_OVER_SHEET = 1.2;
/** The longest side of a vector overlay's canvas (device px; G448: 3072, so the Rook's 930 px laser beams and the cracker draw sharp at 3.3). */
export const VECTOR_MAX_SIDE = 3072;

let overlayResolution = () => 1;
let vectorOverlaysOff = false;

/** #1960 / W192: disable SVG vector pre-decode in Lite/Safe mode (use WebP sheets directly). */
export function setVectorOverlaysOff(off) {
  vectorOverlaysOff = Boolean(off);
}

/** Whether SVG vector overlays are suppressed (Lite/Safe mode). */
export function vectorOverlaysDisabled() {
  return vectorOverlaysOff;
}

/** Max total decoded RGBA bytes for a window overlay that pre-decodes all SVG frames at once (96 MB). */
export const WINDOW_VECTOR_BUDGET_BYTES = 96 * 1024 * 1024;

/**
 * PURE: whether pre-decoding all SVG frames of `meta` at `density` stays within `budgetBytes`.
 * Prevents full-screen multi-frame overlays like overlay_sparkle_powder (79 x 1028x699) from spiking
 * 0.5-2.0 GB of decoded bitmap RAM and forcing Safari/iOS Jetsam reloads.
 */
export function vectorFitsWindowBudget(meta, density, budgetBytes = WINDOW_VECTOR_BUDGET_BYTES) {
  if (!meta?.vector || !(density > 0)) return false;
  const frames = Math.max(1, Number(meta.vector.frames) || 1);
  const bw = Math.max(1, Math.round((meta.box?.[2] || 1) * density));
  const bh = Math.max(1, Math.round((meta.box?.[3] || 1) * density));
  return frames * bw * bh * 4 <= budgetBytes;
}

/**
 * G448: the resolution (device px per world px) a street overlay uses when
 * its caller passes none: game.js hands the main renderer's once it is up,
 * so every pc_, itemstack_ and location_overlay with SVG frames draws them
 * on a dense screen. 1 until then (and in tests).
 */
export function setOverlayResolution(fn) {
  overlayResolution = typeof fn === 'function' ? fn : () => 1;
}

/** The resolution set by setOverlayResolution (1 when none or not a positive number). */
export function defaultOverlayResolution() {
  const r = Number(overlayResolution());
  return r > 0 ? r : 1;
}

/**
 * Device px per stage px where a street overlay is drawn: its fit to `wh`
 * (0: 1:1) times the renderer's resolution and the layer's own scale.
 */
export function overlayDensity(meta, { wh = 0, resolution = 1, layerScale = 1 } = {}) {
  const [sw, sh] = meta?.stage || [1, 1];
  return (wh > 0 ? wh / Math.max(sw, sh) : 1) * (Number(resolution) > 0 ? Number(resolution) : 1) * (Number(layerScale) > 0 ? Number(layerScale) : 1);
}

/**
 * The density (device px per stage px, in quarter steps, the canvas capped
 * at VECTOR_MAX_SIDE) to draw an overlay's SVG frames at, or 0 when the
 * sheet is sharp enough there (or there are no SVG frames).
 */
export function vectorDensity(meta, density) {
  if (vectorOverlaysOff || !meta?.vector || !(density > (meta.scale || 1) * VECTOR_OVER_SHEET)) return 0;
  const [, , bw, bh] = meta.box;
  return Math.max(0.25, Math.min(Math.ceil(density * 4), Math.floor((VECTOR_MAX_SIDE / Math.max(bw, bh)) * 4)) / 4);
}

/**
 * R59d: one frame of a <key>.frames.json cut once into the pieces its SVG is made of, so a density only
 * adds the root's size: `pre` (up to the root's width and height), `mid` (on to where its shared
 * shapes go), `own` (those shapes, the ones they use, in order; `wrap` when the frame had no <defs>)
 * and `post`. `sized` is false for a root with no width and height (it keeps its own).
 */
function frameParts(frame, defs, refs) {
  const used = new Set();
  const todo = refs(frame);
  while (todo.length) {
    const id = todo.pop();
    if (used.has(id) || !defs.has(id)) continue;
    used.add(id);
    todo.push(...refs(defs.get(id)));
  }
  const own = [...used].map((id) => defs.get(id));
  const size = /^<svg([^>]*?) width="[^"]*" height="[^"]*"/.exec(frame);
  const at = frame.indexOf('<defs>');
  const root = at >= 0 ? null : /^(<svg[^>]*>)/.exec(frame);
  // Where the shapes go: inside the frame's own <defs>, else in one of their own after the root's tag.
  const cut = at >= 0 ? at + 6 : root ? root[0].length : frame.length;
  const from = size ? size[0].length : 0;
  return {
    pre: size ? frame.slice(0, 4 + size[1].length) : '',
    sized: Boolean(size),
    mid: frame.slice(from, cut),
    own: at >= 0 || root ? own : [],
    wrap: at < 0 && Boolean(root),
    post: frame.slice(cut),
  };
}

/** Every frame of a <key>.frames.json as frameParts, its shared shapes found once for all of them. */
export function vectorFrameParts(data) {
  const defs = new Map();
  // G448: shared glow filters too (the cracker's pull hand, the powders), not only outlines and ramps.
  for (const m of String(data?.defs || '').matchAll(/<(path|linearGradient|radialGradient|filter)\b[^>]*? id="([^"]+)"[^>]*?(?:\/>|>[\s\S]*?<\/\1>)/g)) defs.set(m[2], m[0]);
  const refs = (text) => [...text.matchAll(/#(_[a-z]+\d+)/g)].map((m) => m[1]);
  return (data?.frames || []).map((frame) => frameParts(String(frame), defs, refs));
}

/** One frame's SVG as a list of strings, its root sized w x h (a Blob takes them as they are, unjoined). */
export function framePieces(p, w, h) {
  const out = [p.pre];
  if (p.sized) out.push(` width="${w}" height="${h}"`);
  out.push(p.mid);
  if (p.wrap) out.push('<defs>');
  for (const d of p.own) out.push(d);
  if (p.wrap) out.push('</defs>');
  out.push(p.post);
  return out;
}

/**
 * The frames of a <key>.frames.json as whole SVGs, each carrying only the
 * shared outlines, ramps and filters it uses (and the ones those use), its root
 * sized w x h so the browser draws it at that size.
 */
export function vectorFrameSvgs(data, w, h) {
  return vectorFrameParts(data).map((p) => framePieces(p, w, h).join(''));
}

/**
 * R59d (a Rook fight, 2026-12-06): every overlay held at a new key or density fetched its
 * <key>.frames.json again, parsed it and built every frame's SVG text on the main thread (36.8 MB in 20 s
 * of an autoplayed fight, a collection every 2.1 s, one 250 ms frame). Each file's frames are cut into
 * frameParts once and kept here, the least recently used let go past VECTOR_TEXT_KEEP characters of
 * source; a density then only names the root's size, and the pieces go to the Blob unjoined.
 */
export const VECTOR_TEXT_KEEP = 12_000_000;
const vectorText = new Map(); // url -> { ready: Promise<frameParts[]>, chars }

function vectorFrameText(meta) {
  const url = `${OVERLAY_BASE}${meta.vector.file}?v=${meta.vector.sha256.slice(0, 8)}`;
  let entry = vectorText.get(url);
  if (entry) {
    // Most recently used last.
    vectorText.delete(url);
    vectorText.set(url, entry);
    return entry.ready;
  }
  entry = { chars: 0, ready: null };
  entry.ready = (async () => {
    const res = await fetchRetry(url);
    if (!res.ok) throw new Error(`${meta.vector.file} ${res.status}`);
    const data = await res.json();
    entry.chars = String(data?.defs || '').length + (data?.frames || []).reduce((n, f) => n + String(f).length, 0);
    const parts = vectorFrameParts(data);
    let total = 0;
    for (const e of vectorText.values()) total += e.chars;
    for (const [k, e] of vectorText) {
      if (total <= VECTOR_TEXT_KEEP || e === entry) break;
      total -= e.chars;
      vectorText.delete(k);
    }
    return parts;
  })();
  entry.ready.catch(() => {
    if (vectorText.get(url) === entry) vectorText.delete(url);
  });
  vectorText.set(url, entry);
  return entry.ready;
}

/**
 * W520 (Austin 2027-01-01: the New Ur stars "look a bit blurry"): overlays whose every frame is a few flat shapes
 * laid down many times, with no ramp, outline or filter. The sparkle powder is three white stars, up to 77 to a
 * frame: as pictures its 79 frames are far past WINDOW_VECTOR_BUDGET_BYTES, so its half-size sheet was stretched
 * 2.7 times over a big window. Drawn from their outlines they are sharp at any size, and nothing is decoded.
 */
export const FLAT_OVERLAYS = Object.freeze(new Set(['overlay_sparkle_powder']));

const USE_TAG = /<use href="#(_p\d+)" transform="matrix\(([^)]+)\)" fill="([^"]+)"(?: fill-opacity="([\d.]+)")?\/>/g;

/**
 * PURE: a <key>.frames.json as shapes to fill: { shapes: { id: { d, rule } }, frames: [{ view: [x, y, w, h],
 * uses: [{ id, m: [a, b, c, d, e, f], fill, alpha }] }] }, or null when a frame holds anything else.
 */
export function flatFrames(data) {
  const shapes = {};
  const left = String(data?.defs || '').replace(/<path id="([^"]+)"(?: fill-rule="(\w+)")? d="([^"]+)"\/>/g, (_, id, rule, d) => {
    shapes[id] = { d, rule: rule === 'evenodd' ? 'evenodd' : 'nonzero' };
    return '';
  });
  if (left.trim() || !data?.frames?.length) return null;
  const frames = [];
  for (const text of data.frames) {
    const m = /^<svg [^>]*?viewBox="([^"]+)"[^>]*>(?:<defs><\/defs>)?([\s\S]*)<\/svg>$/.exec(String(text));
    if (!m) return null;
    const uses = [];
    const rest = m[2].replace(USE_TAG, (_, id, matrix, fill, alpha) => {
      uses.push({ id, m: matrix.trim().split(/[\s,]+/).map(Number), fill, alpha: alpha == null ? 1 : Number(alpha) });
      return '';
    });
    const view = m[1].split(/\s+/).map(Number);
    if (rest.trim() || view.length !== 4 || !uses.every((u) => shapes[u.id] && u.m.length === 6 && u.m.every(Number.isFinite))) return null;
    frames.push({ view, uses });
  }
  return { shapes, frames };
}

/** Draws one of flatFrames' frames over a canvas `w` x `h`. */
export function drawFlatFrame(ctx, flat, index, w, h) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const frame = flat.frames[index];
  if (!frame) return;
  const [vx, vy, vw, vh] = frame.view;
  const kx = w / vw;
  const ky = h / vh;
  for (const { id, m: [a, b, c, d, e, f], fill, alpha } of frame.uses) {
    const shape = flat.shapes[id];
    shape.path ||= new Path2D(shape.d);
    ctx.setTransform(a * kx, b * ky, c * kx, d * ky, (e - vx) * kx, (f - vy) * ky);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    ctx.fill(shape.path, shape.rule);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
}

const flatArt = new Map(); // key -> Promise<flatFrames | null>

/** A FLAT_OVERLAYS overlay's shapes, read once; null when `key` is not one, or its file cannot be had or is not flat. */
export function loadFlatFrames(key, meta) {
  if (!FLAT_OVERLAYS.has(key) || !meta?.vector || typeof Path2D !== 'function') return Promise.resolve(null);
  let p = flatArt.get(key);
  if (!p) {
    p = fetchRetry(`${OVERLAY_BASE}${meta.vector.file}?v=${meta.vector.sha256.slice(0, 8)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${meta.vector.file} ${r.status}`))))
      .then(flatFrames)
      .catch(() => {
        flatArt.delete(key); // asked again the next time
        return null;
      });
    flatArt.set(key, p);
  }
  return p;
}

/** QA: the frames.json files whose SVG text is kept, and how many characters each. */
export function vectorTextStats() {
  return [...vectorText.entries()].map(([url, e]) => ({ url, chars: e.chars }));
}

/**
 * G448: how long an overlay's decoded SVG frames stay after the last overlay
 * drawing them ends (ms). One that plays again within it (a second super
 * harvest, the same rainbow twice in a row) reuses them; after it they are
 * let go (each rainbow is about 100 decoded SVG documents).
 */
export const VECTOR_LINGER_MS = 2000;

const vectorArt = new Map(); // `${key}@${density}` -> { ready: Promise<{ imgs, urls, w, h, density }>, users, timer }

/** Let an overlay's decoded frames go: their blob URLs revoked, each image's src dropped. */
function freeVectorArt(art) {
  for (const cell of art.cells?.values() || []) dropCell(cell);
  art.cells?.clear();
  art.cachedBytes = 0;
  for (const url of art.urls) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* already gone */
    }
  }
  for (const img of art.imgs) {
    if (typeof img?.removeAttribute === 'function') img.removeAttribute('src');
    else if (img) img.src = '';
  }
  art.imgs.length = 0;
  art.urls.length = 0;
}

/**
 * Hold an overlay's SVG frames, decoded at `density` (shared by every overlay
 * holding the same key and density). Returns { ready: Promise<art>,
 * release() }: release() once the overlay is done with them (only the first
 * call counts); when no one holds them any more they are freed after
 * VECTOR_LINGER_MS.
 */
export function holdVectorArt(key, meta, density) {
  const id = `${key}@${density}`;
  let entry = vectorArt.get(id);
  if (!entry) {
    entry = { ready: null, users: 0, timer: null };
    entry.ready = (async () => {
      const frames = await vectorFrameText(meta);
      const [, , bw, bh] = meta.box;
      const w = Math.max(1, Math.round(bw * density));
      const h = Math.max(1, Math.round(bh * density));
      const urls = [];
      const imgs = await Promise.all(frames.map(async (parts) => {
        const img = new Image();
        img.decoding = 'async';
        const url = URL.createObjectURL(new Blob(framePieces(parts, w, h), { type: 'image/svg+xml' }));
        urls.push(url);
        img.src = url;
        try {
          await img.decode();
        } catch {
          /* drawn when it arrives */
        }
        return img;
      }));
      return { imgs, urls, w, h, density };
    })();
    const mine = entry;
    entry.ready.catch(() => {
      if (vectorArt.get(id) === mine) vectorArt.delete(id);
    });
    vectorArt.set(id, entry);
  }
  entry.users += 1;
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = null;
  const held = entry;
  let released = false;
  return {
    ready: held.ready,
    release() {
      if (released) return;
      released = true;
      held.users -= 1;
      if (held.users > 0 || vectorArt.get(id) !== held) return;
      const free = () => {
        held.timer = null;
        if (held.users > 0 || vectorArt.get(id) !== held) return;
        vectorArt.delete(id);
        held.ready.then(freeVectorArt, () => {});
      };
      if (VECTOR_LINGER_MS > 0 && typeof setTimeout === 'function') {
        held.timer = setTimeout(free, VECTOR_LINGER_MS);
        held.timer?.unref?.();
      } else free();
    },
  };
}

/** QA: the overlays whose SVG frames are decoded now (`key@density`), how many hold each, and whether it is lingering. */
export function vectorArtStats() {
  return [...vectorArt.entries()].map(([id, e]) => ({ id, users: e.users, lingering: Boolean(e.timer) }));
}

/**
 * The canvas texture an overlay draws its SVG frames into (vectorTexture),
 * holding the frames while it lives: destroy() lets the texture, its canvas
 * and the hold go. Resolves null when the frames fail to load (the caller
 * draws the sheet).
 */
export async function holdVectorTexture(PIXI, key, meta, density) {
  const hold = holdVectorArt(key, meta, density);
  let tex = null;
  try {
    tex = vectorTexture(PIXI, await hold.ready);
  } catch {
    tex = null;
  }
  if (!tex) {
    hold.release();
    return null;
  }
  const drop = tex.destroy;
  let gone = false;
  tex.destroy = () => {
    if (gone) return;
    gone = true;
    drop();
    hold.release();
  };
  return tex;
}

/**
 * R59b (rook fight lag): the frames an overlay's holders share, each drawn once into a texture of
 * its own and kept, so a looping overlay (an orb player's glow, the orb) uploads each picture once
 * instead of redrawing and re-uploading its one canvas every animation frame, for every holder:
 * seven players' glows and orbs were some 14 uploads a frame. Up to VECTOR_CELL_CACHE_BYTES per
 * overlay and density; a frame not used for VECTOR_CELL_KEEP_MS may make room for a new one, and
 * past that the holder draws into its own canvas as before.
 */
export const VECTOR_CELL_CACHE_BYTES = 64 * 1024 * 1024;
export const VECTOR_CELL_KEEP_MS = 1500;

function dropCell(cell) {
  cell.texture?.destroy(true);
  if (cell.canvas) {
    cell.canvas.width = 0;
    cell.canvas.height = 0;
  }
}

const cellClock = () => globalThis.performance?.now?.() ?? Date.now();

/** The shared texture of one SVG frame of `art`, drawn now if it fits the cache; null otherwise. */
export function vectorCellTexture(PIXI, art, cell, t = cellClock()) {
  if (!art || !PIXI?.CanvasSource || !PIXI?.Texture) return null;
  art.cells ||= new Map();
  art.cachedBytes ||= 0;
  const hit = art.cells.get(cell);
  if (hit) {
    hit.usedAt = t;
    return hit.texture;
  }
  const img = art.imgs?.[cell];
  const doc = globalThis.document;
  if (!img?.complete || !doc?.createElement) return null;
  const bytes = art.w * art.h * 4;
  if (art.cachedBytes + bytes > VECTOR_CELL_CACHE_BYTES) {
    // Full: the frame unused longest (past VECTOR_CELL_KEEP_MS) gives its canvas and texture to
    // this one (drawn over and updated in place: no new GPU texture), else this one is not kept.
    let oldest = null;
    for (const [k, c] of art.cells) if (t - c.usedAt > VECTOR_CELL_KEEP_MS && (!oldest || c.usedAt < oldest[1].usedAt)) oldest = [k, c];
    if (!oldest) return null;
    const [k, c] = oldest;
    art.cells.delete(k);
    const ctx = frameContext(c.canvas);
    ctx.clearRect(0, 0, art.w, art.h);
    ctx.drawImage(img, 0, 0, art.w, art.h);
    c.texture.source.update?.();
    c.usedAt = t;
    art.cells.set(cell, c);
    return c.texture;
  }
  const canvas = doc.createElement('canvas');
  canvas.width = art.w;
  canvas.height = art.h;
  const ctx = frameContext(canvas);
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, art.w, art.h);
  const source = new PIXI.CanvasSource({ resource: canvas, resolution: art.density, scaleMode: 'linear', autoGarbageCollect: true });
  const texture = new PIXI.Texture({ source });
  art.cells.set(cell, { canvas, texture, usedAt: t });
  art.cachedBytes += bytes;
  return texture;
}

/**
 * A canvas texture the vector frames are drawn into (logical size = the box,
 * resolution = density, so the sprite keeps the sheet's sizes). Returns
 * { texture, draw(cell), frame(cell), destroy() } or null without a DOM or CanvasSource.
 * frame(cell) is the texture to show for a cell: the frame's shared texture (vectorCellTexture),
 * else this canvas with the cell drawn in.
 */
export function vectorTexture(PIXI, art) {
  const doc = globalThis.document;
  if (!doc?.createElement || !PIXI?.CanvasSource || !PIXI?.Texture) return null;
  const canvas = doc.createElement('canvas');
  canvas.width = art.w;
  canvas.height = art.h;
  const ctx = frameContext(canvas);
  if (!ctx) return null;
  const source = new PIXI.CanvasSource({ resource: canvas, resolution: art.density, scaleMode: 'linear', autoGarbageCollect: true });
  const texture = new PIXI.Texture({ source });
  let shown = -1;
  const draw = (cell) => {
    const img = art.imgs[cell];
    if (cell === shown || !img?.complete) return;
    shown = cell;
    ctx.clearRect(0, 0, art.w, art.h);
    ctx.drawImage(img, 0, 0, art.w, art.h);
    source.update();
  };
  return {
    texture,
    draw,
    frame(cell) {
      const shared = vectorCellTexture(PIXI, art, cell);
      if (shared) return shared;
      draw(cell);
      return texture;
    },
    destroy() {
      texture.destroy(true);
      // G448: the canvas's pixels go now, not when it is collected.
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}

/**
 * R59b: draw and upload an overlay's SVG frames (the cells `cells`, else all) into its shared
 * frame textures ahead of play, a few a frame (js/upload-pump.js). Holds the frames until
 * release(). Returns { ready, release }; ready resolves how many frames are on the GPU.
 */
export function primeVectorFrames(PIXI, key, meta, density, cells = null) {
  if (!(density > 0) || !meta?.vector || typeof Image !== 'function') return { ready: Promise.resolve(0), release() {}, sources: () => [] };
  const hold = holdVectorArt(key, meta, density);
  let held = null;
  const ready = hold.ready.then((art) => {
    held = art;
    const want = [...new Set(cells || meta.vector.order)];
    const bytes = art.w * art.h * 4;
    return Promise.all(want.map((cell) => queueUpload(() => {
      const t = vectorCellTexture(PIXI, art, cell);
      return t ? uploadSource(t.source) || true : false;
    }, bytes))).then((done) => done.filter(Boolean).length);
  }).catch(() => 0);
  return {
    ready,
    release: () => hold.release(),
    /** The primed frames' textures, to keep them from the texture GC until play. */
    sources: () => [...(held?.cells?.values() || [])].map((c) => c.texture?.source).filter(Boolean),
  };
}

/** The SVG cells a state (or the whole timeline) shows. */
export function vectorCellsOf(meta, state = null) {
  const order = meta?.vector?.order || [];
  const st = state ? meta?.states?.[state] : null;
  return [...new Set(st ? order.slice(st.from, st.from + st.frames) : order)];
}

/**
 * R59b: prime one overlay of overlays.json (playSheetOverlay's art) for drawing on `layer` at
 * `wh` (as playSheetOverlay would size it), `state`'s frames only when given.
 */
export function primeOverlayFrames(PIXI, key, { layer = null, wh = 0, resolution = null, state = null } = {}) {
  let release = () => {};
  let sources = () => [];
  let released = false;
  const ready = loadOverlayManifest().then((manifest) => {
    const meta = manifest?.[key];
    if (released || !meta || meta.kind !== 'sheet') return 0;
    const layerScale = Math.hypot(layer?.worldTransform?.a ?? 1, layer?.worldTransform?.b ?? 0) || 1;
    const density = vectorDensity(meta, overlayDensity(meta, { wh, resolution: resolution ?? defaultOverlayResolution(), layerScale }));
    const primed = primeVectorFrames(PIXI, key, meta, density, vectorCellsOf(meta, state));
    release = primed.release;
    sources = primed.sources;
    return primed.ready;
  }).catch(() => 0);
  return { ready, release: () => { released = true; release(); }, sources: () => sources() };
}

/**
 * Play a sheet overlay in the street (pc_, itemstack_ or location_overlay):
 * a Pixi sprite on `layer`, standing on `at()` (world px, re-read every frame
 * so it can follow an avatar or a stack), fitted to `wh`, zoomed by
 * `zoomAt(ms)`, its timeline looping (or held on the last frame when the SWF
 * stop()s: `loop: false`) for `durationMs` with the client's fades, after
 * `delayMs`. `holdMs` freezes it at that moment for screenshots (it never
 * ends). `state` plays one of the overlay's states (G273), and
 * handle.setState(name) switches to another, from its start, the way a new
 * annc.state restarts the clip on its label. `resolution` (the renderer's,
 * device px per world px; G448: defaultOverlayResolution when not given)
 * lets a row with SVG frames draw them on a dense screen (G446,
 * vectorDensity; handle.art says which: 'sheet' or 'vector').
 * Returns { sprite, stop(), setState(), done, cancelled, art } (done resolves true once played, false when
 * the art is missing, it was stopped, or a street change cancelled it:
 * cancelled true, see cancelAllOverlays).
 */
export function playSheetOverlay(PIXI, key, { layer, at, wh = 0, zoomAt = null, durationMs = 2000, loop = true, delayMs = 0, holdMs = null, zIndex = 60, state = null, resolution = null } = {}) {
  const handle = {
    sprite: null,
    stopped: false,
    cancelled: false,
    done: null,
    art: null,
    state,
    stateAt: null,
    stop() { handle.stopped = true; },
    cancel() {
      handle.cancelled = true;
      if (handle.sprite && !handle.sprite.destroyed) handle.sprite.visible = false;
    },
    setState(name) {
      if (name === handle.state) return;
      handle.state = name;
      handle.stateAt = null;
    },
  };
  const raf = globalThis.requestAnimationFrame;
  if (!PIXI?.Sprite || !layer || typeof at !== 'function' || typeof raf !== 'function') {
    handle.done = Promise.resolve(false);
    return handle;
  }
  liveOverlays.add(handle);
  const clock = () => globalThis.performance?.now?.() ?? Date.now();
  const startAt = clock() + Math.max(0, Number(delayMs) || 0);
  handle.done = loadOverlayManifest().then(async (manifest) => {
    const meta = manifest?.[key];
    const layerScale = Math.hypot(layer?.worldTransform?.a ?? 1, layer?.worldTransform?.b ?? 0) || 1;
    const density = meta?.kind === 'sheet' ? vectorDensity(meta, overlayDensity(meta, { wh, resolution: resolution ?? defaultOverlayResolution(), layerScale })) : 0;
    let vector = null;
    if (density > 0 && typeof Image === 'function') {
      vector = await holdVectorTexture(PIXI, key, meta, density);
    }
    return { meta, vector };
  }).then(({ meta, vector }) => new Promise((resolve) => {
    if (!meta || meta.kind !== 'sheet' || handle.stopped || handle.cancelled || layer.destroyed) {
      vector?.destroy();
      resolve(false);
      return;
    }
    handle.art = vector ? 'vector' : 'sheet';
    if (!vector) holdSheetOverlay(key, meta);
    // The SVG frames are numbered on their own (identical frames kept once, meta.vector.order).
    const cellOf = (frame) => (vector ? meta.vector.order : meta.order)[Math.min(meta.order.length - 1, frame)];
    const sprite = new PIXI.Sprite(vector ? vector.frame(cellOf(0)) : sheetTexture(PIXI, key, meta, meta.order[0]));
    sprite.eventMode = 'none';
    sprite.zIndex = zIndex;
    sprite.alpha = 0;
    sprite.visible = false;
    sprite.label = `overlay:${key}`;
    layer.addChild(sprite);
    handle.sprite = sprite;
    const life = overlayLifeMs(durationMs);
    const finish = (ok) => {
      if (!sprite.destroyed) sprite.destroy();
      if (vector) vector.destroy();
      else releaseSheetOverlay(key);
      resolve(ok);
    };
    const step = () => {
      if (sprite.destroyed || handle.stopped || handle.cancelled) {
        finish(false);
        return;
      }
      const real = clock() - startAt;
      const ms = holdMs != null ? holdMs : real;
      if (holdMs == null && ms >= life) {
        finish(true);
        return;
      }
      if (ms >= 0) {
        const p = at();
        if (handle.stateAt == null) handle.stateAt = ms;
        const frame = handle.state ? stateFrameAt(meta, handle.state, holdMs != null ? holdMs : ms - handle.stateAt) : overlayFrameAt(meta, ms, { loop });
        sprite.texture = vector ? vector.frame(cellOf(frame)) : sheetTexture(PIXI, key, meta, cellOf(frame));
        const place = standPlacement(meta, p.x, p.y, wh, zoomAt ? zoomAt(ms) : 1);
        sprite.x = place.left;
        sprite.y = place.top;
        sprite.width = place.width;
        sprite.height = place.height;
        sprite.alpha = holdMs != null ? 1 : overlayAlpha(ms, durationMs);
        sprite.visible = true;
      }
      raf(step);
    };
    raf(step);
  })).catch(() => false);
  handle.done.then(() => liveOverlays.delete(handle));
  return handle;
}

/**
 * poof_in (locations/location.js 2054-2071 createItemStackWithPoof; the
 * client's LocationItemstackView.as 738-769 poofItIn): proto_puff (or the
 * given overlay) as an itemstack_overlay for 2 s, place_at_bottom with
 * delta_y = stage height / 2 - item height / 2, so the puff is centred on the
 * new stack, while the stack fades in over 1 s after 0.2 s. `bottom` is the
 * stack's bottom in world px. Returns the playSheetOverlay handle.
 */
export const POOF_IN = Object.freeze({ key: 'proto_puff', durationMs: 2000, fadeInDelayMs: 200, fadeInMs: 1000 });

export function playPoofIn(PIXI, { layer, x, bottom, itemH = 0, key = POOF_IN.key, zIndex = 70 } = {}) {
  let dy = 0;
  loadOverlayManifest()
    .then((m) => { dy = (m?.[key]?.stage?.[1] || 0) / 2 - itemH / 2; })
    .catch(() => {});
  return playSheetOverlay(PIXI, key, { layer, at: () => ({ x, y: bottom + dy }), durationMs: POOF_IN.durationMs, loop: false, zIndex });
}

/** The new stack's alpha `ms` after it poofs in (0 for 0.2 s, then up over 1 s). */
export function poofInAlpha(ms) {
  return Math.max(0, Math.min(1, (ms - POOF_IN.fadeInDelayMs) / POOF_IN.fadeInMs));
}

/**
 * I1403: an animal that grew up (items/chick.js 227, piglet.js 241, caterpillar.js 177 call
 * createItemStackWithPoof): the puff over `sprite`, which fades in as it clears. `itemH` is its height
 * before its sheet has loaded; `hangs` a flier placed by its middle. The fade steps itself and ends with
 * the sprite. With reduced motion the animal is simply there. Returns the puff's handle, or null.
 */
export function poofInSprite(PIXI, { layer, sprite, itemH = 60, hangs = false, clock = () => Date.now(), raf = globalThis.requestAnimationFrame,
  reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches } = {}) {
  if (!sprite || sprite.destroyed || reduced || typeof raf !== 'function') return null;
  const h = sprite.height > 8 ? sprite.height : itemH;
  const handle = playPoofIn(PIXI, { layer, x: sprite.x, bottom: hangs ? sprite.y + h / 2 : sprite.y, itemH: h });
  const start = clock();
  sprite.alpha = 0;
  const step = () => {
    if (sprite.destroyed) return;
    sprite.alpha = poofInAlpha(clock() - start);
    if (sprite.alpha < 1) raf(step);
  };
  raf(step);
  return handle;
}
