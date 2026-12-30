/**
 * #1854 (Eris): "Can't zoom on home street". The house fit (G796) held a home street at the whole house
 * at every zoom level, so on a 1366x615 laptop Wide and Original drew the same and the zoom was off.
 * Austin's pick 2026-12-25: "Keep whole-house fit at Wide (default), let players zoom in toward Original".
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOUSE_STYLE_IDS, houseFitViewH } from '../public/js/home-house.js?v=389e2c38';
import { MIN_PACK_HEIGHT, houseZoomGroundLine, houseZoomStart, stageFor, zoomMovesStage } from '../public/js/location-view.js?v=026a9c4a';
import { HOUSE_ZOOM_STORAGE_KEY, ZOOM_STORAGE_KEY, createWorldZoom } from '../public/js/world-zoom.js?v=eb181164';

const WORLD_H = 972;
const WINDOWS = [[1366, 567], [1280, 752], [1440, 852], [1920, 1032], [2560, 1392]];
const args = (id, [width, height]) => ({ width, height, packReserve: MIN_PACK_HEIGHT, sceneWidth: 3000, sceneHeight: WORLD_H, fitViewH: houseFitViewH(id, null, false, { groundY: 870, worldH: WORLD_H }) });
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} and ${b}`);

describe('the stage of a home street (location-view.js fitZoom)', () => {
  it('Wide keeps the whole house exactly as before; Original is every other street\'s', () => {
    for (const id of HOUSE_STYLE_IDS) for (const win of WINDOWS) {
      const a = args(id, win);
      assert.deepEqual(stageFor({ ...a, fitZoom: true, zoom: 0 }), stageFor({ ...a, zoom: 0 }), `${id} ${win} Wide`);
      const close = stageFor({ ...a, fitZoom: true, zoom: 1 });
      near(close.scale, stageFor({ ...a, fitViewH: undefined, zoom: 1 }).scale, `${id} ${win} Original`);
      let last = 0;
      for (let z = 0; z <= 10; z += 1) {
        const { scale } = stageFor({ ...a, fitZoom: true, zoom: z / 10 });
        assert.ok(scale > last, `${id} ${win}: each step comes closer`);
        last = scale;
      }
    }
  });

  it('the reported laptop: the zoom moves a House of Whimsy now', () => {
    const a = args('whimsy', [1366, 615]);
    assert.equal(zoomMovesStage(a), false, 'the fault: held at every level');
    assert.equal(zoomMovesStage({ ...a, fitZoom: true }), true);
  });

  it('a street or room without fitZoom keeps its fit at every level (Mental Block, #1598)', () => {
    const a = { ...args('whimsy', [1366, 615]), fitViewH: 880 };
    near(stageFor({ ...a, zoom: 1 }).scale, stageFor({ ...a, zoom: 0 }).scale, 'held');
    const { fitViewH, ...street } = a;
    for (const zoom of [0, 0.4, 1]) assert.deepEqual(stageFor({ ...street, fitZoom: true, zoom }), stageFor({ ...street, zoom }), 'no house, no change');
  });

  it('a sideways phone keeps its own rule', () => {
    const a = { ...args('firebog', [844, 390]), phone: true };
    for (const zoom of [0, 1]) assert.deepEqual(stageFor({ ...a, fitZoom: true, zoom }), stageFor({ ...a, zoom }));
  });

  it('starts on the picture the street had before, whatever level the player has elsewhere', () => {
    for (const id of HOUSE_STYLE_IDS) for (const win of WINDOWS) for (const level of [0, 0.5, 1]) {
      const a = args(id, win);
      const start = houseZoomStart(a, level);
      assert.ok(start >= 0 && start <= 1);
      near(stageFor({ ...a, fitZoom: true, zoom: start }).scale, stageFor({ ...a, zoom: level }).scale, `${id} ${win} from ${level}`);
    }
    assert.equal(houseZoomStart(args('whimsy', [1366, 615]), 1), 0, 'a tall house on a laptop: Wide');
  });

  it('zoomed in, the canvas comes to end at the street\'s bottom, a little at a time', () => {
    assert.ok(Number.isNaN(houseZoomGroundLine({ worldH: WORLD_H, past: 0 })), 'where it starts, as before');
    assert.equal(houseZoomGroundLine({ worldH: WORLD_H, past: 1 }), WORLD_H - 1);
    assert.equal(houseZoomGroundLine({ worldH: WORLD_H, past: 0.5 }), WORLD_H - 1 + MIN_PACK_HEIGHT / 2);
    assert.ok(Number.isNaN(houseZoomGroundLine({ past: 1 })));
  });
});

describe('a home street\'s own zoom level (world-zoom.js)', () => {
  const memory = (seed = {}) => {
    const m = new Map(Object.entries(seed));
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m };
  };
  const make = (storage) => createWorldZoom({ win: null, storage, houseKey: HOUSE_ZOOM_STORAGE_KEY });

  it('starts where the whole house shows, steps from there, and leaves the other streets alone', () => {
    const storage = memory();
    const zoom = make(storage);
    const drawn = [];
    const staged = [];
    zoom.onFixedChange(() => drawn.push(zoom.get()));
    zoom.onChange((v) => staged.push(v));
    zoom.setHouse(0);
    zoom.setHouse(0);
    assert.equal(zoom.get(), 0);
    assert.equal(zoom.street(), 1);
    assert.deepEqual([drawn, staged], [[0], []], 'the sliders draw once; the stage is not asked to measure while it measures');
    assert.equal(zoom.housePast(), 0);
    assert.equal(zoom.step('in'), 0.1);
    assert.deepEqual(staged, [0.1]);
    assert.equal(zoom.step('reset'), 1, '0 is Original here too');
    assert.equal(zoom.housePast(), 1);
    zoom.set(0.5);
    assert.deepEqual([...storage.m], [[HOUSE_ZOOM_STORAGE_KEY, '0.5']]);
    zoom.setHouse(null);
    assert.equal(zoom.get(), 1, 'back in Ur the level is the player\'s own');
    assert.equal(zoom.housePast(), 0);
    zoom.set(0.3);
    assert.equal(storage.m.get(ZOOM_STORAGE_KEY), '0.3');
    zoom.setHouse(0);
    assert.equal(zoom.get(), 0.5, 'the next home street keeps the choice made on the last');
    assert.equal(make(storage).get(), 0.3);
  });

  it('a start between the ends (a small house in a big window) steps from there', () => {
    const zoom = make(memory());
    zoom.setHouse(0.634);
    assert.equal(zoom.get(), 0.634);
    assert.equal(zoom.step('out'), 0.53);
    assert.equal(zoom.housePast(), 0, 'wider than its start');
  });

  it('a zoom with no house level (a phone\'s) has none', () => {
    const zoom = createWorldZoom({ win: null, storage: memory() });
    zoom.setHouse(0);
    assert.equal(zoom.get(), 1);
  });
});

describe('the wiring', () => {
  const read = (rel) => readFileSync(join(import.meta.dirname, '..', rel), 'utf8');
  it('the home street asks for it, but not while the house is being changed; Mental Block does not', () => {
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /defineProperty\(root, 'fitZoom', \{ get: \(\) => !housePickerOpen\(\) \}\)/);
    // By where the window was opened (#2071: shutting it forgets that first, so its close reads what it kept).
    assert.match(homes, /const awayNow = houseAway;[\s\S]{0,900}if \(!awayNow\) stageAgain\(\);/, 'measured again as the window shuts');
    assert.equal(homes.match(/if \(!away\) stageAgain\(\);/g).length, 1, 'and as it opens');
    assert.doesNotMatch(read('public/js/quest-rooms/mental-block.js'), /fitZoom/);
  });
  it('game.js measures a home street with it, on a computer in Modern', () => {
    const game = read('public/game.js');
    assert.match(game, /fitZoom: !TOUCH_PHONE && modernUi\(\) && bgLayer\?\.fitZoom === true,/);
    assert.match(game, /setHouseZoom\(args\.fitZoom \? houseZoomStart\(args, streetZoom\(\)\) : null\);/);
    assert.match(game, /houseZoomGroundLine\(\{ worldH: bgLayer\?\.worldH, past: houseZoomPast\(\), packReserve: PACK_VIEW_RESERVE \}\)/);
  });
});
