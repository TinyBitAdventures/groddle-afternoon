/**
 * #1000 follow-up (2026-12-06): on Pixi's Canvas 2D renderer (a browser with its GPU turned off) every street drew in
 * its raw art. Pixi draws a filter there only through a CSS filter string, and the street colour matrices
 * (street-render.js flashColorMatrixFilter) and Pixi's ColorMatrixFilter gave none, so it skipped them: Naraka's dark
 * red (brightness -65 to -96 with a red tint) came out bright grey and green.
 *
 * A CSS filter would not do: a 2D context filters each drawImage on its own, and even one filtered copy of the
 * middleground and entityLayer a frame took Naraka from 46 fps to 12 on the CPU. So the colour goes on the art
 * instead, once: while a container with colour filters draws, every picture it draws comes from a recoloured copy
 * of its image (Pixi's canvasUtils.getCanvasSource), made the first time and kept (TINT_BUDGET_BYTES, least
 * recently drawn dropped first). Recolouring each picture is the same as recolouring the composite for the street
 * matrices (affine, alpha row untouched: street-render.js bakeLayerColour bakes the same way). A container inside
 * another one draws with the two matrices composed, inner first. Other filters (blur) stay with Pixi.
 * Vector shapes (Graphics) inside a coloured container keep their own colours.
 *
 * 2026-12-26 (stuck press 17, Dasas Terrace; an underwater Jal street frozen for twenty minutes): the copies in
 * view there came to 199 MB, a little over the 192 MB budget. Each frame draws them in the same order, so the least
 * recently drawn one was always the next one needed: every frame dropped and made all 46 again (400 ms in Firefox
 * on a fast computer, 2 s on the player's, 2 to 10 GB of canvases waiting to be freed), and nothing seemed to
 * move. A copy still being drawn is never dropped now (inUse): the budget only frees what is off screen, and past
 * TINT_HARD_BYTES a further picture draws in its own colours, which is wrong but plays.
 */

/** Most bytes of recoloured copies kept at once, past the ones on screen (never dropped while drawn). */
export const TINT_BUDGET_BYTES = 192 * 1024 * 1024;
/** Most bytes of copies ever: over it a picture draws uncoloured. The largest street (Dasas Terrace) asks for 405 MB end to end. */
export const TINT_HARD_BYTES = 512 * 1024 * 1024;
/** A copy drawn within this many renders, or this long ago, is in use (an off-screen bake counts as a render too). */
export const TINT_IN_USE_TICKS = 8;
export const TINT_IN_USE_MS = 3000;
/** A copy that could not be made, or came out with nothing on it (a browser out of memory), is tried again after this long, doubled each time; till then the picture draws uncoloured. */
export const TINT_BLANK_RETRY_MS = 2000;

const IDENTITY = Object.freeze([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0]);

/** PURE: a cache key for a 20-number matrix (rounded to 4 places), or '' when it is not one. */
export function colourMatrixKey(matrix) {
  if (!matrix || matrix.length !== 20) return '';
  const out = [];
  for (let i = 0; i < 20; i++) {
    const v = Number(matrix[i]);
    if (!Number.isFinite(v)) return '';
    out.push(String(Math.round(v * 10000) / 10000));
  }
  return out.join(' ');
}

/** PURE: true for the identity (nothing to draw differently). */
export function isIdentityMatrix(matrix) {
  return colourMatrixKey(matrix) === IDENTITY.join(' ');
}

/** PURE: Pixi's ColorMatrixFilter matrix blended with the art by its alpha (its shader's mix), alpha row kept. */
export function mixMatrixAlpha(matrix, alpha = 1) {
  const a = Number.isFinite(alpha) ? alpha : 1;
  if (a === 1) return matrix;
  const out = Array.from(matrix);
  for (let i = 0; i < 15; i++) out[i] = a * out[i] + (1 - a) * IDENTITY[i];
  return out;
}

/** PURE: `outer` after `inner` as one 4x5 matrix (offsets 0-1). */
export function composeMatrices(outer, inner) {
  const out = new Array(20);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 5; c++) {
      let v = c === 4 ? outer[r * 5 + 4] : 0;
      for (let k = 0; k < 4; k++) v += outer[r * 5 + k] * inner[k * 5 + c];
      out[r * 5 + c] = v;
    }
  }
  return out;
}

/** The colour matrix a filter applies, or null for any other filter (Pixi keeps those). */
export function colourMatrixOf(filter, PIXI = globalThis.PIXI) {
  if (!filter || filter.enabled === false) return null;
  if (filter.flashColorMatrix) return Array.from(filter.matrix);
  if (PIXI?.ColorMatrixFilter && filter instanceof PIXI.ColorMatrixFilter) return mixMatrixAlpha(Array.from(filter.matrix), filter.alpha);
  return null;
}

/**
 * PURE: recolours RGBA bytes (not premultiplied, as getImageData gives them) in place: each pixel through the
 * matrix, offsets 0-1, clamped by the byte array (the shaders' flashColorMatrixPixel).
 * `seen.any` comes back true when a pixel had anything on it.
 */
export function tintPixels(data, m, seen = null) {
  const o4 = m[4] * 255;
  const o9 = m[9] * 255;
  const o14 = m[14] * 255;
  const o19 = m[19] * 255;
  let any = false;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    data[i] = m[0] * r + m[1] * g + m[2] * b + m[3] * a + o4;
    data[i + 1] = m[5] * r + m[6] * g + m[7] * b + m[8] * a + o9;
    data[i + 2] = m[10] * r + m[11] * g + m[12] * b + m[13] * a + o14;
    data[i + 3] = m[15] * r + m[16] * g + m[17] * b + m[18] * a + o19;
    any = true;
  }
  if (seen) seen.any = any;
  return data;
}

/**
 * Colours a Canvas 2D renderer's containers that carry colour filters (game.js, when Pixi started its canvas
 * renderer). Returns { stats() } (copies made, bytes kept, dropped), or null when this is not a Canvas 2D renderer.
 */
export function installCanvasColourTint(PIXI, renderer, { doc = globalThis.document, budget = TINT_BUDGET_BYTES, hard = Math.max(budget, TINT_HARD_BYTES), now = () => performance.now() } = {}) {
  const sys = renderer?.filter;
  const utils = PIXI?.canvasUtils;
  if (!sys || typeof sys.push !== 'function' || typeof sys.pop !== 'function' || typeof utils?.getCanvasSource !== 'function' || !doc?.createElement) return null;
  if (sys.groddleColourTint) return sys.groddleColourTint;
  const push = sys.push;
  const pop = sys.pop;
  const getCanvasSource = utils.getCanvasSource;
  /** One entry per push: what was active before it (null when it set no colour), so pop puts it back. */
  const frames = [];
  let active = null;
  let activeKey = '';
  /** image -> Map(matrix key -> entry); `order` holds the entries least recently drawn first. */
  const copies = new WeakMap();
  const order = new Map();
  const counts = { made: 0, bytes: 0, dropped: 0 };
  /** Pictures drawn uncoloured for want of room (TINT_HARD_BYTES). */
  let refused = 0;
  const touch = (entry) => {
    entry.tick = Number(renderer.tick);
    entry.at = now();
    order.delete(entry);
    order.set(entry, true);
    return entry;
  };
  /** Drawn in this frame or just before it: dropping it would only have it made again. */
  const inUse = (entry) => Number(renderer.tick) - entry.tick <= TINT_IN_USE_TICKS || (entry.tick >= 0 && now() - entry.at < TINT_IN_USE_MS);
  /** Drops the copies least recently drawn, down to `limit` bytes, but never one in use. */
  const prune = (limit, keep = null) => {
    for (const old of order.keys()) {
      if (counts.bytes <= limit || old === keep || inUse(old)) break;
      order.delete(old);
      copies.get(old.image)?.delete(old.key);
      counts.bytes -= old.bytes;
      counts.dropped += 1;
      // Its pixels go now, not when the browser next collects its garbage.
      if (old.canvas) old.canvas.width = old.canvas.height = 0;
    }
  };
  const sourceImages = new WeakMap();

  const forget = (image) => {
    if (!image) return;
    const byKey = copies.get(image);
    if (!byKey) return;
    for (const entry of byKey.values()) {
      order.delete(entry);
      counts.bytes -= entry.bytes;
      if (entry.canvas) entry.canvas.width = entry.canvas.height = 0;
    }
    copies.delete(image);
  };
  const watchSource = (source, image) => {
    if (!source?.on) return;
    const already = sourceImages.has(source);
    sourceImages.set(source, image);
    if (already) return;
    const drop = () => {
      const prev = sourceImages.get(source);
      if (prev) forget(prev);
      if (source.resource && source.resource !== prev) forget(source.resource);
    };
    source.on('update', drop);
    source.on('destroy', drop);
  };
  // #2187: Pixi 8 CanvasPool & CanvasTextSystem reuse pooled <canvas> elements across PIXI.Text
  // labels without firing source update/destroy on return, leaving stale tinted pixels cached by
  // canvas identity. Drop any tinted copy as soon as a pooled canvas or text texture is returned
  // (and again on pool checkout as a guard).
  const pool = PIXI.CanvasPool;
  if (typeof pool?.returnCanvasAndContext === 'function') {
    const returnCanvasAndContext = pool.returnCanvasAndContext;
    pool.returnCanvasAndContext = function returnCanvasAndForget(item, ...rest) {
      if (item?.canvas) forget(item.canvas);
      return returnCanvasAndContext.call(this, item, ...rest);
    };
  }
  if (typeof pool?.getOptimalCanvasAndContext === 'function') {
    const getOptimalCanvasAndContext = pool.getOptimalCanvasAndContext;
    pool.getOptimalCanvasAndContext = function getCanvasAndForget(...args) {
      const item = getOptimalCanvasAndContext.apply(this, args);
      if (item?.canvas) forget(item.canvas);
      return item;
    };
  }
  const canvasText = renderer.canvasText;
  if (typeof canvasText?.returnTexture === 'function') {
    const returnTexture = canvasText.returnTexture;
    canvasText.returnTexture = function returnTextureAndForget(texture, ...rest) {
      if (texture?.source?.resource) forget(texture.source.resource);
      return returnTexture.call(this, texture, ...rest);
    };
  }

  const copyOf = (image, source) => {
    const isCanvas = typeof image.getContext === 'function';
    const sourceUid = source?.uid ?? null;
    let byKey = copies.get(image);
    let entry = byKey?.get(activeKey);
    if (isCanvas && entry && sourceUid != null && entry.sourceUid != null && entry.sourceUid !== sourceUid) {
      forget(image);
      byKey = null;
      entry = null;
    }
    const wait = entry?.blankMs ? entry.blankMs * 2 : TINT_BLANK_RETRY_MS;
    if (entry?.blankMs && now() - entry.madeAt >= entry.blankMs) {
      byKey.delete(activeKey);
      order.delete(entry);
      entry = null;
    }
    if (entry) {
      watchSource(source, image);
      return touch(entry).canvas;
    }
    const w = image.width || image.naturalWidth || 0;
    const h = image.height || image.naturalHeight || 0;
    if (!w || !h) return null;
    const bytes = w * h * 4;
    if (counts.bytes + bytes > hard) prune(hard - bytes);
    if (counts.bytes + bytes > hard) {
      refused += 1;
      return null;
    }
    const canvas = doc.createElement('canvas');
    const seen = { any: false };
    try {
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, w, h);
      tintPixels(pixels.data, active, seen);
      ctx.putImageData(pixels, 0, 0);
    } catch {
      seen.any = false;
    }
    if (!seen.any) {
      canvas.width = 0;
      canvas.height = 0;
    }
    // A canvas texture painted again (world text, signpost keys) is coloured again.
    watchSource(source, image);
    entry = { canvas: seen.any ? canvas : null, bytes: seen.any ? bytes : 0, image, key: activeKey, sourceUid, tick: NaN, at: 0, madeAt: now(), blankMs: seen.any ? 0 : wait };
    if (!byKey) copies.set(image, byKey = new Map());
    byKey.set(activeKey, entry);
    touch(entry);
    counts.made += 1;
    counts.bytes += entry.bytes;
    prune(budget, entry);
    return entry.canvas;
  };

  utils.getCanvasSource = function getColouredCanvasSource(texture, ...rest) {
    const image = getCanvasSource.call(this, texture, ...rest);
    if (!image || !active) return image;
    return copyOf(image, texture?.source) || image;
  };
  sys.push = function pushColour(instruction) {
    const effect = instruction?.filterEffect;
    const filters = effect?.filters || [];
    let matrix = null;
    const rest = [];
    for (const f of filters) {
      const m = colourMatrixOf(f, PIXI);
      // A list runs first to last: a later matrix goes after the ones before it.
      if (m) matrix = matrix ? composeMatrices(m, matrix) : m;
      else rest.push(f);
    }
    if (matrix && isIdentityMatrix(matrix)) matrix = null;
    frames.push(matrix ? { before: active, beforeKey: activeKey } : null);
    if (matrix) {
      active = active ? composeMatrices(active, matrix) : matrix;
      activeKey = colourMatrixKey(active);
    }
    // Pixi sees the other filters only (it would skip the colour ones with a warning).
    if (!effect || rest.length === filters.length) return push.call(this, instruction);
    effect.filters = rest;
    try {
      return push.call(this, instruction);
    } finally {
      effect.filters = filters;
    }
  };
  sys.pop = function popColour() {
    const frame = frames.pop();
    if (frame) {
      active = frame.before;
      activeKey = frame.beforeKey;
    }
    return pop.call(this);
  };
  const api = { stats: () => ({ ...counts, kept: order.size, ...(refused ? { refused } : {}) }) };
  sys.groddleColourTint = api;
  return api;
}
