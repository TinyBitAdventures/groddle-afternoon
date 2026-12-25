/**
 * I536 (ours): the HOE and Sloth Knockers posters of the ruined apartment tower, framed, as two paid styles of the
 * Wall Decoration.
 *
 * Run: node --test tests/wall-posters-i536.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { FURNITURE_UPGRADES as CATALOG } from '../public/js/furniture-upgrades-data.js?v=2441a970';
import { FURNITURE_UPGRADES, classUpgrades, cleanUpgradeId, currantsText, applyUpgrade, styleCurrants } from '../public/js/furniture-upgrades.js?v=245e8421';
import { createHomeDecorState, furnitureSize, normalizeHomeDecorState, placeFurniture } from '../public/js/home-decor.js?v=1e6d1d0a';
import { WALL_POSTERS, WALL_POSTER_SIZE } from '../public/js/wall-posters.js?v=e8b5644c';

const DECO = 'furniture_walldeco';

test('the Wall Decoration has both, for 15,000 currants each, beside every look it had', () => {
  const all = classUpgrades(DECO).upgrades;
  for (const [id, row] of Object.entries(CATALOG[DECO].upgrades)) assert.deepEqual(all[id], row, id);
  assert.equal(classUpgrades(DECO).canRevert, CATALOG[DECO].canRevert);
  assert.deepEqual(WALL_POSTERS.map((p) => [all[p.id].name, all[p.id].visible, currantsText(styleCurrants(all[p.id].credits))]), [
    ['Framed HOE Poster', true, '15,000 currants'],
    ['Framed Sloth Knockers Poster', true, '15,000 currants'],
  ]);
  for (const [cls, row] of Object.entries(FURNITURE_UPGRADES)) {
    if (cls !== DECO) for (const { id } of WALL_POSTERS) assert.equal(row.upgrades[id], undefined, `${cls} ${id}`);
  }
});

test('one is paid for before it is worn, and not without the currants', () => {
  const s = createHomeDecorState({ wallSegments: 7 });
  const { item } = placeFurniture(s, { [DECO]: 1 }, DECO, { x: 500, y: 420 });
  const poor = applyUpgrade(item, '9601', { currants: 14999 });
  assert.equal(poor.ok, false);
  assert.notEqual(item.upgradeId, '9601');
  const rich = applyUpgrade(item, '9601', { currants: 15000 });
  assert.equal(rich.ok, true, JSON.stringify(rich));
});

test('a placed one keeps its look on a reload, at its own size', () => {
  for (const { id } of WALL_POSTERS) {
    assert.equal(cleanUpgradeId(DECO, id), id);
    const s = createHomeDecorState({ wallSegments: 7 });
    const { item } = placeFurniture(s, { [DECO]: 1 }, DECO, { x: 500, y: 420 });
    item.upgradeId = id;
    assert.equal(normalizeHomeDecorState(JSON.parse(JSON.stringify(s))).placed[0].upgradeId, id);
    const { w, h } = furnitureSize(DECO, id, item);
    assert.deepEqual([w, h], [WALL_POSTER_SIZE.w, WALL_POSTER_SIZE.h]);
  }
});

test('the pictures are drawn at three times the size, so they stay sharp at 200%', () => {
  for (const { id } of WALL_POSTERS) {
    const b = readFileSync(new URL(`../public/${FURNITURE_UPGRADES[DECO].upgrades[id].art.path}`, import.meta.url));
    assert.equal(b.toString('latin1', 8, 16), 'WEBPVP8X');
    assert.deepEqual([b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1], [WALL_POSTER_SIZE.w * 3, WALL_POSTER_SIZE.h * 3]);
  }
});
