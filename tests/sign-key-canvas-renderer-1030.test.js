/**
 * #1030: with Pixi's Canvas 2D renderer (a browser with the GPU off, #1000) a signpost's number keys drew far
 * below their arms: 405 px low on Kalavana's 1000 px streets. street-render.js signKeyCap baked each key
 * with cacheAsTexture, and Pixi 8's canvas renderer draws a cached container without the world layer's
 * offset (WebGL drew it in place). As R66 did for the job "!": each key is painted once into a shared canvas
 * texture (signKeyTexture) shown as a sprite, nothing in the game bakes with cacheAsTexture, and
 * pixi-fixes.js redrawCachedTextures (G1166) went with it.
 *
 * Browser part (1386x832, dpr 1.25, solo, Chrome with the GPU off so Pixi takes Canvas 2D; holds the browser
 * lock under 55 s): standing at Nandu Pitha's signpost (GA9DURMSIAA2S1T), hiding and showing each key changes
 * the canvas in the key's own box. On main e9b586c18fe nothing changed there (the faces drew 405 px lower).
 * Run: node --test tests/sign-key-canvas-renderer-1030.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { signKeyTexture } from '../public/js/street-render.js?v=5a471b79';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

/** Every game script: public/game.js and public/js (vendor code aside). */
function gameScripts() {
  const out = [join(root, 'public/game.js')];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) { if (name !== 'vendor') walk(p); } else if (name.endsWith('.js')) out.push(p);
    }
  };
  walk(join(root, 'public/js'));
  return out;
}

/** Just enough of Pixi and a page for signKeyTexture. */
function fakes({ fontIn = true } = {}) {
  const painted = [];
  const ctx = new Proxy({}, {
    get: (_, k) => (k === 'fillText' ? (t) => painted.push(t) : () => {}),
    set: () => true,
  });
  const doc = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }), fonts: { check: () => fontIn } };
  class CanvasSource { constructor(o) { Object.assign(this, o); } }
  class Texture { constructor(o) { Object.assign(this, o); } }
  return { PIXI: { CanvasSource, Texture }, doc, painted };
}

describe('#1030: no cacheAsTexture in the game; key caps are shared canvas textures', () => {
  it('no game script calls cacheAsTexture (R66; the canvas renderer misplaces a cached container)', () => {
    const hits = gameScripts().filter((p) => /\.cacheAsTexture\(/.test(readFileSync(p, 'utf8'))).map((p) => relative(root, p));
    assert.deepEqual(hits, []);
    const sr = readFileSync(join(root, 'public/js/street-render.js'), 'utf8');
    const cap = sr.slice(sr.indexOf('function signKeyCap('), sr.indexOf('export function setSignpostKeys('));
    assert.match(cap, /signKeyTexture\(PIXI, n\)/, 'the cap shows the shared picture');
    assert.doesNotMatch(readFileSync(join(root, 'public/js/pixi-fixes.js'), 'utf8'), /redrawCachedTextures/, 'nothing cached is left to redraw after a restore');
  });

  it('each number is painted once and shared; a picture painted before the font is in is not kept', () => {
    const { PIXI, doc, painted } = fakes();
    const one = signKeyTexture(PIXI, 1, doc);
    assert.ok(one?.source?.resource, 'a canvas texture');
    assert.equal(one.source.resolution, 3, 'as fine as the arms\' words');
    assert.equal(signKeyTexture(PIXI, '1', doc), one, 'shared');
    assert.notEqual(signKeyTexture(PIXI, 2, doc), one);
    assert.deepEqual(painted, ['1', '2']);
    const early = fakes({ fontIn: false });
    const a = signKeyTexture(early.PIXI, 3, early.doc);
    assert.notEqual(signKeyTexture(early.PIXI, 3, early.doc), a, 'painted again until the font is in');
    assert.equal(signKeyTexture(PIXI, 4, {}), null, 'no canvas: the cap draws itself');
  });
});

describe('#1030 in the browser: Canvas 2D draws the keys at their arms', { skip: !chromium && 'no Playwright' }, () => {
  it('Nandu Pitha, GPU off: every shown key draws in its own box', { timeout: 15 * 60_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public'), port: 0 });
    const NO_GPU = ['--disable-gpu', '--disable-webgl', '--disable-3d-apis', '--disable-features=WebGPU'];
    let chrome = null;
    let hard = null;
    try {
      chrome = await openBrowser({ label: '#1030 sign keys canvas', extra: NO_GPU, waitMs: 10 * 60_000 });
      const run = (async () => {
        const ctx = await chrome.browser.newContext({ viewport: { width: 1386, height: 832 }, deviceScaleFactor: 1.25, reducedMotion: 'reduce' });
        await ctx.addInitScript(() => {
          let real;
          Object.defineProperty(window, 'PIXI', {
            configurable: true,
            get() { return real; },
            set(v) {
              real = v;
              const init = v.Application.prototype.init;
              v.Application.prototype.init = async function (...a) { window.__app = this; return init.apply(this, a); };
            },
          });
        });
        const page = await ctx.newPage();
        await page.goto(`http://127.0.0.1:${server.port}/play/?autostart=1&questoffer=off&hstip=0&resetgame=1&fresh=1&streetdemo=GA9DURMSIAA2S1T&streetx=370`);
        await page.waitForFunction(() => window.__app?.canvas?.dataset?.signpostKeys, null, { timeout: 30_000 });
        await page.waitForTimeout(1500);
        return page.evaluate(async () => {
          const app = window.__app;
          const keys = [];
          (function walk(n) { if (n.label === 'sign-key' && n.visible) keys.push(n); for (const c of n.children || []) walk(c); })(app.stage);
          const r = app.renderer.resolution;
          const g = app.canvas.getContext('2d');
          const frames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          // Each key's own box on the canvas, read with the key shown, hidden, and shown again.
          const boxes = keys.map((k) => {
            const b = k.getBounds();
            return { at: [Math.round(b.x), Math.round(b.y)], x: Math.round(b.x * r), y: Math.round(b.y * r), w: Math.max(1, Math.round(b.width * r)), h: Math.max(1, Math.round(b.height * r)) };
          });
          const read = () => boxes.map((b) => g.getImageData(b.x, b.y, b.w, b.h).data);
          const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 30) n += 1; return n / (a.length / 4); };
          await frames();
          const shown = read();
          for (const k of keys) k.visible = false;
          await frames();
          const hidden = read();
          for (const k of keys) k.visible = true;
          await frames();
          const again = read();
          return {
            renderer: app.renderer.name,
            keys: boxes.map((b, i) => ({ at: b.at, drawn: +diff(shown[i], hidden[i]).toFixed(2), noise: +diff(shown[i], again[i]).toFixed(2) })),
          };
        });
      })();
      const result = await Promise.race([run, new Promise((_, rej) => { hard = setTimeout(() => rej(new Error('over 50 s with the browser lock')), 50_000); })]);
      assert.equal(result.renderer, 'canvas', 'Pixi took its Canvas 2D renderer');
      assert.ok(result.keys.length >= 3, `the post's keys are shown: ${JSON.stringify(result.keys)}`);
      // Showing a key changes its own box (its face), not a spot hundreds of px away.
      for (const k of result.keys) assert.ok(k.drawn > 0.15 && k.drawn > k.noise + 0.1, `the key at ${k.at} draws in its box: ${JSON.stringify(result.keys)}`);
    } finally {
      clearTimeout(hard);
      await chrome?.close();
      await server.stop();
    }
  });
});
