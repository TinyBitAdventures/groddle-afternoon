/**
 * The gut tubes' reversed gravity, pure: the rules features/puzzles-feature.js runs in the game
 * (stepInverted, flipGravity) and the level builder's reach graph steps too
 * (js/builder/reach-graph.js, #1019), kept here so the two never disagree.
 *
 * While a street's scripts turn gravity over (gut_invert / invert_phys: gravity x-1) the avatar
 * stays upright in its airborne pose and its head stops on the source ceilings (platform pc_perm
 * 1 or null, "hard from below", and the one-way roof lines in GUT_ROOF_LINES); while it presses
 * one, the head follows that ceiling up and down its slope as the avatar moves, so it slides
 * along the roof of a tube.
 *
 * Pure: no DOM, no Pixi.
 */

/** flipGravity: a flip waits this long after the last one. */
export const GRAVITY_FLIP_GAP_MS = 300;

/** The avatar measured in the game (feet 125 px under a ceiling it presses: 147 x 0.85). */
export const GUT_AVATAR_HEIGHT = 147;

/** The puzzle body height for an avatar `height` px tall (its sprite's), as stepInverted reads it. */
export function gutBodyHeight(height, fallback) {
  const h = Math.abs(Number(height) || 0);
  return h >= 16 && h <= 160 ? h * 0.85 : fallback;
}

/**
 * #1019 (Austin 2026-12-06, "patch the one-way roof lines in the gut"): source lines with pc_perm -1
 * (solid from above only) that close a tube over the player's head, so a head rising with gravity
 * turned over went through them into the rock and on into the next tube. They hold the head while
 * gravity is reversed, as the ceilings do; the street data is unchanged, so with gravity the right
 * way up they are the one-way lines Tiny Speck drew (glitch-locations location_data/<tsid>.xml,
 * platform_pc_perm -1). Ours: it departs from Tiny Speck's data (inventions ours-gut-roof-lines).
 * Found by tests/gut-roof-lines-1019.test.js: a flip from every reached floor under every pc_perm -1
 * line of the five gut streets; these are the ones the head rose past (by the px given), and
 * holding them loses no reach.
 */
export const GUT_ROOF_LINES = Object.freeze({
  // Glutton Greens: the right shaft's wall pieces (28-112, 30-120 and 987-1194 px through).
  GA931BPTNLD3E35: Object.freeze(['plat_1351289809458', 'plat_1351289809460', 'plat_1351289809465', 'plat_1351289809466']),
  // Duodenal Browns: the inner tube's roof (..156, added by Tiny Speck 2012-11-10; 368-400 px, into
  // the tube over it), the top right corner (..155, same day; 24-49 px) and the inner tube's right
  // corner (..560; 100-112 px).
  GA9TKSRJ7LD3SGK: Object.freeze(['plat_1351817177560', 'plat_1352511238155', 'plat_1352511238156']),
  // Greyving Grays: the left shaft's wall piece (1578-1783 px).
  GA9U27HN7LD3FVE: Object.freeze(['plat_1351638699106']),
  // Organish Chute: the foot of the right middle wall (..034, ..035; 299-455 and 41-122 px) and the
  // foot of the left wall (..008; 955-1038 px).
  GA9UCEFP7LD3523: Object.freeze(['plat_1352148177008', 'plat_1352148177034', 'plat_1352148177035']),
});

/**
 * The ids of a street's source ceilings: its platform lines with pc_perm 1 or null, and while
 * gravity is turned over (`reversed`, the default) its GUT_ROOF_LINES.
 */
export function gutCeilingIds(street, { reversed = true } = {}) {
  const roofs = reversed ? GUT_ROOF_LINES[street?.tsid] || [] : [];
  return new Set((street?.platforms || []).filter((pl) => pl.pc_perm == null || Number(pl.pc_perm) === 1 || roofs.includes(pl.id)).map((pl) => pl.id));
}

/** A line's y at x (screen space), or null past its ends. */
export function ceilingYAt(pl, x) {
  const x0 = Math.min(pl.x1, pl.x2);
  const x1 = Math.max(pl.x1, pl.x2);
  if (x < x0 || x > x1) return null;
  return x1 > x0 ? pl.y1 + ((pl.y2 - pl.y1) * (x - pl.x1)) / (pl.x2 - pl.x1) : pl.y1;
}

/** A head past a ceiling's end comes round its corner into the rock no deeper than this (px) and is put back. */
const CORNER_PX = 20;

/**
 * Whether a head now `head` over a ceiling (at y `y` where it is) was under it the frame before:
 * under the line where it stood then, or (#1019) beside the line's end and now no more than
 * CORNER_PX over it, the head going round the corner of a notch in a tube's wall into the rock
 * (Glitch's head circle met the corner).
 */
function crossedUnder(pl, prevX, prevHead, y, head) {
  if (prevX == null) return prevHead >= y - 2;
  const was = ceilingYAt(pl, prevX);
  if (was != null) return prevHead >= was - 2;
  return y - head <= CORNER_PX;
}

/**
 * Where a head's move from (x0, head0) to (x1, head1), which ends beyond the line's span, went up
 * through it from under it: the line's end it went out by, as { x, y } a hair inside it, or null.
 * An end another ceiling carries on from is no tip: the head goes on under that one.
 */
function passedEnd(pl, x0, head0, x1, head1, platforms, ceilings) {
  if (x0 == null) return null;
  const was = ceilingYAt(pl, x0);
  if (was == null || head0 < was - 2) return null;
  const lo = Math.min(pl.x1, pl.x2);
  const hi = Math.max(pl.x1, pl.x2);
  const ex = x1 > hi ? hi : x1 < lo ? lo : null;
  if (ex == null || ex === x0) return null;
  const t = (ex - x0) / (x1 - x0);
  const headAt = head0 + (head1 - head0) * t;
  const yAt = ceilingYAt(pl, ex);
  if (!(headAt < yAt)) return null;
  // #1087: a tip is a notch's, where another line turns back from the end into the rock; an end no
  // line meets is an open corner (Purplysa's first overhang, a <wall> over it), which Glitch's head
  // circle rounds, so a head walking off it rises on up the face.
  let notch = false;
  for (const q of platforms) {
    if (q === pl) continue;
    const meets = (Math.abs(q.x1 - ex) <= 1.5 && Math.abs(q.y1 - yAt) <= 1.5) || (Math.abs(q.x2 - ex) <= 1.5 && Math.abs(q.y2 - yAt) <= 1.5);
    if (!meets) continue;
    if (ceilings.has(q.id)) return null;
    notch = true;
  }
  if (!notch) return null;
  const x = ex + (x1 > hi ? -0.5 : 0.5);
  return { x, y: ceilingYAt(pl, x) };
}

/**
 * One frame's hold under the ceilings, after the move. A head that crossed a ceiling this frame
 * stops on it: rising into it, or carried sideways under one that slopes down faster than the head
 * falls (#1019: only a rising head was looked at, so running off a ledge into a tube's sloped roof
 * took the head through it and on into the rock). The head was under the line where the feet stood
 * the frame before (`state` { pinned, prevY, prevX }), so a move across a sloped line is caught,
 * not only a straight one. `reversed` (gravity turned over): a head pressed on a ceiling stays on
 * it (12 px over to 28 px under, so it follows the slope) and is `pinned` while it presses.
 * `platforms` are screen lines, `ceilings` the ids that hold a head. Mutates `p` and `state.pinned`.
 */
export function pinToCeiling(state, p, height, platforms, ceilings, { reversed = true } = {}) {
  const head = p.y - height;
  const prevHead = state.prevY == null ? null : state.prevY - height;
  let pin = null;
  let cross = null;
  let tip = null;
  for (const pl of platforms || []) {
    if (!ceilings.has(pl.id)) continue;
    const y = ceilingYAt(pl, p.x);
    if (y == null) {
      // #1019: a head that went up through a ceiling and out past its end in one frame, past the
      // tip of a notch in a tube's wall into the rock (Duodenal Browns' inner right tube), stops
      // under the line at its end.
      const end = prevHead != null ? passedEnd(pl, state.prevX, prevHead, p.x, head, platforms, ceilings) : null;
      if (end && (tip == null || end.y > tip.y)) tip = end;
      continue;
    }
    if (reversed && state.pinned && y >= head - 12 && y <= head + 28) {
      if (pin == null || Math.abs(y - head) < Math.abs(pin - head)) pin = y;
    } else if (prevHead != null && head < y && crossedUnder(pl, state.prevX, prevHead, y, head)) {
      if (cross == null || y > cross) cross = y;
    }
  }
  if (tip && (cross == null || tip.y > cross)) {
    p.x = tip.x;
    cross = tip.y;
  }
  // A ceiling the head crossed is over it whatever else it presses.
  const pinAt = pin != null && p.vy <= 0.5 ? pin : null;
  const best = pinAt == null ? cross : cross == null ? pinAt : Math.max(pinAt, cross);
  if (best == null) {
    state.pinned = false;
    return false;
  }
  p.y = best + height;
  if (p.vy < 0) p.vy = 0;
  // Pressed on it (not carried down under it): reversed, the head keeps to it.
  state.pinned = reversed && p.vy <= 0.5;
  return state.pinned;
}
