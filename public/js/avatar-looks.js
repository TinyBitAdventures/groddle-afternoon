/**
 * Vector avatar looks: the saved appearance (js/character-builder.js,
 * bodyStyle 'vector') as article names, real GSJS colourways and palette
 * colours, resolved against assets/avatar/catalog.json into the look the
 * compositor draws (js/avatar-compositor.js).
 *
 * Saved shape (all optional; missing parts fall back to the catalog default):
 *   outfit:  { eyes, mouth, nose, ears, lines, hair, hat, glasses, bracelet, shirt, coat, dress, pants, skirt, shoes } -> article name | 'none'
 *   variant: { [type]: index into the article's GSJS colourways }
 *   tint:    { [type]: 'rrggbb' }  custom color_1 (overrides the colourway's)
 *   skinColor / hairColor: GSJS data_avatar_colors id, or skinTint / hairTint 'rrggbb'
 *   face:    { eye_scale, eye_dist, eye_height, ... } (AvatarConfig numbers)
 */

import { applyCM, colorMatrixFor } from './avatar-rig.js?v=c3559f28';

/** Article types the builder offers, in tab order. */
export const LOOK_TYPES = Object.freeze(['hair', 'hat', 'glasses', 'bracelet', 'eyes', 'mouth', 'nose', 'ears', 'lines', 'shirt', 'coat', 'dress', 'pants', 'skirt', 'shoes']);
/** Types a look may leave empty. */
export const OPTIONAL_TYPES = Object.freeze(['hat', 'glasses', 'bracelet', 'coat', 'dress', 'skirt', 'hair', 'shirt', 'pants', 'shoes', 'nose', 'ears', 'lines']);

/**
 * The face sliders: Vanity's groups and order (glitch-client DimsPane.as 35-48), their labels
 * (VanityModel.as dims_name_map) and the 2012 client's ranges (the game page's ava_settings,
 * 2012-04-27). Heights and widths were whole pixels there ("int"), scales a number. `def` is the
 * rig's value for a look that never set one (js/avatar-rig.js faceNumbers).
 */
export const FACE_DIMS = Object.freeze([
  { part: 'eyes', label: 'Eyes', settings: [
    { key: 'eye_scale', label: 'Size', min: 0.65, max: 1.2, step: 0.01, def: 1 },
    { key: 'eye_height', label: 'Height', min: -5, max: 5, step: 1, def: 0 },
    { key: 'eye_dist', label: 'Width', min: -3, max: 2, step: 1, def: 0 },
  ] },
  { part: 'nose', label: 'Nose', settings: [
    { key: 'nose_scale', label: 'Size', min: 0.65, max: 1.45, step: 0.01, def: 1 },
    { key: 'nose_height', label: 'Height', min: -5, max: 6, step: 1, def: 0 },
  ] },
  { part: 'mouth', label: 'Mouth', settings: [
    { key: 'mouth_scale', label: 'Size', min: 0.75, max: 1.45, step: 0.01, def: 1 },
    { key: 'mouth_height', label: 'Height', min: -3, max: 4, step: 1, def: 0 },
  ] },
  { part: 'ears', label: 'Ears', settings: [
    { key: 'ears_scale', label: 'Size', min: 0.6, max: 1.2, step: 0.01, def: 1 },
    { key: 'ears_height', label: 'Height', min: -4, max: 1, step: 1, def: 0 },
  ] },
].map((g) => Object.freeze({ ...g, settings: Object.freeze(g.settings.map((d) => Object.freeze(d))) })));
const FACE_DIM_BY_KEY = new Map(FACE_DIMS.flatMap((g) => g.settings.map((d) => [d.key, d])));

const HEX = /^[0-9a-f]{6}$/i;
export const cleanHex = (v) => {
  const s = String(v ?? '').replace(/^#/, '').toLowerCase();
  return HEX.test(s) ? s : null;
};

/** A solid colorize (tintAmount 100) like the palettes use. */
export function tintColor(hex) {
  return { tintColor: hex, tintAmount: '100', brightness: '0', saturation: '0', contrast: '0', alpha: '100' };
}

/**
 * #1510: curated dual-tone greying, salt-and-pepper, and "cinnamon sugar" hair swatches,
 * using Glitch's native base (color_1) and highlight/streak (color_10) channels.
 * Kept outside catalog.palettes.hair with stable IDs >= 1001 so existing saves/codes work
 * unchanged and seeded NPC looks (randomVectorFields) never reshuffle.
 */
export const STREAKED_HAIR_PALETTE = Object.freeze([
  Object.freeze({
    id: 1001,
    label: 'Salt and Pepper',
    color: '3a3a40',
    highlight: 'd8dce2',
    colors: Object.freeze({
      color_1: Object.freeze({ tintColor: '2F2F35', brightness: '-4', saturation: '-10', contrast: '4', tintAmount: '100', alpha: '100' }),
      color_10: Object.freeze({ tintColor: 'D8DCE2', brightness: '24', saturation: '-30', contrast: '25', tintAmount: '100', alpha: '100' }),
    }),
  }),
  Object.freeze({
    id: 1002,
    label: 'Charcoal Frost',
    color: '545963',
    highlight: 'dfe5ee',
    colors: Object.freeze({
      color_1: Object.freeze({ tintColor: '4E525C', brightness: '2', saturation: '-15', contrast: '5', tintAmount: '100', alpha: '100' }),
      color_10: Object.freeze({ tintColor: 'DCE3EE', brightness: '30', saturation: '-20', contrast: '22', tintAmount: '100', alpha: '100' }),
    }),
  }),
  Object.freeze({
    id: 1003,
    label: 'Silver Fox',
    color: '7d838e',
    highlight: 'eef1f6',
    colors: Object.freeze({
      color_1: Object.freeze({ tintColor: '787E8A', brightness: '14', saturation: '-12', contrast: '6', tintAmount: '100', alpha: '100' }),
      color_10: Object.freeze({ tintColor: 'ECF0F6', brightness: '38', saturation: '-10', contrast: '18', tintAmount: '100', alpha: '100' }),
    }),
  }),
  Object.freeze({
    id: 1004,
    label: 'Espresso & Silver',
    color: '4a3529',
    highlight: 'cfcdcb',
    colors: Object.freeze({
      color_1: Object.freeze({ tintColor: '422D22', brightness: '-2', saturation: '-8', contrast: '4', tintAmount: '100', alpha: '100' }),
      color_10: Object.freeze({ tintColor: 'CFCBC8', brightness: '22', saturation: '-40', contrast: '24', tintAmount: '100', alpha: '100' }),
    }),
  }),
  Object.freeze({
    id: 1005,
    label: 'Cinnamon Sugar',
    color: '8c5332',
    highlight: 'e6dfd3',
    colors: Object.freeze({
      color_1: Object.freeze({ tintColor: '8F5330', brightness: '6', saturation: '4', contrast: '4', tintAmount: '100', alpha: '100' }),
      color_10: Object.freeze({ tintColor: 'E6DDD0', brightness: '28', saturation: '-32', contrast: '20', tintAmount: '100', alpha: '100' }),
    }),
  }),
  Object.freeze({
    id: 1006,
    label: 'Chestnut Frost',
    color: '6b4432',
    highlight: 'd6d1cc',
    colors: Object.freeze({
      color_1: Object.freeze({ tintColor: '68402E', brightness: '2', saturation: '-4', contrast: '4', tintAmount: '100', alpha: '100' }),
      color_10: Object.freeze({ tintColor: 'D6D0CA', brightness: '24', saturation: '-40', contrast: '22', tintAmount: '100', alpha: '100' }),
    }),
  }),
  Object.freeze({
    id: 1007,
    label: 'Auburn & Silver',
    color: '8f3f29',
    highlight: 'dfd8d0',
    colors: Object.freeze({
      color_1: Object.freeze({ tintColor: '8F3E27', brightness: '4', saturation: '6', contrast: '5', tintAmount: '100', alpha: '100' }),
      color_10: Object.freeze({ tintColor: 'DFD7CE', brightness: '26', saturation: '-38', contrast: '22', tintAmount: '100', alpha: '100' }),
    }),
  }),
  Object.freeze({
    id: 1008,
    label: 'Honey & Silver',
    color: 'b08b4f',
    highlight: 'ece9e2',
    colors: Object.freeze({
      color_1: Object.freeze({ tintColor: 'AB8549', brightness: '12', saturation: '-4', contrast: '4', tintAmount: '100', alpha: '100' }),
      color_10: Object.freeze({ tintColor: 'ECE8E0', brightness: '34', saturation: '-30', contrast: '18', tintAmount: '100', alpha: '100' }),
    }),
  }),
]);

/**
 * #1637 (flask 2026-12-20): the eight swatches above are all at the silver end ("TOO MUCH grey ... not enough
 * base color"). Each gets two earlier steps, its own hair with a touch of grey and then streaked, so a row runs
 * from "ten years ago" to "ten years from now". The highlight channel (color_10) blends from the hair's own
 * lighter shade, as GSJS hair palettes have it (catalog.json: color_10 a little lighter than color_1, brightness
 * about 17, contrast about 50), toward the swatch's silver. New ids (1009 on): saves that chose 1001 to 1008 keep
 * their look.
 */
export const HAIR_AGE_STEPS = Object.freeze([0.3, 0.6]);
const NATURAL_HIGHLIGHT = Object.freeze({ lighten: 0.18, brightness: 17, saturation: -6, contrast: 50 });

function hexMix(a, b, t) {
  const ch = (h, i) => parseInt(h.slice(i, i + 2), 16);
  return [0, 2, 4].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function ageStep(full, t, id) {
  const base = full.colors.color_1.tintColor;
  const natural = hexMix(base, 'FFFFFF', NATURAL_HIGHLIGHT.lighten);
  const silver = full.colors.color_10;
  const lerp = (from, to) => String(Math.round(from + (Number(to) - from) * t));
  const tint = hexMix(natural, silver.tintColor, t);
  return Object.freeze({
    id,
    label: `${full.label}, ${t < 0.5 ? 'a touch of grey' : 'streaked'}`,
    family: full.id,
    step: t,
    color: full.color,
    highlight: tint.toLowerCase(),
    colors: Object.freeze({
      color_1: full.colors.color_1,
      color_10: Object.freeze({
        tintColor: tint,
        brightness: lerp(NATURAL_HIGHLIGHT.brightness, silver.brightness),
        saturation: lerp(NATURAL_HIGHLIGHT.saturation, silver.saturation),
        contrast: lerp(NATURAL_HIGHLIGHT.contrast, silver.contrast),
        tintAmount: '100',
        alpha: '100',
      }),
    }),
  });
}

/** #1637: every greying swatch, the earlier steps first: [touch, streaked, silver] for each of the eight. */
export const HAIR_AGE_ROWS = Object.freeze(STREAKED_HAIR_PALETTE.map((full, i) => Object.freeze([
  ...HAIR_AGE_STEPS.map((t, k) => ageStep(full, t, 1009 + i * HAIR_AGE_STEPS.length + k)),
  full,
])));
const HAIR_AGE_EARLIER = HAIR_AGE_ROWS.flatMap((row) => row.slice(0, -1));

/** Look up a hair palette entry by numeric id (GSJS catalog first, then curated dual-tone swatches). */
export function hairPaletteEntry(catalog, id) {
  const n = Math.trunc(Number(id));
  if (!Number.isFinite(n) || n <= 0) return null;
  return catalog?.palettes?.hair?.find((p) => p.id === n)
    || STREAKED_HAIR_PALETTE.find((p) => p.id === n)
    || HAIR_AGE_EARLIER.find((p) => p.id === n)
    || null;
}

/** CSS background for a hair palette swatch (dual-tone diagonal chip when `highlight` is present). */
export function hairSwatchBackground(entry) {
  if (!entry) return '#d8d8d8';
  return entry.highlight ? swatchBackground({ main: entry.color, extra: [entry.highlight] }) : `#${entry.color}`;
}

/**
 * catalog.json packs each GSJS colour filter (article colourways, palettes)
 * as one string of these fields joined by spaces (tools/avatar-compositor
 * build.mjs packColors).
 */
export const COLOR_FIELDS = Object.freeze(['tintColor', 'brightness', 'saturation', 'contrast', 'tintAmount', 'alpha']);

function unpackColors(colors) {
  const out = {};
  for (const [k, v] of Object.entries(colors || {})) {
    if (typeof v !== 'string') { out[k] = v; continue; }
    const vals = v.split(' ');
    out[k] = Object.fromEntries(COLOR_FIELDS.map((f, i) => [f, vals[i] ?? '']));
  }
  return out;
}

/** catalog.json as loaded, with its packed colours back as objects. Idempotent (marks the catalog). */
export function expandCatalog(catalog) {
  if (!catalog || catalog.colorsExpanded) return catalog;
  for (const items of Object.values(catalog.types || {})) {
    for (const item of items) for (const v of item.variants || []) v.colors = unpackColors(v.colors);
  }
  for (const list of Object.values(catalog.palettes || {})) for (const p of list) p.colors = unpackColors(p.colors);
  catalog.colorsExpanded = true;
  return catalog;
}

/** Catalog lookup helpers. */
export function catalogItem(catalog, type, name) {
  return catalog?.types?.[type]?.find((i) => i.name === name) || null;
}

/**
 * I1261 (Austin 2026-12-30): articles of Glitch's own that the builder no longer offers to anyone new, by
 * type. The art stays: whoever wears one, or keeps one in a saved outfit, sees no change.
 */
export const NOT_OFFERED = Object.freeze({ coat: Object.freeze(['straight_jacket']) });

/** The articles of a type to pick from: those still offered, and `worn`, the one the player has on. */
export function offeredArticles(type, list = [], worn = '') {
  const gone = NOT_OFFERED[type];
  return gone ? list.filter((i) => i.name === worn || !gone.includes(i.name)) : list;
}

/** The default saved look (catalog.defaultLook) as saved fields. */
export function defaultVectorFields(catalog) {
  const d = catalog?.defaultLook || {};
  return normalizeVectorFields({ outfit: d.outfit, variant: d.variant, tint: d.tint, skinColor: d.skinColor, hairColor: d.hairColor, skinTint: d.skinTint, hairTint: d.hairTint, face: d.face }, catalog);
}

/**
 * Clean saved vector fields: names must exist in the catalog (when given),
 * hat and hair rules are left to the rig (slotAssignments).
 */
export function normalizeVectorFields(raw = {}, catalog = null) {
  const out = { outfit: {}, variant: {}, tint: {}, face: {} };
  const outfit = raw.outfit || {};
  for (const type of LOOK_TYPES) {
    let name = outfit[type];
    if (name && typeof name === 'object') name = name.name;
    if (typeof name !== 'string' || !name) continue;
    if (name !== 'none' && catalog && !catalogItem(catalog, type, name)) continue;
    out.outfit[type] = name;
  }
  for (const [type, v] of Object.entries(raw.variant || {})) {
    const n = Math.trunc(Number(v));
    if (LOOK_TYPES.includes(type) && Number.isFinite(n) && n >= 0) out.variant[type] = n;
  }
  for (const [type, v] of Object.entries(raw.tint || {})) {
    const hex = cleanHex(v);
    if (LOOK_TYPES.includes(type) && hex) out.tint[type] = hex;
  }
  for (const k of ['skinColor', 'hairColor']) {
    const n = Math.trunc(Number(raw[k]));
    if (Number.isFinite(n) && n > 0) out[k] = n;
  }
  for (const k of ['skinTint', 'hairTint']) {
    const hex = cleanHex(raw[k]);
    if (hex) out[k] = hex;
  }
  for (const k of ['eye_scale', 'eye_dist', 'eye_height', 'nose_scale', 'nose_height', 'mouth_scale', 'mouth_height', 'ears_scale', 'ears_height']) {
    const n = Number(raw.face?.[k]);
    // -5..5, or the slider's wider 2012 range (nose_height went to 6).
    const dim = FACE_DIM_BY_KEY.get(k);
    if (Number.isFinite(n)) out.face[k] = Math.max(Math.min(-5, dim.min), Math.min(Math.max(5, dim.max), n));
  }
  return out;
}

/** Colours for an article: its colourway, then a custom color_1 tint. */
export function articleColors(item, variantIndex = 0, tintHex = null) {
  const variants = item?.variants || [];
  const v = variants[Math.min(Math.max(0, variantIndex | 0), Math.max(0, variants.length - 1))];
  const colors = { ...(v?.colors || item?.colors || {}) };
  if (tintHex) colors.color_1 = tintColor(tintHex);
  return colors;
}

/**
 * Palette colours. Skin is a flat hard-light tint (skin_tint_color, see
 * avatar-rig.js hardLightMatrix); hair uses the palette's colour filters.
 */
function paletteColors(catalog, slot, id, hex) {
  const entry = hex
    ? null
    : slot === 'hair'
      ? hairPaletteEntry(catalog, id)
      : catalog?.palettes?.[slot]?.find((p) => p.id === id);
  if (slot === 'skin') {
    const tint = hex || cleanHex(entry?.color);
    return tint ? { tint } : null;
  }
  // A custom hair colour needs its highlight layer too (color_10, drawn over
  // color_1): shaped like the palette's, a brighter, contrastier same hue.
  if (hex) return { color_1: tintColor(hex), color_10: { ...tintColor(hex), brightness: '20', saturation: '-20', contrast: '80' } };
  return entry?.colors || null;
}

/**
 * The compositor look for saved vector fields: missing parts use the
 * catalog default; 'none' leaves the slot empty.
 */
export function resolveLook(fields, catalog) {
  const f = normalizeVectorFields(fields, catalog);
  const d = catalog?.defaultLook || {};
  const outfit = {};
  for (const type of LOOK_TYPES) {
    const name = f.outfit[type] ?? (typeof d.outfit?.[type] === 'object' ? d.outfit[type].name : d.outfit?.[type]);
    if (!name || name === 'none') continue;
    const item = catalogItem(catalog, type, name);
    if (!item) continue;
    const defVariant = d.variant?.[type] ?? 0;
    const sameAsDefault = name === (d.outfit?.[type]?.name ?? d.outfit?.[type]);
    const variant = f.variant[type] ?? (sameAsDefault ? defVariant : 0);
    const tint = f.tint[type] ?? (sameAsDefault && f.variant[type] === undefined ? cleanHex(d.tint?.[type]) : null);
    outfit[type] = { name, colors: articleColors(item, variant, tint) };
  }
  const skinId = f.skinColor ?? (f.skinTint ? null : d.skinColor);
  const hairId = f.hairColor ?? (f.hairTint ? null : d.hairColor);
  return {
    outfit,
    colors: {
      skin: paletteColors(catalog, 'skin', skinId, f.skinTint ?? (f.skinColor ? null : cleanHex(d.skinTint))) || {},
      hair: paletteColors(catalog, 'hair', hairId, f.hairTint ?? (f.hairColor ? null : cleanHex(d.hairTint))) || {},
    },
    face: { ...(d.face || {}), ...f.face },
  };
}

/** Stable key for a resolved look (texture cache). */
export function lookKey(look) {
  const parts = [];
  // Gloves and neckwear only ever come from an outfit drawing (js/outfit-svg.js).
  for (const type of [...LOOK_TYPES, 'gloves', 'necklace']) {
    const a = look.outfit?.[type];
    if (!a) continue;
    parts.push(`${type}=${a.name}:${JSON.stringify(a.colors)}`);
  }
  parts.push(`skin=${JSON.stringify(look.colors?.skin || {})}`, `hair=${JSON.stringify(look.colors?.hair || {})}`, `face=${JSON.stringify(look.face || {})}`);
  return parts.join('|');
}

const rgbHex = (c) => [c.r, c.g, c.b].map((v) => Math.max(0, Math.min(255, Math.round(Number(v) || 0))).toString(16).padStart(2, '0')).join('');

/**
 * Carry a v1 recoloured look (hair/skin/shirt/pants/shoes RGB) onto the
 * vector default outfit as palette-style tints, so a player's chosen
 * colours survive the move off the raster sheets.
 */
export function vectorFieldsFromColors(app) {
  const fields = { tint: {} };
  if (app?.skin) fields.skinTint = rgbHex(app.skin);
  if (app?.hair) fields.hairTint = rgbHex(app.hair);
  if (app?.shirt) fields.tint.shirt = rgbHex(app.shirt);
  if (app?.pants) fields.tint.pants = rgbHex(app.pants);
  if (app?.shoes) fields.tint.shoes = rgbHex(app.shoes);
  return normalizeVectorFields(fields);
}

/**
 * #611 (G1144): how far apart two colours look, 0 (the same) to 255 (black and white): a weighted
 * RGB distance ("redmean"), close enough to the eye's for telling swatches apart.
 */
export function colourDistance(a, b) {
  const rm = (a[0] + b[0]) / 2;
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db) / 3;
}

/** Two colours closer than this read as the same chip at swatch size. */
export const SWATCH_NEAR = 24;

/** The light grey a colour slot's art is drawn in before its filter (the rig tints it, avatar-rig.js colorMatrixFor). */
const SLOT_BASE = Object.freeze([208, 208, 208, 1]);

/**
 * The colour one slot of a colourway shows: its GSJS filter on the slot's light art, as the rig
 * draws it, [r, g, b]; the bare art for a slot the colourway leaves untinted; null for a slot it
 * hides (alpha 0, as a top hat's unused colour_N layers are).
 */
export function slotColour(color) {
  if (!color) return SLOT_BASE.slice(0, 3);
  const [r, g, b, a] = applyCM(colorMatrixFor(color), SLOT_BASE);
  if (!(a > 0.05)) return null;
  return [r, g, b].map((v) => Math.round(v));
}

const hexOf = (rgb) => rgb.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');

/** How far apart one slot looks in two colourways: a slot shown in one and hidden in the other is as far as it gets. */
function slotGap(a, b) {
  if (!a && !b) return 0;
  if (!a || !b) return 255;
  return colourDistance(a, b);
}

/** Two colourways whose drawn pieces differ by this much of the article are two different things to wear. */
export const ART_TOGGLE = 10;

/**
 * PURE (#2312, a new player who found the lit Converse by chance): whether an article's colourways draw different
 * pieces, not only other colours (lights in the soles, antlers for a Santa hat), so each is shown as a small picture.
 */
export function colourwaysChangeArt(item) {
  const variants = item?.variants || [];
  const slots = [...new Set(variants.flatMap((v) => Object.keys(v.colors || {})))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (!slots.length || item.seen?.length !== slots.length) return false;
  const shown = variants.map((v) => slots.map((k) => Boolean(slotColour(v.colors?.[k]))));
  return shown.some((a) => shown.some((b) => slots.reduce((sum, _k, i) => sum + (a[i] && !b[i] ? item.seen[i] : 0), 0) >= ART_TOGGLE));
}

/** A colour that covers this much of an article is worth a corner of its chip. */
export const SWATCH_WORTH = 18;

/**
 * The chips for an article's colourways, one per variant: { main, extra } (hex; extra the corner colours).
 * #611 (G1144): they had been coloured from color_1 alone; then from the slot that tells the colourways apart best, which
 * was the belt for the Bellbottoms and a hidden layer for the Lace-up shoes (#1954, 2026-12-28: 143 of 357 articles showed
 * a trim). Now a chip shows what you see: each colourway's slots are added up by the colour they show, weighed by how much
 * of the article they cover (`seen`, tools/avatar-compositor/slot-share.mjs), so the black Rook headpiece is black, not the
 * cream of its skull. The colour that covers the most is the chip, and up to two more that cover SWATCH_WORTH or more its
 * corners. Where the most of it is the same in
 * every colourway, what changes comes first. Two colourways that still look alike and are not get, in the corner, the slot
 * that sets them apart.
 */
export function colourwaySwatches(item) {
  const variants = item?.variants || [];
  if (!variants.length) return [];
  const slots = [...new Set(variants.flatMap((v) => Object.keys(v.colors || {})))]
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const neutral = SLOT_BASE.slice(0, 3);
  if (!slots.length) return variants.map(() => ({ main: hexOf(neutral), extra: [] }));
  const seen = Object.fromEntries(slots.map((k, i) => [k, item.seen?.length === slots.length ? item.seen[i] : 100 / slots.length]));
  const colours = variants.map((v) => Object.fromEntries(slots.map((k) => [k, slotColour(v.colors?.[k])])));
  /** Whether a slot looks about the same in every colourway. */
  const stays = (k) => Boolean(k) && colours.every((c) => slotGap(colours[0][k], c[k]) < SWATCH_NEAR * 2);
  /** #2312: a slot toggled on/off across variants (e.g. LED Converse soles) deserves a corner even when small. */
  const toggles = (k) => colours.some((c) => !c[k]) && colours.some((c) => Boolean(c[k]));
  const picks = colours.map((c) => {
    const groups = [];
    for (const k of slots.filter((s) => c[s]).sort((a, b) => seen[b] - seen[a])) {
      const same = groups.find((g) => colourDistance(g.colour, c[k]) < SWATCH_NEAR);
      if (same) { same.weight += seen[k]; if (toggles(k)) same.toggle = true; }
      else groups.push({ colour: c[k], weight: seen[k], slot: k, toggle: toggles(k) });
    }
    groups.sort((a, b) => b.weight - a.weight);
    // Part of it is the same in every colourway (the Rook's skull): what changes goes first, when it covers nearly as much.
    const other = stays(groups[0]?.slot) ? groups.findIndex((g) => !stays(g.slot) && g.weight >= groups[0].weight * 0.6) : -1;
    if (other > 0) groups.unshift(...groups.splice(other, 1));
    const all = groups.reduce((n, g) => n + g.weight, 0) || 1;
    const shown = groups.length ? groups.slice(0, SWATCH_SLOTS).filter((g, i) => !i || (g.weight / all) * 100 >= SWATCH_WORTH) : [];
    for (const g of groups) {
      if (shown.length >= SWATCH_SLOTS) break;
      if (g.toggle && !shown.includes(g)) shown.push(g);
    }
    return shown.length ? shown.map((g) => g.colour) : [neutral];
  });
  // Alike as drawn, but not alike: the slot they differ in that covers the most goes in the corner of both.
  const alike = (a, b) => bandGap(picks[a], picks[b]) < SWATCH_NEAR;
  for (let i = 0; i < variants.length; i++) {
    for (let j = i + 1; j < variants.length; j++) {
      if (!alike(i, j)) continue;
      const apart = slots.filter((s) => slotGap(colours[i][s], colours[j][s]) >= SWATCH_NEAR)
        .sort((a, b) => (Boolean(colours[i][b] && colours[j][b]) - Boolean(colours[i][a] && colours[j][a])) || seen[b] - seen[a]);
      const was = [picks[i], picks[j]];
      for (const k of apart) {
        [i, j].forEach((n, at) => {
          const c = colours[n][k];
          picks[n] = c && !was[at].some((p) => colourDistance(p, c) < 1) ? [...was[at].slice(0, SWATCH_SLOTS - 1), c] : was[at];
        });
        if (!alike(i, j)) break;
      }
    }
  }
  return picks.map(([m, ...rest]) => ({ main: hexOf(m), extra: rest.map(hexOf) }));
}

/** How far apart two chips look where they differ the most, drawn over each other ([r, g, b] lists, the main colour first). */
function bandGap(a, b) {
  const bands = (list) => chipBands({ main: hexOf(list[0]), extra: list.slice(1).map(hexOf) });
  const [A, B] = [bands(a), bands(b)];
  const at = (list, p) => list.find(([, from, to]) => p >= from && p <= to)[0];
  const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  let most = 0;
  for (let p = 0; p <= 100; p += 2) most = Math.max(most, colourDistance(rgb(at(A, p)), rgb(at(B, p))));
  return most;
}

/** A chip's colours at most: its main colour and two corners. */
export const SWATCH_SLOTS = 3;

/**
 * A chip's CSS background: the main colour, then each extra colour as a band across its lower
 * right corner (a hidden slot leaves the main colour there).
 */
export function swatchBackground(chip) {
  return chipBands(chip).length > 1 ? `linear-gradient(135deg, ${chipBands(chip).map(([c, from, to]) => `#${c} ${from}% ${to}%`).join(', ')})` : `#${chipBands(chip)[0][0]}`;
}

/** PURE: a chip's bands as drawn, [[hex, from %, to %], ...]: the main colour, then each corner (the main colour where hidden). */
export function chipBands(chip) {
  const main = chip?.main || 'd8d8d8';
  const extra = (chip?.extra || []).map((c) => c || main);
  while (extra.length && extra[extra.length - 1] === main) extra.pop();
  if (!extra.length) return [[main, 0, 100]];
  if (extra.length === 1) return [[main, 0, 60], [extra[0], 60, 100]];
  return [[main, 0, 52], [extra[0], 52, 74], [extra[1], 74, 100]];
}

/**
 * A random look from the catalog: every face part, a hair style (a hat one
 * time in four, only with hair it allows), a top (a dress one time in six),
 * a coat one time in four, a bottom, shoes, real colourways and palette
 * colours. Draws from the GSJS wardrobe only: SWF-only articles (swfOnly)
 * stay out, so adding one never reshuffles seeded looks (js/npc-glitch-looks.js).
 * An article no longer offered (NOT_OFFERED) gives its place to the next in the list, so no other draw moves.
 * `glasses` and `bracelet`: one time in six one too (the Random buttons; #1741 and I325, ours), drawn last.
 */
export function randomVectorFields(catalog, rng = Math.random, { glasses = false, bracelet = false } = {}) {
  const pick = (list) => list[Math.floor(rng() * list.length) % list.length];
  const items = (type) => (catalog?.types?.[type] || []).filter((i) => !i.swfOnly);
  const outfit = {};
  const variant = {};
  const choose = (type) => {
    const list = items(type);
    if (!list.length) return null;
    let item = pick(list);
    if (NOT_OFFERED[type]?.includes(item.name)) item = list[(list.indexOf(item) + 1) % list.length];
    outfit[type] = item.name;
    if (item.variants?.length) variant[type] = Math.floor(rng() * item.variants.length) % item.variants.length;
    return item;
  };
  for (const type of ['eyes', 'mouth', 'nose', 'ears', 'hair', 'shoes']) choose(type);
  if (rng() < 1 / 6 && items('dress').length) { choose('dress'); outfit.shirt = 'none'; outfit.pants = 'none'; } else { choose('shirt'); if (rng() < 0.2 && items('skirt').length) { choose('skirt'); outfit.pants = 'none'; } else choose('pants'); }
  if (rng() < 0.25) {
    const hats = items('hat').filter((h) => catalog.hatHair?.[h.name]?.includes(outfit.hair));
    if (hats.length) {
      const h = pick(hats);
      outfit.hat = h.name;
      if (h.variants?.length) variant.hat = Math.floor(rng() * h.variants.length) % h.variants.length;
    }
  }
  if (!outfit.hat) outfit.hat = 'none';
  if (!(rng() < 0.25 && choose('coat'))) outfit.coat = 'none';
  const skin = catalog?.palettes?.skin || [];
  const hair = catalog?.palettes?.hair || [];
  const skinColor = skin.length ? pick(skin).id : undefined;
  const hairColor = hair.length ? pick(hair).id : undefined;
  for (const [type, on] of [['glasses', glasses], ['bracelet', bracelet]]) {
    const list = catalog?.types?.[type] || [];
    if (!on || !list.length || !(rng() < 1 / 6)) continue;
    const item = pick(list);
    outfit[type] = item.name;
    variant[type] = Math.floor(rng() * item.variants.length) % item.variants.length;
  }
  return normalizeVectorFields({ outfit, variant, skinColor, hairColor }, catalog);
}
