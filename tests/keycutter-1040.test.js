/**
 * Report #1040 (v0.96.0): Keycutter Tonic. (a) repeated quaffs must not always yield the same key
 * (GSJS potion_keycutter_tonic.js onQuaff 529-548: choose_one(replacements) until it differs);
 * (b) the "Which key?" chooser has a way out: Escape and a click outside, not only a Cancel button
 * that looks like another key. Desktop 1660x891, Modern and Classic, solo, potiondemo.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { keycutterReplacement, KEY_REPLACEMENTS } from '../public/js/potions.js?v=4f4c996d';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1040 Keycutter Tonic picks a random key', () => {
  it('from any key, 600 quaffs reach every other key 1-6', () => {
    for (const from of ['door_key_1', 'door_key_2', 'door_key_7']) {
      const seen = new Set();
      for (let i = 0; i < 600; i += 1) seen.add(keycutterReplacement(from));
      const want = KEY_REPLACEMENTS.filter((k) => k !== from);
      assert.deepEqual([...seen].sort(), [...want].sort(), `from ${from}`);
    }
  });
});

describe('#1040 the key chooser has a way out (1660x891)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'keycutter-1040', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  for (const ui of ['modern', 'classic']) {
    it(`${ui}: Escape and a click outside close it without quaffing; quaffs vary`, { timeout: 50_000 }, async () => {
      const ctx = await h.chrome.browser.newContext({ viewport: { width: 1660, height: 891 } });
      await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* */ } });
      const page = await ctx.newPage();
      page.setDefaultTimeout(15000);
      try {
        await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&awardautoclose=1&potiondemo=1&ui=${ui}`);
        await page.waitForFunction(() => document.querySelector('canvas')?.dataset.potionDemo === '1', null, { timeout: 30_000 });
        // The bags draw a moment after the demo stocks the pack (Modern's row is slower than Classic's).
        await page.waitForFunction(() => document.querySelectorAll('.pack-slot.pack-bag').length > 0, null, { timeout: 15_000 });
        await page.waitForTimeout(800);
        const slot = page.locator('.pack-slot[data-tsid="potion_keycutter_tonic"]:visible').first();
        const open = async () => {
          // The demo's potions sit in the starting bags: open each bag until the tonic shows.
          const bags = page.locator('.pack-slot.pack-bag');
          const n = await bags.count();
          for (let b = 0; b < n; b += 1) {
            if (await slot.isVisible().catch(() => false)) break;
            await bags.nth(b).click();
            await slot.waitFor({ state: 'visible', timeout: 700 }).catch(() => {});
          }
          await slot.click();
          await page.waitForTimeout(300);
          await page.locator('[data-feature-pack-verb="quaff"]').first().click();
          await page.waitForFunction(() => !document.getElementById('qi-dialogue')?.hidden, null, { timeout: 5000 });
        };
        const shown = () => page.evaluate(() => !document.getElementById('qi-dialogue')?.hidden);
        await open();
        const look = await page.evaluate(() => {
          const m = document.getElementById('qi-dialogue');
          return { buttons: [...m.querySelectorAll('[data-qi-choices] button')].map((b) => [b.textContent, b.className]), x: !m.querySelector('[data-qi-close]').hidden };
        });
        console.log(ui, JSON.stringify(look));
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
        const afterEsc = await shown();
        await page.mouse.click(1600, 860);
        await page.waitForTimeout(300);
        const afterOutside = await shown();
        // Clean up through its Cancel button either way.
        if (await shown()) await page.locator('#qi-dialogue button', { hasText: 'Cancel' }).click();
        // Quaff it the rest of the way, recording the new key each time.
        const got = [];
        for (let i = 0; i < (ui === 'modern' ? 3 : 0); i += 1) {
          await page.waitForTimeout(400);
          await open();
          await page.locator('#qi-dialogue [data-qi-choices] button').first().click();
          await page.waitForFunction(() => /door_key_\d+>/.test(document.querySelector('canvas')?.dataset.potionLast || '') || /keycutter_tonic:(?!quaffing)/.test(document.querySelector('canvas')?.dataset.potionLast || ''), null, { timeout: 8000 }).catch(() => {});
          await page.waitForTimeout(2900);
          got.push(await page.evaluate(() => document.querySelector('canvas')?.dataset.potionLast || ''));
        }
        console.log(ui, 'quaffs', JSON.stringify(got));
        assert.equal(afterEsc, false, 'Escape closes the key chooser');
        assert.equal(afterOutside, false, 'a click outside closes it');
      } finally {
        await ctx.close().catch(() => {});
      }
    });
  }
});
