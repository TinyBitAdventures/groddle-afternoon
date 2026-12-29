/**
 * Grab 'Em Good (public/js/races/grab-em-good.js) as players' whole-street pictures have it: Tiny Speck's own forest
 * pieces, the start points GSJS gives, the 71 quoins where the picture with items has them, every bough reachable with a
 * plain jump (no Triple Jump), and both stand ins' ways run with the game's own step (js/avatar-step.js). (Replaces, for
 * the measured course, races.test.js "lays 71 quoins: 35 on each tree" and "starts both racers on the shared mound,
 * mirrored", which read the older builder's mirrored trees: the real ones are not mirror images.)
 * Run: node --test tests/race-grab-em-good.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { COURSE } from '../public/js/races/grab-em-good.js?v=9b952599';
import { GLITCH_RUN, measuredCourse } from '../public/js/races/measured.js?v=f3cf137f';
import { quoinGrabTarget } from '../public/js/races.js?v=7273be67';
import { platformUnder } from '../public/js/race-courses.js?v=d173d01e';
import { leapWindow, linesThatCanFinish } from './fixtures/race-leaps.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const course = measuredCourse(COURSE);
const routes = { player: course.route, rival: course.rivalRoute };
const decos = COURSE.layout.layers.flatMap((l) => l.decos);
const solid = course.platforms.filter((p) => !p.hazard);

describe("Grab 'Em Good, measured", () => {
  it('is the real street: its size, start points, run and fall', () => {
    assert.deepEqual([course.width, course.height], [1200, 2000]);
    // config_prod.js multiplayer_quest_locations grab_em_good: { -319, 757 } and { 356, 753 }, x from the middle; the
    // picture's racers stand there on the grass, 1000 px under the street's top.
    assert.deepEqual([course.spawn.player.x - 600, course.spawn.rival.x - 600], [-319, 356]);
    assert.deepEqual([course.spawn.player.y - 1000, course.spawn.rival.y - 1000].map((v) => Math.abs(v - 757) <= 6), [true, true]);
    assert.equal(course.kind, 'quoins');
    assert.equal(course.gravity, 1);
    assert.equal(course.speed, GLITCH_RUN);
  });

  it('is built of pieces, nothing drawn', () => {
    assert.ok(decos.length > 60, String(decos.length));
    assert.deepEqual([...new Set(decos.map((d) => d[0]))].filter((n) => !existsSync(join(root, `assets/decos/groddle/${n}.webp`))), []);
    assert.ok(!decos.some((d) => /finishline|quoin/.test(d[0])));
    assert.doesNotMatch(readFileSync(join(root, 'js/races/grab-em-good.js'), 'utf8'), /Graphics|\.fill\(/);
    assert.deepEqual([course.decor, course.props], [[], []]);
    const count = (n) => decos.filter((d) => d[0] === n).length;
    assert.equal(count('tree_stack_trunk'), 2, 'two trees');
    assert.equal(count('wood_platform'), 2, 'the two shelves');
  });

  it('lays the 71 quoins of the picture with items: 35 a side and one shared, and clearing yours and the shared one settles it', () => {
    assert.equal(course.quoins.length, 71);
    const count = (owner) => course.quoins.filter((q) => q.owner === owner).length;
    assert.deepEqual([count('you'), count('rival'), count('shared')], [35, 35, 1]);
    assert.equal(count('you') + count('shared'), quoinGrabTarget(71));
    for (const q of course.quoins) assert.ok(q.x > 0 && q.x < 1200 && q.y > 150 && q.y < 1650, JSON.stringify(q));
    assert.equal(new Set(course.quoins.map((q) => `${q.x},${q.y}`)).size, 71);
  });

  it('lets somebody reach every quoin: a stand in takes each one on its way', () => {
    // (but one: the column off the top left bough is taken by steering right in the fall, which no stand in does)
    const steered = course.quoins.filter((q) => q.at == null && q.rivalAt == null);
    assert.ok(steered.length <= 1 && steered.every((q) => q.x < 120 && q.y > 450 && q.y < 600), JSON.stringify(steered));
    // and each taken from a stand where a jump (142 px, plus the 118 px a grab reaches over the head) gets to it
    for (const q of course.quoins) {
      const near = solid.some((p) => { for (let x = Math.max(p.x1, q.x - 40); x <= Math.min(p.x2, q.x + 40); x += 4) { const y = p.y1 + ((x - p.x1) / Math.max(1, p.x2 - p.x1)) * (p.y2 - p.y1); if (q.y <= y + 18 && q.y >= y - 260) return true; } return false; });
      const falls = q.x < 120 && q.y > 450 && q.y < 600; // the column off the top left bough, taken on the way down
      assert.ok(near || falls, `${q.x},${q.y}`);
    }
  });

  it('stands every stop and both starts on a line', () => {
    for (const [who, route] of Object.entries(routes)) for (const n of route) assert.ok(platformUnder(solid, n.x, n.y, 4), `${who} ${n.mode} ${n.x},${n.y}`);
    for (const p of [course.spawn.player, course.spawn.rival]) assert.ok(platformUnder(solid, p.x, p.y, 4), `${p.x},${p.y}`);
    for (const n of [...course.route, ...course.rivalRoute]) assert.ok(n.x >= 24 && n.x <= course.width - 24, `route x ${n.x}`);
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

  it('never traps anybody: every bough and branch can be climbed to from the grass, and left back to it', () => {
    // From every line the top of the left tree can be reached, and from it (falling) the grass, so nobody is ever stuck.
    assert.deepEqual(linesThatCanFinish(course, 'l_top').stuck, []);
    assert.deepEqual(linesThatCanFinish(course, 'ground').stuck, []);
  });
});
