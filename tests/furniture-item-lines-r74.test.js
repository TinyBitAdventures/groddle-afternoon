/**
 * #1200, #1206 (root R74, Austin 2026-12-11): Glitch gave some styles of pieces that hold nothing as a
 * class a plat things rest on (items/catalog_furniture.js, platform_item_perm -1; furniture-plats-data.js):
 * the Sunny Side, Yeti and Spikes rugs, the Fish Tank and the Uralia Tree. The remake had lost them
 * (a rug and a Room Decoration have no surface). Now they hold things on Glitch's lines, and every
 * piece that had item lines in Glitch has them here unless it is a listed exception (hidden or TEST
 * styles). Our own additions (cabinet tops, bookcases and the rest) stay; standing lines do not change.
 * Sweep: the scratchpad's trace-1200/sweep.mjs, as a test.
 * Run: node --test tests/furniture-item-lines-r74.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  STYLE_SURFACE_EXCEPTIONS,
  createHomeDecorState,
  furnitureDef,
  furniturePlatforms,
  restLines,
  snapPlacement,
  stackSurfaceAt,
  INTERIOR,
} from '../public/js/home-decor.js?v=481c7713';
import { FURNITURE_PLATS } from '../public/js/furniture-plats-data.js?v=c15fdb7d';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=2441a970';
import { FURNITURE_CATALOG } from '../public/js/homes-catalog.js?v=021ff424';
import { OLD_STORAGE_DECOR } from '../public/js/old-house-storage.js?v=0ad9180e';

/** One piece of `classTsid` (style `u`) alone in a room, as the sweep places it. */
function alone(classTsid, u = '') {
  const def = furnitureDef(classTsid);
  const st = createHomeDecorState({});
  st.placed = [];
  const y = def.slot === 'wall' ? INTERIOR.floorY - 150 : INTERIOR.floorY;
  const row = { id: 1, classTsid, slot: def.slot, x: 700, y, facingRight: true, z: 1 };
  if (u) row.upgradeId = u;
  st.placed.push(row);
  st.nextId = 2;
  return { st, row };
}

function sweep() {
  const out = { ours: [], lost: [], standLost: [] };
  const classes = new Set([...Object.keys(FURNITURE_CATALOG), ...Object.keys(OLD_STORAGE_DECOR)]);
  for (const c of classes) {
    if (!furnitureDef(c)) continue;
    for (const u of ['', ...Object.keys(FURNITURE_UPGRADES[c]?.upgrades || {})]) {
      const lines = u ? FURNITURE_PLATS[c]?.upgrades?.[u] || [] : FURNITURE_PLATS[c]?.base || [];
      const glitchItems = lines.some((l) => (l[4] ?? -1) === -1);
      const { st, row } = alone(c, u);
      const ours = restLines(row).length > 0;
      const key = u ? `${c}:${u}` : c;
      if (ours && !glitchItems) out.ours.push(key);
      if (!ours && glitchItems) out.lost.push(key);
      if (lines.length && !furniturePlatforms(st, 0).length) out.standLost.push(key);
    }
  }
  return out;
}

describe('R74: every piece Glitch let hold things holds them here', () => {
  const got = sweep();

  it('none is lost but the listed exceptions, each a hidden or TEST style', () => {
    assert.deepEqual(got.lost.sort(), Object.keys(STYLE_SURFACE_EXCEPTIONS).sort());
    for (const key of Object.keys(STYLE_SURFACE_EXCEPTIONS)) {
      const [c, u] = key.split(':');
      const up = FURNITURE_UPGRADES[c].upgrades[u];
      assert.ok(up.visible === false || /\bTEST\b/.test(up.name), `${key} ${up.name} is neither hidden nor TEST`);
    }
  });

  it('our own additions stay (cabinet tops, bookcases, fire pits ...), and no standing line is lost', () => {
    for (const key of ['bag_cabinet_treehouse_3_3', 'furniture_bookcase', 'furniture_bookcase:32', 'bag_furniture_cabinet:304', 'furniture_fireplace:714']) {
      assert.ok(got.ours.includes(key), key);
    }
    assert.ok(got.ours.length >= 39, `${got.ours.length} of ours`);
    assert.deepEqual(got.standLost, []);
  });

  for (const [c, u, name] of [
    ['furniture_rug', '117', 'Sunny Side Rug'],
    ['furniture_rug', '679', 'Yeti Rug'],
    ['furniture_rug', '412', 'Rug of Spikes'],
    ['furniture_roomdeco', '193', 'Fish Tank'],
    ['furniture_roomdeco', '634', 'Uralia Tree'],
  ]) {
    it(`${name} (${c} ${u}) holds a stack on Glitch's lines; its standing lines are Glitch's`, () => {
      assert.equal(FURNITURE_UPGRADES[c].upgrades[u].name, name);
      const st = createHomeDecorState({});
      st.placed = [];
      const snap = snapPlacement(st, c, { x: 700 }, null, u);
      const row = { id: 1, classTsid: c, slot: snap.slot, x: snap.x, y: snap.y, facingRight: true, z: 1, upgradeId: u };
      st.placed.push(row);
      st.nextId = 2;
      const lines = restLines(row);
      const plats = FURNITURE_PLATS[c].upgrades[u];
      assert.equal(lines.length, plats.length, 'one line to rest on for each of its plats');
      const stand = furniturePlatforms(st, 0);
      assert.equal(stand.length, plats.length);
      // Each line it holds things on is one of its plats, within a few px (a plat may slope).
      for (const line of lines) {
        const under = stand.find((p) => Math.abs(Math.min(p.x1, p.x2) - line.left) <= 1 && Math.abs(Math.max(p.x1, p.x2) - line.right) <= 1);
        assert.ok(under, `${JSON.stringify(line)} matches no plat`);
        assert.ok(Math.abs(Math.min(under.y1, under.y2) - line.top) <= 4, `${JSON.stringify(line)} vs plat ${under.y1}..${under.y2}`);
      }
      const first = lines[0];
      const mid = Math.round((first.left + first.right) / 2);
      assert.deepEqual(stackSurfaceAt(st, mid, first.top - 20), { x: mid, y: first.top, on: row.id });
      // Facing left mirrors it.
      const flipped = restLines({ ...row, facingRight: false });
      assert.equal(flipped[0].left, 2 * row.x - first.right);
    });
  }

  it('a plain rug still holds nothing (Glitch gave it no plat)', () => {
    const { row } = alone('furniture_rug');
    assert.deepEqual(restLines({ ...row, slot: 'rug' }), []);
    assert.deepEqual(restLines({ ...row, slot: 'rug', upgradeId: '116' }), []);
  });
});
