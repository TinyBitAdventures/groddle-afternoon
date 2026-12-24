/**
 * Report #1063, Austin's call (2026-12-07): entering a Tower from its roof lands you on the top finished floor,
 * under the roof hatch; the street door still goes to floor 0; the hatch stays on the top finished floor. Before,
 * the Tower's "enter" always went to floor 0 by the door, wherever you stood (home-tower-feature.js runVerb), and a
 * visitor's too (neighbours-mp-feature.js enterTower). Ours: Glitch had no roof hatch (#1008/#1009).
 * Run: node --test tests/r1063-tower-roof-enter.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { Display, FakeEl, fakePixi } from './fake-scene.js';

globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
class FakeTexture extends Display {
  constructor(opts = {}) {
    super();
    this.source = opts.source;
  }
}
FakeTexture.EMPTY = new Display();
FakeTexture.from = (src) => new FakeTexture({ source: src });
const pixi = new Proxy({ Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: FakeTexture }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = pixi;
globalThis.Image ??= class { set src(_) {} };

const { TOWER_CHASSIS, TOWER_GEO, towerRoofLines, extraFloors } = await import('../public/js/home-tower.js?v=3a49d1a9');
const { towerHatchX, towerNeedsHatch, towerRoofEntryFloor, towerRoofEntryX } = await import('../public/js/roof-hatch.js?v=248d3d4b');
const { homeTowerFeature, standsOnTowerRoof, towerApi, towerRoofSpot } = await import('../public/js/features/home-tower-feature.js?v=48117743');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=dc7cd418');

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const TOWER_X = 1000;
const GROUND_Y = 870;
const saved = (floors, style = 'quarry', top = 1) => ({ built: true, floors, style, config: { floor_top: top } });

/** The home street with the Tower drawn at TOWER_X: its flat top in the street's lines (drawExterior's setTowerRoofLines). */
function streetEngine(player, state) {
  return {
    mode: 'solo', inv: {}, pc: { energy: 500, level: 20 }, player, data: {},
    platforms: [{ id: 'ground', x1: 0, y1: GROUND_Y, x2: 4000, y2: GROUND_Y }, ...towerRoofLines(state.style, extraFloors(state), state.config, true, TOWER_X, GROUND_Y)],
    param: () => null, setData(k, v) { this.data[k] = v; }, save() {}, pushActivity() {}, prompt() {}, toast() {},
    updateHud() {}, refreshPack() {}, refreshHomeScene() {}, query: () => null, playSound() {},
    async enter(tsid, opts) { this.entered = { tsid, opts }; return true; },
  };
}

/** Choose the Tower's "enter" standing at `at` (or on its roof); the floor and how you arrived. */
async function enterFrom(floors, at, style, top) {
  const state = saved(floors, style, top);
  homeTowerFeature.restore(state, streetEngine({ x: 0, y: 0 }, state));
  const st = towerApi.state();
  const roof = towerRoofSpot(st, { x: TOWER_X, groundY: GROUND_Y });
  const engine = streetEngine(at === 'roof' ? { x: roof.x, y: roof.y, onGround: true } : { ...at, onGround: true }, state);
  homeTowerFeature.restore(state, engine);
  homeTowerFeature.runVerb({ classId: TOWER_CHASSIS }, 'enter', engine);
  await new Promise((r) => setTimeout(r, 0));
  return { floor: towerApi.state().floor, via: towerApi.takeFloorArrival(), engine, st };
}

describe('#1063 entering your Tower from its roof', () => {
  it('a 7-floor flat Tower: from the roof, the top floor (fails before: floor 0 by the door)', async () => {
    const { floor, via, engine, st } = await enterFrom(7, 'roof');
    assert.equal(towerNeedsHatch(st), true, 'this Tower has a roof hatch');
    assert.equal(floor, 6, `went to floor ${floor}`);
    assert.equal(via, 'roof');
    assert.equal(engine.entered.tsid, 'RH_HOME_INT');
    assert.equal(engine.entered.opts.pol?.type, 'tower', 'still coming in from outside');
  });

  it('the street door still goes to floor 0, by the door', async () => {
    const { floor, via } = await enterFrom(7, { x: TOWER_X, y: GROUND_Y });
    assert.equal(floor, 0);
    assert.equal(via, 'door');
  });

  it('the smallest Tower (START_FLOORS 2): its top floor, 1; a Tower going up a floor: the top finished one', async () => {
    const small = await enterFrom(2, 'roof');
    assert.equal(small.floor, 1);
    assert.equal(small.via, 'roof');
    assert.equal(towerRoofEntryFloor({ ...saved(7), expanding: true }), 6, 'never the floor under construction');
  });

  it('a Tower with only floor 0 finished: floor 0, under where the hatch would be', () => {
    assert.equal(towerRoofEntryFloor({ built: true, floors: 1 }), 0);
    assert.equal(towerRoofEntryFloor({ built: true, floors: 0 }), 0);
    assert.equal(towerRoofEntryX({ ...saved(1), facingRight: true }, { width: 1178 }), 589);
  });

  it('standing over the top counts (mid-jump), beside the Tower or under its top does not', () => {
    const state = saved(7);
    const st = { ...state, facingRight: true };
    const roof = towerRoofSpot(st, { x: TOWER_X, groundY: GROUND_Y });
    assert.equal(standsOnTowerRoof(streetEngine({ x: roof.x, y: roof.y }, state)), true);
    assert.equal(standsOnTowerRoof(streetEngine({ x: roof.x, y: roof.y - 120 }, state)), true, 'jumping on the roof');
    assert.equal(standsOnTowerRoof(streetEngine({ x: roof.x, y: GROUND_Y }, state)), false, 'at the door');
    assert.equal(standsOnTowerRoof(streetEngine({ x: TOWER_X + 900, y: roof.y }, state)), false, 'level with it, off to the side');
  });
});

describe('#1063 on the Tower tops that stand a line since 2026-12-19 (railed walks, funnel rims, level ledges)', () => {
  for (const [style, top] of [['base', 1], ['base', 6], ['quarry', 2], ['spaceship', 1], ['spaceship', 4], ['adobe', 2]]) {
    it(`${style} ${top}, 7 floors: from its roof, the top floor; from the door, floor 0`, async () => {
      const roof = await enterFrom(7, 'roof', style, top);
      assert.equal(roof.floor, 6);
      assert.equal(roof.via, 'roof');
      const door = await enterFrom(7, { x: TOWER_X, y: GROUND_Y }, style, top);
      assert.equal(door.floor, 0);
      assert.equal(door.via, 'door');
    });
  }

  it('a top with several surfaces: standing on any of them is on the roof', () => {
    for (const top of [1, 4]) {
      const state = saved(7, 'spaceship', top);
      const lines = towerRoofLines(state.style, extraFloors(state), state.config, true, TOWER_X, GROUND_Y);
      assert.ok(lines.length > 1);
      for (const l of lines) {
        assert.equal(standsOnTowerRoof(streetEngine({ x: Math.round((l.x1 + l.x2) / 2), y: l.y1 }, state)), true, `spaceship ${top} ${l.id}`);
      }
      assert.equal(standsOnTowerRoof(streetEngine({ x: TOWER_X, y: GROUND_Y }, state)), false);
    }
  });
});

describe('#1063 where on the top floor', () => {
  it('under the hatch: its x on the top floor; a low Tower has one too (I745)', () => {
    const tall = { ...saved(7), facingRight: true };
    assert.equal(towerRoofEntryX(tall, { floor: 6, width: 1178 }), towerHatchX(tall, { floor: 6, width: 1178 }));
    assert.notEqual(towerRoofEntryX(tall, { floor: 6, width: 1178 }), TOWER_GEO.arriveX, 'not the door');
    const one = { ...saved(1), facingRight: true };
    assert.equal(towerHatchX(one, { floor: 0, width: 1178 }), 589);
    assert.equal(towerRoofEntryX(one, { floor: 0, width: 1178 }), 589);
  });

  it('the owner\'s top floor scene stands you there (homes-feature towerFloorScene); the door, at the teleport point', async () => {
    const eng = { PIXI: pixi, entityLayer: new Display(), fxLayer: new Display(), param: () => null, save() {}, setData() {}, toast() {}, playSound() {}, pushActivity() {}, inv: {}, player: { x: 0, y: 620 }, homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }), homeOwned: () => true, register: (t) => t, unregister() {}, query: () => null, streetSlot: () => ({}), async enter() { return true; } };
    homeTowerFeature.restore(saved(7), eng);
    await towerApi.goToFloor(eng, 6, 'roof');
    const top = homesFeature.homeScene('interior', eng);
    assert.equal(top.spawnFor({}), towerHatchX(towerApi.state(), { floor: 6, width: top.width }));
    homeTowerFeature.restore(saved(7), eng);
    await towerApi.goToFloor(eng, 0, 'door');
    assert.equal(homesFeature.homeScene('interior', eng).spawnFor({}), TOWER_GEO.arriveX);
  });
});

describe('#1063 a visitor entering an online Tower from its roof', () => {
  /** A visit to floor `floor` of a Tower of `floors` built floors. */
  function visitTower(floors, floor, via) {
    const base = { PIXI: pixi, entityLayer: new Display(), fxLayer: new Display(), spawnGarden: () => null, register: () => null };
    base.setData = () => {};
    const engine = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()) });
    const TOWER = { wall: 'woodpanel_1', floor: 'woodpanel_1', ceiling: 'starter_crappy_ceiling', wallSegments: 6, layout: 'tower' };
    const tower = { ...saved(floors) };
    const view = { owner: { id: 7, name: 'Owner' }, home: { style: 'meadow' }, homes: { cult: { items: [] }, backYard: { items: [] }, decor: {}, tower, towerDecor: Array.from({ length: floors }, () => ({ ...TOWER })) } };
    return visitorHomeScene(engine, view, 'tower', { floor, via });
  }

  it('lands on the top floor under the hatch; through the door still at the teleport point', () => {
    const roof = visitTower(7, 6, 'roof');
    assert.equal(roof.floor, 6);
    assert.equal(roof.spawnX, towerHatchX({ ...saved(7), facingRight: true }, { floor: 6, width: roof.width }));
    assert.equal(visitTower(7, 0, '').spawnX, TOWER_GEO.arriveX);
  });

  it('enterTower sends a visitor on the roof to the top floor, via roof', () => {
    const src = read('public/js/features/neighbours-mp-feature.js');
    const body = src.slice(src.indexOf('function enterTower()'), src.indexOf('function rideTo('));
    assert.match(body, /if \(standsOnTowerRoof\(engine\)\) show\('tower', \{ floor: towerRoofEntryFloor\(tw\), via: 'roof' \}\);/);
    assert.match(body, /else show\('tower', \{ floor: 0 \}\);/);
  });
});
