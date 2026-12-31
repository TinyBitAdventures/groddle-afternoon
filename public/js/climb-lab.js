/**
 * CLIMB LAB (lane climblab, Austin 2026-12-12; ours): a sample vertical street for trying out rock
 * climbing. Austin: "start off on a large vertical map, very tight width. Player start low on the left
 * and run into a wall which goes straight up into the clouds. The player once attached with ropes
 * should be able to walk up/down the rock wall. Jumping physics should feel different as a jump is
 * repelling out from the wall and back to it. There could be different tiers of rock climbing. Maybe
 * novice requires rope and setup time. Whereas the expert could just go to a rock and select climb."
 * Later the same day: the wall has bumps and angles (slabs, faces, ledges, overhangs) and the two
 * looks differ: roped climbers walk the face, free climbers go hand over hand, back to the camera.
 *
 * Glitch never finished Mountaineering (GSJS players/inc_mountaineering.js, locations/mountains.js,
 * and a Mountaineering Permit item: a party-space race up a mountain against a rising freeze, with
 * cold and wind zones, never wired; register G145, idea I323). Nothing here is from it: the wall,
 * the ropes, the tiers and every number below are ours, an experiment to feel out.
 *
 * This module is PURE (no Pixi, no DOM): the lab's address, its tuning, the wall's profile geometry
 * and the climber's state machine. js/features/climb-lab-feature.js draws it and feeds it keys;
 * js/climb-lab-street.js builds the street from public/assets/lab/climb-lab.json.
 *
 * It is never part of the world: the street is registered only on a solo page whose address asks for
 * it (?climblab=), in that page only (street-loader registerDraftStreets), always a practice copy
 * (practice-mode.js), never in assets/streets/index.json, a hub map or the online game (the online
 * page strips its query string before any module loads).
 *
 * Units: px per frame at 60 fps, as js/avatar-step.js. Screen space: the street's top-left origin,
 * y down. A climber's x, y is its feet.
 *
 * Jumps happen in the wall's frame (Austin 2026-12-12: "I think it's running the jump sequence fixed
 * when it needs to be adjusted for the rotation"). The wall is the climber's floor: its outward normal
 * is up, the way up the wall is forward. A roped push-off is the game's own jump in that frame (the
 * street's jump speed out along the normal, the street's gravity bringing the climber back in), the body
 * keeps the wall's angle all the way, and the jump frames (lift, fall, land) are picked from the speed
 * along the normal, never from the screen's. A free climber's lunge runs along the wall, hold to hold.
 */
import { avatarAnimState } from './avatar-anims.js?v=6f84ecbc';

export const CLIMB_LAB_TSID = 'LCLIMBLAB000001';
export const CLIMB_LAB_DATA_URL = 'assets/lab/climb-lab.json';
export const CLIMB_LAB_FEATURE_ID = 'climb-lab';
export const CLIMB_TIERS = Object.freeze(['novice', 'intermediate', 'expert']);
/** auto: roped tiers walk the face, the expert free climbs. walk / free: that look for any tier. */
export const CLIMB_LOOKS = Object.freeze(['auto', 'walk', 'free']);
export const SEGMENT_KINDS = Object.freeze(['ledge', 'slab', 'face', 'overhang']);

/** The lab's gear, pack items only on a lab page (ensureItem in the feature): our own art (tools/climb-art). */
export const CLIMB_ITEMS = Object.freeze({
  climb_rope: { label: 'Climbing Rope', desc: 'A coil of stout rope for the climb lab. Rope up at the foot of a wall before you climb.' },
  climb_piton: { label: 'Piton', desc: 'A steel spike with a ring, hammered into the rock as an anchor for your rope.' },
  climb_harness: { label: 'Climbing Harness', desc: 'Straps and a belay loop. Your rope ties in here.' },
  climb_chalk: { label: 'Chalk Bag', desc: 'Dry hands hold on. A free climber dips in at every hold.' },
});

/**
 * The numbers, in one place (Austin: "put the numbers in one config object, with a small on-screen lab
 * panel to tweak them live"). Per tier, then `shared`. Speeds are px a frame at 60 fps (walking is 4.4),
 * times are ms, gravity is a share of the street's (1190 px/s^2).
 *
 * How they could map to skills later (open question for Austin): Novice = no skill (rope and setup
 * time), Intermediate = a first Mountaineering skill (faster setup, longer pitches), Expert = a second
 * one (no rope, free climbing, a stamina budget).
 */
export const CLIMB_TUNING = Object.freeze({
  novice: Object.freeze({
    roped: true,
    needs: Object.freeze(['climb_rope']),
    pitonsUsed: true,        // one Piton a fixed anchor when the pack has any (never required)
    // Paced (Austin 2026-12-17, "it runs too slow"): the novice climbed at a quarter of walking speed for
    // about two minutes; these put a whole climb near a minute, with rest stops on the ledges.
    setupMs: 2500,           // "Rope up" at the foot of the wall
    climbSpeed: 2.6,         // up and down the face
    pitch: 300,              // rope between anchors (px along the wall)
    clipMs: 500,             // fixing the next anchor (when clipOnMove is off)
    // Austin 2026-12-18 ("novice level feels too boring... maybe jumping helps speed it up"): the anchor
    // goes in as you pass it (no stop), and Space with Up or Down held bounds along the wall.
    clipOnMove: true,
    boundUp: 4.2,            // a bound's speed along the wall (px a frame), before the chain
    boundOut: 6.2,           // and out from it: a quick hop (0.63 s, feet 58 px off the rock at the top)
    ropeSlack: 30,           // a fall drops this far past taut
    swingRope: 150,          // the push-off's least rope (the pendulum's length)
    stamina: false,
  }),
  intermediate: Object.freeze({
    roped: true,
    needs: Object.freeze(['climb_rope']),
    pitonsUsed: true,
    setupMs: 1200,
    climbSpeed: 3.2,
    pitch: 520,
    clipMs: 300,
    clipOnMove: true,
    boundUp: 4.8,
    boundOut: 6.4,
    ropeSlack: 45,
    swingRope: 190,
    stamina: false,
  }),
  expert: Object.freeze({
    roped: false,
    needs: Object.freeze([]),
    pitonsUsed: false,
    setupMs: 0,
    climbSpeed: 3.4,
    pitch: 0,
    clipMs: 0,
    clipOnMove: false,
    boundUp: 0,
    boundOut: 0,
    ropeSlack: 0,
    swingRope: 0,
    stamina: true,
  }),
  shared: Object.freeze({
    // How fast each surface climbs, as a share of climbSpeed.
    surface: Object.freeze({ ledge: 1.6, slab: 1.15, face: 1, overhang: 0.55 }),
    // The wall-walk look: the body leans back from the face this much, never tilts past maxTilt.
    leanDeg: 22,
    maxTiltDeg: 112,
    cornerBlend: 28,         // px of wall either side of a corner over which the body turns
    angleEase: 0.22,         // per frame: how fast the shown angle follows
    maxTurnDeg: 8,           // and never more than this a frame (back on the rock from a hang on the rope)
    // The push-off (a wall-walker's jump), in the wall's frame: out along the face's normal at the
    // street's own jump speed (avatar-step JUMP_SPEED, 570 px/s), up along the face, and back in at the
    // street's gravity: on the rope the arc is the game's jump turned to the wall (136 px out, 0.96 s).
    pushOut: 570 / 60,
    pushUp: 1.2,
    wallGravity: 0.45,       // gravity while swinging on the rope, a share of the street's
    swingDamping: 0.010,     // per frame
    ropeBounce: 0.35,        // a hard catch on the rope springs back this share of its speed
    topPayout: 230,          // off the summit roped: the rope runs out this far (px from the top anchor) before it catches
    rappelSpeed: 2.4,        // Down held while swinging lets rope out
    reelSpeed: 1.4,          // Up held while swinging takes it in
    pump: 0.06,              // Left/Right held while swinging push away / toward the rock
    minRope: 70,
    letGoMs: 280,            // Left held this long lets go of the wall
    // Bounding (a roped wall-walker, Space with Up or Down held). Space pressed again as you come back to
    // the rock (up to chainEarlyMs before the touch, or chainLateMs after it) chains the next bound, each
    // one chainStep further along the wall and chainOut further out, up to chainMax in a row. Space while
    // still going out fumbles the chain. Surfaces slow a bound less than they slow a walk.
    chainEarlyMs: 160,
    chainLateMs: 160,
    chainStep: 0.2,
    chainOut: 0.08,
    chainMax: 4,
    carryFrames: 9,          // a bound's speed along the wall carries into the landing, fading over this many frames
    boundSurface: Object.freeze({ ledge: 1, slab: 1, face: 1, overhang: 0.8 }),
    // Holding a direction speeds the walk up: after rampDelayMs it builds over rampMs to rampMax.
    rampDelayMs: 600,
    rampMs: 900,
    rampMax: 1.35,
    // The lab's quoins (a tally for the run, never paid into a save): spread up the wall, every other one
    // out from the rock where only a bound reaches it. A body reaches quoinBodyH out from its feet.
    quoins: 16,
    quoinBodyH: 96,
    quoinHalfW: 34,
    // The free-climb look: hold to hold, hand over hand.
    holdSpacing: 54,
    moveMs: 180,             // one reach-and-pull
    settleMs: 90,            // the settle at each hold
    lungeReach: 160,         // a jump reaches a hold this far up the wall (a dyno: it rises at the street's
                             // gravity and catches the hold at the top of the rise, 0.3 s to 0.5 s)
    freeInset: 34,           // a free climber is on the face, this far into the rock from its edge
    // Stamina (free climbers): drained a second on each surface, refilled on a ledge or the ground.
    staminaMax: 100,
    drain: Object.freeze({ ledge: -35, slab: 2.5, face: 5, overhang: 14 }),
    groundRefill: 45,
    overhangNeedsRope: false, // on: no holds on overhangs for an unroped climber (lunge across a short one)
    fallSpeedCap: 670 / 60,
  }),
});

/** A deep, plain copy of the tuning the lab panel may change in place. */
export function climbTuning(base = CLIMB_TUNING) {
  return JSON.parse(JSON.stringify(base));
}

/** The tier's numbers with the shared ones, as one flat object (surface and drain stay objects). */
export function tierTuning(tuning, tier) {
  const t = tuning[CLIMB_TIERS.includes(tier) ? tier : 'novice'];
  return { ...tuning.shared, ...t, tier: CLIMB_TIERS.includes(tier) ? tier : 'novice' };
}

/** The look a tier climbs with: auto picks walk for roped tiers, free for the expert. */
export function climbLook(tier, look = 'auto', tuning = CLIMB_TUNING) {
  if (look === 'walk' || look === 'free') return look;
  return tuning[tier]?.roped === false ? 'free' : 'walk';
}

/**
 * PURE: the lab an address asks for, or null. ?climblab=1 | novice | intermediate | expert, with
 * &climblook=auto|walk|free and &climbat=<spot name or height> (the jump list's names, or px up).
 * Never on a multiplayer page.
 */
export function climbLabParams(search, { multiplayer = false } = {}) {
  if (multiplayer) return null;
  const p = search instanceof URLSearchParams ? search : new URLSearchParams(String(search || ''));
  if (!p.has('climblab')) return null;
  const raw = String(p.get('climblab') || '').toLowerCase();
  const tier = CLIMB_TIERS.includes(raw) ? raw : 'novice';
  const lookRaw = String(p.get('climblook') || 'auto').toLowerCase();
  const look = CLIMB_LOOKS.includes(lookRaw) ? lookRaw : 'auto';
  const at = String(p.get('climbat') || '').trim();
  return { tier, look, at, panel: p.get('climbpanel') !== '0' };
}

// ---------------------------------------------------------------- the wall's profile

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => t * t * (3 - 2 * t);

/** PURE: a segment's kind from its direction going up (dx, dy in screen px, dy < 0 is up). */
export function segmentKind(dx, dy) {
  const a = Math.atan2(-dy, dx) / DEG;
  if (a < 20) return 'ledge';
  if (a < 75) return 'slab';
  if (a <= 100) return 'face';
  return 'overhang';
}

/** Screen y of a height above the lab's ground line (data.groundY is world y, data.height the street's). */
export function screenYOf(data, h) {
  return Number(data.height) + Number(data.groundY) - Number(h);
}

/**
 * PURE: the profile in screen space with its segments: { points, segs, length, spots }.
 * seg = { i, ax, ay, bx, by, len, s0, s1, tx, ty (unit, going up), nx, ny (unit, out of the rock),
 * kind, holds (false where noHolds) }. spots: name -> s (arc length at that point).
 */
export function buildProfile(data) {
  const raw = Array.isArray(data?.profile) ? data.profile : [];
  const points = raw.map(([x, h]) => ({ x: Number(x), y: screenYOf(data, h), h: Number(h) }));
  const kinds = data?.kinds || {};
  const noHolds = new Set((data?.noHolds || []).map(Number));
  const segs = [];
  const spots = {};
  let s = 0;
  for (let i = 0; i < points.length; i += 1) {
    const name = raw[i][2];
    if (name) spots[String(name)] = s;
    if (i === points.length - 1) break;
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (!(len > 0)) continue;
    const tx = dx / len;
    const ty = dy / len;
    const kind = SEGMENT_KINDS.includes(kinds[i]) ? kinds[i] : segmentKind(dx, dy);
    segs.push({ i, ax: a.x, ay: a.y, bx: b.x, by: b.y, len, s0: s, s1: s + len, tx, ty, nx: ty, ny: -tx, kind, holds: !noHolds.has(i) });
    s += len;
  }
  return { points, segs, length: s, spots };
}

/** PURE: the segment holding arc length s (clamped to the profile). */
export function segmentAt(profile, s) {
  const segs = profile.segs;
  if (!segs.length) return null;
  const v = clamp(s, 0, profile.length);
  let lo = 0;
  let hi = segs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (segs[mid].s0 <= v) lo = mid;
    else hi = mid - 1;
  }
  return segs[lo];
}

/** PURE: the point at arc length s: { x, y, seg, s }. */
export function pointAt(profile, s) {
  const seg = segmentAt(profile, s);
  if (!seg) return { x: 0, y: 0, seg: null, s: 0 };
  const v = clamp(s, 0, profile.length);
  const u = v - seg.s0;
  return { x: seg.ax + seg.tx * u, y: seg.ay + seg.ty * u, seg, s: v };
}

/**
 * PURE: the wall-walk body angle (radians, Pixi's clockwise rotation; 0 upright) for a face whose
 * outward normal is (nx, ny): the body stands out of the rock along the normal, leaning back toward
 * upright by leanDeg, never tilting past maxTiltDeg. A vertical face on the right gives -90 + lean.
 */
export function walkRotation(nx, ny, leanDeg = 22, maxTiltDeg = 112) {
  const theta = Math.atan2(nx, -ny);
  const lean = Math.max(0, leanDeg) * DEG;
  const leaned = Math.sign(theta) * Math.max(0, Math.abs(theta) - lean);
  return clamp(leaned, -maxTiltDeg * DEG, maxTiltDeg * DEG);
}

/** PURE: one frame of the body turning toward `want`: eased (ease a frame), at most maxTurnDeg a frame. */
export function turnToward(rot, want, tune, dt = 1) {
  const next = lerpAngle(rot, want, clamp((tune.angleEase ?? 0.22) * Math.max(1, dt), 0, 1));
  const cap = (tune.maxTurnDeg ?? 8) * DEG * Math.max(1, dt);
  return rot + clamp(next - rot, -cap, cap);
}

/** Shortest-way blend of two angles. */
export function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * t;
}

/**
 * PURE: the wall-walk angle at arc length s, turning smoothly across corners: within `blend` px of a
 * corner the angle eases (smoothstep) from one face's to the next's, reaching the halfway angle at the
 * corner itself, so the body never snaps.
 */
export function walkAngleAt(profile, s, { leanDeg = 22, maxTiltDeg = 112, blend = 28 } = {}) {
  const seg = segmentAt(profile, s);
  if (!seg) return 0;
  const own = walkRotation(seg.nx, seg.ny, leanDeg, maxTiltDeg);
  const idx = profile.segs.indexOf(seg);
  const v = clamp(s, 0, profile.length);
  const b = Math.max(1, Math.min(blend, seg.len / 2));
  if (v - seg.s0 < b && idx > 0) {
    const prev = profile.segs[idx - 1];
    const other = walkRotation(prev.nx, prev.ny, leanDeg, maxTiltDeg);
    const t = 0.5 + 0.5 * smooth((v - seg.s0) / b);
    return lerpAngle(other, own, t);
  }
  if (seg.s1 - v < b && idx < profile.segs.length - 1) {
    const next = profile.segs[idx + 1];
    const other = walkRotation(next.nx, next.ny, leanDeg, maxTiltDeg);
    const t = 0.5 + 0.5 * smooth((seg.s1 - v) / b);
    return lerpAngle(other, own, t);
  }
  return own;
}

/**
 * PURE: the wall's outward normal at arc length s, turning across corners as walkAngleAt does (the same
 * blend), so a point held off the wall along it moves smoothly past a corner: { nx, ny }.
 */
export function normalAt(profile, s, blend = 28) {
  const seg = segmentAt(profile, s);
  if (!seg) return { nx: -1, ny: 0 };
  const idx = profile.segs.indexOf(seg);
  const v = clamp(s, 0, profile.length);
  const b = Math.max(1, Math.min(blend, seg.len / 2));
  let other = null;
  let t = 1;
  if (v - seg.s0 < b && idx > 0) {
    other = profile.segs[idx - 1];
    t = 0.5 + 0.5 * smooth((v - seg.s0) / b);
  } else if (seg.s1 - v < b && idx < profile.segs.length - 1) {
    other = profile.segs[idx + 1];
    t = 0.5 + 0.5 * smooth((seg.s1 - v) / b);
  }
  if (!other) return { nx: seg.nx, ny: seg.ny };
  const nx = other.nx + (seg.nx - other.nx) * t;
  const ny = other.ny + (seg.ny - other.ny) * t;
  const d = Math.hypot(nx, ny) || 1;
  return { nx: nx / d, ny: ny / d };
}

/** PURE: the wall's angle from upright in degrees at s: 0 a vertical face, + a slab leaning back, - an overhang. */
export function wallLeanDeg(profile, s) {
  const seg = segmentAt(profile, s);
  return seg ? Math.atan2(seg.tx, -seg.ty) / DEG : 0;
}

/**
 * PURE: the profile point nearest (x, y): { s, x, y, seg, dist, side } where side > 0 is outside the
 * rock (the climber's side) and side < 0 inside it.
 */
export function closestOnProfile(profile, x, y) {
  let best = null;
  const segs = profile.segs;
  for (let i = 0; i < segs.length; i += 1) {
    const seg = segs[i];
    const u = clamp((x - seg.ax) * seg.tx + (y - seg.ay) * seg.ty, 0, seg.len);
    const cx = seg.ax + seg.tx * u;
    const cy = seg.ay + seg.ty * u;
    const d = Math.hypot(x - cx, y - cy);
    if (best && d >= best.dist - 1e-9) continue;
    // Nearest a corner, the side is the corner's: the two segments' normals averaged (a vertex's
    // pseudo-normal). One segment's alone called open air beyond its end "inside" (Austin 2026-12-18:
    // a bound past an overhang's lower corner landed on the rock 69 px away).
    let nx = seg.nx;
    let ny = seg.ny;
    const other = u <= 1e-9 ? segs[i - 1] : u >= seg.len - 1e-9 ? segs[i + 1] : null;
    if (other) {
      const k = Math.hypot(seg.nx + other.nx, seg.ny + other.ny);
      if (k > 1e-9) {
        nx = (seg.nx + other.nx) / k;
        ny = (seg.ny + other.ny) / k;
      }
    }
    // Past the top of the wall and level with the summit or above it is open air: the summit's own floor
    // is the street's, not the wall's (Austin 2026-12-18: a jump from the summit's right end counted as
    // inside the rock, and the fall put him back on the lip).
    const pastTop = i === segs.length - 1 && u >= seg.len - 1e-9 && y <= cy;
    best = { s: seg.s0 + u, x: cx, y: cy, seg, dist: d, side: pastTop ? d : (x - cx) * nx + (y - cy) * ny };
  }
  return best;
}

/** PURE: the hold positions (arc lengths) a free climber can use, `spacing` apart, none on noHolds segments
 * (nor, with overhangNeedsRope and no rope, on overhangs). Anchors boundary holds right at the entry/exit
 * of any skipped stretch and avoids leaving a tiny stub hold just below the summit (or a skipped stretch). */
export function holdsOf(profile, { spacing = 54, roped = false, overhangNeedsRope = false } = {}) {
  const segs = profile?.segs || [];
  if (!segs.length) return [];
  const climbable = (seg) => Boolean(seg?.holds) && !(overhangNeedsRope && !roped && seg.kind === 'overhang');
  const intervals = [];
  for (const seg of segs) {
    if (!climbable(seg)) continue;
    const prev = intervals[intervals.length - 1];
    if (prev && Math.abs(prev.b - seg.s0) < 1e-6) prev.b = seg.s1;
    else intervals.push({ a: seg.s0, b: seg.s1 });
  }
  const out = [];
  const minTail = Math.max(2, spacing * 0.4);
  for (const { a, b } of intervals) {
    // Keep interior exit holds just inside the climbable segment before a skipped stretch so segmentAt
    // still reads the climbable surface (not the overhang) while resting at the lip.
    const end = b < profile.length - 1e-6 ? Math.max(a, b - 0.5) : profile.length;
    const startIdx = out.length;
    out.push(a);
    for (let s = a + spacing; s <= end + 1e-6; s += spacing) {
      out.push(Math.min(s, end));
    }
    const tail = end - out[out.length - 1];
    if (tail <= 1e-6) {
      out[out.length - 1] = end;
    } else if (out.length > startIdx + 1 && tail < minTail) {
      out[out.length - 1] = end;
    } else {
      out.push(end);
    }
  }
  if (!out.length) {
    out.push(profile.length);
  } else if (profile.length - out[out.length - 1] > 1e-6) {
    if (out.length > 1 && profile.length - out[out.length - 1] < minTail) out[out.length - 1] = profile.length;
    else out.push(profile.length);
  }
  return out;
}

/**
 * PURE: the rest stop at s, or null: a ledge of the wall (where a climber rests and an unroped fall is
 * caught, stepFall's ctx.restStop), at its middle, named by the profile spot on it ("ledge 2").
 */
export function restStopAt(profile, s) {
  const seg = segmentAt(profile, s);
  // The summit (the last segment) ends the climb and is no rest stop (restStops leaves it out too): as one,
  // a fall off the top after untying landed you back on it, again and again (Austin 2026-12-18, "an
  // invisible wall" up at the top).
  if (!seg || seg.kind !== 'ledge' || seg.i === profile.segs.length - 1) return null;
  const mid = pointAt(profile, seg.s0 + seg.len / 2);
  let name = '';
  for (const [n, at] of Object.entries(profile.spots || {})) {
    if (at >= seg.s0 - 0.5 && at <= seg.s0 + seg.len + 0.5) name = n;
  }
  return { s: seg.s0 + seg.len / 2, x: mid.x, y: mid.y, name, seg: seg.i };
}

/**
 * PURE: the lab's quoins up the wall (Austin 2026-12-18): `count` of them evenly from the first pitch to
 * near the summit, each { id, s, h, out } with h px out from the rock along its normal. Every other one
 * sits on the climbing line (h 46: a walking body takes it); the rest stand out where only a bound reaches
 * (h 120 a plain bound, 150 and 185 a chained one or a push-off). The same every visit.
 */
export function climbQuoins(profile, count = 16) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const out = [];
  if (!n || !profile?.length) return out;
  const from = 260;
  const to = Math.max(from, profile.length - 160);
  const outs = [120, 150, 185];
  for (let i = 0; i < n; i += 1) {
    const s = n === 1 ? from : from + ((to - from) * i) / (n - 1);
    const far = i % 2 === 1;
    out.push({ id: `q${i}`, s, h: far ? outs[((i - 1) / 2) % outs.length] : 46, out: far });
  }
  return out;
}

/** PURE: the quoin's place in the street (its point on the wall, h out along the normal). */
export function quoinPoint(profile, q, blend = 28) {
  const p = pointAt(profile, q.s);
  const n = normalAt(profile, q.s, blend);
  return { x: p.x + n.nx * q.h, y: p.y + n.ny * q.h };
}

/**
 * PURE: whether a climber on the wall, in a bound, swinging on the rope, or falling takes quoin q.
 * On the wall or in a bound: along the wall within quoinHalfW, and out from the rock between its feet
 * and quoinBodyH past them (a free climber takes only the ones on the line).
 * While swinging or falling (#1793): checks distance from the quoin's world point to the climber's
 * body segment (feet at (c.x, c.y) to head bodyH along the climber's rotation) within quoinHalfW, so
 * any part of the Glitch passing through an out-from-the-wall quoin collects it.
 */
export function quoinInReach(c, q, tune, opts = null) {
  if (!c || !q) return false;
  const halfW = Number(tune.quoinHalfW) || 34;
  const bodyH = Number(tune.quoinBodyH) || 96;
  if (c.mode === 'swing' || c.mode === 'fall') {
    const pt = opts?.point || (opts?.profile ? quoinPoint(opts.profile, q, Number(tune.cornerBlend) || 28) : null);
    if (!pt || !Number.isFinite(c.x) || !Number.isFinite(c.y)) return false;
    const r = Number(opts?.rotation ?? 0);
    const dx = Math.sin(r) * bodyH;
    const dy = -Math.cos(r) * bodyH;
    const len2 = dx * dx + dy * dy || 1;
    const u = clamp(((pt.x - c.x) * dx + (pt.y - c.y) * dy) / len2, 0, 1);
    const cx = c.x + dx * u;
    const cy = c.y + dy * u;
    return Math.hypot(pt.x - cx, pt.y - cy) <= halfW;
  }
  if (c.mode !== 'wall' && c.mode !== 'bound') return false;
  if (Math.abs(c.s - q.s) > halfW) return false;
  if (c.look === 'free') return q.h <= bodyH * 0.6;
  const feet = c.mode === 'bound' ? c.h : 0;
  return q.h >= feet - 14 && q.h <= feet + bodyH;
}

/** PURE: every rest stop up the wall, bottom to top (the summit is not one: it ends the climb). */
export function restStops(profile) {
  const out = [];
  for (const seg of profile.segs) {
    if (seg.kind !== 'ledge' || seg.i === profile.segs.length - 1) continue;
    out.push(restStopAt(profile, seg.s0 + seg.len / 2));
  }
  return out;
}

/** PURE: the next hold above s (or below with dir -1) within `reach`, else null. */
export function nextHold(holds, s, dir = 1, reach = Infinity) {
  if (dir > 0) {
    for (const h of holds) if (h > s + 1 && h - s <= reach) return h;
    return null;
  }
  for (let i = holds.length - 1; i >= 0; i -= 1) if (holds[i] < s - 1 && s - holds[i] <= reach) return holds[i];
  return null;
}

/** PURE: the highest hold within reach above s (a lunge's target), else null. */
export function lungeTarget(holds, s, reach) {
  let best = null;
  for (const h of holds) if (h > s + 1 && h - s <= reach) best = h;
  return best;
}

// ---------------------------------------------------------------- the climber

/**
 * A climber's state. mode: 'off' (the game's own physics: walking on a floor), 'wall' (on the rock;
 * c.move is a free climber's reach, c.clip a roped climber fixing an anchor), 'swing' (on the rope,
 * off the rock), 'fall' (no rope, off the rock).
 */
export function newClimber({ tier = 'novice', look = 'auto', tuning = CLIMB_TUNING } = {}) {
  return {
    tier,
    lookPick: look,
    look: climbLook(tier, look, tuning),
    mode: 'off',
    s: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    rot: 0,
    facing: 1,
    // A bound (the roped push-off) in the wall's frame: h px off the wall, vs along it, vh out from it.
    h: 0,
    vs: 0,
    vh: 0,
    ropedUp: false,
    anchors: [],
    ropeLen: 0,
    stamina: tuning.shared.staminaMax,
    move: null,
    settle: 0,
    letGo: 0,
    clip: null,
    swayT: 0,
    lastEvent: '',
    // Bounding: the bound's direction along the wall (0 a plain push-off), the chain so far, whether the
    // last touch can still be chained and how long ago it was, Space kept for the touch, and a fumble.
    boundDir: 0,
    chain: 0,
    chainOpen: false,
    sinceTouch: 1e9,
    buffer: 0,
    fumble: false,
    ramp: 0,
    rampDir: 0,
    carry: 0,
  };
}

/** The anchor the rope runs to: the highest one placed. */
export function topAnchor(c) {
  return c.anchors.length ? c.anchors[c.anchors.length - 1] : null;
}

/** Whether the climber's rope is in use (roped tier, roped up, an anchor placed). */
export function onRope(c, tune) {
  return Boolean(tune.roped && c.ropedUp && c.anchors.length);
}

/**
 * clipOnMove: the anchors a roped climber passes go in without a stop, each a pitch above the last, until
 * the top one is above s. Returns the anchor events.
 */
export function advanceAnchors(c, profile, tune, s) {
  const events = [];
  if (!tune.clipOnMove || !onRope(c, tune)) return events;
  for (let i = 0; i < 64; i += 1) {
    const top = topAnchor(c);
    if (top >= profile.length - 0.5 || s < top - 12) break;
    c.anchors.push(Math.min(profile.length, top + tune.pitch));
    events.push({ type: 'anchor', s: topAnchor(c), moving: true });
  }
  return events;
}

/** Place the climber on the wall at s (feet on the edge, or on the face for a free climber). */
export function placeOnWall(c, profile, s, tune) {
  const p = pointAt(profile, s);
  c.s = p.s;
  c.vx = 0;
  c.vy = 0;
  if (c.look === 'free' && p.seg?.kind !== 'ledge') {
    const inset = tune.freeInset;
    c.x = p.x - p.seg.nx * inset;
    c.y = p.y - p.seg.ny * inset;
  } else {
    c.x = p.x;
    c.y = p.y;
  }
  return c;
}

/**
 * Get on the wall at s. A roped climber with no anchor above fixes one a pitch up (the rope runs to it).
 * keepRot: coming back to the rock from the air, the body keeps its angle and the wall step turns it the
 * rest of the way (no snap); placed there (the lab's jump list), it takes the wall's angle at once.
 * Returns the events.
 */
export function attach(c, profile, s, tune, holds = null, { keepRot = false } = {}) {
  const events = [];
  c.topTie = null;
  c.payout = 0;
  let at = s;
  if (c.look === 'free' && holds?.length) {
    // On the nearest hold at or above the feet.
    const up = holds.find((h) => h >= s - 1);
    at = up ?? holds[holds.length - 1];
  }
  c.mode = 'wall';
  c.move = null;
  c.settle = 0;
  c.letGo = 0;
  c.clip = null;
  c.h = 0;
  c.vs = 0;
  c.vh = 0;
  placeOnWall(c, profile, at, tune);
  if (!keepRot) c.rot = c.look === 'walk' ? walkAngleAt(profile, c.s, { leanDeg: tune.leanDeg, maxTiltDeg: tune.maxTiltDeg, blend: tune.cornerBlend }) : 0;
  if (tune.roped && c.ropedUp) {
    const top = topAnchor(c);
    if (top == null || top < c.s + 10) {
      c.anchors.push(Math.min(profile.length, c.s + tune.pitch));
      events.push({ type: 'anchor', s: topAnchor(c) });
    }
  }
  events.push({ type: 'attach', s: c.s });
  return events;
}

/** The point the rope hangs from (on the rock edge at the top anchor), or null. */
export function ropePivot(c, profile) {
  const a = topAnchor(c);
  if (a == null) return null;
  const p = pointAt(profile, a);
  return { x: p.x, y: p.y, s: a };
}

/** Leave the wall: a roped climber drops onto the rope, anyone else falls (stepFall). */
export function letGo(c, profile, tune, { vx = 0, vy = 0, why = 'letgo' } = {}) {
  const pivot = onRope(c, tune) ? ropePivot(c, profile) : null;
  if (pivot) {
    c.mode = 'swing';
    c.vx = vx;
    c.vy = vy;
    c.ropeLen = Math.max(tune.minRope, Math.hypot(c.x - pivot.x, c.y - pivot.y) + tune.ropeSlack);
    c.move = null;
    return [{ type: 'swing', why, ropeLen: c.ropeLen }];
  }
  // No rope: a real fall (stepFall), the street's own gravity.
  c.mode = 'fall';
  c.vx = vx;
  c.vy = vy;
  c.move = null;
  return [{ type: 'release', why, vx, vy }];
}

/** The street's gravity, jump speed, fall speed and top walking speed (js/avatar-step.js GRAVITY, -JUMP_SPEED,
 * TERMINAL_VY, WALK_MAX), px a frame at 60 fps. */
export const STREET_GRAVITY = 1190 / 3600;
export const STREET_JUMP_SPEED = 570 / 60;
export const STREET_TERMINAL_VY = 670 / 60;
export const STREET_WALK_MAX = 4.4;

/**
 * PURE: one frame of a body turning back upright (on a floor after a fall or a swing): eased, never a
 * snap, done under a hundredth of a radian.
 */
export function settleUpright(rot, dt = 1, rate = 0.2) {
  const next = lerpAngle(rot, 0, clamp(1 - (1 - rate) ** Math.max(0, dt), 0, 1));
  return Math.abs(next) < 0.01 ? 0 : next;
}

/**
 * Begin a fall from where the climber is (walked off a ledge, or let go with no rope): on the rope a
 * roped climber swings from the top anchor instead.
 */
export function startFall(c, profile, tune, { x, y, vx = 0, vy = 0 } = {}) {
  c.x = x ?? c.x;
  c.y = y ?? c.y;
  if (onRope(c, tune)) {
    const pivot = ropePivot(c, profile);
    c.mode = 'swing';
    c.vx = vx;
    c.vy = vy;
    c.ropeLen = Math.max(tune.minRope, Math.hypot(c.x - pivot.x, c.y - pivot.y) + tune.ropeSlack);
    return [{ type: 'swing', why: 'fall', ropeLen: c.ropeLen }];
  }
  c.mode = 'fall';
  c.vx = vx;
  c.vy = vy;
  return [{ type: 'fall' }];
}

/**
 * One tick of a fall with no rope: the street's gravity and fall speed, a little steering in the air,
 * the rock pushing back (a faller slides down a slab or a face, never into it), and a floor catching
 * the feet (ctx.floorBetween) hands the climber back to the game ('land').
 */
export function stepFall(c, input, ctx) {
  const { profile } = ctx;
  const dt = Math.max(0, Number(ctx.dt) || 0);
  const events = [];
  const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (steer) c.vx = clamp(c.vx + steer * 0.25 * dt, -4.4, 4.4);
  c.vy = Math.min(c.vy + STREET_GRAVITY * (ctx.gravity ?? 1) * dt, STREET_TERMINAL_VY);
  const prevY = c.y;
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  if (Number.isFinite(ctx.minX)) c.x = Math.max(ctx.minX, c.x);
  if (Number.isFinite(ctx.maxX)) c.x = Math.min(ctx.maxX, c.x);
  c.rot = turnToward(c.rot, 0, { angleEase: 0.2, maxTurnDeg: 8 }, dt);
  // A rest stop (the last ledge reached, unroped) catches a fall that passes its height: you land back
  // on it instead of going all the way down (the lab's checkpoints, ours).
  const rest = ctx.restStop;
  if (rest && c.vy >= 0 && prevY < rest.y && c.y >= rest.y) {
    c.x = rest.x;
    c.y = rest.y;
    c.mode = 'off';
    events.push({ type: 'land', y: rest.y, vy: c.vy, rot: c.rot, rest: rest.name || true });
    c.vy = 0;
    return events;
  }
  const floor = ctx.floorBetween ? ctx.floorBetween(c.x, prevY, c.y) : null;
  if (floor != null && c.vy >= 0) {
    c.y = floor;
    c.mode = 'off';
    // The body turns the rest of the way upright on the floor (settleUpright), not in one frame.
    events.push({ type: 'land', y: floor, vy: c.vy, rot: c.rot });
    c.vy = 0;
    return events;
  }
  // Off the summit roped (Austin 2026-12-18): free to walk and jump up there with no rope on you; once
  // you drop below the top the rope clips to the top anchor and runs out with you (stepSwing's payout),
  // then catches you further down and swings you back onto the rock.
  if (c.topTie != null && c.ropedUp && c.vy > 0) {
    const a = pointAt(profile, c.topTie);
    if (c.y > a.y + 4) {
      const tune = ctx.tune || {};
      c.anchors = [c.topTie];
      c.topTie = null;
      c.mode = 'swing';
      c.ropeLen = Math.max(tune.minRope ?? 0, Math.hypot(c.x - a.x, c.y - a.y));
      c.payout = Math.max(c.ropeLen, tune.topPayout ?? 230);
      events.push({ type: 'swing', why: 'top', ropeLen: c.ropeLen, payout: c.payout });
      return events;
    }
  }
  const hit = closestOnProfile(profile, c.x, c.y);
  if (hit && hit.side < 0) {
    const { nx, ny } = hit.seg;
    c.x = hit.x + nx * 0.5;
    c.y = hit.y + ny * 0.5;
    const into = c.vx * nx + c.vy * ny;
    if (into < 0) {
      c.vx -= into * nx;
      c.vy -= into * ny;
    }
    const rub = Math.max(0, 1 - 0.03 * dt);
    c.vx *= rub;
    c.vy *= rub;
    events.push({ type: 'scrape', kind: hit.seg.kind });
  }
  return events;
}

/**
 * The push-off (a wall-walker's jump), in the wall's frame: out along the face's normal and up along it.
 * On the rope it is a bound: the game's jump with the wall as its floor (stepBound), the climber kept
 * square to the wall and brought back to it. With no rope it is a real jump off the rock, the street's
 * physics from there (stepFall), its sideways speed no more than the game's own (vx_max).
 */
export function pushOff(c, profile, tune, dir = 0) {
  const seg = segmentAt(profile, c.s);
  c.carry = 0;
  if (onRope(c, tune)) {
    c.mode = 'bound';
    c.h = 0;
    c.move = null;
    c.letGo = 0;
    c.buffer = 0;
    const n0 = normalAt(profile, c.s, tune.cornerBlend);
    c.bna = Math.atan2(n0.ny, n0.nx);
    c.fumble = false;
    c.ramp = 0;
    if (dir && c.look === 'walk' && tune.boundUp > 0) {
      // A bound along the wall (Austin 2026-12-18): a quick hop up (or down) the rock, further each chain.
      const lvl = clamp(c.chain || 0, 0, tune.chainMax ?? 0);
      const sf = tune.boundSurface?.[seg.kind] ?? 1;
      c.boundDir = Math.sign(dir);
      c.vh = tune.boundOut * (1 + (tune.chainOut ?? 0) * lvl);
      c.vs = c.boundDir * tune.boundUp * (1 + (tune.chainStep ?? 0) * lvl) * sf;
    } else {
      c.boundDir = 0;
      c.chain = 0;
      c.vh = tune.pushOut;
      c.vs = tune.pushUp;
    }
    if (Math.abs(c.vs) > 0.05) c.facing = Math.sign(c.vs);
    return [{ type: 'bound', s: c.s, out: c.vh, up: c.vs, dir: c.boundDir, chain: c.chain, lean: wallLeanDeg(profile, c.s) }];
  }
  const vx = seg.nx * tune.pushOut + seg.tx * tune.pushUp;
  const vy = seg.ny * tune.pushOut + seg.ty * tune.pushUp;
  return letGo(c, profile, tune, { vx: clamp(vx, -STREET_WALK_MAX, STREET_WALK_MAX), vy, why: 'push' });
}

/**
 * One tick of a bound (the roped push-off) in the wall's frame: h off the wall along its normal, s along
 * it. The street's gravity pulls the climber back in (the rope and the lean do it on a real wall), the
 * body keeps the wall's angle where it is (walkAngleAt, eased), and touching the wall again puts the
 * climber back on it. The rope stops the climb past the top anchor; the wall's ends stop it too.
 * Returns events: touch (with attach) when it lands.
 */
/**
 * How far along the wall (s) a bound goes this frame, so that out where the climber is the body moves
 * vs px a frame: along the rock's line at 70 px out an inside corner bunched up the way and an outside
 * one stretched it (8.6, 2.7, 1.7, 9.6 px a frame at one corner; Austin 2026-12-18, "odd speedup/slowdown").
 */
function boundStep(c, profile, tune, dt) {
  const want = c.vs * dt;
  if (!want || !(c.h > 2) || !Number.isFinite(c.bna)) return want;
  const at = (s) => {
    const p = pointAt(profile, s);
    const n = normalAt(profile, s, tune.cornerBlend);
    const a = turnToward(c.bna, Math.atan2(n.ny, n.nx), tune, dt);
    return { x: p.x + Math.cos(a) * c.h, y: p.y + Math.sin(a) * c.h };
  };
  const here = { x: c.x, y: c.y };
  let ds = want;
  for (let k = 0; k < 3; k += 1) {
    const s1 = clamp(c.s + ds, 0, profile.length);
    if (s1 === c.s) break;
    const q = at(s1);
    const d = Math.hypot(q.x - here.x, q.y - here.y);
    if (d < 1e-3) break;
    ds = clamp(ds * (Math.abs(want) / d), want > 0 ? want * 0.35 : want * 3, want > 0 ? want * 3 : want * 0.35);
  }
  return ds;
}

/**
 * PURE: the hop over the lip when a bound reaches the top of the wall: up a little and in over the summit,
 * enough to clear the h px out from the rock it is (px a frame, the street's units).
 */
export function summitVault(c, profile, g = STREET_GRAVITY) {
  const end = profile.segs[profile.segs.length - 1];
  const vy = -6;
  const air = (2 * -vy) / Math.max(0.01, g);
  // In over the summit: away from the face's outward side, which at the lip is across the top.
  const into = end.nx === 0 ? 1 : -Math.sign(end.nx);
  const vx = into * clamp((Math.max(0, c.h) + 40) / air, 2.5, 6);
  return { vx, vy };
}

export function stepBound(c, input, ctx) {
  const { profile, tune } = ctx;
  const dt = Math.max(0, Number(ctx.dt) || 0);
  const dtMs = Number.isFinite(ctx.dtMs) ? ctx.dtMs : (dt * 1000) / 60;
  const g = STREET_GRAVITY * (ctx.gravity ?? 1);
  const events = [];
  // Space in the air: going out it fumbles the chain; coming back it is kept for the touch.
  if (c.boundDir) {
    if (input.jump) {
      if (c.vh > 0) c.fumble = true;
      else c.buffer = tune.chainEarlyMs ?? 0;
    } else c.buffer = Math.max(0, c.buffer - dtMs);
  }
  // Anchors passed in the air go in as you pass them (clipOnMove).
  const ds = boundStep(c, profile, tune, dt);
  events.push(...advanceAnchors(c, profile, tune, c.s + Math.max(0, ds, c.vs * dt)));
  // The rope's top anchor is as far up the wall as a bound goes (as on foot); the wall's foot as far down.
  const top = topAnchor(c);
  const hi = top != null && top < profile.length - 0.5 ? Math.max(0, top - 12) : profile.length;
  c.vh -= g * dt;
  c.s += ds;
  c.h += c.vh * dt;
  // Bounding up past the top of the wall: over the lip onto the summit (a hop the feature finishes as a
  // fall onto the summit's floor). It stopped at the wall's end and each chained press bounced you
  // straight up off the lip, forever (playtest 2026-12-18).
  if (c.vs > 0 && hi >= profile.length && c.s >= profile.length - 0.5) {
    c.s = profile.length;
    events.push({ type: 'top', vault: summitVault(c, profile, g) });
    return events;
  }
  if (c.s >= hi) {
    c.s = Math.max(0, hi);
    c.vs = Math.min(0, c.vs);
  } else if (c.s <= 0) {
    c.s = 0;
    c.vs = Math.max(0, c.vs);
  }
  if (Math.abs(c.vs) > 0.05) c.facing = Math.sign(c.vs);
  const want = walkAngleAt(profile, c.s, { leanDeg: tune.leanDeg, maxTiltDeg: tune.maxTiltDeg, blend: tune.cornerBlend });
  c.rot = turnToward(c.rot, want, tune, dt);
  // The way out from the rock turns at the body's own rate (turnToward), not the wall's: across a corner
  // a climber far out swung round it in a frame or two (up to 56 px a frame at 95 px out, the body's
  // angle lagging behind; Austin 2026-12-18, "a few angles of rocks still look odd when jumping off").
  const p = pointAt(profile, c.s);
  const n = normalAt(profile, c.s, tune.cornerBlend);
  const out = Math.atan2(n.ny, n.nx);
  c.bna = Number.isFinite(c.bna) ? turnToward(c.bna, out, tune, dt) : out;
  c.x = p.x + Math.cos(c.bna) * c.h;
  c.y = p.y + Math.sin(c.bna) * c.h;
  // A bound that meets the rock lands there: far out across an inside corner (an overhang into a slab)
  // the way out leads into the next face, and the climber reaches it before coming back down.
  const met = c.h > 0 ? closestOnProfile(profile, c.x, c.y) : null;
  if (met && met.side < 0) {
    c.s = met.s;
    c.h = 0;
    c.vh = Math.min(c.vh, -0.01);
  }
  if (c.h <= 0 && c.vh < 0) {
    const impact = -c.vh;
    const dir = c.boundDir;
    const kept = c.buffer > 0;
    const fumbled = c.fumble;
    const along = c.vs;
    c.h = 0;
    events.push(...attach(c, profile, c.s, tune, ctx.holds, { keepRot: true }));
    events.push({ type: 'touch', impact, from: 'bound', dir, chain: c.chain });
    c.buffer = 0;
    c.fumble = false;
    if (!dir) return events;
    if (fumbled) {
      c.carry = along * 0.5;
      if (c.chain > 0) events.push({ type: 'chainEnd', chain: c.chain, why: 'fumble' });
      c.chain = 0;
      c.chainOpen = false;
      return events;
    }
    const held = input.up && !input.down ? 1 : input.down && !input.up ? -1 : 0;
    if (kept && held) {
      // Space came just before the touch: straight on into the next bound, one further.
      const before = c.chain;
      c.chain = Math.min(tune.chainMax ?? 0, c.chain + 1);
      events.push({ type: 'chain', chain: c.chain, up: c.chain > before });
      events.push(...pushOff(c, profile, tune, held));
      return events;
    }
    c.chainOpen = true;
    c.sinceTouch = 0;
    // The bound's speed along the wall carries into the landing (stepWalk), so a late press goes on
    // from a run, not from a stand (it dropped to the walk for those frames).
    c.carry = along;
    return events;
  }
  return events;
}

/**
 * PURE: the Glitch animation state a climber shows, or null for the game's own pick (on the wall, or a
 * fall with no rope, which is a plain fall in the street). A bound picks the jump's frames in the wall's
 * frame: lift going out from the wall, fall coming back, land as the wall comes near (AvatarAnimationState,
 * js/avatar-anims.js avatarAnimState, with the wall as the floor). Hanging on the rope is the fall frames
 * (their dangle loop), never a lift and fall flicker as the swing turns.
 */
export function climbAnimState(c, last = 'stand') {
  if (c.mode === 'bound') {
    return avatarAnimState({ airborne: true, vy: -c.vh * 60, distFromFloor: Math.max(0, c.h) }, last);
  }
  if (c.mode === 'swing') return 'fall';
  return null;
}

/** Stamina drain for one tick on the wall (free climbers only), refills on ledges. */
function drainStamina(c, kind, tune, dtMs) {
  if (!tune.stamina) return;
  const rate = Number(tune.drain?.[kind]) || 0;
  c.stamina = clamp(c.stamina - (rate * dtMs) / 1000, 0, tune.staminaMax);
}

/** #1419: Refill stamina while standing on the ground off the wall (free climbers only). */
export function refillGroundStamina(c, tune, dtMs) {
  if (!c || c.mode !== 'off' || !tune?.stamina) return false;
  const ms = Math.max(0, Number(dtMs) || 0);
  const max = Number(tune.staminaMax);
  if (!(ms > 0) || !Number.isFinite(max) || !(c.stamina < max)) return false;
  const rate = Number(tune.groundRefill) || 45;
  const next = Math.min(max, Math.max(0, c.stamina) + rate * (ms / 1000));
  if (next === c.stamina) return false;
  c.stamina = next;
  return true;
}

/**
 * One tick on the wall. input = { up, down, left, right, jump }. ctx = { profile, tune, dt (frames),
 * dtMs, holds }. Returns events: attach, move, grab, clip, anchor, swing, release, top, bottom, lunge, miss.
 */
export function stepWall(c, input, ctx) {
  const { profile, tune } = ctx;
  const dt = Math.max(0, Number(ctx.dt) || 0);
  const dtMs = Number.isFinite(ctx.dtMs) ? ctx.dtMs : (dt * 1000) / 60;
  const events = [];
  const seg = segmentAt(profile, c.s);
  c.swayT += dtMs / 1000;
  drainStamina(c, seg.kind, tune, dtMs);
  if (tune.stamina && c.stamina <= 0) {
    events.push(...letGo(c, profile, tune, { vx: seg.nx * 1.2, vy: 0, why: 'stamina' }));
    return events;
  }
  // Fixing an anchor holds the climber still.
  if (c.clip) {
    c.clip.left -= dtMs;
    if (c.clip.left <= 0) {
      c.anchors.push(Math.min(profile.length, (topAnchor(c) ?? c.s) + tune.pitch));
      events.push({ type: 'anchor', s: topAnchor(c) });
      c.clip = null;
    }
    return events;
  }
  // Left held lets go (on a ledge Left walks back along it instead).
  const onLedge = seg.kind === 'ledge';
  if (input.left && !onLedge) {
    c.letGo += dtMs;
    if (c.letGo >= tune.letGoMs) {
      c.letGo = 0;
      events.push(...letGo(c, profile, tune, { vx: seg.nx * 1.5, vy: 0.5, why: 'letgo' }));
      return events;
    }
  } else c.letGo = 0;
  // A touch from a bound can be chained for chainLateMs; after that the chain is spent.
  c.sinceTouch += dtMs;
  if (c.chainOpen && c.sinceTouch > (tune.chainLateMs ?? 0)) {
    c.chainOpen = false;
    if (c.chain > 0) events.push({ type: 'chainEnd', chain: c.chain, why: 'late' });
    c.chain = 0;
  }
  if (input.jump && !c.move) {
    if (c.look === 'free') events.push(...lunge(c, ctx));
    else {
      const dir = input.up && !input.down ? 1 : input.down && !input.up ? -1 : 0;
      if (dir && c.chainOpen) {
        const before = c.chain;
        c.chain = Math.min(tune.chainMax ?? 0, c.chain + 1);
        events.push({ type: 'chain', chain: c.chain, up: c.chain > before });
      } else if (!dir || !c.chainOpen) c.chain = 0;
      c.chainOpen = false;
      events.push(...pushOff(c, profile, tune, dir));
      // The bound's first frame now, as a chain from the touch does: no frame standing still at the launch.
      if (c.mode === 'bound') events.push(...stepBound(c, { ...input, jump: false }, ctx));
    }
    return events;
  }
  if (c.move?.lunge) {
    events.push(...stepFree(c, 0, ctx, dtMs, dt));
    return events;
  }
  let dir = 0;
  if (input.up && !input.down) dir = 1;
  else if (input.down && !input.up) dir = -1;
  else if (onLedge && input.right && !input.left) dir = 1;
  else if (onLedge && input.left && !input.right) dir = -1;
  if (c.look === 'free') events.push(...stepFree(c, dir, ctx, dtMs, dt));
  else events.push(...stepWalk(c, dir, ctx, dt, dtMs));
  return events;
}

/** PURE: the walk's speed-up for a direction held this long (ms): 1 until rampDelayMs, then up to rampMax. */
export function rampFactor(tune, rampMs) {
  const max = Number(tune.rampMax) || 1;
  const span = Number(tune.rampMs) || 0;
  const wait = Number(tune.rampDelayMs) || 0;
  if (max <= 1 || !(rampMs > wait)) return 1;
  if (!(span > 0)) return max;
  return 1 + (max - 1) * Math.min(1, (rampMs - wait) / span);
}

/** The wall-walk: smooth along the edge at the tier's speed times the surface's. */
function stepWalk(c, dir, ctx, dt, dtMs = (dt * 1000) / 60) {
  const { profile, tune } = ctx;
  const events = [];
  const seg = segmentAt(profile, c.s);
  if (dir !== 0) c.facing = dir;
  // Keep going the same way off an overhang and the walk speeds up (rampFactor); stop, turn or hang
  // under an overhang and it starts again.
  if (dir !== 0 && dir === c.rampDir && seg.kind !== 'overhang') c.ramp += dtMs;
  else c.ramp = 0;
  c.rampDir = dir;
  if (dir > 0 && c.s >= profile.length - 2) {
    events.push({ type: 'top' });
    return events;
  }
  if (dir < 0 && c.s <= 0.5) {
    events.push({ type: 'bottom' });
    return events;
  }
  let speed = tune.climbSpeed * (tune.surface?.[seg.kind] ?? 1) * rampFactor(tune, c.ramp);
  // A bound's landing runs on (c.carry, fading over carryFrames) while the same way is held.
  if (c.carry && Math.sign(c.carry) === dir) {
    speed = Math.max(speed, Math.abs(c.carry));
    c.carry *= Math.exp(-dt / Math.max(1, tune.carryFrames ?? 9));
    if (Math.abs(c.carry) < 0.2) c.carry = 0;
  } else c.carry = 0;
  let next = c.s + dir * speed * dt;
  // clipOnMove: the anchor goes in as you pass it. Otherwise a roped climber stops under the top anchor
  // and fixes the next one a pitch higher.
  if (dir > 0 && tune.clipOnMove) events.push(...advanceAnchors(c, profile, tune, next));
  if (dir > 0 && onRope(c, tune)) {
    const top = topAnchor(c);
    const limit = top >= profile.length - 0.5 ? profile.length : top - 12;
    if (next >= limit) {
      next = Math.max(c.s, limit);
      if (top < profile.length - 0.5) {
        c.clip = { left: tune.clipMs, total: tune.clipMs };
        events.push({ type: 'clip', ms: tune.clipMs });
      }
    }
  }
  next = clamp(next, 0, profile.length);
  const moved = next !== c.s;
  placeOnWall(c, profile, next, tune);
  const want = walkAngleAt(profile, c.s, { leanDeg: tune.leanDeg, maxTiltDeg: tune.maxTiltDeg, blend: tune.cornerBlend });
  c.rot = turnToward(c.rot, want, tune, dt);
  if (moved) events.push({ type: 'move', s: c.s });
  return events;
}

/** Hand over hand: one reach-and-pull to the next hold, a settle, then the next. */
function stepFree(c, dir, ctx, dtMs, dt = (dtMs * 60) / 1000) {
  const { profile, tune, holds = [] } = ctx;
  const events = [];
  const here = segmentAt(profile, c.s);
  c.rot = here?.kind === 'ledge' && !c.move ? 0 : Math.sin(c.swayT * 2.1) * 0.035;
  if (c.move?.lunge) {
    // The lunge: up the wall from hold to hold at the street's gravity, the hold caught at the top of
    // the rise (s = from + v0 t - g t^2 / 2). On the face the whole way: a back-to-the-camera climber
    // never slides out sideways off the rock.
    const m = c.move;
    m.f = Math.min(m.frames, m.f + Math.max(0, dt));
    const s = m.from + m.v0 * m.f - 0.5 * m.g * m.f * m.f;
    c.vs = m.v0 - m.g * m.f;
    placeOnWall(c, profile, Math.min(s, m.to), tune);
    if (m.f >= m.frames) {
      c.vs = 0;
      if (m.miss) {
        // Nothing to catch at the top of the reach: off the rock from there, the street's gravity.
        const seg = segmentAt(profile, c.s);
        return [{ type: 'miss' }, ...letGo(c, profile, tune, { vx: seg.nx * 1.2, vy: 0, why: 'miss' })];
      }
      placeOnWall(c, profile, m.to, tune);
      events.push({ type: 'grab', s: m.to, lunge: true });
      c.move = null;
      c.settle = tune.settleMs;
    }
    return events;
  }
  if (c.move) {
    c.move.t += dtMs;
    const k = clamp(c.move.t / c.move.ms, 0, 1);
    // Reach then pull: slow start, quick middle, a little overshoot settled at the hold.
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    const s = c.move.from + (c.move.to - c.move.from) * e;
    placeOnWall(c, profile, s, tune);
    if (k >= 1) {
      placeOnWall(c, profile, c.move.to, tune);
      events.push({ type: 'grab', s: c.move.to, lunge: Boolean(c.move.lunge) });
      c.move = null;
      c.settle = tune.settleMs;
    }
    return events;
  }
  if (c.settle > 0) {
    c.settle -= dtMs;
    return events;
  }
  if (dir === 0) return events;
  c.facing = dir;
  if (dir > 0 && c.s >= profile.length - 2) return [{ type: 'top' }];
  if (dir < 0 && c.s <= 0.5) return [{ type: 'bottom' }];
  const to = nextHold(holds, c.s, dir, tune.holdSpacing * 1.6);
  if (to == null) {
    events.push({ type: 'nohold', dir });
    return events;
  }
  c.move = { from: c.s, to, t: 0, ms: tune.moveMs, lunge: false };
  events.push({ type: 'reach', to });
  return events;
}

/**
 * A free climber's jump: a lunge (a dyno) up the wall to the highest hold within reach, launched so it
 * stops rising right at the hold: v0 = sqrt(2 g d) at the street's gravity, d / v0 * 2 frames. With no
 * hold in reach it still goes the full reach, and at the top, nothing to catch, it is a miss and a fall.
 */
export function lunge(c, ctx) {
  const { profile, tune, holds = [] } = ctx;
  if (c.move) return [];
  if (c.s >= profile.length - 2) return [{ type: 'top' }];
  const g = STREET_GRAVITY * (ctx.gravity ?? 1);
  let hold = lungeTarget(holds, c.s, tune.lungeReach);
  if (hold == null && tune.overhangNeedsRope && !tune.roped) {
    const ahead = segmentAt(profile, Math.min(profile.length, c.s + 2));
    if (ahead?.kind === 'overhang') {
      hold = nextHold(holds, c.s, 1, tune.lungeReach * 1.5);
    }
  }
  if (hold == null && c.s + tune.lungeReach >= profile.length) {
    hold = profile.length;
  }
  const to = hold ?? Math.min(profile.length, c.s + tune.lungeReach);
  const d = Math.max(1, to - c.s);
  const v0 = Math.sqrt(2 * g * d);
  c.move = { from: c.s, to, lunge: true, miss: hold == null, v0, g, f: 0, frames: v0 / g };
  c.settle = 0;
  return [{ type: 'lunge', to, miss: hold == null, frames: v0 / g }];
}

/**
 * One tick on the rope, off the rock: a pendulum from the top anchor (reduced gravity, damping), Down
 * lets rope out, Up takes it in, Left/Right pump. Touching the rock again puts the climber back on
 * it; a floor below catches the feet. ctx.floorBetween(x, y0, y1) -> the floor y crossed going down,
 * or null. Returns events: swing, attach, land.
 */
export function stepSwing(c, input, ctx) {
  const { profile, tune } = ctx;
  const dt = Math.max(0, Number(ctx.dt) || 0);
  const events = [];
  const pivot = ropePivot(c, profile);
  if (!pivot) {
    c.mode = 'off';
    return [{ type: 'release', why: 'norope', vx: c.vx, vy: c.vy }];
  }
  const g = (1190 / 3600) * (ctx.gravity ?? 1) * tune.wallGravity;
  if (input.down && !input.up) c.ropeLen += tune.rappelSpeed * dt;
  if (input.up && !input.down) c.ropeLen = Math.max(tune.minRope, c.ropeLen - tune.reelSpeed * dt);
  // Pump: toward or away from the rock along the nearest face's normal.
  const near = closestOnProfile(profile, c.x, c.y);
  const pumpDir = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  if (pumpDir && near) {
    c.vx += near.seg.nx * tune.pump * pumpDir * dt;
    c.vy += near.seg.ny * tune.pump * pumpDir * dt;
  }
  c.vy += g * dt;
  const damp = Math.max(0, 1 - tune.swingDamping * dt);
  c.vx *= damp;
  c.vy *= damp;
  c.vy = Math.min(c.vy, tune.fallSpeedCap);
  const prevY = c.y;
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  // Paying out (off the summit): the rope runs out with the fall until it reaches its length, then holds.
  if (c.payout > c.ropeLen) {
    c.ropeLen = Math.min(c.payout, Math.max(c.ropeLen, Math.hypot(c.x - pivot.x, c.y - pivot.y)));
    if (c.ropeLen >= c.payout) c.payout = 0;
  }
  // The rope: never longer than ropeLen from the pivot; a taut rope takes the outward speed.
  let rx = c.x - pivot.x;
  let ry = c.y - pivot.y;
  const d = Math.hypot(rx, ry);
  let taut = false;
  if (d > c.ropeLen && d > 0) {
    rx /= d;
    ry /= d;
    c.x = pivot.x + rx * c.ropeLen;
    c.y = pivot.y + ry * c.ropeLen;
    const out = c.vx * rx + c.vy * ry;
    if (out > 0) {
      // A hard catch springs back a little (ropeBounce): the rope flings you back toward the rock.
      const k = out > 1.5 ? 1 + (tune.ropeBounce ?? 0) : 1;
      c.vx -= out * rx * k;
      c.vy -= out * ry * k;
    }
    taut = true;
  }
  c.taut = taut;
  // The face of the rock: back on it when moving into it.
  const hit = closestOnProfile(profile, c.x, c.y);
  const into = hit ? c.vx * hit.seg.nx + c.vy * hit.seg.ny : 0;
  // Into the rock, or come to rest against it (a rope hanging down a face).
  if (hit && ((hit.side < 0.5 && into < 0) || (hit.side < 1.5 && Math.hypot(c.vx, c.vy) < 0.6 && taut))) {
    const impact = -(c.vx * hit.seg.nx + c.vy * hit.seg.ny);
    events.push(...attach(c, profile, hit.s, tune, ctx.holds, { keepRot: true }));
    events.push({ type: 'touch', impact, from: 'swing' });
    return events;
  }
  // A floor under the feet.
  // A rest stop (the last ledge reached, unroped) catches a fall that passes its height: you land back
  // on it instead of going all the way down (the lab's checkpoints, ours).
  const rest = ctx.restStop;
  if (rest && c.vy >= 0 && prevY < rest.y && c.y >= rest.y) {
    c.x = rest.x;
    c.y = rest.y;
    c.mode = 'off';
    events.push({ type: 'land', y: rest.y, vy: c.vy, rot: c.rot, rest: rest.name || true });
    c.vy = 0;
    return events;
  }
  const floor = ctx.floorBetween ? ctx.floorBetween(c.x, prevY, c.y) : null;
  if (floor != null && c.vy >= 0) {
    c.y = floor;
    c.mode = 'off';
    events.push({ type: 'land', y: floor, rot: c.rot });
    return events;
  }
  // The body hangs along the rope as it swings.
  const hang = Math.atan2(-(c.x - pivot.x), c.y - pivot.y);
  c.rot = turnToward(c.rot, clamp(hang, -1.2, 1.2), { angleEase: 0.2, maxTurnDeg: tune.maxTurnDeg }, dt);
  return events;
}

/**
 * PURE: a free fall a climber's rope would catch (on the rope but off the rock, under the game's own
 * physics, e.g. walked off a ledge): the length the rope allows from where the climber last stood.
 */
export function ropeCatchLength(c, profile, tune, fromX, fromY) {
  const pivot = onRope(c, tune) ? ropePivot(c, profile) : null;
  if (!pivot) return null;
  return Math.max(tune.minRope, Math.hypot(fromX - pivot.x, fromY - pivot.y) + tune.ropeSlack);
}

/** PURE: the floor y a platform list (screen-space lines) has between y0 and y1 at x (going down), or null. */
export function floorBetween(platforms, x, y0, y1) {
  let best = null;
  for (const p of platforms || []) {
    if (p.pc_perm === 0 || p.pc_perm === 1) continue;
    const lo = Math.min(p.x1, p.x2);
    const hi = Math.max(p.x1, p.x2);
    if (x < lo || x > hi || hi === lo) continue;
    const y = p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / (p.x2 - p.x1);
    if (y >= y0 - 0.5 && y <= y1 + 0.5 && (best == null || y < best)) best = y;
  }
  return best;
}

/** PURE: the arc length of a jump-list spot (a name, or px up the wall), or 0. */
export function spotS(profile, at) {
  if (at == null || at === '') return 0;
  if (Object.prototype.hasOwnProperty.call(profile.spots, at)) return profile.spots[at];
  const h = Number(at);
  if (!Number.isFinite(h)) return 0;
  // The first point at or above that height.
  for (const seg of profile.segs) {
    const ha = profile.points[seg.i]?.h ?? 0;
    const hb = profile.points[seg.i + 1]?.h ?? ha;
    if (hb >= h) return seg.s0 + seg.len * clamp((h - ha) / Math.max(1e-6, hb - ha), 0, 1);
  }
  return profile.length;
}

/**
 * PURE (#1485): dynamic world-space hitbox for the Climb Lab's clickable rock wall target
 * (`{ x, y, w, h }`, anchor 0.5, 1 so the box covers `[x - w/2, x + w/2] x [y - h, y]`).
 * - While on the wall, bounding, swinging, or falling (`c.mode !== 'off'`): tracks the climber's
 *   current wall spot and unions with the active top anchor when roped, so clicking the wall or
 *   anchor at any altitude opens the verb menu on-screen and stays within reach.
 * - While off the wall (`c.mode === 'off'`): tracks the nearest point on the cliff profile to
 *   the player's current position, so standing on the ground or any upper ledge (`ledge 1..4`)
 *   puts the clickable rock hitbox right beside the climber.
 */
export function wallHitBoxFor(profile, c, player, groundY, tune = null) {
  const base = profile?.points?.[0];
  if (!base) return { x: 0, y: Number(groundY) || 0, w: 120, h: 240 };
  const floorY = Number.isFinite(Number(groundY)) ? Number(groundY) : base.y;
  if (c && c.mode !== 'off') {
    const p = (c.mode === 'wall' || c.mode === 'bound')
      ? pointAt(profile, c.s)
      : (closestOnProfile(profile, c.x, c.y) || pointAt(profile, c.s));
    let left = p.x - 40;
    let right = p.x + 120;
    let top = p.y - 220;
    let bottom = Math.min(floorY, p.y + 40);
    if (bottom < p.y) bottom = p.y;
    const pivot = tune && onRope(c, tune) ? ropePivot(c, profile) : null;
    if (pivot && Math.abs(pivot.y - p.y) <= 500) {
      left = Math.min(left, pivot.x - 40);
      right = Math.max(right, pivot.x + 90);
      top = Math.min(top, pivot.y - 60);
      bottom = Math.max(bottom, Math.min(floorY, pivot.y + 40));
    }
    const w = Math.max(120, Math.round(right - left));
    const h = Math.max(240, Math.round(bottom - top));
    return { x: Math.round((left + right) / 2), y: Math.round(bottom), w, h };
  }
  const px = Number.isFinite(Number(player?.x)) ? Number(player.x) : base.x;
  const py = Number.isFinite(Number(player?.y)) ? Number(player.y) : floorY;
  const near = closestOnProfile(profile, px, py - 4);
  if (!near) return { x: Math.round(base.x + 40), y: Math.round(floorY), w: 120, h: 240 };
  const y = Math.abs(near.y - floorY) <= 10 ? floorY : near.y;
  return { x: Math.round(near.x + 40), y: Math.round(y), w: 120, h: 240 };
}

// ---------------------------------------------------------------- summit timer & personal bests (I519)

export const CLIMB_RECORDS_KEY = 'groddle.climblab.records.v1';
const MAX_CLEARS = 1_000_000;
const MAX_CLIMB_MS = 86_400_000;

/** PURE: 'expert' when free-climbing Expert (look !== 'walk'), else 'normal' (roped novice / intermediate). */
export function climbModeBucket(tier, look = 'auto') {
  return tier === 'expert' && look !== 'walk' ? 'expert' : 'normal';
}

/** PURE: blank personal best record store for Normal + Expert summit clears. */
export function emptyClimbRecords() {
  return {
    version: 1,
    normal: { clears: 0, bestMs: null, bestTier: null, lastAt: null },
    expert: { clears: 0, bestMs: null, bestTier: null, lastAt: null },
  };
}

function cleanClimbBucket(raw) {
  if (!raw || typeof raw !== 'object') return { clears: 0, bestMs: null, bestTier: null, lastAt: null };
  const clearsNum = Number(raw.clears);
  const clears = Number.isFinite(clearsNum) ? clamp(Math.floor(clearsNum), 0, MAX_CLEARS) : 0;
  if (clears === 0) return { clears: 0, bestMs: null, bestTier: null, lastAt: null };
  const bestRaw = raw.bestMs == null || raw.bestMs === '' ? null : Number(raw.bestMs);
  const bestMs = bestRaw != null && Number.isFinite(bestRaw) && bestRaw >= 0
    ? Math.round(clamp(bestRaw, 0, MAX_CLIMB_MS))
    : null;
  const bestTier = CLIMB_TIERS.includes(raw.bestTier) ? raw.bestTier : null;
  const lastRaw = raw.lastAt == null || raw.lastAt === '' ? null : Number(raw.lastAt);
  const lastAt = lastRaw != null && Number.isFinite(lastRaw) && lastRaw > 0 ? Math.round(lastRaw) : null;
  return { clears, bestMs, bestTier, lastAt };
}

/** PURE: defensively parse and clamp stored Climb Lab records (JSON string or object). */
export function parseClimbRecords(raw) {
  if (raw == null || raw === '') return emptyClimbRecords();
  let obj = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return emptyClimbRecords();
    }
  }
  if (!obj || typeof obj !== 'object') return emptyClimbRecords();
  return {
    version: 1,
    normal: cleanClimbBucket(obj.normal),
    expert: cleanClimbBucket(obj.expert),
  };
}

/** PURE: serialize normalized Climb Lab records to JSON. */
export function serializeClimbRecords(rec) {
  return JSON.stringify(parseClimbRecords(rec));
}

/** PURE: start a timed climb run (eligible only when starting from the base with default tuning). */
export function startClimbRun(now, { tier = 'novice', look = 'auto', fromBase = true, tuningDirty = false } = {}) {
  const normTier = CLIMB_TIERS.includes(tier) ? tier : 'novice';
  const normLook = CLIMB_LOOKS.includes(look) ? look : 'auto';
  const bucket = climbModeBucket(normTier, normLook);
  const startedAt = Number.isFinite(Number(now)) ? Number(now) : 0;
  const eligible = Boolean(fromBase) && !tuningDirty;
  const run = {
    startedAt,
    tier: normTier,
    bucket,
    eligible,
    cheated: false,
    finished: false,
  };
  if (!fromBase) run.reason = 'not-base';
  else if (tuningDirty) run.reason = 'tuning';
  return run;
}

/** PURE: invalidate an active run (teleport, mid-climb tuning, tier/look switch, or stamina reset). */
export function invalidateClimbRun(run, reason = 'invalidated') {
  if (!run || typeof run !== 'object') return run;
  run.eligible = false;
  run.cheated = true;
  run.reason = String(reason || 'invalidated');
  return run;
}

/** PURE: record a summit clear if and only if run is eligible and not already finished. */
export function recordSummitClear(records, run, now) {
  const base = parseClimbRecords(records);
  const bucket = run?.bucket === 'expert' ? 'expert' : climbModeBucket(run?.tier, run?.look);
  const tier = CLIMB_TIERS.includes(run?.tier) ? run.tier : (bucket === 'expert' ? 'expert' : 'novice');
  const prev = base[bucket];
  const nowNum = Number(now);
  const elapsedMs = run && Number.isFinite(nowNum) && Number.isFinite(Number(run.startedAt))
    ? Math.round(clamp(nowNum - Number(run.startedAt), 0, MAX_CLIMB_MS))
    : 0;
  if (!(run && run.eligible && !run.finished)) {
    const reason = !run ? 'no-run' : run.finished ? 'already-finished' : (run.reason || (run.cheated ? 'cheated' : 'invalid'));
    return {
      records: base,
      counted: false,
      reason,
      bucket,
      tier,
      elapsedMs,
      clears: prev.clears,
      bestMs: prev.bestMs,
      prevBestMs: prev.bestMs,
      isFirstClear: false,
      isNewBest: false,
      bothConquered: base.normal.clears > 0 && base.expert.clears > 0,
    };
  }
  run.finished = true;
  const prevBestMs = prev.bestMs;
  const isFirstClear = prev.clears === 0;
  const isNewBest = prevBestMs == null || elapsedMs < prevBestMs;
  const bestMs = isNewBest ? elapsedMs : prevBestMs;
  const bestTier = isNewBest ? tier : prev.bestTier;
  const clears = clamp(prev.clears + 1, 1, MAX_CLEARS);
  const lastAt = Number.isFinite(nowNum) && nowNum > 0 ? Math.round(nowNum) : Date.now();
  const nextRecords = {
    version: 1,
    normal: { ...base.normal },
    expert: { ...base.expert },
  };
  nextRecords[bucket] = { clears, bestMs, bestTier, lastAt };
  const bothConquered = nextRecords.normal.clears > 0 && nextRecords.expert.clears > 0;
  return {
    records: nextRecords,
    counted: true,
    bucket,
    tier,
    elapsedMs,
    clears,
    bestMs,
    prevBestMs,
    isFirstClear,
    isNewBest,
    bothConquered,
  };
}

/** PURE: format climb duration cleanly without dashes: "42.8s" under 60s, "1:24.3" at 60s+. */
export function formatClimbTime(ms) {
  if (ms == null || ms === '' || !Number.isFinite(Number(ms))) return '';
  const clamped = Math.max(0, Number(ms));
  const totalTenths = Math.round(clamped / 100);
  const mins = Math.floor(totalTenths / 600);
  const remTenths = totalTenths % 600;
  const secs = Math.floor(remTenths / 10);
  const tenths = remTenths % 10;
  if (mins === 0) return `${secs}.${tenths}s`;
  return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`;
}
