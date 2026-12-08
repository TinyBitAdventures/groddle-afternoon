/**
 * #1081 (ours, inventions house-roof-walk): the roof top a one-floor house's players walk on, drawn by Grok Bot
 * (job 16, 2026-12-08; Austin approved wiring it in), one per house style, cut by tools/house-roof-top/build.py
 * into a left end (the eave over the back yard), a middle that repeats and a right end with the style's closing
 * feature (the Cottage's stone chimney, the Frog House's cupcake...). It stands along the attic's top
 * (home-wallpaper.js housePieces), its lower part over the attic's top rail, and its flat top is the roof line.
 * A house with no roof top of its own (a Quarter lot's house) keeps the attic's plain beam frame as before. PURE.
 */

import { ROOF_TOP_ART, ROOF_TOP_DIR } from './house-roof-top-art.js?v=b3646164';

/**
 * In room px: the roof top's flat top stands `body` over the foot of its beam, which covers the attic art's top
 * rail (`rail` px deep); feet stand `foot` px into the flat top (the beam frame's HOUSE_ROOF_INSET was 4).
 */
export const ROOF_TOP = Object.freeze({ rail: 24, body: 73, foot: 3 });
const SEG = 150;
const PIECE = /^roof_top_([a-z]+)_(left|mid|right)$/;

/** The house styles with a roof top (the ten house chassis). */
export const ROOF_TOP_STYLES = Object.freeze(Object.keys(ROOF_TOP_ART));

/** The roof top a house ({ chassis }) wears: its chassis id, or null (a Quarter lot's house). */
export function roofTopStyle(house) {
  const id = house?.chassis;
  return typeof id === 'string' && Object.hasOwn(ROOF_TOP_ART, id) ? id : null;
}

/** True for a roof top piece's name (roofTopRows `piece`). */
export function isRoofTopPiece(piece) {
  return PIECE.test(String(piece || ''));
}

/** A roof top piece's file: the 3x cut where the screen wants it, else 2x. */
export function roofTopUrl(piece, hires = false) {
  const [, style, part] = PIECE.exec(String(piece || '')) || [];
  return style ? `${ROOF_TOP_DIR}${style}_${part}@${hires ? 3 : 2}x.webp` : '';
}

/**
 * The roof top of a house `segments` wide (150 px each) whose attic art's top is at `atticTop` (room px), or null
 * for a style with none. `rows`: the pieces as home-wallpaper.js draws them ({ piece, x, y, w, h }, room px; the
 * left end reaches `overhang` past x 0, over the back yard); `top` the flat top; `walkY` the roof line's y (where
 * feet stand); `end`: the closing feature's left face (x) and top (y), where the walk stops.
 */
export function roofTopRows(style, segments, atticTop) {
  const art = ROOF_TOP_ART[style];
  const n = Math.floor(Number(segments) || 0);
  if (!art || n < 2 || !Number.isFinite(atticTop)) return null;
  const top = atticTop + ROOF_TOP.rail - ROOF_TOP.body;
  const y = top - art.surface;
  const name = (part) => `roof_top_${style}_${part}`;
  const rows = [{ piece: name('left'), x: -art.overhang, y, w: SEG + art.overhang, h: art.h }];
  for (let i = 1; i < n - 1; i += 1) rows.push({ piece: name('mid'), x: SEG * i, y, w: SEG, h: art.h });
  rows.push({ piece: name('right'), x: SEG * (n - 1), y, w: SEG, h: art.h });
  return { style, rows, top, walkY: top + ROOF_TOP.foot, end: { x: SEG * (n - 1) + art.feature.x, y: y + art.feature.top } };
}
