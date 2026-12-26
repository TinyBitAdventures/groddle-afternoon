/**
 * How a Giant's Wall Crest is drawn over a Tower's door and with its Giant's Icon in it (#1881, I850; ours; the
 * rules: js/giant-crests.js).
 *
 *  - `slantedCrest`: the crest's own picture redrawn slanted with the side wall, once for each height it hangs at, so
 *    everything that reads a piece's picture (the hover line, the pick, the shadow) reads this one the same way.
 *  - `drawImbued`: a soft amber light behind the frame and a small gold star on its foot. It stands still, so Lite
 *    graphics and reduced motion need no other look.
 */

import { onLoaded, isLoaded, textureFromUrl } from './textures.js?v=b452b019';
import { crestWarp } from './giant-crests.js?v=072c504d';

/** Pictures kept: eleven crests at the few heights one is tried at. */
const KEEP = 24;
/** Slanted pictures are made again for each 4 px of height. */
const STEP = 4;
const slanted = new Map();

function canvasTexture(PIXI, canvas, resolution) {
  return new PIXI.Texture({ source: new PIXI.CanvasSource({ resource: canvas, resolution, scaleMode: 'linear' }) });
}

function bake(PIXI, base, w, h, y, wallFoot, flip) {
  const src = base.source;
  const img = src?.resource;
  const px = img?.naturalWidth || img?.width || 0;
  const py = img?.naturalHeight || img?.height || 0;
  if (!img || !px || !py || typeof document === 'undefined') return null;
  const res = Math.max(1, Math.min(3, Math.round(px / w)));
  const warp = crestWarp(w, h, y, wallFoot);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(warp.box.w * res));
  canvas.height = Math.max(1, Math.ceil(warp.box.h * res));
  const g = canvas.getContext('2d');
  g.imageSmoothingQuality = 'high';
  const cols = warp.columns(canvas.width);
  // Each column takes the part of the picture between its neighbours', so a narrowed picture stays smooth.
  const strip = Math.max(1, px / canvas.width);
  cols.forEach((c, i) => {
    const u = flip ? 1 - c.u : c.u;
    const sx = Math.max(0, Math.min(px - strip, u * px - strip / 2));
    g.drawImage(img, sx, 0, strip, py, i, (c.top - warp.box.y) * res, 1, (c.bottom - c.top) * res);
  });
  return { texture: canvasTexture(PIXI, canvas, res), anchorY: -warp.box.y / warp.box.h };
}

/** Sprite `spr` shows the crest slanted for its foot at room y `y` (now, or once its picture has loaded). `path`, w, h: the flat art. */
export function slantCrest(PIXI, spr, { path, w, h, y, wallFoot, flip = false }) {
  const at = Math.round(y / STEP) * STEP;
  const key = `${path}|${at}|${flip ? 1 : 0}`;
  const base = textureFromUrl(path);
  const put = () => {
    if (spr.destroyed) return;
    let made = slanted.get(key);
    if (!made || made.texture.destroyed) {
      made = bake(PIXI, base, w, h, at, wallFoot, flip);
      if (!made) return;
      slanted.set(key, made);
      // The oldest goes from the map; a room still drawing it keeps it, and Pixi lets it go after.
      if (slanted.size > KEEP) slanted.delete(slanted.keys().next().value);
    }
    spr.texture = made.texture;
    spr.anchor.set(0.5, made.anchorY);
    spr.scale.set(1);
    spr.visible = true;
  };
  if (isLoaded(base)) put();
  else {
    spr.visible = false;
    onLoaded(base, put, { owner: spr });
  }
}

/* ------------------------------------------------------------------ the light */

const GLOW_PAD = 34;
const glows = new Map();

function glowTexture(PIXI, w, h) {
  const key = `${w}x${h}`;
  const had = glows.get(key);
  if (had && !had.destroyed) return had;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w + GLOW_PAD * 2;
  canvas.height = h + GLOW_PAD * 2;
  const g = canvas.getContext('2d');
  // Only the soft light is kept: the box that casts it stands off the canvas.
  const off = canvas.width * 2;
  g.fillStyle = '#000';
  g.shadowOffsetX = off;
  for (const [blur, colour] of [[GLOW_PAD * 0.9, 'rgba(255, 176, 46, 0.75)'], [GLOW_PAD * 0.4, 'rgba(255, 214, 110, 0.8)']]) {
    g.shadowBlur = blur;
    g.shadowColor = colour;
    g.fillRect(GLOW_PAD - off, GLOW_PAD, w, h);
  }
  const tex = canvasTexture(PIXI, canvas, 1);
  glows.set(key, tex);
  return tex;
}

/** The light behind and the star on the foot of an imbued crest whose drawn size is w x h, in its own container. */
export function drawImbued(PIXI, box, { w, h, lean = 0 }) {
  const tex = glowTexture(PIXI, Math.round(w), Math.round(h));
  if (tex) {
    const glow = new PIXI.Sprite(tex);
    glow.label = 'crest-glow-shadow'; // "shadow": the hover line leaves it out (rimArtParts)
    glow.anchor.set(0.5);
    glow.y = -h / 2;
    if (lean && glow.skew) glow.skew.y = lean;
    glow.eventMode = 'none';
    box.addChildAt(glow, 0);
  }
  const star = new PIXI.Graphics();
  star.label = 'crest-star';
  star.eventMode = 'none';
  star.star(0, 0, 4, 8, 2.6).fill({ color: 0xb8741a });
  star.star(0, 0, 4, 6.4, 2).fill({ color: 0xffe08a });
  star.circle(0, 0, 1.4).fill({ color: 0xffffff });
  star.y = -3;
  box.addChild(star);
}
