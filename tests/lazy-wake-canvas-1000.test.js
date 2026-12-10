/**
 * #1000: with Lite memory on (Safe graphics turns it on, js/lite-memory.js) on Pixi's Canvas 2D
 * renderer (Chrome with the GPU off), every lazy sheet stayed on its empty placeholder: the machine
 * room's machines drew nothing though their menus worked, and sprites went missing on a walk.
 * js/textures.js installLazyWake hooked only renderer.texture._initSource, which only Pixi's WebGL
 * and WebGPU texture systems have (the Canvas texture system has none), so the first draw never
 * woke the load. Now a canvas draw wakes it (PIXI.canvasUtils.getCanvasSource, which every canvas
 * draw of a texture asks for its picture), and with no hook at all lazy sources load at once.
 * R68: a canvas renderer with Lite memory draws a lazy sheet (the browser half, Chrome GPU off).
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');

class ImageSource {
  constructor({ resource, label, resolution = 1 }) {
    Object.assign(this, { resource, label, resolution, width: 1 / resolution, height: 1 / resolution, pixelWidth: 1, pixelHeight: 1 });
  }
  on() { return this; }
  emit() { return this; }
  resize(w, h, res) {
    Object.assign(this, { width: w, height: h, resolution: res, pixelWidth: Math.round(w * res), pixelHeight: Math.round(h * res) });
    return true;
  }
  update() {}
  unload() {}
}
class Texture {
  constructor({ source, frame, label }) { Object.assign(this, { source, frame, label }); }
}
class Rectangle {
  constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); }
}
const requested = [];
class FakeImage {
  set src(url) {
    this._src = url;
    requested.push(url);
    setTimeout(() => {
      this.naturalWidth = 64;
      this.naturalHeight = 32;
      this.onload?.();
    }, 1);
  }
  get src() { return this._src; }
  decode() { return Promise.resolve(); }
}
/** Pixi 8.23's canvas utils as the Canvas renderer calls them: it.getCanvasSource(texture) on every draw. */
const canvasUtils = { getCanvasSource(texture) { return texture?.source?.resource || null; } };
/** Pixi 8.23's CanvasTextureSystem: generateCanvas, getPixels, destroy; no _initSource. */
const canvasRenderer = () => ({ name: 'canvas', texture: { generateCanvas() {}, getPixels() {}, destroy() {} } });

let T;
const saved = {};
before(async () => {
  for (const k of ['PIXI', 'Image', 'document']) saved[k] = globalThis[k];
  globalThis.PIXI = { ImageSource, Texture, Rectangle, canvasUtils };
  globalThis.Image = FakeImage;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {} }) }) };
  T = await import('../public/js/textures.js?v=0b52501e');
});
after(() => {
  for (const [k, v] of Object.entries(saved)) globalThis[k] = v;
});
const tick = () => new Promise((r) => setTimeout(r, 15));
const asked = (name) => requested.filter((u) => u.includes(name)).length;

describe('#1000 lazy sheets wake on the Canvas 2D renderer', () => {
  it('a lazy sheet loads on its first canvas draw (canvasUtils.getCanvasSource), and the draw goes on', async () => {
    const tex = T.textureFromUrl('assets/sprites/quests/canvas-lazy-a.webp', { lazy: true });
    await tick();
    assert.equal(asked('canvas-lazy-a'), 0, 'not fetched before it is drawn');
    assert.equal(T.installLazyWake(canvasRenderer()), true, 'a lazy sheet still loads on a canvas renderer');
    assert.equal(T.installLazyWake(canvasRenderer()), true, 'once');
    const drawn = PIXI.canvasUtils.getCanvasSource(tex);
    assert.ok(drawn, 'the canvas draw still gets a picture (the placeholder until the load lands)');
    await T.whenLoaded(tex);
    assert.equal(T.isLoaded(tex), true);
    assert.equal(asked('canvas-lazy-a'), 1);
    assert.equal(tex.source.width, 64, 'the picture landed in the same source');
    PIXI.canvasUtils.getCanvasSource(tex);
    assert.equal(asked('canvas-lazy-a'), 1, 'drawn again: not fetched again');
  });

  it('a renderer with no draw hook at all loads lazy sheets at once, never leaving a placeholder', async () => {
    const waiting = T.textureFromUrl('assets/sprites/quests/canvas-lazy-b.webp', { lazy: true });
    await tick();
    assert.equal(asked('canvas-lazy-b'), 0);
    const utils = globalThis.PIXI.canvasUtils;
    try {
      globalThis.PIXI.canvasUtils = undefined;
      assert.equal(T.installLazyWake(canvasRenderer(), globalThis.PIXI), true);
    } finally {
      globalThis.PIXI.canvasUtils = utils;
    }
    await T.whenLoaded(waiting);
    assert.equal(asked('canvas-lazy-b'), 1, 'one waiting woke at once');
    const later = T.textureFromUrl('assets/sprites/quests/canvas-lazy-c.webp', { lazy: true });
    await T.whenLoaded(later);
    assert.equal(asked('canvas-lazy-c'), 1, 'one asked for later loads at once');
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1000 in Chrome, GPU off (Canvas 2D): the hall machine room draws its machines with Lite memory', { skip: !chromium && 'no Playwright' }, () => {
  it('?lite=1 and ?safegfx=1 at 1536x897: the orange machine is drawn', { timeout: 30 * 60_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public'), port: 0 });
    const NO_GPU = ['--disable-gpu', '--disable-webgl', '--disable-3d-apis', '--disable-features=WebGPU'];
    const chrome = await openBrowser({ label: 'lazy-wake-canvas-1000', extra: NO_GPU, waitMs: 30 * 60_000 });
    const seen = [];
    try {
      for (const mode of ['lite=1&safegfx=0', 'safegfx=1']) {
        const ctx = await chrome.browser.newContext({ viewport: { width: 1536, height: 897 } });
        const tab = await ctx.newPage();
        await tab.goto(`http://127.0.0.1:${server.port}/play/?autostart=1&fresh=1&questoffer=off&hstip=0&prompt=off&halldemo=built&hallstart=machine&${mode}`);
        await tab.waitForFunction(() => window.groddleQA?.snapshot?.()?.interactables?.some((t) => t.classId === 'woodworker'), null, { timeout: 40_000 });
        await tab.waitForTimeout(3000);
        const got = await tab.evaluate(() => {
          const c = document.querySelector('canvas[data-renderer]');
          const k = c.width / c.clientWidth;
          // The orange machine (screen 300-490 x 540-710 at 1536x897 in this room's start).
          const d = c.getContext('2d').getImageData(Math.round(300 * k), Math.round(540 * k), Math.round(190 * k), Math.round(170 * k)).data;
          let orange = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] > 70 && d[i + 1] < 150 && d[i + 2] < 90) orange += 1;
          return { renderer: c.dataset.renderer, lite: c.dataset.liteMemory, orange };
        });
        await ctx.close();
        seen.push({ mode, ...got });
      }
    } finally {
      await chrome.close();
      await server.stop();
    }
    for (const got of seen) {
      assert.equal(got.renderer, 'canvas', got.mode);
      assert.equal(got.lite, '1', got.mode);
      assert.ok(got.orange > 500, `${got.mode}: the orange machine is drawn (orange pixels ${got.orange})`);
    }
  });
});
