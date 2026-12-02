/**
 * Flash mask layers read straight from a SWF's display lists, kept apart from
 * rig.mjs so tests and tools/avatar-compositor/reference.mjs can hold the
 * flattened article data to the SWF (#909).
 *
 * A placement with a clipDepth is a mask layer: it clips the depths above it
 * up to clipDepth. Masks nest: a mask placed inside another mask's range is
 * clipped by it too, so what it covers shows only where both masks cover (the
 * Flash player and Ruffle keep a stack of open masks, closing the top one
 * once a depth passes its clipDepth).
 */
import { displayListAt } from './swf.mjs';
import { morphShapeId } from './rig.mjs';

const alphaOf = (cx, a) => (cx ? Math.max(0, Math.min(1, a * cx.m[3] + cx.o[3] / 255)) : a);
const sorted = (t, n) => [...displayListAt(t, Math.min(n, t.frameCount)).values()].sort((x, y) => x.depth - y.depth);
const drawId = (swf, p) => (swf.kinds.get(p.id) === 'morph' ? morphShapeId(p.id, p.ratio || 0) : p.id);

/** Every shape id a sprite draws at frame n, masks included (a mask's outline). */
function allShapes(swf, id, n, out = []) {
  const t = swf.sprites.get(id);
  if (!t) return out;
  for (const p of sorted(t, n)) {
    const kind = swf.kinds.get(p.id);
    if (kind === 'shape' || kind === 'morph') out.push(drawId(swf, p));
    else if (kind === 'sprite') allShapes(swf, p.id, n, out);
  }
  return out;
}

/**
 * Paint-ordered shapes a sprite draws at frame n (children at the same frame,
 * as AvatarSwf's recursive gotoAndStop), each with the masks around it,
 * outermost first: [{ s, masks: [[mask shape ids], ...] }]. Hidden placements
 * (alpha 0) draw nothing.
 */
export function maskChains(swf, id, n, outer = [], a = 1, out = []) {
  const t = swf.sprites.get(id);
  if (!t) return out;
  const open = [];
  for (const p of sorted(t, n)) {
    while (open.length && p.depth > open[open.length - 1].until) open.pop();
    const kind = swf.kinds.get(p.id);
    if (p.clipDepth) {
      const ids = kind === 'sprite' ? allShapes(swf, p.id, n) : [drawId(swf, p)];
      open.push({ ids: [...new Set(ids)].sort((x, y) => x - y), until: p.clipDepth });
      continue;
    }
    const pa = alphaOf(p.cxform, a);
    if (pa <= 0) continue;
    const masks = [...outer, ...open.map((o) => o.ids)];
    if (kind === 'shape' || kind === 'morph') out.push({ s: drawId(swf, p), masks });
    else if (kind === 'sprite') {
      const blended = p.blendMode && p.blendMode !== 'normal';
      maskChains(swf, p.id, n, masks, blended ? 1 : pa, out);
    }
  }
  return out;
}

/** The same list from flattened draw ops (rig.mjs flattenSprite, or an article part's variant). */
export function opsChains(ops, outer = [], out = []) {
  for (const o of ops) {
    if (o.clip) {
      const ids = [];
      const collect = (list) => { for (const c of list) { if (c.s !== undefined) ids.push(c.s); if (c.clip) collect(c.clip); if (c.ops) collect(c.ops); } };
      collect(o.clip);
      opsChains(o.ops, [...outer, [...new Set(ids)].sort((x, y) => x - y)], out);
    } else if (o.ops) opsChains(o.ops, outer, out);
    else if (o.s !== undefined) out.push({ s: o.s, masks: outer });
  }
  return out;
}

/**
 * Sprites under `rootId` that place a mask layer inside another mask's range
 * at any of `frames`: Map<spriteId, frames[]>.
 */
export function nestedMaskSprites(swf, rootId, frames) {
  const hits = new Map();
  const visit = (id, seen) => {
    if (seen.has(id)) return;
    seen.add(id);
    const t = swf.sprites.get(id);
    if (!t) return;
    const done = new Set();
    for (const n of frames) {
      const k = Math.min(n, t.frameCount);
      if (done.has(k)) continue;
      done.add(k);
      let until = -1;
      for (const p of sorted(t, n)) {
        if (p.depth > until) until = -1;
        if (p.clipDepth) {
          if (until >= 0) { if (!hits.has(id)) hits.set(id, []); hits.get(id).push(n); }
          until = Math.max(until, p.clipDepth);
        }
      }
    }
    const kids = new Set();
    for (const n of frames) for (const p of displayListAt(t, Math.min(n, t.frameCount)).values()) if (swf.kinds.get(p.id) === 'sprite') kids.add(p.id);
    for (const c of kids) visit(c, seen);
  };
  visit(rootId, new Set());
  return hits;
}
