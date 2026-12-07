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
 *     `place` from its updateParallax so the stars and meteors stay pinned to the view.
 * game.js applySkyClock does the rest (the look once a game minute, the world tint, meteors).
 */
import { starField } from './sky-clock.js?v=98daf61b';

/** The star field's least size: drawn again wider for a wider view. */
export const STAR_FIELD_MIN = Object.freeze({ w: 2048, h: 900 });

/**
 * The clock sky on `parent` (a Pixi Container: sortable, or the pieces' order must not matter).
 * `starZ` / `meteorZ`: where the stars and the meteors stand among the parent's children (the stars
 * just over the sky, the meteors in front of the furthest piece and behind the nearer ones).
 * Returns { setSkyLook(look) -> changed, skyLookNow(), meteorLayer(), place(camX, camY, vpW, skyH) }.
 */
export function clockSkyView(PIXI, parent, { paint = () => {}, tint = () => {}, starZ = -99.5, meteorZ = -98.5, field = STAR_FIELD_MIN } = {}) {
  let key = 'day';
  let now = null;
  let stars = null;
  let meteors = null;
  const drawStars = (w, h) => {
    if (!stars) {
      stars = new PIXI.Graphics();
      stars.label = 'sky-stars';
      stars.zIndex = starZ;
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
      meteors.viewW = 0;
      meteors.viewH = 0;
      parent.addChild(meteors);
    }
    return meteors;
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
  const place = (camX, camY, vpW, skyH) => {
    if (meteors) Object.assign(meteors, { x: camX, y: camY, viewW: vpW, viewH: skyH });
    if (stars?.visible) {
      if (vpW > stars.fieldW || skyH > stars.fieldH) drawStars(Math.max(stars.fieldW, Math.ceil(vpW)), Math.max(stars.fieldH, Math.ceil(skyH)));
      stars.x = camX;
      stars.y = camY;
    }
  };
  return { setSkyLook, skyLookNow: () => now, meteorLayer, place };
}

/** PURE: two 0xrrggbb colours multiplied (a Pixi tint over a tinted piece). */
export function multiplyColour(a, b) {
  const ch = (s) => Math.round((((a >> s) & 255) * ((b >> s) & 255)) / 255);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
