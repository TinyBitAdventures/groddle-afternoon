/**
 * Report #1611: a player jumping around the Hakusan Heaps Towers lobby (GHVUFJ6HGRU2V0E) ended up
 * outside the room, in the sealed gap left of its left wall (wall_1336176262440, screen x 109, from
 * over the street's top, y -1, down to y 626). With Spinach, holding left against that wall, two
 * tolerances lined up:
 *  - headCeiling skips a ceiling within 2 px of its end unless the end is joined to another line or
 *    sits on a wall's top. The lobby's ceiling (plat_1336176262435, y 70) ends on the wall, but the
 *    wall carries on up past it, so it was not a top and the head went up through the end.
 *  - blockBarrierCrossing lets feet within 4 px of a wall's top step over it (a low ledge, a stair).
 *    Over the ceiling the street's top holds the feet at y 0, 1 px under the wall's top, so the
 *    held-left walk stepped over the wall.
 * And a body standing exactly on a wall's line went 1 px off its other side on its next move.
 * Now a wall that passes a ceiling's end closes that end, a wall whose top is within the step of
 * the street's top blocks feet held there, no move lands on a wall's line, and a body placed on
 * one is held there.
 *
 * Run: node --test tests/street-wall-top-gap-1611.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_BUFF, avatarGround, stepAvatar } from '../public/js/avatar-step.js?v=3ace8bc7';
import { avatarHeadReach, barriersScreen, blockBarrierCrossing, headCeiling, platformsScreen } from '../public/js/street-model.js?v=4ded635c';

const here = dirname(fileURLToPath(import.meta.url));
const street = (tsid) => JSON.parse(readFileSync(join(here, `../public/assets/streets/${tsid}.json`), 'utf8'));
const LOBBY = street('GHVUFJ6HGRU2V0E');
const plats = platformsScreen(LOBBY);
const walls = barriersScreen(LOBBY);
const WALL = walls.find((w) => w.id === 'wall_1336176262440');
const CEILING = plats.find((p) => p.id === 'plat_1336176262435');
const worldW = LOBBY.bounds.r - LOBBY.bounds.l;
const worldH = LOBBY.bounds.b - LOBBY.bounds.t;
const head = avatarHeadReach(1);
// Spinach's High Jumper (buffs.js): x1.7 speed, gravity x0.35; the launch held to vy_max 670 px/s.
const SPINACH = { ...NORMAL_BUFF, speed: 1.7, jump: 4.5, gravity: 0.35 };
const LAUNCH = -670 / 60;

describe('report 1611: the Hakusan Heaps Towers lobby wall', () => {
  it('the geometry the report met: a wall from over the street\'s top through the ceiling\'s left end', () => {
    assert.ok(WALL && CEILING);
    assert.equal(WALL.x, 109);
    assert.ok(WALL.yTop <= 0 && WALL.yBot > 501, 'the wall reaches the street\'s top and the floor');
    assert.equal(Math.min(CEILING.x1, CEILING.x2), 109);
    assert.equal(CEILING.y1, 70);
  });

  it('a head rising beside the wall, inside the ceiling\'s end, stops under the ceiling', () => {
    for (const x of [109.5, 110, 110.9, 111, 150]) {
      const feet = headCeiling(plats, x, 200, x, 120, head, 2, walls);
      assert.ok(feet != null, `x ${x}: the head stops`);
      assert.ok(Math.abs(feet - (70 + head.reach)) < 1, `x ${x}: under y 70 (${feet})`);
    }
    // A wall whose top is the end still closes it (report #296's corridor ends).
    const room = [{ x: 109, yTop: 70, yBot: 400, fromLeft: true, fromRight: true }];
    assert.ok(headCeiling([CEILING], 110, 200, 110, 120, head, 2, room) != null);
    // A wall that stops short of the end leaves it open (brushing an underside's end).
    const short = [{ x: 109, yTop: 120, yBot: 400, fromLeft: true, fromRight: true }];
    assert.equal(headCeiling([CEILING], 110, 200, 110, 120, head, 2, short), null);
  });

  it('feet held at the street\'s top do not step over a wall that reaches it', () => {
    for (const y of [0, 1, 2, 3]) {
      assert.equal(blockBarrierCrossing(walls, 110, 100, y, head.reach, y, 0), 110, `feet y ${y}`);
    }
    // A low wall's top within 4 px of the feet is still walked over (a step, a ledge's lip).
    const step = [{ x: 300, yTop: 498, yBot: 560, fromLeft: true, fromRight: true }];
    assert.equal(blockBarrierCrossing(step, 296, 304, 501, head.reach, 501, 0), 304);
    // And with no street top given, the rule is as before.
    assert.equal(blockBarrierCrossing(walls, 110, 100, 1, head.reach, 1), 100);
  });

  it('no move lands on a wall\'s line or flips a body across it', () => {
    assert.equal(blockBarrierCrossing(walls, 110, 109, 501, head.reach), 110, 'from the right onto the line');
    assert.equal(blockBarrierCrossing(walls, 108, 109, 642, head.reach), 108, 'from the left onto the line');
    // Exactly on the line (a placement), a move is held there, not sent 1 px off the other side.
    assert.equal(blockBarrierCrossing(walls, 109, 115, 501, head.reach), 109, 'right: held on the line');
    assert.equal(blockBarrierCrossing(walls, 109, 105, 501, head.reach), 109, 'left: held on the line');
    // Over the wall's reach (the sealed gap's floor is under the wall's bottom) the line blocks nothing.
    assert.equal(blockBarrierCrossing(walls, 109, 115, 760, head.reach), 115);
    // A move short of the wall is untouched; one across it stops 1 px off its face.
    assert.equal(blockBarrierCrossing(walls, 115, 109.5, 501, head.reach), 109.5);
    assert.equal(blockBarrierCrossing(walls, 115, 100, 501, head.reach), 110);
  });

  it('feet at the street\'s top held left stay in the lobby (stepAvatar)', () => {
    const ground = (x, y, vy) => avatarGround(plats, x, y, vy, { street: LOBBY });
    const body = { x: 112, y: 1, vx: 0, vy: 0, onGround: false };
    for (let i = 0; i < 30; i += 1) {
      body.vx = -4.4 * 1.7;
      body.y = Math.min(body.y, 1);
      body.vy = Math.min(body.vy, 0);
      stepAvatar(body, { buff: SPINACH, platforms: plats, barriers: walls, worldW, worldH, ground });
      assert.ok(body.x >= 110, `frame ${i}: x ${body.x}`);
    }
  });

  it('Spinach jumps held left into the wall come back down inside the lobby', () => {
    const ground = (x, y, vy) => avatarGround(plats, x, y, vy, { street: LOBBY });
    for (const dt of [1, 1.5, 2, 3]) {
      for (const startX of [110, 109.5, 112, 130]) {
        const body = { x: startX, y: 400, vx: 0, vy: 0, onGround: false };
        for (let i = 0; i < 200 && !body.onGround; i += 1) stepAvatar(body, { dt, buff: SPINACH, platforms: plats, barriers: walls, worldW, worldH, ground });
        assert.ok(body.onGround && body.x > WALL.x, `dt ${dt} x ${startX}: stands by the wall`);
        for (let jump = 0; jump < 4; jump += 1) {
          body.vy = LAUNCH;
          body.onGround = false;
          let top = Infinity;
          for (let i = 0; i < 600; i += 1) {
            body.vx = -4.4 * 1.7;
            stepAvatar(body, { dt, buff: SPINACH, platforms: plats, barriers: walls, worldW, worldH, ground });
            top = Math.min(top, body.y);
            assert.ok(body.x > WALL.x, `dt ${dt} x ${startX} jump ${jump}: x ${body.x} y ${body.y}`);
            if (body.onGround && i > 5) break;
          }
          assert.ok(top - head.reach >= 70 - 1, `dt ${dt} x ${startX} jump ${jump}: the head stayed under the ceiling (feet ${top})`);
          assert.ok(body.onGround && Math.abs(body.y - 501) < 3, `dt ${dt} x ${startX} jump ${jump}: back on the lobby floor`);
        }
      }
    }
  });
});
