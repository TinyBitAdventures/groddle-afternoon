/**
 * #1772 (Explainer dec-23-afternoon-calls A): Settings, Display, "Dark side panels": beside a street narrower than
 * the window, one plain dark instead of the street's own colours. #1813: on from the start.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { SIDE_PANELS_DARK, SIDE_PANELS_KEY, createSidePanels, darkSidePanels } from '../public/js/side-panels.js?v=dd3595cb';

const root = join(import.meta.dirname, '..');

it('#1813: on by default, and the player has the last word', () => {
  assert.deepEqual([darkSidePanels(null), darkSidePanels('off'), darkSidePanels('on')], [true, false, true]);
  const m = new Map();
  const win = { localStorage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } };
  const s = createSidePanels({ win });
  const heard = [];
  s.onChange((v) => heard.push(v));
  assert.equal(s.get(), true);
  s.set(false);
  assert.deepEqual([s.get(), m.get(SIDE_PANELS_KEY), heard, createSidePanels({ win }).get()], [false, 'off', [false], false]);
  assert.equal(createSidePanels({ win: { get localStorage() { throw new Error('blocked'); } } }).get(), true);
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('in Chrome, a narrow street on a wide window', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'side-panels-1772', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('the switch changes them at once, and the street has them back when it is off', { timeout: 90_000 }, async () => {
    const page = await (await h.chrome.browser.newContext({ viewport: { width: 1909, height: 760 } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const shot = (n) => (process.env.SHOT_1772 ? page.screenshot({ path: `${process.env.SHOT_1772}-${n}.png` }) : null);
    const has = (v) => page.waitForFunction((v) => document.querySelector('#game-root canvas[data-stage-margins]')?.dataset.stageMargins === v, v, { timeout: 40_000 });
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&seasonnotice=off&hstip=0&timedemo=day&streetdemo=${process.env.STREET_1772 || 'GA9QKFSST732VNK'}`);
    await has('dark');
    await page.waitForTimeout(1500);
    await shot('start');
    await page.evaluate(() => { window.__menu = document.querySelector('[aria-controls="settings-window"], #settings-btn'); });
    const { openSettings } = { openSettings: () => page.keyboard.press(',') };
    await openSettings();
    const sw = page.locator('#settings-side-panels');
    await sw.waitFor({ state: 'visible', timeout: 8000 });
    assert.equal(await sw.isChecked(), true);
    await sw.click();
    await has('edges');
    await sw.click();
    await has('dark');
    await shot('settings');
    const bg = () => page.evaluate(() => getComputedStyle(document.getElementById('game-root')).background);
    assert.match(await bg(), /rgb\(20, 20, 22\)/);
    assert.equal(SIDE_PANELS_DARK, '#141416');
    await page.keyboard.press('Escape');
    // Walking never changes them.
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(2500);
    await page.keyboard.up('ArrowRight');
    assert.match(await bg(), /rgb\(20, 20, 22\)/);
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(2500);
    await page.keyboard.up('ArrowLeft');
    await shot('on');
    await openSettings();
    await sw.click();
    await has('edges');
    assert.deepEqual(errors, []);
  });
});

it('the switch says what it does without dashes', () => {
  const src = readFileSync(join(root, 'public/js/side-panels.js'), 'utf8');
  assert.doesNotMatch(src.match(/SIDE_PANELS_HINT = (.*);/)[1], /[–—]/);
});
