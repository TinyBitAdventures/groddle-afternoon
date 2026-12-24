/**
 * #1000 SAFE GRAPHICS MODE (Austin's call 2026-12-10: "After graphics are lost and never come back,
 * start the next login in a safe mode? Build it"; inventions safe-graphics-mode):
 * - When a graphics context loss does not recover past CONTEXT_LOST_WAIT_MS, localStorage
 *   'groddle.safeGraphics' is set to 'auto' (cleared if the graphics come back in the same session).
 * - The next login starts in safe graphics mode: render & bake resolution capped at 1, lite memory
 *   on, sharp SVG/oversized deco copies, vector deco timelines and GPU blur-tile bakes off, CPU 2D
 *   canvases kept, and "safe" recorded in the bug report's device line.
 * - A non-modal banner explains safe mode with a one-click "Restore full graphics" button and
 *   "Dismiss", and Modern Settings (Display) / Classic Preferences expose a reversible switch.
 *
 * Browser part: 1536x897 dpr 1.25, holds the browser lock under 55 s.
 * Run: node --test tests/safe-graphics-1000.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as safe from '../public/js/safe-graphics.js?v=e7912332';
import { resolutionCap } from '../public/js/render-density.js?v=4f1e6e0a';
import { liteMemory } from '../public/js/lite-memory.js?v=5d26e8bc';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

function memStore(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    map: m,
  };
}

class FakeEl {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.attrs = {};
    this.dataset = {};
    this.hidden = false;
    this.listeners = {};
    this.textContent = '';
    this.className = '';
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  append(...c) { this.children.push(...c); }
  replaceChildren(...c) { this.children = c; }
  addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
}

function fakeDoc() {
  const body = new FakeEl('body');
  const gameRoot = new FakeEl('div');
  return {
    body,
    gameRoot,
    createElement: (t) => new FakeEl(t),
    getElementById: (id) => (id === 'game-root' ? gameRoot : null),
  };
}

describe('#1000 safe graphics mode state, caps and UI', () => {
  it('parses and resolves stored state and ?safegfx= override cleanly, with dash-free copy', () => {
    assert.equal(safe.SAFE_GRAPHICS_STORAGE_KEY, 'groddle.safeGraphics');
    assert.deepEqual(safe.resolveSafeGraphics({ stored: 'off' }), { active: false, mode: 'off' });
    assert.deepEqual(safe.resolveSafeGraphics({ stored: 'auto' }), { active: true, mode: 'auto' });
    assert.deepEqual(safe.resolveSafeGraphics({ stored: 'on' }), { active: true, mode: 'on' });
    assert.deepEqual(safe.resolveSafeGraphics({ stored: 'junk' }), { active: false, mode: 'off' });
    assert.deepEqual(safe.resolveSafeGraphics({ stored: 'off', param: '1' }), { active: true, mode: 'param' });
    assert.deepEqual(safe.resolveSafeGraphics({ stored: 'auto', param: '0' }), { active: false, mode: 'off' });
    assert.ok(safe.SAFE_GRAPHICS_SHORT_HINT.length <= 60, 'Modern keeps one short line (#822)');
    for (const copy of [
      safe.SAFE_GRAPHICS_LABEL,
      safe.SAFE_GRAPHICS_HINT,
      safe.SAFE_GRAPHICS_SHORT_HINT,
      safe.SAFE_GRAPHICS_BANNER_TITLE,
      safe.SAFE_GRAPHICS_AUTO_TEXT,
      safe.SAFE_GRAPHICS_MANUAL_TEXT,
      safe.SAFE_GRAPHICS_RESTORE_LABEL,
      safe.SAFE_GRAPHICS_DISMISS_LABEL,
    ]) {
      assert.doesNotMatch(copy, /[—–]/, `no em/en dashes: ${copy}`);
    }
  });

  it('arms auto safe mode after unrecovered loss, disarms if recovered in same session, and persists manual toggle', () => {
    const store = memStore();
    const s = safe.createSafeGraphics({ storage: store, win: null });
    assert.equal(s.get(), false);
    assert.equal(s.mode(), 'off');

    // Unrecovered loss arms 'auto' in localStorage.
    assert.equal(s.armAfterLoss({ activeAtBoot: false }), true);
    assert.equal(s.get(), true);
    assert.equal(s.mode(), 'auto');
    assert.equal(store.map.get(safe.SAFE_GRAPHICS_STORAGE_KEY), 'auto');

    // Recovery during the same session disarms the auto flag.
    assert.equal(s.disarmOnRecover(), true);
    assert.equal(s.get(), false);
    assert.equal(store.map.has(safe.SAFE_GRAPHICS_STORAGE_KEY), false);

    // If next load starts in 'auto' (activeAtBoot: true), a recovery does not wipe it unexpectedly.
    store.setItem(safe.SAFE_GRAPHICS_STORAGE_KEY, 'auto');
    const nextLoad = safe.createSafeGraphics({ storage: store, win: null });
    assert.equal(nextLoad.get(), true);
    assert.equal(nextLoad.mode(), 'auto');
    assert.equal(nextLoad.armAfterLoss({ activeAtBoot: true }), false);
    assert.equal(nextLoad.disarmOnRecover(), false);
    assert.equal(nextLoad.mode(), 'auto');

    // Turning off cleanly removes the flag; turning on manually sets 'on'.
    nextLoad.set(false);
    assert.equal(nextLoad.get(), false);
    assert.equal(store.map.has(safe.SAFE_GRAPHICS_STORAGE_KEY), false);
    nextLoad.set(true);
    assert.equal(nextLoad.mode(), 'on');
    assert.equal(store.map.get(safe.SAFE_GRAPHICS_STORAGE_KEY), 'on');

    // Private window (storage throws) never crashes.
    const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
    const priv = safe.createSafeGraphics({ storage: throwing, win: null });
    assert.equal(priv.armAfterLoss(), true);
    assert.equal(priv.set(false), false);
  });

  it('safe mode caps render resolution at 1 and keeps lite memory active', () => {
    assert.equal(resolutionCap({ device: 'computer', safe: false }), 4);
    assert.equal(resolutionCap({ device: 'computer', safe: true }), 1);
    assert.equal(resolutionCap({ device: 'computer', safe: true, density: '2' }), 2, '?density= still overrides');
    assert.equal(liteMemory({ phone: false, pref: 'auto', safe: true }), true);
    assert.equal(liteMemory({ phone: false, pref: 'off', safe: true }), true);
    assert.equal(liteMemory({ phone: false, pref: 'auto', safe: true, param: '0' }), false, '?lite=0 still overrides');
  });

  it('banner shows auto/manual text, offers one-click Restore full graphics, and can be dismissed', () => {
    const doc = fakeDoc();
    let restored = 0;
    let dismissed = 0;
    const banner = safe.mountSafeGraphicsBanner(doc, {
      mode: 'auto',
      onRestore: () => restored++,
      onDismiss: () => dismissed++,
    });
    assert.equal(banner.isShown(), false);
    banner.show();
    assert.equal(banner.isShown(), true);
    const box = doc.gameRoot.children[0];
    assert.equal(box.id, 'safe-graphics-banner');
    assert.equal(box.attrs.role, 'status');
    const [title, body, actions] = box.children;
    assert.equal(title.textContent, safe.SAFE_GRAPHICS_BANNER_TITLE);
    assert.equal(body.textContent, safe.SAFE_GRAPHICS_AUTO_TEXT);
    const [restoreBtn, dismissBtn] = actions.children;
    assert.equal(restoreBtn.textContent, safe.SAFE_GRAPHICS_RESTORE_LABEL);
    assert.equal(dismissBtn.textContent, safe.SAFE_GRAPHICS_DISMISS_LABEL);
    restoreBtn.listeners.click[0]();
    assert.equal(restored, 1);
    dismissBtn.listeners.click[0]();
    assert.equal(dismissed, 1);
    assert.equal(banner.isShown(), false);

    const doc2 = fakeDoc();
    const manual = safe.mountSafeGraphicsBanner(doc2, { mode: 'on' });
    manual.show();
    assert.equal(doc2.gameRoot.children[0].children[1].textContent, safe.SAFE_GRAPHICS_MANUAL_TEXT);

    assert.equal(safe.shouldShowSafeGraphicsBanner({ active: true, mode: 'auto' }), true);
    assert.equal(safe.shouldShowSafeGraphicsBanner({ active: true, mode: 'param' }), true);
    assert.equal(safe.shouldShowSafeGraphicsBanner({ active: true, mode: 'on' }), false, 'manual/dismissed safe graphics stays quiet on login');
    assert.equal(safe.shouldShowSafeGraphicsBanner({ active: false, mode: 'off' }), false);
  });

  it('wired into game.js, street-render.js, Modern Settings and Classic Preferences', () => {
    const game = read('public/game.js');
    assert.match(game, /armSafeGraphicsAfterLoss\(\{ activeAtBoot: SAFE_GRAPHICS \}\)/);
    assert.match(game, /disarmSafeGraphicsOnRecover\(\)/);
    assert.match(game, /safeMode: SAFE_GRAPHICS \|\| CANVAS_CHOSEN,/);
    assert.match(game, /safe: SAFE_GRAPHICS \|\| CANVAS_CHOSEN \}\);/);
    assert.match(game, /shouldShowSafeGraphicsBanner\(SAFE_BOOT\)/);
    assert.match(game, /if \(SAFE_BOOT\.mode === 'auto'\) setSafeGraphics\(true\);/);
    assert.match(game, /mountSafeGraphicsBanner\(/);
    const sr = read('public/js/street-render.js');
    assert.match(sr, /const safeMode = Boolean\(opts\.safeMode\);/);
    assert.match(sr, /if \(!safeMode && blur > 0 && opts\.renderer\) bakeBlurredLayer\(lc,/);
    assert.match(sr, /if \(!safeMode && blur > 0 && opts\.renderer\) bakeBlurredLayer\(ext,/);
    assert.match(read('public/js/ui/settings-window.js'), /data: \{ safeGraphicsControl: 'settings' \}/);
    assert.match(read('public/js/classic/classic-prefs.js'), /'data-safe-graphics-control': 'prefs'/);
  });
});

describe('#1000 safe graphics mode in Chrome at 1536x897', { skip: !chromium && 'no Playwright' }, () => {
  it('unrecovered loss arms safe mode, next load starts in safe mode with banner, and Restore full graphics turns it off cleanly', { timeout: 15 * 60_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public'), port: 0 });
    const { browser, close } = await openBrowser({ label: 'safe-graphics-1000', waitMs: 14 * 60_000 });
    const kill = setTimeout(() => close(), 54_000);
    try {
      const ctx = await browser.newContext({ viewport: { width: 1536, height: 897 }, deviceScaleFactor: 1.25 });
      await ctx.addInitScript(() => {
        try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* ignore */ }
        window.__gls = [];
        const gc = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function getContext(type, ...a) {
          const g = gc.call(this, type, ...a);
          if (g && /webgl/.test(type) && !window.__gls.includes(g)) window.__gls.push(g);
          return g;
        };
        window.__gameGl = () => window.__gls.slice().sort((a, b) => b.canvas.width * b.canvas.height - a.canvas.width * a.canvas.height)[0];
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const base = `http://127.0.0.1:${server.port}/play/?autostart=1&fresh=1&questoffer=off&hstip=0&prompt=off&timedemo=day&streetdemo=GA51IVI7PC62L64&streetx=3250`;
      const booted = () => page.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden') && document.querySelector('#game-root canvas[role="application"]')?.dataset.renderProbe, null, { timeout: 25_000 });

      // 1. First load: full graphics, no safe-mode banner.
      await page.goto(`${base}&resetgame=1`, { timeout: 25_000 });
      await booted();
      const first = await page.evaluate(() => {
        const c = document.querySelector('#game-root canvas[role="application"]');
        return {
          safe: c.dataset.safeGraphics,
          w: c.width,
          probe: c.dataset.renderProbe,
          banner: Boolean(document.getElementById('safe-graphics-banner')),
        };
      });
      assert.equal(first.safe, '0');
      assert.equal(first.banner, false);
      assert.ok(first.w > 1200, `expected full-res canvas width > 1200, got ${first.w}`);

      // 2. Force an unrecovered WebGL context loss -> after 3 s, safe mode is armed in localStorage.
      await page.evaluate(() => {
        window.__gameGl().getExtension('WEBGL_lose_context').loseContext();
      });
      await page.waitForFunction(() => localStorage.getItem('groddle.safeGraphics') === 'auto', null, { timeout: 8_000 });
      const armed = await page.evaluate(() => {
        const c = document.querySelector('#game-root canvas[role="application"]');
        return {
          stored: localStorage.getItem('groddle.safeGraphics'),
          armed: c.dataset.safeGraphicsArmed,
          probe: c.dataset.renderProbe,
          lostCard: Boolean(document.getElementById('context-lost') && !document.getElementById('context-lost').hidden),
        };
      });
      assert.equal(armed.stored, 'auto');
      assert.equal(armed.armed, '1');
      assert.equal(armed.lostCard, true);
      assert.match(armed.probe, /lost 1 \(not back\)/);
      assert.match(armed.probe, /loss at \d+s/);

      // 3. Reload (next login): starts automatically in safe graphics mode with banner and 1x resolution.
      await page.goto(base, { timeout: 25_000 });
      await booted();
      const safeRun = await page.evaluate(() => {
        const c = document.querySelector('#game-root canvas[role="application"]');
        const b = document.getElementById('safe-graphics-banner');
        return {
          safe: c.dataset.safeGraphics,
          mode: c.dataset.safeGraphicsMode,
          lite: c.dataset.liteMemory,
          w: c.width,
          probe: c.dataset.renderProbe,
          bannerVisible: Boolean(b && !b.hidden),
          bannerText: b?.querySelector('.safe-graphics-text')?.textContent || '',
        };
      });
      assert.equal(safeRun.safe, '1');
      assert.equal(safeRun.mode, 'auto');
      assert.equal(safeRun.lite, '1');
      assert.ok(safeRun.w < first.w, `safe mode backing width (${safeRun.w}) should be smaller than full (${first.w})`);
      assert.match(safeRun.probe, / · res 1 · /);
      assert.match(safeRun.probe, / · safe · /);
      assert.equal(safeRun.bannerVisible, true);
      assert.equal(safeRun.bannerText, safe.SAFE_GRAPHICS_AUTO_TEXT);

      if (process.env.GRODDLE_SHOTS) {
        await page.screenshot({ path: join(process.env.GRODDLE_SHOTS, 'safe-graphics-banner.png') }).catch(() => {});
      }

      // 4. Settings -> Display shows Safe graphics mode switch checked.
      await page.mouse.click(5, 5);
      await page.keyboard.press(',');
      await page.waitForSelector('#settings-safe-graphics', { timeout: 5_000 });
      const checked = await page.locator('#settings-safe-graphics').isChecked();
      assert.equal(checked, true, 'Settings Display switch reflects active safe mode');
      await page.locator('#settings-window .settings-done').click();

      // 5. One-click "Restore full graphics" clears safe mode and reloads back to full graphics.
      await Promise.all([
        page.waitForNavigation({ timeout: 25_000 }),
        page.locator('#safe-graphics-banner .safe-graphics-restore').click(),
      ]);
      await booted();
      const restored = await page.evaluate(() => {
        const c = document.querySelector('#game-root canvas[role="application"]');
        return {
          stored: localStorage.getItem('groddle.safeGraphics'),
          safe: c.dataset.safeGraphics,
          w: c.width,
          probe: c.dataset.renderProbe,
          banner: Boolean(document.getElementById('safe-graphics-banner')),
        };
      });
      assert.equal(restored.stored, null);
      assert.equal(restored.safe, '0');
      assert.equal(restored.banner, false);
      assert.equal(restored.w, first.w);
      assert.doesNotMatch(restored.probe, / · safe · /);
      assert.deepEqual(errors, []);
      await ctx.close();
    } finally {
      clearTimeout(kill);
      await close();
      await server.stop();
    }
  });
});
