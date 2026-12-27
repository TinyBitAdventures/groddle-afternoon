/**
 * #1921 (live v0.126.0, Yen on Purplysa GHVP7QOKT403F5Q):
 * "The last drop is really very brutal.. Stuck for 10+ times and not able to maneuver."
 *
 * Verifies:
 * 1. part3_gravity_on lasts 4000 ms (instead of expiring after 4 ms on the very next frame) so
 *    hitting pad_ceiling_7481 gives a smooth 0.1g float with 2.2x air control down Shaft 2.
 * 2. Positive physics durations in location-events.js respect Glitch's Math.max(101, ...) floor
 *    (inc_physics.js:207) so single-digit durations never vanish on the next tick.
 * 3. Shaft 1 & Shaft 2 icicle clusters (icicles_9..17) trim their airy <15%-opaque tips, leaving
 *    generous navigable corridors (>= 85 px in Shaft 1, >= 100 px in Shaft 2).
 * 4. The original Glitch Shaft-1 bottom checkpoint ({ x: 4850, y: 556 }) is present so hitting a
 *    spike in the final shafts gives a quick retry instead of replaying all of Section 3.
 * 5. Simulating the real Shaft 2 drop from pad_ceiling_7481 at both 60 fps and 21 fps (Yen's fps)
 *    with a realistic 200 ms human reaction time clears icicles_14..17 cleanly to the bottom floor.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { applyPhysicsAdjustments, createEventRuntime, eventPhysicsAdjustments, physicsMultipliers, runLocationEvent } from '../public/js/location-events.js?fresh=purplysa1921';
import { NORMAL_BUFF, steerBody, stepAvatar } from '../public/js/avatar-step.js?fresh=purplysa1921';
import { streetWorld } from '../public/js/builder/reach-graph.js?fresh=purplysa1921';
import { triggerHit } from '../public/js/puzzle-triggers.js?fresh=purplysa1921';

const TSID = 'GHVP7QOKT403F5Q';
const pt = JSON.parse(readFileSync(new URL('../public/assets/content/puzzle-triggers.json', import.meta.url), 'utf8')).streets[TSID];
const street = JSON.parse(readFileSync(new URL(`../public/assets/streets/${TSID}.json`, import.meta.url), 'utf8'));

describe('#1921: Purplysa last drop physics, hitboxes and checkpoint', () => {
  it('location-events clamps tiny positive physics durations to >= 101 ms (Glitch inc_physics.js:207)', () => {
    const rt = createEventRuntime();
    runLocationEvent(rt, { e: [{ type: 'physics', param: 'gravity', value: 0.1, duration: 4, all: false }] }, 'e', { now: 1000, target: true });
    assert.equal(eventPhysicsAdjustments(rt, 1050).gravity, 0.1, 'still active 50 ms later');
    assert.equal(eventPhysicsAdjustments(rt, 1100).gravity, 0.1, 'still active at 100 ms');
    assert.equal(eventPhysicsAdjustments(rt, 1101).gravity, undefined, 'expires after 101 ms floor');
  });

  it('Purplysa has the Shaft-1 bottom checkpoint clear of icicles_9 and pad_floor_7467', () => {
    const cp = pt.checkpoints.find((c) => c.x === 4850 && c.y === 556);
    assert.ok(cp, 'Shaft-1 bottom checkpoint { x: 4850, y: 556 } is present');
    const ic9 = pt.triggers.find((t) => t.id === 'icicles_9');
    const pad = pt.triggers.find((t) => t.id === 'pad_floor_7467');
    assert.equal(triggerHit(ic9, cp.x, cp.y, 52), false, 'checkpoint does not touch icicles_9');
    assert.equal(triggerHit(pad, cp.x, cp.y, 52), false, 'checkpoint does not touch pad_floor_7467');
  });

  it('Shaft 1 and Shaft 2 icicle corridors are comfortably wide after trimming airy needle tips', () => {
    const byId = Object.fromEntries(pt.triggers.map((t) => [t.id, t]));
    const rightOf = (t) => t.x + t.w / 2;
    const leftOf = (t) => t.x - t.w / 2;

    const shaft1Gap = Math.min(leftOf(byId.icicles_12), leftOf(byId.icicles_13)) - Math.max(rightOf(byId.icicles_9), rightOf(byId.icicles_10), rightOf(byId.icicles_11));
    assert.ok(shaft1Gap >= 85, `Shaft 1 clear corridor should be >= 85 px, got ${shaft1Gap}`);

    const shaft2Gap = Math.min(leftOf(byId.icicles_16), leftOf(byId.icicles_17)) - Math.max(rightOf(byId.icicles_14), rightOf(byId.icicles_15));
    assert.ok(shaft2Gap >= 100, `Shaft 2 clear corridor should be >= 100 px, got ${shaft2Gap}`);
  });

  it('part3_gravity_on lasts 4000 ms and realistic Shaft 2 drops clear icicles_14..17 at 60 fps and 21 fps', () => {
    const events = { ...(street.events || {}), ...(pt.events || {}) };
    assert.equal(events.part3_gravity_on[0].duration, 4000);

    const world = streetWorld(street, { gravityFlip: true });
    const shaft2Spikes = pt.triggers.filter((t) => ['icicles_14', 'icicles_15', 'icicles_16', 'icicles_17'].includes(t.id));
    const BODY_H = world.flip.height;

    for (const fps of [60, 21]) {
      for (const startVx of [0, 2.0, 3.0]) {
        const rt = createEventRuntime();
        runLocationEvent(rt, events, 'part3_gravity_on', { now: 0, target: true });
        const body = { x: 5230, y: 112, vx: startVx, vy: 0, onGround: false, accelPerc: 0, steerDir: startVx > 0 ? 1 : 0 };
        const state = { pinned: false, prevX: body.x, prevY: body.y };
        const dtMs = 1000 / fps;
        const dtFrames = 60 / fps;
        let hit = null;
        let landed = false;

        for (let step = 0; step < fps * 6; step++) {
          const now = step * dtMs;
          const adj = eventPhysicsAdjustments(rt, now);
          const mult = physicsMultipliers(applyPhysicsAdjustments(street.physics || {}, adj));
          const buff = { ...NORMAL_BUFF, ...mult };
          // Realistic 200 ms human reaction: steer toward the middle of Shaft 2 (x ~ 5180) with lead braking.
          const predX = body.x + body.vx * 10;
          const dir = now < 200 ? (startVx > 0 ? 1 : 0) : (predX > 5188 ? -1 : predX < 5172 ? 1 : 0);
          steerBody(body, dir, buff, dtFrames);
          stepAvatar(body, {
            buff,
            dt: dtFrames,
            platforms: world.lines,
            barriers: world.barriers,
            worldW: world.W,
            worldH: world.H,
            bodyScale: world.scale,
            ceilings: false,
            ground: world.ground,
            hold: { ceilings: world.flip.ceilings, height: world.flip.height, state },
          });
          for (const sp of shaft2Spikes) {
            if (triggerHit(sp, body.x, body.y, BODY_H)) {
              hit = { id: sp.id, x: body.x, y: body.y, now };
              break;
            }
          }
          if (hit) break;
          if (body.onGround && body.y > 500) {
            landed = true;
            break;
          }
        }
        assert.equal(hit, null, `fps=${fps} startVx=${startVx} should not hit spikes, hit ${JSON.stringify(hit)}`);
        assert.equal(landed, true, `fps=${fps} startVx=${startVx} should land safely on Shaft 2 floor (ended at x=${body.x.toFixed(1)}, y=${body.y.toFixed(1)})`);
      }
    }
  });
});
