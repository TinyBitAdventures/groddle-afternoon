/**
 * I766 (ours): a chimney smokes while the player who owns the house is signed in, by the realtime server's word alone
 * (groddle-afternoon-server homes_smoke.go, whose own tests hold who may be told). Here: where the chimneys are, the
 * wisp, whose word counts, and that smoke starts, stops and holds still as it should.
 */
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHIMNEYS, PUFFS, STILL_AT, WISP, chimneySmoke, pictureName, puffAt, puffsAt } from '../public/js/chimney-smoke.js?v=6c2d53f1';
import { dressDeco, dressHouse, dressRoofTop, dressTower, hearSmoke, homeFrontsState, lampLit, resetHomeFrontsForTests, setHomeStreetOwner, setOwnLamps, smokes, tickHomeFronts } from '../public/js/home-front.js?v=cc2a6000';
import { HOUSE_ART } from '../public/js/home-house-art.js?v=404470df';
import { composeTower } from '../public/js/home-tower.js?v=435573f9';
import { roofTopRows } from '../public/js/house-roof-top.js?v=f4dee98d';
import { composeHouse } from '../public/js/home-house.js?v=836c4cca';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/** As much of PixiJS as a front uses. */
class Node {
  constructor() { Object.assign(this, { children: [], x: 0, y: 0, alpha: 1, visible: true, parent: null, destroyed: false, rotation: 0, zIndex: 0, width: 0, height: 0 }); }
  addChild(...c) { for (const n of c) { n.parent = this; this.children.push(n); } return c[0]; }
  addChildAt(n, i) { n.parent = this; this.children.splice(i, 0, n); return n; }
  removeChild(n) { this.children = this.children.filter((c) => c !== n); n.parent = null; }
  destroy() { this.destroyed = true; this.children.forEach((c) => c.destroy?.()); }
  getBounds() { return { minX: 0, minY: 0, maxX: 100, maxY: 100 }; }
}
const point = () => ({ set(x, y = x) { this.x = x; this.y = y; } });
const PIXI = {
  Container: Node,
  Sprite: class extends Node { constructor(t) { super(); this.texture = t; this.anchor = point(); } },
  Graphics: class extends Node { constructor() { super(); this.pivot = point(); this.scale = point(); this.position = point(); } poly() { return this; } fill() { return this; } },
  Texture: { WHITE: { id: 'white' }, from: () => ({ id: 'canvas' }) },
};
const engine = { renderer: { screen: { width: 800, height: 600 } } };
const puffs = (n) => homeFrontsState().fronts[n ?? 0]?.puffs;

/** A house box as houseContainer builds it: one sprite a piece. */
function houseBox(chassis, config, facing = false) {
  const box = new Node();
  for (const op of composeHouse(chassis, config, facing, { flames: true })) {
    const s = new PIXI.Sprite(null);
    s.houseLayer = op.part || 'band';
    box.addChild(s);
  }
  return box;
}

beforeEach(() => resetHomeFrontsForTests());

describe('the chimneys', () => {
  it('are on the pictures the mockup listed, inside them', () => {
    const names = Object.keys(CHIMNEYS);
    assert.equal(names.filter((n) => n.startsWith('cottage_chimney_')).length, 5);
    assert.equal(names.filter((n) => n.startsWith('door_asset_treehouse_')).length, 3);
    // The large houses' arch is a dormer window, not a chimney (Austin 2026-12-31).
    assert.deepEqual(names.filter((n) => n.startsWith('door_asset_house_')), ['door_asset_house_medium_04', 'door_asset_house_small_01']);
    assert.deepEqual(names.filter((n) => /floor_top/.test(n)).sort(), ['adobe_floor_top_2', 'base_floor_top_3', 'base_floor_top_4', 'base_floor_top_7']);
    const art = HOUSE_ART.cottage.layers.find((l) => l.part === 'chimney').art;
    for (const a of art.filter(Boolean)) {
      for (const [x, y] of CHIMNEYS[pictureName(a[0])] || []) assert.ok(x > 0 && x < a[3] && y >= 0 && y < 20, a[0]);
    }
  });

  it('a picture is known by its name at any size and address', () => {
    assert.equal(pictureName('/a/b/cottage_chimney_1@3x.webp?v=12'), 'cottage_chimney_1');
    assert.equal(pictureName('door_asset_house_large_01'), 'door_asset_house_large_01');
  });
});

describe('the wisp', () => {
  it('rises, spreads and thins out, never more than its few puffs', () => {
    for (let t = 0; t < 40; t += 0.13) assert.ok(puffsAt(t).length <= PUFFS);
    const a = puffAt(0, 0.5, 15), b = puffAt(0, 3, 15), c = puffAt(0, 5, 15);
    assert.ok(a.y > b.y && b.y > c.y && a.size < b.size && b.size < c.size && b.alpha > c.alpha);
    assert.equal(puffAt(0, WISP.life, 15), null);
    assert.equal(puffAt(0, -0.1, 15), null);
    assert.ok(puffAt(0, 4, 15, -1).x < 0 && puffAt(0, 4, 15, 1).x > 0);
    assert.ok(puffsAt(STILL_AT).length >= 3);
  });

  it('uses the same sprites over and over', () => {
    const layer = new Node();
    const s = chimneySmoke(PIXI, layer, [{ x: 0, y: 0, wide: 12 }, { x: 30, y: 0, wide: 12 }]);
    for (let t = 0; t < 60; t += 0.05) s.draw(t);
    assert.ok(layer.children.length <= 2 * PUFFS);
  });
});

describe('who a chimney smokes for', () => {
  it('your own always; anyone else only by the word for that street and home', () => {
    assert.equal(smokes({ own: true }), true);
    assert.equal(smokes({ owner: 7 }), false);
    hearSmoke({ t: 'home_smoke', street: 'HOME_7', on: true });
    assert.equal(smokes({ owner: 7 }), true);
    assert.equal(smokes({ owner: 8 }), false);
    hearSmoke({ t: 'home_smoke', street: 'HOME_7', on: false });
    assert.equal(smokes({ owner: 7 }), false);
    hearSmoke({ t: 'home_smoke', street: 'GQRMM1100BLOCK1', lots: [1105, 1135] });
    assert.equal(smokes({ street: 'LQRMM1100BLOCK1', lot: 1135 }), true);
    assert.equal(smokes({ street: 'GQRMM1100BLOCK1', lot: 1110 }), false);
    assert.equal(smokes({ street: 'GQRMM1100BLOCK2', lot: 1135 }), false);
    assert.equal(smokes({ owner: 7 }), false);
  });

  it('a Tower is the shown home street\'s', () => {
    assert.equal(smokes(null), false);
    setHomeStreetOwner(0);
    assert.equal(smokes(null), true);
    setHomeStreetOwner(7);
    assert.equal(smokes(null), false);
    hearSmoke({ street: 'HOME_7', on: true });
    assert.equal(smokes(null), true);
    setHomeStreetOwner(null);
    assert.equal(smokes(null), false);
  });

  it('nothing in the game works out who is signed in for itself', () => {
    const src = read('public/js/home-front.js');
    assert.doesNotMatch(src, /remotePlayers|buddies?\(|presence\(|query\?\.\('(?!realtimeClient')/);
  });
});

describe('a front', () => {
  it('a house with a chimney smokes by itself, one without has none', () => {
    const box = houseBox('cottage', { chimney: 1 });
    const f = dressHouse(PIXI, box, { chassis: 'cottage', config: { chimney: 1 }, facingRight: false }, { own: true });
    assert.ok(f.smoke && f.smokeLayer.noRim && f.smokeLayer.eventMode === 'none');
    assert.equal(box.children.at(-1), f.smokeLayer);
    tickHomeFronts(1000, engine, { hidden: false });
    assert.ok(puffs() >= 4, 'already smoking as you arrive');
    const none = houseBox('cottage', { chimney: 7 });
    assert.equal(dressHouse(PIXI, none, { chassis: 'cottage', config: { chimney: 7 }, facingRight: false }, { own: true })?.smoke ?? null, null);
  });

  it('starts from the chimney when its owner signs in and drifts off when they leave', () => {
    const parent = new Node();
    const spr = parent.addChild(new PIXI.Sprite(null));
    dressDeco(PIXI, spr, { name: 'door_asset_house_small_01', w: 200, h: 200 }, { street: 'GQRX', lot: 1105 });
    const at = (ms) => tickHomeFronts(ms, engine, { hidden: false });
    at(1000);
    assert.equal(puffs(), 0);
    hearSmoke({ street: 'GQRX', lots: [1105] });
    at(1300);
    assert.ok(puffs() <= 1);
    for (let t = 1300; t < 9000; t += 100) at(t);
    assert.ok(puffs() >= 4);
    hearSmoke({ street: 'GQRX', lots: [] });
    at(9300);
    assert.ok(puffs() >= 3, 'the last of it is still in the air');
    for (let t = 9300; t < 17000; t += 100) at(t);
    assert.equal(puffs(), 0);
    // The street is redrawn: the front goes with its picture.
    parent.removeChild(spr);
    at(17100);
    assert.equal(homeFrontsState().fronts.length, 0);
    assert.equal(parent.children.length, 0);
  });

  it('is left alone off screen, and holds still with less motion', () => {
    setHomeStreetOwner(0);
    const box = new Node();
    dressTower(PIXI, box, composeTower('base', 0, { floor_top: 3 }, true));
    const f = homeFrontsState();
    if (!f.fronts.length) assert.fail('a slate roof has two chimneys');
    box.visible = false;
    tickHomeFronts(1000, engine, { hidden: false });
    assert.equal(puffs(), 0);
    box.visible = true;
    globalThis.matchMedia = () => ({ matches: true, addEventListener() {} });
    try {
      tickHomeFronts(2000, engine, { hidden: false });
      const layer = box.children.at(-1);
      const was = layer.children.map((s) => [s.x, s.y, s.visible]);
      assert.ok(was.filter((s) => s[2]).length >= 2);
      tickHomeFronts(5000, engine, { hidden: false });
      assert.deepEqual(layer.children.map((s) => [s.x, s.y, s.visible]), was);
    } finally {
      delete globalThis.matchMedia;
    }
  });
});

describe('the roof over the rooms', () => {
  const end = (style) => roofTopRows(style, 5, 0).rows.at(-1);
  const roof = (style, who) => {
    const room = new Node(), pieces = room.addChild(new Node()), spr = pieces.addChild(new PIXI.Sprite(null));
    return { room, pieces, spr, row: end(style), f: dressRoofTop(PIXI, room, spr, end(style), who) };
  };

  it('the Cottage\'s stone chimney smokes, over its cap; no other style has one', () => {
    const { room, pieces, f, row } = roof('cottage', { own: true });
    assert.ok(f.smoke && !f.glows.length);
    assert.equal(pieces.children.length, 1, 'never among the pieces the room\'s dark is cut to');
    assert.equal(room.children.at(-1), f.box);
    tickHomeFronts(1000, engine, { hidden: false });
    assert.ok(puffs() >= 4);
    for (const s of f.smokeLayer.children) assert.ok(s.x > row.x + 70 && s.y < row.y + 12);
    for (const style of ['frog', 'creepy', 'hominid', 'firebog', 'whimsy', 'orient', 'shipwreck', 'tipi', 'bone']) assert.equal(roof(style, { own: true }).f, null, style);
  });

  it('on a visit it is by the server\'s word for that home, and goes when the room is drawn again', () => {
    const { spr } = roof('cottage', { owner: 7 });
    tickHomeFronts(1000, engine, { hidden: false });
    assert.equal(puffs(), 0);
    hearSmoke({ street: 'HOME_7', on: true });
    for (let t = 1300; t < 9000; t += 100) tickHomeFronts(t, engine, { hidden: false });
    assert.ok(puffs() >= 4);
    spr.destroy();
    tickHomeFronts(9100, engine, { hidden: false });
    assert.equal(homeFrontsState().fronts.length, 0);
    const homes = read('public/js/features/homes-feature.js');
    // The house's ground floor and an upper floor, and since #2071 an extra Quarter lot's house by its key and by its door.
    assert.equal(homes.match(/upstairs: 'visit'[^\n]*owner: v\.owner \|\| 0 \}/g).length, 4);
    assert.equal(homes.match(/upstairs: 'visit'/g).length, 4, 'every visited roof names whose it is');
  });
});

describe('wiring', () => {
  it('home streets, lots and the shared clock', () => {
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /dressHouse\(PIXI, house, h, owner === 0 \? \{ own: true \} : \{ owner, lamp: lamp === true \}\)/);
    assert.match(homes, /tickHomeFronts\(now, engine\)/);
    assert.match(homes, /owner: v\.owner \|\| null, lamp: v\.lampOn/);
    const quarter = read('public/js/features/quarter-feature.js');
    assert.match(quarter, /if \(row\) \{\n    const who = row\.owner\.id === myId\(engine\) \? \{ own: true \}/);
  });

  it('a lamp of your own is asked as it is now', () => {
    let on = false;
    setOwnLamps({ house: () => on });
    assert.equal(lampLit({ own: true }), false);
    on = true;
    assert.equal(lampLit({ own: true }), true);
    assert.equal(lampLit({ owner: 7, lamp: true }), true);
    assert.equal(lampLit({ owner: 7 }), false);
  });
});
