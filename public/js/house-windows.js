/**
 * Windows that glow at night while a lamp is on inside (idea I417, ours; Austin 2026-12-24). Glitch's houses had dark
 * glass at every hour. js/house-windows-data.js holds the glass of every house picture; here it is lit: a warm fill
 * right over the window's own picture (whatever stands in front of the window still does), a soft halo round each
 * window and a little light on the ground under the lowest. Made once per house, faded by js/home-front.js.
 */

import { HOUSE_WINDOWS, HOUSE_WINDOWS_LIKE } from './house-windows-data.js?v=9cc1f3ba';

/** The light: the glass, its brighter middle, and the halo. */
export const WINDOW_LIGHT = Object.freeze({ glass: 0xffbe55, heart: 0xffe9a8, halo: 0xff9a3c, haloAlpha: 0.5, groundAlpha: 0.24 });
/** Panes nearer than this (1x px) are one window's, with one halo between them. */
const ONE_WINDOW = 14;

/** PURE: a picture's panes ([[x, y, ...], ...], 1x art px), or null when it has no windows. */
export function panesOf(name) {
  return HOUSE_WINDOWS[name] || HOUSE_WINDOWS[HOUSE_WINDOWS_LIKE[name]] || null;
}

/** PURE: the windows panes make up: [{ l, t, r, b }]. */
export function windowBoxes(panes) {
  const boxes = panes.map((p) => {
    const b = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity };
    for (let i = 0; i < p.length; i += 2) {
      b.l = Math.min(b.l, p[i]);
      b.r = Math.max(b.r, p[i]);
      b.t = Math.min(b.t, p[i + 1]);
      b.b = Math.max(b.b, p[i + 1]);
    }
    return b;
  });
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const c = boxes[j];
      if (a.l - ONE_WINDOW > c.r || c.l - ONE_WINDOW > a.r || a.t - ONE_WINDOW > c.b || c.t - ONE_WINDOW > a.b) continue;
      boxes[i] = { l: Math.min(a.l, c.l), t: Math.min(a.t, c.t), r: Math.max(a.r, c.r), b: Math.max(a.b, c.b) };
      boxes.splice(j, 1);
      i = -1;
      break;
    }
  }
  return boxes;
}

const glows = new WeakMap();
function glowTexture(PIXI) {
  let t = glows.get(PIXI);
  if (t && !t.destroyed) return t;
  const c = globalThis.document?.createElement?.('canvas');
  const g = c?.getContext?.('2d');
  if (!g) return PIXI.Texture?.WHITE || PIXI.Texture?.EMPTY;
  c.width = c.height = 128;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [[0, 1], [0.25, 0.72], [0.5, 0.34], [0.75, 0.09], [1, 0]]) grad.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  t = PIXI.Texture.from(c);
  glows.set(PIXI, t);
  return t;
}

const quiet = (node, label) => {
  node.label = label;
  node.eventMode = 'none';
  node.noRim = true;
  return node;
};

/**
 * The lit windows of one picture drawn at { x, y, anchorX, anchorY, w, h, scaleX, scaleY } (js/home-house.js
 * composeHouse's op). Answers { glass, halos }: `glass` to put right over the picture, `halos` over the house; or null.
 */
export function windowLight(PIXI, name, op) {
  const panes = panesOf(name);
  if (!panes) return null;
  // #1853 / #1856: lot houses shrunk for a home street (Alakol 1-5) draw at op.w x op.h while HOUSE_WINDOWS
  // polygons are in native 1x art px (op.artW x op.artH). Scale both glass and halo boxes to the drawn size.
  const aw = op.artW > 0 ? op.artW : op.w;
  const ah = op.artH > 0 ? op.artH : op.h;
  const sx = op.scaleX * (op.w / aw);
  const sy = op.scaleY * (op.h / ah);
  const at = (x, y) => [op.x + (x - op.anchorX * aw) * sx, op.y + (y - op.anchorY * ah) * sy];
  const glass = quiet(new PIXI.Container(), 'house-window-glass');
  const fill = new PIXI.Graphics();
  for (const p of panes) fill.poly(p).fill({ color: WINDOW_LIGHT.glass, alpha: 0.94 });
  fill.pivot.set(op.anchorX * aw, op.anchorY * ah);
  fill.scale.set(sx, sy);
  fill.position.set(op.x, op.y);
  glass.addChild(fill);
  const halos = quiet(new PIXI.Container(), 'house-window-halo');
  const tex = glowTexture(PIXI);
  const boxes = windowBoxes(panes).map((b) => {
    const [x1, y1] = at(b.l, b.t);
    const [x2, y2] = at(b.r, b.b);
    return { x: (x1 + x2) / 2, y: (y1 + y2) / 2, w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
  });
  const glow = (into, b, w, h, tint, alpha) => {
    const s = new PIXI.Sprite(tex);
    s.anchor.set(0.5);
    s.blendMode = 'add';
    s.tint = tint;
    s.alpha = alpha;
    s.x = b.x;
    s.y = b.y;
    s.width = w;
    s.height = h;
    into.addChild(s);
  };
  for (const b of boxes) {
    glow(halos, b, b.w + 74, b.h + 74, WINDOW_LIGHT.halo, WINDOW_LIGHT.haloAlpha);
    glow(halos, b, b.w * 1.25, b.h * 1.25, WINDOW_LIGHT.heart, 0.45);
  }
  return { glass, halos, boxes };
}

/** The light the lowest windows (`boxes`, their foot at y 0) throw on the ground, or null when none is near it. */
export function groundLight(PIXI, boxes) {
  const low = boxes.filter((b) => b.y > -170);
  if (!low.length) return null;
  const out = quiet(new PIXI.Container(), 'house-window-ground');
  for (const b of low) {
    const s = new PIXI.Sprite(glowTexture(PIXI));
    s.anchor.set(0.5);
    s.blendMode = 'add';
    s.tint = WINDOW_LIGHT.halo;
    s.alpha = WINDOW_LIGHT.groundAlpha;
    s.x = b.x;
    s.y = -16;
    s.width = b.w + 130;
    s.height = 44;
    out.addChild(s);
  }
  return out;
}
