/**
 * #1000 (white screen at every login on Intel UHD D3D11, Chrome): drawing SVG decorations and
 * oversized images onto GPU-backed 2D canvases (public/js/textures.js rasteriseSvg, resizeImage,
 * withinSideLimit; overlays.js; game-splash.js; trant-looks.js; apartment-tower-look.js) triggers
 * the same Chrome Skia GPU-process reset class fixed for overlays in v0.94 (395d7f4a4b0).
 *
 * Every SVG-rasterising and big-texture-compositing 2D canvas must request a CPU-backed context
 * (`{ willReadFrequently: true }`). This test fails before the fix and passes after.
 *
 * Run: node --test tests/svg-cpu-canvas-1000.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');

function walkJs(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'vendor' || /^pixi/i.test(entry.name)) continue;
    const p = join(dir, entry.name);
    if (entry.isDirectory()) walkJs(p, out);
    else if (/\.(m?js)$/.test(entry.name)) out.push(p);
  }
  return out;
}

/**
 * Every `getContext('2d', ...)` call in `src` that is NOT CPU-backed (`willReadFrequently: true`)
 * and is NOT the immediate `|| canvas.getContext('2d')` fallback of a `willReadFrequently: true` call.
 */
function gpu2dCalls(src) {
  const hits = [];
  const lines = src.split('\n');
  lines.forEach((line, idx) => {
    if (!/getContext\s*\(\s*['"]2d['"]/.test(line)) return;
    if (/willReadFrequently\s*:\s*true/.test(line)) return;
    hits.push({ line: idx + 1, text: line.trim() });
  });
  return hits;
}

/** Files that rasterise SVGs or composite large images into 2D canvases uploaded as textures. */
const CPU_CANVAS_FILES = [
  'public/js/textures.js',
  'public/js/overlay-art.js',
  'public/js/overlays.js',
  'public/js/game-splash.js',
  'public/js/features/spirit-loneliness-feature.js',
  'public/js/trant-looks.js',
  'public/js/apartment-tower-look.js',
];

describe('#1000 no SVG-rasterising or big-texture 2D canvas is GPU-backed', () => {
  it('every SVG/big-texture canvas file uses willReadFrequently: true on every 2D context', () => {
    const bad = [];
    for (const rel of CPU_CANVAS_FILES) {
      const src = readFileSync(join(root, rel), 'utf8');
      for (const h of gpu2dCalls(src)) bad.push(`${rel}:${h.line}: ${h.text}`);
    }
    assert.deepEqual(bad, [], `GPU-backed 2D contexts found:\n  ${bad.join('\n  ')}`);
  });

  it('codebase sweep: no JS file that draws SVG onto a 2D canvas leaves getContext("2d") GPU-backed', () => {
    const bad = [];
    for (const file of walkJs(pub)) {
      const src = readFileSync(file, 'utf8');
      const drawsSvg = /(\.svg\b|image\/svg|isSvg\(|holdVectorArt|loadVectorFrames)/i.test(src)
        && /drawImage\s*\(/.test(src)
        && /getContext\s*\(\s*['"]2d['"]/.test(src);
      if (!drawsSvg) continue;
      for (const h of gpu2dCalls(src)) bad.push(`${relative(root, file)}:${h.line}: ${h.text}`);
    }
    assert.deepEqual(bad, [], `SVG-drawing files with GPU-backed 2D contexts:\n  ${bad.join('\n  ')}`);
  });

  it('textures.js rasteriseSvg, resizeImage and withinSideLimit ask for a CPU-backed 2D canvas', async () => {
    const ctxCalls = [];
    const origDoc = globalThis.document;
    const origImg = globalThis.Image;
    const origPixi = globalThis.PIXI;
    const origCib = globalThis.createImageBitmap;
    try {
      globalThis.document = {
        createElement(tag) {
          if (tag !== 'canvas') return {};
          return {
            width: 0,
            height: 0,
            getContext(type, opts) {
              ctxCalls.push({ type, opts, w: this.width, h: this.height });
              return { imageSmoothingQuality: '', drawImage() {} };
            },
          };
        },
      };
      globalThis.Image = class FakeImage {
        constructor() { this.naturalWidth = 200; this.naturalHeight = 100; this.width = 200; this.height = 100; }
        set src(v) { this._src = v; queueMicrotask(() => this.onload?.()); }
        get src() { return this._src; }
        decode() { return Promise.resolve(); }
      };
      globalThis.createImageBitmap = undefined;
      globalThis.PIXI = {
        ImageSource: class {
          constructor(o) { Object.assign(this, o); this.destroyed = false; }
          resize() { return true; }
          update() {}
          emit() {}
          on() {}
        },
        Texture: class {
          constructor({ source }) { this.source = source; }
        },
      };
      const T = await import(`../public/js/textures.js?test=${Date.now()}`);
      // 1. SVG rasterisation
      await T.loadTexture('assets/decos/groddle/test_svg_cpu.svg', { raw: true, width: 1024, height: 512, resolution: 2 });
      // 2. Big raster resize
      await T.loadTexture('assets/decos/groddle/test_resize_cpu.webp', { raw: true, width: 640, height: 320, resolution: 1 });
      // 3. Oversized texture side limit downscale
      T.setTextureSideLimit(128);
      await T.loadTexture('assets/decos/groddle/test_limit_cpu.webp', { raw: true });
      T.setTextureSideLimit(Infinity);

      const nonPlaceholder = ctxCalls.filter((c) => c.w > 1 || c.h > 1);
      assert.equal(nonPlaceholder.length, 3, `expected 3 rasterisation contexts, got ${JSON.stringify(ctxCalls)}`);
      for (const c of nonPlaceholder) {
        assert.equal(c.opts?.willReadFrequently, true, `expected CPU-backed 2D context for ${c.w}x${c.h}, got ${JSON.stringify(c)}`);
      }
    } finally {
      globalThis.document = origDoc;
      globalThis.Image = origImg;
      globalThis.PIXI = origPixi;
      globalThis.createImageBitmap = origCib;
    }
  });
});
