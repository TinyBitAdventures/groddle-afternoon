/**
 * The light-puzzle rig's art, shared by Walk Toward the Light (light-perspective.js) and Radiant
 * Glare (radiant-glare.js): made lamp shades, striped poles, stone ledges, wall spotlights, caged
 * switch bulbs and pipe knobs, and Tiny Speck's own floating dish and striped EXIT door.
 *
 * Tiny Speck's art for these rooms was never archived and no CC0 deco matches what players' 2012
 * Snaps show, so these pictures were made for Groddle (GPT Image 2.6 Sunburst via T3 Chat, from our
 * measurement drawing, Tiny Speck's CC0 style sheet and the Snaps as reference only; dedicated
 * CC0 1.0). Each file's provenance is in tools/provenance/made-decos.json; the pack is
 * research/art-briefs/quest-rooms-2026-11-16 (outside git).
 *
 * They ship as made decos (assets/decos/groddle/gz_ai_*.webp at 2 px a unit, @1.5x at 3), so the
 * kit's deco loader picks the 3x file on dense screens. The pole and bulbs are neutral grey: one
 * picture is tinted by the light it stands in.
 *
 * The dish platforms are Tiny Speck's floatingplatform_blue_small_01a_newxpblack (newxp_cloud.swf,
 * CC0), the very blue dish in Walk Toward the Light's Snap
 * research/wayback/raw/snaps/puzzle_level_light_perspective/PHVC70RF0C52KLS_261935; the orange and
 * yellow ones in PHVC70RF0C52KLS_261959 and Radiant Glare's green ones (radiant_glare/
 * PHVSGKDV7SA2FK8_98906) are the same piece recoloured, underside included (DISH_RECOLOUR).
 * Austin 2026-12-19, Explainer dec-19-rooms-vs-glitch call 3: it replaces our made gz_ai_lp_dish.
 */

import { DECO_DIR, deco } from './kit.js?v=b56b3f15';
import { textureFromUrl } from '../textures.js?v=70e1b100';

/** Each piece's name and its size in world units (its 2x file is twice that in pixels). */
export const RIG_ART = Object.freeze({
  shade: Object.freeze({ name: 'gz_ai_lp_shade', w: 100, h: 26 }),
  pole: Object.freeze({ name: 'gz_ai_lp_pole', w: 32, h: 75 }),
  poleCap: Object.freeze({ name: 'gz_ai_lp_pole_cap', w: 32, h: 16 }),
  ledgeLeft: Object.freeze({ name: 'gz_ai_lp_ledge_left', w: 40, h: 48 }),
  ledgeMid: Object.freeze({ name: 'gz_ai_lp_ledge_mid', w: 236, h: 48 }),
  ledgeRight: Object.freeze({ name: 'gz_ai_lp_ledge_right', w: 40, h: 48 }),
  spotlight: Object.freeze({ name: 'gz_ai_rg_spotlight', w: 62, h: 150 }),
  bulbOff: Object.freeze({ name: 'gz_ai_rg_bulb_off', w: 53, h: 59 }),
  bulbLit: Object.freeze({ name: 'gz_ai_rg_bulb_lit', w: 53, h: 59 }),
  knob: Object.freeze({ name: 'gz_ai_rg_knob', w: 30, h: 30 }),
});

/**
 * The dish: Tiny Speck's piece, its size in world units (its 2x file is 376 x 130). Drawn `w` wide,
 * the whole file is the platform's width (the art runs edge to edge), as the made dish was.
 */
export const DISH = Object.freeze({ name: 'floatingplatform_blue_small_01a_newxpblack', w: 188, h: 65 });
/** Where the walking line crosses a dish (a share of its height from the top: its top's widest row, file row 31 of 130). */
export const DISH_FEET = 0.24;
/**
 * The dish's recolour for a light: Glitch's colorize (the layer filter's tintColor/tintAmount, as
 * street-render.js glitchLayerMatrix builds it) at `amount`, its tint scaled by `gain` so the top
 * reads the light's own colour. The underside's brown takes the light too, darker, as in the
 * Snaps (blue top 65,90,168 over a 67,74,116 underside in 261935; orange 175,119,49 over 88,64,44
 * in 261959).
 */
export const DISH_RECOLOUR = Object.freeze({ amount: 0.85, gain: 1.6 });
/** Luminance weights of the colorize (street-render.js LUM_R/G/B). */
const LUM = [0.212671, 0.71516, 0.072169];
/** Pole segments stack this much (units at 32 wide) into the one above: the drawing's ~18 px, upper over lower. */
export const POLE_OVERLAP = 2.55;
/** The caged bulb inside its canvas (units, on the lit bulb's halo canvas): x1, y1, x2, y2. */
export const BULB_BOX = Object.freeze([14.8, 13.88, 37.85, 49.88]);
/** The spotlight's two bulbs (units from the picture's right edge and its middle) and their radius. */
export const SPOT_BULBS = Object.freeze({ dx: -54.5, dys: Object.freeze([-17, 15.5]), r: 7.5 });

/** The scale that draws a piece `w` units wide (its 2x file is 2 px a unit). */
const fit = (piece, w) => w / (piece.w * 2);

/** Mix two 0xrrggbb colours (t of b). */
export function mixHex(a, b, t) {
  const m = (sh) => Math.round(((a >> sh) & 0xff) * (1 - t) + ((b >> sh) & 0xff) * t) << sh;
  return m(16) | m(8) | m(0);
}

/**
 * The 4x5 colour matrix (offsets 0-1, as Pixi's ColorMatrixFilter takes it) that recolours the
 * blue dish to `color` (0xrrggbb): each channel keeps (1 - amount) of itself and takes
 * amount x gain x the light's channel x the pixel's luminance.
 */
export function dishMatrix(color, { amount = DISH_RECOLOUR.amount, gain = DISH_RECOLOUR.gain } = {}) {
  const t = [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff].map((v) => v / 255);
  const m = [];
  for (let i = 0; i < 3; i++) {
    const row = LUM.map((l, j) => amount * gain * t[i] * l + (i === j ? 1 - amount : 0));
    m.push(...row, 0, 0);
  }
  m.push(0, 0, 0, 1, 0);
  return m;
}

/** A dish platform `w` wide (Tiny Speck's, DISH), recoloured to the light `color`, its walking line at y 0. */
export function dishSprite(PIXI, w, color) {
  const spr = deco(PIXI, DISH.name, 0, 0, { ay: DISH_FEET, scale: fit(DISH, w) });
  if (PIXI.ColorMatrixFilter && color != null) {
    const recolour = new PIXI.ColorMatrixFilter();
    recolour.matrix = dishMatrix(color);
    spr.filters = [recolour];
  }
  spr.dishColor = color;
  return spr;
}

/**
 * The EXIT door both rooms draw (players' Snaps of Radiant Glare, radiant_glare/
 * PHVSGKDV7SA2FK8_98916): Tiny Speck's striped door (door_asset_striped_01a_newxpblack,
 * groddle1.swf), `ax` its middle, `h` its drawn height.
 */
export const EXIT_DOOR = Object.freeze({ name: 'door_asset_striped_01a_newxpblack', scale: 0.42, ax: 128 / 260, h: Math.round(327 * 0.42) });

/** The striped EXIT door standing on (x, y). The file's door is blue-grey; the Snaps show it grey, so it is drawn without colour. */
export function exitDoorSprite(PIXI, x, y) {
  const door = deco(PIXI, EXIT_DOOR.name, x, y + 2, { ax: EXIT_DOOR.ax, scale: EXIT_DOOR.scale });
  if (PIXI.ColorMatrixFilter) {
    const grey = new PIXI.ColorMatrixFilter();
    grey.desaturate();
    door.filters = [grey];
  }
  return door;
}

/** A lamp shade `w` wide, its rim at y 0 (hung from a wire drawn by the room). */
export function shadeSprite(PIXI, w = RIG_ART.shade.w) {
  return deco(PIXI, RIG_ART.shade.name, 0, 0, { ay: 1, scale: fit(RIG_ART.shade, w) });
}

/**
 * A striped pole `w` wide and `h` tall from (0, 0) at its top: segments stacked top to bottom,
 * each upper one drawn over the one below, cut at h, the cap on top. Tinted.
 */
export function poleSprite(PIXI, w, h, tint) {
  const c = new PIXI.Container();
  const k = w / RIG_ART.pole.w;
  const segH = RIG_ART.pole.h * k;
  const step = segH - POLE_OVERLAP * k;
  const n = Math.max(1, Math.ceil((h - segH) / step) + 1);
  const body = new PIXI.Container();
  for (let i = n - 1; i >= 0; i--) {
    body.addChild(deco(PIXI, RIG_ART.pole.name, 0, i * step, { ay: 0, scale: fit(RIG_ART.pole, w), tint }));
  }
  const clip = new PIXI.Graphics();
  clip.rect(-w, -1, w * 2, h + 1).fill(0xffffff);
  body.addChild(clip);
  body.mask = clip;
  c.addChild(body);
  // The cap sits over the top segment's rim.
  c.addChild(deco(PIXI, RIG_ART.poleCap.name, 0, 6 * k, { ay: 1, scale: fit(RIG_ART.poleCap, w), tint }));
  return c;
}

/**
 * A stone ledge from x1 to x2 whose top face carries the walking line y: its left end, the middle
 * tiled, its right end, `h` tall (48 at the drawing's size). left/right false leaves that end off (a wall).
 */
export function ledgeStrip(PIXI, x1, x2, y, { h = RIG_ART.ledgeMid.h, left = true, right = true } = {}) {
  const c = new PIXI.Container();
  const k = h / RIG_ART.ledgeMid.h;
  const top = y - 5 * k;
  const endW = RIG_ART.ledgeLeft.w * k;
  const lw = left ? endW : 0;
  const rw = right ? endW : 0;
  const midW = Math.max(0, x2 - x1 - lw - rw);
  if (midW > 0) {
    // The 2x file (or the 3x, resolution 1.5) is twice the piece's size in texture units: tiles at half scale.
    const mid = new PIXI.TilingSprite({ texture: textureFromUrl(`${DECO_DIR}${RIG_ART.ledgeMid.name}.png`), width: midW + 2, height: h, tileScale: { x: 0.5 * k, y: 0.5 * k } });
    mid.x = x1 + lw - 1;
    mid.y = top;
    c.addChild(mid);
  }
  if (lw) c.addChild(deco(PIXI, RIG_ART.ledgeLeft.name, x1, top, { ax: 0, ay: 0, scale: fit(RIG_ART.ledgeLeft, endW) }));
  if (rw) c.addChild(deco(PIXI, RIG_ART.ledgeRight.name, x2, top, { ax: 1, ay: 0, scale: fit(RIG_ART.ledgeRight, endW) }));
  c.ledgeTop = top;
  return c;
}

/**
 * A caged switch bulb `h` units tall (36 at the drawing's size), its collar's foot at (0, 0),
 * tinted `color`; `set(on)` swaps the pale off bulb for the lit one (a lighter tint, so it glows).
 * `set(null)` shows it off and untinted.
 */
export function bulbSprite(PIXI, color, h = 36) {
  const c = new PIXI.Container();
  const [bx1, by1, bx2, by2] = BULB_BOX;
  const scale = (h / (by2 - by1)) * 0.5;
  const opts = { ax: (bx1 + bx2) / 2 / RIG_ART.bulbOff.w, ay: by2 / RIG_ART.bulbOff.h, scale };
  const off = deco(PIXI, RIG_ART.bulbOff.name, 0, 0, opts);
  const lit = deco(PIXI, RIG_ART.bulbLit.name, 0, 0, opts);
  c.addChild(off, lit);
  c.off = off;
  c.lit = lit;
  c.setColor = (col) => {
    off.tint = col == null ? 0xffffff : mixHex(col, 0xffffff, 0.12);
    lit.tint = col == null ? 0xffffff : mixHex(col, 0xffffff, 0.3);
  };
  c.set = (on) => {
    off.visible = !on;
    lit.visible = Boolean(on);
  };
  c.setColor(color);
  c.set(false);
  return c;
}

/** A pipe knob `d` units across, centred on (x, y). */
export function knobSprite(PIXI, x, y, d = RIG_ART.knob.w) {
  return deco(PIXI, RIG_ART.knob.name, x, y, { ay: 0.5, scale: fit(RIG_ART.knob, d) });
}

/** The room x its light comes from, for a spotlight `h` tall on the wall at x. */
export function spotlightBeamX(side, x, h = RIG_ART.spotlight.h) {
  return x + SPOT_BULBS.dx * (h / RIG_ART.spotlight.h) * (side === 'L' ? -1 : 1);
}

/**
 * A wall spotlight `h` tall on the wall at x, centred on y, facing into the room (side 'R': drawn
 * as it is, facing left; 'L': mirrored). `lens` (Graphics over its two bulbs) is tinted by the room.
 */
export function spotlightSprite(PIXI, side, x, y, h = RIG_ART.spotlight.h) {
  const c = new PIXI.Container();
  const k = h / RIG_ART.spotlight.h;
  const s = side === 'L' ? -1 : 1;
  const spr = deco(PIXI, RIG_ART.spotlight.name, 0, 0, { ax: 1, ay: 0.5, scale: fit(RIG_ART.spotlight, RIG_ART.spotlight.w * k), flip: s < 0 });
  c.addChild(spr);
  const lens = new PIXI.Graphics();
  for (const dy of SPOT_BULBS.dys) lens.circle(SPOT_BULBS.dx * k * s, dy * k, SPOT_BULBS.r * k).fill(0xffffff);
  lens.alpha = 0;
  c.addChild(lens);
  c.lens = lens;
  c.x = x;
  c.y = y;
  return c;
}
