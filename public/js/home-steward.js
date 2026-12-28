/**
 * Nudgery III, Steward's arranging tools (ours: Austin 2026-12-12, the simplified Nudgery plan;
 * inventions entry nudgery-3-steward). PURE: no Pixi, no DOM; features/homes-feature.js draws and
 * wires them in Decorate.
 *
 * - Several pieces at once: Shift-click pieces, or drag a box on empty floor (boxSelect), then move
 *   them together keeping their arrangement (moveGroup, fitGroupDelta). A piece resting on another
 *   picked piece rides along with it, as it does when its host is moved alone.
 * - Line up (lineUp): wall pieces take the first picked piece's height (their bottoms in a line);
 *   floor pieces stand on its floor line. Wall pieces also line up in a column (lineUpColumn, #1765).
 * - Space evenly (spaceEvenly): the outer two stay, the ones between spread out so the gaps between
 *   them are equal (or, when they overlap, their centres are). Wall pieces also from top to bottom
 *   (spaceColumn, #1765: a stack of storage cabinets).
 * - Tilt (tiltFurniture): a small decoration (a picture, a wall decoration, a table lamp or a
 *   tabletop ornament; not a window, a shelf or a storage piece) leans up to TILT_MAX degrees either
 *   way, in TILT_STEP steps. Kept with the piece (home-decor.js normalizePlaced `tilt`), so visitors
 *   see it too.
 * - Saved layouts (saveLayout, useLayout): up to LAYOUT_SLOTS arrangements of a room's pieces.
 *
 * Where things may go never changes: every move goes through home-decor.js moveFurniture
 * (snapPlacement's rules). A group moves all together or not at all: if any piece would be stopped
 * or knocked off the line it stands on, nothing moves.
 */

import { isEstateCloset } from './estate-closet.js?v=40b5418f';
import { LAYOUT_NAME_MAX, LAYOUT_SLOTS, TILT_MAX, TILT_STEP, canForegroundFurniture, cleanLayoutName, cleanTilt, furnitureDef, furnitureSize, moveFurniture, normalizeLayouts, placedItem, snapPlacement } from './home-decor.js?v=1617ac4c';
import { isYardPiece } from './home-campfire.js?v=a66888d7';
import { FURNITURE_FIELDS, applySnapshot, snapshotRows } from './home-arrange.js?v=e6c5d87c';
import { STEWARD_TEACHES } from './nudgery.js?v=798062b6';

export { LAYOUT_NAME_MAX, LAYOUT_SLOTS, TILT_MAX, TILT_STEP, cleanTilt, normalizeLayouts };

/** The biggest piece (px, its longer side) that tilts. */
export const TILT_MAX_SIZE = 160;
/** What a saved layout keeps of each piece. */
export const LAYOUT_FIELDS = Object.freeze(['x', 'y', 'on', 'plat', 'facingRight', 'z', 'tilt', 'fg', 'over']);
/** The fields a group move may change and puts back when it is refused. */
const ROW_FIELDS = FURNITURE_FIELDS;

export const STEWARD_TOOLS_TEXT = Object.freeze({
  picked: (n) => `${n} pieces picked`,
  lineUp: 'Line up',
  lineUpTip: 'Line the picked pieces up with the first one you picked',
  spaceEvenly: 'Space evenly',
  spaceTip: 'Spread the picked pieces out evenly between the outer two',
  // Wall pieces go both ways (#1765), so each button says which.
  lineRow: 'Line up in a row',
  lineRowTip: 'Give the picked pieces the height of the first one you picked',
  lineColumn: 'Line up in a column',
  lineColumnTip: 'Put the picked pieces straight above or below the first one you picked',
  spaceRow: 'Space across',
  spaceColumn: 'Space up and down',
  spaceColumnTip: 'Spread the picked pieces out evenly between the top and bottom ones',
  tiltLeft: 'Tilt left',
  tiltRight: 'Tilt right',
  tiltTip: 'Lean this decoration a little, up to 8 degrees either way',
  straighten: 'Straighten',
  noTilt: 'Only small decorations tilt.',
  tiltEnd: 'It leans no further.',
  blocked: "They can't all go there.",
  lined: 'Lined up.',
  alreadyLined: 'They are lined up already.',
  spaced: 'Spaced evenly.',
  alreadySpaced: 'They are spaced evenly already.',
  fewToSpace: 'Pick three or more pieces to space them evenly.',
  layouts: 'Layouts',
  layoutsTip: 'Keep up to three arrangements of this room and switch between them',
  layoutSave: 'Save here',
  layoutUse: 'Use',
  layoutEmpty: 'Empty',
  layoutSaved: (name) => `Saved the room's layout as ${name}.`,
  layoutUsed: (name) => `The room is arranged as ${name}.`,
  layoutPart: (name, n) => `The room is arranged as ${name}; ${n === 1 ? 'one piece' : `${n} pieces`} could not go back.`,
  layoutNone: 'None of those pieces are in the room now.',
  needsSteward: STEWARD_TEACHES,
});

/* ------------------------------------------------------------------ tilt */

/** Whether a placed piece is a small decoration that may tilt. */
export function canTilt(row, { doorClass = 'furniture_door' } = {}) {
  const def = furnitureDef(row?.classTsid);
  if (!def || row.classTsid === doorClass || isYardPiece(row)) return false;
  if (!(row.slot === 'wall' || def.tabletop)) return false;
  if (def.surface || /window/.test(row.classTsid) || /^bag_/.test(row.classTsid)) return false;
  const { w, h } = furnitureSize(row.classTsid, row.upgradeId);
  return Math.max(w, h) <= TILT_MAX_SIZE;
}

/** Lean a piece one step (`dir` -1 left, +1 right; 0 straightens). Refused past TILT_MAX or for a piece that does not tilt. */
export function tiltFurniture(state, id, dir, opts = {}) {
  const row = placedItem(state, id);
  if (!row) return { ok: false, reason: 'missing' };
  if (!canTilt(row, opts)) return { ok: false, reason: 'kind', msg: STEWARD_TOOLS_TEXT.noTilt };
  const was = cleanTilt(row.tilt);
  const next = dir ? cleanTilt(was + Math.sign(dir) * TILT_STEP) : 0;
  if (next === was) return { ok: false, reason: 'end', msg: STEWARD_TOOLS_TEXT.tiltEnd };
  if (next) row.tilt = next;
  else delete row.tilt;
  return { ok: true, item: row, tilt: next };
}

/* ------------------------------------------------------------------ picking several */

/** A piece that may be picked with others: placed, not a Door, not out in the yard, not an estate's built-in closet. */
export function pickable(row, { doorClass = 'furniture_door' } = {}) {
  return Boolean(row && furnitureDef(row.classTsid) && row.classTsid !== doorClass && !isYardPiece(row) && !isEstateCloset(row));
}

/** A placed piece's box (room px): { l, r, t, b }. */
export function rowBox(row) {
  const { w, h } = furnitureSize(row.classTsid, row.upgradeId);
  const t = row.slot === 'ceiling' ? row.y : row.y - h;
  return { l: row.x - w / 2, r: row.x + w / 2, t, b: t + h };
}

/** The pieces a dragged box (room px, any two corners) touches, front to back as the room lists them. */
export function boxSelect(state, a, b, opts = {}) {
  const l = Math.min(a.x, b.x);
  const r = Math.max(a.x, b.x);
  const t = Math.min(a.y, b.y);
  const bt = Math.max(a.y, b.y);
  return (state?.placed || []).filter((row) => {
    if (!pickable(row, opts)) return false;
    const k = rowBox(row);
    return k.l <= r && k.r >= l && k.t <= bt && k.b >= t;
  }).map((row) => row.id);
}

/** Add or take away one piece of a picked set (a Shift-click). Returns the new list. */
export function togglePick(ids, id) {
  const list = (ids || []).filter((x) => x !== id);
  return list.length === (ids || []).length ? [...list, id] : list;
}

/** The picked pieces that move by themselves: placed, pickable, and not resting on another picked piece. */
export function groupLeaders(state, ids, opts = {}) {
  const set = new Set((ids || []).map(Number));
  const rows = [...set].map((id) => placedItem(state, id)).filter((row) => pickable(row, opts));
  const inSet = (id) => {
    for (let at = placedItem(state, id), n = 0; at && n < 32; at = at.on != null ? placedItem(state, at.on) : null, n++) {
      if (at.on != null && set.has(at.on)) return true;
    }
    return false;
  };
  return rows.filter((row) => !inSet(row.id));
}

/** Whether the picked pieces may go up and down together: all of them wall pieces hung on the wall. */
export function groupMovesUpDown(state, ids, opts = {}) {
  const leaders = groupLeaders(state, ids, opts);
  return leaders.length > 0 && leaders.every((row) => row.slot === 'wall' && row.on == null);
}

/**
 * Move each of `targets` ([{ row, at, want }]) through moveFurniture, all or none: `want` is where
 * it must land ({ x, y, on }); when any lands elsewhere, everything is put back. Returns { ok, moves }.
 */
function moveAll(state, targets) {
  const keep = snapshotRows(state.placed, ROW_FIELDS);
  const moves = [];
  for (const { row, at, want } of targets) {
    const was = { x: row.x, y: row.y };
    const res = moveFurniture(state, row.id, at);
    const landed = res.ok && row.x === want.x && row.y === want.y && (row.on ?? null) === (want.on ?? null) && (want.plat == null || row.plat === want.plat);
    if (!landed) {
      applySnapshot(state.placed, keep, ROW_FIELDS);
      return { ok: false, reason: 'blocked', msg: STEWARD_TOOLS_TEXT.blocked };
    }
    if (row.x !== was.x || row.y !== was.y) moves.push({ id: row.id, dx: row.x - was.x, dy: row.y - was.y });
  }
  return { ok: true, moves };
}

/**
 * Move the picked pieces together by (dx, dy) room px: along for all of them, and up or down for
 * wall pieces (a floor piece keeps its floor line, a ceiling piece its ceiling, a piece on a table
 * its table). All or nothing.
 */
export function moveGroup(state, ids, dx, dy = 0, opts = {}) {
  const ddx = Math.round(Number(dx) || 0);
  const ddy = Math.round(Number(dy) || 0);
  const leaders = groupLeaders(state, ids, opts);
  if (!leaders.length) return { ok: false, reason: 'none' };
  if (!ddx && !ddy) return { ok: true, moves: [] };
  // A ceiling piece or a floor piece never goes up or down: then nothing does.
  if (ddy && !groupMovesUpDown(state, ids, opts)) return { ok: false, reason: 'axis' };
  const targets = leaders.map((row) => {
    const want = { x: row.x + ddx, y: row.y + (row.slot === 'wall' && row.on == null ? ddy : 0), on: row.on ?? null, plat: row.plat ?? null };
    const at = { x: want.x, y: want.y, ...(row.plat ? { plat: row.plat } : {}) };
    return { row, at, want };
  });
  return moveAll(state, targets);
}

/**
 * The most of (dx, dy) the picked pieces can move together (a drag that runs into a wall stops the
 * group there, keeping its arrangement), and moves them that far. Returns { ok, dx, dy, moves }.
 */
export function fitGroupDelta(state, ids, dx, dy = 0, opts = {}) {
  const full = moveGroup(state, ids, dx, dy, opts);
  if (full.ok) return { ...full, dx: Math.round(dx), dy: Math.round(dy) };
  if (full.reason !== 'blocked') return { ...full, dx: 0, dy: 0 };
  let lo = 0;
  let hi = 1;
  const far = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 0; i < 24 && (hi - lo) * far > 0.5; i++) {
    const mid = (lo + hi) / 2;
    const keep = snapshotRows(state.placed, ROW_FIELDS);
    const ok = moveGroup(state, ids, dx * mid, dy * mid, opts).ok;
    applySnapshot(state.placed, keep, ROW_FIELDS);
    if (ok) lo = mid;
    else hi = mid;
  }
  // Whole pixels, never past what fitted.
  const tx = Math.trunc(dx * lo);
  const ty = Math.trunc(dy * lo);
  if (!tx && !ty) return { ok: false, reason: 'blocked', msg: STEWARD_TOOLS_TEXT.blocked, dx: 0, dy: 0 };
  const res = moveGroup(state, ids, tx, ty, opts);
  return { ...res, dx: res.ok ? tx : 0, dy: res.ok ? ty : 0 };
}

/**
 * Line the picked pieces up with `anchorId` (the first picked): wall pieces take its height (their
 * bottoms meet one line), floor pieces its floor line. Pieces of another kind than the anchor stay.
 */
export function lineUp(state, ids, anchorId, opts = {}) {
  const anchor = placedItem(state, anchorId);
  const leaders = groupLeaders(state, ids, opts);
  if (!anchor || leaders.length < 2) return { ok: false, reason: 'few' };
  const targets = [];
  for (const row of leaders) {
    if (row.id === anchor.id) continue;
    if (anchor.slot === 'wall' && anchor.on == null && row.slot === 'wall' && row.on == null) {
      if (row.y !== anchor.y) targets.push({ row, at: { x: row.x, y: anchor.y }, want: { x: row.x, y: anchor.y, on: null } });
    } else if (anchor.slot === 'floor' && anchor.on == null && anchor.plat && row.slot === 'floor' && row.on == null && row.plat !== anchor.plat) {
      const s = snapPlacement(state, row.classTsid, { x: row.x, plat: anchor.plat }, row.id, row.upgradeId);
      targets.push({ row, at: { x: row.x, plat: anchor.plat }, want: { x: row.x, y: s.y, on: null, plat: anchor.plat } });
    }
  }
  if (!targets.length) return { ok: false, reason: 'same', msg: STEWARD_TOOLS_TEXT.alreadyLined };
  return moveAll(state, targets);
}

/**
 * Space the picked pieces evenly along the room: the leftmost and rightmost stay; the others spread so
 * the gaps between neighbours are equal (when they would overlap, their centres are spaced instead).
 */
export function spaceEvenly(state, ids, opts = {}) {
  const leaders = groupLeaders(state, ids, opts).sort((a, b) => a.x - b.x || a.id - b.id);
  if (leaders.length < 3) return { ok: false, reason: 'few', msg: STEWARD_TOOLS_TEXT.fewToSpace };
  const widths = leaders.map((row) => furnitureSize(row.classTsid, row.upgradeId).w);
  const first = leaders[0];
  const last = leaders[leaders.length - 1];
  const left = first.x - widths[0] / 2;
  const span = last.x + widths[widths.length - 1] / 2 - left;
  const gap = (span - widths.reduce((s, w) => s + w, 0)) / (leaders.length - 1);
  const xs = [];
  if (gap >= 0) {
    let at = left;
    for (const w of widths) {
      xs.push(Math.round(at + w / 2));
      at += w + gap;
    }
  } else {
    for (let i = 0; i < leaders.length; i++) xs.push(Math.round(first.x + ((last.x - first.x) * i) / (leaders.length - 1)));
  }
  xs[0] = first.x;
  xs[xs.length - 1] = last.x;
  const targets = [];
  leaders.forEach((row, i) => {
    if (xs[i] === row.x) return;
    targets.push({ row, at: { x: xs[i], y: row.y, ...(row.plat ? { plat: row.plat } : {}) }, want: { x: xs[i], y: row.y, on: row.on ?? null, plat: row.plat ?? null } });
  });
  if (!targets.length) return { ok: false, reason: 'same', msg: STEWARD_TOOLS_TEXT.alreadySpaced };
  return moveAll(state, targets);
}

/** Put the picked wall pieces straight above or below `anchorId` (the first picked): its centre, each at its own height (#1765). */
export function lineUpColumn(state, ids, anchorId, opts = {}) {
  const anchor = placedItem(state, anchorId);
  const leaders = groupLeaders(state, ids, opts);
  if (!anchor || leaders.length < 2) return { ok: false, reason: 'few' };
  if (!groupMovesUpDown(state, ids, opts)) return { ok: false, reason: 'axis' };
  const targets = leaders.filter((row) => row.x !== anchor.x).map((row) => ({ row, at: { x: anchor.x, y: row.y }, want: { x: anchor.x, y: row.y, on: null } }));
  if (!targets.length) return { ok: false, reason: 'same', msg: STEWARD_TOOLS_TEXT.alreadyLined };
  return moveAll(state, targets);
}

/** Space the picked wall pieces evenly from top to bottom: the top and bottom ones stay (#1765; spaceEvenly's rule, upright). */
export function spaceColumn(state, ids, opts = {}) {
  const leaders = groupLeaders(state, ids, opts).sort((a, b) => a.y - b.y || a.id - b.id);
  if (leaders.length < 3) return { ok: false, reason: 'few', msg: STEWARD_TOOLS_TEXT.fewToSpace };
  if (!groupMovesUpDown(state, ids, opts)) return { ok: false, reason: 'axis' };
  const boxes = leaders.map(rowBox);
  const last = leaders.length - 1;
  const heights = boxes.map((b) => b.b - b.t);
  const gap = (boxes[last].b - boxes[0].t - heights.reduce((s, h) => s + h, 0)) / last;
  // A wall piece's y is its bottom.
  let at = boxes[0].t;
  const ys = leaders.map((row, i) => {
    if (gap < 0) return Math.round(leaders[0].y + ((leaders[last].y - leaders[0].y) * i) / last);
    const y = Math.round(at + heights[i]);
    at += heights[i] + gap;
    return y;
  });
  ys[0] = leaders[0].y;
  ys[last] = leaders[last].y;
  const targets = leaders.map((row, i) => ({ row, at: { x: row.x, y: ys[i] }, want: { x: row.x, y: ys[i], on: null } })).filter((t) => t.want.y !== t.row.y);
  if (!targets.length) return { ok: false, reason: 'same', msg: STEWARD_TOOLS_TEXT.alreadySpaced };
  return moveAll(state, targets);
}

/* ------------------------------------------------------------------ saved layouts */

/** Keep the room as it stands now in slot `i` (0-based). Returns { ok, name }. */
export function saveLayout(state, i, name = '', opts = {}) {
  if (!(i >= 0 && i < LAYOUT_SLOTS)) return { ok: false, reason: 'slot' };
  const rows = {};
  for (const row of state.placed || []) {
    if (!pickable(row, opts)) continue;
    const keep = {};
    for (const f of LAYOUT_FIELDS) if (row[f] !== undefined && row[f] !== null) keep[f] = row[f];
    rows[row.id] = keep;
  }
  const list = normalizeLayouts(state.layouts);
  while (list.length < LAYOUT_SLOTS) list.push(null);
  const clean = cleanLayoutName(name) || list[i]?.name || `Layout ${i + 1}`;
  list[i] = { name: clean, rows };
  state.layouts = normalizeLayouts(list);
  return { ok: true, name: clean, count: Object.keys(rows).length };
}

/**
 * Arrange the room as slot `i` keeps it: each piece still in the room goes back where the layout had
 * it, through moveFurniture (hosts first, so what rests on a piece finds it there). A piece whose
 * spot can no longer be had (the room shrank, its host is gone) stays where it is and is counted.
 * Returns { ok, name, moved: [{ id, dx, dy }], missed }.
 */
export function useLayout(state, i, opts = {}) {
  const slot = normalizeLayouts(state.layouts)[i];
  if (!slot) return { ok: false, reason: 'empty' };
  const ids = Object.keys(slot.rows).map(Number).filter((id) => pickable(placedItem(state, id), opts));
  if (!ids.length) return { ok: false, reason: 'none', msg: STEWARD_TOOLS_TEXT.layoutNone };
  // Hosts before what rests on them.
  const depth = (id) => {
    let n = 0;
    for (let on = slot.rows[id]?.on; on != null && n < 32; on = slot.rows[on]?.on) n++;
    return n;
  };
  ids.sort((a, b) => depth(a) - depth(b) || a - b);
  const moved = [];
  let missed = 0;
  for (const id of ids) {
    const row = placedItem(state, id);
    const want = slot.rows[id];
    const keep = snapshotRows(state.placed, ROW_FIELDS);
    const was = { x: row.x, y: row.y };
    const res = moveFurniture(state, id, { x: want.x, y: want.y, ...(want.plat ? { plat: want.plat } : {}), fg: want.fg === true });
    const landed = res.ok && row.x === want.x && row.y === want.y && (row.on ?? null) === (want.on ?? null);
    if (!landed) {
      applySnapshot(state.placed, keep, ROW_FIELDS);
      missed++;
      continue;
    }
    if (furnitureDef(row.classTsid)?.canFlip) row.facingRight = want.facingRight !== false;
    row.z = want.z;
    if (want.tilt && canTilt(row, opts)) row.tilt = want.tilt;
    else delete row.tilt;
    if (want.fg === true && canForegroundFurniture(row)) row.fg = true;
    else delete row.fg;
    if (want.over && row.slot === 'wall') row.over = want.over;
    else delete row.over;
    if (row.x !== was.x || row.y !== was.y) moved.push({ id, dx: row.x - was.x, dy: row.y - was.y });
  }
  return { ok: true, name: slot.name, moved, missed };
}

/* ------------------------------------------------------------------ arranging others' places */

/** What arranging may change on a piece (the site's HallSocial::ARRANGE_FIELDS). */
export const ARRANGE_ONLY_FIELDS = Object.freeze(['x', 'y', 'on', 'plat', 'sink', 'facingRight', 'z', 'tilt', 'light', 'over']);

const canon = (v) => {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])]));
  return v;
};

/**
 * Whether layout `after` only arranges `before` (Nudgery III, a group hall's room for a member who
 * may not decorate): the same pieces, once each, every field the same but ARRANGE_ONLY_FIELDS, the
 * vault and cabinet (fixtures) anywhere, and the rest of the layout unchanged. The site checks the
 * same (groddle-afternoon-site src/HallSocial.php arrangeOnly) and is the one that decides.
 */
export function arrangeOnlyChange(before, after) {
  const rest = (d) => {
    const rows = {};
    for (const row of Array.isArray(d?.placed) ? d.placed : []) {
      const id = row?.id;
      if (!Number.isInteger(id) || rows[id]) return null;
      const keep = { ...row };
      for (const f of ARRANGE_ONLY_FIELDS) delete keep[f];
      rows[id] = canon(keep);
    }
    const { placed, fixtures, ...others } = d || {};
    return JSON.stringify([canon(others), canon(rows)]);
  };
  const a = rest(before);
  const b = rest(after);
  return a != null && b != null && a === b;
}

/**
 * A Steward's change as the site should get it: the place's decor exactly as the site last sent it
 * (`raw`), with each piece's ARRANGE_ONLY_FIELDS and the fixtures taken from `after` (the edited,
 * normalized room), so nothing the game fills in on loading reads as a change. { ok, decor } or
 * { ok: false } when the rooms do not hold the same pieces (or nobody has set this room out yet).
 */
export function arrangeOnto(raw, after) {
  const rows = Array.isArray(raw?.placed) && !raw?.fresh ? raw.placed : null;
  if (!rows) return { ok: false };
  const now = new Map((Array.isArray(after?.placed) ? after.placed : []).map((r) => [r?.id, r]));
  if (now.size !== rows.length) return { ok: false };
  const placed = [];
  for (const row of rows) {
    const to = now.get(row?.id);
    if (!to) return { ok: false };
    const out = { ...row };
    for (const f of ARRANGE_ONLY_FIELDS) {
      if (to[f] === undefined) delete out[f];
      else out[f] = to[f];
    }
    placed.push(out);
  }
  const decor = { ...raw, placed };
  if (after?.fixtures) decor.fixtures = { ...after.fixtures };
  return { ok: true, decor };
}
