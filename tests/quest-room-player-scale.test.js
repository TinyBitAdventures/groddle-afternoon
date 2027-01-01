/**
 * Mental Block (both levels) and Picto Pattern draw the avatar at Glitch's smaller player scale, their location's
 * pc_scale (Austin 2026-12-29: "yes use Glitch's smaller player scale for Mental Block and Picto Pattern"). Measured
 * from cleops' pictures (research/hunts/room-pieces-2026-12-29/work/avatar-size): Mental Block 0.70 (88 px against
 * 126), Picto Pattern 0.79 (her face 30 px wide against 38). The room declares `pcScale`; quest-instances draws the
 * avatar at it (ctx.scalePlayer) and answers avatarBodyScale, so the hit box, head collider and ladder reach shrink
 * as a street's pc_scale makes them (location-events-feature). The jump stays Glitch's 142 px: the client's vy_jump
 * never scaled with pc_scale (AvatarPhysicsHandler.as 175-281 reads setting.vy_jump alone).
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FakeEl, fakePixi } from './fake-scene.js';
import { buildReachGraph, runArc } from '../public/js/builder/reach-graph.js?v=5901380a';
import { NORMAL_BUFF } from '../public/js/avatar-step.js?v=7d051e08';
import { avatarHeadReach } from '../public/js/street-model.js?v=d92cdb5d';
import * as kit from '../public/js/quest-rooms/kit.js?v=f59f3d22';
import { questInstancesFeature, roomPcScale } from '../public/js/features/quest-instances-feature.js?v=bd39920d';
import * as mb from '../public/js/quest-rooms/mental-block.js?v=d5ed7595';
import * as pp from '../public/js/quest-rooms/picto-pattern.js?v=f49e875e';
import { BODY_H } from '../public/js/quest-rooms/puzzle-kit.js?v=7749d50b';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/** A scene as the street the reach graph reads (as tests/room-traps.test.js sceneStreet). */
const sceneStreet = (scene, platforms = scene.platforms) => ({
  tsid: 'ROOM',
  bounds: { l: 0, r: scene.width, t: 0, b: scene.height },
  platforms,
  barriers: [],
  walls: (scene.walls || []).map((w) => ({ id: w.id, x: w.x, y: w.yTop, h: w.yBot - w.yTop })),
  signposts: [],
  doors: [],
});

/** The reach graph at a body scale, with Glitch's jump; reach(from, to) = a stand point near `to` is reachable. */
function reachAt(scene, scale, platforms) {
  const { world, graph: g, landingNode } = buildReachGraph(sceneStreet(scene, platforms), { buff: NORMAL_BUFF, scale, wallLandings: true });
  const nodeAt = (p) => {
    const r = runArc(world, { x: p.x, y: p.y - 2, vx: 0, vy: 0, onGround: false });
    return r.landed ? landingNode(r.landed.x, r.landed.y) : -1;
  };
  return {
    g,
    nodeAt,
    reaches(from, to, tol = 24) {
      const a = nodeAt(from);
      assert.ok(a >= 0, `start ${JSON.stringify(from)} stands on a floor`);
      const fwd = g.bfs([a]);
      for (let n = 0; n < g.x.length; n += 1) if (fwd[n] && Math.abs(g.x[n] - to.x) <= tol && Math.abs(g.y[n] - to.y) <= 12) return true;
      return false;
    },
    /** Stand points reached from `from` that can't get back to it or to a goal (as room-traps sceneTraps). */
    traps(from, goals = []) {
      const start = nodeAt(from);
      const fwd = g.bfs([start]);
      const back = g.bfs([start, ...goals.map(nodeAt).filter((n) => n >= 0)], 'rev');
      const out = [];
      for (let n = 0; n < g.x.length; n += 1) if (fwd[n] && !back[n] && g.kind[n] === 's') out.push(`${Math.round(g.x[n])},${Math.round(g.y[n])}`);
      return out;
    },
  };
}

const ctxFor = (stage) => ({ PIXI: fakePixi, kit, data: {}, param: () => null, stage, engine: { buildStreetScene: () => new fakePixi.Container() }, state: {}, run: {} });

describe("Glitch's smaller player scale in Mental Block and Picto Pattern (Austin 2026-12-29)", () => {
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

  it('each room declares its measured scale, both Mental Block levels alike', () => {
    assert.equal(mb.PC_SCALE, 0.7);
    assert.equal(pp.PC_SCALE, 0.79);
    assert.equal(mb.room.pcScale, mb.PC_SCALE);
    assert.equal(pp.room.pcScale, pp.PC_SCALE);
    assert.equal(roomPcScale(mb.room, 'mb1'), 0.7);
    assert.equal(roomPcScale(mb.room, 'mb2'), 0.7);
    assert.equal(roomPcScale(pp.room, 'main'), 0.79);
    // Glitch's own jump stays (clientJump): the two-block column in Mental Block 2 needs it.
    assert.equal(mb.room.clientJump, true);
    assert.equal(pp.room.clientJump, true);
  });

  it('a room with no pcScale is full size, and no run answers no body scale (streets keep theirs)', () => {
    assert.equal(roomPcScale({}, 'main'), 1);
    assert.equal(roomPcScale({ pcScale: 0 }, 'main'), 1);
    assert.equal(roomPcScale({ pcScale: (stage) => (stage === 'b' ? 0.5 : 1) }, 'b'), 0.5);
    assert.equal(questInstancesFeature.avatarBodyScale({ player: { baseScale: 0.5 } }), null);
  });

  it('quest-instances draws the room at its scale before the room enters, and answers the body scale', () => {
    const src = read('public/js/features/quest-instances-feature.js');
    const build = src.slice(src.indexOf('async function buildStage('), src.indexOf('/** A room\'s own player scale'));
    assert.ok(build.indexOf('applyRoomPcScale(stage)') > 0 && build.indexOf('applyRoomPcScale(stage)') < build.indexOf('room.enter?.(ctx, stage)'));
    assert.match(src, /function applyRoomPcScale\(stage\) \{\n\s+if \(room\?\.pcScale == null\) return;\n\s+ctx\.scalePlayer\(roomPcScale\(room, stage, ctx\)\);\n\s+ctx\.data\._pcScale = true;/);
    assert.match(src, /avatarBodyScale\(engine\) \{\n\s+if \(!run \|\| heldNow\(\) \|\| !ctx\?\.data\?\._pcScale\) return null;/);
  });

  it("each room's header names the scale, its measurement and Austin's ruling", () => {
    const mbHead = read('public/js/quest-rooms/mental-block.js').split('*/')[0];
    assert.match(mbHead, /Player scale 0\.70/);
    assert.match(mbHead, /88 px against 126/);
    assert.match(mbHead, /Austin 2026-12-29/);
    const ppHead = read('public/js/quest-rooms/picto-pattern.js').split('*/')[0];
    assert.match(ppHead, /Player scale 0\.79/);
    assert.match(ppHead, /30 px wide against 38/);
    assert.match(ppHead, /Austin 2026-12-29/);
  });

  it('the small head fits the Mental Block corridors, and the corridor ceiling stops it at its own height', async () => {
    const { fakeRoomCtx } = await import('./room-autoplay-harness.js');
    for (const stage of ['mb1', 'mb2']) {
      const geo = mb.levelGeometry(stage);
      for (const s of geo.sections) {
        // Drawn at 0.70 cleops stands 88 px: under the shelf with room to spare (the corridor is the picture's).
        assert.ok(s.corrY - s.ceilY >= 126 * mb.PC_SCALE, `${stage} station ${s.i + 1}: corridor ${s.corrY - s.ceilY}`);
        assert.ok(avatarHeadReach(mb.PC_SCALE).reach < s.corrY - s.ceilY, 'the head collider clears the ceiling standing');
      }
      const ctx = fakeRoomCtx(mb.room, { stage });
      ctx.engine.buildStreetScene = () => new ctx.PIXI.Container();
      ctx.bodyScale = () => mb.PC_SCALE;
      mb.room.build(ctx, stage);
      mb.room.enter(ctx, stage);
      const s = geo.sections[0];
      const small = Math.round(BODY_H * mb.PC_SCALE);
      // A jump that lifts the feet to 40 px under the ceiling: the full-size body (70) would be stopped, the small (49) too.
      ctx.place(s.corridor.x2 - 30, s.ceilY + 40);
      ctx.player.vy = -5;
      mb.room.tick(ctx);
      assert.ok(Math.abs(ctx.player.y - (s.ceilY + small)) < 1, `${stage}: put back at its own height, ${ctx.player.y}`);
      // 60 px under the ceiling the small head is clear: no stop (the full-size body would have been put back).
      ctx.place(s.corridor.x2 - 30, s.ceilY + 60);
      ctx.player.vy = -5;
      mb.room.tick(ctx);
      assert.equal(ctx.player.y, s.ceilY + 60, `${stage}: the small head is under the ceiling`);
      mb.room.clear?.(ctx);
    }
  });

  for (const stage of ['mb1', 'mb2']) {
    it(`Mental Block ${stage} at 0.70: no trap, and every station's blocks still lead up to its ledge and on to the end`, () => {
      const geo = mb.levelGeometry(stage);
      const scene = mb.room.build(ctxFor(stage), stage);
      const goals = stage === 'mb2' ? [{ x: 4400, y: 761 }] : [];
      assert.deepEqual(reachAt(scene, mb.PC_SCALE, scene.platforms).traps(scene.spawn, goals), [], 'the room as it starts');
      const cols = geo.sections.map((s) => mb.columnsAfter(s, s.plan));
      const solved = reachAt(scene, mb.PC_SCALE, [...scene.platforms, ...mb.columnPlatforms(geo, cols)]);
      for (const s of geo.sections) {
        const lx = s.cliff.x + 40;
        assert.ok(solved.reaches(mb.stationStart(s), { x: lx, y: mb.lineYAt(s.plateau, lx) }), `${stage} station ${s.i + 1}: up the columns to the ledge`);
        // The control corridor (its buttons) by the ladder, and back up it.
        assert.ok(solved.reaches(mb.stationStart(s), { x: s.buttons.drop.x, y: s.corrY }), `${stage} station ${s.i + 1}: down to the buttons`);
        assert.ok(solved.reaches({ x: s.buttons.drop.x, y: s.corrY }, { x: s.ladder.x + 40, y: s.shelfY }, 60), `${stage} station ${s.i + 1}: back up the ladder`);
      }
      const end = geo.end.kind === 'door' ? { x: geo.end.x, y: lineYAt(geo, geo.end.x) } : { x: geo.end.padX, y: lineYAt(geo, geo.end.padX) };
      assert.ok(solved.reaches(scene.spawn, end, 40), `${stage}: to the way out`);
    });
  }

  it('Picto Pattern at 0.79: no trap; every solved chain is walkable from the ground; the island and its door', () => {
    const scene = pp.room.build(ctxFor('main'), 'main');
    const layout = pp.pictoLayout();
    const small = reachAt(scene, pp.PC_SCALE, scene.platforms);
    assert.deepEqual(small.traps(scene.spawn), [], 'the room as it starts');
    const solved = reachAt(scene, pp.PC_SCALE, [...scene.platforms, ...layout.sections.flatMap((s) => pp.chainPlatforms(s))]);
    assert.deepEqual(solved.traps(scene.spawn), [], 'solved');
    for (const s of layout.sections) {
      const last = s.chain.at(-1);
      assert.ok(solved.reaches(scene.spawn, { x: last.x, y: solved.g.y[solved.nodeAt({ x: last.x, y: 0 })] }, 40), `station ${s.i + 1}: onto its last cloud`);
    }
    assert.ok(solved.reaches(scene.spawn, { x: layout.door.x, y: layout.door.surf }, 60), 'onto the island by its door');
  });
});

/** The walk line under x at the room's ground or end ledge (the end stands on the level's last walk line). */
function lineYAt(geo, x) {
  let best = null;
  for (const p of mb.staticPlatforms(geo)) {
    if (x < Math.min(p.x1, p.x2) || x > Math.max(p.x1, p.x2)) continue;
    const y = p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / ((p.x2 - p.x1) || 1);
    if (best == null || y > best) best = y;
  }
  return best;
}
