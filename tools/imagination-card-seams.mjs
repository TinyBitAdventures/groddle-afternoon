/**
 * Seals the pale seams in the Imagination card art (#1174).
 *
 * JPEXS exports each Flash shape as one <g id="shapeN"> of filled paths whose shared edges are the
 * very same segments (Flash stores a shape as edges with a fill on each side). A browser
 * anti-aliases each path on its own, so a pixel on a shared edge is part-covered twice and the
 * background shows through: thin light lines between the soil bands, down the grass blades, inside
 * the outlines. Flash drew all of a shape's fills in one pass and had no seams.
 *
 * The fix is an underlay at the bottom of each shape: a hairline stroke along every edge two opaque
 * fills share, in the colour (or the gradient: userSpaceOnUse, so it lines up) of the fill painted
 * first of the two, in screen px (vector-effect="non-scaling-stroke") so it covers the edge pixel at
 * any size the card is drawn. The fills then paint over it as before: where the later fill covers
 * part of an edge pixel, the rest shows the earlier fill's colour instead of the background, which
 * is what an exact coverage render gives. Nothing is drawn over the fills, so no fill grows over
 * another; an edge with no fill on its other side (a shape's silhouette) gets no underlay, so the
 * outline does not grow.
 *  - A fill all of whose edges are shared is underlaid by reference: <use> of the path itself,
 *    stroked (its id and vector-effect go on the path, which has no stroke of its own, so it draws
 *    as before).
 *  - The other shared edges are written out once each, chained, as an open stroked path.
 * Left out: fills that are not opaque (fill-opacity below 1, a gradient with a see-through stop),
 * whose edges would show the underlay through them, and paths that already have a stroke.
 */

/** The underlay's width in screen px: half of it falls each side of an edge. */
export const SEAM_STROKE_PX = 0.75;
/** Marks a sealed file (the builder seals the JPEXS export; sealing twice is a no-op). */
export const SEAM_MARK = 'data-seams="sealed"';

const attr = (tag, name) => (new RegExp(`\\s${name}="([^"]*)"`).exec(tag) || [])[1];

/** Ids of gradients with a stop that is not fully opaque. */
function seeThroughGradients(svg) {
  const out = new Set();
  for (const [, id, body] of svg.matchAll(/<(?:linear|radial)Gradient\b[^>]*\sid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:linear|radial)Gradient>/g)) {
    if ([...body.matchAll(/stop-opacity="([^"]*)"/g)].some(([, v]) => Number(v) < 1)) out.add(id);
  }
  return out;
}

/** Is this path tag an opaque fill with no stroke of its own? */
export function sealable(tag, seeThrough) {
  const fill = attr(tag, 'fill');
  if (!fill || fill === 'none') return false;
  const stroke = attr(tag, 'stroke');
  if (stroke && stroke !== 'none') return false;
  const op = attr(tag, 'fill-opacity');
  if (op !== undefined && Number(op) < 1) return false;
  const url = /^url\(#([^)]+)\)$/.exec(fill);
  if (url && seeThrough.has(url[1])) return false;
  return true;
}

/**
 * A JPEXS path's segments: [from, to, control] point strings ('' control for a line). Its paths use
 * absolute M, L and Q only, with repeated coordinates after a command.
 */
export function segmentsOf(d) {
  const out = [];
  let cur = null;
  let cmd = null;
  const tok = d.match(/[A-Za-z]|-?\d*\.?\d+(?:[eE][-+]?\d+)?/g) || [];
  for (let i = 0; i < tok.length;) {
    if (/[A-Za-z]/.test(tok[i])) {
      cmd = tok[i++];
      if (!/^[MLQ]$/.test(cmd)) throw new Error(`segmentsOf: unexpected command ${cmd}`);
      continue;
    }
    if (cmd === 'M') { cur = `${tok[i]} ${tok[i + 1]}`; i += 2; cmd = 'L'; continue; }
    if (cmd === 'L') { const p = `${tok[i]} ${tok[i + 1]}`; i += 2; if (p !== cur) out.push([cur, p, '']); cur = p; continue; }
    const c = `${tok[i]} ${tok[i + 1]}`;
    const p = `${tok[i + 2]} ${tok[i + 3]}`;
    i += 4;
    if (p !== cur) out.push([cur, p, c]);
    cur = p;
  }
  return out;
}

/** The same edge whichever way it runs. */
export const edgeKey = ([a, b, c]) => (a < b ? `${a}|${b}|${c}` : `${b}|${a}|${c}`);

/** A coordinate as short as it goes: 2 decimals at most, no leading zero ("-.35"). */
const num = (v) => String(Math.round(v * 100) / 100).replace(/^(-?)0\./, '$1.');
const pt = (s) => s.split(' ').map(Number);
/** A pair, separated as SVG path data needs ("1.5-2", ".5.25", "3 4"). */
function pair(x, y, prevEnd = '') {
  const a = num(x);
  const b = num(y);
  const sep = (prev, next) => (next.startsWith('-') || (next.startsWith('.') && prev.includes('.')) ? '' : ' ');
  const last = (prevEnd.match(/-?\d*\.?\d+$/) || [''])[0];
  return `${last ? sep(last, a) : ''}${a}${sep(a, b)}${b}`;
}

/** Segments chained into an open path's d, relative after each run's start, each run drawn once. */
export function chainD(segs) {
  let d = '';
  let at = null;
  let last = '';
  // A command letter only where it changes (SVG repeats the last one for more numbers).
  const put = (letter, nums) => {
    d += letter === last ? pair(nums[0], nums[1], d) : `${letter}${pair(nums[0], nums[1])}`;
    for (let i = 2; i < nums.length; i += 2) d += pair(nums[i], nums[i + 1], d);
    last = letter;
  };
  for (const [a, b, c] of segs) {
    const [x0, y0] = pt(a);
    if (a !== at) { d += `M${pair(x0, y0)}`; last = 'M'; }
    const [x1, y1] = pt(b);
    if (c) {
      const [cx, cy] = pt(c);
      put('q', [cx - x0, cy - y0, x1 - x0, y1 - y0]);
    } else put('l', [x1 - x0, y1 - y0]);
    at = b;
  }
  return d;
}

/** The SVG text with its seams sealed (marked SEAM_MARK); `stats` counts what was done. A sealed file, or one with no shared edges, comes back as it is. */
export function sealSeams(svg, stats = { shapes: 0, byUse: 0, edges: 0 }) {
  if (svg.includes(SEAM_MARK)) return svg;
  const seeThrough = seeThroughGradients(svg);
  const W = `stroke-width="${SEAM_STROKE_PX}" stroke-linejoin="round"`;
  let n = 0;
  let touched = false;
  const out = svg.replace(/(<g id="shape\d+">)([\s\S]*?)(\n\s*<\/g>)/g, (all, open, body, close) => {
    const tags = [...body.matchAll(/<path\b[^>]*\/>/g)].map((m) => m[0]);
    const opaque = tags.map((t, i) => (sealable(t, seeThrough) ? i : -1)).filter((i) => i >= 0);
    if (opaque.length < 2) return all;
    const segs = new Map(opaque.map((i) => [i, segmentsOf(attr(tags[i], 'd') || '')]));
    // Which opaque fills each edge borders, in paint order.
    const sides = new Map();
    for (const i of opaque) for (const k of new Set(segs.get(i).map(edgeKey))) sides.set(k, [...(sides.get(k) || []), i]);
    const shared = (s) => sides.get(edgeKey(s)).length > 1;
    const whole = new Set(opaque.filter((i) => segs.get(i).length && segs.get(i).every(shared)));
    const covered = new Set();
    for (const i of whole) for (const s of segs.get(i)) covered.add(edgeKey(s));
    // The rest of the shared edges, each once, owned by the fill painted first.
    const loose = new Map();
    for (const i of opaque) {
      for (const s of segs.get(i)) {
        const k = edgeKey(s);
        if (!shared(s) || covered.has(k) || sides.get(k)[0] !== i) continue;
        covered.add(k);
        loose.set(i, [...(loose.get(i) || []), s]);
      }
    }
    if (!whole.size && !loose.size) return all;
    stats.shapes++;
    touched = true;
    const indent = `\n${(/\n([ \t]*)<path/.exec(body) || [, '      '])[1]}`;
    const under = [];
    const ids = new Map();
    for (const i of opaque) {
      if (whole.has(i)) {
        const id = `seam${n++}`;
        ids.set(i, id);
        stats.byUse++;
        under.push(`<use xlink:href="#${id}" stroke="${attr(tags[i], 'fill')}" ${W}/>`);
      }
      if (loose.has(i)) {
        stats.edges += loose.get(i).length;
        under.push(`<path d="${chainD(loose.get(i))}" fill="none" stroke="${attr(tags[i], 'fill')}" ${W} vector-effect="non-scaling-stroke"/>`);
      }
    }
    let i = -1;
    const next = body.replace(/<path\b[^>]*\/>/g, (tag) => {
      i++;
      if (!ids.has(i)) return tag;
      return tag.replace(/^<path\b/, `<path id="${ids.get(i)}"`).replace(/\sstroke="none"/, '').replace(/\/>$/, ' vector-effect="non-scaling-stroke"/>');
    });
    return `${open}${indent}${under.join(indent)}${next}${close}`;
  });
  return touched ? out.replace(/<svg\b/, `<svg ${SEAM_MARK}`) : svg;
}
