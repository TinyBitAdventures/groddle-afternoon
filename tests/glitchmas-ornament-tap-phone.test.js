/**
 * Glitchmas Tree ornaments on a phone (chat 12-19, Amythien: "Apparently you can't see ornaments in the
 * mobile version"). A mouse names an ornament on hover; a finger has no hover, and its tap went to
 * game.js's worldPress, which picked the whole tree and opened its menu over the name (and PIXI's
 * pointerout on the finger's lift hid the name at once). A finger's tap on a named ornament now shows
 * whose it is and takes the tap (glitchmas-tree-feature worldTap); a tap on the tree off the ornaments
 * still opens its menu. Browser part at 411 x 810, touch, Chrome. Holds the browser lock.
 * Run: node --test tests/glitchmas-ornament-tap-phone.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { glitchmasTreeFeature } from '../public/js/features/glitchmas-tree-feature.js?v=530d833b';

const root = join(import.meta.dirname, '..');
let pw = null;
try { await import('../tools/qa/playwright-env.mjs'); pw = await import('playwright'); } catch { /* no Playwright */ }

describe('the tree takes only a finger\'s tap on an ornament', () => {
  it('a mouse, or no tree on the street, leaves the press to the street', () => {
    assert.equal(glitchmasTreeFeature.worldTap({ x: 10, y: 10, pointerType: 'mouse' }, {}), null);
    assert.equal(glitchmasTreeFeature.worldTap({ x: 10, y: 10, pointerType: 'touch' }, {}), null);
  });
});

describe('a phone\'s tap on a Glitchmas ornament names it', { skip: !pw && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { startServer } = await import(join(root, 'tools/qa/serve.mjs'));
    h.server = await startServer({ root: join(root, 'public') });
    h.openBrowser = (await import(join(root, 'tools/qa/browser.mjs'))).openBrowser;
  });
  after(async () => { await h.server?.stop(); });

  it('an ornament shows its name, no menu; the tree off the ornaments opens its menu', { timeout: 240_000 }, async () => {
    const b = await h.openBrowser({ label: 'glitchmas ornament tap', waitMs: 30 * 60_000 });
    const taps = [];
    let tree = null;
    try {
      const [W, H] = [411, 810];
      const ctx = await b.browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      await ctx.addInitScript(() => localStorage.setItem('groddle-play-device', 'qa-game'));
      const page = await ctx.newPage();
      page.setDefaultTimeout(20000);
      await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&ui=modern&streetdemo=GLI3272LOTD1B1F&seasondate=2026-12-13&glitchmastree=lit&streetx=1200`);
      await page.waitForFunction(() => globalThis.groddleTree?.state?.().view, null, { timeout: 60_000 });
      await page.waitForTimeout(2500);
      await page.evaluate(() => globalThis.groddleTree.hung(Array.from({ length: 11 }, (_, i) => ({ id: i + 1, name: `Helper${i + 1}`, v: i % 4, spot: i }))));
      await page.waitForTimeout(1500);
      for (let k = 0; k < 3; k++) {
        const open = await page.evaluate(() => [...document.querySelectorAll('.glitch-modal, [role=dialog]')].some((e) => e.getClientRects().length));
        if (!open) break;
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
      }
      const menuText = () => page.evaluate(() => { const m = document.getElementById('verb-menu'); return m && !m.hidden && m.getClientRects().length ? (m.textContent || '').trim() : ''; });
      const tag = () => page.evaluate(() => document.querySelector('canvas')?.dataset?.xmasTag || '');
      const pts = await page.evaluate(() => Array.from({ length: 11 }, (_, i) => globalThis.groddleTree.point(i, 'hung')));
      for (const p of pts.filter((q) => q && q.cx > 10 && q.cx < W - 10 && q.cy > 60 && q.cy < H - 200).slice(0, 4)) {
        await page.touchscreen.tap(p.cx, p.cy);
        await page.waitForTimeout(300);
        taps.push({ at: [Math.round(p.cx), Math.round(p.cy)], tag: await tag(), menu: await menuText() });
        if (taps.at(-1).menu) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); }
      }
      // The tree below its lowest ornament: the pine itself, its menu as before.
      const low = pts.filter(Boolean).sort((a, c) => c.cy - a.cy)[0];
      await page.waitForTimeout(2600);
      await page.touchscreen.tap(low.cx, low.cy + 70);
      await page.waitForTimeout(400);
      tree = { at: [Math.round(low.cx), Math.round(low.cy + 70)], tag: await tag(), menu: await menuText() };
      await ctx.close();
    } finally { await b.close(); }
    assert.ok(taps.length >= 3, `ornaments in view ${JSON.stringify(taps)}`);
    for (const t of taps) {
      assert.match(t.tag, /'s ornament$|the top helper$/, `named ${JSON.stringify(t)}`);
      assert.equal(t.menu, '', `no menu over the name ${JSON.stringify(t)}`);
    }
    assert.notEqual(tree.menu, '', `the tree's menu still opens ${JSON.stringify(tree)}`);
  });
});
