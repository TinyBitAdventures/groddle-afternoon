/**
 * The view from a roof (#2089, ours, inventions roof-horizon; Austin 2026-12-29 on /explainer/dec-29-night-check, A:
 * "lift or layer a soft parallax distant horizon (hills, silhouettes, clouds matching the home's yard style) gently
 * above the roof line so stepping onto the roof rewards players with a scenic view without cluttering roof decor").
 * Osprey: "when I climb out on my roof all I see is the empty sky. I was hoping I would see the panorama of the
 * world around me."
 *
 * Glitch had no house roof to stand on (the roof walk is ours: roof-hatch.js, #1081, I745), so it never had to
 * show what lies past it. A home scene's far layers stand behind the yard at ground level, under the
 * roof line, so from up there the sky was empty. This is a second, distant copy of the scene's own furthest layers
 * (the yard style's own Tiny Speck pieces, CC0, nothing drawn new), each with the ground strip its layer
 * already stands on (homes-feature.js layerGround) run on down, kept near the eye as a far horizon is (it scrolls
 * sideways at its layer's own parallax, and only drifts a little up and down), and faded in only once the view has
 * climbed well over where it rests on the ground, so the yard looks exactly as before from below.
 *
 * House roofs only. The home street has none: from a Tower's top its own hills are in view, and a second row hung in
 * the sky over them.
 *
 * PURE: which layers, how far in it fades, where it stands. The drawing is homes-feature.js drawLandscape (`horizon`).
 */

export const ROOF_HORIZON = Object.freeze({
  /** How many of the style's furthest layers the horizon copies. */
  layers: 2,
  /** Behind the style's own layers (zIndex -90 and up), in front of the sky, the stars and the sun and moon (-99.4). */
  z: -95,
  /** The view's bottom this far over where it rests (world px): the horizon starts to show... */
  fadeFrom: 140,
  /** ...and is all there from here. */
  fadeTo: 300,
  /** Its nearest layer's ground line stands this far down the view (a little under the feet on a roof). */
  groundAt: 0.56,
  /** Past fadeTo it sinks this share of the extra climb down the view (a far horizon barely moves)... */
  drift: 0.12,
  /** ...at most this many px. */
  driftMax: 70,
  /** Each layer's ground strip runs this far down under its pieces, so nothing floats. */
  depth: 1600,
  /** At most this opaque, so the sky's haze shows through a little: further than the yard's own hills. */
  alpha: 0.92,
  /** Its pieces sit this share of their spacing along from the yard's own, so the two never line up. */
  shift: 0.5,
  /** Its pieces stand at most this share of their own width apart, so their rounded sides overlap into one ridge (the yard's own leave gaps its nearer layers fill). */
  close: 0.7,
  /** Drawn at this share of the yard's own size: further off. */
  scale: 0.72,
  /** The sky's own colours over it: this thick over its hills... */
  haze: 0.35,
  /** ...and this thick at its ground line and under it (the sky itself), where its pieces' bottoms would show: hills rising out of mist. */
  mist: 1,
  /** Clear down to this share of the view (the stars and the moon stay bright up high)... */
  hazeFrom: 0.18,
  /** ...`haze` thick from here... */
  hazeTo: 0.44,
  /** ...to this far over the ground line (groundAt), then thickening to `mist` this far under it. */
  mistAbove: 0.05,
  mistBelow: 0.01,
});

/**
 * PURE: the layers of `look` the horizon copies: its furthest (smallest parallax `f`) that stand on a ground
 * (`groundOf(look, layer)`, homes-feature.js layerGround, not null), up to ROOF_HORIZON.layers, furthest first.
 * Each { layer, li (its index in look.layers), ground }.
 */
export function roofHorizonLayers(look, groundOf, max = ROOF_HORIZON.layers) {
  const rows = [];
  (look?.layers || []).forEach((layer, li) => {
    if (!(layer?.items || []).length) return;
    const ground = groundOf(look, layer);
    if (ground) rows.push({ layer, li, ground });
  });
  rows.sort((a, b) => (Number(a.layer.f) || 0) - (Number(b.layer.f) || 0) || a.li - b.li);
  return rows.slice(0, Math.max(0, max));
}

/** PURE: how far the view's bottom (`camY` + `viewH`) stands over the world's bottom `worldH`, where it rests on the ground (px, never under 0). */
export function roofHorizonClimb(worldH, camY, viewH) {
  const v = Number(worldH) - (Number(camY) + Number(viewH));
  return Number.isFinite(v) ? Math.max(0, v) : 0;
}

/** PURE: the horizon's opacity at a climb (0 under fadeFrom, ROOF_HORIZON.alpha from fadeTo, smooth between). */
export function roofHorizonAlpha(climb, cfg = ROOF_HORIZON) {
  const t = Math.min(1, Math.max(0, (Number(climb) - cfg.fadeFrom) / (cfg.fadeTo - cfg.fadeFrom)));
  return t * t * (3 - 2 * t) * cfg.alpha;
}

/**
 * PURE: the horizon container's y, so its nearest layer's ground line (`groundY`, where it is drawn) stands
 * `groundAt` down the view (top `camY`, `viewH` tall), sinking a little as the view climbs past fadeTo.
 */
export function roofHorizonY({ camY, viewH, climb, groundY }, cfg = ROOF_HORIZON) {
  const drift = Math.min(cfg.driftMax, Math.max(0, (Number(climb) - cfg.fadeTo) * cfg.drift));
  return Math.round(Number(camY) + Number(viewH) * cfg.groundAt + drift - Number(groundY));
}

/**
 * PURE: a horizon copy of a layer's item: its pieces moved `shift` of their spacing along, so they stand between the
 * yard's own, and drawn closer together (`close` of the piece's drawn width) where the yard's spacing leaves gaps.
 */
export function roofHorizonItem(item, cfg = ROOF_HORIZON) {
  const every = Number(item?.every) || 0;
  const drawn = (Number(item?.w) || 0) * (Number(item?.scale) || 0);
  const step = drawn > 0 ? Math.min(every, Math.max(40, Math.round(drawn * cfg.close))) : every;
  return { ...item, every: step, offset: (Number(item?.offset) || 0) + Math.round(step * cfg.shift) };
}

/**
 * PURE: the haze's opacity stops [at, alpha] down a canvas the sky's height, where the location view is `ratio` of it
 * (the rest is the pack's strip under it), as shares of the most (`mist`, the sprite's own alpha).
 */
export function roofHorizonHazeStops(ratio = 1, cfg = ROOF_HORIZON) {
  const r = Math.min(1, Math.max(0.1, Number(ratio) || 1));
  const at = (v) => Math.min(1, Math.round(v * r * 1000) / 1000);
  return [
    [0, 0],
    [at(cfg.hazeFrom), 0],
    [at(cfg.hazeTo), Math.round((cfg.haze / cfg.mist) * 1000) / 1000],
    [at(Math.max(cfg.hazeTo, cfg.groundAt - cfg.mistAbove)), Math.round((cfg.haze / cfg.mist) * 1000) / 1000],
    [at(cfg.groundAt + cfg.mistBelow), 1],
    [1, 1],
  ];
}
