/**
 * Reports #2082 ("Can there be a smaller powder blue shelf?") and #2086 (a Back to the Potpourri Pillar, as the
 * Majestic Pillar has a Front and a Back): js/decor-sizes.js, two styles made from Tiny Speck's own art
 * (tools/decor-sizes/build.py), chosen through Change style beside the piece's Glitch styles.
 *
 * Run: node --test tests/decor-sizes-2082-2086.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { FURNITURE_UPGRADES as CATALOG } from '../public/js/furniture-upgrades-data.js?v=73f8e49c';
import { FURNITURE_UPGRADES, applyUpgrade, classUpgrades, cleanUpgradeId, currantsText, styleCurrants } from '../public/js/furniture-upgrades.js?v=bf3ea7df';
import { createHomeDecorState, furnitureDrawsInFront, furnitureSize, normalizeHomeDecorState, placeFurniture, surfaceHeight } from '../public/js/home-decor.js?v=2843760e';
import { DECOR_SIZES } from '../public/js/decor-sizes.js?v=9c0bc1b3';

const webpSize = (path) => {
  const b = readFileSync(new URL(`../public/${path}`, import.meta.url));
  assert.equal(b.toString('latin1', 8, 16), 'WEBPVP8X', path);
  return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
};

test('each is a style of its piece, beside every look the piece had, free as the style it is made from', () => {
  assert.deepEqual(DECOR_SIZES.map(({ cls, id }) => [cls, id, classUpgrades(cls).upgrades[id].name, currantsText(styleCurrants(classUpgrades(cls).upgrades[id].credits))]), [
    ['furniture_shelf', '9701', 'Small Powder Blue Shelf', '0 currants'],
    ['furniture_roomdeco', '9702', 'Potpourri Pillar (Back)', '0 currants'],
  ]);
  for (const { cls, id, from } of DECOR_SIZES) {
    const all = classUpgrades(cls).upgrades;
    for (const [k, row] of Object.entries(CATALOG[cls].upgrades)) assert.deepEqual(all[k], row, `${cls} ${k}`);
    assert.equal(CATALOG[cls].upgrades[id], undefined, 'never a catalog id');
    assert.equal(all[id].credits, CATALOG[cls].upgrades[from].credits, 'what its Glitch style asks');
    assert.equal(all[id].visible, true);
    for (const [other, def] of Object.entries(FURNITURE_UPGRADES)) if (other !== cls) assert.equal(def.upgrades[id], undefined, `${other} ${id}`);
  }
});

test('the Small Powder Blue Shelf is the Powder Blue Shelf two thirds as long, as Glitch\'s Small shelves are', () => {
  const small = FURNITURE_UPGRADES.furniture_shelf.upgrades['9701'];
  const big = CATALOG.furniture_shelf.upgrades['489'];
  // Glitch's Smalls: 151 px against 225 (98, 99, 102).
  for (const id of ['98', '99', '102']) assert.equal(CATALOG.furniture_shelf.upgrades[id].art.w, small.art.w, id);
  assert.deepEqual([small.art.h, small.art.foot, small.art.top, small.platY], [big.art.h, big.art.foot, big.art.top, big.platY]);
  assert.equal(surfaceHeight('furniture_shelf', '9701'), surfaceHeight('furniture_shelf', '489'), 'things stand on it as on the long one');
  assert.deepEqual(webpSize(small.art.path), [small.art.w * 3, small.art.h * 3]);
});

test('the Potpourri Pillar (Back) is the Potpourri Pillar further back, as Majestic Pillar (Back) is to its Front', () => {
  const back = FURNITURE_UPGRADES.furniture_roomdeco.upgrades['9702'];
  const front = CATALOG.furniture_roomdeco.upgrades['435'];
  const k = CATALOG.furniture_roomdeco.upgrades['619'].art.h / CATALOG.furniture_roomdeco.upgrades['311'].art.h;
  assert.ok(Math.abs(back.art.h / front.art.h - k) < 0.01, `${back.art.h / front.art.h} vs ${k}`);
  assert.ok(Math.abs(back.art.w / front.art.w - k) < 0.01);
  assert.deepEqual(webpSize(back.art.path), [back.art.w * 3, back.art.h * 3]);
});

test('placed, styled and saved, each keeps its look and size; set before the walk line, a pillar draws over the avatars', () => {
  for (const { cls, id } of DECOR_SIZES) {
    assert.equal(cleanUpgradeId(cls, id), id);
    const s = createHomeDecorState({ wallSegments: 7 });
    const { item } = placeFurniture(s, { [cls]: 1 }, cls, { x: 500, y: cls === 'furniture_shelf' ? 420 : 600 });
    const res = applyUpgrade(item, id, { currants: 0 });
    assert.equal(res.ok, true, JSON.stringify(res));
    assert.equal(normalizeHomeDecorState(JSON.parse(JSON.stringify(s))).placed[0].upgradeId, id);
    const row = FURNITURE_UPGRADES[cls].upgrades[id];
    assert.deepEqual(furnitureSize(cls, id, item), { w: row.art.w, h: row.art.h });
  }
  // The pair the player asked for: the Potpourri Pillar on the front plat over the avatars, its Back behind them.
  assert.equal(furnitureDrawsInFront({ classTsid: 'furniture_roomdeco', upgradeId: '435', slot: 'floor', plat: 'front' }), true);
  assert.equal(furnitureDrawsInFront({ classTsid: 'furniture_roomdeco', upgradeId: '9702', slot: 'floor', plat: 'bookshelf' }), false);
});

test('marked ours where it is made', () => {
  assert.match(readFileSync(new URL('../public/js/decor-sizes.js', import.meta.url), 'utf8'), /ours, inventions decor-sizes/);
});
