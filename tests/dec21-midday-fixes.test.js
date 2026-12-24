import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { createJumpState, noteGrounded, queueJump, resolveQueuedJump } from '../public/js/movement.js?v=e06f4800';
import { paradiseCourseRuntime } from '../public/js/paradise-course-runtime.js?v=846e0b20';
import { EXTRA_PARADISE_COURSES, PARADISE_BODY, stepParadiseBody } from '../public/js/paradise-courses.js?v=198e1c31';

const ROOT = join(import.meta.dirname, '..');

describe('Dec 21 midday fixes: home-machines null-home crash (R6) and Paradise extra jump (R5)', () => {
  it('home-machines-feature guards null home in send() and cancels startJob if player leaves mid-flush (R6)', () => {
    const src = readFileSync(join(ROOT, 'public/js/features/home-machines-feature.js'), 'utf8');
    assert.match(src, /function send\([^)]*\)\s*\{\s*(?:\/\/[^\n]*\n\s*)?if \(!home\) return false;/, 'send() must guard !home before reading home.kind');
    assert.match(src, /const expectedHome = home;\s*\n\s*const go = \(\) => \{\s*\n\s*if \(!home \|\| home !== expectedHome\) return;\s*\n\s*send\('use', cur, \{ key, qty: n \}\);/, 'startJob() must cancel send if home changed or cleared during flush()');
  });

  it('stepParadiseBody honors jumpMultiplier, jumpAllowed (coyote/ledge air jump), and triple_jump in Arbor Hollow (R5)', () => {
    const course = EXTRA_PARADISE_COURSES.arbor_hollow;
    const body = { x: course.spawn.x, y: course.spawn.y, vx: 4.4, vy: 0, onGround: true };

    const plain = stepParadiseBody(course, { ...body }, { jumpPressed: true }, 1);
    assert.ok(plain.events.includes('jump'));
    assert.ok(plain.body.vy < 0);

    const triple = stepParadiseBody(
      course,
      { ...body },
      { jumpPressed: true, jumpAllowed: true, jumpMultiplier: 1.8, jumpTriple: true },
      1,
    );
    assert.ok(triple.events.includes('triple_jump'), 'emits triple_jump event');
    assert.ok(triple.body.vy < plain.body.vy * 1.5, `triple jump vy (${triple.body.vy}) should strongly exceed plain jump vy (${plain.body.vy})`);

    // Walked off a ledge (not onGround, but jumpAllowed from coyote/first-air allowance)
    const ledgeAir = stepParadiseBody(
      course,
      { ...body, onGround: false },
      { jumpPressed: true, jumpAllowed: true, jumpMultiplier: 1.0 },
      1,
    );
    assert.ok(ledgeAir.events.includes('jump'), 'allows ledge air jump when jumpAllowed is true');
  });

  it('paradiseCourseRuntime chains real Triple Jump upgrades across landings in Arbor Hollow (R5)', () => {
    const course = EXTRA_PARADISE_COURSES.arbor_hollow;
    const jumpState = createJumpState(1000);
    let now = 1000;
    let tripleCount = 0;
    const player = { x: course.spawn.x, y: course.spawn.y, vx: 4.4, vy: 0, onGround: true, rotation: 0, pivot: { y: 0 } };

    const host = {
      player,
      keys: new Set(['ArrowRight']),
      playSfx: () => {},
      toast: () => {},
      applyPlayerFacing: () => {},
      setPlayerAnim: () => {},
      dampingAlpha: () => 0.16,
      resolvePlatformJump: (c) => {
        const res = resolveQueuedJump(jumpState, {
          now,
          grounded: player.onGround,
          upgrades: ['jump_triple_3'],
          velocityX: player.vx,
          maxVelocityX: c?.physics?.maxVx ?? PARADISE_BODY.maxVx,
        });
        return res.ok ? { ...res, now } : null;
      },
      noteGrounded: (g) => noteGrounded(jumpState, g, now),
      onPlatformJump: () => noteGrounded(jumpState, false, now),
      onTripleJump: () => {
        tripleCount += 1;
        noteGrounded(jumpState, false, now);
      },
    };

    // Jump 1, land, Jump 2, land, Jump 3 -> triggers Triple Jump!
    for (let j = 0; j < 3; j += 1) {
      player.onGround = true;
      player.y = course.spawn.y;
      player.vy = 0;
      noteGrounded(jumpState, true, now);
      now += 20;
      queueJump(jumpState, now);
      paradiseCourseRuntime.input(host, course);
      paradiseCourseRuntime.physics(host, course, 1);
      assert.equal(player.onGround, false, `jump ${j + 1} leaves ground`);
      // Simulate landing 100ms later
      now += 100;
    }

    assert.equal(tripleCount, 1, '3rd chained jump in Arbor Hollow must trigger Triple Jump');
    assert.ok(player.vy < PARADISE_BODY.jumpVy * 1.4, `3rd jump vy (${player.vy}) should be boosted by Triple Jump`);
  });

  it('game.js wires resolvePlatformJump in paradiseCourseHost and resolveQueuedJump in handleParadiseSlideInput', () => {
    const src = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    assert.match(src, /function paradiseCourseHost\(\)[\s\S]{0,1200}resolvePlatformJump:\s*\(course\)\s*=>/);
    assert.match(src, /function paradiseCourseHost\(\)[\s\S]{0,2000}onTripleJump:\s*\(res\)\s*=>/);
    assert.match(src, /function handleParadiseSlideInput\([^)]*\)[\s\S]{0,900}resolveQueuedJump\(jumpState,/);
  });
});
