/**
 * #1901 (phone 384 x 741): "Tap Conch" stood over the Conch and read as a button, but a finger on the
 * words walked there. The label is a tap target now (Act's press), and the quest's last step, "Find the
 * Conch.", stays up until the Conch is taken.
 * #1900: the Butler's Give opened with the first answer focused, so a number could not just be typed.
 * The shared item picker takes the keyboard itself as its window opens (js/ui/item-picker.js open()).
 * Holds the browser lock. Run: node --test tests/label-tap-and-give-count.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

import { tipTapped } from '../public/js/world-tip.js?v=97fdfaf4';
import { touchPrompt } from '../public/js/touch-controls.js?v=d0066540';

const root = join(import.meta.dirname, '..');
let hasPlaywright = true;
try { await import('../tools/qa/playwright-env.mjs'); await import('playwright'); } catch { hasPlaywright = false; }

describe('#1901 the label as a tap target (pure)', () => {
  it('a finger on the label or a few px round it, never with no label', () => {
    const r = { left: 100, top: 50, right: 180, bottom: 72 };
    assert.equal(tipTapped(r, 140, 60), true);
    assert.equal(tipTapped(r, 95, 47), true);
    assert.equal(tipTapped(r, 140, 90), false);
    assert.equal(tipTapped(null, 140, 60), false);
  });
  it('only a label Act would take: a ladder is still a tap on the ladder, a bare name nothing', () => {
    assert.equal(touchPrompt({ key: 'Enter', label: 'Conch' }).enter, true);
    assert.equal(touchPrompt({ key: '↑', label: 'climb' }).enter, undefined);
    assert.equal(touchPrompt({ key: '', label: 'Conch' }).enter, undefined);
  });
});

describe('in the game', { skip: !hasPlaywright && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'label-tap-and-give-count', waitMs: 30 * 60_000 });
    h.base = `http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&ui=modern&seasonnotice=off&awardautoclose=1`;
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop?.();
  });

  it('#1901 a tap on "Tap Conch" opens its menu, and the step stays up', { timeout: 150_000 }, async () => {
    const ctx = await h.chrome.browser.newContext({ viewport: { width: 384, height: 741 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => localStorage.setItem('groddle-play-device', 'qa-game'));
    const p = await ctx.newPage();
    try {
      await p.goto(`${h.base}&questdemo=last_pilgrimage_of_esquibeth&esqstage=waterfall_04_wider`);
      const data = (k) => p.evaluate((x) => document.querySelector('canvas').dataset[x] || '', k);
      await p.waitForFunction(() => document.querySelector('canvas')?.dataset.esqPhase, null, { timeout: 60_000 });
      for (let i = 0; i < 60 && (await data('esqPhase')) !== 'seek'; i++) { await p.touchscreen.tap(190, 330); await p.waitForTimeout(1000); }
      assert.equal(await data('esqPhase'), 'seek');
      await p.keyboard.down('ArrowRight');
      await p.waitForFunction(() => Number(document.querySelector('canvas').dataset.playerX) >= 1600, null, { timeout: 40_000, polling: 40 });
      await p.keyboard.up('ArrowRight');
      await p.waitForFunction(() => /Conch$/.test(document.getElementById('world-tip')?.dataset.shown || ''), null, { timeout: 20_000 });
      await p.waitForTimeout(12_000);
      const caption = await p.evaluate(() => [...document.querySelectorAll('[class*="caption"]')].filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map((e) => e.textContent.trim()).join('|'));
      assert.match(caption, /Find the Conch/, 'the step is still on screen');
      if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/conch.png` });
      const box = await p.evaluate(() => { const r = document.getElementById('world-tip').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      const x0 = Number(await data('playerX'));
      await p.touchscreen.tap(...box);
      await p.waitForFunction(() => { const m = document.getElementById('verb-menu'); return m && !m.hidden && /pick up/i.test(m.textContent); }, null, { timeout: 5000 });
      assert.ok(Math.abs(Number(await data('playerX')) - x0) < 5, 'nobody walked');
      if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/conch-menu.png` });
    } finally { await ctx.close().catch(() => {}); }
  });

  it('#1900 the Butler\'s Give opens on How many, its number selected', { timeout: 120_000 }, async () => {
    const ctx = await h.chrome.browser.newContext({ viewport: { width: 1352, height: 802 } });
    const p = await ctx.newPage();
    try {
      await p.goto(`${h.base}&homedemo=home&butlerdemo=1`);
      await p.waitForFunction(() => document.querySelector('canvas')?.dataset.butlerX, null, { timeout: 60_000 });
      await p.waitForTimeout(4000);
      // To the Butler, then its menu's Give, all on the keyboard.
      const gap = () => p.evaluate(() => { const d = document.querySelector('canvas').dataset; return Number(d.butlerX) - Number(d.playerX); });
      const g0 = await gap();
      const key = g0 > 0 ? 'ArrowRight' : 'ArrowLeft';
      if (Math.abs(g0) > 40) {
        await p.keyboard.down(key);
        for (let i = 0; i < 400 && Math.abs(await gap()) > 40; i++) await p.waitForTimeout(25);
        await p.keyboard.up(key);
      }
      await p.keyboard.press('Enter');
      await p.waitForTimeout(700);
      if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/butler-menu.png` });
      if (await p.getByText('Choose the thing you want to interact with').isVisible()) { await p.keyboard.press('Enter'); await p.waitForTimeout(700); }
      await p.locator('#verb-menu button').filter({ hasText: /^\d?\s*give$/i }).first().click({ timeout: 5000 });
      await p.waitForSelector('#butler-dialog [data-butler-count]', { timeout: 10_000 });
      await p.waitForTimeout(500);
      const at = () => p.evaluate(() => { const a = document.activeElement; return { count: a?.hasAttribute('data-butler-count') || false, value: a?.value ?? a?.textContent, sel: a?.value != null ? a.selectionEnd - a.selectionStart : 0 }; });
      const open = await at();
      if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/give.png` });
      assert.equal(open.count, true, JSON.stringify(open));
      assert.equal(open.sel, open.value.length, 'its number is selected');
      await p.keyboard.type('2');
      assert.equal((await at()).value, '2', 'a typed number replaces it');
    } finally { await ctx.close().catch(() => {}); }
  });
});
