/**
 * Arranging a room or a yard, finely (Austin 2026-12-12: the simplified Nudgery plan). PURE: no
 * Pixi, no DOM; features/homes-feature.js draws and wires it.
 *
 * Free for everyone (no skill):
 *  - undo and redo of the last ARRANGE_HISTORY_LIMIT moves in Decorate and Cultivate. An entry keeps,
 *    for each row a move changed, the fields it had before and after (position, flip, layer), so an
 *    undo puts back exactly what the move changed and nothing else; it is saved as a move is.
 *  - the position readout: where the selected piece stands and how high it sits.
 *
 * With Nudgery II, Fine Touch (js/nudgery.js):
 *  - the placement grid (GRID_SIZES): pieces snap to it as they are dragged;
 *  - alignment guides: a piece whose bottom, centre or edge comes within GUIDE_SNAP px of another's
 *    lines up with it, and a thin line shows (alignGuide, cultivationGuide);
 *  - nudging: the arrows move the selected piece 1 px, Shift a grid step (NUDGE_FAST with no grid);
 *  - swapping two pieces of the same kind (swapFurniture, swapCultivations).
 * Where things may go never changes: every result still goes through the placement rules
 * (home-decor.js snapPlacement, home-cultivation.js placementCheck), and a nudge or swap they
 * refuse is refused with their usual words.
 *
 * All of it is ours: Glitch's HandOfDecorator and CultManager had no grid, guides, undo or nudge
 * keys (inventions entry nudgery-2-fine-touch).
 */

import { FLOOR_DEPTH_BANDS, INTERIOR, furnitureDef, furnitureSize, moveFurniture, placedItem, placementRoom, renderOrder, standingSets } from './home-decor.js?v=a0946168';
import { balconySpotAt, cultivationDef, footprint, isBalcony, isModelYard, modelSpotAt, placementCheck } from './home-cultivation.js?v=4db3a3ac';
import { isYardPiece } from './home-campfire.js?v=70227af3';
import { isSdbClass } from './home-storage.js?v=a4a269bf';
import { NUDGERY_1, NUDGERY_2, hasFineTouch } from './nudgery.js?v=a3bb1e8a';
import { hallClearPiece } from './group-hall-social.js?v=e257952f';

/** How many moves undo remembers. */
export const ARRANGE_HISTORY_LIMIT = 20;
/** Nudges of one piece this close together (ms) are one move to undo. */
export const NUDGE_MERGE_MS = 1200;
/** The grid's three sizes (room px). */
export const GRID_SIZES = Object.freeze({ fine: 10, medium: 25, coarse: 50 });
export const GRID_ORDER = Object.freeze(['fine', 'medium', 'coarse']);
export const GRID_LABELS = Object.freeze({ fine: 'Fine', medium: 'Medium', coarse: 'Coarse' });
/** Shift+arrow with the grid off. */
export const NUDGE_FAST = 10;
/** How close (room px) an edge, centre or bottom comes before it lines up. */
export const GUIDE_SNAP = 6;
/** The preferences' localStorage key; js/synced-prefs.js copies it into the character save. */
export const ARRANGE_PREFS_KEY = 'groddle.arrange';
/** Fields of a placed piece a move, flip, layer change, foreground toggle, or (Nudgery III) tilt may touch (`builtInShelf`: on a Fen apartment's own shelf). */
export const FURNITURE_FIELDS = Object.freeze(['x', 'y', 'on', 'plat', 'yard', 'facingRight', 'z', 'sink', 'tilt', 'fg', 'over', 'builtInShelf', 'plate']);
/** Fields of a cultivation a nudge or swap touches. */
export const CULTIVATION_FIELDS = Object.freeze(['rx']);
/** Fields of a stack resting in a room that a moved piece carries. */
export const STACK_FIELDS = Object.freeze(['x', 'y', 'on']);

export const ARRANGE_TEXT = Object.freeze({
  undo: 'Undo',
  redo: 'Redo',
  undoTip: 'Undo the last move (Ctrl+Z)',
  redoTip: 'Redo it (Ctrl+Shift+Z)',
  nothingToUndo: 'Nothing to undo.',
  nothingToRedo: 'Nothing to redo.',
  undone: 'Undone.',
  redone: 'Redone.',
  gone: 'That piece is not here any more.',
  blocked: "That can't go back now: something else is in the way.",
  grid: 'Grid',
  gridTip: 'Show a placement grid; pieces snap to it (Shift+G)',
  gridSize: 'Grid size',
  guides: 'Guides',
  guidesTip: 'Line pieces up with each other as you drag (hold Alt to place freely)',
  nudgePad: 'Nudge',
  nudgeLeft: 'Nudge left',
  nudgeRight: 'Nudge right',
  nudgeUp: 'Nudge up',
  nudgeDown: 'Nudge down',
  swapHint: 'Let go to swap places',
  swapped: (a, b) => `The ${a} and the ${b} swapped places.`,
  swapKind: 'Only two pieces of the same kind swap places.',
  swapDoor: 'A Door stays on its own floor line.',
  swapYard: 'A piece out in the yard does not swap places.',
  needsNudgery: 'Swapping cultivated things takes Nudgery II.',
  // Austin 2026-12-30: said when a display box lands exactly over another (boxHidden).
  boxBehind: 'Another box is behind this one.',
  boxInFront: 'This box is behind another one.',
});

/* ------------------------------------------------------------------ preferences */

/** The grid ('off' or a GRID_SIZES name) and guides (on or off), cleaned. */
export function normalizeArrangePrefs(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    grid: GRID_ORDER.includes(r.grid) ? r.grid : 'off',
    lastGrid: GRID_ORDER.includes(r.lastGrid) ? r.lastGrid : GRID_ORDER.includes(r.grid) ? r.grid : 'medium',
    guides: r.guides !== false,
  };
}

/**
 * This device's storage for the preferences (localStorage), or null where the page has none or refuses it.
 * The one place the arrange tools touch localStorage (tests/save-store.test.js ALLOWED); the choice follows
 * the character through js/synced-prefs.js.
 */
export function arrangeStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadArrangePrefs(storage = null) {
  try {
    return normalizeArrangePrefs(JSON.parse(storage?.getItem?.(ARRANGE_PREFS_KEY) || '{}'));
  } catch {
    return normalizeArrangePrefs({});
  }
}

export function saveArrangePrefs(storage, prefs) {
  const clean = normalizeArrangePrefs(prefs);
  try {
    storage?.setItem?.(ARRANGE_PREFS_KEY, JSON.stringify(clean));
  } catch {
    /* private mode: kept for this visit only */
  }
  return clean;
}

/** Shift+G and the grid button: off -> the size used last, on -> off. */
export function toggleGrid(prefs) {
  const p = normalizeArrangePrefs(prefs);
  return p.grid === 'off' ? { ...p, grid: p.lastGrid } : { ...p, grid: 'off', lastGrid: p.grid };
}

/** The size button: fine -> medium -> coarse -> fine (turns the grid on). */
export function nextGridSize(prefs) {
  const p = normalizeArrangePrefs(prefs);
  const at = GRID_ORDER.indexOf(p.grid === 'off' ? p.lastGrid : p.grid);
  const grid = GRID_ORDER[(at + 1) % GRID_ORDER.length];
  return { ...p, grid, lastGrid: grid };
}

/** The grid step in px, or 0 when it is off. */
export function gridStep(prefs) {
  return GRID_SIZES[normalizeArrangePrefs(prefs).grid] || 0;
}

/* ------------------------------------------------------------------ grid */

/** `v` snapped to the nearest line of a grid `step` px apart from `origin`. */
export function snapToGrid(v, step, origin = 0) {
  const n = Number(v);
  if (!(step > 0) || !Number.isFinite(n)) return n;
  return Math.round((n - origin) / step) * step + origin;
}

/** The grid's lines between `from` and `to` (inclusive), `step` apart from `origin`. */
export function gridLines(from, to, step, origin = 0) {
  if (!(step > 0) || !(to >= from)) return [];
  const out = [];
  for (let v = Math.ceil((from - origin) / step) * step + origin; v <= to && out.length < 2000; v += step) out.push(v);
  return out;
}

/** Where a wall piece's height is counted from: the lowest its foot may hang (home-decor.js snapPlacement). */
export const WALL_BASE_Y = INTERIOR.floorY - INTERIOR.wallMarginBottom;

/**
 * A carried piece's spot (room x, y: its foot) on the grid: x from the room's left wall
 * (placementRoom start), and a wall piece's y up from WALL_BASE_Y. A floor piece keeps its y (it
 * stands on a plat, which the grid never moves).
 */
export function gridFurnitureSpot(state, classTsid, spot, step) {
  if (!(step > 0) || !spot) return spot;
  const room = placementRoom(state, spot?.bogStyle || null, spot);
  const out = { ...spot, x: snapToGrid(spot.x, step, room.start) };
  if (furnitureDef(classTsid)?.slot === 'wall' && Number.isFinite(Number(spot.y))) {
    const wallBaseY = room.pod && Number.isFinite(room.floorY) ? room.floorY - INTERIOR.wallMarginBottom : WALL_BASE_Y;
    out.y = snapToGrid(spot.y, step, wallBaseY);
  }
  return out;
}

/* ------------------------------------------------------------------ guides */

/** A placed piece's box in room px: { l, c, r, t, b } (b is its foot; a ceiling piece hangs from t). */
export function pieceBox(row, size = null) {
  const { w, h } = size || furnitureSize(row.classTsid, row.upgradeId);
  const top = row.slot === 'ceiling' ? row.y : row.y - h;
  return { l: row.x - w / 2, c: row.x, r: row.x + w / 2, t: top, b: top + h, m: top + h / 2 };
}

/** How far (room px) a box may stick out past the one over it and still count as hidden behind it. */
export const BOX_HIDDEN_PX = 6;

/**
 * PURE (Austin 2026-12-30, a player's box "went poof"): whether a Storage Display Box in `ids` (the pieces
 * just set down) now covers another box, or is covered by one: { id, other, behind } with `behind` true when
 * the box set down is the hidden one, else null. Nothing is lost either way: a second click picks the one
 * behind. Glitch let two overlap without a word too.
 */
export function boxHidden(state, ids = []) {
  const boxes = renderOrder(state).filter((row) => isSdbClass(row.classTsid) && !isYardPiece(row));
  const covers = (front, back) => front.l - BOX_HIDDEN_PX <= back.l && front.r + BOX_HIDDEN_PX >= back.r && front.t - BOX_HIDDEN_PX <= back.t && front.b + BOX_HIDDEN_PX >= back.b;
  for (const id of ids) {
    const at = boxes.findIndex((row) => row.id === id);
    if (at < 0) continue;
    const mine = pieceBox(boxes[at]);
    for (let i = boxes.length - 1; i >= 0; i--) {
      if (i === at || ids.includes(boxes[i].id)) continue;
      const behind = i > at;
      const box = pieceBox(boxes[i]);
      if (behind ? covers(box, mine) : covers(mine, box)) return { id, other: boxes[i].id, behind };
    }
  }
  return null;
}

/**
 * Alignment guides for a carried piece (`box`: pieceBox of it where it would go) against the room's
 * other pieces (`others`: their boxes). In x its left edge, centre and right edge each against the
 * others' left, centre and right; in y (only when `yFree`: a wall piece) its bottom, middle and top
 * against theirs (including stacking flush above or beneath another piece). The nearest within `snap`
 * px wins on each axis. Returns { dx, dy, lines }, where each line is { axis: 'x'|'y', at, from, to,
 * kind } in room px (a vertical line at x = at, from y to y).
 */
export function alignGuide(box, others = [], { yFree = false, snap = GUIDE_SNAP } = {}) {
  let bestX = null;
  let bestY = null;
  for (const o of others) {
    for (const [mine, kind] of [[box.l, 'left'], [box.c, 'centre'], [box.r, 'right']]) {
      for (const theirs of [o.l, o.c, o.r]) {
        const d = theirs - mine;
        if (Math.abs(d) <= snap && (!bestX || Math.abs(d) < Math.abs(bestX.d))) bestX = { d, at: theirs, kind, o };
      }
    }
    if (!yFree) continue;
    for (const [mine, kind, theirs] of [
      [box.b, 'bottom', o.b],
      [box.m, 'middle', o.m],
      [box.b, 'bottom', o.t],
      [box.t, 'top', o.b],
      [box.t, 'top', o.t],
    ]) {
      const d = theirs - mine;
      if (Math.abs(d) <= snap && (!bestY || Math.abs(d) < Math.abs(bestY.d))) bestY = { d, at: theirs, kind, o };
    }
  }
  const dx = bestX ? bestX.d : 0;
  const dy = bestY ? bestY.d : 0;
  const lines = [];
  if (bestX) lines.push({ axis: 'x', at: bestX.at, from: Math.min(box.t + dy, bestX.o.t), to: Math.max(box.b + dy, bestX.o.b), kind: bestX.kind });
  if (bestY) lines.push({ axis: 'y', at: bestY.at, from: Math.min(box.l + dx, bestY.o.l), to: Math.max(box.r + dx, bestY.o.r), kind: bestY.kind });
  return { dx, dy, lines };
}

/**
 * Guides along a yard (one axis): a carried cultivation `half` px wide each side at `rx` against the
 * others (`[{ rx, half }]`): centre on centre, or its edge touching theirs (the closest two may stand,
 * placementCheck's rule). Returns { rx, line } (line: { at, kind } in rx, null when none is near).
 */
export function cultivationGuide(rx, half, others = [], { snap = GUIDE_SNAP } = {}) {
  let best = null;
  for (const o of others) {
    for (const [at, kind, line] of [[o.rx, 'centre', o.rx], [o.rx + o.half + half, 'edge', o.rx + o.half], [o.rx - o.half - half, 'edge', o.rx - o.half]]) {
      const d = at - rx;
      if (Math.abs(d) <= snap && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, at, kind, line };
    }
  }
  return best ? { rx: best.at, line: { at: best.line, kind: best.kind } } : { rx, line: null };
}

/* ------------------------------------------------------------------ nudging */

/** How far one nudge goes: 1 px, or with Shift a grid step (NUDGE_FAST with the grid off). */
export function nudgeDistance(fast, prefs) {
  return fast ? gridStep(prefs) || NUDGE_FAST : 1;
}

/**
 * Where a nudge asks a placed piece to go (room px): x along, and a wall piece's y up or down; a
 * floor piece keeps its plat, a ceiling piece its line. Null when the nudge cannot move it that way
 * (a floor piece nudged up or down).
 */
export function furnitureNudgeTarget(row, [dx, dy], dist) {
  if (!row) return null;
  if (dy && !dx) {
    if (row.slot !== 'wall') return null;
    return { x: row.x, y: row.y + dy * dist };
  }
  const at = { x: row.x + dx * dist };
  if (row.plat) at.plat = row.plat;
  if (row.slot === 'wall') at.y = row.y;
  return at;
}

/**
 * Nudge a placed piece: moveFurniture (snapPlacement's rules) to the nudged spot. Refused when it
 * would not move at all (against a wall, or a floor piece nudged up), with { ok: false, reason: 'edge' }.
 * #1559: in a group hall's rooms (place 'hall' or 'library') it keeps off their doors by the same rule as
 * a drag and a load (group-hall-social.js hallClearPiece), passing a door the way it was nudged when the
 * piece fits beyond it, else stopping short of it.
 */
export function nudgeFurniture(state, id, dir, dist, opts = null) {
  const row = placedItem(state, id);
  if (!row) return { ok: false, reason: 'missing' };
  const at = furnitureNudgeTarget(row, dir, dist);
  if (!at) return { ok: false, reason: 'axis' };
  if (opts?.bogStyle) at.bogStyle = opts.bogStyle;
  const was = { x: row.x, y: row.y };
  const res = moveFurniture(state, id, at);
  if (!res.ok) return res;
  if (state?.place === 'hall' || state?.place === 'library') {
    const dx = Number(dir?.[0]) || 0;
    hallClearPiece(state, id, dx < 0 ? 'left' : dx > 0 ? 'right' : 'near');
  }
  if (row.x === was.x && row.y === was.y) return { ok: false, reason: 'edge' };
  return { ok: true, item: row, dx: row.x - was.x, dy: row.y - was.y };
}

/* ------------------------------------------------------------------ depth */

/**
 * #1564 (a button for what a drag already does, HandOfDecorator.as 1118-1127): the depth a placed
 * floor piece would step to, `step` -1 toward the back wall or 1 toward the viewer, through the plats its
 * placement_set allows (standingSets, back to front). Null when it cannot step that way (the last plat
 * that way, a piece resting on another, a wall or ceiling piece, or one with a single plat).
 */
export function furnitureDepthTarget(row, step) {
  if (!row || row.on != null || !row.plat || (row.slot && row.slot !== 'floor' && row.slot !== 'rug')) return null;
  const sets = standingSets(row.classTsid);
  const order = FLOOR_DEPTH_BANDS.filter((set) => sets.includes(set));
  const i = order.indexOf(row.plat);
  if (i < 0 || order.length < 2) return null;
  const next = order[i + Math.sign(Number(step) || 0)];
  return next && next !== row.plat ? next : null;
}

/**
 * #1564: step a placed piece one depth toward the wall (`step` -1) or toward the viewer (1), where it
 * stands along the room, by moveFurniture (snapPlacement's rules, what rides on it with it): the move a drag
 * to that depth makes. Refused with { ok: false, reason: 'edge' } at the last depth that way.
 */
export function furnitureDepthStep(state, id, step) {
  const row = placedItem(state, id);
  if (!row) return { ok: false, reason: 'missing' };
  const plat = furnitureDepthTarget(row, step);
  if (!plat) return { ok: false, reason: 'edge' };
  // #1484: a piece drawn in the foreground keeps the front plat; stepped back, it leaves it.
  const res = moveFurniture(state, id, { x: row.x, plat, ...(plat !== 'front' ? { fg: false } : {}) });
  if (!res.ok) return res;
  if (plat !== 'front') delete row.fg;
  return { ok: true, item: row, plat };
}

/* ------------------------------------------------------------------ swapping */

/** What a piece swaps with: the same slot, a tabletop piece with a tabletop piece. */
export function swapKind(row) {
  const def = furnitureDef(row?.classTsid);
  if (!def) return '';
  return def.tabletop ? 'tabletop' : row.slot || def.slot;
}

/** Why two placed pieces can't swap, or '' when they can. */
export function furnitureSwapRefusal(a, b, { doorClass = 'furniture_door' } = {}) {
  if (!a || !b || a.id === b.id) return ARRANGE_TEXT.swapKind;
  if (a.classTsid === doorClass || b.classTsid === doorClass) return ARRANGE_TEXT.swapDoor;
  if (isYardPiece(a) || isYardPiece(b)) return ARRANGE_TEXT.swapYard;
  if (swapKind(a) !== swapKind(b)) return ARRANGE_TEXT.swapKind;
  return '';
}

/**
 * Swap two placed pieces of the same kind: each goes where the other stood (its x, its plat or wall
 * height), through moveFurniture, so each still keeps to the room's rules (a wide piece stops at the
 * wall). What rests on each goes with it. Returns { ok, moves: [{ id, dx, dy }] } or a refusal.
 */
export function swapFurniture(state, aId, bId, opts = {}) {
  const a = placedItem(state, aId);
  const b = placedItem(state, bId);
  const no = furnitureSwapRefusal(a, b, opts);
  if (no) return { ok: false, reason: 'kind', msg: no };
  const spot = (row) => ({ x: row.x, y: row.y, ...(row.plat ? { plat: row.plat } : {}) });
  const sa = spot(a);
  const sb = spot(b);
  const before = [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
  // B first, out of A's way, so A's tabletop host search never finds B where A is going.
  const rb = moveFurniture(state, b.id, sa);
  if (!rb.ok) return rb;
  const ra = moveFurniture(state, a.id, sb);
  if (!ra.ok) {
    moveFurniture(state, b.id, sb);
    return ra;
  }
  return {
    ok: true,
    moves: [
      { id: a.id, dx: a.x - before[0].x, dy: a.y - before[0].y },
      { id: b.id, dx: b.x - before[1].x, dy: b.y - before[1].y },
    ],
  };
}

/**
 * Swap two cultivations: each takes the other's place along the yard, if both still fit there by
 * placementCheck (a wide garden may not fit a Patch's place: refused with its usual words, and
 * nothing moves). Needs Nudgery I (to move them at all) and Nudgery II on streets and yards; on an
 * apartment balcony (2 fixed spots, #1359) swapping is free for everyone. In a full yard, where a
 * nudge finds no room, a swap needs none.
 */
export function swapCultivations(state, aId, bId, learnedSkills = [], { machines = [] } = {}) {
  const learned = Array.isArray(learnedSkills) ? learnedSkills : [];
  if (!isBalcony(state)) {
    if (!learned.includes(NUDGERY_1)) return { ok: false, reason: 'skill', msg: 'Nudging cultivated things takes the Nudgery skill.' };
    if (!hasFineTouch(learned)) return { ok: false, reason: 'skill', msg: ARRANGE_TEXT.needsNudgery };
  }
  const items = Array.isArray(state?.items) ? state.items : [];
  const a = items.find((row) => row.id === Number(aId));
  const b = items.find((row) => row.id === Number(bId));
  if (!a || !b || a === b) return { ok: false, reason: 'missing' };
  const ra = a.rx;
  const rb = b.rx;
  a.rx = rb;
  b.rx = ra;
  for (const row of [a, b]) {
    const fit = placementCheck(state, row.protoClass, row.rx, row.id, { machines });
    if (!fit.ok) {
      a.rx = ra;
      b.rx = rb;
      return fit;
    }
  }
  return { ok: true, items: [a, b], labels: [cultivationDef(a.protoClass)?.label || '', cultivationDef(b.protoClass)?.label || ''] };
}

/** The cultivation whose footprint (or fixed spot) is under rx (other than `excludeId`), or null. */
export function cultivationUnder(state, rx, excludeId = null, y = null) {
  const items = Array.isArray(state?.items) ? state.items : [];
  if (isBalcony(state)) {
    const spot = balconySpotAt(rx);
    if (!spot) return null;
    return items.find((row) => row.id !== excludeId && row.rx === spot.x) || null;
  }
  // A model home's spots are fixed too, each with its own ground: `y` tells the roof's beds from the yard under them.
  if (isModelYard(state)) {
    const spot = modelSpotAt(state, rx, y);
    return (spot && items.find((row) => row.id !== excludeId && row.rx === spot.x)) || null;
  }
  let best = null;
  for (const row of items) {
    if (row.id === excludeId) continue;
    const d = Math.abs(row.rx - rx);
    if (d <= footprint(row.protoClass) && (!best || d < best.d)) best = { row, d };
  }
  return best?.row || null;
}

/**
 * The placed piece a carried one would swap with, let go at room point `p`: the front-most other
 * piece of the same kind whose middle half (in x) is under the point, and whose box holds it in y.
 * `boxes`: [{ row, box }] front-most first.
 */
export function swapTargetAt(carried, p, boxes = []) {
  if (!carried || !p) return null;
  const kind = swapKind(carried);
  for (const { row, box } of boxes) {
    if (row.id === carried.id || swapKind(row) !== kind) continue;
    const quarter = (box.r - box.l) / 4;
    if (p.x >= box.l + quarter && p.x <= box.r - quarter && p.y >= box.t && p.y <= box.b) return row;
  }
  return null;
}

/* ------------------------------------------------------------------ history */

/** Copy `fields` of a row (an absent field stays absent, so an undo can take it away again). */
export function pickFields(row, fields) {
  const out = {};
  for (const f of fields) if (row && Object.prototype.hasOwnProperty.call(row, f) && row[f] !== undefined) out[f] = row[f];
  return out;
}

/** { [key]: fields } for every row of `rows`, keyed by `keyOf(row)`. */
export function snapshotRows(rows = [], fields, keyOf = (row) => row.id) {
  const out = {};
  for (const row of Array.isArray(rows) ? rows : []) {
    const k = keyOf(row);
    if (k != null) out[k] = pickFields(row, fields);
  }
  return out;
}

const same = (a = {}, b = {}) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if (a[k] !== b[k]) return false;
  return true;
};

/** Only the rows whose fields changed between two snapshots: { before, after }, or null when none did. */
export function diffSnapshots(before = {}, after = {}) {
  const b = {};
  const a = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (!(k in before) || !(k in after)) continue;
    if (same(before[k], after[k])) continue;
    b[k] = before[k];
    a[k] = after[k];
  }
  return Object.keys(b).length ? { before: b, after: a } : null;
}

/**
 * Put a snapshot's fields back on `rows` (matched by `keyOf`): each named field set, each of
 * `fields` the snapshot lacks taken away. Returns how many rows it found; rows gone are skipped.
 */
export function applySnapshot(rows = [], snap = {}, fields, keyOf = (row) => row.id) {
  let found = 0;
  const byKey = new Map((Array.isArray(rows) ? rows : []).map((row) => [String(keyOf(row)), row]));
  for (const [k, vals] of Object.entries(snap || {})) {
    const row = byKey.get(String(k));
    if (!row) continue;
    found += 1;
    for (const f of fields) {
      if (Object.prototype.hasOwnProperty.call(vals, f)) row[f] = vals[f];
      else delete row[f];
    }
  }
  return found;
}

/**
 * The undo list: the last `limit` moves, newest last, and what was undone (to redo). A new move
 * forgets what could be redone. `entry`: { scope, kind, parts: { <name>: { before, after } }, key? };
 * with `key` and `now`, a move with the same key within NUDGE_MERGE_MS of the last joins it (a run
 * of nudges is one undo), keeping the first before and the newest after.
 */
export function createArrangeHistory({ limit = ARRANGE_HISTORY_LIMIT } = {}) {
  let done = [];
  let undone = [];
  return {
    get size() {
      return done.length;
    },
    get redoSize() {
      return undone.length;
    },
    canUndo(scope = undefined) {
      const last = done.at(-1);
      return Boolean(last) && (scope === undefined || last.scope === scope);
    },
    canRedo(scope = undefined) {
      const last = undone.at(-1);
      return Boolean(last) && (scope === undefined || last.scope === scope);
    },
    record(entry, { now = Date.now() } = {}) {
      if (!entry?.parts || !Object.keys(entry.parts).length) return null;
      const last = done.at(-1);
      if (entry.key && last?.key === entry.key && last.scope === entry.scope && now - (last.at || 0) <= NUDGE_MERGE_MS && !undone.length) {
        for (const [name, part] of Object.entries(entry.parts)) {
          if (!last.parts[name]) last.parts[name] = { before: {}, after: {} };
          const into = last.parts[name];
          for (const [k, v] of Object.entries(part.before)) if (!(k in into.before)) into.before[k] = v;
          Object.assign(into.after, part.after);
        }
        last.at = now;
        return last;
      }
      done.push({ ...entry, at: now });
      if (done.length > limit) done = done.slice(-limit);
      undone = [];
      return done.at(-1);
    },
    /** The newest move (taken off the list), or null. */
    undo(scope = undefined) {
      if (!this.canUndo(scope)) return null;
      const e = done.pop();
      undone.push(e);
      return e;
    },
    redo(scope = undefined) {
      if (!this.canRedo(scope)) return null;
      const e = undone.pop();
      done.push(e);
      return e;
    },
    /** Put an entry back where it came from (an undo or redo that could not be applied). */
    putBack(entry, from = 'undo') {
      if (from === 'undo' && undone.at(-1) === entry) done.push(undone.pop());
      else if (from === 'redo' && done.at(-1) === entry) undone.push(done.pop());
    },
    /** Drop one entry from either list (a move whose pieces are gone). */
    discard(entry) {
      done = done.filter((e) => e !== entry);
      undone = undone.filter((e) => e !== entry);
    },
    /** Forget everything (another room or yard, or one changed under the list). */
    clear() {
      done = [];
      undone = [];
    },
    entries() {
      return [...done];
    },
  };
}

/* ------------------------------------------------------------------ the readout */

const PLAT_WORDS = Object.freeze({ bookshelf: 'by the wall', chair: 'middle row', rug: 'middle row', front: 'front row' });

/**
 * Where a placed piece stands and how high it sits, as the readout says it: `along` px from the
 * room's left wall (placementRoom start, where the grid starts), `up` px over where it can stand
 * lowest (a wall piece over WALL_BASE_Y; a piece on another, over that piece's foot; on the floor 0).
 * `host`: the row it rests on, if any. Returns { along, up, text }.
 */
export function furnitureReadout(state, row, host = null, hostLabel = '', opts = null) {
  if (!row) return null;
  const room = placementRoom(state, opts?.bogStyle || null, row);
  const along = Math.round(row.x - room.start);
  if (isYardPiece(row)) return { along, up: 0, text: opts?.balcony ? 'Out on the balcony' : `${along} px along, out in the yard` };
  if (row.slot === 'ceiling') return { along, up: 0, text: `${along} px along, hanging from the ceiling` };
  if (row.slot === 'wall') {
    const wallBaseY = room.pod && Number.isFinite(room.floorY) ? room.floorY - INTERIOR.wallMarginBottom : WALL_BASE_Y;
    const up = Math.round(wallBaseY - row.y);
    return { along, up, text: `${along} px along, ${up} px up the wall` };
  }
  if (host) {
    const up = Math.round(host.y - row.y);
    return { along, up, text: `${along} px along, ${up} px up${hostLabel ? `, on the ${hostLabel}` : ''}` };
  }
  return { along, up: 0, text: `${along} px along, on the floor${PLAT_WORDS[row.plat] ? ` (${PLAT_WORDS[row.plat]})` : ''}` };
}

/** A cultivation's readout: px along the yard from its left end (`minRx`). */
export function cultivationReadout(row, minRx = 0) {
  if (!row) return null;
  const along = Math.round(row.rx - minRx);
  return { along, up: 0, text: `${along} px along the yard, on the ground` };
}

export { NUDGERY_1, NUDGERY_2, hasFineTouch };
