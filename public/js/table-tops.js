/**
 * Idea I450: where a small decoration stands on a shelf, a desk, a table, a mantel or a cabinet. Ours: in Glitch a
 * Room Decoration (items/furniture_roomdeco.js 22, placement_set bookshelf, chair, front) stood only on a room's
 * floor lines, with the floor lamps. Rules only: no Pixi, no DOM.
 *
 * Both sides are measured on the art (js/table-tops-data.js, tools/table-tops/build.mjs), so nothing floats or
 * sinks: a top is a face seen from above, from its back edge down to its front one, and a decoration stands with
 * its front foot part of the way forward and its rearmost foot still on the face. One whose feet are deeper than a
 * narrow top (three jars on a thin cabinet) does not stand there.
 */
import { DECO_BASES, TOP_FACES } from './table-tops-data.js?v=ff7d1b5a';

/** How far forward a thing stands in the depth it has to spare: 0 at the back edge, 1 at the front. */
export const FORWARD = 0.6;
/** px a rearmost foot may lie over the back edge: inside its own soft shadow. */
export const DEPTH_GIVE = 1.5;
/** px a base keeps in from a top's ends: the face narrows toward its back edge. */
export const END_IN = 3;
/** A pointer this far (px) under where a thing would rest no longer means the top: it is meant for the floor in front. */
export const REACH_UNDER = 12;
/** And this far over it: held higher, it still comes down onto the top. */
export const REACH_OVER = 120;
/** px past a top's ends the foot may be let go and still land on it. */
export const REACH_SIDE = 8;

/** The measured tables' key of a piece of art: its path with no folder, size or ending. */
export function artKey(path) {
  return String(path || '').replace(/^assets\/(?:sprites\/)?/, '').replace(/(?:@[\d.]+x)?\.(?:webp|png)$/, '');
}

/** PURE: a decoration's measured base { pad, depth, x1, x2 } by its art, or null when it stays on the floor. */
export function decoBase(art) {
  const row = DECO_BASES[artKey(art?.path)];
  return row ? { pad: row[0], depth: row[1], x1: row[2], x2: row[3] } : null;
}

/** PURE: the tops a piece of furniture has, by its art: [{ back, front, x1, x2 }] (px over its foot; x from its middle, facing right). */
export function topFaces(art) {
  return (TOP_FACES[artKey(art?.path)] || []).map(([back, front, x1, x2]) => ({ back, front, x1, x2 }));
}

/** px in front of a top's back edge the rearmost thing of a group stands, where the top has room: on the very edge it still looked in the air. */
const BACK_IN = 3;

/**
 * PURE (#1891, ours): how far (px) in front of its resting line a put-down group of things is drawn on a piece's top, so
 * its rear things are on the top too: four Wines of the Dead are drawn 12 px deep and most tops run 8 to 14 px back from
 * the line, so the rear bottles stood in the air behind the table (in Glitch too: it put the art's bottom on the line).
 * `faces`: the piece's tops (topFaces), `h`: the line over its foot, `depth`: js/world-art.js. No further than the front
 * edge; 0 where the line is on no measured top (a hearth, a seat, a shelf inside). The stack's own place (its line, the
 * save, the ledger) does not move.
 */
export function topDrop(faces, h, depth) {
  const face = (faces || []).find((f) => h > f.front && h <= f.back + DEPTH_GIVE);
  if (!face || !(depth > 0)) return 0;
  const spare = Math.max(0, face.back - face.front - depth);
  const need = h + depth - (face.back - BACK_IN);
  const room = h - face.front - spare * (1 - FORWARD);
  return Math.max(0, Math.min(Math.ceil(need), Math.floor(room)));
}

/** The built-in wall shelf's art px (its picture, before a room squeezes it to its own size). */
const WALL_SHELF_ART = Object.freeze({ path: 'assets/decos/groddle/wall_shelf1.webp', w: 452, h: 60 });

/** PURE: a Bog Apartment's built-in wall shelf's top, drawn `w` by `h` px. */
export function wallShelfFace(w, h) {
  const [f] = topFaces(WALL_SHELF_ART);
  const kx = w / WALL_SHELF_ART.w;
  const ky = h / WALL_SHELF_ART.h;
  return { back: f.back * ky, front: f.front * ky, x1: f.x1 * kx, x2: f.x2 * kx };
}

/**
 * PURE: where a decoration `base` stands on `face`: { h, x1, x2, l, r }, h the height of its art's bottom over the
 * furniture's foot, x1..x2 how far its middle may go from the furniture's, l..r the face's own ends. `flip`: the furniture faces left;
 * `flipDeco`: the decoration does. Null when its feet don't fit.
 */
export function standOn(face, base, { flip = false, flipDeco = false } = {}) {
  const spare = face.back - face.front - base.depth;
  if (spare < -DEPTH_GIVE) return null;
  const [l, r] = flip ? [-face.x2, -face.x1] : [face.x1, face.x2];
  const [bl, br] = flipDeco ? [-base.x2, -base.x1] : [base.x1, base.x2];
  if (br - bl > r - l) return null;
  let x1 = Math.ceil(l + END_IN - bl);
  let x2 = Math.floor(r - END_IN - br);
  // A pot as wide as a pedestal: only the middle.
  if (x1 > x2) x1 = x2 = Math.round((l + r - bl - br) / 2);
  return { h: Math.round(face.front + Math.max(0, spare) * (1 - FORWARD)) - base.pad, x1, x2, l, r };
}

/**
 * PURE: of `spots` ([{ l, r, y, ... }] in room px: the top's ends, y where the thing's foot would rest) the one a thing let go at
 * (x, y) means, or null for the floor. It must be over the top or a little past its end, no more than REACH_UNDER
 * below where it would rest, and nearer that than `floorY`, where it would stand on the floor instead: so one
 * meant for the floor in front of a shelf or behind a low table stays there.
 */
export function spotUnder(spots, x, y, floorY) {
  let best = null;
  for (const s of spots) {
    if (x < s.l - REACH_SIDE || x > s.r + REACH_SIDE) continue;
    const off = y - s.y;
    if (off > REACH_UNDER || off < -REACH_OVER) continue;
    const d = Math.abs(off);
    if (d >= Math.abs(y - floorY)) continue;
    if (!best || d < best.d || (d === best.d && (s.z ?? 0) > (best.z ?? 0))) best = { ...s, d };
  }
  return best;
}

/** PURE: of `spots`, the one a thing already standing at (x, y) is on: the nearest line, then the nearest along it. */
export function spotNearest(spots, x, y) {
  const off = (s) => Math.abs(y - s.y) * 1000 + Math.max(s.x1 - x, 0, x - s.x2);
  return spots.reduce((best, s) => (!best || off(s) < off(best) ? s : best), null);
}
