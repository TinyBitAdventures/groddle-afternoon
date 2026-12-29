/**
 * Time Warp as Glitch had it (js/races/time-warp.js): measured from players' whole-street pictures. Its size and start
 * points, that nothing in it is drawn by hand, and that both racers can run it with a plain jump, with the game's own step.
 * Run: node --test tests/race-time-warp.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { raceCourse } from '../public/js/race-courses.js?v=d173d01e';
import { RACES } from '../public/js/races.js?v=7273be67';
import { racerRun } from './race-run-sim.js';

const c = raceCourse('time_warp');
const root = fileURLToPath(new URL('../', import.meta.url));
const lineY = (line, x) => c.platforms.filter((p) => p.line === line && x >= p.x1 && x <= p.x2).map((p) => p.y1 + ((x - p.x1) / (p.x2 - p.x1)) * (p.y2 - p.y1))[0];
const s = (line, x, mode = 'walk') => ({ x, y: lineY(line, x), mode });

describe('Time Warp', () => {
  it('is the street at its real size, with the start points of config_prod.js', () => {
    assert.deepEqual([c.width, c.height], [10000, 1000]);
    assert.equal(RACES.time_warp.productionTsid, 'LHV1BDAMK142HAO');
    // start_points: [{x: -4745, y: -95}, {x: -4745, y: -243}], x from the middle, y up from the bottom.
    assert.deepEqual(c.spawn, { player: { x: 255, y: 905 }, rival: { x: 255, y: 757 } });
  });

  it('is built of Tiny Speck\'s pieces alone, and leaves the posts to the game', () => {
    const names = new Set(c.layout.layers.flatMap((l) => l.decos.map((d) => d[0])));
    assert.ok(names.size >= 30, `${names.size} kinds`);
    for (const n of names) {
      assert.ok(existsSync(`${root}assets-src/decos/groddle/${n}.png`), `${n} is one of the game's pieces`);
      assert.doesNotMatch(n, /finishline|quoin/);
    }
    const src = readFileSync(`${root}public/js/races/time-warp.js`, 'utf8');
    assert.doesNotMatch(src, /Graphics|\.fill\(/, 'nothing is drawn');
  });

  it('has no quoins: the pictures with items show none', () => assert.equal(c.quoins.length, 0));

  it('runs through the statue pieces in the picture\'s order: the foot, the face, the head, the peace hand', () => {
    // races.test.js asks the older builder's decor for this; a measured course has it in its layout.
    const statues = c.layout.layers.flatMap((l) => l.decos).filter((d) => /^statue_/.test(d[0])).sort((a, b) => a[1] - b[1]).map((d) => d[0]);
    assert.deepEqual(statues, ['statue_foot_2', 'statue_head_1', 'statue_head_2', 'statue_handpeace']);
  });

  it('has its two slime ladders where the art hangs them', () => {
    const tiles = c.layout.layers.flatMap((l) => l.decos).filter((d) => /^arbito_ladder_tile/.test(d[0]));
    for (const w of c.walls) {
      const on = tiles.filter((d) => Math.abs(d[1] - w.x) < 12);
      assert.ok(on.length >= 5, `tiles at ${w.x}`);
      assert.ok(Math.min(...on.map((d) => d[2] - d[4])) <= w.yTop + 70, `top of the ladder at ${w.x}`);
    }
  });

  for (const [who, at] of [['on the grass', c.spawn.player], ['on the foot', c.spawn.rival]]) {
    it(`can be run from ${who} to the posts, over the islands`, () => {
      const r = racerRun(c, at, at === c.spawn.rival ? c.route : c.route.slice(c.route.findIndex((n) => n.mode === 'fall') - 1));
      assert.ok(r.done, `stopped at ${JSON.stringify(r.at)} on stop ${r.stop}`);
      assert.ok(r.seconds < 60, `${r.seconds} s`);
    });
  }

  it('has the grass under everything, to the end', () => {
    for (let x = 0; x <= c.width; x += 20) assert.ok(lineY('ground', x) > 0, `no grass at ${x}`);
  });

  it('gives a racer who fell the ways back up of the recording: the broken columns, and the hill to the slide', () => {
    const columns = [s('ground', 2000, 'start'), s('ground', 2030), s('columnA', 2130, 'jump'), s('columnA', 2182), s('columnB', 2430, 'jump'), s('columnB', 2528), s('columnC', 2770, 'jump'), s('columnC', 2888), s('columnD', 3084, 'jump'),
      s('columnD', 3108), { x: 3108, y: 356, mode: 'climb' }];
    let r = racerRun(c, columns[0], columns);
    assert.ok(r.done || r.stop === columns.length - 1, `columns: stopped at ${JSON.stringify(r.at)} on stop ${r.stop}`);
    r = racerRun(c, s('ground', 4900), [s('ground', 4900, 'start'), s('ground', 5110), s('slide', 5250, 'jump')]);
    assert.ok(r.done, `slide: stopped at ${JSON.stringify(r.at)} on stop ${r.stop}`);
  });
});
