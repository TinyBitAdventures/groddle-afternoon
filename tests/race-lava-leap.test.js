/**
 * Lava Leap (public/js/races/lava-leap.js) as players' whole-street pictures have it: Tiny Speck's own pieces, the start
 * points GSJS gives, and every leap made with the game's own step (js/avatar-step.js) at the recording's floaty fall,
 * no Triple Jump.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { COURSE } from '../public/js/races/lava-leap.js?v=0e1ee530';
import { GLITCH_RUN, measuredCourse } from '../public/js/races/measured.js?v=f3cf137f';
import { racePace, routeDurationMs } from '../public/js/races.js?v=0e90e773';
import { platformUnder } from '../public/js/race-courses.js?v=cf27faf7';
import { JUMP_SPEED, NORMAL_BUFF, WALK_MAX, avatarGround, stepAvatar, steerBody } from '../public/js/avatar-step.js?v=bc7656c0';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const course = measuredCourse(COURSE);
const solid = course.platforms.filter((p) => !p.hazard);

/**
 * One leap as a player makes it (js/avatar-step.js, the client's own air control): from standing (no push built up, as the
 * game has it after a stop) or at a run (a second of it, vx_accel_perc .3), the arrow held for 0 to 130 frames and then,
 * when `back`, the other arrow for `back` frames. fixtures/race-leaps.js leapWindow starts every leap with a tenth of a push
 * and tries the arrow in tens of frames, which is not how this floaty street plays. Returns the take-off px that land and,
 * at the best of them, how many frames of hold land (how forgiving the leap is).
 */
function leap(c, a, b, back = 0) {
  const buff = { ...NORMAL_BUFF, speed: c.speed, gravity: c.gravity };
  const ctx = { buff, platforms: c.platforms, worldW: c.width, worldH: c.height, ground: (x, y, vy) => avatarGround(c.platforms, x, y, vy, { fallback: c.height }) };
  const yAt = (p, x) => p.y1 + ((x - p.x1) / Math.max(1, p.x2 - p.x1)) * (p.y2 - p.y1);
  const under = (x, y) => c.platforms.filter((p) => !p.hazard && x >= p.x1 - 8 && x <= p.x2 + 8 && Math.abs(yAt(p, Math.max(p.x1, Math.min(p.x2, x))) - y) < 4).map((p) => p.line);
  const dir = Math.sign(b.x - a.x) || 1;
  const from = c.platforms.filter((p) => p.line === under(a.x, a.y)[0]);
  const to = under(b.x, b.y);
  const on = (x) => from.find((p) => x >= p.x1 && x <= p.x2);
  let px = 0;
  let frames = 0;
  for (let x = Math.min(...from.map((p) => p.x1)); x <= Math.max(...from.map((p) => p.x2)); x += 8) {
    const p = on(x);
    if (!p) continue;
    let best = 0;
    for (const [vx, perc] of on(x - dir * 50) ? [[0, 0], [dir * WALK_MAX * c.speed, 0.3]] : [[0, 0]]) {
      let n = 0;
      for (let h = 0; h <= 130; h += 1) {
        const body = { x, y: yAt(p, x), vx, vy: JUMP_SPEED, onGround: false, accelPerc: perc, steerDir: vx ? dir : 0 };
        for (let f = 0; f < 400 && !body.onGround; f += 1) { steerBody(body, f < h ? dir : f < h + back ? -dir : 0, buff, 1); stepAvatar(body, ctx); }
        if (body.onGround && to.includes(under(body.x, body.y)[0])) n += 1;
      }
      best = Math.max(best, n);
    }
    if (best) px += 8;
    frames = Math.max(frames, best);
  }
  return { px, frames };
}

describe('Lava Leap, measured', () => {
  it('is the real street: its size, start points, run and floaty fall', () => {
    assert.deepEqual([course.width, course.height], [6000, 1000]);
    // config_prod.js multiplayer_quest_locations lava_leap: { -2857, -385 } and { -2938, -211 }, from the middle and the bottom.
    const starts = [course.spawn.rival, course.spawn.player].map((s) => [s.x - 3000, s.y - 1000]);
    for (const [i, [x, y]] of [[-2857, -385], [-2938, -211]].entries()) {
      assert.equal(starts[i][0], x);
      assert.ok(Math.abs(starts[i][1] - y) <= 10, `${starts[i]}`);
    }
    assert.equal(course.speed, GLITCH_RUN);
    assert.ok(course.gravity >= 0.5 && course.gravity <= 0.6, 'the recording: 1.2 s over the first gap, 1.9 s off the tall block');
  });

  it('is built of pieces, nothing drawn, and leaves the finish posts to the game', () => {
    const decos = COURSE.layout.layers.flatMap((l) => l.decos);
    assert.ok(decos.length > 30, String(decos.length));
    assert.deepEqual([...new Set(decos.map((d) => d[0]))].filter((n) => !existsSync(join(root, `assets/decos/groddle/${n}.webp`))), []);
    assert.ok(!decos.some((d) => /finishline/.test(d[0])));
    assert.deepEqual([course.decor, course.props, course.quoins], [[], [], []], 'the pictures have no quoins either');
  });

  it('has lava under every gap, below every ledge, and it sends you back to a checkpoint', () => {
    assert.equal(course.floor.kind, 'lava');
    for (const p of solid) assert.ok(Math.max(p.y1, p.y2) < course.floor.y - 40, p.line);
    for (const [i, cp] of course.checkpoints.entries()) assert.ok(i === 0 || cp.x > course.checkpoints[i - 1].x);
    assert.ok(course.checkpoints.length >= 4, 'no long way back');
  });

  it('stands every stop, checkpoint, start and the posts on a line', () => {
    for (const n of [...course.route, ...course.rivalRoute, ...course.checkpoints, course.finish, course.spawn.player, course.spawn.rival]) assert.ok(platformUnder(solid, n.x, n.y, 4), `${n.mode || ''} ${n.x},${n.y}`);
    assert.deepEqual([course.route.at(-1).x, course.route.at(-1).y], [course.finish.x, course.finish.y]);
  });

  it('every leap can be made from a stand or a run, the short pillar with a tap back over it', () => {
    course.route.forEach((b, i) => {
      if (b.mode !== 'jump') return;
      const { px, frames } = leap(course, course.route[i - 1], b);
      if (b.y === 738) return;
      assert.ok(px >= 96 && frames >= 20, `${i}: ${course.route[i - 1].x} to ${b.x}: ${px} px, ${frames} frames`);
    });
    // Pillar to short pillar: at Glitch's run there is no drag in the air, so the arrow held lands only for about three
    // frames. A tap of the other arrow (2 to 4 frames) over the short pillar stops you dead and drops you on it, whenever
    // you make it (players did: the recording has one slip off it).
    const s = course.route.findIndex((n) => n.mode === 'jump' && n.y === 738);
    assert.ok(leap(course, course.route[s - 1], course.route[s]).frames <= 6);
    const tap = leap(course, course.route[s - 1], course.route[s], 3);
    assert.ok(tap.px >= 96 && tap.frames >= 40, `${tap.px} px, ${tap.frames} frames`);
  });

  it('is lower at the third pillar\'s left: tall, short, tall, then one in the air by the cliff', () => {
    const y = (line) => COURSE.lines[line][0][1];
    assert.ok(y('short') > y('pillar1') + 100 && y('short') > y('pillar2') + 100);
    assert.ok(course.finish.x > 5703 && course.finish.x < 5900, 'the posts near the cliff\'s left edge');
  });

  it('the stand in runs it about as fast as the recording (24 s), and a clean run beats it', () => {
    const rival = routeDurationMs(course.rivalRoute, { pace: course.rivalPace, ...racePace(course) });
    const best = routeDurationMs(course.route, { ...racePace(course) });
    assert.ok(rival > 20_000 && rival < 40_000, String(rival));
    assert.ok(best < rival * 0.88, `${best} against ${rival}`);
  });
});
