// #970: in the Meadow Community Machine Room the Notice Board drew over the Metal Machine:
// machine-rooms-feature.js gave every room machine zIndex 8, under the board's itemZ 10.5. In Glitch the
// board is a background item (bag_notice_board.js 260 in_background true) and the machines normal items
// (metalmaker.js 1730 in_background false), so the machines draw in front.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { itemZ } from '../public/js/item-bands.js?v=66a98f62';
import { MACHINE_ROOM_BOARD, MACHINE_ROOM_LAYOUTS, hallRoomLayout } from '../public/js/machine-rooms.js?v=258b000d';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(root, 'public/js/features/machine-rooms-feature.js'), 'utf8');
const body = (name) => {
  const at = src.indexOf(`function ${name}(`);
  return src.slice(at, src.indexOf('\n}\n', at));
};
const boardZ = itemZ('bag_notice_board', 0.5); // street-furniture-feature.js buildBoard

test('#970 room machines take their own item band, never a fixed number', () => {
  assert.match(body('spawnMachines'), /sprite\.zIndex = itemZ\(def\.classTsid\);/);
  assert.match(body('spawnFx'), /fx\.zIndex = itemZ\(m\.def\.classTsid, 0\.5\);/);
});

test('#970 every room machine draws over the Notice Board (Meadow, Besara, Forest, Group Hall rooms)', () => {
  const layouts = [...Object.values(MACHINE_ROOM_LAYOUTS), hallRoomLayout('1')];
  const meadowMetal = MACHINE_ROOM_LAYOUTS.GCR101Q98A12EHH.machines.find((m) => m.classTsid === 'metalmaker');
  assert.ok(Math.abs(meadowMetal.x - MACHINE_ROOM_BOARD.x) < 106 + 60, 'the Metal Machine stands under the board');
  for (const layout of layouts) {
    for (const m of layout.machines) {
      assert.ok(itemZ(m.classTsid) > boardZ, `${layout.label} ${m.classTsid}`);
      assert.ok(itemZ(m.classTsid, 0.5) > itemZ(m.classTsid), 'its bar over it');
    }
  }
});
