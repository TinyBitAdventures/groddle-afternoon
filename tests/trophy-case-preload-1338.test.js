/**
 * #1338: Trophy shelf (drawCaseTrophies in home-storage-feature.js) called fit() immediately on an
 * unloaded @3x icon texture (1x1 placeholder at resolution 3 -> width 1/3, height 1/3), exploding
 * spr.scale to 150, and used onLoaded() instead of onArrives() so a failed-then-retried icon stayed
 * un-fitted.
 *
 * Run: node --test tests/trophy-case-preload-1338.test.js
 */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';

class Emitter {
  constructor() { this.handlers = new Map(); }
  on(ev, fn, ctx) { (this.handlers.get(ev) || this.handlers.set(ev, []).get(ev)).push([fn, ctx]); return this; }
  off(ev, fn) {
    const list = this.handlers.get(ev);
    if (!list) return this;
    this.handlers.set(ev, list.filter(([f]) => f !== fn));
    return this;
  }
  emit(ev, ...a) { for (const [fn, ctx] of [...(this.handlers.get(ev) || [])]) fn.apply(ctx, a); return this; }
}

class ImageSource extends Emitter {
  constructor({ resource, label, resolution = 1 }) {
    super();
    Object.assign(this, {
      resource,
      label,
      resolution,
      width: 1 / resolution,
      height: 1 / resolution,
      pixelWidth: 1,
      pixelHeight: 1,
      updates: 0,
      destroyed: false,
    });
  }
  resize(w, h, res) {
    const pw = Math.round(w * res);
    const ph = Math.round(h * res);
    const changed = pw !== this.pixelWidth || ph !== this.pixelHeight;
    Object.assign(this, { width: w, height: h, resolution: res, pixelWidth: pw, pixelHeight: ph });
    if (changed) this.emit('resize', this);
    return changed;
  }
  update() { this.updates += 1; }
  unload() { this.unloads = (this.unloads || 0) + 1; }
}

class Texture {
  constructor({ source, frame, label, dynamic }) {
    Object.assign(this, { source, frame, label, dynamic: Boolean(dynamic) });
  }
  get width() { return this.frame ? this.frame.width : this.source.width; }
  get height() { return this.frame ? this.frame.height : this.source.height; }
}

class Container {
  constructor() {
    this.children = [];
    this.parent = null;
    this.destroyed = false;
    this.x = 0;
    this.y = 0;
    this.zIndex = 0;
    this.scale = { x: 1, y: 1, set(a, b = a) { this.x = a; this.y = b; } };
    this.anchor = { x: 0, y: 0, set(a, b = a) { this.x = a; this.y = b; } };
  }
  addChild(...kids) {
    for (const k of kids) {
      k.parent?.removeChild?.(k);
      k.parent = this;
      this.children.push(k);
    }
    return kids[0];
  }
  removeChild(k) {
    const i = this.children.indexOf(k);
    if (i >= 0) this.children.splice(i, 1);
    if (k) k.parent = null;
    return k;
  }
  destroy() {
    this.destroyed = true;
    this.parent?.removeChild(this);
    for (const k of [...this.children]) k.destroy?.();
  }
}

class Graphics extends Container {
  rect() { return this; }
  roundRect() { return this; }
  fill() { return this; }
  stroke() { return this; }
}

/** Mimics Pixi 8 Sprite width/height setters so calling width=50 on a 1/3px placeholder explodes scale to 150. */
class Sprite extends Container {
  constructor(texture) {
    super();
    this.texture = texture;
  }
  get width() { return Math.abs(this.scale.x) * (this.texture?.width || 0); }
  set width(v) {
    const tw = this.texture?.width || 0;
    const sign = Math.sign(this.scale.x) || 1;
    this.scale.x = tw !== 0 ? (v / tw) * sign : sign;
  }
  get height() { return Math.abs(this.scale.y) * (this.texture?.height || 0); }
  set height(v) {
    const th = this.texture?.height || 0;
    const sign = Math.sign(this.scale.y) || 1;
    this.scale.y = th !== 0 ? (v / th) * sign : sign;
  }
}

// Controlled Image double: tests decide when each URL succeeds or fails.
const pendingImages = [];
class ControlledImage {
  constructor() { this.naturalWidth = 0; this.naturalHeight = 0; }
  set src(url) {
    this._src = url;
    if (url) pendingImages.push(this);
  }
  get src() { return this._src; }
  decode() { return Promise.resolve(); }
  succeed(w, h) {
    this.naturalWidth = w;
    this.naturalHeight = h;
    this.onload?.();
  }
  fail() {
    this.onerror?.();
  }
}

const saved = {};
let T;
let homeStorageFeature;
let homesFeature;
let itemIcon;
let origHomesState;
let lastEngine = null;

const flush = () => new Promise((r) => setTimeout(r, 15));

function makeEngine() {
  const entityLayer = new Container();
  return {
    mode: 'solo',
    started: true,
    streetTsid: 'LHOMETEST1338',
    PIXI: globalThis.PIXI,
    entityLayer,
    homeContext: () => ({ inHome: true }),
    setData: () => {},
    register: (t) => t,
    unregister: () => {},
  };
}

before(async () => {
  for (const k of ['PIXI', 'Image', 'document']) saved[k] = globalThis[k];
  globalThis.PIXI = { ImageSource, Texture, Container, Graphics, Sprite };
  globalThis.Image = ControlledImage;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {} }) }) };
  T = await import('../public/js/textures.js?v=70e1b100');
  // Mirror icon-hires.js: rewrite trophy icons to @3x so textures.js gives them resolution 3.
  T.addUrlRoute('test-3x', (url) => (url.includes('trophy_') && !url.includes('@3x') ? url.replace(/(\.[a-z0-9]+)$/i, '@3x$1') : null));
  ({ itemIcon } = await import('../public/js/inventory.js?v=f2b875a0'));
  ({ homesFeature } = await import('../public/js/features/homes-feature.js?v=1ec55292'));
  ({ homeStorageFeature } = await import('../public/js/features/home-storage-feature.js?v=26f5bc4f'));
  origHomesState = homesFeature._state;
});

afterEach(() => {
  if (lastEngine) homeStorageFeature.onStreetClear(lastEngine);
  lastEngine = null;
  homesFeature._state = origHomesState;
  pendingImages.length = 0;
});

after(() => {
  homesFeature._state = origHomesState;
  for (const [k, v] of Object.entries(saved)) globalThis[k] = v;
});

function setupCase(trophies) {
  const decor = {
    placed: [{ id: 101, classTsid: 'bag_trophycase_ok', x: 500, y: 300, trophies }],
  };
  const fakeState = {
    scene: { room: 'interior', construction: false, background: { houseX: 0 } },
    decor,
    houseDecor: decor,
    mode: null,
  };
  homesFeature._state = () => fakeState;
  const engine = makeEngine();
  lastEngine = engine;
  homeStorageFeature.onStreetEnter({}, engine);
  homeStorageFeature.onTick(16, 0, engine);
  return engine;
}

describe('#1338: trophy shelf pre-load scale and retry arrival', () => {
  it('hides an unloaded @3x trophy at scale 0 (never scale 150), then fits cleanly on arrival', async () => {
    const cls = 'trophy_gem';
    const expectedUrl = T.routeUrl(itemIcon(cls));
    assert.match(expectedUrl, /@3x\./);

    const engine = setupCase([cls]);
    const spr = engine.entityLayer.children.find((c) => c.label === 'trophy-case-101-0');
    assert.ok(spr, 'trophy sprite added to entityLayer');
    assert.equal(T.isLoaded(spr.texture), false);
    assert.equal(spr.texture.source.resolution, 3);
    assert.equal(spr.scale.x, 0, 'unloaded @3x sprite starts hidden at scale 0');
    assert.equal(spr.scale.y, 0, 'unloaded @3x sprite starts hidden at scale 0');

    const img = pendingImages.find((im) => im.src === expectedUrl);
    assert.ok(img, 'texture load kicked off');
    // 150x120 physical @3x -> 50x40 logical -> fits 50px box at scale 1 (50x40).
    img.succeed(150, 120);
    await flush();

    assert.equal(T.isLoaded(spr.texture), true);
    assert.equal(spr.width, 50);
    assert.equal(spr.height, 40);
    assert.equal(spr.scale.x, 1);
    assert.equal(spr.scale.y, 1);
  });

  it('fits immediately when the icon texture is already loaded', async () => {
    const cls = 'trophy_fruit';
    const rawUrl = itemIcon(cls);
    const expectedUrl = T.routeUrl(rawUrl);

    const tex = T.textureFromUrl(rawUrl);
    const img = pendingImages.find((im) => im.src === expectedUrl);
    assert.ok(img, 'preload started');
    img.succeed(300, 150); // 100x50 logical -> fits 50px box at 50x25 (scale 0.5)
    await flush();
    assert.equal(T.isLoaded(tex), true);

    const engine = setupCase([cls]);
    const spr = engine.entityLayer.children.find((c) => c.label === 'trophy-case-101-0');
    assert.ok(spr, 'trophy sprite added to entityLayer');
    assert.equal(spr.width, 50);
    assert.equal(spr.height, 25);
    assert.equal(spr.scale.x, 0.5);
    assert.equal(spr.scale.y, 0.5);
  });

  it('fits on a later retry arrival after an initial load failure (onArrives, not onLoaded)', async () => {
    const cls = 'trophy_gas';
    const expectedUrl = T.routeUrl(itemIcon(cls));

    const engine = setupCase([cls]);
    const spr = engine.entityLayer.children.find((c) => c.label === 'trophy-case-101-0');
    assert.ok(spr, 'trophy sprite added to entityLayer');
    assert.equal(spr.scale.x, 0);

    // First try fails: sprite stays hidden at scale 0.
    const first = pendingImages.find((im) => im.src === expectedUrl);
    assert.ok(first);
    first.fail();
    await flush();
    assert.equal(spr.scale.x, 0, 'failed load stays at scale 0, never explodes');

    // Simulate a later retry succeeding and filling the same TextureSource in place.
    spr.texture.source.resize(40, 50, 3);
    spr.texture.source.emit('loaded', spr.texture.source);
    assert.equal(spr.width, 40);
    assert.equal(spr.height, 50);
    assert.equal(spr.scale.x, 1);
    assert.equal(spr.scale.y, 1);
  });

  it('skips fitting safely if the trophy sprite was destroyed before its icon arrived', async () => {
    const cls = 'trophy_spice';
    const expectedUrl = T.routeUrl(itemIcon(cls));

    const engine = setupCase([cls]);
    const spr = engine.entityLayer.children.find((c) => c.label === 'trophy-case-101-0');
    assert.ok(spr);
    spr.destroy();

    const img = pendingImages.find((im) => im.src === expectedUrl);
    assert.ok(img);
    img.succeed(150, 150);
    await flush();
    assert.equal(spr.destroyed, true);
    assert.equal(spr.scale.x, 0, 'destroyed sprite was not resized');
  });
});
