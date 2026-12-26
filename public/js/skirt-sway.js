/**
 * A drawn skirt that sways (call 426, Austin 2026-12-25: "Build it after v0.125.0"; ours). Tiny Speck redrew every
 * dress and skirt for each step, jump and climb, 20 to 50 drawings each; a piece from the Clothing maker is one
 * drawing, so it went stiffly with the hips. With `data-sway` on its <g data-piece>, its cloth below the waist follows
 * how the outline of one of theirs moves in the same frame (js/skirt-sway-data.js, tools/skirt-sway/build.mjs):
 *   fitted one cut close: it follows the player's own hips and legs instead, so it stays on them (Austin 2026-12-26:
 *          "this slim fit clothing needs to be more attached [to] the player [than] on top of it")
 *   slim   a straight one to the knee
 *   full   a loose or wide one to the knee
 *   long   one to the feet
 * Only the points move: colours, clips and the order of the shapes stay. Rules only: no DOM.
 */
import { SWAY, SWAY_LEVELS } from './skirt-sway-data.js?v=6e751ab9';

export const SWAY_KINDS = Object.freeze(Object.keys(SWAY));
/** The parts that hang from the waist, and which of the two views moves each. */
const HANGS = Object.freeze({ dress: 'side', dressOffside: 'side', skirt: 'side', backDress: 'back', backDressOffside: 'back', backSkirt: 'back' });
export const SWAY_PARTS = Object.freeze(Object.keys(HANGS));

const r2 = (v) => Math.round(v * 100) / 100;
const at = (row, t) => { const k = Math.max(0, Math.min(SWAY_LEVELS - 1, t * (SWAY_LEVELS - 1))); const i = Math.min(SWAY_LEVELS - 2, Math.floor(k)); return row[i] + (row[i + 1] - row[i]) * (k - i); };

/** Every point of a path (absolute M L C Q Z only, as readOutfit writes them) through `f`. */
export function movePath(d, f) {
  return String(d).replace(/([MLCQZ])([^MLCQZ]*)/g, (_, c, args) => {
    const n = args.match(/-?\d*\.?\d+(?:e-?\d+)?/gi)?.map(Number) || [];
    let out = c;
    for (let i = 0; i + 1 < n.length; i += 2) { const [x, y] = f(n[i], n[i + 1]); out += `${i ? ' ' : ''}${r2(x)} ${r2(y)}`; }
    return out;
  });
}

const lazy = (o, key, make) => Object.defineProperty(o, key, { enumerable: true, configurable: true, get() { const value = make(); Object.defineProperty(o, key, { value, enumerable: true, configurable: true, writable: true }); return value; } });
const shapeIds = (ops) => ops.flatMap((o) => (o.clip ? [...o.clip.map((c) => c.s), ...shapeIds(o.ops)] : [o.s]));

/**
 * PURE: a drawn piece's parts and shapes with its hanging parts drawn for each frame, or the same ones when `kind` is
 * none of SWAY_KINDS. The first drawing of each part stays the one that was drawn.
 */
export function swayParts(parts, shapes, kind) {
  const table = Object.hasOwn(SWAY, String(kind)) ? SWAY[kind] : null;
  if (!table) return { parts, shapes };
  const outParts = { ...parts };
  const outShapes = { ...shapes };
  let next = Math.max(0, ...Object.keys(shapes).map(Number)) + 1;
  for (const [name, view] of Object.entries(HANGS)) {
    const base = parts[name]?.variants?.[0];
    const T = table[view];
    if (!base || !T) continue;
    // How far down and how wide the piece itself is, on the ops that sit straight in the part.
    let hem = -Infinity; let left = Infinity; let right = -Infinity;
    for (const op of base) for (const id of op.clip ? op.clip.map((c) => c.s) : [op.s]) { const b = shapes[id]?.b; if (!b) continue; hem = Math.max(hem, b[3]); left = Math.min(left, b[0]); right = Math.max(right, b[2]); }
    if (!(hem > T.waist + 2)) continue;
    if (T.fixed) hem = T.hem;
    const move = (row) => (x, y) => {
      const t = Math.max(0, Math.min(1.08, (y - T.waist) / (hem - T.waist)));
      if (!t) return [x, y];
      const u = Math.max(0, Math.min(1, (x - left) / (right - left || 1)));
      const lift = u < 0.5 ? row[2][0] + (row[2][1] - row[2][0]) * u * 2 : row[2][1] + (row[2][2] - row[2][1]) * (u - 0.5) * 2;
      return [x + at(row[0], t) * (1 - u) + at(row[1], t) * u, y + lift * t * t];
    };
    const ids = [...new Set(shapeIds(base))];
    const variants = [base];
    const made = T.rows.map((row) => {
      const f = move(row);
      const to = new Map();
      for (const id of ids) {
        const s = shapes[id];
        const pad = 1 + Math.max(...row.flat().map(Math.abs));
        // Drawn the first time its frame is: a printed dress is 100 KB of points, and most of its 40 drawings are rarely seen.
        const b = [s.b[0] - pad, s.b[1] - pad, s.b[2] + pad, s.b[3] + pad];
        lazy(outShapes, next, () => ({ b, p: s.p.map((q) => ({ ...q, d: movePath(q.d, f) })) }));
        to.set(id, next);
        next += 1;
      }
      const swap = (o) => (o.clip ? { ...o, clip: o.clip.map((c) => ({ ...c, s: to.get(c.s) })), ops: o.ops.map(swap) } : { ...o, s: to.get(o.s) });
      return variants.push(base.map(swap)) - 1;
    });
    outParts[name] = { ...parts[name], frames: T.frames.map((i) => (i < 0 ? 0 : made[i])), variants };
  }
  return { parts: outParts, shapes: outShapes };
}
