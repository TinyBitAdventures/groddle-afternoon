/**
 * Arranging the things set down in your own room (an Icon, a Garden Gnome: features' homePlacedThings,
 * #1074) with Nudgery II and III, as pieces of furniture are (ours: report #1538, Austin 2026-12-18:
 * "it is a PAIN to line those guys up because they can only be placed and picked up"). PURE: no Pixi, no
 * DOM; features/homes-feature.js wires it into Decorate.
 *
 * A thing rests on what is under it (the floor, a table top, a shelf), as a stack does, so it moves only
 * along: Nudgery II nudges it left and right and lines it up with the grid and guides as it is dragged;
 * Nudgery III picks several (Shift-click, or a box), moves them together, spaces them evenly and lines
 * them up on one surface. Where a thing may rest never changes: every spot comes from the room's own
 * rule (`restAt(x, y, thing)`: the room's stackSpotAt, world px, returning { x, y, on } or null; a Note Pole stands
 * on the floor's four lines only). A nudge or a
 * group's arranging keeps each thing on the surface it stands on; all of them move or none does.
 *
 * Things here are { key, x, y, on, w } in world px (x the centre, y the line it rests on, w its width).
 */

import { STEWARD_TOOLS_TEXT } from './home-steward.js?v=ddf563a5';

/** A thing set down this far above its own line comes back to rest on it (the room rule takes a point above). */
export const REST_PROBE = 1;

export const THINGS_TEXT = Object.freeze({
  edge: 'It stops at the edge of what it stands on.',
  axis: 'It stands on what is under it. Drag it to move it up or down.',
  lineNone: "They can't all stand on that line.",
  shared: 'Anyone can take this from the floor, so it only moves when you drag it. Flip it or lean it to keep it as your decor, then nudge it.',
  behind: 'Click it again for the piece behind it.',
});

const sameOn = (a, b) => (a ?? null) === (b ?? null);

/** Where `t` would rest with its centre at `x`, on its own line (or the first one under it). */
function restFor(t, x, restAt) {
  const r = restAt(x, t.y - REST_PROBE, t);
  return r ? { x: Math.round(r.x), y: Math.round(r.y), on: r.on ?? null } : null;
}

/** Whether a spot keeps `t` exactly where it was asked to be, on the line it stands on. */
function keepsLine(t, want, r) {
  return Boolean(r) && r.x === want && r.y === Math.round(t.y) && sameOn(r.on, t.on);
}

/**
 * Slide every thing in `things` along by `dx` px, each keeping the line it stands on: all or nothing.
 * Returns { ok, moves: [{ key, x, y, on, dx }] } or { ok: false, reason: 'edge', msg }.
 */
export function slideThings(things, dx, restAt) {
  const d = Math.round(Number(dx) || 0);
  const list = (things || []).filter(Boolean);
  if (!list.length) return { ok: false, reason: 'none' };
  if (!d) return { ok: true, moves: [] };
  const moves = [];
  for (const t of list) {
    const want = Math.round(t.x) + d;
    const r = restFor(t, want, restAt);
    if (!keepsLine(t, want, r)) return { ok: false, reason: 'edge', msg: list.length > 1 ? STEWARD_TOOLS_TEXT.blocked : THINGS_TEXT.edge };
    moves.push({ key: t.key, x: r.x, y: r.y, on: r.on, dx: d });
  }
  return { ok: true, moves };
}

/**
 * The most of `dx` the things can slide together (a nudge or drag that runs into an edge stops there):
 * whole pixels, never past what fitted. Returns slideThings' answer with the `dx` used.
 */
export function fitThingsDelta(things, dx, restAt) {
  const d = Math.round(Number(dx) || 0);
  const full = slideThings(things, d, restAt);
  if (full.ok || full.reason !== 'edge') return { ...full, dx: full.ok ? d : 0 };
  const sign = Math.sign(d);
  let lo = 0;
  let hi = Math.abs(d);
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (slideThings(things, sign * mid, restAt).ok) lo = mid;
    else hi = mid;
  }
  if (!lo) return { ...full, dx: 0 };
  return { ...slideThings(things, sign * lo, restAt), dx: sign * lo };
}

/**
 * Move the things together by (dx, dy) as a drag does: each comes to rest where it is let go (another
 * surface if it is over one), keeping its place along beside the others. A thing with nowhere to rest
 * stops them all. Returns { ok, moves }.
 */
export function dropThingsBy(things, dx, dy, restAt) {
  const ddx = Math.round(Number(dx) || 0);
  const ddy = Math.round(Number(dy) || 0);
  const list = (things || []).filter(Boolean);
  if (!list.length) return { ok: false, reason: 'none' };
  const moves = [];
  for (const t of list) {
    const r = restAt(Math.round(t.x) + ddx, Math.round(t.y) + ddy - REST_PROBE, t);
    if (!r) return { ok: false, reason: 'blocked', msg: STEWARD_TOOLS_TEXT.blocked };
    moves.push({ key: t.key, x: Math.round(r.x), y: Math.round(r.y), on: r.on ?? null, dx: Math.round(r.x) - Math.round(t.x) });
  }
  return { ok: true, moves };
}

/**
 * Space the things evenly (three or more): the outer two stay, the ones between spread out so the gaps
 * between them are equal (their centres, when they would overlap), each on its own line. All or nothing.
 */
export function spaceThingsEvenly(things, restAt) {
  const list = (things || []).filter(Boolean).slice().sort((a, b) => a.x - b.x || String(a.key).localeCompare(String(b.key)));
  if (list.length < 3) return { ok: false, reason: 'few', msg: STEWARD_TOOLS_TEXT.fewToSpace };
  const widths = list.map((t) => Math.max(0, Number(t.w) || 0));
  const first = list[0];
  const last = list[list.length - 1];
  const left = first.x - widths[0] / 2;
  const span = last.x + widths[widths.length - 1] / 2 - left;
  const gap = (span - widths.reduce((s, w) => s + w, 0)) / (list.length - 1);
  const xs = [];
  if (gap >= 0) {
    let at = left;
    for (const w of widths) {
      xs.push(Math.round(at + w / 2));
      at += w + gap;
    }
  } else {
    for (let i = 0; i < list.length; i++) xs.push(Math.round(first.x + ((last.x - first.x) * i) / (list.length - 1)));
  }
  xs[0] = Math.round(first.x);
  xs[xs.length - 1] = Math.round(last.x);
  const moves = [];
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (xs[i] === Math.round(t.x)) continue;
    const r = restFor(t, xs[i], restAt);
    if (!keepsLine(t, xs[i], r)) return { ok: false, reason: 'blocked', msg: STEWARD_TOOLS_TEXT.blocked };
    moves.push({ key: t.key, x: r.x, y: r.y, on: r.on, dx: r.x - Math.round(t.x) });
  }
  if (!moves.length) return { ok: false, reason: 'same', msg: STEWARD_TOOLS_TEXT.alreadySpaced };
  return { ok: true, moves };
}

/**
 * Line the things up on the line `anchorKey` (the first picked) stands on: each stays where it is
 * along and comes to rest on that line, which must be under it there (a shelf too short for one
 * refuses them all). Returns { ok, moves }.
 */
export function lineUpThings(things, anchorKey, restAt) {
  const list = (things || []).filter(Boolean);
  const anchor = list.find((t) => t.key === anchorKey);
  if (!anchor || list.length < 2) return { ok: false, reason: 'few' };
  const y = Math.round(anchor.y);
  const moves = [];
  for (const t of list) {
    if (t === anchor || (Math.round(t.y) === y && sameOn(t.on, anchor.on))) continue;
    const r = restAt(Math.round(t.x), y - REST_PROBE, t);
    if (!r || Math.round(r.x) !== Math.round(t.x) || Math.round(r.y) !== y) return { ok: false, reason: 'blocked', msg: THINGS_TEXT.lineNone };
    moves.push({ key: t.key, x: Math.round(r.x), y: Math.round(r.y), on: r.on ?? null, dx: 0 });
  }
  if (!moves.length) return { ok: false, reason: 'same', msg: STEWARD_TOOLS_TEXT.alreadyLined };
  return { ok: true, moves };
}

/** A thing's box for the guides (home-arrange.js alignGuide's shape) from a world box { x, y, w, h }, less (x0, y0). */
export function thingGuideBox(box, x0 = 0, y0 = 0) {
  const l = box.x - x0;
  const t = box.y - y0;
  return { l, c: l + box.w / 2, r: l + box.w, t, b: t + box.h, m: t + box.h / 2 };
}

/** The things a dragged box (any two corners, world px) touches: their keys, in the order given. */
export function thingsInBox(list, a, b) {
  const l = Math.min(a.x, b.x);
  const r = Math.max(a.x, b.x);
  const t = Math.min(a.y, b.y);
  const bt = Math.max(a.y, b.y);
  return (list || []).filter((it) => {
    const k = it.box;
    return k && k.x <= r && k.x + k.w >= l && k.y <= bt && k.y + k.h >= t;
  }).map((it) => it.key);
}
