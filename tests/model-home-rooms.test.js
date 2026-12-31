/**
 * Own a model home, lane 5: furniture in a model home's rooms (js/model-home-rooms.js, js/room-pods.js,
 * js/home-decor.js place 'model') and its gardens (js/home-cultivation.js MODEL_YARD).
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';
import * as D from '../public/js/home-decor.js?v=4499a432';
import * as C from '../public/js/home-cultivation.js?v=8a8bfdf1';
import { keepModelHome, modelHomeOf, modelHomePods, modelNearestRoom, modelRoomAt } from '../public/js/model-home-rooms.js?v=417b734e';
import { roomPodsFor } from '../public/js/room-pods.js?v=614bb952';
import { FURNITURE_CATALOG } from '../public/js/homes-catalog.js?v=b0793a8f';
import { classUpgrades } from '../public/js/furniture-upgrades.js?v=14d3428c';
import { HALL_FURNITURE_DECOR, LIBRARY_FURNITURE_DECOR } from '../public/js/group-hall-furniture.js?v=efc6c979';
import { TROPHY_DECOR } from '../public/js/home-trophies.js?v=32b2753f';
import { OLD_STORAGE_DECOR } from '../public/js/old-house-storage.js?v=6b1142ab';
import { createGarden, plotGivenBack } from '../public/js/garden.js?v=f3800e2d';

const root = join(import.meta.dirname, '..');
const SEED = 'seed_potato';
const LAYOUTS = ['alakol-large', 'alakol-medium'];

const door = (x, y, w = 132, h = 209) => ({ x, y, w, h });
/** Rooms measured on the layouts' own pictures, for the rules' tests: they hold whatever the shipped files say next. */
const MEASURED = {
  'alakol-large': {
    width: 4500,
    rooms: [
      { id: 'balcony', label: 'Balcony', l: 2030, r: 2150, floor: 912, ceil: 557, walls: [], ceiling: false, outdoors: false },
      { id: 'living', label: 'Living Room', l: 2150, r: 3155, floor: 912, ceil: 557, walls: [], ceiling: true, outdoors: false },
      { id: 'back', label: 'Back Rooms', l: 3155, r: 4380, floor: 912, ceil: 557, walls: [[3165, 3225], [3375, 3475], [3490, 3815]], ceiling: true, outdoors: false },
      { id: 'roof', label: 'Roof Garden', l: 2096, r: 3100, floor: 446, ceil: 0, walls: [], ceiling: false, outdoors: true },
      { id: 'window', label: 'Bedroom Window', l: 3230, r: 3400, floor: 418, ceil: 102, walls: [], ceiling: true, outdoors: false },
      { id: 'bedroom', label: 'Bedroom', l: 3400, r: 4270, floor: 408, ceil: 102, walls: [[4030, 4200]], ceiling: true, outdoors: false },
    ],
    doors: [door(4445, 915, 86, 260), door(3955, 355), door(3964, 855), door(3300, 855), door(3317, 1293)],
    entry: { id: 'front', x: 4445, y: 912 },
    gardens: [
      { id: 'yard_1', x: 2560, y: 1313, plots: [4, 2], kind: 'yard', tall: true },
      { id: 'yard_2', x: 1180, y: 1259, plots: [2, 2], kind: 'yard', tall: true },
      { id: 'roof_1', x: 2400, y: 412, plots: [5, 3], kind: 'roof', tall: true },
      { id: 'roof_2', x: 2900, y: 412, plots: [4, 2], kind: 'roof', tall: false },
    ],
    pen: { l: 30, r: 665, y: 1288 },
  },
  'alakol-medium': {
    width: 4000,
    rooms: [
      { id: 'balcony', label: 'Balcony', l: 1900, r: 2200, floor: 470, ceil: 111, walls: [], ceiling: false, outdoors: false },
      { id: 'living', label: 'Living Room', l: 2200, r: 2835, floor: 465, ceil: 111, walls: [], ceiling: true, outdoors: false },
      { id: 'back', label: 'Back Rooms', l: 2835, r: 3800, floor: 459, ceil: 111, walls: [[2835, 2905], [3060, 3485]], ceiling: true, outdoors: false },
    ],
    doors: [door(3868, 468, 86, 261), door(2984, 410), door(2984, 892)],
    entry: { id: 'front', x: 3868, y: 457 },
    gardens: [{ id: 'yard_1', x: 1260, y: 939, plots: [4, 2], kind: 'yard', tall: true }, { id: 'yard_2', x: 2100, y: 922, plots: [2, 2], kind: 'yard', tall: true }],
    pen: { l: 30, r: 520, y: 952 },
  },
};
const shipped = (layout) => {
  const file = join(root, 'public', 'assets', 'home-interiors', `${layout}.json`);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).home : null;
};

/** Every piece there is, in every style it comes in. */
const CLASSES = [...Object.keys(FURNITURE_CATALOG), 'furniture_light_switch', 'furniture_house_radio', 'bag_furniture_refrigerator', 'glitchmas_tree', ...Object.keys(TROPHY_DECOR), ...Object.keys(OLD_STORAGE_DECOR), ...Object.keys(HALL_FURNITURE_DECOR), ...Object.keys(LIBRARY_FURNITURE_DECOR)];
const PIECES = CLASSES.flatMap((cls) => ['', ...Object.keys(classUpgrades(cls)?.upgrades || {})].map((u) => [cls, u]));

/** The styles too big for one home or both: the widest wall is about 320 px, the highest room under a roof about 355. */
const TOO_BIG = ['furniture_walldeco/410', 'furniture_walldeco/434', 'furniture_roomdeco/311'];

const make = (layout, seed) => D.createModelHomeDecorState(layout, seed);
const overlaps = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

/** Holds one snapped piece to the rules: in a room, on its floor or its wall or under its ceiling, off every door. */
function holds(home, block, cls, upgradeId, snap, why) {
  const { w, h } = D.furnitureSize(cls, upgradeId);
  const pod = modelRoomAt(home, snap.x, snap.y);
  assert.ok(pod, `${why}: in no room (${snap.x}, ${snap.y})`);
  const room = block.rooms.find((r) => String(r.id) === pod.podId);
  const box = { l: snap.x - Math.ceil(w / 2), r: snap.x + Math.ceil(w / 2), t: snap.slot === 'ceiling' ? snap.y : snap.y - h, b: snap.slot === 'ceiling' ? snap.y + h : snap.y };
  assert.ok(box.l >= pod.left && box.r <= pod.right, `${why}: past the floor's ends in ${pod.podId}`);
  assert.ok(box.t >= pod.ceilingY, `${why}: through the ceiling of ${pod.podId}`);
  if (snap.slot === 'wall') assert.ok(pod.walls.some(([l, r]) => box.l >= l && box.r <= r) && box.b < pod.floorY, `${why}: off the walls of ${pod.podId}`);
  else if (snap.slot === 'ceiling') assert.ok(room.ceiling === true && snap.y === pod.ceilingY && pod.ceilings.some(([l, r]) => box.l >= l && box.r <= r), `${why}: no ceiling there`);
  else {
    // On its own row of the floor, or, too tall for the back one, as far forward as it needs to clear the ceiling.
    const rows = ['bookshelf', 'chair', 'rug', 'front'].map((s) => D.restY(cls, s, upgradeId) - 620 + pod.floorY);
    const tall = D.restY(cls, snap.plat, upgradeId) - 620 + pod.floorY - h < pod.ceilingY;
    assert.ok(snap.plat && !tall ? snap.y === D.restY(cls, snap.plat, upgradeId) - 620 + pod.floorY : snap.y === pod.floorY || (snap.y >= Math.min(...rows) && snap.y <= Math.max(...rows)), `${why}: not on the floor of ${pod.podId} (${snap.y})`);
  }
  for (const d of pod.doors) assert.ok(!overlaps(box, { l: d.left, r: d.right, t: d.top, b: d.bottom }), `${why}: before a door in ${pod.podId}`);
}

for (const source of ['measured', 'shipped']) {
  describe(`rooms, ${source}`, { skip: source === 'shipped' && !LAYOUTS.every(shipped) && 'the interior files are not here yet' }, () => {
    const blockOf = (layout) => (source === 'shipped' ? shipped(layout) : MEASURED[layout]);
    before(() => { for (const l of LAYOUTS) assert.equal(keepModelHome(l, { home: blockOf(l) }), true); });

    for (const layout of LAYOUTS) {
      it(`${layout}: every piece, let go anywhere, is in a room, on its floor or wall, off the doors`, () => {
        const home = modelHomeOf(layout);
        const block = blockOf(layout);
        const state = make(layout);
        const xs = [-300, ...Array.from({ length: 12 }, (_, i) => Math.round(1700 + i * 263)), 5200];
        const ys = [-200, 150, 300, 430, 520, 700, 905, 1300];
        const refused = new Map();
        for (const [cls, u] of PIECES.filter(([, style]) => source === 'shipped' || !style)) {
          for (const at of [{}, { x: 2700 }, ...xs.flatMap((x) => ys.map((y) => ({ x, y })))]) {
            const why = `${layout} ${cls}${u && `/${u}`} at ${at.x}, ${at.y}`;
            const snap = D.snapPlacement(state, cls, at, null, u);
            if (snap.yardRefused) {
              refused.set(`${cls}${u && `/${u}`}`, { cls, u, slot: snap.slot, msg: snap.msg });
              continue;
            }
            holds(home, block, cls, u, snap, why);
            // Let go where it stands, it stays.
            const again = D.snapPlacement(state, cls, { x: snap.x, y: snap.y, plat: snap.plat }, null, u);
            assert.deepEqual([again.x, again.y], [snap.x, snap.y], `${why}: moves when let go again`);
          }
        }
        // A handful of the biggest styles have no place: no wall as wide, or no room as high. They are refused, with words.
        for (const [name, { cls, u, slot, msg }] of refused) {
          const { w, h } = D.furnitureSize(cls, u);
          if (slot === 'wall') assert.ok(!home.pods.some((p) => p.walls.some(([l, r]) => r - l >= w + 1)), `${name}: refused though a wall is wide enough`);
          else assert.ok(!home.pods.some((p) => p.floorY - p.ceilingY > h), `${name}: refused though a room is high enough`);
          assert.ok(msg);
          assert.equal(D.placeFurniture(make(layout), { [cls]: 1 }, cls, { x: 2700 }).ok, true, `${cls}'s plain style has a place`);
        }
        assert.deepEqual([...refused.keys()].filter((k) => !TOO_BIG.includes(k)), []);
      });

      it(`${layout}: a furnished home loads and saves the same, and each room is reached by hand`, () => {
        const home = modelHomeOf(layout);
        const state = make(layout);
        const inv = Object.fromEntries(CLASSES.map((c) => [c, 9]));
        for (const pod of home.pods) for (const cls of ['furniture_chair', 'furniture_rug', 'furniture_table', 'furniture_tablelamp', 'furniture_roomdeco']) {
          const res = D.placeFurniture(state, inv, cls, { x: (pod.standLeft + pod.standRight) / 2, y: pod.floorY - 30 });
          assert.equal(res.ok, true, `${cls} in ${pod.podId}`);
        }
        for (const cls of CLASSES) D.placeFurniture(state, inv, cls, { x: 2000 + (state.placed.length * 137) % 2400, y: 200 + (state.placed.length * 91) % 900 });
        const saved = JSON.parse(JSON.stringify(state));
        const once = JSON.parse(JSON.stringify(D.normalizeHomeDecorState(saved)));
        assert.deepEqual(once.placed, saved.placed);
        assert.deepEqual(JSON.parse(JSON.stringify(D.normalizeHomeDecorState(once))), once);
        assert.equal(once.place, 'model');
        assert.equal(once.layout, layout);
        // The built-in closet is out in the yard, in no room (tests/estate-closet.test.js).
        for (const row of state.placed.filter((r) => r.classTsid !== 'bag_cabinet_estate')) assert.ok(modelRoomAt(home, row.x, row.y), `${row.classTsid} at ${row.x}, ${row.y}`);
      });

      it(`${layout}: an old spot off the floor is brought in, riders with their piece`, () => {
        const state = make(layout);
        const inv = { furniture_table: 1, furniture_tablelamp: 1 };
        const pod = modelHomeOf(layout).main;
        const table = D.placeFurniture(state, inv, 'furniture_table', { x: 2700, y: pod.floorY }).item;
        const lamp = D.placeFurniture(state, inv, 'furniture_tablelamp', { x: table.x, y: table.y - 60 }).item;
        assert.equal(lamp.on, table.id);
        const rise = table.y - lamp.y;
        for (const row of state.placed) { row.x += 9000; row.y += 400; }
        assert.ok(D.fitModelHomeFurniture(state) >= 2);
        assert.ok(modelRoomAt(modelHomeOf(layout), table.x, table.y));
        assert.deepEqual([lamp.x, table.y - lamp.y], [table.x, rise]);
      });

      it(`${layout}: garden spots are told apart by their x and y`, () => {
        const st = C.createModelYardState({}, { layout, room: 1 });
        const spots = C.modelSpots(st);
  assert.ok(spots.length >= 1);        assert.equal(new Set(spots.map((s) => s.x)).size, spots.length);
        // I1323: a place behind is shut until its bed's front has a garden (tests/roof-garden-pair.test.js).
        for (const s of spots.filter((row) => !row.behind)) {
          assert.equal(C.modelSpotAt(st, s.x, s.y).id, s.id);
          assert.equal(C.placementCheck(st, 'proto_patch', s.x, 1, { y: s.y }).ok, s.tall, s.id);
          assert.ok(C.placementCheck(st, 'proto_crop_garden_small', s.x, 1, { y: s.y }).ok, s.id);
        }
        assert.equal(st.items.length, 1, 'one garden stands ready');
        const first = spots[0];
        assert.deepEqual([st.items[0].rx, C.modelSpotY(st, st.items[0])], [first.x, first.y]);
      });
    }
  });
}

describe('a model home beside the others', () => {
  before(() => { for (const l of LAYOUTS) keepModelHome(l, { home: MEASURED[l] }); });

  it('its rooms come from its own row, whatever the scene last said', () => {
    assert.equal(roomPodsFor({ place: 'model', layout: 'alakol-large' }, 'twin').style, 'alakol-large');
    assert.equal(roomPodsFor({ place: 'model', layout: 'alakol-medium' }).style, 'alakol-medium');
    assert.equal(roomPodsFor({ place: 'model', layout: 'elsewhere' }), null);
    assert.equal(roomPodsFor({ place: 'apartment' }, false), null);
    assert.equal(roomPodsFor({ place: 'apartment', bogLayout: 'twin' }).kind, 'bog');
    assert.equal(roomPodsFor({ place: 'treehouse', layout: 'house' }), null);
    assert.equal(roomPodsFor({}), null);
  });

  it('a wall piece let go at the windows goes to the nearest wall, a lamp over the terrace under a roof', () => {
    const state = make('alakol-large');
    const pic = D.snapPlacement(state, 'furniture_painting', { x: 2700, y: 700 });
    assert.ok(pic.x > 3165 && pic.x < 3475, String(pic.x));
    const lamp = D.snapPlacement(state, 'furniture_ceilinglamp', { x: 2500, y: 300 });
    assert.ok([557, 102].includes(lamp.y));
  });

  it('a sofa may stand across the seam of two rooms on one floor', () => {
    const snap = D.snapPlacement(make('alakol-large'), 'furniture_sofa', { x: 2200, y: 900 });
    assert.deepEqual([snap.x, snap.y > 840], [2200, true]);
  });

  it('nothing moves and nothing is placed before the file is here; the address decides the layout', () => {
    const saved = { place: 'model', layout: 'kajuu-large', placed: [{ id: 1, classTsid: 'furniture_chair', x: 2500, y: 700, plat: 'chair' }, { id: 2, classTsid: 'furniture_walldeco', x: 10, y: 20 }], nextId: 3 };
    const state = D.normalizeHomeDecorState(saved);
    assert.deepEqual(state.placed.map((r) => [r.x, r.y]), [[2500, 700], [10, 20]]);
    const inv = { furniture_chair: 1 };
    assert.equal(D.placeFurniture(state, inv, 'furniture_chair', { x: 2500 }).ok, false);
    assert.equal(inv.furniture_chair, 1);
    assert.equal(D.moveFurniture(state, 1, { x: 2600 }).ok, false);
    for (const id of [1, 2]) { D.angleFurniture(state, id); D.toggleForegroundFurniture(state, id); D.flipFurniture(state, id); D.toggleSnapFrameOrientation(state, id); }
    assert.deepEqual(state.placed.map((r) => [r.x, r.y]), [[2500, 700], [10, 20]]);
    assert.deepEqual(D.setModelHomeLayout(state, 'alakol-large'), { ok: true, layout: 'alakol-large', moved: 2 });
    for (const row of state.placed) assert.ok(modelRoomAt(modelHomeOf('alakol-large'), row.x, row.y));
    assert.equal(D.setModelHomeLayout({ place: 'apartment', layout: 'house' }, 'alakol-large').ok, false);
  });

  it('the style and the size are locked', () => {
    const state = make('alakol-medium');
    const was = JSON.stringify(state);
    const inv = { wall_segment: 5 };
    for (const kind of D.TEXTURE_KINDS) assert.equal(D.setHomeTexture(state, kind, D.listTextures(kind)[2].key).ok, false);
    assert.equal(D.setHomeFrameStyle(state, 'andra', { labTier: 5 }).ok, false);
    assert.equal(D.expandInterior(state, inv).ok, false);
    assert.equal(D.unexpandInterior(state, inv).ok, false);
    assert.equal(D.setBogApartmentLayout(state, 'twin').ok, false);
    assert.equal(D.buyApartmentElectricalWork(state, { currants: 9999 }).ok, false);
    assert.deepEqual([JSON.stringify(state), inv.wall_segment], [was, 5]);
  });

  it('stacks rest on the floor they are over, a bag on its own row', () => {
    const state = make('alakol-large');
    assert.deepEqual(D.stackSurfaceAt(state, 2700, 850), { x: 2700, y: 912, on: null });
    assert.deepEqual(D.stackSurfaceAt(state, 2700, 400), { x: 2700, y: 446, on: null });
    const chair = D.placeFurniture(state, { furniture_table: 1 }, 'furniture_table', { x: 2700, y: 446 }).item;
    assert.equal(D.stackSurfaceAt(state, 2700, 350).on, chair.id);
    assert.equal(D.stackSurfaceAt(state, 2700, 850).on, null);
    const bag = { classTsid: 'bag_gift_box', x: 2700, y: 446 + 20, band: 'front' };
    assert.equal(D.settleStacks(state, [bag]), 0);
    assert.deepEqual([bag.y, bag.on], [466, undefined]);
  });

  it('two model homes share nothing: furniture, gardens, ids', () => {
    const seed = { placed: [{ id: 1, classTsid: 'furniture_chair', x: 2500, y: 900 }], houseRadio: { on: true } };
    const a = make('alakol-large', seed);
    const b = make('alakol-large', seed);
    const other = JSON.stringify(b);
    D.moveFurniture(a, 1, { x: 2900 });
    D.placeFurniture(a, { furniture_bed: 1 }, 'furniture_bed', { x: 3600, y: 400 });
    a.houseRadio.on = false;
    assert.equal(JSON.stringify(b), other);

    const yards = [1, 2].map((room) => C.createModelYardState({}, { layout: 'alakol-large', room }));
    const plain = JSON.stringify(yards[1]);
    const pc = { level: 20, imagination: 1e6 };
    assert.equal(C.cultivate(yards[0], pc, 'proto_patch', 1180, { now: 5, y: 1259 }).ok, true);
    yards[0].gardens[1] = { plots: {} };
    C.addWear(yards[0], 1, 9);
    assert.equal(JSON.stringify(yards[1]), plain);
    const refs = (o, out = new Set()) => { if (o && typeof o === 'object') { out.add(o); Object.values(o).forEach((v) => refs(v, out)); } return out; };
    const [one, two] = yards.map((y) => refs(y));
    assert.deepEqual([...one].filter((o) => two.has(o) && !Object.isFrozen(o)), []);
    const ids = [C.createCultivationState(), C.createBackYardState(), { ...C.createBalconyState(), homeRoom: 1 }, { ...C.createTreeYardState(), homeRoom: 1 }, { ...C.createBogCellarState(), homeRoom: 1 }, ...yards].map((st) => C.restoreJobId({ id: 1, cycle: 1 }, st));
    assert.equal(new Set(ids).size, ids.length, ids.join());
    assert.equal(ids.at(-1), 'home-proto-model2-1-1');
    assert.equal(C.depleteCultivation(yards[1], 1).jobId, 'home-proto-model2-1-1');
  });
});

describe('a model home\'s gardens', () => {
  before(() => { for (const l of LAYOUTS) keepModelHome(l, { home: MEASURED[l] }); });
  const large = (seed = {}, room = 1) => C.createModelYardState(seed, { layout: 'alakol-large', room });

  it('takes a Patch or a garden that fits, one a spot, at the usual prices', () => {
    const st = large();
    assert.deepEqual(st.items.map((r) => [r.protoClass, r.rx]), [['proto_crop_garden_medium', 2560]]);
    assert.deepEqual(C.cultivationChoices(st, { level: 60, imagination: 1e6 }).map((c) => c.protoClass).sort(), ['proto_crop_garden_large', 'proto_crop_garden_medium', 'proto_crop_garden_small', 'proto_herb_garden_large', 'proto_herb_garden_medium', 'proto_herb_garden_small', 'proto_patch']);
    assert.equal(C.cultivationCost(st, 'proto_crop_garden_small'), Math.round(1.15 * 500));
    const pc = { level: 60, imagination: 1e6 };
    assert.equal(C.cultivate(st, pc, 'proto_crop_garden_large', 1180, { y: 1259 }).msg, C.MODEL_YARD_TEXT.tooBig);
    // The roof's beds lie over the yard: y tells them apart, and the thing goes to the spot's middle.
    const roof = C.cultivate(st, pc, 'proto_crop_garden_large', 2430, { y: 400 });
    assert.deepEqual([roof.ok, roof.item.rx, C.modelSpotY(st, roof.item), C.modelGardenStyle(st, roof.item)], [true, 2400, 412, 'none']);
    assert.equal(C.modelGardenStyle(st, st.items[0]), '');
    assert.equal(C.cultivate(st, pc, 'proto_patch', 2400, { y: 400 }).reason, 'overlap');
    assert.equal(C.cultivate(st, pc, 'proto_patch', 1900, { y: 1270 }).reason, 'edge');
    assert.equal(C.cultivate(st, pc, 'proto_beryl_rock', 1180, { y: 1259 }).ok, false);
    assert.equal(C.nudgeCultivation(st, roof.item.id, 2900, ['nudgery_1'], { y: 412 }).ok, false, 'the second roof bed is smaller');
    assert.equal(C.cultivate(st, pc, 'proto_patch', 2900, { y: 412 }).msg, C.MODEL_YARD_TEXT.noTree);
    assert.equal(C.nearestFreeRx(st, 'proto_patch', 2700), 1180);
    assert.equal(C.nearestFreeRx(st, 'proto_crop_garden_medium', 2700), 2900);
    assert.equal(C.cultivate(st, pc, 'proto_herb_garden_medium', 2900, { y: 412 }).ok, true);
    assert.equal(C.cultivate(st, pc, 'proto_patch', 1180, { y: 1259 }).ok, true);
    assert.ok(C.cultivationChoices(st, pc).every((c) => c.reason === C.MODEL_YARD_TEXT.full));
  });

  it('has no Tower, fixtures or expansions', () => {
    const st = large();
    const was = JSON.stringify(st);
    for (const id of ['rock', 'mailbox', 'dispatcher', 'radio']) assert.equal(C.fixtureRx(st, id, { at: { mailboxX: 5 } }), null);
    assert.equal(C.putAwayDispatcher(st), false);
    assert.equal(C.putOutDispatcher(st).ok, false);
    assert.equal(C.putOutRadio(st).ok, false);
    assert.equal(C.setRadioState(st, { on: true }), null);
    assert.equal(C.expandYard(st, { imagination: 1e9 }, 'left').ok, false);
    assert.equal(C.cultivate(st, { level: 60, imagination: 1e9 }, C.TOWER_CULTIVATION.protoClass, 2560).ok, false);
    assert.equal(JSON.stringify(st), was);
  });

  it('a save loaded and saved again is the same, planted, worn and restored', () => {
    const st = large({}, 7);
    C.cultivate(st, { level: 60, imagination: 1e6 }, 'proto_patch', 2400, { y: 412, now: 9 });
    st.gardens[1] = JSON.parse(JSON.stringify(createGarden({ cols: 4, rows: 2 })));
    C.addWear(st, 1, 12);
    C.depleteCultivation(st, 2);
    C.restoreCultivation(st, 2, { now: 11 });
    const saved = JSON.parse(JSON.stringify(st));
    const back = C.normalizeCultivationState(saved);
    assert.deepEqual(JSON.parse(JSON.stringify(back)), saved);
    assert.equal(back.homeRoom, 7);
    assert.notEqual(back.gardens[1], saved.gardens[1]);
    // Emptied by hand, it stays empty: the ready garden comes once.
    for (const row of [...back.items]) C.removeCultivation(back, row.id);
    assert.deepEqual(C.normalizeCultivationState(JSON.parse(JSON.stringify(back))).items, []);
  });

  it('given up, it returns what an apartment does: every piece, and each plot as garden.js says', () => {
    const state = make('alakol-large');
    const inv = { furniture_table: 1, furniture_tablelamp: 1, furniture_painting: 1, furniture_ceilinglamp: 1 };
    for (const cls of Object.keys(inv)) assert.equal(D.placeFurniture(state, inv, cls, { x: 3650, y: 820 }).ok, true, cls);
    while (state.placed.length) assert.equal(D.pickUpFurniture(state, state.placed[0].id).ok, true);
    assert.deepEqual(state.storage, { furniture_table: 1, furniture_tablelamp: 1, furniture_painting: 1, furniture_ceilinglamp: 1 });
    // The same plots in an apartment's balcony and in a model home, after a save: the same comes back.
    const garden = createGarden({ cols: 2, rows: 2 });
    Object.assign(garden.plots['1-1'], { state: 'seeds', seed: SEED });
    Object.assign(garden.plots['2-1'], { state: 'crop', seed: SEED });
    const back = (st) => Object.values(C.normalizeCultivationState(JSON.parse(JSON.stringify({ ...st, gardens: { 1: garden } }))).gardens).flatMap((g) => Object.values(g.plots).map((plot) => plotGivenBack(plot, g.gardenType)));
    assert.deepEqual(back(large()), back(C.createBalconyState({ items: [{ id: 1, protoClass: 'proto_crop_garden_small', rx: 300 }] })));
    assert.deepEqual(back(large()).filter(Boolean).map((r) => r.classTsid)[0], SEED);
  });

  it('waits for the file: a new home has its garden once, a saved one loses nothing', () => {
    const early = C.createModelYardState({}, { layout: 'kajuu-large', room: 3 });
    assert.deepEqual([early.items, early.fresh], [[], true]);
    assert.equal(C.cultivate(early, { level: 60, imagination: 1e6 }, 'proto_patch', 100).ok, false);
    const kept = C.normalizeCultivationState(JSON.parse(JSON.stringify(early)));
    assert.equal(C.setModelYardLayout(kept, 'alakol-medium'), true);
    assert.deepEqual([kept.items.length, kept.items[0].rx, 'fresh' in kept], [1, 1260, false]);
    const saved = { yard: 'model', layout: 'kajuu-large', homeRoom: 3, items: [{ id: 4, protoClass: 'proto_patch', rx: 77 }], gardens: { 4: { plots: {} } }, nextId: 5 };
    const st = C.normalizeCultivationState(saved);
    assert.equal(st.items[0].rx, 77);
    C.setModelYardLayout(st, 'alakol-medium');
    assert.deepEqual([st.items.map((r) => [r.id, r.rx]), Object.keys(st.gardens)], [[[4, 1260]], ['4']]);
  });

  it('rooms are read one height each, doors and seams with them', () => {
    const pods = modelHomePods(MEASURED['alakol-large']);
    const living = pods.find((p) => p.podId === 'living');
    assert.deepEqual([living.left, living.right, living.standLeft, living.standRight, living.doors.length], [2030, 4380, 2150, 3154, 2]);
    assert.equal(pods.find((p) => p.podId === 'back').entrance, true);
    assert.equal(pods.find((p) => p.podId === 'roof').doors.length, 0);
    assert.equal(modelNearestRoom(modelHomeOf('alakol-large')).podId, 'back');
    assert.equal(keepModelHome('', MEASURED['alakol-large']), false);
    assert.equal(keepModelHome('alakol-huge', {}), false);
  });
});
