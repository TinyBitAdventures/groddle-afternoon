/**
 * DAY/NIGHT SKIES (#749, ours): the clock's sky drawn on a scene's own background, the part every
 * background that is not a public street shares (street-render.js draws a street's): the stars, the
 * meteor Graphics and the far pieces' tints, one look at a time (js/sky-clock.js skyLook).
 *
 * Used by the home street and back yard (features/homes-feature.js drawLandscape), the apartment's
 * balcony (apartmentBackground, #1044) and the Visiting Stone's neighbour streets
 * (features/neighbour-scene.js). A background that wants the clock's sky:
 *   - calls clockSkyView with `paint(look)` (redraw its sky: look null is its own day sky) and
 *     `tint(look)` (tint its far pieces by depth with farLayerTint; null puts them back);
 *   - puts its `setSkyLook`, `skyLookNow` and `meteorLayer` on the root, with `skyGradient`
 *     ({ top, bottom } hex, `ownStars`) and `homePlace` (sky-clock.js HOME_PLACES), and calls
 *     `place` from its updateParallax so the stars and meteors stay pinned to the view;
 *   - a background with a landscape under open sky (the home street, a house's back yard, a neighbour's street)
 *     also puts `skyOrbLayer` on the root, for the sun and moon (features/sky-orb-feature.js), with `streetW` its
 *     width, `horizonY` the world y where its field meets the hills (the arc spans the sky above it, not the ground
 *     under it) and `far` from farOrbLayer ({ f }: its farthest layer's parallax; `orb`: the drift its sun and moon
 *     take, just slower than its first tree row, #1627), so the moon stays behind its trees and does not follow you; from the back yard's
 *     room too, behind the house (its zIndex 0 over the layer's orbZ), as the yard's sky is. An apartment's balcony and a treehouse's ledge and yard
 *     are drawn without parallax (no far layer to ride), so they offer none.
 * game.js applySkyClock does the rest (the look once a game minute, the world tint, meteors).
 */
import { gradientColourAt, starField, starFieldOffsetX, starFieldWidth } from './sky-clock.js?v=1cff67cf';
import { ORB_DEPTH, ORB_SKY_H, homeOrbDepth } from './sky-orb.js?v=d80097ec';

/** Static offset (world px) above a home landscape's fieldTop (`horizonY`) where the distant hills' horizon sits. */
export const HOME_HORIZON_LIFT = 140;

/**
 * PURE (#1402): static world-Y horizon for a home/yard/neighbour landscape from its `fieldTop` (`horizonY`).
 * Distant hills stand up from `fieldTop`, so lifting by `HOME_HORIZON_LIFT` puts rise/set behind the distant
 * mountains and the noon peak cleanly in open sky, completely independent of `camY` (0 px jump-bob).
 */
export function homeSkyHorizon(horizonY) {
  const y = Number(horizonY) || 0;
  if (!(y > 0)) return 0;
  return y > HOME_HORIZON_LIFT ? y - HOME_HORIZON_LIFT : y;
}

/**
 * PURE: a home landscape's farthest painted layer ({ f }: the smallest parallax among its `layers`, each `{ f }`, kept
 * for `?skyorbdepth=layer`) and the drift its sun and moon take (`orb`: sky-orb.js homeOrbDepth, just slower than its
 * first tree row, #1627), or null with none (the body then keeps to the view).
 */
export function farOrbLayer(layers) {
  const fs = (layers || []).map((l) => Number(l?.f)).filter((f) => Number.isFinite(f) && f >= 0 && f < 1);
  return fs.length ? { f: Math.min(...fs), orb: homeOrbDepth(layers) } : null;
}

/**
 * #1880: how the profile's home street (js/home-layout-scene.js) scrolls what this view pins to the camera: not at
 * all, with the sky behind it (0; the street itself is 1).
 */
export const PROFILE_SKY_F = 0;

/** The star field's least size: drawn again wider for a wider view. */
export const STAR_FIELD_MIN = Object.freeze({ w: 2048, h: 900 });

/**
 * The clock sky on `parent` (a Pixi Container: sortable, or the pieces' order must not matter).
 * `starZ` / `meteorZ`: where the stars and the meteors stand among the parent's children (the stars
 * just over the sky, the meteors in front of the furthest piece and behind the nearer ones).
 * `orbZ`: the sun and moon's place, just over the stars and behind every piece.
 * Returns { setSkyLook(look) -> changed, skyLookNow(), meteorLayer(), skyOrbLayer(), place(camX, camY, vpW, skyH, vpH, rise) }.
 */
export function clockSkyView(PIXI, parent, { paint = () => {}, tint = () => {}, starZ = -99.5, meteorZ = -98.5, orbZ = -99.4, streetW = 0, horizonY = 0, far = null, field = STAR_FIELD_MIN } = {}) {
  let key = 'day';
  let now = null;
  let stars = null;
  let meteors = null;
  let orbs = null;
  let lastSkyH = 1;
  // #1717: stars share the landscape's sky-orb horizontal parallax depth (0 on non-parallax scenes like balconies).
  const starDepth = far ? (far.orb || ORB_DEPTH) : 0;
  const skyColourAt = (viewY) => (now ? gradientColourAt(now.stops, now.at, (Number(viewY) || 0) / Math.max(1, lastSkyH)) : null);
  const drawStars = (w, h) => {
    if (!stars) {
      stars = new PIXI.Graphics();
      stars.label = 'sky-stars';
      stars.zIndex = starZ;
      stars.homeLayoutF = PROFILE_SKY_F;
      parent.addChild(stars);
    } else {
      stars.clear();
    }
    for (const star of starField(w, h, 7)) stars.circle(star.x, star.y, star.r).fill({ color: 0xffffff, alpha: star.alpha });
    stars.fieldW = w;
    stars.fieldH = h;
  };
  // Meteors (js/meteor-shower.js, ours): a layer pinned to the view as the stars are.
  const meteorLayer = () => {
    if (!meteors) {
      // #1045: a Container of each streak's pieces (meteor-shower.js drawMeteorStreaks builds them once and moves them).
      meteors = new PIXI.Container();
      meteors.label = 'sky-meteors';
      meteors.newGraphics = () => new PIXI.Graphics();
      meteors.zIndex = meteorZ;
      meteors.homeLayoutF = PROFILE_SKY_F;
      meteors.viewW = 0;
      meteors.viewH = 0;
      parent.addChild(meteors);
    }
    return meteors;
  };
  // SKY ORB (js/sky-orb.js): a layer pinned to the view as the stars are; the feature reads its view size, the
  // camera, the street's width, and its static world-Y horizon (`horizonY` / `skyBandH`, with `layerY = -camY` so
  // jumping moves the orb by 0 px in world space). `far` is still exposed for `?skyorbdepth=layer` QA inspection.
  const skyHorizon = homeSkyHorizon(horizonY);
  const skyBandH = skyHorizon > 0 ? ORB_SKY_H : 0;
  const skyOrbLayer = () => {
    if (!orbs) {
      orbs = new PIXI.Container();
      orbs.label = 'sky-orbs';
      orbs.zIndex = orbZ;
      orbs.homeLayoutF = PROFILE_SKY_F;
      Object.assign(orbs, {
        viewW: 0,
        viewH: 0,
        camX: 0,
        camY: 0,
        layerX: 0,
        layerY: 0,
        layerW: 0,
        layerH: 0,
        horizonY: skyHorizon,
        skyBandH,
        streetW,
        // #1627: the landscape's own drift (farOrbLayer `orb`), read by sky-orb-feature.js (sceneOrbDepth).
        orbDepth: far?.orb || 0,
        // #1717: night sky gradient colour at view y, for the moon's dark-disk star occluder.
        skyColourAt,
      });
      parent.addChild(orbs);
    }
    return orbs;
  };
  const setSkyLook = (look) => {
    const next = look && !look.day ? look : null;
    const k = next ? next.key : 'day';
    if (k === key) return false;
    key = k;
    now = next;
    paint(next);
    if (next && next.stars > 0) {
      if (!stars) drawStars(field.w, field.h);
      stars.visible = true;
      stars.alpha = next.stars;
    } else if (stars) {
      stars.visible = false;
    }
    tint(next);
    return true;
  };
  const place = (camX, camY, vpW, skyH, vpH = skyH, rise = 0) => {
    lastSkyH = Math.max(1, Number(skyH) || 1);
    if (meteors) Object.assign(meteors, { x: camX, y: camY, viewW: vpW, viewH: skyH });
    if (orbs) {
      // #1402: anchor to a static world-Y band above static `skyHorizon` (`layerY = -camY`), never scaling viewH
      // by `horizonY - camY`, so changing `camY` (jumping) changes the orb's world Y by 0 px.
      orbs.x = camX;
      orbs.y = camY;
      orbs.viewW = vpW;
      orbs.viewH = vpH;
      orbs.camX = camX;
      orbs.camY = camY;
      // #2089: `rise`, how far a yard's furthest hills have followed the view up: the sun and moon go with them.
      orbs.layerY = skyHorizon > 0 ? -camY - rise : 0;
      orbs.horizonY = skyHorizon;
      orbs.skyBandH = skyBandH;
      // Kept for `?skyorbdepth=layer` QA mode: the farthest layer's left end and span in the view.
      if (far && far.f >= 0 && streetW > 0) {
        orbs.layerX = -camX * far.f;
        orbs.layerW = Math.max(vpW, streetW * far.f + vpW * (1 - far.f));
      }
      // The sun and moon to their place in this view now (features/sky-orb-feature.js), so a picture taken
      // through another frame (game.js viewAt: the profile's street) has them where that frame shows them.
      orbs.onPlaced?.();
    }
    if (stars?.visible) {
      const needW = starFieldWidth(vpW, streetW, starDepth, field.w);
      const needH = Math.max(field.h, Math.ceil(skyH));
      if (needW > stars.fieldW || needH > stars.fieldH) drawStars(Math.max(stars.fieldW, needW), Math.max(stars.fieldH, needH));
      stars.x = camX - starFieldOffsetX(camX, starDepth);
      stars.y = camY;
    }
  };
  return { setSkyLook, skyLookNow: () => now, meteorLayer, skyOrbLayer, place };
}

/** The least share of a view a home landscape's sun and moon arc spans. */
export const SKY_ORB_MIN_SKY = 0.35;

/** PURE: the height a home landscape's arc spans: from the view's top to its field's top (`horizonY`, world y), or the view. */
export function orbSkyHeight(horizonY, camY, vpH) {
  const h = Number(vpH) || 0;
  if (!(Number(horizonY) > 0)) return h;
  return Math.min(h, Math.max(h * SKY_ORB_MIN_SKY, Number(horizonY) - (Number(camY) || 0)));
}

/** PURE: two 0xrrggbb colours multiplied (a Pixi tint over a tinted piece). */
export function multiplyColour(a, b) {
  const ch = (s) => Math.round((((a >> s) & 255) * ((b >> s) & 255)) / 255);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
