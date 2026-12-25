/**
 * #1640 & #1641 (flask) — Root R21/R44/R16:
 * - #1640: `handleParadiseSlideInput` and `handleParadiseFlightInput` ignored `dt`, running 2x fast
 *   at 120 Hz; `paradise-courses.js` linear response terms and active-steering dead-zone also varied
 *   across refresh rates.
 * - #1641: `beamPhysics(true)` left `airDrag` unset so `avatar-step.js` fell back to negative
 *   `AIR_FRICTION = -0.22`, accelerating horizontal drift inside Beam Me Down tractor beams.
 *
 * Run: node --test tests/paradise-beam-1640.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXTRA_PARADISE_COURSES, stepParadiseBody } from '../public/js/paradise-courses.js?v=3976f4c8';
import { BEAM_ME_DOWN, beamPhysics } from '../public/js/puzzle-scenes.js?v=ad2657a6';
import { NORMAL_BUFF, airFriction, avatarFall, frameSteps, steerBody } from '../public/js/avatar-step.js?v=91deacc2';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');

/** Mirrors game.js handleParadiseFlightInput + paradiseFlightPhysics integration over `seconds` at `hz`. */
function simParadiseFlight(hz, seconds, { right = true, lift = true, releaseAt = 0.5 } = {}) {
  const player = { x: 200, y: 600, vx: 0, vy: 0 };
  const ticks = Math.round(hz * seconds);
  const releaseTick = Math.round(hz * releaseAt);
  for (let i = 0; i < ticks; i += 1) {
    const active = i < releaseTick;
    for (const dt of frameSteps(60 / hz)) {
      const step = Math.max(0, Math.min(2, dt));
      if (active && right) player.vx = Math.min(5.8, player.vx + 0.34 * step);
      else player.vx *= Math.pow(0.965, step);
      if (active && lift) player.vy = Math.max(-5.4, player.vy - 0.46 * step);
      else player.vy = Math.min(3.1, player.vy + 0.16 * step);
      player.vy *= Math.pow(0.985, step);
      player.x += player.vx * dt;
      player.y += player.vy * dt;
    }
  }
  return player;
}

/** Mirrors game.js handleParadiseSlideInput + paradiseSlidePhysics integration over `seconds` at `hz`. */
function simParadiseSlide(hz, seconds, { onGround = true } = {}) {
  const player = { x: 200, vx: 0, onGround };
  const ticks = Math.round(hz * seconds);
  for (let i = 0; i < ticks; i += 1) {
    for (const dt of frameSteps(60 / hz)) {
      const step = Math.max(0, Math.min(2, dt));
      const steer = (player.onGround ? 0.18 : 0.08) * step;
      player.vx = Math.min(10.5, player.vx + steer);
      player.vx *= Math.pow(player.onGround ? 0.994 : 0.998, dt);
      player.x += player.vx * dt;
    }
  }
  return player;
}

describe('#1640 120 Hz vs 60 Hz parity in Paradise slide, flight, and extra courses', () => {
  it('game.js passes dt into handleParadiseSlideInput and handleParadiseFlightInput and scales rates by dt', () => {
    const inputFn = game.slice(game.indexOf('function handleInput(dt = 1)'), game.indexOf('const ladderGrab ='));
    assert.match(inputFn, /handleParadiseSlideInput\(dt\);/);
    assert.match(inputFn, /handleParadiseFlightInput\(dt\);/);

    const slideFn = game.slice(game.indexOf('function handleParadiseSlideInput('), game.indexOf('function handleParadiseFlightInput('));
    assert.match(slideFn, /function handleParadiseSlideInput\(dt = 1\)/);
    assert.match(slideFn, /const step = Math\.max\(0, Math\.min\(2, Number\(dt\) \|\| 0\)\);/);
    assert.match(slideFn, /const steer = \(player\.onGround \? 0\.18 : 0\.08\) \* step;/);

    const flightFn = game.slice(game.indexOf('function handleParadiseFlightInput('), game.indexOf('function paradiseSlidePhysics('));
    assert.match(flightFn, /function handleParadiseFlightInput\(dt = 1\)/);
    assert.match(flightFn, /const step = Math\.max\(0, Math\.min\(2, Number\(dt\) \|\| 0\)\);/);
    assert.match(flightFn, /player\.vx - 0\.34 \* step/);
    assert.match(flightFn, /player\.vx \*= Math\.pow\(0\.965, step\)/);
    assert.match(flightFn, /player\.vy - 0\.46 \* step/);
    assert.match(flightFn, /player\.vy \*= Math\.pow\(0\.985, step\)/);
  });

  it('Paradise flight and slide move at the same speed at 120 Hz and 144 Hz as at 60 Hz', () => {
    const f60 = simParadiseFlight(60, 1.0);
    for (const hz of [120, 144]) {
      const f = simParadiseFlight(hz, 1.0);
      assert.ok(Math.abs(f.x - f60.x) <= Math.abs(f60.x - 200) * 0.03, `flight ${hz}Hz x=${f.x.toFixed(1)} vs 60Hz ${f60.x.toFixed(1)}`);
      assert.ok(Math.abs(f.y - f60.y) <= Math.abs(f60.y - 600) * 0.03, `flight ${hz}Hz y=${f.y.toFixed(1)} vs 60Hz ${f60.y.toFixed(1)}`);
    }
    const s60 = simParadiseSlide(60, 0.75);
    for (const hz of [120, 144]) {
      const s = simParadiseSlide(hz, 0.75);
      assert.ok(Math.abs(s.vx - s60.vx) <= 0.05, `slide ${hz}Hz vx=${s.vx.toFixed(3)} vs 60Hz ${s60.vx.toFixed(3)}`);
      assert.ok(Math.abs(s.x - s60.x) <= Math.abs(s60.x - 200) * 0.03, `slide ${hz}Hz x=${s.x.toFixed(1)} vs 60Hz ${s60.x.toFixed(1)}`);
    }
  });

  it('paradise-courses.js stepParadiseBody matches 60 Hz vs 120 Hz across glide, plunge, updraft, swim, and platform', () => {
    for (const [id, input] of [
      ['updraft', { right: true, up: true }],
      ['sky_plunge', { right: true, up: true }],
      ['drafty_uplift', { right: true, up: true }],
      ['abysmal_thrill', { right: true }],
      ['mountain_scaling', { right: true }],
    ]) {
      const course = EXTRA_PARADISE_COURSES[id];
      const runAt = (hz) => {
        const b = { x: course.spawn.x, y: course.spawn.y - 60, vx: 0, vy: 0, onGround: false };
        for (let i = 0; i < hz; i += 1) {
          stepParadiseBody(course, b, input, 60 / hz);
        }
        return b;
      };
      const b60 = runAt(60);
      const b120 = runAt(120);
      assert.ok(Math.abs(b120.vx - b60.vx) <= 0.12, `${id}: 120Hz vx ${b120.vx.toFixed(3)} vs 60Hz ${b60.vx.toFixed(3)}`);
      assert.ok(Math.abs(b120.x - b60.x) <= Math.max(8, Math.abs(b60.x - course.spawn.x) * 0.04), `${id}: 120Hz x ${b120.x.toFixed(1)} vs 60Hz ${b60.x.toFixed(1)}`);
    }
  });

  it('tiny high-refresh-rate steps never snap actively steered vx back to 0 in paradise-courses.js', () => {
    const course = EXTRA_PARADISE_COURSES.abysmal_thrill;
    const b = { x: 500, y: 1000, vx: 0, vy: 0, onGround: false };
    // Simulate 240 Hz+ tiny steps where accel * h < 0.03
    for (let i = 0; i < 60; i += 1) stepParadiseBody(course, b, { right: true }, 0.1);
    assert.ok(b.vx > 0.5, `expected movement under tiny dt steps, got vx=${b.vx}`);
  });
});

describe('#1641 Beam Me Down air physics damps horizontal drift instead of accelerating it', () => {
  it('beamPhysics(true) sets positive airDrag so airFriction is positive (damping, not -0.22 runaway)', () => {
    const bp = beamPhysics(true);
    assert.ok(bp.airDrag > 0, `expected positive airDrag, got ${bp.airDrag}`);
    assert.ok(bp.airAccel > 0, `expected positive airAccel, got ${bp.airAccel}`);
    const buff = { ...NORMAL_BUFF, ...bp };
    assert.ok(airFriction(buff) > 0, `expected positive effective airFriction, got ${airFriction(buff)}`);
  });

  it('horizontal velocity in a beam decays monotonically on release and settles to 0', () => {
    const buff = { ...NORMAL_BUFF, ...beamPhysics(true) };
    const b = { x: BEAM_ME_DOWN.saucers[0].x, y: BEAM_ME_DOWN.saucers[0].y + 80, vx: 3.5, vy: 0, onGround: false };
    let prev = Math.abs(b.vx);
    for (let f = 0; f < 120; f += 1) {
      steerBody(b, 0, buff, 1);
      avatarFall(b, buff, 1);
      const cur = Math.abs(b.vx);
      assert.ok(cur <= prev + 1e-9, `frame ${f}: vx grew from ${prev} to ${cur}`);
      prev = cur;
    }
    assert.equal(b.vx, 0, 'coasting in a beam settles cleanly to 0 instead of running away');
    assert.ok(b.vy > 0.5 && b.vy <= 2.6, `floaty vertical fall speed preserved (vy=${b.vy.toFixed(2)})`);
  });
});
