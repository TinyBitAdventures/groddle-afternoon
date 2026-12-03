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
 *     a little inside (Oktyabrya's lip ending in a straight line);
 *   - doubles: picture blocks past the end, above the ground band, matching the art just inside
 *     mirrored about the end or shifted by the strip's width (a tree standing twice);
 *   - bare (street extensions, phase 2): rows past the end that are the street's plain sky (the
 *     same pixels as a shot of the sky gradient alone, `geo.sky`) where the street just inside has
 *     art in most of the row: the far layers and the extension left the gradient showing.
 * PURE and self-contained (no imports, no outer names): sweep.mjs runs it inside the page on the
 * screenshot, tests run it on drawn test pictures.
 */
export function scoreEdge(img, geo) {
  const { data, width, height } = img;
  const endX = Math.round(geo.endX);
  const x1 = Math.min(width - 1, Math.round(geo.stripX1));
  const span = x1 - endX - 8;
  const out = { rows: 0, streaks: 0, flat: 0, seam: 0, doubles: 0, bare: 0, blocks: 0, span };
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
  // Doubles: 24 px blocks past the end above `doublesY1`, against the end mirrored and shifted.
  const B = 24;
  const dY1 = Math.min(y1, Math.round(Number.isFinite(geo.doublesY1) ? geo.doublesY1 : y1));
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
      if (mir.r > 0.92 || sh.r > 0.92) out.doubles++;
    }
  }
  return out;
}

/** The defect classes a score shows, by the sweep's thresholds (rows are 2 device px). */
export function edgeDefects(s) {
  if (!s || !(s.rows > 0)) return [];
  const found = [];
  if (s.streaks >= 12) found.push('streaks');
  if (s.flat >= 24) found.push('flat');
  if (s.seam >= 60) found.push('seam');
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
