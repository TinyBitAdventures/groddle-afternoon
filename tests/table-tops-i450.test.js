import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  createHomeDecorState, flipFurniture, furnitureSize, holdsSmallDeco, moveFurniture, normalizeHomeDecorState, pickUpFurniture, pieceArt, placeFurniture,
  renderOrder, reseatRiders, restY, setBogApartmentLayout, smallDecoBase, snapPlacement, surfaceHeight,
} from '../public/js/home-decor.js?v=18d33cfb';
import { swapFurniture } from '../public/js/home-arrange.js?v=ec5e4e4d';
import { moveGroup, saveLayout, useLayout } from '../public/js/home-steward.js?v=d37bdb07';
import { bogBuiltInShelves } from '../public/js/bog-apartment.js?v=1f7f2b49';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades.js?v=f37be910';
import { DECO_BASES, TOP_FACES } from '../public/js/table-tops-data.js?v=ff7d1b5a';
import { DEPTH_GIVE, artKey, decoBase, standOn, topFaces } from '../public/js/table-tops.js?v=1d6e704d';

const DECO = 'furniture_roomdeco';
const PLANT = '683';
const JARS = '330';
const SCREEN = '173';

function room(pieces = []) {
  const s = createHomeDecorState({ wallSegments: 7 });
  const inv = {};
  const ids = pieces.map(([cls, at, style = '']) => {
    inv[cls] = 1;
    const res = placeFurniture(s, inv, cls, at);
    assert.equal(res.ok, true, res.msg);
    if (style) {
      res.item.upgradeId = style;
      moveFurniture(s, res.item.id, { x: at.x, y: at.y ?? res.item.y });
    }
    return res.item.id;
  });
  return { s, ids, row: (id) => s.placed.find((r) => r.id === id) };
}

/** Where a piece's front foot is drawn, and its face's edges, in room y. */
const footY = (row) => row.y - smallDecoBase(row.classTsid, row.upgradeId).pad;
const faceY = (host, i = 0) => {
  const f = topFaces(pieceArt(host.classTsid, host.upgradeId))[i];
  return { back: host.y - f.back, front: host.y - f.front };
};

test('the tops and the bases are measured on the art, and the data is what the tool measures now', () => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('../tools/table-tops/build.mjs', import.meta.url)), '--check'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  for (const [key, rows] of Object.entries(TOP_FACES)) {
    for (const [back, front, x1, x2] of rows) assert.ok(back > front && front >= 0 && x1 < x2, key);
  }
});

test('every piece of furniture named still has art, and every decoration that stands on things is a Room Decoration', () => {
  const pub = (key) => fileURLToPath(new URL(`../public/assets/${key.startsWith('decos/') ? '' : 'sprites/'}${key}@3x.webp`, import.meta.url));
  for (const key of [...Object.keys(TOP_FACES), ...Object.keys(DECO_BASES)]) assert.ok(existsSync(pub(key)), key);
  const styles = Object.keys(FURNITURE_UPGRADES[DECO].upgrades).filter((id) => smallDecoBase(DECO, id));
  assert.equal(styles.length, Object.keys(DECO_BASES).length);
  for (const id of styles) assert.ok(furnitureSize(DECO, id).h <= 160, id);
});

test('on every top every decoration that fits stands with all its feet on the face, so nothing floats or sinks', () => {
  let pairs = 0;
  for (const key of Object.keys(TOP_FACES)) {
    for (const face of topFaces({ path: key })) {
      for (const deco of Object.keys(DECO_BASES)) {
        const base = decoBase({ path: deco });
        const s = standOn(face, base);
        if (!s) continue;
        pairs += 1;
        const front = s.h + base.pad;
        assert.ok(front >= Math.floor(face.front), `${deco} hangs over the front of ${key}`);
        assert.ok(front + base.depth <= face.back + DEPTH_GIVE + 0.5, `${deco} floats behind ${key}`);
        assert.ok(s.x1 + base.x1 >= face.x1 - 1 && s.x2 + base.x2 <= face.x2 + 1, `${deco} hangs off the end of ${key}`);
      }
    }
  }
  assert.ok(pairs > 2000, String(pairs));
});

test('a plant let go over a table stands on it, and one let go lower stays on the floor in front', () => {
  const { s, ids: [table, plant], row } = room([['furniture_table', { x: 500 }], [DECO, { x: 760 }, PLANT]]);
  const host = row(table);
  const top = faceY(host);
  moveFurniture(s, plant, { x: 480, y: top.front });
  assert.equal(row(plant).on, table);
  assert.equal(row(plant).x, 480);
  assert.ok(footY(row(plant)) > top.back && footY(row(plant)) <= top.front);
  assert.equal(row(plant).plat, undefined);
  // Held higher it comes down to the same line.
  const y = row(plant).y;
  moveFurniture(s, plant, { x: 520, y: y - 60 });
  assert.deepEqual([row(plant).x, row(plant).y, row(plant).on], [520, y, table]);
  // Lower than the top: the floor, under the pointer.
  for (const at of [y + 13, y + 40, host.y, restY(DECO, 'front', PLANT)]) {
    moveFurniture(s, plant, { x: 520, y: at });
    assert.equal(row(plant).on, null, String(at - y));
    assert.ok(row(plant).plat);
    assert.equal(row(plant).x, 520);
  }
  // Beside the table: the floor.
  moveFurniture(s, plant, { x: 760, y });
  assert.equal(row(plant).on, null);
});

test('a plant meant for the floor in front of a low wall shelf does not jump up', () => {
  const { s, ids: [shelf, plant], row } = room([['furniture_shelf', { x: 500, y: 470 }], [DECO, { x: 760 }, PLANT]]);
  const line = snapPlacement(s, DECO, { x: 500, y: row(shelf).y - 30 }, plant, PLANT);
  assert.equal(line.on, shelf);
  for (let y = line.y + 13; y < 660; y += 7) assert.equal(snapPlacement(s, DECO, { x: 500, y }, plant, PLANT).on, null, String(y));
});

test('screens, statues, pillars, the plain tall plant and lamps stay on the floor', () => {
  const { s, ids: [table], row } = room([['furniture_table', { x: 500 }]]);
  const y = row(table).y - surfaceHeight('furniture_table');
  for (const id of ['', '137', '156', SCREEN, '206', '311', '435', '459', '553', '619', '193']) {
    const at = snapPlacement(s, DECO, { x: 500, y }, null, id);
    assert.equal(at.on, null, id || 'plain');
    assert.ok(at.plat);
  }
  assert.equal(snapPlacement(s, 'furniture_floorlamp', { x: 500, y }).on, null);
});

test('nothing goes on a seat, on a hearth or inside a Bookcase', () => {
  for (const cls of ['furniture_chair', 'furniture_armchair', 'furniture_bed', 'furniture_sofa']) {
    const { s, ids: [seat], row } = room([[cls, { x: 500 }]]);
    const y = row(seat).y - surfaceHeight(cls);
    assert.equal(snapPlacement(s, DECO, { x: 500, y }, null, PLANT).on, null, cls);
  }
  const { s, ids: [book], row } = room([['furniture_bookcase', { x: 500 }]]);
  const height = furnitureSize('furniture_bookcase').h;
  assert.equal(snapPlacement(s, DECO, { x: 500, y: row(book).y - height * 0.45 }, null, PLANT).on, null);
  const top = snapPlacement(s, DECO, { x: 500, y: row(book).y - height }, null, PLANT);
  assert.equal(top.on, book);
});

test('the rolltop desk has its writing surface and a line along its very top', () => {
  const { s, ids: [desk], row } = room([['furniture_desk', { x: 500 }, '69']]);
  const [writing, top] = topFaces(pieceArt('furniture_desk', '69'));
  const low = snapPlacement(s, DECO, { x: 480, y: row(desk).y - writing.front }, null, PLANT);
  const high = snapPlacement(s, DECO, { x: 480, y: row(desk).y - top.front }, null, PLANT);
  assert.deepEqual([low.on, high.on], [desk, desk]);
  assert.ok(low.y - high.y > 30);
});

test('a group too deep for a thin top goes to the floor, and one near an end is brought in over it', () => {
  const { s, ids: [cab, table], row } = room([['bag_furniture_cabinet', { x: 400 }], ['furniture_table', { x: 750 }]]);
  const capY = row(cab).y - furnitureSize('bag_furniture_cabinet').h;
  assert.equal(snapPlacement(s, DECO, { x: 400, y: capY }, null, JARS).on, null);
  const [f] = topFaces(pieceArt('furniture_table', ''));
  const end = snapPlacement(s, DECO, { x: 750 + f.x2, y: row(table).y - f.front }, null, JARS);
  assert.equal(end.on, table);
  assert.ok(end.x + smallDecoBase(DECO, JARS).x2 <= 750 + f.x2);
});

test('things on a table move with it, are picked up with it, and draw just over it', () => {
  const { s, ids: [table, plant], row } = room([['furniture_table', { x: 500 }], [DECO, { x: 760 }, PLANT]]);
  moveFurniture(s, plant, { x: 520, y: row(table).y - 70 });
  const was = { ...row(plant) };
  moveFurniture(s, table, { x: 600 });
  assert.equal(row(plant).x, was.x + 100);
  assert.equal(row(plant).on, table);
  const order = renderOrder(s).map((r) => r.id);
  assert.equal(order.indexOf(plant), order.indexOf(table) + 1);
  // A nudge along keeps it on the top.
  moveFurniture(s, plant, { x: row(plant).x - 10 });
  assert.equal(row(plant).on, table);
  const res = pickUpFurniture(s, table);
  assert.deepEqual(res.lifted.sort(), [DECO, 'furniture_table']);
  assert.equal(s.styles[DECO][0].upgradeId, PLANT);
});

test('a new style of table, a turned one or an older save sets what stands on it on its top again', () => {
  const { s, ids: [table, plant, vase], row } = room([['furniture_table', { x: 500 }], [DECO, { x: 760 }, PLANT], ['furniture_tabledeco', { x: 800 }]]);
  moveFurniture(s, plant, { x: 470, y: row(table).y - 70 });
  moveFurniture(s, vase, { x: 540, y: row(table).y - 70 });
  assert.deepEqual([row(plant).on, row(vase).on], [table, table]);
  row(table).upgradeId = '363';
  moveFurniture(s, table, { x: 500, y: row(table).y, plat: row(table).plat });
  reseatRiders(s, table, { all: true });
  const f = faceY(row(table));
  assert.ok(footY(row(plant)) > f.back && footY(row(plant)) <= f.front);
  assert.equal(row(vase).y, row(table).y - surfaceHeight('furniture_table', '363'));
  // The save keeps it, and loading twice changes nothing.
  const once = normalizeHomeDecorState(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(once.placed, s.placed);
  // One whose height is off (a top measured again since) is set right as the save loads.
  const off = JSON.parse(JSON.stringify(s));
  off.placed.find((r) => r.id === plant).y -= 9;
  assert.equal(normalizeHomeDecorState(off).placed.find((r) => r.id === plant).y, row(plant).y);
  // Its own new style that is too tall comes down to the floor.
  row(plant).upgradeId = '137';
  moveFurniture(s, plant, { x: row(plant).x, y: row(plant).y });
  assert.equal(row(plant).on, null);
  assert.ok(row(plant).plat);
});

test('a piece turned round keeps what stands on it over its top', () => {
  const { s, ids: [cat, plant], row } = room([['furniture_coffeetable', { x: 500 }, '698'], [DECO, { x: 760 }, PLANT]]);
  const [f] = topFaces(pieceArt('furniture_coffeetable', '698'));
  moveFurniture(s, plant, { x: 500 + f.x1, y: row(cat).y - f.front });
  assert.equal(row(plant).on, cat);
  row(cat).facingRight = false;
  reseatRiders(s, cat);
  const b = smallDecoBase(DECO, PLANT);
  assert.ok(row(plant).x + b.x1 >= 500 - f.x2 && row(plant).x + b.x2 <= 500 - f.x1);
  const was = row(plant).facingRight;
  if (flipFurniture(s, plant).ok) assert.notEqual(row(plant).facingRight, was);
  assert.equal(row(plant).on, cat);
});

test('a style with no top any more sets a decoration down on the floor', () => {
  const { s, ids: [table, plant], row } = room([['furniture_coffeetable', { x: 500 }], [DECO, { x: 760 }, PLANT]]);
  moveFurniture(s, plant, { x: 500, y: row(table).y - surfaceHeight('furniture_coffeetable') });
  assert.equal(row(plant).on, table);
  row(table).upgradeId = '9323';
  reseatRiders(s, table, { all: true });
  assert.equal(row(plant).on, null);
  assert.equal(row(plant).y, restY(DECO, row(plant).plat, PLANT));
});

test('undo spots, swaps, groups and saved layouts keep a decoration on its top', () => {
  const { s, ids: [table, plant, pot, lamp], row } = room([['furniture_table', { x: 500 }], [DECO, { x: 760 }, PLANT], [DECO, { x: 850 }, '494'], ['furniture_floorlamp', { x: 900 }]]);
  moveFurniture(s, plant, { x: 460, y: row(table).y - 70 });
  moveFurniture(s, pot, { x: 540, y: row(table).y - 70 });
  const up = { x: row(plant).x, y: row(plant).y };
  const again = snapPlacement(s, DECO, up, plant, PLANT);
  assert.deepEqual([again.x, again.y, again.on], [up.x, up.y, table]);
  assert.equal(moveGroup(s, [plant, pot], 6, 0).ok, true);
  assert.deepEqual([row(plant).on, row(pot).on], [table, table]);
  assert.equal(swapFurniture(s, plant, pot).ok, true);
  assert.deepEqual([row(plant).on, row(pot).on], [table, table]);
  assert.equal(saveLayout(s, 0, 'Tea').ok, true);
  const kept = { ...row(plant) };
  moveFurniture(s, plant, { x: 900, plat: 'bookshelf' });
  assert.equal(row(plant).on, null);
  const used = useLayout(s, 0);
  assert.equal(used.missed, 0);
  assert.deepEqual([row(plant).x, row(plant).y, row(plant).on], [kept.x, kept.y, table]);
  assert.ok(row(lamp));
});

test('a plant stands on a Bog Apartment built-in shelf, on its own measured top, and stays there on a reload', () => {
  const s = createHomeDecorState({ place: 'apartment', look: 1, wallSegments: 7 });
  assert.equal(setBogApartmentLayout(s, 'twin').ok, true);
  const [shelf] = bogBuiltInShelves('twin');
  const inv = { [DECO]: 1 };
  const { item } = placeFurniture(s, inv, DECO, { x: shelf.left + 60, y: shelf.top });
  item.upgradeId = '684';
  moveFurniture(s, item.id, { x: shelf.left + 60, y: shelf.top });
  assert.deepEqual([item.on, item.builtInShelf], [null, true]);
  // One too tall for the room over that shelf stays on the floor.
  assert.notEqual(snapPlacement(s, DECO, { x: shelf.left + 60, y: shelf.top }, null, '332').builtInShelf, true);
  const front = shelf.foot - (36.7 / 60) * shelf.h;
  const back = shelf.foot - (55 / 60) * shelf.h;
  assert.ok(footY(item) <= front + 1 && footY(item) >= back - 1, `${footY(item)} not in ${back}..${front}`);
  const loaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(s))).placed[0];
  assert.deepEqual([loaded.x, loaded.y, loaded.builtInShelf], [item.x, item.y, true]);
});

test('art keys drop the folder, the size and the ending', () => {
  assert.equal(artKey('assets/sprites/furniture/upgrades/furniture_table/59@1.5x.webp'), 'furniture/upgrades/furniture_table/59');
  assert.equal(artKey('assets/decos/groddle/wall_shelf1.webp'), 'decos/groddle/wall_shelf1');
});

test('a table, a shelf and a cabinet hold small decorations; a chair, a rug and another plant do not', () => {
  for (const cls of ['furniture_table', 'furniture_shelf', 'bag_furniture_smallcabinet']) assert.equal(holdsSmallDeco({ classTsid: cls }), true, cls);
  for (const cls of ['furniture_chair', 'furniture_rug', DECO]) assert.equal(holdsSmallDeco({ classTsid: cls }), false, cls);
  assert.equal(holdsSmallDeco(null), false);
});
