/**
 * #1000: GPU context-loss and creation-error diagnostics in the bug report's device line
 * (js/graphics-loss.js, js/render-probe.js). Captures browser-exposed details:
 * - WebGLContextEvent.statusMessage, gl.getError() code name, loss timing (at Ns) and boot step
 * - WebGPU GPUDeviceLostInfo reason + message and adapter.info GPU description
 * - webglcontextcreationerror statusMessage when WebGL falls back to WebGPU / Canvas 2D
 * - safe mode marker when safe graphics mode is active
 *
 * Run: node --test tests/gpu-diagnostics-1000.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as glLoss from '../public/js/graphics-loss.js?v=356d8415';
import * as probe from '../public/js/render-probe.js?v=b8bc631d';

function fakeCanvas() {
  const on = new Map();
  return {
    addEventListener: (t, f) => on.set(t, [...(on.get(t) || []), f]),
    removeEventListener: (t, f) => on.set(t, (on.get(t) || []).filter((g) => g !== f)),
    fire: (t, ev = {}) => (on.get(t) || []).forEach((f) => f({ type: t, ...ev })),
  };
}

function fakeRunner() {
  const items = [];
  return { items, add: (i) => items.push(i), remove: (i) => items.splice(items.indexOf(i), 1), emit: (x) => items.slice().forEach((i) => i.contextChange(x)) };
}

describe('#1000 GPU context-loss and restart diagnostics', () => {
  it('watchGraphicsLoss records WebGL statusMessage, gl.getError(), timing and boot step', () => {
    assert.equal(typeof glLoss.formatLossDiagnostics, 'function');
    let clock = 1000;
    const canvas = fakeCanvas();
    const renderer = {
      gl: { getError: () => 0x0505 }, // OUT_OF_MEMORY
      runners: { contextChange: fakeRunner() },
    };
    const w = glLoss.watchGraphicsLoss({
      renderer,
      canvas,
      backend: 'webgl',
      now: () => clock,
      bootStep: () => 'pictures',
    });
    assert.equal(glLoss.formatLossDiagnostics(w.diagnostics()), '', 'nothing before a loss');
    clock = 3400;
    canvas.fire('webglcontextlost', { statusMessage: 'GPU process crashed' });
    const d = w.diagnostics();
    assert.equal(d.count, 1);
    assert.equal(d.atSec, 2);
    assert.equal(d.bootStep, 'pictures');
    assert.equal(d.glError, 'OOM');
    assert.equal(d.detail, 'GPU process crashed');
    const text = glLoss.formatLossDiagnostics(d);
    assert.match(text, /at 2s/);
    assert.match(text, /pictures/);
    assert.match(text, /OOM/);
    assert.match(text, /GPU process crashed/);
  });

  it('watchGraphicsLoss records WebGPU device.lost reason and message', async () => {
    let clock = 500;
    let lose;
    const device = { lost: new Promise((r) => { lose = r; }) };
    const renderer = { gpu: { device }, runners: { contextChange: fakeRunner() } };
    const w = glLoss.watchGraphicsLoss({
      renderer,
      canvas: fakeCanvas(),
      backend: 'webgpu',
      now: () => clock,
      bootStep: () => '',
    });
    clock = 4600;
    lose({ reason: 'unknown', message: 'D3D11 device removed (DXGI_ERROR_DEVICE_HUNG)' });
    await new Promise((r) => setTimeout(r, 0));
    const d = w.diagnostics();
    assert.equal(d.count, 1);
    assert.equal(d.atSec, 4);
    assert.equal(d.reason, 'unknown');
    assert.match(d.detail, /DXGI_ERROR_DEVICE_HUNG/);
    assert.match(glLoss.formatLossDiagnostics(d), /at 4s.*DXGI_ERROR_DEVICE_HUNG/);
  });

  it('probeWebglCreationError captures webglcontextcreationerror statusMessage without leaking a context', () => {
    assert.equal(typeof probe.probeWebglCreationError, 'function');
    const doc = {
      createElement() {
        const listeners = new Map();
        return {
          width: 0,
          height: 0,
          addEventListener(t, fn) { (listeners.get(t) || listeners.set(t, []).get(t)).push(fn); },
          getContext() {
            for (const fn of listeners.get('webglcontextcreationerror') || []) {
              fn({ statusMessage: 'WebGL disabled after GPU crashes' });
            }
            return null;
          },
        };
      },
    };
    assert.equal(probe.probeWebglCreationError(doc), 'WebGL disabled after GPU crashes');
  });

  it('probeRenderTexture reads WebGPU adapter.info description when gl is absent', () => {
    const PIXI = {
      RenderTexture: { create: () => ({ destroy() {} }) },
      Graphics: class { rect() { return this; } fill() { return this; } destroy() {} },
    };
    const renderer = {
      name: 'webgpu',
      resolution: 1,
      gpu: { adapter: { info: { vendor: 'intel', architecture: 'gen-12', description: 'Intel(R) UHD Graphics' } } },
      render() {},
      extract: { pixels: () => ({ pixels: new Uint8Array([255, 0, 255, 255]) }) },
    };
    const out = probe.probeRenderTexture(PIXI, renderer);
    assert.equal(out.api, 'webgpu');
    assert.equal(out.gl, 'Intel(R) UHD Graphics');
  });

  it('renderProbeLine includes lossDiag, safe marker and creationError within 200 chars', () => {
    const base = { ok: true, plain: true, api: 'webgl2', gl: 'ANGLE (Intel UHD D3D11)', maxTexture: 16384, maxRenderbuffer: 16384, resolution: 1 };
    const line = probe.renderProbeLine(base, {
      resolution: 1,
      lost: 1,
      stuck: true,
      restores: 0,
      lossDiag: 'at 2s (pictures) OOM',
      safe: true,
    });
    assert.match(line, /lost 1 \(not back\) · restores 0/);
    assert.match(line, /loss at 2s \(pictures\) OOM/);
    assert.match(line, / · safe · /);
    assert.ok(line.length <= 200, `line length ${line.length} > 200`);

    const fb = { ok: true, plain: true, api: 'canvas', fallback: true, gl: '', resolution: 1, creationError: 'GPU blocked' };
    const fbLine = probe.renderProbeLine(fb, { resolution: 1, restores: 0 });
    assert.match(fbLine, /canvas \(fallback\) · glerr GPU blocked/);
    assert.ok(fbLine.length <= 200);
  });
});
