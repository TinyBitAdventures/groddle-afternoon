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
 * Sitting on the ground (ours, Austin 2026-12-10): anywhere a Glitch stands on a floor line, not
 * on a ladder, in the air, in water, moving or in the middle of something (groundSitBlock); the
 * seat is where you stand (groundSeat), the pose 'sit_ground'. Street benches are a later pass:
 * SEAT_CLASSES is keyed by class, and a street bench can give a seatFor-shaped seat of its own.
 *
 * The subway car's benches (ours, idea I426, Austin 2026-12-11, report #1186): class 'subway_bench',
 * a seat whose line is the bench's own (js/subway.js carBenches, the ledge riders stand on), passed
 * as row.lines in place of a furniture piece's plats. Sit and Lie down, as a sofa: several sit side
 * by side, one lies alone (seatTaken).
 *
 * The chat commands /sit, /lie, /nap and /stand (ours, Austin 2026-12-10) pick with seatCommand:
 * the nearest seat in reach (the reach a click on it has) that offers the verb and is free, else
 * the ground for /sit, else a line saying why not.
 *
 * Sit while sitting turns round (ours, Austin 2026-12-11, lane sitflip): on any seat or the ground,
 * Sit again (the menu's Sit row, /sit) faces the Glitch the other way on the same spot, no getting
 * up (turnedSeat); the seat keeps the new facing. Lying down and napping keep their way round.
 */
import { furnitureDef, furnitureSize, pieceScale, piecePlatRows } from './home-decor.js?v=4bbfbd42';
import { POSE_STATES } from './avatar-anims.js?v=aee748e3';

/** The verbs each seat class offers, and the pose each takes. */
export const SEAT_CLASSES = Object.freeze({
  furniture_chair: Object.freeze({ kind: 'chair', verbs: Object.freeze({ sit: 'sit_chair' }) }),
  furniture_stool: Object.freeze({ kind: 'stool', verbs: Object.freeze({ sit: 'sit_chair' }) }),
  furniture_bench: Object.freeze({ kind: 'bench', verbs: Object.freeze({ sit: 'sit_chair' }) }),
  furniture_armchair: Object.freeze({ kind: 'armchair', verbs: Object.freeze({ sit: 'sit_armchair' }) }),
  furniture_sofa: Object.freeze({ kind: 'sofa', verbs: Object.freeze({ sit: 'sit_sofa', lie: 'lie_sofa' }) }),
  furniture_loveseat: Object.freeze({ kind: 'sofa', verbs: Object.freeze({ sit: 'sit_sofa', lie: 'lie_sofa' }) }),
  furniture_bed: Object.freeze({ kind: 'bed', verbs: Object.freeze({ lie: 'lie_bed', nap: 'nap_bed' }) }),
  // #1186 (I426): a subway car's padded bench, sat and lain on as a sofa; its line is row.lines.
  subway_bench: Object.freeze({ kind: 'bench', verbs: Object.freeze({ sit: 'sit_sofa', lie: 'lie_sofa' }) }),
  // Lane hallseats (Austin 2026-12-11): the Group Hall's own bench (js/group-hall-furniture.js, its seat line there).
  hall_furniture_bench: Object.freeze({ kind: 'bench', verbs: Object.freeze({ sit: 'sit_chair' }) }),
  // Lane library408 (Austin 2026-12-11: "I'd like to be able to sit on this red chair"): the Library's Reading
  // Armchair, sat in as a house Armchair; its seat line is its own `seat` (js/group-hall-furniture.js).
  library_furniture_armchair: Object.freeze({ kind: 'armchair', verbs: Object.freeze({ sit: 'sit_armchair' }) }),
});

/** A seat row that brings its own seat line(s) ([x1, y1, x2, y2] in world px: a subway bench), not a furniture piece's plats. */
const ownLines = (row) => (Array.isArray(row?.lines) ? row.lines.filter((l) => Array.isArray(l) && l.length === 4 && l[0] !== l[2]).map((l) => (l[0] <= l[2] ? [...l] : [l[2], l[3], l[0], l[1]])) : null);

/** A piece's seat lines: its plats from the source, else a made piece's own `seat` (js/group-hall-furniture.js). */
function seatRows(classTsid, upgradeId = '') {
  const rows = piecePlatRows(classTsid, upgradeId);
  return rows.length ? rows : furnitureDef(classTsid)?.seat || [];
}

/** Verb ids (prefixed: feature verbs share one namespace), labels and tips, in menu order. */
export const SEAT_VERBS = Object.freeze([
  Object.freeze({ id: 'seat_sit', verb: 'sit', label: 'Sit', tooltip: 'Have a seat' }),
  Object.freeze({ id: 'seat_lie', verb: 'lie', label: 'Lie down', tooltip: 'Stretch out' }),
  Object.freeze({ id: 'seat_nap', verb: 'nap', label: 'Nap', tooltip: 'Curl up for a little mood' }),
]);

export const SIT_LIE_TEXT = Object.freeze({
  standTip: 'Jump or walk off to get up.',
  /** Sit's tip while you sit (lane sitflip): Sit again turns you round. */
  turnTip: 'Face the other way',
  napMood: (n) => `A nice nap: +${n} mood`,
  napFull: "You've napped all you can today.",
  tooShort: "There isn't room to lie down on that.",
  // The chat commands (/sit, /lie, /nap, /stand) and sitting on the ground.
  nothingToLie: "There's nothing to lie on here.",
  nothingToNap: "There's no bed to nap on here.",
  taken: "Someone's already there.",
  standing: "You're already on your feet.",
  already: "You're already there.",
  inAir: "You can't sit down in mid-air.",
  ladder: 'Climb off the ladder first.',
  water: "You can't sit down in the water.",
  moving: 'Stand still first.',
  /** js/slash-commands.js SLASH_TEXT.busy (inc_houses.js:1041), the same words. */
  busy: "You need to finish up what you're working on first.",
});

/** The ground sit's pose and its seat id (online, the seat message's f). */
export const GROUND_POSE = 'sit_ground';
export const GROUND_SEAT_ID = 'ground';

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
  if (!SEAT_CLASSES[row?.classTsid]) return false;
  const own = ownLines(row);
  return own ? own.length > 0 : seatRows(row.classTsid, row.upgradeId).length > 0;
}

/** The pose a verb takes on a class, or null. */
export function poseFor(classTsid, verbId) {
  const def = SEAT_CLASSES[classTsid];
  const v = SEAT_VERBS.find((row) => row.id === verbId);
  const pose = def && v ? def.verbs[v.verb] : null;
  return pose && POSE_STATES.includes(pose) ? pose : null;
}

/** True for a sitting pose (on a piece or the ground): Sit again turns round there (lane sitflip). */
export function sittingPose(pose) {
  return /^sit_/.test(String(pose || ''));
}

/**
 * Lane sitflip (Austin 2026-12-11): the seat a sitter is in, turned to face the other way. Same
 * spot, pose and way up (standX, standY, jumpY); facing reversed, and side with it (a sitter's side
 * is its facing). null for a seat that is not a sit (lying and napping keep their way round).
 */
export function turnedSeat(seat) {
  if (!seat || !sittingPose(seat.pose)) return null;
  const facing = Number(seat.facing) < 0 ? 1 : -1;
  return { ...seat, facing, side: facing };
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
  const own = ownLines(row);
  if (own) return own.map(([x1, y1, x2, y2]) => [x0 + x1, y1, x0 + x2, y2]);
  const rows = seatRows(row?.classTsid, row?.upgradeId);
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
 * Why a Glitch can't sit down here and now, or '' when it can. body: { onGround, climbing, water,
 * moving, acting } (game.js engine.seatBody): on a ladder, in the air, in water (a swim's
 * jetpack physics), walking or sliding, or in the middle of something (a verb, a menu).
 */
export function groundSitBlock(body = {}) {
  if (body.climbing) return SIT_LIE_TEXT.ladder;
  if (body.water) return SIT_LIE_TEXT.water;
  if (!body.onGround) return SIT_LIE_TEXT.inAir;
  if (body.moving) return SIT_LIE_TEXT.moving;
  if (body.acting) return SIT_LIE_TEXT.busy;
  return '';
}

/**
 * Sitting on the ground where a Glitch stands (feet at x, y on the floor line, facing 1 right or -1
 * left): a seatFor-shaped seat whose contact is the feet. Getting up stands you on the same spot.
 */
export function groundSeat({ x = 0, y = 0, facing = 1 } = {}) {
  const f = facing < 0 ? -1 : 1;
  const gx = Math.round(Number(x) || 0);
  const gy = Math.round(Number(y) || 0);
  return { pose: GROUND_POSE, id: GROUND_SEAT_ID, x: gx, y: gy, facing: f, side: f, standX: gx, standY: gy, jumpY: gy - 1, lineLeft: gx, lineRight: gx };
}

/** The pieces one Glitch fills: a one-person seat, or any piece someone lies or naps on. */
export function seatTaken(classTsid, verb, otherPoses = []) {
  const poses = (otherPoses || []).filter(Boolean);
  if (!poses.length) return false;
  const kind = SEAT_CLASSES[classTsid]?.kind;
  if (verb !== 'sit' || ONE_SEAT.has(kind) || kind === 'bed') return true;
  // A sofa or a bench seats more than one, unless someone is stretched out on it.
  return poses.some((p) => lyingPose(p));
}

/**
 * What /sit, /lie, /nap or /stand does (pure). ctx:
 *   seated: the seat you are in ({ id, pose }) or null
 *   body: game.js engine.seatBody (groundSitBlock)
 *   seats: the seat pieces here, [{ key, classTsid, dist, inReach, fits: { sit, lie, nap }, taken: { sit, lie, nap } }]
 *     (dist from your feet, inReach: a click's reach, fits: seatFor finds a place for the verb,
 *     taken: seatTaken, someone else is on it)
 * Returns { stand: true }, { turn: true }, { seat: key, verbId }, { ground: true } or { say }.
 * /sit while sitting (a piece or the ground) turns round where you are (lane sitflip, turnedSeat).
 */
export function seatCommand(verb, ctx = {}) {
  const seated = ctx.seated || null;
  if (verb === 'stand') return seated ? { stand: true } : { say: SIT_LIE_TEXT.standing };
  const v = SEAT_VERBS.find((row) => row.verb === verb);
  if (!v) return null;
  if (verb === 'sit' && seated && sittingPose(seated.pose)) return { turn: true };
  // Seated, the body is held still on the seat: sitting elsewhere starts from there.
  const block = seated ? '' : groundSitBlock(ctx.body);
  if (block) return { say: block };
  const near = (ctx.seats || [])
    .filter((s) => s && s.inReach && SEAT_CLASSES[s.classTsid]?.verbs[verb] && s.fits?.[verb] !== false)
    .sort((a, b) => (Number(a.dist) || 0) - (Number(b.dist) || 0));
  const free = near.find((s) => !(s.taken && s.taken[verb]));
  if (free) {
    const pose = SEAT_CLASSES[free.classTsid].verbs[verb];
    if (seated && seated.id === free.key && seated.pose === pose) return { say: SIT_LIE_TEXT.already };
    return { seat: free.key, verbId: v.id };
  }
  if (verb === 'sit') {
    // Lying on a piece, /sit with nothing free in reach: down onto the ground from where you stood.
    return { ground: true };
  }
  if (near.length) return { say: SIT_LIE_TEXT.taken };
  return { say: verb === 'nap' ? SIT_LIE_TEXT.nothingToNap : SIT_LIE_TEXT.nothingToLie };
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
 * NAP_EVERY_MS napping on a bed, at most NAP_DAY_CAP a game day. The energy is restEnergyStep's.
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

/**
 * A clean nap state from a save (or a fresh one): the day's mood (got), and the rest's energy
 * (energy: today's whole points, bank: a fraction waiting; restEnergyStep).
 */
export function normalizeNapState(raw) {
  const day = typeof raw?.day === 'string' ? raw.day.slice(0, 32) : '';
  const got = Math.max(0, Math.min(NAP_DAY_CAP, Math.floor(Number(raw?.got) || 0)));
  const energy = Math.max(0, Math.min(100000, Math.floor(Number(raw?.energy) || 0)));
  const bank = Math.max(0, Math.min(1, Number(raw?.bank) || 0));
  return { day, got, ms: 0, energy, bank, restMs: 0 };
}

/**
 * Energy back from a rest at home (ours, an invention: Austin approved 2026-12-10). Napping on a bed
 * gives REST_ENERGY.share of max energy every REST_ENERGY.napEveryMs; lying down on a sofa or a bed
 * half that (every lieEveryMs); sitting gives none. At most REST_ENERGY.dayCap of max energy a game
 * day (napStep's day), naps and lying together. Only in your own homes, only while the game runs
 * and the tab is visible. Fractions bank, so a 100 tank gains 1 every 2 minutes napping.
 */
export const REST_ENERGY = Object.freeze({ share: 0.01, napEveryMs: 2 * 60 * 1000, lieEveryMs: 4 * 60 * 1000, dayCap: 0.2 });

export const REST_ENERGY_TEXT = Object.freeze({
  rested: "You feel rested. Napping won't give more energy until tomorrow.",
});

/** How a pose rests: 'nap', 'lie' or '' (sitting, on furniture or the ground, gives no energy). */
export function restKind(pose) {
  const p = String(pose || '');
  if (/^nap_/.test(p)) return 'nap';
  if (/^lie_/.test(p)) return 'lie';
  return '';
}

/** The day's energy cap for a tank (whole points). */
export const restEnergyCap = (energyMax) => Math.floor(Math.max(1, Number(energyMax) || 0) * REST_ENERGY.dayCap);

/**
 * One step of the rest's energy clock. state: the nap state ({ day, energy, bank, restMs, ... }:
 * today's energy so far, the fraction banked, the rest time toward the next share). opts: { day,
 * dtMs, pose, own (your own home), visible (the tab), energyMax, room (energy short of full) }.
 * Returns { state, energy (whole points to give now), capped (the cap was reached just now) }.
 */
export function restEnergyStep(state, { day, dtMs, pose, own = false, visible = true, energyMax = 100, room = Infinity } = {}) {
  const s = state && state.day === day ? { ...state } : { ...(state || {}), day, got: 0, ms: 0, energy: 0, bank: 0, restMs: 0 };
  s.energy = Math.max(0, Math.floor(Number(s.energy) || 0));
  s.bank = Math.max(0, Number(s.bank) || 0);
  s.restMs = Math.max(0, Number(s.restMs) || 0);
  const kind = restKind(pose);
  const cap = restEnergyCap(energyMax);
  if (!kind || !own || !visible || s.energy >= cap) return { state: s, energy: 0, capped: false };
  // Napping counts its time whole; lying counts half (one share every 4 minutes).
  s.restMs += Math.max(0, Number(dtMs) || 0) * (kind === 'nap' ? 1 : REST_ENERGY.napEveryMs / REST_ENERGY.lieEveryMs);
  while (s.restMs >= REST_ENERGY.napEveryMs) {
    s.restMs -= REST_ENERGY.napEveryMs;
    s.bank += Math.max(1, Number(energyMax) || 0) * REST_ENERGY.share;
  }
  const whole = Math.floor(s.bank + 1e-9);
  const give = Math.max(0, Math.min(whole, cap - s.energy, Math.floor(Number(room) >= 0 ? Number(room) : 0)));
  s.bank -= give;
  // A full tank keeps no more than a point waiting.
  if (give < whole) s.bank = Math.min(s.bank, 1);
  s.energy += give;
  return { state: s, energy: give, capped: give > 0 && s.energy >= cap };
}

