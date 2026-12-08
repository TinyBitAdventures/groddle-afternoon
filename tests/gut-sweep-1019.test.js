/**
 * #1019 (second review of v0.97.0): two leftovers on the gut streets, and the sweep that covers
 * their class on all five.
 *
 * 1. Organish Chute: flip at x 747, then hold Left or Right, and the avatar slid diagonally through
 *    the one-way plat_1352148177005 into the rock and out into the next tube. The hold under the
 *    ceilings (gut-gravity.js pinToCeiling) ran once a game tick in puzzles-feature, after the
 *    movement sub-steps, and its move along a ceiling was checked against nothing; a short steep
 *    floor line (51 px, under street-model.js STEEP_SIDE_MIN_LEN) was no side. Glitch's foot circle
 *    met every pc_solid_from_top line from above at any angle and length (AvatarPhysicsHandler.as
 *    957-963), its head circle the solid-from-bottom ones from below (1005-1031).
 * 2. Greyving Grays: jumping right on entry sent the traveller back to Buna Belt. tube_top filled the
 *    top chamber to just over the floor the door from Buna Belt sets a traveller down on (316, 589),
 *    and Space on a gut street jumps and turns gravity over, so the jump carried them up into it.
 *    Glitch's should_tp_top sends whoever reaches it to Buna Belt (LA9U27HN7LD3FVE.xml: delete
 *    pc.startedAT; pc.teleportToLocation('LIF153KDV872SE5', -297, -147)); where its box stood was
 *    not archived. The exit is the chamber's left end, under the Buna Belt signpost (19, 458).
 *
 * The sweep, on every gut street: from every floor the reach model reaches (every SWEEP_STEP px),
 * turn gravity over and go straight up, up and left, up and right, and run along the floor each
 * way and turn over; and from every arrival, rise and drift each way and turn back. The feet never
 * cross a floor line from above, the top never crosses a ceiling from below (gut-sweep.js
 * passesThrough). From every arrival, one press (a jump, a turn over, a walk) sends nobody back
 * except walking to the end box beside them.
 * Run: node --test tests/gut-sweep-1019.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GUTS, RAW, enterGut, gutArrivals, loadStreet, passesThrough } from './gut-sweep.js';
import { reachStreet } from '../public/js/builder/reach-graph.js?v=77749cb6';
import { GUT_ROOF_LINES } from '../public/js/gut-gravity.js?v=a4f3939b';
import { triggerHit } from '../public/js/puzzle-triggers.js?v=cbd88d94';
import { shippedArrivals } from '../tools/builder/calibrate.mjs';
import { shippedStreetFiles } from '../tools/builder/validator-context.mjs';

const ORGANISH = 'GA9UCEFP7LD3523';
const GREYVING = 'GA9U27HN7LD3FVE';
const BUNA = 'GIF153KDV872SE5';
const SWEEP_STEP = 160;
const roof = (tsid) => new Set(GUT_ROOF_LINES[tsid] || []);
const leaks = (w, frames, tsid) => passesThrough(frames, w.lines, { roof: roof(tsid), walls: w.barriers });
const say = (o) => `${o.point} through ${o.line.id} (pc_perm ${o.line.pcPerm}) from ${o.from}, ${Math.round(o.depth)} px, at (${Math.round(o.x)}, ${Math.round(o.y)})`;

describe('#1019 the gut streets: nothing through a one-way line with gravity turned over, no exit but the ends', () => {
  it('repro: Organish Chute, flip at x 747 and hold Left, then Right: no slide through plat_..005, at any frame rate', async () => {
    const ends = [];
    for (const framesPerTick of [1, 2, 3]) {
      for (const plan of [
        [{ frames: 60 }, { frames: 2, flip: true }, { frames: 60 }, { frames: 120, dir: -1 }, { frames: 200, dir: 1 }],
        [{ frames: 60 }, { frames: 2, flip: true }, { frames: 240, dir: -1 }],
        [{ frames: 60 }, { frames: 2, flip: true }, { frames: 240, dir: 1 }],
      ]) {
        const w = await enterGut(ORGANISH, 747, 2600, { framesPerTick });
        const frames = w.run(plan);
        assert.deepEqual(leaks(w, frames, ORGANISH).map(say), [], `${framesPerTick} frames a tick`);
        assert.ok(!frames.some((f) => f.x > 1300 && f.y < 600), 'not out in the next tube over (main: 1404, 478)');
        if (plan.length === 5) ends.push(`${Math.round(frames.at(-1).x)},${Math.round(frames.at(-1).y)}`);
        w.clear();
      }
    }
    // The hold runs in every movement sub-step now: the same path at 60, 30 and 20 ticks a second.
    assert.equal(new Set(ends).size, 1, ends.join(' '));
  });

  it('repro: Greyving Grays from Buna Belt, a jump right (Space also turns gravity over) stays; the way back is left, under the signpost', async () => {
    const door = gutArrivals(GREYVING).find((a) => a.via === 'door from Buna Belt');
    assert.deepEqual([door.x, door.y], [316, 589], 'under the uvula');
    for (const plan of [
      [{ frames: 240, jump: true, dir: 1 }],
      [{ frames: 240, jump: true }],
      [{ frames: 20 }, { frames: 220, jump: true, dir: 1 }],
      [{ frames: 40, jump: true, dir: 1 }, { frames: 200, flip: true, dir: 1 }],
    ]) {
      const w = await enterGut(GREYVING, door.x, door.y);
      w.run(plan);
      assert.equal(w.engine.left, undefined, JSON.stringify(plan));
      w.clear();
    }
    const w = await enterGut(GREYVING, door.x, door.y);
    const frames = w.run([{ frames: 240, dir: -1 }]);
    assert.equal(w.engine.left, BUNA, 'walking left up the chamber floor');
    assert.ok(frames.at(-1).x < 160, `out at the left end (${Math.round(frames.at(-1).x)})`);
    w.clear();
    // Upside down along the chamber's roof, too.
    const up = await enterGut(GREYVING, door.x, door.y);
    up.run([{ frames: 2, flip: true }, { frames: 60 }, { frames: 240, dir: -1 }]);
    assert.equal(up.engine.left, BUNA, 'along the roof to the left end');
    up.clear();
  });

  it('the sweep: every gut street, flipped up, up and left, up and right, along each floor, and from each arrival', async (t) => {
    const { byStreet } = shippedArrivals(shippedStreetFiles());
    const MOVES = {
      up: [{ frames: 20 }, { frames: 2, flip: true }, { frames: 240 }],
      upL: [{ frames: 20 }, { frames: 2, flip: true }, { frames: 240, dir: -1 }],
      upR: [{ frames: 20 }, { frames: 2, flip: true }, { frames: 240, dir: 1 }],
      runL: [{ frames: 20 }, { frames: 60, dir: -1 }, { frames: 2, flip: true, dir: -1 }, { frames: 180, dir: -1 }],
      runR: [{ frames: 20 }, { frames: 60, dir: 1 }, { frames: 2, flip: true, dir: 1 }, { frames: 180, dir: 1 }],
    };
    const found = [];
    let runs = 0;
    for (const tsid of GUTS) {
      const street = loadStreet(tsid);
      const reach = reachStreet(street, byStreet.get(tsid.slice(1)) || [], { gravityFlip: true });
      const starts = [];
      for (const q of reach.surfaces) {
        if (!q.reached || !q.line || String(q.line).startsWith('floor@')) continue;
        for (let x = Math.min(q.x1, q.x2) + 8; x <= Math.max(q.x1, q.x2) - 8; x += SWEEP_STEP) starts.push({ x, line: q.line });
      }
      assert.ok(starts.length > 10, `${street.label}: floors to start from`);
      for (const s of starts) {
        for (const [name, plan] of Object.entries(MOVES)) {
          const w = await enterGut(tsid, s.x, 0);
          const L = w.lines.find((l) => l.id === s.line);
          const y = L.y1 + ((L.y2 - L.y1) * (s.x - L.x1)) / ((L.x2 - L.x1) || 1);
          const stand = () => Object.assign(w.engine.player, { x: s.x, y: y - 0.5, vx: 0, vy: 0, onGround: true });
          stand();
          if (w.api.gravity() < 0) w.run([{ frames: 2, flip: true }]);
          stand();
          for (const o of leaks(w, w.run(plan), tsid)) found.push(`${street.label} ${name} from ${s.line}@${Math.round(s.x)}: ${say(o)}`);
          runs += 1;
          w.clear();
        }
      }
      for (const a of gutArrivals(tsid)) {
        for (const dir of [-1, 0, 1]) {
          for (let k = 10; k <= 330; k += 80) {
            const w = await enterGut(tsid, a.x, a.y);
            for (const o of leaks(w, w.run([{ frames: k, dir }, { frames: 2, flip: true, dir }, { frames: 200, dir }]), tsid)) {
              found.push(`${street.label} from the ${a.via}, dir ${dir}, turned at ${k}: ${say(o)}`);
            }
            runs += 1;
            w.clear();
          }
        }
      }
    }
    t.diagnostic(`${runs} runs`);
    assert.ok(runs > 1500, `${runs} runs`);
    assert.deepEqual(found, []);
  });

  it('the exit sweep: from every arrival one press sends nobody back, but for walking to the end beside them; every exit is an end box', async () => {
    const PLANS = {
      idle: [{ frames: 240 }],
      jump: [{ frames: 240, jump: true }],
      jumpL: [{ frames: 240, jump: true, dir: -1 }],
      jumpR: [{ frames: 240, jump: true, dir: 1 }],
      laterJump: [{ frames: 20 }, { frames: 220, jump: true }],
      laterJumpL: [{ frames: 20 }, { frames: 220, jump: true, dir: -1 }],
      laterJumpR: [{ frames: 20 }, { frames: 220, jump: true, dir: 1 }],
      flip: [{ frames: 240, flip: true }],
      flipL: [{ frames: 240, flip: true, dir: -1 }],
      flipR: [{ frames: 240, flip: true, dir: 1 }],
      walkL: [{ frames: 240, dir: -1 }],
      walkR: [{ frames: 240, dir: 1 }],
    };
    // The end box a traveller is set down beside, and the way to it.
    const toEnd = { 'GA9TKSRJ7LD3SGK door from Tambra Tiss': -1, 'GA9U27HN7LD3FVE door from Buna Belt': -1 };
    const sent = [];
    let runs = 0;
    for (const tsid of GUTS) {
      const ends = RAW.streets[tsid].triggers.filter((t) => t.onEnter.some((e) => e === 'gut_top' || e === 'gut_bottom'));
      for (const a of gutArrivals(tsid)) {
        for (const [name, plan] of Object.entries(PLANS)) {
          const w = await enterGut(tsid, a.x, a.y);
          const frames = w.run(plan);
          runs += 1;
          if (w.engine.left) {
            const last = frames.at(-1);
            assert.ok(ends.some((t) => triggerHit(t, last.x, last.y)), `${tsid} ${a.via} ${name}: sent off outside an end box (${Math.round(last.x)}, ${Math.round(last.y)})`);
            const dir = plan.at(-1).dir || 0;
            if (toEnd[`${tsid} ${a.via}`] !== dir || dir === 0) sent.push(`${loadStreet(tsid).label}: set down by the ${a.via} (${a.x}, ${a.y}), ${name} sends them to ${w.engine.left}`);
          }
          w.clear();
        }
      }
    }
    assert.ok(runs >= 15 * Object.keys(PLANS).length, `${runs} runs: every arrival`);
    assert.deepEqual(sent, []);
  });
});
