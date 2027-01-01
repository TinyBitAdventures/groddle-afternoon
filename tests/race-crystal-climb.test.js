/**
 * Crystal Climb (public/js/races/crystal-climb.js) as players' whole-street pictures have it: Tiny Speck's own glass, crystal
 * and slab pieces, the start points GSJS gives, both ways up run with the game's own step (js/avatar-step.js), no Triple
 * Jump, the cyan slabs coming and going with their own animation, and nobody needing one. (Replaces, for the measured
 * course, races.test.js "gives Crystal Climb the street map's shape", which reads the older builder's glassLadder walls.)
 * Run: node --test tests/race-crystal-climb.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { COURSE } from '../public/js/races/crystal-climb.js?v=d0600a26';
import { GLITCH_RUN, measuredCourse } from '../public/js/races/measured.js?v=f3cf137f';
import { racePace, routeDurationMs } from '../public/js/races.js?v=9f77d5be';
import { platformUnder } from '../public/js/race-courses.js?v=cf27faf7';
import { leapWindow, linesThatCanFinish } from './fixtures/race-leaps.js';
import { racerRun } from './race-run-sim.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const course = measuredCourse(COURSE);
const routes = { player: course.route, rival: course.rivalRoute };
const decos = COURSE.layout.layers.flatMap((l) => l.decos);
const solid = course.platforms.filter((p) => !p.hazard);
const slabs = Object.keys(COURSE.comes);
const fixed = solid.filter((p) => !slabs.includes(p.line));
const art = (n) => existsSync(join(root, `assets/decos/groddle/${n}.webp`)) || existsSync(join(root, `assets/decos/animated/${n}.webp`));

describe('Crystal Climb, measured', () => {
  it('is the real street: its size, start points, run and fall', () => {
    assert.deepEqual([course.width, course.height], [2000, 4000]);
    // config_prod.js multiplayer_quest_locations crystal_climb: { 655, -165 } and { -655, -165 }, x from the middle, y up
    // from the bottom; both drop onto the floor under the point.
    assert.deepEqual([course.spawn.player.x - 1000, course.spawn.rival.x - 1000].sort((a, b) => a - b), [-655, 655]);
    for (const s of Object.values(course.spawn)) assert.ok(s.y >= 4000 - 165 && s.y - (4000 - 165) <= 30, String(s.y));
    assert.equal(course.gravity, 1);
    assert.equal(course.speed, GLITCH_RUN);
  });

  it('is built of pieces, nothing drawn, and leaves the finish posts to the game', () => {
    assert.ok(decos.length > 200, String(decos.length));
    assert.deepEqual([...new Set(decos.map((d) => d[0]))].filter((n) => !art(n)), []);
    assert.ok(!decos.some((d) => /finishline|quoin/.test(d[0])));
    assert.doesNotMatch(readFileSync(join(root, 'js/races/crystal-climb.js'), 'utf8'), /Graphics|\.fill\(/);
    assert.deepEqual([course.decor, course.props], [[], []]);
  });

  it('has the glass stairs, the faint arrows and one animated slab for every slab line', () => {
    const count = (n) => decos.filter((d) => d[0] === n).length;
    assert.ok(count('step_1a') >= 40, String(count('step_1a')));
    assert.equal(count('arbito_arrow_2'), 13);
    const ids = decos.filter((d) => /^platform_3b?_ani2?$/.test(d[0])).map((d) => d[7]).sort();
    assert.deepEqual(ids, [...slabs].sort());
    for (const id of slabs) assert.equal(decos.find((d) => d[7] === id)[0], COURSE.comes[id].anim, id);
  });

  it('stands every stop, checkpoint, start and the posts on a line that stays', () => {
    for (const [who, route] of Object.entries(routes)) {
      for (const n of route) {
        if (n.mode === 'climb') assert.ok(course.walls.some((w) => Math.abs(w.x - n.x) < 2 && n.y >= w.yTop - 12 && n.y <= w.yBot), `${who} climb ${n.x},${n.y}`);
        else assert.ok(platformUnder(fixed, n.x, n.y, 4), `${who} ${n.mode} ${n.x},${n.y}`);
      }
    }
    for (const p of [...course.checkpoints, ...course.rivalCheckpoints, course.finish, course.spawn.player, course.spawn.rival]) assert.ok(platformUnder(fixed, p.x, p.y, 4), `${p.x},${p.y}`);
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
      // A leg at a time, each from the top of a ladder (race-run-sim.js keeps a climber's off-ladder hop for the next leap).
      const legs = [[]];
      for (const n of route) { legs.at(-1).push(n); if (n.mode === 'climb') legs.push([{ ...n, mode: 'start' }]); }
      let seconds = 0;
      for (const leg of legs.filter((l) => l.length > 1 && platformUnder(solid, l[0].x, l[0].y + 6, 8))) {
        const r = racerRun(course, leg[0], leg.at(-1).mode === 'climb' ? leg.slice(0, -1) : leg);
        assert.ok(r.done, `stopped at ${JSON.stringify(r.at)} on stop ${r.stop} of the leg from ${leg[0].x},${leg[0].y}`);
        seconds += r.seconds;
      }
      assert.ok(seconds < 75, `${seconds} s`);
    });
  }

  it('never traps anybody, slabs or no slabs: the posts can be reached from every ledge that stays', () => {
    const still = { ...course, platforms: course.platforms.filter((p) => !slabs.includes(p.line)) };
    assert.deepEqual(linesThatCanFinish(still, 'summit').stuck, []);
  });

  it('ends at the posts for both, and the stand in takes a fair time', () => {
    for (const route of Object.values(routes)) assert.deepEqual([route.at(-1).x, route.at(-1).y], [course.finish.x, course.finish.y]);
    const rival = routeDurationMs(course.rivalRoute, { pace: course.rivalPace, ...racePace(course) });
    const best = routeDurationMs(course.route, { ...racePace(course) });
    assert.ok(rival > 25_000 && rival < 100_000, String(rival));
    assert.ok(best < rival * 0.9, `${best} against ${rival}`);
  });

  it('keeps the Favor quoin where the picture with items shows it', () => {
    assert.equal(course.quoins.length, 1);
    const q = course.quoins[0];
    assert.ok(q.type === 'favor' && Math.abs(q.x - 1647) < 30 && Math.abs(q.y - 1365) < 30, JSON.stringify(q));
  });
});
