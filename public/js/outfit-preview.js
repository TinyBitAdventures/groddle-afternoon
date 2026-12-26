/**
 * A dressed Groddle figure as plain SVG (clothing-maker/check.mjs): the avatar rig's own draw lists, for looking
 * at an outfit drawing (js/outfit-svg.js) in a few poses without a browser. The sandbox page itself paints with
 * js/avatar-compositor.js. Pure; the caller hands in base.json and the articles.
 */
import { applyCM, drawListBounds, expandRig, frameDrawList, lookMatrices, mulM, slotAssignments } from './avatar-rig.js?v=c3559f28';
import { drawnArticle } from './outfit-svg.js?v=e56e86aa';

/** The poses shown, by rig frame: standing, two steps, a jump, arms up, and climbing seen from behind. */
export const PREVIEW_POSES = Object.freeze([['Standing', 801], ['Walking', 104], ['Walking', 110], ['Jumping', 200], ['Climbing', 1145], ['Climbing', 1154]]);

const n = (v) => Number(v.toFixed(3));
const rgb = (c) => `rgb(${c.slice(0, 3).map(Math.round).join(',')})`;

export function outfitSvg({ base, articles, look, pieces, poses = PREVIEW_POSES, scale = 4, cell = [120, 150] }) {
  const rig = base.expanded ? base : expandRig(base);
  const outfit = { ...look.outfit };
  const arts = new Map(Object.entries(articles));
  const shapes = new Map([['base', rig.shapes], ...Object.values(articles).map((a) => [a.name, a.shapes])]);
  for (const [i, p] of pieces.entries()) {
    const a = drawnArticle({ id: `p${i}`, ...p });
    for (const s of a.clears) delete outfit[s];
    outfit[a.type] = a.outfitEntry;
    arts.set(a.name, a.data); shapes.set(a.name, a.data.shapes);
  }
  const L = { assign: slotAssignments(outfit, { hatAllowsHair: (h) => h.allowsHair === true }), articles: arts, matrices: lookMatrices({ outfit, colors: look.colors }), face: look.face || {} };
  let ids = 0; const defs = [];
  const paint = (f, cm, a) => {
    if (!f) return 'none';
    if (Array.isArray(f)) { const c = applyCM(cm, f); return [rgb(c), c[3] * a]; }
    if (f.t === 'b') { const c = applyCM(cm, [226, 222, 212, 1]); return [rgb(c), c[3] * a]; }
    const id = `g${++ids}`; const st = f.st.map((s) => { const c = applyCM(cm, s.slice(1)); return `<stop offset="${n(s[0])}" stop-color="${rgb(c)}" stop-opacity="${n(c[3] * a)}"/>`; }).join('');
    const m = f.m.map((v) => Number(v.toFixed(7))).join(' ');
    defs.push(f.t === 'l' ? `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="-819.2" x2="819.2" y1="0" y2="0" gradientTransform="matrix(${m})">${st}</linearGradient>` : `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="819.2" gradientTransform="matrix(${m})">${st}</radialGradient>`);
    return [`url(#${id})`, 1];
  };
  const draw = (items) => items.map((it) => {
    if (it.clip) {
      const id = `c${++ids}`;
      defs.push(`<clipPath id="${id}">${it.clip.map((c) => (c.rect ? `<rect x="${c.rect[0]}" y="${c.rect[1]}" width="${c.rect[2]}" height="${c.rect[3]}" transform="matrix(${c.m.map(n).join(' ')})"/>` : (shapes.get(c.src)?.[c.s]?.p || []).filter((p) => p.f).map((p) => `<path d="${p.d}" transform="matrix(${c.m.map(n).join(' ')})"/>`).join(''))).join('')}</clipPath>`);
      return `<g clip-path="url(#${id})">${draw(it.items)}</g>`;
    }
    if (it.bm) return `<g opacity="${n(it.a ?? 1)}"${it.bm === 'multiply' || it.bm === 'overlay' || it.bm === 'screen' ? ` style="mix-blend-mode:${it.bm}"` : ''}>${draw(it.items)}</g>`;
    const s = shapes.get(it.src)?.[it.s]; if (!s) return '';
    return `<g transform="matrix(${it.m.map(n).join(' ')})">${s.p.map((p) => { const f = paint(p.f, it.cm, it.a ?? 1); const k = p.s ? applyCM(it.cm, p.s.c) : null; return `<path d="${p.d}" fill="${f === 'none' ? 'none' : `${f[0]}" fill-opacity="${n(f[1])}`}"${p.r ? ` fill-rule="${p.r}"` : ''}${k ? ` stroke="${rgb(k)}" stroke-opacity="${n(k[3] * (it.a ?? 1))}" stroke-width="${n(Math.max(p.s.w, 0.2))}" stroke-linecap="${p.s.cap === 'none' ? 'butt' : p.s.cap}" stroke-linejoin="${p.s.join}"` : ''}/>`; }).join('')}</g>`;
  }).join('');
  const cells = []; const boxes = {};
  poses.forEach(([label, frame], i) => {
    const k = rig.frames.indexOf(frame ?? rig.frames[Math.floor(rig.frames.length * 0.6)]);
    const list = frameDrawList(rig, L, k < 0 ? rig.frames.indexOf(801) : k);
    boxes[label] ||= drawListBounds(list, (src, id) => shapes.get(src)?.[id]);
    const col = i % 3; const row = Math.floor(i / 3);
    cells.push(`<g transform="translate(${col * cell[0] + cell[0] / 2} ${row * cell[1] + 82})"><line x1="-46" x2="46" y1="58.5" y2="58.5" stroke="#c9c3b2"/>${draw(list)}<text x="0" y="66.5" font-size="5" text-anchor="middle" font-family="sans-serif" fill="#7b7565">${label}</text></g>`);
  });
  const w = cell[0] * Math.min(3, poses.length); const h = cell[1] * Math.ceil(poses.length / 3);
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}"><rect width="${w}" height="${h}" fill="#f4f1e6"/><defs>${defs.join('')}</defs>${cells.join('')}</svg>`, boxes };
}
export { mulM };
