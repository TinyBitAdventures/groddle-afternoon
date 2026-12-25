/**
 * #1621: the zoom jumped going between house floors. Upper floors have no back yard, so the stage's
 * bottom fit (location-view groundFitScale) took a shallower floor and zoomed in. Glitch's house was one
 * location with one scale. The width half (narrow upper floors stretch) follows the #1614 call.
 * Run: node --test tests/house-floor-zoom-1621.test.js
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { Display, FakeEl, fakePixi } from './fake-scene.js';
globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
class FakeTexture extends Display { constructor(o = {}) { super(); this.source = o.source; } }
FakeTexture.EMPTY = new Display(); FakeTexture.from = (s) => new FakeTexture({ source: s });
const pixi = new Proxy({ Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: FakeTexture }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });
globalThis.PIXI = pixi; globalThis.Image ??= class { set src(_) {} };
const { visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=ac4428b7');
const { INTERIOR, createHomeDecorState, floorRestY } = await import('../public/js/home-decor.js?v=1e6d1d0a');
const { createFloorsState, noteDoorPlaced, addFloor, DOOR_CLASS } = await import('../public/js/home-floors.js?v=5a7dda62');
const { stageFor, sceneBottomLine, sceneViewCap, sceneViewWidthCap, groundFitScale, reachableFloorY } = await import('../public/js/location-view.js?v=214d09fb');
function house(n, segs) {
  const ground = createHomeDecorState({ wallSegments: segs });
  const fs = createFloorsState({}, ground);
  for (let f = 1; f < n; f += 1) {
    const top = f === 1 ? ground : fs.upper[f - 2];
    top.placed.push({ id: top.nextId++, classTsid: DOOR_CLASS, slot: 'floor', x: 600, y: floorRestY(DOOR_CLASS), facingRight: true, z: 1, on: null });
    noteDoorPlaced(fs, f - 1, top.nextId - 1); addFloor(fs, ground);
  }
  return { ground, fs };
}
function visit(h, floor) {
  const base = { PIXI: pixi, entityLayer: new Display(), fxLayer: new Display(), spawnGarden: () => null, register: () => null };
  const engine = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()) });
  const homes = { cult: { items: [] }, backYard: { items: [] }, decor: h.ground, floors: { upper: h.fs.upper, links: h.fs.links } };
  return visitorHomeScene(engine, { owner: { id: 7, name: 'Owner' }, home: { style: 'meadow' }, homes }, 'interior', { floor });
}

// game.js computerGroundFit: the deeper of the floor's own reachable floor and the house's groundFitFloorY.
function scales(s, W, H) {
  const bg = s.background; bg.worldH ||= s.height;
  const own = reachableFloorY(s.platforms || [], Number.isFinite(s.groundY) ? s.groundY : s.height - 80, s.width);
  const house = Number(bg.groundFitFloorY);
  const groundFit = { bottom: sceneBottomLine(bg) - 1, floorY: house > own ? house : own, coverCss: 63, clearance: 40 };
  return [0, 0.5, 1].map((zoom) => stageFor({ width: W, height: H, packReserve: 132, sceneWidth: sceneViewWidthCap(bg, s.width), sceneHeight: sceneViewCap(bg), groundFit, zoom }).scale);
}

it('#1621: a wide house keeps one zoom going upstairs (1909x880, the reporter\'s window)', () => {
  const h = house(2, 16);
  const ground = scales(visit(h, 0), 1909, 880);
  const upper = scales(visit(h, 1), 1909, 880);
  for (let i = 0; i < 3; i += 1) assert.ok(Math.abs(ground[i] - upper[i]) < 0.005, `zoom step ${i}: ${ground[i]} vs ${upper[i]}`);
});

it('#1621: every upper floor carries the back yard ground for the bottom fit', () => {
  const s = visit(house(3, 10), 2);
  assert.ok(Number(s.background.groundFitFloorY) >= 680, String(s.background.groundFitFloorY));
});
