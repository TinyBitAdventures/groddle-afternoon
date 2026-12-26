/**
 * Stuck press 17 (2026-12-26, Dasas Terrace GUV2ERENU8A30JC in Firefox with Simple graphics): "i can't move, do
 * anything or leave". Nothing held the avatar: the game drew one frame every 2 s. The recoloured copies in view came
 * to 199 MB against a 192 MB budget, dropped oldest first, so every frame made all 46 again; the canvases waiting to
 * be freed took 2 to 10 GB, and then pictures failed to decode ("Image corrupt or truncated") on every street, which
 * is the same player's streets with no painted layers forty minutes on: four failures left a picture blank until a
 * reload.
 * - js/canvas-colour-matrix.js: a copy still being drawn is never dropped; past the hard limit a picture draws raw.
 * - js/textures.js: a picture out of tries has them again on the next street, and on I'm stuck (retryFailedImages).
 * - js/render-probe.js: the device line carries the frame rate and the copies.
 * Run: node --test tests/stuck-17-canvas-thrash.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TINT_BLANK_RETRY_MS, TINT_IN_USE_MS, TINT_IN_USE_TICKS, installCanvasColourTint } from '../public/js/canvas-colour-matrix.js?v=13c3ee15';
import { createFrameMeter, renderProbeLine } from '../public/js/render-probe.js?v=a3ce655a';

const HALF = [0.5, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 1, 0];

function rig({ budget, hard }) {
  let t = 0;
  const doc = {
    createElement: () => {
      const canvas = { width: 0, height: 0, data: null };
      canvas.getContext = () => ({
        drawImage: (img) => { if (img.broken) throw new Error('out of memory'); canvas.data = Uint8ClampedArray.from(img.data); },
        getImageData: () => ({ data: Uint8ClampedArray.from(canvas.data) }),
        putImageData: (p) => { canvas.data = p.data; },
      });
      return canvas;
    },
  };
  const PIXI = { canvasUtils: { getCanvasSource: (tex) => tex.image } };
  const renderer = { tick: 0, filter: { push() {}, pop() {} } };
  const tint = installCanvasColourTint(PIXI, renderer, { doc, budget, hard, now: () => t });
  const pic = (v = 200) => ({ image: { width: 1, height: 1, data: [v, v, v, 255] }, source: { on() {} } });
  /** One frame: every picture drawn inside a colour filter, `ms` after the last. */
  const frame = (pics, ms = 16) => {
    t += ms;
    renderer.tick += 1;
    renderer.filter.push({ filterEffect: { filters: [{ flashColorMatrix: true, matrix: HALF }] } });
    const out = pics.map((p) => PIXI.canvasUtils.getCanvasSource(p));
    renderer.filter.pop();
    return out;
  };
  return { tint, pic, frame };
}

describe('stuck press 17: Canvas 2D copies are not made over and over', () => {
  it('a view a little over the budget makes its copies once, at 60 fps and at one frame in 5 s', () => {
    for (const ms of [16, 5000]) {
      const { tint, pic, frame } = rig({ budget: 16, hard: 400 });
      const view = Array.from({ length: 6 }, () => pic());
      for (let i = 0; i < 50; i += 1) frame(view, ms);
      assert.deepEqual(tint.stats(), { made: 6, bytes: 24, dropped: 0, kept: 6 }, `${ms} ms a frame`);
    }
  });

  it('copies gone from view are dropped, down to the budget, as new ones are made', () => {
    const { tint, pic, frame } = rig({ budget: 16, hard: 400 });
    frame(Array.from({ length: 6 }, () => pic()));
    const next = [pic(), pic()];
    for (let i = 0; i <= TINT_IN_USE_TICKS; i += 1) frame(next, TINT_IN_USE_MS / 4);
    frame([...next, pic()], TINT_IN_USE_MS);
    const s = tint.stats();
    assert.equal(s.made, 9);
    assert.equal(s.bytes, 16, 'back in the budget');
  });

  it('past the hard limit a picture draws in its own colours and the rest stay as they are', () => {
    const { tint, pic, frame } = rig({ budget: 8, hard: 16 });
    const view = Array.from({ length: 6 }, () => pic());
    for (let i = 0; i < 20; i += 1) {
      const out = frame(view);
      assert.deepEqual(out.map((o, n) => o === view[n].image), [false, false, false, false, true, true]);
    }
    assert.equal(tint.stats().made, 4);
    assert.equal(tint.stats().refused, 40);
  });

  it('a copy that failed is tried again later, not kept blank and not tried every frame', () => {
    const { tint, pic, frame } = rig({ budget: 400, hard: 400 });
    const p = pic();
    p.image.broken = true;
    for (let i = 0; i < 10; i += 1) assert.equal(frame([p])[0], p.image, 'the art itself meanwhile');
    assert.equal(tint.stats().made, 1);
    p.image.broken = false;
    const [copy] = frame([p], TINT_BLANK_RETRY_MS);
    assert.deepEqual([...copy.data], [100, 100, 100, 255]);
    assert.equal(tint.stats().bytes, 4);
  });
});

describe('the device line of a report and a stuck press', () => {
  it('says how fast the game draws and what its copies cost', () => {
    let t = 0;
    const meter = createFrameMeter({ now: () => t });
    assert.equal(meter.fps(), null);
    for (let i = 0; i < 12; i += 1) { meter.tick(); t += 2000; }
    assert.equal(meter.fps(), 0.5);
    const line = renderProbeLine({ ok: true, plain: true, api: 'canvas' }, { resolution: 1, fps: meter.fps(), tint: { made: 46, bytes: 199 * 1048576 } });
    assert.equal(line, 'rt ok (plain ok) · res 1 · fps 0.5 · tint 199 MB made 46 · restores 0 · canvas');
    assert.equal(renderProbeLine({ ok: true, plain: true, api: 'webgl2' }, { resolution: 1 }), 'rt ok (plain ok) · res 1 · restores 0 · webgl2');
    const game = readFileSync(join(import.meta.dirname, '../public/game.js'), 'utf8');
    assert.match(game, /fps: frameMeter\.fps\(\), tint: app\?\.renderer\?\.filter\?\.groddleColourTint\?\.stats\(\) \|\| null/);
    assert.match(game, /frameMeter\.tick\(\);/);
  });
});
