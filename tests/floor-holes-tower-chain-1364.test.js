/**
 * #1364 (Option A): Shortcut to Urth (310) & Manhole (353) fall-through rugs on Tower upper floors
 * + chained straight-through multi-floor falls (3rd -> 2nd -> ground, Tower N -> ... -> Lobby).
 *
 * Run: node --test tests/floor-holes-tower-chain-1364.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({
  ImageSource: FakeSource,
  Texture: FakeTexture,
  Sprite: FakeTexSprite,
  Point: class { constructor(x = 0, y = 0) { this.x = x; this.y = y; } },
  Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } },
}, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
};

const {
  FALL_ARRIVE_ABOVE,
  FALL_CHAIN_MAX_MS,
  FALL_SINK_PX,
  MAX_FALL_CHAIN,
  chainFallCheck,
  fallCheck,
  fallDone,
  floorHoles,
} = await import('../public/js/home-floor-holes.js?v=8091c12f');
const { INTERIOR, furnitureSize } = await import('../public/js/home-decor.js?v=9ca52f04');
const { NORMAL_BUFF, avatarGround, stepAvatar } = await import('../public/js/avatar-step.js?v=91deacc2');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=70b675d5');
const { homeTowerFeature, towerApi } = await import('../public/js/features/home-tower-feature.js?v=43abe497');

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const FLOOR = INTERIOR.floorY; // 620
const rug = (id, upgradeId, x) => ({
  id,
  classTsid: 'furniture_rug',
  upgradeId,
  slot: 'floor',
  plat: 'rug',
  x,
  y: FLOOR,
  facingRight: true,
});

function makeEngine() {
  let currentScene = null;
  const entered = [];
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    camera: { x: 0, y: 0, w: 960, h: 600 },
    param: () => null,
    save() {},
    data: {},
    setData(k, v) { this.data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity() {},
    floatText() {},
    updateHud() {},
    refreshHomeScene() {},
    inv: {},
    pc: { level: 60, imagination: 1_000_000, energy: 100, mood: 100 },
    learnedSkills: [],
    player: { x: 800, y: FLOOR, vx: 0, vy: 0, onGround: true },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    acting: () => false,
    register(t) { return t; },
    unregister() {},
    query: () => null,
    streetWorld: () => null,
    streetSlot: () => ({}),
    get currentScene() { return currentScene; },
    entered,
    async enter(tsid, opts = {}) {
      entered.push({ tsid, opts });
      currentScene = homesFeature.homeScene('interior', engine);
      currentScene.spawnTargets();
      const sx = currentScene.spawnFor(opts);
      engine.player.x = Number.isFinite(sx) ? sx : 800;
      engine.player.y = FLOOR;
      engine.player.vx = 0;
      engine.player.vy = 0;
      engine.player.onGround = true;
      currentScene.enter();
      return currentScene;
    },
  };
  const engine = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
  return engine;
}

/** Step physics + homesFeature.onTick until either the scene changes or maxFrames elapse. */
async function stepUntilSceneChange(engine, { startNow = 1000, maxFrames = 90, vx = 0 } = {}) {
  const startScene = engine.currentScene;
  let now = startNow;
  for (let f = 0; f < maxFrames; f += 1) {
    const sc = engine.currentScene;
    const lines = sc.background.platformsScreen;
    const street = { bounds: { l: 0, r: sc.width, t: 0, b: FLOOR + 120 } };
    if (vx) engine.player.vx = vx;
    stepAvatar(engine.player, {
      dt: 1,
      buff: NORMAL_BUFF,
      platforms: lines,
      worldW: sc.width,
      worldH: street.bounds.b,
      ground: (px, py, vy) => avatarGround(lines, px, py, vy, { street, fallback: FLOOR }),
    });
    homesFeature.onTick(1000 / 60, now, engine);
    await Promise.resolve();
    await Promise.resolve();
    now += 1000 / 60;
    if (engine.currentScene !== startScene) return { changed: true, frames: f + 1, now };
  }
  return { changed: false, frames: maxFrames, now };
}

beforeEach(() => {
  const eng = makeEngine();
  homeTowerFeature.restore({ built: false, floors: 0, floor: null }, eng);
  homesFeature.restore({}, eng);
});

describe('#1364 pure rules (home-floor-holes.js)', () => {
  const holes = floorHoles([rug(1, 310, 800), rug(2, 353, 1100)], furnitureSize);

  it('chainFallCheck returns the aligned hole on upper floors and guards against ground floor, editing, busy, off-hole x, and infinite loops', () => {
    assert.equal(chainFallCheck({ floor: 1, x: 800, holes, chainDepth: 1 })?.id, 1);
    assert.equal(chainFallCheck({ floor: 2, x: 1100, holes, chainDepth: 2 })?.id, 2);
    assert.equal(chainFallCheck({ floor: 0, x: 800, holes, chainDepth: 1 }), null, 'ground floor / Tower lobby stops chain');
    assert.equal(chainFallCheck({ floor: null, x: 800, holes, chainDepth: 1 }), null);
    assert.equal(chainFallCheck({ floor: 1, x: 500, holes, chainDepth: 1 }), null, 'off-hole landing stops chain');
    assert.equal(chainFallCheck({ floor: 1, x: 800, holes, editing: true, chainDepth: 1 }), null, 'Decorate mode stays safe');
    assert.equal(chainFallCheck({ floor: 1, x: 800, holes, busy: true, chainDepth: 1 }), null, 'busy stays safe');
    assert.equal(chainFallCheck({ floor: 1, x: 800, holes, chainDepth: MAX_FALL_CHAIN - 1 })?.id, 1, 'below MAX_FALL_CHAIN still chains');
    assert.equal(chainFallCheck({ floor: 1, x: 800, holes, chainDepth: MAX_FALL_CHAIN }), null, 'MAX_FALL_CHAIN breaks infinite loops');
  });

  it('fallDone respects custom maxMs for ceiling-to-floor chained drops', () => {
    assert.equal(fallDone({ feetY: FLOOR, floorY: FLOOR, elapsedMs: 1000, maxMs: FALL_CHAIN_MAX_MS }), false);
    assert.equal(fallDone({ feetY: FLOOR + FALL_SINK_PX, floorY: FLOOR, elapsedMs: 500, maxMs: FALL_CHAIN_MAX_MS }), true);
    assert.equal(fallDone({ feetY: FLOOR, floorY: FLOOR, elapsedMs: FALL_CHAIN_MAX_MS, maxMs: FALL_CHAIN_MAX_MS }), true);
  });

  it('fallCheck still requires walking across the hole on upper floors (standing still and jumping stay safe)', () => {
    assert.equal(fallCheck({ floor: 2, onGround: true, prevX: 796, x: 800, vx: 4, holes })?.id, 1);
    assert.equal(fallCheck({ floor: 2, onGround: true, prevX: 800, x: 800, vx: 0, holes }), null, 'standing still stays safe');
    assert.equal(fallCheck({ floor: 2, onGround: false, prevX: 796, x: 800, vx: 4, holes }), null, 'jumping over hole stays safe');
  });
});

describe('#1364 Tower upper floors fall-through (homes-feature + home-tower-feature)', () => {
  function setupTower(eng, { floors = 3, startFloor = 2, towerDecor = [] } = {}) {
    homeTowerFeature.restore({ built: true, floors, floor: startFloor, expanding: false }, eng);
    homesFeature.restore({
      towerDecor: Array.from({ length: floors }, (_, i) => ({
        placed: towerDecor[i] || [],
        wallSegments: 6,
        layout: 'tower',
        starterKit: true,
      })),
    }, eng);
  }

  it('walking onto Shortcut to Urth (310) on Tower floor 2 drops to Tower floor 1 at the same x; standing still or Decorate mode stays safe', async () => {
    const eng = makeEngine();
    setupTower(eng, {
      floors: 3,
      startFloor: 2,
      towerDecor: [[], [], [rug(10, 310, 800)]],
    });
    await eng.enter('RH_HOME_INT', {});
    assert.equal(towerApi.currentFloor(), 2);
    assert.match(eng.data.homeHoles, /^310:\d+-\d+$/, 'Tower upper floor exposes floor holes');

    // Standing still directly on the crack does NOT drop you.
    eng.player.x = 800;
    eng.player.y = FLOOR;
    eng.player.vx = 0;
    eng.player.onGround = true;
    const still = await stepUntilSceneChange(eng, { startNow: 1000, maxFrames: 20, vx: 0 });
    assert.equal(still.changed, false, 'standing still on Tower hole stays on floor 2');
    assert.equal(towerApi.currentFloor(), 2);

    // Walk onto the hole from the left -> drops to Tower floor 1 through the ceiling.
    eng.player.x = 700;
    eng.player.y = FLOOR;
    eng.player.onGround = true;
    const drop = await stepUntilSceneChange(eng, { startNow: 2000, maxFrames: 120, vx: 4.4 });
    assert.equal(drop.changed, true, 'walking onto Tower floor 2 hole drops to floor 1');
    assert.equal(towerApi.currentFloor(), 1);
    assert.match(eng.data.homeFallLast, /^fell:tower:2->1@\d+$/);
    assert.equal(eng.player.y, FLOOR - FALL_ARRIVE_ABOVE, 'arrives through floor 1 ceiling');
    assert.equal(eng.player.onGround, false);
    assert.ok(Math.abs(eng.player.x - 800) <= 120, `landed near hole x (${eng.player.x})`);
  });

  it('Tower Lobby (floor 0) never drops through a hole rug', async () => {
    const eng = makeEngine();
    setupTower(eng, {
      floors: 3,
      startFloor: 0,
      towerDecor: [[rug(11, 353, 800)], [], []],
    });
    await eng.enter('RH_HOME_INT', {});
    assert.equal(towerApi.currentFloor(), 0);
    assert.equal(eng.data.homeHoles, '', 'Tower Lobby exposes no holes');

    eng.player.x = 700;
    eng.player.y = FLOOR;
    eng.player.onGround = true;
    const walk = await stepUntilSceneChange(eng, { startNow: 1000, maxFrames: 60, vx: 4.4 });
    assert.equal(walk.changed, false, 'walking across rug in Tower Lobby does not fall');
    assert.equal(towerApi.currentFloor(), 0);
  });

  it('chains straight through Tower floor 2 -> floor 1 -> Tower Lobby (floor 0) when holes align, then lands safely on Lobby', async () => {
    const eng = makeEngine();
    setupTower(eng, {
      floors: 3,
      startFloor: 2,
      towerDecor: [
        [rug(20, 310, 800)], // Lobby (floor 0): must NOT loop or drop further
        [rug(21, 353, 800)], // Floor 1: aligned Manhole chains straight through
        [rug(22, 310, 800)], // Floor 2: Shortcut to Urth initiates drop
      ],
    });
    await eng.enter('RH_HOME_INT', {});
    assert.equal(towerApi.currentFloor(), 2);

    eng.player.x = 700;
    eng.player.y = FLOOR;
    eng.player.onGround = true;
    const drop1 = await stepUntilSceneChange(eng, { startNow: 1000, maxFrames: 120, vx: 4.4 });
    assert.equal(drop1.changed, true, 'dropped from Tower floor 2 to floor 1');
    assert.equal(towerApi.currentFloor(), 1);
    assert.match(eng.data.homeFallLast, /^chaining:tower:1@\d+$/, 'floor 1 aligned rug starts chained drop immediately');

    // No walking input at all: gravity alone carries the player straight through floor 1 into Lobby (floor 0)!
    eng.player.vx = 0;
    const drop2 = await stepUntilSceneChange(eng, { startNow: drop1.now, maxFrames: 120, vx: 0 });
    assert.equal(drop2.changed, true, 'chained straight through Tower floor 1 to Lobby');
    assert.equal(towerApi.currentFloor(), 0);
    assert.match(eng.data.homeFallLast, /^fell:tower:1->0@\d+$/);

    // Gravity lands safely on Tower Lobby floor (no infinite loop even with rug on Lobby).
    const land = await stepUntilSceneChange(eng, { startNow: drop2.now, maxFrames: 120, vx: 0 });
    assert.equal(land.changed, false, 'stops cleanly on Tower Lobby');
    assert.equal(towerApi.currentFloor(), 0);
    assert.equal(eng.player.onGround, true);
    assert.equal(Math.round(eng.player.y), FLOOR);
  });

  it('visitorHomeScene exposes holes on built upper Tower floors and honors via=hole landing x', () => {
    const view = {
      owner: { id: 42, name: 'Ada' },
      home: { owned: true, style: 'meadow' },
      homes: {
        decor: { placed: [] },
        cult: { items: [] },
        tower: { built: true, floors: 3, expanding: false },
        towerDecor: [
          { placed: [rug(1, 310, 800)], wallSegments: 6, layout: 'tower', starterKit: true },
          { placed: [rug(2, 353, 800)], wallSegments: 6, layout: 'tower', starterKit: true },
          { placed: [rug(3, 310, 800)], wallSegments: 6, layout: 'tower', starterKit: true },
        ],
      },
    };
    const eng = makeEngine();
    const lobby = visitorHomeScene(eng, view, 'tower', { floor: 0, via: 'hole', doorX: 812 });
    assert.deepEqual(lobby.holes, [], 'visitor Tower Lobby has no fall-through holes');
    assert.equal(lobby.spawnX, 812, 'visitor arriving via hole spawns at landing x');
    const upper = visitorHomeScene(eng, view, 'tower', { floor: 1, via: 'hole', doorX: 812 });
    assert.equal(upper.holes.length, 1, 'visitor upper Tower floor exposes its hole');
    assert.equal(upper.holes[0].upgradeId, 353);
    assert.equal(upper.spawnX, 812);
  });
});

describe('#1364 chained 3rd -> 2nd -> ground fall in a 3-floor house', () => {
  function setupHouse(eng, { startFloor = 2, ground = [], floor1 = [], floor2 = [] } = {}) {
    homesFeature.restore({
      decor: { placed: ground, wallSegments: 6, starterKit: true },
      floors: {
        at: startFloor,
        upper: [
          { placed: floor1, wallSegments: 6, starterKit: true },
          { placed: floor2, wallSegments: 6, starterKit: true },
        ],
        links: [],
      },
    }, eng);
  }

  it('chains straight through 3rd floor -> 2nd floor -> ground floor when rugs are aligned under landing x', async () => {
    const eng = makeEngine();
    setupHouse(eng, {
      startFloor: 2,
      ground: [rug(30, 310, 380)], // Ground floor rug must NOT trigger another drop
      floor1: [rug(31, 353, 380)], // Aligned Manhole on 2nd floor
      floor2: [rug(32, 310, 380)], // Shortcut to Urth on 3rd floor
    });
    await eng.enter('RH_HOME_INT', {});
    assert.equal(eng.data.homeFloor, 2);

    // Walk across 3rd floor crack from the left.
    eng.player.x = 180;
    eng.player.y = FLOOR;
    eng.player.onGround = true;
    const drop1 = await stepUntilSceneChange(eng, { startNow: 1000, maxFrames: 120, vx: 4.4 });
    assert.equal(drop1.changed, true, 'fell from 3rd floor to 2nd floor');
    assert.equal(eng.data.homeFloor, 1);
    assert.match(eng.data.homeFallLast, /^chaining:1@\d+$/, '2nd floor aligned rug immediately chains the drop');

    // Release walk key: gravity alone drops straight through 2nd floor into ground floor!
    eng.player.vx = 0;
    const drop2 = await stepUntilSceneChange(eng, { startNow: drop1.now, maxFrames: 120, vx: 0 });
    assert.equal(drop2.changed, true, 'chained straight through 2nd floor to ground floor');
    assert.equal(eng.data.homeFloor, 0);
    assert.match(eng.data.homeFallLast, /^fell:1->0@\d+$/);

    // Lands safely on the ground floor and does not drop further.
    const land = await stepUntilSceneChange(eng, { startNow: drop2.now, maxFrames: 120, vx: 0 });
    assert.equal(land.changed, false, 'stops cleanly on ground floor');
    assert.equal(eng.data.homeFloor, 0);
    assert.equal(eng.player.onGround, true);
    assert.equal(Math.round(eng.player.y), FLOOR);
  });

  it('does NOT chain when the 2nd floor hole is offset from landing x; lands safely on 2nd floor', async () => {
    const eng = makeEngine();
    setupHouse(eng, {
      startFloor: 2,
      floor1: [rug(41, 353, 150)], // Far left of 380: NOT aligned
      floor2: [rug(42, 310, 380)],
    });
    await eng.enter('RH_HOME_INT', {});
    assert.equal(eng.data.homeFloor, 2);

    eng.player.x = 180;
    eng.player.y = FLOOR;
    eng.player.onGround = true;
    const drop1 = await stepUntilSceneChange(eng, { startNow: 1000, maxFrames: 120, vx: 4.4 });
    assert.equal(drop1.changed, true, 'fell from 3rd floor to 2nd floor');
    assert.equal(eng.data.homeFloor, 1);
    assert.match(eng.data.homeFallLast, /^fell:2->1@\d+$/, 'no chain started');

    eng.player.vx = 0;
    const land = await stepUntilSceneChange(eng, { startNow: drop1.now, maxFrames: 120, vx: 0 });
    assert.equal(land.changed, false, 'lands safely on 2nd floor');
    assert.equal(eng.data.homeFloor, 1);
    assert.equal(eng.player.onGround, true);
    assert.equal(Math.round(eng.player.y), FLOOR);
  });
});
