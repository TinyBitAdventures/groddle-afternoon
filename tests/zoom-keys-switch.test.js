/**
 * Zoom keys switch (Austin 2026-11-29, a Live Help request; our invention, inventions
 * zoom-keys-switch): `=` (or `+`), `-` and `0` zoom the world (js/world-zoom.js zoomKeyAction, the
 * 2012 client's own keys) and the Map while it is open. A Settings switch "Zoom keys", on by default,
 * turns them off: then the keys do nothing to the zoom, and the sliders still work.
 *
 * Kept in localStorage['groddle.zoomKeys'] and copied into the character save (js/synced-prefs.js),
 * shown in Modern's Menu Settings (under the Zoom slider's rows) and in Preferences on `,` (both skins).
 * Run: node --test tests/zoom-keys-switch.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import * as zoom from '../public/js/world-zoom.js?v=eb181164';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {
  chromium = null;
}

function memStore(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}

describe('the switch (world-zoom.js)', () => {
  it('on by default, named "Zoom keys", kept in its own slot on the device', () => {
    assert.equal(zoom.ZOOM_KEYS_DEFAULT, true);
    assert.equal(zoom.ZOOM_KEYS_LABEL, 'Zoom keys');
    assert.equal(zoom.ZOOM_KEYS_STORAGE_KEY, 'groddle.zoomKeys');
    assert.ok(zoom.ZOOM_KEYS_SWITCH_HINT && !/—/.test(zoom.ZOOM_KEYS_SWITCH_HINT));
    const store = memStore();
    const s = zoom.createZoomKeys({ storage: store, win: null });
    assert.equal(s.get(), true);
    const heard = [];
    s.onChange((on) => heard.push(on));
    s.set(false);
    s.set(false);
    assert.equal(store.map.get('groddle.zoomKeys'), 'off');
    assert.deepEqual(heard, [false]);
    assert.equal(zoom.createZoomKeys({ storage: store, win: null }).get(), false, 'remembered');
    assert.equal(zoom.createZoomKeys({ storage: memStore({ 'groddle.zoomKeys': 'junk' }), win: null }).get(), true);
  });

  it('off, =, + , - and 0 are no zoom key; on, they are as before', () => {
    for (const key of ['=', '+', '-', '0']) {
      assert.ok(zoom.zoomKeyAction({ key }), `${key} on`);
      assert.ok(zoom.zoomKeyAction({ key }, { on: true }), `${key} on`);
      assert.equal(zoom.zoomKeyAction({ key }, { on: false }), null, `${key} off`);
    }
  });

  it('the line under the sliders says when the keys are off', () => {
    assert.ok(zoom.ZOOM_KEYS_OFF_HINT && !/—/.test(zoom.ZOOM_KEYS_OFF_HINT));
    assert.equal(zoom.zoomKeysHint(true), zoom.ZOOM_KEYS_HINT);
    assert.equal(zoom.zoomKeysHint(false), zoom.ZOOM_KEYS_OFF_HINT);
  });
});

describe('the game reads it, both interfaces show it', () => {
  it('game.js asks the switch before both zoom keys (the world and the open Map)', () => {
    const game = read('public/game.js');
    const calls = game.match(/zoomKeyAction\(e[^)]*\)/g) || [];
    assert.equal(calls.length, 2);
    for (const c of calls) assert.match(c, /on:\s*zoomKeysOn\(\)/);
    assert.match(game, /zoomKeys:\s*zoomKeys\b/, 'the Menu gets the switch');
  });

  it('Modern: the Menu\'s Settings group (topbar.js); both skins: Preferences on `,` (classic-prefs.js)', () => {
    for (const p of ['public/js/ui/topbar.js', 'public/js/classic/classic-prefs.js']) {
      const src = read(p);
      assert.match(src, /ZOOM_KEYS_LABEL/, p);
      assert.match(src, /zoomKeysControl|data-zoom-keys-control/, p);
    }
  });
});

describe('Zoom keys in Chrome at 1440x900', { skip: !chromium && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  let base = '';
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await openBrowser({ label: 'zoom keys switch test', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop?.();
  });
  const shots = join(root, 'shots', 'prefk');

  for (const ui of ['modern', 'classic']) {
    it(`${ui}: off, - and 0 leave the zoom alone and the slider still moves it; on again, - zooms out`, { timeout: 150_000 }, async () => {
      const ctx = await chrome.browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const level = () => page.evaluate(() => localStorage.getItem('groddle.zoom'));
      const press = async (k) => {
        await page.mouse.click(700, 300);
        await page.keyboard.press('Escape');
        await page.keyboard.press(k);
        await page.waitForTimeout(250);
      };
      const setSwitch = async (on) => {
        if (ui === 'modern') {
          // MENU822: Modern's `,` opens the Settings window; Zoom keys is on its Controls tab.
          await page.mouse.click(5, 5);
          await page.keyboard.press(',');
          await page.locator('[data-settings-tab="controls"]').click();
          const box = page.locator('[data-zoom-keys-control="settings"] input');
          if (on) await box.check(); else await box.uncheck();
          if (!on) await page.screenshot({ path: join(shots, `zoom-keys-${ui}-settings.png`) }).catch(() => {});
          await page.locator('#settings-window .settings-done').click();
        } else {
          await page.mouse.click(5, 5);
          await page.keyboard.press(',');
          const box = page.locator('[data-zoom-keys-control="prefs"] input');
          if (on) await box.check(); else await box.uncheck();
          if (!on) await page.screenshot({ path: join(shots, `zoom-keys-${ui}-prefs.png`) }).catch(() => {});
          await page.locator('#prefs-window .prefs-done').click();
        }
      };
      try {
        await page.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&ui=${ui}`);
        await page.waitForFunction(() => window.groddlePack?.grant, null, { timeout: 60_000 });
        await page.waitForTimeout(1500);
        await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (/^(Got it|OK|Close)$/.test(b.textContent.trim()) && b.offsetParent) b.click(); });
        await press('-');
        assert.equal(await level(), '0.9', 'on by default: - zooms out');
        await setSwitch(false);
        assert.equal(await page.evaluate(() => localStorage.getItem('groddle.zoomKeys')), 'off');
        await press('-');
        await press('=');
        await press('0');
        assert.equal(await level(), '0.9', 'off: the keys leave the zoom alone');
        // The slider still works.
        if (ui === 'modern') {
          await page.locator('#more-btn').click();
          await page.locator('#settings-btn').click();
          await page.locator('[data-settings-tab="display"]').click();
          await page.locator('#settings-zoom').fill('40');
          assert.match(await page.locator('[data-zoom-control="settings"] .hud-zoom-keys').textContent(), /off/i);
          await page.keyboard.press('Escape');
        } else {
          await page.mouse.click(5, 5);
          await page.keyboard.press(',');
          await page.locator('#prefs-zoom').fill('40');
          assert.match(await page.locator('#prefs-zoom-keys').textContent(), /off/i);
          await page.locator('#prefs-window .prefs-done').click();
        }
        assert.equal(await level(), '0.4', 'the slider moves the zoom');
        await setSwitch(true);
        await press('-');
        assert.equal(await level(), '0.3', 'on again: - zooms out');
        assert.deepEqual(errors, []);
      } finally {
        await ctx.close();
      }
    });
  }
});
