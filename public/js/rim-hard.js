/**
 * A rim for art with a soft shadow in it (ours; the Large Alakol Model Home's sofa and lawn chairs, 2026-12-26).
 *
 * The hover and reach glows (game.js createSpriteOutline) are a dozen copies of the thing's own art, moved a little each
 * way and painted one colour. A shadow or a reflection drawn into the art (furniture's, 5 to 30% clear) is faint in one
 * copy and nearly solid in twelve, so the glow lay in a pool of blue under a sofa. Such a sprite is marked here, and its
 * rim's copies draw a picture of its solid parts only: the same art, the faint parts gone, baked once on the GPU the
 * first time the thing glows and freed with the sprite. The rim is then the colour, width and strength it always was.
 *
 * Marked: the pieces of a home (features/homes-feature.js furnitureView) and a street's seats (features/seats-feature.js
 * decoTrace). Everything else (trees, vendors, doors, rocks, animals) draws its rim from its own art, as before.
 */

/** Alpha below `soft` is shadow and draws no rim, above `hard` it is the thing itself; between, an edge's own blend. */
export const HARD_RIM = Object.freeze({ soft: 0.32, hard: 0.62 });

/** PURE: the 4x5 colour matrix that keeps the solid parts: white, alpha stretched from soft..hard to 0..1. */
export function hardRimMatrix({ soft, hard } = HARD_RIM) {
  const k = 1 / (hard - soft);
  return [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, k, -soft * k];
}

/** Baked pictures: sprite -> { of (the texture it was made from), lost (contextLosses then), texture }. */
const baked = new WeakMap();
/** A lost WebGL context gives a baked picture back empty: one made before the last loss is made again. */
const watched = new WeakSet();
let contextLosses = 0;
function watchContext(canvas) {
  if (!canvas?.addEventListener || watched.has(canvas)) return;
  watched.add(canvas);
  canvas.addEventListener('webglcontextrestored', () => { contextLosses += 1; });
}

function free(spr) {
  const had = baked.get(spr);
  baked.delete(spr);
  if (had?.texture && !had.texture.destroyed) had.texture.destroy(true);
}

/** The solid parts of a sprite's picture, baked when it is not yet (or its picture changed); null while there is none to bake. */
function solidParts(PIXI, renderer, spr) {
  const tex = spr.texture;
  if (!renderer?.generateTexture || !PIXI?.ColorMatrixFilter || !tex?.source || tex.destroyed || tex === PIXI.Texture.EMPTY || !(tex.width > 1) || !(tex.height > 1)) return null;
  const had = baked.get(spr);
  if (had && had.of === tex && had.lost === contextLosses && !had.texture.destroyed) return had.texture;
  watchContext(renderer.canvas);
  const copy = new PIXI.Sprite(tex);
  copy.anchor.set(0);
  const filter = new PIXI.ColorMatrixFilter();
  filter.matrix = hardRimMatrix();
  copy.filters = [filter];
  let texture = null;
  try {
    texture = renderer.generateTexture({ target: copy, frame: new PIXI.Rectangle(0, 0, tex.width, tex.height), resolution: tex.source.resolution || 1 });
  } catch {
    texture = null;
  }
  copy.filters = null;
  copy.destroy();
  if (!texture) return null;
  if (had) free(spr);
  else spr.once?.('destroyed', () => free(spr));
  baked.set(spr, { of: tex, lost: contextLosses, texture });
  return texture;
}

/** Mark a sprite whose art has a soft shadow in it: game.js asks it for its rim's picture (null: its own art). */
export function rimSolidParts(spr) {
  if (spr) spr.rimTexture = (PIXI, renderer) => solidParts(PIXI, renderer, spr);
  return spr;
}
