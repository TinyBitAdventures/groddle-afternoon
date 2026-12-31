/**
 * Street seats (ours: Glitch had no sit pose; Austin 2026-12-13 in Snowed In: "Is it possible to make
 * this chair and stool sittable?"). PURE: the street decos you can sit on, and where. A deco named
 * here, wherever it stands on a street (the middleground, or a layer that moves with the ground), is
 * a seat piece as home furniture is: Sit (Face the other way, Get up) through js/sit-lie.js
 * (SEAT_CLASSES takes these classes) and features/seats-feature.js: kind 'stool' holds one sitter in
 * its middle, kind 'bench' would seat several side by side where they come up to it.
 *
 * The seat comes from the deco's own art: `seat` is the middle of the seat as drawn, in shares of the
 * deco's drawn size (x: from the deco's x, toward its unflipped right; y: up from its foot), and the
 * seat line is `w` of its width across there. A sitter's hips go on that line, so a chair behind the
 * walk line seats you on its seat as drawn, and a stool in front of it on its top.
 *
 * Austin's picks (2026-12-13): the wooden chair and stool, then "Bamboo stools, the bench and the
 * stumps", the bamboo bench dropped again (DECO_SEATS_OUT). Left out: the giant k04 furniture (the Eesti rooms' climbable set), the platform_bench_*
 * mounds (grassy earth, no seat), tree_floor_stump_01a_et1 (a slanting root mound with no flat top) and
 * corey3_treeStump2 (all five stand in far parallax layers: nothing to reach). A deco turned (r) is
 * no seat (Mazza'la Gala's toppled stool).
 */
import { worldToScreen } from './street-model.js?v=4ded635c';

export const DECO_SEATS = Object.freeze({
  // Snowed In's camp chair (LA9RLGSQ05F3Q69, behind the walk line by the fire), Austin 2026-12-13. Drawn
  // front-on, so you keep the way you face (a stool's rule); its seat board's middle is 46% up the art.
  deco_chair_wooden_ghtest: Object.freeze({ label: 'Chair', kind: 'stool', seat: Object.freeze({ x: 0.024, y: 0.461, w: 0.5 }) }),
  // The three-legged stool: Snowed In's, in front of the walk line by the fire (Austin 2026-12-13), and
  // Growing Stuff's by its round table (LA9S2N3F15F3JD3). The top's middle is 86% up the art.
  deco_stool_wooden_ghtest: Object.freeze({ label: 'Stool', kind: 'stool', seat: Object.freeze({ x: -0.049, y: 0.858, w: 0.5 }) }),
  // The bamboo stool (class `chair`, drawn as a round-topped three-legged stool): Mazza'la Gala's seven
  // upright ones, Badvi Bist, Seela Latta, Diversionary Path (Austin 2026-12-13). Top's middle 86% up.
  chair: Object.freeze({ label: 'Stool', kind: 'stool', seat: Object.freeze({ x: 0, y: 0.857, w: 0.5 }) }),
  // Tree stumps (Austin 2026-12-13), sat on their cut tops, one at a time. corey3_treeStump: the ring's
  // middle 88% up (Georgian Narrows; its others are far parallax art).
  corey3_treeStump: Object.freeze({ label: 'Stump', kind: 'stool', seat: Object.freeze({ x: 0, y: 0.88, w: 0.5 }) }),
  // treeStump3, the tall stump: its top's middle 96% up, a little left of the art's middle (Georgian Narrows).
  treeStump3: Object.freeze({ label: 'Stump', kind: 'stool', seat: Object.freeze({ x: -0.047, y: 0.961, w: 0.4 }) }),
  // tree_int_stump_1, the broad mushroom stump: its top's middle 86% up (Ilmenskie, A Summer's Day,
  // Kristel Kaos, Progress Way; most have a walkable line on the top already).
  tree_int_stump_1: Object.freeze({ label: 'Stump', kind: 'stool', seat: Object.freeze({ x: 0.006, y: 0.857, w: 0.5 }) }),
});

/**
 * Placements left out, by street and key: drawn too far in front of the walk line for a click's reach
 * (checked in Chrome, lane decoseats 2026-12-13), so a Sit there could never be done.
 */
export const DECO_SEATS_OUT = Object.freeze({
  // Hauki Seeks Manor, floor 1: the wooden stool in its front layer, 72 px in front of the floor.
  GDOBRJIEU2V2Q2G: Object.freeze(['d:3037_606']),
  // Mazza'la Gala: the bamboo stool in its front layer, 54 px in front of the walk line by the door; and
  // the bamboo `bench` (its only placement), set as the party's table with stools round it and glasses on
  // top, so a sitter looked wrong on it: its class is off DECO_SEATS too (coordinator, 2026-12-13).
  GDOE67MFL6E2FBR: Object.freeze(['d:886_670', 'd:2767_595']),
});

/**
 * Seat pieces drawn from the side, by sprite: the way whoever sits in one faces (1 right, -1 left, as the art is drawn;
 * a flipped one the other way), as a house's chairs and armchairs seat you (js/sit-lie.js seatFor). Sit again still turns
 * you round. The rest are drawn front on and keep your facing. The model homes' (tools/model-home/furniture.mjs).
 */
export const DECO_SEAT_FACES = Object.freeze({ deco_lawn_chair_1: -1, furniture_armchair: 1, furniture_chair: 1 });
const seatFace = (sprite) => DECO_SEAT_FACES[String(sprite || '').replace(/_\d+$/, (n) => (/^furniture_/.test(sprite) ? '' : n))] || 0;

/** The seat message's f for a street seat starts so (seats.go takes 1..48 of [A-Za-z0-9:_-]). */
export const DECO_SEAT_PREFIX = 'd:';
const ID_OK = /^[A-Za-z0-9_-]{1,40}$/;

/**
 * A map's own seats (ours, Austin 2026-12-22: the coffee shop "as close to the real thing"): a deco of a made street may
 * carry its own `seat`: { kind: 'chair' | 'couch', x, y, w, label? }, x, y and w as DECO_SEATS' seat. A chair is sat on
 * by one; a couch by several side by side, and lain on. js/sit-lie.js SEAT_CLASSES has both classes.
 */
export const MAP_SEATS = Object.freeze({ chair: 'map_seat', couch: 'map_couch' });
const SEAT_WORDS = Object.freeze({ chair: 'Chair', couch: 'Couch' });
const within = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** PURE: a deco's own seat as { classTsid, label, seat }, or null when it has none (or one that makes no sense). */
export function mapSeat(deco) {
  const s = deco?.seat;
  if (!s || typeof s !== 'object' || !Object.hasOwn(MAP_SEATS, String(s.kind))) return null;
  if (!within(s.x ?? 0, -0.5, 0.5) || !within(s.y, 0, 1) || !within(s.w, 0.05, 1)) return null;
  const label = String(s.label ?? '').replace(/[<>`]/g, '').trim().slice(0, 24);
  return { classTsid: MAP_SEATS[s.kind], label: label || SEAT_WORDS[s.kind], seat: { x: s.x ?? 0, y: s.y, w: s.w } };
}

/**
 * A seat painted into a bigger piece of art (the Groddle Meadow cottages, js/cottages.js: Glitch drew each house and its
 * furniture as one deco): a street's `seats` rows have no picture of their own, { kind, x, y, w, b, label?, face?, byDoor?, back? } in the
 * street's screen px: x the seat's middle, y its height, w how wide it is, b the floor under it, and face the way a chair
 * drawn from the side seats you (1 right, -1 left); one with byDoor is only clicked, so Enter beside it takes the door. As the see-through deco (mapSeat's) the rest of this file reads, its
 * clickable box a little higher than the seat (`back` px, for one with a tall back); null for a row that makes no sense.
 */
export const PAINTED_BACK = 36;
export function paintedDeco(s) {
  if (!s || ![s.x, s.y, s.w, s.b].every((v) => typeof v === 'number' && Number.isFinite(v)) || s.w <= 0 || s.y >= s.b) return null;
  const h = s.b - s.y + (within(s.back, 0, 200) ? s.back : PAINTED_BACK);
  const deco = { painted: true, x: s.x, y: s.b, w: s.w, h, seat: { kind: s.kind, x: 0, y: (s.b - s.y) / h, w: 1, label: s.label }, ...(s.face === 1 || s.face === -1 ? { face: s.face } : {}), ...(s.byDoor === true ? { byDoor: true } : {}) };
  return mapSeat(deco) ? deco : null;
}

/** What a deco is called when it is a seat, or ''. */
export function decoSeatLabel(deco) {
  return mapSeat(deco)?.label || (isDecoSeat(deco?.sprite) ? DECO_SEATS[deco.sprite].label : '');
}

/** A seat with no picture of its own (painted into a bigger one) shows the furniture its name or its kind says. */
const SEAT_ICONS = new Set(['armchair', 'bed', 'bench', 'chair', 'loveseat', 'sofa', 'stool']);
/** PURE: the class icon of a kind of seat, by its label. */
export function seatClassIcon(label, kind = 'chair') {
  const word = String(label || '').toLowerCase().split(' ').pop();
  return `assets/sprites/icons/furniture_${SEAT_ICONS.has(word) ? word : kind === 'couch' ? 'sofa' : 'chair'}.webp`;
}

/** PURE: a seat's picture in the Enter chooser: the deco as it is drawn, or its class's icon where it has none, or ''. */
export function decoSeatIcon(deco) {
  const label = decoSeatLabel(deco);
  if (!label) return '';
  if (deco.painted || deco.frame) return seatClassIcon(label, deco.seat?.kind);
  return deco.src || `assets/decos/groddle/${deco.sprite}.webp`;
}

/** True for a class named in DECO_SEATS. */
export function isDecoSeat(sprite) {
  return Object.prototype.hasOwnProperty.call(DECO_SEATS, String(sprite || ''));
}

/**
 * A street seat's key: d:<the deco's id> when it has a plain one, else d:<x>_<y> (where it stands, in
 * the street's screen px), the same on every player's screen of the street.
 */
export function decoSeatKey(deco, pos) {
  const id = String(deco?.id || '');
  if (ID_OK.test(id)) return `${DECO_SEAT_PREFIX}${id}`;
  return `${DECO_SEAT_PREFIX}${Math.round(pos.x)}_${Math.round(pos.y)}`;
}

/**
 * A seat deco as a seat row (js/sit-lie.js seatFor): { classTsid, id, x, y (its foot), w, h, flip,
 * facing? (DECO_SEAT_FACES), lines: [[x1, y, x2, y]] } in the street's screen px. pos: the deco's foot on screen.
 */
export function decoSeatRow(deco, pos) {
  const own = mapSeat(deco);
  const def = own || DECO_SEATS[deco?.sprite];
  if (!def) return null;
  const w = Math.abs(Number(deco.w) || 0);
  const h = Math.abs(Number(deco.h) || 0);
  if (!w || !h) return null;
  const dir = deco.flip ? -1 : 1;
  const cx = pos.x + dir * def.seat.x * w;
  const face = deco.face || dir * seatFace(deco.sprite);
  const y = Math.round(pos.y - def.seat.y * h);
  const half = (def.seat.w * w) / 2;
  return {
    classTsid: own ? own.classTsid : deco.sprite,
    id: decoSeatKey(deco, pos),
    x: Math.round(pos.x),
    y: Math.round(pos.y),
    w: Math.round(w),
    h: Math.round(h),
    flip: Boolean(deco.flip),
    ...(face ? { facing: face } : {}),
    lines: [[Math.round(cx - half), y, Math.round(cx + half), y]],
  };
}

/** True for a layer whose decos stand with the ground: the middleground, or one the street's own size. */
function movesWithGround(layer, street) {
  if (layer?.id === 'middleground') return true;
  const b = street?.bounds;
  if (!b) return false;
  return Number(layer?.w) === b.r - b.l && Number(layer?.h) === b.b - b.t;
}

/**
 * The street's seat decos: [{ key, row (decoSeatRow), deco, layerId, front }]. front: drawn in a
 * layer over the avatars (js/street-render.js layerDrawsInFront), whose sitter must be drawn over it.
 * Hidden or turned decos, hidden layers, and layers that slide against the ground (parallax), seat no one.
 * The seats painted into its art (paintedDeco) come after them, on the middleground.
 */
export function streetDecoSeats(street) {
  const layers = Array.isArray(street?.layers) ? street.layers : [];
  const mid = layers.findIndex((l) => l?.id === 'middleground');
  const midZ = mid < 0 ? null : (layers[mid].z ?? mid);
  const found = [];
  const seen = new Set();
  const out = new Set(DECO_SEATS_OUT[street?.tsid] || []);
  layers.forEach((layer, li) => {
    if (!layer || (layer.id !== 'middleground' && layer.hidden === true)) return;
    if (!movesWithGround(layer, street)) return;
    const local = layer.id !== 'middleground';
    for (const deco of layer.decos || []) {
      if (!deco || deco.hidden || Number(deco.r) || !(isDecoSeat(deco.sprite) || mapSeat(deco))) continue;
      const pos = local ? { x: Number(deco.x) || 0, y: Number(deco.y) || 0 } : worldToScreen(street, Number(deco.x) || 0, Number(deco.y) || 0);
      const row = decoSeatRow(deco, pos);
      if (!row || seen.has(row.id) || out.has(row.id)) continue;
      seen.add(row.id);
      found.push({ key: row.id, row, deco, layerId: String(layer.id || ''), front: midZ !== null && layer.id !== 'middleground' && (layer.z ?? li) > midZ });
    }
  });
  for (const deco of (Array.isArray(street?.seats) ? street.seats : []).map(paintedDeco)) {
    const row = deco && decoSeatRow(deco, deco);
    if (!row || seen.has(row.id)) continue;
    seen.add(row.id);
    found.push({ key: row.id, row, deco, layerId: 'middleground', front: false });
  }
  return found;
}
