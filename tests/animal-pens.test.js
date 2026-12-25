/**
 * Animals and the walls that stop only them (2026-12-24). A source wall says apart what stops a player (pc_perm)
 * and what stops an item, which every animal is (item_perm, Wall.as 35-41). The import dropped item_perm, so the
 * gardens' animal pens held nothing: 18 of the 19 Piggies on the seven streets with a pen stood outside it.
 * Now the pens' Piggies and Chickens are planned inside and stay there, while players walk through.
 * The server's half: groddle-afternoon-server objects_walls_test.go.
 * Run: node --test tests/animal-pens.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { animalStretch, insideStretch, itemWalls, onStretch, wallMeets } from '../public/js/item-walls.js?v=30eb9cca';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=4ded635c';
import {
  ANIMAL_BODY, animalPatrolRange, animalPens, ecologyForStreet, planStreetPlacements, populationForStreet,
  setStreetEcologyCatalog, streetReservedSpots,
} from '../public/js/street-ecology.js?v=c5988860';
import { createAnimalState } from '../public/js/animals.js?v=1ac8f4c4';
import { animalMoodFeature } from '../public/js/features/animal-mood-feature.js?v=a3ccc4e4';
import { chickenScareFeature } from '../public/js/features/chicken-scare-feature.js?v=1837c8a0';
import { placementRequests } from '../tools/build-realtime-objects.mjs';
import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=d2ec8002';

const root = join(import.meta.dirname, '..');
const streetsDir = join(root, 'public/assets/streets');
setStreetEcologyCatalog(JSON.parse(readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8')));
setZoneStreetsShown(false);
applyStreetIndex(JSON.parse(readFileSync(join(streetsDir, 'index.json'), 'utf8')));

/** The pen on each street that has one: [its wall's x, the side its animals are on]. */
const PENS = Object.freeze({
  GA95U14319524O9: [5056, 'right'], // Chakra Phool Herb Gardens
  GA97L62229522GS: [832, 'left'], // Jethimadh Herb Gardens
  GA99U5PI39524GN: [666, 'left'], // Shimla Mirch Herb Gardens
  GCR101NQ4BU1SKS: [701, 'left'], // Community Gardens
  GCR101UN0NJ1QPQ: [5417, 'right'], // Middle Arbor
  GCR202JSVIN1STL: [5455, 'right'], // Kipacre Greens
  GIFGR46M8RE2RC7: [5133, 'right'], // Veldt Balm
});
const WALKERS = ['piggies', 'chickens'];

async function planned(tsid, opts = {}) {
  const data = await loadStreetDataFromFs(tsid, streetsDir);
  const platforms = platformsScreen(data);
  const reserved = streetReservedSpots(data);
  const plan = planStreetPlacements(platforms, placementRequests(populationForStreet(tsid, ecologyForStreet(tsid))), { worldW: streetWidth(data), seed: tsid, reserved, ...opts });
  return { data, platforms, reserved, plan, worldW: streetWidth(data) };
}

const withItemWalls = readdirSync(streetsDir).filter((f) => f !== 'index.json' && f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(streetsDir, f), 'utf8'))).filter((s) => itemWalls(s).length);

describe('the walls (js/item-walls.js)', () => {
  const street = (walls) => ({ bounds: { l: -1000, r: 1000, t: -600, b: 0 }, barriers: walls });
  const floor = [{ x1: 0, y1: 500, x2: 2000, y2: 500 }];
  const wall = (x, item, extra = {}) => ({ id: `w${x}`, x: x - 1000, y: -600, h: 600, pc_perm: 0, item_perm: item, ...extra });

  it('item_perm 1 holds what is on its right, -1 what is on its left, 0 nothing, null both', () => {
    const [a, b, c] = itemWalls(street([wall(300, 1), wall(600, -1), wall(900, null), wall(1200, 0)]));
    assert.deepEqual([a.x, a.fromLeft, a.fromRight], [300, false, true]);
    assert.deepEqual([b.x, b.fromLeft, b.fromRight], [600, true, false]);
    assert.deepEqual([c.x, c.fromLeft, c.fromRight], [900, true, true]);
    assert.equal(itemWalls(street([wall(1200, 0)])).length, 0);
  });

  it('a wall that stops everyone alike, or furniture, is not one', () => {
    const plain = { id: 'p', x: 0, y: -600, h: 600, pc_perm: null };
    assert.equal(itemWalls(street([plain, wall(300, 1, { furnitureId: 'f1' })])).length, 0);
    assert.equal(itemWalls(null).length, 0);
  });

  it('an animal keeps between the nearest walls across its floor, not those over its back or under its feet', () => {
    const over = { ...wall(700, null), h: 400 }; // y 0..400, over a back at 460
    const walls = itemWalls(street([wall(300, 1), over, wall(1500, -1)]));
    assert.equal(wallMeets(walls[1], 500), false);
    assert.deepEqual({ ...animalStretch(floor, walls, 800, 500) }, { lo: 300, hi: 1500 });
    assert.deepEqual({ ...animalStretch(floor, walls, 100, 500) }, { lo: -Infinity, hi: 300 });
    assert.equal(onStretch({ lo: 300, hi: 1500 }, 200), false);
    assert.equal(insideStretch({ lo: 300, hi: 1500 }, 200, 30), 330);
    assert.equal(insideStretch({ lo: 300, hi: 340 }, 900, 30), 320);
  });

  it('players pass a pen wall as before (pc_perm 0 on all seven)', async () => {
    for (const [tsid, [x]] of Object.entries(PENS)) {
      const data = await loadStreetDataFromFs(tsid, streetsDir);
      const w = data.barriers.find((b) => b.x - data.bounds.l === x);
      assert.equal(w?.pc_perm, 0, tsid);
      assert.ok(Math.abs(w.item_perm) === 1, tsid);
    }
  });
});

describe('the pens', () => {
  it('seven streets have one, and every Piggy and Chicken there stands and walks inside it', async () => {
    const found = [];
    for (const s of withItemWalls) {
      const { platforms, reserved, plan, worldW } = await planned(s.tsid);
      const pen = animalPens(platforms, reserved, worldW)[0];
      if (!pen) continue;
      found.push(s.tsid);
      const [x, side] = PENS[s.tsid] || [];
      assert.equal(side === 'left' ? pen.hi : pen.lo, x, s.label);
      const all = WALKERS.flatMap((key) => plan.groups[key].map((p) => ({ ...p, key })));
      assert.ok(all.length >= 3, s.label);
      for (const p of all) {
        const range = animalPatrolRange(p.key, p.room);
        assert.ok(range >= 60, `${s.label}: a walk of ${range}`);
        assert.ok(p.x - range - ANIMAL_BODY[p.key] / 2 >= pen.lo && p.x + range + ANIMAL_BODY[p.key] / 2 <= pen.hi, `${s.label} ${p.key} at ${p.x} +-${range}`);
      }
      all.sort((a, b) => a.x - b.x).forEach((p, i) => assert.ok(!i || p.x - all[i - 1].x >= ANIMAL_BODY.chickens, `${s.label}: two at ${p.x}`));
    }
    assert.deepEqual(found.sort(), Object.keys(PENS).sort());
  });

  it('nothing else on those streets moved, and each keeps as many animals', async () => {
    for (const tsid of Object.keys(PENS)) {
      const now = (await planned(tsid)).plan;
      const was = (await planned(tsid, { penAnimals: false })).plan;
      for (const key of Object.keys(was.groups)) {
        if (WALKERS.includes(key)) assert.equal(now.groups[key].length, was.groups[key].length, `${tsid} ${key}`);
        else assert.deepEqual(now.groups[key], was.groups[key], `${tsid} ${key}`);
      }
    }
  });

  it('on every other street with such walls no walk crosses one, and only a walk that did has moved', async () => {
    let shifted = 0;
    for (const s of withItemWalls) {
      if (PENS[s.tsid]) continue;
      const { data, platforms, plan } = await planned(s.tsid);
      const was = (await planned(s.tsid, { penAnimals: false })).plan;
      const crosses = (key, p) => {
        const { lo, hi } = animalStretch(platforms, itemWalls(data), p.x, p.y);
        const reach = animalPatrolRange(key, p.room);
        return p.x - reach < lo || p.x + reach > hi;
      };
      for (const key of WALKERS) {
        (plan.groups[key] || []).forEach((p, i) => {
          assert.equal(crosses(key, p), false, `${s.label} ${key} ${i} at ${p.x}`);
          const old = was.groups[key][i];
          if (old.x === p.x) return;
          shifted += 1;
          assert.ok(Math.abs(old.x - p.x) <= 130, `${s.label} ${key} ${i}: ${old.x} -> ${p.x}`);
        });
      }
    }
    assert.ok(shifted > 0 && shifted <= 8, `${shifted} animals shifted off a wall`);
  });
});

describe('a Piggy in its pen, solo', () => {
  const walk = [{ walk: true }];
  function pen({ tree = null } = {}) {
    animalMoodFeature.onStreetClear();
    const sprite = {
      x: 5300, y: 500, vx: 0.45, baseX: 5300, range: 90, home: { x: 5300, range: 90 }, baseScale: 1, scale: { x: 1, y: 1 }, visible: true, destroyed: false,
      textures: walk, loop: true, playing: true, animationSpeed: 0.14, gotoAndPlay() { this.playing = true; }, gotoAndStop() { this.playing = false; }, play() { this.playing = true; },
    };
    const pig = { classId: 'npc_piggy', label: 'Piggy', classIndex: 0, animalKey: 'GTESTPEN:npc_piggy:0', state: createAnimalState('npc_piggy', { hunger: 6, mood: 1, hungerAt: Date.now() + 3_600_000 }), sprite };
    const trees = tree == null ? [] : [{ classId: 'trant_bean', state: { fruitCount: 9 }, sprite: { x: tree, y: 500, visible: true, destroyed: false, scale: { x: 1 } } }];
    const engine = {
      started: true, mode: 'solo', streetTsid: 'GTESTPEN',
      street: { tsid: 'GTESTPEN', hubId: '58', hubName: 'Groddle Forest', bounds: { l: 0, r: 6000, t: -600, b: 0 }, barriers: [{ id: 'w', x: 5056, y: -600, h: 600, pc_perm: 0, item_perm: 1 }] },
      platforms: [{ x1: 0, y1: 500, x2: 6000, y2: 500 }],
      interactables: [pig, ...trees], droppedItems: { streets: {} }, textures: { piggyWalk: { frames: walk } },
      groundY: 500, player: { x: 4900, y: 500 }, pc: {}, inv: {}, camera: { x: 0, y: 0, w: 1280 }, inScene: () => false, transientInstance: () => false,
      homeContext: () => ({ inHome: false }), busy: () => false, acting: () => false, actingOn: () => false, param: (k) => (k === 'pigroot' ? 'off' : null),
      setData() {}, say() {}, save() {}, droppedItemsChanged() {}, streetSlot: () => ({}), query: () => null,
    };
    const real = Date.now;
    let t = real();
    let least = Infinity;
    const run = (s) => {
      Date.now = () => t;
      try {
        for (let i = 0; i < s * 60; i += 1) {
          t += 1000 / 60;
          animalMoodFeature.onTick(1000 / 60, t, engine);
          const p = sprite;
          p.x += p.vx;
          if (p.x > p.baseX + p.range) { p.x = p.baseX + p.range; p.vx *= -1; }
          if (p.x < p.baseX - p.range) { p.x = p.baseX - p.range; p.vx *= -1; }
          least = Math.min(least, p.x);
        }
      } finally {
        Date.now = real;
      }
    };
    return { engine, trees, run, least: () => least };
  }

  it('leaves a tree past its wall alone, and goes for one inside', () => {
    const out = pen({ tree: 4900 });
    out.run(1.2);
    animalMoodFeature.onEvent('trant_bean:harvest', 1, out.engine);
    out.run(25);
    assert.equal(out.trees[0].state.fruitCount, 9);
    assert.ok(out.least() >= 5210 - 1, `it went as far as ${out.least()}`);
    const inside = pen({ tree: 5700 });
    inside.run(1.2);
    animalMoodFeature.onEvent('trant_bean:harvest', 1, inside.engine);
    inside.run(25);
    assert.equal(inside.trees[0].state.fruitCount, 8);
  });

  it('a tree right inside its wall is eaten from without going through', () => {
    const w = pen({ tree: 5100 });
    w.run(1.2);
    animalMoodFeature.onEvent('trant_bean:harvest', 1, w.engine);
    w.run(25);
    assert.equal(w.trees[0].state.fruitCount, 8);
    assert.ok(w.least() > 5056, `it went as far as ${w.least()}`);
  });

  it('a scared Chicken comes down inside, and patrols no nearer the wall than it', () => {
    chickenScareFeature.onStreetClear();
    const { engine } = pen();
    const sprite = { x: 5120, y: 500, baseScale: 0.7, scale: { x: 0.7, y: 0.7 }, pivot: { y: 0 }, baseX: 5120, range: 100, vx: 0.5, walkPose() {} };
    Object.assign(engine, { worldW: 6000, learnedSkills: [], interactables: [{ classId: 'npc_chicken', classIndex: 0, state: {}, sprite }], player: { x: 5300, y: 500 } });
    const random = Math.random;
    for (const roll of [0, 0.25, 0.5, 0.75, 0.999]) {
      Object.assign(sprite, { x: 5120, y: 500, baseX: 5120, range: 100 });
      Math.random = () => roll;
      try {
        chickenScareFeature.localChatSaid('kfc', engine);
        let least = Infinity;
        for (let i = 0; i < 60 * 9; i += 1) { chickenScareFeature.onTick(1000 / 60, 0, engine); least = Math.min(least, sprite.x); }
        assert.ok(least > 5056, `roll ${roll}: it flew to ${least}`);
        assert.ok(!sprite._scareFlight, 'landed');
        assert.ok(sprite.baseX - sprite.range > 5056, `roll ${roll}: walks ${sprite.baseX} +-${sprite.range}`);
      } finally {
        Math.random = random;
      }
    }
  });
});
