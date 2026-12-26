/**
 * A stack's menu opened from inside a bag on a phone held sideways (Explainer dec-26 call 444): it hangs
 * over the bag's tray, where an 844 x 390 screen has about 115 px left under the top band, less than any
 * item's menu takes, so its head and first verbs ran off the top. Now it comes down over the row and the
 * tray, beside its slot (js/ui/verb-menu.js hungMenuFloor, besideMenuX), and a card taller than the screen
 * scrolls whole (capMenuCard); the world's menus and the right-click menus share that cap.
 * - pure: where the foot and the left edge go;
 * - Chrome as a phone at 844 x 390 and 667 x 375, and Classic at its smallest window: every stack's menu
 *   and its Eat more and Drop steps stay in view.
 * Run: node --test tests/phone-bag-menu-sideways.test.js   (SHOTS=<dir> keeps screenshots)
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { besideMenuX, capMenuCard, fitVerbMenuRows, hungMenuFloor, menuLeast } from '../public/js/ui/verb-menu.js?v=c875a6fa';

const root = join(import.meta.dirname, '..');

describe('a menu over a bag\'s tray (pure)', () => {
  it('stays over it while it fits, shrunk if need be; else comes down, never under the screen\'s foot', () => {
    assert.equal(hungMenuFloor({ card: 300, hang: 575, ceiling: 52, low: 836 }), 575);
    assert.equal(hungMenuFloor({ card: 700, least: 300, hang: 575, ceiling: 52, low: 836 }), 575, 'its rows scroll there (ticket 87)');
    assert.equal(hungMenuFloor({ card: 290, hang: 167, ceiling: 52, low: 382 }), 342, 'just far enough');
    assert.equal(hungMenuFloor({ card: 416, hang: 167, ceiling: 52, low: 382 }), 382);
    assert.equal(menuLeast({ card: 500, rows: 256, detail: 120 }), 500 - (256 - 96) - (120 - 64));
    assert.equal(menuLeast({ card: 416, rows: 32, detail: 40 }), 416, 'a count step has nothing to give');
  });

  it('leaves its stack in sight: past the tray, else beside the slot', () => {
    const o = { x: 50, w: 240, min: 8, max: 596 };
    assert.equal(besideMenuX({ ...o, anchor: { left: 130, right: 176 }, tray: { left: 40, right: 424 } }), 432);
    assert.equal(besideMenuX({ ...o, max: 420, anchor: { left: 130, right: 176 }, tray: { left: 40, right: 424 } }), 184, 'no room past the tray');
    assert.equal(besideMenuX({ ...o, max: 420, anchor: { left: 380, right: 426 }, tray: { left: 40, right: 436 } }), 132, 'the last column: on its left');
    assert.equal(besideMenuX({ ...o, max: 60, anchor: { left: 130, right: 176 } }), 50, 'nowhere: where it was');
  });

  it('a card with nothing left to give scrolls whole, keeps its place across a redraw, and is let go again', () => {
    let natural = 416;
    const on = new Set();
    const card = {
      style: {}, scrollTop: 60, querySelector: () => null,
      classList: { toggle: (c, v) => (v ? on.add(c) : on.delete(c)) },
      get offsetHeight() { return Math.min(natural, parseFloat(this.style.maxHeight) || Infinity); },
    };
    assert.equal(fitVerbMenuRows(card, null, () => 330), null);
    assert.deepEqual([card.offsetHeight, card.style.overflowY, on.has('vm-scroll'), card.scrollTop], [330, 'auto', true, 60]);
    natural = 200;
    assert.equal(capMenuCard(card, 330), false);
    assert.deepEqual([card.style.maxHeight, card.style.overflowY, on.has('vm-scroll')], ['', '', false]);
  });
});

let playwright = null;
try { await import('../tools/qa/playwright-env.mjs'); playwright = await import('playwright'); } catch { /* no Playwright */ }
const LOCK_WAIT_MS = 30 * 60_000;

describe('every stack\'s menu stays in view', { skip: !playwright && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    chrome = await openBrowser({ label: 'phone-bag-menu-sideways test', waitMs: LOCK_WAIT_MS });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  for (const [ui, width, height] of [['modern', 844, 390], ['modern', 667, 375], ['classic', 960, 540]]) {
    it(`${ui} ${width} x ${height}`, { timeout: 120_000 }, async () => {
      const phone = ui === 'modern';
      const ctx = await chrome.browser.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: phone, isMobile: phone });
      await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
      const tab = await ctx.newPage();
      const errors = [];
      tab.on('pageerror', (e) => errors.push(e.message));
      await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&questoffer=off&hstip=0&seasonnotice=off&ui=${ui}`);
      await tab.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden') && document.querySelectorAll('#pack-row .pack-bag').length >= 1, null, { timeout: 60_000 });
      await tab.waitForTimeout(1200);
      const got = await tab.evaluate(async () => {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        const menus = [];
        const note = (what) => {
          const pop = document.getElementById('pack-popover');
          if (!pop || pop.hidden) return;
          const r = pop.getBoundingClientRect();
          menus.push({ what, top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom) });
        };
        for (const key of [...document.querySelectorAll('#pack-row .pack-bag')].map((b) => b.dataset.packBag).slice(0, 2)) {
          document.querySelector(`#pack-row .pack-bag[data-pack-bag="${key}"]`).click();
          await wait(250);
          const slots = () => document.querySelectorAll('#pack-bag .pack-slot[data-tsid]');
          for (let i = 0; i < slots().length; i += 1) {
            slots()[i].click();
            await wait(60);
            const what = document.getElementById('pack-popover').dataset.packFor;
            note(what);
            for (const step of ['[data-pack-eat-many]', '[data-pack-drop]']) {
              const row = document.querySelector(`#pack-popover ${step}`);
              if (!row || row.getAttribute('aria-disabled') === 'true') continue;
              row.click();
              await wait(60);
              note(`${what} ${step}`);
              document.querySelector('#pack-popover [data-vm-back]')?.click();
              await wait(60);
            }
          }
        }
        return { ui: document.documentElement.dataset.ui, menus };
      });
      if (process.env.SHOTS) await tab.screenshot({ path: join(process.env.SHOTS, `bag-menu-${ui}-${width}.png`) });
      await ctx.close();
      assert.deepEqual(errors, []);
      assert.equal(got.ui, ui);
      assert.ok(got.menus.length >= 25, `${got.menus.length} menus`);
      assert.deepEqual(got.menus.filter((m) => m.top < 44 || m.left < 0 || m.right > width || m.bottom > height), [], 'menus past an edge');
    });
  }
});
