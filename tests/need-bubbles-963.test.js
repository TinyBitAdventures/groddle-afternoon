/**
 * #963 (Austin's pick 2026-12-04, "setting"): a setting for computer players to see animals' and
 * trees' need bubbles nearby without hovering. The 2012 client showed a bubble only under the mouse;
 * the 2011 client showed the nearest of each kind on its own (the rule kept commented out in
 * glitch-client LocationRenderer.as 1201-1227), and phones already use that. "Need bubbles nearby",
 * off by default, in Settings (Modern) and Preferences (Classic); js/need-bubbles.js, read by
 * js/features/tend-bubbles-feature.js. The browser part loads Hechey Track at 1280 x 800 (Chrome).
 * Run: node --test tests/need-bubbles-963.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  NEED_BUBBLES_DEFAULT,
  NEED_BUBBLES_LABEL,
  NEED_BUBBLES_STORAGE_KEY,
  createNeedBubbles,
  parseNeedBubbles,
} from '../public/js/need-bubbles.js?v=d619367f';
import { nearbyWithHover } from '../public/js/features/tend-bubbles-feature.js?v=dbbb57c9';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
let playwright = null;
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }

function memoryStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
}

describe('#963: the setting', () => {
  it('is off by default; only on turns it on; it is kept on this device', () => {
    assert.equal(NEED_BUBBLES_DEFAULT, false);
    assert.equal(NEED_BUBBLES_LABEL, 'Need bubbles nearby');
    assert.equal(parseNeedBubbles(null), false);
    assert.equal(parseNeedBubbles('junk'), false);
    assert.equal(parseNeedBubbles('on'), true);
    const store = memoryStorage();
    const s = createNeedBubbles({ win: null, storage: store });
    assert.equal(s.get(), false);
    let heard = null;
    s.onChange((v) => { heard = v; });
    s.set(true);
    assert.equal(store.map.get(NEED_BUBBLES_STORAGE_KEY), 'on');
    assert.equal(heard, true);
    assert.equal(createNeedBubbles({ win: null, storage: store }).get(), true);
  });

  it('shows the nearest of each kind, the one under the mouse taking its kind\'s place', () => {
    const pig1 = { classId: 'npc_piggy' };
    const pig2 = { classId: 'npc_piggy' };
    const tree = { classId: 'trant_fruit' };
    assert.deepEqual(nearbyWithHover([pig1, tree], null), [pig1, tree]);
    assert.deepEqual(nearbyWithHover([pig1, tree], pig2), [pig2, tree]);
    assert.deepEqual(nearbyWithHover([pig1, tree], pig1), [pig1, tree]);
  });

  it('sits in Settings (Modern, not on a phone) and Preferences (Classic), and the feature reads it', () => {
    const settings = read('public/js/ui/settings-window.js');
    assert.match(settings, /if \(!phone\) \{\n\s*const s = switchInput\(doc, 'settings-need-bubbles', NEED_BUBBLES_LABEL/);
    const prefs = read('public/js/classic/classic-prefs.js');
    assert.match(prefs, /parts\.needBubbles = el\(doc, 'input', \{ type: 'checkbox', id: 'prefs-need-bubbles' \}\);/);
    assert.match(prefs, /mapRow, needRow, bgRow/);
    const feature = read('public/js/features/tend-bubbles-feature.js');
    assert.match(feature, /const nearby = !touch && nearbyMode\(engine\);/);
    assert.match(feature, /if \(nearby\) wanted = nearbyWithHover\(touchTargets\(engine, t\), hoverFor\);/);
  });
});

const LOCK_WAIT_MS = 30 * 60_000;
describe('#963 in the game, a computer (Chrome, 1280 x 800)', { skip: !playwright && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    chrome = await openBrowser({ label: 'need-bubbles-963 test', waitMs: LOCK_WAIT_MS });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  async function bubbles(on) {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript((v) => { try { if (v) localStorage.setItem('groddle.needBubbles', 'on'); } catch { /* none */ } }, on);
    const tab = await ctx.newPage();
    try {
      await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&prompt=off&timedemo=day`);
      await tab.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden') && window.groddleQA?.cameraFrame?.()?.rest?.x, null, { timeout: 40_000 });
      await tab.mouse.move(5, 790);
      await tab.waitForFunction(() => document.querySelector('canvas')?.dataset.tendMode, null, { timeout: 10_000 });
      await tab.waitForTimeout(1500);
      return await tab.evaluate(() => { const c = document.querySelector('canvas').dataset; return { mode: c.tendMode, bubbles: c.tendBubbles || '' }; });
    } finally { await ctx.close(); }
  }

  it('off (the default): no bubble without the mouse on a thing', { timeout: 120_000 }, async () => {
    const r = await bubbles(false);
    assert.equal(r.mode, 'mouse');
    assert.equal(r.bubbles, '');
  });

  it('on: the nearest Piggy\'s bubble shows without hovering', { timeout: 120_000 }, async () => {
    const r = await bubbles(true);
    assert.equal(r.mode, 'nearby');
    assert.match(r.bubbles, /npc_piggy:/);
  });
});
