/**
 * Global chat 2026-11-30: "Does your OK cabinet look like it is floating?" The Homesteader grant puts
 * bag_cabinet_ok_3_3 in furniture storage (Marylpole Mount lots). Placed in a house, an old cabinet
 * stood its art's bottom on the bookshelf line (the wall's base, 65 px over the walk line), while a
 * 2012 Cabinet stands its foot (-25) lower, legs in the floor band. Austin 2026-11-30: the old
 * cabinets stand down like the 2012 Cabinet (tools/old-house-storage/build.mjs, its foot; ours).
 * Run: node --test tests/ok-cabinet-float.test.js
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';

import { createHomeDecorState, normalizeHomeDecorState, placeFurniture, platLineY } from '../public/js/home-decor.js?v=0474a7ec';
import { OLD_CABINETS } from '../public/js/old-house-storage-data.js?v=93264939';

it('an OK cabinet stands where a 2012 Cabinet stands', () => {
  const s = createHomeDecorState();
  s.storage.bag_cabinet_ok_3_3 = 1;
  s.storage.bag_furniture_cabinet = 1;
  const ok = placeFurniture(s, {}, 'bag_cabinet_ok_3_3', { x: 400 });
  const plain = placeFurniture(s, {}, 'bag_furniture_cabinet', { x: 700 });
  assert.ok(ok.ok && plain.ok, JSON.stringify([ok, plain]));
  assert.equal(ok.item.plat, 'bookshelf');
  assert.equal(ok.item.y, plain.item.y, `OK cabinet bottom ${plain.item.y - ok.item.y} px higher than the 2012 Cabinet's`);
  assert.ok(ok.item.y > platLineY('bookshelf'), 'stands under the bookshelf line, not on it');
});

it('an old cabinet saved on the bookshelf line keeps its x and plat and comes down on load', () => {
  const placed = Object.keys(OLD_CABINETS).map((classTsid, i) => ({ id: i + 1, classTsid, slot: 'floor', x: 400 + i, y: platLineY('bookshelf'), plat: 'bookshelf', z: i + 1 }));
  const plain = createHomeDecorState();
  plain.storage.bag_furniture_cabinet = 1;
  const want = placeFurniture(plain, {}, 'bag_furniture_cabinet', { x: 400 }).item.y;
  const state = normalizeHomeDecorState({ ...createHomeDecorState(), placed, nextId: 99 });
  for (const row of placed) {
    const now = state.placed.find((r) => r.id === row.id);
    assert.equal(now.x, row.x, row.classTsid);
    assert.equal(now.plat, 'bookshelf', row.classTsid);
    assert.equal(now.y, want, row.classTsid);
  }
});
