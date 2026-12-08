// fly1205 (reviewer, 2026-12-05): pressing jump faster than about every 90 ms let anyone fly. Every jump
// set lastGroundedAt, so the next press inside COYOTE_TIME_MS counted as a fresh coyote jump and the presses
// chained up the street. Glitch had no timed grace at all: a jump was refused while `jumping`, and the one jump
// in the air after leaving the floor without jumping (hasJumpedSinceFloor) was re-armed only by touching the
// floor (glitch-client AvatarPhysicsHandler.as 204-214, 281-287, 731-746).
//
// A pure simulation of the game's order of work at 60 fps: handleInput (queueJump, resolveQueuedJump,
// performPlayerJump), then the fall (avatar-step avatarFall), then noteGrounded at the end of the frame.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  COYOTE_TIME_MS,
  createJumpState,
  queueJump,
  noteGrounded,
  noteJumped,
  resolveQueuedJump,
} from '../public/js/movement.js?v=aed0c7e6';
import { JUMP_SPEED, NORMAL_BUFF, avatarFall, jumpApex } from '../public/js/avatar-step.js?v=b8520853';

const FRAME_MS = 1000 / 60;
const PLAIN_APEX = jumpApex(1);

/**
 * Presses every `everyMs` from `startMs` to `untilMs`. `ledgeY` is a floor that ends at `ledgeEndsAt`
 * (the avatar walks off it then, onto open air down to y = 0); without it the avatar stands at y = 0.
 * Returns the highest the feet rose (px above the start), the jumps taken and their reasons.
 */
function simulate({ everyMs, startMs = 0, untilMs = 3_000, upgrades = [], ledgeEndsAt = null, runMs = untilMs + 1_500 }) {
  const state = createJumpState(0);
  const ledgeY = ledgeEndsAt == null ? 0 : -400;
  const body = { y: ledgeY, vy: 0, onGround: true, tripleJumping: false };
  const reasons = [];
  let top = body.y;
  let nextPress = startMs;
  for (let now = 0; now <= runMs; now += FRAME_MS) {
    const floorY = ledgeEndsAt != null && now < ledgeEndsAt ? ledgeY : 0;
    if (now >= nextPress && nextPress <= untilMs) {
      queueJump(state, now);
      nextPress += everyMs;
    }
    const result = resolveQueuedJump(state, { now, grounded: body.onGround, upgrades, velocityX: 0, maxVelocityX: 4.4 });
    if (result.ok) {
      reasons.push(result.reason);
      body.vy = JUMP_SPEED * result.multiplier;
      body.onGround = false;
      body.tripleJumping = result.triple === true;
      noteGrounded(state, false, now);
    }
    // Walking off the end of the ledge: no floor under the feet any more.
    if (body.onGround && body.y < floorY) body.onGround = false;
    if (!body.onGround) {
      avatarFall(body, NORMAL_BUFF, 1);
      body.y += body.vy;
      if (body.y >= floorY && body.vy >= 0) {
        body.y = floorY;
        body.vy = 0;
        body.onGround = true;
        body.tripleJumping = false;
      }
    }
    top = Math.min(top, body.y);
    noteGrounded(state, body.onGround, now);
  }
  return { rise: ledgeY - top, jumps: reasons.length, reasons };
}

test.describe('fly1205: mashing jump cannot fly', () => {
  for (const everyMs of [40, 60, 70, 80, 89]) {
    test(`presses every ${everyMs} ms from the ground never rise past one plain jump`, () => {
      const run = simulate({ everyMs });
      assert.ok(run.rise <= PLAIN_APEX + 0.5, `rose ${run.rise.toFixed(1)} px, a plain jump is ${PLAIN_APEX.toFixed(1)} px`);
      assert.ok(!run.reasons.includes('coyote_jump'), `a jump re-armed a coyote jump: ${run.reasons.join(', ')}`);
      assert.ok(!run.reasons.includes('air_jump'), 'a jump from the floor leaves no air jump');
    });
  }

  test('mashing with Big \'Un Triple Jump still only climbs as high as one triple jump', () => {
    const run = simulate({ everyMs: 60, upgrades: ['jump_triple_3'] });
    // A triple jump at 1.5x (pressed inside 30 ms of landing, standing still) rises a little over 2.25x.
    assert.ok(run.rise <= jumpApex(1.5, NORMAL_BUFF, { triple: true }) + 0.5, `rose ${run.rise.toFixed(1)} px`);
    assert.ok(run.reasons.every((reason) => reason === 'jump' || reason === 'triple_jump'), run.reasons.join(', '));
  });

  test('walking off a ledge leaves one jump, however fast the presses come', () => {
    const run = simulate({ everyMs: 60, startMs: 1_030, untilMs: 1_600, ledgeEndsAt: 1_000, runMs: 4_000 });
    assert.equal(run.reasons[0], 'coyote_jump');
    assert.ok(run.rise <= PLAIN_APEX + 0.5, `rose ${run.rise.toFixed(1)} px above the ledge`);
    assert.equal(run.reasons.filter((reason) => reason !== 'jump').length, 1, run.reasons.join(', '));
  });

  test('the coyote grace is one jump per leaving the ground, re-armed only by the ground', () => {
    const state = createJumpState(1_000);
    noteGrounded(state, false, 1_010);
    queueJump(state, 1_050);
    assert.equal(resolveQueuedJump(state, { now: 1_050, grounded: false }).reason, 'coyote_jump');
    for (const at of [1_060, 1_080, 1_100, 1_100 + COYOTE_TIME_MS - 1]) {
      queueJump(state, at);
      assert.equal(resolveQueuedJump(state, { now: at, grounded: false }).reason, 'airborne_buffered', `press at ${at}`);
    }
    noteGrounded(state, true, 1_400);
    noteGrounded(state, false, 1_420);
    queueJump(state, 1_450);
    assert.equal(resolveQueuedJump(state, { now: 1_450, grounded: false }).reason, 'coyote_jump');
  });

  test('a jump off a ladder leaves no coyote jump either', () => {
    const state = createJumpState(0);
    noteGrounded(state, false, 2_000); // on the ladder (not ground)
    noteGrounded(state, false, 2_040);
    noteJumped(state); // Space off the ladder
    queueJump(state, 2_060);
    assert.equal(resolveQueuedJump(state, { now: 2_060, grounded: false }).reason, 'airborne_buffered');
  });
});
