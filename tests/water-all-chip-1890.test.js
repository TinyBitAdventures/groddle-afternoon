/**
 * #1890: with a mouse, Water all was the bed's own menu row, reached through its name (40 px, under the Enter
 * hint once a plot is lit) or a thin strip under its front row, so clicks watered one plot. A bed with several dry
 * plots now carries a Water all button over its name (js/ui/water-all-button.js mountWaterAllChip).
 * Run: node --test tests/water-all-chip-1890.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { WATER_ALL_CHIP_MIN, mountWaterAllChip, waterAllChipPlace } from '../public/js/ui/water-all-button.js?v=4f082f4c';

const PUB = join(import.meta.dirname, '../public');
const game = readFileSync(join(PUB, 'game.js'), 'utf8');

describe('#1890: the button over a bed\'s name', () => {
  it('goes while you choose a thing or a food, and the hover label steps aside, with the chooser still under the phone Act button', () => {
    const wanted = game.slice(game.indexOf('function waterAllChipWanted('), game.indexOf('function syncWaterAllChip('));
    assert.match(wanted, /enterChooser\?\.isOpen\(\) \|\| isFeedPickerOpen\(\)/);
    const css = readFileSync(join(PUB, 'style.css'), 'utf8');
    assert.match(css, /#game-root:has\(#enter-chooser:not\(\[hidden\]\)\) \.world-tip \{ visibility: hidden; \}/);
    assert.match(css, /\n\.enter-chooser \{\s*z-index: calc\(var\(--z-hud\) \+ 15\);/);
    assert.match(css, /#game-root:has\(#enter-chooser:not\(\[hidden\]\)\) \.touch-controls \{ z-index: calc\(var\(--z-hud\) \+ 16\); \}/);
  });

  const size = { w: 116, h: 34 };
  const room = { w: 1528, top: 52, left: 8, right: 316 };
  it('centred over the name, clear of the Social drawer, the top bar and the street map', () => {
    assert.deepEqual(waterAllChipPlace({ name: { x: 766, top: 300 }, size, room }), { x: 708, y: 258 });
    assert.equal(waterAllChipPlace({ name: { x: 1500, top: 300 }, size, room }).x, 1528 - 316 - 116);
    assert.equal(waterAllChipPlace({ name: { x: 0, top: 300 }, size, room }).x, 8);
    assert.equal(waterAllChipPlace({ name: { x: 766, top: 60 }, size, room }).y, 52);
    const clear = { left: 1016, right: 1216, top: 52, bottom: 88 };
    assert.equal(waterAllChipPlace({ name: { x: 1080, top: 125 }, size, room, clear }).y, 92, 'under the street map');
    assert.equal(waterAllChipPlace({ name: { x: 766, top: 125 }, size, room, clear }).y, 83, 'beside it, nothing moves');
  });

  it('says how many plots and what they cost, stays put while a verb runs, and goes at 0', () => {
    const el = () => ({ dataset: {}, attrs: {}, on: {}, kids: [], hidden: false, style: {}, textContent: '', classList: { toggle(c, v) { this[c] = v; } }, append(...k) { this.kids.push(...k); }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this.on[t] = f; }, offsetWidth: 116, offsetHeight: 34 });
    const seen = [];
    let pressed = 0;
    const chip = mountWaterAllChip({ createElement: el }, { root: el(), onPress: () => { pressed += 1; }, setData: (k, v) => seen.push(`${k}=${v}`) });
    assert.equal(chip.shown(), false);
    chip.show(6, { energy: 18 });
    assert.equal(chip.el.attrs['aria-label'], 'Water all: 6 dry plots, 18 energy');
    chip.show(6, { energy: 18, busy: true });
    assert.equal(chip.shown(), true);
    assert.equal(chip.el.classList['is-busy'], true);
    chip.el.on.click({ preventDefault() {} });
    assert.equal(pressed, 1);
    chip.show(0);
    assert.equal(chip.shown(), false);
    assert.equal(seen.at(-1), 'waterAllButton=');
    assert.ok(WATER_ALL_CHIP_MIN >= 2, 'one dry plot is one click on it');
  });

  it('game.js runs the bed\'s own verb through requestVerb, so its energy, wear and a shared garden\'s rules hold', () => {
    assert.match(game, /function pressWaterAllChip\(\) \{\s*if \(waterAllChipFor\) requestVerb\(waterAllChipFor\.target, waterAllChipFor\.verb\);/);
    assert.match(game, /return verb && verb\.enabled !== false \? \{ target, verb, dry \} : null;/);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1890 in Chrome, a herb garden street at 1528x900', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let chrome = null;
  let server = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'water-all-chip-1890 test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: PUB });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('it shows by the bed, a plot still takes one click, the button waters the rest', { timeout: 150_000 }, async () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const ctx = await chrome.browser.newContext({ viewport: { width: 1528, height: 900 } });
    await ctx.addInitScript(() => localStorage.setItem('groddle_player_location', JSON.stringify({ tsid: 'GA95U14319524O9', x: 600, y: 500, savedAt: Date.now() })));
    const page = await ctx.newPage();
    try {
      await page.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0`);
      await page.waitForFunction(() => !document.body.classList.contains('is-booting') && window.groddlePack?.grant && window.groddleQA.snapshot().interactables.some((i) => i.classId === 'garden_plot'), null, { timeout: 60_000 });
      const chip = page.locator('.water-all-chip');
      // The starter pack's Toolbox holds a Watering Can.
      await page.evaluate(() => window.groddleQA.placeAvatar(600, 440));
      await chip.waitFor({ state: 'visible', timeout: 8000 });
      await page.waitForFunction(() => document.querySelector('.water-all-chip b').textContent === '6', null, { timeout: 5000 });
      const energy = () => page.evaluate(() => window.groddleQA.snapshot().player.energy);
      const at = await page.evaluate(() => { const p = window.groddleQA.snapshot().player; const k = document.querySelector('#game-root > canvas').getBoundingClientRect().height / 457; return { x: p.page.x + (722 - p.x) * k, y: p.page.y + (441 - p.y) * k }; });
      const e0 = await energy();
      // Without Herbalism, herb_water succeeds 75% of the time per plot; fix the rolls so every dry plot waters.
      await page.evaluate(() => { Math.random = () => 0.1; });
      await page.mouse.click(at.x, at.y);
      await page.waitForFunction((e) => window.groddleQA.snapshot().player.energy < e, e0, { timeout: 6000 });
      const e1 = await energy();
      assert.ok(e0 - e1 <= 4, `one click on a plot is one plot (${e0} to ${e1})`);
      const dry = Number(await chip.locator('b').textContent());
      assert.ok(dry >= 5);
      await chip.click();
      await page.waitForFunction((e) => window.groddleQA.snapshot().player.energy < e - 9, e1, { timeout: 8000 });
      await chip.waitFor({ state: 'hidden', timeout: 5000 });
    } finally {
      await ctx.close();
    }
  });
});
