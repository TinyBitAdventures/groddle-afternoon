/**
 * Sliding down a snowy roof (I1391; ours, inventions roof-slide). Austin 2026-12-31: "Yes go ahead and try building
 * Sliding down the gingerbread and cabin roofs."
 *
 * Stand on the slope of a roof marked `slide` (js/lot-houses.js SLIDE_ROOFS, lotHouseRoofLines) and hold Down: you sit and go
 * down it faster and faster, over its eave and off into the snow. Never without being asked: walking on the roof stays as it
 * was. Let go of Down and you go on to the eave; Jump leaves the roof with the speed you have.
 *
 * PURE: units are px and 60 fps frames, as js/avatar-step.js. features/roof-slide-feature.js moves the avatar.
 */
export const ROOF_SLIDE = Object.freeze({
  /**
   * A line this steep or steeper (px down per px across) is a slope; a ridge is not. It was 0.5, which most of the roofs over
   * the winter homes' rooms are not, so Down did nothing there (Austin and players, 2027-01-01).
   */
  slope: 0.27,
  /** The push down the roof, a frame, times the slope's own share of straight down; and the speed it ends at. */
  accel: 0.3,
  start: 1.2,
  max: 9,
  /** Feet this near a line are on it: walking down a steep roof leaves it by a few px each step. */
  near: 14,
});

const yOn = (l, x) => l.y1 + ((l.y2 - l.y1) * (x - l.x1)) / (l.x2 - l.x1);
const steepness = (l) => (l.x2 === l.x1 ? 0 : (l.y2 - l.y1) / (l.x2 - l.x1));

/** The slope under the feet (x, y) among `lines` that can be slid down: { line, dir } (dir: the way down, -1 or 1), or null. */
export function slideUnder(lines, x, y) {
  let best = null;
  for (const l of lines || []) {
    if (l?.slide !== true || x < l.x1 || x > l.x2) continue;
    const k = steepness(l);
    const off = Math.abs(y - yOn(l, x));
    if (Math.abs(k) >= ROOF_SLIDE.slope && off <= ROOF_SLIDE.near && (!best || off < best.off)) best = { line: l, dir: Math.sign(k), off };
  }
  return best && { line: best.line, dir: best.dir };
}

const LEAN_MOST = 0.75;
/**
 * How a Glitch sitting at (x, y) on a roof leans, radians (clockwise), so both ends of it are on the snow: the roof's own slope
 * from one end to the other, or under the seat alone at an eave, and never so far that they seem to fall. 0 off any roof (Austin 2027-01-01: "floating ... if you /sit").
 */
export function roofLean(lines, x, y, half = 16) {
  const roofs = (lines || []).filter((l) => l?.roof === true);
  const at = (px, near) => roofs.filter((l) => px >= l.x1 && px <= l.x2 && Math.abs(yOn(l, px) - y) <= near).map((l) => ({ l, y: yOn(l, px) }))
    .sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
  const seat = at(x, 6);
  if (!seat) return 0;
  const [a, b] = [at(x - half, half * 1.6), at(x + half, half * 1.6)];
  const angle = Math.atan(a && b ? (b.y - a.y) / (2 * half) : steepness(seat.l));
  return Math.max(-LEAN_MOST, Math.min(LEAN_MOST, angle));
}

/** Set off down `under` (slideUnder's answer) from x: the slide's state { line, dir, x, y, speed }. */
export const startSlide = ({ line, dir }, x) => ({ line, dir, x, y: yOn(line, x), speed: ROOF_SLIDE.start });

/** The next line of the roof the same way down, or null at the eave. */
function nextDown(lines, { line, dir }) {
  const [x, y] = dir > 0 ? [line.x2, line.y2] : [line.x1, line.y1];
  return (lines || []).find((l) => l !== line && l?.slide === true && Math.abs((dir > 0 ? l.x1 : l.x2) - x) <= 1 && Math.abs((dir > 0 ? l.y1 : l.y2) - y) <= 1 && Math.sign(steepness(l)) === dir) || null;
}

/** Along the roof as it goes: { vx, vy, angle } of a slide, px a frame and radians (0 level, up to a right angle, always positive). */
export function slideHeading({ line, dir, speed }) {
  const angle = Math.atan(Math.abs(steepness(line)));
  return { vx: dir * speed * Math.cos(angle), vy: speed * Math.sin(angle), angle };
}

/** One frame (or part of one) of a slide. Mutates and returns it; `off` true once it is over the eave, x and y just past it. */
export function stepSlide(s, lines, dt = 1) {
  s.speed = Math.min(ROOF_SLIDE.max, s.speed + ROOF_SLIDE.accel * Math.sin(slideHeading(s).angle) * dt);
  let left = s.speed * dt;
  while (left > 0) {
    const { angle } = slideHeading(s);
    const end = s.dir > 0 ? s.line.x2 : s.line.x1;
    const across = left * Math.cos(angle);
    const room = Math.abs(end - s.x);
    if (across <= room) {
      s.x += s.dir * across;
      s.y = yOn(s.line, s.x);
      return s;
    }
    left -= room / Math.cos(angle);
    const next = nextDown(lines, s);
    if (!next) return Object.assign(s, { x: end + s.dir, y: yOn(s.line, end), off: true });
    Object.assign(s, { line: next, x: end, y: yOn(next, end) });
  }
  return s;
}

/** How far short of a wall a slide stops, px; nearer than this, one does not start towards it. */
const WALL_GAP = 12;
/** The wall ({ x, yTop, yBot }) a body at height y meets going `dir` from x within `reach` px, or null: a winter home's far eave (js/snow-homes.js). */
export function wallAhead(walls, { x, y, dir }, reach = 0) {
  return (walls || []).find((w) => (w.x - x) * dir >= 0 && (w.x - x) * dir <= reach + WALL_GAP && y >= w.yTop && y <= w.yBot) || null;
}
/** Where a slide the way of `dir` stops for wall `w`. */
export const shortOf = (w, dir) => w.x - dir * WALL_GAP;
