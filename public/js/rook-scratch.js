/**
 * The rooks that walk onto the screen during a Rook attack and scratch and peck it, and the damage
 * that heals over time (glitch-client RookManager.as, RookAttackView.as, RookScratchDamageView.as,
 * RookPeckDamageView.as; the art is rook_attack.swf and rook_attack_fx.swf, the overlays the client
 * loaded as rook_attack_test and rook_attack_fx_test, GSJS inc_data_overlays.js 27-28). Pure rules
 * and state, no Pixi: js/features/rook-scratch-feature.js draws them.
 *
 * How the client ran it (RookManager.as):
 * - The attack starts once the street has seen enough wing beats (onceASecond 666-671:
 *   rook_wing_beat_cnt >= min_wing_beat_cnt_for_attack) and runs attack_length_ms (startAttack
 *   1489-1507), then stops until the next wing beat (stopAttack 1525-1545 sets the count to 0).
 *   A wing beat or the Rook's fly-forward scatters the screen rooks first (1240, 1326), and so does
 *   a countdown on the street (408: the stun clock).
 * - Every attack_interv_ms (onAttackLoop 1662-1711), unless the do-nothing chance hits: a new rook
 *   off screen while fewer than min(rav_in_use_max, max(1, fly-forward count)) are out, and every
 *   scattered rook back in.
 * - A rook off screen (onRAVAtOffscreenPt 2077-2088) scratches (while fewer than rav_scratch_max
 *   scratches show, at rav_chance_will_scratch), else pecks (rav_chance_will_peck), else flies on
 *   screen. On screen (onRAVAtOnscreenPt 2108-2116) it pecks, flies off (rav_chance_will_move_offscreen)
 *   or walks (hops at rav_chance_will_hop) somewhere else. A peck walks to a spot near the screen's
 *   edge (getNewBeakPt 1880-1902: never the middle), or to a hole already there within 300 px,
 *   and pecks it one stage deeper (eight stages, peckFX<A-F>1-8); it may peck again
 *   (rav_chance_will_repeat_peck) and then flies off. A scratch is one timeline: the rook rakes in
 *   across the screen and lands, and the tear is drawn as it goes (moveRAVToScratch 2033-2056).
 * - Every heal_interv_ms (onHealLoop 1585-1660), unless its do-nothing chance hits, one hole loses
 *   a stage (flickering between the two) or one finished tear heals a quarter (scratchFXHeal1-4),
 *   picked at random between the two kinds. Holes a rook is on are left alone. The heal loop runs
 *   whatever the street is doing, so damage stays on the screen and heals after the attack.
 * - Two rooks that touch (checkRAVCollisions 1778-1826, a 200 x 100 box each) sort themselves out:
 *   the one not at its peck (or not heading to one) flies off.
 *
 * The numbers came from a `rook_attack` stylesheet the client read at start (init 120-133) and that
 * stylesheet is lost; RookModel.as's own defaults (23-35) turn it all off. ROOK_SCRATCH_SETTINGS
 * holds our guesses, from the client's structure and the attack recordings (reference-videos
 * dEHsDFxaNno 10:30-16:00, 5yDUo41IQls): rooks came in a few seconds after the Rook's swoop, one
 * to three at a time, for minutes; the tears and holes were still healing minutes later, on the
 * next street too. They are ours (tools/inventions/inventions.json rook-scratch-timing).
 *
 * I904: the client's rooks and pecks lay over its whole window (TSMainView.as 319-320 adds both containers
 * last; every point above is picked on StageBeacon.stage, not the location view), the pack, the player's badge
 * and the tips included. js/features/rook-scratch-feature.js gives update() the whole window as the view, the
 * rows to land on (perches) and the rects to keep clear of (avoid: open windows, the box being typed in).
 */
import { ROOK_SCRATCH_ART } from './rook-scratch-art.js?v=cba8ad5a';

/** One place to tune it all. Times in ms, chances in percent, sizes in view px (the 960 px view). */
export const ROOK_SCRATCH_SETTINGS = Object.freeze({
  /** TSEngineConstants.TARGET_FRAMERATE: the client played every overlay at 30 fps. */
  fps: 30,
  /** min_wing_beat_cnt_for_attack: rooks only after the street has seen this many wing beats. */
  minWingBeats: 1,
  /** After the wing beat, before the first rook (the swoop and its shake end first). */
  startDelayMs: 5000,
  /** attack_length_ms: how long the rooks keep coming after a wing beat. */
  attackLengthMs: 100000,
  /** attack_interv_ms and rav_chance_attack_loop_will_do_nothing. */
  attackLoopMs: 2500,
  attackIdleChance: 25,
  /** rav_in_use_max. */
  rooksMax: 3,
  /** rav_scratch_max: tears on the screen at once (finished or not). */
  scratchMax: 2,
  /** rav_chance_will_scratch, _peck, _repeat_peck, _move_offscreen, _hop. */
  scratchChance: 30,
  peckChance: 55,
  repeatPeckChance: 55,
  offscreenChance: 35,
  hopChance: 20,
  /** heal_interv_ms and rav_chance_heal_loop_will_do_nothing: about 12 s a step. */
  healLoopMs: 8000,
  healIdleChance: 35,
  /** rav_min_wh, rav_max_wh: the 600 px stage drawn this wide. */
  whMin: 260,
  whMax: 340,
  /** rav_placement_padd, rav_path_dist_min. */
  placementPad: 60,
  pathDistMin: 220,
  /** rav_walk_pps, rav_hop_pps, rav_fly_pps. */
  walkPps: 80,
  hopPps: 150,
  flyPps: 480,
  /** RookModel.as rav_center_to_beak (stage px), getNewBeakPt's ok_side, the 300 px reuse reach. */
  centerToBeak: 215,
  beakEdge: 200,
  peckReuse: 300,
  /** I904: how often a peck, a landing or a walk goes to the pack or the top row; room kept round a window. */
  perchPeckChance: 60,
  perchLandChance: 45,
  perchWalkChance: 60,
  avoidPad: 45,
  /** RookAttackView's hit box (200 x 100): two rooks closer than this have met. */
  meetDistance: 150,
  /** rav_idleA, rav_walk1A, rav_walk2A, rav_hopA, rav_flyA, rav_rotateA (clip names). */
  idle: Object.freeze(['idle1', 'standStill']),
  walk1: Object.freeze(['walk1']),
  walk2: Object.freeze(['walk2']),
  hop: Object.freeze(['hop2']),
  fly: Object.freeze(['shortFly']),
  flyDown: 'shortFlyDown',
  rotate: Object.freeze(['walk1']),
  /** rav_peck_damage_frame1A: the frame of each peck clip where the beak lands (read off the art). */
  peckHitFrame: Object.freeze({ peck1: 10, peck2: 7, peck4: 19, peck6: 11 }),
  /** rav_damage<A-F>_to_peck_animA: which peck makes each of a hole's eight stages. */
  damagePecks: Object.freeze({
    A: Object.freeze(['peck1', 'peck2', 'peck4', 'peck6', 'peck1', 'peck2', 'peck4', 'peck6']),
    B: Object.freeze(['peck2', 'peck4', 'peck6', 'peck1', 'peck2', 'peck4', 'peck6', 'peck1']),
    C: Object.freeze(['peck4', 'peck6', 'peck1', 'peck2', 'peck4', 'peck6', 'peck1', 'peck2']),
    D: Object.freeze(['peck6', 'peck1', 'peck2', 'peck4', 'peck6', 'peck1', 'peck2', 'peck4']),
    E: Object.freeze(['peck1', 'peck4', 'peck2', 'peck6', 'peck1', 'peck4', 'peck2', 'peck6']),
    F: Object.freeze(['peck2', 'peck6', 'peck4', 'peck1', 'peck2', 'peck6', 'peck4', 'peck1']),
  }),
});

export const PECK_STAGES = 8;
export const SCRATCH_HEALS = 4;
export const ROOK_STATE = Object.freeze({
  SCRATCHING: 'SCRATCHING',
  SCATTERED: 'SCATTERED',
  MOVING_OFFSCREEN: 'MOVING_OFFSCREEN',
  MOVING_ONSCREEN: 'MOVING_ONSCREEN',
  AT_ATTACK_PNT: 'AT_ATTACK_PNT',
});

/** The phases of js/rook-attack.js (and the realtime server's) with the Rook over the street. */
const PRESENT = new Set(['build_up', 'angry', 'stunned']);

/**
 * Whether the screen rooks come now: 'on' (the attack loop runs), 'scatter' (they fly off and wait:
 * a swoop, the stun clock, the delay after a wing beat), or 'off' (they leave; damage stays).
 * seenBeats: wing beats this street has shown since the player came (the client counted from
 * startIncident, 568-594); beatAt: when the last one was seen.
 */
export function screenAttackWindow({ phase, seenBeats = 0, beatAt = 0, swooping = false, now = 0 } = {}, s = ROOK_SCRATCH_SETTINGS) {
  if (!PRESENT.has(phase)) return 'off';
  if (seenBeats < s.minWingBeats) return 'off';
  if (now > beatAt + s.startDelayMs + s.attackLengthMs) return 'off';
  if (swooping || phase === 'stunned') return 'scatter';
  if (now < beatAt + s.startDelayMs) return 'scatter';
  return 'on';
}

/** onAttackLoop's allowed_cnt; the Rook's wing beats stand in for the client's fly-forward count. */
export function allowedRooks(seenBeats, s = ROOK_SCRATCH_SETTINGS) {
  return Math.min(s.rooksMax, Math.max(1, Math.floor(seenBeats) || 0));
}

/** MathUtil.chance: true `pct` percent of the time. */
export function chance(rng, pct) {
  return rng() * 100 < pct;
}

/** MathUtil.randomInt (inclusive). */
export function randomInt(rng, a, b) {
  return a + Math.floor(rng() * (b - a + 1));
}

const pick = (rng, list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** getOffscreenPtForRav: a point in a band 5-6 pads outside the view. */
export function offscreenPoint(rng, view, s = ROOK_SCRATCH_SETTINGS) {
  const p5 = s.placementPad * 5;
  const p6 = s.placementPad * 6;
  for (let i = 0; i < 200; i++) {
    const x = randomInt(rng, -p6, view.w + p6);
    const y = randomInt(rng, -p6, view.h + p6);
    if (x < -p5 || x > view.w + p5 || y < -p5 || y > view.h + p5) return { x, y };
  }
  return { x: -p6, y: -p6 };
}

/** I904: is the point on (or within `pad` of) a rect the rooks keep off? */
export function blockedAt(p, avoid, pad = 0) {
  return Boolean(avoid?.some((r) => p.x > r.x - pad && p.x < r.x + r.w + pad && p.y > r.y - pad && p.y < r.y + r.h + pad));
}

/** getOnscreenPtforRav; null when `avoid` leaves no room. */
export function onscreenPoint(rng, view, s = ROOK_SCRATCH_SETTINGS, avoid = null) {
  const pad = Math.min(s.placementPad, view.w / 2 - 1, view.h / 2 - 1);
  for (let i = 0; i < 60; i++) {
    const p = { x: randomInt(rng, pad, view.w - pad), y: randomInt(rng, pad, view.h - pad) };
    if (!blockedAt(p, avoid, s.avoidPad)) return p;
  }
  return null;
}

/** getNewBeakPt: never in the middle of the view (the band beakEdge in from the sides and the top). */
export function beakPoint(rng, view, s = ROOK_SCRATCH_SETTINGS, avoid = null) {
  const e = s.beakEdge;
  const inMiddle = (p) => p.x >= e && p.x <= view.w - e && p.y >= e;
  for (let i = 0; i < 200; i++) {
    const p = { x: randomInt(rng, 50, Math.max(50, view.w - 50)), y: randomInt(rng, 50, Math.max(50, view.h - 50)) };
    if (!inMiddle(p) && !blockedAt(p, avoid, s.avoidPad)) return p;
  }
  return avoid?.length ? null : { x: 50, y: 50 };
}

/** I904: a point on one of the rows a rook may land on, clear of `avoid`; null when there is none. */
export function perchPoint(rng, perches, s = ROOK_SCRATCH_SETTINGS, avoid = null, pad = 0) {
  if (!perches?.length) return null;
  for (let i = 0; i < 20; i++) {
    const r = pick(rng, perches);
    const inX = Math.min(pad, r.w / 2);
    const p = { x: randomInt(rng, r.x + inX, r.x + r.w - inX), y: r.y + r.h * (0.3 + 0.4 * rng()), perch: r };
    if (!blockedAt(p, avoid, s.avoidPad)) return p;
  }
  return null;
}

/**
 * I904: where a rook stands to peck `beak`, `d` from it: on the side it comes from (the client's rule), turned a
 * step at a time until the bird is in the window and clear of `avoid`. null when no side will do.
 */
export function peckStand(beak, from, d, view, avoid = null, pad = 0) {
  const base = Math.atan2(from.y - beak.y, from.x - beak.x);
  for (const deg of [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180]) {
    const a = base + (deg * Math.PI) / 180;
    const p = { x: beak.x + Math.cos(a) * d, y: beak.y + Math.sin(a) * d };
    if (p.x < 20 || p.x > view.w - 20 || p.y < 20 || p.y > view.h - 20) continue;
    if (!blockedAt(p, avoid, pad)) return p;
  }
  return null;
}

/** GeomUtil.getTrianglePtCFromPtsABAndDistAtoCAndAngleAtoC: d from A, `deg` off the line A -> B. */
function offLine(a, b, d, deg) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x) + (deg * Math.PI) / 180;
  return { x: a.x + Math.cos(ang) * d, y: a.y + Math.sin(ang) * d };
}

/** RookAttackView.animateTo's path: a curve through control points a third of the way in, bent 15 deg per 1000 px. */
export function curvePath(from, to, rng, facing = null) {
  const d = dist(from, to);
  let angle = 15 * (d / 1000);
  if (chance(rng, 50)) angle *= -1;
  // I904: `facing` is what the rook looks at when it gets there, so its path ends along that line.
  if (facing) {
    const f = dist(facing, to) || 1;
    const k = d / 3 / f;
    return { from: { ...from }, c1: offLine(from, to, d / 3, angle), c2: { x: to.x - (facing.x - to.x) * k, y: to.y - (facing.y - to.y) * k }, to: { x: to.x, y: to.y }, length: d };
  }
  return { from: { ...from }, c1: offLine(from, to, d / 3, angle), c2: offLine(to, from, d / 3, angle), to: { ...to }, length: d };
}

/** A point on the path at t (0-1), a cubic Bézier. */
export function pathPoint(p, t) {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const e = t * t * t;
  return { x: a * p.from.x + b * p.c1.x + c * p.c2.x + e * p.to.x, y: a * p.from.y + b * p.c1.y + c * p.c2.y + e * p.to.y };
}

/** Frames in a rook clip (the client's label lengths, at 30 fps). */
export function clipFrames(name) {
  return ROOK_SCRATCH_ART.rook.clips[name]?.length || 1;
}

/** How long a sequence of rook clips takes. */
export function sequenceMs(names, s = ROOK_SCRATCH_SETTINGS) {
  return names.reduce((a, n) => a + (clipFrames(n) * 1000) / s.fps, 0);
}

/**
 * The rook picture now: { clip, frame, cell, done } for a sequence started at `start` (a looping one
 * goes round; a finished one holds its last frame, as the client's did).
 */
export function sequenceFrame(seq, now, s = ROOK_SCRATCH_SETTINGS) {
  const names = seq.names;
  const total = names.reduce((a, n) => a + clipFrames(n), 0);
  let f = Math.floor(((now - seq.start) * s.fps) / 1000);
  const done = !seq.loop && f >= total;
  if (seq.loop) f = ((f % total) + total) % total;
  else f = Math.max(0, Math.min(total - 1, f));
  for (const n of names) {
    const len = clipFrames(n);
    if (f < len) return { clip: n, frame: f, cell: ROOK_SCRATCH_ART.rook.clips[n]?.[f] ?? -1, done };
    f -= len;
  }
  const last = names[names.length - 1];
  return { clip: last, frame: clipFrames(last) - 1, cell: ROOK_SCRATCH_ART.rook.clips[last]?.at(-1) ?? -1, done };
}

/** Where a rook's picture is centred now (a scratching rook flies in inside its clip), in view px. */
export function rookDrawnCentre(rav, now, s = ROOK_SCRATCH_SETTINGS) {
  const { cell } = sequenceFrame(rav.seq, now, s);
  const c = ROOK_SCRATCH_ART.rook.cells[cell];
  if (!c) return { x: rav.x, y: rav.y };
  const [, , , w, h, ox, oy, z] = c;
  const k = rav.wh / 600;
  const lx = (ox + w / z / 2) * k;
  const ly = (oy + h / z / 2) * k;
  const a = (rav.r * Math.PI) / 180;
  return { x: rav.x + lx * Math.cos(a) - ly * Math.sin(a), y: rav.y + lx * Math.sin(a) + ly * Math.cos(a) };
}

/** A hole's stage now from its sequence [[stage, frames], ...] (the last one holds). */
export function peckStage(d, now, s = ROOK_SCRATCH_SETTINGS) {
  if (!d.seq?.length) return d.stage;
  let f = Math.floor(((now - d.seqStart) * s.fps) / 1000);
  for (const [stage, frames] of d.seq) {
    if (f < frames) return stage;
    f -= frames;
  }
  return d.seq[d.seq.length - 1][0];
}

/**
 * A tear's visible span now, in stage px from the stage centre along its own line: { left, right }
 * or null (not drawn yet / healed). While it is raked in its left edge follows the fx timeline;
 * each heal pulls its right edge back over 7 frames.
 */
export function tearSpan(d, now, s = ROOK_SCRATCH_SETTINGS) {
  const tear = ROOK_SCRATCH_ART.fx.tear;
  const finalLeft = tear.reveal[tear.reveal.length - 1];
  if (d.heal < 0) {
    const f = Math.floor(((now - d.start) * s.fps) / 1000);
    const left = tear.reveal[Math.max(0, Math.min(tear.reveal.length - 1, f))];
    return left == null ? null : { left, right: tear.right };
  }
  if (d.heal === 0) return { left: finalLeft, right: tear.right };
  const edges = tear.heals[d.heal - 1];
  const f = Math.floor(((now - d.healStart) * s.fps) / 1000);
  const right = edges[Math.max(0, Math.min(edges.length - 1, f))];
  return right <= finalLeft ? null : { left: finalLeft, right };
}

/** How long a heal step plays (scratchFXHeal<n>: 7 frames). */
export function healMs(s = ROOK_SCRATCH_SETTINGS) {
  return (ROOK_SCRATCH_ART.fx.tear.heals[0].length * 1000) / s.fps;
}

/** How long the fx scratchAttack plays (75 frames). */
export function rakeMs(s = ROOK_SCRATCH_SETTINGS) {
  return (ROOK_SCRATCH_ART.fx.tear.reveal.length * 1000) / s.fps;
}

/**
 * The screen attack: rooks (RookAttackView) and damage (RookPeckDamageView, RookScratchDamageView).
 * update(now, { window, allowed, view }) runs the loops and the moves; everything else is the
 * client's handlers. opts.rng (0-1) makes it repeatable; opts.settings overrides the numbers.
 */
export function createRookScratch({ settings = ROOK_SCRATCH_SETTINGS, rng = Math.random, view = { w: 960, h: 408 } } = {}) {
  const s = settings;
  let nextId = 1;
  let t = 0;
  let curView = { ...view };
  /** I904: rects to keep off, and the rows to land on (view px); both null while the rooks are on the street. */
  let avoid = null;
  let perches = null;
  let mode = 'off';
  let nextAttackLoop = 0;
  let nextHealLoop = 0;
  /** @type {any[]} */
  const rooks = [];
  /** @type {any[]} */
  const damages = [];
  const log = [];
  const note = (what) => {
    log.push(what);
    if (log.length > 40) log.shift();
  };

  // --- animation and movement (RookAttackView.animate / animateTo) ---
  const animate = (rav, names, loop, after = null) => {
    rav.seq = { names: names.slice(), loop, start: t };
    rav.after = after;
  };
  const animateTo = (rav, to, pps, moveNames, endNames, after, facing = null) => {
    const path = curvePath({ x: rav.x, y: rav.y }, to, rng, facing);
    rav.move = { path, start: t, ms: (path.length / Math.max(1, pps)) * 1000, endNames, after };
    rav.lastPos = { x: rav.x, y: rav.y };
    animate(rav, moveNames, true);
  };

  const newRook = (pt) => {
    const rav = { id: nextId++, wh: randomInt(rng, s.whMin, s.whMax), x: pt.x, y: pt.y, r: 0, state: null, seq: { names: ['standStill'], loop: false, start: t }, move: null, after: null, visible: true, target: null };
    rooks.push(rav);
    return rav;
  };
  const scaleOf = (wh) => wh / 600;

  const clearTarget = (rav) => {
    const hole = rav.target;
    if (hole) {
      hole.by = null;
      // A hole no beak has reached yet is nothing on the screen: let it go.
      if (hole.stage === 0 && !hole.visible) {
        const i = damages.indexOf(hole);
        if (i >= 0) damages.splice(i, 1);
      }
    }
    rav.target = null;
  };

  const removeUnreadyScratches = () => {
    for (let i = damages.length - 1; i >= 0; i--) if (damages[i].kind === 'scratch' && damages[i].heal === -1) damages.splice(i, 1);
  };

  const moveOffscreen = (rav, after) => {
    rav.state = ROOK_STATE.MOVING_OFFSCREEN;
    rav.visible = true;
    animateTo(rav, offscreenPoint(rng, curView, s), s.flyPps, s.fly, null, after);
  };

  const moveOnscreen = (rav, fromOffscreen) => {
    let moveNames = fromOffscreen ? s.fly : pick(rng, [s.walk1, s.walk2]);
    const endNames = fromOffscreen ? [s.flyDown, pick(rng, s.idle)] : [pick(rng, s.idle)];
    let pps = fromOffscreen ? s.flyPps : s.walkPps;
    if (!fromOffscreen && chance(rng, s.hopChance)) {
      moveNames = s.hop;
      pps = s.hopPps;
    }
    // I904: down onto the pack or the top row, or along the one it stands on.
    let end = null;
    const along = !fromOffscreen && rav.perch && rav.perch.w > s.pathDistMin * 1.5 && chance(rng, s.perchWalkChance) ? [rav.perch] : null;
    const rows = along || (perches && chance(rng, s.perchLandChance) ? perches : null);
    for (let i = 0; rows && i < 12 && (!end || dist(rav, end) < s.pathDistMin); i++) end = perchPoint(rng, rows, s, avoid, s.placementPad) || end;
    if (end && dist(rav, end) < s.pathDistMin) end = null;
    if (end) end.y = Math.max(40, Math.min(curView.h - 40, end.y));
    rav.perch = end?.perch || null;
    if (!end) {
      end = onscreenPoint(rng, curView, s, avoid);
      for (let i = 0; i < 50 && end && dist(rav, end) < s.pathDistMin; i++) end = onscreenPoint(rng, curView, s, avoid);
    }
    if (!end) {
      // Windows cover everything: wait outside until the attack loop calls it again.
      if (fromOffscreen) afterScatter(rav);
      else moveOffscreen(rav, onAtOffscreen);
      return;
    }
    rav.state = ROOK_STATE.MOVING_ONSCREEN;
    animateTo(rav, end, pps, moveNames, endNames, onAtOnscreen);
  };

  const moveToPeck = (rav, want = null) => {
    let beak = want || (perches && chance(rng, s.perchPeckChance) ? perchPoint(rng, perches, s, avoid, 24) : null);
    const onPerch = Boolean(beak);
    if (!beak) {
      beak = beakPoint(rng, curView, s, avoid);
      for (let i = 0; i < 50 && beak && dist(beak, rav) < s.pathDistMin; i++) beak = beakPoint(rng, curView, s, avoid);
    }
    if (!beak) return false;
    const reuse = onPerch ? s.peckReuse / 2 : s.peckReuse;
    let hole = damages.find((d) => d.kind === 'peck' && dist(d.beak, beak) < reuse && !blockedAt(d.beak, avoid) && !blockedAt(d.attack, avoid)) || null;
    if (hole && hole.by) return false;
    let facing = null;
    if (!hole) {
      const toRav = dist(beak, rav) || 1;
      const reach = s.centerToBeak * scaleOf(rav.wh);
      const k = reach / toRav;
      let at = { x: beak.x + (rav.x - beak.x) * k, y: beak.y + (rav.y - beak.y) * k };
      if (avoid || perches) {
        at = peckStand(beak, rav, reach, curView, avoid, s.avoidPad);
        if (!at) return false;
        facing = beak;
      }
      const id = pick(rng, Object.keys(s.damagePecks));
      hole = { id: nextId++, kind: 'peck', damageId: id, pecks: s.damagePecks[id], x: at.x, y: at.y, attack: at, beak, r: 0, wh: rav.wh, stage: 0, seq: null, seqStart: t, visible: false, by: null };
      damages.push(hole);
    }
    hole.by = rav;
    rav.target = hole;
    let moveNames = pick(rng, [s.walk1, s.walk2]);
    let pps = s.walkPps;
    if (chance(rng, s.hopChance)) {
      moveNames = s.hop;
      pps = s.hopPps;
    }
    rav.state = ROOK_STATE.MOVING_ONSCREEN;
    rav.perch = null;
    animateTo(rav, hole.attack, pps, moveNames, [pick(rng, s.idle)], onAtPeck, facing);
    return true;
  };

  const moveToScratch = (rav, tear, at = onscreenPoint(rng, curView, s, avoid) || { x: rav.x, y: rav.y }) => {
    rav.state = ROOK_STATE.SCRATCHING;
    // The client set both to end_pt.y for x and y (2050-2055), so every tear fell on one diagonal; ours uses the point.
    tear.x = at.x;
    tear.y = at.y;
    tear.start = t;
    rav.x = at.x;
    rav.y = at.y;
    rav.move = null;
    rav.visible = true;
    animate(rav, ['scratchAttack'], false, (r) => moveOffscreen(r, onAtOffscreen));
    note('scratch');
  };

  // --- end handlers ---
  function onAtOffscreen(rav) {
    // Off screen once the attack has stopped or scattered: leave, or wait to be called back.
    if (mode === 'off') return afterLeave(rav);
    if (mode === 'scatter') return afterScatter(rav);
    rav.visible = true;
    const tears = damages.filter((d) => d.kind === 'scratch').length;
    const spot = tears < s.scratchMax && chance(rng, s.scratchChance) ? onscreenPoint(rng, curView, s, avoid) : null;
    if (spot) {
      const tear = { id: nextId++, kind: 'scratch', x: 0, y: 0, r: rav.r, wh: rav.wh, start: t, heal: -1, healStart: 0 };
      damages.push(tear);
      moveToScratch(rav, tear, spot);
    } else if (chance(rng, s.peckChance) && moveToPeck(rav)) {
      // walking to its peck
    } else {
      moveOnscreen(rav, true);
    }
  }

  function onAtOnscreen(rav) {
    if (chance(rng, s.peckChance) && moveToPeck(rav)) return;
    if (chance(rng, s.offscreenChance)) moveOffscreen(rav, onAtOffscreen);
    else moveOnscreen(rav, false);
  }

  function onAtPeck(rav) {
    const hole = rav.target;
    if (!hole) return;
    rav.state = ROOK_STATE.AT_ATTACK_PNT;
    if (!hole.visible) {
      hole.visible = true;
      hole.r = rav.r;
    } else if (Math.abs(rav.r - hole.r) > 0.5) {
      // Turn to the hole's line first (TSTweener r over .5 s with a rav_rotateA clip).
      rav.turn = { from: rav.r, to: hole.r, start: t, ms: 500 };
      animate(rav, [pick(rng, s.rotate)], false, onAtPeck);
      return;
    }
    let peck;
    if (hole.stage < PECK_STAGES) {
      hole.stage += 1;
      peck = hole.pecks[hole.stage - 1];
      // The hole holds its old stage until the beak lands, then shows the new one.
      hole.seq = [[hole.stage - 1, s.peckHitFrame[peck] ?? 1], [hole.stage, 1]];
      hole.seqStart = t;
      note(`peck:${hole.damageId}${hole.stage}`);
    } else {
      peck = pick(rng, hole.pecks);
    }
    const names = [peck];
    if (chance(rng, 25)) names.push(pick(rng, s.idle));
    animate(rav, names, false, afterPeck);
  }

  function afterPeck(rav) {
    const hole = rav.target;
    if (hole && hole.stage < PECK_STAGES && chance(rng, s.repeatPeckChance)) {
      onAtPeck(rav);
      return;
    }
    clearTarget(rav);
    moveOffscreen(rav, onAtOffscreen);
  }

  /** stopAttack 1534-1539: a rook called off mid-scratch leaves from where it is drawn, not from its tear. */
  const fromScratch = (rav) => {
    if (rav.state !== ROOK_STATE.SCRATCHING) return;
    const p = rookDrawnCentre(rav, t, s);
    rav.x = p.x;
    rav.y = p.y;
  };

  const afterScatter = (rav) => {
    rav.state = ROOK_STATE.SCATTERED;
    rav.visible = false;
  };
  const afterLeave = (rav) => {
    const i = rooks.indexOf(rav);
    if (i >= 0) rooks.splice(i, 1);
  };

  // --- control (startAttack / stopAttack / scatterRAVs) ---
  const scatter = () => {
    for (const rav of rooks) {
      if (rav.state === ROOK_STATE.SCATTERED) continue;
      if (rav.state === ROOK_STATE.MOVING_OFFSCREEN && rav.move?.after === afterScatter) continue;
      clearTarget(rav);
      fromScratch(rav);
      moveOffscreen(rav, afterScatter);
    }
    removeUnreadyScratches();
  };
  const stop = () => {
    for (const rav of rooks.slice()) {
      clearTarget(rav);
      if (rav.state === ROOK_STATE.SCATTERED) {
        afterLeave(rav);
        continue;
      }
      if (rav.move?.after === afterLeave) continue;
      fromScratch(rav);
      moveOffscreen(rav, afterLeave);
    }
    removeUnreadyScratches();
  };

  /** I904: a window opened (or a box took the keys) where a rook stands or is going: it flies off. */
  const keepClear = () => {
    if (!avoid?.length) return;
    for (const rav of rooks) {
      if (rav.state !== ROOK_STATE.MOVING_ONSCREEN && rav.state !== ROOK_STATE.AT_ATTACK_PNT) continue;
      const to = rav.move ? rav.move.path.to : rav;
      if (!blockedAt(to, avoid, 20) && !(rav.target && blockedAt(rav.target.beak, avoid))) continue;
      clearTarget(rav);
      rav.turn = null;
      moveOffscreen(rav, onAtOffscreen);
      note('shooed');
    }
  };

  const attackLoop = (allowed) => {
    if (chance(rng, s.attackIdleChance)) {
      note('attack-loop:idle');
      return;
    }
    const out = rooks.filter((r) => r.move?.after !== afterLeave);
    if (out.length < allowed) {
      const rav = newRook(offscreenPoint(rng, curView, s));
      note(`rook:${rav.id}`);
      onAtOffscreen(rav);
    }
    for (const rav of rooks) {
      if (rav.state === ROOK_STATE.SCATTERED) {
        rav.visible = true;
        onAtOffscreen(rav);
      }
    }
  };

  const healLoop = () => {
    if (chance(rng, s.healIdleChance)) return;
    const holes = damages.filter((d) => d.kind === 'peck' && !d.by && d.stage > 0);
    const tears = damages.filter((d) => d.kind === 'scratch' && d.heal > -1 && d.heal < SCRATCH_HEALS);
    const coin = randomInt(rng, 0, 1);
    if (holes.length && (!tears.length || coin === 0)) {
      const h = pick(rng, holes);
      const prev = h.stage - 1;
      const curr = h.stage;
      h.seq = [[prev, 3], [curr, 3], [prev, 2], [curr, 2], [prev, 1], [curr, 1], [prev, 1]];
      h.seqStart = t;
      h.stage -= 1;
      if (h.stage === 0) h.removeAt = t + (13 * 1000) / s.fps;
      note(`heal-peck:${h.damageId}${h.stage}`);
    }
    if (tears.length && (!holes.length || coin === 1)) {
      const d = pick(rng, tears);
      d.heal += 1;
      d.healStart = t;
      if (d.heal === SCRATCH_HEALS) d.removeAt = t + healMs(s);
      note(`heal-scratch:${d.heal}`);
    }
  };

  /** checkRAVCollisions: of two that meet, the one not at (or heading to) its peck flies off. */
  const collisions = () => {
    const live = rooks.filter((r) => r.visible && r.state !== ROOK_STATE.SCATTERED && r.state !== ROOK_STATE.SCRATCHING);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
        if (dist(a, b) >= s.meetDistance) continue;
        if (a.state === ROOK_STATE.MOVING_OFFSCREEN || b.state === ROOK_STATE.MOVING_OFFSCREEN) continue;
        if (a.state === ROOK_STATE.AT_ATTACK_PNT && b.state === ROOK_STATE.AT_ATTACK_PNT) continue;
        let loser;
        if (a.state === ROOK_STATE.AT_ATTACK_PNT) loser = b;
        else if (b.state === ROOK_STATE.AT_ATTACK_PNT) loser = a;
        else if (a.target) loser = b;
        else if (b.target) loser = a;
        else loser = a;
        clearTarget(loser);
        moveOffscreen(loser, onAtOffscreen);
        note('met');
      }
    }
  };

  /** Moves, finished clips and their handlers. */
  const step = () => {
    for (const rav of rooks.slice()) {
      if (rav.turn) {
        const k = Math.min(1, (t - rav.turn.start) / rav.turn.ms);
        rav.r = rav.turn.from + (rav.turn.to - rav.turn.from) * k;
        if (k >= 1) rav.turn = null;
      }
      if (rav.move) {
        const m = rav.move;
        const k = m.ms > 0 ? Math.min(1, (t - m.start) / m.ms) : 1;
        const p = pathPoint(m.path, k);
        const dx = p.x - rav.x;
        const dy = p.y - rav.y;
        if (Math.abs(dx) + Math.abs(dy) > 0.01) rav.r = (Math.atan2(dy, dx) * 180) / Math.PI;
        rav.x = p.x;
        rav.y = p.y;
        if (k >= 1) {
          rav.move = null;
          if (m.endNames) animate(rav, m.endNames, false, m.after);
          else m.after?.(rav);
        }
        continue;
      }
      if (rav.after && sequenceFrame(rav.seq, t, s).done) {
        const fn = rav.after;
        rav.after = null;
        fn(rav);
      }
    }
    for (let i = damages.length - 1; i >= 0; i--) {
      const d = damages[i];
      if (d.kind === 'scratch' && d.heal === -1 && t - d.start >= rakeMs(s)) {
        d.heal = 0;
        note('scratch-ready');
      }
      if (d.removeAt && t >= d.removeAt) damages.splice(i, 1);
    }
  };

  return {
    rooks,
    damages,
    log,
    get mode() {
      return mode;
    },
    /**
     * window: screenAttackWindow's answer; allowed: allowedRooks; view: { w, h } of the street view, or of the
     * whole window with (I904) avoid and perches: [{ x, y, w, h }] in the same px.
     */
    update(now, { window = 'off', allowed = 1, view: v = null, avoid: keepOff = null, perches: rows = null } = {}) {
      t = now;
      if (v) curView = { w: v.w, h: v.h };
      avoid = keepOff;
      perches = rows?.length ? rows : null;
      if (window !== mode) {
        if (window === 'scatter') scatter();
        else if (window === 'off') stop();
        else if (window === 'on') nextAttackLoop = now;
        mode = window;
      }
      if (mode === 'on' && now >= nextAttackLoop) {
        nextAttackLoop = now + s.attackLoopMs;
        attackLoop(allowed);
      }
      if (!nextHealLoop) nextHealLoop = now + s.healLoopMs;
      if (now >= nextHealLoop) {
        nextHealLoop = now + s.healLoopMs;
        if (damages.length) healLoop();
      }
      step();
      if (mode === 'on') {
        keepClear();
        collisions();
      }
    },
    /** QA (&scratchdemo): one rook rakes a tear right now (at `at`, view px, or anywhere). */
    forceScratch(now, at = null) {
      t = now;
      const rav = newRook(offscreenPoint(rng, curView, s));
      const tear = { id: nextId++, kind: 'scratch', x: 0, y: 0, r: 0, wh: rav.wh, start: t, heal: -1, healStart: 0 };
      damages.push(tear);
      moveToScratch(rav, tear, at || undefined);
      return tear;
    },
    /** QA: one rook walks in and pecks (at `at`, view px, or anywhere). */
    forcePeck(now, at = null) {
      t = now;
      const rav = newRook(offscreenPoint(rng, curView, s));
      return moveToPeck(rav, at) ? rav.target : null;
    },
    /** Everything off the screen at once (prefers-reduced-motion; leaving the game). */
    clear() {
      rooks.length = 0;
      damages.length = 0;
      mode = 'off';
    },
    /** Rooks off the screen at once (a street change); the damage stays, as the client's did. */
    dropRooks() {
      for (const r of rooks) clearTarget(r);
      rooks.length = 0;
      removeUnreadyScratches();
      mode = 'off';
    },
  };
}
