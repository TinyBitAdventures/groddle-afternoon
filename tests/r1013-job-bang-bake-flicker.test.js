/**
 * Report #1013 (Dr Flavius): on each work unit given to a street project, the avatar and the texts
 * near it (the bubble's "NN.N%", a sign's tag) drew about 183 px too high for one frame. The bubble's
 * "!" was rebuilt on every percent change and baked with Graphics.cacheAsTexture({ resolution: 8 })
 * (job-indicator.js icon()); Pixi baking a cached container in the middle of a frame misdrew that frame.
 * Now the "!" is painted once into one shared canvas texture (jobBangTexture) and each face shows it as
 * a sprite: nothing is baked while playing (a project board's hover rim, which traces the sprites inside
 * the board, leaves the bubble out: noRim). The other cached container, a signpost's key cap
 * (street-render.js signKeyCap), is made once with its street and only shown and hidden after; since #1030
 * it shows a shared canvas texture too (Pixi's Canvas 2D renderer drew the baked caps far below their arms).
 *
 * Unit part: the bubble bakes nothing; its "!" sprites share one texture across redraws.
 * Browser part (1440x727, dpr 2, Modern, solo, holds the browser lock ~40 s): the jobdemo autoplay
 * gives work units to Tinkertool Way's project; every frame around the bubble and the avatar is
 * compared with the one before and after, and a frame unlike both while they match each other (a
 * one-frame jump) fails. On main 233abe6ff46 it found 7 in 421 frames.
 * Run: node --test tests/r1013-job-bang-bake-flicker.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { createJobIndicator } from '../public/js/job-indicator.js?v=68e2a41d';
import { rimArtParts } from '../public/js/enter-chooser.js?v=b366c26e';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

/** Just enough of Pixi for createJobIndicator. */
function fakePixi() {
  const made = { textures: [], cached: 0 };
  class Container {
    constructor() { this.children = []; this.x = 0; this.y = 0; this.alpha = 1; this.visible = true; this.label = ''; }
    addChild(...c) { for (const k of c) { k.parent = this; this.children.push(k); } return c[0]; }
    removeChildren() { const c = this.children; this.children = []; return c; }
    destroy() { this.destroyed = true; }
    on() { return this; }
    cacheAsTexture() { made.cached += 1; }
  }
  class Graphics extends Container {
    clear() { return this; }
    roundRect() { return this; }
    rect() { return this; }
    poly() { return this; }
    fill() { return this; }
    stroke() { return this; }
    moveTo() { return this; }
    lineTo() { return this; }
    arc() { return this; }
    quadraticCurveTo() { return this; }
    closePath() { return this; }
    ellipse() { return this; }
  }
  class Sprite extends Container { constructor(texture) { super(); this.texture = texture; } }
  class Text extends Container { constructor({ text, style }) { super(); this.text = text; this.style = style; this.width = 8 * String(text).length; } }
  class CanvasSource { constructor(o) { Object.assign(this, o); } }
  class Texture { constructor(o) { Object.assign(this, o); made.textures.push(this); } }
  class Rectangle { constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); } }
  return { PIXI: { Container, Graphics, Sprite, Text, CanvasSource, Texture, Rectangle }, made };
}

/** A canvas 2D context that takes every call. */
function fakeDocument() {
  const ctx = new Proxy({}, { get: (_, k) => (k === 'canvas' ? null : () => {}), set: () => true });
  return { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
}

describe('#1013: the bubble\'s "!" is not baked while playing', () => {
  it('no cacheAsTexture in the bubble or the key caps; the caps are made only where a signpost is built', () => {
    const ind = readFileSync(join(root, 'public/js/job-indicator.js'), 'utf8');
    assert.doesNotMatch(ind, /\.cacheAsTexture\(/, 'job-indicator.js bakes nothing');
    const sr = readFileSync(join(root, 'public/js/street-render.js'), 'utf8');
    assert.doesNotMatch(sr, /\.cacheAsTexture\(/, 'no bake: the key caps show shared canvas textures (#1030)');
    const calls = sr.match(/= signKeyCap\(PIXI, /g) || [];
    assert.equal(calls.length, 3, 'made where a post or a scene board is built (buildSignpostSprite, the one-arm post, addSignBoard), never on show');
    assert.doesNotMatch(sr.slice(sr.indexOf('export function setSignpostKeys('), sr.indexOf('export function setSignpostKeys(') + 600), /signKeyCap|cacheAsTexture|updateCacheTexture/);
  });

  it('every redraw shows the one shared "!" texture, painted once', () => {
    const had = globalThis.document;
    globalThis.document = fakeDocument();
    try {
      const { PIXI, made } = fakePixi();
      const ind = createJobIndicator(PIXI, {});
      const icons = [];
      for (let p = 0; p < 5; p += 1) {
        ind.update({ key: `k${p}`, main: [`${p}.0%`], alt: 'Needs 3 more', percent: p / 10, clickable: true }, 1000 + p);
        for (const face of ind.root.children.filter((c) => c instanceof PIXI.Container && !(c instanceof PIXI.Graphics))) {
          icons.push(...face.children.filter((c) => c instanceof PIXI.Sprite));
        }
      }
      assert.equal(icons.length, 10, 'a "!" on both faces of five redraws');
      assert.equal(new Set(icons.map((s) => s.texture)).size, 1, 'one texture');
      assert.equal(made.textures.length, 1, 'painted once');
      assert.equal(made.cached, 0, 'no cacheAsTexture');
      createJobIndicator(PIXI, {}).update({ key: 'x', main: ['1%'], percent: 0.01 }, 1);
      assert.equal(made.textures.length, 1, 'a second bubble shares it');
      assert.equal(icons[0].width, 5);
      assert.equal(icons[0].height, 19);
      // A project board's bubble sits inside the board's sprite: the board's hover rim must not trace the "!".
      const board = new PIXI.Container();
      const stake = new PIXI.Sprite({ orig: {}, source: {} });
      board.addChild(stake, ind.root);
      PIXI.Texture.EMPTY = {};
      assert.deepEqual(rimArtParts(board, PIXI), [stake], 'the stake glows, the bubble does not');
    } finally {
      globalThis.document = had;
    }
  });
});

describe('#1013 in the browser: no one-frame jump across work units', { skip: !chromium && 'no Playwright' }, () => {
  it('Tinkertool Way, jobdemo autoplay, 1440x727 dpr 2: every frame matches its neighbours', { timeout: 120_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    let chrome = null;
    let hard = null;
    try {
      chrome = await openBrowser({ label: 'r1013', waitMs: 10 * 60_000 });
      const run = (async () => {
        const ctx = await chrome.browser.newContext({ viewport: { width: 1440, height: 727 }, deviceScaleFactor: 2 });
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
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&streetdemo=GA513A7M0J521F2&jobdemo=456&jobautoplay=1`);
        await page.waitForFunction(() => window.__app?.canvas?.dataset?.streetJobBoard, null, { timeout: 30_000 });
        await page.evaluate(() => {
          const app = window.__app;
          const find = (pred) => { const out = []; (function w(n) { if (pred(n)) out.push(n); for (const c of n.children || []) w(c); })(app.stage); return out; };
          const rec = (window.__rec = { on: false, n: 0, works: new Set(), jumps: [], frames: [] });
          const c2 = document.createElement('canvas');
          const g2 = c2.getContext('2d', { willReadFrequently: true });
          const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 1) if (Math.abs(a[i] - b[i]) > 40) n += 1; return n; };
          app.ticker.add(() => {
            const work = app.canvas.dataset.streetJobWork || '';
            if (work) rec.on = true;
            if (!rec.on || rec.n > 420) return;
            const player = find((n) => n.texturesIdle && n.pack)[0];
            const ind = find((n) => n.label === 'job-indicator' && n.visible)[0];
            const r = app.renderer.resolution;
            if (!rec.box && player && ind) {
              const pg = player.getGlobalPosition();
              const ig = ind.getGlobalPosition();
              const x0 = Math.min(pg.x, ig.x) - 220;
              const x1 = Math.max(pg.x, ig.x) + 220;
              rec.box = { x: Math.max(0, x0), y: Math.max(0, Math.min(pg.y, ig.y) - 420), w: Math.round(x1 - x0), h: 560 };
              c2.width = rec.box.w;
              c2.height = rec.box.h;
            }
            if (!rec.box) return;
            const b = rec.box;
            g2.drawImage(app.canvas, b.x * r, b.y * r, b.w * r, b.h * r, 0, 0, b.w, b.h);
            const px = g2.getImageData(0, 0, b.w, b.h).data;
            const grey = new Uint8Array(b.w * b.h);
            for (let i = 0; i < grey.length; i += 1) grey[i] = (px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000;
            rec.works.add(work);
            rec.frames.push(grey);
            if (rec.frames.length === 3) {
              const [p, m, n] = rec.frames;
              const a = diff(m, p);
              const c = diff(m, n);
              const pn = diff(p, n);
              if (a > 3000 && c > 3000 && pn < a / 3) rec.jumps.push({ frame: rec.n - 1, work, a, c, pn });
              rec.frames.shift();
            }
            rec.n += 1;
          }, null, -100);
        });
        await page.waitForFunction(() => window.__rec.n > 420, null, { timeout: 20_000 });
        const out = await page.evaluate(() => ({ n: window.__rec.n, works: [...window.__rec.works], jumps: window.__rec.jumps, renderer: window.__app.canvas.dataset.renderer }));
        assert.deepEqual(errors, []);
        return out;
      })();
      const out = await Promise.race([run, new Promise((_, no) => { hard = setTimeout(() => no(new Error('browser part over 55 s')), 55_000); })]);
      assert.ok(out.works.length >= 3, `work units were given while recording (${out.works.join(', ')})`);
      assert.deepEqual(out.jumps, [], `one-frame jumps in ${out.n} frames (${out.renderer})`);
    } finally {
      clearTimeout(hard);
      await chrome?.close();
      await server.stop?.();
    }
  });
});
