/**
 * #1000 follow-up (2026-12-06, a laptop on Intel UHD said Hell looked shockingly different): on Pixi's Canvas 2D
 * renderer (Chrome with the GPU off) every street drew in its raw art. Pixi draws a filter there only through a
 * CSS filter string; the street colour matrix (street-render.js flashColorMatrixFilter) and Pixi's
 * ColorMatrixFilter gave none and were skipped. Naraka (Mahatam Audarika GA5PV4T79OE2AOA: brightness -65 to -96,
 * red tint) came out bright grey and green: mean colour 128.9,116.9,91.1 on Canvas 2D against 35.6,12.4,9.4 on
 * WebGL (main 9ed3053416c). Now the art inside a colour filter draws from recoloured copies
 * (js/canvas-colour-matrix.js installCanvasColourTint): an SVG/CSS filter string was tried first and drew the
 * right colour at 1.8 fps (12 with one filtered layer per container), against 46 for the copies.
 *
 * Browser part (1386x832, solo, Chrome with the GPU off so Pixi takes Canvas 2D; holds the browser lock under
 * 55 s): Naraka's mean colour is WebGL's dark red within a few steps, and the frame rate holds.
 * Run: node --test tests/canvas-colour-matrix-1000.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { colourMatrixKey, colourMatrixOf, composeMatrices, installCanvasColourTint, isIdentityMatrix, mixMatrixAlpha, tintPixels } from '../public/js/canvas-colour-matrix.js?v=48383719';
import { flashColorMatrixPixel, glitchLayerMatrix } from '../public/js/street-render.js?v=94d0e4eb';

const root = join(import.meta.dirname, '..');
let pw = null;
try { await import('../tools/qa/playwright-env.mjs'); pw = await import('playwright'); } catch { /* no Playwright */ }

const IDENTITY = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];
/** Naraka's middleground (GA5PV4T79OE2AOA.json). */
const NARAKA = { tintColor: 16711680, contrast: -45, tintAmount: 30, brightness: -65, saturation: -10 };

/** A 2D canvas over a byte array, enough for the copies. */
function fakeDoc() {
  const made = [];
  const doc = {
    made,
    createElement: () => {
      const canvas = { width: 0, height: 0, data: null };
      canvas.getContext = () => ({
        drawImage: (img) => { canvas.data = Uint8ClampedArray.from(img.data); },
        getImageData: () => ({ data: Uint8ClampedArray.from(canvas.data) }),
        putImageData: (p) => { canvas.data = p.data; },
      });
      made.push(canvas);
      return canvas;
    },
  };
  return doc;
}
/** Pixi's canvas renderer, reduced: a filter system, canvasUtils, and a frame that draws one picture. */
function fakePixi() {
  class ColorMatrixFilter { constructor(m, alpha = 1) { this.matrix = m; this.alpha = alpha; } }
  const pushed = [];
  const sys = { push(instr) { pushed.push(instr.filterEffect.filters.slice()); }, pop() {} };
  const canvasUtils = { getCanvasSource: (texture) => texture.image };
  return { PIXI: { ColorMatrixFilter, canvasUtils }, renderer: { filter: sys }, pushed };
}
const flash = (matrix) => ({ flashColorMatrix: true, matrix });

describe('#1000 colour on Canvas 2D: the art inside a colour filter draws from recoloured copies', () => {
  it('recolours each pixel as the shaders do (flashColorMatrixPixel), offsets 0-1, clamped', () => {
    const m = glitchLayerMatrix(NARAKA);
    for (const px of [[200, 180, 120, 255], [10, 240, 30, 255], [255, 255, 255, 128]]) {
      const got = tintPixels(Uint8ClampedArray.from(px), m);
      // getImageData's bytes are not premultiplied; flashColorMatrixPixel takes and gives premultiplied colour.
      const a = px[3] / 255;
      const out = flashColorMatrixPixel(m, [px[0] / 255 * a, px[1] / 255 * a, px[2] / 255 * a, a]);
      const want = out.map((v, i) => Math.round((i < 3 && out[3] > 0 ? v / out[3] : v) * 255));
      got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) <= 1, `${px} channel ${i}: ${v} against ${want[i]}`));
    }
    assert.deepEqual([...tintPixels(Uint8ClampedArray.from([9, 9, 9, 0]), m)], [9, 9, 9, 0], 'clear pixels stay clear');
  });

  it('composes nested matrices inner first; Pixi\'s ColorMatrixFilter mixes by its alpha', () => {
    const half = [0.5, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 1, 0];
    const lift = [1, 0, 0, 0, 0.25, 0, 1, 0, 0, 0.25, 0, 0, 1, 0, 0.25, 0, 0, 0, 1, 0];
    assert.equal(composeMatrices(lift, half)[4], 0.25, 'halve, then lift: 0.5x + 0.25');
    assert.equal(composeMatrices(half, lift)[4], 0.125, 'lift, then halve: 0.5x + 0.125');
    assert.ok(isIdentityMatrix(composeMatrices(IDENTITY, IDENTITY)));
    const mixed = mixMatrixAlpha([0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0], 0.5);
    assert.deepEqual(mixed.slice(0, 5), [0.5, 0, 0, 0, 0.5]);
    assert.deepEqual(mixed.slice(15), [0, 0, 0, 1, 0], 'the alpha row is not mixed');
    assert.equal(colourMatrixKey([0.123456, ...IDENTITY.slice(1)]).split(' ')[0], '0.1235');
    assert.equal(colourMatrixKey([1, 2]), '');
  });

  it('a colour filter is taken from Pixi (no skip warning), other filters stay; pictures come coloured, once', () => {
    const { PIXI, renderer, pushed } = fakePixi();
    const doc = fakeDoc();
    const tint = installCanvasColourTint(PIXI, renderer, { doc });
    assert.ok(tint);
    assert.equal(installCanvasColourTint(PIXI, renderer, { doc }), tint, 'once');
    const image = { width: 1, height: 1, data: [200, 100, 50, 255] };
    const texture = { image, source: { on() {} } };
    assert.equal(PIXI.canvasUtils.getCanvasSource(texture), image, 'outside a colour filter: the art itself');
    const blur = { blur: true };
    const half = [0.5, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 1, 0];
    renderer.filter.push({ filterEffect: { filters: [flash(half), blur] } });
    assert.deepEqual(pushed.at(-1), [blur], 'Pixi gets the blur only');
    const copy = PIXI.canvasUtils.getCanvasSource(texture);
    assert.notEqual(copy, image);
    assert.deepEqual([...copy.data], [100, 50, 25, 255]);
    assert.equal(PIXI.canvasUtils.getCanvasSource(texture), copy, 'kept: one copy per picture and matrix');
    // A rim inside: a solid colour from alpha, then the street's matrix over it.
    renderer.filter.push({ filterEffect: { filters: [new PIXI.ColorMatrixFilter([0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0])] } });
    assert.deepEqual([...PIXI.canvasUtils.getCanvasSource(texture).data], [0, 128, 128, 255], 'cyan, halved by the outer street matrix');
    renderer.filter.pop();
    assert.equal(PIXI.canvasUtils.getCanvasSource(texture), copy);
    renderer.filter.pop();
    assert.equal(PIXI.canvasUtils.getCanvasSource(texture), image);
    assert.deepEqual(tint.stats(), { made: 2, bytes: 8, dropped: 0, kept: 2 });
  });

  it('keeps at most its budget; a repainted canvas texture is coloured again', () => {
    const { PIXI, renderer } = fakePixi();
    const tint = installCanvasColourTint(PIXI, renderer, { doc: fakeDoc(), budget: 8 });
    const listeners = {};
    const a = { image: { width: 1, height: 1, data: [10, 10, 10, 255] }, source: { on: (e, f) => { listeners[e] = f; } } };
    const b = { image: { width: 1, height: 1, data: [20, 20, 20, 255] }, source: { on() {} } };
    const c = { image: { width: 1, height: 1, data: [30, 30, 30, 255] }, source: { on() {} } };
    renderer.filter.push({ filterEffect: { filters: [flash([0.5, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 1, 0])] } });
    for (const t of [a, b, c]) PIXI.canvasUtils.getCanvasSource(t);
    assert.deepEqual(tint.stats(), { made: 3, bytes: 8, dropped: 1, kept: 2 });
    a.image.data = [100, 100, 100, 255];
    listeners.update();
    assert.equal(PIXI.canvasUtils.getCanvasSource(a).data[0], 50, 'painted again: a new copy');
  });

  it('game.js installs it on the Canvas 2D renderer only; a skipped filter would otherwise draw raw art', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /if \(rendererUsed === 'canvas'\) app\.canvas\.dataset\.canvasColour = installCanvasColourTint\(PIXI, app\.renderer\) \? '1' : '0';/);
    assert.equal(colourMatrixOf({ flashColorMatrix: true, matrix: IDENTITY }).length, 20);
    assert.equal(colourMatrixOf({ flashColorMatrix: true, enabled: false, matrix: IDENTITY }), null);
    assert.equal(colourMatrixOf({ blur: 3 }), null);
    assert.equal(installCanvasColourTint({}, {}), null, 'not a Canvas 2D renderer');
  });
});

describe('#1000 Naraka on Canvas 2D draws dark red, as on WebGL', { skip: !pw && 'no Playwright' }, () => {
  it('Mahatam Audarika, GPU off: the mean colour is within a few steps of WebGL\'s', { timeout: 15 * 60_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public'), port: 0 });
    const NO_GPU = ['--disable-gpu', '--disable-webgl', '--disable-3d-apis', '--disable-features=WebGPU'];
    const { browser, close } = await openBrowser({ label: '#1000 naraka canvas colour', extra: NO_GPU, waitMs: 14 * 60_000 });
    const kill = setTimeout(() => close(), 55_000);
    try {
      const page = await browser.newPage({ viewport: { width: 1386, height: 832 } });
      const skipped = [];
      page.on('console', (m) => { const t = m.text(); if (/CanvasRenderer: filter/.test(t)) skipped.push(t); });
      await page.goto(`http://127.0.0.1:${server.port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetdemo=GA5PV4T79OE2AOA`);
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.renderProbe && window.groddleQA?.snapshot, null, { timeout: 30_000 });
      await page.waitForTimeout(5000);
      await page.addStyleTag({ content: '#notify-notices, .notify-notices, .classic-growl { display: none !important; }' });
      await page.waitForTimeout(300);
      assert.equal(await page.evaluate(() => document.querySelector('canvas').dataset.renderer), 'canvas');
      const buf = await page.screenshot();
      const mean = await page.evaluate(async (b64) => {
        const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 80, Math.round(c.width * 0.75), Math.round(c.height * 0.75)).data;
        let r = 0; let gg = 0; let b = 0; let n = 0;
        for (let i = 0; i < d.length; i += 16) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n += 1; }
        return [r / n, gg / n, b / n];
      }, buf.toString('base64'));
      // WebGL on this machine: 35.6, 12.4, 9.4. Canvas 2D before: 128.9, 116.9, 91.1.
      const webgl = [35.6, 12.4, 9.4];
      mean.forEach((v, i) => assert.ok(Math.abs(v - webgl[i]) < 8, `channel ${i}: ${v.toFixed(1)} on Canvas 2D, ${webgl[i]} on WebGL`));
      // Before: three filter types skipped (the street matrix, ColorMatrixFilter, the sprite mask); now the mask only.
      assert.ok(skipped.length <= 1, `filters Canvas 2D skipped: ${skipped.join(' | ')}`);
      // The copies cost nothing a frame: 46 fps here, as with the colour skipped (a CSS filter: 1.8).
      const fps = await page.evaluate(() => new Promise((done) => { let n = 0; const t0 = performance.now(); const f = () => { n += 1; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else done(n / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(f); }));
      assert.ok(fps > 25, `${fps.toFixed(1)} fps on Canvas 2D`);
    } finally {
      clearTimeout(kill);
      await close();
      await server.stop();
    }
  });
});
