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
 * Lane hallenddoors (Austin 2026-12-11: "The door exiting the hall needs set back on the wall."): both end
 * doors stand in their end walls' side walls, their feet on the side walls' floor line (the hall look's side
 * walls are narrower and steeper than a house's, so the house's spot left them out on the floor).
 *
 * Lane hallseats (Austin 2026-12-11: "Move cabinet back to the wall."): the group cabinet stands against the
 * back wall as a house's Cabinet does (its bookshelf plat), behind the furniture and the avatars, used from
 * the walk line in front of it. Sitting in the room: tests/hall-seats-hallseats.test.js.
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
  HALL_CABINET,
  HALL_END_DOOR,
  HALL_MACHINE_DOOR,
  HALL_ROOM,
  HALL_TEXT,
  hallCabinetY,
  hallClearOfDoors,
  hallDoorClearX,
  hallDragSnap,
  hallMachineDoorX,
  hallMachineDoorY,
  hallRoomDecor,
  hallRoomDoors,
  hallRoomSpawnX,
  hallRoomTsid,
} from '../public/js/group-hall-social.js?v=d5d84a59';
import { HALL_TEXT as LOT_WORDS } from '../public/js/street-jobs-mp.js?v=40c13afe';
import { HALL_ROOM_DOOR_ID, hallRoomTsid as machineRoomTsid } from '../public/js/group-hall-room.js?v=eec41a69';
import { hallGatedFeature, setHallFeatures } from '../public/js/group-hall-lot.js?v=bf0ae0dc';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=7f9e97a5';
<<<<<<< HEAD
import { furnitureSize, normalizeHomeDecorState, pieceArt, placeFurniture, platLineY, restY, standingSets } from '../public/js/home-decor.js?v=8a01453a';
import { HALL_DEMO_SPOTS, hallDemo, setHallDemo } from '../public/js/hall-demo.js?v=a96e1f0b';
import { DEMO_DECOR, groupHallSocialFeature as F, hallSocialApi, hallSocialState, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=8c829bca';
import { enterHall, groupHallStreetFeature as S, resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=aa939473';
=======
import { furnitureSize, normalizeHomeDecorState, placeFurniture, platLineY } from '../public/js/home-decor.js?v=3d770027';
import { HALL_DEMO_SPOTS, hallDemo, setHallDemo } from '../public/js/hall-demo.js?v=7e4baaaa';
import { groupHallSocialFeature as F, hallSocialApi, hallSocialState, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=4e36d437';
import { enterHall, groupHallStreetFeature as S, resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=cf76fd1a';
>>>>>>> shelflines
import { HALL_END_DOOR_SPEC, HALL_SIDE_WALL, HOUSE_END_DOOR_ART, hallEndDoorAt, hallEndWalls, hallSideWallFloorDy } from '../public/js/group-hall-style.js?v=8a0d9243';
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
  it('left end, middle, right end: the end doors are the house door in the hall\'s side walls (54 px in, 57 wide), the middle the machine room\'s', () => {
    assert.deepEqual(hallRoomDoors(W), [
      { id: 'lot', x: HALL_END_DOOR.fromEnd, w: HALL_END_DOOR.w },
      { id: 'machine', x: 750, w: HALL_MACHINE_DOOR.w },
      { id: 'street', x: W - HALL_END_DOOR.fromEnd, w: HALL_END_DOOR.w },
    ]);
    // Lane hallenddoors: the house's door (door_pos, 84 px in, 75 x 236) narrowed to the hall's side wall.
    assert.deepEqual([HALL_END_DOOR.fromEnd, HALL_END_DOOR.w, HALL_END_DOOR.h], [54, 57, 236], 'in the side wall, as homes-feature hallRoomScene draws it');
    assert.equal(hallMachineDoorX(1800), 900, 'the middle of a wider room');
    // The cabinet (x 360, 142 wide) sits between the left door and the middle one, clear of both.
    const [lot, mid] = hallRoomDoors(W);
    assert.ok(HALL_ROOM.cabinetX - 71 > lot.x + lot.w / 2 && HALL_ROOM.cabinetX + 71 < mid.x - mid.w / 2);
  });

  it('you come in in front of the door you came through', () => {
    assert.equal(hallRoomSpawnX('lot', { doorX: 1446, leftDoorX: 54, width: W }), 54 + HALL_ROOM.inFront);
    assert.equal(hallRoomSpawnX('street', { doorX: 1446, leftDoorX: 54, width: W }), 1446 - HALL_ROOM.inFront);
    assert.equal(hallRoomSpawnX('machine', { doorX: 1446, width: W }), 750 + HALL_ROOM.inFront);
    assert.equal(hallRoomSpawnX('lot', { width: W }), 134, 'the left door mirrors the right one\'s spec');
    assert.equal(hallRoomSpawnX('lot', { doorX: 1416, width: W }), 164, 'no left spec: the right one mirrored');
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
    const [lotDoor, , streetDoor] = hallRoomDoors(W);
    assert.ok(at[4] - half('hall_furniture_banner') >= lotDoor.x + lotDoor.w / 2 + DOOR_KEEP_CLEAR, 'the banner, off the left door');
    assert.ok(at[5] + half('hall_furniture_bench') <= streetDoor.x - streetDoor.w / 2 - DOOR_KEEP_CLEAR, 'the bench, off the right door');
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
    assert.equal(e.scenes[0].spawn.x, HALL_END_DOOR.fromEnd + HALL_ROOM.inFront);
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
    assert.equal(far.scenes[0].spawn.x, HALL_END_DOOR.fromEnd + HALL_ROOM.inFront);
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
    assert.equal(e.scenes[0].spawn.x, HALL_END_DOOR.fromEnd + HALL_ROOM.inFront);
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
    assert.equal(door.y, hallMachineDoorY(scene.spawn.y) + HALL_MACHINE_DOOR.sink, 'its foot on the wall\'s base (sunk over the floor\'s edge), not down in the walk');
    assert.ok(HALL_MACHINE_DOOR.sink > 0 && HALL_MACHINE_DOOR.sink < 20, 'a threshold, not out on the floor');
    assert.equal(door.x, 750);
    assert.equal(door.height, HALL_MACHINE_DOOR.h);
    const sign = e.entityLayer.children.find((c) => c.label === 'group-hall-machine-sign');
    assert.equal(sign.y, door.y - HALL_MACHINE_DOOR.sink - HALL_MACHINE_DOOR.h - HALL_MACHINE_DOOR.sign.gap, 'the sign on the wall over the door');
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

/* ------------------------------------------------------------------ */
/* Lane hallenddoors                                                   */
/* ------------------------------------------------------------------ */

/**
 * A drawn end door's foot, in room px from its own end of the room (`d`) and under the walk line (`dy`): its
 * outer corner (the art's bottom, toward the room's end) and its inner one (the hinge jamb, the art's foot
 * `rise` px higher), as the door art (HOUSE_END_DOOR_ART) is drawn bottom-centre at its sprite's width.
 */
function endDoorFoot(sprite, side, width = W) {
  const A = HOUSE_END_DOOR_ART;
  const w = Math.abs(sprite.width);
  const k = w / A.w;
  const fromEnd = side === 'left' ? sprite.x : width - sprite.x;
  return {
    outer: { d: fromEnd - w / 2, dy: sprite.y - GROUND_Y },
    inner: { d: fromEnd + w / 2 - A.inner * k, dy: sprite.y - GROUND_Y - A.rise },
  };
}

describe('hallenddoors: the end doors stand in their side walls', () => {
  beforeEach(() => {
    resetHallSocial();
    resetGroupHallStreet();
    setHallDemo('?halldemo=built');
  });

  it('the side wall and the door art are the ones measured (re-measure HALL_SIDE_WALL if the art is cut again)', () => {
    const sha = (p) => createHash('sha256').update(readFileSync(new URL(`../public/${p}`, import.meta.url))).digest('hex');
    assert.equal(sha('assets/homes/hall/hall_room_wall_0@2x.webp'), 'f7d4595ec6001a95cf7273ee4e362e4a1aa9f65b9c8501f534db6cc67d4fb141');
    assert.equal(sha('assets/homes/hall/hall_room_wall_9@2x.webp'), '91a9c76690cb2251640b07609e686a417ed9b354a45b96da51eea45a26450996');
    assert.equal(sha('assets/homes/wallpaper/door_asset_entry_basic@2x.webp'), '99672545b5372bbfe28e982dbdb8523b94d34e0b99e0c10ba5d6687ad8deb4d3');
    // The side wall turns in over 83 px (a house's over 133), from 32 px under the walk line at the end to 57 over it at the corner post.
    assert.deepEqual({ ...HALL_SIDE_WALL }, { frame: 17, corner: 83, floorAtEnd: 32, slope: 1.03 });
    assert.ok(Math.abs(hallSideWallFloorDy(86) - -57) < 1);
  });

  it('the door is the house door narrowed to the side wall\'s slope: its foot runs along the wall\'s floor line', () => {
    const S = HALL_END_DOOR_SPEC;
    assert.deepEqual([S.w, S.h, S.fromEnd, S.footDy], [57, 236, 54, 6]);
    // The art's own foot rise over its narrowed width is the side wall's slope.
    const run = (HOUSE_END_DOOR_ART.w - HOUSE_END_DOOR_ART.inner) * (S.w / HOUSE_END_DOOR_ART.w);
    assert.ok(Math.abs(HOUSE_END_DOOR_ART.rise / run - HALL_SIDE_WALL.slope) < 0.02, `foot slope ${HOUSE_END_DOOR_ART.rise / run}`);
  });

  for (const side of ['right', 'left']) {
    it(`the ${side} door as drawn: its foot on its side wall's floor line, inside the wall's span (not out on the floor)`, async () => {
      const e = demoEngine(HALL.lot);
      assert.equal(enterHall(e, JOB), true);
      await wait();
      const scene = e.scenes[0];
      assert.equal(scene.spawn.y, GROUND_Y);
      const door = target(e, side === 'right' ? 'group_hall_room_exit' : 'group_hall_lot_door').sprite;
      assert.equal(Math.sign(door.scale.x || 1), side === 'left' ? -1 : 1, 'the left one mirrored');
      assert.equal(door.height, 236);
      const foot = endDoorFoot(door, side);
      for (const [name, p] of Object.entries(foot)) {
        const line = hallSideWallFloorDy(p.d);
        assert.ok(Math.abs(p.dy - line) <= 2, `${side} door's ${name} foot ${p.dy} px vs the side wall's floor ${line.toFixed(1)} at d ${p.d.toFixed(1)}`);
        assert.ok(p.d >= HALL_SIDE_WALL.frame && p.d <= HALL_SIDE_WALL.corner, `${side} door's ${name} edge at d ${p.d.toFixed(1)}: inside the side wall (${HALL_SIDE_WALL.frame}-${HALL_SIDE_WALL.corner})`);
      }
      // Before: the house's spot (84 px in, foot 18 px under the walk line) put its foot 40 to 70 px under the wall's.
      assert.ok(foot.outer.dy < 18 && door.y < GROUND_Y + 18, 'not where the house\'s spot left it');
      // Its top under the ceiling beam (the room's ceiling band ends 65 + 300 px over the wall's base, y 255).
      assert.ok(door.y - door.height > 255, `top ${door.y - door.height}`);
      // Drawn behind the furniture and the avatars, as a house's door is.
      assert.ok(door.zIndex < AVATAR_Z);
    });
  }

  it('tap the door itself; you come in on the walk line just inside each door, beyond the side wall\'s corner', async () => {
    const e = demoEngine(HALL.lot);
    assert.equal(enterHall(e, JOB), true);
    await wait();
    const left = target(e, 'group_hall_lot_door');
    const right = target(e, 'group_hall_room_exit');
    assert.equal(left.sprite.label, 'group-hall-lot-door');
    assert.ok(left.sprite && right.sprite, 'each door\'s target is its own sprite');
    const spawn = e.scenes[0].spawn.x;
    assert.equal(spawn, HALL_END_DOOR_SPEC.fromEnd + HALL_ROOM.inFront);
    assert.ok(spawn > HALL_SIDE_WALL.corner && spawn - left.sprite.x <= 100, `in by the left door (${spawn})`);
    assert.equal(hallRoomSpawnX('street', { doorX: right.sprite.x, leftDoorX: left.sprite.x, width: W }), W - spawn, 'and by the right one, its mirror');
  });

  it('furniture is kept off each door\'s footprint as drawn; an end papered with a house wallpaper keeps the house\'s door spot', () => {
    assert.deepEqual(hallRoomDoors(W).map((d) => [d.id, d.x, d.w]), [['lot', 54, 57], ['machine', 750, HALL_MACHINE_DOOR.w], ['street', 1446, 57]]);
    // A piece wanted on the door's footprint stands on the room's side of it.
    const half = 30;
    assert.equal(hallDoorClearX(60, half, W), Math.ceil(54 + 57 / 2 + DOOR_KEEP_CLEAR + half));
    assert.equal(hallDoorClearX(1440, half, W), Math.floor(1446 - 57 / 2 - DOOR_KEEP_CLEAR - half));
    // Papered ends: the house's own end piece and door (door_pos, 84 px in, 75 wide, foot 18 px under).
    const walls = Array(10).fill('hall_room');
    walls[9] = 'wallpaper_basic_paint';
    const papered = { walls };
    assert.deepEqual(hallEndWalls(papered), { left: 'hall_room', right: 'wallpaper_basic_paint' });
    assert.deepEqual(hallEndDoorAt('right', W, 'wallpaper_basic_paint'), { x: 1416, dy: 18, w: 75, h: 236, hall: false });
    assert.deepEqual(hallEndDoorAt('left', W, 'hall_room'), { x: 54, dy: 6, w: 57, h: 236, hall: true });
    assert.deepEqual(hallRoomDoors(W, papered).map((d) => [d.id, d.x, d.w]), [['lot', 54, 57], ['machine', 750, HALL_MACHINE_DOOR.w], ['street', 1416, 75]]);
    assert.equal(hallDoorClearX(1400, half, W, 'near', papered), Math.floor(1416 - 75 / 2 - DOOR_KEEP_CLEAR - half));
  });

  it('a house\'s own room is unchanged: its door keeps door_pos on its own (wider) side wall', () => {
    const homes = readFileSync(new URL('../public/js/features/homes-feature.js', import.meta.url), 'utf8');
    assert.match(homes, /const spec = scene\?\.background\?\.room\?\.door \|\| \{ piece: 'door_asset_entry_basic', x: interiorDoorX\(\), y: GROUND_Y \+ 18, w: 75, h: 236 \};/);
  });
});

/* ------------------------------------------------------------------ */
/* Lane hallseats                                                      */
/* ------------------------------------------------------------------ */

describe('hallseats: the group cabinet stands against the back wall', () => {
  beforeEach(() => {
    resetHallSocial();
    resetGroupHallStreet();
    setHallDemo('?halldemo=built');
  });

  const CAB = 'bag_furniture_cabinet';

  it('its foot is where a house\'s Cabinet stands: its bookshelf plat (65 px behind the walk line) less its art\'s foot', () => {
    assert.deepEqual(standingSets(CAB), ['bookshelf'], 'a Cabinet stands only against the wall');
    assert.equal(HALL_CABINET.cls, CAB);
    assert.equal(hallCabinetY(GROUND_Y), restY(CAB, 'bookshelf'), 'as homes-feature draws a placed Cabinet');
    assert.equal(hallCabinetY(GROUND_Y), GROUND_Y - 65 - pieceArt(CAB).foot);
    assert.ok(hallCabinetY(GROUND_Y) < GROUND_Y && hallCabinetY(GROUND_Y) > hallMachineDoorY(GROUND_Y), 'off the walk line, on the floor band by the wall\'s base');
  });

  it('drawn there behind the furniture and the avatars, tapped on itself, used from the walk line in front of it', async () => {
    const e = demoEngine(HALL.lot);
    assert.equal(enterHall(e, JOB), true);
    await wait();
    const t = target(e, 'group_hall_cabinet');
    const cab = t.sprite;
    assert.equal(cab.y, hallCabinetY(GROUND_Y), 'not on the walk line');
    assert.equal(cab.x, HALL_ROOM.cabinetX);
    assert.deepEqual([cab.width, cab.height], [pieceArt(CAB).w, pieceArt(CAB).h], 'its click box is its art');
    const furniture = e.entityLayer.children.filter((c) => /^home-furniture/.test(c.label || ''));
    assert.equal(furniture.length, 2);
    for (const layer of furniture) assert.ok(cab.zIndex < layer.zIndex, `behind ${layer.label}`);
    assert.ok(cab.zIndex < AVATAR_Z, 'behind the avatars');
    // In reach from the walk line in front of it (game.js interactDistance: feet to the art's box).
    const bottom = cab.y;
    assert.ok(GROUND_Y - bottom <= 60, `${GROUND_Y - bottom} px from your feet, nearer than the machine door's foot`);
    assert.ok(GROUND_Y - bottom < GROUND_Y - hallMachineDoorY(GROUND_Y));
    e.player.x = HALL_ROOM.cabinetX;
    assert.equal(F.verbsFor(t, e)[0].id, 'hall_cabinet_open');
  });

  it('nothing new overlaps it: clear of the left door, and of the starter pieces and the demo\'s rooms by the wall', async () => {
    const half = Math.ceil(pieceArt(CAB).w / 2);
    const [lot] = hallRoomDoors(W);
    assert.ok(HALL_ROOM.cabinetX - half > lot.x + lot.w / 2 + DOOR_KEEP_CLEAR, 'right of the left door');
    // What stands by the wall with it (the back two plats); a piece on the front plat stands before it, drawn in front.
    const back = (decor) => decor.placed.filter((p) => p.plat === 'bookshelf' || p.plat === 'chair');
    const e = demoEngine(HALL.lot);
    assert.equal(enterHall(e, JOB), true);
    await wait();
    const demoRoom = hallSocialState().room;
    assert.ok(demoRoom?.placed?.length > 5, 'the hall demo\'s room, decorated before');
    for (const decor of [hallRoomDecor(null), demoRoom, hallRoomDecor({ ...DEMO_DECOR })]) {
      for (const p of back(decor)) {
        const w = furnitureSize(p.classTsid).w / 2;
        assert.ok(p.x - w >= HALL_ROOM.cabinetX + half || p.x + w <= HALL_ROOM.cabinetX - half, `${p.classTsid} at ${p.x} by the wall stands clear of the cabinet`);
      }
    }
  });
});
