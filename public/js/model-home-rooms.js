/**
 * The rooms and garden spots of a model home a player owns (own-a-model-home, 2026-12-26), as Decorate and the
 * gardens ask for them (pure: no Pixi, no DOM, no imports).
 *
 * Its inside is the model home's own street with the furniture taken out (tools/model-home/interior.mjs, which has
 * the whole shape), and that file's `home` block says where furniture and gardens may go, in a scene's own px:
 *   rooms    [{ id, label, l, r, ceil, floor, walls: [[l, r], ..], ceiling, outdoors }]: one floor height each (a
 *            sloping floor is several rooms that touch); `walls` where there is a wall to hang on (glass and open air
 *            have none), `ceiling` whether one is drawn overhead
 *   doors    [{ x, y the foot, w, h }]: the stairs' and the front door's art, which everything keeps clear of;
 *            stairs and entry { x, y } are where you stand to take them
 *   gardens  [{ id, x, y, plots: [cols, rows], kind, tall }]: the fixed garden spots (home-cultivation.js MODEL_YARD),
 *            the first of them the one whose garden stands ready; `behind` the id of the spot a place lies behind in
 *            the same bed (I1323: the Large's roof beds hold one garden of three rows, or two of two)
 *   pen      { l, r, y }: the animals'
 *   closet   { x, y }: the foot of the built-in storage closet's doors (js/estate-closet.js), out in the yard
 *
 * The file is fetched, so each layout's block is handed over once (keepModelHome) and then asked for by the
 * layout's name, which the home's own saved row carries ("alakol-large"). There is no "home shown now" here: two
 * model homes are asked about side by side, each by its row. Until its block is here a layout has no rooms, and
 * nothing of its home is moved (home-decor.js, home-cultivation.js).
 *
 * Room px are the street's px: x0 and y0 are 0.
 * Ours (inventions: own-a-model-home): Glitch's model homes were never lived in, and had no Decorate.
 */

/** Rooms side by side whose floors are this near in height are one floor: a sofa may stand across the seam. */
const ONE_FLOOR = 8;
const ONE_CEILING = 24;
const SEAM = 2;
/** Clear ground kept beside a door. */
const DOOR_PAD = 4;
/** How far under the walk line still counts as in the room: a front row piece's own foot, its art reaching that far down. */
const FRONT_DEPTH = 64;

const homes = new Map();

const num = (v) => (v != null && Number.isFinite(Number(v)) ? Number(v) : null);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** A model home layout's name ("alakol-large"), or ''. PURE. */
export function cleanModelLayout(layout) {
  const name = typeof layout === 'string' ? layout : '';
  return /^[a-z]+(?:-[a-z]+)*$/.test(name) && name.length <= 40 ? name : '';
}

/** Spans as sorted whole-px pairs, those that touch (or lie within 2 px) made one. */
function joinSpans(spans) {
  const out = [];
  for (const [l, r] of spans.map(([a, b]) => [Math.ceil(a), Math.floor(b)]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && l <= last[1] + 2) last[1] = Math.max(last[1], r);
    else out.push([l, r]);
  }
  return out;
}

/** The `home` block as rooms in the shape bogAllPodBounds gives (js/bog-apartment.js). PURE. */
export function modelHomePods(home) {
  const rooms = (Array.isArray(home?.rooms) ? home.rooms : []).map((r) => ({
    id: String(r.id), label: String(r.label || ''), l: Math.ceil(Number(r.l)), r: Math.floor(Number(r.r)), floor: Math.round(Number(r.floor)), ceil: Math.round(Number(r.ceil)),
    walls: Array.isArray(r.walls) ? r.walls : [], ceiling: r.ceiling === true, outdoors: r.outdoors === true,
  })).filter((r) => r.r > r.l && r.floor > r.ceil);
  const doors = (Array.isArray(home?.doors) ? home.doors : []).map((d) => ({
    left: Math.floor(Number(d.x) - Number(d.w) / 2), right: Math.ceil(Number(d.x) + Number(d.w) / 2), top: Math.round(Number(d.y) - Number(d.h)), foot: Math.round(Number(d.y)),
  })).filter((d) => d.right > d.left && d.foot > d.top);
  const beside = (a, b) => Math.min(Math.abs(b.l - a.r), Math.abs(a.l - b.r)) <= SEAM && Math.abs(a.floor - b.floor) <= ONE_FLOOR && Math.abs(a.ceil - b.ceil) <= ONE_CEILING;
  const entry = home?.entry;
  return rooms.map((room) => {
    const run = [room];
    for (let i = 0; i < run.length; i += 1) for (const other of rooms) if (!run.includes(other) && beside(run[i], other)) run.push(other);
    return Object.freeze({
      model: true,
      podId: room.id,
      label: room.label,
      outdoors: room.outdoors,
      // The room by the front door.
      entrance: Boolean(entry) && Math.abs(Number(entry.y) - room.floor) <= 40 && !run.some((r) => r !== room && gap(r, Number(entry.x)) < gap(room, Number(entry.x))),
      x0: 0,
      y0: 0,
      // The whole floor's ends bound a piece's edges; its middle stays in its own room (standLeft, standRight).
      left: Math.min(...run.map((r) => r.l)),
      right: Math.max(...run.map((r) => r.r)),
      standLeft: room.l,
      standRight: rooms.some((r) => r !== room && r.l === room.r) ? room.r - 1 : room.r,
      floorY: room.floor,
      ceilingY: room.ceil,
      walls: Object.freeze(joinSpans(run.flatMap((r) => r.walls))),
      ceilings: Object.freeze(joinSpans(run.filter((r) => r.ceiling).map((r) => [r.l, r.r]))),
      // A door's foot is drawn at the back wall's; the ground before it, to the floor's front, is kept clear too.
      doors: Object.freeze(doors.filter((d) => run.some((r) => d.right > r.l && d.left < r.r) && d.top >= room.ceil - ONE_CEILING && d.foot <= room.floor + FRONT_DEPTH && d.foot > room.ceil)
        .map((d) => Object.freeze({ left: d.left, right: d.right, top: d.top, bottom: room.floor + FRONT_DEPTH }))),
    });
  });
}

/** How far x is outside a room's floor, 0 on it. */
const gap = (r, x) => Math.max(0, r.l - x, x - r.r);

/** Keeps a layout's `home` block (the interior file, or its `home`). The same layout again replaces it. True when it has rooms. */
export function keepModelHome(layout, file) {
  const name = cleanModelLayout(layout);
  const home = file?.home || file;
  if (!name) return false;
  const pods = modelHomePods(home);
  if (!pods.length) return false;
  const width = num(home.width) ?? Math.max(...pods.map((p) => p.right));
  const main = pods.find((p) => p.entrance) || pods.find((p) => !p.outdoors) || pods[0];
  const spots = (Array.isArray(home.gardens) ? home.gardens : []).map((g) => Object.freeze({
    id: String(g.id), x: Math.round(Number(g.x)), y: Math.round(Number(g.y)), cols: Math.floor(Number(g.plots?.[0]) || 0), rows: Math.floor(Number(g.plots?.[1]) || 0), kind: String(g.kind || ''), tall: g.tall === true, ...(g.behind ? { behind: String(g.behind) } : {}),
  })).filter((g) => Number.isFinite(g.x) && Number.isFinite(g.y));
  homes.set(name, Object.freeze({ layout: name, width, main, pods: Object.freeze(pods), pen: home.pen ? Object.freeze({ ...home.pen }) : null, closet: num(home.closet?.x) != null && num(home.closet?.y) != null ? Object.freeze({ x: Math.round(home.closet.x), y: Math.round(home.closet.y) }) : null, spots: Object.freeze(spots) }));
  return true;
}

/** What keepModelHome kept for a layout ({ layout, width, main, pods, pen, closet, spots }), or null: unknown, or not here yet. */
export function modelHomeOf(layout) {
  return homes.get(cleanModelLayout(layout)) || null;
}

/** The room that holds (x, y), or null. PURE. */
export function modelRoomAt(home, x, y) {
  const px = num(x);
  const py = num(y);
  if (!home || px == null || py == null) return null;
  return home.pods.find((p) => px >= p.standLeft && px <= p.standRight && py >= p.ceilingY && py <= p.floorY + FRONT_DEPTH) || null;
}

/**
 * Where in `pod` a piece `half` px to each side may stand or hang nearest `x`, its picture between `top` and
 * `bottom`: a wall piece on one of the room's walls, a ceiling piece under a drawn ceiling, all of them off the doors
 * and the stairs. Null when the room has no place for it. PURE.
 */
export function modelRoomX(pod, x, { half = 0, slot = 'floor', top = pod.ceilingY, bottom = pod.floorY } = {}) {
  let spans = slot === 'wall' ? pod.walls : slot === 'ceiling' ? pod.ceilings : [[pod.left, pod.right]];
  for (const d of pod.doors) {
    if (!(bottom > d.top && top < d.bottom)) continue;
    spans = spans.flatMap(([l, r]) => (r <= d.left - DOOR_PAD || l >= d.right + DOOR_PAD ? [[l, r]] : [[l, d.left - DOOR_PAD], [d.right + DOOR_PAD, r]]));
  }
  const want = num(x) ?? (pod.standLeft + pod.standRight) / 2;
  let best = null;
  for (const [l, r] of spans) {
    const lo = Math.max(Math.ceil(l + half), pod.standLeft);
    const hi = Math.min(Math.floor(r - half), pod.standRight);
    if (lo > hi) continue;
    const at = Math.round(clamp(want, lo, hi));
    if (best == null || Math.abs(at - want) < Math.abs(best - want)) best = at;
  }
  return best;
}

/**
 * The room (x, y) belongs to: the one it is in, else the nearest. With a piece (`fit`: { half, slot, box(pod) ->
 * { top, bottom }, or null where it is too tall }), the nearest that has a place for it, so a picture let go
 * before the windows goes to the nearest wall; null when no room has. With no x and y, the room by the front door. PURE.
 */
export function modelNearestRoom(home, x, y, fit = null) {
  if (!home) return null;
  const px = num(x);
  const py = num(y);
  let best = null;
  for (const pod of home.pods) {
    const box = fit ? fit.box(pod) : null;
    const at = box ? modelRoomX(pod, px, { half: fit.half, slot: fit.slot, ...box }) : null;
    if (fit && at == null) continue;
    const dx = px == null ? 0 : px - clamp(px, pod.standLeft, pod.standRight);
    const dy = py == null ? 0 : py - clamp(py, pod.ceilingY, pod.floorY + FRONT_DEPTH);
    // Outside every room, a wall or ceiling piece counts how far along its wall is; then the main room's floor first.
    const row = { pod, d: dx * dx + dy * dy, floor: py == null ? Math.abs(pod.floorY - home.main.floorY) : 0, move: at == null || px == null ? 0 : Math.abs(at - px), main: pod === home.main ? 0 : 1 };
    if (!best || row.d < best.d || (row.d === best.d && (row.floor < best.floor || (row.floor === best.floor && (row.move < best.move || (row.move === best.move && row.main < best.main)))))) best = row;
  }
  return best?.pod || null;
}
