/**
 * Report #1321 (Faereluth — Naughty Piggy from Treehouse yard ended up inside the Treehouse room)
 * and R34 negative-worldLeft siblings.
 *
 * Run: node --test tests/treehouse-yard-animals-1321.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';
import { HAS_PHP, PHP } from './php.js';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';

const docBefore = globalThis.document;
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
};
globalThis.PIXI ??= fakePixi;
globalThis.Image ??= class { set src(_) {} };

after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

const { APARTMENT, APARTMENT_TSID } = await import('../public/js/apartment.js?v=e4fdee87');
const { HOME_INTERIOR_TSID } = await import('../public/js/homes.js?v=a5bd901e');
const { TREEHOUSE, TREEHOUSE_GROUND_YARD, TREEHOUSE_TSID, treehouseFloorLines } = await import('../public/js/treehouse.js?v=6c566401');
const { ANIMAL_SURFACE_REACH_PX, nearestSurfaceY } = await import('../public/js/walk-surface.js?v=76abded5');
const {
  YARD_EDGE,
  YARD_WALL_DX,
  YARD_WALL_GAP,
  followYardPath,
  resolveAnimalBounds,
  yardWanderAt,
  yardWindow,
} = await import('../public/js/yard-wander.js?v=ab007920');
const { homeAnimalBoundsFor, homeAnimalWallFor } = await import('../public/js/features/homes-feature.js?v=f11ed419');
const { animalHusbandryFeature } = await import('../public/js/features/animal-husbandry-feature.js?v=126fdc84');
const { setLazySheets } = await import('../public/js/sprite-sheets.js?v=fcc21d48');
const { crowdLimit } = await import('../public/js/features/animal-mood-feature.js?v=f9d4c858');
const { normalizeYardView } = await import('../public/js/yard-verbs-mp.js?v=0e638a38');

const read = (rel) => readFileSync(join(GAME_DIR, rel), 'utf8');
const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;

describe('#1321: homeAnimalWall & homeAnimalBounds across House, Treehouse (hanging + ground), and Apartment', () => {
  it('returns the right barrier and walkable bounds for House, Treehouse, and Apartment (own and visited)', () => {
    // House ground floor
    assert.equal(homeAnimalWallFor(HOME_INTERIOR_TSID, { houseX0: 750, inHouseGround: true }), 750 + YARD_WALL_DX);
    assert.equal(homeAnimalWallFor(HOME_INTERIOR_TSID, { houseX0: 750, inHouseGround: false }), null, 'upper house floor or Tower has no wall');
    assert.equal(homeAnimalWallFor(HOME_INTERIOR_TSID, { houseX0: 0, inHouseGround: true }), null, 'no back yard');
    assert.equal(homeAnimalWallFor('MPH_7_IN', { houseX0: 750 }), 750 + YARD_WALL_DX, 'visited house ground floor');
    assert.equal(homeAnimalWallFor('MPH_7_IN1', { houseX0: 750 }), null, 'visited house upper floor');
    assert.equal(homeAnimalWallFor('MPH_7_T0', { houseX0: 750 }), null, 'visited Tower floor');

    // Hanging Treehouse
    for (const tsid of [TREEHOUSE_TSID, 'MPH_7_TREE']) {
      const b = homeAnimalBoundsFor(tsid, { groundTreehouse: false });
      assert.deepEqual(b, {
        left: TREEHOUSE.yard.left,
        wall: TREEHOUSE.yard.right,
        yardFloorY: TREEHOUSE.yard.floorY,
        roomLeft: TREEHOUSE.walkLeft,
      }, `${tsid} hanging`);
      assert.equal(homeAnimalWallFor(tsid, { groundTreehouse: false }), TREEHOUSE.yard.right);
    }

    // Ground Treehouse
    for (const tsid of [TREEHOUSE_TSID, 'MPH_7_TREE']) {
      const b = homeAnimalBoundsFor(tsid, { groundTreehouse: true });
      assert.deepEqual(b, {
        left: TREEHOUSE_GROUND_YARD.left,
        wall: TREEHOUSE_GROUND_YARD.right,
        yardFloorY: TREEHOUSE_GROUND_YARD.floorY,
      }, `${tsid} ground`);
      assert.equal(homeAnimalWallFor(tsid, { groundTreehouse: true }), TREEHOUSE_GROUND_YARD.right);
    }

    // Apartment
    for (const tsid of [APARTMENT_TSID, 'MPH_7_APT']) {
      const b = homeAnimalBoundsFor(tsid);
      assert.deepEqual(b, {
        left: APARTMENT.walkLeft,
        wall: APARTMENT.x0 + YARD_WALL_DX,
        yardFloorY: APARTMENT.balcony.y,
      }, `${tsid} apartment`);
      assert.equal(homeAnimalWallFor(tsid), APARTMENT.x0 + YARD_WALL_DX);
    }

    // Public street / Home street
    assert.equal(homeAnimalWallFor('RH_HOME_EXT'), null);
    assert.equal(homeAnimalWallFor('GLIF37ASJFE1AVQ'), null);
  });
});

describe('#1321: yardWindow respects negative worldLeft and walls', () => {
  it('hanging Treehouse yard animals roam negative-x yard and never reach x = 390', () => {
    for (const homeX of [-1500, -800, -100, 60, 340]) {
      const win = yardWindow({
        id: 'a1',
        classId: 'npc_piggy',
        homeX,
        worldLeft: TREEHOUSE.yard.left,
        worldW: TREEHOUSE.width,
        wall: TREEHOUSE.yard.right,
      });
      assert.equal(win.left, TREEHOUSE.yard.left + YARD_EDGE, `homeX=${homeX} reaches yard left`);
      assert.equal(win.right, TREEHOUSE.yard.right - YARD_WALL_GAP, `homeX=${homeX} stops before trunk`);
      assert.ok(win.right < TREEHOUSE.yard.right);
      for (let t = 0; t < 300_000; t += 1009) {
        const at = yardWanderAt({
          id: 'a1',
          classId: 'npc_piggy',
          homeX,
          worldLeft: TREEHOUSE.yard.left,
          worldW: TREEHOUSE.width,
          wall: TREEHOUSE.yard.right,
        }, t);
        assert.ok(at.x >= TREEHOUSE.yard.left + YARD_EDGE - 0.1 && at.x <= TREEHOUSE.yard.right - YARD_WALL_GAP + 0.1, `t=${t} x=${at.x}`);
      }
    }
  });

  it('Magic Stick in negative-x Treehouse yard stays inside [-1830, 350]', () => {
    const mid = yardWindow({
      id: 'a1',
      classId: 'npc_piggy',
      homeX: -900,
      stick: { x: -1000, distance: 250 },
      worldLeft: TREEHOUSE.yard.left,
      worldW: TREEHOUSE.width,
      wall: TREEHOUSE.yard.right,
    });
    assert.deepEqual(mid, { left: -1250, right: -750 });

    const edge = yardWindow({
      id: 'a1',
      classId: 'npc_piggy',
      homeX: -1800,
      stick: { x: -1800, distance: 250 },
      worldLeft: TREEHOUSE.yard.left,
      worldW: TREEHOUSE.width,
      wall: TREEHOUSE.yard.right,
    });
    assert.equal(edge.left, TREEHOUSE.yard.left + YARD_EDGE);
    assert.equal(edge.right - edge.left, 500);

    const nearWall = yardWindow({
      id: 'a1',
      classId: 'npc_piggy',
      homeX: 200,
      stick: { x: 200, distance: 250 },
      worldLeft: TREEHOUSE.yard.left,
      worldW: TREEHOUSE.width,
      wall: TREEHOUSE.yard.right,
    });
    assert.equal(nearWall.right, TREEHOUSE.yard.right - YARD_WALL_GAP);
    assert.equal(nearWall.left, nearWall.right - 500);
  });

  it('Ground Treehouse yard animals stop before the doorway ramp (x <= -40)', () => {
    const win = yardWindow({
      id: 'a2',
      classId: 'npc_piggy',
      homeX: -700,
      worldLeft: TREEHOUSE_GROUND_YARD.left,
      worldW: TREEHOUSE.width,
      wall: TREEHOUSE_GROUND_YARD.right,
    });
    assert.equal(win.left, TREEHOUSE_GROUND_YARD.left + YARD_EDGE);
    assert.equal(win.right, TREEHOUSE_GROUND_YARD.right - YARD_WALL_GAP);
  });

  it('Apartment balcony animals stay on the balcony floor and out of the room and open air', () => {
    const bounds = homeAnimalBoundsFor(APARTMENT_TSID);
    const resolved = resolveAnimalBounds({ id: 'a1', x: 350, homeX: 350 }, { bounds, worldLeft: APARTMENT.air.left });
    const win = yardWindow({
      id: 'a1',
      classId: 'npc_piggy',
      homeX: 350,
      worldLeft: resolved.worldLeft,
      worldW: APARTMENT.width,
      wall: resolved.wall,
    });
    assert.ok(win.left >= APARTMENT.walkLeft, `balcony left ${win.left} >= ${APARTMENT.walkLeft}`);
    assert.ok(win.right <= APARTMENT.x0 + YARD_WALL_DX - YARD_WALL_GAP, `balcony right ${win.right} stays outside doorway`);
  });

  it('Hanging Treehouse deck animals stay on the deck instead of floating over the negative-x yard', () => {
    const bounds = homeAnimalBoundsFor(TREEHOUSE_TSID, { groundTreehouse: false });
    const resolved = resolveAnimalBounds({ id: 'a9', x: 800, homeX: 800, homeY: 620 }, { bounds, worldLeft: TREEHOUSE.yard.left });
    assert.equal(resolved.yardSide, false);
    assert.equal(resolved.worldLeft, TREEHOUSE.walkLeft);
    assert.equal(resolved.wall, null);
    const win = yardWindow({ id: 'a9', classId: 'npc_piggy', homeX: 800, worldLeft: resolved.worldLeft, worldW: TREEHOUSE.width, wall: resolved.wall });
    assert.ok(win.left >= TREEHOUSE.walkLeft, `deck left ${win.left} >= ${TREEHOUSE.walkLeft}`);
    assert.ok(win.right <= TREEHOUSE.width - YARD_EDGE);
  });
});

describe('#1321: walk-surface nearestSurfaceY vertical reach cap', () => {
  it('blocks a 340 px snap from Treehouse yard (960) up to the deck (620) while allowing normal 60 px steps', () => {
    const plats = treehouseFloorLines(620, false);
    assert.equal(nearestSurfaceY(plats, 380, 960, { maxDelta: ANIMAL_SURFACE_REACH_PX }), 960, 'on yard floor');
    assert.equal(nearestSurfaceY(plats, 400, 960), 823, 'uncapped lookup finds the floor over it (I883: the store under the deck)');
    assert.equal(nearestSurfaceY(plats, 400, 960, { maxDelta: ANIMAL_SURFACE_REACH_PX }), null, 'capped walker refuses 340 px vertical snap');

    // House floor (620) <-> back yard (680) 60 px step still works
    const housePlats = [{ x1: 0, y1: 680, x2: 750, y2: 680, pc_perm: -1, item_perm: -1 }];
    assert.equal(nearestSurfaceY(housePlats, 500, 620, { maxDelta: ANIMAL_SURFACE_REACH_PX }), 680);
  });
});

describe('#1321: animalHusbandryFeature in Treehouse yard (release, reload rescue, walk, starved plop)', () => {
  function treehouseEngine({ player = { x: -800, y: 960 }, animals = [], ground = false } = {}) {
    const slot = { seq: animals.length, animals: animals.map((a) => ({ ...a })), sticks: [], machines: [], guano: [], plops: [], starved: [], butterflies: {} };
    const interactables = [];
    const drops = [];
    const bounds = homeAnimalBoundsFor(TREEHOUSE_TSID, { groundTreehouse: ground });
    const AnimatedSprite = class extends Display {
      constructor(frames) {
        super();
        this.textures = frames;
        this.loop = true;
        this.playing = false;
        this.anchor = { set(x, y = x) { this.x = x; this.y = y; } };
      }
      play() { this.playing = true; }
      gotoAndStop() { this.playing = false; }
    };
    const engine = {
      PIXI: { ...fakePixi, AnimatedSprite },
      mode: 'solo',
      started: true,
      streetTsid: TREEHOUSE_TSID,
      street: { tsid: TREEHOUSE_TSID, bounds: { l: 0, r: TREEHOUSE.width, t: 0, b: TREEHOUSE.yard.bottom }, mapLeft: TREEHOUSE.yard.left },
      worldLeft: TREEHOUSE.yard.left,
      worldW: TREEHOUSE.width,
      groundY: 620,
      platforms: treehouseFloorLines(620, ground),
      player: { ...player },
      pc: { energy: 80, mood: 80, xp: 0, imaginationUpgrades: [] },
      inv: { hogtied_piggy: 1 },
      learnedSkills: ['herdkeeping_1'],
      entityLayer: new Display(),
      fxLayer: new Display(),
      interactables,
      textures: { piggyWalk: { frames: [fakePixi.Texture.EMPTY] } },
      slot,
      drops,
      homeContext: () => ({ inHome: true, owned: true, room: 'interior', place: 'treehouse' }),
      transientInstance: () => false,
      inScene: () => false,
      param: () => null,
      actingOn: () => false,
      streetSlot: () => slot,
      placement: () => [],
      register(t) { interactables.push(t); return t; },
      unregister(t) {
        const i = interactables.indexOf(t);
        if (i >= 0) interactables.splice(i, 1);
      },
      query(hook) {
        if (hook === 'homeAnimalBounds') return bounds;
        if (hook === 'homeAnimalWall') return bounds?.wall ?? null;
        return null;
      },
      dropWorldStack(cls, n, x, y) { drops.push({ cls, n, x, y }); return { ok: true }; },
      say() {},
      toast() {},
      pushActivity() {},
      playSound() {},
      achievement() {},
      updateHud() {},
      save() {},
      setData() {},
    };
    setLazySheets(true);
    animalHusbandryFeature.init(engine);
    return engine;
  }

  it('releasing a hog-tied Piggy in a negative-x Treehouse yard places and keeps it on y=960, x < 390', () => {
    const engine = treehouseEngine({ player: { x: -800, y: 960 } });
    animalHusbandryFeature.onStreetClear();
    animalHusbandryFeature.onStreetEnter(engine.street, engine);
    animalHusbandryFeature.onTick(16, Date.now(), engine);

    // Release hog-tied piggy via pack verb
    const handled = animalHusbandryFeature.runPackVerb('hogtied_piggy', 'release', engine);
    assert.equal(handled, true);
    assert.equal(engine.slot.animals.length, 1);

    const row = engine.slot.animals[0];
    assert.equal(row.x, -760, 'released beside player in negative-x yard (not clamped to +60)');
    assert.equal(row.homeX, -760);
    assert.equal(row.homeY, 960, 'saved on the yard floor');

    const pig = engine.interactables.find((t) => t.classId === 'npc_piggy');
    assert.ok(pig);
    assert.equal(pig.sprite.x, -760);
    assert.equal(pig.sprite.y, 960);

    // Step 600 frames (~10 seconds of wandering): never crosses x=390 and never snaps to y=620
    let t = Date.now();
    for (let f = 0; f < 600; f += 1) {
      t += 16.67;
      animalHusbandryFeature.onTick(16.67, t, engine);
      assert.ok(pig.sprite.x < TREEHOUSE.yard.right, `frame ${f}: x=${pig.sprite.x} stays < ${TREEHOUSE.yard.right}`);
      assert.equal(pig.sprite.y, TREEHOUSE.yard.floorY, `frame ${f}: y=${pig.sprite.y} stays on yard floor 960`);
    }
    animalHusbandryFeature.onStreetClear();
  });

  it('reloading Treehouse (player spawns on deck y=620) spawns yard piggies on y=960 and rescues legacy #1321 saves', () => {
    const engine = treehouseEngine({
      // Player spawns at the front door on the upper deck (1180, 620)
      player: { x: TREEHOUSE.arriveX, y: 620 },
      animals: [
        // Newly saved yard piggy
        { id: 'a1', classId: 'npc_piggy', x: -760, homeX: -760, homeY: 960, state: {} },
        // Legacy #1321 piggy: clamped at homeX=60, wandered onto deck x=780, no homeY
        { id: 'a2', classId: 'npc_piggy', x: 780, homeX: 60, state: {} },
        // Legitimately released on the upper deck
        { id: 'a3', classId: 'npc_piggy', x: 800, homeX: 800, homeY: 620, state: {} },
      ],
    });
    animalHusbandryFeature.onStreetClear();
    animalHusbandryFeature.onStreetEnter(engine.street, engine);
    animalHusbandryFeature.onTick(16, Date.now(), engine);

    const byId = Object.fromEntries(engine.interactables.filter((t) => t.husbandryAnimal).map((t) => [t.husbandryAnimal, t]));
    assert.equal(byId.a1.sprite.y, 960, 'saved yard piggy stays grounded on yard floor 960');
    assert.ok(byId.a1.sprite.x < TREEHOUSE.yard.right);

    assert.equal(byId.a2.sprite.y, 960, 'legacy #1321 piggy rescued back onto yard floor 960');
    assert.ok(byId.a2.sprite.x <= TREEHOUSE.yard.right - YARD_WALL_GAP, `legacy piggy pulled left of wall (${byId.a2.sprite.x})`);

    assert.equal(byId.a3.sprite.y, 620, 'deck piggy stays on the deck at y=620');
    assert.ok(byId.a3.sprite.x >= TREEHOUSE.walkLeft);
    animalHusbandryFeature.onStreetClear();
  });

  it('crowdLimit includes negative worldLeft in RH_HOME_TREE so yard width is not under-reported', () => {
    const engine = {
      streetTsid: TREEHOUSE_TSID,
      street: { tsid: TREEHOUSE_TSID, bounds: { l: 0, r: TREEHOUSE.width }, mapLeft: TREEHOUSE.yard.left },
      worldLeft: TREEHOUSE.yard.left,
      worldW: TREEHOUSE.width,
      homeContext: () => ({ inHome: true, owned: true, place: 'treehouse' }),
      pc: { imaginationUpgrades: [] },
    };
    // Full span 1353 + 1860 = 3213 (~3k) gives 12 chickens, vs 1353 (~1k) giving 4/minMax.
    const full = crowdLimit(engine, 'npc_chicken');
    const narrow = crowdLimit({ ...engine, worldLeft: 0, street: { tsid: TREEHOUSE_TSID, bounds: { l: 0, r: TREEHOUSE.width } } }, 'npc_chicken');
    assert.ok(full > narrow, `expected Treehouse crowdLimit (${full}) > deck-only (${narrow})`);
  });
});

describe('#1321: HomeYard.php and normalizeYardView preserve negative x and homeY', () => {
  it('normalizeYardView preserves negative x, homeX, and optional homeY', () => {
    const view = normalizeYardView({
      owner: 7,
      place: 'treehouse',
      animals: [{ id: 'a1', classId: 'npc_piggy', x: -800, homeX: -760, homeY: 960, state: {} }],
    });
    assert.equal(view.animals[0].x, -800);
    assert.equal(view.animals[0].homeX, -760);
    assert.equal(view.animals[0].homeY, 960);
  });

  it('HomeYard.php animalView does not clamp negative x and forwards homeY', { skip: skipSite }, () => {
    const save = {
      systems: { home: { owned: true }, features: { homes: { cult: { items: [] } } } },
      world: {
        streets: {
          RH_HOME_TREE: {
            features: {
              'animal-husbandry': {
                animals: [{ id: 'a1', classId: 'npc_piggy', x: -910, homeX: -850, homeY: 960, state: {} }],
              },
            },
          },
        },
      },
    };
    const code = `require ${JSON.stringify(SITE_DIR)} . "/src/HomePool.php"; require ${JSON.stringify(SITE_DIR)} . "/src/HomeYard.php"; $s = json_decode(${JSON.stringify(JSON.stringify(save))}); echo json_encode(Groddle\\Minn\\HomeYard::placeAnimalsView($s, 'treehouse', []));`;
    const res = JSON.parse(execFileSync(PHP, ['-r', code]).toString());
    assert.deepEqual(res.animals.map((a) => [a.id, a.x, a.homeX, a.homeY]), [['t:a1', -910, -850, 960]]);
  });
});

describe('#1321 / R34: negative-worldLeft siblings in game.js, chicken-scare, neighbours-mp, husbandry', () => {
  it('game.js exposes engine.worldLeft and uses sceneWorldLeft() in packDropPoint and placeFollower', () => {
    const game = read('public/game.js');
    assert.match(game, /get worldLeft\(\) \{\s*return sceneWorldLeft\(\);\s*\}/);

    const dropFn = game.slice(game.indexOf('function packDropPoint('), game.indexOf('function ownHomeRoom('));
    assert.match(dropFn, /const minX = sceneWorldLeft\(\) \+ 24;\s*const edge = \(x\) => clamp\(x, minX, Math\.max\(minX, WORLD_W - 24\)\);/);

    const followFn = game.slice(game.indexOf('function placeFollower('), game.indexOf('function fadeInPlacedFollower('));
    assert.match(followFn, /const minX = sceneWorldLeft\(\) \+ 24;\s*const maxX = Math\.max\(minX, WORLD_W - 24\);/);
  });

  it('chicken-scare-feature respects worldLeft, homeAnimalBounds, and homeAnimalWall', () => {
    const src = read('public/js/features/chicken-scare-feature.js');
    assert.match(src, /const bounds = engine\.query\?\.\('homeAnimalBounds', engine\) \?\? null;/);
    assert.match(src, /const minX = left \+ EDGE_INSET;/);
    assert.match(src, /rec\.startX < Number\(wall\)/);
  });

  it('neighbours-mp-feature summon respects negative built.background.worldLeft and spawnYFor', () => {
    const src = read('public/js/features/neighbours-mp-feature.js');
    assert.match(src, /const minX = \(Number\(built\.background\?\.worldLeft\) < 0 \? Number\(built\.background\.worldLeft\) : 0\) \+ 40;/);
    assert.match(src, /built\.spawnYFor\?\.\(x\)/);
  });

  it('animal-husbandry-feature starved plops respect engine.worldLeft', () => {
    const src = read('public/js/features/animal-husbandry-feature.js');
    assert.match(src, /const left = Number\(engine\.worldLeft\) \|\| 0;\s*const plopX = Math\.max\(left \+ 30, Math\.min\(\(engine\.worldW \|\| Infinity\) - 30, x \+ PIGGY_DEATH_DROPS\.plopDx\)\);/);
  });
});

describe('#1882: loft apartment butterflies and milkers stay on their saved floor when player climbs stairs or jumps', () => {
  function loftEngine({ animals = [], machines = [], player = { x: 900, y: 575 } } = {}) {
    const interactables = [];
    const slot = { animals, machines, sticks: [], batterflies: [], guano: [], plops: [], starved: [], seq: animals.length };
    const platforms = [
      { id: 'upper', x1: 200, y1: 575, x2: 1400, y2: 575, pcPerm: 1, itemPerm: 1 },
      { id: 'lower', x1: 200, y1: 855, x2: 1400, y2: 855, pcPerm: 1, itemPerm: 1 },
    ];
    const AnimatedSprite = class extends Display {
      constructor(frames) {
        super();
        this.textures = frames;
        this.loop = true;
        this.playing = false;
        this.anchor = { set(x, y = x) { this.x = x; this.y = y; } };
      }
      play() { this.playing = true; }
      gotoAndStop() { this.playing = false; }
    };
    const engine = {
      PIXI: { ...fakePixi, AnimatedSprite },
      mode: 'solo',
      started: true,
      streetTsid: APARTMENT_TSID,
      street: { tsid: APARTMENT_TSID, hubId: 0 },
      worldLeft: 0,
      worldW: 1600,
      groundY: 855,
      platforms,
      player: { ...player },
      pc: { energy: 80, mood: 80, xp: 0, imaginationUpgrades: [] },
      inv: { butterfly_milker: 1 },
      learnedSkills: ['herdkeeping_1'],
      entityLayer: new Display(),
      fxLayer: new Display(),
      interactables,
      textures: { butterfly: { frames: [fakePixi.Texture.EMPTY] } },
      slot,
      homeContext: () => ({ inHome: true, owned: true, room: 'interior', place: 'apartment' }),
      transientInstance: () => false,
      inScene: () => false,
      param: () => null,
      actingOn: () => false,
      streetSlot: () => slot,
      placement: () => [],
      register(t) { interactables.push(t); return t; },
      unregister(t) {
        const i = interactables.indexOf(t);
        if (i >= 0) interactables.splice(i, 1);
      },
      query() { return null; },
      say() {},
      toast() {},
      pushActivity() {},
      playSound() {},
      achievement() {},
      updateHud() {},
      save() {},
      setData() {},
    };
    setLazySheets(true);
    animalHusbandryFeature.init(engine);
    return engine;
  }

  it('a bottom-floor butterfly stays on y=855 when the player enters upstairs, climbs stairs, or jumps', () => {
    const engine = loftEngine({
      animals: [{ id: 'a1', classId: 'npc_butterfly', x: 800, homeX: 800, homeY: 855, state: { careDay: '126-03-30' } }],
      player: { x: 800, y: 575 },
    });
    animalHusbandryFeature.onStreetClear();
    animalHusbandryFeature.onStreetEnter(engine.street, engine);
    animalHusbandryFeature.onTick(16, Date.now(), engine);

    const bf = engine.interactables.find((t) => t.classId === 'npc_butterfly');
    assert.ok(bf);
    assert.ok(bf.sprite.y > 680, `spawned over bottom floor, got y=${bf.sprite.y}`);

    const start = Date.now();
    // Walk upstairs, jump in place, walk downstairs, jump again — butterfly must stay near bottom floor (y ~ 725..805).
    const playerYs = [575, 430, 575, 855, 690, 575];
    for (let i = 0; i < 180; i++) {
      engine.player.y = playerYs[Math.floor(i / 30) % playerYs.length];
      animalHusbandryFeature.onTick(16, start + i * 50, engine);
      assert.ok(bf.sprite.y > 660 && bf.sprite.y < 855, `frame ${i} playerY=${engine.player.y}: butterfly stayed on bottom floor, got y=${bf.sprite.y}`);
    }
  });

  it('a Butterfly Milker placed on the bottom floor saves y=855 and re-spawns on the bottom floor even when re-entering upstairs', () => {
    const engine = loftEngine({ player: { x: 750, y: 855 } });
    animalHusbandryFeature.onStreetClear();
    animalHusbandryFeature.onStreetEnter(engine.street, engine);
    const res = animalHusbandryFeature.packDrop('butterfly_milker', null, engine);
    assert.equal(res?.ok, true);
    assert.equal(engine.slot.machines.length, 1);
    assert.equal(engine.slot.machines[0].y, 855);

    // Leave and re-enter on the upper floor (player.y = 575): milker must still draw on bottom floor (y = 857).
    engine.player.y = 575;
    animalHusbandryFeature.onStreetClear();
    animalHusbandryFeature.onStreetEnter(engine.street, engine);
    const milker = engine.interactables.find((t) => t.classId === 'butterfly_milker');
    assert.ok(milker);
    assert.equal(milker.sprite.y, 857);
  });

  it('yard-verbs-mp-feature passes homeY for visited loft butterflies instead of defaulting to visitor player.y', () => {
    const src = read('public/js/features/yard-verbs-mp-feature.js');
    assert.match(src, /a\.classId === 'npc_butterfly'\s*\?\s*surfaceAt\(x, Number\.isFinite\(a\.homeY\) \? a\.homeY : y\)/);
  });
});
