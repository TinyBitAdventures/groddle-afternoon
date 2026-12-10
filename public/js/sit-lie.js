/**
 * Sitting, lying down and napping on home furniture (ours: Glitch had no sit or lie pose; asked
 * for by players many times, ideas I353 and I241; Austin 2026-12-09). PURE: which pieces offer
 * which verbs, where on a placed piece a Glitch sits or lies, and the nap's little mood back.
 * features/seats-feature.js puts the verbs on the pieces and game.js holds the Glitch in the pose
 * (engine.seatPlayer); js/avatar-poses.js draws the poses.
 *
 * Where to sit comes from the lines players already stand on (js/furniture-plats-data.js, the
 * pieces' own plats from the source, per style): the seat line is the plat under the seat, and a
 * lier's head goes at one end of it. A pose's sprite stands its contact point (the seat under the
 * hips, or the head end of the line) on that line.
 *
 * Street benches and sitting on the ground are a second pass: SEAT_CLASSES is keyed by class, and
 * a street bench (or the ground) can give a seatFor-shaped seat of its own.
 */
import { furnitureSize, pieceScale, piecePlatRows } from './home-decor.js?v=fa91cc60';
import { POSE_STATES } from './avatar-anims.js?v=95eed243';

/** The verbs each seat class offers, and the pose each takes. */
export const SEAT_CLASSES = Object.freeze({
  furniture_chair: Object.freeze({ kind: 'chair', verbs: Object.freeze({ sit: 'sit_chair' }) }),
  furniture_stool: Object.freeze({ kind: 'stool', verbs: Object.freeze({ sit: 'sit_chair' }) }),
  furniture_bench: Object.freeze({ kind: 'bench', verbs: Object.freeze({ sit: 'sit_chair' }) }),
  furniture_armchair: Object.freeze({ kind: 'armchair', verbs: Object.freeze({ sit: 'sit_armchair' }) }),
  furniture_sofa: Object.freeze({ kind: 'sofa', verbs: Object.freeze({ sit: 'sit_sofa', lie: 'lie_sofa' }) }),
  furniture_loveseat: Object.freeze({ kind: 'sofa', verbs: Object.freeze({ sit: 'sit_sofa', lie: 'lie_sofa' }) }),
  furniture_bed: Object.freeze({ kind: 'bed', verbs: Object.freeze({ lie: 'lie_bed', nap: 'nap_bed' }) }),
});

/** Verb ids (prefixed: feature verbs share one namespace), labels and tips, in menu order. */
export const SEAT_VERBS = Object.freeze([
  Object.freeze({ id: 'seat_sit', verb: 'sit', label: 'Sit', tooltip: 'Have a seat' }),
  Object.freeze({ id: 'seat_lie', verb: 'lie', label: 'Lie down', tooltip: 'Stretch out' }),
  Object.freeze({ id: 'seat_nap', verb: 'nap', label: 'Nap', tooltip: 'Curl up for a little mood' }),
]);

export const SIT_LIE_TEXT = Object.freeze({
  standTip: 'Jump or walk off to get up.',
  napMood: (n) => `A nice nap: +${n} mood`,
  napFull: "You've napped all you can today.",
  tooShort: "There isn't room to lie down on that.",
});

/** Pieces whose seat is the middle of their line (a one-person seat); the others sit where you stand. */
const ONE_SEAT = new Set(['chair', 'stool', 'armchair']);
/** Px a sitter keeps from the ends of a long seat's line. */
const END_INSET = 18;
/** Px from a line's end to a lier's head (the head's middle), as a share of the line, within these. */
const HEAD_INSET = Object.freeze({ share: 0.2, min: 24, max: 46 });
/** Px a lying Glitch needs along the line, head end to toes (the lie sheets' poses, about 100 px). */
export const LIE_LENGTH = 104;
/** Px of line at least, to lie down on. */
const LIE_MIN = 72;
/** Px from a lier's head (its middle) to their toes: a bed's pillow keeps this much line on the feet's side. */
const FEET_REACH = 82;

/**
 * Where a bed's pillow is (Austin 2026-12-09: lying down or napping puts the head on the pillow,
 * whichever side you came from). Every bed is drawn front-on with its pillows (or headboard) at the
 * back in the middle (the 25 bed arts, base and styles; a few have no pillow: listed below), so the
 * head goes at the art's middle and the body lies toward the art's left, mirrored with the piece.
 * share: the pillow's middle as a share of the art's width from its left (unflipped); feet: the
 * side the feet go (-1 left, 1 right, unflipped). PILLOW_STYLES holds a style that differs (none do).
 */
export const PILLOW = Object.freeze({ furniture_bed: Object.freeze({ share: 0.5, feet: -1 }) });
export const PILLOW_STYLES = Object.freeze({});
/** Bed styles with no pillow or headboard to read: the head goes to the middle all the same. */
export const NO_PILLOW_BEDS = Object.freeze(['105', '106', '272', '281', '507', '512', '523', '654', '671']);

/** A placed bed's pillow in world px: { x, feet } (feet -1: the body lies to the left), or null for a piece with none. */
export function pillowFor(row, x0 = 0) {
  const base = PILLOW[row?.classTsid];
  if (!base) return null;
  const p = { ...base, ...(PILLOW_STYLES[`${row.classTsid}:${row.upgradeId || ''}`] || {}) };
  const dir = row.facingRight === false ? -1 : 1;
  const w = furnitureSize(row.classTsid, row.upgradeId).w;
  return { x: x0 + (Number(row.x) || 0) + dir * (p.share - 0.5) * w, feet: dir * p.feet };
}

/** Px from the head to the body's middle while lying: where a getting-up Glitch stands. */
const LIE_MIDDLE = 46;

/** The verbs a placed piece offers (feature verbs), [] for a piece that is no seat. */
export function seatVerbs(classTsid) {
  const def = SEAT_CLASSES[classTsid];
  if (!def) return [];
  return SEAT_VERBS.filter((v) => def.verbs[v.verb]);
}

/** True when a placed piece is a seat with a line to sit on (two hidden test sofas have none). */
export function hasSeat(row) {
  return Boolean(SEAT_CLASSES[row?.classTsid]) && piecePlatRows(row.classTsid, row.upgradeId).length > 0;
}

/** The pose a verb takes on a class, or null. */
export function poseFor(classTsid, verbId) {
  const def = SEAT_CLASSES[classTsid];
  const v = SEAT_VERBS.find((row) => row.id === verbId);
  const pose = def && v ? def.verbs[v.verb] : null;
  return pose && POSE_STATES.includes(pose) ? pose : null;
}

/** True for a pose that lies along the line (lie, nap). */
export function lyingPose(pose) {
  return /^(lie|nap)_/.test(String(pose || ''));
}

/**
 * A placed piece's lines in world px (x0: the room's world x), [x1, y1, x2, y2] with x1 < x2,
 * mirrored for a piece facing left (home-decor furniturePlatforms' maths, without its headroom
 * cut: a seat is never near the ceiling).
 */
export function seatLines(row, x0 = 0) {
  const rows = piecePlatRows(row?.classTsid, row?.upgradeId);
  if (!rows.length) return [];
  const s = pieceScale(row.classTsid, row.upgradeId);
  const dir = row.facingRight === false ? -1 : 1;
  const x = x0 + (Number(row.x) || 0);
  const y = Number(row.y) || 0;
  const out = [];
  for (const [ax1, ay1, ax2, ay2] of rows) {
    let a = [x + dir * ax1 * s, y + ay1 * s];
    let b = [x + dir * ax2 * s, y + ay2 * s];
    if (a[0] > b[0]) [a, b] = [b, a];
    if (a[0] === b[0]) continue;
    out.push([a[0], a[1], b[0], b[1]]);
  }
  return out;
}

/** Px between two lines' ends that still makes them one seat (a curved seat drawn as segments). */
const JOIN_PX = 4;
/** A run this share of the widest's width or more can be the seat (the lowest of them is). */
const RUN_SHARE = 0.6;

/**
 * The seat itself among a piece's lines: the widest run of touching lines (a curved or stepped seat
 * is drawn as segments; a chair back, an armrest or a shelf over a loveseat stands apart from it).
 */
export function seatRun(lines) {
  const runs = [];
  for (const line of [...lines].sort((a, b) => a[0] - b[0])) {
    const run = runs.find((r) => r.some((o) => Math.abs(o[2] - line[0]) <= JOIN_PX && Math.abs(o[3] - line[1]) <= JOIN_PX));
    if (run) run.push(line);
    else runs.push([line]);
  }
  const width = (r) => Math.max(...r.map((l) => l[2])) - Math.min(...r.map((l) => l[0]));
  const low = (r) => Math.max(...r.map((l) => Math.max(l[1], l[3])));
  const widest = Math.max(0, ...runs.map(width));
  // Of the runs nearly as wide as the widest, the lowest: a chair's back can be as wide as its seat.
  return runs.filter((r) => width(r) >= widest * RUN_SHARE).sort((a, b) => low(b) - low(a))[0] || [];
}

/** The seat line's y at world x: the highest line over x (a sloped or stepped seat), else the nearest end's. */
export function lineYAt(lines, x) {
  let best = null;
  for (const [x1, y1, x2, y2] of lines) {
    if (x < x1 || x > x2) continue;
    const y = y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
    if (best == null || y < best) best = y;
  }
  if (best != null) return best;
  let near = null;
  for (const [x1, y1, x2, y2] of lines) {
    for (const [px, py] of [[x1, y1], [x2, y2]]) if (!near || Math.abs(px - x) < Math.abs(near[0] - x)) near = [px, py];
  }
  return near ? near[1] : null;
}

/**
 * Where a Glitch at world x `fromX` (feet at `fromY`, facing `facing`: 1 right, -1 left) sits or
 * lies on a placed piece:
 *   { pose, x, y, facing (1 right, -1 left), side, standX, standY, jumpY, lineLeft, lineRight }
 * x, y: the pose's contact point (the sprite's anchor), y on the seat line. A sitter faces the
 * way a chair or armchair faces (its back behind them); on a sofa, loveseat, bench or stool they
 * keep their current facing (falling back to the side they came from when omitted, #1147).
 * On a sofa or loveseat a lier follows the piece's flip (#1145: unflipped head on the left facing
 * right, flipped head on the right facing left); on a bed, on its pillow (pillowFor). They
 * face away from the head (`side` is the head end: -1 left, 1 right). standX/standY: where they stand again on getting up (by the piece, on the
 * floor they came from); jumpY: the feet just over the seat line, for a jump straight out.
 * null when the piece has no line, the verb is not its, or a lier would not fit.
 */
export function seatFor(row, verbId, { x0 = 0, fromX = 0, fromY = 0, facing: wantFacing } = {}) {
  const pose = poseFor(row?.classTsid, verbId);
  if (!pose) return null;
  const lines = seatRun(seatLines(row, x0));
  if (!lines.length) return null;
  const left = Math.min(...lines.map((l) => l[0]));
  const right = Math.max(...lines.map((l) => l[2]));
  const mid = (left + right) / 2;
  const kind = SEAT_CLASSES[row.classTsid].kind;
  const base = { pose, lineLeft: Math.round(left), lineRight: Math.round(right), standY: Math.round(fromY) };
  if (lyingPose(pose)) {
    const len = right - left;
    // A short sofa's feet may hang past its line, over the arm (loveseats 26 and 28: 81 px).
    if (len < LIE_MIN) return null;
    const inset = Math.max(HEAD_INSET.min, Math.min(HEAD_INSET.max, len * HEAD_INSET.share));
    const pillow = pillowFor(row, x0);
    let side;
    let x;
    if (pillow) {
      // A bed: the head on its pillow whichever side you came from, the feet toward pillow.feet.
      side = -pillow.feet;
      const lo = side > 0 ? left + FEET_REACH : left + inset;
      const hi = side > 0 ? right - inset : right - FEET_REACH;
      x = lo <= hi ? Math.max(lo, Math.min(hi, pillow.x)) : (side > 0 ? right - inset : left + inset);
    } else {
      // #1145: flipped sofa/loveseat follows the piece's flip like beds (facingRight decides the head end).
      side = row.facingRight === false ? 1 : -1;
      x = side < 0 ? left + inset : right - inset;
    }
    // Facing right tips the head back to the left (js/avatar-poses.js): the head end decides it.
    const facing = side < 0 ? 1 : -1;
    const standX = x + facing * LIE_MIDDLE;
    const y = lineYAt(lines, standX);
    return { ...base, x: Math.round(x), y: Math.round(y), facing, side, standX: Math.round(standX), jumpY: Math.round(y) - 1 };
  }
  let x;
  if (ONE_SEAT.has(kind)) x = mid;
  else x = Math.max(left + END_INSET, Math.min(right - END_INSET, fromX));
  const chairLike = kind === 'chair' || kind === 'armchair';
  // #1147: chairs and armchairs follow their flip; stools, benches, sofas and loveseats keep the Glitch's facing.
  const keepFacing = wantFacing === 'left' ? -1
    : wantFacing === 'right' ? 1
    : (typeof wantFacing === 'number' && Number.isFinite(wantFacing) && wantFacing !== 0 ? (wantFacing < 0 ? -1 : 1) : 0);
  const facing = chairLike ? (row.facingRight === false ? -1 : 1) : (keepFacing || (fromX <= x ? 1 : -1));
  const y = lineYAt(lines, x);
  return { ...base, x: Math.round(x), y: Math.round(y), facing, side: facing, standX: Math.round(x), jumpY: Math.round(y) - 1 };
}

/**
 * True when the piece a Glitch sits on is no longer as it was (moved, flipped, restyled, picked
 * up): the sitter stands up first. `was` and `now` are placed rows (now null: gone).
 */
export function seatMoved(was, now) {
  if (!was) return false;
  if (!now) return true;
  return Number(was.x) !== Number(now.x) || Number(was.y) !== Number(now.y) || (was.facingRight === false) !== (now.facingRight === false) || String(was.upgradeId || '') !== String(now.upgradeId || '') || was.classTsid !== now.classTsid;
}

/**
 * The nap's mood (ours, an invention: Austin picked "a little mood back"): +NAP_MOOD every
 * NAP_EVERY_MS napping on a bed, at most NAP_DAY_CAP a game day; no energy.
 */
export const NAP_MOOD = 1;
export const NAP_EVERY_MS = 10000;
export const NAP_DAY_CAP = 30;

/**
 * One step of a nap's clock. state: { day, got, ms } (the day's mood so far and the time banked
 * toward the next point). Returns { state, mood }: the mood earned now (0 or NAP_MOOD).
 */
export function napStep(state, { day, dtMs, napping }) {
  const s = state && state.day === day ? { ...state } : { day, got: 0, ms: 0 };
  if (!napping || s.got >= NAP_DAY_CAP) return { state: { ...s, ms: napping ? s.ms : 0 }, mood: 0 };
  s.ms += Math.max(0, Number(dtMs) || 0);
  if (s.ms < NAP_EVERY_MS) return { state: s, mood: 0 };
  s.ms -= NAP_EVERY_MS;
  const mood = Math.min(NAP_MOOD, NAP_DAY_CAP - s.got);
  s.got += mood;
  return { state: s, mood };
}

/** A clean nap state from a save (or a fresh one). */
export function normalizeNapState(raw) {
  const day = typeof raw?.day === 'string' ? raw.day.slice(0, 32) : '';
  const got = Math.max(0, Math.min(NAP_DAY_CAP, Math.floor(Number(raw?.got) || 0)));
  return { day, got, ms: 0 };
}
