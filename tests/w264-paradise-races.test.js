import test from 'node:test';
import assert from 'node:assert/strict';

import { raceCourse } from '../public/js/race-courses.js?v=cf27faf7';
import { PARADISE_COURSES, PARADISE_STAR_COURSES, SLIP_N_SLIDE_DECOR_STARS } from '../public/js/paradise-flight.js?v=c1b914e3';
import { BEAM_ME_DOWN, beamQuoins } from '../public/js/puzzle-scenes.js?v=306892eb';

test('W264: Canyon Run and Time Warp have continuous walkable floors (no fake void/pit death); Space Race drops into space', () => {
  for (const id of ['canyon_run', 'time_warp']) {
    const c = raceCourse(id);
    assert.equal(c.floor.kind, 'ground', `${id} floor must be ground`);
    assert.equal(c.platforms.some((p) => p.hazard), false, `${id} has no hazard platforms`);
  }
  // Space Race as measured from players' pictures (tests/race-space-race.test.js): one gap in its floor, at the drop to
  // the second one, and a fall there puts you back at a checkpoint.
  const space = raceCourse('space_race');
  assert.equal(space.floor.kind, 'void');
  assert.equal(space.platforms.filter((p) => p.hazard).length, 1, 'space itself, and nothing else');
  assert.ok(space.checkpoints.length >= 1 && space.checkpoints.every((c) => Number.isFinite(c.x) && Number.isFinite(c.y)));
  // Lava Leap keeps its real lava hazard.
  assert.equal(raceCourse('lava_leap').floor.kind, 'lava');
});

test('W264: The Amazing Race restores upper cliff finish + 9 bonus quoins (6 iMG, 3 mood)', () => {
  const c = raceCourse('amazing_race');
  assert.ok(c.finish.x > c.width * 0.8, 'finish is on the top-right cliff');
  assert.equal(c.quoins.length, 9);
  assert.equal(c.quoins.filter((q) => q.type === 'xp').length, 6, 'the players\' pictures show a sixth over the left rock');
  assert.equal(c.quoins.filter((q) => q.type === 'mood').length, 3);
});

test('W264: Crystal Climb has no cloud summit, 8 cyan slabs that come and go, and 1 Favor quoin', () => {
  const c = raceCourse('crystal_climb');
  assert.equal(c.platforms.some((p) => p.style === 'cloudTop'), false);
  // The measured course's slabs stay where they are and come and go with their own animation (tests/race-crystal-climb.test.js); none slides.
  assert.equal(new Set(c.platforms.filter((p) => p.comes).map((p) => p.line)).size, 8);
  assert.equal(c.platforms.filter((p) => p.moving).length, 0);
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
