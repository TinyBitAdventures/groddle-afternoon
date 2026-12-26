// Brushes for clothes in the manner of Tiny Speck's: four flat tones, no outlines, creases as brush strokes. Ours, CC0.
const r = (v) => Math.round(v); const lerp = (a, b, t) => a + (b - a) * t;
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; const jig = (k) => (rnd() - 0.5) * 2 * k;
/** Their four tones: 255, 242, 224 and 166 of a tint; the shade a little cooler. */
const tones = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); const k = (f, cool = 0) => '#' + c.map((v, i) => Math.max(0, Math.min(255, Math.round(v * f + (i === 2 ? cool : 0)))).toString(16).padStart(2, '0')).join(''); return { l: hex, m: k(0.935), s: k(0.845, 2), d: k(0.62, 4), x: k(0.5, 4) }; };
/** A line through points; a third value of 1 keeps a point sharp, as their brush leaves some. */
function through(p, close = false) { p = p.map(([x, y, k]) => [Math.round(x), Math.round(y), k]); const n = p.length; const g = (i) => (close ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]); let d = `M${r(p[0][0])} ${r(p[0][1])}`;
  for (let i = 0; i < (close ? n : n - 1); i += 1) { const [a, b, c, e] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; const k = 0.17; const kb = b[2] ? 0 : k; const kc = c[2] ? 0 : k; const v = [(c[0] - a[0]) * kb, (c[1] - a[1]) * kb, c[0] - b[0] - (e[0] - b[0]) * kc, c[1] - b[1] - (e[1] - b[1]) * kc, c[0] - b[0], c[1] - b[1]].map(r); d += v[0] || v[1] || v[2] !== v[4] || v[3] !== v[5] ? `c${v.join(' ').replace(/ -/g, '-')}` : `l${v[4]} ${v[5]}`.replace(' -', '-'); } return d + (close ? 'Z' : ''); }
const blob = (p, f, o = 1) => `<path d="${through(p, true)}" fill="${f}"${o < 1 ? ` fill-opacity="${o}"` : ''}/>`;
let defs = []; let clips = 0; const clip = (d, inner) => { const id = `k${(clips += 1)}`; defs.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`); return `<g clip-path="url(#${id})">${inner}</g>`; };
/** A crease: a brush stroke, pointed at both ends, fattest a third from its root; it bends by `bow`. */
function crease(x0, y0, x1, y1, w, f, bow = 0, fat = 0.3, o = 1) { const L = []; const R = []; const dx = x1 - x0; const dy = y1 - y0; const len = Math.hypot(dx, dy) || 1; const nx = -dy / len; const ny = dx / len; const N = 5;
  for (let i = 1; i < N; i += 1) { const t = i / N; const q = t < fat ? t / fat : (1 - t) / (1 - fat); const h = (w / 2) * Math.pow(Math.max(0, q), 0.75) * (1 + jig(0.18)); const b = Math.sin(Math.PI * t) * bow; const cx = x0 + dx * t + nx * b; const cy = y0 + dy * t + ny * b; L.push([cx + nx * h, cy + ny * h]); R.push([cx - nx * h * (0.7 + rnd() * 0.5), cy - ny * h]); }
  return blob([[x0, y0, 1], ...L, [x1, y1, 1], ...R.reverse()], f, o); }

export const start = (n) => { defs = []; clips = 0; seed = n; }; export const allDefs = () => defs;
export { r, lerp, rnd, jig, tones, through, blob, clip, crease };
