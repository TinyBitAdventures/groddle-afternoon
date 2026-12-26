/**
 * Stuck press 18 (2026-12-26, Organish Chute GA9UCEFP7LD3523 at 837.74, 1841.98, speed -6.75, 0, gravity -1): the
 * trail never moved. Not the arrival spot: with
 * gravity turned over, the avatar rose into a notch of the tube's zigzag wall whose short one-way line let the feet
 * up and not back down, so js/avatar-step.js holdHead put every frame back where it began, Left or Right held.
 * Duodenal Browns has the same notch at 2194, 1908. js/avatar-step.js freeWedged takes such an avatar back the way
 * it came.
 *
 * Plays both streets at random from their arrivals (a fixed seed): from every spot reached upside down, Left and
 * Right held in turn must get somewhere. Before the fix six such runs of all five gut streets (131,000 moves) found
 * these two notches and no others.
 * Run: node --test tests/stuck-18-gut-wedge.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { enterGut, gutArrivals, gutFeatures } from './gut-sweep.js';

const ORGANISH = 'GA9UCEFP7LD3523';
const DUODENAL = 'GA9TKSRJ7LD3SGK';
/** The notches: around here (x, y), within 60 px. */
const NOTCH = { [ORGANISH]: [837, 1870], [DUODENAL]: [2190, 1900] };

/** Random moves on a street; returns { traps, freed: [{ x, y }], from the spots the avatar was freed at }. */
async function play(tsid, runs, seed) {
  const { puzzles } = await gutFeatures();
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const arrivals = gutArrivals(tsid);
  const g = await enterGut(tsid, arrivals[0].x, arrivals[0].y);
  const p = g.engine.player;
  const state = () => puzzles.gutHold(g.engine).state;
  const down = () => (Math.sign(g.api.gravity()) || 1) > 0;
  const traps = [];
  const freed = [];
  const run = (plan) => {
    const before = state().freed || 0;
    const out = g.run(plan);
    if ((state().freed || 0) > before) {
      // Where it was held: the last spot before the longest jump back.
      const j = out.findIndex((o) => Math.hypot(o.x - o.prevX, o.y - o.prevY) >= 40);
      if (j >= 0) freed.push({ x: out[j].prevX, y: out[j].prevY });
    }
    return out;
  };
  for (let r = 0; r < runs; r += 1) {
    const a = arrivals[r % arrivals.length];
    g.engine.left = null;
    if (!down()) run([{ frames: 25 }, { frames: 1, flip: true }]);
    Object.assign(p, { x: a.x, y: a.y, vx: 0, vy: 0, onGround: false });
    g.engine.left = null;
    for (let k = 0; k < 40 && !g.engine.left; k += 1) {
      run([{ frames: 10 + Math.floor(rnd() * 70), dir: rnd() < 0.45 ? -1 : rnd() < 0.8 ? 1 : 0, jump: rnd() < 0.35 }]);
      if (g.engine.left || down()) continue;
      const at = { x: p.x, y: p.y };
      const tried = [-1, 1, -1, 1].flatMap((dir) => run([{ frames: 110, dir }]));
      if (g.engine.left) break;
      const xs = tried.map((o) => o.x);
      const ys = tried.map((o) => o.y);
      if (Math.max(...xs) - Math.min(...xs) < 30 && Math.max(...ys) - Math.min(...ys) < 90) traps.push(`${tsid} ${Math.round(at.x)},${Math.round(at.y)}`);
    }
  }
  g.clear();
  return { traps, freed };
}

describe('stuck press 18: no notch of a gut tube holds an avatar for good upside down', () => {
  for (const tsid of [ORGANISH, DUODENAL]) {
    it(`${tsid}: Left and Right always get somewhere, and only the notch ever sends anyone back`, async () => {
      const { traps, freed } = await play(tsid, 40, 11);
      assert.deepEqual(traps, []);
      assert.ok(freed.length > 0, 'the notch was met (or this seed no longer proves anything)');
      const [nx, ny] = NOTCH[tsid];
      for (const f of freed) assert.ok(Math.hypot(f.x - nx, f.y - ny) < 60, `sent back from ${Math.round(f.x)}, ${Math.round(f.y)}`);
    });
  }
});
