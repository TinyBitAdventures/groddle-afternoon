/**
 * Lite graphics (2026-12-06, Austin's call on #1000; inventions lite-graphics-setting): the phones' lite memory mode
 * (G663, js/lite-memory.js) as a setting on any device, one switch Off / On / Auto. Auto (the default) keeps the
 * phone gate: on for a phone, off for a computer. It changes what the game keeps in memory, never what happens in
 * it, and applies at once (game.js LITE_MEMORY is read at each sheet load and street trip). A device choice
 * (localStorage['groddle.liteGraphics'], never in a save), in Modern's Settings (Display) and Classic's
 * Preferences on `,`. `?lite=1` and `?lite=0` still win for QA.
 *
 * Browser part (1440x900, solo, each interface under 55 s with the browser lock): choose On, the canvas says lite,
 * a reload keeps it, Off turns it off.
 * Run: node --test tests/lite-graphics-setting.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as lite from '../public/js/lite-memory.js?v=418fd540';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
let pw = null;
try { await import('../tools/qa/playwright-env.mjs'); pw = await import('playwright'); } catch { /* no Playwright */ }

function memStore(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}

describe('Lite graphics: one switch, Off / On / Auto', () => {
  it('Auto by default, kept on the device, its words plain and dash-free', () => {
    assert.equal(lite.LITE_GRAPHICS_DEFAULT, 'auto');
    assert.equal(lite.LITE_GRAPHICS_LABEL, 'Lite graphics');
    assert.equal(lite.LITE_GRAPHICS_STORAGE_KEY, 'groddle.liteGraphics');
    assert.deepEqual(lite.LITE_GRAPHICS_CHOICES.map((c) => c.label), ['Off', 'On', 'Auto']);
    assert.doesNotMatch(lite.LITE_GRAPHICS_HINT, /[—–]/);
    assert.match(lite.LITE_GRAPHICS_HINT, /less memory/);
    assert.match(lite.LITE_GRAPHICS_HINT, /Play is the same/);
    const store = memStore();
    const s = lite.createLiteGraphics({ storage: store, win: null });
    assert.equal(s.get(), 'auto');
    const heard = [];
    s.onChange((v) => heard.push(v));
    s.set('on');
    s.set('on');
    s.set('nonsense');
    assert.equal(store.map.get('groddle.liteGraphics'), 'auto');
    assert.deepEqual(heard, ['on', 'auto']);
    s.set('off');
    assert.equal(lite.createLiteGraphics({ storage: store, win: null }).get(), 'off', 'remembered');
    assert.equal(lite.createLiteGraphics({ storage: memStore({ 'groddle.liteGraphics': 'junk' }), win: null }).get(), 'auto');
    const refused = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
    assert.equal(lite.createLiteGraphics({ storage: refused, win: null }).set('on'), 'on', 'a private window just does not remember');
  });

  it('Auto is the phone gate; On and Off on any device; ?lite= still wins', () => {
    assert.equal(lite.liteMemory({ phone: true, pref: 'auto' }), true);
    assert.equal(lite.liteMemory({ phone: false, pref: 'auto' }), false);
    assert.equal(lite.liteMemory({ phone: false, pref: 'on' }), true, 'a computer can ask for it');
    assert.equal(lite.liteMemory({ phone: true, pref: 'off' }), false, 'a phone can turn it off');
    assert.equal(lite.liteMemory({ phone: false, pref: 'off', param: '1' }), true);
    assert.equal(lite.liteMemory({ phone: true, pref: 'on', param: '0' }), false);
    assert.equal(lite.liteMemory({ phone: true }), true, 'no setting: as before');
  });

  it('it touches memory only: game.js reads LITE_MEMORY at sheet loads, street trips, the wake and the music cache', () => {
    const game = read('public/game.js');
    const uses = (game.match(/\bLITE_MEMORY\b/g) || []).length;
    // Declaration, its two sets, the canvas line twice, setLazySheets twice, the wake twice, music keep,
    // lazy sheets, the street's ask, liteScale, freeLeftStreet and the QA stats: nothing in play.
    assert.ok(uses <= 16, `${uses} uses`);
    for (const line of game.split('\n').filter((l) => /\bLITE_MEMORY\b/.test(l))) {
      assert.doesNotMatch(line, /energy|mood|currants|xp|quoin|verb|quest|reward|speed|jump/i, line.trim());
    }
  });

  it('both interfaces show it: Modern Settings (Display) and Classic Preferences', () => {
    const modern = read('public/js/ui/settings-window.js');
    assert.match(modern, /liteGraphics: LITE_GRAPHICS_SHORT_HINT,/);
    assert.ok(lite.LITE_GRAPHICS_SHORT_HINT.length <= 60, 'Modern keeps one short line (#822)');
    assert.match(modern, /data: \{ liteGraphicsControl: 'settings' \}/);
    const classic = read('public/js/classic/classic-prefs.js');
    assert.match(classic, /'data-lite-graphics-control': 'prefs'/);
    assert.match(classic, /onLiteGraphicsChange\(sync\);/);
  });
});

describe('Lite graphics in Chrome at 1440x900', { skip: !pw && 'no Playwright' }, () => {
  for (const ui of ['modern', 'classic']) {
    it(`${ui}: On turns lite on, a reload keeps it, Off turns it off`, { timeout: 15 * 60_000 }, async () => {
      const { openBrowser } = await import('../tools/qa/browser.mjs');
      const { startServer } = await import('../tools/qa/serve.mjs');
      const server = await startServer({ root: join(root, 'public'), port: 0 });
      const { browser, close } = await openBrowser({ label: `lite graphics ${ui}`, waitMs: 14 * 60_000 });
      const kill = setTimeout(() => close(), 55_000);
      try {
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        const url = `http://127.0.0.1:${server.port}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&ui=${ui}`;
        const booted = () => page.waitForFunction(() => document.querySelector('canvas')?.dataset.liteMemory && window.groddleQA?.snapshot, null, { timeout: 30_000 });
        const lit = () => page.evaluate(() => document.querySelector('canvas').dataset.liteMemory);
        const choose = async (value) => {
          await page.mouse.click(5, 5);
          await page.keyboard.press(',');
          if (ui === 'modern') {
            await page.locator('[data-settings-tab="display"]').click();
            await page.locator(`[data-lite-graphics-control="settings"] button[data-value="${value}"]`).click();
            if (value === 'on') await page.locator('#settings-window').screenshot({ path: join(root, 'shots', 'gpu1206', `lite-graphics-${ui}.png`) }).catch(() => {});
            await page.locator('#settings-window .settings-done').click();
          } else {
            await page.locator(`[data-prefs-lite-graphics="${value}"] input`).check();
            if (value === 'on') await page.locator('#prefs-window').screenshot({ path: join(root, 'shots', 'gpu1206', `lite-graphics-${ui}.png`) }).catch(() => {});
            await page.locator('#prefs-window .prefs-done').click();
          }
        };
        await page.goto(`${url}&resetgame=1`);
        await booted();
        await page.waitForTimeout(1200);
        assert.equal(await lit(), '0', 'Auto on a computer: off');
        await choose('on');
        assert.equal(await page.evaluate(() => localStorage.getItem('groddle.liteGraphics')), 'on');
        assert.equal(await lit(), '1', 'at once');
        await page.goto(url);
        await booted();
        assert.equal(await lit(), '1', 'kept after a reload');
        await page.waitForTimeout(1200);
        await choose('off');
        assert.equal(await lit(), '0');
        assert.deepEqual(errors, []);
      } finally {
        clearTimeout(kill);
        await close();
        await server.stop();
      }
    });
  }
});
