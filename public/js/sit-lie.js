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
 * Street seats (ours, Austin 2026-12-13, lane decoseats): the street decos js/deco-seats.js names (the
 * wooden chair and stool, the bamboo stools, tree stumps) are seats of their own class, Sit as on a
 * stool (one sitter, the seat's middle, your facing kept), their line the deco art's seat (row.lines).
 *
 * Sit while sitting turns round (ours, Austin 2026-12-11, lane sitflip): on any seat or the ground,
 * Sit again (the menu's Sit row, /sit) faces the Glitch the other way on the same spot, no getting
 * up (turnedSeat); the seat keeps the new facing.
 *
 * Lie down again turns round (ours, Austin 2026-12-18, #1541): lying or napping on a piece, choosing
 * the same verb again (the menu's row, /lie, /nap) lies you the other way round on it (turnedLie): a
 * sofa's head goes to its other end, a bed's head stays on the pillow and the feet point the other way.
 *
 * Beds (ours, Austin 2026-12-18, #1541 and #1542): Sit as on a sofa (several side by side, nobody sits
 * while someone lies there, nobody lies while someone sits); a lier's head on the pillow, the feet
 * toward the way they faced; and two may lie head to head on a bed long enough for both (bedPair),
 * each on their own half, never drawn over each other: on a shorter bed the second has no room.
 */
import { FURNITURE_HOLDERS, furnitureDef, furnitureHolderOf, furnitureSize, pieceScale, piecePlatRows } from './home-decor.js?v=9f15b655';
import { POSE_STATES } from './avatar-anims.js?v=67a1e88f';
import { DECO_SEATS } from './deco-seats.js?v=9343f1e8';
import { blockBarrierCrossing, isStandable } from './street-model.js?v=baab7932';
import { walkSurfaceY } from './walk-surface.js?v=16fd1968';

/** The verbs each seat class offers, and the pose each takes. */
export const SEAT_CLASSES = Object.freeze({
  furniture_chair: Object.freeze({ kind: 'chair', verbs: Object.freeze({ sit: 'sit_chair' }) }),
  furniture_stool: Object.freeze({ kind: 'stool', verbs: Object.freeze({ sit: 'sit_chair' }) }),
  furniture_bench: Object.freeze({ kind: 'bench', verbs: Object.freeze({ sit: 'sit_chair' }) }),
  furniture_armchair: Object.freeze({ kind: 'armchair', verbs: Object.freeze({ sit: 'sit_armchair' }) }),
  furniture_sofa: Object.freeze({ kind: 'sofa', verbs: Object.freeze({ sit: 'sit_sofa', lie: 'lie_sofa' }) }),
  furniture_loveseat: Object.freeze({ kind: 'sofa', verbs: Object.freeze({ sit: 'sit_sofa', lie: 'lie_sofa' }) }),
  // #1541 (Austin 2026-12-18): a bed is sat on as a sofa too; Lie down stays its first verb (menu order: these keys').
  furniture_bed: Object.freeze({ kind: 'bed', verbs: Object.freeze({ lie: 'lie_bed', nap: 'nap_bed', sit: 'sit_sofa' }) }),
  // #1186 (I426): a subway car's padded bench, sat and lain on as a sofa; its line is row.lines.
  subway_bench: Object.freeze({ kind: 'bench', verbs: Object.freeze({ sit: 'sit_sofa', lie: 'lie_sofa' }) }),
  // Lane hallseats (Austin 2026-12-11): the Group Hall's own bench (js/group-hall-furniture.js, its seat line there).
  hall_furniture_bench: Object.freeze({ kind: 'bench', verbs: Object.freeze({ sit: 'sit_chair' }) }),
  // Lane library408 (Austin 2026-12-11: "I'd like to be able to sit on this red chair"): the Library's Reading
  // Armchair, sat in as a house Armchair; its seat line is its own `seat` (js/group-hall-furniture.js).
  library_furniture_armchair: Object.freeze({ kind: 'armchair', verbs: Object.freeze({ sit: 'sit_armchair' }) }),
  // Lane decoseats (Austin 2026-12-13, Snowed In): the street decos named in js/deco-seats.js DECO_SEATS
  // (chairs, stools, stumps), Sit as on a stool; their seat line is the row's own (decoSeatRow).
  // A made street's own seats (js/deco-seats.js mapSeat): a chair, and a couch sat and lain on as a subway bench is.
  map_seat: Object.freeze({ kind: 'stool', verbs: Object.freeze({ sit: 'sit_chair' }) }),
  map_couch: Object.freeze({ kind: 'bench', verbs: Object.freeze({ sit: 'sit_sofa', lie: 'lie_sofa' }) }),
  ...Object.fromEntries(Object.entries(DECO_SEATS).map(([cls, d]) => [cls, Object.freeze({ kind: d.kind, verbs: Object.freeze({ sit: 'sit_chair' }) })])),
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
  /**
   * Lane hints (a player in live chat, 2026-12-13: how to sit where there is nothing to click): the
   * first Sit on a seat you clicked also says /sit works anywhere (on the ground where you stand).
   */
  sitAnywhereTip: 'Jump or walk off to get up. Type /sit to sit anywhere.',
  /** Sit's tip while you sit (lane sitflip): Sit again turns you round. */
  turnTip: 'Face the other way',
  /** #1541: Lie down's (and Nap's) tip while you lie or nap there: the same verb again turns you round. */
  lieTurnTip: 'Lie the other way round',
  /** #1541: the first time you lie down or nap, how to get up and how to turn round. */
  lieTip: (verb) => `Jump or walk off to get up. ${verb === 'nap' ? 'Nap' : 'Lie down'} again to turn round.`,
  /** #1542: lying head to head, the other way round would lie on the other sleeper. */
  noTurn: "There isn't room to turn round.",
  napMood: (n) => `A nice nap: +${n} mood`,
  napFull: "You've napped all you can today.",
  tooShort: "There isn't room to lie down on that.",
  // The chat commands (/sit, /lie, /nap, /stand) and sitting or lying (I918) on the ground.
  /** I918: a ledge, a slope or a wall where the body would go. */
  noGroundRoom: "There isn't room to lie down here.",
  /** I918: standing on a table, a shelf or any other piece you can't lie on. */
  onPiece: "You can't lie down on that.",
  /** I918: the first time you lie on the ground. */
  groundLieTip: 'Jump or walk off to get up. Type /lie again to turn round.',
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
/** I918: lying on the ground is the sofa's lie (its head lower than on a bed's pillow), so every game that knows sofas draws it. */
export const GROUND_LIE_POSE = 'lie_sofa';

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
 * #1542, two on a bed head to head (bedPair): px from each head's middle to where the two heads meet (the
 * back of a head, its hair, measured on the default look lying on the base bed: 34 to 40), and px the
 * toes may reach past the line's end (FEET_REACH keeps ~8 spare; a bed's frame stands ~30 px past its
 * line). Only the base bed (205 px of line) is long enough for two with the toes inside this; the shorter beds
 * reach past their ends (PAIR_TOES_MAX).
 */
export const PAIR_HEAD = 34;
const PAIR_TOES_OVER = 14;
/**
 * W18 (Explainer round 25, Austin's pick A: two on every bed, "as long as we can draw them visually so they
 * both are shown"): on a bed too short for two with the toes inside PAIR_TOES_OVER (every style but the base
 * bed: 110 to 184 px of line, style 105's mattress the shortest between its raised ends), the toes may reach up to this far past the line's ends (ours: a bed's frame
 * stands ~30 px past its line), so the two still lie head to head, each whole, none over the other.
 */
export const PAIR_TOES_MAX = 72;
/**
 * W18 (Austin: "keep it family friendly"): px more each head keeps from where the two meet, so their hair
 * never touches (head to head with no gap, the two hair tufts drew one heart shape).
 */
export const PAIR_GAP = 10;
/**
 * W18: px either side of a sitter's middle that is theirs on a seat line, so two never draw over each other
 * (the default look sitting, its hair the widest part, measured in Chrome: about 76 px wide).
 */
export const SIT_HALF = 38;
/** W18: px behind a lier's head middle (the back of the head and its hair, with the pair's gap) that is theirs on the line. */
const HEAD_BACK = PAIR_HEAD + PAIR_GAP;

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

/** The verbs a placed piece offers (feature verbs) in its class's order (the first is the menu's first), [] for no seat. */
export function seatVerbs(classTsid) {
  const def = SEAT_CLASSES[classTsid];
  if (!def) return [];
  return Object.keys(def.verbs).map((verb) => SEAT_VERBS.find((v) => v.verb === verb)).filter(Boolean);
}

/** The verb id that takes a pose on a class ('seat_lie' for lie_bed on a bed), or ''. */
export function verbForPose(classTsid, pose) {
  const def = SEAT_CLASSES[classTsid];
  const verb = def ? Object.keys(def.verbs).find((k) => def.verbs[k] === pose) : '';
  return verb ? SEAT_VERBS.find((v) => v.verb === verb)?.id || '' : '';
}

/** True when a placed piece is a seat with a line to sit on. */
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
 * is its facing). null for a seat that is not a sit (lying and napping turn round in features/seats-feature.js turnLying, #1541).
 */
export function turnedSeat(seat) {
  if (!seat || !sittingPose(seat.pose)) return null;
  const facing = Number(seat.facing) < 0 ? 1 : -1;
  return { ...seat, facing, side: facing };
}

/** True for a pose that lies along the line (lie, nap, or AFK doze_lie). */
export function lyingPose(pose) {
  return /^(?:doze_)?(?:lie|nap)_/.test(String(pose || ''));
}

/**
 * A placed piece's lines in world px (x0: the room's world x), [x1, y1, x2, y2] with x1 < x2,
 * mirrored for a piece facing left (home-decor furniturePlatforms' maths, without its headroom
 * cut: a seat is never near the ceiling).
 */
export function seatLines(row, x0 = 0, y0 = 0) {
  const own = ownLines(row);
  if (own) return own.map(([x1, y1, x2, y2]) => [x0 + x1, y0 + y1, x0 + x2, y0 + y2]);
  const rows = seatRows(row?.classTsid, row?.upgradeId);
  if (!rows.length) return [];
  const s = pieceScale(row.classTsid, row.upgradeId);
  const dir = row.facingRight === false ? -1 : 1;
  const x = x0 + (Number(row.x) || 0);
  const y = y0 + (Number(row.y) || 0);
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
 * right, flipped head on the right facing left); on a bed, on its pillow (pillowFor) with the feet
 * toward the way they faced (#1541; else away from the side they came from). They face away from
 * the head, toward the feet (`side` is the head end: -1 left, 1 right). `feet` (-1, 1) lies them
 * with the feet that way whatever else (turnedLie). `others`: the other players lying here
 * ([{ pose, side }]): on a bed one other means head to head, each on their own half (bedPair).
 * standX/standY: where they stand again on getting up (by the piece, on the floor they came from);
 * jumpY: the feet just over the seat line, for a jump straight out.
 * null when the piece has no line, the verb is not its, or a lier would not fit (on a bed with
 * someone on it: no room for two, or `feet` would lie on them).
 */
export function seatFor(row, verbId, { x0 = 0, y0 = 0, fromX = 0, fromY = 0, facing: wantFacing, feet: wantFeet, others = [] } = {}) {
  const pose = poseFor(row?.classTsid, verbId);
  if (!pose) return null;
  const lines = seatRun(seatLines(row, x0, y0));
  if (!lines.length) return null;
  const left = Math.min(...lines.map((l) => l[0]));
  const right = Math.max(...lines.map((l) => l[2]));
  const mid = (left + right) / 2;
  const kind = SEAT_CLASSES[row.classTsid].kind;
  const base = { pose, lineLeft: Math.round(left), lineRight: Math.round(right), standY: Math.round(fromY) };
  const keepFacing = facingOf(wantFacing);
  const forcedFeet = facingOf(wantFeet);
  const lying = (others || []).filter((o) => o && lyingPose(o.pose));
  // W18: where the others on it are (seatSpan: those whose x is known), so nobody is put over anybody.
  const spans = (list) => list.map(seatSpan).filter(Boolean);
  if (lyingPose(pose)) {
    const len = right - left;
    // A short sofa's feet may hang past its line, over the arm (loveseats 26 and 28: 81 px).
    if (len < LIE_MIN) return null;
    // A piece holds two lying at most (#1542: head to head on a bed; W18: one at each end of a sofa).
    if (lying.length > 1) return null;
    const inset = Math.max(HEAD_INSET.min, Math.min(HEAD_INSET.max, len * HEAD_INSET.share));
    const pillow = pillowFor(row, x0);
    const lieAt = (side, x) => {
      const facing = side < 0 ? 1 : -1;
      const standX = x + facing * LIE_MIDDLE;
      const y = lineYAt(lines, standX);
      return { ...base, x: Math.round(x), y: Math.round(y), facing, side, standX: Math.round(standX), jumpY: Math.round(y) - 1 };
    };
    if (pillow) {
      // #1542: someone lying here already: head to head with them, your feet the other way.
      const partner = lying[0] || null;
      const partnerFeet = partner ? (Number(partner.side) < 0 ? 1 : -1) : 0;
      // The sitters here (the partner keeps to its own half, as syncBedPair moves it).
      const block = spans((others || []).filter((o) => o !== partner));
      if (partner) {
        const feet = -partnerFeet;
        if (forcedFeet && forcedFeet !== feet) return null;
        const pair = bedPair(left, right, pillow.x);
        if (pair == null) return null;
        const at = lieAt(-feet, pair + feet * (PAIR_HEAD + PAIR_GAP));
        return spanClear(seatSpan(at), block) ? at : null;
      }
      // #1541 (Austin's pick B): the head on the pillow, the feet toward the way you faced (else away from where you came from).
      const want = forcedFeet || keepFacing || (fromX <= pillow.x ? 1 : -1);
      // W18: someone sitting on that side: the feet the other way (not when Lie down again asked for these feet).
      for (const feet of forcedFeet ? [want] : [want, -want]) {
        const side = -feet;
        const lo = side > 0 ? left + FEET_REACH : left + inset;
        const hi = side > 0 ? right - inset : right - FEET_REACH;
        const x = lo <= hi ? Math.max(lo, Math.min(hi, pillow.x)) : (side > 0 ? right - inset : left + inset);
        // W18: off the pillow toward the feet, as little as clears someone sitting by it.
        const tries = [x, ...block.map(([a, b]) => (feet > 0 ? b + HEAD_BACK : a - HEAD_BACK))]
          .filter((at, i) => i === 0 || (lo <= hi && at >= lo && at <= hi))
          .sort((p, q) => Math.abs(p - x) - Math.abs(q - x));
        for (const t of tries) {
          const at = lieAt(side, t);
          if (spanClear(seatSpan(at), block)) return at;
        }
      }
      return null;
    }
    // #1145: flipped sofa/loveseat follows the piece's flip like beds (facingRight decides the head end);
    // #1541: Lie down again lies the other way round (feet). W18: someone at that end: the other end.
    const own = forcedFeet ? -forcedFeet : row.facingRight === false ? 1 : -1;
    const block = spans(others || []);
    for (const side of forcedFeet ? [own] : [own, -own]) {
      const at = lieAt(side, side < 0 ? left + inset : right - inset);
      if (spanClear(seatSpan(at), block)) return at;
    }
    return null;
  }
  let x;
  if (ONE_SEAT.has(kind)) x = mid;
  else {
    const lo = left + END_INSET;
    const hi = right - END_INSET;
    x = Math.max(lo, Math.min(hi, fromX));
    // W18: someone sitting or lying there: the nearest free place on the line, or none.
    x = freeSitX(x, lo, hi, spans(others || []));
    if (x == null) return null;
  }
  const chairLike = kind === 'chair' || kind === 'armchair';
  // #1147: chairs and armchairs follow their flip; stools, benches, sofas, loveseats and beds keep the Glitch's facing.
  // A street seat drawn from the side says its own way (js/deco-seats.js DECO_SEAT_FACES).
  const facing = chairLike ? (row.facingRight === false ? -1 : 1) : (facingOf(row.facing) || keepFacing || (fromX <= x ? 1 : -1));
  const y = lineYAt(lines, x);
  return { ...base, x: Math.round(x), y: Math.round(y), facing, side: facing, standX: Math.round(x), jumpY: Math.round(y) - 1 };
}

/**
 * W18: the stretch of seat line a seated or lying Glitch takes ([from, to] world px), from its seat
 * ({ pose, x, side }): a sitter SIT_HALF either side of its middle; a lier from the back of its head
 * (HEAD_BACK) to its toes (FEET_REACH), its head at x and its feet away from `side` (the head end).
 * null without a known x, or sitting on the ground.
 */
export function seatSpan(seat) {
  const x = Number(seat?.x);
  if (!seat || seat.x == null || !Number.isFinite(x) || seat.pose === GROUND_POSE || seat.pose === 'doze_ground') return null;
  if (lyingPose(seat.pose)) {
    const f = Number(seat.side) < 0 ? 1 : -1;
    const a = x - f * HEAD_BACK;
    const b = x + f * FEET_REACH;
    return [Math.min(a, b), Math.max(a, b)];
  }
  return [x - SIT_HALF, x + SIT_HALF];
}

/** W18: true when `span` overlaps none of `spans` (touching ends is fine). */
export function spanClear(span, spans = []) {
  if (!span) return true;
  return spans.every((o) => span[1] <= o[0] || span[0] >= o[1]);
}

/** W18: the free sitting x nearest `x` within lo..hi, clear of `spans`; null when the line has none. */
export function freeSitX(x, lo, hi, spans = []) {
  const fits = (at) => spanClear([at - SIT_HALF, at + SIT_HALF], spans);
  if (fits(x)) return x;
  // The places just past each one there, nearest first.
  const tries = [];
  for (const [a, b] of spans) tries.push(a - SIT_HALF, b + SIT_HALF);
  const best = tries
    .filter((at) => at >= lo && at <= hi && fits(at))
    .sort((p, q) => Math.abs(p - x) - Math.abs(q - x))[0];
  return best == null ? null : best;
}

/** A facing as -1 (left), 1 (right) or 0 (none): 'left', 'right' or a signed number. */
function facingOf(want) {
  if (want === 'left') return -1;
  if (want === 'right') return 1;
  return typeof want === 'number' && Number.isFinite(want) && want !== 0 ? (want < 0 ? -1 : 1) : 0;
}

/**
 * #1542 (Austin's pick B, "two people, head to head", with his note "maybe add collision detection so
 * they don't overlap"): where two liers' heads meet on a bed's line (left..right), as near its pillow
 * (pillowX) as both fit: each head's middle PAIR_HEAD + PAIR_GAP from there, each body out to its own end, the toes
 * at most PAIR_TOES_OVER past it. null when the line is too short for two (the second has no room).
 */
export function bedPair(left, right, pillowX) {
  // W18: a short bed lets the toes past its ends (up to PAIR_TOES_MAX), as little as it needs to.
  const head = PAIR_HEAD + PAIR_GAP;
  const toes = Math.min(PAIR_TOES_MAX, Math.max(PAIR_TOES_OVER, head + FEET_REACH - (right - left) / 2));
  const reach = head + FEET_REACH - toes;
  const lo = left + reach;
  const hi = right - reach;
  if (lo > hi) return null;
  return Math.max(lo, Math.min(hi, Number(pillowX) || 0));
}

/**
 * #1541 (Austin 2026-12-18: Lie down again turns you round, as Sit again does): the seat a lier on
 * `row` would have the other way round, their feet the other way (seatFor's `feet`), from where they
 * got on (standX, standY). null for a seat that is not lying, or no room the other way (a bed shared
 * head to head: `others`).
 */
export function turnedLie(row, seat, { x0 = 0, y0 = 0, others = [] } = {}) {
  if (!seat || !lyingPose(seat.pose)) return null;
  const verbId = verbForPose(row?.classTsid, seat.pose);
  if (!verbId) return null;
  const feet = Number(seat.facing) < 0 ? 1 : -1;
  return seatFor(row, verbId, { x0, y0, fromX: Number(seat.standX) || 0, fromY: Number(seat.standY) || 0, feet, others });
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

/** True lying on the ground (I918), not on a piece: no rest there (energy is a bed's or a sofa's). */
export function lyingOnGround(seat) {
  return Boolean(seat) && seat.id === GROUND_SEAT_ID && lyingPose(seat.pose);
}

/** I918: px either side of where you stood that a lier takes: from the back of the head to the toes, the middle of that where you stood. */
export const GROUND_LIE_HALF = (PAIR_HEAD + FEET_REACH) / 2;
/** I918: px between the highest and the lowest ground under a lier at most (the figure lies flat, so more would show air under it). */
export const GROUND_LIE_RISE = 14;
/** I918: px of floor followed at a time, and the most it may step in one of them (a kerb or a gap ends the floor). */
const GROUND_LIE_STEP = 4;
const GROUND_LIE_KERB = 8;

/**
 * I918: streets' own lines that are a table's top, by line id: the party table and the long bench set as one
 * (glasses on it, stools round it) at Mazza'la Gala. No other street table's line is as long as the figure
 * (checked over every street 2026-12-30; Giant Kitchen's counters are its ground).
 */
export const STREET_TABLE_LINES = Object.freeze(['plat_1318025274563', 'plat_1318025274574']);

/**
 * I918 (ours: Glitch had no way to lie down): lying on the ground where a Glitch stands (feet at x, y),
 * the feet toward `facing` (1 right, -1 left), the body's middle where it stood, so the other way round
 * takes the same stretch. Returns { seat } (as groundSeat's), or { say }: standing on a piece of
 * furniture (never on a table), or no GROUND_LIE_HALF of level floor either side (a ledge's end, a
 * slope, a wall).
 * @param {{ x?:number, y?:number, facing?:number, platforms?:object[], barriers?:object[] }} at
 */
export function groundLie({ x = 0, y = 0, facing = 1, platforms = [], barriers = [] } = {}) {
  const gx = Number(x) || 0;
  const gy = Number(y) || 0;
  const near = { up: GROUND_LIE_KERB, down: GROUND_LIE_KERB };
  const piece = (p) => p.furnitureId != null || STREET_TABLE_LINES.includes(p.id);
  const on = (p) => isStandable(p) && piece(p);
  const floor = (p) => isStandable(p) && !piece(p);
  const under = walkSurfaceY(platforms, gx, gy, near, floor);
  if (under == null) return { say: walkSurfaceY(platforms, gx, gy, near, on) == null ? SIT_LIE_TEXT.noGroundRoom : SIT_LIE_TEXT.onPiece };
  let lo = under;
  let hi = under;
  for (const dir of [-1, 1]) {
    if (blockBarrierCrossing(barriers, gx, gx + dir * GROUND_LIE_HALF, under) !== gx + dir * GROUND_LIE_HALF) return { say: SIT_LIE_TEXT.noGroundRoom };
    let at = under;
    for (let d = GROUND_LIE_STEP; ; d = Math.min(GROUND_LIE_HALF, d + GROUND_LIE_STEP)) {
      at = walkSurfaceY(platforms, gx + dir * d, at, near, floor);
      if (at == null) return { say: SIT_LIE_TEXT.noGroundRoom };
      lo = Math.min(lo, at);
      hi = Math.max(hi, at);
      if (hi - lo > GROUND_LIE_RISE) return { say: SIT_LIE_TEXT.noGroundRoom };
      if (d >= GROUND_LIE_HALF) break;
    }
  }
  const f = facing < 0 ? -1 : 1;
  const off = GROUND_LIE_HALF - PAIR_HEAD;
  const headX = gx - f * off;
  // The middle of the ground's rise, never under the floor at the head, either way round (where the Glitch is held).
  const heads = [-off, off].map((d) => walkSurfaceY(platforms, gx + d, under, { up: GROUND_LIE_RISE, down: GROUND_LIE_RISE }, floor) ?? under);
  const lieY = Math.round(Math.min((lo + hi) / 2, ...heads));
  return {
    seat: {
      pose: GROUND_LIE_POSE, id: GROUND_SEAT_ID, x: Math.round(headX), y: lieY, facing: f, side: -f,
      standX: Math.round(gx), standY: Math.round(under), jumpY: Math.round(under) - 1,
      lineLeft: Math.round(gx - GROUND_LIE_HALF), lineRight: Math.round(gx + GROUND_LIE_HALF),
    },
  };
}

/** I918: the seat of a ground lier the other way round: the head where the feet were, on the same stretch. */
export function turnedGroundLie(seat) {
  if (!lyingOnGround(seat)) return null;
  const f = Number(seat.facing) < 0 ? 1 : -1;
  return { ...seat, facing: f, side: -f, x: Math.round(2 * Number(seat.standX) - Number(seat.x)) };
}

/**
 * Whether the others on a piece (their poses) leave no place for a verb: a one-person seat is full with
 * one; a piece holds two lying at most (#1542: head to head on a bed). Otherwise (W18, Explainer round 25,
 * Austin's pick A: sitting and lying together on beds and sofas) it is not taken, and seatFor says
 * whether there is a free stretch of line clear of them (seatSpan), so nobody draws over anybody.
 */
export function seatTaken(classTsid, verb, otherPoses = []) {
  const poses = (otherPoses || []).filter(Boolean);
  if (!poses.length) return false;
  const kind = SEAT_CLASSES[classTsid]?.kind;
  if (ONE_SEAT.has(kind)) return true;
  if (verb === 'sit') return false;
  return poses.filter((p) => lyingPose(p)).length > 1;
}

/**
 * #1542: the piece a seat key names, the same for everyone in the room. In a home the owner's key is
 * "h:<id>" and a visitor's "v:<owner>:<id>" (features/seats-feature.js), the one piece; other keys
 * (a subway bench "s:", a hall piece "g:", a street seat "d:") are the same for all. '' for the ground,
 * the /code laptop sit and anything else that is no piece.
 */
export function seatPieceOf(key) {
  const k = String(key || '');
  if (!k || k === GROUND_SEAT_ID || k === 'code') return '';
  const home = /^(?:h|v:[^:]+):([^:]+)$/.exec(k);
  return home ? `home:${home[1]}` : k;
}

/** #1542: true when two seat keys name the same piece (the owner's "h:3" and a visitor's "v:7:3"). */
export function sameSeatPiece(a, b) {
  const pa = seatPieceOf(a);
  return Boolean(pa) && pa === seatPieceOf(b);
}

/**
 * #1542 (ours: Glitch had no seats; its own avatar drew over every other, YOUR_AVATAR, and the others by
 * arrival): the zIndex of a Glitch seated, lying or napping on a piece. A piece's seat line stands behind
 * the floor, so its sitters draw under every standing Glitch (the others 49 up, realtime-feature
 * remoteAvatarZ; yours 50), yours over theirs; on a piece drawn over the avatars (the front plat, zIndex
 * 90) they draw just over it (yours 91, as seats-feature lifts it, theirs just under). Sitting on the
 * ground (or no pose) keeps `base`, the standing order. base: the avatar's own standing zIndex.
 */
export const SEATED_Z = Object.freeze({ mine: 48.95, theirs: 48.5, frontMine: 91, frontTheirs: 90.5 });
export function seatedAvatarZ({ base = 50, mine = false, pose = '', front = false } = {}) {
  const b = Number(base) || 0;
  if (!pose || pose === GROUND_POSE || pose === 'doze_ground' || !(sittingPose(pose) || lyingPose(pose) || /^doze_/.test(String(pose)))) return b;
  if (mine) return front ? SEATED_Z.frontMine : SEATED_Z.mine;
  // Theirs keep their arrival order among themselves (49 + n/10000: a tenth of it, under yours).
  const order = Math.max(0, Math.min(0.9, b - 49)) / 10;
  return (front ? SEATED_Z.frontTheirs : SEATED_Z.theirs) + order;
}

/**
 * What /sit, /lie, /nap or /stand does (pure). ctx:
 *   seated: the seat you are in ({ id, pose }) or null
 *   body: game.js engine.seatBody (groundSitBlock)
 *   seats: the seat pieces here, [{ key, classTsid, dist, inReach, fits: { sit, lie, nap }, taken: { sit, lie, nap } }]
 *     (dist from your feet, inReach: a click's reach, fits: seatFor finds a place for the verb,
 *     taken: seatTaken, someone else is on it)
 * Returns { stand: true }, { turn: true }, { seat: key, verbId }, { ground: true }, { groundLie: true } or { say }.
 * I918: /lie with no sofa or bed in reach lies you on the ground (groundLie says whether there is room), and
 * again turns you round there.
 * /sit while sitting (a piece or the ground) turns round where you are (lane sitflip, turnedSeat);
 * /lie or /nap while lying or napping so on a piece turns you round on it (#1541, turnedLie).
 */
export function seatCommand(verb, ctx = {}) {
  const seated = ctx.seated || null;
  if (verb === 'stand') return seated ? { stand: true } : { say: SIT_LIE_TEXT.standing };
  const v = SEAT_VERBS.find((row) => row.verb === verb);
  if (!v) return null;
  if (verb === 'sit' && seated && sittingPose(seated.pose)) return { turn: true };
  if (verb === 'lie' && lyingOnGround(seated)) return { turn: true };
  if (seated && lyingPose(seated.pose)) {
    const on = (ctx.seats || []).find((s) => s && s.key === seated.id);
    if (on && SEAT_CLASSES[on.classTsid]?.verbs[verb] === seated.pose) return { turn: true };
  }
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
  // #1542, W18: a piece in reach with others on it and no room clear of them.
  if ((ctx.seats || []).some((s) => s && s.inReach && SEAT_CLASSES[s.classTsid]?.verbs[verb] && s.fits?.[verb] === false && s.others)) return { say: SIT_LIE_TEXT.taken };
  return verb === 'nap' ? { say: SIT_LIE_TEXT.nothingToNap } : { groundLie: true };
}

/**
 * #1377: table-like floor pieces a player can sit behind on a bench or chair. When one stands in
 * front of the seat (further forward plat, greater y on the same plat, or higher z on the same y)
 * and overlaps horizontally, features/seats-feature.js layers the table (and its tabletop riders)
 * in front of the seated avatar instead of letting the sitter's legs dangle over the tabletop.
 */
export const TABLE_CLASSES = Object.freeze([
  'hall_furniture_table',
  'library_furniture_table',
  'furniture_table',
  'furniture_coffeetable',
  'furniture_sidetable',
  'furniture_desk',
  'furniture_counter',
]);

/** PURE (#1377): whether `classTsid` is a floor table a seated avatar can sit behind. */
export function isTableClass(classTsid) {
  return TABLE_CLASSES.includes(String(classTsid || ''));
}

/**
 * PURE (#1377): whether placed `table` stands in front of `seat` (and, when `seatedX` is given,
 * overlaps the sitter's body at `seatedX` in world px for a room starting at `x0`).
 */
export function tableInFrontOfSeat(table, seat, { seatedX = null, x0 = 0, padX = 24 } = {}) {
  if (!table || !seat || table.id === seat.id || table.on != null) return false;
  if (!isTableClass(table.classTsid)) return false;
  const def = furnitureDef(table.classTsid);
  if (def?.slot !== 'floor') return false;
  const tw = furnitureSize(table.classTsid, table.upgradeId).w;
  const sw = furnitureSize(seat.classTsid, seat.upgradeId).w;
  if (!tw || !sw) return false;
  const tx = Number(table.x);
  const sx = Number(seat.x);
  if (!Number.isFinite(tx) || !Number.isFinite(sx)) return false;
  const tLeft = tx - tw / 2;
  const tRight = tx + tw / 2;
  const sLeft = sx - sw / 2;
  const sRight = sx + sw / 2;
  if (!(tLeft < sRight && sLeft < tRight)) return false;
  if (seatedX != null && Number.isFinite(Number(seatedX))) {
    const px = Number(seatedX) - (Number(x0) || 0);
    if (!(tLeft < px + padX && px - padX < tRight)) return false;
  }
  const tRank = FURNITURE_HOLDERS.indexOf(furnitureHolderOf(table));
  const sRank = FURNITURE_HOLDERS.indexOf(furnitureHolderOf(seat));
  if (tRank !== sRank) return tRank > sRank;
  const ty = Number(table.y);
  const sy = Number(seat.y);
  // Small foot-offset differences (<= 4 px) on the same plat defer to z-order so Send Back / Bring Forward works.
  if (Number.isFinite(ty) && Number.isFinite(sy) && Math.abs(ty - sy) > 4) return ty > sy;
  const dz = (Number(table.z) || 0) - (Number(seat.z) || 0);
  if (dz !== 0) return dz > 0;
  return (Number(table.id) || 0) > (Number(seat.id) || 0);
}

/**
 * PURE (#1377): placed tables (and any tabletop riders resting on them) standing in front of `seat`.
 * Returns `{ tableIds: Set<number>, allIds: Set<number> }`.
 */
export function tablesInFrontOfSeat(seat, placed = [], opts = {}) {
  const rows = Array.isArray(placed) ? placed : [];
  const tableIds = new Set();
  if (!seat) return { tableIds, allIds: new Set() };
  for (const row of rows) {
    if (tableInFrontOfSeat(row, seat, opts)) tableIds.add(row.id);
  }
  const allIds = new Set(tableIds);
  if (tableIds.size) {
    let added = true;
    while (added) {
      added = false;
      for (const row of rows) {
        if (row?.on != null && allIds.has(row.on) && !allIds.has(row.id)) {
          allIds.add(row.id);
          added = true;
        }
      }
    }
  }
  return { tableIds, allIds };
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
  if (/^(?:doze_)?lie_/.test(p)) return 'lie';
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

