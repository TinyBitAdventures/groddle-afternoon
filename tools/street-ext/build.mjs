#!/usr/bin/env node
/**
 * STREET EXTENSIONS builder (root R34; Austin's rulings 2026-12-02): for a street, the decos that
 * carry it on STREET_EXT_W (480) world px past its right end, composed from that street's own layers'
 * Tiny Speck decos, written once as data (public/assets/street-ext/<tsid>.json; format in
 * public/js/street-ext.js). Ours (inventions.json street-extensions): Glitch never drew past an end.
 *
 * What it places (builders 2 and 3, lane ext2 after Austin's phase-1 review), per layer that ends at the
 * street's end (the middleground, the layers the street's size, the front layers; far layers
 * narrower than the street slide over the reachable width instead, street-render
 * parallaxSlideWidth, and get nothing):
 * - The END WINDOW: the layer's own decos standing `shift` (600 to 1100) px in from its end, copied
 *   `shift` px on, in the arrangement, z order, turns and flips Tiny Speck gave them, so the ground,
 *   its strata, the grass lip, a far wood or a kelp bed carry on as drawn (phase 1 carried rows one
 *   piece at a time, which left level steps, seams and gaps). One shift for the street, chosen
 *   where the window's walk line and ground art agree with the end's, its silhouette over the walk
 *   line looks most like the end's (no mound standing just past a level end), and the fewest
 *   objects stood.
 * - Lifted by the walk line's rise (`dy`) on a sloping end; the layer's bottom band by its own rise,
 *   with the window's earth copied again between them (EARTH FILL).
 * - Never copied: things (OBJECT_NAME), trees on a walking layer (a far wood repeats), a landmark
 *   standing once, end shades, a ledge on a platform of its own (LEDGE), or a piece at heights the
 *   end does not fill (OCCUPY: a tall street's upper ledges).
 * - A BACKSTOP line under the ground past the end, and the far STREET_EXT_FADE px fade into the
 *   street's sky and ground colours (both drawn by street-render).
 * Deterministic: the same street file gives the same bytes (--check).
 *
 *   node tools/street-ext/build.mjs                        write the streets that passed the gate (tools/street-ext/gate.json)
 *   node tools/street-ext/build.mjs --check                exit 1 when a file or the index is stale
 *   node tools/street-ext/build.mjs --all                  every street, listed: a sweep's build (never committed)
 *
 * GATE (Austin 2026-12-03, v0.92.0): only a street whose extension passed the edge sweep at every
 * gate screen (no defect class past its end that v0.91.0 did not have there, tools/street-ext/gate.mjs)
 * ships, its file and index line; every other street draws its v0.91.0 edge and costs nothing.
 *   node tools/street-ext/build.mjs --street=<tsid> --print  print one street's extension and flags
 *   node tools/street-ext/build.mjs --cut-list             write tools/street-ext/cut.json: the streets whose end shows art it
 *       hides (END CUT, #940); the gate keeps a listed street only once its cut file passes the sweep.
 *   node tools/street-ext/build.mjs --repair-list          add to tools/street-ext/repair.json every street the gate
 *       failed (swept at every screen) that the REPAIR rules change; never drops one. Sweep those again (--all).
 *
 * A hand override, tools/street-ext/hand/<tsid>.json (same shape, made: 'hand'; the hand pass), wins
 * over the generated one and is copied as it is.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STREET_EXT_FORMAT, STREET_EXT_W, STREET_EXT_FADE, STREET_EXT_DIR, extLayerWidth } from '../../public/js/street-ext.js?v=fcaea409';
import { platformsScreen } from '../../public/js/street-model.js?v=4ded635c';
import { edgeMirrorGroundY, parallaxLayerReaches, layerIsDrawn, decoWhollyAboveTop } from '../../public/js/street-render.js?v=1963a241';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STREETS = join(ROOT, 'public/assets/streets');
const OUT = join(ROOT, 'public', STREET_EXT_DIR);
const HAND = join(ROOT, 'tools/street-ext/hand');

/** The builder's own version: bump it when the placement rules change (every file rebuilds). */
export const BUILDER_VERSION = 5;

/** How far in from a layer's end its pieces are read for repeats and landmarks (its own px). */
export const READ_WINDOW = 1400;
/** The end window is copied at least this far on (px): a piece and its copy never stand side by side. */
export const MIN_SHIFT = 600;
/** ...and at most this far (a longer shift reads further back into the street than the end's look). */
export const MAX_SHIFT = 1100;
/** The shifts tried between them. */
export const SHIFT_STEP = 25;
/** A layer's extension holds at most this many decos (the nearest first: the far end fades anyway). */
export const MAX_LAYER_DECOS = 160;
/** A piece larger than this (px, its longer side) standing once near the end is a landmark: never copied. */
export const LANDMARK_PX = 420;

/** Names that are things, never carried on anywhere: what would stand twice if copied. */
export const OBJECT_NAME = /house|door|sign|ladder|lantern|lamp|statue|shrine|hall_|rug_|bureau|apartment|window|fence|_post|pole|bench|table|chair|machine|vendor|cart|barrel|crate|pipe|bridge|portal|teleport|subway|train|tower|pillar|column|archway|gate|well_|tent|hut_|cabin|castle|boat|ship|wheel|flag|banner|waterfall|fish|bird|owl|slug|snail|penaltybox|jethimadh|newxp|bag_|nailed|_board|board_|test|fountain|stair|mailbox|bath|grave(?!l)|tomb|skull|totem|gnome|idol|throne|piano|sculpt|clock|bell|chest|basket|anvil|cauldron|stove|oven|wagon|carriage|scarecrow|windmill|chimney|balloon|kite|wreck|hole_|_hole/;
/** Names of trees and their parts, crystals and big fungi: never carried on a walking layer (Arjun Plunge's crystal stood twice); on a far layer only a repeated one (a far wood, Grimssea Hollow's shelves). */
export const TREE_NAME = /tree(?!_background|_floor|_int_wall|_bark|_wall)|trunk|stump|_log|log_|branch|pinecluster|crystal|mushroom|shroom|fungus/;
/** Ends and shades (a vignette at the street's end): never carried. */
export const END_NAME = /shadow_right|shadow_left|blackcover|end_shade|edge_fade|vignette/;
/** Tree names that are bands of a far wood or a horizon (wide and low): carried like ground. */
export const TREE_BAND = /trees|horizon|wallpaper|mountain|background|forest|hills|silhouette|treeline|tree_line/;

const hex8 = (text) => createHash('sha256').update(text).digest('hex').slice(0, 8);

/** FNV-1a: a stable number from a key (placement choices). */
export function stableHash(key) {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** A deco's box in its layer's px (bottom-centre anchor, turned by r about it). */
export function decoBox(d, at) {
  const w = Math.abs(Number(d.w) || 0);
  const h = Math.abs(Number(d.h) || 0);
  const r = ((Number(d.r) || 0) * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const [px, py] of [[-w / 2, 0], [w / 2, 0], [-w / 2, -h], [w / 2, -h]]) {
    const x = at.x + px * c - py * s;
    const y = at.y + px * s + py * c;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return { x0, x1, y0, y1, w, h };
}

/** PURE: a wide, low piece (or a wide wall of one): ground, strata, a cave wall. */
export function isGroundShape(d) {
  const w = Math.abs(Number(d.w) || 0);
  const h = Math.abs(Number(d.h) || 0);
  return w >= 160 && (h <= 0.62 * w || (w >= 600 && h <= 1.3 * w));
}

/**
 * PURE: what a deco is to the builder: 'object' (never copied: a thing that would stand twice,
 * a tree on a walking layer, a landmark standing once, an end shade), else 'carry'. `repeats`: how
 * often the deco's sprite stands in the layer near the end (a far wood of one fir is a pattern).
 */
export function decoKind(d, { far = false, repeats = 1, repair = false } = {}) {
  const name = String(d.sprite || '');
  const w = Math.abs(Number(d.w) || 0);
  const h = Math.abs(Number(d.h) || 0);
  if (d.src || d.hidden || !(w > 0) || !(h > 0)) return 'object';
  if (OBJECT_NAME.test(name) || END_NAME.test(name)) return 'object';
  if (TREE_NAME.test(name) && !(far && repeats >= 3) && !(TREE_BAND.test(name) && isGroundShape(d))) return 'object';
  // A far layer's big piece standing once is its backdrop (a cave wall, a hill): carried.
  if (!far && !isGroundShape(d) && Math.max(w, h) >= LANDMARK_PX && repeats < 3) return 'object';
  // REPAIR (LANDMARK): on a walking layer a big piece that is no ground is a thing even when it
  // repeats (Fjarcke's mossy legs, three of them, stood past its end with a hard edge at it).
  if (repair && !far && !isGroundShape(d) && Math.max(w, h) >= LANDMARK_PX) return 'object';
  return 'carry';
}

/** PURE: the walk line's y under x nearest `nearY` (a platform segment spanning x), or null. */
export function walkYAt(plats, x, nearY) {
  let best = null;
  for (const p of plats || []) {
    if (!p || p.pcPerm === 1 || p.pcPerm === 0) continue;
    const a = Math.min(p.x1, p.x2);
    const b = Math.max(p.x1, p.x2);
    if (!(x >= a && x <= b) || b - a < 1) continue;
    const y = p.y1 + ((x - p.x1) / (p.x2 - p.x1 || 1)) * (p.y2 - p.y1);
    if (best === null || Math.abs(y - nearY) < Math.abs(best - nearY)) best = y;
  }
  return best;
}

/** How far in from a layer's end its art is read for the heights it fills there (OCCUPY). */
export const OCCUPY_W = 240;

/**
 * PURE (OCCUPY): the heights a layer's art fills at its end: the merged y spans of every piece
 * crossing its last OCCUPY_W px (objects too). A copy past the end stands only at heights the end
 * fills, so a tall street's upper ledges (The Other Drop) never float past an end that is open
 * air there.
 */
export function endOccupancy(pieces, lw) {
  const spans = pieces.filter((p) => p.box.x1 > lw - OCCUPY_W && p.box.x0 < lw).map((p) => [p.box.y0, p.box.y1]).sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [a, b] of spans) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + 8) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** PURE (OCCUPY): how much of [y0, y1] the spans cover. */
export function occupiedShare(spans, y0, y1) {
  let n = 0;
  for (const [a, b] of spans) n += Math.max(0, Math.min(b, y1) - Math.max(a, y0));
  return y1 > y0 ? n / (y1 - y0) : 0;
}

/**
 * PURE: the top of the walking ground's art over [x0, x1] (its own px): per 10 px the highest top of
 * the ground pieces standing on the walk line there (foot at or under it, top no more than
 * GROUND_BAND over it: the walked surface, not a wall of earth or a cliff behind), the median of
 * those; null where none stands. `walkAt(x)`: the walk line's y at x.
 */
export const GROUND_BAND = 200;
export function groundTopAt(pieces, x0, x1, walkAt, band = GROUND_BAND) {
  const tops = [];
  for (let x = x0; x <= x1; x += 10) {
    const wy = walkAt(x);
    if (wy === null) continue;
    let top = Infinity;
    for (const p of pieces) if (p.box.x0 <= x && p.box.x1 >= x && p.box.y1 >= wy - 4 && p.box.y0 >= wy - band) top = Math.min(top, p.box.y0);
    if (Number.isFinite(top)) tops.push(top);
  }
  if (tops.length < Math.max(1, ((x1 - x0) / 10) * 0.4)) return null;
  tops.sort((a, b) => a - b);
  return tops[Math.floor((tops.length - 1) / 2)];
}

/** SILHOUETTE: how much of the end (px) a window's look is matched over, and the most the art's top counts over the walk line. */
export const SILHOUETTE_W = 300;
export const SILHOUETTE_CAP = 400;

/**
 * PURE: how far on the end window is copied, and how much it is lifted. The copy is moved by the
 * ground art's own rise (groundTopAt) from the window's start (W - shift) to the end, so the ground
 * carries on at the end's own height and slope (no level step where a sloping end meets its copy);
 * by the walk line's where the art has no top there. Hechey Track's layered dirt does not follow
 * its walk line: lifted by the walk line's rise, a mound stood just past its level end. Of the shifts from
 * MIN_SHIFT to MAX_SHIFT (within the street), the one with the least lift and disagreement, the
 * least of the street's objects in the window (they leave holes where they stood), and the shortest.
 */
/** JOIN: the columns either side of the join compared (px in from the end, out from the window's start). */
export const JOIN_COLUMNS = [8, 30, 60, 100];
/** JOIN: how far (px) an edge counts as unmatched. */
export const JOIN_CAP = 30;

/** PURE (JOIN): the horizontal edges (tops and feet) of the pieces standing at x, within `band` px of `gy`. */
export function edgesAt(pieces, x, gy, band = 400) {
  const out = [];
  for (const p of pieces) {
    if (p.box.x0 > x || p.box.x1 < x) continue;
    for (const y of [p.box.y0, p.box.y1]) if (Math.abs(y - gy) <= band) out.push(y);
  }
  return out;
}

/**
 * PURE (JOIN, main's review of the 1920 close-up: Hechey Track's topsoil lip and soil band dropped
 * 20-25 px at the join): the lift that lines the window's horizontal edges (the lip, the soil
 * band, the strata) up with the end's, column against column either side of the join, and how far
 * off they stay (mean px, JOIN_CAP at most per edge). `pieces`: the walking layers' carried pieces
 * in street px.
 */
export function joinLift(pieces, W, P, gy, around = 0) {
  const pairs = JOIN_COLUMNS.map((d) => [edgesAt(pieces, W - d, gy), edgesAt(pieces, W - P + d, gy)]).filter(([e, w]) => e.length && w.length);
  if (!pairs.length) return null;
  const nearest = (y, list, dy) => {
    let m = JOIN_CAP;
    for (const v of list) {
      const d = Math.abs(y - (v + dy));
      if (d < m) m = d;
    }
    return m;
  };
  const off = (dy) => {
    let sum = 0;
    let n = 0;
    for (const [e, w] of pairs) {
      for (const y of e) {
        sum += nearest(y, w, dy);
        n += 1;
      }
      for (const v of w) {
        sum += nearest(v + 2 * dy, e, dy);
        n += 1;
      }
    }
    return sum / n;
  };
  // Coarse (8 px), then the best coarse step's neighbourhood (2 px).
  const pick = (from, to, step, best) => {
    for (let dy = from; dy <= to; dy += step) {
      const o = off(dy) + Math.abs(dy - around) * 0.01;
      if (!best || o < best.o - 1e-9) best = { dy, o };
    }
    return best;
  };
  let best = pick(-200, 200, 8, null);
  best = pick(Math.max(-200, best.dy - 8), Math.min(200, best.dy + 8), 2, best);
  return { dy: best.dy, off: off(best.dy) };
}

/**
 * PURE (LAYER JOIN): the lift that meets a layer's own top edge (the highest top of its pieces at a
 * column, within GROUND_BAND of its walk line `gy`) across the join: the median, over JOIN_COLUMNS, of
 * the end's top less the window's; `fallback` where the layer has no top at those columns.
 */
export function layerJoinLift(pieces, lw, P, gy, fallback = 0, reach = STREET_EXT_W) {
  const near = pieces.filter((p) => p.box.y0 >= gy - GROUND_BAND && p.box.y0 <= gy + GROUND_BAND);
  const topAt = (x) => {
    let t = Infinity;
    for (const p of near) if (p.box.x0 <= x && p.box.x1 >= x) t = Math.min(t, p.box.y0);
    return Number.isFinite(t) ? t : null;
  };
  // The join shows where the layer's own art stops: at its end, or past it where Tiny Speck's art
  // runs on (Hechey Track's soil strip, 133 px), since its copies stand behind it.
  // The piece that makes the layer's top at its end runs on to here.
  let topPiece = null;
  for (const p of near) if (p.box.x0 <= lw - 8 && p.box.x1 >= lw - 8 && (!topPiece || p.box.y0 < topPiece.box.y0)) topPiece = p;
  const runsOn = topPiece ? Math.min(lw + reach, Math.max(lw, Math.floor(topPiece.box.x1))) : lw;
  const d = [];
  for (const c of JOIN_COLUMNS) {
    const e = topAt(runsOn - c);
    const w = topAt(runsOn - P + c);
    if (e !== null && w !== null) d.push(e - w);
  }
  if (!d.length) return fallback;
  d.sort((a, b) => a - b);
  const lift = d[Math.floor((d.length - 1) / 2)];
  // Far off the street's own lift, the two tops are different things (a cliff, a mound): the street's.
  return Math.abs(lift - fallback) > LAYER_JOIN_OFF ? fallback : Math.round(Math.max(-200, Math.min(200, lift)));
}
/** LAYER JOIN: the most a layer's own lift may differ from the street's. */
export const LAYER_JOIN_OFF = 80;

export function chooseShift({ W, gy, plats = [], ground = [], holes = [], reach = STREET_EXT_W, silhouette = [], join = [], artJoin = null }) {
  const walkAt = (x) => walkYAt(plats, x, gy);
  const endWalk = walkAt(W - 2) ?? gy;
  const endTop = groundTopAt(ground, W - 160, W, walkAt);
  // SILHOUETTE: the art's top over the walk line, every 20 px over the last SILHOUETTE_W px.
  const profile = (x0) => {
    const out = [];
    for (let x = x0; x <= x0 + SILHOUETTE_W; x += 20) {
      const wy = walkAt(x);
      let top = Infinity;
      for (const p of silhouette) if (p.box.x0 <= x && p.box.x1 >= x && p.box.y1 >= (wy ?? gy) - 40) top = Math.min(top, p.box.y0);
      out.push(wy === null || !Number.isFinite(top) ? null : Math.max(-SILHOUETTE_CAP, top - wy));
    }
    return out;
  };
  const endShape = profile(W - SILHOUETTE_W);
  let best = null;
  for (let P = MIN_SHIFT; P <= MAX_SHIFT && P <= W; P += SHIFT_STEP) {
    const w = walkAt(W - P);
    const walkDy = w === null ? 0 : endWalk - w;
    const top = endTop === null ? null : groundTopAt(ground, W - P - 160, W - P, walkAt);
    const artDy = top === null ? walkDy : endTop - top;
    const a = W - P;
    const b = a + reach;
    let hole = 0;
    for (const h of holes) hole += Math.max(0, Math.min(b, h.x1) - Math.max(a, h.x0));
    // The art is what shows past the end (nobody walks there): its own rise, the walk line's where it
    // has none, then set where the edges either side of the join line up (JOIN).
    const rise = top === null ? walkDy : artDy;
    const j = join.length ? joinLift(join, W, P, gy, rise) : null;
    const dy = j ? j.dy : rise;
    const shape = profile(W - P - SILHOUETTE_W);
    let diff = 0;
    let n = 0;
    shape.forEach((v, i) => {
      if (v === null || endShape[i] === null) return;
      diff += Math.abs(v - endShape[i]);
      n += 1;
    });
    const look = n ? diff / n : 60;
    // SEAM JOIN (SEAM): how unlike the art is either side of the join, row by row.
    const unlike = artJoin ? (1 - artJoin(P, dy)) * SEAM_JOIN_WEIGHT : 0;
    const cost = (w === null ? 120 : 0) + (j ? j.off * 6 : 40) + Math.abs(dy - rise) * 0.3 + Math.abs(dy) * 0.4 + look * 2 + hole * 0.12 + (P - MIN_SHIFT) * 0.05 + unlike;
    if (!best || cost < best.cost - 1e-9) best = { shift: P, dy: Math.round(Math.max(-200, Math.min(200, dy))), walkDy: Math.round(walkDy), artDy: Math.round(artDy), join: j ? Math.round(j.off * 10) / 10 : null, cost };
  }
  return best || { shift: Math.min(MIN_SHIFT, W), dy: 0, cost: 0 };
}

/** SEAM JOIN: the cost of a join whose art is wholly unlike across it (chooseShift's other terms run to a few hundred). */
export const SEAM_JOIN_WEIGHT = 200;
/** SEAM JOIN: rows are read every this many px, from 500 over the walk line to 300 under it. */
export const SEAM_JOIN_CELL = 4;

/**
 * PURE (SEAM JOIN): how alike a walking layer's front art is across the join for shift P lifted dy:
 * per row, the sprite in front 3 px in from the end against the one 3 px into the window (lw - P);
 * the share of rows with art on either side where they are the same sprite (1 with no art at all).
 */
export function joinLikeness(pieces, lw, P, dy, gy, alphaOf = spriteAlpha) {
  const placed = [...pieces].sort((a, b) => (Number(a.deco.z) || 0) - (Number(b.deco.z) || 0) || (a.index ?? 0) - (b.index ?? 0));
  const y0 = Math.round(gy - 500);
  const y1 = Math.round(gy + 300);
  const k = Math.round(dy / SEAM_JOIN_CELL);
  const at = (x, y) => {
    let f = null;
    for (const p of placed) {
      if (p.box.x0 > x || p.box.x1 < x || p.box.y0 > y || p.box.y1 < y) continue;
      if (solidAt(p.deco, p.at, x, y, alphaOf(p.deco.sprite))) f = p.deco.sprite;
    }
    return f;
  };
  let n = 0;
  let hit = 0;
  for (let y = y0; y < y1; y += SEAM_JOIN_CELL) {
    const a = at(lw - 3, y);
    const b = at(lw - P + 3, y - k * SEAM_JOIN_CELL);
    if (a === null && b === null) continue;
    n += 1;
    if (a === b) hit += 1;
  }
  return n ? hit / n : 1;
}

/** RIM: how close (px) a bottom piece's foot must sit to the end's own to stay at its height. */
export const RIM_NEAR = 12;
/** LEDGE: a piece whose top is within this of a platform stands on it. */
export const LEDGE_NEAR = 50;
/** LEDGE: a platform this far off the walk line is a ledge of its own. */
export const LEDGE_OFF = 90;

/**
 * PURE (LEDGE): whether a ground piece (its box, in its layer's px; `yOff` from the layer to the
 * street) is a ledge: a walkable platform runs along its top, over most of its width, that lies
 * more than LEDGE_OFF off the walk line nearest the end's (`gy`) there.
 */
export function isLedge(plats, box, gy, yOff = 0) {
  const top = box.y0 + yOff;
  let along = 0;
  let samples = 0;
  for (let x = box.x0 + 8; x <= box.x1 - 8; x += 16) {
    samples += 1;
    const walk = walkYAt(plats, x, gy);
    for (const pl of plats || []) {
      if (!pl || pl.pcPerm === 1 || pl.pcPerm === 0) continue;
      const a = Math.min(pl.x1, pl.x2);
      const b = Math.max(pl.x1, pl.x2);
      if (!(x >= a && x <= b) || b - a < 1) continue;
      const y = pl.y1 + ((x - pl.x1) / (pl.x2 - pl.x1 || 1)) * (pl.y2 - pl.y1);
      if (Math.abs(y - top) <= LEDGE_NEAR && (walk === null || Math.abs(y - walk) > LEDGE_OFF)) {
        along += 1;
        break;
      }
    }
  }
  return samples > 0 && along / samples >= 0.5;
}

/**
 * REPAIR (lane ext4, 2026-12-04): rules for the streets whose builder-5 extension failed the edge
 * sweep (tools/street-ext/repair.json lists them). They apply to those streets only, so every street
 * that passed keeps the very bytes its gate record names (a rule for all would have changed 34 that
 * passed). A repaired file says `repair: REPAIR_VERSION`.
 *   LANDMARK (decoKind): no big non-ground piece on a walking layer, repeated or not.
 *   BACKSTOP: the street's own things (a savanna's acacia, 1016 x 780 and wide enough to look like
 *     ground) never raise the backstop: it stood as a tall slab of earth colour past the end.
 *   STRADDLE: a copy reaching back over the end is clipped there; where its art stands at the clip
 *     over a run of STRADDLE_RUN px or more that the end's own art leaves open (each read from the
 *     sprites' alpha), the cut stands as a straight wall at the end (Elios Durr's and Gopchan
 *     Habitat's cliff faces against the sky): such a copy is not carried.
 *   COVER: a copy the street shows mostly hidden (COVER_HIDDEN of the part that shows past the end,
 *     under pieces of its layer in front of it) only while those pieces come along: alone it shows
 *     what Tiny Speck covered (a slab under a mound, its colour nowhere else at the end: `foreign`).
 */
export const REPAIR_VERSION = 1;
export const REPAIR_PATH = join(ROOT, 'tools/street-ext/repair.json');
export const REPAIR_ABOUT = 'Streets whose builder-5 extension failed the edge sweep (tools/street-ext/gate.mjs), rebuilt with the REPAIR rules (tools/street-ext/build.mjs). Each: the classes it failed. Only these use the rules, so every street that passed keeps the bytes its gate record names. node tools/street-ext/build.mjs --repair-list adds the gate\'s new failures.';
export const readRepair = () => new Set(existsSync(REPAIR_PATH) ? Object.keys(JSON.parse(readFileSync(REPAIR_PATH, 'utf8')).streets || {}) : []);
/**
 * END CUT (#940, v0.94): the streets in tools/street-ext/cut.json have, on each walking layer the
 * street's size that carries on, the layer's own art that hangs past its end clipped at it
 * (`right.cut`, street-render EXT_END_CLIP) and its copies joined at the end itself (LAYER JOIN with
 * no reach), so art the end hides (Marylpole Mount Quarter 1200 block's grass slabs under its dirt
 * bank) never shows past it. Only the listed streets change bytes: an overhang that covers its end
 * cleanly (Samdol Habitat's tree, Jonna Jinx's cliff faces) keeps it (lane ext4's all-streets clip,
 * 50b57243f69, cut those into straight seams). `--cut-list` lists the streets whose end shows such
 * hidden art (hiddenOverhang); the gate keeps a listed street only if its sweep passes.
 */
export const CUT_PATH = join(ROOT, 'tools/street-ext/cut.json');
export const CUT_ABOUT = 'Streets whose extension cuts its walking layers\' own art at the end (END CUT, tools/street-ext/build.mjs, #940): art the end hides showed past it. Each: what the end showed (layer: px of rows). node tools/street-ext/build.mjs --cut-list lists candidates; a listed street ships only when its sweep passes.';
export const readCut = () => new Set(existsSync(CUT_PATH) ? Object.keys(JSON.parse(readFileSync(CUT_PATH, 'utf8')).streets || {}) : []);
/**
 * MEND (lane ext6, v0.95): the REPAIR rules and one more, for the streets in tools/street-ext/mend.json
 * (those that failed the gate after the REPAIR rules or never had them); every other street keeps its bytes.
 *   STRADDLE COLOUR: STRADDLE also reads a copy cut at the clip against the end's own front art where
 *     that art is solid but another colour (more than HIDDEN_COLOUR apart) and nothing of the layer's
 *     own runs on over the clip: the cut stands as a straight wall there just the same (Thithi
 *     Thrust's boulder copy cut at the end before its far fir wood; Midtunam Tunam's and Djur
 *     Rhomb's cliff copies against the end's sky-blue gap and rock).
 * A mended file says `mend: MEND_VERSION` (and `repair`).
 */
export const MEND_VERSION = 1;
export const MEND_PATH = join(ROOT, 'tools/street-ext/mend.json');
export const MEND_ABOUT = 'Streets whose extension failed the edge sweep with the REPAIR rules or without them, rebuilt with the MEND rules (REPAIR and STRADDLE COLOUR, tools/street-ext/build.mjs). Each: the classes it failed before. Only these use the rules, so every other street keeps the bytes its gate record names; a listed street ships only when its sweep passes.';
export const readMend = () => new Set(existsSync(MEND_PATH) ? Object.keys(JSON.parse(readFileSync(MEND_PATH, 'utf8')).streets || {}) : []);
/**
 * SEAM (lane ext7, v0.96): the MEND rules and one more, for the streets in tools/street-ext/seam.json
 * (those still failing the gate with a seam at the join after the MEND rules); every other street keeps its bytes.
 *   NEAR STRADDLE: STRADDLE also reads a copy whose own edge stands within SEAM_NEAR px past the end
 *     (it was read only when it reached back over the end): its edge there, against the end's open sky
 *     or art of another colour, stood as a straight wall at the join just the same (Delika Nudha's and
 *     Helvell Morell's ice cliffs beside the end's open sky).
 *   SEAM JOIN: the street's one shift also weighs how alike the middleground's front art is across the
 *     join, row by row (joinLikeness): the window that carries on what the end shows at its last
 *     column, where one does (Brilyn Chelyn's snow bank, Jeban Journey's cliff).
 * A file built so says `seam: SEAM_VERSION` (and `mend`, `repair`).
 */
export const SEAM_VERSION = 1;
export const SEAM_NEAR = 24;
export const SEAM_PATH = join(ROOT, 'tools/street-ext/seam.json');
export const SEAM_ABOUT = 'Streets whose extension still failed the edge sweep with a seam at the join after the MEND rules, rebuilt with the SEAM rules (MEND, NEAR STRADDLE and SEAM JOIN, tools/street-ext/build.mjs). Each: the classes it failed before. Only these use the rules, so every other street keeps the bytes its gate record names; a listed street ships only when its sweep passes.';
/**
 * COVER ALPHA (lane ext7, v0.96): for the streets in tools/street-ext/cover.json, the REPAIR rules with
 * COVER read from the art: a copy goes only when the street hides its solid px under solid px in
 * front (solidCoveredShare), not under the boxes in front. A tree or a stump that is never copied
 * stands in a big, mostly open box: COVER read it as hiding the earth behind it and dropped the
 * window's dirt, mounds and bushes, and past the end the far layer's own edge stood against the sky
 * (Indulcet Fames' and Lexdistin Guitur's pale gap). A file built so says `cover: COVER_ALPHA_VERSION`.
 */
export const COVER_ALPHA_VERSION = 1;
export const COVER_PATH = join(ROOT, 'tools/street-ext/cover.json');
export const COVER_ABOUT = 'Streets whose extension failed the edge sweep after COVER dropped copies under the boxes of pieces in front that are never copied, rebuilt with COVER ALPHA (the REPAIR rules, COVER read from solid px, tools/street-ext/build.mjs). Each: the classes it failed before. Only these use the rule, so every other street keeps the bytes its gate record names; a listed street ships only when its sweep passes.';
export const readCover = () => new Set(existsSync(COVER_PATH) ? Object.keys(JSON.parse(readFileSync(COVER_PATH, 'utf8')).streets || {}) : []);
/**
 * BACKSTOP OPEN (lane ext7, v0.96): for the streets in tools/street-ext/open.json, no BACKSTOP where the
 * end itself is open under the line: its own art (the layers the street's size) is solid on less than
 * OPEN_END_SHARE of the rows OPEN_END_DEPTH px under the line at its last columns (endSolidShare). The
 * fill there stood as a flat block of ground colour from the end on, against the end's void, water or
 * fog (Room 16's black, Plexus's water, Radial Heights' night, Tadaa Track's sky). A file built so says
 * `open: OPEN_END_VERSION`.
 */
export const OPEN_END_VERSION = 1;
export const OPEN_END_SHARE = 0.5;
export const OPEN_END_DEPTH = 400;
export const OPEN_PATH = join(ROOT, 'tools/street-ext/open.json');
export const OPEN_ABOUT = 'Streets whose extension failed the edge sweep with a flat block of ground colour past an end that is open under its ground line, rebuilt with BACKSTOP OPEN (no backstop there, tools/street-ext/build.mjs). Each: the classes it failed before. Only these use the rule, so every other street keeps the bytes its gate record names; a listed street ships only when its sweep passes.';
/**
 * VETOED (lane ext9): streets the gate passed (or could pass) that read wrong by eye. tools/street-ext/vetoed.json,
 * each with its reason: never shipped, so a later gate run (gate.mjs --merge) cannot bring one back.
 */
export const VETO_PATH = join(ROOT, 'tools/street-ext/vetoed.json');
export const readVetoed = () => new Set(existsSync(VETO_PATH) ? Object.keys(JSON.parse(readFileSync(VETO_PATH, 'utf8')).streets || {}) : []);
export const readOpen = () => new Set(existsSync(OPEN_PATH) ? Object.keys(JSON.parse(readFileSync(OPEN_PATH, 'utf8')).streets || {}) : []);

/**
 * PURE (BACKSTOP OPEN): the most of the rows [y0, y0 + OPEN_END_DEPTH) (within the street's height H)
 * that `placed` ({ deco, at }, street px) is solid on at any of the end's last columns.
 */
export function endSolidShare(placed, W, H, y0, alphaOf) {
  const top = Math.max(0, y0);
  const bottom = Math.min(H, top + OPEN_END_DEPTH);
  if (!(bottom > top)) return 1;
  let best = 0;
  for (const x of [W - 3, W - 20, W - 40]) {
    const col = columnSolid(placed, x, top, bottom, alphaOf);
    best = Math.max(best, col.reduce((a, b) => a + b, 0) / Math.max(1, col.length));
  }
  return best;
}

export const readSeam = () => new Set(existsSync(SEAM_PATH) ? Object.keys(JSON.parse(readFileSync(SEAM_PATH, 'utf8')).streets || {}) : []);

/** END CUT: the columns past the end read for art the end hides (px past it: the rail's ~41, a drawer's more). */
export const HIDDEN_COLUMNS = [6, 24, 40];
/** END CUT: a run of rows (px) this long where the end hides what shows past it is a break (#940's grass slabs). */
export const HIDDEN_RUN = 24;
/** END CUT: how far apart (RGB distance) the hidden piece and the end's own front there must look. */
export const HIDDEN_COLOUR = 60;

/**
 * PURE (END CUT): the front piece of `placed` (in draw order, last on top) at (x, y) every
 * STRADDLE_CELL px of [y0, y1), or -1; and whether each piece is solid there at all.
 */
function frontColumn(placed, x, y0, y1, alphaOf) {
  const n = Math.max(0, Math.ceil((y1 - y0) / STRADDLE_CELL));
  const front = new Int32Array(n).fill(-1);
  const under = new Map();
  placed.forEach(({ deco, at, box }, i) => {
    if (box.x0 > x || box.x1 < x) return;
    const alpha = alphaOf(deco.sprite);
    const j0 = Math.max(0, Math.floor((box.y0 - y0) / STRADDLE_CELL));
    const j1 = Math.min(n - 1, Math.floor((box.y1 - y0) / STRADDLE_CELL));
    const rows = new Uint8Array(n);
    for (let j = j0; j <= j1; j++) if (solidAt(deco, at, x, y0 + (j + 0.5) * STRADDLE_CELL, alpha)) { front[j] = i; rows[j] = 1; }
    under.set(i, rows);
  });
  return { front, under };
}

/**
 * PURE (END CUT detector, #940): the px of rows past a layer's end where its own art shows a piece
 * the end hides (solid at the end, lw - 3, under another piece) over a run of HIDDEN_RUN or more,
 * the most over HIDDEN_COLUMNS. `pieces`: the layer's pieces ({ deco, at, box }) in the street.
 */
export function hiddenOverhang(pieces, lw, alphaOf = spriteAlpha, colourOf = spriteColour) {
  const over = pieces.filter((p) => p.box.x1 > lw + 2);
  if (!over.length) return 0;
  const order = (p) => [Number(p.deco.z) || 0, p.index ?? 0];
  const placed = [...pieces].filter((p) => p.box.x1 > lw - 4).sort((a, b) => order(a)[0] - order(b)[0] || order(a)[1] - order(b)[1]);
  const y0 = Math.floor(Math.min(...over.map((p) => p.box.y0)));
  const y1 = Math.ceil(Math.max(...over.map((p) => p.box.y1)));
  const end = frontColumn(placed, lw - 3, y0, y1, alphaOf);
  let most = 0;
  for (const c of HIDDEN_COLUMNS) {
    const past = frontColumn(placed, lw + c, y0, y1, alphaOf);
    let run = 0;
    for (let j = 0; j < past.front.length; j++) {
      const f = past.front[j];
      // Behind a thing (a tree's trunk, Samdol Habitat) the ground carries on as it would: only a
      // piece hidden under the end's own ground (a dirt bank over grass slabs, #940) is a break.
      const e = end.front[j];
      let hidden = f >= 0 && e >= 0 && e !== f && end.under.get(f)?.[j] === 1 && decoKind(placed[e].deco) === 'carry';
      // ...and one that looks other than the end there (grass beside dirt; a dirt slab under a dirt slab reads on).
      if (hidden) {
        const y = y0 + (j + 0.5) * STRADDLE_CELL;
        const a = colourAt(placed[f].deco, placed[f].at, lw + c, y, colourOf);
        const b = colourAt(placed[e].deco, placed[e].at, lw - 3, y, colourOf);
        hidden = !a || !b || Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > HIDDEN_COLOUR;
      }
      run = hidden ? run + 1 : 0;
      most = Math.max(most, run * STRADDLE_CELL);
    }
  }
  return most >= HIDDEN_RUN ? most : 0;
}

/** END CUT: the columns either side of the join whose art the cut layer's lift lines up (px from the end / the window's start). */
export const CUT_JOIN_COLUMNS = [3, 10, 20, 40];
/** END CUT: under this share of rows alike at its best, the art does not line up anywhere: the end's top edge decides. */
export const CUT_JOIN_MIN = 0.25;

/**
 * PURE (END CUT join, #940): the lift that lines a cut layer's window up with its end, read from the
 * art itself: per row (gy +- 400, every STRADDLE_CELL px), the sprite in front at each of
 * CUT_JOIN_COLUMNS in from the end and the same columns from the window's start (lw - P); the lift
 * with the most rows alike. Box tops (LAYER JOIN) read a slab's clear top as the ground's and put
 * Marylpole Mount Quarter 1200 block's copies 35 px over its hill; the art lines up at -110 there.
 * `fallback` when no lift lines CUT_JOIN_MIN of the rows up.
 */
export function cutJoinLift(pieces, lw, P, gy, fallback = 0, alphaOf = spriteAlpha) {
  const order = (p) => [Number(p.deco.z) || 0, p.index ?? 0];
  const placed = [...pieces].sort((a, b) => order(a)[0] - order(b)[0] || order(a)[1] - order(b)[1]);
  const y0 = Math.round(gy - 400);
  const y1 = Math.round(gy + 400);
  const names = (x) => Array.from(frontColumn(placed, x, y0, y1, alphaOf).front, (i) => (i < 0 ? null : placed[i].deco.sprite));
  const end = CUT_JOIN_COLUMNS.map((c) => names(lw - c));
  const win = CUT_JOIN_COLUMNS.map((c) => names(lw - P + c));
  let best = null;
  for (let dy = -200; dy <= 200; dy += STRADDLE_CELL) {
    const k = Math.round(dy / STRADDLE_CELL);
    let hit = 0;
    let n = 0;
    for (let i = 0; i < end.length; i++) {
      for (let j = 0; j < end[i].length; j++) {
        const jj = j - k;
        if (jj < 0 || jj >= win[i].length) continue;
        const a = end[i][j];
        const b = win[i][jj];
        if (a === null && b === null) continue;
        n += 1;
        if (a === b) hit += 1;
      }
    }
    const share = n ? hit / n : 0;
    if (!best || share > best.share + 1e-9 || (Math.abs(share - best.share) <= 1e-9 && Math.abs(dy - fallback) < Math.abs(best.dy - fallback))) best = { dy, share };
  }
  return best && best.share >= CUT_JOIN_MIN ? best.dy : fallback;
}

/** STRADDLE: a run of rows (px) at the clip this long where only the copies stand is a cut wall. */
export const STRADDLE_RUN = 20;
/** STRADDLE: rows are read every this many px. */
export const STRADDLE_CELL = 2;
/** UPPER STRADDLE (#1297): tall streets whose upper tiers sit above the ground-tier edge sweep. */
export const UPPER_STRADDLE_H = 1400;
/** COVER: a copy this much hidden in the street (its part that shows past the end) needs its cover along. */
export const COVER_HIDDEN = 0.6;

const DECO_DIR = join(ROOT, 'public/assets/decos/groddle');
const alphaCache = new Map();
/** A deco's alpha at its file's size ({ w, h, data }: 1 solid), or null without art (dwebp). */
export function spriteAlpha(sprite) {
  if (alphaCache.has(sprite)) return alphaCache.get(sprite);
  const file = join(DECO_DIR, `${sprite}.webp`);
  let out = null;
  if (existsSync(file)) {
    const pam = execFileSync('dwebp', ['-quiet', '-pam', file, '-o', '-'], { maxBuffer: 1 << 30 });
    const end = pam.indexOf('ENDHDR\n') + 7;
    const head = pam.subarray(0, end).toString('latin1');
    const w = Number(/WIDTH (\d+)/.exec(head)[1]);
    const h = Number(/HEIGHT (\d+)/.exec(head)[1]);
    const depth = Number(/DEPTH (\d+)/.exec(head)[1]);
    const data = new Uint8Array(w * h);
    for (let k = 0; k < w * h; k++) data[k] = depth === 4 ? (pam[end + k * 4 + 3] >= 128 ? 1 : 0) : 1;
    out = { w, h, data };
  }
  alphaCache.set(sprite, out);
  return out;
}

const colourCache = new Map();
/** END CUT: a deco's RGB at its file's size ({ w, h, data }: 3 bytes a px), or null (dwebp; the last 48 kept). */
export function spriteColour(sprite) {
  if (colourCache.has(sprite)) return colourCache.get(sprite);
  const file = join(DECO_DIR, `${sprite}.webp`);
  let out = null;
  if (existsSync(file)) {
    const pam = execFileSync('dwebp', ['-quiet', '-pam', file, '-o', '-'], { maxBuffer: 1 << 30 });
    const end = pam.indexOf('ENDHDR\n') + 7;
    const head = pam.subarray(0, end).toString('latin1');
    const w = Number(/WIDTH (\d+)/.exec(head)[1]);
    const h = Number(/HEIGHT (\d+)/.exec(head)[1]);
    const depth = Number(/DEPTH (\d+)/.exec(head)[1]);
    const data = new Uint8Array(w * h * 3);
    for (let k = 0; k < w * h; k++) for (let c = 0; c < 3; c++) data[k * 3 + c] = pam[end + k * depth + c];
    out = { w, h, data };
  }
  colourCache.set(sprite, out);
  if (colourCache.size > 48) colourCache.delete(colourCache.keys().next().value);
  return out;
}

/** END CUT: the RGB a deco placed at `at` draws at (x, y) (its file's px there), or null. */
export function colourAt(deco, at, x, y, colourOf = spriteColour) {
  const w = Math.abs(Number(deco.w) || 0);
  const h = Math.abs(Number(deco.h) || 0);
  const img = colourOf(deco.sprite);
  if (!img || !(w > 0 && h > 0)) return null;
  const r = ((Number(deco.r) || 0) * Math.PI) / 180;
  const dx = x - at.x;
  const dy = y - at.y;
  const px = dx * Math.cos(r) + dy * Math.sin(r);
  const py = -dx * Math.sin(r) + dy * Math.cos(r);
  let u = Math.floor(((px + w / 2) / w) * img.w);
  if (deco.flip) u = img.w - 1 - u;
  const v = Math.floor(((py + h) / h) * img.h);
  const k = (Math.min(img.h - 1, Math.max(0, v)) * img.w + Math.min(img.w - 1, Math.max(0, u))) * 3;
  return [img.data[k], img.data[k + 1], img.data[k + 2]];
}

/**
 * PURE (STRADDLE): whether a deco placed with its bottom centre at `at` is solid at (x, y), turned
 * and flipped as street-render draws it; `alpha` null: its whole box counts.
 */
export function solidAt(deco, at, x, y, alpha) {
  const w = Math.abs(Number(deco.w) || 0);
  const h = Math.abs(Number(deco.h) || 0);
  if (!(w > 0 && h > 0)) return false;
  const r = ((Number(deco.r) || 0) * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const dx = x - at.x;
  const dy = y - at.y;
  const px = dx * c + dy * s;
  const py = -dx * s + dy * c;
  if (px < -w / 2 || px >= w / 2 || py < -h || py >= 0) return false;
  if (!alpha) return true;
  let u = Math.floor(((px + w / 2) / w) * alpha.w);
  if (deco.flip) u = alpha.w - 1 - u;
  const v = Math.floor(((py + h) / h) * alpha.h);
  return Boolean(alpha.data[Math.min(alpha.h - 1, Math.max(0, v)) * alpha.w + Math.min(alpha.w - 1, Math.max(0, u))]);
}

/** PURE (STRADDLE): rows [y0, y1) every STRADDLE_CELL px where any of `placed` ({ deco, at }) is solid at column x. */
export function columnSolid(placed, x, y0, y1, alphaOf) {
  const n = Math.max(0, Math.ceil((y1 - y0) / STRADDLE_CELL));
  const out = new Uint8Array(n);
  for (const { deco, at } of placed) {
    const box = decoBox(deco, at);
    if (box.x0 > x || box.x1 < x) continue;
    const alpha = alphaOf(deco.sprite);
    const j0 = Math.max(0, Math.floor((box.y0 - y0) / STRADDLE_CELL));
    const j1 = Math.min(n - 1, Math.floor((box.y1 - y0) / STRADDLE_CELL));
    for (let j = j0; j <= j1; j++) if (!out[j] && solidAt(deco, at, x, y0 + (j + 0.5) * STRADDLE_CELL, alpha)) out[j] = 1;
  }
  return out;
}

/**
 * PURE (STRADDLE): the copies to keep. `copies`: { p, x, y } (p.deco, p.at: the piece in the street;
 * x, y: its copy); `own`: the layer's pieces as the street draws them; `lw`: the layer's end. At the
 * clip (lw + 2) the copies reaching back over the end are read against the end's own art (lw - 3 and
 * lw - 8); while a run of STRADDLE_RUN px or more has only copies, the copy standing in most of its
 * rows goes.
 */
export function straddleKeep(copies, own, lw, alphaOf = spriteAlpha, colourOf = null, near = 0) {
  const x0Of = (c) => c.p.box.x0 + (c.x - c.p.at.x);
  // NEAR STRADDLE (SEAM): a copy whose own edge stands within `near` px past the end is read too.
  const cut = (c) => x0Of(c) < lw - 2 || (near > 0 && x0Of(c) < lw + near);
  const at = (c) => ({ x: c.x, y: c.y });
  let cross = copies.filter(cut);
  if (!cross.length) return copies;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const c of cross) {
    y0 = Math.min(y0, c.p.box.y0 + (c.y - c.p.at.y));
    y1 = Math.max(y1, c.p.box.y1 + (c.y - c.p.at.y));
  }
  const placed = own.map((q) => ({ deco: q.deco, at: q.at }));
  const endA = columnSolid(placed, lw - 3, y0, y1, alphaOf);
  const endB = columnSolid(placed, lw - 8, y0, y1, alphaOf);
  // STRADDLE COLOUR (MEND): the end's front own piece per row, and the own art over the clip (it hides the cut).
  const ordered = colourOf ? own.map((q, i) => ({ deco: q.deco, at: q.at, box: q.box || decoBox(q.deco, q.at), index: q.index ?? i })).sort((a, b) => (Number(a.deco.z) || 0) - (Number(b.deco.z) || 0) || a.index - b.index) : null;
  const endFront = ordered ? frontColumn(ordered, lw - 3, y0, y1, alphaOf).front : null;
  const ownOver = ordered ? columnSolid(ordered, lw + 2, y0, y1, alphaOf) : null;
  const gone = new Set();
  const runMin = Math.ceil(STRADDLE_RUN / STRADDLE_CELL);
  // The column a copy is read at: the clip, or (NEAR STRADDLE) its own first solid column past it.
  const colX = new Map();
  for (const c of cross) {
    let x = lw + 2;
    if (near > 0 && x0Of(c) > lw - 2) {
      for (x = Math.max(lw + 2, Math.ceil(x0Of(c)) + 1); x < lw + near + 2; x += STRADDLE_CELL) if (columnSolid([{ deco: c.p.deco, at: at(c) }], x, y0, y1, alphaOf).some(Boolean)) break;
    }
    colX.set(c, x);
  }
  for (;;) {
    const per = cross.map((c) => columnSolid([{ deco: c.p.deco, at: at(c) }], colX.get(c), y0, y1, alphaOf));
    const differs = (j) => {
      if (!endFront || ownOver[j] || endFront[j] < 0) return false;
      // The copy in front at the clip (the last drawn: z, then the layer's order) against the end's front.
      let top = -1;
      per.forEach((v, i) => { if (v[j] && (top < 0 || (cross[i].z ?? 0) > (cross[top].z ?? 0) || ((cross[i].z ?? 0) === (cross[top].z ?? 0) && cross[i].p.index > cross[top].p.index))) top = i; });
      if (top < 0) return false;
      const y = y0 + (j + 0.5) * STRADDLE_CELL;
      const a = colourAt(cross[top].p.deco, at(cross[top]), colX.get(cross[top]), y, colourOf);
      const e = ordered[endFront[j]];
      const b = colourAt(e.deco, e.at, lw - 3, y, colourOf);
      return !a || !b || Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > HIDDEN_COLOUR;
    };
    const open = (j) => per.some((v) => v[j]) && ((!endA[j] && !endB[j]) || differs(j));
    let best = null;
    for (let j = 0; j < endA.length;) {
      if (!open(j)) { j++; continue; }
      let k = j;
      while (k < endA.length && open(k)) k++;
      if (k - j >= runMin && (!best || k - j > best[1] - best[0])) best = [j, k];
      j = k;
    }
    if (!best) break;
    let worst = -1;
    let most = 0;
    per.forEach((v, i) => {
      let n = 0;
      for (let j = best[0]; j < best[1]; j++) n += v[j];
      if (n > most) { most = n; worst = i; }
    });
    gone.add(cross[worst]);
    cross = cross.filter((_, i) => i !== worst);
  }
  return copies.filter((c) => !gone.has(c));
}

/**
 * PURE (UPPER STRADDLE, #1297): on tall streets (H >= UPPER_STRADDLE_H), the edge sweep reads the
 * bottom walk tier only, so upper-tier copies reaching back over the end clip (lw) into open air
 * slipped past the gate and stood vertically sliced (Kaiya Kit's alakol_beach_1 ledge and tall
 * siblings). Runs STRADDLE on copies strictly above the ground band (y1 < lgy - GROUND_BAND) while
 * leaving every ground-tier copy, lift, and backstop untouched.
 */
export function upperStraddleKeep(copies, own, lw, lgy, alphaOf = spriteAlpha) {
  const ceiling = lgy - GROUND_BAND;
  const upper = copies.filter((c) => c.p.box.y1 + (c.y - c.p.at.y) < ceiling);
  if (!upper.length) return copies;
  const kept = new Set(straddleKeep(upper, own, lw, alphaOf));
  if (kept.size === upper.length) return copies;
  const upperSet = new Set(upper);
  return copies.filter((c) => !upperSet.has(c) || kept.has(c));
}

/** PURE (COVER): the share of `box` under the union of `fronts` (boxes), on a 10 x 10 grid. */
export function coveredShare(box, fronts) {
  if (!fronts.length) return 0;
  let n = 0;
  let hit = 0;
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 10; j++) {
      const x = box.x0 + ((i + 0.5) / 10) * (box.x1 - box.x0);
      const y = box.y0 + ((j + 0.5) / 10) * (box.y1 - box.y0);
      n += 1;
      if (fronts.some((f) => f.x0 <= x && f.x1 >= x && f.y0 <= y && f.y1 >= y)) hit += 1;
    }
  }
  return hit / n;
}

/**
 * PURE (COVER ALPHA): the share of piece `p`'s solid px in `box` (a 10 x 10 grid) under a solid px of
 * one of `fronts` (pieces: { deco, at }), as the street draws them; 0 where `p` has no solid px there.
 */
export function solidCoveredShare(p, box, fronts, alphaOf) {
  let n = 0;
  let hit = 0;
  const own = alphaOf(p.deco.sprite);
  const alphas = fronts.map((q) => alphaOf(q.deco.sprite));
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 10; j++) {
      const x = box.x0 + ((i + 0.5) / 10) * (box.x1 - box.x0);
      const y = box.y0 + ((j + 0.5) / 10) * (box.y1 - box.y0);
      if (!solidAt(p.deco, p.at, x, y, own)) continue;
      n += 1;
      if (fronts.some((q, k) => solidAt(q.deco, q.at, x, y, alphas[k]))) hit += 1;
    }
  }
  return n ? hit / n : 0;
}

/**
 * PURE (COVER): which copies stay. `copies`: { p, x, under } (p.box, p.deco.z, p.index: the piece
 * in the street; x: where its copy stands); `all`: every piece of the layer; `lw`: the layer's end.
 * Only the part of a piece whose copy shows (past the end) counts. A copy goes when the street hides
 * COVER_HIDDEN of that part under pieces in front and less than half of that cover comes along;
 * fronts first, so a dropped cover drops what it hid. `alphaOf` (COVER ALPHA): only the px where the
 * piece and the pieces in front are solid count, not their boxes.
 */
export function coverKeep(copies, all, lw = Infinity, alphaOf = null) {
  const order = (q) => [Number(q.deco.z) || 0, q.index];
  const before = (a, b) => order(a)[0] < order(b)[0] || (order(a)[0] === order(b)[0] && order(a)[1] < order(b)[1]);
  const kept = new Set(copies.filter((c) => !c.under).map((c) => c.p));
  const dropped = new Set();
  const sorted = copies.filter((c) => !c.under).sort((a, b) => (before(a.p, b.p) ? 1 : -1));
  for (const c of sorted) {
    const shows = { ...c.p.box, x0: Math.max(c.p.box.x0, lw - (c.x - c.p.at.x)) };
    if (!(shows.x1 > shows.x0)) continue;
    const fronts = all.filter((q) => q !== c.p && before(c.p, q) && q.box.x1 > shows.x0 && q.box.x0 < shows.x1 && q.box.y1 > shows.y0 && q.box.y0 < shows.y1);
    const share = alphaOf ? (fs) => solidCoveredShare(c.p, shows, fs, alphaOf) : (fs) => coveredShare(shows, fs.map((q) => q.box));
    const hidden = share(fronts);
    if (hidden < COVER_HIDDEN) continue;
    const still = share(fronts.filter((q) => kept.has(q)));
    if (still < hidden / 2) {
      kept.delete(c.p);
      dropped.add(c.p);
    }
  }
  return copies.filter((c) => !dropped.has(c.p));
}

/** BACKSTOP: the line's sample spacing (px). */
export const BACKSTOP_STEP = 40;
/** BACKSTOP: how far under the ground's top edge the fill starts (it hides behind the art's own lip). */
export const BACKSTOP_INSET = 24;
/** BACKSTOP: samples either side a dip is filled over (3 x 40 px). */
export const BACKSTOP_SPAN = 3;

/**
 * PURE (BACKSTOP): the ground's top past the end, every BACKSTOP_STEP px from W to W + extW (street
 * y, plus BACKSTOP_INSET): at each x the highest top of the ground pieces standing there whose foot
 * reaches the walk line (`gy`), so a ledge or a floating piece never raises it; a sample with none
 * takes its neighbour's, `fallback` where none has any.
 */
export function backstopLine(boxes, W, extW, gy, fallback) {
  const ys = [];
  for (let x = W; x <= W + extW + 0.5; x += BACKSTOP_STEP) {
    let top = Infinity;
    for (const b of boxes) if (b.x0 <= x && b.x1 >= x && b.y1 >= gy - 40) top = Math.min(top, b.y0);
    ys.push(Number.isFinite(top) ? Math.round(top + BACKSTOP_INSET) : null);
  }
  for (let i = 1; i < ys.length; i++) if (ys[i] === null) ys[i] = ys[i - 1];
  for (let i = ys.length - 2; i >= 0; i--) if (ys[i] === null) ys[i] = ys[i + 1];
  const filled = ys.map((y) => (y === null ? Math.round(fallback + BACKSTOP_INSET) : y));
  // A dip narrower than BACKSTOP_SPAN either side is a gap between pieces, not the ground going down.
  return filled.map((_, i) => Math.min(...filled.slice(Math.max(0, i - BACKSTOP_SPAN), i + BACKSTOP_SPAN + 1)));
}

/**
 * PURE: a street's extension (the file's object, without its hash). Every layer that ends at the
 * street's end (the middleground, the layers the street's size, the front layers; far layers
 * narrower than the street slide over the reachable width instead) carries on with its own end
 * window: the decos standing `shift` px in from its end, copied `shift` px on (and lifted `dy` to
 * the end's walk line), so the ground, its strata, the grass lip, a far wood or a kelp bed carry
 * on in the same arrangement, z order and flips Tiny Speck gave them. Never copied: objects
 * (decoKind). `available`: the deco names the game can draw (assets/decos/manifest.json).
 */
export function buildExtension(street, { available = null, extW = STREET_EXT_W, fade = STREET_EXT_FADE, repair: repairOpt = false, cut = false, mend: mendOpt = false, seam = false, cover = false, open = false, alphaOf = spriteAlpha, colourOf = spriteColour } = {}) {
  // SEAM: the MEND rules and NEAR STRADDLE. MEND: the REPAIR rules and STRADDLE COLOUR.
  const mend = mendOpt || seam;
  // COVER ALPHA: the REPAIR rules with COVER read from solid px.
  const repair = repairOpt || mend || cover;
  const W = street.bounds.r - street.bounds.l;
  const H = street.bounds.b - street.bounds.t;
  const plats = platformsScreen(street);
  const gy = edgeMirrorGroundY(plats, 'right', H);
  // INTERIOR RULE: a street with no sky of its own (Gregarious Towers) is a room drawn over the
  // game's default sky; past its end, with its mirrors gone, that outdoor sky and ground showed
  // through. Nothing is carried: it keeps its v0.91.0 edge.
  if (!street.gradient) {
    return { v: STREET_EXT_FORMAT, tsid: street.tsid, made: 'generated', builder: BUILDER_VERSION, right: { w: extW, fade, groundTop: Math.round(gy), shift: 0, dy: 0, lifts: {}, backstop: [], flags: ['no-sky', 'fade-only'], layers: {} } };
  }
  const layers = street.layers || [];
  const mz = layers.findIndex((l) => l.id === 'middleground');
  const mlz = mz < 0 ? null : (layers[mz].z ?? mz);
  const flags = [];
  const out = {};
  const hiddenIds = new Set(Array.isArray(street.hiddenDecos) ? street.hiddenDecos : []);
  let groundTop = Math.round(gy);
  // Each layer's pieces near its end, sorted into carried and objects.
  const plans = [];
  layers.forEach((layer, li) => {
    if (!layerIsDrawn(layer)) return;
    const mg = layer.id === 'middleground';
    const parallax = !mg && layer.w > 0 && layer.h > 0;
    if (!mg && !parallax) return;
    const lw = mg ? W : layer.w;
    const lh = mg ? H : layer.h;
    const far = mlz !== null && (layer.z ?? li) < mlz;
    if (parallaxLayerReaches({ w: lw, far }, W, 0)) return;
    const reach = extLayerWidth(lw, W, extW);
    if (!(reach > 0)) return;
    const toLocal = (d) => (mg ? { x: d.x - street.bounds.l, y: d.y - street.bounds.t } : { x: d.x, y: d.y });
    const all = (layer.decos || []).map((deco, index) => ({ deco, index, at: toLocal(deco) }))
      .filter((p) => !(mg && street.bounds && decoWhollyAboveTop(p.deco, street.bounds.t)))
      .filter((p) => !available || available.has(p.deco.sprite))
      // A deco the street keeps hidden (location-events applyHiddenDecos, #927) is never carried.
      .filter((p) => !(p.deco.id && hiddenIds.has(p.deco.id)));
    for (const p of all) p.box = decoBox(p.deco, p.at);
    const near = all.filter((p) => p.box.x1 > lw - READ_WINDOW);
    const repeats = new Map();
    for (const p of near) repeats.set(p.deco.sprite, (repeats.get(p.deco.sprite) || 0) + 1);
    for (const p of all) p.kind = decoKind(p.deco, { far, repeats: repeats.get(p.deco.sprite) || 1, repair });
    plans.push({ layer, mg, lw, lh, far, reach, all, toLocal });
  });
  // One shift for the street (the walking layers' composition stays together), chosen on the middleground.
  const mgPlan = plans.find((p) => p.mg);
  const holes = (mgPlan?.all || []).filter((p) => p.kind === 'object' && p.box.y1 > gy - 300 && p.box.y0 < gy + 40).map((p) => p.box);
  const ground = (mgPlan?.all || []).filter((p) => p.kind === 'carry' && isGroundShape(p.deco));
  const silhouette = (mgPlan?.all || []).filter((p) => p.kind === 'carry');
  // JOIN: the walking layers the street's size (their px are the street's, less the layer's offset).
  const join = plans.filter((p) => Math.abs(p.lw - W) <= 1 && !p.far).flatMap((p) => p.all.filter((q) => q.kind === 'carry').map((q) => ({ box: { x0: q.box.x0, x1: q.box.x1, y0: q.box.y0 + (p.mg ? 0 : H - p.lh), y1: q.box.y1 + (p.mg ? 0 : H - p.lh) } })));
  // SEAM JOIN (SEAM): the shift also weighs how alike the middleground's art is across the join.
  const artJoin = seam && mgPlan ? (P, d) => joinLikeness(silhouette, W, P, d, gy, alphaOf) : null;
  const { shift, dy } = chooseShift({ W, gy, plats, ground, holes, reach: extW, silhouette, join, artJoin });
  const layerLifts = {};
  const cutLayers = [];
  for (const { layer, mg, lw, lh, reach, all } of plans) {
    // A layer wider than the street slides faster: its window is as much wider.
    const P = Math.min(lw, Math.max(Math.round((shift * reach) / extW), reach + 120));
    // LAYER JOIN (main's review of Hechey Track at 1920: its soil band, a layer of its own in front
    // of the grass, dropped at the join): each walking layer is lifted so its own top edge meets the
    // end's across the join; the street's lift where it has no edge there.
    const lgy = gy - (H - lh);
    // END CUT: a walking layer whose own art runs on past its end is cut there, so its copies meet the end itself.
    const cuts = cut && Math.abs(lw - W) <= 1 && all.some((q) => q.box.x1 > lw + 1);
    const carried = all.filter((q) => q.kind === 'carry');
    let dyL = Math.abs(lw - W) <= 1 ? layerJoinLift(carried, lw, P, lgy, dy, cuts ? 0 : reach) : dy;
    if (cuts) dyL = cutJoinLift(carried, lw, P, lgy, dyL, alphaOf);
    layerLifts[layer.id] = dyL;
    const toLayer = (x, y) => (mg ? { x: Math.round(x + street.bounds.l), y: Math.round(y + street.bounds.t) } : { x: Math.round(x), y: Math.round(y) });
    if (mg) {
      const tops = all.filter((p) => p.kind === 'carry' && isGroundShape(p.deco) && p.box.x1 > lw - 300 && p.box.x0 < lw && p.box.y1 > gy - 40).map((p) => p.box.y0);
      groundTop = Math.round(tops.length ? Math.min(...tops) : gy);
    }
    let decos = [];
    const fill = [];
    // The walk line's platforms are in street px: a layer the street's size shares them.
    const onWalkLayer = Math.abs(lw - W) <= 1;
    // RIM: the pieces resting on the layer's bottom at the end (a cave's bottom rim runs level along it).
    const endRims = all.filter((p) => p.box.y1 >= lh - 2 && p.box.x1 > lw - 300 && p.box.x0 < lw);
    for (const p of all) {
      if (p.kind !== 'carry') continue;
      const x = p.at.x + P;
      const b = { x0: p.box.x0 + P, x1: p.box.x1 + P };
      // Only what lands past the end (a piece mostly inside the street would draw over its own art).
      if (b.x1 <= lw + 4 || b.x0 >= lw + reach || x + p.box.w / 4 < lw) continue;
      // LEDGE: a ground piece on a platform of its own, off the walk line (a ledge, a step), never
      // carried: past the end it would stand as a ledge nobody can walk on (Torpan Cleft's moss).
      if (onWalkLayer && isGroundShape(p.deco) && isLedge(plats, p.box, gy, mg ? 0 : H - lh)) continue;
      // RIM: a piece resting on the layer's bottom where the end has the same piece at the same depth
      // stays there (The Other Drop's bottom rim, lifted with its snow, stood in it as a pit); the
      // rest lifts with the ground (Hechey Track's strata under its grass).
      const rim = dyL !== 0 && p.box.y1 >= lh - 2 && endRims.some((e) => e.deco.sprite === p.deco.sprite && Math.abs(e.box.y1 - p.box.y1) <= RIM_NEAR);
      decos.push({ p, x, y: rim ? p.at.y : p.at.y + dyL, z: Number(p.deco.z) || 0 });
      // EARTH FILL: lifted, the window's earth (pieces under its walk line) leaves a gap above what
      // stayed: it is copied again at its own height, under everything.
      if (!rim && dyL < 0 && onWalkLayer) {
        const walk = walkYAt(plats, p.at.x, gy);
        if (walk !== null && p.box.y0 + (mg ? 0 : H - lh) >= walk - 30) fill.push({ p, x, y: p.at.y, z: Number(p.deco.z) || 0, under: true });
      }
    }
    // Under every carried piece, in the street's own order among themselves.
    if (fill.length) {
      const zMin = Math.min(...decos.map((d) => d.z), ...fill.map((d) => d.z));
      const zMax = Math.max(...fill.map((d) => d.z));
      for (const f of fill) f.z = zMin - 1 - (zMax - f.z + 1) / (zMax - zMin + 2);
      decos.push(...fill);
    }
    // OCCUPY: only at heights the end itself fills.
    const spans = endOccupancy(all, lw);
    decos = decos.filter(({ p, y }) => {
      const y0 = p.box.y0 + (y - p.at.y);
      const y1 = p.box.y1 + (y - p.at.y);
      return occupiedShare(spans, y0, y1) >= 0.5;
    });
    if (repair) {
      // STRADDLE: no copy cut off at the end where the end's own art is open.
      decos = straddleKeep(decos, all, lw, alphaOf, mend ? colourOf : null, seam ? SEAM_NEAR : 0);
      // COVER: what the street hides stays hidden.
      decos = coverKeep(decos, all, lw, cover ? alphaOf : null);
    } else if (H >= UPPER_STRADDLE_H) {
      // UPPER STRADDLE (#1297): no upper-tier copy sliced at the clip against open air on tall streets.
      decos = upperStraddleKeep(decos, all, lw, lgy, alphaOf);
    }
    if (!decos.length) continue;
    if (cuts) cutLayers.push(layer.id);
    // Keep the strip within its budget: the nearest pieces first (the far end fades anyway).
    if (decos.length > MAX_LAYER_DECOS) {
      flags.push(`trimmed:${layer.id}`);
      decos = [...decos].sort((a, b) => a.x - b.x).slice(0, MAX_LAYER_DECOS);
    }
    // In the street's own order (z, then the layer's order), so pieces overlap as they did.
    decos.sort((a, b) => a.z - b.z || a.p.index - b.p.index || Number(Boolean(b.under)) - Number(Boolean(a.under)));
    out[layer.id] = decos.map(({ p, x, y, z }) => {
      const d = p.deco;
      const at = toLayer(x, y);
      const e = { sprite: d.sprite, x: at.x, y: at.y, w: d.w, h: d.h, z };
      if (d.r) e.r = d.r;
      if (d.flip) e.flip = true;
      return e;
    });
  }
  // BACKSTOP: the top of the ground past the end (street y every BACKSTOP_STEP px from the end to
  // the extension's far end), from the ground pieces there that reach down to the walk line, on
  // the middleground and the layers the street's size (the copies and the street's own overhangs).
  // street-render fills under it, behind every layer, in the ground's colour: a gap the art leaves
  // there (Hell One's lava-red sky between its grey hills, Coldthorp Lam's cave wall) shows earth.
  const lineSources = [];
  // END CUT: the line reads each piece's own top (its art, at each sample), not its box's: a box over
  // a slab's clear top raised the fill over the art as a block of colour (Marylpole Mount Quarter 1200 block).
  const source = (deco, at, b, yOff) => {
    if (!cut) return lineSources.push({ x0: b.x0, x1: b.x1, y0: b.y0 + yOff, y1: b.y1 + yOff });
    const alpha = alphaOf(deco.sprite);
    for (let x = W; x <= W + extW + 0.5; x += BACKSTOP_STEP) {
      if (b.x0 > x || b.x1 < x) continue;
      for (let y = Math.floor(b.y0); y <= b.y1; y += 2) {
        if (!solidAt(deco, at, x, y, alpha)) continue;
        lineSources.push({ x0: x, x1: x, y0: y + yOff, y1: b.y1 + yOff });
        break;
      }
    }
    return 0;
  };
  for (const { layer, mg, lw, lh, all } of plans) {
    if (Math.abs(lw - W) > 1) continue;
    const yOff = mg ? 0 : H - lh;
    // A cut layer's own art stops at the end (END CUT): only its copies stand past it.
    if (!cutLayers.includes(layer.id)) for (const p of all) if ((!repair || p.kind === 'carry') && isGroundShape(p.deco) && p.box.x1 > W) source(p.deco, p.at, p.box, yOff);
    for (const d of out[layer.id] || []) {
      if (!isGroundShape(d)) continue;
      const at = mg ? { x: d.x - street.bounds.l, y: d.y - street.bounds.t } : { x: d.x, y: d.y };
      source(d, at, decoBox(d, at), yOff);
    }
  }
  let backstop = backstopLine(lineSources, W, extW, gy, groundTop);
  // BACKSTOP OPEN: none where the end itself is open under the line.
  let opened = false;
  if (open && backstop.length) {
    const own = plans.filter((p) => Math.abs(p.lw - W) <= 1).flatMap((p) => p.all.map((q) => ({ deco: q.deco, at: { x: q.at.x, y: q.at.y + (p.mg ? 0 : H - p.lh) } })));
    if (endSolidShare(own, W, H, backstop[0], alphaOf) < OPEN_END_SHARE) {
      backstop = [];
      opened = true;
    }
  }
  // For the hand pass: an end with no ground carried on at its walk line on any layer (a building,
  // a cliff, a cave mouth), and one with nothing at all (it keeps its v0.90.0 edge: usableStreetExt).
  const atWalk = layers.some((layer) => (out[layer.id] || []).some((d) => {
    const mg = layer.id === 'middleground';
    const lh = mg ? H : layer.h;
    const b = decoBox(d, mg ? { x: d.x - street.bounds.l, y: d.y - street.bounds.t } : { x: d.x, y: d.y });
    const lg = gy - (H - lh);
    return b.y0 <= lg + 40 && b.y1 >= lg - 40;
  }));
  if (!Object.keys(out).length) flags.push('fade-only');
  else if (!atWalk) flags.push('no-walk-ground');
  return {
    v: STREET_EXT_FORMAT,
    tsid: street.tsid,
    made: 'generated',
    builder: BUILDER_VERSION,
    ...(repair ? { repair: REPAIR_VERSION } : {}),
    ...(mend ? { mend: MEND_VERSION } : {}),
    ...(seam ? { seam: SEAM_VERSION } : {}),
    ...(cover ? { cover: COVER_ALPHA_VERSION } : {}),
    ...(opened ? { open: OPEN_END_VERSION } : {}),
    right: { w: extW, fade, groundTop, shift, dy, lifts: layerLifts, backstop, flags, layers: out, ...(cutLayers.length ? { cut: cutLayers.sort() } : {}) },
  };
}

/** The deco names the game can draw. */
export function availableDecos() {
  return new Set(JSON.parse(readFileSync(join(ROOT, 'public/assets/decos/manifest.json'), 'utf8')));
}

/** The file for one street: its hand override, else the generated extension; with the street file's hash. */
export function extensionFile(tsid, available = availableDecos(), repairs = readRepair(), cuts = readCut(), mends = readMend(), seams = readSeam(), covers = readCover(), opens = readOpen()) {
  const text = readFileSync(join(STREETS, `${tsid}.json`), 'utf8');
  const street = JSON.parse(text);
  const handPath = join(HAND, `${tsid}.json`);
  const ext = existsSync(handPath) ? { ...JSON.parse(readFileSync(handPath, 'utf8')), made: 'hand' } : buildExtension(street, { available, repair: repairs.has(tsid), cut: cuts.has(tsid), mend: mends.has(tsid), seam: seams.has(tsid), cover: covers.has(tsid), open: opens.has(tsid) });
  return `${JSON.stringify({ ...ext, street: hex8(text) })}\n`;
}

const indexPath = join(OUT, 'index.json');
const indexText = (tsids) => `${JSON.stringify({ v: STREET_EXT_FORMAT, streets: Object.fromEntries([...tsids].sort().map((t) => [t, 1])) }, null, 1)}\n`;

/** GATE (Austin 2026-12-03, v0.92.0): the edge sweep's verdict per street (tools/street-ext/gate.mjs). */
export const GATE_PATH = join(ROOT, 'tools/street-ext/gate.json');
export const readGate = () => (existsSync(GATE_PATH) ? JSON.parse(readFileSync(GATE_PATH, 'utf8')) : { streets: {} });
/** The 8 hex a gate record holds for the extension file it passed (any other bytes need the sweep again). */
export const fileHash = (text) => hex8(text);

/**
 * PURE (GATE): whether a street's extension ships: its file is the one the sweep passed (same bytes)
 * and the sweep found no new defect past its end at any of the gate's screens; a file with nothing to
 * draw (fade-only) never ships, nor a street on the veto list (`vetoed`, readVetoed).
 */
/**
 * EDGE REVIEW (lane edgeview, 2026-12-07): why a street keeps its old edge, for the solo edge review
 * (/play/?edgereview=1, js/edge-review-qa.js), which reads public/assets/edge-review.json. Players
 * never fetch it. PURE: '' when the street ships its extension.
 */
export const REVIEW_PATH = join(ROOT, 'public/assets/edge-review.json');
export function heldReason(gate, tsid, text, vetoed = new Set()) {
  if (vetoed.has(tsid)) return 'vetoed';
  const g = gate?.streets?.[tsid];
  if (!g || text == null) return 'not swept';
  if (g.pass !== true) return Array.isArray(g.fails) && g.fails.length ? `failed the edge sweep: ${g.fails.join(', ')}` : 'failed the edge sweep';
  if (g.file !== fileHash(text)) return 'changed since its sweep';
  return shipsExtension(gate, tsid, text, vetoed) ? '' : 'nothing to draw (fade-only)';
}
const reviewText = (vetoNotes, held) => `${JSON.stringify({
  about: 'The edge review\'s street-ext status (tools/street-ext/build.mjs, js/edge-review-qa.js): the vetoed streets with their notes and why every other unextended street keeps its old edge. QA only.',
  vetoed: vetoNotes,
  held: Object.fromEntries(Object.entries(held).sort(([a], [b]) => (a < b ? -1 : 1))),
}, null, 1)}\n`;

export function shipsExtension(gate, tsid, text, vetoed = new Set()) {
  if (vetoed.has(tsid)) return false;
  const g = gate?.streets?.[tsid];
  if (!g || g.pass !== true || g.file !== fileHash(text)) return false;
  const ext = JSON.parse(text);
  return Object.values(ext.right?.layers || {}).some((l) => Array.isArray(l) && l.length > 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/);
    return m ? [m[1], m[2] ?? true] : [a, true];
  }));
  const available = availableDecos();
  // --repair-list: the streets the gate failed get the REPAIR rules (their records name builder-5 bytes
  // that failed, so nothing that ships changes); each listed with the classes it failed.
  if (args['repair-list']) {
    const gate = readGate();
    const have = existsSync(REPAIR_PATH) ? JSON.parse(readFileSync(REPAIR_PATH, 'utf8')) : { streets: {} };
    const streets = { ...(have.streets || {}) };
    let added = 0;
    for (const [tsid, g] of Object.entries(gate.streets || {})) {
      if (g.pass !== false || tsid in streets || !existsSync(join(STREETS, `${tsid}.json`))) continue;
      if (Object.values(g.screens || {}).some((sc) => sc.missing)) continue;
      const street = JSON.parse(readFileSync(join(STREETS, `${tsid}.json`), 'utf8'));
      const { repair: _r, ...fixed } = buildExtension(street, { available, repair: true });
      if (JSON.stringify(fixed) === JSON.stringify(buildExtension(street, { available }))) continue;
      streets[tsid] = [...new Set((g.fails || []).map((f) => f.split(':')[1]))].sort().join(' ');
      added += 1;
    }
    const sorted = Object.fromEntries(Object.keys(streets).sort().map((t) => [t, streets[t]]));
    writeFileSync(REPAIR_PATH, `${JSON.stringify({ about: REPAIR_ABOUT, streets: sorted }, null, 1)}\n`);
    console.log(`street-ext: ${added} added to the repair list, ${Object.keys(sorted).length} listed`);
    process.exit(0);
  }
  // --cut-list (END CUT, #940): every street whose end shows, on a walking layer the street's size,
  // art the end hides (hiddenOverhang); written whole (a street that stops showing it leaves).
  if (args['cut-list']) {
    const streets = {};
    const index = JSON.parse(readFileSync(join(STREETS, 'index.json'), 'utf8')).streets || {};
    for (const tsid of Object.keys(index).sort()) {
      if (!existsSync(join(STREETS, `${tsid}.json`))) continue;
      const street = JSON.parse(readFileSync(join(STREETS, `${tsid}.json`), 'utf8'));
      if (!street.gradient) continue;
      const W = street.bounds.r - street.bounds.l;
      const hidden = new Set(Array.isArray(street.hiddenDecos) ? street.hiddenDecos : []);
      const found = [];
      for (const layer of street.layers || []) {
        const mg = layer.id === 'middleground';
        const lw = mg ? W : layer.w;
        if (!layerIsDrawn(layer) || !(Math.abs(lw - W) <= 1)) continue;
        const pieces = (layer.decos || []).map((deco, index) => ({ deco, index, at: mg ? { x: deco.x - street.bounds.l, y: deco.y - street.bounds.t } : { x: deco.x, y: deco.y } }))
          .filter((p) => available.has(p.deco.sprite) && !p.deco.hidden && !(p.deco.id && hidden.has(p.deco.id)) && !(mg && decoWhollyAboveTop(p.deco, street.bounds.t)));
        for (const p of pieces) p.box = decoBox(p.deco, p.at);
        const px = hiddenOverhang(pieces, lw);
        if (px) found.push(`${layer.id} ${px}`);
      }
      if (found.length) streets[tsid] = found.join(', ');
    }
    writeFileSync(CUT_PATH, `${JSON.stringify({ about: CUT_ABOUT, streets }, null, 1)}\n`);
    console.log(`street-ext: ${Object.keys(streets).length} streets on the cut list`);
    process.exit(0);
  }
  if (args.print && args.street) {
    const ext = JSON.parse(extensionFile(String(args.street), available));
    const counts = Object.fromEntries(Object.entries(ext.right.layers).map(([k, v]) => [k, v.length]));
    console.log(JSON.stringify({ tsid: ext.tsid, made: ext.made, flags: ext.right.flags, decos: counts }));
    process.exit(0);
  }
  // --all: every imported street, listed (a sweep's build, never committed: the gate decides what ships).
  const streetIndex = JSON.parse(readFileSync(join(STREETS, 'index.json'), 'utf8')).streets || {};
  const all = Object.keys(streetIndex).filter((t) => existsSync(join(STREETS, `${t}.json`)));
  const gate = readGate();
  const repairs = readRepair();
  const cuts = readCut();
  const mends = readMend();
  const seams = readSeam();
  const covers = readCover();
  const opens = readOpen();
  const vetoed = readVetoed();
  const hand = existsSync(HAND) ? readdirSync(HAND).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)) : [];
  const candidates = args.all ? all : [...new Set([...Object.keys(gate.streets || {}), ...hand])].filter((t) => existsSync(join(STREETS, `${t}.json`)));
  const listed = new Set();
  const held = {};
  const stale = [];
  if (!args.check) mkdirSync(OUT, { recursive: true });
  for (const tsid of candidates.sort()) {
    const want = extensionFile(tsid, available, repairs, cuts, mends, seams, covers, opens);
    if (!args.all && !shipsExtension(gate, tsid, want, vetoed)) {
      held[tsid] = heldReason(gate, tsid, want, vetoed);
      continue;
    }
    listed.add(tsid);
    const path = join(OUT, `${tsid}.json`);
    const have = existsSync(path) ? readFileSync(path, 'utf8') : null;
    if (have === want) continue;
    if (args.check) stale.push(tsid);
    else writeFileSync(path, want);
  }
  // Files for streets no longer listed are stale too.
  const files = existsSync(OUT) ? readdirSync(OUT).filter((f) => f.endsWith('.json') && f !== 'index.json').map((f) => f.slice(0, -5)) : [];
  for (const t of files) {
    if (listed.has(t)) continue;
    if (args.check) stale.push(`${t} (not shipped)`);
    else unlinkSync(join(OUT, `${t}.json`));
  }
  const idx = indexText(listed);
  if ((existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : '') !== idx) {
    if (args.check) stale.push('index.json');
    else writeFileSync(indexPath, idx);
  }
  // EDGE REVIEW: every street not shipped and why (not for an --all sweep build).
  if (!args.all) {
    for (const t of all) if (!listed.has(t) && !held[t]) held[t] = heldReason(gate, t, null, vetoed);
    const notes = existsSync(VETO_PATH) ? JSON.parse(readFileSync(VETO_PATH, 'utf8')).streets || {} : {};
    const review = reviewText(notes, held);
    if ((existsSync(REVIEW_PATH) ? readFileSync(REVIEW_PATH, 'utf8') : '') !== review) {
      if (args.check) stale.push('edge-review.json');
      else writeFileSync(REVIEW_PATH, review);
    }
  }
  if (args.check) {
    if (stale.length) {
      console.error(`street-ext: stale: ${stale.join(', ')} (run node tools/street-ext/build.mjs)`);
      process.exit(1);
    }
    console.log(`street-ext: ${listed.size} current`);
  } else {
    console.log(`street-ext: ${listed.size} streets ${args.all ? 'built (all, for a sweep)' : 'shipped (passed the gate)'}`);
  }
}
