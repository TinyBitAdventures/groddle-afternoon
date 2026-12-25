/**
 * Report #1314 (R34): Visitors see live changes to decorations, stacks, and cabinets
 * in apartments, treehouses, and upper house floors without having to re-enter.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  HOME_LIVE_STACK_PLACES,
  HOME_LIVE_STREET,
  changedHomeKinds,
  homeLiveParts,
  homeLivePrints,
  homeRefreshFrames,
  visitSceneKey,
} from '../public/js/home-live.js?v=b171f482';
import { createHomeLive } from '../public/js/features/home-live-feature.js?v=d7db5da5';

const clone = (v) => JSON.parse(JSON.stringify(v));

function ownerSave() {
  return {
    systems: {
      home: { owned: true, style: 'meadow', room: 'interior', inHome: true },
      features: {
        homes: {
          decor: {
            storage: { furniture_chair: 1 },
            placed: [
              { id: 1, classTsid: 'furniture_chair', x: 300, y: 0 },
              { id: 2, classTsid: 'bag_furniture_cabinet', x: 500, y: 0, contents: [{ classTsid: 'cherry', count: 2 }] },
            ],
          },
          floors: {
            at: 0,
            pending: null,
            built: [{ price: 'glitch', inner: 4 }, { price: 'glitch', inner: 4 }],
            links: [
              { floor: 0, up: 10, down: 11, upX: 400, downX: 420 },
              { floor: 1, up: 12, down: 13, upX: 600, downX: 610 },
            ],
            upper: [
              {
                wall: 'wp_blue',
                floor: 'fl_oak',
                ceiling: 'cl_white',
                placed: [
                  { id: 21, classTsid: 'furniture_sofa', x: 350, y: 0 },
                  { id: 22, classTsid: 'bag_furniture_cabinet', x: 700, y: 0, contents: [{ classTsid: 'apple', count: 4 }] },
                ],
              },
              {
                wall: 'wp_green',
                floor: 'fl_pine',
                ceiling: 'cl_cream',
                placed: [
                  { id: 31, classTsid: 'furniture_lamp', x: 450, y: 0 },
                  { id: 32, classTsid: 'bag_furniture_cabinet', x: 800, y: 0, contents: [{ classTsid: 'plum', count: 1 }] },
                ],
              },
            ],
          },
          apartment: {
            wall: 'apt_wall_1',
            floor: 'apt_floor_1',
            ceiling: 'apt_ceil_1',
            houseRadio: { station: 'calm', playing: true },
            placed: [
              { id: 41, classTsid: 'furniture_chair', x: 240, y: 0 },
              { id: 42, classTsid: 'bag_cabinet_crap_2_3', x: 620, y: 0, contents: [{ classTsid: 'orange', count: 3 }] },
            ],
            balcony: {
              items: [{ id: 1, protoClass: 'proto_crop_garden', rx: 120, wear: 0 }],
              gardens: { 1: { plots: { '0-0': { stage: 'crop', crop: 'carrot' } } } },
            },
          },
          treehouse: {
            houseRadio: { station: 'forest', playing: false },
            placed: [
              { id: 51, classTsid: 'furniture_bed', x: 280, y: 0 },
              { id: 52, classTsid: 'bag_cabinet_treehouse_3_3', x: 540, y: 0, contents: [{ classTsid: 'lemon', count: 5 }] },
            ],
            yard: {
              items: [{ id: 1, protoClass: 'proto_crop_garden_medium', rx: 180, wear: 0 }],
              gardens: { 1: { plots: { '0-0': { stage: 'crop', crop: 'broccoli' } } } },
            },
          },
          cult: { items: [], gardens: {} },
          towerDecor: [
            {
              placed: [
                { id: 61, classTsid: 'furniture_table', x: 300, y: 0 },
                { id: 62, classTsid: 'bag_furniture_cabinet', x: 500, y: 0, contents: [{ classTsid: 'bean_plain', count: 2 }] },
              ],
            },
          ],
          streetStyle: 'meadow',
          yardStyle: 'meadow',
        },
      },
    },
    world: {
      streets: {
        [HOME_LIVE_STREET]: {
          rocks: [],
          features: { 'resource-nodes': { nodes: {} }, patches: { plots: {} }, 'animal-husbandry': { animals: [], sticks: [], machines: [] } },
        },
      },
    },
  };
}

describe('Report #1314: apartments live refresh', () => {
  it('furniture, style, radio, and balcony changes trigger "home" only', () => {
    const base = homeLivePrints(ownerSave());
    for (const edit of [
      (s) => { s.systems.features.homes.apartment.placed[0].x = 410; },
      (s) => { s.systems.features.homes.apartment.placed.push({ id: 43, classTsid: 'furniture_rug', x: 500, y: 0 }); },
      (s) => { s.systems.features.homes.apartment.wall = 'apt_wall_2'; },
      (s) => { s.systems.features.homes.apartment.houseRadio.playing = false; },
      (s) => { s.systems.features.homes.apartment.balcony.items.push({ id: 2, protoClass: 'proto_herb_garden', rx: 220, wear: 0 }); },
    ]) {
      const s = ownerSave();
      edit(s);
      assert.deepEqual(changedHomeKinds(base, homeLivePrints(s)), ['home']);
    }
  });

  it('apartment cabinet contents trigger "boxes" only; private storage triggers nothing', () => {
    const base = homeLivePrints(ownerSave());
    const cab = ownerSave();
    cab.systems.features.homes.apartment.placed[1].contents = [{ classTsid: 'orange', count: 7 }];
    assert.deepEqual(changedHomeKinds(base, homeLivePrints(cab)), ['boxes']);
    assert.deepEqual(homeRefreshFrames(['boxes']), ['boxes']);

    const priv = ownerSave();
    priv.systems.features.homes.apartment.storage = { furniture_chair: 9 };
    assert.deepEqual(changedHomeKinds(base, homeLivePrints(priv)), []);
  });

  it('visitSceneKey detects apartment decor edits but ignores balcony garden crop ticks', () => {
    const view = { home: { owned: true, style: 'meadow' }, homes: clone(ownerSave().systems.features.homes), key: true };
    const moved = clone(view);
    moved.homes.apartment.placed[0].x = 390;
    assert.notEqual(visitSceneKey(moved), visitSceneKey(view));

    const crop = clone(view);
    crop.homes.apartment.balcony.gardens[1].plots['0-0'].stage = 'empty';
    crop.homes.apartment.balcony.items[0].wear = 5;
    assert.equal(visitSceneKey(crop), visitSceneKey(view));
  });
});

describe('Report #1314: treehouses live refresh', () => {
  it('furniture, radio, and treehouse yard edits trigger "home" only', () => {
    const base = homeLivePrints(ownerSave());
    for (const edit of [
      (s) => { s.systems.features.homes.treehouse.placed[0].x = 390; },
      (s) => { s.systems.features.homes.treehouse.placed.push({ id: 53, classTsid: 'furniture_table', x: 420, y: 0 }); },
      (s) => { s.systems.features.homes.treehouse.placed[0].facingRight = true; },
      (s) => { s.systems.features.homes.treehouse.houseRadio.playing = true; },
      (s) => { s.systems.features.homes.treehouse.yard.items.push({ id: 2, protoClass: 'proto_rock_beryl', rx: 320, wear: 0 }); },
    ]) {
      const s = ownerSave();
      edit(s);
      assert.deepEqual(changedHomeKinds(base, homeLivePrints(s)), ['home']);
    }
  });

  it('treehouse cabinet contents trigger "boxes" only; private storage triggers nothing', () => {
    const base = homeLivePrints(ownerSave());
    const cab = ownerSave();
    cab.systems.features.homes.treehouse.placed[1].contents = [];
    assert.deepEqual(changedHomeKinds(base, homeLivePrints(cab)), ['boxes']);

    const priv = ownerSave();
    priv.systems.features.homes.treehouse.storage = { furniture_bed: 2 };
    assert.deepEqual(changedHomeKinds(base, homeLivePrints(priv)), []);
  });

  it('visitSceneKey detects treehouse decor edits but ignores yard crop ticks', () => {
    const view = { home: { owned: true, style: 'meadow' }, homes: clone(ownerSave().systems.features.homes), key: true };
    const moved = clone(view);
    moved.homes.treehouse.placed[0].x = 120;
    assert.notEqual(visitSceneKey(moved), visitSceneKey(view));

    const crop = clone(view);
    crop.homes.treehouse.yard.gardens[1].plots['0-0'].stage = 'empty';
    crop.homes.treehouse.yard.items[0].wear = 3;
    assert.equal(visitSceneKey(crop), visitSceneKey(view));
  });
});

describe('Report #1314: upper house floors and stacks live refresh', () => {
  it('furniture, swatches, and Door links on floor 1 and floor 2 trigger "home" only', () => {
    const base = homeLivePrints(ownerSave());
    for (const edit of [
      (s) => { s.systems.features.homes.floors.upper[0].placed[0].x = 500; },
      (s) => { s.systems.features.homes.floors.upper[0].wall = 'wp_red'; },
      (s) => { s.systems.features.homes.floors.upper[1].placed[0].x = 620; },
      (s) => { s.systems.features.homes.floors.upper[1].placed.push({ id: 33, classTsid: 'furniture_chair', x: 200, y: 0 }); },
      (s) => { s.systems.features.homes.floors.upper[1].floor = 'fl_marble'; },
      (s) => { s.systems.features.homes.floors.links[0].upX = 480; },
    ]) {
      const s = ownerSave();
      edit(s);
      assert.deepEqual(changedHomeKinds(base, homeLivePrints(s)), ['home']);
    }
  });

  it('walking between house floors (floors.at) or pending/built metadata publishes nothing', () => {
    const base = homeLivePrints(ownerSave());
    const walked = ownerSave();
    walked.systems.features.homes.floors.at = 2;
    walked.systems.features.homes.floors.pending = { floor: 1, id: 99 };
    walked.systems.features.homes.floors.built[0].price = 'planks';
    assert.deepEqual(changedHomeKinds(base, homeLivePrints(walked)), []);
  });

  it('adding a new upper floor without cabinets triggers "home" only (not "boxes")', () => {
    const s1 = ownerSave();
    s1.systems.features.homes.floors.upper = [];
    s1.systems.features.homes.floors.links = [];
    const base = homeLivePrints(s1);

    const s2 = clone(s1);
    s2.systems.features.homes.floors.upper = [{ wall: 'wp_blue', placed: [{ id: 11, classTsid: 'furniture_door', x: 400, y: 0 }] }];
    s2.systems.features.homes.floors.links = [{ floor: 0, up: 10, down: 11, upX: 400, downX: 400 }];
    assert.deepEqual(changedHomeKinds(base, homeLivePrints(s2)), ['home']);
  });

  it('upper floor 1 and floor 2 cabinet contents trigger "boxes" only', () => {
    const base = homeLivePrints(ownerSave());
    const f1 = ownerSave();
    f1.systems.features.homes.floors.upper[0].placed[1].contents = [{ classTsid: 'apple', count: 2 }];
    assert.deepEqual(changedHomeKinds(base, homeLivePrints(f1)), ['boxes']);

    const f2 = ownerSave();
    f2.systems.features.homes.floors.upper[1].placed[1].contents = [{ classTsid: 'plum', count: 9 }];
    assert.deepEqual(changedHomeKinds(base, homeLivePrints(f2)), ['boxes']);
  });

  it('HOME_LIVE_STACK_PLACES includes RH_HOME_FLOOR_1 and RH_HOME_FLOOR_2, and stack edits trigger "home"', () => {
    assert.ok(HOME_LIVE_STACK_PLACES.includes('RH_HOME_FLOOR_1'));
    assert.ok(HOME_LIVE_STACK_PLACES.includes('RH_HOME_FLOOR_2'));

    const save = ownerSave();
    const emptyStacks = { RH_HOME_INT: [], RH_HOME_FLOOR_1: [], RH_HOME_FLOOR_2: [] };
    const base = homeLivePrints(save, emptyStacks);

    const f1Stacks = { ...emptyStacks, RH_HOME_FLOOR_1: [{ id: 's1', classTsid: 'cherry', count: 3, x: 410, y: 0 }] };
    assert.deepEqual(changedHomeKinds(base, homeLivePrints(save, f1Stacks)), ['home']);
    assert.equal(homeLiveParts(save, f1Stacks).home.stacks.RH_HOME_FLOOR_1.length, 1);

    const f2Stacks = { ...emptyStacks, RH_HOME_FLOOR_2: [{ id: 's2', classTsid: 'lemon', count: 1, x: 520, y: -40, on: 31 }] };
    assert.deepEqual(changedHomeKinds(base, homeLivePrints(save, f2Stacks)), ['home']);
    assert.deepEqual(homeLiveParts(save, f2Stacks).home.stacks.RH_HOME_FLOOR_2[0], ['s2', 'lemon', 1, 520, -40, 31]);
  });

  it('visitSceneKey detects upper floor decor and link edits', () => {
    const view = { home: { owned: true, style: 'meadow' }, homes: clone(ownerSave().systems.features.homes), key: true };
    const f1 = clone(view);
    f1.homes.floors.upper[0].placed[0].x = 555;
    assert.notEqual(visitSceneKey(f1), visitSceneKey(view));

    const link = clone(view);
    link.homes.floors.links[1].downX = 777;
    assert.notEqual(visitSceneKey(link), visitSceneKey(view));
  });
});

describe('Report #1314: createHomeLive publisher end-to-end across all home rooms', () => {
  it('publishes home_refresh frames for treehouse, upper floor, upper floor stack, and room cabinet changes', async () => {
    const sent = [];
    const client = { state: 'online', send: (t, m) => sent.push(`${t}:${m.what}`) };
    const droppedItems = { version: 1, nextId: 1, streets: {} };
    const engine = {
      mode: 'multiplayer',
      droppedItems,
      query: (h) => (h === 'realtimeClient' ? client : null),
    };
    let t = 1000;
    const live = createHomeLive({
      store: { flush: async () => 'saved', state: 'saved' },
      now: () => t,
      timers: { setTimeout: () => 1, clearTimeout() {} },
    });

    const s = ownerSave();
    assert.deepEqual(live.saved(s, engine), []);

    // 1. Treehouse furniture moved -> home
    s.systems.features.homes.treehouse.placed[0].x = 333;
    assert.deepEqual(live.saved(s, engine), ['home']);
    await live.publish(engine);

    // 2. Upper floor 2 stack dropped -> home
    t += 3000;
    droppedItems.streets.RH_HOME_FLOOR_2 = [{ id: 'st1', classTsid: 'apple', count: 2, x: 400, y: 0 }];
    assert.deepEqual(live.saved(s, engine), ['home']);
    await live.publish(engine);

    // 3. Apartment cabinet contents changed -> boxes
    t += 3000;
    s.systems.features.homes.apartment.placed[1].contents = [{ classTsid: 'orange', count: 1 }];
    assert.deepEqual(live.saved(s, engine), ['boxes']);
    await live.publish(engine);

    // 4. Treehouse cabinet contents changed -> boxes
    t += 3000;
    s.systems.features.homes.treehouse.placed[1].contents = [{ classTsid: 'lemon', count: 2 }];
    assert.deepEqual(live.saved(s, engine), ['boxes']);
    await live.publish(engine);

    // 5. Upper floor 1 cabinet contents changed -> boxes
    t += 3000;
    s.systems.features.homes.floors.upper[0].placed[1].contents = [{ classTsid: 'apple', count: 1 }];
    assert.deepEqual(live.saved(s, engine), ['boxes']);
    await live.publish(engine);

    assert.deepEqual(sent, [
      'home_refresh:home',
      'home_refresh:home',
      'home_refresh:boxes',
      'home_refresh:boxes',
      'home_refresh:boxes',
    ]);
  });
});
