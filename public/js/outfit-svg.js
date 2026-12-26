/**
 * OUTFIT DRAWINGS (Clothing Sandbox, Austin 2026-12-22: "I'm wondering if AI image generation is overkill.
 * Maybe you can just create custom clothing already using the SVG pipeline?"): one SVG drawn over the Groddle
 * figure (clothing-maker/guide.svg) becomes real avatar clothes. Glitch's own garments are vector shapes,
 * one for each bone (a torso, an upper sleeve, a lower sleeve...), so a drawing whose groups are named the
 * same way bends at the elbow and knee and has a back, exactly as they do.
 *
 *   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1480" data-groddle-outfit="1" data-name="Cowboy suit">
 *     <g data-piece="shirt" data-name="Checked shirt">
 *       <g data-part="torso"> ...shapes drawn where the torso is on the guide... </g>
 *       <g data-part="arm-upper"> ... </g>
 *
 * The page is written for any AI or person: clothing-maker/claude.md. Nothing in a drawing ever reaches the
 * page as markup: it is read here by this file's own small parser, and what comes out is numbers (paths, colours,
 * gradients) in the shape format js/avatar-compositor.js paints. Text, pictures, links, scripts, filters and
 * masks are not read, and are named in `notes`.
 *
 * Pure, no DOM: the sandbox, tools and tests, and clothing-maker/check.mjs in Node all run it.
 */
import { SWAY_KINDS, swayParts } from './skirt-sway.js?v=0b12661b';
import { GUIDE_BODY, GUIDE_PARTS, GUIDE_VIEW } from './outfit-guide-data.js?v=6ece1f48';

export const OUTFIT_FORMAT = 1;
export const OUTFIT_MAX_BYTES = 400_000;
export const OUTFIT_MAX_PIECES = 12;
const MAX_NODES = 8000;
const MAX_DEPTH = 40;
/** The most path numbers one piece may hold (Tiny Speck's own run to about 6,000). */
const MAX_NUMBERS = 60_000;

/**
 * The names a drawing uses -> the rig's parts, slot by slot. The first is the part drawn; `from` is what it is
 * made from when the drawing leaves it out: the near limb gives the far one and both seen from behind.
 */
const arm = (rig) => ({
  'arm-upper': { p: rig('UpperClose') },
  'arm-lower': { p: rig('LowerClose') },
  'arm-upper-far': { p: rig('UpperOffside'), from: 'arm-upper', dim: 0.86 },
  'arm-lower-far': { p: rig('LowerOffside'), from: 'arm-lower', dim: 0.86 },
  'arm-upper-back': { p: rig('UpperLeft', true), from: 'arm-upper' },
  'arm-lower-back': { p: rig('LowerLeft', true), from: 'arm-lower' },
  'arm-upper-back-right': { p: rig('UpperRight', true), from: 'arm-upper-back', mirror: true },
  'arm-lower-back-right': { p: rig('LowerRight', true), from: 'arm-lower-back', mirror: true },
});
const sleeves = (word) => arm((k, back) => `${back ? 'back' : ''}${back ? word[0].toUpperCase() + word.slice(1) : word}${k}`);
export const OUTFIT_SLOTS = Object.freeze({
  hat: { label: 'Hat', clears: [], parts: { hat: { p: 'sideHat' }, 'hat-back': { p: 'backHat', from: 'hat', mirror: true } } },
  // Ours (#1741): over the eyes and nose, under the hair, the near ear and the hat (avatar-rig.js GLASSES_ROWS).
  glasses: { label: 'Glasses', clears: [], parts: { glasses: { p: 'sideGlasses' }, 'glasses-back': { p: 'backGlasses' } } },
  // I325: on the wrist nearest the viewer, which is the right one from behind. A sleeve that reaches it hides it (avatar-rig.js).
  bracelet: { label: 'Bracelet', clears: [], parts: { band: { p: 'braceletClose' }, 'band-back': { p: 'backBraceletRight', from: 'band', mirror: true } } },
  shirt: { label: 'Shirt', clears: ['dress'], parts: { torso: { p: 'shirtTorso' }, 'torso-back': { p: 'backShirtTorso', from: 'torso', mirror: true }, ...sleeves('sleeve') } },
  coat: {
    label: 'Coat',
    clears: [],
    parts: {
      body: { p: 'coatClose' }, 'body-far': { p: 'coatOffside' }, 'body-back': { p: 'backCoat', from: 'body', mirror: true }, 'body-back-far': { p: 'backCoatOffside' },
      shoulder: { p: 'sideShoulderClose' }, 'shoulder-far': { p: 'sideShoulderOffside' },
      ...sleeves('coatSleeve'),
    },
  },
  dress: {
    label: 'Dress',
    clears: ['skirt', 'shirt', 'pants'],
    parts: { dress: { p: 'dress' }, 'dress-far': { p: 'dressOffside' }, 'dress-back': { p: 'backDress', from: 'dress', mirror: true }, 'dress-back-far': { p: 'backDressOffside' }, ...sleeves('dressSleeve') },
  },
  skirt: { label: 'Skirt', clears: ['dress'], parts: { skirt: { p: 'skirt' }, 'skirt-back': { p: 'backSkirt', from: 'skirt', mirror: true } } },
  pants: {
    label: 'Pants',
    clears: ['dress'],
    parts: {
      hips: { p: 'pantsTop' }, 'hips-back': { p: 'backPantsTop', from: 'hips', mirror: true },
      'leg-upper': { p: 'pantsLegUpperClose' }, 'leg-lower': { p: 'pantsLegLowerClose' },
      'leg-upper-far': { p: 'pantsLegUpperOffside', from: 'leg-upper', dim: 0.82 }, 'leg-lower-far': { p: 'pantsLegLowerOffside', from: 'leg-lower', dim: 0.82 },
      'leg-upper-back': { p: 'backPantsLegUpperLeft', from: 'leg-upper' }, 'leg-lower-back': { p: 'backPantsLegLowerLeft', from: 'leg-lower' },
      'leg-upper-back-right': { p: 'backPantsLegUpperRight', from: 'leg-upper-back', mirror: true }, 'leg-lower-back-right': { p: 'backPantsLegLowerRight', from: 'leg-lower-back', mirror: true },
      tail: { p: 'sideTail' }, 'tail-back': { p: 'backTail' },
    },
  },
  shoes: {
    label: 'Shoes',
    clears: [],
    parts: {
      shoe: { p: 'shoeClose' }, 'shoe-far': { p: 'shoeOffside', from: 'shoe', dim: 0.86 },
      'shoe-back': { p: 'backShoeLeft', from: 'shoe', squash: 0.62 }, 'shoe-back-right': { p: 'backShoeRight', from: 'shoe-back', mirror: true },
      boot: { p: 'bootUpperClose' }, 'boot-far': { p: 'bootUpperOffside', from: 'boot', dim: 0.86 },
      'boot-back': { p: 'backBootUpperLeft', from: 'boot' }, 'boot-back-right': { p: 'backBootUpperRight', from: 'boot-back', mirror: true },
    },
  },
  gloves: {
    label: 'Gloves',
    clears: [],
    parts: {
      glove: { p: 'gloveClose' }, 'glove-far': { p: 'gloveOffside', from: 'glove', dim: 0.86 },
      'glove-back': { p: 'backGloveLeft', from: 'glove' }, 'glove-back-right': { p: 'backGloveRight', from: 'glove-back', mirror: true },
      cuff: { p: 'gloveSleeveLowerClose' }, 'cuff-far': { p: 'gloveSleeveLowerOffside', from: 'cuff', dim: 0.86 },
      'cuff-back': { p: 'backGloveSleeveLowerLeft', from: 'cuff' }, 'cuff-back-right': { p: 'backGloveSleeveLowerRight', from: 'cuff-back', mirror: true },
    },
  },
  necklace: { label: 'Neckwear', clears: [], parts: { neck: { p: 'necklace' }, 'neck-back': { p: 'backNecklace', from: 'neck', mirror: true } } },
});

/** The bare limb a part sits on, for placing a part made from another: [near side, far side, back left, back right]. */
const LIMB = Object.freeze({
  'arm-upper': ['sideArmUpperClose', 'sideArmUpperOffside', 'backArmUpperLeft', 'backArmUpperRight'],
  'arm-lower': ['sideArmLowerClose', 'sideArmLowerOffside', 'backArmLowerLeft', 'backArmLowerRight'],
  cuff: ['sideArmLowerClose', 'sideArmLowerOffside', 'backArmLowerLeft', 'backArmLowerRight'],
  band: ['sideArmLowerClose', 'sideArmLowerClose', 'backArmLowerRight', 'backArmLowerRight'],
  glove: ['sideHandClose', 'sideHandOffside', 'backHandLeft', 'backHandRight'],
  'leg-upper': ['sideLegUpperClose', 'sideLegUpperOffside', 'backLegUpperLeft', 'backLegUpperRight'],
  'leg-lower': ['sideLegLowerClose', 'sideLegLowerOffside', 'backLegLowerLeft', 'backLegLowerRight'],
  boot: ['sideLegLowerClose', 'sideLegLowerOffside', 'backLegLowerLeft', 'backLegLowerRight'],
  shoe: ['sideFootClose', 'sideFootOffside', 'backFootLeft', 'backFootRight'],
  body: ['sideTorso', 'sideTorso', 'backTorso', 'backTorso'],
  hat: ['sideSkull', 'sideSkull', 'backHead', 'backHead'],
});
const limbOf = (part) => LIMB[part.replace(/-(far|back|back-right)$/, '')] || LIMB.body;
const limbBox = (part) => { const l = limbOf(part); return GUIDE_BODY[l[/-back-right$/.test(part) ? 3 : /-back$/.test(part) ? 2 : /-far$/.test(part) ? 1 : 0]]; };

// ---------------------------------------------------------------------------
// Matrices and numbers
// ---------------------------------------------------------------------------

const ID = Object.freeze([1, 0, 0, 1, 0, 0]);
export const mul = (p, c) => [p[0] * c[0] + p[2] * c[1], p[1] * c[0] + p[3] * c[1], p[0] * c[2] + p[2] * c[3], p[1] * c[2] + p[3] * c[3], p[0] * c[4] + p[2] * c[5] + p[4], p[1] * c[4] + p[3] * c[5] + p[5]];
const inv = (m) => { const d = m[0] * m[3] - m[1] * m[2]; if (Math.abs(d) < 1e-9) return null; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };
const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const NUM = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi;
const nums = (s) => (String(s ?? '').match(NUM) || []).map(Number).filter(Number.isFinite);
const len = (v, of = 0, d = 0) => { const s = String(v ?? '').trim(); if (!s) return d; const n = parseFloat(s); if (!Number.isFinite(n)) return d; return s.endsWith('%') ? (n / 100) * of : n; };

function matrixOf(text) {
  let m = ID;
  for (const [, fn, args] of String(text || '').matchAll(/([a-zA-Z]+)\s*\(([^)]*)\)/g)) {
    const a = nums(args);
    const r = ((a[0] || 0) * Math.PI) / 180;
    let k = ID;
    if (fn === 'matrix' && a.length === 6) k = a;
    else if (fn === 'translate') k = [1, 0, 0, 1, a[0] || 0, a[1] || 0];
    else if (fn === 'scale') k = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0];
    else if (fn === 'rotate') { k = [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]; if (a.length > 2) k = mul(mul([1, 0, 0, 1, a[1], a[2]], k), [1, 0, 0, 1, -a[1], -a[2]]); } else if (fn === 'skewX') k = [1, 0, Math.tan(r), 1, 0, 0];
    else if (fn === 'skewY') k = [1, Math.tan(r), 0, 1, 0, 0];
    m = mul(m, k);
  }
  return m;
}

// ---------------------------------------------------------------------------
// Colours
// ---------------------------------------------------------------------------

const NAMED = Object.freeze(Object.fromEntries('black:000000,silver:c0c0c0,gray:808080,grey:808080,white:ffffff,maroon:800000,red:ff0000,purple:800080,fuchsia:ff00ff,magenta:ff00ff,green:008000,lime:00ff00,olive:808000,yellow:ffff00,navy:000080,blue:0000ff,teal:008080,aqua:00ffff,cyan:00ffff,orange:ffa500,pink:ffc0cb,brown:a52a2a,gold:ffd700,beige:f5f5dc,ivory:fffff0,khaki:f0e68c,tan:d2b48c,crimson:dc143c,coral:ff7f50,salmon:fa8072,tomato:ff6347,chocolate:d2691e,sienna:a0522d,peru:cd853f,wheat:f5deb3,linen:faf0e6,indigo:4b0082,violet:ee82ee,plum:dda0dd,orchid:da70d6,turquoise:40e0d0,skyblue:87ceeb,lightblue:add8e6,steelblue:4682b4,royalblue:4169e1,darkblue:00008b,midnightblue:191970,slategray:708090,slategrey:708090,darkgray:a9a9a9,darkgrey:a9a9a9,lightgray:d3d3d3,lightgrey:d3d3d3,dimgray:696969,dimgrey:696969,whitesmoke:f5f5f5,snow:fffafa,forestgreen:228b22,darkgreen:006400,seagreen:2e8b57,limegreen:32cd32,firebrick:b22222,darkred:8b0000,saddlebrown:8b4513,goldenrod:daa520,lavender:e6e6fa,mintcream:f5fffa,honeydew:f0fff0,azure:f0ffff,cornsilk:fff8dc,bisque:ffe4c4,moccasin:ffe4b5,peachpuff:ffdab9,hotpink:ff69b4,deeppink:ff1493'.split(',').map((s) => s.split(':'))));
/** A CSS colour as [r, g, b, a] (0-255, a 0-1), or null for none and what is not one. */
export function colourOf(text) {
  const s = String(text || '').trim().toLowerCase();
  if (!s || s === 'none' || s === 'transparent') return null;
  let hex = NAMED[s] || (s[0] === '#' ? s.slice(1) : '');
  if (/^[0-9a-f]{3,4}$/.test(hex)) hex = [...hex].map((c) => c + c).join('');
  if (/^[0-9a-f]{6}([0-9a-f]{2})?$/.test(hex)) return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16), hex.length > 6 ? parseInt(hex.slice(6), 16) / 255 : 1];
  const f = s.match(/^(rgb|hsl)a?\(([^)]*)\)$/);
  if (!f) return null;
  const v = f[2].split(/[\s,/]+/).filter(Boolean);
  if (v.length < 3) return null;
  const a = v[3] === undefined ? 1 : Math.max(0, Math.min(1, len(v[3], 1, 1)));
  if (f[1] === 'rgb') return [...v.slice(0, 3).map((x) => Math.max(0, Math.min(255, Math.round(len(x, 255))))), a];
  const h = (((parseFloat(v[0]) % 360) + 360) % 360) / 30; const sat = len(v[1], 1); const l = len(v[2], 1);
  const ch = (n) => { const k = (n + h) % 12; return Math.round(255 * (l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  const out = [ch(0), ch(8), ch(4), a];
  return out.every(Number.isFinite) ? out : null;
}

// ---------------------------------------------------------------------------
// Reading the SVG (tags and attributes only)
// ---------------------------------------------------------------------------

const unescape = (s) => s.replace(/&(?:lt|gt|amp|quot|apos|#39);/g, (e) => ({ '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&apos;': "'", '&#39;': "'" }[e]));
export function parseXml(text) {
  const src = String(text).replace(/<!--[\s\S]*?-->/g, '').replace(/<\?[\s\S]*?\?>/g, '').replace(/<!DOCTYPE[^>]*>/gi, '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  const root = { tag: '#root', a: {}, kids: [], text: '' };
  const stack = [root];
  let n = 0;
  const re = /<(\/?)([a-zA-Z][\w:.-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>|([^<]+)/g;
  let last = 0;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (m.index !== last) throw new Error(`The SVG does not read cleanly near "${src.slice(last, last + 40).replace(/\s+/g, ' ')}".`);
    last = re.lastIndex;
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) { top.text += m[5]; continue; }
    const tag = m[2].replace(/^svg:/, '');
    if (m[1]) {
      if (top.tag !== tag) throw new Error(`The SVG closes <${tag}> where <${top.tag}> is open.`);
      stack.pop();
      continue;
    }
    if (++n > MAX_NODES) throw new Error('The drawing has too many shapes: join some of them into one path.');
    const a = {};
    for (const [, k, q1, q2] of m[3].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[k.replace(/^xlink:/, '')] = unescape(q1 ?? q2);
    const el = { tag, a, kids: [], text: '' };
    top.kids.push(el);
    if (!m[4]) { stack.push(el); if (stack.length > MAX_DEPTH) throw new Error('The drawing has groups nested too deep.'); }
  }
  if (last !== src.length) throw new Error(`The SVG does not read cleanly near "${src.slice(last, last + 40).replace(/\s+/g, ' ')}".`);
  if (stack.length > 1) throw new Error(`The SVG never closes <${stack[stack.length - 1].tag}>.`);
  return root;
}

const INHERIT = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-opacity', 'stroke-opacity', 'fill-rule', 'color'];
function styleOf(el, css, up) {
  const own = {};
  for (const k of [...INHERIT, 'opacity', 'display', 'visibility', 'clip-path', 'transform']) if (el.a[k] !== undefined) own[k] = el.a[k];
  for (const c of String(el.a.class || '').split(/\s+/)) if (css[c]) Object.assign(own, css[c]);
  for (const d of String(el.a.style || '').split(';')) { const i = d.indexOf(':'); if (i > 0) own[d.slice(0, i).trim()] = d.slice(i + 1).trim(); }
  const out = { ...own };
  for (const k of INHERIT) if (out[k] === undefined || out[k] === 'inherit') out[k] = up?.[k];
  return out;
}

// ---------------------------------------------------------------------------
// Paths: everything as absolute M L C Q Z
// ---------------------------------------------------------------------------

function arcTo(x0, y0, rx, ry, phi, large, sweep, x, y) {
  if (!rx || !ry || (x0 === x && y0 === y)) return [['L', x, y]];
  rx = Math.abs(rx); ry = Math.abs(ry);
  const c = Math.cos(phi); const s = Math.sin(phi);
  const dx = (x0 - x) / 2; const dy = (y0 - y) / 2;
  const x1 = c * dx + s * dy; const y1 = -s * dx + c * dy;
  const over = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (over > 1) { rx *= Math.sqrt(over); ry *= Math.sqrt(over); }
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - den) / den));
  const cx1 = (k * rx * y1) / ry; const cy1 = (-k * ry * x1) / rx;
  const cx = c * cx1 - s * cy1 + (x0 + x) / 2; const cy = s * cx1 + c * cy1 + (y0 + y) / 2;
  const t0 = Math.atan2((y1 - cy1) / ry, (x1 - cx1) / rx);
  let dt = Math.atan2((-y1 - cy1) / ry, (-x1 - cx1) / rx) - t0;
  if (sweep && dt < 0) dt += 2 * Math.PI; else if (!sweep && dt > 0) dt -= 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2 + 1e-6)));
  const out = [];
  const h = (4 / 3) * Math.tan(dt / n / 4);
  const pt = (t) => [cx + rx * Math.cos(t) * c - ry * Math.sin(t) * s, cy + rx * Math.cos(t) * s + ry * Math.sin(t) * c];
  const dv = (t) => [-rx * Math.sin(t) * c - ry * Math.cos(t) * s, -rx * Math.sin(t) * s + ry * Math.cos(t) * c];
  for (let i = 0; i < n; i++) {
    const a = t0 + (dt * i) / n; const b = t0 + (dt * (i + 1)) / n;
    const p = pt(a); const q = i === n - 1 ? [x, y] : pt(b); const u = dv(a); const v = dv(b);
    out.push(['C', p[0] + h * u[0], p[1] + h * u[1], q[0] - h * v[0], q[1] - h * v[1], q[0], q[1]]);
  }
  return out;
}

const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
export function readPath(d) {
  const out = [];
  let x = 0; let y = 0; let sx = 0; let sy = 0; let px = null; let py = null; let prev = '';
  for (const [, letter, rest] of String(d || '').matchAll(/([a-zA-Z])([^a-zA-Z]*(?:e[+-]?\d+[^a-zA-Z]*)*)/g)) {
    const up = letter.toUpperCase();
    const n = ARGS[up];
    if (n === undefined) return out;
    const rel = letter !== up;
    let v;
    if (up === 'A') {
      // Flags may be written without spaces between them ("0 01 5 5").
      v = [];
      const re = /[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)[\s,]*([01])[\s,]*([01])[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/gyi;
      for (let m = re.exec(rest); m; m = re.exec(rest)) v.push(...m.slice(1, 8).map(Number));
    } else v = nums(rest);
    if (up === 'Z') { out.push(['Z']); x = sx; y = sy; prev = 'Z'; continue; }
    for (let i = 0; i + n <= v.length; i += n) {
      const a = v.slice(i, i + n);
      const bx = rel ? x : 0; const by = rel ? y : 0;
      let cmd = up;
      if (up === 'M' && i > 0) cmd = 'L';
      if (cmd === 'M') { x = bx + a[0]; y = by + a[1]; sx = x; sy = y; out.push(['M', x, y]); } else if (cmd === 'L') { x = bx + a[0]; y = by + a[1]; out.push(['L', x, y]); } else if (cmd === 'H') { x = bx + a[0]; out.push(['L', x, y]); } else if (cmd === 'V') { y = by + a[0]; out.push(['L', x, y]); } else if (cmd === 'C' || cmd === 'S') {
        const c1 = cmd === 'C' ? [bx + a[0], by + a[1]] : /[CS]/.test(prev) ? [2 * x - px, 2 * y - py] : [x, y];
        const o = cmd === 'C' ? 2 : 0;
        px = bx + a[o]; py = by + a[o + 1]; const ex = bx + a[o + 2]; const ey = by + a[o + 3];
        out.push(['C', c1[0], c1[1], px, py, ex, ey]); x = ex; y = ey;
      } else if (cmd === 'Q' || cmd === 'T') {
        const c1 = cmd === 'Q' ? [bx + a[0], by + a[1]] : /[QT]/.test(prev) ? [2 * x - px, 2 * y - py] : [x, y];
        const o = cmd === 'Q' ? 2 : 0;
        [px, py] = c1; const ex = bx + a[o]; const ey = by + a[o + 1];
        out.push(['Q', px, py, ex, ey]); x = ex; y = ey;
      } else if (cmd === 'A') { const ex = bx + a[5]; const ey = by + a[6]; out.push(...arcTo(x, y, a[0], a[1], (a[2] * Math.PI) / 180, a[3], a[4], ex, ey)); x = ex; y = ey; }
      prev = cmd;
    }
  }
  return out;
}

const KAPPA = 0.5522847498;
const oval = (cx, cy, rx, ry) => [['M', cx + rx, cy], ['C', cx + rx, cy + ry * KAPPA, cx + rx * KAPPA, cy + ry, cx, cy + ry], ['C', cx - rx * KAPPA, cy + ry, cx - rx, cy + ry * KAPPA, cx - rx, cy], ['C', cx - rx, cy - ry * KAPPA, cx - rx * KAPPA, cy - ry, cx, cy - ry], ['C', cx + rx * KAPPA, cy - ry, cx + rx, cy - ry * KAPPA, cx + rx, cy], ['Z']];
function pathFor(el) {
  const a = el.a; const [W, H] = GUIDE_VIEW;
  const g = (k, of, d = 0) => len(a[k], of, d);
  switch (el.tag) {
    case 'path': return readPath(a.d);
    case 'rect': {
      const x = g('x', W); const y = g('y', H); const w = g('width', W); const h = g('height', H);
      if (!(w > 0) || !(h > 0)) return [];
      const rx = Math.min(w / 2, a.rx !== undefined ? g('rx', W) : g('ry', H)); const ry = Math.min(h / 2, a.ry !== undefined ? g('ry', H) : g('rx', W));
      if (!(rx > 0) || !(ry > 0)) return [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];
      const u = rx * (1 - KAPPA); const v = ry * (1 - KAPPA);
      return [['M', x + rx, y], ['L', x + w - rx, y], ['C', x + w - u, y, x + w, y + v, x + w, y + ry], ['L', x + w, y + h - ry], ['C', x + w, y + h - v, x + w - u, y + h, x + w - rx, y + h], ['L', x + rx, y + h], ['C', x + u, y + h, x, y + h - v, x, y + h - ry], ['L', x, y + ry], ['C', x, y + v, x + u, y, x + rx, y], ['Z']];
    }
    case 'circle': { const r = g('r', W); return r > 0 ? oval(g('cx', W), g('cy', H), r, r) : []; }
    case 'ellipse': { const rx = g('rx', W); const ry = g('ry', H); return rx > 0 && ry > 0 ? oval(g('cx', W), g('cy', H), rx, ry) : []; }
    case 'line': return [['M', g('x1', W), g('y1', H)], ['L', g('x2', W), g('y2', H)]];
    case 'polyline': case 'polygon': { const v = nums(a.points); const out = []; for (let i = 0; i + 1 < v.length; i += 2) out.push([i ? 'L' : 'M', v[i], v[i + 1]]); if (el.tag === 'polygon' && out.length) out.push(['Z']); return out; }
    default: return null;
  }
}
const SHAPES = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);

const through = (cmds, m) => cmds.map(([c, ...v]) => { const o = [c]; for (let i = 0; i < v.length; i += 2) o.push(...at(m, v[i], v[i + 1])); return o; });
const r2 = (v) => Math.round(v * 1000) / 1000;
const pathText = (cmds) => cmds.map(([c, ...v]) => c + v.map(r2).join(' ')).join('');
function boundsOf(cmds, b = null) {
  for (const [, ...v] of cmds) for (let i = 0; i < v.length; i += 2) b = b ? [Math.min(b[0], v[i]), Math.min(b[1], v[i + 1]), Math.max(b[2], v[i]), Math.max(b[3], v[i + 1])] : [v[i], v[i + 1], v[i], v[i + 1]];
  return b;
}

// ---------------------------------------------------------------------------
// A piece: the drawing's shapes as an avatar article
// ---------------------------------------------------------------------------

function defsOf(root) {
  const ids = new Map(); const css = {}; const walk = (el) => { if (el.a.id) ids.set(el.a.id, el); if (el.tag === 'style') for (const [, sel, body] of el.text.matchAll(/([^{}]+)\{([^}]*)\}/g)) for (const s of sel.split(',')) { const c = s.trim().match(/^\.([\w-]+)$/); if (c) css[c[1]] = { ...css[c[1]], ...Object.fromEntries(body.split(';').map((d) => d.split(':').map((x) => x.trim())).filter((d) => d.length === 2 && d[0])) }; } el.kids.forEach(walk); };
  walk(root);
  return { ids, css };
}
const refOf = (v, ids) => { const m = String(v || '').match(/url\(\s*['"]?#([^'")]+)['"]?\s*\)/); return m ? ids.get(m[1]) || null : undefined; };

/** A gradient as the compositor paints one, or null: its matrix takes Flash's -819.2..819.2 box to the drawing. */
function gradientOf(el, box, ctx) {
  const chain = []; for (let e = el, i = 0; e && i < 6; e = ctx.ids.get(String(e.a.href || '').slice(1)), i++) chain.push(e);
  const attr = (k) => chain.find((e) => e.a[k] !== undefined)?.a[k];
  const holder = chain.find((e) => e.kids.some((k) => k.tag === 'stop'));
  const st = (holder?.kids || []).filter((k) => k.tag === 'stop').slice(0, 15).map((k) => { const s = styleOf(k, ctx.css, null); const own = { ...k.a, ...Object.fromEntries(String(k.a.style || '').split(';').map((d) => d.split(':').map((x) => x.trim())).filter((d) => d.length === 2)) }; const c = colourOf(own['stop-color'] || s.color || 'black') || [0, 0, 0, 0]; return [Math.max(0, Math.min(1, len(own.offset, 1))), c[0], c[1], c[2], r2(c[3] * Math.max(0, Math.min(1, len(own['stop-opacity'], 1, 1))))]; });
  if (!st.length) return null;
  if (st.length === 1) return st[0].slice(1);
  const user = attr('gradientUnits') === 'userSpaceOnUse';
  const unit = user ? ID : [box[2] - box[0] || 1, 0, 0, box[3] - box[1] || 1, box[0], box[1]];
  const [W, H] = user ? GUIDE_VIEW : [1, 1];
  const outer = mul(unit, matrixOf(attr('gradientTransform')));
  if (el.tag === 'linearGradient') {
    const p = [len(attr('x1'), W, 0), len(attr('y1'), H, 0), len(attr('x2'), W, W), len(attr('y2'), H, 0)];
    const dx = p[2] - p[0]; const dy = p[3] - p[1];
    if (!dx && !dy) return st[st.length - 1].slice(1);
    return { t: 'l', m: mul(outer, [dx / 1638.4, dy / 1638.4, -dy / 1638.4, dx / 1638.4, (p[0] + p[2]) / 2, (p[1] + p[3]) / 2]), st };
  }
  const rad = len(attr('r'), user ? Math.sqrt((W * W + H * H) / 2) : 1, user ? 0.5 * W : 0.5) / 819.2;
  if (!(rad > 0)) return st[st.length - 1].slice(1);
  return { t: 'r', m: mul(outer, [rad, 0, 0, rad, len(attr('cx'), W, W / 2), len(attr('cy'), H, H / 2)]), st };
}

const SKIP_QUIET = new Set(['defs', 'title', 'desc', 'metadata', 'style', 'linearGradient', 'radialGradient', 'clipPath', 'symbol', 'stop']);

/** The shapes under a group, in drawing units: [{ cmds, f, s, r, clip }]. */
function collect(el, m, up, ctx, out, clip = null, alpha = 1, depth = 0) {
  if (depth > MAX_DEPTH) return;
  const st = styleOf(el, ctx.css, up);
  if (st.display === 'none' || st.visibility === 'hidden') return;
  const M = mul(m, matrixOf(st.transform || el.a.transform));
  const a = alpha * Math.max(0, Math.min(1, len(st.opacity, 1, 1)));
  const cp = refOf(st['clip-path'], ctx.ids);
  let c = clip;
  if (cp) {
    const cut = [];
    for (const k of cp.kids) { const p = SHAPES.has(k.tag) ? pathFor(k) : k.tag === 'use' ? null : null; if (p?.length) cut.push(...through(p, mul(M, mul(matrixOf(cp.a.transform), matrixOf(k.a.transform))))); }
    if (cut.length) { if (clip) ctx.notes.add('A clip-path inside another clip-path keeps only the inner one.'); c = cut; }
  }
  if (el.tag === 'use') {
    const t = ctx.ids.get(String(el.a.href || '').slice(1));
    if (t) { const at0 = [1, 0, 0, 1, len(el.a.x), len(el.a.y)]; const inner = t.tag === 'symbol' ? { ...t, tag: 'g', a: { ...t.a, transform: undefined } } : t; collect(inner, mul(M, at0), st, ctx, out, c, a, depth + 1); }
    return;
  }
  if (!SHAPES.has(el.tag)) {
    if (el.tag === 'g' || el.tag === 'svg' || el.tag === 'a') for (const k of el.kids) collect(k, M, st, ctx, out, c, a, depth + 1);
    else if (!SKIP_QUIET.has(el.tag)) ctx.notes.add(`<${el.tag}> is left out: draw it as shapes.`);
    return;
  }
  if (el.a.filter || /filter\s*:/.test(el.a.style || '')) ctx.notes.add('Filters are left out: use a gradient or a second, lighter shape.');
  if (el.a.mask) ctx.notes.add('Masks are left out: use a clip-path.');
  const own = pathFor(el);
  if (!own?.length) return;
  const cmds = through(own, M);
  const paint = (v, op, d) => {
    const g = refOf(v ?? d, ctx.ids);
    const o = a * Math.max(0, Math.min(1, len(op, 1, 1)));
    if (g === null) { ctx.notes.add(`A colour names ${v}, which is not in the drawing.`); return null; }
    if (g) {
      if (!/^(linear|radial)Gradient$/.test(g.tag)) { ctx.notes.add(`<${g.tag}> cannot be a colour here: use a plain colour or a gradient.`); return null; }
      const f = gradientOf(g, boundsOf(own), ctx);
      if (!f) return null;
      return Array.isArray(f) ? [f[0], f[1], f[2], r2(f[3] * o)] : { ...f, m: mul(M, f.m), st: f.st.map((s) => [s[0], s[1], s[2], s[3], r2(s[4] * o)]) };
    }
    const col = colourOf(String(v ?? d).trim() === 'currentColor' ? st.color || 'black' : v ?? d);
    return col ? [col[0], col[1], col[2], r2(col[3] * o)] : null;
  };
  const f = el.tag === 'line' ? null : paint(st.fill, st['fill-opacity'], 'black');
  let s = paint(st.stroke, st['stroke-opacity'], 'none');
  if (s && !Array.isArray(s)) { const mid = s.st[Math.floor(s.st.length / 2)]; s = mid.slice(1); }
  const w = len(st['stroke-width'], GUIDE_VIEW[0], 1) * Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2]));
  if (!f && !(s && w > 0)) return;
  out.push({ cmds, f, s: s && w > 0 ? { w, c: s, cap: ['round', 'square'].includes(st['stroke-linecap']) ? st['stroke-linecap'] : 'none', join: ['round', 'bevel'].includes(st['stroke-linejoin']) ? st['stroke-linejoin'] : 'miter' } : null, r: st['fill-rule'] === 'evenodd' ? 'evenodd' : null, clip: c });
}

const dimmed = (c, k) => [Math.round(c[0] * k), Math.round(c[1] * k), Math.round(c[2] * k), c[3]];
/** Drawn shapes moved by m (and dimmed) for a part made from another. */
function remade(list, m, dim = 1) {
  const f = (p) => (!p ? p : Array.isArray(p) ? dimmed(p, dim) : { ...p, m: mul(m, p.m), st: p.st.map((s) => [s[0], ...dimmed(s.slice(1), dim)]) });
  return list.map((q) => ({ ...q, cmds: through(q.cmds, m), f: f(q.f), s: q.s ? { ...q.s, c: dimmed(q.s.c, dim) } : null, clip: q.clip ? through(q.clip, m) : null }));
}
const boxOf = (list) => list.reduce((b, q) => boundsOf(q.cmds, b), null);

/** How far the far sleeve, leg or shoe sits from the near one in its bone's own units: the middle of Glitch's own pairs. */
const FAR_SHIFT = Object.freeze({ 'arm-upper': [1.6, 0.9], 'arm-lower': [0.9, -0.4], cuff: [0.9, -0.4], 'leg-upper': [-0.1, 0.5], 'leg-lower': [-1, -1.1], shoe: [-2, -2.8], boot: [-1.8, -1.7], glove: [1, 0] });
/** Where a made part goes: the drawn part's own limb laid over the other limb (mirrored for the right side and the back). */
function placeFrom(fromName, toName, mirror, squash = 1) {
  const A = limbBox(fromName); const B = limbBox(toName);
  const ca = [(A[0] + A[2]) / 2, (A[1] + A[3]) / 2]; const cb = [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2];
  const k = (mirror ? -1 : 1) * squash;
  return [k, 0, 0, 1, cb[0] - k * ca[0], cb[1] - ca[1]];
}

/** A list of drawn shapes in one rig part's own units, as [shapes to keep, ops]. */
function partOps(list, m, shapes, count) {
  const I = inv(m); const scale = Math.sqrt(Math.abs(I[0] * I[3] - I[1] * I[2]));
  const ops = []; let run = null;
  const keep = (p, b) => { const id = Object.keys(shapes).length + 1; shapes[id] = { b: b.map(r2), p }; return id; };
  for (const q of list) {
    const cmds = through(q.cmds, I); let b = boundsOf(cmds);
    if (!b || !b.every(Number.isFinite)) continue;
    count.n += cmds.reduce((n, c) => n + c.length - 1, 0);
    const p = { d: pathText(cmds) };
    if (q.f) p.f = Array.isArray(q.f) ? q.f : { ...q.f, m: mul(I, q.f.m).map((v, i) => Number(v.toFixed(i < 4 ? 7 : 3))) };
    if (q.s) { p.s = { ...q.s, w: r2(q.s.w * scale) }; const h = p.s.w / 2; b = [b[0] - h, b[1] - h, b[2] + h, b[3] + h]; }
    if (q.r) p.r = q.r;
    if (run && run.clip === q.clip) { run.p.push(p); run.b = [Math.min(run.b[0], b[0]), Math.min(run.b[1], b[1]), Math.max(run.b[2], b[2]), Math.max(run.b[3], b[3])]; } else { run = { clip: q.clip, p: [p], b }; ops.push(run); }
  }
  return ops.map((o) => {
    const op = { s: keep(o.p, o.b), m: [1, 0, 0, 1, 0, 0] };
    if (!o.clip) return op;
    const cut = through(o.clip, I);
    return { clip: [{ s: keep([{ d: pathText(cut), f: [0, 0, 0, 1] }], boundsOf(cut)), m: [1, 0, 0, 1, 0, 0] }], ops: [op] };
  });
}

const clean = (s, max = 64) => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

function buildPiece(el, m, st, ctx) {
  const slot = String(el.a['data-piece'] || '').trim().toLowerCase();
  const spec = OUTFIT_SLOTS[slot];
  if (!spec) { ctx.problems.push(`"${clean(slot) || 'a piece'}" is not a kind of clothing. Use one of: ${Object.keys(OUTFIT_SLOTS).join(', ')}.`); return null; }
  const name = clean(el.a['data-name']) || spec.label;
  const drawn = new Map();
  const find = (e, M, up, depth) => {
    const s = styleOf(e, ctx.css, up); const K = mul(M, matrixOf(s.transform || e.a.transform));
    for (const k of e.kids) {
      const part = String(k.a['data-part'] || '').trim().toLowerCase();
      if (part) {
        if (!spec.parts[part]) { ctx.problems.push(`${name}: "${clean(part)}" is not a part of a ${slot}. Its parts: ${Object.keys(spec.parts).join(', ')}.`); continue; }
        const list = drawn.get(part) || []; collect(k, K, s, ctx, list); if (list.length) drawn.set(part, list);
      } else if (k.tag === 'g' && depth < 6) find(k, K, s, depth + 1);
      else if (SHAPES.has(k.tag)) ctx.notes.add(`${name}: shapes outside a data-part group are left out.`);
    }
  };
  find(el, m, st, 0);
  if (!drawn.size) { ctx.problems.push(`${name}: nothing is drawn in it. Put its shapes in groups with data-part, such as ${Object.keys(spec.parts)[0]}.`); return null; }
  const parts = {}; const shapes = {}; const count = { n: 0 }; const made = [];
  const all = new Map(drawn);
  const make = (part, seen = 0) => {
    if (all.has(part)) return all.get(part);
    const from = spec.parts[part]?.from;
    const list = from && seen < 4 ? make(from, seen + 1) : null;
    if (!list) return null;
    // A far part is the near one in the far limb's own place, moved as Glitch's own pairs are.
    const [near, far] = /-far$/.test(part) ? [from, part].map((n) => (GUIDE_PARTS[slot === 'shoes' && drawn.has('boot') ? 'boots' : slot] || {})[spec.parts[n].p]) : [];
    const at0 = near && far ? mul(far.m, mul([1, 0, 0, 1, ...(FAR_SHIFT[from] || [0, 0])], inv(near.m))) : placeFrom(from, part, spec.parts[part].mirror === true, spec.parts[part].squash);
    const got = remade(list, at0, spec.parts[part].dim || 1);
    all.set(part, got); made.push(part);
    return got;
  };
  const boots = slot === 'shoes' && drawn.has('boot');
  for (const [part, p] of Object.entries(spec.parts)) {
    const list = make(part);
    if (!list) continue;
    const place = (slot === 'shoes' && boots ? GUIDE_PARTS.boots : GUIDE_PARTS[slot])?.[p.p] || GUIDE_PARTS[slot]?.[p.p];
    if (!place) continue;
    const box = boxOf(list); const mid = GUIDE_VIEW[0] / 2;
    if (drawn.has(part) && ((box[0] + box[2]) / 2 < mid) !== (place.v === 'side')) ctx.problems.push(`${name}: ${part} belongs on the ${place.v === 'side' ? 'left figure (seen from the side)' : 'right figure (seen from the back)'}.`);
    parts[p.p] = { frames: 0, variants: [partOps(list, place.m, shapes, count)] };
  }
  if (count.n > MAX_NUMBERS) { ctx.problems.push(`${name} has too much detail (${count.n} numbers, at most ${MAX_NUMBERS}). Use fewer, larger shapes.`); return null; }
  const piece = { kind: 'drawn', name, slot, parts, shapes, made };
  if (slot === 'hat') {
    // Hair: "hide" (a helmet, a hood), or "below <y>": it shows under that line on the drawing (a hat with a brim).
    const hair = String(el.a['data-hair'] || 'hide').toLowerCase(); const y = nums(hair)[0];
    if (/show|below/.test(hair)) {
      piece.hair = true;
      if (Number.isFinite(y)) for (const [mask, part, x0] of [['sideHatHairMask', 'sideHat', 0], ['backHatHairMask', 'backHat', GUIDE_VIEW[0] / 2]]) {
        const cut = [['M', x0 - 400, y], ['L', x0 + 1400, y], ['L', x0 + 1400, 2200], ['L', x0 - 400, 2200], ['Z']];
        parts[mask] = { frames: 0, variants: [partOps([{ cmds: cut, f: [0, 0, 0, 1], s: null, r: null, clip: null }], GUIDE_PARTS.hat[part].m, shapes, { n: 0 })] };
      }
    }
  }
  if (boots) piece.boots = true;
  // A dress or skirt whose cloth moves with each step, as Tiny Speck's do (js/skirt-sway.js).
  const sway = String(el.a['data-sway'] || '').trim().toLowerCase();
  if (sway && (slot === 'dress' || slot === 'skirt')) { if (SWAY_KINDS.includes(sway)) piece.sway = sway; else ctx.notes.add(`${name}: data-sway is one of ${SWAY_KINDS.join(', ')}.`); }
  return piece;
}

/**
 * Reads an outfit drawing: { ok, name, pieces, problems, notes }. problems are what the drawer must fix (a
 * misspelt part, an empty piece); notes are what was left out or filled in. Pieces that read are kept even when
 * others do not, so a sandbox shows what it can.
 */
export function readOutfit(input) {
  const text = String(input || '');
  const found = text.match(/<svg[\s\S]*<\/svg>/i);
  const fail = (why) => ({ ok: false, name: '', pieces: [], problems: [why], notes: [] });
  if (!found) return fail('There is no <svg> in that.');
  if (found[0].length > OUTFIT_MAX_BYTES) return fail(`The drawing is too big (${Math.round(found[0].length / 1000)} KB, at most ${OUTFIT_MAX_BYTES / 1000} KB).`);
  let root;
  try { root = parseXml(found[0]).kids.find((k) => k.tag === 'svg'); } catch (err) { return fail(err.message); }
  if (!root) return fail('There is no <svg> in that.');
  const ctx = { ...defsOf(root), notes: new Set(), problems: [] };
  const vb = nums(root.a.viewBox);
  if (vb.length !== 4 || Math.abs(vb[2] / vb[3] - GUIDE_VIEW[0] / GUIDE_VIEW[1]) > 0.02) return fail(`Draw on the guide: the svg needs viewBox="0 0 ${GUIDE_VIEW.join(' ')}".`);
  const k = GUIDE_VIEW[0] / vb[2];
  const M = [k, 0, 0, k, -vb[0] * k, -vb[1] * k];
  const pieces = [];
  const find = (el, m, up, depth) => {
    const st = styleOf(el, ctx.css, up); const K = mul(m, matrixOf(st.transform || (el.tag === 'svg' ? '' : el.a.transform)));
    for (const c of el.kids) {
      if (c.a['data-piece'] !== undefined) { if (pieces.length < OUTFIT_MAX_PIECES) { const p = buildPiece(c, K, st, ctx); if (p) pieces.push(p); } } else if (c.tag === 'g' && depth < 6) find(c, K, st, depth + 1);
    }
  };
  find(root, M, null, 0);
  if (!pieces.length && !ctx.problems.length) ctx.problems.push('No clothes were found. Each one is a group with data-piece, such as <g data-piece="shirt">.');
  const slots = new Set();
  for (const p of pieces) { if (slots.has(p.slot)) ctx.problems.push(`There are two pieces for ${p.slot}; only one can be worn.`); slots.add(p.slot); }
  return { ok: pieces.length > 0, name: clean(root.a['data-name']) || (pieces.length === 1 ? pieces[0].name : 'My outfit'), pieces, problems: ctx.problems, notes: [...ctx.notes] };
}

// ---------------------------------------------------------------------------
// Kept designs, and wearing them
// ---------------------------------------------------------------------------

const D = /^[MLCQZ0-9 .e+-]*$/;
const fin = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
const okColour = (c) => fin(c, 4);
const okFill = (f) => f === undefined || okColour(f) || ((f?.t === 'l' || f?.t === 'r') && fin(f.m, 6) && Array.isArray(f.st) && f.st.length > 0 && f.st.length <= 16 && f.st.every((s) => fin(s, 5)));
const okOp = (o, shapes) => (o?.clip ? o.clip.length <= 4 && o.clip.every((c) => shapes[c.s] && fin(c.m, 6)) && Array.isArray(o.ops) && o.ops.every((q) => !q.clip && okOp(q, shapes)) : Boolean(shapes[o?.s]) && fin(o.m, 6));

/** A kept drawn piece (closet, .json packs), checked number by number. Null when it is not one. */
export function normalizeDrawnRecord(raw) {
  if (!raw || raw.kind !== 'drawn' || !OUTFIT_SLOTS[raw.slot] || !raw.parts || !raw.shapes) return null;
  const shapes = {};
  for (const [id, s] of Object.entries(raw.shapes)) {
    if (!/^\d{1,5}$/.test(id) || !fin(s?.b, 4) || !Array.isArray(s.p)) return null;
    const p = [];
    for (const q of s.p) {
      if (typeof q?.d !== 'string' || !D.test(q.d) || !okFill(q.f)) return null;
      const o = { d: q.d };
      if (q.f) o.f = Array.isArray(q.f) ? q.f.slice() : { t: q.f.t, m: q.f.m.slice(), st: q.f.st.map((x) => x.slice()) };
      if (q.s) { if (!Number.isFinite(q.s.w) || !okColour(q.s.c)) return null; o.s = { w: q.s.w, c: q.s.c.slice(), cap: ['round', 'square', 'none'].includes(q.s.cap) ? q.s.cap : 'none', join: ['round', 'bevel', 'miter'].includes(q.s.join) ? q.s.join : 'round' }; }
      if (q.r === 'evenodd') o.r = 'evenodd';
      p.push(o);
    }
    shapes[id] = { b: s.b.slice(), p };
  }
  const known = new Set([...Object.values(OUTFIT_SLOTS[raw.slot].parts).map((p) => p.p), ...(raw.slot === 'hat' ? ['sideHatHairMask', 'backHatHairMask'] : [])]);
  const parts = {};
  for (const [name, part] of Object.entries(raw.parts)) {
    const ops = part?.variants?.[0];
    if (!known.has(name) || !Array.isArray(ops) || !ops.every((o) => okOp(o, shapes))) return null;
    parts[name] = { frames: 0, variants: [ops.map((o) => (o.clip ? { clip: o.clip.map((c) => ({ s: c.s, m: c.m.slice() })), ops: o.ops.map((q) => ({ s: q.s, m: q.m.slice() })) } : { s: o.s, m: o.m.slice() }))] };
  }
  if (!Object.keys(parts).length) return null;
  return {
    kind: 'drawn',
    id: String(raw.id || `d_${Date.now().toString(36)}`).replace(/[^a-z0-9_-]/gi, '_').slice(0, 48),
    name: clean(raw.name) || OUTFIT_SLOTS[raw.slot].label,
    slot: raw.slot,
    ...(raw.outfit ? { outfit: clean(raw.outfit) } : {}),
    parts,
    shapes,
    ...(raw.hair ? { hair: true } : {}),
    ...(raw.boots ? { boots: true } : {}),
    ...(SWAY_KINDS.includes(raw.sway) ? { sway: raw.sway } : {}),
    worn: Boolean(raw.worn),
    createdAt: Number(raw.createdAt) || Date.now(),
  };
}

/** A drawn piece as the sandbox wears one (js/clothing-sandbox.js applyCustomArticlesToLook). */
export function drawnArticle(rec) {
  const { parts, shapes } = swayParts(rec.parts, rec.shapes, rec.sway);
  // The rig picks the boot containers by name (avatar-rig.js isBoot).
  const name = `sandbox_${rec.slot}_${rec.boots ? 'boot_' : ''}${String(rec.id || 'drawn').replace(/[^a-z0-9_-]/gi, '_').replace(/boot|ball/gi, 'shoe')}`;
  return {
    name,
    type: rec.slot,
    data: { name, type: rec.slot, custom: true, idleMerged: true, parts, shapes, bitmaps: {} },
    source: { shapes, bitmaps: new Map() },
    // `as`: a drawn vest shows the sleeves under it, as Glitch's own does (avatar-rig.js COATS_THAT_ALLOW_SLEEVES).
    outfitEntry: { name, drawn: true, ...(rec.slot === 'coat' && !rec.parts.coatSleeveUpperClose ? { as: 'Fisherman_vest' } : {}), colors: {}, parts: Object.keys(rec.parts), ...(rec.slot === 'hat' ? { allowsHair: rec.hair === true } : {}) },
    clears: OUTFIT_SLOTS[rec.slot].clears,
  };
}
