/**
 * A Group Hall's Community Machine Room (Austin 2026-12-02, ours: js/group-hall-room.js). The built
 * halls' streets (Archimedes Acres's, job 692; Doon Way's, job 697) had a Community Machine Room hut
 * whose door never opened. Glitch locked it (video PUzIKuL2tPo); Tiny Speck's 2011-06-01 post names
 * private Machine Rooms as what Group Halls would hold, "only group members will be able to access
 * it" (quest.js:188; inc_pols.js pols_canEnter 286-349). Now the hut's door opens on the group's own
 * room: the Meadow Community Machine Room's geometry and machine set (Woodworker, two Blockmakers,
 * Fuelmaker, Metal Machine; LCR101Q98A12EHH.xml), the public rooms' Altar bonus (the sign's "5%",
 * blockmaker.js:846) and a Notice Board, for the group's members only.
 *
 * The realtime server keeps the same gate on the room (groddle-afternoon-server group_hall_streets.go
 * hallStreetJob "GHALLROOM<job>"; group_hall_rooms_test.go: members in, two members see each other,
 * the board read and pinned by members only) and lists each room's board (data/boards.json).
 *
 * Run: node --test tests/g1312-hall-machine-room.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { HALL_STREET_JOBS, hallEntry } from '../public/js/group-hall-street.js?v=b2ab1db5';
import { HALL_ROOM_TSIDS, HUT_DOOR, hallRoomEcology, hallRoomJob, hallRoomTsid } from '../public/js/group-hall-room.js?v=d75b2e57';
import { OPEN_HALL_STREETS, setHallFeatures } from '../public/js/group-hall-lot.js?v=1edeff77';
import { MACHINE_ROOM_LAYOUTS, isMachineRoomTsid, machineRoomLayout } from '../public/js/machine-rooms.js?v=f86ebaaf';
import { machineRoomsFeature } from '../public/js/features/machine-rooms-feature.js?v=0c4bae2b';
import { groupHallStreetFeature as F, hallPlaceJob, resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=47c9bd85';
import { doorDestination } from '../public/js/doors.js?v=c5d2fa14';
import { arrivalInTarget } from '../public/js/location-navigation.js?v=e9221d85';
import { platformsScreen } from '../public/js/street-model.js?v=a9a05f9d';
import { nearestSurfaceY } from '../public/js/walk-surface.js?v=ba5ef893';
import { RECIPE_CATALOG, craftRecipe, ensureMakingItems, loadRecipeCatalogFromFile } from '../public/js/making.js?v=68533948';
import { boardsData } from '../tools/build-realtime-boards.mjs';

// The group hall work is held back for players (js/group-hall-lot.js HALL_FEATURES, Austin 2026-12-02); these tests turn it on.
setHallFeatures(true);

const root = join(import.meta.dirname, '..');
const json = (rel) => JSON.parse(readFileSync(join(root, 'public', rel), 'utf8'));
const street = (tsid) => json(`assets/streets/${tsid}.json`);
const index = json('assets/streets/index.json');
const MEADOW = 'GCR101Q98A12EHH';
const NOT_MEMBER = 'The location is the property of Ada Pals, and you are not a member.';

describe("each built hall's hut opens on its own Community Machine Room", () => {
  it('one room per hall in OPEN_HALL_STREETS, named GHALLROOM<job>, in the streets index', () => {
    assert.deepEqual([...HALL_ROOM_TSIDS].sort(), [...OPEN_HALL_STREETS].map(hallRoomTsid).sort());
    for (const job of OPEN_HALL_STREETS) {
      const tsid = hallRoomTsid(job);
      assert.equal(hallRoomJob(tsid), job);
      assert.equal(hallRoomJob(`L${tsid.slice(1)}`), job);
      assert.equal(hallPlaceJob(tsid), job);
      assert.equal(index.streets[tsid].file, `assets/streets/${tsid}.json`);
      assert.equal(index.streets[tsid].hubId, HALL_STREET_JOBS[job].hubId);
    }
    assert.equal(hallRoomJob('GHALLROOM62'), '', 'no room for a job without a built hall');
    assert.equal(hallRoomJob(MEADOW), '');
  });

  for (const [job, hall] of Object.entries(HALL_STREET_JOBS)) {
    it(`job ${job} (${hall.lotName}): the hut's door leads in, the room's door leads back out in front of it`, () => {
      const outside = street(hall.tsid);
      const room = street(hallRoomTsid(job));
      const meadow = street(MEADOW);
      // The room is the Meadow room's geometry and art.
      assert.deepEqual(room.platforms, meadow.platforms);
      assert.deepEqual(room.layers, meadow.layers);
      assert.deepEqual(room.bounds, meadow.bounds);
      // The hut's door: Middle Valley Clearing's door on the same hut, 92 px left of its middle.
      const hut = outside.layers.find((l) => l.name === 'middleground').decos.find((d) => d.sprite === 'community_machine_room_ext');
      assert.equal(outside.doors.length, 1);
      const [door] = outside.doors;
      assert.equal(door.sprite, HUT_DOOR.sprite);
      assert.equal(door.x + outside.bounds.l, hut.x + HUT_DOOR.dx);
      assert.equal(door.is_locked, false);
      const into = doorDestination(door, { current: hall.tsid, siblings: outside.doors });
      assert.equal(into.street, hallRoomTsid(job));
      assert.ok(arrivalInTarget(room, into.arrive.x + room.bounds.l, into.arrive.y + room.bounds.t - 4)?.snapped, 'you land on the room floor');
      const [exit] = room.doors;
      const out = doorDestination(exit, { current: room.tsid, siblings: room.doors });
      assert.equal(out.street, hall.tsid);
      assert.ok(Math.abs(out.arrive.x - door.x) < 80, 'back out in front of the hut door');
      assert.ok(arrivalInTarget(outside, out.arrive.x + outside.bounds.l, out.arrive.y + outside.bounds.t - 4)?.snapped);
    });
  }

  it("holds the Meadow room's machines and its Notice Board, and is indoors", () => {
    for (const tsid of HALL_ROOM_TSIDS) {
      assert.ok(isMachineRoomTsid(tsid));
      const layout = machineRoomLayout(tsid);
      assert.deepEqual(layout.machines.map((m) => [m.classTsid, m.x]), MACHINE_ROOM_LAYOUTS[MEADOW].machines.map((m) => [m.classTsid, m.x]));
      assert.deepEqual(layout.machines.map((m) => m.classTsid).sort(), ['blockmaker', 'blockmaker', 'fuelmaker', 'metalmaker', 'woodworker']);
      assert.equal(new Set(layout.machines.map((m) => m.id)).size, 5);
      const room = street(tsid);
      const row = machineRoomsFeature.furnitureRow(room, null);
      assert.equal(row.bag_notice_board, 1);
      const [p] = row.at.bag_notice_board;
      const floor = nearestSurfaceY(platformsScreen(room), p.x, p.y + 100);
      assert.ok(floor - p.y > 80 && floor - p.y < 130, 'the board on the wall above the floor');
      assert.deepEqual(F.ecologyOverride(room).counts, {});
      assert.equal(F.ecologyOverride(room).interior, true);
      assert.equal(F.ecologyOverride(room).quoins, 0);
    }
    assert.equal(hallRoomEcology(MEADOW), null);
  });

  it("the realtime server's data hangs an empty board in each room", () => {
    const { boards } = boardsData();
    for (const tsid of HALL_ROOM_TSIDS) assert.deepEqual(boards[tsid], { seeds: [] });
  });
});

describe("who gets in: the hall's own gate", () => {
  const owner = { owned: true, group: { id: 5, name: 'Ada Pals' } };
  let groups = null;
  const engine = {
    mode: 'multiplayer',
    query(hook) {
      if (hook === 'realtimeClient') return { state: 'online', on() {} };
      if (hook === 'groupHallOwner') return owner;
      if (hook === 'myGroupIds') return groups;
      return null;
    },
  };

  it('a member goes through the hut door; anyone else hears Glitch\'s words (inc_houses.js:500)', () => {
    resetGroupHallStreet();
    for (const job of OPEN_HALL_STREETS) {
      groups = [5];
      assert.equal(F.travelGate(hallRoomTsid(job), engine, { via: 'door' }), null);
      groups = [9];
      assert.deepEqual(F.travelGate(hallRoomTsid(job), engine, { via: 'door' }), { ok: false, msg: NOT_MEMBER });
    }
    assert.equal(F.travelGate(MEADOW, engine, {}), null, 'the public rooms stay open to all');
  });

  it('solo never goes in; a hall left out of OPEN_HALL_STREETS stays shut, room and all', () => {
    assert.equal(F.travelGate(hallRoomTsid(692), { mode: 'solo', query: () => null }, {}).msg, 'Group Halls are in the online game.');
    assert.deepEqual(hallEntry({ mp: true, online: true, owner, myGroups: [5], open: false }), { ok: false, why: 'closed', text: "This group hall isn't built yet." });
    assert.equal(hallEntry({ mp: true, online: true, owner, myGroups: [5] }).ok, true);
  });

  it('a reload in the room starts at the lot, as in the hall', () => {
    for (const [job, hall] of Object.entries(HALL_STREET_JOBS)) {
      assert.deepEqual(F.reloadLocation({ tsid: hallRoomTsid(job), x: 600, y: 500 }), { tsid: hall.lot, x: hall.lotOut.x, y: hall.lotOut.y });
    }
  });
});

describe("the room's machines run, and pay the public rooms' Altar bonus", () => {
  class Obj {
    constructor() {
      this.anchor = { set() {} };
      this.children = [];
    }
    addChild(c) { this.children.push(c); return c; }
  }
  class Gfx extends Obj {
    clear() { return this; }
    roundRect() { return this; }
    circle() { return this; }
    fill() { return this; }
    stroke() { return this; }
  }
  const PIXI = { Sprite: Obj, Container: Obj, Graphics: Gfx, ImageSource: class { on() {} emit() {} }, Texture: class { constructor(o) { Object.assign(this, o); } } };

  before(async () => {
    await loadRecipeCatalogFromFile(join(root, 'public/assets/content/recipes.json'));
    ensureMakingItems();
  });

  it('a Fuelmaker job in the hall room finishes into the machine with one Altar bonus roll', () => {
    const prevPixi = globalThis.PIXI;
    const realNow = Date.now;
    let clock = 5_000_000;
    globalThis.PIXI = PIXI;
    Date.now = () => clock;
    try {
      const tsid = hallRoomTsid(692);
      const room = street(tsid);
      const log = [];
      const registered = [];
      const data = {};
      const slots = {};
      const inv = { jellisac_clump: 12, peat: 8, white_gas: 2 };
      const engine = {
        PIXI,
        street: room,
        streetTsid: tsid,
        entityLayer: new Obj(),
        platforms: platformsScreen(room),
        player: { x: 600, y: 570 },
        pc: { energy: 100, mood: 50, xp: 0, imagination: 0, level: 5, energyMax: 100, imaginationUpgrades: [] },
        inv,
        learnedSkills: ['fuelmaking_1', 'blockmaking_1', 'woodworking_1', 'metalwork_1'],
        streetSlot: (id, t) => ((slots[`${id}:${t}`] ||= {})),
        register: (t) => (registered.push(t), t),
        setData: (k, v) => { data[k] = v; },
        param: (n) => (n === 'machineroomroll' ? '0' : null),
        pushActivity: (line) => log.push(line),
        toast() {},
        say() {},
        floatText() {},
        updateHud() {},
        refreshPack() {},
        save() {},
        playSound() {},
        playSoundLoop: () => ({ stop() {} }),
        achievement() {},
        openMakeStation: (station) => { engine.station = station; },
        makeStationJob: ({ key, qty, hold, tool, toolState }) => {
          const out = { made: 0, xp: 0, msgs: [] };
          for (let i = 0; i < qty; i++) {
            const r = craftRecipe(hold, engine.pc, key, { learned: engine.learnedSkills, requireSkill: true, requireTool: true, toolState, stationTool: tool, unitIndex: i + 1, batchQty: qty });
            if (!r.ok) { out.msgs.push(...r.msgs); break; }
            out.made += 1;
            out.xp += r.xp;
          }
          return out;
        },
      };
      machineRoomsFeature._reset();
      machineRoomsFeature.onStreetClear(engine);
      machineRoomsFeature.onStreetEnter(room, engine);
      assert.equal(data.machineRoom, tsid);
      assert.equal(data.machineRoomMachines, '5');
      const fm = registered.find((t) => t.classId === 'fuelmaker');
      assert.deepEqual(machineRoomsFeature.verbsFor(fm, engine).map((v) => v.id), ['use', 'refuel'], 'used as a public room machine: no pick up, no take apart');
      machineRoomsFeature.runVerb(fm, 'use', engine);
      assert.equal(engine.station.startJob({ key: 'fuel_cell', recipe: RECIPE_CATALOG.fuel_cell, qty: 1, waitMultiplier: 1 }), true);
      clock += 30_000;
      machineRoomsFeature.onTick(300, clock, engine);
      const st = machineRoomsFeature._state();
      assert.deepEqual(st.contents['hall692-2'].items, { fuel_cell: 1 });
      assert.equal(st.contents['hall692-2'].room, tsid);
      assert.equal(st.bonusPaid, 1);
      assert.ok(log.includes('Altar bonus! You used a Machine in a Machine Room: You got 7 mood!'), log.join(' / '));
      // The job is saved and restored with the room (machine-rooms-feature restore keeps hall rooms).
      const saved = machineRoomsFeature.save();
      machineRoomsFeature._reset();
      machineRoomsFeature.restore(saved);
      assert.deepEqual(machineRoomsFeature._state().contents['hall692-2'].items, { fuel_cell: 1 });
      machineRoomsFeature.onStreetClear(engine);
    } finally {
      globalThis.PIXI = prevPixi;
      Date.now = realNow;
    }
  });
});
