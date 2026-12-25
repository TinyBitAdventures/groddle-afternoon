/**
 * #1621, the width half (Austin's call 2026-12-20, A): an upper house floor has no back yard, so it is
 * narrower than the ground floor, and where it was narrower than the window it magnified to fill it:
 * going upstairs at Wide zoomed in about 5% in a 16-segment house, 12% in a 10 and 43% in a 7 (1909 px).
 * Now a room never draws closer than the zoom the player chose gives the widest floor (the ground floor
 * with its yard: features/homes-feature.js fillWidth, js/location-view.js computerStage), and a narrower
 * floor sits centred between side margins. Glitch's house was one location with one scale.
 * The height half: house-floor-zoom-1621.test.js.
 * Run: node --test tests/house-floor-width-1621.test.js
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { readFileSync } from 'node:fs';
import { Display, FakeEl, fakePixi } from './fake-scene.js';
globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
class FakeTexture extends Display { constructor(o = {}) { super(); this.source = o.source; } }
FakeTexture.EMPTY = new Display(); FakeTexture.from = (s) => new FakeTexture({ source: s });
const pixi = new Proxy({ Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: FakeTexture }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });
globalThis.PIXI = pixi; globalThis.Image ??= class { set src(_) {} };
const { visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=dac0ab8c');
const { createHomeDecorState, floorRestY, interiorWidth } = await import('../public/js/home-decor.js?v=e68154aa');
const { createFloorsState, noteDoorPlaced, addFloor, DOOR_CLASS } = await import('../public/js/home-floors.js?v=2a92cebe');
const { stageFor, sceneBottomLine, sceneViewCap, sceneViewWidthCap, reachableFloorY } = await import('../public/js/location-view.js?v=2e0633aa');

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

// As game.js stageArgs and computerGroundFit ask for a house floor's stage; `widthFix` false drops fillWidth (before).
function stage(s, W, H, zoom, { widthFix = true, phone = false } = {}) {
  const bg = s.background; bg.worldH ||= s.height;
  const own = reachableFloorY(s.platforms || [], Number.isFinite(s.groundY) ? s.groundY : s.height - 80, s.width);
  const house = Number(bg.groundFitFloorY);
  const groundFit = { bottom: sceneBottomLine(bg) - 1, floorY: house > own ? house : own, coverCss: 63, clearance: 40 };
  return stageFor({ width: W, height: H, packReserve: 132, sceneWidth: sceneViewWidthCap(bg, s.width), sceneHeight: sceneViewCap(bg), groundFit, zoom, phone, fillWidth: widthFix ? bg.fillWidth : undefined });
}

it('#1621: every upper floor knows its ground floor\'s width (the room and the back yard)', () => {
  for (const segs of [7, 10, 16]) {
    const h = house(2, segs);
    const ground = visit(h, 0);
    const upper = visit(h, 1);
    assert.equal(upper.width, interiorWidth(h.ground));
    assert.equal(upper.background.fillWidth, ground.width, `${segs} segments`);
    assert.ok(ground.width > upper.width);
  }
});

for (const [W, H] of [[1909, 1032], [1909, 880], [2560, 1310]]) {
  it(`#1621: ${W} x ${H}, 7, 10 and 16 segments: going upstairs keeps the zoom at Wide, halfway and Original (fails before)`, () => {
    let jumpedBefore = 0;
    for (const segs of [7, 10, 16]) {
      const h = house(2, segs);
      for (const zoom of [0, 0.5, 1]) {
        const g = stage(visit(h, 0), W, H, zoom);
        const u = stage(visit(h, 1), W, H, zoom);
        assert.ok(Math.abs(u.scale - g.scale) <= g.scale * 0.005, `${segs} segs zoom ${zoom}: ground ${g.scale} upper ${u.scale}`);
        // A floor narrower than the view stops at its own width, centred between margins.
        if (Math.round(W / u.scale) > visit(h, 1).width) {
          assert.equal(u.bordered, true, `${segs} segs zoom ${zoom}`);
          assert.equal(u.viewW, visit(h, 1).width);
          assert.ok(Math.abs(u.cssWidth - u.viewW * u.scale) < 1e-6 && u.cssWidth < W);
        } else assert.equal(u.bordered, undefined);
        const before = stage(visit(h, 1), W, H, zoom, { widthFix: false });
        if (before.scale > g.scale * 1.01) jumpedBefore += 1;
      }
    }
    assert.ok(jumpedBefore > 0, 'the upper floor zoomed in before');
  });
}

it('#1621: the reported jumps at Wide, 1909 px: about 43% (7 segments) before, none now', () => {
  const h = house(2, 7);
  const g = stage(visit(h, 0), 1909, 1032, 0);
  const before = stage(visit(h, 1), 1909, 1032, 0, { widthFix: false });
  const after = stage(visit(h, 1), 1909, 1032, 0);
  assert.ok(before.scale / g.scale > 1.3, `before ${before.scale / g.scale}`);
  assert.ok(Math.abs(after.scale / g.scale - 1) < 0.005, `after ${after.scale / g.scale}`);
});

it('#1621: phones keep their own rule (upright and sideways)', () => {
  const h = house(2, 7);
  for (const [W, H] of [[402, 812], [411, 810], [874, 402]]) {
    const a = stage(visit(h, 1), W, H, 0, { phone: true });
    const b = stage(visit(h, 1), W, H, 0, { phone: true, widthFix: false });
    assert.deepEqual(a, b, `${W} x ${H}`);
    assert.equal(a.bordered, undefined);
  }
});

it('#1621: the owner\'s own upper floors carry it too, and game.js passes it to the stage', () => {
  const src = readFileSync(new URL('../public/js/features/homes-feature.js', import.meta.url), 'utf8');
  assert.match(src, /background\.fillWidth = houseX0\(\) \+ interiorWidth\(houseDecor\);/);
  assert.match(src, /background\.fillWidth = houseX0\(\) \+ interiorWidth\(v\.decor\);/);
  assert.match(readFileSync(new URL('../public/game.js', import.meta.url), 'utf8'), /fillWidth: bgLayer\?\.fillWidth,/);
});
