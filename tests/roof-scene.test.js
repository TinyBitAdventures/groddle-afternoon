/**
 * #1008 / #1009, Austin 2026-12-05: "they go inside the house, go to the top floor of the house, and then above
 * the top floor they can go onto the roof, kind of like an attic hatch"; "the roof would be a separate scene,
 * almost like a zone that you transport to, sort of like the apartment ... a good place where you can jump off
 * and then get teleported down to your house." The rules (js/roof-scene.js): the hatch only on a flat style's
 * top floor, who may use it, the roof scene's layout, and where a jump off lands. Ours (inventions roof-hatch,
 * roof-scene). Run: node --test tests/roof-scene.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ROOF_SCENE, ROOF_TSID, fellOffRoof, mayUseRoofHatch, roofHatchX, roofLanding, roofOf, roofSceneLayout } from '../public/js/roof-scene.js?v=2f717696';
import { LOT_HOUSE_CHASSIS, LOT_HOUSE_ROOFS, QUARTER_HOUSES } from '../public/js/lot-houses.js?v=db1ede49';
import { TOWER_FLAT_TOPS } from '../public/js/home-tower.js?v=2a1baf3c';

const lot = (sprite, facingRight = false) => ({ chassis: LOT_HOUSE_CHASSIS, config: { sprite }, facingRight });
const tower = (style, top, floors = 3) => ({ built: true, style, floors, facingRight: true, config: { floor_top: top } });

describe('which homes have a roof to go up to', () => {
  it('every flat-roofed lot house, and no pitched one', () => {
    for (const sprite of Object.keys(QUARTER_HOUSES)) {
      assert.equal(Boolean(roofOf({ house: lot(sprite) })), Object.hasOwn(LOT_HOUSE_ROOFS, sprite), sprite);
    }
  });
  it('a built Tower with a flat top only; the classic house styles none', () => {
    for (const [style, tops] of Object.entries(TOWER_FLAT_TOPS)) {
      for (const top of Object.keys(tops)) assert.ok(roofOf({ kind: 'tower', tower: tower(style, Number(top)) }), `${style} ${top}`);
    }
    assert.equal(roofOf({ kind: 'tower', tower: tower('adobe', 2) }), null);
    assert.equal(roofOf({ kind: 'tower', tower: { ...tower('adobe', 1), built: false } }), null);
    assert.equal(roofOf({ house: { chassis: 'cottage' } }), null);
  });
});

describe('the hatch', () => {
  const roof = roofOf({ house: lot('door_asset_alakol_2') });
  it('appears only on the top floor, under a flat roof', () => {
    assert.ok(Number.isFinite(roofHatchX({ roof, floor: 0, floors: 1, width: 1050 })));
    assert.ok(Number.isFinite(roofHatchX({ roof, floor: 2, floors: 3, width: 1050 })));
    assert.equal(roofHatchX({ roof, floor: 0, floors: 2, width: 1050 }), null);
    assert.equal(roofHatchX({ roof, floor: 1, floors: 3, width: 1050 }), null);
    assert.equal(roofHatchX({ roof: roofOf({ house: lot('door_asset_house_large_01') }), floor: 0, floors: 1, width: 1050 }), null);
    assert.equal(roofHatchX({ roof, floor: 2, floors: 3, width: 1050, construction: true }), null);
  });
  it('keeps clear of the Doors and the room ends', () => {
    const x = roofHatchX({ roof, floor: 0, floors: 1, width: 1050, doorsX: [525, 600] });
    assert.ok(Math.abs(x - 525) >= 170 && Math.abs(x - 600) >= 170 && x >= 220 && x <= 830, String(x));
    assert.equal(roofHatchX({ roof, floor: 0, floors: 1, width: 300 }), null);
  });
  it('is used by the owner inside their own house; a visitor\'s way up is owed, nobody outside', () => {
    assert.equal(mayUseRoofHatch({ inside: true, own: true }), true);
    assert.equal(mayUseRoofHatch({ inside: true, own: false }), false);
    assert.equal(mayUseRoofHatch({ inside: false, own: true }), false);
    assert.equal(mayUseRoofHatch(), false);
  });
});

describe('the roof scene', () => {
  const homes = [
    ...Object.keys(LOT_HOUSE_ROOFS).flatMap((s) => [roofOf({ house: lot(s) }), roofOf({ house: lot(s, true) })]),
    ...Object.entries(TOWER_FLAT_TOPS).flatMap(([style, tops]) => Object.keys(tops).map((t) => roofOf({ kind: 'tower', tower: tower(style, Number(t)) }))),
  ];
  it('stands you on the building\'s real roof, mostly sky round it, the hatch on the roof', () => {
    for (const roof of homes) {
      const L = roofSceneLayout(roof);
      assert.ok(L.lines.length && L.lines.every((l) => l.roof === true), JSON.stringify(roof));
      assert.equal(Math.max(...L.lines.map((l) => l.y1)), ROOF_SCENE.roofY);
      const low = L.lines.find((l) => l.y1 === ROOF_SCENE.roofY);
      assert.ok(L.hatch.x > low.x1 && L.hatch.x < low.x2);
      assert.deepEqual(L.spawn, { x: L.hatch.x, y: ROOF_SCENE.roofY });
      // Mostly sky: the roof is a small part of the scene's width.
      const span = Math.max(...L.lines.map((l) => l.x2)) - Math.min(...L.lines.map((l) => l.x1));
      assert.ok(span < L.width / 3, String(span));
      assert.ok(L.groundY > L.fallY);
    }
    assert.equal(ROOF_TSID, 'RH_HOME_ROOF');
  });
  it('the edge is a fall', () => {
    const L = roofSceneLayout(homes[0]);
    assert.equal(fellOffRoof(L, { y: ROOF_SCENE.roofY }), false);
    assert.equal(fellOffRoof(L, { y: L.fallY + 1 }), true);
  });
});

describe('jump off lands outside the right building on the home street', () => {
  const spots = { house: { x: 1200, l: 1050, r: 1350 }, tower: { x: 2000, l: 1880, r: 2120 }, groundY: 870 };
  it('a house roof beside the house, on the side you went over', () => {
    assert.deepEqual(roofLanding('house', { ...spots, side: 1 }), { tsid: 'RH_HOME_EXT', x: 1440, y: 450 });
    assert.deepEqual(roofLanding('house', { ...spots, side: -1 }), { tsid: 'RH_HOME_EXT', x: 960, y: 450 });
  });
  it('a Tower top beside the Tower, or the house when no Tower stands there', () => {
    assert.equal(roofLanding('tower', { ...spots, side: 1 }).x, 2210);
    assert.equal(roofLanding('tower', { ...spots, tower: null, side: -1 }).x, 960);
  });
});
