/**
 * I415 (Austin 2026-12-11, reports #1129 and #1179): a group hall is entered through its Hall Room, not
 * its machine room. The hall building's door on the hall street says "Enter the Hall" and leads into the
 * Hall Room (HALLCLUB_<job>); the Hall Room's front door ("Leave") goes back out to the hall street in
 * front of the building; its own door ("To the Machine Room", the hut's door art under the room's sign)
 * leads into the Community Machine Room, whose Exit comes back into the Hall Room (the way you came),
 * or out to the hall street when the room cannot be had. Who may go in is unchanged: members, or anyone
 * during an open house (mayEnterHall); a reload in the Hall Room still starts at the hall's lot (#1168).
 *
 * - pure: which doors lead into the room, where you stand coming in, the spot in front of the building
 *   for every hall (at every building level), the machine room door's place in the room;
 * - the feature in Node on the solo hall demo's stand-ins (js/hall-demo.js) with the real room drawing
 *   (tests/fake-scene.js): the founder's walk street -> room -> machine room -> room -> street, an
 *   outsider refused, a visitor in during an open house, the reload, and the hall gate.
 *
 * Lane hallobby (Austin 2026-12-11) made the Hall Room the hall's lobby: the lot building's Enter leads
 * into it by a left door (whose Leave goes back to the lot), the front door is its right door ("Out to
 * the hall street"), and the machine room door is in the middle. tests/hall-lobby-hallobby.test.js walks
 * that; the checks here follow the doors to their new places.
 *
 * Run: systemd-run --user --scope -q -p MemoryMax=6G -- node --test tests/hall-entry-i415.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';

import { Display, chain, fakePixi } from './fake-scene.js';
import {
  ARCH_DOOR_ID,
  ARCH_RETURN,
  HALL_MACHINE_DOOR,
  HALL_ROOM,
  hallCabinetX,
  HALL_TEXT,
  hallFrontSpot,
  hallMachineDoorX,
  hallRoomDoor,
  hallRoomSpawnX,
  hallRoomTsid,
} from '../public/js/group-hall-social.js?v=dcb29809';
import { HALL_ROOM_DOOR_ID, hallRoomTsid as machineRoomTsid } from '../public/js/group-hall-room.js?v=055802d9';
import { OPEN_HALL_STREETS, hallGatedFeature, setHallFeatures } from '../public/js/group-hall-lot.js?v=25fd8b34';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=f386afed';
import { hallStreetAt } from '../public/js/group-hall-upgrades.js?v=d44ae95e';
import { setHallDemo } from '../public/js/hall-demo.js?v=925f08d0';
import { groupHallSocialFeature as F, hallSocialApi, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=dfbe229a';
import { groupHallStreetFeature } from '../public/js/features/group-hall-street-feature.js?v=74891962';
import { sceneLocationRecord } from '../public/js/scene-reload.js?v=0ee7081b';

const streetJson = (tsid) => JSON.parse(readFileSync(new URL(`../public/assets/streets/${tsid}.json`, import.meta.url), 'utf8'));
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const JOB = '692';
const HALL = HALL_STREET_JOBS[JOB];
const MACHINE = machineRoomTsid(JOB);
const ROOM = hallRoomTsid(JOB);

describe('I415: the way in (pure)', () => {
  it('the hall building\'s door and the machine room\'s arched door lead into the Hall Room, for every open hall', () => {
    for (const job of OPEN_HALL_STREETS) {
      const hall = HALL_STREET_JOBS[job];
      assert.deepEqual(hallRoomDoor(hall.tsid, HALL_ROOM_DOOR_ID), { job, from: 'street' }, `hall ${job}'s building door`);
      assert.deepEqual(hallRoomDoor(`L${hall.tsid.slice(1)}`, HALL_ROOM_DOOR_ID), { job, from: 'street' }, 'its L id too');
      assert.deepEqual(hallRoomDoor(machineRoomTsid(job), ARCH_DOOR_ID), { job, from: 'machine' }, `hall ${job}'s machine room exit`);
      assert.equal(hallRoomDoor(hall.tsid, ARCH_DOOR_ID), null, 'the arch id on the street is no way in');
      assert.equal(hallRoomDoor(machineRoomTsid(job), HALL_ROOM_DOOR_ID), null);
      assert.equal(hallRoomDoor(hall.tsid, 'door_other'), null);
    }
    assert.equal(hallRoomDoor('GCR101Q98A12EHH', 'door_group_hall_room_exit'), null, 'the public Meadow machine room is no hall');
    assert.equal(hallRoomDoor(HALL.lot, HALL_ROOM_DOOR_ID), null, 'nor the lot street');
    // A hall with a street but no Hall Room (not in OPEN_HALL_STREETS) keeps its door's own way.
    for (const job of Object.keys(HALL_STREET_JOBS).filter((j) => !OPEN_HALL_STREETS.includes(j))) {
      assert.equal(hallRoomDoor(HALL_STREET_JOBS[job].tsid, HALL_ROOM_DOOR_ID), null, `hall ${job}`);
    }
  });

  it('you come in in front of the door you came through', () => {
    assert.equal(hallRoomSpawnX('street', { doorX: 1416, width: 1500 }), 1416 - HALL_ROOM.inFront);
    assert.equal(hallRoomSpawnX('machine', { doorX: 1416, width: 1500 }), hallMachineDoorX(1500) + HALL_ROOM.inFront);
    assert.equal(hallRoomSpawnX('street', { doorX: 30, width: 1500 }), 60, 'kept inside the room');
  });

  it('the spot in front of the building: every hall\'s machine room way out, on the hall street by the door, at every level', () => {
    for (const job of Object.keys(HALL_STREET_JOBS)) {
      const hall = HALL_STREET_JOBS[job];
      const front = hallFrontSpot(streetJson(machineRoomTsid(job)));
      assert.equal(front?.tsid, hall.tsid, `hall ${job}`);
      const street = streetJson(hall.tsid);
      const door = street.doors.find((d) => d.id === HALL_ROOM_DOOR_ID);
      assert.ok(Math.abs(front.x - door.x) <= 60 && Math.abs(front.y - door.y) <= 40, `hall ${job}: the spot ${front.x},${front.y} is by its door ${door.x},${door.y}`);
      for (const level of [1, 2]) {
        const built = hallStreetAt(structuredClone(street), level);
        const bd = built.doors.find((d) => d.id === HALL_ROOM_DOOR_ID);
        assert.ok(front.x > bd.x - bd.w / 2 && front.x < bd.x + bd.w / 2, `hall ${job} level ${level}: the spot is in front of the building`);
      }
    }
    assert.equal(hallFrontSpot(null), null);
    assert.equal(hallFrontSpot({ doors: [{ id: 'other', connect: { street: 'X', arrive: { x: 1, y: 2 } } }] }), null);
  });

  it('the machine room door stands on the back wall in the middle of the room (hallobby), clear of the cabinet, its art and sign on disk', () => {
    const half = HALL_MACHINE_DOOR.w / 2;
    const x = hallMachineDoorX(1500);
    assert.equal(x, 750);
    assert.ok(x - half > hallCabinetX(1500) + 71, 'clear of the 142 px cabinet');
    assert.ok(x - HALL_MACHINE_DOOR.sign.w / 2 >= 110, 'its sign over the back wall');
    for (const url of [HALL_MACHINE_DOOR.art, HALL_MACHINE_DOOR.sign.art]) assert.ok(existsSync(new URL(`../public/${url}`, import.meta.url)), url);
  });

  it('plain words', () => {
    assert.equal(HALL_TEXT.roomVerb, 'Enter the Hall');
    assert.equal(HALL_TEXT.machineVerb, 'To the Machine Room');
    assert.equal(HALL_TEXT.leave, 'Leave');
    assert.equal(HALL_TEXT.streetVerb, 'Out to the hall street');
    assert.equal(HALL_TEXT.archTip, 'Back to the Hall Room');
  });
});

/* ------------------------------------------------------------------ */
/* The feature, on the hall demo's stand-ins                           */
/* ------------------------------------------------------------------ */

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

/** The page as the room needs it: assets served from public/ (the street index and the machine room). */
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
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete globalThis[k];
    else globalThis[k] = v;
  }
});

/** A solo page on the hall demo, standing at `tsid`: scenes, trips, targets and words kept. */
function demoEngine(tsid, { owner = true } = {}) {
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
    doors: [],
    targets: [],
    toasts: [],
    sounds: [],
    setData() {},
    toast(t) { e.toasts.push(t); },
    pushActivity() {},
    playSound(k) { e.sounds.push(k); },
    // The lot street's row (street-jobs-feature): the Zebra Club owns hall 692.
    query(hook, ...args) {
      if (hook === 'groupHallOwner' && owner) return args[0] === JOB ? { owned: true, group: { id: 1, name: 'Zebra Club' } } : null;
      if (hook === 'doorEnter') { e.doors.push(args[0]?.door?.id); return true; }
      return null;
    },
    enterScene(scene) { e.scenes.push(scene); e.streetTsid = scene.tsid; e.targets = []; },
    register(t) { e.targets.push(t); return t; },
    async enter(tsid, opts) { e.trips.push({ tsid, ...opts }); e.streetTsid = tsid; return true; },
  };
  return e;
}
const streetDoor = (id) => ({ classId: 'street_door', featureId: 'doors', door: { id } });
const target = (e, classId) => e.targets.find((t) => t.classId === classId);

describe('I415: the founder\'s walk (the hall demo, Node)', () => {
  beforeEach(() => {
    resetHallSocial();
    setHallDemo('?halldemo=built');
  });

  it('the building\'s door says Enter the Hall (one verb, so a click goes through); the machine room\'s says Exit, back to the Hall Room', () => {
    const e = demoEngine(HALL.tsid);
    assert.deepEqual(F.verbOverride(streetDoor(HALL_ROOM_DOOR_ID), e).map((v) => [v.id, v.label, v.enabled]), [['enter', 'Enter the Hall', true]]);
    const m = demoEngine(MACHINE);
    const arch = F.verbOverride(streetDoor(ARCH_DOOR_ID), m);
    assert.deepEqual(arch.map((v) => [v.id, v.label, v.tooltip]), [['enter', 'Exit', 'Back to the Hall Room']]);
    assert.ok(!arch.some((v) => v.through), 'no second way: the door does not ask');
    assert.equal(F.verbOverride(streetDoor('door_other'), e), null);
    assert.equal(F.verbOverride({ classId: 'npc_piggy' }, e), null);
    assert.equal(F.extraVerbs, undefined, 'the arch\'s old "Go to the hall room" row is gone');
  });

  it('their tooltips name the Hall Room; the street data is copied, not changed in place', () => {
    const street = structuredClone(streetJson(HALL.tsid));
    const before = street.doors[0];
    F.prepareStreet(street, demoEngine(HALL.tsid));
    assert.equal(street.doors[0].connect.label, 'Hall Room');
    assert.equal(street.doors[0].connect.street, MACHINE, 'its own route stays, for a hall with no Hall Room');
    assert.equal(before.connect.label, 'Community Machine Room', 'the loaded street\'s door object is untouched');
    const machine = structuredClone(streetJson(MACHINE));
    F.prepareStreet(machine, demoEngine(MACHINE));
    assert.equal(machine.doors[0].connect.label, 'Hall Room');
    const other = structuredClone(streetJson('GCR101Q98A12EHH'));
    F.prepareStreet(other, demoEngine('GCR101Q98A12EHH'));
    assert.notEqual(other.doors[0].connect?.label, 'Hall Room', 'a public machine room keeps its words');
  });

  it('street -> Hall Room -> machine room -> Hall Room -> street', async () => {
    const e = demoEngine(HALL.tsid);
    // 1. The building's door: into the Hall Room, in front of its front door.
    assert.equal(F.runVerbOverride(streetDoor(HALL_ROOM_DOOR_ID), 'enter', e), true);
    await wait();
    assert.equal(e.scenes.length, 1, `no room: ${e.toasts.join(' / ')}`);
    const scene = e.scenes[0];
    assert.equal(scene.tsid, ROOM);
    assert.deepEqual(scene.returnTo, { tsid: HALL.lot, x: HALL.lotOut.x, y: HALL.lotOut.y }, 'its way back is the way in, the lot (hallobby)');
    const exit = target(e, 'group_hall_room_exit');
    const machineDoor = target(e, 'group_hall_machine_door');
    assert.ok(exit && machineDoor && target(e, 'group_hall_cabinet'), e.targets.map((t) => t.classId).join(','));
    assert.equal(scene.spawn.x, exit.sprite.x - HALL_ROOM.inFront, 'in front of the front door');
    assert.equal(machineDoor.sprite.x, hallMachineDoorX(1500));
    assert.equal(machineDoor.label, 'Community Machine Room');
    assert.ok(e.entityLayer.children.some((c) => c.label === 'group-hall-machine-sign'), 'the room\'s sign over it');
    assert.deepEqual(F.verbsFor(machineDoor, e).map((v) => [v.id, v.label]), [['hall_room_machine', 'To the Machine Room']]);
    assert.deepEqual(F.verbsFor(exit, e).map((v) => [v.id, v.label]), [['hall_room_leave', 'Out to the hall street']]);

    // 2. Its machine room door: the Community Machine Room, in front of its arched door.
    assert.equal(F.runVerb(machineDoor, 'hall_room_machine', e), true);
    await wait();
    assert.deepEqual(e.trips.at(-1), { tsid: MACHINE, spawnX: ARCH_RETURN.x, spawnY: ARCH_RETURN.y });

    // 3. The arch's Exit: back into the Hall Room, in front of the machine room door.
    assert.equal(F.runVerbOverride(streetDoor(ARCH_DOOR_ID), 'enter', e), true);
    await wait();
    assert.equal(e.scenes.length, 2);
    assert.equal(e.scenes[1].tsid, ROOM);
    assert.equal(e.scenes[1].spawn.x, hallMachineDoorX(1500) + HALL_ROOM.inFront);
    assert.deepEqual(e.doors, [], 'the arch\'s street route was not taken');

    // 4. The right door: out to the hall street, in front of the building.
    assert.equal(F.runVerb(target(e, 'group_hall_room_exit'), 'hall_room_leave', e), true);
    await wait();
    assert.deepEqual(e.trips.at(-1), { tsid: HALL.tsid, spawnX: 2548, spawnY: 749 });
  });

  it('a second click on the door while the first is on its way goes in once', async () => {
    const e = demoEngine(HALL.tsid);
    F.runVerbOverride(streetDoor(HALL_ROOM_DOOR_ID), 'enter', e);
    F.runVerbOverride(streetDoor(HALL_ROOM_DOOR_ID), 'enter', e);
    await wait();
    assert.equal(e.scenes.length, 1);
  });

  it('QA: hallSocialApi.leaveRoom from the room goes to the street, not the machine room', async () => {
    const e = demoEngine(ROOM);
    await hallSocialApi(e).leaveRoom();
    assert.equal(e.trips.at(-1).tsid, HALL.tsid);
  });
});

describe('I415: who may go in is unchanged', () => {
  beforeEach(() => resetHallSocial());

  it('someone outside the group is refused at the building\'s door, with the words as before', async () => {
    setHallDemo('?halldemo=built&hallrole=outsider');
    const e = demoEngine(HALL.tsid);
    F.runVerbOverride(streetDoor(HALL_ROOM_DOOR_ID), 'enter', e);
    await wait();
    assert.equal(e.scenes.length, 0);
    assert.match(e.toasts.join(' '), /The location is the property of Zebra Club, and you are not a member\./);
  });

  it('refused at the machine room\'s Exit (the open house just ended), the door takes its street route out', async () => {
    setHallDemo('?halldemo=built&hallrole=outsider');
    const e = demoEngine(MACHINE);
    assert.equal(F.runVerbOverride(streetDoor(ARCH_DOOR_ID), 'enter', e), true);
    await wait();
    assert.equal(e.scenes.length, 0);
    assert.deepEqual(e.doors, [ARCH_DOOR_ID], 'out by the arch\'s own way, to the hall street');
  });

  it('the hall\'s owner not known yet: the machine room\'s Exit still lets you out', async () => {
    setHallDemo('?halldemo=built&hallrole=outsider');
    const e = demoEngine(MACHINE, { owner: false });
    F.runVerbOverride(streetDoor(ARCH_DOOR_ID), 'enter', e);
    await wait();
    assert.deepEqual(e.doors, [ARCH_DOOR_ID]);
  });

  it('during an open house anyone goes in by the building\'s door', async () => {
    setHallDemo('?halldemo=built&hallrole=visitor');
    const e = demoEngine(HALL.tsid);
    F.runVerbOverride(streetDoor(HALL_ROOM_DOOR_ID), 'enter', e);
    await wait();
    assert.equal(e.scenes[0]?.tsid, ROOM, e.toasts.join(' / '));
    assert.equal(target(e, 'group_hall_machine_door') && F.verbsFor(target(e, 'group_hall_machine_door'), e)[0].enabled, true, 'the machine room as before: open to visitors in an open house');
  });

  it('a page with no hall demo, solo: no override (the halls are online)', () => {
    setHallDemo(null);
    const e = demoEngine(HALL.tsid);
    assert.equal(F.verbOverride(streetDoor(HALL_ROOM_DOOR_ID), e), null);
    assert.equal(F.runVerbOverride(streetDoor(HALL_ROOM_DOOR_ID), 'enter', e), null);
  });

  it('online with the realtime client away: Enter the Hall waits (offline), the machine room\'s Exit goes out', () => {
    setHallDemo(null);
    const e = { ...demoEngine(MACHINE), mode: 'multiplayer' };
    e.query = (hook, ...args) => (hook === 'realtimeClient' ? { state: 'connecting', on() {} } : hook === 'doorEnter' ? (e.doors.push(args[0].door.id), true) : null);
    e.doors = [];
    const hut = F.verbOverride(streetDoor(HALL_ROOM_DOOR_ID), { ...e, streetTsid: HALL.tsid })[0];
    assert.deepEqual([hut.enabled, hut.reason], [false, HALL_TEXT.offline]);
    assert.equal(F.runVerbOverride(streetDoor(ARCH_DOOR_ID), 'enter', e), true);
    assert.deepEqual(e.doors, [ARCH_DOOR_ID]);
  });
});

describe('I415: the reload and the hall gate', () => {
  it('a reload in the Hall Room still starts at the hall\'s lot (#1168), now that its way back is the hall street', () => {
    const rec = sceneLocationRecord({ tsid: ROOM, x: 900, y: 600, back: { tsid: HALL.tsid, x: 2548, y: 749 } });
    const lot = { tsid: HALL.lot, x: HALL.lotOut.x, y: HALL.lotOut.y };
    assert.deepEqual(F.reloadLocation(rec), lot, 'the Hall Room\'s own rule');
    // Were it ever passed by, its way back (the hall street) starts at the lot too.
    assert.deepEqual(groupHallStreetFeature.reloadLocation(rec.back), lot);
  });

  it('with the hall work off, the gate hides the new door hooks (the door is gone then) and keeps the reload', () => {
    const gated = hallGatedFeature(F);
    setHallFeatures(false);
    try {
      for (const hook of ['verbOverride', 'prepareStreet', 'runVerbOverride']) assert.equal(gated[hook], undefined, hook);
      assert.equal(typeof gated.reloadLocation, 'function');
    } finally {
      setHallFeatures(true);
    }
    for (const hook of ['verbOverride', 'prepareStreet', 'runVerbOverride']) assert.equal(typeof gated[hook], 'function', hook);
  });
});
