/**
 * The view from a roof (#2089, ours, inventions roof-horizon). Osprey: "when I climb out on my roof all I see is the
 * empty sky. I was hoping I would see the panorama of the world around me." Austin 2026-12-29: whether you stand on
 * the roof or jump off the back of it, the background stays more or less the same, but for a small change of
 * perspective with the height.
 *
 * So a home's yard has one background. Its style's own layers (the mountains, hills and trees behind the field) follow
 * the view up nearly all the way, the nearer ones a little less, and the field runs on back under them. On the ground
 * they stand exactly where the style puts them; from the roof the same hills stand behind you; in between they move
 * as smoothly as the view does. The sun and moon go with the furthest hills. A taller house's roof is a scene of its
 * own over the same yard, so it is measured from the same ground and the same left end (homes-feature.js drawLandscape
 * `view`), and nothing jumps when you leap off it.
 *
 * PURE: how far each layer follows. The drawing is homes-feature.js drawLandscape.
 */

export const ROOF_VIEW = Object.freeze({
  /** The furthest layer falls behind a climbing view by this share of the climb... */
  far: 0.05,
  /** ...and a layer at parallax `f` by this much more, times f: nearer things sink further, as they do sideways. */
  near: 0.2,
  /** A layer's own ground strip runs this far on down (world px), for the little the layers part from each other. */
  strip: 240,
});

/** PURE: how far the location view's bottom (`camY` + `viewH`) stands over `restBottom`, where it rests on the ground (px, never under 0). */
export function roofViewClimb(restBottom, camY, viewH) {
  const v = Number(restBottom) - (Number(camY) + Number(viewH));
  return Number.isFinite(v) ? Math.max(0, v) : 0;
}

/** PURE: how far up a layer at parallax `f` goes with a view that has climbed `climb`. One that scrolls with the ground (f 1) stays on it. */
export function roofViewRise(climb, f, cfg = ROOF_VIEW) {
  const depth = Number(f);
  if (!(depth < 1) || !(climb > 0)) return 0;
  return climb * (1 - cfg.far - cfg.near * Math.max(0, depth));
}
