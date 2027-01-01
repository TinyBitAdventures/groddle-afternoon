/**
 * SKY ORB (ours; lane skyorb previewed it, Austin 2026-12-12: "Let's include the weather improvements and the
 * sun/moon in the next release"): a sun by day and a moon by night that cross an outdoor street's sky with Ur's
 * clock, rising and setting. Players asked for one. On for everyone, solo and online, unless the player turns
 * "Sun and moon in the sky" off in Settings (js/sky-orb-setting.js); in solo `?skyorb=0` turns it off for QA.
 *
 * Glitch had no sun or moon that moved: a street's sky was its one gradient at every hour (sky-clock.js), and
 * the few suns and moons in its art were decos painted in place (Drifa's, Nottis's and Firozi's night streets
 * carry the `moon` deco in their sky layer; the Skill Quest rooms carry `sun_01a_newxp`; Starlit Night and
 * Radial Heights the smiling moon). This draws Tiny Speck's own pictures of those (CC0, assets/decos/groddle)
 * where a look has one, and simple discs of ours where it does not (SKY_ORB_ART).
 *
 * Online it is the same for everyone on a street: purely what this page draws from the shared game clock
 * (game-day.js, the hour every client computes from Date.now()), nothing sent to or read from the server.
 *
 * Where: only where the sky follows the clock (sky-clock.js ownSkyReason null, NIGHT TINT on: so never a place
 * with its own light, a dark painted sky, a cave hub or a quest room), only with open sky in the view (indoors.js
 * indoorReason null for the scene, game.js skyOrbSky: the house's room shows its back yard's sky, so the yard's moon
 * too, behind the house's walls), and never on a street that
 * paints its own sun or moon (streetOwnOrb; a home street's landscape too, lookOwnOrb): Glitch drew one body there,
 * so the street keeps its own and neither of ours comes, by day or by night. Drawn in the street's sky view, over the gradient and its stars,
 * behind every layer, so hills and trees cover it.
 *
 * In the world, not on the screen (Austin 2026-12-12, unified model #1394 / #1402 / #1265):
 * - Vertical: anchored to a static per-street or per-landscape horizon (`horizonY`, computed once from the
 *   farthest painted layer's land/water decos on public streets via `streetSkyHorizon`, or from the landscape's
 *   static horizon on home streets, back yards, and neighbour streets), rising by a fixed sky band (`ORB_SKY_H`)
 *   into the open sky above the mountains/water and setting behind them, never below them. Never clamped against
 *   the viewport top (`camY`), so jumping moves the sun/moon by 0 px in world space.
 * - Horizontal: a gentle celestial drift (`ORB_DEPTH = 0.28`) on public streets, strictly slower than their farthest
 *   hills so it drifts smoothly without sticking to your head (old home `f = 0.08`) or vanishing after two screens
 *   (old public-street `layer` `f = 0.65-1.0`); a home landscape's own, just slower than its first tree row (#1627,
 *   homeOrbDepth: about 0.155 in Sunset Strip), so the moon stays behind its trees.
 *
 * The home street and a house's back yard (homes-feature.js drawLandscape, its clockSkyView: Austin 2026-12-13, "back
 * yards get the sun and moon too") and a neighbour's street from the Visiting Stone have it too, using the same
 * static horizon-anchored vertical band and gentle celestial horizontal drift (the yard's seen from the house's room
 * too, as its sky is: no pop at the door); a house with no yard, its upper floors, a Tower floor, a treehouse and an
 * apartment never do (their backgrounds have no sky orb layer, and a room-only scene is indoors).
 *
 * QA flags, solo only (/play/online/ strips its query, and skyOrbOptions ignores them with `qa` false):
 * `skyorb=0|1` (off, or on whatever the setting says), `skyorbstyle=soft|classic|minimal`, `skyorbsize=s|m|l`,
 * `skyorbtime=<0-24>` (pins the game hour the sky shows: game.js dametimeDisplayNow), `skyorbmoon=full|half|crescent`
 * (else the game day's phase, moonPhaseForDay), `skyorbdepth=<0-1>|layer|auto`, `skyorbpanel=1` (a small panel to
 * change them live).
 *
 * Pure: numbers and strings only. features/sky-orb-feature.js draws it.
 */

export const SKY_ORB_STYLES = Object.freeze(['soft', 'classic', 'minimal']);
export const SKY_ORB_SIZES = Object.freeze({ s: 0.72, m: 1, l: 1.4 });
export const SKY_ORB_PHASES = Object.freeze(['full', 'half', 'crescent']);

/** The look everyone sees (and a bare `?skyorb=1`). */
export const SKY_ORB_DEFAULTS = Object.freeze({ style: 'classic', size: 'm' });

/**
 * The game hours each body is over the horizon. The sun is up from the start of dawn (sky-clock.js SKY_KEYS: dawn
 * whole from 6) until dusk has gone (night from 21.25); the moon rises in dusk and sets in dawn, so for a little
 * while at each end both are low in the sky, faded.
 */
export const SUN_HOURS = Object.freeze({ rise: 5.25, set: 20.75 });
export const MOON_HOURS = Object.freeze({ rise: 19.75, set: 6.25 });

/**
 * Where the arc runs: `left` and `right` are fractions of the sky layer's width (east, where it rises, to west),
 * `horizon` and `peak` fractions of the location viewport's height measured as if the layer's bottom were the
 * view's (orbInSky). `horizon` sits a little under the middle, where most streets' far hills already stand, so a
 * body low in the sky slips behind them.
 */
export const ORB_ARC = Object.freeze({ left: 0.1, right: 0.9, horizon: 0.6, peak: 0.22 });

/**
 * The highest a body's centre goes, as a share of the view's height from its top (orbInSky): on an upright phone
 * the far layer can carry the arc up under the top bar and the street name (WebKit iPhone check, lane skyship).
 */
export const ORB_TOP = 0.17;


/**
 * Each style's pictures and sizes (view px across at size m, alpha at the top of the arc; a moon's `lift` is the
 * strength of its added copy, against the night tint). `art` names a Tiny
 * Speck deco in assets/decos/groddle (CC0); null is a disc drawn in code (ours).
 * - soft: Tiny Speck's soft glowing sun (sun_01a_newxp, the Skill Quest rooms' sky) and their soft crescent
 *   (`moon`, Drifa's and Nottis's night sky); full and half moons are a pale disc of ours with the crescent's colour.
 * - classic: Tiny Speck's illustrated sun with rays (sun_asset_plain) and their cheese moon with craters
 *   (moon_asset_plain), both from The Greedy Street Spirit's sky and Starlit Night.
 * - minimal: a small pale disc of ours for each, no rays, no glow.
 */
export const SKY_ORB_ART = Object.freeze({
  soft: {
    sun: { art: 'sun_01a_newxp', px: 170, alpha: 0.82 },
    moon: { art: null, px: 46, alpha: 0.9, colour: 0xdbe6f5, glow: 0.22, lift: 0.35 },
    crescent: { art: 'moon', px: 58, alpha: 1, lift: 0.5 },
  },
  classic: {
    sun: { art: 'sun_asset_plain', px: 88, alpha: 0.9 },
    moon: { art: 'moon_asset_plain', px: 56, alpha: 0.95, glow: 0.16, lift: 0.3 },
  },
  minimal: {
    sun: { art: null, px: 26, alpha: 0.7, colour: 0xfff4d6 },
    moon: { art: null, px: 20, alpha: 0.7, colour: 0xeef2fb, lift: 0.25 },
  },
});

/** The Tiny Speck decos a street may paint its own sun or moon with: it keeps its own, and no orb comes. */
export const OWN_ORB_DECOS = Object.freeze([
  'sun_01a_newxp', 'sun_asset_plain', 'sun_asset_smile', 'sun_horizon_lines_01a_newxp',
  'moon', 'k02_moon', 'moon_asset_plain', 'moon_asset_smile', 'k03_planet_01',
]);
const OWN_ORB_SET = new Set(OWN_ORB_DECOS);

const ON = /^(1|on|true|yes)$/i;
const OFF = /^(0|off|false|no)$/i;

/**
 * PURE: the sun and moon's options, or null when they are off. `get(name)` gives a query parameter or null;
 * `setting` the player's Settings choice (js/sky-orb-setting.js, on by default); `qa` false (multiplayer) ignores
 * every flag. In solo `skyorb=0` turns it off and `skyorb=1` on whatever the setting says; the other flags change
 * the look. Unknown values fall back to the defaults; `hour` is null unless pinned.
 */
export function skyOrbOptions(get, { setting = true, qa = true } = {}) {
  const read = (k) => {
    if (!qa) return '';
    try { return String(get?.(k) ?? '').trim().toLowerCase(); } catch { return ''; }
  };
  const flag = read('skyorb');
  if (OFF.test(flag)) return null;
  if (!ON.test(flag) && setting === false) return null;
  const style = SKY_ORB_STYLES.includes(read('skyorbstyle')) ? read('skyorbstyle') : SKY_ORB_DEFAULTS.style;
  const size = Object.prototype.hasOwnProperty.call(SKY_ORB_SIZES, read('skyorbsize')) ? read('skyorbsize') : SKY_ORB_DEFAULTS.size;
  const phase = SKY_ORB_PHASES.includes(read('skyorbmoon')) ? read('skyorbmoon') : null;
  return { style, size, phase, hour: skyOrbHour(read('skyorbtime')), panel: ON.test(read('skyorbpanel')), depth: skyOrbDepth(read('skyorbdepth')) };
}

/**
 * Gentle celestial horizontal drift (#1265 / #1402): how much of the camera's horizontal travel the sun or
 * moon drifts against on public streets (home landscapes set their own since #1627: homeOrbDepth). Strictly slower than public streets'
 * farthest hills (0.45-1.0) so mountains pass in front of the orb, and fast enough to feel grounded in the world
 * without sticking to the player's head (old home f = 0.08) or vanishing after two screens.
 */
export const ORB_DEPTH = 0.28;

/**
 * #1627 (Austin 2026-12-20, call 196 A): a home landscape (the home street, a back yard, a neighbour's street) sets its
 * own drift from its layers' parallax `f`, just slower than its first tree row, so the moon stays behind the trees
 * (at 0.28 it kept pace with Sunset Strip's first conifers, 0.25, and looked close). `HOME_ORB_ROW_F`: the first
 * layer at least this fast, after the farthest, is the first row in front of the far scenery (Sunset Strip's
 * conifers 0.25, Birch Grove's pine cluster 0.14; a slower one is more distant hills, cliffs or clouds).
 * `HOME_ORB_BETWEEN`: how far from the farthest layer toward that row the orb sits (Sunset Strip 0.06 to 0.25:
 * 0.155). `HOME_ORB_MIN_DEPTH`: never slower than this, so it does not follow you about again (the #1402 report
 * came from riding the farthest layer, 0.06 to 0.08). `HOME_ORB_ROW_GAP`: always at least this much slower than the row.
 */
export const HOME_ORB_ROW_F = 0.14;
export const HOME_ORB_BETWEEN = 0.5;
export const HOME_ORB_MIN_DEPTH = 0.12;
export const HOME_ORB_ROW_GAP = 0.02;

/**
 * PURE (#1627): a home landscape's sun and moon drift from its `layers` (each `{ f, items, band }`, as in
 * home-styles-data.js looks): between its farthest layer and its first tree row (HOME_ORB_* above), never slower than
 * the farthest layer. A colour band alone and a layer that only paints a sun or moon are not scenery. With no row in
 * front of the far scenery, `ORB_DEPTH`.
 */
export function homeOrbDepth(layers) {
  const fs = [];
  for (const layer of layers || []) {
    const f = Number(layer?.f);
    if (!Number.isFinite(f) || f < 0 || f >= 1) continue;
    const items = Array.isArray(layer.items) ? layer.items : [];
    if (!items.length && layer.band) continue;
    if (items.length && items.every((it) => OWN_ORB_SET.has(String(it?.s ?? '').replace(/\.svg$/, '')))) continue;
    fs.push(f);
  }
  fs.sort((a, b) => a - b);
  const far = fs[0];
  const row = fs.find((f, i) => i > 0 && f >= HOME_ORB_ROW_F);
  if (far === undefined || row === undefined) return ORB_DEPTH;
  const between = far + (row - far) * HOME_ORB_BETWEEN;
  const d = Math.max(far, Math.min(Math.max(between, HOME_ORB_MIN_DEPTH), row - HOME_ORB_ROW_GAP));
  return Math.round(d * 1000) / 1000;
}

/**
 * PURE (#1627): the drift the sky orb layer uses: a QA `?skyorbdepth=` other than the default wins; otherwise the
 * scene's own (`orbDepth` on a home landscape's orb layer, homeOrbDepth), else `ORB_DEPTH` (public streets).
 */
export function sceneOrbDepth(option, sceneDepth) {
  if (option !== undefined && option !== null && option !== ORB_DEPTH) return option;
  const d = Number(sceneDepth);
  return Number.isFinite(d) && d > 0 && d < 1 ? d : ORB_DEPTH;
}

/**
 * The height of the fixed sky band used to scale the orb's arc lift above the static horizon (`horizonY`), in layer
 * or world px: `(ORB_ARC.horizon - ORB_ARC.peak) * ORB_SKY_H` (~182 px) from horizon to noon/midnight peak. Fixed
 * rather than viewport-derived so the orb's world Y stays static across window resizes, zoom changes, and jumps.
 */
export const ORB_SKY_H = 480;

/**
 * Minimum padding (layer px) from a street sky layer's top and bottom edges when clamping `streetSkyHorizon`,
 * keeping the orb arc cleanly inside the sky layer.
 */
export const ORB_HORIZON_PAD = 40;

/** Sprite-name pattern for sky-only air decos (clouds, stars, rays, rainbows, sky panels) ignored by `streetSkyHorizon`. */
const SKY_AIR_DECO_RE = /cloud|sky|star|mist|fog|haze|glow|ray|shaft|sun|moon|bird|rainbow|aurora|light_beam|gradient|backdrop/i;

/**
 * PURE (#1394): compute a static per-street `horizonY` (in the sky layer's 0..layerH coordinates) once from the
 * layer's non-cloud/non-sky land and water decos. Anchors the orb's rise/set horizon to the upper edge of distant
 * mountains, hills, and water so the orb arc always runs in the open sky above them and sets behind them, never
 * below them.
 *
 * When a street's far layer carries tall silhouette backdrops (trees or cliffs extending from near the top of the
 * layer down into the lower band), lifts the horizon toward the band top capped by both `medBot` and
 * `medTop + arcLift` so the noon peak stays at or above `medTop` and visible from ground level. With no land/water
 * decos, falls back to the classic band baseline (`layerH - (1 - ORB_ARC.horizon) * band`).
 */
export function streetSkyHorizon(skyLayer, layerH, { local = true, topOffset = 0, fallbackLayers = [] } = {}) {
  const lh = Number(layerH) || Number(skyLayer?.h) || 0;
  if (!(lh > 0)) return 0;
  const band = Math.min(lh, ORB_SKY_H);
  const arcLift = (ORB_ARC.horizon - ORB_ARC.peak) * band;
  const fallback = lh - (1 - ORB_ARC.horizon) * band;
  const collect = (layer, isLocal) => {
    const srcH = Number(layer?.h) || lh;
    const scaleY = srcH > 0 ? lh / srcH : 1;
    const yOff = isLocal ? 0 : -(Number(topOffset) || 0);
    const tops = [];
    const bots = [];
    for (const d of layer?.decos || []) {
      if (!d || d.hidden) continue;
      if (SKY_AIR_DECO_RE.test(String(d.sprite || ''))) continue;
      const h = Math.max(0, Number(d.h) || 0) * scaleY;
      const w = Math.max(0, Number(d.w) || 0);
      if (!(h > 0 || w > 0)) continue;
      const bot = ((Number(d.y) || 0) + yOff) * scaleY;
      const top = bot - h;
      if (bot <= 0 || top >= lh) continue;
      tops.push(top);
      bots.push(bot);
    }
    return { tops, bots };
  };
  let { tops, bots } = collect(skyLayer, local);
  // #2311: if the backmost sky layer has only clouds (e.g. Balzare/Roobric tall streets), check the next far mountain/land layer.
  if (!tops.length && Array.isArray(fallbackLayers)) {
    for (const fl of fallbackLayers) {
      if (!fl || fl === skyLayer) continue;
      const got = collect(fl.layer || fl, fl.local ?? local);
      if (got.tops.length) {
        tops = got.tops;
        bots = got.bots;
        break;
      }
    }
  }
  if (!tops.length) return fallback;
  tops.sort((a, b) => a - b);
  bots.sort((a, b) => a - b);
  const medTop = tops[Math.floor(tops.length / 2)];
  const medBot = bots[Math.floor(bots.length / 2)];
  let raw = medTop;
  const bandTop = lh - band;
  if (raw < bandTop && medBot > bandTop) {
    raw = Math.min(medBot, bandTop, medTop + arcLift);
  }
  const pad = Math.min(ORB_HORIZON_PAD, lh * 0.1);
  const minH = Math.min(lh, arcLift + pad);
  const maxH = Math.max(minH, lh - pad);
  return Math.min(maxH, Math.max(minH, raw));
}

/**
 * `?skyorbdepth=auto` QA mode only: caps horizontal drift across a whole street to this share of the view's width.
 */
export const ORB_SPAN = 0.4;

/** PURE: the horizontal drift depth used on a street `streetW` wide seen through a view `vpW` wide, for a depth flag value. */
export function orbDepthFor(depth, streetW, vpW) {
  if (depth === 'layer') return 'layer';
  if (typeof depth === 'number' && Number.isFinite(depth)) return depth;
  if (depth === 'auto') {
    const run = Number(streetW) - Number(vpW);
    if (!(run > 0) || !(vpW > 0)) return ORB_DEPTH;
    return Math.min(ORB_DEPTH, (ORB_SPAN * vpW) / run);
  }
  return ORB_DEPTH;
}

/** PURE: the depth flag's value: `ORB_DEPTH` (default gentle celestial drift), a number 0 to 1, 'layer', or 'auto'. */
export function skyOrbDepth(text) {
  const s = String(text ?? '').trim().toLowerCase();
  if (s === 'layer') return 'layer';
  if (s === 'auto') return 'auto';
  if (/^(0(\.\d+)?|1(\.0+)?|\.\d+)$/.test(s)) return Number(s);
  return ORB_DEPTH;
}

/** PURE: a pinned game hour (0 to 24, fractions allowed: 6.5 is 6:30) from the flag's text, or null. */
export function skyOrbHour(text) {
  const s = String(text ?? '').trim();
  if (!/^\d{1,2}(\.\d+)?$/.test(s)) return null;
  const h = Number(s);
  return h >= 0 && h <= 24 ? h % 24 : null;
}

/** PURE: the hour and minute game.js pins the display clock to for a pinned hour. */
export function pinnedClock(hour) {
  const h = ((Number(hour) % 24) + 24) % 24;
  const whole = Math.floor(h);
  return { hour: whole, minute: Math.min(59, Math.round((h - whole) * 60)) };
}

/** PURE: the moon's phase on a game day (one turn every eight days, Ur's week), when the flag does not pick one. */
export function moonPhaseForDay(dayOfYear) {
  const turn = ['full', 'full', 'half', 'crescent', 'crescent', 'crescent', 'half', 'full'];
  const d = Math.floor(Number(dayOfYear) || 0);
  return turn[((d % 8) + 8) % 8];
}

/** PURE: how far a body is through its time over the horizon (0 rising, 1 setting), or null while it is down. */
export function orbProgress(hour, { rise, set }) {
  const h = ((Number(hour) % 24) + 24) % 24;
  const span = set > rise ? set - rise : set + 24 - rise;
  let since = h - rise;
  if (since < 0) since += 24;
  return since <= span ? since / span : null;
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * PURE: the bodies in the sky at game hour `hour`: [{ body: 'sun'|'moon', p, x, y, alpha, warm }]. x is a
 * fraction of the sky layer's width, y of the location viewport's height (ORB_ARC, orbInSky); `alpha` fades it out near the horizon (0 there, 1 from a third
 * of the way up); `warm` (the sun) is how much of the low sun's orange it takes. Empty never: at any hour one
 * of the two is up, and in the twilight overlap both.
 */
export function skyOrbsAt(hour) {
  const out = [];
  for (const [body, hours] of [['sun', SUN_HOURS], ['moon', MOON_HOURS]]) {
    const p = orbProgress(hour, hours);
    if (p === null) continue;
    const lift = Math.sin(Math.PI * p);
    out.push({
      body,
      p: Math.round(p * 10000) / 10000,
      x: ORB_ARC.left + (ORB_ARC.right - ORB_ARC.left) * p,
      y: ORB_ARC.horizon - (ORB_ARC.horizon - ORB_ARC.peak) * lift,
      alpha: Math.round(smooth(0.02, 0.42, lift) * 1000) / 1000,
      warm: body === 'sun' ? Math.round((1 - smooth(0.15, 0.55, lift)) * 1000) / 1000 : 0,
    });
  }
  return out;
}

/**
 * PURE: where a body at arc place `at` ({ x, y } from skyOrbsAt) stands in the view, in view px.
 *
 * Vertical (#1394, #1402): when `horizonY > 0`, anchored to the static horizon in layer/world coordinates
 * (`layerY + horizonY - (ORB_ARC.horizon - at.y) * band`), rising above `horizonY` in open sky and setting at
 * `horizonY` behind distant mountains/water. Never clamped relative to `vpH` or `camY`, so jumping produces
 * 0 px of vertical world-space bob. Without `horizonY`, falls back to `layerH` bottom or `vpH`.
 *
 * Horizontal (#1265, #1402, #1627): drifts by `depth` of the camera's travel (`ORB_DEPTH = 0.28` by default, a home
 * landscape's homeOrbDepth there) centered at mid-street so walking shifts the orb smoothly against the camera.
 * QA `?skyorbdepth=layer` still rides the farthest layer (`layerX + at.x * layerW`); `?skyorbdepth=auto` caps drift
 * across long narrow streets. `out`, when given, is filled and returned (zero per-frame allocations).
 */
export function orbInSky(
  at,
  {
    layerX = 0,
    layerY = 0,
    layerW = 0,
    layerH = 0,
    horizonY = 0,
    skyBandH = 0,
    vpW = 0,
    vpH = 0,
    camX = 0,
    streetW = 0,
    depth = ORB_DEPTH,
  } = {},
  out = null,
) {
  depth = orbDepthFor(depth, streetW, vpW);
  const ax = Number(at?.x) || 0;
  const ay = Number(at?.y) || 0;
  const o = out || {};

  if (Number.isFinite(horizonY) && horizonY > 0) {
    const band = skyBandH > 0 ? skyBandH : (layerH > 0 ? Math.min(layerH, ORB_SKY_H) : ORB_SKY_H);
    o.y = (Number(layerY) || 0) + horizonY - (ORB_ARC.horizon - ay) * band;
  } else if (layerH > 0) {
    const band = skyBandH > 0 ? skyBandH : Math.min(layerH, ORB_SKY_H);
    o.y = (Number(layerY) || 0) + layerH - (1 - ay) * band;
  } else {
    o.y = ay * vpH;
  }

  if (depth === 'layer') {
    const w = layerW > 0 ? layerW : vpW;
    const x0 = layerW > 0 ? layerX : 0;
    o.x = x0 + ax * w;
    return o;
  }
  const mid = streetW > vpW ? (streetW - vpW) / 2 : 0;
  o.x = ax * vpW - ((Number(camX) || 0) - mid) * (Number(depth) || 0);
  return o;
}

/**
 * #2222: high ground lifts the horizon. On a street or a home many screens tall (the large Alakol house's roof garden)
 * the far hills stand still behind you, so from the top the sun and moon crossed the sky under your feet. Osprey: "the
 * far horizon should be tied to the level of the platform I am standing on".
 *
 * So the arc's horizon is never lower than `clear` px over the floor you last stood on. A jump does not move that
 * floor (#1402: no bob); landing somewhere more than `step` px away does, a climb does as it goes, and so does a fall,
 * and the sun or moon glides there (`easeMs`). Where the street's own horizon is already above your head nothing changes.
 */
export const ORB_FLOOR = Object.freeze({ clear: 40, step: 96, easeMs: 700 });

/**
 * PURE: the floor the horizon goes by, one tick on. `state` { at, y } (`at` the floor last stood on, `y` the eased one
 * the sky uses; null before the first) is changed in place and returned; `feet` the player's { y, onGround, climbing }.
 */
export function orbFloorStep(state, feet, dtMs = 16) {
  const y = Number(feet?.y);
  if (!Number.isFinite(y)) return state;
  if (state.at === null || state.y === null) {
    state.at = y;
    state.y = y;
    return state;
  }
  const settled = feet.onGround === true || feet.climbing === true;
  if ((settled && Math.abs(y - state.at) > ORB_FLOOR.step) || y - state.at > ORB_FLOOR.step) state.at = y;
  const left = state.at - state.y;
  state.y = Math.abs(left) < 0.5 ? state.at : state.y + left * (1 - Math.exp(-Math.max(0, Number(dtMs) || 0) / ORB_FLOOR.easeMs));
  return state;
}

/** PURE: how far up (px) the sun and moon go for a floor at `floorY`, the street's own horizon at `horizonY` (one space, y down). */
export function orbFloorLift(horizonY, floorY) {
  const lift = Number(horizonY) - (Number(floorY) - ORB_FLOOR.clear);
  return Number.isFinite(lift) ? Math.max(0, lift) : 0;
}

/**
 * A home with a roof to climb on (js/snow-homes.js snowSkyHome: { ground, top }, the yard's floor and the highest roof's): the sun and
 * moon keep one place in the view from the yard up to the highest roof, whichever way you go between them. They slid over the
 * sky for a second and more after every way up (Austin 2027-01-01: "They unrealistically change positions in the sky"), as
 * the camera was there long before their horizon was (orbFloorStep), and that horizon was another one on each floor.
 *
 * PURE: where the horizon is in the view, px from its top: where the yard has it (`yardY`), but with the whole arc in the view, and over the
 * feet of whoever stands on the highest roof, `topFeetY` from the view's top.
 */
export function orbHomeLine({ yardY, vpH, topFeetY }) {
  const arc = (ORB_ARC.horizon - ORB_ARC.peak) * ORB_SKY_H;
  return Math.min(Math.max(Number(yardY) || 0, arc + ORB_TOP * vpH), topFeetY - ORB_FLOOR.clear);
}

/** A jump this much harder than a plain one is on its way somewhere (a Triple Jump's third, up to a roof). */
const STRONG_JUMP = 1.15 * (570 / 60);

/**
 * PURE: the camera such a home's sky goes by, one tick on: the view's own, but for a plain jump, which moves the view and not the sky
 * (#1402). `state` { cam, last, jump, air } (nulls and falses at first) is changed in place and returned; `feet` the player's
 * { onGround, climbing, vy }, `camY` the view's top in the world.
 */
export function orbCameraStep(state, feet, camY, dtMs = 16) {
  if (state.cam === null) return Object.assign(state, { cam: camY, last: camY, jump: false, air: false });
  const moved = camY - state.last;
  state.last = camY;
  const vy = Number(feet?.vy) || 0;
  const air = Boolean(feet) && feet.onGround !== true && feet.climbing !== true;
  if (air && !state.air) state.jump = vy < 0;
  // Harder than a plain jump, or down past where it began: not one any more.
  if (air && state.jump && (vy < -STRONG_JUMP || camY - state.cam > 8)) state.jump = false;
  // Landed, and the view back at rest. A view that went further than any jump takes it was moved there.
  if (!air && state.jump && Math.abs(moved) < 0.25) state.jump = false;
  state.air = air;
  if (Math.abs(moved) > ORB_FLOOR.step * 2) return Object.assign(state, { cam: camY, jump: false });
  if (state.jump) return state;
  state.cam += moved;
  const left = camY - state.cam;
  state.cam = Math.abs(left) < 0.5 ? camY : state.cam + left * (1 - Math.exp(-Math.max(0, Number(dtMs) || 0) / ORB_FLOOR.easeMs));
  return state;
}

/**
 * PURE: the sun or moon deco a street paints in its own art (OWN_ORB_DECOS), or null. A street file's layers carry
 * their decos; a home scene (the home street, a neighbour's street) carries no layers, so game.js homeSkyFields
 * gives it `ownOrb` from its landscape (lookOwnOrb): Takia Taken and Whimsical Way paint Tiny Speck's crescent
 * `moon` in their sky (Austin 2026-12-13: "Just noticed a double moon").
 */
export function streetOwnOrb(street) {
  if (typeof street?.ownOrb === 'string' && street.ownOrb) return street.ownOrb;
  for (const layer of street?.layers || []) {
    for (const deco of layer?.decos || []) {
      if (OWN_ORB_SET.has(deco?.sprite)) return deco.sprite;
    }
  }
  return null;
}

/**
 * PURE: the sun or moon deco a home landscape look (js/home-styles-data.js EXTERIOR_STYLES `look`, a neighbour
 * scene's style) paints in its layers (an item or one of its alts; `moon_asset_plain.svg` counts as its deco), or null.
 */
export function lookOwnOrb(look) {
  for (const layer of look?.layers || []) {
    for (const item of layer?.items || []) {
      for (const piece of [item, ...(item?.alts || [])]) {
        const name = String(piece?.s ?? '').replace(/\.svg$/, '');
        if (OWN_ORB_SET.has(name)) return name;
      }
    }
  }
  return null;
}

/**
 * PURE: why no orb shows here, or null when it does. `options` from skyOrbOptions (null: turned off);
 * `followsClock` the street's sky follows the clock (game.js applySkyClock's `on`: sky-clock.js ownSkyReason null
 * and NIGHT TINT on); `indoor` js/indoors.js indoorReason; `ownOrb` streetOwnOrb; `layer` the view has a sky to
 * draw in.
 */
export function skyOrbReason({ options = null, followsClock = false, indoor = null, ownOrb = null, layer = false } = {}) {
  if (!options) return 'off';
  if (indoor) return `indoors: ${indoor}`;
  if (!followsClock) return 'the sky keeps its own light';
  if (ownOrb) return `the street paints its own (${ownOrb})`;
  if (!layer) return 'no sky view';
  return null;
}

/** PURE: the picture spec for a body in a style and moon phase (SKY_ORB_ART), its size scaled by `size`. */
export function orbArtFor(style, body, { phase = 'full', size = 'm' } = {}) {
  const set = SKY_ORB_ART[style] || SKY_ORB_ART[SKY_ORB_DEFAULTS.style];
  const spec = body === 'moon' && phase === 'crescent' && set.crescent ? set.crescent : set[body];
  const k = SKY_ORB_SIZES[size] || 1;
  return { ...spec, px: Math.round(spec.px * k), masked: body === 'moon' && phase !== 'full' && !(phase === 'crescent' && set.crescent) };
}
