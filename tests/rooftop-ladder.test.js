/**
 * #1008 / #1009, getting up: Austin 2026-12-05 wants players up on flat roofs "like the apartment". The
 * apartment's ledge is a plain jump; a roof stands 226 to 790 px up, out of a plain jump's reach, so each
 * flat roof has a ladder up its side (js/rooftop.js roofLadder, the Group Hall hut's basicWood ladder, the
 * same climb wall and Up to get on). Ours (inventions rooftop-ladder).
 * Run: node --test tests/rooftop-ladder.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { ROOF_LADDER, roofLadder } from '../public/js/rooftop.js?v=4363b249';
import { LOT_HOUSE_ROOFS, QUARTER_HOUSES, lotHouseRoofLines } from '../public/js/lot-houses.js?v=db1ede49';
import { TOWER_FLAT_TOPS, towerRoofLines } from '../public/js/home-tower.js?v=2a1baf3c';
import { findClimbWallNear, ladderTopDeck } from '../public/js/street-model.js?v=a9a05f9d';
import { TOWER_LADDER_ID, visitorTowerView } from '../public/js/features/home-tower-feature.js?v=5476c020';
import { Display, fakePixi } from './fake-scene.js';

const G = 870;
const ground = { id: 'ground', x1: -8000, y1: G, x2: 8000, y2: G, pc_perm: -1 };

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.destroyed = false; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
let savedPixi;
before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
after(() => { globalThis.PIXI = savedPixi; });

/** Climb it as game.js does: get on from the street at its foot, climb to its top, step onto the deck. */
function climb(lines, ladder) {
  const walls = [ladder];
  const on = findClimbWallNear(walls, ladder.x + 10, G, 40);
  assert.ok(on, 'Up at its foot gets on');
  return ladderTopDeck([ground, ...lines], ladder.x, ladder.yTop + 4, ladder.yBot);
}

function houses() {
  const out = [];
  for (const sprite of Object.keys(LOT_HOUSE_ROOFS)) {
    const [w, h] = QUARTER_HOUSES[sprite];
    for (const mirrored of [false, true]) out.push({ name: `${sprite}${mirrored ? ' mirrored' : ''}`, lines: lotHouseRoofLines(sprite, w, h, { x: 0, y: G, mirrored }) });
  }
  for (const [style, tops] of Object.entries(TOWER_FLAT_TOPS)) {
    for (const c of Object.keys(tops)) {
      for (const extra of [0, 3, 7]) out.push({ name: `${style} top ${c} +${extra}`, lines: towerRoofLines(style, extra, { floor_top: Number(c) }, extra % 2 === 0, 0, G) });
    }
  }
  return out;
}

describe('every flat roof has a ladder a plain player climbs', () => {
  it('each roof: its ladder stands inside the lowest roof line, from the street to at most one tile over it, and its top steps onto that roof', () => {
    for (const { name, lines } of houses()) {
      const ladder = roofLadder(lines, G, { centreX: 0 });
      assert.ok(ladder, name);
      const low = lines.reduce((a, b) => (b.y1 > a.y1 ? b : a));
      assert.ok(ladder.x > Math.min(low.x1, low.x2) && ladder.x < Math.max(low.x1, low.x2), `${name}: inside the line`);
      assert.equal(ladder.yBot, G);
      assert.ok(ladder.yTop <= low.y1 && ladder.yTop > low.y1 - ROOF_LADDER.h, `${name}: top just over the roof`);
      assert.equal(ladder.tiles.length, (G - ladder.yTop) / ROOF_LADDER.h);
      assert.equal(ladder.tiles[0].sprite, ROOF_LADDER.foot);
      assert.equal(Math.round(climb(lines, ladder)), low.y1, `${name}: the top steps onto the roof`);
      for (const l of lines) {
        if (l === low) continue;
        assert.ok(!(ladder.x >= Math.min(l.x1, l.x2) && ladder.x <= Math.max(l.x1, l.x2)), `${name}: not up through a higher tier`);
      }
    }
  });

  it('on the end farther from the house middle: mirrored, it moves to the other side', () => {
    const [w, h] = QUARTER_HOUSES.door_asset_alakol_2;
    const a = roofLadder(lotHouseRoofLines('door_asset_alakol_2', w, h, { x: 0, y: G }), G, { centreX: 0 });
    const b = roofLadder(lotHouseRoofLines('door_asset_alakol_2', w, h, { x: 0, y: G, mirrored: true }), G, { centreX: 0 });
    assert.equal(Math.sign(a.x), -Math.sign(b.x));
  });

  it('no roof, no ladder: a pitched house or a rounded Tower top', () => {
    assert.equal(roofLadder([], G), null);
    assert.equal(roofLadder(towerRoofLines('base', 2, { floor_top: 1 }, true, 0, G), G), null);
    assert.equal(roofLadder([{ x1: 0, x2: 100, y1: 500, y2: 500 }], G), null, 'a line that is not a roof');
  });

  it("a visitor's view of a flat Tower sets its ladder in the street's climb walls; a rounded top takes it away", () => {
    const walls = [];
    const engine = {
      PIXI: testPixi,
      entityLayer: new Display(),
      platforms: [ground],
      setData() {},
      setFeatureWalls(prefix, list) {
        for (let i = walls.length - 1; i >= 0; i -= 1) if (walls[i].id.startsWith(prefix)) walls.splice(i, 1);
        walls.push(...list);
      },
    };
    const state = { built: true, style: 'adobe', floors: 4, config: { floor_top: 1 }, facingRight: true, name: '' };
    visitorTowerView(engine, state, { x: 0, groundY: G, built: true });
    assert.deepEqual(walls.map((w) => w.id), [TOWER_LADDER_ID]);
    visitorTowerView(engine, { ...state, config: { floor_top: 2 } }, { x: 0, groundY: G, built: true });
    assert.equal(walls.length, 0);
  });
});
