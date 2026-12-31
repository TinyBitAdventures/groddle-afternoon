/**
 * How your own animals wander (ticket 99, 2026-11-04: "I captured 3 pigs, and released them in my
 * yard. After I put up the Pig Stick, they all walked together in the exact same space, so it
 * looked like one piggy ... I hatched one butterfly, and then another ... they are also stacked
 * (glued together) and interacting with them doesn't make them pause"). Pure: no DOM, no Pixi, no
 * engine (tests/yard-wander.test.js).
 *
 * Released, hatched and grown Piggies, Chickens and Butterflies (animal-husbandry-feature extras,
 * and their copies on a visit, yard-verbs-mp-feature) used to share one walk: the same speed and
 * heading for every animal (from the length of its id, "a1".."a9" all 2), the same flight phase for
 * every Butterfly, and with a Magic Stick placed the same window for all, so animals clamped to its
 * edge stood on one spot and walked as one from then on.
 *
 * In the original each animal walked on its own (npc_piggy.js onCreate 1442: npc_walk_speed
 * randInt(30, 55); parent_startMoving 2605-2700: inside a Magic Stick's move_limits it walks to a
 * random x, randInt(left, x - 25) going left or randInt(x + 25, right) going right, and turns round
 * when it gets there, onPathing 1687-1692; startMoving 1226-1245 roots every randInt(2, 6) s by a
 * stick, randInt(3, 10) s without: onRooting 1140-1155 stands 5 s looking at you 30% of the time,
 * else sniffs 3 s; npc_chicken.js onPause 1216-1277: stands or pecks 2-4 s, startMovingLimited
 * 1765-1840 inside a stick's limits; npc_butterfly.js flyAround 885-946: each one flies at random in
 * the 200 px band over the floor, inside its stick's limits). A player at an animal stops that one
 * (npc.js onInteractionStarting, npc_butterfly.js onWaitStart 1513-1522 apiStopMoving; a piggy
 * walks on 5 s after a pet or nibble, npc_piggy.js 682, 903).
 *
 * Here each animal has its own walk, rolled from a seed of its id and class (the same on every page,
 * across reloads, for you and for a visitor): its own speed, starting place and heading, legs to
 * random places inside its window with the source's turn at the end of each, and the source's
 * pauses between them. The walk is one round that repeats and starts at its own offset, so two
 * animals never share a path. Its window is its Magic Stick's (the stick's x, distance each way),
 * else the street's span (geo.l + 200 to geo.r - 200, npc_piggy.js 2623-2624; #1235), falling back
 * to its own spot (homeX) with a seeded nudge only when the street's width is unknown. The path's
 * clock is the wall clock (path time from GAME_EPOCH_MS), so every viewer draws it at the same place.
 *
 * Drawing (followYardPath): the sprite is drawn on its path, and when it is away from it (loaded
 * from an old stacked save, just released, just let go after a pet, the stick moved, however far) it
 * walks there at a little over its own pace instead of jumping, so a stacked yard spreads out calmly. A player
 * at the animal (its verb menu open or a verb on it) holds that one animal only, and it stands a
 * moment longer after (YARD_LINGER_MS); then it walks back onto its path.
 */

import { GAME_EPOCH_MS } from './game-day.js?v=fbd5cf0d';
import { chickenPauseRoll, seededRandom } from './street-creatures.js?v=ee7321f3';

/** Speeds (px/s), pauses and windows per class. */
export const YARD_WANDER = Object.freeze({
  // npc_piggy.js 1442 randInt(30, 55); onRooting 1140-1155: 30% look 5 s, else sniff 3 s.
  npc_piggy: Object.freeze({ speed: Object.freeze([30, 55]), pauses: Object.freeze([[0.3, 5000], [1, 3000]]) }),
  // npc_chicken.js 1016 walks 45 px/s; the remake's Chickens walk 30 (js/street-creatures.js CREATURE_PATHS).
  npc_chicken: Object.freeze({ speed: Object.freeze([30, 45]), pauses: 'chicken' }),
  // npc_butterfly.js flyAround 886-969: flies on at random over the floor, never stopping in the air
  // (G978: the remake's hover and 14 px bob are gone); each one at its own height.
  npc_butterfly: Object.freeze({ speed: Object.freeze([30, 50]), lift: Object.freeze([70, 120]) }),
});

/** Fallback half-window without a stick when the street's width is unknown. */
export const YARD_RANGE = 110;
/** How far a fallback stickless window's middle moves from the spot (seeded), so animals spread. */
export const YARD_NUDGE = 45;
/** Kept off the street's ends when stick-clamped or in a narrow space (stepExtra's 30 px). */
export const YARD_EDGE = 30;
/** #1235: stickless street roam margin from each end (npc_piggy.js 2623-2624: geo.l + 200 to geo.r - 200). */
export const YARD_ROAM_EDGE = 200;

/**
 * G1225 (#647): the wall between the back yard and the house. inc_homes.js 1424-1431 put one on the
 * house's ground floor, at the house's left end + 8 ("wall to stop animals getting into house"):
 * item_perm -1, solid to an animal coming from the yard on its left and open from the house
 * (Wall.as 35-41), pc_perm 0, open to players. So an animal in the back yard never walks into the
 * house, nor to food on its floor (npc_piggy.js onFoodPathing paths to it, apiFindPath keeps to the
 * walls); one released indoors may still walk out. YARD_WALL_GAP keeps a walk this far short of it.
 */
export const YARD_WALL_DX = 8;
export const YARD_WALL_GAP = 40;

/** PURE: whether the yard wall at `wall` (world x, or null where there is none) stands between an animal at fromX and toX. */
export function wallBetween(fromX, toX, wall) {
  const w = Number(wall);
  if (wall == null || !Number.isFinite(w)) return false;
  return Number(fromX) < w && Number(toX) >= w - YARD_WALL_GAP / 2;
}
/** Legs in one round of a walk (then it walks back to where the round began). */
export const YARD_LEGS = 12;
/** The source's turn: the next place is at least this far on (npc_piggy.js 2675 x - 25, 2697 x + 25). */
export const YARD_MIN_STEP = 25;
/** #1354: cap each leg length for walking yard animals so they root/pause every few seconds like street animals instead of marching end-to-end. */
export const YARD_MAX_LEG_PX = Object.freeze({ npc_piggy: 280, npc_chicken: 260 });
/** After a player was at it, it stands this long before walking on (npc_piggy.js 682, 903: 5 s). */
export const YARD_LINGER_MS = Object.freeze({ npc_piggy: 5000, npc_chicken: 2500, npc_butterfly: 1500 });
/**
 * G944 (M41): someone else's verb on a yard animal holds it on every other page too, as the one
 * npc stood still for everyone while a player used it (GSJS npc_piggy.js 1442, the walk stops for
 * the verb). The server says only that the act landed, not how long it plays: ours, a pet's length.
 */
export const YARD_ACT_HOLD_MS = 2000;

/** Hold a walk for another player's act on it (then it lingers, as after a hold of its own). */
export function holdYardWalk(drive, classId, nowMs = Date.now(), ms = YARD_ACT_HOLD_MS) {
  if (!drive) return 0;
  const until = nowMs + Math.max(0, ms) + (YARD_LINGER_MS[classId] || 2000);
  drive.holdUntil = Math.max(Number(drive.holdUntil) || 0, until);
  return drive.holdUntil;
}

/** Back onto its path at this times its own pace (calm, not a jump). */
export const YARD_CATCH_UP = 1.6;
/** Spawn spots: another animal of the class within this many px is "on top of" it. */
export const YARD_SPAWN_GAP = 40;

/** Which animals a placed Magic Stick holds (js/animal-husbandry.js MAGIC_STICKS). */
export const STICK_ANIMAL = Object.freeze({
  magic_pig_stick: 'npc_piggy',
  magic_chicken_stick: 'npc_chicken',
  magic_butterfly_stick: 'npc_butterfly',
});

/** The placed stick ({ classTsid, x, distance }) that holds this class, or null. */
export function stickForClass(sticks, classId) {
  return (Array.isArray(sticks) ? sticks : []).find((k) => k && STICK_ANIMAL[k.classTsid] === classId && Number.isFinite(Number(k.x))) || null;
}

function mod(a, n) {
  return ((a % n) + n) % n;
}

/** FNV-1a over a string: a 32-bit seed. */
export function hashSeed(text) {
  let h = 0x811c9dc5;
  const s = String(text);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0 || 1;
}

/** One animal's seed: its id and class, the same on every page (owner and visitors). */
export function yardSeed(id, classId) {
  return hashSeed(`yard:${classId}:${id}`);
}

/**
 * The x window an animal wanders in: its stick's (x +/- distance), else across most of the street
 * (YARD_ROAM_EDGE from each end, npc_piggy.js 2623-2624; #1235), falling back to its spot's
 * (homeX + a seeded nudge, +/- YARD_RANGE) when worldW is unknown. Kept inside [worldLeft, worldW],
 * shifted rather than shrunk where a stick meets an end (npc_piggy.js parent_startMoving 2628-2655).
 * #1321: respects negative `worldLeft` (e.g. Treehouse yard at -1860..390) and `wall`.
 */
export function yardWindow({ id = '', classId = '', homeX = 0, stick = null, worldLeft = 0, worldW = 0, wall = null } = {}) {
  const L = Number.isFinite(Number(worldLeft)) ? Number(worldLeft) : 0;
  const R = Number(worldW);
  const span = R - L;
  const known = Number.isFinite(R) && R > L && span > 2 * YARD_EDGE;
  const minX = L + YARD_EDGE;
  const maxX = known ? R - YARD_EDGE : Infinity;
  let left;
  let right;
  if (stick && Number.isFinite(Number(stick.x))) {
    const center = Number(stick.x);
    const range = Math.max(20, Number(stick.distance) || 250);
    left = center - range;
    right = center + range;
  } else if (known) {
    const margin = Math.max(YARD_EDGE, Math.min(YARD_ROAM_EDGE, Math.floor((span - YARD_ROAM_EDGE) / 2)));
    left = L + margin;
    right = R - margin;
  } else {
    const nudge = (seededRandom(yardSeed(id, classId) ^ 0x9e3779b9)() * 2 - 1) * YARD_NUDGE;
    const center = (Number(homeX) || 0) + nudge;
    left = center - YARD_RANGE;
    right = center + YARD_RANGE;
  }
  if (right - left > maxX - minX) {
    left = minX;
    right = maxX;
  } else if (left < minX) {
    right += minX - left;
    left = minX;
  } else if (right > maxX) {
    left -= right - maxX;
    right = maxX;
  }
  // G1225 / #1321: an animal whose walk is in the yard/balcony keeps to the yard's side of the wall.
  // Its side is its stick's, else its own spot's (where it was released or hatched).
  const w = Number(wall);
  const side = stick && Number.isFinite(Number(stick.x)) ? Number(stick.x) : Number(homeX) || 0;
  if (wall != null && Number.isFinite(w) && side < w && right > w - YARD_WALL_GAP) {
    const over = right - (w - YARD_WALL_GAP);
    right -= over;
    left = Math.max(minX, Math.min(left - over, right - 20));
  }
  return { left: Math.round(left), right: Math.round(right) };
}

/**
 * #1321: whether an animal belongs on the yard/balcony side of a split home scene (`bounds` from
 * homes-feature homeAnimalBounds: { left, wall, yardFloorY, roomLeft? }). In an elevated split
 * scene (hanging treehouse: deck at y=620, yard at y=960), an animal whose saved `homeY` is far
 * from `yardFloorY` belongs on the upper deck (`roomLeft`), not the yard; otherwise `side < wall`
 * (stick x or homeX) puts it on the yard side.
 */
export function animalOnYardSide({ homeX = 0, homeY = null, stick = null } = {}, bounds = null) {
  if (!bounds || bounds.wall == null || !Number.isFinite(Number(bounds.wall))) return false;
  const w = Number(bounds.wall);
  const side = stick && Number.isFinite(Number(stick.x)) ? Number(stick.x) : Number(homeX) || 0;
  if (
    bounds.roomLeft != null
    && homeY != null
    && Number.isFinite(Number(homeY))
    && bounds.yardFloorY != null
    && Math.abs(Number(homeY) - Number(bounds.yardFloorY)) > 150
  ) {
    return false;
  }
  return side < w;
}

/**
 * #1321: resolve `{ worldLeft, wall, yardSide, spawnRefY }` for an animal in a scene with optional
 * `bounds` ({ left, wall, yardFloorY, roomLeft? }) and fallback `worldLeft` (engine.worldLeft).
 * Shared by animal-husbandry-feature (owner) and yard-verbs-mp-feature (visitor) so both agree.
 */
export function resolveAnimalBounds(row = {}, { bounds = null, worldLeft = 0, stick = null } = {}) {
  const baseLeft = bounds && Number.isFinite(Number(bounds.left)) ? Number(bounds.left) : (Number(worldLeft) || 0);
  const savedY = row?.homeY != null && Number.isFinite(Number(row.homeY)) ? Number(row.homeY) : undefined;
  if (!bounds) {
    return { worldLeft: baseLeft, wall: null, yardSide: false, spawnRefY: savedY };
  }
  // own-a-model-home: a home with a pen of its own (`pen`): ground animals stay in it, wherever set free;
  // #2072: butterflies fly freely across the whole estate instead of being trapped in the basement pen.
  if (bounds.pen === true) {
    if (row?.classId === 'npc_butterfly') {
      return { worldLeft: Number(worldLeft) || 0, wall: null, yardSide: false, spawnRefY: savedY ?? Number(bounds.yardFloorY) };
    }
    return { worldLeft: baseLeft, wall: Number(bounds.wall), yardSide: true, spawnRefY: Number(bounds.yardFloorY) };
  }
  const yardSide = animalOnYardSide({ homeX: row?.homeX ?? row?.x, homeY: savedY ?? null, stick }, bounds);
  const onElevatedRoom = !yardSide && bounds.roomLeft != null && Number.isFinite(Number(bounds.roomLeft));
  const effLeft = onElevatedRoom ? Number(bounds.roomLeft) : baseLeft;
  const effWall = onElevatedRoom ? null : (bounds.wall != null && Number.isFinite(Number(bounds.wall)) ? Number(bounds.wall) : null);
  const spawnRefY = savedY !== undefined
    ? savedY
    : (yardSide && bounds.yardFloorY != null && Number.isFinite(Number(bounds.yardFloorY)) ? Number(bounds.yardFloorY) : undefined);
  return { worldLeft: effLeft, wall: effWall, yardSide, spawnRefY };
}

function pauseRoll(classId, rng) {
  const spec = YARD_WANDER[classId] || YARD_WANDER.npc_piggy;
  if (spec.pauses === 'chicken') return chickenPauseRoll(rng);
  const roll = rng();
  if (classId === 'npc_piggy') {
    // npc_piggy.js onRooting 1140-1155: 30% look_screen (5s, keeps direction), 70% sniff (3s, turns around).
    return roll < 0.3 ? { holdMs: 5000, pose: 'look', turn: false } : { holdMs: 3000, pose: 'sniff', turn: true };
  }
  const row = spec.pauses.find((p) => roll < p[0]) || spec.pauses[spec.pauses.length - 1];
  return { holdMs: row[1], pose: null, turn: true };
}

const planCache = new Map();

/**
 * One animal's walk inside [left, right], as a round that repeats: YARD_LEGS legs, each to a random
 * place at least YARD_MIN_STEP on in its heading (turning round where there is no room, and capped to
 * natural street-like leg lengths for walking animals) with the source's pauses (Piggy look/sniff,
 * Chicken idle states), then back to where it began. Returns { ms, speed, offset, lift, segs } with
 * segs { at, ms, x, tx, pose: 'walk'|'stand', idle? } and speed in px/ms.
 */
export function yardPlan({ id = '', classId = 'npc_piggy', left = 0, right = 220 } = {}) {
  const key = `${classId}|${id}|${left}|${right}`;
  const hit = planCache.get(key);
  if (hit) return hit;
  const spec = YARD_WANDER[classId] || YARD_WANDER.npc_piggy;
  const rng = seededRandom(yardSeed(id, classId));
  const speed = (spec.speed[0] + rng() * (spec.speed[1] - spec.speed[0])) / 1000;
  const lo = Math.min(left, right);
  const hi = Math.max(left, right);
  const x0 = lo + rng() * (hi - lo);
  let dir = rng() < 0.5 ? -1 : 1;
  const lift = spec.lift ? spec.lift[0] + rng() * (spec.lift[1] - spec.lift[0]) : 0;
  const maxLeg = YARD_MAX_LEG_PX[classId] || Infinity;
  const legs = Number.isFinite(maxLeg) && hi - lo > maxLeg * 3
    ? Math.max(YARD_LEGS, Math.min(60, Math.round((hi - lo) / 55)))
    : YARD_LEGS;
  const segs = [];
  let at = 0;
  let x = x0;
  for (let k = 0; k < legs; k += 1) {
    if (dir < 0 && x - YARD_MIN_STEP <= lo) dir = 1;
    else if (dir > 0 && x + YARD_MIN_STEP >= hi) dir = -1;
    const avail = dir < 0 ? Math.max(0, x - YARD_MIN_STEP - lo) : Math.max(0, hi - x - YARD_MIN_STEP);
    const span = Math.min(avail, Math.max(0, maxLeg - YARD_MIN_STEP));
    const step = YARD_MIN_STEP + rng() * span;
    const tx = dir < 0 ? x - step : x + step;
    const nx = Math.min(hi, Math.max(lo, tx));
    const walk = Math.abs(nx - x) / speed;
    segs.push({ at, ms: walk, x, tx: nx, pose: 'walk' });
    at += walk;
    x = nx;
    let turn = true;
    if (spec.pauses) {
      const roll = pauseRoll(classId, rng);
      const hold = roll.holdMs;
      segs.push(roll.pose ? { at, ms: hold, x, tx: x, pose: 'stand', idle: roll.pose } : { at, ms: hold, x, tx: x, pose: 'stand' });
      at += hold;
      // #1354 + #1235: keep short natural legs with pauses while letting animals meander across wide yards.
      if (classId === 'npc_piggy') turn = roll.turn === false ? false : (hi - lo > maxLeg * 3 ? rng() < 0.25 : true);
      else if (classId === 'npc_chicken') turn = rng() < (hi - lo > maxLeg * 3 ? 0.35 : 0.6);
    }
    if (turn) dir = -dir;
  }
  const back = Math.abs(x0 - x) / speed;
  segs.push({ at, ms: back, x, tx: x0, pose: 'walk' });
  at += back;
  const offset = Math.floor(rng() * at);
  const plan = Object.freeze({ ms: at, speed, offset, lift, segs: Object.freeze(segs) });
  if (planCache.size > 512) planCache.clear();
  planCache.set(key, plan);
  return plan;
}

/** Path time now (ms since the game's epoch): the same clock on every page. */
export function yardPathTime(nowMs = Date.now()) {
  return Number(nowMs) - GAME_EPOCH_MS;
}

/**
 * Where an animal is on its walk at path time t: { x, dir, pose, lift } (lift for a Butterfly: px
 * over the floor). `animal` is { id, classId, homeX, stick, worldW }.
 */
export function yardWanderAt(animal, t) {
  const win = yardWindow(animal);
  const plan = yardPlan({ id: animal.id, classId: animal.classId, left: win.left, right: win.right });
  const tc = mod((Number(t) || 0) + plan.offset, plan.ms || 1);
  let seg = plan.segs[0];
  for (const g of plan.segs) {
    if (g.at > tc) break;
    seg = g;
  }
  const u = seg.ms > 0 ? Math.min(1, (tc - seg.at) / seg.ms) : 1;
  const x = seg.x + (seg.tx - seg.x) * u;
  // Standing, it faces the way it walked in (the next leg turns it).
  const i = plan.segs.indexOf(seg);
  const walkSeg = seg.pose === 'walk' ? seg : plan.segs[i - 1] || seg;
  const dir = walkSeg.tx >= walkSeg.x ? 1 : -1;
  const at = { x, dir, pose: seg.pose, lift: plan.lift, speed: plan.speed };
  // A Chicken standing: which of the original's states, and how far into it.
  if (seg.idle) {
    at.idle = seg.idle;
    at.poseMs = tc - seg.at;
  }
  return at;
}

/**
 * A spot for a new animal near x that is not on top of another of its class (`others`: their xs):
 * x itself if free, else the nearest of x ± 45, ± 90, ... that is, inside [min, max].
 */
export function freeYardSpot(x, others = [], { gap = YARD_SPAWN_GAP, min = 60, max = Infinity } = {}) {
  const taken = (others || []).map(Number).filter(Number.isFinite);
  const clamp = (v) => Math.round(Math.min(max, Math.max(min, v)));
  const free = (v) => taken.every((o) => Math.abs(o - v) >= gap);
  const step = gap + 5;
  for (let k = 0; k <= 12; k += 1) {
    for (const side of k ? [1, -1] : [0]) {
      const v = clamp(x + side * k * step);
      if (free(v)) return v;
    }
  }
  return clamp(x);
}

/**
 * Move a sprite along its walk for one frame (both renderers call it). `drive` is the animal's
 * runtime record ({ holdUntil, wasHeld }, kept between frames); `opts`:
 *   animal   { id, classId, homeX, stick, worldW }
 *   nowMs    the wall clock now, dtMs the frame
 *   held     a player is at it now (its menu open, a verb on it, its own action playing)
 *   groundAt (x, y) => the floor's y at x
 * Returns { x, y, dir, pose, moving } as drawn (and, for a Chicken standing on its path, idle and
 * poseMs: its state and how far in), and sets spr.x, spr.y and the facing (spr.scale.x, walk art
 * facing right: unflipped going right).
 */
export function followYardPath(spr, drive, { animal, nowMs = Date.now(), dtMs = 16.67, held = false, groundAt = () => 0 } = {}) {
  const linger = YARD_LINGER_MS[animal.classId] || 2000;
  const fly = animal.classId === 'npc_butterfly';
  const curY = Number(spr.y) || 0;
  if (held || nowMs < (Number(drive.holdUntil) || 0)) {
    if (held) drive.holdUntil = nowMs + linger;
    return { x: spr.x, y: curY, dir: Math.sign(spr.scale?.x) || 1, pose: 'stand', moving: false };
  }
  const at = yardWanderAt(animal, yardPathTime(nowMs));
  const dx = at.x - spr.x;
  const step = at.speed * Math.max(0, dtMs);
  let x;
  let dir = at.dir;
  let pose = at.pose;
  // #810: from any distance it walks back (a Piggy put back 1,700 px away at once looked as if it had
  // vanished); only a sprite with no place yet is put on its path.
  if (!Number.isFinite(spr.x)) {
    x = at.x;
  } else if (Math.abs(dx) <= step * 1.05 + 0.5) {
    x = at.x;
  } else {
    // Off its path: walk there at a little over its own pace.
    x = spr.x + Math.sign(dx) * Math.min(Math.abs(dx), step * YARD_CATCH_UP);
    dir = dx >= 0 ? 1 : -1;
    pose = 'walk';
  }
  const floor = groundAt(x, curY);
  let y;
  if (fly) {
    const want = floor - at.lift;
    // Eased, so a new height (a hold let go, a step in the floor) is flown to, not jumped to.
    y = Number.isFinite(Number(spr.y)) ? curY + (want - curY) * Math.min(1, 0.08 * (dtMs / 16.67)) : want;
  } else {
    y = floor;
  }
  spr.x = x;
  spr.y = y;
  if (spr.scale && Number.isFinite(spr.baseScale)) spr.scale.x = Math.abs(spr.baseScale) * (dir >= 0 ? 1 : -1);
  const out = { x, y, dir, pose, moving: pose === 'walk' };
  if (pose !== 'walk' && at.idle) {
    out.idle = at.idle;
    out.poseMs = at.poseMs;
  }
  return out;
}
