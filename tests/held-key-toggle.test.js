/**
 * HELDKEY (Austin 2026-12-01): "pressing and holding 'M' flickers the map on and off continuously". On
 * v0.87.0 every auto-repeat of a held window key toggled the window again (12 keydowns of a held M: the
 * Map shut and opened 11 times). Glitch listened for the first press only on those keys (KeyBeacon
 * KEY_DOWN_, TSMainView.as startListeningtoKeys 637-661); only moving kept KEY_DOWN_REPEAT_.
 * js/key-repeat.js drops a held key's repeats ahead of every key handler, except where a repeat is
 * wanted (walking, Space, zoom, list keys, fields, Ctrl/Cmd/Alt shortcuts).
 *
 * Always: the pure rule. With Playwright: Chrome at 1352x802, Modern and Classic: a held M opens the Map
 * once and leaves it open, a held Q the Quests, and arrow repeats still reach the page.
 * Run: node --test tests/held-key-toggle.test.js
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const load = (p) => (existsSync(join(root, p)) ? import(pathToFileURL(join(root, p)).href) : Promise.resolve(null));

describe('HELDKEY: a held key\'s repeats never toggle a window (js/key-repeat.js)', () => {
  it('drops repeats of window keys, keeps walking, Space, zoom, list keys, fields and shortcuts', async () => {
    const m = await load('public/js/key-repeat.js');
    assert.ok(m, 'js/key-repeat.js exists');
    const rep = (key, o = {}) => ({ key, repeat: true, target: { matches: () => false }, ...o });
    for (const k of ['m', 'M', 'q', 'n', 'g', 'i', 'l', 'x', 'f', '`', 'Escape', 'Enter', 'e', '5']) assert.equal(m.dropKeyRepeat(rep(k)), true, k);
    for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's', ' ', '=', '-', 'PageDown', 'Home']) assert.equal(m.dropKeyRepeat(rep(k)), false, k);
    assert.equal(m.dropKeyRepeat({ key: 'm', repeat: false }), false, 'the first press goes through');
    assert.equal(m.dropKeyRepeat(rep('m', { target: { matches: (s) => s.includes('input') } })), false, 'typing repeats in a field');
    assert.equal(m.dropKeyRepeat(rep('m', { ctrlKey: true })), false);
    // First import in game.js, so it is ahead of every key handler.
    assert.match(read('public/game.js').split('\n').slice(0, 8).join('\n'), /import '\.\/js\/key-repeat\.js[^']*';/);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('in Chrome at 1352x802: held window keys open once', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'held-key-toggle test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  for (const ui of ['modern', 'classic']) {
    it(`${ui}: a held M opens the Map once and leaves it open; Q likewise; arrows repeat`, { timeout: 120_000 }, async () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      const ctx = await chrome.browser.newContext({ viewport: { width: 1352, height: 802 } });
      const tab = await ctx.newPage();
      const errors = [];
      tab.on('pageerror', (e) => errors.push(e.message));
      // A held M opens the Map once and leaves it open; Q the same for Quests.
      await tab.goto(`${base}/play/?autostart=1&questoffer=off&resetgame=1&ui=${ui}`);
      await tab.waitForFunction(() => window.groddleQA?.snapshot && document.getElementById('overlay')?.classList.contains('hidden') && !document.body.classList.contains('is-booting'), null, { timeout: 60_000 });
      await tab.waitForTimeout(2500);
      await tab.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
      const mapOpen = () => tab.evaluate(() => { const m = document.getElementById('map-panel'); return Boolean(m && !m.hidden && m.getClientRects().length); });
      await tab.evaluate(() => { window.__mapFlips = 0; let was = false; new MutationObserver(() => { const m = document.getElementById('map-panel'); const now = !m.hidden; if (now !== was) window.__mapFlips += 1; was = now; }).observe(document.getElementById('map-panel'), { attributes: true }); });
      for (let i = 0; i < 12; i++) { await tab.keyboard.down('m'); await tab.waitForTimeout(30); }
      await tab.keyboard.up('m');
      await tab.waitForTimeout(300);
      assert.equal(await mapOpen(), true, 'the Map stays open while M is held');
      assert.equal(await tab.evaluate(() => window.__mapFlips), 1, 'opened once, never shut and opened again');
      await tab.keyboard.press('m');
      await tab.waitForTimeout(300);
      assert.equal(await mapOpen(), false, 'a fresh M press closes it');

      const questOpen = () => tab.evaluate(() => { const q = document.getElementById('quest-panel'); return Boolean(q && !q.hidden && q.getClientRects().length); });
      for (let i = 0; i < 10; i++) { await tab.keyboard.down('q'); await tab.waitForTimeout(30); }
      await tab.keyboard.up('q');
      await tab.waitForTimeout(300);
      assert.equal(await questOpen(), true, 'Quests stay open while Q is held');
      await tab.keyboard.press('Escape');
      await tab.waitForTimeout(300);

      // Arrows still repeat (a listener after the game's sees the repeats).
      await tab.evaluate(() => { window.__arrowRepeats = 0; document.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' && e.repeat) window.__arrowRepeats += 1; }); });
      for (let i = 0; i < 6; i++) { await tab.keyboard.down('ArrowLeft'); await tab.waitForTimeout(20); }
      await tab.keyboard.up('ArrowLeft');
      assert.ok(await tab.evaluate(() => window.__arrowRepeats) >= 4, 'arrow repeats reach the page');

      await ctx.close();
      assert.deepEqual(errors, []);
    });
  }
});
