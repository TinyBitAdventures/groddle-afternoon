/**
 * Space Race (public/js/races/space-race.js) as players' whole-street pictures have it: Tiny Speck's own pieces, the
 * start points GSJS gives, and both racers' ways run with the game's own step (js/avatar-step.js), no Triple Jump.
 * Run: node --test tests/race-space-race.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { COURSE } from '../public/js/races/space-race.js?v=60a040c4';
import { GLITCH_RUN, measuredCourse } from '../public/js/races/measured.js?v=f3cf137f';
import { racePace, routeDurationMs } from '../public/js/races.js?v=060fe935';
import { platformUnder } from '../public/js/race-courses.js?v=cf27faf7';
import { leapWindow, linesThatCanFinish } from './fixtures/race-leaps.js';
import { racerRun } from './race-run-sim.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const course = measuredCourse(COURSE);
const routes = { player: course.route, rival: course.rivalRoute };
const piece = (n) => existsSync(join(root, `assets/decos/groddle/${n}.webp`)) || existsSync(join(root, `assets/decos/animated/${n}.webp`));

describe('Space Race, measured', () => {
  it('is the real street: its size, start points, run and floaty fall', () => {
    assert.deepEqual([course.width, course.height], [8000, 1000]);
    // config_prod.js multiplayer_quest_locations space_race: { -3940, -340 } and { -3940, -485 }, x from the middle, y up
    // from the bottom; each racer lands on the walkway under the point.
    assert.deepEqual([course.spawn.player.x - 4000, course.spawn.rival.x - 4000], [-3940, -3940]);
    assert.equal(course.spawn.player.y - course.spawn.rival.y, 485 - 340);
    for (const [s, y] of [[course.spawn.player, 340], [course.spawn.rival, 485]]) assert.ok(s.y >= 1000 - y && s.y - (1000 - y) <= 30, String(s.y));
    assert.equal(course.gravity, 0.62);
    assert.equal(course.speed, GLITCH_RUN);
    assert.equal(course.floor.kind, 'void', 'a fall into space puts you back at your checkpoint');
  });

  it('is built of pieces, nothing drawn, and leaves the finish posts to the game', () => {
    const decos = COURSE.layout.layers.flatMap((l) => l.decos);
    assert.ok(decos.length > 90, String(decos.length));
    assert.deepEqual([...new Set(decos.map((d) => d[0]))].filter((n) => !piece(n)), []);
    assert.ok(!decos.some((d) => /finishline|quoin/.test(d[0])));
    assert.doesNotMatch(readFileSync(join(root, 'js/races/space-race.js'), 'utf8'), /Graphics|\.fill\(/);
    assert.deepEqual([course.decor, course.props], [[], []]);
    assert.equal(course.quoins.length, 0, 'the picture with items shows none');
  });

  it('shows each cyan slab with its own animation, and stands on it only while it shows', () => {
    const slabs = COURSE.layout.layers.flatMap((l) => l.decos).filter((d) => /^platform_3_ani/.test(d[0]));
    assert.deepEqual(slabs.map((d) => d[7]).sort(), Object.keys(COURSE.comes).sort());
    for (const d of slabs) assert.equal(COURSE.comes[d[7]].anim, d[0]);
    for (const route of Object.values(routes)) for (const n of route) assert.ok(!course.platforms.some((p) => p.comes && platformUnder([p], n.x, n.y, 4)), `a route stop on a slab ${n.x},${n.y}`);
  });

  it('stands every stop, checkpoint, start and the posts on a line', () => {
    const solid = course.platforms.filter((p) => !p.hazard && !p.comes);
    for (const [who, route] of Object.entries(routes)) for (const n of route) assert.ok(platformUnder(solid, n.x, n.y, 4), `${who} ${n.mode} ${n.x},${n.y}`);
    for (const p of [...course.checkpoints, course.finish, course.spawn.player, course.spawn.rival]) assert.ok(platformUnder(solid, p.x, p.y, 4), `${p.x},${p.y}`);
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
      const r = racerRun(course, course.spawn[who], route);
      assert.ok(r.done, `stopped at ${JSON.stringify(r.at)} on stop ${r.stop}`);
      assert.ok(r.seconds < 60, `${r.seconds} s`);
    });
  }

  it('never traps anybody: the posts can be reached from every ledge', () => {
    const solid = { ...course, platforms: course.platforms.filter((p) => !p.comes) };
    assert.deepEqual(linesThatCanFinish(solid, 'finish').stuck, []);
  });

  it('ends at the posts for both, and the stand in takes a fair time', () => {
    for (const route of Object.values(routes)) assert.deepEqual([route.at(-1).x, route.at(-1).y], [course.finish.x, course.finish.y]);
    const rival = routeDurationMs(course.rivalRoute, { pace: course.rivalPace, ...racePace(course) });
    const best = routeDurationMs(course.route, { ...racePace(course) });
    assert.ok(rival > 25_000 && rival < 90_000, String(rival));
    assert.ok(best < rival * 0.88, `${best} against ${rival}`);
  });
});
