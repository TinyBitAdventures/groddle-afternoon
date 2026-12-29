/**
 * Canyon Run as Glitch had it (js/races/canyon-run.js): measured from players' whole-street pictures. Its size and start
 * points, that nothing in it is drawn by hand, and that both racers can run it with a plain jump, with the game's own step.
 * Run: node --test tests/race-canyon-run.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { raceCourse } from '../public/js/race-courses.js?v=d173d01e';
import { RACES } from '../public/js/races.js?v=7273be67';
import { racerRun } from './race-run-sim.js';

const c = raceCourse('canyon_run');
const root = fileURLToPath(new URL('../', import.meta.url));

describe('Canyon Run', () => {
  it('is the street at its real size, with the start points of config_prod.js', () => {
    assert.deepEqual([c.width, c.height], [10000, 1000]);
    assert.equal(RACES.canyon_run.productionTsid, 'LIF1H6AFJ9P19UJ');
    // start_points: [{x: -4672, y: -293}, {x: -4778, y: -416}], x from the middle, y up from the bottom.
    assert.ok(Math.abs(c.spawn.player.x - 328) <= 1 && Math.abs(c.spawn.player.y - 707) <= 3, JSON.stringify(c.spawn.player));
    assert.ok(Math.abs(c.spawn.rival.x - 222) <= 1 && Math.abs(c.spawn.rival.y - 584) <= 3, JSON.stringify(c.spawn.rival));
  });

  it('is built of Tiny Speck\'s pieces alone, and leaves the posts to the game', () => {
    const names = new Set(c.layout.layers.flatMap((l) => l.decos.map((d) => d[0])));
    assert.ok(names.size >= 20, `${names.size} kinds`);
    for (const n of names) {
      assert.ok(existsSync(`${root}assets-src/decos/groddle/${n}.png`), `${n} is one of the game's pieces`);
      assert.doesNotMatch(n, /finishline|quoin/);
    }
    const src = readFileSync(`${root}public/js/races/canyon-run.js`, 'utf8');
    assert.doesNotMatch(src, /Graphics|\.fill\(/, 'nothing is drawn');
  });

  it('has no quoins: the pictures with items show none', () => assert.equal(c.quoins.length, 0));

  for (const [who, at] of [['on the moss', c.spawn.player], ['on the log', c.spawn.rival]]) {
    it(`can be run from ${who} to the posts, over the floating rocks`, () => {
      // The stand in starts on the log; from the moss the way joins it where it comes down.
      const r = racerRun(c, at, at === c.spawn.rival ? c.route : c.route.slice(c.route.findIndex((n) => n.mode === 'fall') - 1));
      assert.ok(r.done, `stopped at ${JSON.stringify(r.at)} on stop ${r.stop}`);
      assert.ok(r.seconds < 60, `${r.seconds} s`);
    });
  }

  it('can be run on the ground, for a racer who misses the rocks', () => {
    const y = (x, line) => c.platforms.filter((p) => p.line === line && x >= p.x1 && x <= p.x2).map((p) => p.y1 + ((x - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1))[0];
    const s = (line, x, mode = 'walk') => ({ x, y: y(x, line), mode });
    const low = [s('ground', 328, 'start'), s('ground', 2690), s('treeLedge', 2800, 'fall'), s('treeLedge', 3080), s('outcrop', 3190, 'jump'), s('outcrop', 3270), s('shelf', 3400, 'jump'), s('shelf', 4390),
      s('valley', 4500, 'fall'), s('valley', 5520), s('stepA', 5600, 'jump'), s('stepA', 5604), s('stepB', 5680, 'jump'), s('stepB', 5684), s('wallLedge', 5770, 'jump')];
    const from = c.route.findIndex((n) => n.mode === 'climb');
    const r = racerRun(c, c.spawn.player, [...low, { ...s('wallLedge', c.route[from].x) }, ...c.route.slice(from)]);
    assert.ok(r.done, `stopped at ${JSON.stringify(r.at)} on stop ${r.stop}`);
  });
});
