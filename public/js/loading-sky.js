/**
 * THE CARD'S SKY BY THE CLOCK (#749 on the loading card, ours; Austin 2026-12-02: "match the sky
 * to be the current in-game sky color: day/night/sunset").
 *
 * The loading card's street picture (tools/loading-strips) was drawn with the street's own daytime
 * sky painted in, so at night the card showed a bright day over a street that arrives dark. Each
 * strip now leaves its sky out (transparent) and has a small far map beside it: how much of each
 * part is a layer behind the middleground, weighted by depth as the clock's sky tints it
 * (render.html). The card paints the destination's sky behind the picture with the look the street
 * will draw (js/sky-clock.js skyLook: gradient and stars), tints the far layers by that map
 * (farLayerTint) and lays the world tint over all of it (the Dametime atmosphere's multiply,
 * game.js updateDametimeChrome), only where the place follows the clock (skyFollowsClock).
 * Daytime, indoors, caves, the places with their own light and NIGHT TINT off draw the street's
 * own day sky behind it: the picture the painted strips were.
 *
 * The files (tools/loading-strips/build.mjs): <street>.webp, the picture (1680 x 320, its sky
 * transparent), and <street>.far.webp, the far map (210 x 40, grey: 255 = all of the far tint),
 * upscaled smoothly here (upscaleFar). The map row's `day` ({ top, bottom, t0 }): the street's gradient
 * colours and where the strip's top row sits on it. The picture shows the bottom band of the street
 * with the gradient stretched over the street's whole height: its top row is at t0 = 1 -
 * (160/840)(W/H) and its bottom row at 1; above the gradient (t under 0) is its top colour.
 *
 * Pure except composeLoadingStrip (it needs a document).
 */
import { gradientColourAt, mixColour, skyFollowsClock, skyLook, starField } from './sky-clock.js?v=dbd21266';
import { worldTintOpacity } from './night-tint.js?v=1dfc9c89';

/** The strip's size on the card, in card px (tools/loading-strips/render.html). */
export const STRIP_W = 840;
export const STRIP_H = 160;
/** The stars stop this far down the gradient, as the street's field does (street-render drawStars: 70% of its layer). */
export const STAR_DEPTH = 0.7;
/** The stars' seed, the street's own (street-render drawStars). */
export const STAR_SEED = 7;

/**
 * PURE: what the card's picture shows for `street` (its JSON) at game hour `hour`, or null for the
 * picture as painted (its own sky: day, a place that keeps its own sky, NIGHT TINT off).
 * { look, tint: { color: [r, g, b], opacity } }: `look` is sky-clock's skyLook for the street at
 * that game minute (what game.js applySkyClock draws on arrival) and `tint` the world tint the
 * street gets with it (its opacity times the look's worldTint share).
 * `light` is game-day.js daylightState at that hour; `interior` the street's ecology row says it is
 * indoors; `on` NIGHT TINT.
 */
export function loadingCardSky(street, { hour, light = null, interior = false, on = true } = {}) {
  if (!skyFollowsClock(street, { interior, on })) return null;
  const minute = Math.floor((Number(hour) || 0) * 60);
  const look = skyLook(street.gradient.top, street.gradient.bottom, minute / 60);
  if (!look || look.day) return null;
  const opacity = worldTintOpacity(light?.opacity, { on, ownLight: Boolean(street.ownLight) }) * look.worldTint;
  const color = Array.isArray(light?.color) ? light.color.map((c) => Math.max(0, Math.min(255, Math.round(Number(c) || 0)))) : [255, 255, 255];
  return { look, tint: { color, opacity: Math.round(opacity * 1000) / 1000 } };
}

const hexInt = (v) => {
  const s = String(v ?? '').replace(/^(#|0x)/i, '');
  return /^[0-9a-f]{6}$/i.test(s) ? parseInt(s, 16) : 0;
};
const cssHex = (c) => `#${(c >>> 0).toString(16).padStart(6, '0').slice(-6)}`;

/**
 * PURE: the street's own day sky behind a strip as gradient stops ([[offset 0..1, '#rrggbb'], ...],
 * top to bottom), the gradient the card paints by day: `day` is the map row's { top, bottom, t0 }.
 */
export function stripDaySkyStops(day) {
  const top = hexInt(day?.top);
  const bottom = hexInt(day?.bottom);
  const t0 = Number(day?.t0) || 0;
  if (t0 >= 0) return [[0, cssHex(mixColour(top, bottom, Math.min(1, t0)))], [1, cssHex(bottom)]];
  const p = Math.round((-t0 / (1 - t0)) * 10000) / 10000;
  return [[0, cssHex(top)], [p, cssHex(top)], [1, cssHex(bottom)]];
}

/** PURE: stripDaySkyStops as a CSS gradient (the Imagination hub's Back to world tile draws the strip over it). */
export function stripDaySkyCss(day) {
  return `linear-gradient(180deg, ${stripDaySkyStops(day).map(([at, c]) => `${c} ${Math.round(at * 10000) / 100}%`).join(', ')})`;
}

/**
 * PURE: the far map (fw x fh RGBA, its red channel) upscaled bilinearly to w x h: 0..1 a pixel.
 * At 1/8 size it paints within 41 dB of the map at full size (Gregarious Grange at night, tower
 * and trees against the far hills and clouds; a colour-guided upscale gained 0.4 dB).
 */
export function upscaleFar(far, fw, fh, w, h) {
  const out = new Float32Array(w * h);
  if (!far || !(fw > 0 && fh > 0)) return out;
  const at = (x, y) => far[(y * fw + x) * 4] / 255;
  for (let y = 0; y < h; y += 1) {
    const sy = Math.min(fh - 1, Math.max(0, ((y + 0.5) * fh) / h - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(fh - 1, y0 + 1);
    const ky = sy - y0;
    for (let x = 0; x < w; x += 1) {
      const sx = Math.min(fw - 1, Math.max(0, ((x + 0.5) * fw) / w - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(fw - 1, x0 + 1);
      const kx = sx - x0;
      out[y * w + x] = (at(x0, y0) * (1 - kx) + at(x1, y0) * kx) * (1 - ky) + (at(x0, y1) * (1 - kx) + at(x1, y1) * kx) * ky;
    }
  }
  return out;
}

/**
 * PURE: the strip as the card shows it. `picture` is the strip's RGBA (w x h, not premultiplied,
 * its sky transparent), `far` the far map's RGBA (fw x fh, its red channel read), `day` the map
 * row's { top, bottom, t0 }, `sky` loadingCardSky (null: the street's own day sky). Returns RGBA
 * (w x h, opaque).
 */
export function composeStripPixels({ picture, w, h, far = null, fw = 0, fh = 0, day, sky = null }) {
  const out = new Uint8ClampedArray(w * h * 4);
  const look = sky?.look || null;
  const top = hexInt(day?.top);
  const bottom = hexInt(day?.bottom);
  const t0 = Number(day?.t0) || 0;
  const t1 = 1;
  // The sky, row by row: the look's three stops, or the street's own two (the top colour where the
  // strip reaches above the gradient).
  const rowSky = new Array(h);
  for (let y = 0; y < h; y += 1) {
    const t = Math.min(1, Math.max(0, t0 + ((t1 - t0) * (y + 0.5)) / h));
    rowSky[y] = look ? gradientColourAt(look.stops, look.at, t) : mixColour(top, bottom, t);
  }
  for (let y = 0; y < h; y += 1) {
    const c = rowSky[y];
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      out[i] = (c >> 16) & 255;
      out[i + 1] = (c >> 8) & 255;
      out[i + 2] = c & 255;
      out[i + 3] = 255;
    }
  }
  // The stars over the sky's upper part (street-render drawStars), behind the picture.
  if (look && look.stars > 0) {
    const k = w / STRIP_W;
    const tStop = STAR_DEPTH;
    for (const s of starField(STRIP_W, STRIP_H, STAR_SEED)) {
      const cx = s.x * k;
      const cy = s.y * k;
      const r = s.r * k;
      const ty = t0 + ((t1 - t0) * cy) / h;
      if (ty > tStop) continue;
      const a = s.alpha * look.stars;
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y += 1) {
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x += 1) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          const cover = Math.max(0, Math.min(1, r + 0.5 - d)) * a;
          if (cover <= 0) continue;
          const i = (y * w + x) * 4;
          out[i] += (255 - out[i]) * cover;
          out[i + 1] += (255 - out[i + 1]) * cover;
          out[i + 2] += (255 - out[i + 2]) * cover;
        }
      }
    }
  }
  // The picture over its sky, its far layers tinted by depth: farLayerTint(art, depth) is white
  // mixed toward art, so a pixel the map says is m far takes 1 - m (1 - art) of each channel.
  const art = look ? look.art : 0xffffff;
  const lose = [((art >> 16) & 255) / 255, ((art >> 8) & 255) / 255, (art & 255) / 255].map((v) => 1 - v);
  const map = look && far ? upscaleFar(far, fw, fh, w, h) : null;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const a = picture[i + 3] / 255;
      if (a <= 0) continue;
      const m = map ? map[y * w + x] : 0;
      for (let c = 0; c < 3; c += 1) {
        const p = picture[i + c] * (1 - m * lose[c]);
        out[i + c] = p * a + out[i + c] * (1 - a);
      }
    }
  }
  // The world tint over everything, as the atmosphere multiplies the street (sky included).
  const tint = sky?.tint;
  if (tint && tint.opacity > 0) {
    const f = tint.color.map((c) => 1 - tint.opacity + (tint.opacity * c) / 255);
    for (let i = 0; i < out.length; i += 4) {
      out[i] *= f[0];
      out[i + 1] *= f[1];
      out[i + 2] *= f[2];
    }
  }
  return out;
}

/**
 * The card's picture for a strip row ({ local, far, day } of loading-images.json), painted with
 * `sky` (loadingCardSky; null: its own day sky): a blob URL of the composed picture (the caller
 * revokes it), or null when it can't be drawn. Needs a document; `doc` for tests.
 */
export async function composeLoadingStrip(row, sky, doc = globalThis.document) {
  if (!row?.local || !doc) return null;
  const [img, farImg] = await Promise.all([loadStripImage(row.local, { doc }), sky && row.far ? loadStripImage(row.far, { doc }).catch(() => null) : null]);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!(w > 0 && h > 0)) return null;
  const canvas = doc.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const picture = g.getImageData(0, 0, w, h).data;
  let far = null;
  let fw = 0;
  let fh = 0;
  if (farImg?.naturalWidth) {
    fw = farImg.naturalWidth;
    fh = farImg.naturalHeight;
    g.clearRect(0, 0, w, h);
    g.drawImage(farImg, 0, 0);
    far = g.getImageData(0, 0, fw, fh).data;
  }
  const px = composeStripPixels({ picture, w, h, far, fw, fh, day: row.day, sky });
  g.putImageData(new (doc.defaultView?.ImageData || globalThis.ImageData)(px, w, h), 0, 0);
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
  return blob ? URL.createObjectURL(blob) : null;
}

/**
 * cardimg1203: the strips' pictures, loaded and decoded once (a few at a time): the card's paint and
 * the prefetch of the streets you can reach next (game.js prefetchNextStrips) share them, so a
 * first visit next door paints at once. A load that fails is forgotten (asked again next time).
 */
export const STRIP_IMAGE_KEEP = 10;
const stripImages = new Map();

/** The decoded picture at `src` (a promise of the image element). `low`: fetched at low priority. */
export function loadStripImage(src, { doc = globalThis.document, low = false } = {}) {
  if (stripImages.has(src)) {
    const hit = stripImages.get(src);
    stripImages.delete(src);
    stripImages.set(src, hit);
    return hit;
  }
  const Img = doc?.defaultView?.Image || globalThis.Image;
  const img = new Img();
  img.decoding = 'async';
  if (low) img.fetchPriority = 'low';
  img.src = src;
  const done = Promise.resolve(img.decode()).then(() => img);
  done.catch(() => {
    if (stripImages.get(src) === done) stripImages.delete(src);
  });
  stripImages.set(src, done);
  while (stripImages.size > STRIP_IMAGE_KEEP) stripImages.delete(stripImages.keys().next().value);
  return done;
}

/** cardimg1203: starts loading a strip row's picture and far map (the card paints from them). */
export function preloadStrip(row, opts = {}) {
  if (!row?.local) return [];
  const out = [loadStripImage(row.local, opts)];
  if (row.far) out.push(loadStripImage(row.far, opts));
  for (const p of out) p.catch(() => {});
  return out;
}

/** For tests: forget the loaded pictures. */
export function forgetStripImages() {
  stripImages.clear();
}

/**
 * PURE (cardimg1203): the sky the painted strip is drawn on, as a CSS gradient for the picture box
 * while the picture is made (`day` the map row's { top, bottom, t0 }, `sky` loadingCardSky; null:
 * the street's own day sky, stripDaySkyCss). The look's colours at the strip's rows, top to bottom.
 */
export function stripSkyCss(day, sky = null) {
  const look = sky?.look || null;
  if (!look) return stripDaySkyCss(day);
  const t0 = Math.min(1, Math.max(0, Number(day?.t0) || 0));
  const n = 5;
  const stops = [];
  for (let i = 0; i < n; i += 1) {
    const at = i / (n - 1);
    stops.push(`${cssHex(gradientColourAt(look.stops, look.at, t0 + (1 - t0) * at))} ${Math.round(at * 100)}%`);
  }
  return `linear-gradient(180deg, ${stops.join(', ')})`;
}
