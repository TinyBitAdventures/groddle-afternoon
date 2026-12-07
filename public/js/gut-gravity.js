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

/** The ids of a street's source ceilings: its platform lines with pc_perm 1 or null, and its GUT_ROOF_LINES. */
export function gutCeilingIds(street) {
  const roofs = GUT_ROOF_LINES[street?.tsid] || [];
  return new Set((street?.platforms || []).filter((pl) => pl.pc_perm == null || Number(pl.pc_perm) === 1 || roofs.includes(pl.id)).map((pl) => pl.id));
}

/** A line's y at x (screen space), or null past its ends. */
export function ceilingYAt(pl, x) {
  const x0 = Math.min(pl.x1, pl.x2);
  const x1 = Math.max(pl.x1, pl.x2);
  if (x < x0 || x > x1) return null;
  return x1 > x0 ? pl.y1 + ((pl.y2 - pl.y1) * (x - pl.x1)) / (pl.x2 - pl.x1) : pl.y1;
}

/**
 * One frame's hold under the ceilings while gravity is reversed, after the move: a head that
 * rose through a ceiling this frame stops on it, and a head pressed on one stays on it (12 px over
 * to 28 px under, so it follows the slope). `state` keeps { pinned, prevY } (the feet's y the frame
 * before); `platforms` are screen lines, `ceilings` the ids that hold a head. Mutates `p` and
 * `state.pinned`.
 */
export function pinToCeiling(state, p, height, platforms, ceilings) {
  const head = p.y - height;
  const prevHead = state.prevY == null ? null : state.prevY - height;
  let best = null;
  for (const pl of platforms || []) {
    if (!ceilings.has(pl.id)) continue;
    const y = ceilingYAt(pl, p.x);
    if (y == null) continue;
    if (state.pinned && y >= head - 12 && y <= head + 28) {
      if (best == null || Math.abs(y - head) < Math.abs(best - head)) best = y;
    } else if (p.vy < 0 && prevHead != null && prevHead >= y - 2 && head < y) {
      if (best == null || y > best) best = y;
    }
  }
  if (best != null && p.vy <= 0.5) {
    p.y = best + height;
    p.vy = 0;
    state.pinned = true;
  } else {
    state.pinned = false;
  }
  return state.pinned;
}
