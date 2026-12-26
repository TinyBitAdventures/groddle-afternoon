/**
 * Lane annexroof (Austin 2026-12-11, previewing the Library's reading room: the starter Reading Table stood in front
 * of the middle bay and hid its name, "Maybe we bump the table down a bit so it doesn't cover up the shelf name?").
 * The starter kit (js/group-hall-library.js LIBRARY_STARTER) covers no bay's name: the table stands lower than the
 * front plat's line, at the floor's front edge (home-decor.js frontSink), and the armchair and its lamp (which hid
 * the third bay's name) stand under the second window. A room the first kit set out is moved the same way while
 * its pieces stand where that kit put them; a piece a player placed is left alone. Named bays keep their names on the plinth (#1597: an unnamed one shows its number on its arch).
 * Run: node --test tests/hall-library-bay-names.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Display, fakePixi } from './fake-scene.js';
import {
  LIBRARY_BAY_LABEL,
  LIBRARY_BAY_NUMBER,
  LIBRARY_EXIT,
  LIBRARY_ROOM,
  LIBRARY_STARTER,
  LIBRARY_STARTER_BEFORE,
  LIBRARY_TEXT,
  libraryBayLabelBox,
  libraryBaySign,
  libraryClearOfDoor,
  libraryRoomDecor,
} from '../public/js/group-hall-library.js?v=218f2bf6';
import { FRONT_SINK_MAX, INTERIOR, createHomeDecorState, frontSink, furnitureSize, moveFurniture, platLineY, restY } from '../public/js/home-decor.js?v=11e29278';
import { demoAccount } from '../public/js/features/hall-books-feature.js?v=4c7c2528';
import { hallLibraryFeature as L } from '../public/js/features/hall-library-feature.js?v=cbdb4fa9';

globalThis.PIXI = fakePixi;

/** A placed piece's art box (room px): its bottom middle at (x, y). */
const box = (row) => {
  const { w, h } = furnitureSize(row.classTsid, row.upgradeId);
  return { l: row.x - w / 2, r: row.x + w / 2, t: row.y - h, b: row.y };
};
const overlaps = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
/** Every bay's name box: "Bay n", and the longest name a bay can have. */
const labels = () => LIBRARY_ROOM.bays.flatMap((B) => [libraryBayLabelBox(B.bay, LIBRARY_TEXT.bay(B.bay)), libraryBayLabelBox(B.bay)].map((b) => ({ bay: B.bay, ...b })));
const covered = (room) => room.placed.flatMap((row) => labels().filter((l) => overlaps(box(row), l)).map((l) => `${row.classTsid} over bay ${l.bay}'s name ${JSON.stringify(l)}`));

describe('the starter kit covers no bay\'s name (LIBRARY_STARTER)', () => {
  it('a new Library: no piece over any bay\'s name, "Bay n" or the longest a bay can have', () => {
    const room = libraryRoomDecor(null);
    assert.equal(room.placed.length, LIBRARY_STARTER.length);
    assert.deepEqual(covered(room), []);
  });

  it('the table stands on the front plat, lower than its line, on the floor in front of the walk line; off the door and the armchair', () => {
    const room = libraryRoomDecor(null);
    const table = room.placed.find((r) => r.classTsid === 'library_furniture_table');
    const chair = room.placed.find((r) => r.classTsid === 'library_furniture_armchair');
    assert.equal(table.plat, 'front');
    assert.ok(table.sink > 0 && table.sink <= FRONT_SINK_MAX);
    assert.equal(table.y, restY(table.classTsid, 'front') + table.sink);
    assert.ok(table.y > platLineY('front') && table.y <= INTERIOR.floorFront, 'between the front line and the floor\'s front edge');
    assert.ok(table.y - furnitureSize(table.classTsid).h > Math.max(...labels().map((l) => l.b)), 'its top under every name');
    assert.equal(libraryClearOfDoor(structuredClone(room)), 0, 'nothing on the way out');
    assert.ok(box(table).l > LIBRARY_EXIT.x + LIBRARY_EXIT.w / 2);
    assert.equal(box(table).r <= box(chair).l, true, 'the armchair beside it, not under it');
  });

  it('kept: the site\'s copy of the room reads back the same (the table\'s sink saved with it)', () => {
    const room = libraryRoomDecor(null);
    const again = libraryRoomDecor(JSON.parse(JSON.stringify(room)));
    assert.deepEqual(again.placed.map((r) => [r.classTsid, r.x, r.y, r.plat]), room.placed.map((r) => [r.classTsid, r.x, r.y, r.plat]));
    assert.deepEqual(covered(again), []);
  });

  it('moved by a player, the table stands on its plat again (a sink is only the layout\'s)', () => {
    const room = createHomeDecorState(libraryRoomDecor(null));
    const table = room.placed.find((r) => r.classTsid === 'library_furniture_table');
    assert.ok(frontSink(table) > 0);
    moveFurniture(room, table.id, { x: 700 });
    assert.equal(table.sink, undefined);
    assert.equal(table.y, restY(table.classTsid, 'front'));
    assert.equal(frontSink({ sink: 99 }, 'front'), FRONT_SINK_MAX, 'never past the floor\'s front edge');
    assert.equal(frontSink({ sink: 10 }, 'chair'), 0, 'only on the front plat');
  });
});

describe('a Library set out by the first kit', () => {
  /** The room as the library408 kit set it out (its rows as the site keeps them). */
  const firstKit = () => {
    const placed = [
      { id: 1, classTsid: 'library_furniture_ladder', x: 1240, plat: 'bookshelf' },
      { id: 2, classTsid: 'library_furniture_card_catalog', x: 1333, plat: 'chair' },
      { id: 3, classTsid: 'library_furniture_globe', x: 588, plat: 'chair' },
      ...LIBRARY_STARTER_BEFORE.map((r, i) => ({ id: 4 + i, ...r, facingRight: r.classTsid !== 'library_furniture_armchair' })),
    ].map((r) => ({ ...r, y: restY(r.classTsid, r.plat), z: r.id }));
    return { placed, storage: {}, nextId: 10, geo: 2 };
  };

  it('its table, armchair and lamp still where that kit put them: moved to the new spots, no name covered', () => {
    const before = createHomeDecorState({ ...firstKit(), layout: 'house', wallSegments: 10, place: 'library' });
    assert.ok(covered(before).length > 0, 'the first kit hid names (the table "Bay 2", the armchair "Bay 3")');
    const room = libraryRoomDecor(firstKit());
    for (const want of LIBRARY_STARTER.filter((r) => LIBRARY_STARTER_BEFORE.some((b) => b.classTsid === r.classTsid))) {
      const row = room.placed.find((r) => r.classTsid === want.classTsid);
      assert.deepEqual([row.x, row.plat, row.sink ?? 0], [want.x, want.plat, want.sink ?? 0], want.classTsid);
    }
    assert.deepEqual(covered(room), []);
  });

  it('a piece a player placed elsewhere is left alone', () => {
    const d = firstKit();
    d.placed.find((r) => r.classTsid === 'library_furniture_armchair').x = 400;
    const room = libraryRoomDecor(d);
    assert.equal(room.placed.find((r) => r.classTsid === 'library_furniture_armchair').x, 400, 'the player\'s armchair');
    assert.equal(room.placed.find((r) => r.classTsid === 'library_furniture_table').x, LIBRARY_STARTER.find((r) => r.classTsid === 'library_furniture_table').x);
  });
});

describe('#1597: each bay\'s sign (features/hall-library-feature.js)', () => {
  it('an unnamed bay\'s number on its arch\'s crown; a named bay\'s name on its plinth, in its box', () => {
    const layer = new Display();
    const engine = { PIXI: fakePixi, entityLayer: layer, setData() {}, register: (t) => t, unregister() {}, query: () => null };
    L._reset();
    L.hallLibraryShown({ job: '692', group: 1, name: 'Zebra Club', background: null }, engine);
    for (const B of LIBRARY_ROOM.bays) {
      const label = layer.children.find((c) => c.label === `hall-library-bay-${B.bay}-name`);
      assert.ok(label, `bay ${B.bay}`);
      assert.equal(label.y, B.outer[1] + LIBRARY_BAY_NUMBER.dy, 'on the arch\'s crown');
    }
    L._reset();
    for (const B of LIBRARY_ROOM.bays) {
      const sign = libraryBaySign(B.bay, LIBRARY_TEXT.bay(B.bay));
      assert.equal(sign.y, B.outer[1] + B.outer[3] - 8, 'a name on the plinth, as before');
      assert.equal(LIBRARY_BAY_LABEL.dy, -8);
      const b = libraryBayLabelBox(B.bay, sign.text);
      assert.ok(sign.x > b.l && sign.x < b.r && sign.y > b.t && sign.y < b.b);
    }
  });
});

describe('a renamed bay\'s name is painted at once, at night too (features/hall-library-feature.js redrawLifted)', () => {
  const wait = (ms = 10) => new Promise((r) => setTimeout(r, ms));
  /** The room up, its names lifted over the night's dark as js/home-night.js liftText does (a RenderLayer in a render group). */
  async function nightRoom() {
    const layer = new Display();
    const acc = demoAccount({ groupName: 'Zebra Club', library: true, officer: true });
    const engine = { mode: 'multiplayer', PIXI: fakePixi, entityLayer: layer, data: {}, setData() {}, toast() {}, register: (t) => t, unregister() {}, streetTsid: 'HALLLIB_692', query: (hook) => (hook === 'hallBooksAccount' ? acc : null) };
    L._reset();
    L.hallLibraryShown({ job: '692', group: 1, name: 'Zebra Club', background: null }, engine);
    await wait();
    const group = { structureDidChange: false };
    const night = { label: 'home-night-text', parentRenderGroup: group };
    const names = layer.children.filter((c) => /^hall-library-bay-\d-name$/.test(c.label || ''));
    for (const n of names) n.parentRenderLayer = night;
    return { engine, group, names };
  }

  it('an officer renames a bay: its painted name changes and its night layer is drawn again', async () => {
    const { engine, group, names } = await nightRoom();
    group.structureDidChange = false;
    await L._api(engine).nameBay(2, 'Zz Poetry');
    assert.equal(names[1].text, 'Zz Poetry');
    assert.equal(group.structureDidChange, true, 'the lifted name drawn again with its new words');
    L._reset();
  });

  it('a name newly lifted over the dark is drawn again for its first seconds there (its font can land late)', async () => {
    const { engine, group } = await nightRoom();
    let draws = 0;
    for (let t = 1; t <= 6; t += 1) {
      group.structureDidChange = false;
      L.onTick(16, 1e6 + t * 1100, engine);
      if (group.structureDidChange) draws += 1;
    }
    assert.ok(draws >= 1 && draws <= 3, `${draws} draws`);
    L._reset();
  });
});
