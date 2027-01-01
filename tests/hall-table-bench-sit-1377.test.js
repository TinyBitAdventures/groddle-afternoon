/**
 * #1377 (Group Hall table & bench perspective / sitting behind table):
 * 1. Pure helpers (`isTableClass`, `tableInFrontOfSeat`, `tablesInFrontOfSeat` in js/sit-lie.js):
 *    detect when a floor table (`hall_furniture_table`, `furniture_table`, `library_furniture_table`,
 *    etc.) stands in front of a seat (higher plat rank, greater `y` on the same plat, or higher `z`
 *    on the same `y`) and overlaps horizontally, including tabletop riders resting on the table.
 * 2. End-to-end (`features/seats-feature.js` + `hallRoomScene`):
 *    - Seated on a `bookshelf`/`chair` bench behind a `chair` Hall Table or standard `furniture_table`:
 *      the table (and any tabletop riders) layers into `home-furniture-front` (`zIndex 90 > 50`) in
 *      front of the seated avatar, while the bench stays in `home-furniture` (`12 < 50`), and restores
 *      cleanly to `home-furniture` when standing up.
 *    - Seated on a `front` bench behind a `front` table (higher `z`): `player.zIndex` is `91`
 *      (`OVER_FRONT_Z`), the bench stays at `90`, and the table layers into `seat-front-tables`
 *      (`91.5 > 91`) in front of the seated avatar; standing up restores both cleanly.
 *    - `hallRoomScene` exposes `syncDepth` for dynamic-depth pieces, and skips flipping a `front`
 *      table behind a seated player while `playerSeat()` is active.
 *
 * Run: node --test tests/hall-table-bench-sit-1377.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';

import { Display, chain, fakePixi } from './fake-scene.js';
import { HALL_FURNITURE_DECOR } from '../public/js/group-hall-furniture.js?v=c772d853';
import { hallRoomDecor, hallRoomTsid } from '../public/js/group-hall-social.js?v=e257952f';
import { createHomeDecorState, furnitureDepthFront, furniturePlatforms, hasDynamicFurnitureDepth, moveFurniture, placeFurniture, restY } from '../public/js/home-decor.js?v=a0946168';
import { applyUpgrade } from '../public/js/furniture-upgrades.js?v=6753f223';
import { isTableClass, seatFor, tableInFrontOfSeat, tablesInFrontOfSeat } from '../public/js/sit-lie.js?v=e9b3bca8';
import { hallRoomScene } from '../public/js/features/homes-feature.js?v=6109ed4d';
import { seatsFeature } from '../public/js/features/seats-feature.js?v=4fe81f85';

describe('#1377 pure: table-in-front-of-seat detection (js/sit-lie.js)', () => {
  it('recognizes Hall Table, Reading Table, and standard floor tables (not tabletop items)', () => {
    assert.equal(isTableClass('hall_furniture_table'), true);
    assert.equal(isTableClass('library_furniture_table'), true);
    assert.equal(isTableClass('furniture_table'), true);
    assert.equal(isTableClass('furniture_coffeetable'), true);
    assert.equal(isTableClass('furniture_desk'), true);
    assert.equal(isTableClass('furniture_tablelamp'), false);
    assert.equal(isTableClass('furniture_tabledeco'), false);
    assert.equal(isTableClass('hall_furniture_bench'), false);
  });

  it('detects a Hall Table or standard Table in front of a bookshelf/chair bench', () => {
    const benchBack = { id: 1, classTsid: 'hall_furniture_bench', slot: 'floor', x: 600, y: restY('hall_furniture_bench', 'bookshelf'), plat: 'bookshelf', z: 10 };
    const hallTableMid = { id: 2, classTsid: 'hall_furniture_table', slot: 'floor', x: 600, y: restY('hall_furniture_table', 'chair'), plat: 'chair', z: 1 };
    const stdTableMid = { id: 3, classTsid: 'furniture_table', slot: 'floor', x: 620, y: restY('furniture_table', 'chair'), plat: 'chair', z: 1 };
    const farTable = { id: 4, classTsid: 'hall_furniture_table', slot: 'floor', x: 1100, y: restY('hall_furniture_table', 'chair'), plat: 'chair', z: 20 };

    assert.equal(tableInFrontOfSeat(hallTableMid, benchBack), true, 'chair Hall Table in front of bookshelf bench');
    assert.equal(tableInFrontOfSeat(stdTableMid, benchBack), true, 'chair standard Table in front of bookshelf bench');
    assert.equal(tableInFrontOfSeat(farTable, benchBack), false, 'non-overlapping table is not in front');

    // Bench on chair (y=590) behind standard furniture_table on chair (y=615, greater y):
    const benchMid = { id: 5, classTsid: 'hall_furniture_bench', slot: 'floor', x: 600, y: restY('hall_furniture_bench', 'chair'), plat: 'chair', z: 20 };
    assert.ok(stdTableMid.y > benchMid.y, `stdTableMid.y (${stdTableMid.y}) > benchMid.y (${benchMid.y})`);
    assert.equal(tableInFrontOfSeat(stdTableMid, benchMid), true, 'greater y on same plat puts table in front');

    // Same plat and same y: z order decides!
    const tableBehindByZ = { ...hallTableMid, z: 5 };
    const tableFrontByZ = { ...hallTableMid, z: 25 };
    assert.equal(tableInFrontOfSeat(tableBehindByZ, benchMid), false, 'lower z on same plat/y stays behind');
    assert.equal(tableInFrontOfSeat(tableFrontByZ, benchMid), true, 'higher z on same plat/y stands in front');

    // Bench on front (y=640) in front of a chair table (y=590): table is BEHIND bench!
    const benchFront = { id: 6, classTsid: 'hall_furniture_bench', slot: 'floor', x: 600, y: restY('hall_furniture_bench', 'front'), plat: 'front', z: 1 };
    assert.equal(tableInFrontOfSeat(hallTableMid, benchFront), false, 'chair table is behind front bench');

    // Bench on front behind a front table with higher z:
    const hallTableFront = { id: 7, classTsid: 'hall_furniture_table', slot: 'floor', x: 600, y: restY('hall_furniture_table', 'front'), plat: 'front', z: 5 };
    assert.equal(tableInFrontOfSeat(hallTableFront, benchFront), true, 'front table with higher z is in front of front bench');
  });

  it('respects seatedX overlap and carries tabletop riders along with the occluding table', () => {
    const bench = { id: 1, classTsid: 'hall_furniture_bench', slot: 'floor', x: 600, y: 555, plat: 'bookshelf', z: 1 };
    const table = { id: 2, classTsid: 'hall_furniture_table', slot: 'floor', x: 700, y: 590, plat: 'chair', z: 2 };
    const lamp = { id: 3, classTsid: 'furniture_tablelamp', slot: 'floor', x: 700, y: 506, on: 2, z: 3 };
    const placed = [bench, table, lamp];

    // Sitter at x=650 sits behind the overlapping table (span 561..839).
    const behind = tablesInFrontOfSeat(bench, placed, { seatedX: 650 });
    assert.deepEqual([...behind.tableIds], [2]);
    assert.deepEqual([...behind.allIds].sort((a, b) => a - b), [2, 3], 'tabletop lamp rides in front with table');

    // Sitter at x=490 sits on the left end of the bench clear of the table.
    const clear = tablesInFrontOfSeat(bench, placed, { seatedX: 490 });
    assert.equal(clear.allIds.size, 0);
  });

  it('Hall Bench seat line rests on the bench plank and matches Hall Table height cleanly', () => {
    const bench = { id: 1, classTsid: 'hall_furniture_bench', x: 600, y: restY('hall_furniture_bench', 'bookshelf'), plat: 'bookshelf' };
    const table = { id: 2, classTsid: 'hall_furniture_table', x: 600, y: restY('hall_furniture_table', 'chair'), plat: 'chair' };
    const at = seatFor(bench, 'seat_sit', { fromX: 600, fromY: 620, facing: 1 });
    assert.equal(at.y, bench.y - HALL_FURNITURE_DECOR.hall_furniture_bench.surface);
    // Seated hips (499) align right at the tabletop (590 - 90 = 500) so torso sits above and legs tuck behind.
    const tableTop = table.y - HALL_FURNITURE_DECOR.hall_furniture_table.art.h;
    assert.ok(Math.abs(at.y - tableTop) <= 4, `bench seat (${at.y}) aligns naturally with table top (${tableTop})`);
  });
});

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

describe('#1377 end-to-end: sitting on a bench behind a table layers the table in front of the avatar', () => {
  const saved = {};
  before(() => {
    for (const k of ['document', 'fetch', 'Image', 'PIXI']) saved[k] = globalThis[k];
    globalThis.PIXI = testPixi;
    globalThis.Image = class { set src(_u) {} addEventListener() {} };
    globalThis.document = { baseURI: 'https://groddle.localhost/play/', createElement: () => chain, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], head: chain, body: chain };
    globalThis.fetch = async (url) => {
      const path = String(url).replace(/^https?:\/\/[^/]+\/play\//, '').replace(/\?.*$/, '');
      const file = new URL(`../public/${path}`, import.meta.url);
      if (!existsSync(file)) return { ok: false, status: 404, headers: { get: () => null }, json: async () => null };
      const body = readFileSync(file, 'utf8');
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(body), text: async () => body };
    };
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  beforeEach(() => {
    seatsFeature.restore(null);
  });

  function buildHallEngine(decor) {
    let seat = null;
    const e = {
      mode: 'solo',
      streetTsid: hallRoomTsid('692'),
      PIXI: testPixi,
      entityLayer: new Display(),
      player: { x: 600, y: 620, zIndex: 50, facing: 'right' },
      targets: [],
      toasts: [],
      setData() {},
      toast(t) { e.toasts.push(t); },
      pushActivity() {},
      save() {},
      updateHud() {},
      homeContext: () => ({ inHome: false }),
      query: () => null,
      register(t) { e.targets.push(t); return t; },
      unregister(t) { e.targets = e.targets.filter((x) => x !== t); },
      seatPlayer(at) {
        seat = { ...at, active: true };
        e.player.x = at.x;
        e.player.y = at.y;
        seatsFeature.seatChanged(seat, e);
        return true;
      },
      standPlayer(how) {
        if (!seat) return false;
        const standY = seat.standY;
        seat = null;
        e.player.y = standY;
        seatsFeature.seatChanged({ active: false, how }, e);
        return true;
      },
      playerSeat: () => seat,
      seatBody: () => ({ onGround: true }),
      verbInReach: () => true,
    };
    const built = hallRoomScene(e, decor);
    const spots = built.populate(e);
    seatsFeature.hallRoomShown({ job: '692', group: 1, name: 'Zebra Club', pieces: spots.pieces, decorating: () => false }, e);
    seatsFeature.onTick(16, Date.now(), e);
    return { engine: e, spots };
  }

  it('bookshelf bench + chair Hall Table (with tabletop lamp): table & lamp lift in front of seated avatar and restore on stand', () => {
    const decor = createHomeDecorState(hallRoomDecor({ placed: [], storage: { hall_furniture_bench: 1, hall_furniture_table: 1 } }));
    const bench = placeFurniture(decor, {}, 'hall_furniture_bench', { x: 600, plat: 'bookshelf' }).item;
    const table = placeFurniture(decor, {}, 'hall_furniture_table', { x: 600, plat: 'chair' }).item;
    const lamp = placeFurniture(decor, { furniture_tablelamp: 1 }, 'furniture_tablelamp', { x: 610 }, { from: 'pack' }).item;
    assert.equal(lamp.on, table.id);

    const { engine, spots } = buildHallEngine(decor);
    const back = spots.layers.back;
    const front = spots.layers.front;
    const viewOf = (id) => spots.pieces.find((p) => p.item.id === id).box;

    // Standing: bench, table, and lamp all live in back (zIndex 12 < player 50).
    assert.equal(viewOf(bench.id).parent, back);
    assert.equal(viewOf(table.id).parent, back);
    assert.equal(viewOf(lamp.id).parent, back);

    // Sit on bench: table & lamp move into front (zIndex 90, over the seated player)!
    const benchTarget = engine.targets.find((t) => t.classId === 'home_seat' && t.state.itemClass === 'hall_furniture_bench');
    assert.ok(benchTarget);
    seatsFeature.runVerb(benchTarget, 'seat_sit', engine);

    // #1542: seated on a piece, under the standing players (remoteAvatarZ 49 up), still over the back furniture.
    assert.ok(engine.player.zIndex < 49);
    assert.equal(viewOf(bench.id).parent, back, 'bench stays behind avatar');
    assert.equal(viewOf(table.id).parent, front, 'table moves in front of seated avatar');
    assert.equal(viewOf(lamp.id).parent, front, 'tabletop lamp rides in front with table');
    assert.ok(front.zIndex > engine.player.zIndex && engine.player.zIndex > back.zIndex);

    // Stand up: table & lamp immediately return to back (zIndex 12).
    engine.standPlayer('walk');
    assert.equal(viewOf(table.id).parent, back, 'table restored to back layer');
    assert.equal(viewOf(lamp.id).parent, back, 'lamp restored to back layer');
  });

  it('bookshelf bench + standard chair furniture_table: table layers in front of seated avatar', () => {
    const decor = createHomeDecorState(hallRoomDecor({ placed: [], storage: { hall_furniture_bench: 1 } }));
    const bench = placeFurniture(decor, {}, 'hall_furniture_bench', { x: 600, plat: 'bookshelf' }).item;
    const table = placeFurniture(decor, { furniture_table: 1 }, 'furniture_table', { x: 600, plat: 'chair' }, { from: 'pack' }).item;

    const { engine, spots } = buildHallEngine(decor);
    const back = spots.layers.back;
    const front = spots.layers.front;
    const viewOf = (id) => spots.pieces.find((p) => p.item.id === id).box;

    assert.equal(viewOf(table.id).parent, back);
    const benchTarget = engine.targets.find((t) => t.classId === 'home_seat');
    seatsFeature.runVerb(benchTarget, 'seat_sit', engine);
    assert.equal(viewOf(bench.id).parent, back);
    assert.equal(viewOf(table.id).parent, front, 'standard furniture_table moves in front of seated avatar');
    engine.standPlayer('walk');
    assert.equal(viewOf(table.id).parent, back);
  });

  it('front bench + front Hall Table (higher z): table layers into seat-front-tables (91.5) over OVER_FRONT_Z (91)', () => {
    const decor = createHomeDecorState(hallRoomDecor({ placed: [], storage: { hall_furniture_bench: 1, hall_furniture_table: 1 } }));
    const bench = placeFurniture(decor, {}, 'hall_furniture_bench', { x: 600, plat: 'front' }).item;
    const table = placeFurniture(decor, {}, 'hall_furniture_table', { x: 600, plat: 'front' }).item;
    assert.ok(table.z > bench.z);

    const { engine, spots } = buildHallEngine(decor);
    const front = spots.layers.front;
    const viewOf = (id) => spots.pieces.find((p) => p.item.id === id).box;

    const benchTarget = engine.targets.find((t) => t.classId === 'home_seat');
    seatsFeature.runVerb(benchTarget, 'seat_sit', engine);

    assert.equal(engine.player.zIndex, 91, 'front seat lifts avatar over front layer');
    assert.equal(viewOf(bench.id).parent, front, 'front bench stays behind avatar at 90');
    const overLayer = engine.entityLayer.children.find((c) => c.label === 'seat-front-tables');
    assert.ok(overLayer, 'seat-front-tables overlay created');
    assert.ok(overLayer.zIndex > engine.player.zIndex, `table overlay (${overLayer.zIndex}) renders over seated avatar (${engine.player.zIndex})`);
    assert.equal(viewOf(table.id).parent, overLayer, 'front table moves into overlay in front of seated avatar');

    engine.standPlayer('walk');
    assert.equal(engine.player.zIndex, 50);
    assert.equal(viewOf(table.id).parent, front, 'front table restored to home-furniture-front');
    assert.equal(engine.entityLayer.children.some((c) => c.label === 'seat-front-tables'), false, 'overlay cleaned up');
  });

  it('hallRoomScene syncDepth handles standable front furniture and never flips a front piece behind a seated player', () => {
    const decor = createHomeDecorState(hallRoomDecor({ placed: [], storage: { hall_furniture_bench: 1 } }));
    placeFurniture(decor, {}, 'hall_furniture_bench', { x: 600, plat: 'bookshelf' });
    const tank = placeFurniture(decor, { furniture_roomdeco: 1 }, 'furniture_roomdeco', { x: 600, plat: 'front' }, { from: 'pack' }).item;
    assert.equal(applyUpgrade(tank, '193', { currants: 100000 }).ok, true);
    moveFurniture(decor, tank.id, { x: 600, plat: 'front' });
    assert.equal(hasDynamicFurnitureDepth(tank), true);
    const plat = furniturePlatforms(decor, 0).find((l) => l.furnitureId === tank.id);
    assert.ok(plat, 'Fish Tank emits a standable top plat');

    const { engine, spots } = buildHallEngine(decor);
    const back = spots.layers.back;
    const front = spots.layers.front;
    const tankBox = spots.pieces.find((p) => p.item.id === tank.id).box;

    // Standing on floor: front Fish Tank draws in front.
    engine.player.x = 600;
    engine.player.y = 620;
    spots.syncDepth(engine, false);
    assert.equal(tankBox.parent, front);

    // Standing on top of the front Fish Tank: syncDepth flips it behind the player's feet.
    engine.player.y = plat.y1;
    assert.equal(furnitureDepthFront(tank, engine.player.x, engine.player.y, 0), false);
    spots.syncDepth(engine, false);
    assert.equal(tankBox.parent, back);

    // Back on floor -> returns to front.
    engine.player.y = 620;
    spots.syncDepth(engine, false);
    assert.equal(tankBox.parent, front);

    // While seated on the bookshelf bench (player.y = 499 <= tank's plat), syncDepth leaves front pieces alone.
    const benchTarget = engine.targets.find((t) => t.classId === 'home_seat' && t.state.itemClass === 'hall_furniture_bench');
    seatsFeature.runVerb(benchTarget, 'seat_sit', engine);
    spots.syncDepth(engine, false);
    assert.equal(tankBox.parent, front, 'front piece does not flip behind a seated avatar');
  });

  it('I1286: up on a front Hall Table you draw over it, and so does a friend while you stay on the floor', () => {
    const decor = createHomeDecorState(hallRoomDecor({ placed: [], storage: { hall_furniture_table: 1 } }));
    const table = placeFurniture(decor, {}, 'hall_furniture_table', { x: 600, plat: 'front' }).item;
    const top = furniturePlatforms(decor, 0).find((l) => l.furnitureId === table.id);
    const { engine, spots } = buildHallEngine(decor);
    const { back, front } = spots.layers;
    const box = spots.pieces.find((p) => p.item.id === table.id).box;
    assert.equal(box.parent, front);

    // A friend up on it, another one beside you on the floor.
    const up = Object.assign(new Display(), { x: 620, y: top.y1, zIndex: 49.2 });
    const low = Object.assign(new Display(), { x: 560, y: 620, zIndex: 49.3 });
    engine.mode = 'multiplayer';
    engine.query = (what) => (what === 'remoteAvatars' ? [up, low] : null);
    seatsFeature.onTick(16, Date.now(), engine);
    assert.ok(up.zIndex > front.zIndex, 'the friend on the table draws over it');
    assert.equal(low.zIndex, 49.3, 'the one on the floor stays behind it');
    up.y = 620;
    seatsFeature.onTick(16, Date.now(), engine);
    assert.equal(up.zIndex, 49.2, 'and goes back to its place when it steps off');

    // You up there too: the table goes under everybody, so nobody is lifted.
    up.y = top.y1;
    engine.player.y = top.y1;
    spots.syncDepth(engine, false);
    assert.equal(box.parent, back);
    seatsFeature.onTick(16, Date.now(), engine);
    assert.equal(up.zIndex, 49.2);
  });
});
