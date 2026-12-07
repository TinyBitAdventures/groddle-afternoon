/**
 * #1065 (Edge on Intel UHD 630, v0.97.1, Your House at night): after a GPU crash Chrome turned WebGL off, Pixi took
 * its Canvas 2D renderer ("canvas (fallback)"), and much of the furniture, wall art and the wall drew as flat white
 * silhouettes. Cause (R68): Pixi 8.23's CanvasContextSystem.setBlendMode caches the last mode (_activeBlendMode), but
 * its Graphics, TilingSprite, NineSlice and particle pipes wrap each draw in ctx.save() / setBlendMode(...) /
 * ctx.restore(): restore puts the context's globalCompositeOperation back (here "lighter", from the room's lamp glow
 * pools, blendMode 'add', homes-feature.js) while the cache keeps "normal", so every normal sprite after it drew
 * additively (bright wall + art = white). js/pixi-fixes.js installCanvasBlendSync checks the context itself.
 * Run: node --test tests/home-canvas-blend-1065.test.js (the browser cases hold the browser lock under 55 s).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadPixi() {
  const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
  g.window = g;
  g.self = g;
  g.globalThis = g;
  vm.createContext(g);
  vm.runInContext(readFileSync(join(ROOT, 'public/vendor/pixi/pixi-8.23.0.min.js'), 'utf8'), g);
  return g.PIXI;
}

/** A 2D context with only what the blend path touches: the composite op and its save/restore stack. */
function fakeContext() {
  const stack = [];
  return {
    globalCompositeOperation: 'source-over',
    save() { stack.push(this.globalCompositeOperation); },
    restore() { if (stack.length) this.globalCompositeOperation = stack.pop(); },
  };
}

function contextSystem(PIXI) {
  const system = new PIXI.CanvasContextSystem({});
  system.activeContext = fakeContext();
  // The vm has no canvas, so Pixi's blend support probe (Ho) maps multiply and screen to source-over; a browser has them.
  system.blendModes = { ...system.blendModes, multiply: 'multiply', screen: 'screen' };
  return system;
}

/** The pipes' pattern: save, set the renderable's mode, draw, restore. */
function pipeDraw(system, mode) {
  system.activeContext.save();
  system.setBlendMode(mode);
  system.activeContext.restore();
}

describe('#1065 Canvas 2D blend mode survives a pipe\'s save/restore', () => {
  const PIXI = loadPixi();

  it('unpatched Pixi 8.23 keeps the restored "lighter" for the next normal draw (the bug this guards)', () => {
    const system = contextSystem(PIXI);
    system.setBlendMode('add');
    pipeDraw(system, 'normal');
    system.setBlendMode('normal');
    assert.equal(system.activeContext.globalCompositeOperation, 'lighter', 'Pixi changed: recheck installCanvasBlendSync');
  });

  it('with the fixes a normal draw after add + Graphics is source-over, and every mode lands on the context', async () => {
    const { installPixiFixes } = await import('../public/js/pixi-fixes.js?v=ef99a4c6');
    installPixiFixes(PIXI);
    assert.equal(PIXI.CanvasContextSystem.prototype.groddleBlendSync, true);
    const system = contextSystem(PIXI);
    const ctx = system.activeContext;
    // A home: lamp pool (add), furniture shadow Graphics (normal), furniture sprite (normal).
    system.setBlendMode('add');
    pipeDraw(system, 'normal');
    system.setBlendMode('normal');
    assert.equal(ctx.globalCompositeOperation, 'source-over');
    // A street at night: a Graphics in multiply (the Dametime atmosphere), then a multiply sprite.
    pipeDraw(system, 'multiply');
    system.setBlendMode('multiply');
    assert.equal(ctx.globalCompositeOperation, 'multiply');
    // 'screen' (echo encounters) then a Graphics, then screen again and normal.
    system.setBlendMode('screen');
    pipeDraw(system, 'normal');
    system.setBlendMode('normal');
    assert.equal(ctx.globalCompositeOperation, 'source-over');
    pipeDraw(system, 'screen');
    system.setBlendMode('screen');
    assert.equal(ctx.globalCompositeOperation, 'screen');
    // A new active context (render to a texture) is synced too.
    system.activeContext = fakeContext();
    system.setBlendMode('screen');
    assert.equal(system.activeContext.globalCompositeOperation, 'screen');
  });
});

let pw = null;
try { await import(join(ROOT, 'tools/qa/playwright-env.mjs')); pw = await import(join(ROOT, 'node_modules/playwright/index.mjs')); } catch { /* no Playwright */ }

/** In the page: every setBlendMode leaves the context in that mode; counts the non-normal ones. */
function watchBlend() {
  const proto = window.PIXI.CanvasContextSystem.prototype;
  const set = proto.setBlendMode;
  window.__blend = { wrong: {}, modes: {} };
  proto.setBlendMode = function watched(mode) {
    const out = set.call(this, mode);
    const want = this.blendModes?.[mode] || 'source-over';
    const got = this.activeContext?.globalCompositeOperation;
    window.__blend.modes[mode] = (window.__blend.modes[mode] || 0) + 1;
    if (got && got !== want) {
      const k = `${mode} drew ${got}`;
      window.__blend.wrong[k] = (window.__blend.wrong[k] || 0) + 1;
    }
    return out;
  };
}

describe('#1065 homes and streets on Canvas 2D draw with the blend they ask for', { skip: !pw && 'no Playwright' }, () => {
  it('a home at night and a street at night, WebGL off', { timeout: 40 * 60_000 }, async () => {
    const { openBrowser } = await import(join(ROOT, 'tools/qa/browser.mjs'));
    const { startServer } = await import(join(ROOT, 'tools/qa/serve.mjs'));
    const server = await startServer({ root: join(ROOT, 'public'), port: 0 });
    const NO_GPU = ['--disable-gpu', '--disable-webgl', '--disable-3d-apis', '--disable-features=WebGPU'];
    const { browser, close } = await openBrowser({ label: '#1065 canvas blend', extra: NO_GPU, waitMs: 38 * 60_000 });
    const kill = setTimeout(() => close(), 55_000);
    const base = `http://127.0.0.1:${server.port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=night`;
    const open = async (url) => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 611 } });
      await page.addInitScript(() => {
        const draw = CanvasRenderingContext2D.prototype.drawImage;
        window.__furnDraws = {};
        CanvasRenderingContext2D.prototype.drawImage = function (img, ...rest) {
          const src = img?.currentSrc || img?.src || '';
          if (/\/furniture\//.test(src) && this.canvas?.dataset?.renderer) {
            const k = `${src.split('/').pop().split('?')[0]} ${this.globalCompositeOperation}`;
            window.__furnDraws[k] = (window.__furnDraws[k] || 0) + 1;
          }
          return draw.call(this, img, ...rest);
        };
      });
      await page.goto(url);
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.renderProbe && window.groddleQA?.snapshot, null, { timeout: 20_000 });
      assert.equal(await page.evaluate(() => document.querySelector('canvas').dataset.renderer), 'canvas');
      await page.evaluate(watchBlend);
      return page;
    };
    try {
      // The home from the report: lamp pools (add) among furniture and its shadow Graphics.
      const home = await open(`${base}&homedemo=interior`);
      await home.waitForTimeout(4000);
      await home.evaluate(() => { window.__furnDraws = {}; window.__blend = { wrong: {}, modes: {} }; });
      await home.waitForTimeout(1000);
      const draws = await home.evaluate(() => window.__furnDraws);
      const homeBlend = await home.evaluate(() => window.__blend);
      assert.ok(Object.keys(draws).length > 0, 'furniture drawn at all');
      assert.deepEqual(Object.entries(draws).filter(([k]) => !/ source-over$/.test(k)), [], `furniture drawn with another composite op: ${JSON.stringify(draws)}`);
      assert.ok(homeBlend.modes.add > 0, `the lamp pools draw additively: ${JSON.stringify(homeBlend.modes)}`);
      assert.deepEqual(homeBlend.wrong, {}, `home: ${JSON.stringify(homeBlend)}`);
      await home.close();

      // A street at night: the Dametime atmosphere (multiply Graphics) over the street's art.
      const street = await open(base);
      await street.waitForTimeout(3000);
      await street.evaluate(() => { window.__blend = { wrong: {}, modes: {} }; });
      await street.waitForTimeout(1000);
      const streetBlend = await street.evaluate(() => window.__blend);
      assert.ok(streetBlend.modes.multiply > 0, `the night atmosphere multiplies: ${JSON.stringify(streetBlend.modes)}`);
      assert.deepEqual(streetBlend.wrong, {}, `street: ${JSON.stringify(streetBlend)}`);
    } finally {
      clearTimeout(kill);
      await close();
      await server.stop();
    }
  });
});
