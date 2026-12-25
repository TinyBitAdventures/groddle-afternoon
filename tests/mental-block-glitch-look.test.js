/**
 * Mental Block quick fixes toward the Snaps (Austin 2026-12-19, after #1576): the grass along the
 * walkable tops is limbo1's own ground_03 piece clipped to each walk line (not drawn spikes), the
 * ladders are solid black, and a billboard's face is one smooth gradient.
 * Snaps: research/art-briefs/quest-rooms-pack3-2026-11-17/01-mental-block/ref/snap-114019.png,
 * snap-113711.png, snap-252621.png.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  EDGE_PAD,
  GROUND_EDGE,
  INK,
  SHELF_Y,
  groundEdgeSpots,
  groundRuns,
  levelGeometry,
  staticPlatforms,
} from '../public/js/quest-rooms/mental-block.js?v=4371e66d';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'public/js/quest-rooms/mental-block.js'), 'utf8');
const lineY = (run, x) => run.y1 + ((run.y2 - run.y1) * (x - run.x1)) / (run.x2 - run.x1);

describe('Mental Block ground edge: limbo1 ground_03 along the walk lines', () => {
  it('ships the piece from limbo1.swf at the size GROUND_EDGE assumes', () => {
    assert.equal(GROUND_EDGE.piece, 'ground_03');
    assert.ok(existsSync(join(root, `public/assets/decos/groddle/${GROUND_EDGE.piece}.webp`)));
    const plan = readFileSync(join(root, 'tools/deco-pipeline/plan.json'), 'utf8');
    const entry = JSON.parse(plan.split('\n').find((l) => l.includes(`"name":"${GROUND_EDGE.piece}"`)).replace(/,\s*$/, ''));
    assert.equal(entry.swf, 'bundle:limbo1.swf#ground_03');
    // The 2x deco drawn at scale 0.5 is the piece at 1x.
    assert.ok(Math.abs(entry.size2[0] * GROUND_EDGE.scale - GROUND_EDGE.w) < 1);
    assert.ok(Math.abs(entry.stage[0] - GROUND_EDGE.w) < 1);
  });

  for (const stage of ['mb1', 'mb2']) {
    const geo = levelGeometry(stage);
    const plats = staticPlatforms(geo);
    const runs = groundRuns(geo);

    it(`${stage}: every run lies on a walk line, ends where it ends, and never over a shelf`, () => {
      for (const run of runs) {
        // Inside the room the run is on walk lines of its own height; past the room's ends it pads on.
        const x1 = Math.max(run.x1, 0);
        const x2 = Math.min(run.x2, geo.W);
        for (let x = Math.ceil(x1) + 1; x < x2; x += 7) {
          const y = lineY(run, x);
          const on = plats.some((p) => x >= p.x1 && x <= p.x2 && Math.abs(p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / (p.x2 - p.x1 || 1) - y) < 1.5);
          assert.ok(on, `${run.id} at x ${x} (y ${y.toFixed(1)}) is on a walk line`);
        }
        if (run.x1 < 0) assert.equal(run.x1, -EDGE_PAD);
        if (run.x2 > geo.W) assert.equal(run.x2, geo.W + EDGE_PAD);
      }
      for (const s of geo.sections) {
        const shelf = { x1: s.x0 - 6, x2: s.cliff.x };
        for (const run of runs.filter((r) => r.y1 === SHELF_Y && r.y2 === SHELF_Y)) {
          assert.ok(run.x2 <= shelf.x1 || run.x1 >= shelf.x2, `${run.id} stays off station ${s.i + 1}'s shelf`);
        }
      }
      for (const id of ['ground0', 'corr0', 'plateau0']) assert.ok(runs.some((r) => r.id === id), id);
      assert.ok(runs.some((r) => r.id.startsWith('slope')), 'the slopes down from the ledges carry grass');
    });

    it(`${stage}: the pieces' solid tops cover every run end to end, ${GROUND_EDGE.sink} px under the line`, () => {
      const { w, ends, sink, top } = GROUND_EDGE;
      for (const run of runs) {
        const len = Math.hypot(run.x2 - run.x1, run.y2 - run.y1);
        const ux = (run.x2 - run.x1) / len;
        const spots = groundEdgeSpots(run);
        assert.ok(spots.length >= 1, run.id);
        // Along the run (arc length from x1), each piece's solid interior, without its rounded ends.
        const spans = spots.map((p) => {
          const c = (p.x - run.x1) / ux;
          return [c - w / 2 + ends, c + w / 2 - ends];
        });
        assert.ok(spans[0][0] <= 0, `${run.id}: the first piece starts before the run`);
        assert.ok(spans.at(-1)[1] >= len, `${run.id}: the last piece ends past the run`);
        for (let k = 1; k < spans.length; k++) assert.ok(spans[k][0] <= spans[k - 1][1] - 40, `${run.id}: pieces ${k - 1} and ${k} overlap`);
        for (const p of spots) {
          // The art's top sits `top` over its solid top; the solid top sits `sink` under the walking line.
          assert.ok(Math.abs(p.y + top - (lineY(run, p.x) + sink)) < 0.2, `${run.id} piece at ${p.x}`);
          assert.ok(Math.abs(p.skew - Math.atan2(run.y2 - run.y1, run.x2 - run.x1)) < 1e-9);
        }
        assert.ok(spots.some((p) => !p.flip) && (spots.length < 2 || spots.some((p) => p.flip)), `${run.id}: turned in turns`);
      }
      assert.ok(sink >= 0 && sink <= 6, 'feet stand in the grass, not over air or deep in the ground');
    });
  }

  it('the drawn spikes are gone; each run is masked and the drawn ground starts under the pieces', () => {
    const terrain = src.slice(src.indexOf('function terrain('), src.indexOf('export const room'));
    assert.doesNotMatch(terrain, /tufts/);
    assert.match(src, /r\.mask = mask/);
    assert.match(terrain, /SHELF_Y \+ U/);
    assert.match(src, /world\.addChild\(groundEdge\(PIXI, geo\)\)/);
  });
});

describe('Mental Block ladders and billboards', () => {
  it('ladders are solid black, the ground\'s own ink (snap-252621.png)', () => {
    assert.equal(INK, 0x000000);
    assert.match(src, /kit\.drawLadder\(lg, l, \{ rail: INK, rung: INK/);
    assert.doesNotMatch(src, /0x34373a/, 'the grey rungs are gone');
  });

  it('a billboard face is one smooth gradient, not two tones split by a hard line', () => {
    const bb = src.slice(src.indexOf('function billboard('), src.indexOf('function text('));
    assert.match(bb, /faceGradient\(PIXI, face, faceLow\)/);
    assert.doesNotMatch(bb, /\* 0\.55/, 'no half-height face over the low tone');
    assert.equal((bb.match(/roundRect/g) || []).length, 2, 'the frame and one face');
    assert.match(src, /new PIXI\.FillGradient\(\{ start: \{ x: 0, y: 0 \}, end: \{ x: 0, y: 1 \}, textureSpace: 'local' \}\)/);
  });
});
