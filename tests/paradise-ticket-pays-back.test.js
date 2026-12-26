// Austin 2026-12-25: a ticket's prompt says "you're sure to make it back, and more"
// (items/paradise_ticket.js 199), and its price climbs with the quoin multiplier (calc_img_cost).
// Updraft, Drafty Uplift and Sky Plunge, all our own layouts, had no 25 quoin, so from about x72, x56
// and x72 every quoin in them together paid less iMG than the ticket cost.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { EXTRA_PARADISE_COURSES, stepParadiseBody } from '../public/js/paradise-courses.js?v=7cf720fa';
import {
  collectParadisePickup,
  createParadiseRun,
  paradisePickupTouches,
  paradiseTicketCost,
} from '../public/js/paradise-flight.js?v=f2ee45ce';
import { QUOIN_MULTIPLIER_LIMIT } from '../public/js/imagination.js?v=0ac9a0f1';
import { moodScaledXp } from '../public/js/mood-xp.js?v=ef83f02b';

const OURS = ['updraft', 'drafty_uplift', 'sky_plunge'];

/** All the iMG a course's quoins pay at this multiplier and mood (of 100), Qurazies left out. */
function coursePays(id, multiplier, mood) {
  const pc = { mood, energy: 100, energyMax: 100, moodMax: 100 };
  const run = createParadiseRun(id, { now: 0 });
  let total = 0;
  for (let i = 0; i < EXTRA_PARADISE_COURSES[id].pickupCount; i += 1) {
    const { reward } = collectParadisePickup(run, i, 1000, { level: 1, multiplier });
    if (reward.type === 'xp' && reward.quoin !== 'qurazy') total += moodScaledXp(pc, reward.amount);
  }
  return total;
}

/** Fly from `from` toward `goal` with plain left, right, Spacebar and Down; frames taken, or null. */
function flyTo(course, body, goal, done, maxFrames = 30 * 60) {
  for (let frame = 0; frame < maxFrames; frame += 1) {
    if (done(body)) return frame;
    const dx = goal.x - body.x;
    const dy = goal.y - body.y;
    stepParadiseBody(course, body, {
      left: dx < -10,
      right: dx > 10,
      up: dy < -10,
      jumpPressed: body.onGround && dy < -10,
      down: dy > 20,
    }, 1);
  }
  return null;
}

describe('Updraft, Drafty Uplift and Sky Plunge pay back their ticket', () => {
  for (const id of OURS) {
    const course = EXTRA_PARADISE_COURSES[id];
    const big = course.pickups[course.pickupCount - 1];
    const touches = (b) => paradisePickupTouches(course, big, { x: b.x, y: b.y });

    it(`${id}: every quoin together pays more than the ticket at every multiplier the game allows`, () => {
      for (let m = 1; m <= QUOIN_MULTIPLIER_LIMIT; m += 0.25) {
        const cost = paradiseTicketCost(m);
        assert.ok(coursePays(id, m, 100) > cost, `x${m} at full mood: ${coursePays(id, m, 100)} for ${cost}`);
        assert.ok(coursePays(id, m, 75) > cost, `x${m} at 75 mood: ${coursePays(id, m, 75)} for ${cost}`);
      }
    });

    it(`${id}: one 25 quoin, the last`, () => {
      const bigs = course.rewards.filter((r) => r.benefit === 25);
      assert.equal(bigs.length, 1);
      assert.equal(bigs[0], course.rewards.at(-1));
      assert.equal(course.rewards.length, course.pickups.length);
    });

    it(`${id}: the 25 takes a detour, and one you flew past can still be had from the exit cloud`, () => {
      const door = { x: course.exit.x, y: course.exit.y, vx: 0, vy: 0, onGround: true };
      const at = course.pickups[course.pickupCount - 2];
      const last = { x: at.x, y: at.y + 30, vx: 0, vy: 0, onGround: false };
      let met = false;
      const straight = flyTo(course, last, course.exit, (b) => {
        met = met || touches(b);
        return Math.hypot(course.exit.x - b.x, course.exit.y - b.y) < 74;
      });
      assert.ok(straight != null, 'the exit is reached from the quoin before it');
      assert.equal(met, false, 'flying straight to the exit does not pick it up');
      const there = flyTo(course, door, { x: big.x, y: big.y + 30 }, touches);
      assert.ok(there != null && there < 20 * 60, `from the exit cloud: ${there} frames`);
      const back = flyTo(course, door, course.exit, (b) => Math.hypot(course.exit.x - b.x, course.exit.y - b.y) < 74);
      assert.ok(back != null && back < 20 * 60, `and back: ${back} frames`);
    });
  }

  it('sky_plunge: standing under the 25 is not enough; it takes the hop', () => {
    const course = EXTRA_PARADISE_COURSES.sky_plunge;
    const big = course.pickups.at(-1);
    for (let bob = -8; bob <= 8; bob += 1) {
      assert.equal(paradisePickupTouches(course, { x: big.x, y: big.y + bob }, { x: big.x, y: course.exit.y }), false, String(bob));
    }
  });
});
