/**
 * #1174: the Imagination card art (assets/imagination/cards, JPEXS SVGs of imagination_cards.swf)
 * showed thin pale lines in a browser wherever two fills of a shape meet: the soil bands and grass
 * blades of Soil Appreciation and Light Green Thumb, the inside of every outline. Each fill is
 * anti-aliased on its own, so the background shows through a shared edge; Flash had no seams.
 * build-imagination.mjs now seals them (tools/imagination-card-seams.mjs): a hairline underlay,
 * in screen px, along every edge two opaque fills share, under the fills, so no fill grows.
 * Run: node --test tests/card-art-seams-1174.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { SEAM_MARK, edgeKey, sealSeams, sealable, segmentsOf } from '../tools/imagination-card-seams.mjs';

const DIR = new URL('../public/assets/imagination/cards/', import.meta.url);
const files = readdirSync(DIR).filter((f) => f.endsWith('.svg')).sort();
const read = (f) => readFileSync(new URL(f, DIR), 'utf8');
const attr = (tag, name) => (new RegExp(`\\s${name}="([^"]*)"`).exec(tag) || [])[1];
const seeThrough = (svg) => new Set([...svg.matchAll(/<(?:linear|radial)Gradient\b[^>]*\sid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:linear|radial)Gradient>/g)]
  .filter(([, , body]) => [...body.matchAll(/stop-opacity="([^"]*)"/g)].some(([, v]) => Number(v) < 1)).map(([, id]) => id));

/** An underlay chain's segments, absolute again ("M x y" then relative l and q). */
function chainSegments(d) {
  const tok = d.match(/[A-Za-z]|-?\d*\.?\d+(?:[eE][-+]?\d+)?/g);
  const f = (v) => String(Math.round(v * 100) / 100);
  const out = [];
  let cmd = null;
  let x = 0;
  let y = 0;
  for (let i = 0; i < tok.length;) {
    if (/[A-Za-z]/.test(tok[i])) { cmd = tok[i++]; continue; }
    const n = (k) => Number(tok[i + k]);
    if (cmd === 'M') { x = n(0); y = n(1); i += 2; continue; }
    if (cmd === 'l') { const [x1, y1] = [x + n(0), y + n(1)]; out.push([`${f(x)} ${f(y)}`, `${f(x1)} ${f(y1)}`, '']); [x, y] = [x1, y1]; i += 2; continue; }
    if (cmd === 'q') { const c = `${f(x + n(0))} ${f(y + n(1))}`; const [x1, y1] = [x + n(2), y + n(3)]; out.push([`${f(x)} ${f(y)}`, `${f(x1)} ${f(y1)}`, c]); [x, y] = [x1, y1]; i += 4; continue; }
    throw new Error(`unexpected ${cmd}`);
  }
  return out;
}
/** Point strings as numbers, so "230.0 5.25" and "230 5.25" are the same point. */
const norm = (s) => s.split(' ').map(Number).join(' ');
const key = ([a, b, c]) => edgeKey([norm(a), norm(b), c && norm(c)]);

/** Every shape's shared opaque edges, and the edges its underlay covers. */
function audit(svg) {
  const st = seeThrough(svg);
  const shapes = [];
  for (const [, body] of svg.matchAll(/<g id="shape\d+">([\s\S]*?)\n\s*<\/g>/g)) {
    const items = [...body.matchAll(/<(?:path|use)\b[^>]*\/>/g)].map((m) => m[0]);
    const firstFill = items.findIndex((t) => t.startsWith('<path') && attr(t, 'fill') !== 'none');
    const fills = items.filter((t) => t.startsWith('<path') && attr(t, 'fill') !== 'none');
    const opaque = fills.filter((t) => sealable(t, st));
    const sides = new Map();
    for (const t of opaque) for (const k of new Set(segmentsOf(attr(t, 'd')).map(key))) sides.set(k, (sides.get(k) || 0) + 1);
    const shared = [...sides].filter(([, n]) => n > 1).map(([k]) => k);
    const covered = new Set();
    const underlay = items.filter((t, i) => i < firstFill || firstFill < 0);
    for (const t of underlay) {
      if (t.startsWith('<use')) {
        const id = attr(t, 'xlink:href').slice(1);
        const target = fills.find((p) => attr(p, 'id') === id);
        assert.ok(target, `underlay use of #${id} in its own shape`);
        assert.equal(attr(t, 'stroke'), attr(target, 'fill'), `#${id} underlay in its own fill`);
        assert.equal(attr(target, 'vector-effect'), 'non-scaling-stroke');
        for (const s of segmentsOf(attr(target, 'd'))) covered.add(key(s));
      } else {
        assert.equal(attr(t, 'fill'), 'none');
        assert.equal(attr(t, 'vector-effect'), 'non-scaling-stroke');
        for (const s of chainSegments(attr(t, 'd'))) covered.add(key(s));
      }
    }
    // Nothing paints over a fill: no fill strokes its own edge, no underlay after the first fill.
    const late = items.slice(Math.max(firstFill, 0)).filter((t) => t.startsWith('<use') || (t.startsWith('<path') && attr(t, 'fill') === 'none' && attr(t, 'vector-effect')));
    shapes.push({ shared, covered, late, strokedFills: fills.filter((t) => (attr(t, 'stroke') || 'none') !== 'none' && !attr(t, 'ffdec:has-small-stroke')) });
  }
  return shapes;
}

test('#1174: every edge two opaque fills of a card shape share has its seam underlay', () => {
  assert.equal(files.length, 120);
  let shared = 0;
  const open = [];
  for (const f of files) {
    for (const s of audit(read(f))) {
      shared += s.shared.length;
      const left = s.shared.filter((k) => !s.covered.has(k));
      if (left.length) open.push(`${f}: ${left.length} of ${s.shared.length} shared edges unsealed`);
      assert.deepEqual(s.late, [], `${f}: an underlay drawn over a fill`);
      assert.deepEqual(s.strokedFills, [], `${f}: a fill strokes its own edge (it would grow)`);
    }
  }
  assert.ok(shared > 40000, `${shared} shared edges`);
  assert.deepEqual(open.slice(0, 10), [], `${open.length} shapes with seams left`);
});

test('#1174: the cards the report names are sealed, and each sealed file says so', () => {
  for (const f of ['art_skill_soilappreciation.svg', 'art_skill_lightgreenthumb.svg', 'art_skill_animalkinship.svg']) {
    const svg = read(f);
    assert.ok(svg.includes(SEAM_MARK), f);
    assert.match(svg, /<use xlink:href="#seam\d+" stroke="[^"]+" stroke-width="0\.75" stroke-linejoin="round"\/>|<path d="M[^"]+" fill="none" stroke="[^"]+" stroke-width="0\.75" stroke-linejoin="round" vector-effect="non-scaling-stroke"\/>/, `${f}: an underlay`);
    assert.equal(sealSeams(svg), svg, `${f}: sealing again changes nothing`);
  }
});

test('#1174: sealSeams underlays a shared edge in the first fill\'s paint, and leaves the outline and see-through fills alone', () => {
  // Two squares sharing the edge x=10, a translucent third square sharing x=20, as JPEXS writes a shape.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 30 10">
  <defs>
    <g id="shape0">
      <path d="M0.0 0.0 L10.0 0.0 10.0 10.0 0.0 10.0 0.0 0.0" fill="#ff0000" fill-rule="evenodd" stroke="none"/>
      <path d="M10.0 0.0 L20.0 0.0 20.0 10.0 10.0 10.0 10.0 0.0" fill="url(#gradient0)" fill-rule="evenodd" stroke="none"/>
      <path d="M20.0 0.0 L30.0 0.0 30.0 10.0 20.0 10.0 20.0 0.0" fill="#0000ff" fill-opacity="0.5" fill-rule="evenodd" stroke="none"/>
    </g>
  </defs>
</svg>`;
  const stats = { shapes: 0, byUse: 0, edges: 0 };
  const out = sealSeams(svg, stats);
  assert.deepEqual(stats, { shapes: 1, byUse: 0, edges: 1 });
  assert.match(out, /<g id="shape0">\n {6}<path d="M10 0l0 10" fill="none" stroke="#ff0000" stroke-width="0\.75" stroke-linejoin="round" vector-effect="non-scaling-stroke"\/>\n {6}<path d="M0\.0 0\.0/,
    'the shared edge, once, in the red fill painted first, under both fills');
  assert.equal((out.match(/stroke="(?!none)/g) || []).length, 1, 'no fill strokes its outline; the translucent square has no underlay');
  assert.ok(out.startsWith(`<svg ${SEAM_MARK}`));
  assert.equal(sealSeams(out), out);
  // A fill whose every edge is shared is underlaid whole, by reference.
  const ring = `<svg xmlns:xlink="http://www.w3.org/1999/xlink"><g id="shape1">
      <path d="M0.0 0.0 L4.0 0.0 4.0 4.0 0.0 4.0 0.0 0.0 M1.0 1.0 L1.0 3.0 3.0 3.0 3.0 1.0 1.0 1.0" fill="#222222" fill-rule="evenodd" stroke="none"/>
      <path d="M1.0 1.0 L3.0 1.0 3.0 3.0 1.0 3.0 1.0 1.0" fill="#cccccc" fill-rule="evenodd" stroke="none"/>
    </g></svg>`;
  const sealed = sealSeams(ring);
  assert.match(sealed, /<use xlink:href="#seam0" stroke="#cccccc" stroke-width="0\.75" stroke-linejoin="round"\/>/);
  assert.match(sealed, /<path id="seam0" d="M1\.0 1\.0 L3\.0 1\.0 3\.0 3\.0 1\.0 3\.0 1\.0 1\.0" fill="#cccccc" fill-rule="evenodd" vector-effect="non-scaling-stroke"\/>/);
  assert.doesNotMatch(sealed, /fill="#222222"[^>]*stroke="(?!none)/, 'the outline ring is not stroked');
});
