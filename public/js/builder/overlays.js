/**
 * LEVEL BUILDER (spec 6.7, 8.5): the overlays drawn over a street, in the street's own screen px,
 * shared by the editor and the render page (/builder-render/, which agents see through the render
 * endpoint), so both draw the same lines in the same colours. Each draws into a Pixi Graphics; `px`
 * turns canvas px into street px at the current zoom (n / zoom), so lines keep their width.
 *
 *   drawGeometryOverlay(g, street, { px, shown })   lines by permeability, walls, ladders, signposts
 *   drawReachOverlay(g, reach, { px })               the validator's reach map (surfaces, targets, traps, arrivals)
 *   drawEffectMarkers(g, street, { px, shown })      each zone effect's mouth and plume height (the editor's)
 *
 * No DOM; Pixi only through the Graphics handed in.
 */
import { geoShape, permName, dashes, wallSides, shapeBounds } from './geometry-handles.js?v=224e368b';
import { floorLine, normaliseGadget } from '../map-gadgets.js?v=a677fece';
import { normaliseEmitter } from '../street-effects.js?v=5ba6d2af';

export const OVERLAY_COLOURS = Object.freeze({
  Floor: 0x3ddc84, Roof: 0xffb020, Soft: 0x7cc4ff, Hard: 0xff5a5a, wall: 0xe879f9, ladder: 0x22d3ee, post: 0xfde047,
  reached: 0x22c55e, unreached: 0xef4444, arrival: 0x60a5fa, trap: 0xf97316, plain: 0xfff176, running: 0xff8ad8, select: 0x1fa6ff,
  steam: 0xe5e7eb, lava: 0xff7a1a, embers: 0xffd34d,
});

/**
 * Zone effects (js/street-effects.js): a ring at each mouth in the kind's colour, a faint line up to
 * the plume's height and the box it is picked by; a hidden one dashed.
 */
export function drawEffectMarkers(g, s, { px = (n) => n, shown = (kind, item) => item } = {}) {
  const C = OVERLAY_COLOURS;
  for (const e of s.emitters || []) {
    const item = shown('emitter', e);
    const n = normaliseEmitter(item);
    const sh = geoShape(s, 'emitter', item);
    const colour = C[n.kind] || 0xffffff;
    const r = px(8);
    if (n.hidden) strokeSegs(g, dashes(sh.x - r, sh.y2, sh.x + r, sh.y2, px(4), px(3)), { width: px(2), color: colour });
    else g.circle(sh.x, sh.y2, r).stroke({ width: px(4), color: 0x000000, alpha: 0.5 }).circle(sh.x, sh.y2, r).stroke({ width: px(2.5), color: colour });
    g.moveTo(sh.x, sh.y2 - r).lineTo(sh.x, sh.y2 - n.height).stroke({ width: px(1.5), color: colour, alpha: 0.45 });
    g.poly([sh.x, sh.y2 - r - px(10), sh.x - px(5), sh.y2 - r - px(2), sh.x + px(5), sh.y2 - r - px(2)]).fill({ color: colour });
  }
}

/**
 * A map maker's creatures (js/map-creatures.js): a dashed box round each, a dot at its feet and a line
 * along how far it walks.
 */
export function drawCreatureMarkers(g, s, { px = (n) => n, shown = (kind, item) => item } = {}) {
  const colour = 0xffc46b;
  for (const c of s.creatures || []) {
    const item = shown('creature', c);
    const sh = geoShape(s, 'creature', item);
    const [x1, x2] = [sh.x - sh.w / 2, sh.x + sh.w / 2];
    const on = px(5);
    strokeSegs(g, [...dashes(x1, sh.y1, x2, sh.y1, on, on), ...dashes(x2, sh.y1, x2, sh.y2, on, on), ...dashes(x2, sh.y2, x1, sh.y2, on, on), ...dashes(x1, sh.y2, x1, sh.y1, on, on)], { width: px(1.5), color: colour, alpha: item.hidden ? 0.4 : 0.9 });
    g.circle(sh.x, sh.y2, px(4)).fill({ color: colour });
    if (item.move?.kind === 'path') {
      const P = item.move.points || [];
      const at = (p) => [sh.x + p[0] - item.x, sh.y2 + p[1] - item.y];
      const ends = item.move.loop === 'round' ? [...P, P[0]] : P;
      ends.forEach((p, i) => (i ? g.lineTo(...at(p)) : g.moveTo(...at(p))));
      g.stroke({ width: px(2), color: colour });
      for (const p of P) g.circle(...at(p), px(3)).fill({ color: colour });
    } else if (item.move) {
      const a = sh.x + item.move.from - item.x;
      const b = sh.x + item.move.to - item.x;
      g.moveTo(a, sh.y2).lineTo(b, sh.y2).moveTo(a, sh.y2 - px(6)).lineTo(a, sh.y2 + px(6)).moveTo(b, sh.y2 - px(6)).lineTo(b, sh.y2 + px(6)).stroke({ width: px(2), color: colour });
    }
  }
}

/** Gadgets (js/map-gadgets.js): a pool's surface, a steam lift's column, a raft and the line it goes along. */
export function drawGadgetMarkers(g, s, { px = (n) => n, shown = (kind, item) => item } = {}) {
  const colours = { lava: 0xff7a1a, mud: 0xb98a63, water: 0x5fd0e0, vent: 0xe5e7eb, mover: 0x9ae66e, floor: 0xd8b48a, stream: 0xf2c94c };
  for (const raw of s.gadgets || []) {
    const item = shown('gadget', raw);
    const n = normaliseGadget(item);
    const sh = geoShape(s, 'gadget', item);
    const [x1, x2] = [sh.x - sh.w / 2, sh.x + sh.w / 2];
    const colour = colours[n.look] || colours[n.kind];
    const line = { width: px(2.5), color: colour, alpha: n.hidden ? 0.4 : 1 };
    if (n.kind === 'pool') {
      g.moveTo(x1, sh.y1).lineTo(x2, sh.y1).moveTo(x1, sh.y1).lineTo(x1, sh.y2).moveTo(x2, sh.y1).lineTo(x2, sh.y2).stroke(line);
    } else if (n.kind === 'vent') {
      strokeSegs(g, [...dashes(x1, sh.y1, x1, sh.y2, px(7), px(6)), ...dashes(x2, sh.y1, x2, sh.y2, px(7), px(6)), ...dashes(x1, sh.y1, x2, sh.y1, px(7), px(6))], line);
      g.poly([sh.x, sh.y1 - px(12), sh.x - px(7), sh.y1, sh.x + px(7), sh.y1]).fill({ color: colour });
    } else if (n.kind === 'stream') {
      strokeSegs(g, dashes(x1, sh.y1, x2, sh.y1, px(14), px(8)), line);
      const d = Math.sign(n.speed) || 1;
      g.poly([sh.x + d * px(16), sh.y1, sh.x, sh.y1 - px(8), sh.x, sh.y1 + px(8)]).fill({ color: line.color });
    } else if (n.kind === 'floor') {
      const f = floorLine(n);
      const [ox, oy] = [sh.x - n.x, sh.y1 - n.y];
      g.moveTo(f.x1 + ox, f.y1 + oy).lineTo(f.x2 + ox, f.y2 + oy).stroke({ ...line, width: px(4), alpha: n.when ? 0.6 : line.alpha });
    } else {
      const [dx, dy] = [n.x2 - n.x, n.y2 - n.y];
      g.moveTo(x1, sh.y1).lineTo(x2, sh.y1).stroke({ ...line, width: px(4) });
      g.moveTo(x1 + dx, sh.y1 + dy).lineTo(x2 + dx, sh.y1 + dy).stroke({ ...line, alpha: 0.6 });
      strokeSegs(g, dashes(sh.x, sh.y1, sh.x + dx, sh.y1 + dy, px(6), px(6)), { ...line, width: px(1.5) });
    }
  }
}

/** A path of segments stroked once. */
export function strokeSegs(g, segs, style) {
  if (!segs.length) return;
  for (const [x1, y1, x2, y2] of segs) g.moveTo(x1, y1).lineTo(x2, y2);
  g.stroke(style);
}

/**
 * The geometry overlay: platforms by permeability (Floor solid, Roof with ticks under it, Soft
 * dashed, Hard thick), walls with ticks on each side they block (an open wall dashed), line ends,
 * ladders with rungs, and signposts (a post with no arm the game shows dashed).
 * `shown(kind, item)` gives an item as drawn (the editor's drag preview), the item by default.
 */
export function drawGeometryOverlay(g, s, { px = (n) => n, shown = (kind, item) => item } = {}) {
  const C = OVERLAY_COLOURS;
  const shape = (kind, item) => geoShape(s, kind, shown(kind, item));
  const groups = { Floor: [], Roof: [], Soft: [], Hard: [] };
  const outline = [];
  const ticks = { Roof: [], wall: [] };
  for (const p of s.platforms || []) {
    const sh = shape('platform', p);
    const name = permName(shown('platform', p).pc_perm);
    const seg = [sh.x1, sh.y1, sh.x2, sh.y2];
    outline.push(seg);
    if (name === 'Soft') groups.Soft.push(...dashes(...seg, px(8), px(6)));
    else groups[name].push(seg);
    if (name === 'Roof') {
      const len = Math.hypot(sh.x2 - sh.x1, sh.y2 - sh.y1);
      for (let d = px(6); d < len; d += px(14)) {
        const t = d / len;
        const x = sh.x1 + t * (sh.x2 - sh.x1);
        const y = sh.y1 + t * (sh.y2 - sh.y1);
        ticks.Roof.push([x, y, x, y + px(5)]);
      }
    }
  }
  const walls = [];
  for (const b of s.barriers || []) {
    const item = shown('barrier', b);
    const sh = geoShape(s, 'barrier', item);
    const sides = wallSides(item.pc_perm);
    outline.push([sh.x, sh.y1, sh.x, sh.y2]);
    if (!sides.left && !sides.right) walls.push(...dashes(sh.x, sh.y1, sh.x, sh.y2, px(8), px(6)));
    else walls.push([sh.x, sh.y1, sh.x, sh.y2]);
    for (let y = sh.y1 + px(6); y < sh.y2; y += px(14)) {
      if (sides.left) ticks.wall.push([sh.x - px(5), y, sh.x, y]);
      if (sides.right) ticks.wall.push([sh.x, y, sh.x + px(5), y]);
    }
  }
  strokeSegs(g, outline, { width: px(5), color: 0x000000, alpha: 0.45 });
  strokeSegs(g, groups.Floor, { width: px(2), color: C.Floor });
  strokeSegs(g, groups.Roof, { width: px(2), color: C.Roof });
  strokeSegs(g, ticks.Roof, { width: px(1.5), color: C.Roof });
  strokeSegs(g, groups.Soft, { width: px(2), color: C.Soft });
  strokeSegs(g, groups.Hard, { width: px(3.5), color: C.Hard });
  strokeSegs(g, walls, { width: px(2.5), color: C.wall });
  strokeSegs(g, ticks.wall, { width: px(1.5), color: C.wall });
  for (const seg of outline.slice(0, (s.platforms || []).length)) {
    g.circle(seg[0], seg[1], px(2.5)).circle(seg[2], seg[3], px(2.5));
  }
  if ((s.platforms || []).length) g.fill({ color: 0xffffff, alpha: 0.85 });
  const rungs = [];
  for (const l of s.ladders || []) {
    const sh = shape('ladder', l);
    g.rect(sh.x - sh.w / 2, sh.y1, sh.w, sh.y2 - sh.y1);
    for (let y = sh.y2 - 20; y > sh.y1; y -= 20) rungs.push([sh.x - sh.w / 2, y, sh.x + sh.w / 2, y]);
  }
  if ((s.ladders || []).length) g.stroke({ width: px(2), color: C.ladder });
  strokeSegs(g, rungs, { width: px(1), color: C.ladder, alpha: 0.7 });
  const dashed = [];
  let boxes = 0;
  for (const p of s.signposts || []) {
    const sh = shape('signpost', p);
    const b = shapeBounds(sh);
    if ((p.connects || []).some((c) => !c.hidden)) {
      g.rect(b.x1, b.y1, b.x2 - b.x1, b.y2 - b.y1);
      boxes += 1;
    } else for (const [x1, y1, x2, y2] of [[b.x1, b.y1, b.x2, b.y1], [b.x2, b.y1, b.x2, b.y2], [b.x2, b.y2, b.x1, b.y2], [b.x1, b.y2, b.x1, b.y1]]) dashed.push(...dashes(x1, y1, x2, y2, px(8), px(6)));
  }
  if (boxes) g.stroke({ width: px(2), color: C.post });
  strokeSegs(g, dashed, { width: px(2), color: C.post });
}

/** The reach map: reached surfaces green, the rest red; targets boxed; traps and arrivals marked. */
export function drawReachOverlay(g, r, { px = (n) => n, arrivals = true } = {}) {
  if (!r) return;
  const C = OVERLAY_COLOURS;
  const good = [];
  const bad = [];
  for (const u of r.surfaces || []) (u.reached ? good : bad).push([u.x1, u.y1, u.x2 === u.x1 ? u.x2 + 4 : u.x2, u.y2]);
  strokeSegs(g, good, { width: px(8), color: C.reached, alpha: 0.5 });
  strokeSegs(g, bad, { width: px(8), color: C.unreached, alpha: 0.5 });
  for (const t of r.targets || []) {
    g.rect(t.x - (t.w || 100) / 2, t.y - (t.h || 200), t.w || 100, t.h || 200);
    g.stroke({ width: px(t.reached ? 2 : 4), color: t.reached ? C.reached : C.unreached });
  }
  for (const t of r.traps || []) g.poly([t.x, t.y - px(14), t.x - px(8), t.y, t.x + px(8), t.y]).fill({ color: C.trap });
  if (arrivals) drawArrivals(g, r.arrivals, { px });
}

/** Arrival points: filled where the avatar stands, a ring where it does not. */
export function drawArrivals(g, list, { px = (n) => n } = {}) {
  for (const a of list || []) {
    g.circle(a.x, a.y, px(8));
    if (a.stands) g.fill({ color: OVERLAY_COLOURS.arrival });
    else g.stroke({ width: px(3), color: OVERLAY_COLOURS.arrival });
  }
}
