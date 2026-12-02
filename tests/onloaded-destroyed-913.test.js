/**
 * #913-#922 (players' report error lists filled with "Unhandled: Cannot read properties of null
 * (reading 'orig')", five at a time): a trophy case's five trophy sprites were destroyed by a room
 * redraw (home-storage-feature clearDrawn) before their icons arrived; each trophy's fit(), waiting in
 * js/textures.js onLoaded, then set width/height on a destroyed sprite, and the throw escaped
 * onLoaded's `whenLoaded(...).then(() => fn(), () => {})` as an unhandled rejection. Harmless on
 * screen, but every rejection took one of the report form's ten error lines.
 *
 * Now (root R30, about 78 onLoaded callers share the shape): onLoaded skips fn once its `owner` (the
 * sprite fn draws on) or the source is destroyed, and a late fn that throws is reported once per
 * message through the game's guarded error path (feature-host reportPageError, named "image
 * loaded"), never left unhandled; the trophy case's fit() checks its sprite too.
 *
 * Node part: the vendored Pixi in a vm, images that arrive when the test says. Browser part: the
 * trace's repro (a trophy case of five, its icons answering late, Decorate redrawing the room before
 * they land). Holds the browser lock.
 * Run: node --test tests/onloaded-destroyed-913.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const ROOT = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

function loadPixi() {
  const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
  g.window = g;
  g.self = g;
  g.globalThis = g;
  vm.createContext(g);
  vm.runInContext(readFileSync(join(ROOT, 'public/vendor/pixi/pixi-8.23.0.min.js'), 'utf8'), g);
  return g.PIXI;
}

/** Images that "decode" only when arrive() is called (a slow line, a cold cache). */
const waiting = [];
function arrive() {
  for (const img of waiting.splice(0)) img.onload?.();
}

let PIXI;
let textures;
const rejections = [];
const reported = [];
const onRejection = (reason) => rejections.push(reason);

describe('onLoaded after the sprite is gone (#913-#922, R30)', () => {
  before(async () => {
    PIXI = loadPixi();
    globalThis.PIXI = PIXI;
    globalThis.Image = class {
      set src(url) {
        this._src = url;
        this.naturalWidth = 64;
        this.naturalHeight = 48;
        waiting.push(this);
      }
      get src() { return this._src; }
    };
    globalThis.requestAnimationFrame ??= (fn) => setTimeout(() => fn(performance.now()), 4);
    globalThis.reportError = (err) => reported.push(err);
    process.on('unhandledRejection', onRejection);
    textures = await import('../public/js/textures.js?v=8d7a8f4e');
  });
  after(() => {
    process.off('unhandledRejection', onRejection);
    delete globalThis.reportError;
  });

  const settle = () => new Promise((r) => setTimeout(r, 30));
  const quiet = async (fn) => {
    const saved = console.error;
    console.error = () => {};
    try { return await fn(); } finally { console.error = saved; }
  };

  it('a trophy case\'s five trophies, redrawn before their icons land: no unhandled rejection', async () => {
    await quiet(async () => {
      rejections.length = 0;
      reported.length = 0;
      const sprites = [];
      // drawCaseTrophies' shape, as callers without an owner write it: fit() sizes its sprite on load.
      for (const name of ['trophy_gem', 'trophy_gas', 'trophy_fruit', 'trophy_spice', 'trophy_bubble']) {
        const spr = new PIXI.Sprite(textures.textureFromUrl(`assets/sprites/icons/${name}-913.webp`));
        const fit = () => {
          const tw = spr.texture?.width || 50;
          const th = spr.texture?.height || 50;
          const k = Math.min(50 / tw, 50 / th);
          spr.width = Math.round(tw * k);
          spr.height = Math.round(th * k);
        };
        fit();
        textures.onLoaded(spr.texture, fit);
        sprites.push(spr);
      }
      // The room redraws (clearDrawn): the trophies go before their icons arrive.
      for (const s of sprites) s.destroy({ children: true });
      arrive();
      await settle();
      assert.deepEqual(rejections.map((e) => String(e?.message || e)), [], 'nothing escapes as an unhandled rejection');
      assert.equal(reported.length, 1, 'the five throws are reported once (same message), through the guarded path');
      assert.match(String(reported[0]?.message), /reading 'orig'/);
      assert.equal(reported[0]?.groddleWhere, 'image loaded', 'the report names where it was caught');
    });
  });

  it('an owner gone before the image lands: fn is skipped, nothing reported', async () => {
    await quiet(async () => {
      rejections.length = 0;
      reported.length = 0;
      const spr = new PIXI.Sprite(textures.textureFromUrl('assets/sprites/icons/owner-913.webp'));
      let ran = 0;
      textures.onLoaded(spr.texture, () => { ran += 1; spr.width = 50; }, { owner: spr });
      spr.destroy();
      arrive();
      await settle();
      assert.equal(ran, 0, 'skipped: its sprite is gone');
      assert.deepEqual(rejections, []);
      assert.deepEqual(reported, []);
      // Alive, it runs as before; already loaded, it runs at once.
      const live = new PIXI.Sprite(textures.textureFromUrl('assets/sprites/icons/owner-913b.webp'));
      textures.onLoaded(live.texture, () => { ran += 1; live.width = 50; }, { owner: live });
      arrive();
      await settle();
      assert.equal(ran, 1);
      assert.equal(live.width, 50);
      textures.onLoaded(live.texture, () => { ran += 1; }, { owner: live });
      assert.equal(ran, 2, 'loaded: at once');
      live.destroy();
      textures.onLoaded(live.texture, () => { ran += 1; }, { owner: live });
      assert.equal(ran, 2, 'loaded but its owner gone: skipped');
    });
  });

  it('a late fn that throws is reported once per message; one that runs at once throws to its caller', async () => {
    await quiet(async () => {
      rejections.length = 0;
      reported.length = 0;
      const tex = textures.textureFromUrl('assets/sprites/icons/throws-913.webp');
      textures.onLoaded(tex, () => { throw new Error('late one'); });
      textures.onLoaded(tex, () => { throw new Error('late one'); });
      textures.onLoaded(tex, () => { throw new Error('late two'); });
      arrive();
      await settle();
      assert.deepEqual(rejections, []);
      assert.deepEqual(reported.map((e) => e.message), ['late one', 'late two']);
      assert.throws(() => textures.onLoaded(tex, () => { throw new Error('now'); }), /now/);
    });
  });
});

describe('a trophy case whose icons land after a redraw, in the browser (1440x727 at 2x)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(ROOT, 'public') });
    h.chrome = await openBrowser({ label: 'onloaded-destroyed-913', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1440, height: 727 }, deviceScaleFactor: 2 });
    await h.ctx.addInitScript(() => {
      window.__errs = [];
      // Every module load stays listed (the page loads more than the default 250), to find homes-feature's key.
      performance.setResourceTimingBufferSize?.(100000);
      addEventListener('unhandledrejection', (e) => window.__errs.push(`Unhandled: ${e.reason?.stack || e.reason}`));
      addEventListener('error', (e) => window.__errs.push(`Error: ${e.error?.stack || e.message}`));
    });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(30_000);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('no "reading \'orig\'" error, the five trophies still shown', { timeout: 180_000 }, async () => {
    const page = h.page;
    const base = `http://127.0.0.1:${h.server.address().port}`;
    const DELAY = 4000;
    // 1. A trophy case (5 slots) holding five trophies, saved.
    await page.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&homedemo=decorate&awardautoclose=1`);
    await page.waitForFunction(() => globalThis.groddleHomePieces, null, { timeout: 60_000 });
    await page.waitForTimeout(1500);
    const seeded = await page.evaluate(async () => {
      // The page's own homes-feature (its content key), so the row is the room's.
      const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/js\/features\/homes-feature\.js/.test(n));
      const { homesFeature } = await import(url);
      const id = globalThis.groddleHomePieces.place('bag_trophycase_ok', 300);
      const row = homesFeature._state().decor.placed.find((r) => r.id === id);
      if (!row) return null;
      row.trophies = ['trophy_gem', 'trophy_gas', 'trophy_fruit', 'trophy_spice', 'trophy_bubble'];
      return id;
    });
    assert.ok(seeded != null, 'a trophy case placed');
    await page.waitForTimeout(1200);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(2000);
    // 2. Cold icons: the trophies' icons answer late; reload with Decorate opening at the start.
    await h.ctx.route(/assets\/sprites\/icons\/trophy_[a-z_0-9]+(@3x)?\.webp/, async (route) => {
      await new Promise((r) => setTimeout(r, DELAY));
      await route.continue().catch(() => {});
    });
    await page.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&homedemo=decorate&awardautoclose=1&cb=${Date.now()}`);
    await page.waitForFunction(() => globalThis.groddleHomePieces && document.querySelector('canvas')?.dataset?.hstCases, null, { timeout: 60_000 });
    await page.waitForTimeout(800);
    // While the icons are on their way, a piece set down in Decorate redraws the room's storage pieces.
    await page.evaluate(() => globalThis.groddleHomePieces.place('furniture_chair', 520));
    await page.waitForTimeout(DELAY + 3000);
    const cases = await page.evaluate(() => document.querySelector('canvas')?.dataset?.hstCases || '');
    const errs = await page.evaluate(() => window.__errs);
    assert.match(cases, /:trophy_gem\/trophy_gas\/trophy_fruit\/trophy_spice\/trophy_bubble/, 'the case still holds its five');
    assert.deepEqual(errs.filter((e) => /reading 'orig'/.test(e)), [], 'no throw from a destroyed trophy');
  });
});
