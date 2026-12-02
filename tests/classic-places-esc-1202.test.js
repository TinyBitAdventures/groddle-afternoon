/**
 * Review of v0.90 (lane polish1202): in Classic the new "Your places" picker (X then Shift+H at home,
 * with a house and an apartment) took two presses of Esc to close; Modern one. The picker was not the
 * cause: the Homesteader award (or any award, new-day or shrine screen, js/screen-fx.js screenInput)
 * was still up, and Classic's hub listener (js/classic/classic-hub.js, added on load, ahead of the
 * screen's own key listener) opened the hub over it on X, so Shift+H put the Home window under the
 * screen: the first Esc closed the screen, the second the window. Modern's X waits behind the screen.
 * Now the Classic hub does not open while a screen holds the keys (screenHoldsKeys), as Modern; with
 * the screen gone, X Shift+H opens the picker and one Esc closes it, and Esc still closes the hub.
 *
 * Browser part at 1280 x 800, Classic, solo: a home and an apartment (homedemo=home&homeapt=1) with the
 * Homesteader award left up (awardautoclose=0). Holds the browser lock.
 * Run: node --test tests/classic-places-esc-1202.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { screenHoldsKeys } from '../public/js/classic/classic-hub.js?v=012d72ac';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('Classic hub waits behind a screen that holds the keys', () => {
  it('screenHoldsKeys: a screen from its fade-in to its release (waiting, ready, closing), not once closed', () => {
    const doc = (state) => ({ querySelector: (sel) => (state && sel.includes(`"${state}"`) ? {} : null) });
    for (const s of ['waiting', 'ready', 'closing']) assert.equal(screenHoldsKeys(doc(s)), true, s);
    assert.equal(screenHoldsKeys(doc('closed')), false);
    assert.equal(screenHoldsKeys(doc('')), false);
    assert.equal(screenHoldsKeys(null), false);
  });
});

describe('Classic: X Shift+H, then one Esc (1280x800)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'classic-places-esc-1202', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    await h.ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    h.page = await h.ctx.newPage();
    h.page.setDefaultTimeout(15000);
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  const state = () => h.page.evaluate(() => ({
    hub: Boolean(window.groddleClassicHub?.isOpen?.()),
    picker: !document.getElementById('home-panel')?.hidden,
    places: document.querySelectorAll('#home-body [data-home-place]').length,
    screen: Boolean(document.querySelector('[data-award-input="waiting"], [data-award-input="ready"], [data-award-input="closing"]')),
  }));

  it('with the award up X opens no hub and Shift+H no window; once it is gone one Esc closes the picker, and Esc still closes the hub', { timeout: 150_000 }, async () => {
    const page = h.page;
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&hstip=0&resetgame=1&ui=classic&homedemo=home&homeapt=1&awardautoclose=0`);
    await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
    await page.waitForFunction(() => window.groddleQA?.snapshot?.()?.street?.tsid, null, { timeout: 30_000 });
    await page.waitForFunction(() => document.querySelector('[data-award-input="ready"]'), null, { timeout: 20_000 });
    await page.keyboard.press('x');
    await page.waitForTimeout(400);
    let s = await state();
    assert.equal(s.screen, true, 'the Homesteader award is up');
    assert.equal(s.hub, false, 'X waits behind the screen, as in Modern');
    await page.keyboard.press('Shift+H');
    await page.waitForTimeout(600);
    assert.equal((await state()).picker, false, 'no Home window under the screen');
    for (let i = 0; i < 6 && (await state()).screen; i++) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(900);
    }
    s = await state();
    assert.equal(s.screen, false, 'Esc closed the screen(s)');
    assert.equal(s.picker, false);
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press('x');
    await page.waitForFunction(() => window.groddleClassicHub?.isOpen?.(), null, { timeout: 5000 });
    await page.keyboard.press('Shift+H');
    await page.waitForFunction(() => !document.getElementById('home-panel')?.hidden, null, { timeout: 5000 });
    await page.waitForTimeout(500);
    s = await state();
    assert.equal(s.places, 2, 'the places picker');
    assert.equal(s.hub, false);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    assert.equal((await state()).picker, false, 'one Esc closes it in Classic');
    // Esc elsewhere: the hub.
    await page.keyboard.press('x');
    await page.waitForFunction(() => window.groddleClassicHub?.isOpen?.(), null, { timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    assert.equal((await state()).hub, false, 'Esc closes the hub');
  });
});
