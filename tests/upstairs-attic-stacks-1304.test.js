import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

globalThis.document ??= {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
};
class FakeTexture extends Display {
  constructor(opts = {}) {
    super();
    this.source = opts.source;
  }
}
FakeTexture.EMPTY = new Display();
FakeTexture.from = (src) => new FakeTexture({ source: src });
const pixi = new Proxy(
  { Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: FakeTexture },
  { get: (t, k) => (k in t ? t[k] : fakePixi[k]) },
);
globalThis.PIXI = pixi;
globalThis.Image ??= class { set src(_) {} };

const { createHomeDecorState, INTERIOR } = await import('../public/js/home-decor.js?v=61fa3d1f');
const { roomPieces } = await import('../public/js/home-wallpaper.js?v=060cf920');
const { homesFeature, shotGroundStacks } = await import('../public/js/features/homes-feature.js?v=dc7cd418');

describe('Report #1304: upstairsLayer keeps shared attic stacks on home-attic-floor', () => {
  const topFloorDecor = createHomeDecorState();
  const topRoom = roomPieces(topFloorDecor, { floorY: INTERIOR.floorY, leftOpen: false, above: null });
  const atticStack = { id: 'drop-0000000000000001', classTsid: 'note', count: 1, x: 400, y: topRoom.atticFloorY };

  it('shotGroundStacks keeps an attic stack at atticFloorY when room geometry is passed', () => {
    const settled = shotGroundStacks([atticStack], { decor: topFloorDecor, room: topRoom });
    assert.equal(settled[0].y, topRoom.atticFloorY);
  });

  for (const [label, at, upperCount, topIndex] of [
    ['3-floor house viewed from 2nd floor', 1, 2, 2],
    ['2-floor house viewed from ground floor', 0, 1, 1],
  ]) {
    it(`${label} draws the top floor's shared attic stack in the attic, not on the room floor`, () => {
      const drawnShared = [];
      const engine = {
        PIXI: pixi,
        mode: 'multiplayer',
        streetTsid: 'RH_HOME_INT',
        homeContext: () => ({ owned: true, inHome: true, room: 'interior', style: 'meadow' }),
        param: () => null,
        setData: () => {},
        save: () => {},
        query: (name, arg) => {
          if (name === 'homeShotDrops' && arg?.room === 'interior' && arg?.floor === topIndex) return [{ ...atticStack }];
          return null;
        },
        drawOwnStacks: () => 0,
        drawStacks: (stacks) => { drawnShared.push(...stacks); return stacks.length; },
      };

      const ground = createHomeDecorState();
      const upper = Array.from({ length: upperCount }, () => createHomeDecorState());
      homesFeature.restore({
        decor: ground,
        floors: { at, upper, doors: [] },
      }, engine);

      const scene = homesFeature.homeScene('interior', engine);
      assert.ok(scene.background.upstairs, 'builds upstairsLayer for the floor above');
      assert.equal(drawnShared.length, 1, 'draws the top floor shared attic stack');
      assert.equal(drawnShared[0].y, topRoom.atticFloorY, `attic stack rests at y=${topRoom.atticFloorY}, not floor y=${INTERIOR.floorY}`);
    });
  }
});
