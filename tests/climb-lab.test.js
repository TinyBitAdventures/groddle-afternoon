/**
 * The climb lab (lane climblab, Austin 2026-12-12; ours): the wall's rules (js/climb-lab.js), its street
 * (js/climb-lab-street.js), that nothing in the world reaches it, and its art pack (tools/climb-art).
 */
import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  attach,
  buildProfile,
  climbAnimState,
  CLIMB_LAB_TSID,
  CLIMB_TUNING,
  climbLabParams,
  climbLook,
  climbTuning,
  closestOnProfile,
  floorBetween,
  holdsOf,
  lunge,
  newClimber,
  normalAt,
  pointAt,
  pushOff,
  restStopAt,
  restStops,
  ropePivot,
  segmentAt,
  segmentKind,
  settleUpright,
  spotS,
  startFall,
  stepBound,
  stepFall,
  stepSwing,
  stepWall,
  STREET_GRAVITY,
  STREET_JUMP_SPEED,
  STREET_TERMINAL_VY,
  STREET_WALK_MAX,
  tierTuning,
  walkAngleAt,
  walkRotation,
  wallLeanDeg,
} from '../public/js/climb-lab.js?v=412b97ee';
import { GRAVITY, JUMP_SPEED, TERMINAL_VY, WALK_MAX } from '../public/js/avatar-step.js?v=3ace8bc7';
import { ANIM_FPS, ANIMS } from '../public/js/avatar-anims.js?v=88190182';
import { climbLabBounds, climbLabLandmarks, climbLabPlatforms, climbLabSpawn, climbLabStreet } from '../public/js/climb-lab-street.js?v=e43f569f';
import { assertStreetGeometry, platformsScreen } from '../public/js/street-model.js?v=4ded635c';

const root = fileURLToPath(new URL('..', import.meta.url));
const pub = join(root, 'public');
const DATA = JSON.parse(readFileSync(join(pub, 'assets/lab/climb-lab.json'), 'utf8'));
const PROFILE = buildProfile(DATA);
const STREET = climbLabStreet(DATA);
const FLOORS = platformsScreen(STREET);
const DEG = 180 / Math.PI;

const ctxFor = (tune, extra = {}) => ({
  profile: PROFILE,
  tune,
  dt: 1,
  holds: holdsOf(PROFILE, { spacing: tune.holdSpacing, roped: tune.roped, overhangNeedsRope: tune.overhangNeedsRope }),
  floorBetween: (x, y0, y1) => floorBetween(FLOORS, x, y0, y1),
  minX: 12,
  maxX: DATA.width - 12,
  ...extra,
});

/** The first segment of a kind, and an arc length well inside it. */
function inside(kind, at = 0.5) {
  const seg = PROFILE.segs.find((s) => s.kind === kind && s.len > 80);
  assert.ok(seg, `the wall has a ${kind}`);
  return { seg, s: seg.s0 + seg.len * at };
}

function roped(tier = 'novice', look = 'auto') {
  const tune = tierTuning(climbTuning(), tier);
  const c = newClimber({ tier, look });
  c.ropedUp = true;
  return { tune, c };
}

describe('the wall profile', () => {
  test('the profile is data with every kind of surface, bottom to top into the clouds', () => {
    const kinds = new Set(PROFILE.segs.map((s) => s.kind));
    for (const k of ['slab', 'face', 'ledge', 'overhang']) assert.ok(kinds.has(k), k);
    const top = PROFILE.points[PROFILE.points.length - 1];
    assert.ok(top.h > DATA.cloudBand.to, 'the summit is above the cloud band');
    assert.ok(DATA.width >= 900 && DATA.width <= 1200 && DATA.height >= 6000 && DATA.height <= 8000, 'tall and narrow');
    assert.equal(segmentKind(0, -10), 'face');
    assert.equal(segmentKind(10, -1), 'ledge');
    assert.equal(segmentKind(10, -10), 'slab');
    assert.equal(segmentKind(-5, -10), 'overhang');
  });

  test('the wall-walk angle follows the face and turns smoothly across corners', () => {
    // A vertical face on the right: the body stands out of the rock (-90) leaning back toward upright.
    assert.ok(Math.abs(walkRotation(-1, 0, 22) * DEG - -68) < 1e-9);
    assert.equal(walkRotation(0, -1, 22), 0, 'a ledge stands upright');
    // Overhangs tilt past horizontal (feet on the rock, head down a little), never past the cap.
    assert.ok(walkRotation(-0.9, 0.44, 0, 112) * DEG < -90);
    let worst = 0;
    let prev = walkAngleAt(PROFILE, 0);
    for (let s = 1; s <= PROFILE.length; s += 1) {
      const a = walkAngleAt(PROFILE, s);
      worst = Math.max(worst, Math.abs(a - prev) * DEG);
      prev = a;
    }
    assert.ok(worst < 4.5, `at most ${worst.toFixed(2)} degrees a px: no snap at any corner`);
  });

  test('holds sit along the wall, none on the segments the data marks, none on overhangs when they need a rope', () => {
    const holds = holdsOf(PROFILE, { spacing: 54 });
    assert.ok(holds.length > 100);
    for (const i of DATA.noHolds) {
      const seg = PROFILE.segs.find((s) => s.i === i);
      assert.ok(!holds.some((h) => h > seg.s0 + 1 && h < seg.s1 - 1), `no hold on segment ${i}`);
    }
    const strict = holdsOf(PROFILE, { spacing: 54, overhangNeedsRope: true });
    const over = PROFILE.segs.filter((s) => s.kind === 'overhang');
    assert.ok(!strict.some((h) => over.some((s) => h > s.s0 + 1 && h < s.s1 - 1)));
    assert.ok(holdsOf(PROFILE, { spacing: 54, overhangNeedsRope: true, roped: true }).length > strict.length, 'a roped climber keeps them');
  });

  test('jump-list spots and heights resolve to places on the wall', () => {
    assert.equal(spotS(PROFILE, 'base'), 0);
    assert.ok(Math.abs(spotS(PROFILE, 'summit') - PROFILE.length) < 1e-6);
    const s = spotS(PROFILE, '2000');
    assert.ok(Math.abs(pointAt(PROFILE, s).y - (DATA.height + DATA.groundY - 2000)) < 1);
  });
});

describe('roped climbing (the wall-walk)', () => {
  test('attach: the feet are on the rock edge and the first anchor goes a pitch up', () => {
    const { tune, c } = roped();
    const { s } = inside('face');
    const ev = attach(c, PROFILE, s, tune);
    assert.equal(c.mode, 'wall');
    assert.ok(closestOnProfile(PROFILE, c.x, c.y).dist < 1e-6, 'feet on the edge');
    assert.deepEqual(ev.map((e) => e.type), ['anchor', 'attach']);
    assert.ok(Math.abs(c.anchors[0] - (s + tune.pitch)) < 1e-6);
    assert.ok(c.rot * DEG < -45, 'turned onto the face');
  });

  test('Up and Down walk the wall at the tier speed, and the top anchor stops the climber to clip the next', () => {
    // The stop to fix an anchor (clipOnMove off; on, the anchor goes in on the move: climb-lab-bounds.test.js).
    const { tune: base, c } = roped();
    const tune = { ...base, clipOnMove: false };
    const { seg, s } = inside('face', 0.2);
    attach(c, PROFILE, s, tune);
    for (let i = 0; i < 30; i += 1) stepWall(c, { up: true }, ctxFor(tune));
    assert.ok(Math.abs(c.s - (s + 30 * tune.climbSpeed * tune.surface.face)) < 1e-6, `${c.s - s} up a face in 30 frames`);
    for (let i = 0; i < 10; i += 1) stepWall(c, { down: true }, ctxFor(tune));
    assert.ok(Math.abs(c.s - (s + 20 * tune.climbSpeed)) < 1e-6);
    assert.ok(seg.kind === 'face');
    // On up to the anchor: a clip, then a new anchor a pitch higher, then on.
    const types = [];
    for (let i = 0; i < 400 && c.anchors.length < 2; i += 1) types.push(...stepWall(c, { up: true }, ctxFor(tune)).map((e) => e.type));
    assert.ok(types.includes('clip'));
    assert.equal(c.anchors.length, 2);
    assert.ok(c.s <= c.anchors[0], 'never past the anchor while clipping');
    // Faster tiers climb faster.
    assert.ok(CLIMB_TUNING.intermediate.climbSpeed > CLIMB_TUNING.novice.climbSpeed);
    assert.ok(CLIMB_TUNING.expert.climbSpeed > CLIMB_TUNING.intermediate.climbSpeed);
    assert.ok(CLIMB_TUNING.intermediate.setupMs < CLIMB_TUNING.novice.setupMs && CLIMB_TUNING.intermediate.pitch > CLIMB_TUNING.novice.pitch);
  });

  test('the push-off is a bound off the wall on the rope, and it comes back to the wall', () => {
    for (const tier of ['novice', 'intermediate']) {
      const { tune, c } = roped(tier);
      const { s } = inside('face', 0.3);
      attach(c, PROFILE, s, tune);
      const start = c.s;
      const ev = stepWall(c, { jump: true }, ctxFor(tune));
      assert.equal(ev[0].type, 'bound', tier);
      assert.equal(c.mode, 'bound');
      let out = 0;
      let frames = 0;
      while (c.mode === 'bound' && frames < 600) {
        stepBound(c, {}, ctxFor(tune));
        frames += 1;
        out = Math.max(out, closestOnProfile(PROFILE, c.x, c.y).side);
      }
      assert.equal(c.mode, 'wall', `${tier}: back on the wall`);
      assert.ok(out > 100, `${tier}: ${out.toFixed(0)} px out`);
      assert.ok(frames > 50 && frames < 65, `${tier}: ${frames} frames out and back (the street's jump: 0.96 s)`);
      assert.ok(c.s > start && c.s - start < 90, `${tier}: lands a little up the wall (${(c.s - start).toFixed(0)} px)`);
    }
  });

  test('a roped fall stops on the rope under the last anchor', () => {
    const { tune, c } = roped();
    const { s } = inside('face', 0.5);
    attach(c, PROFILE, s, tune);
    // Climb a little under the anchor, then hold Left to let go.
    for (let i = 0; i < 40; i += 1) stepWall(c, { up: true }, ctxFor(tune));
    const pivot = ropePivot(c, PROFILE);
    const types = [];
    for (let i = 0; i < 40 && c.mode === 'wall'; i += 1) types.push(...stepWall(c, { left: true }, ctxFor(tune)).map((e) => e.type));
    assert.ok(types.includes('swing'), 'let go onto the rope');
    const len = c.ropeLen;
    let lowest = c.y;
    for (let i = 0; i < 600 && c.mode === 'swing'; i += 1) {
      stepSwing(c, { left: true }, ctxFor(tune));
      lowest = Math.max(lowest, c.y);
    }
    assert.ok(lowest <= pivot.y + len + 1e-6, 'the rope holds');
    assert.ok(lowest - pivot.y < tune.pitch + tune.ropeSlack + 40, 'a short fall');
    assert.ok(c.mode === 'wall' || c.mode === 'swing', 'still on the rope or back on the rock');
  });

  test('a climber walking off a ledge high up is caught by the rope (startFall)', () => {
    const { tune, c } = roped();
    const ledge = inside('ledge').seg;
    attach(c, PROFILE, ledge.s0 - 100, tune);
    const p = pointAt(PROFILE, ledge.s0 + 10);
    const ev = startFall(c, PROFILE, tune, { x: p.x - 20, y: p.y, vx: -2, vy: 0 });
    assert.equal(ev[0].type, 'swing');
  });
});

describe('free climbing (the expert, no rope)', () => {
  test('hand over hand: a reach to the next hold, a settle, then the next; never a glide', () => {
    const tune = tierTuning(climbTuning(), 'expert');
    const c = newClimber({ tier: 'expert' });
    assert.equal(c.look, 'free');
    const ctx = ctxFor(tune, { dtMs: 1000 / 60 });
    const { s } = inside('face', 0.2);
    attach(c, PROFILE, s, tune, ctx.holds);
    assert.ok(ctx.holds.includes(c.s), 'starts on a hold');
    // On the face, inside the rock's edge, back to the camera (upright, a slight sway).
    assert.ok(closestOnProfile(PROFILE, c.x, c.y).side < -tune.freeInset + 1);
    const grabs = [];
    const positions = [];
    for (let i = 0; i < 120; i += 1) {
      for (const e of stepWall(c, { up: true }, ctx)) if (e.type === 'grab') grabs.push(e.s);
      positions.push(c.s);
      assert.ok(Math.abs(c.rot) < 0.05);
    }
    assert.ok(grabs.length >= 3, `${grabs.length} grabs in 2 s`);
    for (const g of grabs) assert.ok(ctx.holds.includes(g), 'every grab is a hold');
    // A settle: some frames hold still between reaches.
    const still = positions.filter((p, i) => i && p === positions[i - 1]).length;
    assert.ok(still >= grabs.length * 3, `${still} still frames`);
  });

  test('a jump is a lunge to a hold within reach; with none in reach it is a miss and a fall', () => {
    const tune = tierTuning(climbTuning(), 'expert');
    const c = newClimber({ tier: 'expert' });
    const ctx = ctxFor(tune, { dtMs: 1000 / 60 });
    const { s } = inside('face', 0.3);
    attach(c, PROFILE, s, tune, ctx.holds);
    const from = c.s;
    const ev = stepWall(c, { jump: true }, ctx);
    assert.equal(ev[0].type, 'lunge');
    assert.ok(ev[0].to - from > tune.holdSpacing && ev[0].to - from <= tune.lungeReach);
    for (let i = 0; i < 30 && c.move; i += 1) stepWall(c, {}, ctx);
    assert.equal(c.s, ev[0].to);
    // Under the segment with no holds, nothing is in reach: the lunge goes its full reach, then misses.
    const bare = PROFILE.segs.find((sg) => sg.i === DATA.noHolds[0]);
    const below = ctx.holds.filter((h) => h <= bare.s0).pop();
    const d = newClimber({ tier: 'expert' });
    attach(d, PROFILE, below, tune, ctx.holds);
    const short = { ...ctx, tune: { ...tune, lungeReach: Math.max(1, bare.len * 0.5) } };
    const go = lunge(d, short);
    assert.deepEqual(go.map((e) => e.type), ['lunge']);
    assert.equal(go[0].miss, true);
    const types = [];
    for (let i = 0; i < 60 && d.mode === 'wall'; i += 1) types.push(...stepWall(d, {}, short).map((e) => e.type));
    assert.deepEqual(types, ['miss', 'release']);
    assert.equal(d.mode, 'fall');
    assert.ok(Math.abs(d.s - (below + bare.len * 0.5)) < 1e-6, 'missed at the top of the reach');
    assert.equal(d.vy, 0, 'falls from the top of the reach, no hop');
  });

  test('an expert who lets go falls at the street\'s gravity to the floor below, no rope to stop it', () => {
    const tune = tierTuning(climbTuning(), 'expert');
    const c = newClimber({ tier: 'expert', look: 'walk' });
    const { s } = inside('face', 0.2);
    attach(c, PROFILE, s, tune);
    const ev = pushOff(c, PROFILE, tune);
    assert.equal(ev[0].type, 'release', 'a push-off with no rope is a real jump off');
    assert.equal(c.mode, 'fall');
    assert.ok(c.vx < 0 && Math.abs(c.vx) <= STREET_WALK_MAX + 1e-9, 'away from the face, no faster sideways than the game lets a jump go');
    const startY = c.y;
    const v0 = c.vy;
    stepFall(c, {}, ctxFor(tune));
    assert.ok(Math.abs(c.vy - (v0 + STREET_GRAVITY)) < 1e-9, 'the street\'s own gravity');
    let frames = 1;
    let landed = null;
    while (c.mode === 'fall' && frames < 2000) {
      for (const e of stepFall(c, {}, ctxFor(tune))) if (e.type === 'land') landed = e;
      frames += 1;
      assert.ok(c.vy <= STREET_TERMINAL_VY + 1e-9);
    }
    assert.ok(landed, 'lands on a floor');
    assert.equal(c.mode, 'off', 'the game takes over');
    assert.ok(c.y - startY > tune.pitch, 'a long fall, nothing caught it');
    assert.ok(closestOnProfile(PROFILE, c.x, c.y - 2).side > -2, 'never inside the rock');
  });

  test('stamina drains on the rock, fastest on overhangs, and an empty grip lets go', () => {
    const tune = tierTuning(climbTuning(), 'expert');
    const ctx = ctxFor(tune, { dtMs: 1000 });
    const a = newClimber({ tier: 'expert' });
    attach(a, PROFILE, inside('face').s, tune, ctx.holds);
    stepWall(a, {}, ctx);
    const b = newClimber({ tier: 'expert' });
    attach(b, PROFILE, inside('overhang', 0.5).s, tune, ctx.holds);
    stepWall(b, {}, ctx);
    assert.ok(tune.staminaMax - b.stamina > tune.staminaMax - a.stamina);
    const l = newClimber({ tier: 'expert' });
    l.stamina = 10;
    const ledge = inside('ledge').seg;
    attach(l, PROFILE, ctx.holds.find((h) => h > ledge.s0 && h < ledge.s1), tune, ctx.holds);
    assert.equal(PROFILE.segs.find((sg) => l.s >= sg.s0 && l.s < sg.s1).kind, 'ledge');
    stepWall(l, {}, ctx);
    assert.ok(l.stamina > 10, 'a ledge is a rest');
    b.stamina = 0.1;
    const ev = stepWall(b, {}, ctx);
    assert.equal(ev[0].why, 'stamina');
    assert.equal(b.mode, 'fall');
  });

  test('looks and tiers are independent: auto picks walk for roped tiers and free for the expert', () => {
    assert.equal(climbLook('novice'), 'walk');
    assert.equal(climbLook('intermediate'), 'walk');
    assert.equal(climbLook('expert'), 'free');
    assert.equal(climbLook('novice', 'free'), 'free');
    assert.equal(climbLook('expert', 'walk'), 'walk');
  });
});

/** A straight wall leaning `lean` degrees from upright (+ a slab leaning back, - an overhang), 1000 px tall. */
function wallAt(lean) {
  const H = 1000;
  const x0 = 600;
  const data = { width: 1600, height: 1400, groundY: 0, profile: [[x0, 0, 'base'], [x0 + H * Math.tan(lean / DEG), H, 'top']] };
  return buildProfile(data);
}

/** A roped novice at s on a profile, with the frame context for it. */
function ropedOn(profile, s, extra = {}) {
  const tune = { ...tierTuning(climbTuning(), 'novice'), ...extra };
  const c = newClimber({ tier: 'novice' });
  c.ropedUp = true;
  const ctx = { profile, tune, dt: 1, holds: holdsOf(profile, { spacing: tune.holdSpacing }), floorBetween: () => null };
  attach(c, profile, s, tune, ctx.holds);
  return { tune, c, ctx };
}

/** Every frame of a bound, from the push to a while back on the wall: { rot, state, s, h, x, y, mode }. */
function boundFrames(profile, s, after = 30) {
  const { tune, c, ctx } = ropedOn(profile, s);
  const frames = [{ rot: c.rot, state: 'stand', s: c.s, h: 0, x: c.x, y: c.y, mode: c.mode }];
  stepWall(c, { jump: true }, ctx);
  let last = 'stand';
  // The push-off moves on its own frame (stepWall runs the bound's first step).
  if (c.mode === 'bound') {
    last = climbAnimState(c, last) ?? 'wall';
    frames.push({ rot: c.rot, state: last, s: c.s, h: c.h, x: c.x, y: c.y, mode: c.mode });
  }
  let left = after;
  for (let i = 0; i < 400 && left > 0; i += 1) {
    if (c.mode === 'bound') stepBound(c, {}, ctx);
    else {
      stepWall(c, {}, ctx);
      left -= 1;
    }
    last = climbAnimState(c, last) ?? 'wall';
    frames.push({ rot: c.rot, state: last, s: c.s, h: c.h, x: c.x, y: c.y, mode: c.mode });
  }
  return { tune, c, frames };
}

describe('jumps in the wall\'s frame', () => {
  test('the push-off numbers are the game\'s own jump: its jump speed out, its gravity back', () => {
    assert.equal(STREET_GRAVITY, GRAVITY);
    assert.equal(STREET_JUMP_SPEED, -JUMP_SPEED);
    assert.equal(STREET_TERMINAL_VY, TERMINAL_VY);
    assert.equal(STREET_WALK_MAX, WALK_MAX);
    assert.equal(CLIMB_TUNING.shared.pushOut, STREET_JUMP_SPEED);
  });

  test('the push-off goes out along the wall\'s normal and up along it, at 0, 20 and -30 degrees', () => {
    for (const lean of [0, 20, -30]) {
      const profile = wallAt(lean);
      assert.ok(Math.abs(wallLeanDeg(profile, 300) - lean) < 1e-6, `${lean}: the wall leans ${lean}`);
      const { tune, c, ctx } = ropedOn(profile, 300);
      const seg = segmentAt(profile, c.s);
      const x0 = c.x;
      const y0 = c.y;
      const ev = pushOff(c, profile, tune);
      assert.equal(ev[0].type, 'bound');
      assert.ok(Math.abs(ev[0].lean - lean) < 1e-6);
      stepBound(c, {}, ctx);
      const dx = c.x - x0;
      const dy = c.y - y0;
      // In the wall's frame: out along the normal at the jump speed less a frame of gravity, up along it at pushUp.
      const out = dx * seg.nx + dy * seg.ny;
      const up = dx * seg.tx + dy * seg.ty;
      assert.ok(Math.abs(out - (tune.pushOut - STREET_GRAVITY)) < 1e-6, `${lean}: ${out.toFixed(3)} out`);
      assert.ok(Math.abs(up - tune.pushUp) < 1e-6, `${lean}: ${up.toFixed(3)} up the wall`);
      // In the screen: always away from the rock (left); up on a slab, level-ish on a face, down off an overhang.
      assert.ok(dx < 0, `${lean}: away from the rock`);
      if (lean === 20) assert.ok(dy < -2, `${lean}: a slab's normal points up (${dy.toFixed(2)})`);
      if (lean === 0) assert.ok(Math.abs(dy - -tune.pushUp) < 1e-6, `${lean}: on a face only the climb up moves y`);
      if (lean === -30) assert.ok(dy > 2, `${lean}: an overhang's normal points down (${dy.toFixed(2)})`);
      // The whole bound: the street's jump turned to the wall, out and back.
      let frames = 1;
      let apex = c.h;
      while (c.mode === 'bound' && frames < 300) {
        stepBound(c, {}, ctx);
        frames += 1;
        apex = Math.max(apex, c.h);
      }
      const airtime = (2 * STREET_JUMP_SPEED) / STREET_GRAVITY;
      const top = STREET_JUMP_SPEED ** 2 / (2 * STREET_GRAVITY);
      assert.equal(c.mode, 'wall', `${lean}: back on the wall`);
      assert.ok(Math.abs(frames - airtime) <= 1.5, `${lean}: ${frames} frames (the street's jump ${airtime.toFixed(1)})`);
      assert.ok(Math.abs(apex - top) < 6, `${lean}: ${apex.toFixed(0)} px off the wall at the top (${top.toFixed(0)})`);
      assert.ok(Math.abs(c.s - (300 + tune.pushUp * frames)) < 1e-6, `${lean}: landed ${(c.s - 300).toFixed(0)} px up`);
    }
  });

  test('the body keeps the wall\'s angle through a bound and its landing: no snap, never upright', () => {
    const cases = [['slab', inside('slab', 0.35).s], ['face', inside('face', 0.3).s], ['overhang', inside('overhang', 0.2).s]];
    // And over a corner: from a face into the overhang above it, the angle turning on the way.
    const oh = PROFILE.segs.find((sg) => sg.kind === 'overhang' && sg.len > 80);
    cases.push(['corner', oh.s0 - 40]);
    for (const lean of [0, 20, -30]) cases.push([`wall ${lean}`, 300, wallAt(lean)]);
    for (const [name, s, profile = PROFILE] of cases) {
      const { tune, frames } = boundFrames(profile, s);
      let worst = 0;
      for (let i = 1; i < frames.length; i += 1) worst = Math.max(worst, Math.abs(frames[i].rot - frames[i - 1].rot) * DEG);
      assert.ok(worst < 4, `${name}: the angle moves at most ${worst.toFixed(2)} deg a frame`);
      for (const f of frames) {
        const want = walkAngleAt(profile, f.s, { leanDeg: tune.leanDeg, maxTiltDeg: tune.maxTiltDeg, blend: tune.cornerBlend });
        assert.ok(Math.abs(f.rot - want) * DEG < 12, `${name}: square to the wall (${(f.rot * DEG).toFixed(1)} vs ${(want * DEG).toFixed(1)})`);
      }
      const end = frames[frames.length - 1];
      assert.equal(end.mode, 'wall', `${name}: landed on the wall`);
      const want = walkAngleAt(profile, end.s, { leanDeg: tune.leanDeg, maxTiltDeg: tune.maxTiltDeg, blend: tune.cornerBlend });
      assert.ok(Math.abs(end.rot - want) * DEG < 0.5, `${name}: the landing pose is the wall's angle`);
      if (name !== 'wall 0') assert.ok(frames.some((f) => Math.abs(f.rot) * DEG > 20), `${name}: tilted, not upright`);
    }
  });

  test('a bound never leaves the rock or goes into it, past corners included', () => {
    const oh = PROFILE.segs.find((sg) => sg.kind === 'overhang' && sg.len > 80);
    for (const s of [oh.s0 - 40, inside('slab', 0.9).s, inside('ledge', 0.1).s]) {
      const { frames } = boundFrames(PROFILE, s, 1);
      for (let i = 1; i < frames.length; i += 1) {
        const a = frames[i - 1];
        const b = frames[i];
        assert.ok(Math.hypot(b.x - a.x, b.y - a.y) < 14, `${s.toFixed(0)}: a smooth path (${Math.hypot(b.x - a.x, b.y - a.y).toFixed(1)} px in a frame)`);
        assert.ok(closestOnProfile(PROFILE, b.x, b.y).side > -1, 'never inside the rock');
      }
      // Normals blend across corners as the angle does.
      const n = normalAt(PROFILE, oh.s0);
      assert.ok(Math.abs(Math.hypot(n.nx, n.ny) - 1) < 1e-9);
    }
  });

  test('the jump frames come from the wall\'s frame: lift going out, fall coming back, land near the wall, no walking frames', () => {
    for (const lean of [0, 20, -30]) {
      const { frames } = boundFrames(wallAt(lean), 300, 1);
      const air = frames.filter((f) => f.mode === 'bound').map((f) => f.state);
      assert.ok(air.length > 50);
      // Lift, then fall, then land, each once and in that order (a restart would flicker the sheet).
      const runs = air.filter((st, i) => i === 0 || st !== air[i - 1]);
      assert.deepEqual(runs, ['lift', 'fall', 'land'], `${lean}: ${runs.join(' ')}`);
      for (const st of air) assert.ok(!/^walk|^stand|^idle|^climb/.test(st), st);
      // The lift lasts the rise as the game's jump does: out at 570 px/s, the rise ~0.48 s; the lift sheet is 0.4 s.
      const lift = air.filter((st) => st === 'lift').length;
      assert.ok(Math.abs(lift - STREET_JUMP_SPEED / STREET_GRAVITY) <= 1.5, `${lean}: ${lift} lift frames`);
      assert.ok(lift / 60 >= ANIMS.jumpOver_lift.length / ANIM_FPS, 'the lift sheet plays through on the way out');
      const land = air.filter((st) => st === 'land').length;
      assert.ok(land >= 10 && land <= 20, `${lean}: ${land} land frames (the game lands 0.3 s out)`);
    }
    // Hanging on the rope is the fall frames' dangle, whichever way the swing goes; on the wall the game picks.
    assert.equal(climbAnimState({ mode: 'swing', vy: -3 }), 'fall');
    assert.equal(climbAnimState({ mode: 'swing', vy: 3 }), 'fall');
    assert.equal(climbAnimState({ mode: 'wall' }), null);
    assert.equal(climbAnimState({ mode: 'fall' }), null);
  });

  test('a bound stops at the top anchor, as the rope does on foot', () => {
    const { tune, c, ctx } = ropedOn(PROFILE, inside('face', 0.3).s, { pushUp: 6, clipOnMove: false });
    const top = c.anchors[c.anchors.length - 1];
    pushOff(c, PROFILE, tune);
    for (let i = 0; i < 300 && c.mode === 'bound'; i += 1) {
      stepBound(c, {}, ctx);
      assert.ok(c.s <= top - 12 + 1e-9, 'never past the anchor');
    }
    assert.equal(c.mode, 'wall');
  });

  test('back on the rock from a swing, the body turns to the wall\'s angle with no snap', () => {
    const { tune, c, ctx } = ropedOn(PROFILE, inside('face', 0.5).s);
    for (let i = 0; i < 40; i += 1) stepWall(c, { up: true }, ctx);
    for (let i = 0; i < 40 && c.mode === 'wall'; i += 1) stepWall(c, { left: true }, ctx);
    assert.equal(c.mode, 'swing');
    let prev = c.rot;
    let touched = false;
    for (let i = 0; i < 900 && !touched; i += 1) {
      const ev = stepSwing(c, {}, ctx);
      if (ev.some((e) => e.type === 'touch')) {
        touched = true;
        assert.ok(Math.abs(c.rot - prev) * DEG < 8.5, `the touch keeps the angle (${(prev * DEG).toFixed(1)} -> ${(c.rot * DEG).toFixed(1)})`);
      }
      prev = c.rot;
    }
    assert.ok(touched, 'back on the rock');
    for (let i = 0; i < 40; i += 1) {
      stepWall(c, {}, ctx);
      assert.ok(Math.abs(c.rot - prev) * DEG <= CLIMB_TUNING.shared.maxTurnDeg + 1e-9, 'eased, a frame at a time');
      prev = c.rot;
    }
    const want = walkAngleAt(PROFILE, c.s, { leanDeg: tune.leanDeg, maxTiltDeg: tune.maxTiltDeg, blend: tune.cornerBlend });
    assert.ok(Math.abs(c.rot - want) * DEG < 0.5, 'on the wall\'s angle');
  });

  test('ending on flat ground, the body turns upright over a few frames, never in one', () => {
    const tune = tierTuning(climbTuning(), 'expert');
    const c = newClimber({ tier: 'expert', look: 'walk' });
    attach(c, PROFILE, inside('face', 0.2).s, tune);
    const onWall = c.rot;
    pushOff(c, PROFILE, tune);
    let landed = null;
    let prev = c.rot;
    for (let i = 0; i < 2000 && c.mode === 'fall'; i += 1) {
      for (const e of stepFall(c, {}, ctxFor(tune))) if (e.type === 'land') landed = e;
      assert.ok(Math.abs(c.rot - prev) * DEG < Math.abs(onWall) * DEG * 0.21 + 1e-9, 'eased in the air');
      prev = c.rot;
    }
    assert.ok(landed, 'landed');
    assert.equal(landed.rot, c.rot, 'the land keeps the angle it had');
    let rot = Math.abs(c.rot) > 0.05 ? c.rot : -0.6;
    let frames = 0;
    while (rot !== 0 && frames < 120) {
      const next = settleUpright(rot, 1);
      assert.ok(Math.abs(next) <= Math.abs(rot) && Math.abs(next - rot) <= Math.abs(rot) * 0.2 + 0.01, 'a fifth of the way a frame at most');
      rot = next;
      frames += 1;
    }
    assert.equal(rot, 0, 'upright');
    assert.ok(frames > 3 && frames < 40, `${frames} frames to upright`);
  });

  test('a free climber\'s lunge runs along the wall, hold to hold, rising at the street\'s gravity to the hold', () => {
    const tune = tierTuning(climbTuning(), 'expert');
    const c = newClimber({ tier: 'expert' });
    const ctx = ctxFor(tune, { dtMs: 1000 / 60 });
    const { s } = inside('face', 0.2);
    attach(c, PROFILE, s, tune, ctx.holds);
    const from = c.s;
    const ev = stepWall(c, { jump: true }, ctx);
    assert.equal(ev[0].type, 'lunge');
    const d = ev[0].to - from;
    const speeds = [];
    let frames = 0;
    let prevS = c.s;
    while (c.move && frames < 120) {
      stepWall(c, {}, ctx);
      frames += 1;
      speeds.push(c.s - prevS);
      prevS = c.s;
      // On the face, the climber's inset into the rock, every frame: nothing sideways off the wall.
      const hit = closestOnProfile(PROFILE, c.x, c.y);
      assert.ok(Math.abs(hit.side + tune.freeInset) < 1e-6, `on the face (${hit.side.toFixed(2)})`);
      assert.ok(Math.abs(c.rot) < 0.05, 'back to the camera, upright');
    }
    assert.equal(c.s, ev[0].to, 'caught the hold');
    assert.ok(Math.abs(frames - Math.sqrt((2 * d) / STREET_GRAVITY)) <= 1, `${frames} frames for ${d.toFixed(0)} px`);
    for (let i = 1; i < speeds.length - 1; i += 1) assert.ok(speeds[i] < speeds[i - 1] + 1e-9, 'slowing as it rises');
    assert.ok(speeds[speeds.length - 1] < 1.5, 'nearly still at the hold (the dead point)');
  });
});

describe('the lab street', () => {
  test('is a street the game can build: tall, narrow, floors, the wall at the start', () => {
    assert.deepEqual(assertStreetGeometry(STREET).signposts, 0);
    const b = climbLabBounds(DATA);
    assert.equal(b.r - b.l, DATA.width);
    assert.equal(b.b - b.t, DATA.height);
    const spawn = climbLabSpawn(DATA);
    assert.ok(spawn.x < PROFILE.points[0].x, 'starts left of the wall');
    assert.ok(floorBetween(FLOORS, spawn.x, spawn.y - 5, spawn.y + 5) != null, 'on the ground');
    const ids = climbLabPlatforms(DATA).map((p) => p.id);
    assert.ok(ids.includes('plat_ground') && ids.includes('plat_summit'));
    assert.ok(STREET.barriers.some((w) => w.id === 'wall_base'), 'runs into the wall');
    // Our art on the summit, Tiny Speck's CC0 alpine set and clouds for the rest.
    const decos = STREET.layers.flatMap((l) => l.decos);
    for (const d of decos.filter((x) => x.src)) assert.ok(existsSync(join(pub, d.src)), d.src);
    for (const d of decos.filter((x) => !x.src)) assert.ok(existsSync(join(pub, 'assets/decos/groddle', `${d.sprite}.webp`)), d.sprite);
  });

  test('the address asks for it on a solo page only', () => {
    assert.deepEqual(climbLabParams('?climblab=expert&climblook=walk'), { tier: 'expert', look: 'walk', at: '', panel: true });
    assert.equal(climbLabParams('?climblab=1').tier, 'novice');
    assert.equal(climbLabParams('?streetdemo=GA9Q9EQ5V4F33RE'), null);
    assert.equal(climbLabParams('?climblab=novice', { multiplayer: true }), null);
  });
});

describe('nothing in the world reaches the lab', () => {
  const tsid = CLIMB_LAB_TSID;
  test('no street file, no street index row, no hub, no signpost points to it', () => {
    const index = readFileSync(join(pub, 'assets/streets/index.json'), 'utf8');
    assert.ok(!index.includes(tsid));
    assert.ok(!existsSync(join(pub, 'assets/streets', `${tsid}.json`)));
    for (const f of readdirSync(join(pub, 'assets/streets'))) {
      if (!f.endsWith('.json')) continue;
      assert.ok(!readFileSync(join(pub, 'assets/streets', f), 'utf8').includes(tsid), f);
    }
    assert.deepEqual(STREET.signposts, []);
    assert.equal(STREET.hubId, 'lab');
    // No map or hub data names the lab.
    let hits = [];
    try {
      hits = execFileSync('git', ['grep', '--untracked', '-l', '-I', tsid, '--', 'public'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
    } catch (e) {
      if (e.status !== 1) throw e;
    }
    assert.ok(hits.length >= 1);
    assert.ok(hits.every((f) => /^public\/(assets\/lab\/|js\/climb-lab)/.test(f)), `only the lab's own files name it: ${hits.join(', ')}`);
  });

  test('it starts only from its own address, as a practice copy, never online', () => {
    const game = readFileSync(join(pub, 'game.js'), 'utf8');
    const starts = game.match(/startClimbLab\(/g) || [];
    assert.equal(starts.length, 1, 'one start');
    assert.match(game, /bootParams\.has\('climblab'\) \? await startClimbLab\(bootParams, \{ mode: GAME_MODE \}\)/);
    const practice = readFileSync(join(pub, 'js/practice-mode.js'), 'utf8');
    assert.match(practice, /const lab = params\.has\('climblab'\)/);
    assert.match(practice, /lab \? 'groddle-practice:lab:'/);
    // The online page strips its address before any module reads it.
    const online = readFileSync(join(pub, 'play/online/index.html'), 'utf8');
    assert.match(online, /strips location\.search/);
    // The feature does nothing off the lab street.
    const feature = readFileSync(join(pub, 'js/features/climb-lab-feature.js'), 'utf8');
    assert.match(feature, /engine\?\.streetTsid === CLIMB_LAB_TSID/);
  });
});

describe('the art pack', () => {
  test('every piece is built from its drawing (tools/climb-art/build.mjs --check) and listed as our own CC0 art', () => {
    execFileSync(process.execPath, [join(root, 'tools/climb-art/build.mjs'), '--check'], { cwd: root, stdio: 'pipe' });
    const built = JSON.parse(readFileSync(join(root, 'tools/climb-art/built.json'), 'utf8'));
    const ledger = JSON.parse(readFileSync(join(root, 'tools/provenance/made-sprites.json'), 'utf8')).sprites;
    for (const p of built.pieces) {
      const row = Object.values(ledger).find((r) => r.file === p.file);
      assert.ok(row, `${p.file}: provenance`);
      assert.equal(row.sha256, p.sha256);
      assert.equal(row.licence, 'own-work-CC0');
      assert.equal(row.experiment, true, 'off the Made for Groddle page while it is a lab');
    }
  });
});

describe('rest stops (the ledges, Austin 2026-12-17: "feel done")', () => {
  test('every ledge below the summit is one, bottom to top, named by its spot', () => {
    const stops = restStops(PROFILE);
    assert.deepEqual(stops.map((r) => r.name), ['ledge 1', 'ledge 2', 'ledge 3', 'ledge 4']);
    for (let i = 1; i < stops.length; i += 1) assert.ok(stops[i].y < stops[i - 1].y, 'higher each time');
    for (const r of stops) assert.equal(segmentAt(PROFILE, r.s).kind, 'ledge');
    assert.equal(restStopAt(PROFILE, inside('face').s), null, 'a face is no rest stop');
  });

  test('two are wide enough to stand on with a camp or a bench (ledge 2 and ledge 4)', () => {
    const wide = restStops(PROFILE).filter((r) => PROFILE.segs[r.seg].len > 140).map((r) => r.name);
    assert.deepEqual(wide, ['ledge 2', 'ledge 4']);
  });

  test('an unroped fall that passes the last rest stop lands on it; without one it goes on down', () => {
    const tune = tierTuning(CLIMB_TUNING, 'expert');
    const [stop] = restStops(PROFILE);
    const fall = (restStop) => {
      const c = newClimber({ tier: 'expert' });
      startFall(c, PROFILE, tune, { x: stop.x - 260, y: stop.y - 400, vx: 0, vy: 0 });
      let land = null;
      for (let i = 0; i < 2000 && c.mode === 'fall'; i += 1) {
        for (const e of stepFall(c, {}, ctxFor(tune, { restStop }))) if (e.type === 'land') land = e;
      }
      return { c, land };
    };
    const caught = fall(stop);
    assert.equal(caught.land?.rest, 'ledge 1');
    assert.equal(caught.c.y, stop.y);
    assert.equal(caught.c.x, stop.x);
    const free = fall(null);
    assert.ok(free.c.y > stop.y + 100, 'no rest stop: the fall goes past it');
  });
});

describe('the wall\'s look (Tiny Speck\'s al1 Mountaineering set)', () => {
  const featureSrc = readFileSync(join(pub, 'js/features/climb-lab-feature.js'), 'utf8');
  const decoFile = (d) => join(pub, d.src || `assets/decos/groddle/${d.sprite}.webp`);

  test('the rock, its edges, ledges and holds are Tiny Speck\'s decos, not our drawn stand-ins', () => {
    for (const name of [...featureSrc.matchAll(/'([a-z0-9_]+_al1)'/g)].map((m) => m[1])) {
      assert.ok(existsSync(join(pub, 'assets/decos/groddle', `${name}.webp`)), name);
    }
    assert.match(featureSrc, /cliff_face_mountaineering_01b_al1/);
    assert.match(featureSrc, /platform_horizontal_ledge_mountaineering_01b_al1/);
    assert.doesNotMatch(featureSrc, /rock_fill|rock_edge_|climb_holds/, 'the old drawn rock is gone');
  });

  test('the sky has no graph-paper cut-outs (k03_backgroundcloud drew a grid and sharp triangles)', () => {
    const sprites = STREET.layers.flatMap((l) => l.decos).map((d) => d.sprite);
    assert.equal(sprites.filter((x) => /^k03_backgroundcloud/.test(x)).length, 0);
  });

  test('landmarks by height: a camp under the cloud, a bench over it, icicles only in the snow', () => {
    const groundY = DATA.height + DATA.groundY;
    const snowFrom = DATA.cloudBand.to;
    const marks = climbLabLandmarks(PROFILE, { snowFrom, groundY });
    for (const m of marks) assert.ok(existsSync(decoFile(m)), m.sprite);
    const hOf = (m) => groundY - m.y;
    const one = (sprite) => marks.filter((m) => m.sprite === sprite);
    assert.equal(one('juju_grandma_tent_01a_al1').length, 1);
    assert.ok(hOf(one('juju_grandma_tent_01a_al1')[0]) < snowFrom);
    assert.equal(one('bench').length, 1);
    assert.ok(hOf(one('bench')[0]) >= snowFrom - 10);
    for (const m of marks.filter((x) => /^icicle_/.test(x.sprite))) assert.ok(hOf(m) >= snowFrom, 'icicles up high only');
    for (const m of marks.filter((x) => /^(draping_plant|mountain_flora)/.test(x.sprite))) assert.ok(hOf(m) < snowFrom, 'plants below the snow');
    // Every rest stop has something on it.
    for (const r of restStops(PROFILE)) {
      assert.ok(marks.some((m) => Math.abs(m.y - r.y) < 12 && Math.abs(m.x - r.x) < 120), `${r.name}: something stands on it`);
    }
  });
});

describe('pacing (Austin 2026-12-17: "it runs too slow")', () => {
  test('a novice climbs the whole wall in about a minute, faster tiers sooner', () => {
    const minutes = (tier) => {
      const t = tierTuning(CLIMB_TUNING, tier);
      let frames = 0;
      for (const seg of PROFILE.segs) frames += seg.len / (t.climbSpeed * (t.surface[seg.kind] ?? 1));
      const clips = t.roped ? Math.floor(PROFILE.length / t.pitch) * t.clipMs : 0;
      return (frames / 60 + (t.setupMs + clips) / 1000) / 60;
    };
    assert.ok(minutes('novice') < 1.4, `novice ${minutes('novice').toFixed(2)} min`);
    assert.ok(minutes('intermediate') < minutes('novice'));
  });
});
