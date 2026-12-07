/**
 * EDGE SWEEP scoring (root R34, Austin 2026-12-02: "We can review all edges and make improvements
 * if needed?"). One street end's picture (RGBA, device pixels) scored for the defects seen past a
 * street's end beside the Social drawer:
 *   - streaks: rows past the end each one colour while the same rows just inside are not, and
 *     changing from row to row (one column drawn out across the strip: Groddle Forest Junction's
 *     band, Oktyabrya's teal strip);
 *   - flat: rows past the end one colour, the same from row to row, where the art inside is not, and
 *     off the colour most of the row inside has (`anyColour` counts any)
 *     (a bare band: Gregarious Grange's light-blue sky);
 *   - seam: the longest run of rows with a hard vertical edge just at the end, sharper than the art
 *     a little inside (Oktyabrya's lip ending in a straight line); and `step`, the art either side of
 *     the end matching only when moved up or down (a lip or soil band dropping at the join, Hechey
 *     Track's 20-25 px at 1920, main's review 2026-12-03): the largest such shift in device px;
 *   - doubles: picture blocks past the end, above the ground band, matching the art just inside
 *     mirrored about the end or shifted by the strip's width (a tree standing twice). With a street
 *     extension drawn (`geo.ext`), only blocks above the walk line (`geo.groundY`) count (Austin
 *     2026-12-04: ground, strata and water edges carried on level below it match their own mirror
 *     by nature; `out.overGround` marks a score counted this way);
 *   - bare (street extensions, phase 2): rows past the end that are the street's plain sky (the
 *     same pixels as a shot of the sky gradient alone, `geo.sky`) where the street just inside has
 *     art in most of the row: the far layers and the extension left the gradient showing.
 * PURE and self-contained (no imports, no outer names): sweep.mjs runs it inside the page on the
 * screenshot, tests run it on drawn test pictures.
 */
export function scoreEdge(img, geo) {
  // LEVEL RUN (lane ext6, v0.95): a step's edge stays level over this many 14 px gaps each side of the join.
  const STEP_LEVEL_GAPS = 2;
  const { data, width, height } = img;
  const endX = Math.round(geo.endX);
  const x1 = Math.min(width - 1, Math.round(geo.stripX1));
  const span = x1 - endX - 8;
  const out = { rows: 0, streaks: 0, flat: 0, seam: 0, step: 0, steps: 0, doubles: 0, bare: 0, blocks: 0, span };
  if (!(span > 40)) return out;
  const inX0 = Math.max(0, endX - span - 8);
  const lum = (x, y) => {
    const i = (y * width + x) * 4;
    return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  };
  const y0 = Math.max(0, Math.round(geo.y0 || 0));
  const y1 = Math.min(height, Math.round(geo.y1 || height));
  const step = 2;
  // Rows: the range of light past the end and just inside.
  const rowsOut = [];
  // Robust ranges (percentiles), so the avatar or a sign inside does not make a row look busy.
  const spread = (v, a, b) => {
    v.sort((p, q) => p - q);
    return v[Math.floor((v.length - 1) * b)] - v[Math.floor((v.length - 1) * a)];
  };
  for (let y = y0; y < y1; y += step) {
    const o = [];
    let sum = 0;
    for (let x = endX + 8; x < x1; x += 3) {
      const l = lum(x, y);
      o.push(l);
      sum += l;
    }
    const n = o.length;
    const inside = [];
    for (let x = inX0; x < endX - 8; x += 3) inside.push(lum(x, y));
    const mean = sum / Math.max(1, n);
    const busy = spread(inside, 0.15, 0.85) > 14;
    // A flat row past the end in the colour most of the row inside has (a meadow's even grass,
    // a cave's dark water) is the scene carrying on, not a fill: only one off that colour counts.
    const median = inside[Math.floor(inside.length / 2)];
    rowsOut.push({ y, flat: spread(o, 0.03, 0.97) <= 6, busyIn: busy && (geo.anyColour || Math.abs(mean - median) > 10), mean });
  }
  out.rows = rowsOut.length;
  const flagged = [];
  for (let i = 0; i < rowsOut.length; i++) {
    const r = rowsOut[i];
    if (!r.flat || !r.busyIn) continue;
    const up = rowsOut[i - 1];
    const down = rowsOut[i + 1];
    const changes = (up && up.flat && Math.abs(up.mean - r.mean) > 2) || (down && down.flat && Math.abs(down.mean - r.mean) > 2);
    if (changes) out.streaks++;
    else out.flat++;
    flagged.push(r.y);
  }
  // Where the flagged rows are (device y): the longest runs, for a reader to look at.
  const runs = [];
  for (const y of flagged) {
    const last = runs[runs.length - 1];
    if (last && y - (last.y + last.h) <= step * 2) last.h = y - last.y + step;
    else runs.push({ y, h: step });
  }
  out.runs = runs.sort((a, b) => b.h - a.h).slice(0, 4);
  // Bare: past the end the sky alone, inside art.
  const sky = geo.sky;
  if (sky && sky.length === data.length) {
    const near = (i) => Math.abs(data[i] - sky[i]) <= 6 && Math.abs(data[i + 1] - sky[i + 1]) <= 6 && Math.abs(data[i + 2] - sky[i + 2]) <= 6;
    for (let y = y0; y < y1; y += step) {
      let n = 0;
      let same = 0;
      for (let x = endX + 8; x < x1; x += 3) {
        n++;
        if (near((y * width + x) * 4)) same++;
      }
      let m = 0;
      let art = 0;
      for (let x = inX0; x < endX - 8; x += 3) {
        m++;
        if (!near((y * width + x) * 4)) art++;
      }
      if (n && m && same / n >= 0.85 && art / m >= 0.5) out.bare++;
    }
  }
  // Seam: per row the jump across the end against the jump a little inside.
  const col = (x, y) => (lum(x, y) + lum(x + 1, y)) / 2;
  let run = 0;
  for (let y = y0; y < y1; y += step) {
    const jump = Math.abs(col(endX - 4, y) - col(endX + 3, y));
    let typical = 0;
    for (const dx of [-60, -44, -28]) typical += Math.abs(col(endX + dx - 4, y) - col(endX + dx + 3, y));
    typical /= 3;
    if (jump > 18 && jump > 3 * typical + 6) {
      run += step;
      out.seam = Math.max(out.seam, run);
    } else {
      run = 0;
    }
  }
  // Step: per window of STEP_WIN rows round the ground (geo.stepY0..stepY1), the shift that lines a
  // column up with the one STEP_GAP px to its left, for pairs from the end across the strip (the join
  // shows where the street's own art stops, often past the end); a clear shift, much better than
  // none, is a step at the join.
  const STEP_WIN = 48;
  const STEP_MAX = 120;
  const STEP_GAP = 14;
  // LEVEL RUN: gaps either side the edge must stay level over (1: the join's neighbours only).
  const STEP_LEVEL = Number.isFinite(geo.stepLevel) ? geo.stepLevel : STEP_LEVEL_GAPS;
  const sy0 = Math.max(y0 + STEP_MAX, Math.round(Number.isFinite(geo.stepY0) ? geo.stepY0 : y0));
  const sy1 = Math.min(y1 - STEP_MAX, Math.round(Number.isFinite(geo.stepY1) ? geo.stepY1 : y1));
  const column = (x) => {
    const c = new Float32Array(height);
    if (x < 0 || x + 2 >= width) return null;
    for (let y = 0; y < height; y++) c[y] = (lum(x, y) + lum(x + 1, y) + lum(x + 2, y)) / 3;
    return c;
  };
  out.step = 0;
  out.steps = 0;
  const stepXs = [];
  for (let x = endX - 8; x < Math.min(x1 - STEP_GAP - 3, endX + Math.round(span * 0.8)); x += 12) stepXs.push(x);
  const cols = new Map();
  const stepCol = (x) => {
    if (!cols.has(x)) cols.set(x, column(x));
    return cols.get(x);
  };
  // The shift that best lines `b` up with `a` over the window at wy, and the misfit with none.
  const bestShift = (a, b, wy) => {
    const diff = (k) => {
      let d = 0;
      for (let y = wy; y < wy + STEP_WIN; y++) d += Math.abs(a[y] - b[y + k]);
      return d / STEP_WIN;
    };
    const d0 = diff(0);
    let best = 0;
    let bd = d0;
    for (let k = -STEP_MAX; k <= STEP_MAX; k++) {
      const d = diff(k);
      if (d < bd) {
        bd = d;
        best = k;
      }
    }
    return { best, bd, d0 };
  };
  // The avatar standing at the end (geo.avoidX0..avoidX1, device px) is no step.
  const avoid = (x) => Number.isFinite(geo.avoidX0) && x + 3 * STEP_GAP >= geo.avoidX0 && x - STEP_GAP <= geo.avoidX1;
  for (const x of stepXs) {
    if (avoid(x)) continue;
    const z = stepCol(x - STEP_GAP);
    const a = stepCol(x);
    const b = stepCol(x + STEP_GAP);
    const c = stepCol(x + 2 * STEP_GAP);
    if (!z || !a || !b || !c) continue;
    let found = 0;
    for (let wy = sy0; wy + STEP_WIN <= sy1; wy += STEP_WIN / 2) {
      let mean = 0;
      for (let y = wy; y < wy + STEP_WIN; y++) mean += a[y];
      mean /= STEP_WIN;
      let sd = 0;
      for (let y = wy; y < wy + STEP_WIN; y++) sd += (a[y] - mean) ** 2;
      const spread = Math.sqrt(sd / STEP_WIN);
      if (spread < 12) continue;
      const one = bestShift(a, b, wy);
      // The same art moved: once shifted the columns match closely (an object's edge only ever half matches).
      if (Math.abs(one.best) < 8 || !(one.d0 > 2 * one.bd + 6) || one.bd > Math.max(6, 0.3 * spread)) continue;
      // A step holds the same shift a gap further on; a slope (a patch's slanted edge) doubles it.
      const two = bestShift(a, c, wy);
      if (Math.abs(two.best - one.best) > 4) continue;
      // And it is level either side of the join: a bush's or a silhouette's curve is not.
      if (Math.abs(bestShift(z, a, wy).best) > 2 || Math.abs(bestShift(b, c, wy).best) > 2) continue;
      // LEVEL RUN (lane ext6): ...and level on over STEP_LEVEL gaps each side, as a lip or a soil band
      // runs (Hechey Track's): a snowy bush's clumps, a trunk's foot or a patch's lobe line up with
      // a shifted neighbour for a gap or two and then bend away.
      let level = true;
      for (let k = 1; k < STEP_LEVEL && level; k++) {
        const l0 = stepCol(x - (k + 1) * STEP_GAP);
        const l1 = stepCol(x - k * STEP_GAP);
        const r0 = stepCol(x + (k + 1) * STEP_GAP);
        const r1 = stepCol(x + (k + 2) * STEP_GAP);
        if (!l0 || !l1 || !r0 || !r1) { level = false; break; }
        if (Math.abs(bestShift(l0, l1, wy).best) > 2 || Math.abs(bestShift(r0, r1, wy).best) > 2) level = false;
      }
      if (!level) continue;
      found++;
      if (Math.abs(one.best) > out.step) out.stepAt = { dx: x - endX, y: wy, shift: one.best };
      out.step = Math.max(out.step, Math.abs(one.best));
    }
    out.steps = Math.max(out.steps, found);
  }
  // Doubles: 24 px blocks past the end above `doublesY1`, against the end mirrored and shifted.
  const B = 24;
  let dY1 = Math.min(y1, Math.round(Number.isFinite(geo.doublesY1) ? geo.doublesY1 : y1));
  // DOUBLES OVER GROUND (Austin 2026-12-04): past an extension's end, only above the walk line.
  if (geo.ext && Number.isFinite(geo.groundY)) {
    dY1 = Math.min(dY1, Math.round(geo.groundY));
    out.overGround = true;
  }
  const shift = Math.round(geo.shift || 0);
  const block = (bx, by) => {
    const v = [];
    for (let y = by; y < by + B; y += 2) for (let x = bx; x < bx + B; x += 2) v.push(lum(x, y));
    return v;
  };
  const blockMirror = (bx, by) => {
    const v = [];
    for (let y = by; y < by + B; y += 2) for (let x = bx; x < bx + B; x += 2) v.push(lum(2 * endX - x, y));
    return v;
  };
  const ncc = (a, b) => {
    const n = a.length;
    let ma = 0;
    let mb = 0;
    for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
    ma /= n;
    mb /= n;
    let sab = 0;
    let saa = 0;
    let sbb = 0;
    for (let i = 0; i < n; i++) {
      const da = a[i] - ma;
      const db = b[i] - mb;
      sab += da * db;
      saa += da * da;
      sbb += db * db;
    }
    return saa > 0 && sbb > 0 ? { r: sab / Math.sqrt(saa * sbb), sd: Math.sqrt(saa / n) } : { r: 0, sd: Math.sqrt(saa / n) };
  };
  for (let by = y0; by + B <= dY1; by += B) {
    for (let bx = endX + 8; bx + B <= x1; bx += B) {
      const a = block(bx, by);
      const m = 2 * endX - bx - B;
      const mir = m >= 0 ? ncc(a, blockMirror(bx, by)) : { r: 0, sd: 0 };
      if (mir.sd < 12) continue;
      out.blocks++;
      const sh = shift > 0 && bx - shift >= 0 ? ncc(a, block(bx - shift, by)) : { r: 0 };
      if (!(mir.r > 0.92 || sh.r > 0.92)) continue;
      // LEVEL ART (lane ext6): a block that matches itself moved half a block along is art level across
      // (a plaster wall's trim, a savanna's grass bands, a cave's dark gradient): it matches its own
      // mirror by nature, as the ground does under the walk line (DOUBLES OVER GROUND); no double.
      // Past an extension only, as DOUBLES OVER GROUND (the old edge's records stand as they were).
      if (geo.ext && geo.doublesLevel !== false && bx + B + B / 2 <= x1 && ncc(a, block(bx + B / 2, by)).r > 0.92) continue;
      out.doubles++;
    }
  }
  return out;
}

/**
 * SMALL STEP (Austin 2026-12-04): a step at the join of 8 to STEP_OK_MAX device px, with no hard edge
 * run (seam under 60) and nothing else wrong at that end, reads right in the pictures (the copied
 * ground a few px off the end's): no seam.
 */
export const STEP_OK_MAX = 15;

/** The defect classes a score shows, by the sweep's thresholds (rows are 2 device px). */
export function edgeDefects(s) {
  if (!s || !(s.rows > 0)) return [];
  const found = [];
  if (s.streaks >= 12) found.push('streaks');
  if (s.flat >= 24) found.push('flat');
  const otherwise = s.streaks >= 12 || s.flat >= 24 || s.doubles >= 3 || s.bare >= 24;
  const smallStep = s.seam < 60 && s.step <= STEP_OK_MAX && !otherwise;
  // A step at the join (s.step device px in s.steps windows) is a seam too, unless a small one at a clean end.
  if (s.seam >= 60 || (s.steps >= 1 && s.step >= 8 && !smallStep)) found.push('seam');
  if (s.doubles >= 3) found.push('doubles');
  if (s.bare >= 24) found.push('bare');
  return found;
}

/**
 * The known defects for a screen preset (tools/edge-sweep/known.json): `screens[preset]` beside the
 * screen-blind `streets`, each a street's list of classes (or { classes, why }).
 */
export function knownFor(known, screen) {
  const list = (k) => (Array.isArray(k) ? k : k?.classes || []);
  const all = {};
  for (const [tsid, k] of Object.entries(known?.streets || {})) all[tsid] = list(k);
  for (const [tsid, k] of Object.entries((screen && known?.screens?.[screen]) || {})) all[tsid] = [...new Set([...(all[tsid] || []), ...list(k)])];
  return all;
}

/**
 * FOREIGN (2026-12-03, Gregarious Towers: outdoor sky and grass past the end of a room; Footlands
 * Heath: a bright green slab past the end of a brown cave). PURE: the share of the area past the end
 * in the `after` picture (the sweep's ends/<tsid>.jpg, RGB) whose colour appears nowhere in the
 * `before` picture of the same screen (the street's own art and its v0.91.0 mirrors) nor before the
 * end in `after`. Colours are binned by hue (24), saturation (4) and value (4), grey and dark pixels
 * by value alone; a bin counts as present when it or a neighbour holds at least 0.2% of the
 * reference. `top` skips the HUD's toast. Gate class `foreign` at FOREIGN_MIN.
 * OWN COLOURS, ANY SCREEN (lane ext7, v0.96): `more` are further pictures of the same street's own art
 * (gate.mjs passes the before pictures of its other gate screens). The extension copies a window 600
 * to 1100 px in from the end, further back than the narrow screens' pictures reach: a bush or a
 * mushroom shelf from there read as foreign at 1000 x 650 though the street has it (29 of ext6's 44
 * foreign leftovers). Their colours count as the street's own.
 */
export const FOREIGN_MIN = 0.035;

/** The x (CSS px) where tools/edge-sweep/sweep.mjs starts an end's picture, for a view `vw` wide. */
export function endClipX(rec, vw) {
  if (rec.framed || rec.endCss >= vw - 4) return 0;
  return Math.max(0, Math.min(vw - 200, Math.round(Math.min(rec.endCss - 160, vw * 0.45))));
}
const FH = 24;
const FS = 4;
const FV = 4;

function colourBin(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const v = max;
  const s = max === 0 ? 0 : Math.round(((max - min) * 255) / max);
  const vb = Math.min(FV - 1, (v * FV) >> 8);
  if (s < 40 || v < 40) return (FH * FS) * FV + vb;
  let h;
  const d = max - min;
  if (max === r) h = ((g - b) / d + 6) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  const hb = Math.min(FH - 1, Math.floor((h / 6) * FH));
  const sb = Math.min(FS - 1, (s * FS) >> 8);
  return (hb * FS + sb) * FV + vb;
}

function presentBins(pic, x0, x1, top, into) {
  const { width, data } = pic;
  for (let y = top; y < pic.height; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * width + x) * 3;
      into.push(colourBin(data[i], data[i + 1], data[i + 2]));
    }
  }
}

export function foreignShare(before, after, endX, { top = 140, gap = 8, more = [] } = {}) {
  const NB = (FH * FS + 1) * FV;
  const ref = [];
  presentBins(before, 0, before.width, Math.min(top, before.height), ref);
  for (const pic of more) presentBins(pic, 0, pic.width, Math.min(top, pic.height), ref);
  presentBins(after, 0, Math.max(1, Math.min(after.width, Math.round(endX))), Math.min(top, after.height), ref);
  if (!ref.length) return 0;
  const count = new Uint32Array(NB);
  for (const b of ref) count[b] += 1;
  const minCount = Math.max(4, 0.002 * ref.length);
  const has = (b) => b >= 0 && b < NB && count[b] >= minCount;
  const present = new Uint8Array(NB);
  for (let b = 0; b < NB; b += 1) {
    const vb = b % FV;
    const rest = (b - vb) / FV;
    if (rest === FH * FS) {
      present[b] = has(b) || (vb > 0 && has(b - 1)) || (vb < FV - 1 && has(b + 1)) ? 1 : 0;
      continue;
    }
    const sb = rest % FS;
    const hb = (rest - sb) / FS;
    let p = false;
    for (const dh of [-1, 0, 1]) {
      const h2 = (hb + dh + FH) % FH;
      if (has((h2 * FS + sb) * FV + vb)) p = true;
    }
    for (const [ds, dv] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const s2 = sb + ds;
      const v2 = vb + dv;
      if (s2 >= 0 && s2 < FS && v2 >= 0 && v2 < FV && has((hb * FS + s2) * FV + v2)) p = true;
    }
    present[b] = p ? 1 : 0;
  }
  const past = [];
  presentBins(after, Math.min(after.width, Math.round(endX) + gap), after.width, Math.min(top, after.height), past);
  if (!past.length) return 0;
  let miss = 0;
  for (const b of past) if (!present[b]) miss += 1;
  return miss / past.length;
}

/**
 * SLAB (lane ext9, 2026-12-06): flat filled blocks past a street's end. Nightshade Woods' olive slab
 * (box COVER dropped its ground copies, so the extension's BACKSTOP stood bare 124 to 320 px past the
 * end at 1920 and 2560) passed every class above: its rows were not one colour end to end, only a block
 * of them. Two measures, both in world px (geo.ppw: device px per world px), on cells of SLAB_CELL world px:
 *   - `back`: the backstop as it shows: cells past the end that change when the backstop is hidden
 *     (`back`, the same view with street-ext-backstop off). The backstop is one flat colour by design,
 *     there to fill small gaps under the carried ground; a large block of it is the slab.
 *   - `flat`: the largest block past the end of one even colour (any source), and the largest block of
 *     that colour, as even, in the street just inside (`inside`): a plain cave wall or water carries on
 *     as itself; a block with no match inside is new.
 * Each: { area, w, h, x0 } of the largest block (x0: how far past the end it starts), `area` alone summed
 * for `back.total`. PURE and self-contained (sweep.mjs runs it in the page).
 */
export function slabScore(img, back, geo) {
  const CELL = 4;
  const { data, width } = img;
  const ppw = Number(geo.ppw) || 1;
  const c = Math.max(2, Math.round(CELL * ppw));
  const endX = Math.round(geo.endX);
  const x1 = Math.min(width - 1, Math.round(geo.stripX1));
  const y0 = Math.max(0, Math.round(geo.y0 || 0));
  const y1 = Math.min(img.height, Math.round(geo.y1 || img.height));
  const span = x1 - endX;
  const out = { back: null, flat: null };
  if (!(span > c * 4)) return out;
  const inX0 = Math.max(0, endX - Math.max(span, Math.round(400 * ppw)));
  const rows = Math.floor((y1 - y0) / c);
  const grid = (xa, xb) => ({ x0: xa, cols: Math.floor((xb - xa) / c) });
  const past = grid(endX + 2, x1);
  const inside = grid(inX0, endX - 2);
  const s = Math.max(1, Math.floor(c / 4));
  /** Largest 4-neighbour group of cells where ok(i) and join(i, j). */
  const groups = (g, ok, join) => {
    const n = g.cols * rows;
    const seen = new Uint8Array(n);
    const found = [];
    for (let i0 = 0; i0 < n; i0++) {
      if (seen[i0] || !ok(i0)) continue;
      seen[i0] = 1;
      const stack = [i0];
      let cells = 0;
      let cx0 = Infinity;
      let cx1 = -1;
      let cy0 = Infinity;
      let cy1 = -1;
      while (stack.length) {
        const i = stack.pop();
        cells++;
        const cx = i % g.cols;
        const cy = (i - cx) / g.cols;
        cx0 = Math.min(cx0, cx);
        cx1 = Math.max(cx1, cx);
        cy0 = Math.min(cy0, cy);
        cy1 = Math.max(cy1, cy);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= g.cols || ny >= rows) continue;
          const j = ny * g.cols + nx;
          if (seen[j] || !ok(j) || !join(i, j)) continue;
          seen[j] = 1;
          stack.push(j);
        }
      }
      found.push({ cells, cx0, cx1, cy0, cy1, i0 });
    }
    return found.sort((a, b) => b.cells - a.cells);
  };
  const box = (g, b) => (b ? { area: Math.round(b.cells * CELL * CELL), w: (b.cx1 - b.cx0 + 1) * CELL, h: (b.cy1 - b.cy0 + 1) * CELL, x0: Math.round(((g.x0 + b.cx0 * c) - endX) / ppw) } : null);
  // The backstop as it shows.
  if (back && back.length === data.length) {
    const on = new Uint8Array(past.cols * rows);
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < past.cols; cx++) {
        let n = 0;
        let d = 0;
        for (let y = y0 + cy * c; y < y0 + (cy + 1) * c; y += s) {
          for (let x = past.x0 + cx * c; x < past.x0 + (cx + 1) * c; x += s) {
            const i = (y * width + x) * 4;
            n++;
            if (Math.abs(data[i] - back[i]) + Math.abs(data[i + 1] - back[i + 1]) + Math.abs(data[i + 2] - back[i + 2]) > 24) d++;
          }
        }
        on[cy * past.cols + cx] = d * 2 >= n ? 1 : 0;
      }
    }
    const g = groups(past, (i) => on[i] === 1, () => true);
    out.back = { ...(box(past, g[0]) || { area: 0, w: 0, h: 0, x0: 0 }), total: Math.round(g.reduce((t, b) => t + b.cells, 0) * CELL * CELL) };
  }
  // Even cells (each channel within 4 over the cell) and their colour.
  const even = (g) => {
    const col = new Float32Array(g.cols * rows * 3);
    const ok = new Uint8Array(g.cols * rows);
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < g.cols; cx++) {
        const lo = [255, 255, 255];
        const hi = [0, 0, 0];
        const sum = [0, 0, 0];
        let n = 0;
        for (let y = y0 + cy * c; y < y0 + (cy + 1) * c; y += s) {
          for (let x = g.x0 + cx * c; x < g.x0 + (cx + 1) * c; x += s) {
            const i = (y * width + x) * 4;
            n++;
            for (let k = 0; k < 3; k++) {
              const v = data[i + k];
              if (v < lo[k]) lo[k] = v;
              if (v > hi[k]) hi[k] = v;
              sum[k] += v;
            }
          }
        }
        const j = cy * g.cols + cx;
        ok[j] = hi[0] - lo[0] <= 4 && hi[1] - lo[1] <= 4 && hi[2] - lo[2] <= 4 ? 1 : 0;
        for (let k = 0; k < 3; k++) col[j * 3 + k] = sum[k] / n;
      }
    }
    const near = (i, j, tol) => Math.abs(col[i * 3] - col[j * 3]) + Math.abs(col[i * 3 + 1] - col[j * 3 + 1]) + Math.abs(col[i * 3 + 2] - col[j * 3 + 2]) <= tol;
    return { col, ok, near };
  };
  const ep = even(past);
  const pg = groups(past, (i) => ep.ok[i] === 1, (i, j) => ep.near(i, j, 9));
  if (pg[0]) {
    const top = pg[0];
    const rgb = [0, 1, 2].map((k) => Math.round(ep.col[top.i0 * 3 + k]));
    let match = 0;
    if (inside.cols > 0) {
      const ei = even(inside);
      const like = (i) => ei.ok[i] === 1 && Math.abs(ei.col[i * 3] - rgb[0]) + Math.abs(ei.col[i * 3 + 1] - rgb[1]) + Math.abs(ei.col[i * 3 + 2] - rgb[2]) <= 18;
      const ig = groups(inside, like, (i, j) => ei.near(i, j, 9));
      match = ig[0] ? Math.round(ig[0].cells * CELL * CELL) : 0;
    }
    out.flat = { ...box(past, top), rgb, inside: match };
  }
  return out;
}

/**
 * HOLES (#1042, lane ext9): sky the edge reach uncovers inside the street. `a`: the view as drawn (the
 * far layers on the edge reach), `b`: the same view with every far layer on Glitch's slide (reachCap 0),
 * `sky`: the street's sky gradient alone (all RGBA, device px). A cell (HOLE_CELL world px) is new sky
 * where most of it is the sky in `a` and art in `b`; groups of such cells left of the street's end
 * (geo.endX) are holes. `enclosed`: no cell beside it is sky in `b` (sky showing through the art, as
 * Switchback's orange block), as against a far hill's edge moving over open sky; `below`: it reaches
 * under geo.horizonY (device px; the end's walk line less 60 world px). `net`: each hole's part under
 * that line less `closed`, the sky Glitch's slide shows and the view as drawn covers on its rows within
 * geo.reach (world px) of it (a moved gap); holes at the view's left edge are not weighed. `area`:
 * `net` when 1,600 world px or more. Each: { area, w,
 * h, x, y } in world px (x, y: its top-left from the view's left and top), at least 400 px. PURE and self-contained (in the page).
 */
export function holeScore(a, b, sky, geo) {
  const CELL = 4;
  // HOLE_MIN: a hole is at least this many world px (Switchback's was 132 x 40); smaller groups are a
  // far layer's anti-aliased edge or a moving creature.
  const MIN_AREA = 400;
  const { width } = a;
  const ppw = Number(geo.ppw) || 1;
  const c = Math.max(2, Math.round(CELL * ppw));
  const x0 = Math.max(0, Math.round(geo.x0 || 0));
  const x1 = Math.min(width - 1, Math.round(geo.endX) - 2);
  const y0 = Math.max(0, Math.round(geo.y0 || 0));
  const y1 = Math.min(a.height, Math.round(geo.y1 || a.height));
  const cols = Math.floor((x1 - x0) / c);
  const rows = Math.floor((y1 - y0) / c);
  const out = { holes: [], enclosed: 0, below: 0, lost: 0, net: 0, area: 0 };
  if (!(cols > 0 && rows > 0) || !b || !sky) return out;
  const near = (d, i) => Math.abs(d[i] - sky[i]) <= 6 && Math.abs(d[i + 1] - sky[i + 1]) <= 6 && Math.abs(d[i + 2] - sky[i + 2]) <= 6;
  const off = (d, i) => Math.abs(d[i] - sky[i]) + Math.abs(d[i + 1] - sky[i + 1]) + Math.abs(d[i + 2] - sky[i + 2]) > 18;
  const s = Math.max(1, Math.floor(c / 4));
  const fresh = new Uint8Array(cols * rows);
  const skyB = new Uint8Array(cols * rows);
  // Lost: art in the view as drawn where Glitch's slide shows sky under the line (the same layer's
  // gaps, moved).
  const lost = new Uint8Array(cols * rows);
  let lostCells = 0;
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let n = 0;
      let f = 0;
      let k = 0;
      let l = 0;
      for (let y = y0 + cy * c; y < y0 + (cy + 1) * c; y += s) {
        for (let x = x0 + cx * c; x < x0 + (cx + 1) * c; x += s) {
          const i = (y * width + x) * 4;
          n++;
          if (near(a.data, i) && off(b.data, i)) f++;
          if (near(b.data, i)) k++;
          if (near(b.data, i) && off(a.data, i)) l++;
        }
      }
      if (l * 2 >= n && Number.isFinite(geo.horizonY) && y0 + (cy + 1) * c > geo.horizonY) {
        lost[cy * cols + cx] = 1;
        lostCells++;
      }
      fresh[cy * cols + cx] = f * 2 >= n ? 1 : 0;
      skyB[cy * cols + cx] = k * 2 >= n ? 1 : 0;
    }
  }
  const seen = new Uint8Array(cols * rows);
  for (let i0 = 0; i0 < cols * rows; i0++) {
    if (seen[i0] || !fresh[i0]) continue;
    seen[i0] = 1;
    const stack = [i0];
    let cells = 0;
    let under = 0;
    let open = false;
    let bx0 = Infinity;
    let bx1 = -1;
    let by0 = Infinity;
    let by1 = -1;
    while (stack.length) {
      const i = stack.pop();
      cells++;
      const cx = i % cols;
      const cy = (i - cx) / cols;
      if (Number.isFinite(geo.horizonY) && y0 + (cy + 1) * c > geo.horizonY) under++;
      bx0 = Math.min(bx0, cx);
      bx1 = Math.max(bx1, cx);
      by0 = Math.min(by0, cy);
      by1 = Math.max(by1, cy);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const j = ny * cols + nx;
        if (fresh[j]) {
          if (!seen[j]) {
            seen[j] = 1;
            stack.push(j);
          }
        } else if (skyB[j]) open = true;
      }
    }
    const area = cells * CELL * CELL;
    if (area < MIN_AREA) continue;
    const bottom = y0 + (by1 + 1) * c;
    // The sky this move closes beside the hole: its rows, within one reach either side (a moved gap
    // closes on one side what it opens on the other; a layer that runs out closes nothing).
    const r = Math.ceil((Number(geo.reach) || 0) * ppw / c) + 1;
    let near = 0;
    for (let cy = by0; cy <= by1; cy++) for (let cx = Math.max(0, bx0 - r); cx <= Math.min(cols - 1, bx1 + r); cx++) near += lost[cy * cols + cx];
    const hole = { area, under: under * CELL * CELL, closed: near * CELL * CELL, edge: bx0 === 0, w: (bx1 - bx0 + 1) * CELL, h: (by1 - by0 + 1) * CELL, x: Math.round((x0 + bx0 * c) / ppw), y: Math.round((y0 + by0 * c) / ppw), enclosed: !open, below: Number.isFinite(geo.horizonY) && bottom > geo.horizonY };
    out.holes.push(hole);
  }
  out.holes.sort((p, q) => q.area - p.area);
  for (const h of out.holes) {
    if (h.enclosed) out.enclosed += h.area;
    out.below += h.under;
    // At the view's left edge the gap's other side is out of view: not weighed.
    if (!h.edge) out.net += Math.max(0, h.under - h.closed);
  }
  // Counted: the new sky under the walk line less the sky the same layers now cover there. A far
  // forest moved over a red sky opens gaps between its trunks and closes as many (no hole); a layer
  // that runs out (Switchback's cave) opens sky and closes none.
  // Under 40 x 40 world px net is noise (a moved trunk's soft edge, a creature).
  out.lost = lostCells * CELL * CELL;
  out.area = out.net >= 1600 ? out.net : 0;
  out.holes = out.holes.slice(0, 8);
  return out;
}

/**
 * SLAB (lane ext9): the backstop showing as a block past the end (slabScore `back`): at least SLAB_MIN_W
 * by SLAB_MIN_H world px in one piece. Nightshade Woods' olive slab was ~200 x 120. The backstop is
 * there to fill small gaps under the carried ground (a sliver between two hills is right).
 */
export const SLAB_MIN_W = 48;
export const SLAB_MIN_H = 32;
export const slabDefect = (slab) => Boolean(slab?.back && slab.back.w >= SLAB_MIN_W && slab.back.h >= SLAB_MIN_H && slab.back.area >= SLAB_MIN_W * SLAB_MIN_H);
