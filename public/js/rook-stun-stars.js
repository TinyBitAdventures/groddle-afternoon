/**
 * G892: the Rook badge's stun meter, Tiny Speck's own stars (glitch-client
 * TSEngineAssets/src/assets/graphics/rook_star_bg.png and rook_star_stars.png, CC0,
 * kept unchanged in assets/ui/). W531: 85 px wide, they went soft on a sharp screen, so the badge draws the same six
 * stars from their own measured shapes (ROOK_STAR_SHAPES) at the screen's sharpness.
 *
 * RookIncidentHeaderView.as:
 * - 86-110: rook_star_bg (85 x 50, the arc of empty stars) sits centred over the head;
 *   rook_star_stars (85 x 550, eleven 50 px frames, one more lit star each) is masked
 *   to one frame over it.
 * - updateStun 496-524: frame = floor(11 x stun / max_stun), at least the first star
 *   once any stun lands; a change flashes the stars five times (0.1 s out, 0.1 s back),
 * - moveStars 526-537: then empties them and, 0.5 s later, onStarTick 670-681 steps one
 *   frame each 100 ms (stars_timer) up to the new count.
 */

export const ROOK_STARS = Object.freeze({
  bg: 'assets/ui/rook_star_bg.png',
  stars: 'assets/ui/rook_star_stars.png',
  w: 85,
  h: 50,
  frames: 11,
  flashes: 5,
  flashMs: 100,
  restMs: 500,
  stepMs: 100,
});

/**
 * W531: the six stars of rook_star_stars.png's last frame, in its own px, fitted to its pixels: centre, tip radius,
 * turn in degrees, and the inner radius as a share of the tips'.
 */
export const ROOK_STAR_SHAPES = Object.freeze([
  [9.51, 38.5, 5.5, -27, 0.54],
  [12.33, 26.03, 6.04, -11.58, 0.56],
  [23.76, 14.4, 7.06, -26.33, 0.54],
  [42.12, 9.35, 8, 3.1, 0.52],
  [59.97, 17.36, 8.53, -24.16, 0.53],
  [72.64, 34.86, 11.5, 3.1, 0.52],
].map(Object.freeze));

/** How much of each star a lit frame shows: 1 whole, 0.5 its left half, 0 none (frame 0 is the first star, then half a star more each). */
export function litStars(frame) {
  return ROOK_STAR_SHAPES.map((_, i) => Math.min(1, Math.max(0, (frame + 2 - 2 * i) / 2)));
}

function starPath(g, [x, y, r, turn, inner]) {
  g.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = ((turn - 90 + 36 * i) * Math.PI) / 180;
    const d = i % 2 ? r * inner : r;
    g.lineTo(x + d * Math.cos(a), y + d * Math.sin(a));
  }
  g.closePath();
}

/** Draw the stars on a 2D canvas already scaled to the arc's px: lit (gold in a pale edge) or empty (a dent lit from below). */
export function drawRookStars(g, lit) {
  g.lineJoin = 'round';
  for (const s of ROOK_STAR_SHAPES) {
    const [x, y, r] = s;
    g.save();
    starPath(g, s);
    if (lit) {
      g.strokeStyle = 'rgba(255, 255, 255, 0.62)';
      g.lineWidth = 2.4;
      g.stroke();
      const fill = g.createLinearGradient(x - r * 0.35, y - r * 0.75, x + r * 0.35, y + r * 0.85);
      fill.addColorStop(0, '#fef7b3');
      fill.addColorStop(0.5, '#ffe600');
      fill.addColorStop(1, '#d6bb12');
      g.fillStyle = fill;
      g.fill();
    } else {
      g.fillStyle = 'rgba(0, 0, 0, 0.05)';
      g.fill();
      g.clip();
      const edge = g.createLinearGradient(x, y - r * 0.5, x, y + r * 0.6);
      edge.addColorStop(0, 'rgba(255, 255, 255, 0)');
      edge.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
      g.strokeStyle = edge;
      g.lineWidth = 1.8;
      g.stroke();
    }
    g.restore();
  }
}

/** The lit frame for a stun share (0..1): -1 for none, else 0..10 (updateStun 504-511). */
export function stunStarFrame(perc) {
  const p = Math.min(1, Math.max(0, Number(perc) || 0));
  if (p <= 0) return -1;
  return Math.max(1, Math.floor(ROOK_STARS.frames * p + 1e-9)) - 1;
}

/** A fresh meter showing `frame` with nothing to animate. */
export function stunStarsState(frame = -1) {
  return { target: frame, from: frame, changedAt: -Infinity };
}

/**
 * What the meter shows at time t (ms) for the stun share `perc`: { frame (-1 none),
 * alpha, state }. A new target starts the flash (on the frame shown before), then
 * the empty rest, then the climb one frame per step.
 */
export function stepStunStars(state, perc, t) {
  const st = state || stunStarsState();
  const target = stunStarFrame(perc);
  const S = ROOK_STARS;
  const flashEnd = S.flashes * 2 * S.flashMs;
  const shownAt = (s, at) => {
    const e = at - s.changedAt;
    if (e < flashEnd) return s.from;
    if (e < flashEnd + S.restMs) return -1;
    const climbed = Math.floor((e - flashEnd - S.restMs) / S.stepMs) - 1;
    return s.target < 0 ? -1 : Math.min(s.target, climbed);
  };
  let next = st;
  if (target !== st.target) next = { target, from: shownAt(st, t), changedAt: t };
  const e = t - next.changedAt;
  // Each flash: out over 0.1 s, back over 0.1 s (linear tweens).
  const alpha = e < flashEnd ? Math.abs(((e % (2 * S.flashMs)) / S.flashMs) - 1) : 1;
  return { frame: shownAt(next, t), alpha, state: next };
}
