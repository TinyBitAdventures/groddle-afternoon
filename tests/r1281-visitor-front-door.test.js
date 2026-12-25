/**
 * #1281: visitors walked into a house at its back (the yard end) instead of by the Front Door.
 * neighbours-mp-feature show() passes doorX: null when no Door was used, and homes-feature read
 * it with Number.isFinite(Number(opts.doorX)), true for null (Number(null) is 0), so a walk-in
 * landed at the house's left end and an arrival upstairs at x 80. Glitch's street door led to
 * the inside door for everyone (GameServerJS locations/inc_houses.js 868-869).
 * Run: node --test tests/r1281-visitor-front-door.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Display, FakeEl, fakePixi } from './fake-scene.js';

globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
class FakeTexture extends Display {
  constructor(opts = {}) {
    super();
    this.source = opts.source;
  }
}
FakeTexture.EMPTY = new Display();
FakeTexture.from = (src) => new FakeTexture({ source: src });
const pixi = new Proxy({ Container: Display, Graphics: Display, Sprite: Display, Text: Display, TilingSprite: Display, ImageSource: Display, Texture: FakeTexture }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = pixi;
globalThis.Image ??= class { set src(_) {} };

const { arrivalX, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=ddf41a76');

const VIEW = {
  owner: { id: 7, name: 'Ada' },
  home: { style: 'meadow' },
  homes: {
    cult: { items: [] },
    backYard: { items: [] },
    decor: { wallSegments: 9, placed: [{ id: 3, classTsid: 'furniture_door', slot: 'floor', x: 600, y: 620, facingRight: true, z: 1, on: null }] },
    floors: {
      upper: [{ placed: [{ id: 1, classTsid: 'furniture_door', slot: 'floor', x: 300, y: 620, facingRight: true, z: 1, on: null }] }],
      links: [{ floor: 0, up: 3, down: 1, upX: 600, downX: 300 }],
    },
  },
};

function sceneEngine() {
  const base = { PIXI: pixi, entityLayer: new Display(), fxLayer: new Display(), spawnGarden: () => null };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' || String(k).startsWith('spawn') ? undefined : new Display()) });
}

describe('#1281 a visitor walks in by the Front Door', () => {
  it('arrivalX reads no value as none, not as 0', () => {
    assert.deepEqual([null, undefined, '', 'x', NaN, Infinity].map(arrivalX), [null, null, null, null, null, null]);
    assert.deepEqual([0, 600, '600', -5].map(arrivalX), [0, 600, 600, -5]);
  });

  it('the ground floor, with doorX: null as show() passes it, puts the visitor beside the Front Door', () => {
    const e = sceneEngine();
    const omitted = visitorHomeScene(e, VIEW, 'interior', {});
    const asShown = visitorHomeScene(e, VIEW, 'interior', { returnLabel: '', floor: 0, via: '', doorX: null });
    const roomX = asShown.populate(e).roomX;
    assert.equal(omitted.spawnX, omitted.doorX - 80);
    assert.equal(asShown.spawnX, asShown.doorX - 80, 'by the Front Door, not the yard end');
    assert.notEqual(asShown.spawnX, roomX);
    assert.equal(visitorHomeScene(e, VIEW, 'interior', { doorX: '' }).spawnX, asShown.doorX - 80);
    // Down a Door from upstairs still lands beside that Door.
    const down = visitorHomeScene(e, VIEW, 'interior', { floor: 0, doorX: 600 });
    assert.equal(down.spawnX, down.populate(e).roomX + 600);
  });

  it('upstairs, with doorX: null, the visitor arrives at the Door down, not at x 80', () => {
    const e = sceneEngine();
    const up = visitorHomeScene(e, VIEW, 'interior', { floor: 1, via: '', doorX: null });
    assert.equal(up.floor, 1);
    assert.equal(up.spawnX, 300);
    assert.equal(visitorHomeScene(e, VIEW, 'interior', { floor: 1, doorX: 500 }).spawnX, 500);
  });
});
