/**
 * #1553 (Femke, iPhone: a Coconut Armchair drawn as the top-left half of its picture, at half size,
 * until a reload). js/textures.js sizes a picture's TextureSource from the <img>'s natural size, and
 * Pixi's WebGL 2 upload gives texImage2D that size: a picture larger than it is cut to its top-left
 * corner. Half of 381 x 354 is what the style picker's 64 px tiles draw it at on a 3x screen (192 x
 * 178). A natural size read short is now read again (when the URL is asked for again, and once by
 * itself a moment after the load) and the source takes the true size; each change is named in the
 * bug report's image line (imageFailureLine). Austin 2026-12-19, Explainer dec-19-afternoon-check call 10.
 * Run: node --test tests/texture-natural-size-1553.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

class Emitter {
  constructor() { this.handlers = new Map(); }
  on(ev, fn, ctx) { (this.handlers.get(ev) || this.handlers.set(ev, []).get(ev)).push([fn, ctx]); return this; }
  emit(ev, ...a) { for (const [fn, ctx] of this.handlers.get(ev) || []) fn.apply(ctx, a); return this; }
}
class ImageSource extends Emitter {
  constructor({ resource, label, resolution = 1 }) {
    super();
    Object.assign(this, { resource, label, resolution, width: 1 / resolution, height: 1 / resolution, pixelWidth: 1, pixelHeight: 1, updates: 0, resizes: 0 });
  }
  resize(w, h, res) {
    const pw = Math.round(w * res);
    const ph = Math.round(h * res);
    const changed = pw !== this.pixelWidth || ph !== this.pixelHeight;
    Object.assign(this, { width: w, height: h, resolution: res, pixelWidth: pw, pixelHeight: ph });
    if (changed) {
      this.resizes += 1;
      this.emit('resize', this);
    }
    return changed;
  }
  update() { this.updates += 1; }
}
class Texture {
  constructor({ source, frame, label, dynamic }) { Object.assign(this, { source, frame, label, dynamic: Boolean(dynamic) }); }
}

/** URLs whose <img> reads a short natural size (w, h) until `shortUntilTrue` is cleared. */
const short = new Map();
class FakeImage {
  constructor() { this.w = 0; this.h = 0; }
  get naturalWidth() { return this.w && short.has(this.path) ? short.get(this.path)[0] : this.w; }
  get naturalHeight() { return this.h && short.has(this.path) ? short.get(this.path)[1] : this.h; }
  set src(url) {
    this._src = url;
    this.path = String(url).split('?')[0];
    setTimeout(() => {
      const m = /(\d+)x(\d+)/.exec(url);
      this.w = m ? Number(m[1]) : 64;
      this.h = m ? Number(m[2]) : 32;
      this.onload?.();
    }, 1);
  }
  get src() { return this._src; }
  decode() { return Promise.resolve(); }
}

let T;
const saved = {};
before(async () => {
  for (const k of ['PIXI', 'Image', 'document']) saved[k] = globalThis[k];
  globalThis.PIXI = { ImageSource, Texture };
  globalThis.Image = FakeImage;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {} }) }) };
  T = await import('../public/js/textures.js?v=0978f164');
});
after(() => {
  for (const [k, v] of Object.entries(saved)) globalThis[k] = v;
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

describe('#1553: a picture whose natural size was read short', () => {
  it('takes the true size when its URL is asked for again (a room drawn again)', async () => {
    const url = 'assets/coconut_381x354@3x.webp';
    short.set(url, [192, 178]);
    const t = await T.loadTexture(url);
    // What Femke's phone drew: a source half the picture's size, so the GPU copy is its top-left half.
    assert.deepEqual([t.source.pixelWidth, t.source.pixelHeight], [192, 178]);
    short.delete(url);
    assert.equal(T.textureFromUrl(url), t);
    assert.deepEqual([t.source.pixelWidth, t.source.pixelHeight], [381, 354]);
    assert.deepEqual([t.source.width, t.source.height, t.source.resolution], [127, 118, 3]);
    assert.equal(t.source.resizes, 2, 'the fill, then the true size (sprites and the GPU copy follow the resize)');
    assert.match(T.imageFailureLine(), /image size changed: assets\/coconut_381x354@3x\.webp 192x178 then 381x354/);
  });

  it('takes the true size by itself a moment after the load', async () => {
    const url = 'assets/banana_300x150@3x.webp';
    short.set(url, [150, 75]);
    const t = await T.loadTexture(url);
    assert.deepEqual([t.source.pixelWidth, t.source.pixelHeight], [150, 75]);
    short.delete(url);
    await wait(T.NATURAL_RECHECK_MS + 50);
    assert.deepEqual([t.source.pixelWidth, t.source.pixelHeight], [300, 150]);
    assert.deepEqual([t.source.width, t.source.height], [100, 50]);
  });

  it('leaves a picture read true alone, and says nothing in the report', async () => {
    T.resetImageFailures();
    const t = await T.loadTexture('assets/rug_200x100@3x.webp');
    const before = t.source.resizes;
    T.textureFromUrl('assets/rug_200x100@3x.webp');
    T.sourceFromUrl('assets/rug_200x100@3x.webp');
    await wait(T.NATURAL_RECHECK_MS + 50);
    assert.equal(t.source.resizes, before);
    assert.deepEqual([t.source.width, t.source.height], [200 / 3, 100 / 3]);
    assert.equal(T.imageFailureLine(), '');
  });

  it('keeps the size when the picture stops answering (no natural size): nothing to go on', async () => {
    const url = 'assets/lamp_90x60.webp';
    const t = await T.loadTexture(url);
    t.source.resource.w = 0;
    t.source.resource.h = 0;
    T.textureFromUrl(url);
    assert.deepEqual([t.source.pixelWidth, t.source.pixelHeight], [90, 60]);
  });

  it('heals a permanently short WebKit <img> via createImageBitmap when verifyTextureSize names the true logical size', async () => {
    const savedFetch = globalThis.fetch;
    const savedBmp = globalThis.createImageBitmap;
    try {
      globalThis.fetch = async () => ({ ok: true, blob: async () => ({ size: 1234 }) });
      globalThis.createImageBitmap = async () => ({ width: 408, height: 654, close() {} });
      T.resetImageFailures();
      const url = 'assets/tetromino_408x654@3x.webp';
      // WebKit permanently reports 1/3 natural size (136x218) while CachedImage holds 3x srcset density.
      short.set(url, [136, 218]);
      const t = await T.loadTexture(url);
      assert.deepEqual([t.source.pixelWidth, t.source.pixelHeight], [136, 218]);
      // Caller (homes-feature furnitureView) passes the known 1x logical dimensions (136x218 -> expects 408x654 @3x).
      assert.equal(T.verifyTextureSize(t, 136, 218), true);
      await wait(15);
      assert.deepEqual([t.source.pixelWidth, t.source.pixelHeight], [408, 654]);
      assert.deepEqual([t.source.width, t.source.height, t.source.resolution], [136, 218, 3]);
      assert.match(T.imageFailureLine(), /image size changed: assets\/tetromino_408x654@3x\.webp 136x218 then 408x654/);
    } finally {
      short.delete('assets/tetromino_408x654@3x.webp');
      globalThis.fetch = savedFetch;
      globalThis.createImageBitmap = savedBmp;
    }
  });
});
