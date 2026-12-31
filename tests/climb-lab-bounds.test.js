/**
 * Climb Lab bounding (Austin 2026-12-18: "novice level feels too boring. Can we make it faster, maybe
 * jumping helps speed it up"): anchors that go in on the move, Space with Up or Down held bounding along
 * the wall, a chain for a press timed to the touch, the walk's speed-up, and the lab's quoins (a tally
 * only, never paid into a save).
 */
import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  attach,
  buildProfile,
  CLIMB_TUNING,
  climbQuoins,
  climbTuning,
  newClimber,
  pushOff,
  quoinInReach,
  quoinPoint,
  rampFactor,
  segmentAt,
  stepBound,
  stepWall,
  tierTuning,
} from '../public/js/climb-lab.js?v=90d82746';

const ROOT = join(import.meta.dirname, '..');
const PROFILE = buildProfile(JSON.parse(readFileSync(join(ROOT, 'public/assets/lab/climb-lab.json'), 'utf8')));

function inside(kind, at = 0.5) {
  const seg = PROFILE.segs.find((s) => s.kind === kind && s.len > 150);
  return seg.s0 + seg.len * at;
}

function ropedAt(s, extra = {}, tier = 'novice') {
  const tune = { ...tierTuning(climbTuning(), tier), ...extra };
  const c = newClimber({ tier });
  c.ropedUp = true;
  const ctx = { profile: PROFILE, tune, dt: 1, dtMs: 1000 / 60, holds: [], floorBetween: () => null };
  attach(c, PROFILE, s, tune);
  return { tune, c, ctx };
}

/** Step the climber one frame, whatever mode it is in. */
function step(c, input, ctx) {
  return c.mode === 'bound' ? stepBound(c, input, ctx) : stepWall(c, input, ctx);
}

/** Bound until the climber is back on the rock; `pressAt(c)` says when to press Space in the air. */
function flight(c, ctx, { up = true, pressAt = () => false } = {}) {
  const events = [];
  for (let i = 0; i < 200 && c.mode === 'bound'; i += 1) {
    const ev = stepBound(c, { up, jump: pressAt(c) }, ctx);
    events.push(...ev);
    if (ev.some((e) => e.type === 'touch')) break;
  }
  return events;
}

describe('anchors on the move', () => {
  test('the roped tiers fix each anchor as they pass it, with no stop', () => {
    assert.equal(CLIMB_TUNING.novice.clipOnMove, true);
    assert.equal(CLIMB_TUNING.intermediate.clipOnMove, true);
    const { c, ctx } = ropedAt(inside('face', 0.1));
    const anchors0 = c.anchors.length;
    let prev = c.s;
    const types = [];
    for (let i = 0; i < 400; i += 1) {
      const ev = stepWall(c, { up: true }, ctx);
      types.push(...ev.map((e) => e.type));
      if (c.s >= PROFILE.length - 1) break;
      assert.ok(c.s > prev, `moving every frame (${prev.toFixed(1)} -> ${c.s.toFixed(1)})`);
      assert.equal(c.clip, null);
      assert.ok(c.anchors[c.anchors.length - 1] > c.s, 'the rope always runs to an anchor above');
      prev = c.s;
    }
    assert.ok(!types.includes('clip'));
    assert.ok(c.anchors.length > anchors0 + 1);
  });

  test('a bound past an anchor fixes the next one in the air', () => {
    const { c, ctx, tune } = ropedAt(inside('face', 0.1));
    const before = c.anchors.length;
    for (let n = 0; n < 6; n += 1) {
      pushOff(c, PROFILE, tune, 1);
      flight(c, ctx);
    }
    assert.ok(c.anchors.length > before);
    assert.ok(c.anchors[c.anchors.length - 1] > c.s);
  });
});

describe('bounding', () => {
  test('Space with Up held bounds up the wall; Space alone is still the push-off', () => {
    const s = inside('face', 0.2);
    const { c, ctx } = ropedAt(s);
    stepWall(c, { up: true, jump: true }, ctx);
    assert.equal(c.mode, 'bound');
    assert.equal(c.boundDir, 1);
    const ev = flight(c, ctx);
    assert.ok(ev.some((e) => e.type === 'touch'));
    assert.equal(c.mode, 'wall');
    assert.ok(c.s - s > 120, `a bound goes ${(c.s - s).toFixed(0)} px up`);

    const plain = ropedAt(s);
    stepWall(plain.c, { jump: true }, plain.ctx);
    assert.equal(plain.c.mode, 'bound');
    assert.equal(plain.c.boundDir, 0);
    assert.ok(Math.abs(plain.c.vs - plain.tune.pushUp) < 1e-9);
  });

  test('Space with Down held bounds down the wall', () => {
    const s = inside('face', 0.8);
    const { c, ctx } = ropedAt(s);
    stepWall(c, { down: true, jump: true }, ctx);
    assert.equal(c.boundDir, -1);
    flight(c, ctx, { up: false });
    assert.ok(c.s < s - 100);
  });

  test('Space as you come back to the rock chains the next bound, further each time up to chainMax', () => {
    const { c, ctx, tune } = ropedAt(inside('face', 0.05));
    stepWall(c, { up: true, jump: true }, ctx);
    const reach = [];
    let from = c.s;
    for (let n = 0; n < tune.chainMax + 2; n += 1) {
      // Press with the touch a few frames off (coming back in, under 6 px from the rock).
      const ev = flight(c, ctx, { pressAt: (k) => k.vh < 0 && k.h < 6 });
      assert.ok(ev.some((e) => e.type === 'chain'), `bound ${n + 2} chained`);
      assert.equal(c.mode, 'bound', 'straight on into the next bound');
      reach.push(c.s - from);
      from = c.s;
    }
    assert.equal(c.chain, tune.chainMax);
    assert.ok(reach[reach.length - 1] > reach[0] * 1.3, `the chain goes further (${reach.map((r) => r.toFixed(0)).join(', ')})`);
  });

  test('a press just after the touch chains too; a late one does not', () => {
    const { c, ctx, tune } = ropedAt(inside('face', 0.05));
    stepWall(c, { up: true, jump: true }, ctx);
    flight(c, ctx);
    assert.equal(c.mode, 'wall');
    stepWall(c, { up: true }, ctx);
    const ev = stepWall(c, { up: true, jump: true }, ctx);
    assert.ok(ev.some((e) => e.type === 'chain'));
    assert.equal(c.chain, 1);

    flight(c, ctx);
    const frames = Math.ceil((tune.chainLateMs / (1000 / 60))) + 2;
    const late = [];
    for (let i = 0; i < frames; i += 1) late.push(...stepWall(c, { up: true }, ctx));
    assert.ok(late.some((e) => e.type === 'chainEnd' && e.why === 'late'));
    stepWall(c, { up: true, jump: true }, ctx);
    assert.equal(c.chain, 0);
  });

  test('pressing on the way out fumbles the chain, so mashing Space never chains', () => {
    const { c, ctx } = ropedAt(inside('face', 0.05));
    stepWall(c, { up: true, jump: true }, ctx);
    flight(c, ctx, { pressAt: (k) => k.vh < 0 && k.h < 6 });
    assert.equal(c.chain, 1);
    const ev = flight(c, ctx, { pressAt: () => true });
    assert.ok(ev.some((e) => e.type === 'chainEnd' && e.why === 'fumble'));
    assert.equal(c.chain, 0);
    assert.equal(c.mode, 'wall');
  });

  test('the expert (no rope) has no bound: Space with Up is still a jump off the rock', () => {
    const tune = tierTuning(climbTuning(), 'expert');
    const c = newClimber({ tier: 'expert', look: 'walk' });
    attach(c, PROFILE, inside('face', 0.5), tune);
    pushOff(c, PROFILE, tune, 1);
    assert.equal(c.mode, 'fall');
  });
});

describe('the walk speeds up', () => {
  test('rampFactor is 1 until rampDelayMs, then builds to rampMax', () => {
    const t = tierTuning(climbTuning(), 'novice');
    assert.equal(rampFactor(t, 0), 1);
    assert.equal(rampFactor(t, t.rampDelayMs), 1);
    assert.ok(rampFactor(t, t.rampDelayMs + t.rampMs / 2) > 1);
    assert.equal(rampFactor(t, t.rampDelayMs + t.rampMs + 1000), t.rampMax);
  });

  test('holding Up on a face speeds up; stopping starts it again', () => {
    const { c, ctx, tune } = ropedAt(inside('face', 0.05));
    let s0 = c.s;
    stepWall(c, { up: true }, ctx);
    const first = c.s - s0;
    for (let i = 0; i < 90; i += 1) stepWall(c, { up: true }, ctx);
    s0 = c.s;
    stepWall(c, { up: true }, ctx);
    assert.ok(c.s - s0 > first * 1.2, 'faster after a moment');
    stepWall(c, {}, ctx);
    s0 = c.s;
    const kind = segmentAt(PROFILE, c.s).kind;
    stepWall(c, { up: true }, ctx);
    assert.ok(Math.abs(c.s - s0 - tune.climbSpeed * tune.surface[kind]) < 1e-6, 'back to the tier speed');
  });
});

describe('pace', () => {
  function climb(policy) {
    const { c, ctx } = ropedAt(0);
    let f = 0;
    for (; f < 60 * 300 && c.s < PROFILE.length - 1; f += 1) {
      const ev = step(c, policy(c), ctx);
      if (ev.some((e) => e.type === 'top')) break;
    }
    return f / 60;
  }
  test('holding Up climbs the novice wall in under 50 s; timed bounds in under half that', () => {
    const walk = climb(() => ({ up: true }));
    const bounds = climb((c) => ({ up: true, jump: c.mode === 'wall' || (c.vh < 0 && c.h < 8) }));
    const mash = climb((c) => ({ up: true, jump: true }));
    assert.ok(walk < 50, `walk ${walk.toFixed(1)} s`);
    assert.ok(bounds < walk / 2, `bounds ${bounds.toFixed(1)} s`);
    assert.ok(mash > bounds * 1.3, `mashing ${mash.toFixed(1)} s is slower than timing`);
  });
});

describe('the lab\'s quoins', () => {
  const tune = tierTuning(climbTuning(), 'novice');
  const quoins = climbQuoins(PROFILE, tune.quoins);

  test('spread up the wall, every other one out from the rock', () => {
    assert.equal(quoins.length, tune.quoins);
    assert.ok(quoins[0].s > 100 && quoins[quoins.length - 1].s < PROFILE.length);
    assert.equal(quoins.filter((q) => q.out).length, tune.quoins / 2);
    for (const q of quoins) assert.ok(q.out ? q.h >= 120 : q.h < tune.quoinBodyH);
  });

  test('a walking climber takes the ones on the line; an out one needs a bound', () => {
    const line = quoins.find((q) => !q.out);
    const far = quoins.find((q) => q.out && q.h === 120);
    const c = newClimber({ tier: 'novice' });
    c.mode = 'wall';
    c.s = line.s;
    assert.ok(quoinInReach(c, line, tune));
    c.s = far.s;
    assert.ok(!quoinInReach(c, far, tune));
    c.mode = 'bound';
    c.h = 40;
    assert.ok(quoinInReach(c, far, tune));
    c.mode = 'off';
    assert.ok(!quoinInReach(c, far, tune));
  });

  test('#1793: swinging or falling through an out-from-wall quoin collects it with any part of the body', () => {
    const far = quoins.find((q) => q.out && q.h === 120);
    const qp = quoinPoint(PROFILE, far);
    const c = newClimber({ tier: 'novice' });

    // Feet right at the quoin while swinging.
    c.mode = 'swing';
    c.x = qp.x;
    c.y = qp.y;
    c.rot = 0;
    assert.ok(quoinInReach(c, far, tune, { point: qp }), 'feet pass through quoin on swing');

    // Head passes through quoin while hanging upright (feet are bodyH below quoin).
    c.x = qp.x;
    c.y = qp.y + tune.quoinBodyH - 6;
    assert.ok(quoinInReach(c, far, tune, { point: qp }), 'head passes through quoin on swing');

    // Torso passes through quoin while swung out at 45 degrees.
    const angle = Math.PI / 4;
    const mid = tune.quoinBodyH * 0.5;
    c.x = qp.x - Math.sin(angle) * mid;
    c.y = qp.y + Math.cos(angle) * mid;
    c.rot = angle;
    assert.ok(quoinInReach(c, far, tune, { profile: PROFILE, rotation: angle }), 'angled torso collects quoin on swing');

    // Falling past an out quoin also collects it.
    c.mode = 'fall';
    c.x = qp.x + tune.quoinHalfW - 4;
    c.y = qp.y + 30;
    c.rot = 0;
    assert.ok(quoinInReach(c, far, tune, { point: qp }), 'falling through quoin collects it');

    // Out of reach while swinging does not collect it.
    c.mode = 'swing';
    c.x = qp.x - 120;
    c.y = qp.y;
    assert.ok(!quoinInReach(c, far, tune, { point: qp }), 'far away on swing does not collect');
  });

  test('a quoin pays nothing: the feature only counts it', () => {
    const src = readFileSync(join(ROOT, 'public/js/features/climb-lab-feature.js'), 'utf8');
    const body = src.slice(src.indexOf('function tickQuoins'), src.indexOf('/** A little dust'));
    assert.ok(body.length > 100);
    for (const pay of ['collectQuoin', 'addItem', 'gainMetabolic', 'grantMoodXp', 'creditQuoinStat', 'currants', 'save']) {
      assert.ok(!body.includes(pay), `tickQuoins never calls ${pay}`);
    }
  });
});

describe('the summit', () => {
  test('is no rest stop, on the wall or off it, so a fall off the top is not caught back onto it', async () => {
    const { restStopAt, restStops } = await import('../public/js/climb-lab.js?v=90d82746');
    const last = PROFILE.segs[PROFILE.segs.length - 1];
    assert.equal(last.kind, 'ledge');
    assert.equal(restStopAt(PROFILE, last.s0 + last.len / 2), null);
    assert.ok(restStops(PROFILE).every((r) => r.seg !== last.i));
    const below = PROFILE.segs.filter((g) => g.kind === 'ledge' && g.i < last.i).pop();
    assert.ok(restStopAt(PROFILE, below.s0 + 1), 'the ledges below still are');
  });
});

describe('walking off the summit', () => {
  test('no barrier stands at the summit ledge\'s end; every lower ledge keeps the face rising from its end', async () => {
    const { climbLabBarriers } = await import('../public/js/climb-lab-street.js?v=31f25864');
    const data = JSON.parse(readFileSync(join(ROOT, 'public/assets/lab/climb-lab.json'), 'utf8'));
    const ids = climbLabBarriers(data, PROFILE).map((b) => b.id);
    const last = PROFILE.segs[PROFILE.segs.length - 1];
    assert.ok(!ids.includes(`wall_ledge_${last.i}`));
    for (const g of PROFILE.segs.filter((x) => x.kind === 'ledge' && x.i !== last.i)) assert.ok(ids.includes(`wall_ledge_${g.i}`));
  });
});

describe('bounds across corners (Austin 2026-12-18: "a few angles of rocks still look odd when jumping off")', () => {
  test('a corner\'s side is its own: open air just past a corner is outside, rock just behind it inside', async () => {
    const { closestOnProfile } = await import('../public/js/climb-lab.js?v=90d82746');
    for (let i = 1; i < PROFILE.segs.length; i += 1) {
      const a = PROFILE.segs[i - 1];
      const b = PROFILE.segs[i];
      const k = Math.hypot(a.nx + b.nx, a.ny + b.ny);
      if (k < 0.2) continue;
      const nx = (a.nx + b.nx) / k;
      const ny = (a.ny + b.ny) / k;
      assert.ok(closestOnProfile(PROFILE, b.ax + nx * 40, b.ay + ny * 40).side > 0, `corner ${i}: out`);
      assert.ok(closestOnProfile(PROFILE, b.ax - nx * 6, b.ay - ny * 6).side < 0, `corner ${i}: in`);
    }
  });

  for (const dir of [1, -1]) {
    test(`chained bounds ${dir > 0 ? 'up' : 'down'} the whole wall never jump a frame or pass into the rock`, async () => {
      const { closestOnProfile } = await import('../public/js/climb-lab.js?v=90d82746');
      const { c, ctx } = ropedAt(dir > 0 ? 0 : PROFILE.length - 10);
      const key = dir > 0 ? 'up' : 'down';
      let px = c.x;
      let py = c.y;
      let worst = 0;
      for (let f = 0; f < 6000 && (dir > 0 ? c.s < PROFILE.length - 2 : c.s > 5); f += 1) {
        step(c, { [key]: true, jump: c.mode === 'wall' || (c.vh < 0 && c.h < 8) }, ctx);
        worst = Math.max(worst, Math.hypot(c.x - px, c.y - py));
        assert.ok(closestOnProfile(PROFILE, c.x, c.y).side > -2, `inside the rock at s ${c.s.toFixed(0)}`);
        px = c.x;
        py = c.y;
      }
      assert.ok(worst < 24, `largest step ${worst.toFixed(1)} px`);
    });
  }
});

describe('off the top on the rope (Austin 2026-12-18: jump off normally, the rope running out as you fall, then swinging you back)', () => {
  const top = () => PROFILE.points[PROFILE.points.length - 1];
  function offTop({ x, vx, vy }) {
    const tune = tierTuning(climbTuning(), 'novice');
    const t = top();
    const floorBetween = (fx, y0, y1) => (fx >= t.x - 30 && y0 <= t.y && y1 >= t.y ? t.y : null);
    const ctx = { profile: PROFILE, tune, dt: 1, dtMs: 1000 / 60, holds: [], floorBetween };
    const c = newClimber({ tier: 'novice' });
    Object.assign(c, { ropedUp: true, anchors: [], topTie: PROFILE.length, mode: 'fall', x, y: t.y, vx, vy });
    const seen = { apex: 0, ropeAt: null, ropeY: null, maxRope: 0 };
    return { c, ctx, tune, seen };
  }

  test('a jump off the top flies free, the rope comes on below the lip, runs out, then swings you onto the rock', async () => {
    const { stepFall, stepSwing } = await import('../public/js/climb-lab.js?v=90d82746');
    const { c, ctx, tune, seen } = offTop({ x: top().x - 20, vx: -4.4, vy: -9.5 });
    for (let f = 0; f < 900 && (c.mode === 'fall' || c.mode === 'swing'); f += 1) {
      (c.mode === 'fall' ? stepFall : stepSwing)(c, {}, ctx);
      seen.apex = Math.max(seen.apex, top().y - c.y);
      if (c.mode === 'swing' && seen.ropeAt == null) { seen.ropeAt = f; seen.ropeY = c.y; }
      if (c.mode === 'swing') seen.maxRope = Math.max(seen.maxRope, c.ropeLen);
    }
    assert.ok(seen.apex > 100, `a full jump (${seen.apex.toFixed(0)} px up)`);
    assert.ok(seen.ropeY > top().y, 'no rope on you until you drop below the top');
    assert.ok(seen.maxRope >= tune.topPayout - 1, `the rope ran out (${seen.maxRope.toFixed(0)} px)`);
    assert.equal(c.mode, 'wall', 'back on the rock');
    assert.ok(c.s > PROFILE.length - 400);
  });

  test('a walk off the edge: the rope runs out at once and swings you back', async () => {
    const { stepFall, stepSwing } = await import('../public/js/climb-lab.js?v=90d82746');
    const { c, ctx } = offTop({ x: top().x - 34, vx: -3, vy: 0 });
    for (let f = 0; f < 900 && (c.mode === 'fall' || c.mode === 'swing'); f += 1) (c.mode === 'fall' ? stepFall : stepSwing)(c, {}, ctx);
    assert.equal(c.mode, 'wall');
    assert.equal(c.topTie, null, 'the tie is used up on the rock');
  });

  test('a jump in place on the summit lands back on it with no rope', async () => {
    const { stepFall } = await import('../public/js/climb-lab.js?v=90d82746');
    const { c, ctx } = offTop({ x: top().x + 26, vx: 0, vy: -9.5 });
    for (let f = 0; f < 300 && c.mode === 'fall'; f += 1) stepFall(c, {}, ctx);
    assert.equal(c.mode, 'off');
    assert.equal(c.anchors.length, 0);
    assert.equal(c.topTie, PROFILE.length, 'still tied for the next jump');
  });

  test('the feature ties a roped climber to the top with nothing clipped', () => {
    const src = readFileSync(join(ROOT, 'public/js/features/climb-lab-feature.js'), 'utf8');
    assert.match(src, /c\.anchors = \[\];\n  c\.topTie = where === 'top' && tune\(\)\.roped && c\.ropedUp \? st\.profile\.length : null;/);
  });
});

describe('an even chain (Austin 2026-12-18: "odd speedup/slowdown when going to a chain of jumps")', () => {
  function climb(press) {
    const { c, ctx } = ropedAt(0);
    let px = c.x;
    let py = c.y;
    let onWall = 0;
    let pressed = false;
    const v = [];
    for (let f = 0; f < 20000 && c.s < PROFILE.length - 5; f += 1) {
      onWall = c.mode === 'wall' ? onWall + 1 : 0;
      let jump;
      if (press === 'early') {
        jump = c.mode === 'wall' || (c.mode === 'bound' && c.vh < 0 && c.h < 14 && !pressed);
        if (c.mode !== 'bound' || c.vh > 0) pressed = false;
        if (jump && c.mode === 'bound') pressed = true;
      } else jump = c.mode === 'wall' && (onWall >= press || (c.chain === 0 && !c.chainOpen));
      // Over the top the feature takes over (summitVault): the rules stop there.
      if (step(c, { up: true, jump }, ctx).some((e) => e.type === 'top')) break;
      v.push(Math.hypot(c.x - px, c.y - py));
      px = c.x;
      py = c.y;
    }
    let dips = 0;
    for (let i = 4; i < v.length; i += 1) {
      const m = (v[i - 1] + v[i - 2] + v[i - 3] + v[i - 4]) / 4;
      if (m >= 2 && v[i] / m < 0.35) dips += 1;
    }
    return { dips, max: Math.max(...v), stills: v.filter((x, i) => i > 0 && x < 0.05 && v[i - 1] > 2).length };
  }

  test('pressed just before each touch: the body\'s speed stays even, corners included', () => {
    const r = climb('early');
    assert.ok(r.dips <= 3, `${r.dips} sudden slowdowns`);
    assert.ok(r.max < 16, `largest step ${r.max.toFixed(1)} px`);
  });

  for (const late of [3, 7]) {
    test(`pressed ${late} frames after the touch: the landing runs on into the next bound, never a stand`, () => {
      const r = climb(late);
      assert.equal(r.stills, 0, 'no frame standing still');
      assert.ok(r.dips <= 3, `${r.dips} sudden slowdowns`);
    });
  }

  test('the landing\'s run fades to the walk, and only while the same way is held', () => {
    const { c, ctx, tune } = ropedAt(400);
    pushOff(c, PROFILE, tune, 1);
    flight(c, ctx);
    assert.equal(c.mode, 'wall');
    assert.ok(c.carry > tune.climbSpeed, `carried ${c.carry.toFixed(2)}`);
    const s0 = c.s;
    stepWall(c, { up: true }, ctx);
    assert.ok(c.s - s0 > tune.climbSpeed * 1.5, 'runs on');
    for (let i = 0; i < 60; i += 1) stepWall(c, { up: true }, ctx);
    assert.equal(c.carry, 0, 'faded');
    pushOff(c, PROFILE, tune, 1);
    flight(c, ctx);
    stepWall(c, {}, ctx);
    assert.equal(c.carry, 0, 'let go of Up: no run');
  });
});

describe('the summit\'s right end (Austin 2026-12-18: "If I jump from the right most point it teleports me back to the ledge")', () => {
  test('above the summit past the top of the wall is open air, the cliff below it still rock', async () => {
    const { closestOnProfile } = await import('../public/js/climb-lab.js?v=90d82746');
    const top = PROFILE.points[PROFILE.points.length - 1];
    for (const dx of [20, 80, 156, 300]) {
      assert.ok(closestOnProfile(PROFILE, top.x + dx, top.y - 6).side >= 0, `${dx} px along, just above`);
      assert.ok(closestOnProfile(PROFILE, top.x + dx, top.y - 120).side >= 0, `${dx} px along, a jump up`);
    }
    assert.ok(closestOnProfile(PROFILE, top.x + 40, top.y + 60).side < 0, 'inside the cliff under the summit');
  });

  test('a jump straight up from the summit\'s far end comes down where it went up', async () => {
    const { stepFall } = await import('../public/js/climb-lab.js?v=90d82746');
    const tune = tierTuning(climbTuning(), 'novice');
    const top = PROFILE.points[PROFILE.points.length - 1];
    const floorBetween = (fx, y0, y1) => (fx >= top.x - 30 && y0 <= top.y && y1 >= top.y ? top.y : null);
    const ctx = { profile: PROFILE, tune, dt: 1, dtMs: 1000 / 60, holds: [], floorBetween };
    const c = newClimber({ tier: 'novice' });
    Object.assign(c, { ropedUp: true, anchors: [], topTie: PROFILE.length, mode: 'fall', x: top.x + 156, y: top.y, vx: 0, vy: -9.5 });
    for (let f = 0; f < 300 && c.mode === 'fall'; f += 1) {
      stepFall(c, {}, ctx);
      assert.ok(Math.abs(c.x - (top.x + 156)) < 1, `no jump sideways (x ${c.x.toFixed(0)})`);
    }
    assert.equal(c.mode, 'off');
  });
});

describe('a chained bound over the top (playtest 2026-12-18: bounced off the lip forever)', () => {
  test('reaching the top of the wall in a bound ends the climb with a hop in over the summit', async () => {
    const { summitVault } = await import('../public/js/climb-lab.js?v=90d82746');
    const { c, ctx, tune } = ropedAt(PROFILE.length - 60);
    c.anchors = [PROFILE.length];
    pushOff(c, PROFILE, tune, 1);
    let top = null;
    for (let f = 0; f < 200 && !top; f += 1) top = stepBound(c, { up: true }, ctx).find((e) => e.type === 'top') || null;
    assert.ok(top, 'the top is reached');
    assert.equal(c.s, PROFILE.length);
    const end = PROFILE.segs[PROFILE.segs.length - 1];
    assert.ok(top.vault.vy < 0, 'a hop up');
    assert.equal(Math.sign(top.vault.vx), -Math.sign(end.nx), 'in over the summit, away from the open air');
    const far = summitVault({ h: 95 }, PROFILE);
    assert.ok(Math.abs(far.vx) > Math.abs(summitVault({ h: 0 }, PROFILE).vx), 'further out, a longer hop in');
  });

  test('the chain pops only when it rises', () => {
    const { c, ctx, tune } = ropedAt(400);
    const ups = [];
    for (let n = 0; n < 8; n += 1) {
      pushOff(c, PROFILE, tune, 1);
      const ev = flight(c, ctx, { pressAt: (cc) => cc.vh < 0 && cc.h < 12 });
      for (const e of ev) if (e.type === 'chain') ups.push(e.up);
      if (c.mode === 'wall') break;
    }
    assert.ok(ups.includes(true));
    assert.ok(ups.includes(false), 'at the top of the chain a further bound does not rise');
    const firstFalse = ups.indexOf(false);
    assert.ok(ups.slice(firstFalse).every((u) => u === false));
  });

  test('the feature times a bound over the top as a climb and pops only on a rise', () => {
    const src = readFileSync(join(ROOT, 'public/js/features/climb-lab-feature.js'), 'utf8');
    const vault = src.slice(src.indexOf('function vaultOntoSummit'), src.indexOf('function ropeUpNow'));
    assert.match(vault, /stepOff\(engine, 'top'\);/);
    assert.match(src, /if \(ev\.up !== false\) chainPop\(engine, ev\.chain \+ 1\);/);
  });
});
