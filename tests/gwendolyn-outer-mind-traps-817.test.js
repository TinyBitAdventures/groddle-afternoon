/**
 * R24 (#817) for Gwendolyn's Outer Mind: no fall past the head's rim to the scene's empty bottom.
 *
 * Tiny Speck's art (313601394cb3) moved the top run to y ~600 and the run's left end to ~700, over
 * walls only 400 tall (y 700..1100): a walk off the U-turn, or off the top run's socket end with the
 * air jump, cleared them and fell to the scene bottom outside the floor, with no way back. The head's
 * stone rim closes the room on both sides in Snaps 191039 and 26533, so the walls run from the
 * room's top to the floor.
 * Run: node --test tests/gwendolyn-outer-mind-traps-817.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildReachGraph, runArc } from '../public/js/builder/reach-graph.js?v=6f94240b';
import { NORMAL_BUFF, REMAKE_ROOM_PHYSICS } from '../public/js/avatar-step.js?v=91deacc2';
import * as kit from '../public/js/quest-rooms/kit.js?v=8f2d4e25';
import { OUTER, room } from '../public/js/quest-rooms/gwendolyn.js?v=459d5a00';
import { FakeEl, fakePixi } from './fake-scene.js';

const BUFF = { ...NORMAL_BUFF, jump: REMAKE_ROOM_PHYSICS.jump, gravity: REMAKE_ROOM_PHYSICS.gravity, airFriction: REMAKE_ROOM_PHYSICS.airFriction };

/** The stand points on the scene's bottom (outside the floor) a player reaches from the spawn. */
function bottomReached(scene) {
  const street = { tsid: 'ROOM', bounds: { l: 0, r: scene.width, t: 0, b: scene.height }, platforms: scene.platforms, barriers: scene.barriers, walls: [], signposts: [], doors: [] };
  const { world, graph: g, landingNode } = buildReachGraph(street, { buff: BUFF, scale: 1, wallLandings: true, maxFrames: 600 });
  const r = runArc(world, { x: scene.spawn.x, y: scene.spawn.y - 2, vx: 0, vy: 0, onGround: false });
  const start = landingNode(r.landed.x, r.landed.y);
  assert.ok(start >= 0, 'the spawn stands on the floor');
  const seen = g.bfs([start]);
  const out = [];
  for (let n = 0; n < g.x.length; n += 1) if (seen[n] && g.kind[n] === 's' && world.graphLines[g.line[n]].virtual) out.push(Math.round(g.x[n]));
  return out;
}

describe("R24 (#817): Gwendolyn's Outer Mind keeps you inside the head", () => {
  const saved = {};
  let scene;
  before(() => {
    saved.document = globalThis.document;
    saved.PIXI = globalThis.PIXI;
    globalThis.PIXI = fakePixi;
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
    const ctx = { PIXI: fakePixi, kit, data: {}, param: () => null, stage: 'outer_mind', questId: 'gwendolyn_outer_mind', engine: {}, state: {}, run: {} };
    scene = room.build(ctx, 'outer_mind');
  });
  after(() => {
    globalThis.document = saved.document;
    globalThis.PIXI = saved.PIXI;
  });

  it('the walls rise from the floor to the room top, at the floor\'s ends', () => {
    assert.deepEqual(scene.barriers.map((w) => [w.x, w.y, w.y + w.h]), [[OUTER.floorX[0], 0, OUTER.FLOOR], [OUTER.floorX[1], 0, OUTER.FLOOR]]);
  });

  it('no walk, jump or air jump off the tube reaches the scene bottom', () => {
    assert.deepEqual(bottomReached(scene), []);
  });

  it('with the old 400-tall walls it did, past both ends (the sweep sees the bug)', () => {
    const old = { ...scene, barriers: scene.barriers.map((w) => ({ ...w, y: OUTER.FLOOR - 400, h: 400 })) };
    const xs = bottomReached(old);
    assert.ok(xs.some((x) => x < OUTER.floorX[0]), `left: ${xs}`);
    assert.ok(xs.some((x) => x > OUTER.floorX[1]), `right: ${xs}`);
  });
});
