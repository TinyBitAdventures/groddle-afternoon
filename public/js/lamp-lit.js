/**
 * Placed lamps show lit (#1060, Austin 2026-12-08), as Glitch drew them: a lamp SWF's frame 1 is its
 * "iconic" pack picture, unlit, and a placed stack shows scene "1" (ItemstackState.getDefaultStrForStack),
 * which the 33 two-frame lamps draw lit on frame 2, glow and all. tools/furniture-upgrades/render.py
 * renders that frame beside the unlit art, laid on the unlit body (art.lit: its size, and its top-left
 * from the unlit art's top-left). The pack, the shop, the style pickers and the encyclopedia keep the
 * unlit picture (art.path); a room draws the lit frame over the unlit sprite, which stays the piece's
 * body: its size (furnitureSize), the pick (js/pick.js reads box.art, drawnBy), the hover outline and
 * the wall shadow, so clicks and snapping do not grow by the glow. The lit frame is a still: it shows
 * on phones and under reduced motion too.
 */

import { textureFromUrl } from './textures.js?v=ea404052';

/** The lit frame's anchor (0-1) on one axis: the unlit art's anchor point, `off` px past the lit frame's edge. PURE. */
export function litAnchor(anchor, size, off, litSize) {
  return (anchor * size - off) / litSize;
}

/**
 * Lay a lamp's lit frame over its unlit sprite `spr` (in `box`): anchored at the same point of the lamp,
 * so scale and flip mirror alike, the unlit sprite left undrawn. Returns the lit sprite, or null when
 * the art has no lit frame.
 */
export function attachLitFrame(PIXI, box, spr, art) {
  const lit = art?.lit;
  if (!lit?.path || !(lit.w > 0) || !(lit.h > 0) || !(art.w > 0) || !(art.h > 0)) return null;
  const glow = new PIXI.Sprite(textureFromUrl(lit.path));
  glow.label = 'lamp-lit';
  glow.eventMode = 'none';
  glow.anchor.set(litAnchor(spr.anchor.x, art.w, lit.x, lit.w), litAnchor(spr.anchor.y, art.h, lit.y, lit.h));
  glow.scale.copyFrom(spr.scale);
  glow.x = spr.x;
  glow.y = spr.y;
  box.addChildAt(glow, box.getChildIndex(spr) + 1);
  spr.renderable = false;
  spr.drawnBy = 'lamp-lit';
  box.lit = glow;
  return glow;
}
