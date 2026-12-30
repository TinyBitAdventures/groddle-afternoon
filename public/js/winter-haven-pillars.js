/**
 * Winter Haven's pillars change when you jump into the icicles on the branches (I1055, Austin 2026-12-30). Pure rules (no
 * Pixi, no DOM); features/rebuilt-rooms-feature.js runs them in the haven.
 *
 * Source: the recording WlAMZpSGPgQ (1:21 to 2:57, reference only, nothing of it ships), laid over mackenzie's whole-street
 * picture ten times a second. No GSJS (the room's scripts are lost). What it shows:
 * - Four small icicles hang from the branches, and each one works one pillar. A jump into the one on the left tree's low right
 *   branch changes the middle pillar (1:34, 1:38, 1:46, 2:17), the one by its trunk the left pillar (2:41, 2:47), the one on the
 *   right tree's low branch the right pillar (1:51, 1:54, 2:11, 2:23, 2:31, 2:35).
 * - The pillar's drums flare up at once, the pillar has melted away 0.6 s after the touch, the fire is out at 1.5 s and leaves
 *   the drums empty, an icicle comes down from the ceiling at 2.2 s, and at 2.5 s it stands there as the pillar's next height:
 *   short, middle, tall, and short again. The small icicle stays on its branch.
 * - The fourth, high on the right tree, is in reach only from a tall right pillar (2:07). 1.9 s later it falls itself, and the
 *   big icicle over it comes down and stands as a fourth, short pillar in front of the tree (2:10). That happens once.
 *
 * Ours: how close counts as a touch (the art's own box against the body's), and that a pillar already changing takes no new touch.
 */

/** ms after the touch. */
export const HAVEN_TIMES = Object.freeze({ flare: 100, melt: 300, gone: 650, out: 1500, dark: 1650, fall: 2150, stand: 2400, up: 2600 });
/** The fourth: ms after the touch that the branch's own icicle lets go, and the big one after it. */
export const HAVEN_LAST = Object.freeze({ loose: 1900, looseMs: 600, fall: 2100, stand: 2400, up: 2650 });

/** How each pillar stands at each height, in the picture's px: the walk line, its half width, the art's size against the short one. */
export const HAVEN_HEIGHTS = Object.freeze(['short', 'middle', 'tall']);
const WALK = Object.freeze([568, 434, 298]);
/** The feet stand this far under the cap's top (Cleops' Winter Haven3; the recording at 2:00). */
const CAP_DROP = 28;
const pillar = (id, x, w, h, scales, halves, start, icicle) => Object.freeze({
  id, x, start, icicle: Object.freeze(icicle),
  at: Object.freeze(WALK.map((walk, i) => Object.freeze({
    walk, half: halves[i], k: scales[i], w: Math.round(w * scales[i]), h: Math.round(h * scales[i]), foot: Math.round(walk - CAP_DROP + h * scales[i]),
  }))),
});

/**
 * Left to right; `start` is the height each has as you arrive (short, middle, short, as Lily Linguistic's recording and Cleops'
 * pictures show; WlAMZpSGPgQ begins with all three short). `icicle`: the branch's, as its art hangs { x, foot, w, h }.
 */
export const HAVEN_PILLARS = Object.freeze([
  pillar('haven_pillar_1', 577, 147.9, 299.9, [1, 1.43, 1.62], [62, 92, 106], 0, { x: 179, foot: 542, w: 30, h: 100 }),
  pillar('haven_pillar_2', 803, 146, 281.7, [1, 1.23, 1.5], [62, 78, 96], 1, { x: 410, foot: 568, w: 29, h: 94 }),
  pillar('haven_pillar_3', 1024, 148.5, 300.9, [1, 1.43, 1.62], [62, 92, 106], 0, { x: 1262, foot: 565, w: 31, h: 94 }),
]);
/** The fourth, once it is down: the big icicle over it is its art. */
export const HAVEN_FOURTH = Object.freeze({ id: 'haven_pillar_4', x: 1168, walk: 568, half: 60, w: 144, h: 278, foot: 818, icicle: Object.freeze({ x: 1232, foot: 304, w: 28, h: 91 }) });

/** Six flames over the drums, as the recording's: x off the pillar's middle, y off the drums' rim, size. */
export const HAVEN_FLAMES = Object.freeze([[-58, 0, 0.42], [-38, 5, 0.5], [-14, 6, 0.56], [14, 9, 0.68], [38, 5, 0.6], [59, 1, 0.5]]);
export const HAVEN_FLAME_FOOT = 664;
export const HAVEN_FLAME_FRAMES = 22;
export const HAVEN_FLAME_ART = 'assets/sprites/quest-rooms/winter_haven/flame.webp';

/** The body, about the feet: half its width and its height (a player in Cleops' pictures is 108 px tall). */
export const HAVEN_BODY = Object.freeze({ half: 18, h: 104 });

export function createHavenState() {
  return { heights: HAVEN_PILLARS.map((p) => p.start), at: HAVEN_PILLARS.map(() => null), touching: [false, false, false, false], last: null };
}

/** Whether a body with its feet at x, y (the picture's px) is in icicle `ic`. */
export function touchesIcicle(ic, feet) {
  if (!feet || !Number.isFinite(feet.x) || !Number.isFinite(feet.y)) return false;
  return Math.abs(feet.x - ic.x) <= HAVEN_BODY.half + ic.w / 2 && feet.y >= ic.foot - ic.h && feet.y - HAVEN_BODY.h <= ic.foot;
}

/**
 * One frame. `feet` in the picture's px. Starts a pillar's change when the body comes into its icicle, and finishes the ones
 * whose time is up. Returns what happened: { touched: [i], stood: [i] }, the fourth pillar being i 3.
 */
export function stepHaven(state, feet, now) {
  const touched = [];
  const stood = [];
  [...HAVEN_PILLARS, HAVEN_FOURTH].forEach((p, i) => {
    const on = touchesIcicle(p.icicle, feet);
    const fresh = on && !state.touching[i];
    state.touching[i] = on;
    if (i === 3) {
      if (fresh && state.last == null) { state.last = now; touched.push(i); }
      return;
    }
    if (state.at[i] != null && now - state.at[i] >= HAVEN_TIMES.up) {
      state.at[i] = null;
      stood.push(i);
    }
    if (fresh && state.at[i] == null) {
      state.at[i] = now;
      touched.push(i);
    }
    // Its next height from the moment the old one is gone.
    if (state.at[i] != null && now - state.at[i] >= HAVEN_TIMES.gone && state.changed?.[i] !== state.at[i]) {
      state.changed = { ...state.changed, [i]: state.at[i] };
      state.heights[i] = (state.heights[i] + 1) % HAVEN_HEIGHTS.length;
    }
  });
  return { touched, stood };
}

const ramp = (t, from, to) => Math.min(1, Math.max(0, (t - from) / (to - from)));

/** Pillar i (0 to 2) now: its height, how solid it looks, whether you can stand on it, the fire, and the falling icicle (0..1, null when none). */
export function pillarNow(state, i, now) {
  const p = HAVEN_PILLARS[i];
  const height = state.heights[i];
  if (state.at[i] == null) return { ...p.at[height], height, alpha: 1, solid: true, fire: 0, drop: null };
  const t = now - state.at[i];
  const T = HAVEN_TIMES;
  const alpha = t < T.gone ? 1 - ramp(t, T.melt, T.gone) : ramp(t, T.stand, T.up);
  const fire = Math.min(ramp(t, 0, T.flare), 1 - ramp(t, T.out, T.dark));
  const drop = t >= T.fall && t < T.up ? ramp(t, T.fall, T.stand) ** 2 : null;
  return { ...p.at[height], height, alpha, solid: t < T.melt || t >= T.stand, fire, drop };
}

/** The fourth now: the branch's icicle (how far it has fallen, 0..1), the big one's fall, and the pillar. */
export function fourthNow(state, now) {
  if (state.last == null) return { loose: 0, drop: 0, alpha: 0, solid: false };
  const t = now - state.last;
  const L = HAVEN_LAST;
  return { loose: ramp(t, L.loose, L.loose + L.looseMs) ** 2, drop: ramp(t, L.fall, L.stand) ** 2, alpha: ramp(t, L.stand, L.up), solid: t >= L.stand };
}

/** QA trail: "short,middle,short" with * on one that is changing, and "+4" once the fourth stands. */
export function havenSummary(state, now) {
  return state.heights.map((h, i) => HAVEN_HEIGHTS[h] + (state.at[i] == null ? '' : '*')).join(',') + (fourthNow(state, now).solid ? '+4' : '');
}
