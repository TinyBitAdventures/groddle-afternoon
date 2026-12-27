/**
 * #1905, I858 (Austin 2026-12-26 "Add the line"): a missing ingredient only a machine makes says what to feed the machine
 * for the ones you are short of, scaled by the count, with its fuel. Glitch named the machine alone.
 * Run: node --test tests/machine-needs-1905.test.js (the window part holds the browser lock)
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { join } from 'node:path';

import { machineNeeds } from '../public/js/make-ingredients.js?v=8b7cef5e';

const root = join(import.meta.dirname, '..');
let hasPlaywright = true;
try { await import('../tools/qa/playwright-env.mjs'); await import('playwright'); } catch { hasPlaywright = false; }

describe('what a machine takes', () => {
  const bar = { tool: 'metalmaker', toolWear: 6, inputs: [{ classTsid: 'copper', qty: 2 }, { classTsid: 'tin', qty: 3 }], outputs: [{ classTsid: 'metal_post', qty: 1 }] };
  it('for the ones still short, never for none', () => {
    assert.deepEqual(machineNeeds(bar, 'metal_post', 3), { more: 3, times: 3, inputs: [{ classTsid: 'copper', qty: 6 }, { classTsid: 'tin', qty: 9 }] });
    assert.equal(machineNeeds(bar, 'metal_post', 0), null);
    assert.equal(machineNeeds(null, 'metal_post', 2), null);
  });
  it('a recipe that gives several is run as often as it takes', () => {
    const two = { ...bar, outputs: [{ classTsid: 'metal_post', qty: 2 }] };
    assert.deepEqual(machineNeeds(two, 'metal_post', 3).inputs.map((i) => i.qty), [4, 6]);
  });
});

describe('the Make window', { skip: !hasPlaywright && 'no Playwright' }, () => {
  it('a Small Cabinet short of Wood Posts and Boards says what the Woodworker takes for the missing ones', { timeout: 31 * 60_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const b = await openBrowser({ label: 'machine-needs-1905', waitMs: 30 * 60_000 });
    try {
      const ctx = await b.browser.newContext({ viewport: { width: 430, height: 873 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await ctx.addInitScript(() => localStorage.setItem('groddle-play-device', 'qa-game'));
      const p = await ctx.newPage();
      await p.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&seasonnotice=off&awardautoclose=1`);
      await p.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden') && window.groddlePack?.grant, null, { timeout: 60_000 });
      await p.evaluate(() => { window.groddlePack.grant('construction_tool', 1); window.groddlePack.grant('board', 3); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true })); });
      await p.waitForSelector('#make-panel:not([hidden]) #make-search', { timeout: 10_000 });
      await p.fill('#make-search', 'Small Cabinet');
      await p.getByText(/you haven't learned yet/).click();
      await p.click('#make-list [data-make-recipe="bag_furniture_smallcabinet"]', { timeout: 10_000 });
      await p.waitForSelector('#make-panel [data-make-machine-needs="wood_post"]', { timeout: 10_000 });
      const line = (c) => p.textContent(`#make-panel [data-make-machine-needs="${c}"]`);
      if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/machine-needs.png` });
      assert.equal(await line('wood_post'), 'For 2 more: 8 Boards (you have 3), 4 fuel');
      assert.equal(await line('board'), 'For 7 more: 28 Planks, 7 fuel', 'the three you have are off it');
    } finally { await b.close(); await server.stop?.(); }
  });
});
