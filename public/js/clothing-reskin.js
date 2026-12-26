/**
 * Clothing Sandbox "Start from a real piece" (#1683, Austin's pick 1, 2026-12-21): a player's design built
 * on a real Glitch garment instead of one flat picture squeezed into a box. The piece keeps everything that
 * makes it look like Glitch clothing (its 3/4 side shapes, its sleeves and legs on the arm and leg bones, its
 * back view, its hat-and-hair rule) and the player changes what it is made of: a colour for any of its
 * colour groups, or their own picture (an AI pattern, a drawing) as the fabric of one group.
 *
 * Real articles are grey shapes tinted per colour group at draw time (avatar-rig.js colorMatrixFor); a
 * group's grey tones are its shading. Here a changed group is baked: each grey tone v becomes the chosen
 * colour (or the picture) darkened or lightened by v against the group's main tone, so the folds, shadows
 * and highlights stay where Tiny Speck drew them. Pure data in, data out (canvases only for the picture).
 */

import { applyCM, colorMatrixFor } from './avatar-rig.js?v=c3559f28';

/** The slots a real piece can come from, in the order the sandbox lists them. */
export const RESKIN_SLOTS = Object.freeze([
  Object.freeze({ id: 'dress', label: 'Dress', clears: Object.freeze(['skirt', 'shirt', 'pants']) }),
  Object.freeze({ id: 'shirt', label: 'Shirt', clears: Object.freeze(['dress']) }),
  Object.freeze({ id: 'coat', label: 'Coat', clears: Object.freeze([]) }),
  Object.freeze({ id: 'skirt', label: 'Skirt', clears: Object.freeze(['dress']) }),
  Object.freeze({ id: 'pants', label: 'Pants', clears: Object.freeze(['dress']) }),
  Object.freeze({ id: 'shoes', label: 'Shoes', clears: Object.freeze([]) }),
  Object.freeze({ id: 'hat', label: 'Hat', clears: Object.freeze([]) }),
  Object.freeze({ id: 'glasses', label: 'Glasses', clears: Object.freeze([]) }), // ours, not Glitch's (#1741, #1758)
  Object.freeze({ id: 'bracelet', label: 'Bracelet', clears: Object.freeze([]) }), // Glitch drew it and never let anyone wear it (I325)
]);
const SLOT_BY_ID = Object.fromEntries(RESKIN_SLOTS.map((s) => [s.id, s]));
export const reskinSlot = (id) => SLOT_BY_ID[id] || null;

export const PATTERN_MODES = Object.freeze(['repeat', 'stretch']);
export const PATTERN_SCALE_MIN = 0.25;
export const PATTERN_SCALE_MAX = 4;
/** Rig units one repeat of the picture spans at scale 1 (the torso is about 24 wide). */
export const PATTERN_TILE_UNITS = 14;
/** Shown for a group while its colour row is hovered, so players can see which part it is. */
export const HIGHLIGHT_HEX = 'ff2d95';
/** The picture's longest side, as kept and as drawn (repeat tiles are smaller). */
export const PATTERN_MAX_PX = 512;
const PATTERN_TILE_MAX_PX = 256;
/** Tone steps the picture is shaded at (a canvas each). */
const TONE_STEP = 0.06;
const PATTERN_BITMAP_BASE = 1000;
/** Hats keep these shapes as the hair mask: never recoloured. */
const MASK_PART = /HairMask$/;

const HEX = /^[0-9a-f]{6}$/i;
export const cleanHex = (v) => {
  const s = String(v || '').replace(/^#/, '').trim();
  return HEX.test(s) ? s.toLowerCase() : null;
};
export const hexToRgb = (hex) => {
  const n = parseInt(cleanHex(hex) || '000000', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const rgbToHex = (c) => c.slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const luma = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

/**
 * A colour at a tone: k is the tone against the group's main tone (1 = the main tone itself). Below 1 it
 * darkens; above 1 it moves toward white as far as the brightest grey (255) is above the main tone.
 */
export function shadeRgb(rgb, k, v0 = 200) {
  if (!(k > 0)) return [0, 0, 0];
  if (k <= 1) return rgb.map((v) => v * k);
  const top = Math.max(1.0001, 255 / Math.max(1, v0));
  const t = Math.min(1, (k - 1) / (top - 1));
  return rgb.map((v) => v + (255 - v) * t);
}

const isSolid = (f) => Array.isArray(f);
const isGradient = (f) => f && !Array.isArray(f) && (f.t === 'l' || f.t === 'r');

/** Every drawn op (one shape placement) of a part's variants, nested groups included; masks (clip) skipped. */
function eachLeaf(ops, fn) {
  for (const op of ops || []) {
    if (op.ops) eachLeaf(op.ops, fn);
    if (op.s !== undefined && !op.clip) fn(op);
  }
}

/**
 * Per colour group of an article: how many paths it has, its main tone (the most common opaque grey) and
 * the area its shapes cover (first frames). Groups are listed largest first: the first is the main colour.
 */
export function groupStats(data) {
  const stats = new Map();
  for (const [partName, part] of Object.entries(data?.parts || {})) {
    if (MASK_PART.test(partName)) continue;
    (part.variants || []).forEach((v, vi) => {
      eachLeaf(v, (op) => {
        const shape = data.shapes?.[op.s];
        if (!shape) return;
        const m = op.m || [1, 0, 0, 1, 0, 0];
        const b = shape.b || [0, 0, 0, 0];
        const area = vi === 0 ? Math.abs(m[0] * m[3] - m[1] * m[2]) * Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]) : 0;
        for (const g of op.g || []) {
          if (!stats.has(g)) stats.set(g, { group: g, paths: 0, area: 0, tones: new Map() });
          const st = stats.get(g);
          st.area += area;
          for (const p of shape.p || []) {
            st.paths++;
            if (isSolid(p.f) && p.f[3] >= 0.95) {
              const t = Math.round(luma(p.f));
              st.tones.set(t, (st.tones.get(t) || 0) + 1);
            }
          }
        }
      });
    });
  }
  const out = [];
  for (const st of stats.values()) {
    let v0 = 0;
    let best = -1;
    for (const [t, n] of st.tones) if (n > best || (n === best && t > v0)) { best = n; v0 = t; }
    out.push({ group: st.group, paths: st.paths, area: Math.round(st.area), v0: v0 || 200 });
  }
  return out.sort((a, b) => b.area - a.area || b.paths - a.paths || a.group.localeCompare(b.group, 'en', { numeric: true }));
}

/** What a group looks like in a colourway (its main tone through the colourway's filter), as hex. */
export function colorwayHex(color, v0 = 200) {
  const cm = colorMatrixFor(color);
  return rgbToHex(cm ? applyCM(cm, [v0, v0, v0, 1]) : [v0, v0, v0]);
}

/** The colour rows the sandbox shows for a piece: [{ group, label, hex, paths }]. */
export function reskinSwatches(data, colorway = {}) {
  const stats = groupStats(data);
  return stats.map((s, i) => ({
    group: s.group,
    label: i === 0 ? 'Main colour' : `Colour ${i + 1}`,
    hex: colorway[s.group] ? colorwayHex(colorway[s.group], s.v0) : rgbToHex([s.v0, s.v0, s.v0]),
    paths: s.paths,
    v0: s.v0,
  }));
}

/** [a, b, c, d, e, f] matrices: mul(A, B) applies B first. */
const mul = (A, B) => [
  A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1],
  A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3],
  A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5],
];
function inv(m) {
  const det = m[0] * m[3] - m[1] * m[2];
  if (Math.abs(det) < 1e-12) return [1, 0, 0, 1, 0, 0];
  const a = m[3] / det, b = -m[1] / det, c = -m[2] / det, d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}
const round4 = (m) => m.map((v) => Math.round(v * 10000) / 10000);

function boundsOf(m, b) {
  const xs = [];
  const ys = [];
  for (const [x, y] of [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]) {
    xs.push(m[0] * x + m[2] * y + m[4]);
    ys.push(m[1] * x + m[3] * y + m[5]);
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** A part's own bounds (its first variant's shapes of one group), in the part's space. */
function partBounds(data, part, group) {
  let b = null;
  eachLeaf(part.variants?.[0], (op) => {
    if (group && !(op.g || []).includes(group)) return;
    const shape = data.shapes?.[op.s];
    if (!shape?.b) return;
    const ob = boundsOf(op.m || [1, 0, 0, 1, 0, 0], shape.b);
    b = b ? [Math.min(b[0], ob[0]), Math.min(b[1], ob[1]), Math.max(b[2], ob[2]), Math.max(b[3], ob[3])] : ob;
  });
  return b;
}

/** Sleeves, legs and feet take the picture as fabric even in stretch mode (a picture across an arm reads as noise). */
const LIMB_PART = /Sleeve|Leg|shoe|Shoe|boot|Boot/;

/**
 * Picture space to part space for one part: repeat tiles PATTERN_TILE_UNITS * scale wide; stretch covers
 * the part's bounds with the whole picture (body pieces) at that piece's density elsewhere.
 */
export function patternPartMatrix({ mode, scale, w, h, bounds, density }) {
  const s = Math.max(PATTERN_SCALE_MIN, Math.min(PATTERN_SCALE_MAX, Number(scale) || 1));
  if (mode === 'stretch' && bounds) {
    const bw = Math.max(1, bounds[2] - bounds[0]);
    const bh = Math.max(1, bounds[3] - bounds[1]);
    const k = Math.max(bw / w, bh / h) * s;
    const cx = (bounds[0] + bounds[2]) / 2;
    const cy = (bounds[1] + bounds[3]) / 2;
    return [k, 0, 0, k, cx - (k * w) / 2, cy - (k * h) / 2];
  }
  const k = density ? density * s : (PATTERN_TILE_UNITS * s) / Math.max(1, w);
  return [k, 0, 0, k, 0, 0];
}

const toneKey = (k) => Math.max(TONE_STEP, Math.round(k / TONE_STEP) * TONE_STEP).toFixed(2);

function hashText(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** The average colour of a picture (its opaque pixels), as [r, g, b]. */
export function averageRgb(pixels) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const a = pixels[i + 3];
    if (a < 128) continue;
    r += pixels[i]; g += pixels[i + 1]; b += pixels[i + 2]; n++;
  }
  return n ? [r / n, g / n, b / n] : [200, 200, 200];
}

/**
 * The garment as a sandbox custom article ({ name, type, data, source, outfitEntry }, as buildCustomArticle
 * in clothing-sandbox.js gives, for prepareLook's customArticles).
 *
 * base: { type, name, data (idle frames merged; not changed), bitmaps: Map<id, image>, colorway: { color_N: filter } }
 * colors: { color_N: 'rrggbb' } groups given a colour of their own (the rest keep the colourway)
 * pattern: null or { group, mode, scale, rev, canvas (the picture), tones: (k, v0) => canvas (shaded copy), avg: [r,g,b] }
 * highlight: a group drawn in HIGHLIGHT_HEX (the colour row being pointed at)
 */
export function buildReskinArticle({ base, colors = {}, pattern = null, highlight = null } = {}) {
  if (!base?.data?.parts || !base?.name || !reskinSlot(base.type)) throw new Error('buildReskinArticle needs a real piece');
  const data = base.data;
  const stats = new Map(groupStats(data).map((s) => [s.group, s]));
  const pat = pattern && stats.has(pattern.group) && pattern.canvas ? pattern : null;
  const own = {};
  for (const [g, hex] of Object.entries(colors || {})) if (stats.has(g) && cleanHex(hex)) own[g] = cleanHex(hex);
  const baked = new Set(Object.keys(own));
  if (pat) baked.add(pat.group);
  if (highlight && stats.has(highlight)) baked.add(highlight);

  const rgbOf = (g) => {
    if (g === highlight) return hexToRgb(HIGHLIGHT_HEX);
    if (own[g]) return hexToRgb(own[g]);
    if (pat && g === pat.group) return pat.avg || [200, 200, 200];
    return [200, 200, 200];
  };

  // Picture tones: one shaded copy of the picture per tone step it is drawn at.
  const toneIds = new Map();
  const bitmaps = new Map(base.bitmaps || []);
  const toneBitmap = (k, v0) => {
    const key = toneKey(k);
    if (!toneIds.has(key)) {
      const id = PATTERN_BITMAP_BASE + toneIds.size;
      toneIds.set(key, id);
      bitmaps.set(id, pat.tones ? pat.tones(Number(key), v0) : pat.canvas);
    }
    return toneIds.get(key);
  };

  // Picture density: the main body part's stretch, so sleeves match it.
  let density = null;
  const partMatrices = new Map();
  if (pat) {
    const w = pat.canvas.width;
    const h = pat.canvas.height;
    let mainArea = -1;
    for (const [name, part] of Object.entries(data.parts)) {
      if (MASK_PART.test(name) || LIMB_PART.test(name)) continue;
      const b = partBounds(data, part, pat.group);
      if (!b) continue;
      const area = (b[2] - b[0]) * (b[3] - b[1]);
      if (area > mainArea) {
        mainArea = area;
        density = pat.mode === 'stretch' ? patternPartMatrix({ mode: 'stretch', scale: 1, w, h, bounds: b })[0] : null;
      }
    }
    for (const [name, part] of Object.entries(data.parts)) {
      if (MASK_PART.test(name)) continue;
      const limb = LIMB_PART.test(name);
      const bounds = pat.mode === 'stretch' && !limb ? partBounds(data, part, pat.group) : null;
      partMatrices.set(name, patternPartMatrix({ mode: bounds ? 'stretch' : 'repeat', scale: pat.scale, w, h, bounds, density }));
    }
  }

  const shapes = { ...data.shapes };
  let nextId = Math.max(0, ...Object.keys(shapes).map(Number).filter(Number.isFinite)) + 1;

  // A tone's shading as players saw it: the grey through the group's colourway (contrast and brightness
  // included), against the main tone's. Without a colourway the grey itself.
  const toneOf = new Map();
  for (const [g, st] of stats) {
    const cm = colorMatrixFor(base.colorway?.[g]);
    const seen = (t) => luma(cm ? applyCM(cm, [t, t, t, 1]) : [t, t, t]);
    const ref = Math.max(1, seen(st.v0));
    toneOf.set(g, { ref, k: (t) => seen(t) / ref });
  }
  const shadeFill = (f, rgb, tone) => {
    if (isSolid(f)) return [...shadeRgb(rgb, tone.k(luma(f)), tone.ref), f[3]];
    if (isGradient(f)) return { ...f, st: f.st.map((s) => [s[0], ...shadeRgb(rgb, tone.k(luma([s[1], s[2], s[3]])), tone.ref), s[4]]) };
    return f;
  };

  const rewriteLeaf = (op, partName) => {
    const g = (op.g || []).find((x) => baked.has(x));
    const shape = g ? data.shapes[op.s] : null;
    if (!shape) return [op];
    const tone = toneOf.get(g);
    const rgb = rgbOf(g);
    const usePattern = pat && g === pat.group && g !== highlight;
    const fm = usePattern ? round4(mul(inv(op.m || [1, 0, 0, 1, 0, 0]), partMatrices.get(partName) || [1, 0, 0, 1, 0, 0])) : null;
    const runs = [];
    for (const p of shape.p || []) {
      let kind = 'bake';
      let np = p;
      if (p.f && !isSolid(p.f) && !isGradient(p.f)) kind = 'keep';
      else if (usePattern && isSolid(p.f) && p.f[3] >= 0.95) {
        kind = 'bake';
        np = { ...p, f: { t: 'b', id: toneBitmap(tone.k(luma(p.f)), tone.ref), m: fm, repeat: true } };
      } else {
        np = { ...p, f: p.f ? shadeFill(p.f, rgb, tone) : p.f };
        if (p.s?.c) np.s = { ...p.s, c: [...shadeRgb(rgb, tone.k(luma(p.s.c)), tone.ref), p.s.c[3]] };
      }
      const last = runs[runs.length - 1];
      if (last && last.kind === kind) last.p.push(np);
      else runs.push({ kind, p: [np] });
    }
    return runs.map((run) => {
      const id = String(nextId++);
      shapes[id] = { ...shape, p: run.p };
      const out = { ...op, s: Number(id) };
      if (run.kind === 'bake') out.g = (op.g || []).filter((x) => x !== g);
      return out;
    });
  };

  const rewrite = (ops, partName) => {
    const out = [];
    for (const op of ops || []) {
      if (op.ops) out.push({ ...op, ops: rewrite(op.ops, partName) });
      else if (op.s !== undefined && !op.clip) out.push(...rewriteLeaf(op, partName));
      else out.push(op);
    }
    return out;
  };

  const parts = {};
  for (const [name, part] of Object.entries(data.parts)) {
    parts[name] = MASK_PART.test(name) || !baked.size ? part : { ...part, variants: part.variants.map((v) => rewrite(v, name)) };
  }

  // The name changes only when the shapes change (paths are cached by name and shape id), never per colour.
  const sig = hashText(JSON.stringify([[...baked].sort(), pat ? [pat.group, pat.rev || 0] : null, highlight || null]));
  const name = `sandbox_${base.type}_${base.name}_${sig}`;
  const outfitColors = {};
  for (const [g, c] of Object.entries(base.colorway || {})) outfitColors[g] = c;
  return {
    name,
    type: base.type,
    data: { name, type: base.type, custom: true, idleMerged: true, parts, shapes, bitmaps: {} },
    source: { shapes, bitmaps },
    // `as`: the piece the rig's rules read (which hairs a hat allows, boots, coats that keep sleeves).
    outfitEntry: { name, as: base.name, colors: outfitColors },
    clears: reskinSlot(base.type).clears,
  };
}

/* ------------------------------------------------------------------ */
/* Saved designs                                                       */
/* ------------------------------------------------------------------ */

const SAFE_PNG = /^data:image\/(?:png|webp|jpeg);base64,[a-z0-9+/=]+$/i;

/** A saved real-piece design, cleaned (closet and .json packs). Null when it is not one. */
export function normalizeReskinRecord(raw) {
  if (!raw || raw.kind !== 'reskin' || !reskinSlot(raw.slot)) return null;
  const base = String(raw.base || '');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(base)) return null;
  const colors = {};
  for (const [g, hex] of Object.entries(raw.colors || {})) {
    if (/^color_\d{1,2}$/.test(g) && cleanHex(hex)) colors[g] = cleanHex(hex);
  }
  let pattern = null;
  const p = raw.pattern;
  if (p && typeof p.dataUrl === 'string' && p.dataUrl.length <= 1_500_000 && SAFE_PNG.test(p.dataUrl) && /^color_\d{1,2}$/.test(p.group || '')) {
    const scale = Number(p.scale);
    pattern = {
      dataUrl: p.dataUrl,
      group: p.group,
      mode: PATTERN_MODES.includes(p.mode) ? p.mode : 'repeat',
      scale: Number.isFinite(scale) ? Math.max(PATTERN_SCALE_MIN, Math.min(PATTERN_SCALE_MAX, scale)) : 1,
    };
  }
  const variant = Math.max(0, Math.min(40, Math.trunc(Number(raw.variant) || 0)));
  return {
    kind: 'reskin',
    id: String(raw.id || `r_${Date.now().toString(36)}`).replace(/[^a-z0-9_-]/gi, '_').slice(0, 48),
    name: String(raw.name || 'My design').trim().slice(0, 64) || 'My design',
    slot: raw.slot,
    base,
    variant,
    colors,
    pattern,
    worn: Boolean(raw.worn),
    createdAt: Number(raw.createdAt) || Date.now(),
  };
}

/** The AI prompt for a picture to use as fabric. */
export function buildPatternPrompt(idea = '') {
  const what = String(idea || '').trim() || 'a cosy knitted fabric with small cream flecks';
  return [
    'Make one square image of a seamless, tileable fabric pattern for a cartoon game character\'s clothes.',
    `Fabric: ${what}.`,
    'Fill the whole square edge to edge with the pattern: no garment shape, no character, no background, no border, no text.',
    'Flat, bright cartoon colours with simple shapes, the whimsical hand-drawn look of the game Glitch. No photographic texture and no strong shadows: the game adds its own shading.',
    'The left edge must continue into the right edge and the top into the bottom, so it repeats without seams.',
  ].join('\n');
}

/** Where a picture's pixels are kept and drawn: longest side PATTERN_MAX_PX (stretch) or the tile size (repeat). */
export function patternDrawSize(w, h, mode) {
  const max = mode === 'stretch' ? PATTERN_MAX_PX : PATTERN_TILE_MAX_PX;
  const k = Math.min(1, max / Math.max(1, w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/**
 * The sandbox's one-click samples, each a real Glitch piece in new colours (two with a fabric picture), so the
 * first thing a player sees looks like the game's own clothes (#1683: the drawn samples did not).
 */
export const RESKIN_SAMPLES = Object.freeze([
  Object.freeze({
    kind: 'reskin',
    id: 'sample_cocktail_dress',
    name: 'Midnight Cocktail Dress',
    slot: 'dress',
    base: 'dinner_dress',
    colors: Object.freeze({ color_1: '2a2452', color_2: 'e3b54a' }),
    pattern: Object.freeze({
      group: 'color_1',
      mode: 'repeat',
      scale: 0.9,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="128" height="128"><rect width="64" height="64" fill="#2a2452"/><g fill="#f2cf6b"><circle cx="10" cy="12" r="1.6"/><circle cx="40" cy="8" r="1.1"/><circle cx="26" cy="34" r="1.8"/><circle cx="54" cy="30" r="1.2"/><circle cx="12" cy="52" r="1.1"/><circle cx="44" cy="50" r="1.7"/></g><path d="M40 22l1.2 2.6 2.8.4-2 2 .5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-2 2.8-.4z" fill="#ffe7a0"/></svg>',
    }),
  }),
  Object.freeze({
    kind: 'reskin',
    id: 'sample_berry_cap',
    name: 'Groddle Berry Cap',
    slot: 'hat',
    base: 'flat_cap',
    colors: Object.freeze({ color_1: '8c3061' }),
    pattern: null,
  }),
  Object.freeze({
    kind: 'reskin',
    id: 'sample_cloudberry_cardigan',
    name: 'Cloudberry Cardigan',
    slot: 'coat',
    base: 'plain_cardigan',
    colors: Object.freeze({ color_1: 'c9643b', color_2: 'f5e3c3', color_3: '6b341c', color_4: '6b341c', color_5: '6b341c', color_6: '6b341c', color_7: '6b341c' }),
    pattern: Object.freeze({
      group: 'color_1',
      mode: 'repeat',
      scale: 0.6,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="96" height="96"><rect width="32" height="32" fill="#c9643b"/><path d="M2 4l6 6 6-6M18 4l6 6 6-6M2 20l6 6 6-6M18 20l6 6 6-6" fill="none" stroke="#b3532d" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    }),
  }),
]);
