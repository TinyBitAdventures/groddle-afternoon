/**
 * Crop and the Darkroom (idea I342, Austin 2026-12-11; ours, inventions snap-crop and snap-darkroom):
 * the pure rules behind the snap card's Crop and the Darkroom in features/snaps-feature.js. No DOM.
 *
 * Players asked to crop their Snaps (three of them) and to touch a Snap up after taking it. Glitch's
 * snap card had a caption and the filter row only (GlitchrSnapshotView.as 98-160), and a saved snap
 * was changed only on the website's photo page (its caption), never re-filtered or cropped. Both are
 * tied to Snapshottery (the imagination upgrade `snapshotting`, inc_data_imagination.js 6990-7010),
 * and the filters to the filter packs you own (js/snap-filters.js filtersFor), as the card's are.
 *
 * - Crop on the snap card, before Save: a box over the picture, with the shapes Free, the Snap Frame's
 *   (144 : 70, js/snap-frame.js) and Square. Save sends only the cropped picture, and (for the
 *   Darkroom) the picture as taken, unfiltered and uncropped, when it differs.
 * - The Darkroom, for your own Snaps (the album's Edit, the viewer's Edit): a new caption (the site's
 *   word filter), crop again, a filter again from the packs you own. A Snap taken from now on keeps
 *   its picture as taken (the site's `original`), so it is filtered and cropped afresh from that; an
 *   older Snap can only be cropped smaller and recaptioned, or filtered on top of how it looks now.
 * - A Snap hidden by moderators can't be edited at all (the site refuses too), so it can never be
 *   edited back into view.
 *
 * Crop boxes are in the picture's own pixels ({ x, y, w, h }); a recipe keeps them as shares of the
 * picture as taken ([x, y, w, h], 0 to 1), so they fit the picture at any size.
 */

import { SNAPSHOTTERY, SNAP_MIN_H, SNAP_MIN_W, canSnap, isSnapUrl } from './snaps.js?v=6b6ed85c';
import { SNAP_FRAME } from './snap-frame.js?v=c0ad0a82';
import { FILTERS, filtersFor } from './snap-filters.js?v=5723b041';

/**
 * A call for Austin (default: no new upgrade, Snapshottery is enough and the filter packs gate the
 * filters): the upgrade the Darkroom needs. The site's Snaps::DARKROOM_UPGRADE is the same.
 */
export const DARKROOM_UPGRADE = SNAPSHOTTERY;

/** The crop shapes, in the row's order: ratio is width over height, 0 for any. */
export const CROP_SHAPES = Object.freeze([
  Object.freeze({ id: 'free', label: 'Free', ratio: 0 }),
  Object.freeze({ id: 'frame', label: 'Snap Frame', ratio: SNAP_FRAME.snapW / SNAP_FRAME.snapH }),
  Object.freeze({ id: 'square', label: 'Square', ratio: 1 }),
]);

/** An arrow key moves the crop box this share of the picture (Shift+arrow grows or shrinks it as much). */
export const CROP_KEY_STEP = 0.02;

export const CROP_TEXT = Object.freeze({
  crop: 'Crop',
  cropTip: 'Drag the box or its corners. Arrow keys move it; Shift and the arrows change its size.',
  done: 'Done',
  whole: 'Whole picture',
  shapes: 'Crop shape',
  box: 'Crop box',
  tooSmall: 'This Snap is already as small as a Snap can be, so it can\'t be cropped.',
});

export const DARKROOM_TEXT = Object.freeze({
  edit: 'Edit',
  editTip: 'Open it in the Darkroom: caption, crop and filters.',
  title: 'Darkroom',
  save: 'Save changes',
  saving: 'Saving your changes…',
  cancel: 'Cancel',
  saved: 'Your Snap is changed.',
  nothing: 'Nothing changed.',
  caption: 'Caption',
  loading: 'Loading the picture…',
  failed: 'The picture could not be loaded. Try again in a moment.',
  // A Snap that keeps its picture as taken (the site's original).
  clean: 'Filters and the crop start again from the picture as you took it.',
  // An older Snap (before the Darkroom kept originals).
  onTop: 'This Snap is from before the Darkroom kept the picture as taken: it can be cropped smaller, and a filter goes on top of how it looks now.',
  hidden: 'Moderators hid this Snap, so it can\'t be edited.',
  needCard: 'The Darkroom needs the Snapshottery upgrade.',
  noFilters: 'Filter packs from Imagination add filters here.',
  online: 'Solo Snaps go to your device. Crop and filters work before you download; changing a Snap later is for online characters, in the Darkroom.',
});

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** A shape's ratio (0 for Free or anything unknown). */
export function shapeRatio(id) {
  return CROP_SHAPES.find((s) => s.id === id)?.ratio || 0;
}

/** Whether a W x H picture can be cropped at all: larger than the least a Snap may be (site SnapImage::MIN_W, MIN_H). */
export function canCrop(W, H) {
  const w = num(W);
  const h = num(H);
  return w >= SNAP_MIN_W && h >= SNAP_MIN_H && (w > SNAP_MIN_W || h > SNAP_MIN_H);
}

/**
 * The least crop box for a shape: no smaller than a Snap may be (320 x 160), its shape kept; never
 * past the picture (then the shape gives way).
 */
export function cropMin(W, H, ratio = 0) {
  let w = SNAP_MIN_W;
  let h = SNAP_MIN_H;
  if (ratio > 0) {
    h = Math.max(SNAP_MIN_H, SNAP_MIN_W / ratio);
    w = h * ratio;
  }
  return { w: Math.min(Math.ceil(w), num(W)), h: Math.min(Math.ceil(h), num(H)) };
}

/** The whole picture as a crop box. */
export function wholeCrop(W, H) {
  return { x: 0, y: 0, w: Math.round(num(W)), h: Math.round(num(H)) };
}

/** Whether a box is the whole picture (nothing cropped). */
export function isWhole(box, W, H) {
  if (!box) return true;
  return box.x <= 0 && box.y <= 0 && box.w >= Math.round(num(W)) && box.h >= Math.round(num(H));
}

/**
 * A box kept inside the picture, no smaller than cropMin, in its shape (ratio > 0: the height follows
 * the width, and both shrink to fit), whole pixels.
 */
export function clampCrop(box, W, H, ratio = 0) {
  const PW = Math.round(num(W));
  const PH = Math.round(num(H));
  const min = cropMin(PW, PH, ratio);
  let w = clamp(num(box?.w, PW), min.w, PW);
  let h = clamp(num(box?.h, PH), min.h, PH);
  if (ratio > 0) {
    h = w / ratio;
    if (h > PH) {
      h = PH;
      w = h * ratio;
    }
    if (w > PW) {
      w = PW;
      h = w / ratio;
    }
    if (h < min.h) {
      h = Math.min(PH, min.h);
      w = Math.min(PW, h * ratio);
    }
  }
  w = Math.round(w);
  h = Math.round(h);
  const x = Math.round(clamp(num(box?.x), 0, PW - w));
  const y = Math.round(clamp(num(box?.y), 0, PH - h));
  return { x, y, w, h };
}

/** The largest box of a shape, centred on `around` (a box) or on the picture. */
export function shapeCrop(W, H, ratio = 0, around = null) {
  const PW = Math.round(num(W));
  const PH = Math.round(num(H));
  if (!(ratio > 0)) return around ? clampCrop(around, PW, PH, 0) : wholeCrop(PW, PH);
  let w = PW;
  let h = w / ratio;
  if (h > PH) {
    h = PH;
    w = h * ratio;
  }
  const cx = around ? num(around.x) + num(around.w) / 2 : PW / 2;
  const cy = around ? num(around.y) + num(around.h) / 2 : PH / 2;
  return clampCrop({ x: cx - w / 2, y: cy - h / 2, w, h }, PW, PH, ratio);
}

/** A box moved by dx, dy picture px, kept inside. */
export function moveCrop(box, dx, dy, W, H, ratio = 0) {
  return clampCrop({ ...box, x: num(box?.x) + num(dx), y: num(box?.y) + num(dy) }, W, H, ratio);
}

/**
 * A box resized by dragging one corner (`nw`, `ne`, `sw`, `se`) dx, dy picture px: the opposite corner
 * stays put; in a shape the width leads (or the height, when it moved further).
 */
export function resizeCrop(box, corner, dx, dy, W, H, ratio = 0) {
  const PW = Math.round(num(W));
  const PH = Math.round(num(H));
  const b = clampCrop(box, PW, PH, ratio);
  const east = String(corner).includes('e');
  const south = String(corner).includes('s');
  const ax = east ? b.x : b.x + b.w;
  const ay = south ? b.y : b.y + b.h;
  let w = b.w + (east ? num(dx) : -num(dx));
  let h = b.h + (south ? num(dy) : -num(dy));
  const maxW = east ? PW - ax : ax;
  const maxH = south ? PH - ay : ay;
  const min = cropMin(PW, PH, ratio);
  if (ratio > 0) {
    // The edge that moved further (as a share of the box) leads.
    if (Math.abs(h - b.h) / b.h > Math.abs(w - b.w) / b.w) w = h * ratio;
    w = clamp(w, min.w, Math.min(maxW, maxH * ratio));
    h = w / ratio;
  } else {
    w = clamp(w, min.w, maxW);
    h = clamp(h, min.h, maxH);
  }
  w = Math.round(w);
  h = Math.round(h);
  return clampCrop({ x: east ? ax : ax - w, y: south ? ay : ay - h, w, h }, PW, PH, ratio);
}

/** A box grown (or shrunk, negative) by dw, dh picture px from its top-left: Shift and the arrow keys. */
export function growCrop(box, dw, dh, W, H, ratio = 0) {
  return resizeCrop(box, 'se', dw, dh, W, H, ratio);
}

/** A box as shares of the picture, [x, y, w, h] to 4 places (a recipe's crop). */
export function cropShares(box, W, H) {
  const PW = num(W);
  const PH = num(H);
  if (!box || !(PW > 0) || !(PH > 0)) return null;
  const r = (v) => Math.round(v * 10000) / 10000;
  return [r(box.x / PW), r(box.y / PH), r(box.w / PW), r(box.h / PH)];
}

/** Shares back to a box in a W x H picture (null: the whole picture). */
export function cropFromShares(shares, W, H, ratio = 0) {
  if (!Array.isArray(shares) || shares.length !== 4) return wholeCrop(W, H);
  const [x, y, w, h] = shares.map((v) => clamp(num(v), 0, 1));
  return clampCrop({ x: x * num(W), y: y * num(H), w: w * num(W), h: h * num(H) }, W, H, ratio);
}

/** Which shape a box is in (the nearest within half a percent), else 'free'. */
export function shapeOf(box) {
  if (!box?.w || !box?.h) return 'free';
  const r = box.w / box.h;
  return CROP_SHAPES.find((s) => s.ratio > 0 && Math.abs(r / s.ratio - 1) < 0.005)?.id || 'free';
}

/**
 * A recipe as the site keeps it (Snaps::recipe), or null: { c: [x, y, w, h] shares or null (whole),
 * f: a filter's tsid or '' (Normal), a: its strength 0..1 }.
 */
export function cleanRecipe(value) {
  if (!value || typeof value !== 'object') return null;
  let c = null;
  if (Array.isArray(value.c) && value.c.length === 4 && value.c.every((v) => Number.isFinite(Number(v)))) {
    const [x, y, w, h] = value.c.map((v) => clamp(Math.round(Number(v) * 10000) / 10000, 0, 1));
    if (w > 0 && h > 0 && x + w <= 1.0001 && y + h <= 1.0001 && !(x === 0 && y === 0 && w === 1 && h === 1)) c = [x, y, w, h];
  }
  const f = typeof value.f === 'string' && FILTERS[value.f] ? value.f : '';
  const a = f ? clamp(Math.round(num(value.a, 1) * 100) / 100, 0, 1) : 1;
  return { c, f, a };
}

/** Whether two recipes give the same picture. */
export function sameRecipe(a, b) {
  const x = cleanRecipe(a) || { c: null, f: '', a: 1 };
  const y = cleanRecipe(b) || { c: null, f: '', a: 1 };
  return JSON.stringify(x) === JSON.stringify(y);
}

/** A Snap's picture as taken (the site's `original`: a picture route, or null for an older Snap). */
export function snapOriginal(snap) {
  const u = String(snap?.original || '');
  return isSnapUrl(u) ? u : '';
}

/**
 * Whether the Darkroom opens on one of your Snaps, and how: { ok, reason, mode, base, recipe }.
 * mode 'clean': from the picture as taken (base: its original), with the Snap's recipe; 'onTop': an
 * older Snap, from how it looks now (base: its picture), crop smaller and filter on top. Never a Snap
 * hidden by moderators, and only with the Darkroom's upgrade (Snapshottery).
 */
export function darkroomState(snap, upgrades = []) {
  if (!snap || !isSnapUrl(snap.url)) return { ok: false, reason: 'missing', mode: '', base: '', recipe: null };
  if (snap.hidden === true) return { ok: false, reason: DARKROOM_TEXT.hidden, mode: '', base: '', recipe: null };
  if (!canSnap(upgrades) || (DARKROOM_UPGRADE !== SNAPSHOTTERY && !(upgrades || []).includes(DARKROOM_UPGRADE))) {
    return { ok: false, reason: DARKROOM_TEXT.needCard, mode: '', base: '', recipe: null };
  }
  const original = snapOriginal(snap);
  if (original) return { ok: true, reason: '', mode: 'clean', base: original, recipe: cleanRecipe(snap.recipe) || { c: null, f: '', a: 1 } };
  return { ok: true, reason: '', mode: 'onTop', base: snap.url, recipe: { c: null, f: '', a: 1 } };
}

/** The Darkroom's filters: the packs you own only (as the card's row), Normal first. */
export function darkroomFilters(upgrades = []) {
  return [{ tsid: '', label: 'Normal', defaultAlpha: 1 }, ...filtersFor(upgrades)];
}

/** Whether a filter may be used by someone with these upgrades ('' Normal always). */
export function mayUseFilter(tsid, upgrades = []) {
  return !tsid || filtersFor(upgrades).some((f) => f.tsid === tsid);
}

/**
 * What a Darkroom save sends (the site's snaps/<id>/edit): the caption when it changed, the picture and
 * recipe when the picture changed, and hideLocation when toggled (#1496). Null when nothing did.
 */
export function darkroomChange({ caption = '', was = '', recipe = null, wasRecipe = null, mode = 'clean', hideLocation = undefined, wasHideLocation = undefined } = {}) {
  const out = {};
  if (String(caption) !== String(was || '')) out.caption = String(caption);
  const r = cleanRecipe(recipe) || { c: null, f: '', a: 1 };
  // An older Snap starts from how it looks now: any crop or filter is a change.
  const changed = mode === 'onTop' ? Boolean(r.c || r.f) : !sameRecipe(r, wasRecipe);
  if (changed) out.recipe = r;
  if (typeof hideLocation === 'boolean' && hideLocation !== Boolean(wasHideLocation)) {
    out.hideLocation = hideLocation;
  }
  return Object.keys(out).length ? out : null;
}
