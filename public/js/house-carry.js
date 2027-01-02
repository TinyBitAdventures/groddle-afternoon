/**
 * Stacks on a house's roof stay on the house when the house changes (lane roofkeep, PURE).
 *
 * Glitch: a house was a piece of furniture (items/furniture_chassis.js) and a style change was a
 * furniture upgrade. include/furniture.js applyUpgrade 15-80 collected every item whose closest line
 * below (apiGetClosestPlatformLineBelow(x, y - 1)) was one of the old style's plats, put the new
 * style's plats in, and set each collected item on the closest line below the new style's top at its
 * own x (apiGetPointOnTheClosestPlatformLineBelow(x, best_y - 1)): onto the new roof where it reaches
 * that x, else on whatever lay under it. Adding a floor (inc_homes.js homes_add_floor_at 189-217)
 * moved nothing: the floors were one tall location and the new floor went on over the old attic.
 *
 * Here (Austin's brief 2026-12-14, a player's "I changed my house ... and everything on my roof fell
 * off"): each stack resting on one of the old house's lines (its roof, a porch, a branch; indoors the
 * roof and the attic floor) goes onto the new house's line at the same x (`match`: on the home street
 * the topmost new line there, as applyUpgrade; indoors the line of the same kind), set onto the
 * nearest end of the new house's lines when they are narrower than the old ones, and falls onto what
 * is under it only when the new house has no such line at all. Floating classes (obey_physics false:
 * cubimals, furniture) go with them, as applyUpgrade moved every item, not only those that fall. A
 * stack on a piece of furniture (`on`) stays with its piece. Each floor of the remake's house is its
 * own room, so adding a floor carries the old top floor's roof and attic stacks up to the new top
 * floor (Glitch's moved nothing because its new floor was built round them; here they would land on
 * the old top floor's floor, piled up at the same x).
 */

import { isItemSolid, platformYAt } from './street-model.js?v=baab7932';
import { STACK_SINK_PX, settleStackY } from './walk-surface.js?v=16fd1968';

/** How far inside a line's end a stack set onto that end stands (px). */
export const CARRY_END_INSET = 12;

/**
 * The line a stack at (x, y) rests on, or would fall onto: the closest line at or below its point
 * (a point up to STACK_SINK_PX under a line is on it), among `lines` that hold stacks (`solid`), the
 * `own` lines always (a stack that floats rests over the house's line too). Null over nothing.
 */
export function restingLine(lines, x, y, { own = [], solid = isItemSolid } = {}) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  let best = null;
  let bestY = Infinity;
  for (const line of lines || []) {
    if (!line || (!own.includes(line) && !solid(line))) continue;
    const ly = platformYAt(line, x, 0);
    if (ly == null || ly < y - STACK_SINK_PX) continue;
    if (ly < bestY) {
      best = line;
      bestY = ly;
    }
  }
  return best;
}

/**
 * Where on `lines` a stack at x goes: the topmost line over x (applyUpgrade's closest line under the
 * new style's top), else the nearest line's nearest end, CARRY_END_INSET in. { line, x } or null with
 * no line.
 */
export function topLineAt(lines, x) {
  let best = null;
  let bestY = Infinity;
  for (const line of lines || []) {
    const ly = platformYAt(line, x, 0);
    if (ly != null && ly < bestY) {
      best = line;
      bestY = ly;
    }
  }
  if (best) return { line: best, x };
  return nearestEnd(lines, x);
}

/** The nearest end of `lines` to x, CARRY_END_INSET in from it: { line, x }, or null with none. */
export function nearestEnd(lines, x) {
  let best = null;
  let gap = Infinity;
  for (const line of lines || []) {
    const lo = Math.min(line.x1, line.x2);
    const hi = Math.max(line.x1, line.x2);
    const inset = Math.min(CARRY_END_INSET, (hi - lo) / 2);
    const at = Math.max(lo + inset, Math.min(hi - inset, x));
    const d = Math.abs(at - x);
    if (d < gap) {
      best = { line, x: at };
      gap = d;
    }
  }
  return best;
}

/**
 * Indoors: the new line of the same kind as the old (`id`), at the stack's x, set onto its end when
 * x is past it; null when the new room has none (a new top floor has an attic but no roof).
 */
export function sameLine(to) {
  return (old, x) => {
    const line = (to || []).find((l) => l.id === old?.id);
    if (!line) return null;
    if (platformYAt(line, x, 0) != null) return { line, x };
    return nearestEnd([line], x);
  };
}

/**
 * Where each stack in `rows` resting on one of the `from` lines goes when they give way to the `to`
 * lines: [{ row, x, y }] for the stacks that move (the rows are not changed; one already where it goes
 * is left out). `base`: the place's
 * other lines, which stay (the ground; they are what a stack rests on when it is not on the house).
 * `match(oldLine, x)` gives the new line and x ({ line, x } or null; default topLineAt on `to`); with
 * none the stack falls from where it was onto `land` (default base + to: the place it goes to).
 * `dx` is added to x on the way (an upper floor counts x from its own 0, the ground floor from the
 * back yard's end); `away`: they go to another place (every one moves, where it lands the same or not).
 */
export function carryStacks(rows, { from = [], to = [], base = [], match = null, land = null, dx = 0, away = false, solid = isItemSolid } = {}) {
  const out = [];
  if (!Array.isArray(rows) || !from.length) return out;
  const before = [...base, ...from];
  // Only a line that holds stacks takes one (a players-only line, the Frog House's tongue, lets it fall).
  const holds = to.filter((l) => solid(l));
  const pick = match || ((_, x) => topLineAt(holds, x));
  const landOn = land || [...base, ...to];
  for (const row of rows) {
    if (!row || row.on != null) continue;
    const x = Number(row.x);
    const y = Number(row.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const old = restingLine(before, x, y, { own: from, solid });
    if (!old || !from.includes(old)) continue;
    // `to` and `land` are in the place it goes to (x + dx).
    const nx = x + dx;
    const hit = pick(old, nx);
    if (hit) {
      const ly = platformYAt(hit.line, hit.x, 0);
      if (ly != null) {
        if (away || Math.round(hit.x) !== Math.round(x) || Math.round(ly) !== Math.round(y)) out.push({ row, x: Math.round(hit.x), y: Math.round(ly) });
        continue;
      }
    }
    const fall = Math.round(settleStackY(landOn, nx, y, solid) ?? y);
    if (away || Math.round(nx) !== Math.round(x) || fall !== Math.round(y)) out.push({ row, x: Math.round(nx), y: fall });
  }
  return out;
}

/** Sets each carried row where it goes (carryStacks' answer); returns how many changed. */
export function applyCarry(moves) {
  let n = 0;
  for (const { row, x, y } of moves || []) {
    if (row.x === x && row.y === y) continue;
    row.x = x;
    row.y = y;
    n += 1;
  }
  return n;
}
