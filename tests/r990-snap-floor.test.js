/**
 * #990 (a player, a 1660x891 Mac window, Your Tower: "it doesn't seem possible to move the snap frame enough
 * to get the lowest part of whatever place you're in"). Since G1157 the camera stops the canvas's bottom at
 * the scene's bottom, the pack's 132 px reserve included, but a Snap keeps only the location view over that
 * reserve (game.js snapshotView), so looking all the way down the Snap ended 53 px over the feet on a Tower
 * floor, 16 px over them on Otterlane and 7 px under them in the house; and Camera Mode's frame (a fixed
 * 150 px over the window's bottom) ended 41 px under the Snap, so it showed what the Snap left out.
 * Glitch's CameraMan bounded its view at the location's bottom (setCameraCenterLimits 446-462: limit_b =
 * loc.b - loc_vp_h / 2) and snapped that whole view (snap() 492). Now Camera Mode looking down lets the
 * location view reach the scene's bottom (movement.js cameraLookWorldHeight), and the frame ends where the
 * Snap ends (camera-mode-feature frameBottomInset, engine.snapViewRect).
 * Browser part at 1660 x 891 (1.4x), solo, a Tower's ground floor in Modern and in Classic, and Otterlane.
 * Holds the browser lock. Run: node --test tests/r990-snap-floor.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { cameraLookWorldHeight } from '../public/js/movement.js?v=aed0c7e6';
import { frameBottomInset } from '../public/js/features/camera-mode-feature.js?v=b1b24038';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#990 Camera Mode reaches the floor (pure)', () => {
  it('cameraLookWorldHeight lets the view down as far as the look, to the scene bottom and no further', () => {
    // A Tower floor at 1660x891 in Modern: the usual height 567 (the canvas's bottom at the scene's 699).
    assert.equal(cameraLookWorldHeight(567, 699, 0), 567, 'no look: as before (pressing C moves nothing)');
    assert.equal(cameraLookWorldHeight(567, 699, 40), 607, 'as far as the look');
    assert.equal(cameraLookWorldHeight(567, 699, 400), 699, 'the location view stops at the scene bottom');
    assert.equal(cameraLookWorldHeight(567, 699, -200), 567, 'looking up changes nothing');
    assert.equal(cameraLookWorldHeight(972, 900, 400), 972, 'never shorter than the usual');
    assert.equal(cameraLookWorldHeight(660, NaN, 400), 660, 'no scene bottom (a pinned view): as before');
  });

  it('frameBottomInset ends the frame where the Snap ends', () => {
    assert.equal(frameBottomInset({ bottom: 673.2 }, { bottom: 891, height: 891 }), 218);
    assert.equal(frameBottomInset({ bottom: 900 }, { bottom: 891, height: 891 }), 0);
    assert.equal(frameBottomInset(null, { bottom: 891, height: 891 }), null);
  });
});

describe('#990 looking all the way down, the Snap and its frame take in the floor (1660x891)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'r990-snap-floor', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  async function lookDown(query) {
    const ctx = await h.chrome.browser.newContext({ viewport: { width: 1660, height: 891 }, deviceScaleFactor: 1.4 });
    try {
      const page = await ctx.newPage();
      page.setDefaultTimeout(30_000);
      await page.goto(`http://127.0.0.1:${h.server.port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&snapcard=1&${query}`);
      await page.waitForFunction(() => document.querySelector('canvas[data-camera-y]'));
      await page.waitForTimeout(3000);
      for (let i = 0; i < 4; i += 1) {
        await page.keyboard.press('Escape');
        await page.evaluate(() => document.activeElement?.blur?.());
        await page.keyboard.press('c');
        await page.waitForTimeout(400);
        if (await page.evaluate(() => document.querySelector('canvas[data-camera-y]')?.dataset.cameraMode === '1')) break;
        await page.waitForTimeout(1500);
      }
      await page.keyboard.down('ArrowDown');
      await page.waitForTimeout(2600);
      await page.keyboard.up('ArrowDown');
      await page.waitForTimeout(1200);
      return await page.evaluate(() => {
        const c = document.querySelector('canvas[data-camera-y]');
        const d = c.dataset;
        const cr = c.getBoundingClientRect();
        const fr = document.querySelector('.camera-mode-frame').getBoundingClientRect();
        const viewH = Number(d.locationViewportHeight);
        const s = cr.height / (viewH + 132);
        const camY = Number(d.cameraY);
        return { mode: d.cameraMode, feet: camY + Number(d.playerScreenY), snapBottom: camY + viewH, frameBottom: camY + (fr.bottom - cr.top) / s };
      });
    } finally {
      await ctx.close().catch(() => {});
    }
  }

  for (const [name, query, under] of [
    ['a Tower floor, Modern', 'homedemo=home&towerdemo=inside&towerfloors=3', 69],
    ['a Tower floor, Classic', 'homedemo=home&towerdemo=inside&towerfloors=3&ui=classic', 69],
    ['Otterlane, Modern', 'streetdemo=GCR10K3BPJK1U6F', 60],
  ]) {
    it(`${name}: the Snap reaches the scene's bottom under the feet, and the frame ends with it`, { timeout: 60_000 }, async () => {
      const m = await lookDown(query);
      assert.equal(m.mode, '1', 'Camera Mode on');
      // Glitch's Tower floor ended 71 px under the walk line (tower.js 273); the floor's front edge is 43 under it.
      assert.ok(m.snapBottom - m.feet >= under, `the Snap ends ${(m.snapBottom - m.feet).toFixed(1)} px under the feet (want ${under})`);
      assert.ok(Math.abs(m.frameBottom - m.snapBottom) <= 2, `the frame ends at ${m.frameBottom.toFixed(1)}, the Snap at ${m.snapBottom.toFixed(1)}`);
    });
  }
});
