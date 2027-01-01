/**
 * R24 (#817): the built rooms go through a trap check, as streets do (tools/ecology/build-street-traps.mjs).
 *
 * A quest room scene (engine.enterScene) was never run through the reach graph, so nothing caught
 * Waterfall Hollow's floor stopping short of the scene's edges with no wall: a walk past the Conch
 * fell to the scene's empty bottom with no way back, and the quest could only be failed. This
 * sweeps every scene stage of every quest room (the quest-instances ROOM_MODULES, each first stage,
 * every stage a room moves to), the race courses (both starts), the tutorial's training levels and
 * the other built rooms with a scene builder of their own (Le Voyage Violet, a neighbour's street),
 * with the game's own stepper (js/builder/reach-graph.js) at the movement the room plays with:
 * - quest room scenes: the remake's old room jump (quest-instances physics, REMAKE_ROOM_PHYSICS)
 *   times the room's own physics, at the plain jump every player has in a private instance
 *   (imagination-feature classicJumpPlace);
 * - races: the course's gravity, a plain jump; a hazard floor (void, lava, pit) is no trap, as
 *   touching it puts you back at your checkpoint (races-feature respawn);
 * - the tutorial: a new character's jump (newxp tutorialPhysics with no cards).
 * - a quest room on a street of its own (Area 42, Le Miserable, the practice streets...): the
 *   street's own physics at the plain jump at least; the street trap check leaves such a street
 *   out (nothing arrives there but the room), so it is swept here from the room's spawn.
 * A trap is a stand point the start reaches that gets back neither to the start nor to the room's
 * goal (GOALS: where a room is a one-way drop by design).
 *
 * Limits: the reach graph's own (REACH_LIMITS: plain jump, sampled steering), and lines and walls
 * a room switches at run time are taken as the scene first builds them.
 * Run: node --test tests/room-traps.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { buildReachGraph, runArc, streetBuff } from '../public/js/builder/reach-graph.js?v=9a6c3272';
import { NORMAL_BUFF, REMAKE_ROOM_PHYSICS, TERMINAL_VY } from '../public/js/avatar-step.js?v=256ba8e8';
import * as kit from '../public/js/quest-rooms/kit.js?v=65a70e7f';
import { QUEST_ROOMS } from '../public/js/quest-rooms/catalog.js?v=c1d5dc9c';
import { FEELINGS } from '../public/js/quest-rooms/an-autumn-day.js?v=f499ed98';
import { STAGE as FALLING_STAGE } from '../public/js/quest-rooms/falling-room.js?v=592f25bc';
import { FLOOR as FALL_FLOOR, TELEPORTER as FALL_TELEPORTER, sx as fallX } from '../public/js/quest-rooms/falling-room-scene.js?v=587d52eb';
import * as esquibeth from '../public/js/quest-rooms/esquibeth.js?v=c84e3a88';
import { RACE_COURSE_IDS, raceCourse } from '../public/js/race-courses.js?v=cf27faf7';
import { cloudsLayout, training1Layout, training2Layout, tutorialPhysics } from '../public/js/newxp.js?v=b8fb0e5c';
import { VOYAGE_FLOOR, VOYAGE_H, VOYAGE_OFFSET, VOYAGE_W, buildVoyageScene } from '../public/js/purple-journey-scene.js?v=551a6fd5';
import { VOYAGE_ARRIVAL } from '../public/js/purple-journey.js?v=5e078ed8';
import { NEIGHBOUR_SCENE } from '../public/js/neighbours.js?v=78497bbd';
import { neighbourPlatforms } from '../public/js/features/neighbour-scene.js?v=08b34bcb';
import { FakeEl, fakePixi } from './fake-scene.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/**
 * Stages a room moves to by a name the source can't show as a literal (gotoStage(<expr>)), per
 * file, with the stages that expression takes; the sweep adds them.
 */
const NAMED_STAGES = {
  'an-autumn-day.js': { expr: 'feeling', room: 'an_autumn_day', stages: FEELINGS },
  'falling-room.js': { expr: 'STAGE', room: 'firefly_whistle', stages: [FALLING_STAGE] },
  'esquibeth.js': { expr: 'next', room: 'esquibeth', stages: esquibeth.STAGES },
};

/** Where a room is a one-way trip by design: the goal a trapped-looking floor still reaches. */
const GOALS = {
  // The fall is the room: a teleporter as wide as the floor sends you back (falling-room-scene TELEPORTER).
  [`firefly_whistle/${FALLING_STAGE}`]: [{ x: fallX(FALL_TELEPORTER.x), y: FALL_FLOOR }],
  // The cloud terraces step down one way; falling past the last one lands in training level 1 (dropX).
  'newxp/clouds': [{ x: cloudsLayout().dropX + 100, y: cloudsLayout().height - 30 }],
  // Esquibeth's Eastern Grotto: under the lake you swim (the room's physics below its water line, W266, lift a jump
  // from the cavern floor through the surface onto the islands); this sweep moves at one physics for the whole room.
  // tests/esquibeth-grottos-measured.test.js walks the swim.
  'esquibeth/waterfall_01': [{ x: esquibeth.stageLayout('waterfall_01').glyph.x, y: esquibeth.stageLayout('waterfall_01').glyph.y }],
  // Rooms whose way on is made by the player: the sweep reads only the room as it starts. In Color Unblocking you clear
  // felt blocks to carve down to the purple door on the floor; in Mental Block 2 dropped blocks are the steps, and a
  // perfect jump from a tower reaches the first ledge (Glitch's own jump). Their own tests play them through.
  'color_unblocking/main': [{ x: 1896, y: 1487 }],
  'mental_block/mb2': [{ x: 4400, y: 761 }],
};

/** A scene as the street the reach graph reads (game.js enterScene: bounds 0..width, 0..height). */
function sceneStreet(scene) {
  if (scene.street) return scene.street;
  return {
    tsid: 'ROOM',
    bounds: { l: 0, r: scene.width, t: 0, b: scene.height },
    platforms: scene.platforms || [],
    // quest-instances buildStage: engine.street.barriers = scene.barriers || [].
    barriers: Array.isArray(scene.barriers) ? scene.barriers : [],
    // Scene climb zones are { x, yTop, yBot } (kit.ladder); the street form is { x, y, h }.
    walls: (scene.walls || []).map((w) => ({ id: w.id, x: w.x, y: w.yTop, h: w.yBot - w.yTop })),
    signposts: [],
    doors: [],
  };
}

/** The trapped runs of a scene: [{ line, x1, x2, y }] (empty when none), or a reason it can't start. */
export function sceneTraps(scene, { buff = NORMAL_BUFF, goals = [], safeLine = () => false } = {}) {
  // Arcs long enough to fall the whole scene at the room's slowest fall (the falling room's 9,000 px).
  const maxFrames = Math.ceil(((scene.height || 0) / (TERMINAL_VY * Math.min(1, buff.vyMax || 1))) * 1.5) + 120;
  const { world, graph: g, landingNode } = buildReachGraph(sceneStreet(scene), { buff, scale: 1, wallLandings: true, maxFrames });
  const nodeAt = (p) => {
    const r = runArc(world, { x: p.x, y: p.y - 2, vx: 0, vy: 0, onGround: false });
    return r.landed ? landingNode(r.landed.x, r.landed.y) : -1;
  };
  const start = nodeAt(scene.spawn);
  if (start < 0) return { start: false, traps: [] };
  const safe = [];
  for (let n = 0; n < g.x.length; n += 1) if (g.kind[n] === 's' && safeLine(world.graphLines[g.line[n]])) safe.push(n);
  const fwd = g.bfs([start]);
  const back = g.bfs([start, ...goals.map(nodeAt), ...safe], 'rev');
  const traps = [];
  for (let n = 0; n < g.x.length; n += 1) {
    if (!fwd[n] || back[n] || g.kind[n] !== 's') continue;
    const line = world.graphLines[g.line[n]];
    const last = traps.at(-1);
    if (last && last.line === (line.virtual ? 'the scene bottom' : line.id) && g.x[n] - last.x2 <= 9) last.x2 = Math.round(g.x[n]);
    else traps.push({ line: line.virtual ? 'the scene bottom' : line.id, x1: Math.round(g.x[n]), x2: Math.round(g.x[n]), y: Math.round(g.y[n]) });
  }
  return { start: true, traps };
}

const say = (name, r) => (r.start ? r.traps.map((t) => `${name}: ${t.line} x ${t.x1}..${t.x2} y ${t.y}`) : [`${name}: the start stands on no floor`]);

/** Every quest room module, its quests and the stages it can be in. */
async function questRooms() {
  const feature = read('public/js/features/quest-instances-feature.js');
  const rows = [...feature.matchAll(/^\s+(\w+): \(\) => import\('\.\.\/quest-rooms\/([\w-]+\.js)/gm)].map((m) => ({ id: m[1], file: m[2] }));
  for (const row of rows) {
    const mod = await import(`../public/js/quest-rooms/${row.file}`);
    row.room = mod.room || mod.default;
    row.quests = Object.entries(QUEST_ROOMS).filter(([, r]) => r === row.id).map(([q]) => q);
    const stages = new Set();
    for (const q of row.quests) {
      const first = typeof row.room.firstStage === 'function' ? row.room.firstStage(q, { data: {}, param: () => null, state: {}, questId: q }) : row.room.firstStage;
      stages.add(first ?? 'main');
    }
    if (Array.isArray(mod.STAGES)) mod.STAGES.forEach((s) => stages.add(s));
    for (const m of read(`public/js/quest-rooms/${row.file}`).matchAll(/gotoStage\('([\w-]+)'/g)) stages.add(m[1]);
    for (const named of Object.values(NAMED_STAGES)) if (named.room === row.id) named.stages.forEach((s) => stages.add(s));
    row.stages = [...stages];
  }
  return rows;
}

describe('R24 (#817): no built room has a floor you fall to and can\'t get back from', () => {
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

  const ctxFor = (row, stage) => ({ PIXI: fakePixi, kit, data: {}, param: () => null, stage, questId: row.quests[0], engine: { buildStreetScene: () => new fakePixi.Container() }, state: {}, run: {} });
  const roomBuff = (own) => ({ ...NORMAL_BUFF, ...(own || {}), jump: (own?.jump ?? 1) * REMAKE_ROOM_PHYSICS.jump, gravity: (own?.gravity ?? 1) * REMAKE_ROOM_PHYSICS.gravity, airFriction: REMAKE_ROOM_PHYSICS.airFriction });

  it('every stage a quest room moves to by a name is in the sweep', () => {
    const missing = [];
    for (const file of readdirSync(new URL('../public/js/quest-rooms/', import.meta.url))) {
      for (const m of read(`public/js/quest-rooms/${file}`).matchAll(/gotoStage\(([^'),][^),]*)/g)) {
        if (NAMED_STAGES[file]?.expr !== m[1].trim()) missing.push(`${file}: gotoStage(${m[1]})`);
      }
    }
    assert.deepEqual(missing, [], 'add the stages that name takes to NAMED_STAGES');
  });

  it('every quest room scene, every stage', async () => {
    const bad = [];
    let scenes = 0;
    for (const row of await questRooms()) {
      for (const stage of row.stages) {
        const ctx = ctxFor(row, stage);
        if (row.room.street?.(ctx, stage)?.tsid || !row.room.build) continue;
        const scene = row.room.build(ctx, stage);
        scenes += 1;
        const name = `${row.id}/${stage}`;
        bad.push(...say(name, sceneTraps(scene, { buff: row.room.clientJump ? { ...NORMAL_BUFF, ...(row.room.physics?.(ctx) || {}) } : roomBuff(row.room.physics?.(ctx)), goals: GOALS[name] || [] })));
      }
    }
    assert.ok(scenes >= 30, `${scenes} scenes swept`);
    assert.deepEqual(bad, []);
  });

  it('every quest room on a street of its own, from the room\'s spawn', async () => {
    const bad = [];
    let streets = 0;
    for (const row of await questRooms()) {
      for (const stage of row.stages) {
        const at = row.room.street?.(ctxFor(row, stage), stage);
        if (!at?.tsid) continue;
        const street = JSON.parse(read(`public/assets/streets/${at.tsid}.json`));
        const own = streetBuff(street);
        streets += 1;
        // quest-instances physics: a room on a street moves as the client did, at the plain jump at least.
        bad.push(...say(`${row.id}/${stage} (${street.label})`, sceneTraps({ street, height: street.bounds.b - street.bounds.t, spawn: { x: at.x, y: at.y } }, { buff: { ...own.buff, jump: Math.max(1, own.buff.jump) } })));
      }
    }
    assert.ok(streets >= 5, `${streets} streets swept`);
    assert.deepEqual(bad, []);
  });

  it('the race courses, from either start', () => {
    const bad = [];
    for (const id of RACE_COURSE_IDS) {
      const c = raceCourse(id);
      const hazards = new Set(c.platforms.filter((p) => p.hazard).map((p) => p.id));
      for (const who of ['player', 'rival']) {
        const r = sceneTraps({ ...c, platforms: c.platforms.filter((p) => !p.comes), spawn: c.spawn[who] }, { buff: { ...NORMAL_BUFF, gravity: c.gravity ?? 1, speed: c.speed ?? 1 }, goals: c.finish ? [c.finish] : [], safeLine: (p) => hazards.has(p.id) });
        bad.push(...say(`race ${id} (${who})`, r));
      }
    }
    assert.deepEqual(bad, []);
  });

  it('the tutorial\'s levels, at a new character\'s jump', () => {
    const ph = tutorialPhysics([]);
    const buff = { ...NORMAL_BUFF, speed: ph.speed, jump: ph.jump, tripleJump: 0 };
    const bad = [];
    for (const [stage, L] of [['clouds', cloudsLayout()], ['training1', training1Layout()], ['training2', training2Layout()]]) {
      // newxp-feature enterNewxpScene: ladders as the scene's walls, the barriers on the street.
      bad.push(...say(`newxp/${stage}`, sceneTraps({ ...L, walls: L.ladders || [] }, { buff, goals: GOALS[`newxp/${stage}`] || [] })));
    }
    assert.deepEqual(bad, []);
  });

  it('Le Voyage Violet and a neighbour\'s street', () => {
    const voyage = buildVoyageScene(fakePixi);
    const bad = [
      ...say('voyage', sceneTraps({ width: VOYAGE_W, height: VOYAGE_H, platforms: voyage.platforms, spawn: { x: VOYAGE_ARRIVAL.x + VOYAGE_OFFSET.x, y: VOYAGE_FLOOR } })),
      ...say('neighbour', sceneTraps({ ...NEIGHBOUR_SCENE, platforms: neighbourPlatforms(), spawn: { x: 300, y: NEIGHBOUR_SCENE.groundY } })),
    ];
    assert.deepEqual(bad, []);
  });

  it('the sweep finds #817: Waterfall Hollow without its end walls traps at both ends', () => {
    const stage = 'waterfall_04_wider';
    const scene = esquibeth.room.build({ PIXI: fakePixi, kit, data: {}, param: () => null, stage, engine: {}, state: {} }, stage);
    const r = sceneTraps({ ...scene, barriers: [] }, { buff: roomBuff(null) });
    assert.ok(r.start);
    const [left, right] = [esquibeth.HOLLOW.floor[0][0], esquibeth.HOLLOW.floor.at(-1)[0]];
    assert.ok(r.traps.some((t) => t.line === 'the scene bottom' && t.x2 < left), `left end: ${JSON.stringify(r.traps)}`);
    assert.ok(r.traps.some((t) => t.line === 'the scene bottom' && t.x1 > right), `right end: ${JSON.stringify(r.traps)}`);
    assert.deepEqual(sceneTraps(scene, { buff: roomBuff(null) }).traps, [], 'with them, none');
  });

  it('a landing stopped by a wall stands on its own side (wallLandings), so the sweep never walks through a wall', () => {
    // A floor with a wall 2 px left of a stand point (stand points every 8 px from x 24): a jump at
    // it slides down the wall and lands at x 1749.4, nearer the stand point at 1752, past the wall.
    const scene = { width: 3200, height: 1700, spawn: { x: 1600, y: 1600 }, platforms: [{ id: 'floor', x1: 0, y1: 1600, x2: 3200, y2: 1600 }], barriers: [{ id: 'wall', x: 1750, y: 1200, h: 400, pc_perm: null }] };
    const street = sceneStreet(scene);
    const buff = { ...NORMAL_BUFF, jump: 0.7105 };
    const reached = (opts) => {
      const { graph: g } = buildReachGraph(street, { buff, scale: 1, ...opts });
      let from = 0;
      for (let n = 0; n < g.x.length; n += 1) if (Math.abs(g.x[n] - 1600) < 4) from = n;
      const seen = g.bfs([from]);
      return g.x.some((x, n) => seen[n] && x > 1750);
    };
    assert.equal(reached({ wallLandings: true }), false);
  });
});
