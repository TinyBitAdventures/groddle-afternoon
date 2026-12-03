/**
 * #956: on an upright phone a notice card landed over the pack's item menu (#pack-popover) and took
 * the tap meant for a verb ("Eat one"). notify-view.js now keeps the notices above the pack's menus
 * (a stack's menu with its Eat more and Drop count step, the open bag's tray) or makes them wait, and a
 * notice without a link lets taps through, as Glitch's growls did (GrowlQueue.as 58, 171).
 * The browser block runs WebKit at the player's 430 x 873 (iPhone 15 Pro) and holds the lock under 60 s.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PACK_MENU_SELECTORS, floorAbovePackMenus, noticeTakesTaps } from '../public/js/notify-view.js?v=df75bf9b';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('#956 the pure parts', () => {
  it('the pack menus are the floor while open', () => {
    assert.deepEqual([...PACK_MENU_SELECTORS], ['#pack-popover', '#pack-bag']);
    assert.equal(floorAbovePackMenus(600, []), 600);
    assert.equal(floorAbovePackMenus(600, [{ top: 305, bottom: 500 }, { top: 420, bottom: 520 }]), 297);
    assert.equal(floorAbovePackMenus(200, [{ top: 305, bottom: 500 }]), 200);
  });
  it('only a notice with a link or a button takes taps', () => {
    assert.equal(noticeTakesTaps('You ate a Cherry. <span class="act-gain">+2 energy</span>'), false);
    assert.equal(noticeTakesTaps(''), false);
    assert.equal(noticeTakesTaps('A letter came. <a href="#mail">Read it</a>'), true);
    assert.equal(noticeTakesTaps('Undo? <button type="button">Undo</button>'), true);
  });
  it('the stylesheet lets a plain card\'s taps through and a link card\'s not', () => {
    const css = read('public/style.css');
    const card = /\n\.notify-card \{[^}]*\}/.exec(css)[0];
    assert.match(card, /pointer-events: none;/);
    assert.match(css, /\.notify-card\[data-link\] \{ pointer-events: auto; cursor: pointer; \}/);
    assert.match(css, /\.notify-card a, \.notify-card button \{ pointer-events: auto; \}/);
  });
});

let webkit = null;
let devices = null;
try {
  await import('../tools/qa/playwright-env.mjs');
  ({ webkit, devices } = await import('playwright'));
} catch { /* no Playwright */ }

// The report's case: at home with buffs running (their strip pushes the notices down), and the Home
// Screen app's top inset (style.css --safe-t, 59 + 24 px; WebKit headless has none, so it is set here).
const PLAY = '/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&awardautoclose=1&hstip=0&seasonnotice=off&homedemo=interior&buffdemo=rookswort,purple_flower,hairball_flower&buffactivate=1';
const SAFE_T = '83px';

describe('#956 a notice and the pack item menu on an upright phone (WebKit 430x873)', () => {
  it('no verb of the open menu lies under a notice, and a notice lets taps through', { timeout: 30 * 60_000, skip: !webkit && 'no playwright' }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const chrome = await openBrowser({ engine: 'webkit', label: 'notice-pack-menu-956', waitMs: 30 * 60_000 });
    try {
      const ctx = await chrome.browser.newContext({ ...devices['iPhone 15 Pro'], viewport: { width: 430, height: 873 }, reducedMotion: 'reduce' });
      await ctx.addInitScript((safeT) => {
        try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ }
        document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = `:root.touch-phone { --safe-t: ${safeT} !important; --stage-top: ${safeT} !important; }`; document.head.append(st); });
      }, SAFE_T);
      const page = await ctx.newPage();
      page.setDefaultTimeout(15000);
      await page.goto(`http://127.0.0.1:${server.address().port}${PLAY}`);
      await page.waitForTimeout(9000); // WebKit: no evaluate in the first seconds of boot (R52)
      await page.waitForFunction(() => window.groddleQA?.notify && document.querySelector('#pack-row .pack-slot[data-pack-bag]'), null, { timeout: 20000 });
      // The stack whose menu reaches highest, in any bag (the one a notice meets first, as in the report).
      const pick = await page.evaluate(async () => {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        const pop = document.getElementById('pack-popover');
        const sel = '#pack-bag .pack-slot[data-tsid]:not(.pack-bag)';
        let best = { bag: 0, i: 0, top: Infinity };
        const bags = [...document.querySelectorAll('#pack-row .pack-slot[data-pack-bag]')];
        for (const [b, bag] of bags.entries()) {
          bag.click();
          await wait(220);
          const n = Math.min(12, document.querySelectorAll(sel).length);
          for (let i = 0; i < n; i += 1) {
            document.querySelectorAll(sel)[i].click();
            await wait(100);
            if (pop && !pop.hidden) {
              const top = pop.getBoundingClientRect().top;
              if (top < best.top) best = { bag: b, i, top };
              document.querySelectorAll(sel)[i].click();
              await wait(60);
            }
          }
          if (!document.getElementById('pack-bag')?.hidden) { bag.click(); await wait(150); }
        }
        return best;
      });
      await page.tap(`#pack-row .pack-slot[data-pack-bag] >> nth=${pick.bag}`);
      await page.waitForTimeout(400);
      await page.tap(`#pack-bag .pack-slot[data-tsid]:not(.pack-bag) >> nth=${pick.i}`);
      await page.waitForTimeout(500);
      // Long notices (a verb's result line each), so the stack reaches the menu.
      await page.evaluate(() => {
        const n = window.groddleQA.notify;
        n.notice('You ate a Cherry. +2 energy, +1 mood. That was tasty, juicy and just what you needed after all that walking about in the sun, and there is more where it came from.', 9000);
        n.notice('Your Spinach buff is still running: Super Strength until used or ended, and it makes every jump higher than the last one until it wears off in a while.', 9000);
        n.notice('A new afternoon begins in Ur. Everything grows a little, the shrines wait for your gifts and the animals are hungry again, so go and say hello to them.', 9000);
      });
      await page.waitForTimeout(700);
      const got = await page.evaluate(() => {
        const pop = document.getElementById('pack-popover');
        const stack = document.getElementById('notify-notices');
        const shown = !stack.classList.contains('is-waiting');
        const covered = [...(pop?.querySelectorAll('.vm-row') || [])].filter((row) => {
          const b = row.getBoundingClientRect();
          return [...document.querySelectorAll('.notify-card')].some((c) => {
            const r = c.getBoundingClientRect();
            return shown && r.width && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
          });
        }).map((row) => row.textContent.trim().slice(0, 20));
        const cards = [...document.querySelectorAll('.notify-card')].map((c) => ({ link: c.hasAttribute('data-link'), pe: getComputedStyle(c).pointerEvents }));
        const tray = document.getElementById('pack-bag');
        const trayCovered = tray && !tray.hidden && shown && [...document.querySelectorAll('.notify-card')].some((c) => {
          const r = c.getBoundingClientRect();
          const b = tray.getBoundingClientRect();
          return r.width && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
        });
        const stackBox = stack.getBoundingClientRect();
        return { stack: [Math.round(stackBox.top), Math.round(stackBox.bottom)], popTop: Math.round(pop?.getBoundingClientRect().top || 0), shown, trayCovered, open: Boolean(pop && !pop.hidden), phone: document.documentElement.classList.contains('phone-layout'), rows: pop?.querySelectorAll('.vm-row').length || 0, covered, cards, hold: document.querySelector('canvas')?.dataset.notifyHold || '' };
      });
      assert.ok(got.phone && got.open && got.rows, JSON.stringify(got));
      assert.deepEqual(got.covered, [], JSON.stringify(got));
      assert.equal(got.trayCovered, false, 'the open bag\'s tray is clear too');
      assert.ok(got.cards.some((c) => !c.link && c.pe === 'none'), JSON.stringify(got));
      await ctx.close();
    } finally {
      await chrome.close();
      await server.stop?.();
    }
  });
});
