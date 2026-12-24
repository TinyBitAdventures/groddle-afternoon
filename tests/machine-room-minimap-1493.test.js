/**
 * #1493 (R51): Community Machine Rooms (10 Group Hall rooms GHALLROOM00689..00698 + 3 public rooms
 * Meadow GCR101Q98A12EHH, Besara GA9MU59GB792T80, Forest GIF16EM56A12FSB) must show their machines,
 * Notice Board, and (in Group Hall rooms) Fuel Hopper barrel in BOTH the live street minimap and
 * the pre-rendered loading screen strip.
 *
 * Run: node --test tests/machine-room-minimap-1493.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  STREET_DRAWN,
  STREET_ENTITY_KINDS,
  buildStreetEntities,
  markStreetEntity,
  streetEntityRows,
} from '../public/js/street-render.js?v=beb8f95b';
import { ALL_MACHINE_ROOM_TSIDS, MACHINE_ROOM_TSIDS, machineRoomLayout } from '../public/js/machine-rooms.js?v=fd3a2cda';
import { HALL_ROOM_TSIDS, hallRoomJob } from '../public/js/group-hall-room.js?v=bd836a40';
import { HOPPER_ART } from '../public/js/hall-extras.js?v=8e323414';
import { MACHINE_ART_SHEETS } from '../public/js/machine-art-sheets.js?v=3d207dc3';
import { itemZ } from '../public/js/item-bands.js?v=ef8603a4';
import { platformsScreen } from '../public/js/street-model.js?v=4ded635c';
import { snapshotEntities, streetEntities } from '../public/js/features/street-minimap-feature.js?v=aa8d6037';
import { machineRoomsFeature } from '../public/js/features/machine-rooms-feature.js?v=e8f0dc2e';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const streetJson = (tsid) => JSON.parse(read(`public/assets/streets/${tsid}.json`));

class FakeDisplayObject {
  constructor(texture = null) {
    this.texture = texture;
    this.x = 0;
    this.y = 0;
    this.width = 0;
    this.height = 0;
    this.zIndex = 0;
    this.visible = true;
    this.destroyed = false;
    this.children = [];
    this.parent = null;
    this.anchor = {
      x: 0,
      y: 0,
      set(ax, ay = ax) {
        this.x = ax;
        this.y = ay;
      },
    };
  }
  addChild(child) {
    this.children.push(child);
    child.parent = this;
    return child;
  }
}

class FakeGraphics extends FakeDisplayObject {
  clear() { return this; }
  roundRect() { return this; }
  fill() { return this; }
}

class FakeRect {
  constructor(x, y, width, height) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }
}

class FakeSource {
  constructor() {
    this.listeners = new Map();
    this.width = 1;
    this.height = 1;
  }
  on(ev, fn) {
    const list = this.listeners.get(ev) || [];
    list.push(fn);
    this.listeners.set(ev, list);
  }
  once(ev, fn) { this.on(ev, fn); }
  off() {}
  resize(w, h) {
    this.width = w;
    this.height = h;
    return true;
  }
  update() {}
  emit(ev, arg) {
    for (const fn of this.listeners.get(ev) || []) fn(arg);
  }
}

class FakeTexture {
  constructor(opts = {}) {
    Object.assign(this, opts);
    this.source ||= new FakeSource();
  }
  once() {}
}

const FAKE_PIXI = {
  Container: FakeDisplayObject,
  Sprite: FakeDisplayObject,
  Graphics: FakeGraphics,
  Rectangle: FakeRect,
  ImageSource: FakeSource,
  Texture: FakeTexture,
};

describe('#1493 (R51): STREET_ENTITY_KINDS includes machine room entities', () => {
  it('lists door, machine, board, and fixture in STREET_ENTITY_KINDS', () => {
    assert.equal(STREET_ENTITY_KINDS, STREET_DRAWN.entities);
    for (const kind of ['door', 'machine', 'board', 'fixture']) {
      assert.ok(STREET_ENTITY_KINDS.includes(kind), kind);
      const spr = new FakeDisplayObject();
      assert.equal(markStreetEntity(spr, kind).streetEntity, kind);
    }
    assert.equal(markStreetEntity(new FakeDisplayObject(), 'player').streetEntity, undefined);
  });

  it('streetEntities keeps machines, boards, and fixtures on a real street while excluding avatars and NPCs', () => {
    const layer = new FakeDisplayObject();
    const machine = markStreetEntity(new FakeDisplayObject(), 'machine');
    machine.x = 400; machine.y = 576;
    const board = markStreetEntity(new FakeDisplayObject(), 'board');
    board.x = 1104; board.y = 456;
    const fixture = markStreetEntity(new FakeDisplayObject(), 'fixture');
    fixture.x = 1032; fixture.y = 572;
    const player = new FakeDisplayObject();
    const npc = new FakeDisplayObject();
    for (const c of [machine, board, fixture, player, npc]) layer.addChild(c);
    const streetView = new FakeDisplayObject();
    streetView.parallaxLayers = [];
    const engine = { entityLayer: layer, player, streetView, interactables: [] };
    const ents = streetEntities(engine);
    assert.equal(ents.keep(machine), true);
    assert.equal(ents.keep(board), true);
    assert.equal(ents.keep(fixture), true);
    assert.equal(ents.keep(player), false);
    assert.equal(ents.keep(npc), false);
    assert.equal(snapshotEntities(engine).keep(machine), true);
    assert.equal(snapshotEntities(engine).keep(board), true);
    assert.equal(snapshotEntities(engine).keep(fixture), true);
  });
});

describe('#1493 (R51): streetEntityRows and buildStreetEntities cover all 13 Community Machine Rooms', () => {
  it('all 13 rooms produce machines, Notice Board, and (Group Hall only) Fuel Hopper rows', () => {
    assert.equal(ALL_MACHINE_ROOM_TSIDS.length, 13);
    assert.equal(HALL_ROOM_TSIDS.length, 10);
    assert.equal(MACHINE_ROOM_TSIDS.length, 3);
    for (const tsid of ALL_MACHINE_ROOM_TSIDS) {
      const street = streetJson(tsid);
      const layout = machineRoomLayout(tsid);
      const rows = streetEntityRows(street);
      const machines = rows.filter((r) => r.kind === 'machine');
      const boards = rows.filter((r) => r.kind === 'board');
      const fixtures = rows.filter((r) => r.kind === 'fixture');
      assert.equal(machines.length, layout.machines.length, `${tsid}: machine count`);
      assert.equal(boards.length, 1, `${tsid}: one Notice Board`);
      if (hallRoomJob(tsid)) {
        assert.equal(fixtures.length, 1, `${tsid}: Group Hall room has Fuel Hopper`);
        assert.equal(fixtures[0].art.url, HOPPER_ART.url);
      } else {
        assert.equal(fixtures.length, 0, `${tsid}: public room has no Fuel Hopper`);
      }
      for (const r of rows) assert.ok(STREET_ENTITY_KINDS.includes(r.kind), `${tsid}: ${r.kind}`);
    }
    // Non-machine-room street has no machines/board/fixture added by machineRoomLayout.
    const plain = streetEntityRows(streetJson('GA5AAB0VNKR2VRN'));
    assert.equal(plain.some((r) => r.kind !== 'door'), false);
  });

  it('buildStreetEntities draws marked sprites with game z-order and anchors for Group Hall and public rooms', () => {
    const prevPixi = globalThis.PIXI;
    const prevImage = globalThis.Image;
    globalThis.PIXI = FAKE_PIXI;
    globalThis.Image = class FakeImage {
      constructor() {
        this.naturalWidth = 2002;
        this.naturalHeight = 1464;
        this.width = 2002;
        this.height = 1464;
      }
      set src(v) {
        this._src = v;
        queueMicrotask(() => this.onload?.());
      }
      get src() { return this._src; }
    };
    try {
      const hallStreet = streetJson('GHALLROOM00697');
      const hallAvail = new Set((hallStreet.doors || []).map((d) => d.sprite).filter(Boolean));
      const hallLayer = buildStreetEntities(FAKE_PIXI, hallStreet, hallAvail);
      const hallMachines = hallLayer.children.filter((c) => c.streetEntity === 'machine');
      const hallBoards = hallLayer.children.filter((c) => c.streetEntity === 'board');
      const hallFixtures = hallLayer.children.filter((c) => c.streetEntity === 'fixture');
      assert.equal(hallMachines.length, 5);
      assert.equal(hallBoards.length, 1);
      assert.equal(hallFixtures.length, 1);
      assert.equal(hallFixtures[0].width, HOPPER_ART.w);
      assert.equal(hallFixtures[0].height, HOPPER_ART.h);
      assert.equal(hallFixtures[0].label, HOPPER_ART.slot);
      assert.ok(hallMachines.every((m) => m.zIndex > hallBoards[0].zIndex), 'machines draw in front of Notice Board');
      assert.equal(hallBoards[0].zIndex, itemZ('bag_notice_board', 0.5));
      const blockSheet = MACHINE_ART_SHEETS.blockmaker;
      assert.ok(Math.abs(hallMachines[0].anchor.x - blockSheet.ax / blockSheet.fw) < 1e-6);
      assert.ok(Math.abs(hallMachines[0].anchor.y - blockSheet.ay / blockSheet.fh) < 1e-6);

      const meadowStreet = streetJson('GCR101Q98A12EHH');
      const meadowAvail = new Set((meadowStreet.doors || []).map((d) => d.sprite).filter(Boolean));
      const meadowLayer = buildStreetEntities(FAKE_PIXI, meadowStreet, meadowAvail);
      assert.equal(meadowLayer.children.filter((c) => c.streetEntity === 'machine').length, 5);
      assert.equal(meadowLayer.children.filter((c) => c.streetEntity === 'board').length, 1);
      assert.equal(meadowLayer.children.filter((c) => c.streetEntity === 'fixture').length, 0);
    } finally {
      globalThis.Image = prevImage;
      globalThis.PIXI = prevPixi;
    }
  });
});

describe('#1493 (R51): live features mark entities and resnap minimap on async machine art', () => {
  it('street-furniture-feature marks Notice Boards and hall-extras-feature marks Fuel Hoppers', () => {
    const furn = read('public/js/features/street-furniture-feature.js');
    assert.match(furn, /function buildBoard\([\s\S]{0,600}markStreetEntity\(spr, 'board'\);/);
    const extras = read('public/js/features/hall-extras-feature.js');
    assert.match(extras, /function spawnHopper\([\s\S]{0,600}markStreetEntity\(hopper\.spr, 'fixture'\);/);
  });

  it('machine-rooms-feature marks machine sprites and coalesces resnapMiniMap after SWF art loads', async () => {
    const prevPixi = globalThis.PIXI;
    const prevImage = globalThis.Image;
    globalThis.PIXI = FAKE_PIXI;
    // Let decodeImage in textures.js resolve immediately so createSheetLoader finishes all sheets.
    globalThis.Image = class FakeImage {
      constructor() {
        this.naturalWidth = 2002;
        this.naturalHeight = 1464;
        this.width = 2002;
        this.height = 1464;
      }
      set src(v) {
        this._src = v;
        queueMicrotask(() => this.onload?.());
      }
      get src() { return this._src; }
    };
    try {
      machineRoomsFeature._reset();
      const room = streetJson('GCR101Q98A12EHH');
      const entityLayer = new FakeDisplayObject();
      const queries = [];
      const slots = {};
      const engine = {
        PIXI: FAKE_PIXI,
        street: room,
        streetTsid: room.tsid,
        entityLayer,
        platforms: platformsScreen(room),
        player: { x: 600, y: 570 },
        pc: { imaginationUpgrades: [] },
        inv: {},
        learnedSkills: [],
        streetSlot: (id, t) => ((slots[`${id}:${t}`] ||= {})),
        register: (t) => t,
        setData() {},
        param: () => null,
        query: (hook, ...args) => {
          queries.push([hook, ...args]);
          return true;
        },
      };
      machineRoomsFeature.onStreetClear(engine);
      machineRoomsFeature.onStreetEnter(room, engine);
      const markedMachines = entityLayer.children.filter((c) => c.streetEntity === 'machine');
      assert.equal(markedMachines.length, 5, 'all 5 Meadow machines marked as streetEntity="machine"');
      // Wait for async sheet loads + coalesced resnap microtask/timer.
      await new Promise((r) => setTimeout(r, 150));
      const resnaps = queries.filter(([hook, why]) => hook === 'resnapMiniMap' && why === 'machine-art');
      assert.equal(resnaps.length, 1, 'multiple machine sheets coalesce into one resnapMiniMap call');
      assert.equal(resnaps[0][2], engine);
      machineRoomsFeature.onStreetClear(engine);
    } finally {
      globalThis.Image = prevImage;
      globalThis.PIXI = prevPixi;
    }
  });
});
