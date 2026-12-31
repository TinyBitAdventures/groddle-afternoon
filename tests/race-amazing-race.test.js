/**
 * The Amazing Race (public/js/races/amazing-race.js) as players' whole-street pictures have it: Tiny Speck's own pieces,
 * the start points GSJS gives, and both ways up run with the game's own step (js/avatar-step.js), no Triple Jump.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { COURSE } from '../public/js/races/amazing-race.js?v=5a047dcd';
import { GLITCH_RUN, measuredCourse } from '../public/js/races/measured.js?v=f3cf137f';
import { racePace, routeDurationMs } from '../public/js/races.js?v=0e90e773';
import { platformUnder } from '../public/js/race-courses.js?v=cf27faf7';
import { leapWindow, linesThatCanFinish } from './fixtures/race-leaps.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const course = measuredCourse(COURSE);
const ARROWS = 17;
const routes = { player: course.route, rival: course.rivalRoute };

describe('The Amazing Race, measured', () => {
  it('is the real street: its size, start points, run and gravity', () => {
    assert.deepEqual([course.width, course.height], [2000, 4000]);
    // config_prod.js multiplayer_quest_locations amazing_race: { -575, 1897 } and { 591, 1897 }, from the middle.
    assert.deepEqual([course.spawn.player.x - 1000, course.spawn.rival.x - 1000], [-575, 591]);
    for (const s of Object.values(course.spawn)) assert.ok(Math.abs(s.y - 2000 - 1897) <= 6, String(s.y));
    assert.equal(course.gravity, 1);
    assert.equal(course.speed, GLITCH_RUN);
    assert.equal(course.floor.kind, 'ground', 'a fall lands lower on the climb, never sends you back');
  });

  it('is built of pieces, nothing drawn, and leaves the finish posts to the game', () => {
    const decos = COURSE.layout.layers.flatMap((l) => l.decos);
    assert.ok(decos.length > 100, String(decos.length));
    const missing = [...new Set(decos.map((d) => d[0]))].filter((n) => !existsSync(join(root, `assets/decos/groddle/${n}.webp`)));
    assert.deepEqual(missing.filter((n) => n !== 'groddle_up_arrows'), []);
    assert.ok(!decos.some((d) => /finishline/.test(d[0])));
    assert.equal(decos.filter((d) => d[0] === 'groddle_up_arrows').length, ARROWS, 'the white arrows that show the way');
    assert.deepEqual([course.decor, course.props], [[], []]);
  });

  it('stands every stop, checkpoint, start and the posts on a line', () => {
    for (const [who, route] of Object.entries(routes)) {
      for (const n of route) {
        if (n.mode === 'climb') assert.ok(course.walls.some((w) => Math.abs(w.x - n.x) < 2 && n.y >= w.yTop && n.y <= w.yBot), `${who} climb ${n.x},${n.y}`);
        else assert.ok(platformUnder(course.platforms, n.x, n.y, 4), `${who} ${n.mode} ${n.x},${n.y}`);
      }
    }
    for (const p of [...course.checkpoints, ...course.rivalCheckpoints, course.finish, course.spawn.player, course.spawn.rival]) assert.ok(platformUnder(course.platforms, p.x, p.y, 4), `${p.x},${p.y}`);
    assert.equal(course.checkpoints.length, course.rivalCheckpoints.length);
  });

  for (const [who, route] of Object.entries(routes)) {
    it(`every leap of the ${who}'s way can be made at a run, with room to spare`, () => {
      route.forEach((b, i) => {
        if (b.mode !== 'jump') return;
        const w = leapWindow(course, route[i - 1], b);
        assert.ok(w >= 40, `${i}: ${route[i - 1].x},${route[i - 1].y} to ${b.x},${b.y}: ${w} px`);
      });
    });
  }

  it('never traps anybody: the posts can be reached from every ledge', () => {
    assert.deepEqual(linesThatCanFinish(course, 'summitR').stuck, []);
  });

  it('ends at the posts for both, and the stand in takes a fair time', () => {
    for (const route of Object.values(routes)) assert.deepEqual([route.at(-1).x, route.at(-1).y], [course.finish.x, course.finish.y]);
    assert.equal(course.route.length, course.rivalRoute.length);
    const rival = routeDurationMs(course.rivalRoute, { pace: course.rivalPace, ...racePace(course) });
    const best = routeDurationMs(course.route, { ...racePace(course) });
    assert.ok(rival > 30_000 && rival < 90_000, String(rival));
    assert.ok(best < rival * 0.88, `${best} against ${rival}`);
  });

  it('keeps the quoins the pictures show: six iMG over the left rock, three mood over the last gap', () => {
    assert.equal(course.quoins.filter((q) => q.type === 'xp').length, 6);
    assert.equal(course.quoins.filter((q) => q.type === 'mood').length, 3);
  });
});
