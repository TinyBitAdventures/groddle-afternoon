/**
 * Report #987: "Was Beam Me Down always so difficult? It feels impossible." A tap of
 * Left or Right in the air sent the avatar hundreds of px sideways and kept it going until it landed,
 * so a beam (and its quoins) could not be steered into.
 *
 * Glitch's air control (glitch-client AvatarPhysicsHandler.as increaseVXAccel 312-316,
 * updateAvatarVelocities 350-420, boundAvatarVelocities 423-430; GSJS config_base.js
 * physics_configs.normal 59-77): while a key is held vx_accel_perc rises by vx_accel_add_in_air
 * 0.22 a second (0.3 on the floor) and each 17 ms step adds vx_max x vx_accel_perc to vx; with no
 * key the percentage goes back to 0 and a vx under friction_thresh 80 px/s goes to 0; friction_air
 * -0.22 works on vx all the time the avatar is in the air; vx is bounded at vx_max. A 120 ms tap
 * reaches about 30 px/s and stops dead on release; a long press reaches vx_max and keeps it.
 *
 * The remake added a flat 0.425 px a frame each frame (past the stop threshold in 3 frames, then
 * kept until landing), and game.js ran handleInput once per movement sub-step with no step size:
 * at 120 and 144 Hz steering and the ground's speed-up and slow-down were twice as fast.
 *
 * On integ094 (before the fix) the tap drifts 300+ px, the press is at full speed in 10 frames,
 * and 120 Hz drifts twice as far as 60 Hz. Run: node --test tests/report-987-air-control.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as step from '../public/js/avatar-step.js?v=3ace8bc7';
import { BEAM_ME_DOWN as S, beamAt, beamPhysics } from '../public/js/puzzle-scenes.js?v=ad2657a6';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { NORMAL_BUFF, WALK_MAX, frameSteps, stepAvatar } = step;

/**
 * The game's per-sub-step steering (game.js handleInput, then physics(step)). After the fix it is
 * avatar-step.js steerBody with the sub-step; before, game.js called steerX once per sub-step
 * with no step size, which is what this falls back to.
 */
const steer = step.steerBody
  ? (body, dir, buff, dt) => step.steerBody(body, dir, buff, dt)
  : (body, dir, buff) => { body.vx = step.steerX(body.vx, dir, body.onGround, buff); };

const beamBuff = (x, y) => ({ ...NORMAL_BUFF, ...beamPhysics(Boolean(beamAt(S, x, y))) });

/**
 * A fall down the first saucer's beam at `hz`, Right held for `heldMs` from the start. Returns the
 * px drifted sideways, vx (px/s) the first tick after release, and vx at each tick.
 */
function beamFall(hz, heldMs) {
  const s0 = S.saucers[0];
  const body = { x: s0.x, y: s0.y + 60, vx: 0, vy: 0, onGround: false };
  const x0 = body.x;
  const heldTicks = Math.round((heldMs * hz) / 1000);
  let vxAfterRelease = null;
  const trace = [];
  for (let tick = 0; tick < hz * 40 && !body.onGround; tick += 1) {
    const dir = tick < heldTicks ? 1 : 0;
    for (const dt of frameSteps(60 / hz)) {
      const buff = beamBuff(body.x, body.y);
      steer(body, dir, buff, dt);
      stepAvatar(body, { dt, buff, platforms: [], worldW: 100000, worldL: -100000, ground: () => S.floorY });
    }
    if (tick === heldTicks) vxAfterRelease = body.vx * 60;
    trace.push(body.vx * 60);
  }
  return { drift: body.x - x0, vxAfterRelease, trace };
}

/** Glitch's loop at its 17 ms steps (60 a second), written from the .as, vx_max in px/s. */
function glitchCurve(frames, vxMax, { add = 0.22, frictionAir = -0.22 } = {}) {
  let vx = 0;
  let perc = 0;
  const out = [];
  for (let f = 0; f < frames; f += 1) {
    perc = Math.min(1, perc + add / 60);
    vx += vxMax * perc;
    vx += -vx * frictionAir / 60;
    vx = Math.min(vx, vxMax);
    out.push(vx);
  }
  return out;
}

describe('#987 Glitch air control', () => {
  it('a 120 ms tap in the air drifts a few px and stops dead on release', () => {
    const r = beamFall(60, 120);
    assert.ok(Math.abs(r.drift) <= 5, `120 ms tap drifted ${r.drift.toFixed(1)} px (Glitch: about 2)`);
    assert.equal(r.vxAfterRelease, 0, 'vx under friction_thresh goes to 0 the step the key is let go');
  });

  it('a 600 ms press follows Glitch\'s speed curve (vx_max x a percentage rising 0.22 a second)', () => {
    const bp = beamPhysics(true);
    const r = beamFall(60, 600);
    const vxMax = WALK_MAX * bp.speed * 60;
    // #1641: Beam Me Down adds positive airDrag + tuned airAccel inside beams to stop runaway drift.
    const want = glitchCurve(36, vxMax, { add: 0.22 * (bp.airAccel ?? 1), frictionAir: bp.airDrag > 0 ? bp.airDrag : -0.22 });
    for (const f of [6, 12, 18, 24, 30, 35]) {
      const got = r.trace[f];
      assert.ok(Math.abs(got - want[f]) <= Math.max(1, want[f] * 0.02), `frame ${f + 1}: vx ${got.toFixed(1)} px/s, expected ${want[f].toFixed(1)}`);
    }
    assert.ok(r.trace[10] < vxMax * 0.4, 'not at full speed after 10 frames');
    assert.ok(Math.abs(r.trace[35] - vxMax) < 1e-6, 'at vx_max by 600 ms');
    // A long press keeps its speed immediately after release (over friction_thresh), then damps smoothly.
    assert.ok(r.vxAfterRelease > 80, `kept ${r.vxAfterRelease}`);
    // Normal street air (no beam override) still matches Glitch's exact -0.22 friction_air curve.
    const normalVxMax = WALK_MAX * 60;
    const normalWant = glitchCurve(36, normalVxMax);
    const normalBody = { x: 0, y: 0, vx: 0, vy: 0, onGround: false };
    for (let f = 0; f < 36; f += 1) {
      steer(normalBody, 1, NORMAL_BUFF, 1);
      if ([6, 12, 18, 24, 30, 35].includes(f)) {
        const got = normalBody.vx * 60;
        assert.ok(Math.abs(got - normalWant[f]) <= Math.max(1, normalWant[f] * 0.02), `normal frame ${f + 1}: ${got.toFixed(1)} vs ${normalWant[f].toFixed(1)}`);
      }
    }
  });

  it('drifts the same at 60, 120 and 144 Hz (steering scales with the movement sub-step)', () => {
    for (const ms of [120, 300, 600]) {
      const base = beamFall(60, ms).drift;
      for (const hz of [120, 144]) {
        const d = beamFall(hz, ms).drift;
        const tol = Math.max(2, Math.abs(base) * 0.03);
        assert.ok(Math.abs(d - base) <= tol, `${ms} ms press: ${hz} Hz drifted ${d.toFixed(1)} px, 60 Hz ${base.toFixed(1)}`);
      }
    }
  });

  it('the ground speeds up and slows down at the same pace at 60, 120 and 144 Hz', () => {
    // 250 ms of Right from a standstill, then let go: the walk's first 83 ms, and the slide after
    // (tick counts that are whole at all three rates).
    const walk = (hz) => {
      const body = { x: 0, y: 0, vx: 0, vy: 0, onGround: true };
      let early = 0;
      let atRelease = 0;
      for (let tick = 0; tick < hz; tick += 1) {
        const dir = tick < hz / 4 ? 1 : 0;
        for (const dt of frameSteps(60 / hz)) {
          steer(body, dir, NORMAL_BUFF, dt);
          body.x += body.vx * dt;
        }
        if (tick + 1 === hz / 12) early = body.x;
        if (tick + 1 === hz / 4) atRelease = body.x;
      }
      return { early, slide: body.x - atRelease };
    };
    const base = walk(60);
    for (const hz of [120, 144]) {
      const d = walk(hz);
      assert.ok(Math.abs(d.early - base.early) <= 1, `${hz} Hz: ${d.early.toFixed(1)} px in 83 ms, 60 Hz ${base.early.toFixed(1)}`);
      assert.ok(Math.abs(d.slide - base.slide) <= 1.5, `${hz} Hz: slid ${d.slide.toFixed(1)} px, 60 Hz ${base.slide.toFixed(1)}`);
    }
  });

  it('game.js steers with each movement sub-step', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /run\('input', \(\) => handleInput\(step\)\)/);
    assert.match(game, /function handleInput\(dt = 1\)/);
    assert.match(game, /steerBody\(player, dir, movementBuff, dt\)/);
  });

  it('a street\'s own physics still applies: friction_air drags, add_in_air scales the build-up', () => {
    // A water street (friction_air 0.745 > 0): no growth, a drag.
    const wet = { ...NORMAL_BUFF, airDrag: 0.745, airFriction: 0.745 };
    const b = { vx: 3, vy: 0, onGround: false };
    steer(b, 0, wet, 1);
    assert.ok(b.vx < 3 && b.vx > 2.9, `dragged to ${b.vx}`);
    // Half the add_in_air: half the speed after the same press.
    const slow = { vx: 0, onGround: false };
    const fast = { vx: 0, onGround: false };
    for (let f = 0; f < 10; f += 1) {
      steer(slow, 1, { ...NORMAL_BUFF, airAccel: 0.5, airFriction: 0 }, 1);
      steer(fast, 1, { ...NORMAL_BUFF, airFriction: 0 }, 1);
    }
    assert.ok(Math.abs(slow.vx / fast.vx - 0.5) < 1e-9, `${slow.vx} vs ${fast.vx}`);
  });
});
