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
 */

/** Most bytes of recoloured copies kept at once. */
export const TINT_BUDGET_BYTES = 192 * 1024 * 1024;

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
 */
export function tintPixels(data, m) {
  const o4 = m[4] * 255;
  const o9 = m[9] * 255;
  const o14 = m[14] * 255;
  const o19 = m[19] * 255;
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
  }
  return data;
}

/**
 * Colours a Canvas 2D renderer's containers that carry colour filters (game.js, when Pixi started its canvas
 * renderer). Returns { stats() } (copies made, bytes kept, dropped), or null when this is not a Canvas 2D renderer.
 */
export function installCanvasColourTint(PIXI, renderer, { doc = globalThis.document, budget = TINT_BUDGET_BYTES } = {}) {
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
  const watched = new WeakSet();

  const forget = (image) => {
    const byKey = copies.get(image);
    if (!byKey) return;
    for (const entry of byKey.values()) {
      order.delete(entry);
      counts.bytes -= entry.bytes;
    }
    copies.delete(image);
  };
  const copyOf = (image, source) => {
    let byKey = copies.get(image);
    let entry = byKey?.get(activeKey);
    if (entry) {
      order.delete(entry);
      order.set(entry, true);
      return entry.canvas;
    }
    const w = image.width || image.naturalWidth || 0;
    const h = image.height || image.naturalHeight || 0;
    if (!w || !h) return null;
    const canvas = doc.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    try {
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, w, h);
      tintPixels(pixels.data, active);
      ctx.putImageData(pixels, 0, 0);
    } catch {
      return null;
    }
    // A canvas texture painted again (world text, signpost keys) is coloured again.
    if (source?.on && !watched.has(source)) {
      watched.add(source);
      source.on('update', () => forget(image));
      source.on('destroy', () => forget(image));
    }
    entry = { canvas, bytes: w * h * 4, image, key: activeKey };
    if (!byKey) copies.set(image, byKey = new Map());
    byKey.set(activeKey, entry);
    order.set(entry, true);
    counts.made += 1;
    counts.bytes += entry.bytes;
    for (const old of order.keys()) {
      if (counts.bytes <= budget || old === entry) break;
      order.delete(old);
      copies.get(old.image)?.delete(old.key);
      counts.bytes -= old.bytes;
      counts.dropped += 1;
    }
    return canvas;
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
  const api = { stats: () => ({ ...counts, kept: order.size }) };
  sys.groddleColourTint = api;
  return api;
}
