/**
 * Report #1697 (Uskela Passage, online): petting a Piggy said "You need to be closer." with the
 * player standing on it. The page had walked the street's Piggy to food by itself, across the
 * street, while the server still had it at home and measured the pet from there (objects.go
 * handleAct: 1600 px across). Two ways in: a hunger tick overdue since the last visit, run on
 * arrival before the server's snapshot, and a food stack only this player sees. Ticket 40 had
 * closed the third, a tree the player works (animal-mood-feature onEvent). Now only the server
 * walks a public street's own Piggies to food; solo they still go by themselves.
 */

import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { animalMoodFeature } from '../public/js/features/animal-mood-feature.js?v=9a2cdaeb';
import { streetObjectsFeature } from '../public/js/features/street-objects-feature.js?v=c78ccf00';

const TSID = 'GIFMGTCIQGU13TS'; // Uskela Passage
const HOME = { x: 506, y: 642.5, range: 90 }; // its one Piggy (the server's data/objects.json)
const TREES = [[4884, 652], [1198.3, 482.8], [3293, 616.8]];
const SPOT = { x: 3105, y: 621 }; // where the player stood
const SERVER_REACH_X = 1600; // objects_pigs.go pigReachX
const HOUR = 3_600_000;
const FRAME_MS = 50;

/** The street with its Piggy; `online` with the realtime server, whose snapshot comes when asked. */
function rig(t, { online = true, hungerAt = HOUR, own = false } = {}) {
  t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  const listeners = new Map();
  const client = {
    state: 'online',
    wanted: TSID,
    me: { id: 7 },
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
      return () => {};
    },
    send: () => true,
    emit(type, detail) {
      for (const fn of listeners.get(type) || []) fn(detail);
    },
  };
  const walk = [{}];
  const sprite = {
    x: HOME.x, y: HOME.y, baseX: HOME.x, range: HOME.range, home: { x: HOME.x, range: HOME.range }, vx: 0.45,
    baseScale: 1, scale: { x: 1, y: 1 }, visible: true, destroyed: false, textures: walk, playing: true,
    gotoAndPlay() { this.playing = true; }, gotoAndStop() { this.playing = false; }, play() { this.playing = true; },
  };
  const pig = {
    classId: 'npc_piggy', label: 'Piggy', classIndex: 0, sprite,
    animalKey: own ? `${TSID}:husbandry:a1` : `${TSID}:npc_piggy:0`,
    ...(own ? { husbandryAnimal: 'a1' } : {}),
    state: { mood: 1, hunger: 3, isDaily: 0, moodVersion: 1, hungerAt: Date.now() + hungerAt },
  };
  const trees = TREES.map(([x, y], i) => ({
    classId: 'trant_spice', treeIndex: i, state: { fruitCount: 5 }, sprite: { x, y, visible: true, destroyed: false, scale: { x: 1 } },
  }));
  const engine = {
    mode: online ? 'multiplayer' : 'solo', started: true, streetTsid: TSID, street: { tsid: TSID, hubName: 'Jethimadh' }, worldW: 6000,
    interactables: [pig, ...trees], droppedItems: { streets: {} }, textures: { piggyWalk: { frames: walk } }, platforms: [], groundY: 642,
    player: { ...SPOT }, pc: {}, inv: {}, camera: { x: 0, y: 0, w: 1280 },
    inScene: () => false, transientInstance: () => false, homeContext: () => ({ inHome: false }), busy: () => false,
    acting: () => false, actingOn: () => false, param: (k) => (k === 'pigroot' ? 'off' : null),
    setData() {}, say() {}, save() {}, toast() {}, pushActivity() {}, droppedItemsChanged() {}, streetSlot: () => ({}),
    placement: (key) => (key === 'piggies' ? [{ x: HOME.x, y: HOME.y, room: 400 }] : []),
    query(hook, ...args) {
      if (hook === 'realtimeClient') return online ? client : null;
      if (hook === 'piggyPathPose') return animalMoodFeature.piggyPathPose(...args);
      return typeof streetObjectsFeature[hook] === 'function' ? streetObjectsFeature[hook](...args) : null;
    },
  };
  streetObjectsFeature._reset();
  animalMoodFeature.onStreetClear();
  const out = { engine, pig, trees, client, farthest: 0 };
  out.run = (seconds) => {
    for (let i = 0; i < (seconds * 1000) / FRAME_MS; i += 1) {
      t.mock.timers.tick(FRAME_MS);
      streetObjectsFeature.onTick(FRAME_MS, Date.now(), engine);
      animalMoodFeature.onTick(FRAME_MS, Date.now(), engine);
      sprite._path?.(FRAME_MS / (1000 / 60));
      out.farthest = Math.max(out.farthest, Math.abs(sprite.x - HOME.x));
    }
  };
  out.join = () => {
    streetObjectsFeature.onTick(FRAME_MS, Date.now(), engine);
    client.emit('roster', { street: TSID, players: [] });
  };
  out.snapshot = (objs = {}) => client.emit('msg:objs', {
    t: 'objs', street: TSID, snap: true, creatures: true, pigpaths: true, pigtrips: true, animals: [],
    homes: { 'pig:0': [HOME.x, HOME.range] }, trunks: TREES.map(([x]) => x), now: Date.now(),
    objs: [{ id: 'pig:0', mood: 1, hunger: 3, lag: 0, hold: 0, in: HOUR, ...objs }],
  });
  out.dropFood = (at = SPOT) => { engine.droppedItems.streets[TSID] = [{ id: 'own1', classTsid: 'cherry', count: 1, ...at }]; };
  return out;
}

const nearHome = (r) => assert.ok(r.farthest <= HOME.range + 1, `the page walked it ${Math.round(r.farthest)} px from its home`);

describe('#1697: online, the page never walks the street\'s own Piggy to food', () => {
  afterEach(() => {
    animalMoodFeature.onStreetClear();
    streetObjectsFeature._reset();
  });

  it('a hunger tick overdue since the last visit does not run before the server\'s snapshot', (t) => {
    const r = rig(t, { hungerAt: -HOUR });
    r.join();
    r.run(0.3);
    assert.equal(r.pig.state.hunger, 3, 'its hunger is the server\'s to move');
    r.snapshot();
    r.run(120);
    assert.equal(streetObjectsFeature.sharedPiggy(r.pig, r.engine), true);
    nearHome(r);
  });

  it('nor while the connection is away', (t) => {
    const r = rig(t);
    r.join();
    r.snapshot({ in: 5000 });
    r.run(2);
    r.client.state = 'reconnecting';
    for (const tree of r.trees) tree.state.fruitCount = 5; // fruit on them when its tick falls due
    r.run(120);
    nearHome(r);
  });

  it('a food stack only this player sees sends it nowhere', (t) => {
    const r = rig(t);
    r.join();
    r.snapshot();
    r.run(2);
    r.dropFood();
    r.run(120);
    nearHome(r);
  });

  it('the server\'s own walk to food is still drawn', (t) => {
    const r = rig(t);
    r.join();
    r.snapshot({ trip: { x0: HOME.x, x1: 900, c0: Date.now(), leg: 9381, eat: 3000 } });
    r.run(11);
    assert.ok(Math.abs(r.pig.sprite.x - 900) < 2, `at its food: ${r.pig.sprite.x}`);
  });
});

describe('#1697: Piggies the page keeps still go for food', () => {
  afterEach(() => {
    animalMoodFeature.onStreetClear();
    streetObjectsFeature._reset();
  });

  it('solo, a dropped stack brings the hungry Piggy, out past the server\'s old reach too', (t) => {
    const r = rig(t, { online: false });
    r.run(2);
    r.dropFood();
    r.run(120);
    assert.ok(r.farthest > SERVER_REACH_X, `it went ${Math.round(r.farthest)} px`);
    assert.equal(r.pig.state.hunger, 0, 'fed');
  });

  it('solo, a hunger tick while you are there sends it to a tree', (t) => {
    const r = rig(t, { online: false, hungerAt: 3000 });
    r.run(150);
    assert.equal(r.pig.state.hunger, 0, 'fed');
    assert.equal(r.trees[2].state.fruitCount, 4, 'one fruit off the tree on its level');
  });

  it('online, a Piggy you released (yours alone) still goes for your dropped food', (t) => {
    const r = rig(t, { own: true });
    r.join();
    r.snapshot();
    r.run(2);
    r.dropFood({ x: HOME.x + 300, y: HOME.y });
    r.run(20);
    assert.equal(r.pig.state.hunger, 0, 'fed');
  });
});
