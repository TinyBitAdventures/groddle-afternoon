/**
 * I1607: street decos whose art runs past their own page. Flash scaled a deco by its page (its SWF's
 * stage) to the placed w x h and never cropped it (DecoRenderer.as 296-299), so what Tiny Speck drew
 * outside the page showed too: the Abbasid road's sandy edge is 1,253 px long on a page of 205. Those
 * files hold the whole drawing (tools/deco-pipeline/bleeds.json), and a deco's w x h is still its page's:
 * the page keeps its place and its scale, and the rest lies outside the w x h box. Anything that
 * stands on, bumps into or is clicked by a deco's box goes by w x h as before.
 */
import { DECO_BLEEDS } from './deco-bleed-data.js?v=56295166';

/** name -> { w, h: the whole drawing over its page, ax, ay: the page's bottom middle in the whole drawing (0..1) }. */
const WHOLE = new Map(Object.entries(DECO_BLEEDS).map(([name, [pw, ph, l, t, r, b]]) => [name, Object.freeze({
  w: (pw + l + r) / pw,
  h: (ph + t + b) / ph,
  ax: (l + pw / 2) / (pw + l + r),
  ay: (t + ph) / (ph + t + b),
})]));

/** PURE: how a deco's file sits round its page, or null for the thousands that stay on it. */
export function decoBleed(name) {
  return WHOLE.get(name) || null;
}

/**
 * PURE: an upright deco's row (x its middle, y its foot, w x h its page) as the same kind of row for its
 * whole file, for what draws a deco's picture bottom-centre outside a street's layers (Room 4's ladder).
 */
export function wholeDecoRow(row) {
  const b = decoBleed(row.sprite);
  if (!b) return row;
  const w = row.w * b.w;
  const h = row.h * b.h;
  return { ...row, x: row.x + (row.flip ? -1 : 1) * (0.5 - b.ax) * w, y: row.y + (1 - b.ay) * h, w, h };
}
