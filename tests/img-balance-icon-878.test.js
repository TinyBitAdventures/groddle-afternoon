/**
 * #878 (an iPhone, Safari, upright 402 x 812): the Upgrade window showed the iMG balance with the
 * Imagination cloud (imagination_button) while the top bar shows the iMG pentagon (js/stat-icons.js,
 * the one iMG icon since #562), and the two numbers read differently ("5000" and "5,000"). The
 * Imagination menu's balance pill had the cloud too. The cloud stays the Imagination menu's button only.
 * WebKit as an iPhone 15 Pro: the top bar, the Upgrade window (U) and the Imagination menu (X) show the
 * same icon and the same number.
 * Run: node --test tests/img-balance-icon-878.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let playwright = null;
// R52: the WebKit build on a non-Ubuntu Linux needs its environment before Playwright loads.
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }
const LOCK_WAIT_MS = 30 * 60_000;
let server = null;
let webkit = null;

/** The visible icons beside a balance (the stat icon or an image) and its number. */
const balance = (tab, sel) => tab.evaluate((s) => {
  const box = document.querySelector(s);
  if (!box) return null;
  const shown = (n) => n && getComputedStyle(n).display !== 'none' && n.getBoundingClientRect().width > 0;
  const name = (n) => (n.dataset?.statIcon ? `stat-icon:${n.dataset.statIcon}` : n.tagName === 'IMG' ? n.getAttribute('src').split('?')[0] : n.tagName);
  const icons = [...box.children].filter((n) => n.tagName !== 'STRONG' && !n.matches('[data-hub-img], .kcap') && shown(n)).map(name);
  const num = (box.querySelector('strong, [data-hub-img]')?.textContent || '').match(/[\d,.]+[KMB]?/)?.[0] || '';
  return { icons, num };
}, sel);

describe('#878 on Safari\'s engine (WebKit, iPhone 15 Pro, 402 x 812)', { skip: !playwright && 'no playwright' }, () => {
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    try {
      webkit = await openBrowser({ label: 'img-balance-icon-878 test (WebKit)', engine: 'webkit', waitMs: LOCK_WAIT_MS });
    } catch (e) { console.error(`no WebKit: ${e.message}`); webkit = null; }
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await webkit?.close();
    await server?.stop();
  });

  it('the top bar, the Upgrade window and the Imagination menu show one iMG icon and one number', { timeout: 90_000 }, async (t) => {
    if (!webkit) {
      t.skip('no WebKit (tools/qa/setup-webkit.sh)');
      return;
    }
    const viewport = { width: 402, height: 812 };
    const ctx = await webkit.browser.newContext({ ...playwright.devices['iPhone 15 Pro'], viewport, screen: viewport });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(String(e.message || e)));
    await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&seasonnotice=off&awardautoclose=1`);
    await tab.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden') && Number(document.getElementById('stat-img')?.textContent.replace(/\D/g, '')) > 999, null, { timeout: 60_000 });
    await tab.waitForTimeout(1000);
    const bar = await balance(tab, '.top-bar .hud-img');
    await tab.keyboard.press('u');
    await tab.waitForFunction(() => { const p = document.getElementById('imagination-panel'); return p && !p.hidden; }, null, { timeout: 10_000 });
    await tab.waitForTimeout(400);
    const upgrade = await balance(tab, '#imagination-panel .img-balance');
    // The balance can move between reads (a quoin or award while the windows open: 5,000 then 5,060 on
    // 12-03), so each window's number is compared with the top bar read at the same moment.
    const barAtUpgrade = await balance(tab, '.top-bar .hud-img');
    await tab.keyboard.press('Escape');
    await tab.waitForTimeout(400);
    await tab.evaluate(() => document.getElementById('imagination-btn')?.click());
    await tab.waitForFunction(() => { const h = document.getElementById('imagination-hub'); return h && !h.hidden; }, null, { timeout: 10_000 });
    await tab.waitForTimeout(500);
    const pill = await balance(tab, '#imagination-hub [data-hub-pill]');
    const barAtPill = await balance(tab, '.top-bar .hud-img');
    await ctx.close();
    assert.deepEqual(errors, []);
    const got = JSON.stringify({ bar, upgrade, barAtUpgrade, pill, barAtPill });
    assert.deepEqual(bar.icons, ['stat-icon:imagination'], got);
    assert.deepEqual(upgrade.icons, bar.icons, `the Upgrade window's balance wears another icon: ${got}`);
    assert.deepEqual(pill.icons, bar.icons, `the Imagination menu's pill wears another icon: ${got}`);
    assert.match(bar.num, /^\d{1,3}(,\d{3})+$/, got);
    assert.equal(upgrade.num, barAtUpgrade.num, `the numbers read differently: ${got}`);
    assert.equal(pill.num, barAtPill.num, `the numbers read differently: ${got}`);
  });
});
