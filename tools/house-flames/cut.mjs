/**
 * The Firebog House's flames, found in a branches picture (idea I440, Austin 2026-12-11: "Glow and
 * embers"). Pure pixel maths on tools/quoin-art/pixels.mjs images ({ w, h, p }: premultiplied RGBA
 * floats 0..255), so tools/house-flames/build.mjs and its test share one rule.
 *
 * The rule is the approved mockup's (lane flames, scratch build.py + cut.py, measured there on the 3x
 * art drawn at 1.5 px per 1x px; here on the 3x art itself, so every length is doubled), made to hold
 * for all nine choices:
 * - fire: a drawn pixel (alpha over 0.15) that is saturated (over 0.55), at full brightness (max
 *   channel over 0.92) and red to yellow (hue under 58 or over 350 degrees). The mockup's 0.62 was
 *   measured on the bells alone; the gourd charms (about 0.8) and the lanterns' windows (0.7 to 0.9)
 *   of other choices passed it, while Tiny Speck drew every flame in flat fills at 1.0;
 * - closed (a dilate then an erode of 4 px) and grouped by touch after a 6 px dilation, so a flame's
 *   tongues are one flame;
 * - a group is a flame when it has over 800 fire pixels, is at least 30 px wide and less than 1.8
 *   times as tall as it is wide (so the small flames half hidden behind a branch move too);
 * - each flame takes its fire pixels grown by 4 px (its glowing rim and the leaf cup's edge it sits
 *   in), snapped out to the 1x grid so its 1x and 3x pictures cut the same pixels.
 * The pixels split exactly: each is in one flame or in the branches, never both, so the flames drawn
 * where they were and the branches over them are the old picture.
 */

export const FIRE_RULE = Object.freeze({
  alphaMin: 0.15,
  satMin: 0.55,
  maxMin: 0.92,
  hueBelow: 58,
  hueAbove: 350,
  close: 4,
  group: 6,
  minFire: 800,
  minWidth: 30,
  maxTall: 1.8,
  grow: 4,
});

/** Straight RGB (0..1) of pixel i of a premultiplied image, and its alpha (0..1). */
function straight(img, i) {
  const a = img.p[i * 4 + 3];
  if (a <= 0) return [0, 0, 0, 0];
  return [img.p[i * 4] / a, img.p[i * 4 + 1] / a, img.p[i * 4 + 2] / a, a / 255];
}

/** Hue in degrees 0..360 of straight RGB (0..1). */
export function hueOf(r, g, b) {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  if (d <= 0) return 0;
  let h;
  if (mx === r) h = ((g - b) / d) % 6;
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

/** The fire pixels of a picture (Uint8Array, 1 for fire). */
export function fireMask(img, rule = FIRE_RULE) {
  const n = img.w * img.h;
  const m = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const [r, g, b, a] = straight(img, i);
    if (a <= rule.alphaMin) continue;
    const mx = Math.max(r, g, b);
    if (mx <= rule.maxMin) continue;
    const sat = (mx - Math.min(r, g, b)) / mx;
    if (sat <= rule.satMin) continue;
    const h = hueOf(r, g, b);
    if (h < rule.hueBelow || h > rule.hueAbove) m[i] = 1;
  }
  return m;
}

/** Square max (dilate) or min (erode) filter of radius r, separable. */
function squareFilter(m, w, h, r, max) {
  const tmp = new Uint8Array(w * h);
  const out = new Uint8Array(w * h);
  const want = max ? 1 : 0;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let v = max ? 0 : 1;
      const x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
      for (let k = x0; k <= x1; k++) if (m[row + k] === want) { v = want; break; }
      // Off the picture counts as empty (an erode at the edge clears, as PIL's MinFilter does there).
      if (!max && (x - r < 0 || x + r > w - 1)) v = 0;
      tmp[row + x] = v;
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let v = max ? 0 : 1;
      const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
      for (let k = y0; k <= y1; k++) if (tmp[k * w + x] === want) { v = want; break; }
      if (!max && (y - r < 0 || y + r > h - 1)) v = 0;
      out[y * w + x] = v;
    }
  }
  return out;
}
export const dilate = (m, w, h, r) => squareFilter(m, w, h, r, true);
export const erode = (m, w, h, r) => squareFilter(m, w, h, r, false);

/** 4-connected groups of a mask: { label (Int32Array, 0 = none), count }. */
export function groups(m, w, h) {
  const label = new Int32Array(w * h);
  const queue = new Int32Array(w * h);
  let count = 0;
  for (let s = 0; s < w * h; s++) {
    if (!m[s] || label[s]) continue;
    count += 1;
    let head = 0, tail = 0;
    queue[tail++] = s;
    label[s] = count;
    while (head < tail) {
      const i = queue[head++];
      const x = i % w, y = (i - x) / w;
      if (x > 0 && m[i - 1] && !label[i - 1]) { label[i - 1] = count; queue[tail++] = i - 1; }
      if (x < w - 1 && m[i + 1] && !label[i + 1]) { label[i + 1] = count; queue[tail++] = i + 1; }
      if (y > 0 && m[i - w] && !label[i - w]) { label[i - w] = count; queue[tail++] = i - w; }
      if (y < h - 1 && m[i + w] && !label[i + w]) { label[i + w] = count; queue[tail++] = i + w; }
    }
  }
  return { label, count };
}

/**
 * The flames of a zoom-3 picture: [{ mask1 (Uint8Array of the 1x grid, w1 x h1), x, y, w, h (1x px of
 * the picture: the flame's box) }], ordered top to bottom, then left to right. Each 1x pixel belongs to
 * at most one flame.
 */
export function findFlames(img, zoom = 3, rule = FIRE_RULE) {
  const { w, h } = img;
  const fire0 = fireMask(img, rule);
  const fire = erode(dilate(fire0, w, h, rule.close), w, h, rule.close);
  const { label, count } = groups(dilate(fire, w, h, rule.group), w, h);
  const stats = Array.from({ length: count + 1 }, () => ({ n: 0, x0: Infinity, y0: Infinity, x1: -1, y1: -1 }));
  for (let i = 0; i < w * h; i++) {
    if (!fire[i] || !label[i]) continue;
    const s = stats[label[i]];
    const x = i % w, y = (i - x) / w;
    s.n += 1;
    if (x < s.x0) s.x0 = x;
    if (x > s.x1) s.x1 = x;
    if (y < s.y0) s.y0 = y;
    if (y > s.y1) s.y1 = y;
  }
  const w1 = Math.floor(w / zoom), h1 = Math.floor(h / zoom);
  const taken = new Uint8Array(w1 * h1);
  const out = [];
  for (let k = 1; k <= count; k++) {
    const s = stats[k];
    const bw = s.x1 - s.x0, bh = s.y1 - s.y0;
    if (s.n <= rule.minFire || bw < rule.minWidth || bh / bw >= rule.maxTall) continue;
    const own = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) if (fire[i] && label[i] === k) own[i] = 1;
    const grown = dilate(own, w, h, rule.grow);
    // Snapped out to the 1x grid: a 1x pixel is the flame's when any of its 3x3 is.
    const mask1 = new Uint8Array(w1 * h1);
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (let y = 0; y < h1 * zoom; y++) for (let x = 0; x < w1 * zoom; x++) {
      if (!grown[y * w + x]) continue;
      const j = Math.floor(y / zoom) * w1 + Math.floor(x / zoom);
      if (taken[j] || mask1[j]) continue;
      mask1[j] = 1;
    }
    for (let j = 0; j < w1 * h1; j++) {
      if (!mask1[j]) continue;
      taken[j] = 1;
      const x = j % w1, y = (j - x) / w1;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (x1 < 0) continue;
    out.push({ mask1, w1, h1, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  out.sort((a, b) => a.y - b.y || a.x - b.x);
  return out;
}

/** Copy of `img` keeping only the pixels whose 1x cell (zoom) is in / out of mask1 (w1 wide). */
export function maskImage(img, mask1, w1, zoom, keepIn) {
  const p = new Float32Array(img.p.length);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const j = Math.floor(y / zoom) * w1 + Math.floor(x / zoom);
    const inside = mask1[j] === 1;
    if (inside !== keepIn) continue;
    const i = (y * img.w + x) * 4;
    p[i] = img.p[i];
    p[i + 1] = img.p[i + 1];
    p[i + 2] = img.p[i + 2];
    p[i + 3] = img.p[i + 3];
  }
  return { w: img.w, h: img.h, p };
}

/** Every flame's 1x cells in one mask (w1 x h1). */
export function unionMask(flames, w1, h1) {
  const m = new Uint8Array(w1 * h1);
  for (const f of flames) for (let j = 0; j < m.length; j++) if (f.mask1[j]) m[j] = 1;
  return m;
}
