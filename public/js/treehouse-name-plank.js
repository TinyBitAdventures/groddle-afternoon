/**
 * #1060 (a player's report; Austin 2026-12-07 picked it from four mockups; ours, inventions treehouse-name-plank): an owned
 * treehouse's name sign. Tiny Speck's blank plank (groddle_sign_blank_plank, CC0) nailed under its porch's open
 * end, beside the vine, with the owner's name on it in the Quarter sign's lettering (cream, the number plate's
 * dark outline: js/quarter-lot-look.js, js/apartment-name-plate.js). A long name goes onto two lines at a space,
 * else shrinks; it never runs off the board. A hidden name (show_name off) has no plank at all, for everyone,
 * and the door's hint goes back to plain "Treehouse".
 *
 * What Glitch had: no name drawn on any house or treehouse; the door's tooltip said "Owned by <name>" unless its
 * label already named the owner (LocationRenderer.as 2071-2079), and DoorView.as 228-236 draws only the For Sale
 * sign and the house number. So the plank is ours, and the hint names the owner as Glitch's labels did
 * ("<Name>'s House", inc_houses.js 831-843): "<Name>'s treehouse".
 */
import { WORLD_FONT_FAMILY } from './world-text.js?v=6b49f88c';
import { textureFromUrl, isLoaded, onLoaded } from './textures.js?v=ea404052';

export const TREEHOUSE_PLANK = Object.freeze({
  art: 'assets/decos/groddle/groddle_sign_blank_plank@1.5x.webp',
  /** The art's own size (px of the @1.5x file): the plank keeps its shape at any width. */
  artW: 722,
  artH: 267,
  /** The plank's drawn width (world px): the narrowest, and the widest a long name may stretch it to. */
  w: 128,
  wMax: 172,
  /** Its middle from the vine (the porch's open end) toward the house, and down from the porch's top there. */
  inward: 58,
  drop: 20,
  /** Where the words may go on the board, as parts of its width and height (clear of the nails and the edges). */
  roomW: 0.74,
  roomH: 0.5,
  /** The words: the Quarter sign's lettering. Below `minScale` on one line a name with a space takes two. */
  fontSize: 14,
  minScale: 0.82,
  fill: 0xfff6dc,
  stroke: 0x3a2a18,
  /**
   * The board in the art leans; the words lean with it, centred on its face between the nails (Austin 2026-12-07:
   * "the text on the sign isn't quite rotated enough to look straight on the sign itself"). Measured from the art
   * by tools/measure-plank-angle.mjs (--check keeps these current): the mean slant of its top and bottom edges
   * (radians, in the art's own px; y down) and the face's middle as parts of the art's width and height.
   */
  angle: -0.1384,
  faceX: 0.506,
  faceY: 0.475,
  /** The longest character name (change-name.js maxlength 19; the site's Characters). */
  nameMax: 19,
  /** The longest occasion banner (src/LotBanners.php MAX): two lines, shrunk to the widest board. */
  bannerMax: 40,
  z: 4,
});

/** PURE: the name a plank shows, '' for none: the owner's name, trimmed and cut to nameMax. */
export function plankName(name) {
  const chars = [...String(name || '').replace(/\s+/g, ' ').trim()];
  return chars.slice(0, TREEHOUSE_PLANK.nameMax).join('').trim();
}

/**
 * PURE (2026-12-07, a player's birthday): an occasion banner's words for a plank, '' for none. An administrator sets
 * them on the site for a held treehouse (src/LotBanners.php, the option groddle_lot_banners) and the block answer
 * carries them as the lot's `banner`; never written in the client. Folded and cut to bannerMax (the site's MAX).
 */
export function plankBanner(words) {
  if (typeof words !== 'string') return '';
  const chars = [...words.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/\s+/g, ' ').trim()];
  return chars.slice(0, TREEHOUSE_PLANK.bannerMax).join('').trim();
}

/**
 * PURE: whether a lot's plank shows, and its words: the owner's name while they show it (`showName` not false),
 * '' while hidden or nameless. The same for every viewer: a hidden name never shows, even to one the site
 * tells it to (the owner, a key holder, a buddy).
 */
export function plankWords({ name, showName } = {}) {
  return showName === false ? '' : plankName(name);
}

/** PURE: the door's hint for a lot: "<Name>'s treehouse" while the name shows, else '' (the caller's plain label). */
export function plankDoorLabel(words) {
  return words ? `${words}'s treehouse` : '';
}

/**
 * PURE: where a lot's plank goes, in the street's screen space: under the porch's open end (`lot.vine`: its x and
 * the porch's top there; `lot.trunkSide`: the trunk's side, the open end the other), `bounds` the street's ({ l, t }).
 * `w` the plank's drawn width; a wider plank keeps its outer edge where the narrowest one's is.
 */
export function plankAt(lot, bounds = { l: 0, t: 0 }, w = TREEHOUSE_PLANK.w) {
  const P = TREEHOUSE_PLANK;
  const vx = (Number(lot?.vine?.x) || 0) - (Number(bounds?.l) || 0);
  const vy = (Number(lot?.vine?.top) || 0) - (Number(bounds?.t) || 0);
  const openRight = lot?.trunkSide === 'left';
  const inward = P.inward + (w - P.w) / 2;
  return { x: Math.round(vx + (openRight ? -inward : inward)), y: Math.round(vy + P.drop), w: Math.round(w), h: Math.round((w * P.artH) / P.artW) };
}

/**
 * PURE: how the words sit on the plank. `one` and `two` the words' measured size at fontSize on one line and
 * (for a name with a space) on two ({ w, h }; `two` null without a space). The plank widens up to wMax for a
 * long name; then the words take two lines when one would shrink below minScale and two read bigger; then they
 * shrink to fit. { w: the plank's width, lines: 1 | 2, scale }.
 */
export function plankFit(one, two = null) {
  const P = TREEHOUSE_PLANK;
  const fitIn = (size, w) => Math.min(1, (w * P.roomW) / Math.max(1, size.w), ((w * P.artH) / P.artW) * P.roomH / Math.max(1, size.h));
  const w1 = Math.min(P.wMax, Math.max(P.w, Math.ceil(one.w / P.roomW)));
  const s1 = fitIn(one, w1);
  if (s1 >= P.minScale || !two) return { w: w1, lines: 1, scale: s1 };
  const w2 = Math.min(P.wMax, Math.max(P.w, Math.ceil(two.w / P.roomW)));
  // Two lines on the taller board the width gives: the words' height counts against the same room.
  const s2 = fitIn(two, w2);
  return s2 > s1 ? { w: w2, lines: 2, scale: s2 } : { w: w1, lines: 1, scale: s1 };
}

/** PURE: a name with a space split into two lines, as even as its spaces allow ('' for none). */
export function plankTwoLines(words) {
  const s = String(words || '');
  const spaces = [...s.matchAll(/ /g)].map((m) => m.index);
  if (!spaces.length) return '';
  const mid = s.length / 2;
  const at = spaces.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a));
  return `${s.slice(0, at)}\n${s.slice(at + 1)}`;
}

/**
 * PURE: where the words sit on a plank drawn `w` x `h` (its middle at 0, 0), mirrored or not: the face's middle and
 * the board's slant as drawn (a plank stretched unevenly slants by its own scale; a mirrored one the other way).
 * { x, y, rotation }.
 */
export function plankTextPose(w = TREEHOUSE_PLANK.w, h = (w * TREEHOUSE_PLANK.artH) / TREEHOUSE_PLANK.artW, { mirror = false } = {}) {
  const P = TREEHOUSE_PLANK;
  const sx = w / P.artW;
  const sy = h / P.artH;
  const side = mirror ? -1 : 1;
  return {
    x: side * (P.faceX - 0.5) * w,
    y: (P.faceY - 0.5) * h,
    rotation: Math.atan2(sy * Math.sin(P.angle), sx * Math.cos(P.angle)) * side,
  };
}

function plankText(PIXI, text) {
  const P = TREEHOUSE_PLANK;
  const t = new PIXI.Text({ text, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: P.fontSize, fontWeight: '700', fill: P.fill, stroke: { color: P.stroke, width: 3 }, align: 'center', lineHeight: Math.round(P.fontSize * 1.05) } });
  t.resolution = 3;
  t.anchor?.set?.(0.5, 0.5);
  t.eventMode = 'none';
  return t;
}

/**
 * The plank for a lot whose owner shows their name (`words` from plankWords) or with an occasion banner (plankBanner), or null: a container in the
 * street's screen space ({ words, lines, boardW, boardH, textScale, textAngle, mirrored } on it for QA and tests).
 * `mirror`: the board drawn flipped (its slant the other way; the words follow it).
 */
export function treehousePlankView(PIXI, words, lot, bounds, { mirror = false } = {}) {
  if (!words || !lot?.vine) return null;
  const P = TREEHOUSE_PLANK;
  const one = plankText(PIXI, words);
  const split = plankTwoLines(words);
  const twoText = split ? plankText(PIXI, split) : null;
  const size = (t) => ({ w: Number(t.width) || 0, h: Number(t.height) || 0 });
  const fit = plankFit(size(one), twoText ? size(twoText) : null);
  const text = fit.lines === 2 ? twoText : one;
  (fit.lines === 2 ? one : twoText)?.destroy?.();
  if (fit.scale < 1) text.scale.set(fit.scale);
  const at = plankAt(lot, bounds, fit.w);
  const pose = plankTextPose(at.w, at.h, { mirror });
  text.rotation = pose.rotation;
  const box = new PIXI.Container();
  box.eventMode = 'none';
  box.treehousePlank = true;
  const plank = new PIXI.Sprite(textureFromUrl(P.art));
  plank.anchor?.set?.(0.5, 0.5);
  const size2 = () => {
    if (plank.destroyed) return;
    plank.width = at.w;
    plank.height = at.h;
    if (mirror) plank.scale.x = -Math.abs(plank.scale.x);
  };
  size2();
  if (plank.texture?.source && !isLoaded(plank.texture.source)) onLoaded(plank.texture.source, size2);
  plank.roundPixels = true;
  text.x = pose.x;
  text.y = pose.y;
  box.addChild(plank, text);
  box.x = at.x;
  box.y = at.y;
  box.zIndex = P.z;
  Object.assign(box, { words, lines: fit.lines, boardW: at.w, boardH: at.h, textScale: fit.scale, textAngle: pose.rotation, mirrored: Boolean(mirror) });
  return box;
}
