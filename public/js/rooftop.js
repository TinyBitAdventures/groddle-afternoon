/**
 * Rooftops (#1008 / #1009; ours, inventions flat-roof-lines, tower-flat-top-line, rooftop-jump-off).
 * Austin 2026-12-05: "Similar to the apartments, I like the idea of being able to jump off of houses/towers
 * roofs. Maybe we extend houses/towers to be able to go up on the roof but only if it's a flat design";
 * then "The idea is this turns into the perfect place to view the night sky. Also want to allow jumping off
 * the roof like the apartment jump off."
 *
 * The roofs themselves are lines a flat-roofed house (lot-houses.js lotHouseRoofLines) or a flat Tower top
 * (home-tower.js towerRoofLines) stands, each marked `roof: true`. PURE: which roof a player stands on, and
 * when a drop off one counts as a jump off (the apartment balcony's way down, features/balcony-jump-feature.js).
 */

/** A drop this far below the roof the feet left (px) is a jump off; a hop between a roof's own tiers is not. */
export const ROOF_JUMP = Object.freeze({
  minDrop: 120,
  /** Feet this close over a roof line (px) stand on it. */
  footSlack: 2,
});

/** PURE: the roof line under the feet `p` ({ x, y, onGround }) among `platforms`, or null. */
export function roofUnder(platforms, p) {
  if (!p || p.onGround !== true || !Array.isArray(platforms)) return null;
  for (const l of platforms) {
    if (l?.roof !== true) continue;
    const lo = Math.min(l.x1, l.x2);
    const hi = Math.max(l.x1, l.x2);
    if (p.x < lo || p.x > hi) continue;
    const y = l.x2 === l.x1 ? l.y1 : l.y1 + ((l.y2 - l.y1) * (p.x - l.x1)) / (l.x2 - l.x1);
    if (Math.abs(p.y - y) <= ROOF_JUMP.footSlack) return l;
  }
  return null;
}

/**
 * PURE: one tick of the jump-off watch. `state` null or { fromY } (the roof the feet last stood on), `p`
 * the player, `platforms` the street's lines. Returns { state, landed }: landed true once, on the tick
 * the feet come down on a floor at least ROOF_JUMP.minDrop under that roof. A climb (a ladder down) is
 * never a jump off.
 */
export function roofJumpStep(state, p, platforms) {
  if (!p || p.climbing) return { state: null, landed: false };
  const roof = roofUnder(platforms, p);
  if (roof) return { state: { fromY: p.y }, landed: false };
  if (!state || p.onGround !== true) return { state, landed: false };
  return { state: null, landed: p.y - state.fromY >= ROOF_JUMP.minDrop };
}
