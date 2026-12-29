import test from 'node:test';
import assert from 'node:assert/strict';

import { raceCourse } from '../public/js/race-courses.js?v=3c0c3b85';
import { PARADISE_COURSES, PARADISE_STAR_COURSES, SLIP_N_SLIDE_DECOR_STARS } from '../public/js/paradise-flight.js?v=0386afce';
import { BEAM_ME_DOWN, beamQuoins } from '../public/js/puzzle-scenes.js?v=306892eb';

test('W264: Canyon Run, Space Race, and Time Warp have continuous walkable floors (no fake void/pit death)', () => {
  for (const id of ['canyon_run', 'space_race', 'time_warp']) {
    const c = raceCourse(id);
    assert.equal(c.floor.kind, 'ground', `${id} floor must be ground`);
    assert.equal(c.platforms.some((p) => p.hazard), false, `${id} has no hazard platforms`);
  }
  // Lava Leap keeps its real lava hazard.
  assert.equal(raceCourse('lava_leap').floor.kind, 'lava');
});

test('W264: The Amazing Race restores upper cliff finish + 8 bonus quoins (5 iMG, 3 mood)', () => {
  const c = raceCourse('amazing_race');
  assert.ok(c.finish.x > c.width * 0.8, 'finish is on the top-right cliff');
  assert.equal(c.quoins.filter((q) => q.type === 'xp').length, 5);
  assert.equal(c.quoins.filter((q) => q.type === 'mood').length, 3);
});

test('W264: Crystal Climb uses flat frosted glass summit, 3 moving cyan platforms, and 1 Favor quoin', () => {
  const c = raceCourse('crystal_climb');
  assert.equal(c.platforms.some((p) => p.style === 'cloudTop'), false);
  const moving = c.platforms.filter((p) => p.style === 'movingCyan' && p.moving);
  assert.equal(moving.length, 3);
  assert.equal(c.quoins.filter((q) => q.type === 'favor').length, 1);
});

test("W264: Slip 'N Slide has 21 quoins (20 sky-arc + 1 Qurazy) and decorative yellow stars", () => {
  const c = PARADISE_COURSES.slip_n_slide;
  assert.equal(c.pickupCount, 21);
  assert.equal(c.rewards.length, 21);
  assert.equal(c.rewards.at(-1).type, 'qurazy');
  assert.equal(PARADISE_STAR_COURSES.includes('slip_n_slide'), false);
  assert.ok(SLIP_N_SLIDE_DECOR_STARS.length >= 10);
});

test('W264: Beam Me Down has all 21 quoins across all 5 types plus bottom Qurazy and saucer-1 sign', () => {
  const qs = beamQuoins(BEAM_ME_DOWN);
  assert.equal(qs.length, 21);
  for (const type of ['xp', 'mood', 'energy', 'currants', 'favor', 'qurazy']) {
    assert.ok(qs.some((q) => q.type === type), `Beam Me Down includes ${type}`);
  }
  assert.equal(BEAM_ME_DOWN.signPos.x, 542);
});
