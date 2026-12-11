/**
 * Lane hallobby (Austin 2026-12-11, idea I415, reports #1129 and #1179): the Hall Room is the group
 * hall's lobby. "You're entering a group hall so you should immediately go into the hall building.
 * Maybe we enter them from the left side of that building. Then they walk through to exit the building
 * which dumps them into their group street outside their hall building. ... The machine room could be a
 * separate exit from the middle of the hall."
 *
 * - The lot building's Enter (the public street) goes into the Hall Room by its left door; that door's
 *   Leave goes back out to the lot, stood in front of the lot building.
 * - The right door ("Out to the hall street") goes out to the hall street in front of the hall building;
 *   that building's door ("Enter the Hall") comes back in by the right door.
 * - The middle door ("To the Machine Room") goes to the Community Machine Room; its Exit comes back in
 *   by the middle door.
 * - Go to my hall and the open house's card land in the Hall Room by its left door, as the lot does.
 * - Who may go in is unchanged; furniture is kept off all three doors.
 *
 * Pure checks, then the features in Node on the solo hall demo's stand-ins (js/hall-demo.js) with the
 * real room drawing (tests/fake-scene.js). The clicks in Chrome: tests/hall-doors-real-click.test.js.
 *
 * Lane halldoorsign (Austin 2026-12-11): the middle door is set into the back wall (its foot on the wall's
 * base, drawn behind the furniture and the avatars), and the hall street's hut, the hall building now,
 * has its board reading GROUP HALL (tools/hall-hut-sign/build.py), at every stage the street can show.
 *
 * Run: systemd-run --user --scope -q -p MemoryMax=6G -- node --test tests/hall-lobby-hallobby.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';

import { Display, chain, fakePixi } from './fake-scene.js';
import {
  ARCH_DOOR_ID,
  ARCH_RETURN,
  DOOR_KEEP_CLEAR,
  HALL_END_DOOR,
  HALL_MACHINE_DOOR,
  HALL_ROOM,
  HALL_TEXT,
  hallClearOfDoors,
  hallDoorClearX,
  hallDragSnap,
  hallMachineDoorX,
  hallMachineDoorY,
  hallRoomDecor,
  hallRoomDoors,
  hallRoomSpawnX,
  hallRoomTsid,
} from '../public/js/group-hall-social.js?v=345deecf';
import { HALL_TEXT as LOT_WORDS } from '../public/js/street-jobs-mp.js?v=40c13afe';
import { HALL_ROOM_DOOR_ID, hallRoomTsid as machineRoomTsid } from '../public/js/group-hall-room.js?v=eec41a69';
import { hallGatedFeature, setHallFeatures } from '../public/js/group-hall-lot.js?v=bf0ae0dc';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=7f9e97a5';
import { furnitureSize, normalizeHomeDecorState, placeFurniture, platLineY } from '../public/js/home-decor.js?v=636c6ac6';
import { HALL_DEMO_SPOTS, hallDemo, setHallDemo } from '../public/js/hall-demo.js?v=90f2bb8d';
import { groupHallSocialFeature as F, hallSocialApi, hallSocialState, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=f0727d9c';
import { enterHall, groupHallStreetFeature as S, resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=67495221';
import { HALL_HUT_ART, hallHutAsHall, hallOwnBuildings } from '../public/js/group-hall-upgrades.js?v=6b9ddd76';
import { doorSubtitle, doorTooltip } from '../public/js/doors.js?v=051fa645';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const JOB = '692';
const HALL = HALL_STREET_JOBS[JOB];
const MACHINE = machineRoomTsid(JOB);
const ROOM = hallRoomTsid(JOB);
const W = 1500; // the Hall Room's width: ten wall segments (HALL_ROOM_SEED)
const FRONT = { tsid: HALL.tsid, x: 2548, y: 749 }; // in front of hall 692's building (its machine room's way out)
const LOT = { tsid: HALL.lot, spawnX: HALL.lotOut.x, spawnY: HALL.lotOut.y };

describe('hallobby: the three doors (pure)', () => {
  it('left end, middle, right end: the end doors are the house door (84 px in, 75 wide), the middle the machine room\'s', () => {
    assert.deepEqual(hallRoomDoors(W), [
      { id: 'lot', x: HALL_END_DOOR.fromEnd, w: HALL_END_DOOR.w },
      { id: 'machine', x: 750, w: HALL_MACHINE_DOOR.w },
      { id: 'street', x: W - HALL_END_DOOR.fromEnd, w: HALL_END_DOOR.w },
    ]);
    assert.deepEqual([HALL_END_DOOR.fromEnd, HALL_END_DOOR.w, HALL_END_DOOR.h], [84, 75, 236], 'door_pos (inc_homes.js), as homes-feature hallRoomScene draws it');
    assert.equal(hallMachineDoorX(1800), 900, 'the middle of a wider room');
    // The cabinet (x 360, 142 wide) sits between the left door and the middle one, clear of both.
    const [lot, mid] = hallRoomDoors(W);
    assert.ok(HALL_ROOM.cabinetX - 71 > lot.x + lot.w / 2 && HALL_ROOM.cabinetX + 71 < mid.x - mid.w / 2);
  });

  it('you come in in front of the door you came through', () => {
    assert.equal(hallRoomSpawnX('lot', { doorX: 1416, width: W }), 84 + HALL_ROOM.inFront);
    assert.equal(hallRoomSpawnX('street', { doorX: 1416, width: W }), 1416 - HALL_ROOM.inFront);
    assert.equal(hallRoomSpawnX('machine', { doorX: 1416, width: W }), 750 + HALL_ROOM.inFront);
    assert.equal(hallRoomSpawnX('lot', { width: W }), 164, 'the left door mirrors the right one\'s spec');
  });

  it('a piece wanted on a door stands beside it: an end door\'s room side, the middle door\'s nearer side', () => {
    const half = 40;
    const reach = (d) => d.w / 2 + DOOR_KEEP_CLEAR + half;
    const [lot, mid, street] = hallRoomDoors(W);
    assert.equal(hallDoorClearX(90, half, W), Math.ceil(lot.x + reach(lot)));
    assert.equal(hallDoorClearX(730, half, W), Math.floor(mid.x - reach(mid)));
    assert.equal(hallDoorClearX(770, half, W), Math.ceil(mid.x + reach(mid)));
    assert.equal(hallDoorClearX(730, half, W, 'right'), Math.ceil(mid.x + reach(mid)), 'the starter kit goes past it');
    assert.equal(hallDoorClearX(1420, half, W), Math.floor(street.x - reach(street)));
    assert.equal(hallDoorClearX(1000, half, W), 1000, 'clear already: left where it is');
  });

  it('a room placed before the lobby keeps its pieces, moved off the doors, what rides on them with them; the site\'s copy is not changed', () => {
    const raw = {
      placed: [
        { id: 1, classTsid: 'hall_furniture_table', slot: 'floor', x: 760, y: platLineY('bookshelf'), plat: 'bookshelf', z: 1 },
        { id: 2, classTsid: 'furniture_tablelamp', slot: 'floor', x: 770, y: 400, on: 1, z: 2 },
        { id: 3, classTsid: 'furniture_rug', slot: 'rug', x: 750, y: 620, z: 3 },
        { id: 4, classTsid: 'hall_furniture_banner', slot: 'floor', x: 100, y: 620, z: 4 },
        { id: 5, classTsid: 'hall_furniture_bench', slot: 'floor', x: 1400, y: 620, z: 5 },
      ],
      nextId: 6,
      geo: 2,
      storage: {},
    };
    const copy = structuredClone(raw);
    const room = hallRoomDecor(raw);
    assert.deepEqual(raw, copy, 'the answer from the site is left as it came');
    const at = Object.fromEntries(room.placed.map((p) => [p.id, p.x]));
    const half = (c) => Math.ceil(furnitureSize(c).w / 2);
    assert.equal(at[1], hallDoorClearX(760, half('hall_furniture_table'), W), 'the table, off the middle door');
    assert.equal(at[2] - at[1], 10, 'the lamp on it went with it');
    assert.equal(at[3], 750, 'a rug lies on the floor in front: it covers no door');
    assert.ok(at[4] - half('hall_furniture_banner') >= 84 + 37.5 + DOOR_KEEP_CLEAR, 'the banner, off the left door');
    assert.ok(at[5] + half('hall_furniture_bench') <= 1416 - 37.5 - DOOR_KEEP_CLEAR, 'the bench, off the right door');
    assert.equal(hallClearOfDoors(room), 0, 'once moved, nothing moves again');
  });

  it('a decor from before today\'s wall segments (no geo) is spread onto the floor first, then kept off the doors', () => {
    // x 900 on the old 200 px segments lands about 679 today (home-decor.js fitPlacements): on the middle door.
    const room = hallRoomDecor({ placed: [{ id: 1, classTsid: 'hall_furniture_table', slot: 'floor', x: 900, y: 620, z: 1 }], nextId: 2, storage: {} });
    const table = room.placed[0];
    assert.equal(table.x, hallDoorClearX(table.x, Math.ceil(furnitureSize('hall_furniture_table').w / 2), W), `the table at ${table.x} is clear of the doors`);
    assert.ok(table.x < 750, 'beside the middle door, on its nearer side');
  });

  it('a fresh room\'s starter pieces stand clear of the doors', () => {
    const room = hallRoomDecor(null);
    for (const p of room.placed) assert.equal(hallDoorClearX(p.x, Math.ceil(furnitureSize(p.classTsid).w / 2), W), p.x, `${p.classTsid} at ${p.x}`);
  });

  it('dragging a piece onto a door shows it beside the door (the ghost is where it will stand)', () => {
    const s = normalizeHomeDecorState(hallRoomDecor({ placed: [], storage: { furniture_chair: 1 } }));
    const chair = placeFurniture(s, {}, 'furniture_chair', { x: 1000, plat: 'bookshelf' }).item;
    const drag = hallDragSnap(s, chair, { x: 760, y: platLineY('bookshelf') });
    assert.equal(drag.snap.x, hallDoorClearX(760, Math.ceil(furnitureSize('furniture_chair').w / 2), W));
    assert.notEqual(drag.snap.x, 760);
  });

  it('plain words, no em-dashes', () => {
    assert.equal(HALL_TEXT.leave, 'Leave');
    assert.equal(HALL_TEXT.leaveTip('Archimedes Acres'), 'Back out to Archimedes Acres');
    assert.equal(HALL_TEXT.streetVerb, 'Out to the hall street');
    assert.equal(HALL_TEXT.machineVerb, 'To the Machine Room');
    assert.equal(HALL_TEXT.roomVerb, 'Enter the Hall');
    assert.equal(LOT_WORDS.openStreet, 'Its members go in here, straight into the Hall Room.');
    for (const t of [HALL_TEXT.leaveTip('X'), HALL_TEXT.streetDoor, HALL_TEXT.streetDoorSub, HALL_TEXT.streetVerb, HALL_TEXT.streetTip, HALL_TEXT.roomDoorTip, LOT_WORDS.openStreet]) assert.doesNotMatch(t, /[—–]/, t);
  });
});

/* ------------------------------------------------------------------ */
/* The features, on the hall demo's stand-ins                          */
/* ------------------------------------------------------------------ */

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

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
  setHallFeatures(true);
});
after(() => {
  setHallDemo(null);
  resetHallSocial();
  resetGroupHallStreet();
  setHallFeatures(true);
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete globalThis[k];
    else globalThis[k] = v;
  }
});

/**
 * A solo page on the hall demo standing at `tsid`, with both hall features answering its questions (as
 * the feature host does: the hall gate's view of each), and the lot street's row for hall 692.
 */
function demoEngine(tsid, { owner = true } = {}) {
  const gatedF = hallGatedFeature(F);
  const gatedS = hallGatedFeature(S);
  const e = {
    mode: 'solo',
    streetTsid: tsid,
    PIXI: testPixi,
    entityLayer: new Display(),
    inv: {},
    pc: { currants: 0 },
    player: { x: 0, y: 0 },
    scenes: [],
    trips: [],
    travels: [],
    doors: [],
    targets: [],
    toasts: [],
    setData() {},
    toast(t) { e.toasts.push(t); },
    pushActivity() {},
    playSound() {},
    snapCamera() {},
    query(hook, ...args) {
      if (hook === 'groupHallOwner') return owner && args[0] === JOB ? { owned: true, group: { id: 1, name: 'Zebra Club' } } : null;
      if (hook === 'doorEnter') { e.doors.push(args[0]?.door?.id); return true; }
      if (hook === 'groupHallLotSpot') return args[0] === JOB ? { x: 3250, y: 914 } : null;
      for (const f of [gatedF, gatedS]) {
        if (typeof f[hook] !== 'function') continue;
        const v = f[hook](...args);
        if (v != null) return v;
      }
      return null;
    },
    enterScene(scene) { e.scenes.push(scene); e.streetTsid = scene.tsid; e.targets = []; e.player.x = scene.spawn.x; },
    register(t) { e.targets.push(t); return t; },
    async enter(tsid, opts) { e.trips.push({ tsid, ...opts }); e.streetTsid = tsid; e.player.x = opts?.spawnX ?? 0; e.player.y = opts?.spawnY ?? 0; return true; },
    travel(tsid, opts) { e.travels.push({ tsid, ...opts }); return true; },
  };
  return e;
}
const streetDoor = (id) => ({ classId: 'street_door', featureId: 'doors', door: { id } });
const target = (e, classId) => e.targets.find((t) => t.classId === classId);
const trip = ({ spawnX, spawnY, tsid }) => ({ tsid, spawnX, spawnY });

describe('hallobby: the founder\'s walk, every door both ways (the hall demo, Node)', () => {
  beforeEach(() => {
    resetHallSocial();
    resetGroupHallStreet();
    setHallDemo('?halldemo=built');
  });

  it('lot -> room (left door) -> hall street -> room (right door) -> machine room -> room (middle door) -> lot', async () => {
    const e = demoEngine(HALL.lot);

    // 1. The lot building's Enter (street-jobs-feature openLot calls enterHall): into the Hall Room by its left door.
    assert.equal(enterHall(e, JOB), true);
    await wait();
    assert.equal(e.travels.length, 0, 'not the hall street: straight into the hall');
    assert.equal(e.scenes.length, 1, `no room: ${e.toasts.join(' / ')}`);
    const scene = e.scenes[0];
    assert.equal(scene.tsid, ROOM);
    assert.deepEqual(scene.returnTo, { tsid: HALL.lot, x: HALL.lotOut.x, y: HALL.lotOut.y }, 'the way back is the way in, the lot');
    const lotDoor = target(e, 'group_hall_lot_door');
    const exit = target(e, 'group_hall_room_exit');
    const machineDoor = target(e, 'group_hall_machine_door');
    assert.ok(lotDoor && exit && machineDoor, e.targets.map((t) => t.classId).join(','));
    assert.equal(lotDoor.sprite.x, W - exit.sprite.x, 'the left door mirrors the right one');
    assert.ok(lotDoor.sprite.scale.x < 0, 'its art flipped onto the left end wall');
    assert.equal(lotDoor.sprite.texture, exit.sprite.texture, 'the same door art');
    assert.equal(machineDoor.sprite.x, 750, 'the machine room door in the middle');
    assert.equal(scene.spawn.x, lotDoor.sprite.x + HALL_ROOM.inFront, 'in by the left door');
    assert.deepEqual(F.verbsFor(lotDoor, e).map((v) => [v.id, v.label, v.tooltip]), [['hall_room_lot', 'Leave', 'Back out to Archimedes Acres']]);
    assert.deepEqual(F.verbsFor(exit, e).map((v) => [v.id, v.label]), [['hall_room_leave', 'Out to the hall street']]);
    assert.deepEqual([lotDoor.label, lotDoor.subtitle, exit.label], ['Leave', 'Back out to Archimedes Acres', 'The hall street']);

    // 2. The right door: out to the hall street, in front of the hall building.
    assert.equal(F.runVerb(exit, 'hall_room_leave', e), true);
    await wait();
    assert.deepEqual(trip(e.trips.at(-1)), { tsid: FRONT.tsid, spawnX: FRONT.x, spawnY: FRONT.y });

    // 3. The hall building's door: back into the Hall Room by its right door.
    assert.deepEqual(F.verbOverride(streetDoor(HALL_ROOM_DOOR_ID), e).map((v) => v.label), ['Enter the Hall']);
    assert.equal(F.runVerbOverride(streetDoor(HALL_ROOM_DOOR_ID), 'enter', e), true);
    await wait();
    assert.equal(e.scenes.length, 2);
    assert.equal(e.scenes[1].spawn.x, target(e, 'group_hall_room_exit').sprite.x - HALL_ROOM.inFront, 'in by the right door');

    // 4. The middle door: the machine room, in front of its arch.
    assert.equal(F.runVerb(target(e, 'group_hall_machine_door'), 'hall_room_machine', e), true);
    await wait();
    assert.deepEqual(trip(e.trips.at(-1)), { tsid: MACHINE, spawnX: ARCH_RETURN.x, spawnY: ARCH_RETURN.y });

    // 5. The arch's Exit: back in by the middle door.
    assert.equal(F.runVerbOverride(streetDoor(ARCH_DOOR_ID), 'enter', e), true);
    await wait();
    assert.equal(e.scenes.length, 3);
    assert.equal(e.scenes[2].spawn.x, 750 + HALL_ROOM.inFront, 'beside the middle door');
    assert.deepEqual(e.doors, [], 'the arch\'s own street route was not taken');

    // 6. The left door: Leave, back out to the lot street, and stood in front of the lot once it is placed.
    assert.equal(F.runVerb(target(e, 'group_hall_lot_door'), 'hall_room_lot', e), true);
    await wait();
    assert.deepEqual(trip(e.trips.at(-1)), LOT);
    S.onStreetEnter({ tsid: HALL.lot }, e);
    S.onTick(16, 0, e);
    assert.deepEqual([e.player.x, e.player.y], [3250, 914], 'in front of the lot building');
    assert.equal(e.travels.length, 0, 'the hall street\'s signpost route was never used');
  });

  it('a double click on the lot building goes in once', async () => {
    const e = demoEngine(HALL.lot);
    enterHall(e, JOB);
    enterHall(e, JOB);
    await wait();
    assert.equal(e.scenes.length, 1);
  });

  it('Go to my hall (/hall, the Home window) lands in the Hall Room by its left door', async () => {
    const e = demoEngine('GA9TDDTB6FD27TA');
    assert.equal(F.hallGo(e), true, e.toasts.join(' / '));
    await wait();
    assert.equal(e.scenes[0]?.tsid, ROOM, e.toasts.join(' / '));
    assert.equal(e.scenes[0].spawn.x, 84 + HALL_ROOM.inFront);
    const e2 = demoEngine('GA9TDDTB6FD27TA');
    assert.equal(F.hallPlaceGo(JOB, e2), true);
    await wait();
    assert.equal(e2.scenes[0]?.tsid, ROOM);
  });

  it('decorating: a piece placed on a door stands beside it, on the site too', async () => {
    const e = demoEngine(HALL.lot);
    enterHall(e, JOB);
    await wait();
    e.inv.furniture_chair = 1;
    e.player.x = 750;
    assert.equal(await hallSocialApi(e).place('furniture_chair'), true, e.toasts.join(' / '));
    const chair = hallSocialState().room.placed.find((p) => p.classTsid === 'furniture_chair' && p.id >= 9);
    assert.ok(chair, 'placed');
    assert.equal(chair.x, hallDoorClearX(750, Math.ceil(furnitureSize('furniture_chair').w / 2), W));
  });
});

describe('hallobby: who may go in is unchanged', () => {
  beforeEach(() => {
    resetHallSocial();
    resetGroupHallStreet();
  });

  it('someone outside the group is refused at the lot building, with the words as before', async () => {
    setHallDemo('?halldemo=built&hallrole=outsider');
    const e = demoEngine(HALL.lot);
    assert.equal(enterHall(e, JOB), false);
    await wait();
    assert.equal(e.scenes.length, 0);
    assert.equal(e.travels.length, 0);
    assert.match(e.toasts.join(' '), /The location is the property of Zebra Club, and you are not a member\./);
  });

  it('during an open house a visitor goes in from the lot, and from the open house\'s card (go there)', async () => {
    setHallDemo('?halldemo=built&hallrole=visitor');
    const e = demoEngine(HALL.lot);
    F.onStreetEnter({ tsid: HALL.lot }, e); // the demo's open house, as the server tells a new socket
    assert.equal(enterHall(e, JOB), true, e.toasts.join(' / '));
    await wait();
    assert.equal(e.scenes[0]?.tsid, ROOM, e.toasts.join(' / '));
    const far = demoEngine('GA9TDDTB6FD27TA');
    F.onStreetEnter({ tsid: 'GA9TDDTB6FD27TA' }, far);
    assert.equal(hallSocialApi(far).go(JOB), true, far.toasts.join(' / '));
    await wait();
    assert.equal(far.scenes[0]?.tsid, ROOM, far.toasts.join(' / '));
    assert.equal(far.scenes[0].spawn.x, 84 + HALL_ROOM.inFront);
  });

  it('with the hall work off, the lot goes to the hall street as before (the Hall Room is gated)', async () => {
    setHallDemo('?halldemo=built');
    setHallFeatures(false);
    try {
      const e = demoEngine(HALL.lot);
      assert.equal(hallGatedFeature(F).hallRoomEnter, undefined);
      enterHall(e, JOB);
      await wait();
      assert.equal(e.scenes.length, 0);
    } finally {
      setHallFeatures(true);
    }
  });

  it('a hall with no Hall Room: the lot goes to its street by the signpost', async () => {
    setHallDemo('?halldemo=built');
    const e = demoEngine(HALL.lot);
    assert.equal(F.hallRoomEnter('99999', e), null);
    const solo = { ...demoEngine(HALL.lot), mode: 'solo' };
    setHallDemo(null);
    assert.equal(F.hallRoomEnter(JOB, solo), null, 'solo with no demo: the halls are online');
  });
});

describe('hallobby: the solo hall demo', () => {
  beforeEach(() => {
    resetHallSocial();
    resetGroupHallStreet();
  });

  it('hallstart=lot and room start at the lot; street and machine where they did', () => {
    assert.deepEqual(HALL_DEMO_SPOTS.lot, { tsid: HALL.lot, x: 3250, y: 914 });
    assert.deepEqual(HALL_DEMO_SPOTS.room, HALL_DEMO_SPOTS.lot, 'the room is gone into from the lot');
    assert.equal(HALL_DEMO_SPOTS.street.tsid, HALL.tsid);
    assert.equal(HALL_DEMO_SPOTS.machine.tsid, MACHINE);
    for (const start of ['lot', 'room', 'street', 'machine']) assert.equal(setHallDemo(`?halldemo=built&hallstart=${start}`).at, HALL_DEMO_SPOTS[start], start);
  });

  it('hallstart=room: on the lot street the demo goes in through the lot building, by the left door', async () => {
    setHallDemo('?halldemo=built&hallstart=room');
    assert.equal(hallDemo().start, 'room');
    const e = demoEngine(HALL.lot);
    F.onTick(16, 0, e);
    await wait();
    assert.equal(e.scenes[0]?.tsid, ROOM, e.toasts.join(' / '));
    assert.equal(e.scenes[0].spawn.x, 84 + HALL_ROOM.inFront);
  });
});

/* ------------------------------------------------------------------ */
/* Lane halldoorsign                                                   */
/* ------------------------------------------------------------------ */

/** The avatar's depth in the entity layer (game.js makePlayer: body.zIndex 50). */
const AVATAR_Z = 50;
const GROUND_Y = 620; // the Hall Room's walk line (homes-feature GROUND_Y, INTERIOR.floorY)

describe('halldoorsign: the machine room door is set into the back wall', () => {
  beforeEach(() => {
    resetHallSocial();
    resetGroupHallStreet();
    setHallDemo('?halldemo=built');
  });

  it('its foot is the back wall\'s base: the bookshelf plat, where a house\'s own Doors stand, 65 px behind the walk line', () => {
    assert.equal(hallMachineDoorY(GROUND_Y), platLineY('bookshelf'));
    assert.equal(hallMachineDoorY(GROUND_Y), GROUND_Y - 65);
  });

  it('drawn there, behind the furniture and the avatars, its sign on the wall over it; you still come back in on the walk line in front of it', async () => {
    const e = demoEngine(HALL.lot);
    assert.equal(enterHall(e, JOB), true);
    await wait();
    const scene = e.scenes[0];
    assert.equal(scene.spawn.y, GROUND_Y, 'the room\'s walk line');
    const door = target(e, 'group_hall_machine_door').sprite;
    assert.equal(door.y, hallMachineDoorY(scene.spawn.y), 'its foot on the wall\'s base, not down in the walk');
    assert.equal(door.x, 750);
    assert.equal(door.height, HALL_MACHINE_DOOR.h);
    const sign = e.entityLayer.children.find((c) => c.label === 'group-hall-machine-sign');
    assert.equal(sign.y, door.y - HALL_MACHINE_DOOR.h - HALL_MACHINE_DOOR.sign.gap, 'the sign on the wall over the door');
    assert.ok(sign.y - HALL_MACHINE_DOOR.sign.h > 255, 'under the wall\'s top (INTERIOR.wallTop)');
    const furniture = e.entityLayer.children.filter((c) => /^home-furniture/.test(c.label || ''));
    assert.equal(furniture.length, 2, 'the room\'s back and front furniture holders');
    for (const layer of furniture) assert.ok(door.zIndex < layer.zIndex && sign.zIndex < layer.zIndex, `behind ${layer.label}`);
    assert.ok(door.zIndex < AVATAR_Z && sign.zIndex < AVATAR_Z, 'behind the avatars');
    // Back from the machine room: on the walk line, in front of the door.
    F.runVerb(target(e, 'group_hall_machine_door'), 'hall_room_machine', e);
    await wait();
    F.runVerbOverride(streetDoor(ARCH_DOOR_ID), 'enter', e);
    await wait();
    const back = e.scenes.at(-1);
    assert.deepEqual([back.spawn.x, back.spawn.y], [750 + HALL_ROOM.inFront, GROUND_Y]);
  });

  it('furniture is still kept off it: its footprint on the floor is its width, as before', () => {
    const [, mid] = hallRoomDoors(W);
    assert.deepEqual(mid, { id: 'machine', x: 750, w: HALL_MACHINE_DOOR.w });
  });
});

describe('halldoorsign: the hall building says Group Hall on the hall street', () => {
  const sha = (file) => createHash('sha256').update(readFileSync(new URL(`../${file}`, import.meta.url))).digest('hex');
  const prov = JSON.parse(readFileSync(new URL('../tools/provenance/made-sprites.json', import.meta.url), 'utf8')).sprites.hall_hut_group_hall;
  const hallStreet = () => JSON.parse(readFileSync(new URL(`../public/assets/streets/${HALL.tsid}.json`, import.meta.url), 'utf8'));
  const hutOf = (street) => street.layers.flatMap((l) => l.decos || []).find((d) => d.id === 'deco_group_hall_hut');
  /** What a player reads on the street: its name, and each door's hover title, subtitle and verbs. */
  const words = (street, e) => [
    street.label,
    ...street.doors.flatMap((d) => [doorTooltip(d), doorSubtitle(d), ...(F.verbOverride({ classId: 'street_door', featureId: 'doors', door: d }, e) || []).flatMap((v) => [v.label, v.tooltip])]),
  ].filter(Boolean);

  beforeEach(() => {
    resetHallSocial();
    resetGroupHallStreet();
  });

  it('the hut\'s own art with GROUP HALL on its board: CC0 provenance, current hashes, the cut its builder makes', () => {
    assert.equal(prov.licence, 'own-work-CC0');
    assert.equal(prov.experiment, true, 'off the Made for Groddle section until Austin keeps it');
    assert.ok(prov.inputs.every((i) => /^deco:community_machine_room_ext /.test(i)), 'Tiny Speck\'s hut is the only input');
    assert.equal(`public/${HALL_HUT_ART.src}`, prov.file);
    assert.equal(`public/${HALL_HUT_ART.card}`, prov.file1);
    assert.equal(sha(prov.file), prov.sha256);
    assert.equal(sha(prov.file1), prov.sha256_1);
    let python = true;
    try {
      execFileSync('python3', ['-I', '-c', 'import numpy, PIL'], { stdio: 'pipe' });
    } catch {
      python = false;
    }
    if (python) execFileSync('python3', ['-I', 'tools/hall-hut-sign/build.py', '--check'], { cwd: new URL('..', import.meta.url), stdio: 'pipe' });
  });

  it('a hut on a street of its own keeps Tiny Speck\'s board; only a hall street\'s hut is swapped', () => {
    const street = { layers: [{ name: 'middleground', decos: [{ id: 'deco_other', sprite: 'community_machine_room_ext' }] }] };
    hallHutAsHall(street);
    assert.equal(street.layers[0].decos[0].src, undefined);
  });

  for (const [stage, level] of [['built', 0], ['build', 0], ['garden', 0], ['clubhouse', 1], ['mining', 1], ['mansion', 2]]) {
    it(`?halldemo=${stage}: the hall building (level ${level}) shows no Community Machine Room words`, () => {
      setHallDemo(`?halldemo=${stage}`);
      const e = demoEngine(HALL.tsid);
      const street = hallStreet();
      S.prepareStreet(street, e);
      F.prepareStreet(street, e);
      assert.equal(street.label, 'Zebra Club\'s Group Hall');
      const hut = hutOf(street);
      const door = street.doors.find((d) => d.id === HALL_ROOM_DOOR_ID);
      if (level === 0) {
        assert.equal(hut?.src, HALL_HUT_ART.src, 'the hut with GROUP HALL on its board');
        assert.equal(hut.sprite, 'community_machine_room_ext', 'drawn at the hut\'s place and size');
        assert.deepEqual([hut.w, hut.h], [556, 393]);
      } else {
        assert.equal(hut, undefined, 'the hut has given way to the building');
        assert.equal(door.src, hallOwnBuildings(JOB)[level].src, 'the region\'s own building, its boards blank for the group\'s name');
      }
      for (const t of words(street, e)) assert.doesNotMatch(t, /Community Machine Room/, t);
      assert.equal(doorTooltip(door), HALL_TEXT.roomDoor);
    });
  }

  it('with the hall work off the hut is the live v0.90.0 hut (its door shut, Tiny Speck\'s board)', () => {
    setHallDemo('?halldemo=built');
    setHallFeatures(false);
    try {
      const street = hallStreet();
      S.prepareStreet(street, demoEngine(HALL.tsid));
      assert.equal(hutOf(street).src, undefined);
    } finally {
      setHallFeatures(true);
    }
  });

  it('the machine room itself keeps its name: its street, its sign in the Hall Room, the middle door\'s words', () => {
    assert.equal(HALL_TEXT.machineDoor, 'Community Machine Room');
    assert.equal(HALL_MACHINE_DOOR.sign.art, 'assets/decos/groddle/sign_community_machine_room.webp');
    assert.equal(HALL_TEXT.machineVerb, 'To the Machine Room');
  });

  it('the Home window\'s hall card and the Go to my hall chooser show the hut as the hall street draws it', () => {
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.ok(game.includes(`img.src = '${HALL_HUT_ART.card}'`));
    const feature = readFileSync(new URL('../public/js/features/group-hall-social-feature.js', import.meta.url), 'utf8');
    assert.ok(feature.includes('icon: HALL_HUT_ART.card'));
    assert.ok(!/community_machine_room_ext\.(png|webp)/.test(feature), 'no picture of the old board');
  });
});
