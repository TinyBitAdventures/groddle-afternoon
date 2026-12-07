/**
 * #1000 (2026-12-06, "today's update seems to mess up with the sprites a lot"): on a browser that gave the game
 * WebGPU (WebGL turned off for the site), the street's backdrop vanished and stayed gone. Only a lost WebGL
 * context was handled: a lost WebGPU device came back through Pixi (a new device, contextChange) with every
 * render texture empty, nothing baked the street again, and the report said "restores 0". Now one path
 * (js/graphics-loss.js watchGraphicsLoss) hears every backend's loss and runs game.js's one restore.
 *
 * Browser part (1536x897 dpr 1.05, solo, Raagi Road GA51IVI7PC62L64, Chrome with WebGL off so Pixi takes
 * WebGPU; holds the browser lock under 55 s): the GPU device destroyed, the backdrop's detail in the top band
 * comes back (on main 9ed3053416c: 18.1 before, 6.8 after, "restores 0"), and the line counts the restore.
 * Run: node --test tests/graphics-loss-1000.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOSS_SOURCES, watchGraphicsLoss } from '../public/js/graphics-loss.js?v=c1d33a70';
import { RENDERER_BACKENDS, rendererBackend } from '../public/js/renderer-fallback.js?v=73a1f060';

const root = join(import.meta.dirname, '..');
let pw = null;
try { await import('../tools/qa/playwright-env.mjs'); pw = await import('playwright'); } catch { /* no Playwright */ }

/** A canvas with addEventListener and a fire(type). */
function fakeCanvas() {
  const on = new Map();
  return {
    addEventListener: (t, f) => on.set(t, [...(on.get(t) || []), f]),
    removeEventListener: (t, f) => on.set(t, (on.get(t) || []).filter((g) => g !== f)),
    fire: (t) => (on.get(t) || []).forEach((f) => f({ type: t })),
    count: (t) => (on.get(t) || []).length,
  };
}
/** Pixi's contextChange runner. */
function fakeRunner() {
  const items = [];
  return { items, add: (i) => items.push(i), remove: (i) => items.splice(items.indexOf(i), 1), emit: (x) => items.slice().forEach((i) => i.contextChange(x)) };
}
/** A GPU device whose loss we resolve by hand. */
function fakeDevice() {
  let lose;
  const device = { lost: new Promise((r) => { lose = r; }) };
  device.lose = (reason = 'unknown') => lose({ reason, message: '' });
  return device;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('#1000 every renderer backend has a loss source', () => {
  it('each backend rendererBackend can name has one, and an unknown one throws at boot', () => {
    assert.deepEqual(Object.keys(LOSS_SOURCES).sort(), [...RENDERER_BACKENDS].sort());
    for (const name of RENDERER_BACKENDS) assert.equal(rendererBackend({ name }), name);
    assert.throws(() => watchGraphicsLoss({ backend: 'webnn', canvas: fakeCanvas() }), /no loss source for the "webnn" renderer/);
  });

  it('webgl: the canvas event, then Pixi\'s contextChange (only after a loss counts)', () => {
    const canvas = fakeCanvas();
    const runners = { contextChange: fakeRunner() };
    const seen = [];
    const w = watchGraphicsLoss({ renderer: { runners }, canvas, backend: 'webgl', onLost: (r) => seen.push(`lost ${r}`), onRestored: () => seen.push('back') });
    runners.contextChange.emit({});
    assert.deepEqual(seen, [], 'a contextChange with no loss is not a restore');
    canvas.fire('webglcontextlost');
    runners.contextChange.emit({});
    canvas.fire('webglcontextlost');
    runners.contextChange.emit({});
    assert.deepEqual(seen, ['lost webglcontextlost', 'back', 'lost webglcontextlost', 'back']);
    w.stop();
    assert.equal(canvas.count('webglcontextlost'), 0);
    assert.equal(runners.contextChange.items.length, 0);
  });

  it('webgpu: the device\'s lost promise, the new device followed after Pixi\'s restore', async () => {
    const first = fakeDevice();
    const renderer = { gpu: { device: first }, runners: { contextChange: fakeRunner() } };
    const seen = [];
    watchGraphicsLoss({ renderer, canvas: fakeCanvas(), backend: 'webgpu', onLost: (r) => seen.push(`lost ${r}`), onRestored: () => seen.push('back') });
    first.lose('unknown');
    await tick();
    // Pixi's GpuDeviceSystem _restoreDevice: a new device, then contextChange.
    const second = fakeDevice();
    renderer.gpu = { device: second };
    renderer.runners.contextChange.emit(renderer.gpu);
    second.lose('destroyed');
    await tick();
    const third = fakeDevice();
    renderer.gpu = { device: third };
    renderer.runners.contextChange.emit(renderer.gpu);
    assert.deepEqual(seen, ['lost unknown', 'back', 'lost destroyed', 'back']);
  });

  it('canvas: Canvas 2D\'s own contextlost and contextrestored', () => {
    const canvas = fakeCanvas();
    const seen = [];
    watchGraphicsLoss({ renderer: {}, canvas, backend: 'canvas', onLost: (r) => seen.push(`lost ${r}`), onRestored: () => seen.push('back') });
    canvas.fire('contextrestored');
    canvas.fire('contextlost');
    canvas.fire('contextrestored');
    assert.deepEqual(seen, ['lost contextlost', 'back']);
  });

  it('game.js has the one path: no backend event of its own, the restore drops the bakes and counts', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.doesNotMatch(game, /addEventListener\('(webgl)?context(lost|restored)'/, 'every loss goes through graphics-loss.js');
    assert.doesNotMatch(game, /device\.lost/);
    const call = game.slice(game.indexOf('watchGraphicsLoss({'), game.indexOf('runRenderProbe();\n  // QA: &maxfps'));
    assert.match(call, /backend: rendererUsed,/);
    assert.match(call, /onLost: \(\) => \{\n\s*contextLossWatch\.lost\(\);/);
    assert.match(call, /onRestored: \(\) => \{\n\s*contextLossWatch\.restored\(\);\n\s*contextRestores \+= 1;[\s\S]{0,500}bgLayer\?\.dropBakes\?\.\(\)/);
  });
});

/** Mean colour step between neighbouring pixels of a PNG (decoded in the page): the backdrop's detail. */
async function detail(page, clip) {
  const buf = await page.screenshot({ clip });
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let e = 0; let n = 0;
    for (let y = 0; y < c.height; y += 2) for (let x = 2; x < c.width; x += 2) { const i = (y * c.width + x) * 4; const j = i - 8; e += Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]); n += 1; }
    return e / n;
  }, buf.toString('base64'));
}

describe('#1000 in the browser: a lost WebGPU device brings the street back', { skip: !pw && 'no Playwright' }, () => {
  it('Raagi Road on WebGPU: device destroyed, the backdrop draws again, the line counts the restore', { timeout: 15 * 60_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public'), port: 0 });
    const NO_WEBGL = ['--disable-webgl', '--disable-3d-apis', '--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU'];
    const { browser, close } = await openBrowser({ label: '#1000 webgpu device loss', extra: NO_WEBGL, waitMs: 14 * 60_000 });
    const kill = setTimeout(() => close(), 55_000);
    try {
      const ctx = await browser.newContext({ viewport: { width: 1536, height: 897 }, deviceScaleFactor: 1.05 });
      await ctx.addInitScript(() => {
        window.__devs = [];
        if (!window.GPUAdapter) return;
        const rd = GPUAdapter.prototype.requestDevice;
        GPUAdapter.prototype.requestDevice = async function (...a) { const d = await rd.apply(this, a); window.__devs.push(d); return d; };
      });
      const page = await ctx.newPage();
      await page.goto(`http://127.0.0.1:${server.port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetdemo=GA51IVI7PC62L64&streetx=3250`);
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.renderProbe && window.groddleQA?.snapshot, null, { timeout: 25_000 });
      await page.waitForTimeout(4000);
      const renderer = await page.evaluate(() => document.querySelector('canvas').dataset.renderer);
      if (renderer !== 'webgpu') return void assert.ok(true, `this Chrome gave ${renderer}, not WebGPU: nothing to lose here`);
      await page.addStyleTag({ content: '#notify-notices, .notify-notices, .classic-growl { display: none !important; }' });
      const band = { x: 0, y: 60, width: 1060, height: 160 };
      const before = await detail(page, band);
      await page.evaluate(() => window.__devs[window.__devs.length - 1].destroy());
      await page.waitForFunction(() => document.querySelector('canvas').dataset.contextBakesDropped, null, { timeout: 10_000 });
      await page.waitForTimeout(2500);
      const after = await detail(page, band);
      const d = await page.evaluate(() => ({ ...document.querySelector('canvas').dataset }));
      assert.equal(d.contextLost, '1');
      assert.equal(d.contextRestores, '1');
      assert.ok(Number(d.contextBakesDropped) > 0, 'the street\'s bakes were dropped and baked again');
      assert.match(d.renderProbe, /lost 1 · restores 1 · bakes dropped \d+/);
      assert.ok(after >= before * 0.7, `the backdrop is back (detail ${before.toFixed(1)} before, ${after.toFixed(1)} after)`);
      assert.notEqual(d.contextLostNotice, '1', 'back in time: no Reload notice');
    } finally {
      clearTimeout(kill);
      await close();
      await server.stop();
    }
  });
});
