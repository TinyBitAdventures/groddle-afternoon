// #1881 (I850): a Giant's Wall Crest over the Tower's door, and that Giant's Icon in a crest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DOOR_CREST, DOOR_WALL, crestGiant, crestLock, crestWarp, doorCrestSpan } from '../public/js/giant-crests.js?v=43b179fc';
import { TESTER_LAB_EXTRA_UPGRADES } from '../public/js/furniture-upgrades.js?v=a70f30ee';
import { INTERIOR, WALL_FOOT_Y, canFlipPiece, createHomeDecorState, furnitureSize, moveFurniture, normalizeHomeDecorState, pickUpFurniture, snapPlacement, switchRoundCorner, syncSwitchSides } from '../public/js/home-decor.js?v=befb6ceb';
import { GIANT_ICON_IDS, createIconState, normalizeVisitIcons, pickUpIcon, placeIcon } from '../public/js/giant-icons.js?v=31e8ffcb';
import { storageHasContents } from '../public/js/home-storage.js?v=63f4b787';
import { giantIconsFeature } from '../public/js/features/giant-icons-feature.js?v=9112100e';

const DECO = 'furniture_walldeco';
const crests = TESTER_LAB_EXTRA_UPGRADES.filter((u) => /^lab_crest_/.test(u.id));
const idOf = (giant) => crests.find((u) => crestGiant({ classTsid: DECO, upgradeId: u.upgradeId }) === giant).upgradeId;
const CORNER = 1045;
const tower = (more = {}) => createHomeDecorState({ layout: 'tower', ...more });
function hang(state, giant, at) {
  const row = { id: state.nextId++, classTsid: DECO, slot: 'wall', x: 400, y: 400, facingRight: true, z: 1, on: null, upgradeId: idOf(giant) };
  state.placed.push(row);
  assert.ok(moveFurniture(state, row.id, at).ok);
  return row;
}

test('the eleven crests are the eleven Giants, and no other piece is one', () => {
  assert.deepEqual(crests.map((u) => crestGiant({ classTsid: DECO, upgradeId: u.upgradeId })).sort(), [...GIANT_ICON_IDS].sort());
  assert.equal(crestGiant({ classTsid: DECO, upgradeId: '136' }), null);
  assert.equal(crestGiant({ classTsid: 'furniture_shelf', upgradeId: idOf('mab') }), null);
});

test('past the corner of a Tower floor every crest hangs over the door, under the ceiling line and clear of the door', () => {
  const s = tower();
  const top = WALL_FOOT_Y - DOOR_WALL.top;
  assert.equal(top, INTERIOR.wallTop);
  for (const giant of GIANT_ICON_IDS) {
    for (const y of [-500, 300, 2000]) {
      const at = snapPlacement(s, DECO, { x: CORNER + 5, y }, null, idOf(giant));
      assert.deepEqual([at.side, at.x], ['right', CORNER + DOOR_WALL.mid], giant);
      const { w, h } = furnitureSize(DECO, idOf(giant));
      const { box } = crestWarp(w, h, at.y, WALL_FOOT_Y);
      const left = at.x + box.x - CORNER;
      const right = left + box.w;
      assert.ok(left > 8 && right < 133 - 8, `${giant} ${left}..${right}`);
      // The ceiling line climbs 0.376 a px, the door's top (143 px down at the corner) falls about 0.19.
      const eye = top + DOOR_WALL.eye;
      const lineAt = (from, d) => eye + (top + from - eye) * (1 + d / DOOR_WALL.depth);
      const warp = crestWarp(w, h, at.y, WALL_FOOT_Y).columns(40);
      for (const c of warp) {
        const d = DOOR_WALL.mid + c.x;
        assert.ok(at.y + c.top >= lineAt(0, d), `${giant} top at ${y}`);
        assert.ok(at.y + c.bottom <= lineAt(DOOR_WALL.doorTop, d), `${giant} foot at ${y}`);
      }
      assert.ok(warp.every((c, i) => !i || c.u > warp[i - 1].u) && warp[0].u >= 0 && warp.at(-1).u <= 1);
    }
  }
  const { low, high } = doorCrestSpan(80, WALL_FOOT_Y);
  assert.ok(low - high > 30, 'room to set it higher or lower');
});

test('only a crest, and only in a Tower: other wall pieces and a house keep to the back wall', () => {
  assert.equal(snapPlacement(tower(), DECO, { x: 1100, y: 400 }, null, '136').side, undefined);
  assert.equal(snapPlacement(createHomeDecorState({ wallSegments: 7, yardDoor: true }), DECO, { x: 5000, y: 400 }, null, idOf('mab')).side, undefined);
});

test('it stays there through a save, an undo and the arrow keys, and never flips there', () => {
  const s = tower();
  const row = hang(s, 'cosma', { x: 1100, y: 400 });
  assert.equal(row.side, 'right');
  assert.equal(canFlipPiece(row), false);
  assert.equal(furnitureSize(row.classTsid, row.upgradeId, row).w, Math.round(furnitureSize(row.classTsid, row.upgradeId).w * DOOR_CREST.w));
  const back = normalizeHomeDecorState(JSON.parse(JSON.stringify(s))).placed[0];
  assert.deepEqual([back.x, back.y, back.side], [row.x, row.y, 'right']);
  const flat = switchRoundCorner(s, row, -1);
  assert.equal(switchRoundCorner(s, row, 1), null);
  moveFurniture(s, row.id, { x: flat, y: row.y });
  assert.deepEqual([row.x, row.side], [flat, undefined]);
  assert.equal(canFlipPiece(row), true);
  assert.equal(switchRoundCorner(s, row, 1), CORNER + DOOR_WALL.mid);
  row.x = CORNER + DOOR_WALL.mid; // an undo puts back x and y only
  syncSwitchSides(s);
  assert.equal(row.side, 'right');
});

test('a crest with its Icon in it is not picked up or sold, alone or with others; the mark is a crest\'s only', () => {
  const s = tower();
  const row = hang(s, 'mab', { x: 500, y: 400 });
  row.imbued = true;
  assert.equal(pickUpFurniture(s, row.id).ok, false);
  assert.equal(pickUpFurniture(s, row.id).msg, crestLock(row));
  assert.equal(s.placed.length, 1);
  assert.equal(storageHasContents(row), true);
  const saved = normalizeHomeDecorState(JSON.parse(JSON.stringify(s)));
  assert.equal(saved.placed[0].imbued, true);
  const forged = JSON.parse(JSON.stringify(s));
  forged.placed[0].upgradeId = '136';
  assert.equal(normalizeHomeDecorState(forged).placed[0].imbued, undefined);
  delete row.imbued;
  assert.equal(pickUpFurniture(s, row.id).ok, true);
});

test('the Icon in a crest is a placed Icon: one leaves the pack, keeps its actions, and one comes back', () => {
  const state = createIconState({ pack: { mab: [3] } });
  const inv = { icon_mab: 1 };
  const put = placeIcon(state, inv, 'mab', 'home:tower:0', 1111, 400, { crest: 11 });
  assert.deepEqual([inv.icon_mab, put.row.in, put.row.actions], [undefined, 11, 3]);
  assert.equal(placeIcon(state, inv, 'mab', 'home:tower:0', 1111, 400, { crest: 12 }).ok, false);
  const again = createIconState(JSON.parse(JSON.stringify(state)));
  assert.equal(again.placed['home:tower:0'][0].in, 11);
  const [seen] = normalizeVisitIcons([{ id: 'icon1', giant: 'mab', place: 'tower:0', x: 1, y: 2, actions: 3, tither: null, in: 11 }]);
  assert.equal(seen.in, 11);
  assert.ok(pickUpIcon(again, inv, 'home:tower:0', put.row.id).ok);
  assert.deepEqual([inv.icon_mab, again.pack.mab, again.placed['home:tower:0']], [1, [3], undefined]);
});

test('the crest\'s own menu says what it takes', () => {
  giantIconsFeature._reset();
  const engine = { inv: {}, mode: 'solo', streetTsid: 'x', homeContext: () => ({ inHome: false }) };
  assert.equal(giantIconsFeature.crestMenuRows({ classTsid: DECO, upgradeId: idOf('mab') }, engine), null, 'not in your home');
});

test('#1893: all eleven Giant Wall Crests share matching display proportions (Tii is not oversized)', () => {
  for (const u of crests) {
    const { w, h } = furnitureSize(DECO, u.upgradeId);
    assert.ok(w >= 50 && w <= 85, `${u.id} width ${w}px matches sibling crests`);
    assert.ok(h >= 70 && h <= 92, `${u.id} height ${h}px matches sibling crests`);
  }
});
