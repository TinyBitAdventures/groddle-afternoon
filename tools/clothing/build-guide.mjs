/**
 * The figure an outfit is drawn on (public/js/outfit-svg.js, /clothing-maker/): where each bone sits in the
 * drawing, measured from the avatar rig itself (public/assets/avatar/base.json).
 *
 * - The side figure is the rig's own standing frame (801).
 * - The back figure is made here: the rig only shows a back on ladders, limbs bent, so each limb here hangs straight
 *   from its real pivot (its joints measured off the first climbing frame).
 *
 * Writes public/js/outfit-guide-data.js (a matrix a rig part) and public/clothing-maker/guide.svg (both
 * figures, bare, with each part's place named). node tools/clothing/build-guide.mjs [--check]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { drawListBounds, expandRig, BRACELET_ROW, frameDrawList, GLASSES_ROWS, lookMatrices, mulM, slotAssignments, SLOT_PARTS } from '../../public/js/avatar-rig.js?v=c3559f28';

const root = new URL('../../', import.meta.url);
const rig = expandRig(JSON.parse(readFileSync(new URL('public/assets/avatar/base.json', root))));
const SCALE = 10;
const ORIGIN = { side: [480, 850], back: [1440, 850] };
export const VIEW = [1920, 1480];

const inv = (m) => { const d = m[0] * m[3] - m[1] * m[2]; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };
const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const rot = (a, x, y) => [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), x, y];
const rowsOf = (frame) => { const c = new Map(); const n = new Map(); for (const r of rig.table[rig.frames.indexOf(frame)]) { if (r.slot) c.set(r.slot, r.m); if (r.n !== undefined) n.set(rig.nodes[r.n].name, r.m); } return { c, n }; };
const stand = rowsOf(801);
const climb = rowsOf(1145);

/** Every back part's place with its limb hanging straight: nodes (the bare body) and containers alike. */
function backPose() {
  const G = new Map(); // container or node -> matrix
  const torso = climb.n.get('backTorso_mc');
  const upright = [1, 0, 0, 1, 1.9, 20.05];
  const set = (names, fn) => { for (const n of names) { const m = climb.c.get(n) || climb.n.get(n); if (m) G.set(n, fn(m)); } };
  const body = [...climb.c.keys(), ...climb.n.keys()].filter((n) => /^back(Coat(Contianer|OffsideContainer)|Dress(Container|OffsideContainer)|Torso|PantsBottom|Necklace|ShirtContainer|SkirtContainer|TailContainer)/.test(n));
  set(body, (m) => [1, 0, 0, 1, upright[4] + (m[4] - torso[4]) + 0.35, upright[5] + (m[5] - torso[5]) + 0.35]);
  set([...climb.c.keys(), ...climb.n.keys()].filter((n) => /^back(Head|Ears|Hair|Hat)/.test(n)), (m) => [1, 0, 0, 1, m[4], m[5]]);
  const limb = (upperNode, lowerNode, endNode, uppers, lowers, ends, root2, lean) => {
    const U = climb.n.get(upperNode); const L = climb.n.get(lowerNode); const E = climb.n.get(endNode);
    const elbow = at(inv(U), L[4], L[5]); const wrist = at(inv(L), E[4], E[5]);
    const aU = Math.PI / 2 + lean - Math.atan2(elbow[1], elbow[0]);
    const gU = rot(aU, root2[0], root2[1]);
    const p = at(gU, elbow[0], elbow[1]);
    const aL = Math.PI / 2 + lean * 0.4 - Math.atan2(wrist[1], wrist[0]);
    const gL = rot(aL, p[0], p[1]);
    const put = (names, node, g) => { for (const n of [...names, node]) { const m = climb.c.get(n) || climb.n.get(n); if (m) G.set(n, mulM(g, mulM(inv(climb.n.get(node)), m))); } };
    put(uppers, upperNode, gU); put(lowers, lowerNode, gL);
    // The hand or foot keeps upright under its limb.
    const q = at(gL, wrist[0], wrist[1]);
    put(ends, endNode, [1, 0, 0, 1, q[0], q[1]]);
  };
  for (const s of ['Left', 'Right']) {
    const out = s === 'Left' ? 1 : -1;
    const T = climb.n.get(`backArmUpper${s}_mc`);
    limb(`backArmUpper${s}_mc`, `backArmLower${s}_mc`, `backHand${s}_mc`,
      ['Glove', '', 'Dress', 'Coat'].map((k) => `back${k}SleeveUpper${s}Container_mc`), ['Glove', '', 'Dress', 'Coat'].map((k) => `back${k}SleeveLower${s}Container_mc`).concat(`backBracelet${s}Container_mc`), [`backGlove${s}Container_mc`],
      [s === 'Left' ? -6.4 : 9.4, T[5] + 0.9], out * 0.16);
    limb(`backLegUpper${s}_mc`, `backLegLower${s}_mc`, `backFoot${s}_mc`, [`backPantsUpper${s}Container_mc`], [`backPantsLower${s}Container_mc`, `backBootUpper${s}Container_mc`, `backShoeUpper${s}Container_mc`],
      [`backShoe${s}Container_mc`, `backPantsFoot${s}Container_mc`, `backBootFoot${s}Container_mc`], [s === 'Left' ? -3.6 : 7, 26.4], 0);
  }
  return G;
}
const back = backPose();
// Glasses hang on the nose's row and, from behind, the ears' (avatar-rig.js GLASSES_ROWS).
for (const [on, g] of Object.entries(GLASSES_ROWS)) {
  const c = back.has(on) ? back : stand.c;
  c.set(g.slot, mulM(c.get(on), g.at));
}
// The bracelet hangs where the near lower sleeve does (avatar-rig.js BRACELET_ROW).
stand.c.set(BRACELET_ROW.slot, stand.c.get(BRACELET_ROW.after));

const round = (m) => m.map((v, i) => Number(v.toFixed(i < 4 ? 5 : 3)));
const canvas = (view, m) => round(mulM([SCALE, 0, 0, SCALE, ...ORIGIN[view]], m));
const PARTS = {};
for (const [slot, list] of Object.entries(SLOT_PARTS)) {
  if (['eyes', 'mouth', 'nose', 'ears', 'lines', 'hair', 'ring'].includes(slot)) continue;
  PARTS[slot] = {};
  for (const [part, container] of list) {
    const view = part.startsWith('back') ? 'back' : 'side';
    const m = view === 'back' ? back.get(container) : stand.c.get(container);
    if (!m) { if (process.argv.includes('--say')) console.log('no place for', slot, part, container); continue; }
    PARTS[slot][part] = { v: view, m: canvas(view, m) };
  }
}

// —— The bare figure, as SVG ——
const bare = { assign: slotAssignments({}), articles: new Map(), matrices: lookMatrices({ outfit: {}, colors: {} }) };
const flat = (f) => (Array.isArray(f) ? `rgb(${f.slice(0, 3).join(',')})"${f[3] < 1 ? ` fill-opacity="${Number(f[3].toFixed(2))}` : ''}` : '#d8d2c3');
const N = (v) => Number(v.toFixed(3));
function draw(view, rows) {
  const items = [];
  for (const [name, m] of rows) { const node = Object.values(rig.nodes).find((n) => n.name === name); if (node) for (const o of node.ops) items.push([name, mulM(m, o.m), o.s, o.a ?? 1]); }
  return items.map(([, m, s, a]) => { const M = canvas(view, m); return `<g transform="matrix(${M.join(' ')})"${a < 1 ? ` opacity="${a}"` : ''}>${rig.shapes[s].p.map((p) => (p.f ? `<path d="${p.d}" fill="${flat(p.f)}"/>` : p.s ? `<path d="${p.d}" fill="none" stroke="rgb(${p.s.c.slice(0, 3).join(',')})" stroke-width="${N(p.s.w)}"/>` : '')).join('')}</g>`; }).join('\n');
}
const nodeBounds = (view, name, m) => { const node = Object.values(rig.nodes).find((n) => n.name === name); const b = drawListBounds(node.ops.map((o) => ({ src: 'b', s: o.s, m: canvas(view, mulM(m, o.m)) })), (_, id) => rig.shapes[id]); return b.map(Math.round); };
const order = (frame) => rig.table[rig.frames.indexOf(frame)].filter((r) => r.n !== undefined).map((r) => rig.nodes[r.n].name);
const sideRows = order(801).map((n) => [n, stand.n.get(n)]);
const backRows = order(1145).map((n) => [n, back.get(n)]).filter(([, m]) => m);
const BODY = {};
for (const [n, m] of sideRows) BODY[n.replace('_mc', '')] = nodeBounds('side', n, m);
for (const [n, m] of backRows) BODY[n.replace('_mc', '')] = nodeBounds('back', n, m);
if (process.argv.includes('--say')) console.log(JSON.stringify(BODY, null, 1));

const data = `/** GENERATED by tools/clothing/build-guide.mjs from the avatar rig: never edit. Where each rig part sits on the outfit drawing. */
export const GUIDE_VIEW = Object.freeze(${JSON.stringify(VIEW)});
export const GUIDE_SCALE = ${SCALE};
/** slot -> rig part -> { v: 'side' | 'back', m: the part's own units to the drawing }. */
export const GUIDE_PARTS = Object.freeze(${JSON.stringify(PARTS)});
/** The bare body's boxes on the drawing: [left, top, right, bottom]. */
export const GUIDE_BODY = Object.freeze(${JSON.stringify(BODY)});
`;
// Eyes, nose and mouth where a face has them, so the side figure plainly looks right: plain marks.
const mark = (container, w, h, extra = '') => { const m = stand.c.get(container); const M = canvas('side', m); return `<ellipse cx="${Math.round(M[4])}" cy="${Math.round(M[5])}" rx="${w}" ry="${h}" ${extra}/>`; };
const face = `\n<g fill="#8d8674">${mark('sideEyeCloseContainer_mc', 34, 40)}${mark('sideEyeOffsideContainer_mc', 26, 36)}${mark('sideNoseContainer_mc', 26, 20, 'opacity=".6"')}${mark('sideMouthContainer_mc', 60, 10)}</g>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW.join(' ')}">
<title>The Groddle figure, side and back: draw an outfit over it (see claude.md)</title>
<g id="figure">
<g id="figure-side">
${draw('side', sideRows)}${face}
</g>
<g id="figure-back">
${draw('back', backRows)}
</g>
</g>
</svg>
`;
const files = [['public/js/outfit-guide-data.js', data], ['public/clothing-maker/guide.svg', svg]];
let stale = 0;
for (const [f, text] of files) {
  const u = new URL(f, root);
  if (process.argv.includes('--check')) { if (!existsSync(u) || readFileSync(u, 'utf8') !== text) { console.log(`${f} is stale: node tools/clothing/build-guide.mjs`); stale = 1; } } else { writeFileSync(u, text); console.log(`wrote ${f} (${(text.length / 1024).toFixed(0)} KB)`); }
}
process.exitCode = stale;
