/**
 * #1045 (R59e): smoother street changes on slower computers. js/textures.js's picture pipeline
 * (setImagePipeline) against a small Pixi stand-in:
 * - a raster file is fetched and decoded to an ImageBitmap (createImageBitmap of its Blob, off the
 *   main thread), a missing one fails, a format createImageBitmap refuses falls back to an <img>;
 * - pictures that land together fill in (and upload) a few MB a frame through js/upload-pump.js,
 *   the street's decos reaching the GPU before it is shown (preUpload, uploadAskedArt);
 * - a rasterised SVG deco is kept per file and size (js/byte-lru.js) and reused by the next street;
 * - whenLoadsSettled (the loading card's wait) resolves once the loads after a mark and the pump are done;
 * - the street keep (js/lite-memory.js keptFromGeneration): a computer keeps the art of the street in
 *   front and the one before it, and lets older streets' go on the trip.
 * Run: node --test tests/street-arrive-1045.test.js
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { keptFromGeneration, STREETS_KEPT } from '../public/js/lite-memory.js?v=5d26e8bc';
import { UPLOAD_FRAME_BYTES, gpuClock, setUploadFrameScheduler, setUploadRenderer, unloadUndrawnSince, uploadStats, resetUploadStats } from '../public/js/upload-pump.js?v=93c3c2ff';

class Emitter {
  constructor() { this.handlers = new Map(); }
  on(ev, fn, ctx) { (this.handlers.get(ev) || this.handlers.set(ev, []).get(ev)).push([fn, ctx]); return this; }
  emit(ev, ...a) { for (const [fn, ctx] of this.handlers.get(ev) || []) fn.apply(ctx, a); return this; }
}
class ImageSource extends Emitter {
  constructor({ resource, label, resolution = 1 }) {
    super();
    Object.assign(this, { resource, label, resolution, width: 1 / resolution, height: 1 / resolution, pixelWidth: 1, pixelHeight: 1, _gpuData: {} });
  }
  resize(w, h, res) {
    const pw = Math.round(w * res);
    const ph = Math.round(h * res);
    const changed = pw !== this.pixelWidth || ph !== this.pixelHeight;
    Object.assign(this, { width: w, height: h, resolution: res, pixelWidth: pw, pixelHeight: ph });
    if (changed) this.emit('resize', this);
    return changed;
  }
  update() {}
  unload() { this._gpuData = {}; }
}
class Texture {
  constructor({ source, frame, label, dynamic }) { Object.assign(this, { source, frame, label, dynamic: Boolean(dynamic) }); }
}
/** Sizes come from the file name: name_<w>x<h>. */
const sizeOf = (url) => {
  const m = /(\d+)x(\d+)/.exec(url);
  return m ? [Number(m[1]), Number(m[2])] : [64, 32];
};
class FakeImage {
  set src(url) {
    this._src = url;
    imgLoads.push(url);
    setTimeout(() => {
      [this.naturalWidth, this.naturalHeight] = sizeOf(url);
      this.onload?.();
    }, 1);
  }
  get src() { return this._src; }
  decode() { return Promise.resolve(); }
}
let imgLoads = [];
let fetches = [];
let refused = new Set();
let draws = 0;
const bandDraws = [];
const missing = new Set();
const gpuUploads = [];
const renderer = { uid: 7, texture: { initSource(s) { s._gpuData = { 7: true }; gpuUploads.push(s.label); } } };
/** The pump's frames, run by hand. */
let frames = [];
const runFrame = () => {
  const due = frames;
  frames = [];
  for (const cb of due) cb();
};
const tick = () => new Promise((r) => setTimeout(r, 5));

let T;
const saved = {};
before(async () => {
  for (const k of ['PIXI', 'Image', 'document', 'fetch', 'createImageBitmap']) saved[k] = globalThis[k];
  globalThis.PIXI = { ImageSource, Texture };
  globalThis.Image = FakeImage;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: (kind, attrs) => ({ attrs, drawImage(...a) { draws += 1; bandDraws.push(a); } }) }) };
  globalThis.fetch = async (url) => {
    fetches.push(String(url));
    if (missing.has(String(url))) return { ok: false, status: 404 };
    return { ok: true, status: 200, blob: async () => ({ url: String(url) }) };
  };
  globalThis.createImageBitmap = async (blob, opts = {}) => {
    // A canvas ('canvas' path): a copy of its size.
    if (!blob.url && blob.width > 0) return { kind: 'bitmap', from: 'canvas', width: blob.width, height: blob.height, close() {} };
    if (refused.has(blob.url)) throw new Error('InvalidStateError: no such format');
    const [w, h] = sizeOf(blob.url);
    return { kind: 'bitmap', width: opts.resizeWidth || w, height: opts.resizeHeight || h, premultiplyAlpha: opts.premultiplyAlpha, close() {} };
  };
  setUploadFrameScheduler((cb) => frames.push(cb));
  setUploadRenderer(renderer);
  // A copy of its own (?fresh=), so the pipeline set here touches no other test's textures.
  T = await import('../public/js/textures.js?fresh=arrive1045');
  T.setImagePipeline({ offThread: true, pump: true, preUpload: (url) => /assets\/decos\//.test(url) });
});
after(() => {
  setUploadFrameScheduler(null);
  setUploadRenderer(null);
  for (const [k, v] of Object.entries(saved)) globalThis[k] = v;
});
beforeEach(() => {
  imgLoads = [];
  fetches = [];
  gpuUploads.length = 0;
  resetUploadStats();
});

/** Run frames until `promise` settles (at most `max`). Returns the frames it took. */
async function framesUntil(promise, max = 40) {
  let done = false;
  promise.then(() => (done = true), () => (done = true));
  let n = 0;
  for (; n < max && !done; n += 1) {
    await tick();
    runFrame();
  }
  await tick();
  return n;
}

describe('#1045: pictures decode off the main thread (createImageBitmap of the file)', () => {
  it('fills a texture with an ImageBitmap of the fetched file, premultiplied, not an <img>', async () => {
    const tex = T.textureFromUrl('assets/sprites/a1045_200x100.webp');
    await framesUntil(T.whenLoaded(tex));
    assert.equal(T.isLoaded(tex), true);
    assert.equal(tex.source.resource.kind, 'bitmap');
    assert.equal(tex.source.resource.premultiplyAlpha, 'premultiply');
    assert.deepEqual([tex.source.width, tex.source.height], [200, 100]);
    assert.deepEqual(fetches, ['assets/sprites/a1045_200x100.webp']);
    assert.deepEqual(imgLoads, [], 'no <img> was made');
  });

  it('a missing file fails as before; a format createImageBitmap refuses falls back to an <img>', async () => {
    missing.add('assets/sprites/gone1045_10x10.webp');
    const gone = T.textureFromUrl('assets/sprites/gone1045_10x10.webp');
    await framesUntil(T.whenLoaded(gone).catch(() => {}));
    assert.equal(T.isFailed(gone), true);
    refused.add('assets/sprites/odd1045_30x20.webp');
    const odd = T.textureFromUrl('assets/sprites/odd1045_30x20.webp');
    await framesUntil(T.whenLoaded(odd));
    assert.equal(T.isLoaded(odd), true);
    assert.equal(odd.source.resource instanceof FakeImage, true);
    assert.deepEqual(imgLoads, ['assets/sprites/odd1045_30x20.webp']);
  });

  it('a far layer\'s downscaled copy is decoded at its size off the main thread', async () => {
    const tex = T.textureFromUrl('assets/decos/groddle/far1045@3x_300x150.webp?r=2', { raw: true, width: 200, height: 100 });
    await framesUntil(T.whenLoaded(tex));
    assert.equal(tex.source.resource.kind, 'bitmap');
    assert.deepEqual([tex.source.resource.width, tex.source.resource.height], [200, 100]);
    assert.deepEqual(imgLoads, []);
  });
});

describe('#1045: pictures that land together fill in a few MB a frame', () => {
  it('spreads a street\'s deco uploads over frames, each frame within the budget, and preuploads them', async () => {
    // Six decos of 1024x1024 (4 MB each) landing at once: at most one 6 MB share a frame.
    const urls = Array.from({ length: 6 }, (_, i) => `assets/decos/groddle/burst${i}_1024x1024.webp`);
    const mark = T.loadMark();
    const texs = urls.map((u) => T.textureFromUrl(u));
    const settled = T.whenLoadsSettled(mark, { maxMs: 5000 });
    const n = await framesUntil(settled);
    assert.equal(await settled, true);
    assert.ok(texs.every((t) => T.isLoaded(t)));
    const s = uploadStats();
    assert.ok(s.maxFrameBytes <= UPLOAD_FRAME_BYTES, `a frame took ${s.maxFrameBytes} bytes`);
    assert.equal(s.maxFrameJobs, 1, 'one 4 MB deco a frame');
    assert.ok(n >= 6, `took ${n} frames`);
    assert.equal(gpuUploads.length, 6, 'each deco is on the GPU before it is drawn');
  });

  it('a picture that uploads nothing (not on the GPU, not street art) costs no share', async () => {
    const urls = Array.from({ length: 4 }, (_, i) => `assets/sprites/icons/quiet${i}_1024x1024.webp`);
    const texs = urls.map((u) => T.textureFromUrl(u));
    await framesUntil(Promise.all(texs.map((t) => T.whenLoaded(t))));
    assert.equal(uploadStats().bytes, 0);
    assert.equal(gpuUploads.length, 0);
  });

  it('whenLoadsSettled gives up after maxMs (false) while a load is still out', async () => {
    const mark = T.loadMark();
    T.textureFromUrl('assets/decos/groddle/slow1045_64x64.webp');
    // No frames run: the fill waits in the pump.
    assert.equal(await T.whenLoadsSettled(mark, { maxMs: 30 }), false);
    await framesUntil(T.whenLoadsSettled(mark, { maxMs: 2000 }));
    assert.equal(await T.whenLoadsSettled(mark, { maxMs: 10 }), true, 'nothing left: settled');
  });

  it('uploadAskedArt queues the decos the new street asked for that are off the GPU (a trip unloaded them)', async () => {
    const gen = T.nextAskGeneration();
    const a = T.textureFromUrl('assets/decos/groddle/shared1045_32x32.webp');
    const b = T.textureFromUrl('assets/sprites/icons/notdeco1045_32x32.webp');
    await framesUntil(Promise.all([T.whenLoaded(a), T.whenLoaded(b)]));
    a.source.unload();
    gpuUploads.length = 0;
    assert.equal(T.uploadAskedArt({ match: /assets\/decos\//, generation: gen }), 1);
    assert.equal(T.uploadAskedArt({ match: /assets\/decos\//, generation: gen + 1 }), 0, 'another street asked for nothing');
    await framesUntil(T.whenLoadsSettled(T.loadMark(), { maxMs: 2000 }));
    assert.deepEqual(gpuUploads, ['assets/decos/groddle/shared1045_32x32.webp']);
  });
});

describe('#1045: rasterised SVG decos are kept per file and size', () => {
  it('a second street asking for the same deco at the same size draws nothing again', async () => {
    const opts = { raw: true, width: 120, height: 80 };
    const url = 'assets/decos/groddle/bush1045.svg?r=1.5';
    const first = T.textureFromUrl(url, opts);
    await framesUntil(T.whenLoaded(first));
    assert.equal(draws, 1);
    const canvas = first.source.resource;
    // The street leaves: its decos leave the image cache.
    T.nextAskGeneration();
    T.nextAskGeneration();
    T.nextAskGeneration();
    assert.ok(T.releaseIdleImages({ match: /bush1045/, onGpu: new Set(), askedBefore: 99 }) >= 1);
    assert.equal(T.cachedTexture(url), null);
    imgLoads = [];
    const again = T.textureFromUrl(url, opts);
    await framesUntil(T.whenLoaded(again));
    assert.notEqual(again, first);
    assert.equal(again.source.resource, canvas, 'the kept raster');
    assert.equal(draws, 1, 'not drawn again');
    assert.deepEqual(imgLoads, [], 'not fetched again');
    // Another size is another raster.
    const big = T.textureFromUrl('assets/decos/groddle/bush1045.svg?r=2', { raw: true, width: 160, height: 107 });
    await framesUntil(T.whenLoaded(big));
    assert.equal(draws, 2);
    assert.equal(T.svgRasterStats().entries >= 2, true);
    assert.equal(T.svgRasterKey('a.svg?r=2&retry=2', { width: 10, height: 5 }), T.svgRasterKey('a.svg?r=2', { width: 10, height: 5 }), 'a retry is the same file');
  });
});

describe('#1045: a computer keeps the street in front and the one before it (street keep)', () => {
  it('keptFromGeneration: the oldest generation kept', () => {
    assert.equal(STREETS_KEPT.computer, 2);
    assert.equal(STREETS_KEPT.lite, 1);
    assert.equal(keptFromGeneration(10, 3), 8);
    assert.equal(keptFromGeneration(10, 1), 10, 'lite: only the street in front');
    assert.equal(keptFromGeneration(1, 3), 0);
    assert.equal(keptFromGeneration(5), 4, 'computer by default');
  });

  it('a walk through five streets keeps the last two streets\' decos and lets the older go', async () => {
    const match = /assets\/decos\/walk1045\//;
    const byStreet = [];
    let gen = 0;
    for (let i = 0; i < 5; i += 1) {
      gen = T.nextAskGeneration();
      const own = T.textureFromUrl(`assets/decos/walk1045/own${i}_16x16.webp`);
      // Every street draws the shared rock too.
      const rock = T.textureFromUrl('assets/decos/walk1045/rock_16x16.webp');
      await framesUntil(Promise.all([T.whenLoaded(own), T.whenLoaded(rock)]));
      own.source.unload();
      rock.source.unload();
      byStreet.push(own);
      T.releaseIdleImages({ match, onGpu: new Set(), askedBefore: keptFromGeneration(gen) });
    }
    const kept = byStreet.map((t, i) => T.cachedTexture(`assets/decos/walk1045/own${i}_16x16.webp`) === t);
    assert.deepEqual(kept, [false, false, false, true, true], 'streets 4 and 5 kept');
    assert.ok(T.cachedTexture('assets/decos/walk1045/rock_16x16.webp'), 'art every street asks for stays');
  });

  it('art still on the GPU stays whatever its street', async () => {
    const gen = T.nextAskGeneration();
    const t = T.textureFromUrl('assets/decos/walk1045/drawn_16x16.webp');
    await framesUntil(T.whenLoaded(t));
    for (let i = 0; i < 4; i += 1) T.nextAskGeneration();
    assert.equal(T.releaseIdleImages({ match: /drawn_16x16/, onGpu: new Set([t.source]), askedBefore: gen + 3 }), 0);
    assert.equal(T.cachedTexture('assets/decos/walk1045/drawn_16x16.webp'), t);
  });
});

describe('#1045: on a trip the GPU lets go of sheets nothing drew since the street left behind began', () => {
  it('unloads only GPU copies Pixi may free itself that went undrawn since `since`', () => {
    const mk = (label, used, auto = true) => ({ label, _gcLastUsed: used, autoGarbageCollect: auto, unloads: 0, unload() { this.unloads += 1; } });
    const old = mk('pig sheet from two streets ago', 1000);
    const recent = mk('tree drawn on the street just left', 5200);
    const never = mk('never drawn', -1);
    const bake = mk('a bake (render texture)', 1000, false);
    const gone = { ...mk('destroyed', 1000), destroyed: true };
    const r = { gc: { now: 9000 }, texture: { managedTextures: [old, null, recent, never, bake, gone] } };
    assert.equal(gpuClock(r), 9000);
    assert.equal(gpuClock({}), null);
    assert.equal(unloadUndrawnSince(r, 5000), 1);
    assert.deepEqual([old, recent, never, bake, gone].map((s) => s.unloads), [1, 0, 0, 0, 0]);
    assert.equal(unloadUndrawnSince(r, NaN), 0, 'no street began yet: nothing');
    assert.equal(unloadUndrawnSince(null, 5000), 0);
  });
});

describe("#1045: Firefox's path: an <img> decoded off the page, copied in bands, kept as an ImageBitmap", () => {
  it('copies a picture into a canvas a band of rows a pump job, then hands the texture an ImageBitmap', async () => {
    T.setImagePipeline({ via: 'canvas' });
    try {
      bandDraws.length = 0;
      const tex = T.textureFromUrl('assets/sprites/street-spirits/flower1045_1024x2048.webp');
      await framesUntil(T.whenLoaded(tex), 60);
      assert.equal(T.isLoaded(tex), true);
      assert.equal(tex.source.resource.from, 'canvas', 'an ImageBitmap made from the canvas');
      assert.deepEqual(fetches, [], 'decoded by an <img>, not fetched');
      assert.deepEqual(imgLoads, ['assets/sprites/street-spirits/flower1045_1024x2048.webp']);
      const rows = Math.floor(T.COPY_BAND_BYTES / (1024 * 4));
      assert.equal(bandDraws.length, Math.ceil(2048 / rows), 'one drawImage per band');
      assert.deepEqual(bandDraws[1].slice(1), [0, rows, 1024, rows, 0, rows, 1024, rows], 'the second band, same place in both');
      assert.ok(uploadStats().maxFrameBytes <= Math.max(T.COPY_BAND_BYTES, 1024 * 2048 * 4), 'bands share the pump');
    } finally {
      T.setImagePipeline({ via: 'worker' });
    }
  });

  it('an unknown path name falls back to the worker', () => {
    assert.equal(T.setImagePipeline({ via: 'nonsense' }).via, 'worker');
  });

  it('falls back to the intact <img> if Firefox OOM drops the 2D context, a band drawImage, or createImageBitmap', async () => {
    const origCreate = globalThis.document.createElement;
    const origBitmap = globalThis.createImageBitmap;
    T.setImagePipeline({ via: 'canvas' });
    try {
      // 1) getContext('2d') returns null under memory pressure.
      const canvases1 = [];
      globalThis.document.createElement = () => {
        const c = { width: 0, height: 0, getContext: () => null };
        canvases1.push(c);
        return c;
      };
      const tNullCtx = T.textureFromUrl('assets/decos/groddle/oom_nullctx_512x256.webp');
      await framesUntil(T.whenLoaded(tNullCtx), 40);
      assert.equal(T.isLoaded(tNullCtx), true);
      assert.equal(tNullCtx.source.resource instanceof FakeImage, true, 'kept the <img> when getContext returned null');
      assert.equal(tNullCtx.source.resource.src, 'assets/decos/groddle/oom_nullctx_512x256.webp');
      assert.deepEqual([canvases1[0].width, canvases1[0].height], [0, 0], 'released failed canvas');

      // 2) ctx.drawImage throws on a band (queueUpload swallows throws to false).
      const canvases2 = [];
      globalThis.document.createElement = () => {
        let calls = 0;
        const c = {
          width: 0,
          height: 0,
          getContext: () => ({
            drawImage() {
              calls += 1;
              if (calls === 2) throw new Error('NS_ERROR_OUT_OF_MEMORY');
            },
          }),
        };
        canvases2.push(c);
        return c;
      };
      const tDrawFail = T.textureFromUrl('assets/decos/groddle/oom_draw_1024x2048.webp');
      await framesUntil(T.whenLoaded(tDrawFail), 60);
      assert.equal(T.isLoaded(tDrawFail), true);
      assert.equal(tDrawFail.source.resource instanceof FakeImage, true, 'kept the <img> when a band drawImage threw');
      assert.equal(tDrawFail.source.resource.src, 'assets/decos/groddle/oom_draw_1024x2048.webp');
      assert.deepEqual([canvases2[0].width, canvases2[0].height], [0, 0], 'released partially drawn canvas');

      // 3) createImageBitmap(canvas) rejects under OOM.
      const canvases3 = [];
      globalThis.document.createElement = () => {
        const c = { width: 0, height: 0, getContext: () => ({ drawImage() {} }) };
        canvases3.push(c);
        return c;
      };
      globalThis.createImageBitmap = async () => { throw new Error('out of memory'); };
      const tBmpFail = T.textureFromUrl('assets/decos/groddle/oom_bmp_512x256.webp');
      await framesUntil(T.whenLoaded(tBmpFail), 40);
      assert.equal(T.isLoaded(tBmpFail), true);
      assert.equal(tBmpFail.source.resource instanceof FakeImage, true, 'kept the <img> instead of a double-buffered canvas');
      assert.equal(tBmpFail.source.resource.src, 'assets/decos/groddle/oom_bmp_512x256.webp');
      assert.deepEqual([canvases3[0].width, canvases3[0].height], [0, 0], 'freed canvas after createImageBitmap failed');
    } finally {
      globalThis.document.createElement = origCreate;
      globalThis.createImageBitmap = origBitmap;
      T.setImagePipeline({ via: 'worker' });
    }
  });
});
