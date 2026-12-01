/**
 * Report 817 (The Last Pilgrimage of Esquibeth, Waterfall Hollow): the Hollow's floor (the overlay
 * art's traced ground, esquibeth.js HOLLOW) runs x 203 to 2214 of a 2295 px scene, and the room gave
 * enterScene no walls. A player who walked on past the Conch (or back past the arrival) went off the
 * floor's end into the scene's empty bottom, 462 px under it (the feet fall to bounds.b where no line
 * is under them, avatar-step.js avatarGround), with no way back up to the Conch: only "Are you
 * stuck?" was left, which fails the quest. The art closes both ends with rock (the boulders on the
 * left, the cave wall right of the light), so the room stands a wall at each end of its floor.
 * Run: node --test tests/hollow-edges-817.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import * as kit from '../public/js/quest-rooms/kit.js?v=c4cdf685';
import * as mod from '../public/js/quest-rooms/esquibeth.js?v=b49e5d1a';
import { runArc, streetWorld } from '../public/js/builder/reach-graph.js?v=d325724d';
import { NORMAL_BUFF, REMAKE_ROOM_PHYSICS } from '../public/js/avatar-step.js?v=8415ee96';
import { FakeEl, fakePixi } from './fake-scene.js';

// The scene keeps the feet about 24 px inside each edge (measured: x 2271 in the 2295 px scene).
const EDGE = 24;
const STAGE = 'waterfall_04_wider';

describe('report 817: Waterfall Hollow keeps the avatar on its floor', () => {
  const saved = {};
  before(() => {
    saved.document = globalThis.document;
    saved.PIXI = globalThis.PIXI;
    globalThis.PIXI = fakePixi;
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
  });
  after(() => {
    globalThis.document = saved.document;
    globalThis.PIXI = saved.PIXI;
  });

  const f = mod.HOLLOW.floor;
  // What the room hands enterScene (quest-instances buildStage: engine.street.barriers = scene.barriers).
  const scene = () => mod.room.build({ PIXI: fakePixi, kit, data: {}, param: () => null, stage: STAGE, engine: {}, state: {} }, STAGE);
  const wallAt = (walls, x, y) => walls.some((w) => Math.abs(w.x - x) < 8 && w.y <= y - 120 && w.y + w.h >= y);

  it('the floor reaches the left edge, or a wall stops the walk where it ends', () => {
    const [x, y] = f[0];
    assert.ok(x <= EDGE || wallAt(scene().barriers || [], x, y), `floor starts at x ${x}, nothing stops a walk left off it (spawn ${mod.HOLLOW.spawn.x})`);
  });

  it('the floor reaches the right edge, or a wall stops the walk where it ends', () => {
    const [x, y] = f.at(-1);
    assert.ok(x >= mod.HOLLOW.width - EDGE || wallAt(scene().barriers || [], x, y), `floor ends at x ${x} of ${mod.HOLLOW.width}; walking on past the Conch drops to y ${mod.HOLLOW.height}`);
  });

  it('holding a direction for 10 s from the arrival keeps the feet on the floor, both ways', () => {
    const s = scene();
    const street = { tsid: 'HOLLOW', bounds: { l: 0, r: s.width, t: 0, b: s.height }, platforms: s.platforms, barriers: s.barriers || [], walls: [], signposts: [], doors: [] };
    const buff = { ...NORMAL_BUFF, jump: REMAKE_ROOM_PHYSICS.jump, gravity: REMAKE_ROOM_PHYSICS.gravity, airFriction: 0 };
    const world = streetWorld(street, { buff, scale: 1 });
    for (const dir of [-1, 1]) {
      const r = runArc(world, { x: mod.HOLLOW.spawn.x, y: mod.HOLLOW.spawn.y, vx: 0, vy: 0, onGround: true }, { dir, record: true, maxFrames: 600 });
      const end = r.points.at(-1);
      const lowest = Math.max(...r.points.map((p) => p.y));
      assert.ok(lowest <= f[0][1] + 2, `walking ${dir < 0 ? 'left' : 'right'}: feet reached y ${Math.round(lowest)} (floor ${f[0][1]} at most, scene bottom ${s.height})`);
      assert.ok(dir < 0 ? end.x >= f[0][0] - 2 : end.x <= f.at(-1)[0] + 2, `walking ${dir < 0 ? 'left' : 'right'}: stopped at x ${Math.round(end.x)}, on the floor`);
    }
  });
});
