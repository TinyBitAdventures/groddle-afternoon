/**
 * Star Sprint (public/js/races/star-sprint.js) as players' whole-street pictures have it: Tiny Speck's own pieces, the
 * start points GSJS gives, both ways up run with the game's own step (js/avatar-step.js), no Triple Jump, and the slide
 * a way up, as its arrow says. (Replaces, for the measured course, races.test.js "makes Star Sprint's planet a trap", which reads the
 * older builder's rainbow slide and planet decor.)
 * Run: node --test tests/race-star-sprint.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { COURSE } from '../public/js/races/star-sprint.js?v=60895a16';
import { GLITCH_RUN, measuredCourse } from '../public/js/races/measured.js?v=f3cf137f';
import { racePace, routeDurationMs } from '../public/js/races.js?v=060fe935';
import { platformUnder } from '../public/js/race-courses.js?v=cf27faf7';
import { leapWindow, linesThatCanFinish } from './fixtures/race-leaps.js';
import { racerRun } from './race-run-sim.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const course = measuredCourse(COURSE);
const routes = { player: course.route, rival: course.rivalRoute };
const decos = COURSE.layout.layers.flatMap((l) => l.decos);
const solid = course.platforms.filter((p) => !p.hazard);
const lineOf = (x, y) => solid.find((p) => platformUnder([p], x, y, 4))?.line;

describe('Star Sprint, measured', () => {
  it('is the real street: its size, start points, run and fall', () => {
    assert.deepEqual([course.width, course.height], [2000, 4000]);
    // config_prod.js multiplayer_quest_locations star_sprint: { 60, -375 } and { -100, -375 }, x from the middle, y up from
    // the bottom; both drop onto the grass hill under the point.
    assert.deepEqual([course.spawn.player.x - 1000, course.spawn.rival.x - 1000], [60, -100]);
    for (const s of Object.values(course.spawn)) assert.ok(s.y >= 4000 - 375 && s.y - (4000 - 375) <= 40, String(s.y));
    assert.equal(course.gravity, 0.85);
    assert.equal(course.speed, GLITCH_RUN);
    assert.equal(course.floor.kind, 'ground', 'a fall lands lower on the course or on the grass');
  });

  it('is built of pieces, nothing drawn, and leaves the finish posts to the game', () => {
    assert.ok(decos.length > 120, String(decos.length));
    assert.deepEqual([...new Set(decos.map((d) => d[0]))].filter((n) => !existsSync(join(root, `assets/decos/groddle/${n}.webp`))), []);
    assert.ok(!decos.some((d) => /finishline|quoin/.test(d[0])));
    assert.doesNotMatch(readFileSync(join(root, 'js/races/star-sprint.js'), 'utf8'), /Graphics|\.fill\(/);
    assert.deepEqual([course.decor, course.props], [[], []]);
  });

  it('has the planet, its slide, the slimy ladders and the faint arrows the pictures show', () => {
    const count = (n) => decos.filter((d) => d[0] === n).length;
    assert.equal(count('planet_1_back'), 1);
    assert.equal(count('planet_1_front'), 1);
    assert.equal(count('arbito_arrow_2'), 8);
    assert.ok(count('arbito_ladder_tile_center_01_stone') + count('arbito_ladder_tile_center_02_stone') + count('arbito_ladder_tile_center_03_stone') > 50);
    assert.equal(course.walls.length, 7);
  });

  it('stands every stop, checkpoint, start and the posts on a line', () => {
    for (const [who, route] of Object.entries(routes)) {
      for (const n of route) {
        if (n.mode === 'climb') assert.ok(course.walls.some((w) => Math.abs(w.x - n.x) < 2 && n.y >= w.yTop - 12 && n.y <= w.yBot), `${who} climb ${n.x},${n.y}`);
        else assert.ok(platformUnder(solid, n.x, n.y, 4), `${who} ${n.mode} ${n.x},${n.y}`);
      }
    }
    for (const p of [...course.checkpoints, ...course.rivalCheckpoints, course.finish, course.spawn.player, course.spawn.rival]) assert.ok(platformUnder(solid, p.x, p.y, 4), `${p.x},${p.y}`);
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

    it(`can be run by keys from the ${who}'s start to the posts`, () => {
      // A leg at a time, each from the top of a ladder (race-run-sim.js keeps a climber's off-ladder hop for the next leap
      // even after a walk, so a whole run with ladders in it would hop where a racer jumps).
      const legs = [[]];
      for (const n of route) { legs.at(-1).push(n); if (n.mode === 'climb') legs.push([{ ...n, mode: 'start' }]); }
      let seconds = 0;
      // A ladder with no line at its top (the last one, by the posts) is left by the off-ladder hop, which the trap sweep
      // below runs (fixtures/race-leaps.js linesThatCanFinish); racerRun has no hop.
      for (const leg of legs.filter((l) => l.length > 1 && platformUnder(solid, l[0].x, l[0].y + 6, 8))) {
        const r = racerRun(course, leg[0], leg.at(-1).mode === 'climb' ? leg.slice(0, -1) : leg);
        assert.ok(r.done, `stopped at ${JSON.stringify(r.at)} on stop ${r.stop} of the leg from ${leg[0].x},${leg[0].y}`);
        seconds += r.seconds;
      }
      assert.ok(seconds < 60, `${seconds} s`);
    });
  }

  it('never traps anybody: the posts can be reached from every ledge', () => {
    assert.deepEqual(linesThatCanFinish(course, 'finish').stuck, []);
  });

  it('runs the rival up the slide, where the arrow under it points', () => {
    const up = course.rivalRoute.filter((n) => lineOf(n.x, n.y) === 'slide');
    assert.ok(up.length >= 2 && up.at(-1).y < up[0].y, 'up the slide');
    const arrow = decos.find((d) => d[0] === 'arbito_arrow_2' && Math.abs(d[1] - 960) < 60 && Math.abs(d[2] - 2340) < 60);
    assert.ok(arrow, 'the arrow at the slide\'s foot');
  });

  it('ends at the posts for both, and the stand in takes a fair time', () => {
    for (const route of Object.values(routes)) assert.deepEqual([route.at(-1).x, route.at(-1).y], [course.finish.x, course.finish.y]);
    const rival = routeDurationMs(course.rivalRoute, { pace: course.rivalPace, ...racePace(course) });
    const best = routeDurationMs(course.route, { ...racePace(course) });
    assert.ok(rival > 25_000 && rival < 90_000, String(rival));
    assert.ok(best < rival * 0.88, `${best} against ${rival}`);
  });

  it('keeps the three iMG quoins behind the planet, where the picture with items shows them', () => {
    assert.equal(course.quoins.length, 3);
    for (const q of course.quoins) assert.ok(q.type === 'xp' && q.x < 100 && q.y > 2040 && q.y < 2110, JSON.stringify(q));
  });
});
