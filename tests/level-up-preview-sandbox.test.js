/**
 * Report #978, the browser proof: the level-up preview link shows the right screen, grants nothing
 * and leaves the player's solo save byte for byte the same; the level 60 screen stands still under
 * reduced motion.
 *
 * In one browser: play solo for real (a real save in localStorage), then open
 * /play/?autostart=1&levelpreview=60: Glitch's LevelUpView rebuilt (a dialog named "Level 60", focus
 * on "Sweet sweetness...", Enter closes it). The real save's bytes are the same afterwards. Then
 * ?levelpreview=12 shows the plain award card, and under prefers-reduced-motion the level 60 screen
 * has no animation running.
 *
 * Serves this checkout's public/ (tools/qa/serve.mjs); one Chrome behind the browser lock.
 * Run: node --test tests/level-up-preview-sandbox.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

/** Every localStorage key and value on the page's origin, from a plain file (no game running). */
async function realStorage(tab, base) {
  await tab.goto(`${base}/play/whats-new.json`);
  return tab.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
}

async function waitStarted(tab) {
  await tab.waitForFunction(() => {
    const s = window.groddleQA?.snapshot?.();
    return s?.street && document.getElementById('overlay')?.classList.contains('hidden');
  }, null, { timeout: 90_000 });
}

/** The award screen as a player meets it. */
const screenNow = (tab) => tab.evaluate(() => {
  const el = document.getElementById('award-screen');
  const named = document.getElementById(el.getAttribute('aria-labelledby') || '-');
  return {
    visible: el.classList.contains('is-visible'),
    screen: el.dataset.screen || '',
    input: el.dataset.awardInput || '',
    heading: named ? `${named.tagName} ${named.textContent}` : '',
    described: document.getElementById(el.getAttribute('aria-describedby') || '-')?.textContent || '',
    focus: document.activeElement?.textContent?.trim() || '',
    title: el.querySelector('[data-award-title]')?.textContent || '',
    lv60: Boolean(el.querySelector('.lv60')),
    motion: el.querySelector('.lv60')?.dataset.motion || '',
    running: el.querySelector('.lv60')?.getAnimations({ subtree: true }).length ?? -1,
    words: [...el.querySelectorAll('.lv60-word')].map((n) => getComputedStyle(n).opacity),
    chips: [...el.querySelectorAll('.lv60-chip')].map((n) => n.textContent.trim()),
  };
});

describe('the level-up preview link (#978)', { skip: !chromium && 'no playwright' }, () => {
  it('shows level 60\'s rebuilt screen and level 12\'s card, grants and saves nothing, stands still under reduced motion', { timeout: 2_700_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      const chrome = await openBrowser({ label: 'level-up preview sandbox', waitMs: 1_800_000 });
      try {
        const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 720 } });
        await ctx.route(/\/(wp-json|wp-admin)\//, (route) => route.fulfill({ status: 404, body: '' }));
        const tab = await ctx.newPage();
        const errors = [];
        tab.on('pageerror', (e) => errors.push(e.message));

        // 1. A real solo game, saved.
        await tab.goto(`${base}/play/?autostart=1&questoffer=off`);
        await waitStarted(tab);
        await tab.waitForTimeout(2_000);
        const before = await realStorage(tab, base);
        assert.ok(Object.keys(before).length > 3, 'a real solo save exists');

        // 2. The level 60 preview: the rebuilt screen, a dialog named "Level 60", focus on our button.
        await tab.goto(`${base}/play/?autostart=1&questoffer=off&levelpreview=60`);
        await tab.waitForFunction(() => document.getElementById('award-screen')?.dataset.awardInput === 'ready', null, { timeout: 90_000 });
        const at60 = await screenNow(tab);
        assert.equal(at60.screen, 'levelSixty');
        assert.equal(at60.heading, 'H2 Level 60');
        assert.match(at60.described, /^Energy and mood completely refilled\. You also received 427,240 currants and 2539 favor with every Giant\.$/);
        assert.equal(at60.focus, 'Sweet sweetness...');
        assert.equal(at60.motion, 'full');
        await tab.waitForTimeout(2_000);
        assert.deepEqual((await screenNow(tab)).chips, ['+2,539', '+427,240', 'Refilled']);
        await tab.keyboard.press('Enter');
        // It fades out, then takes itself down.
        await tab.waitForFunction(() => !document.getElementById('award-screen').classList.contains('is-visible') && !document.querySelector('.lv60'), null, { timeout: 5_000 });
        assert.equal((await screenNow(tab)).lv60, false, 'the screen takes itself down');
        // Let the game run on (its saves go to the preview's copy), then leave.
        await tab.waitForTimeout(16_000);
        const after = await realStorage(tab, base);
        assert.deepEqual(after, before, 'the real solo save is byte for byte the same');

        // 3. Level 12 previews the plain award card.
        await tab.goto(`${base}/play/?autostart=1&questoffer=off&levelpreview=12`);
        await tab.waitForFunction(() => document.getElementById('award-screen')?.dataset.awardInput === 'ready', null, { timeout: 90_000 });
        const at12 = await screenNow(tab);
        assert.equal(at12.screen, 'level');
        assert.equal(at12.title, 'Level 12');
        assert.equal(at12.lv60, false);
        await tab.keyboard.press('Escape');
        assert.deepEqual(await realStorage(tab, base), before, 'still untouched');
        assert.deepEqual(errors, []);
        await ctx.close();

        // 4. Reduced motion: nothing drops, turns or pops; four words stand still.
        const still = await chrome.browser.newContext({ viewport: { width: 402, height: 812 }, reducedMotion: 'reduce' });
        const rm = await still.newPage();
        await rm.goto(`${base}/play/?autostart=1&questoffer=off&levelpreview=60`);
        await rm.waitForFunction(() => document.getElementById('award-screen')?.dataset.awardInput === 'ready', null, { timeout: 90_000 });
        await rm.waitForTimeout(1_000);
        const quiet = await screenNow(rm);
        assert.equal(quiet.motion, 'reduced');
        assert.equal(quiet.running, 0, 'no animation runs');
        assert.deepEqual(quiet.words, ['1', '1', '1', '1']);
        await still.close();
      } finally {
        await chrome.close();
      }
    } finally {
      server.close();
    }
  });
});
