/**
 * Review 906b (v0.90.0): an open quest offer was see-through over the "Play full screen" tip. The offer's
 * bubble is Glitch's own 0x0a181d at 0.9 (QuestConversationUI.as), so the tip's words showed through it on
 * an iPhone. While a quest offer or conversation is open the tip steps away (style.css, :has), and comes
 * back when it closes.
 *
 * Browser part on an iPhone 15 Pro sized page in Chrome (`hstip=1` shows the tip in any browser), the
 * Magic Rock's offer at once (`questoffer=now`). Holds the browser lock.
 * Run: node --test tests/quest-offer-over-tip.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
let chromium = null;
let devices = null;
try { await import('../tools/qa/playwright-env.mjs'); ({ chromium, devices } = await import('playwright')); } catch { /* no Playwright */ }

describe('review 906b: the offer covers the Play full screen tip', () => {
  it('the tip steps away while #quest-dialogue is open (style.css)', () => {
    const css = readFileSync(join(root, 'public/style.css'), 'utf8');
    assert.match(css, /:root:has\(#quest-dialogue:not\(\[hidden\]\)\) \.hs-tip\.is-floating \{ visibility: hidden; \}/);
  });

  describe('in a browser, iPhone 15 Pro size', { skip: !chromium && 'no Playwright' }, () => {
    const h = {};
    before(async () => {
      const { openBrowser } = await import('../tools/qa/browser.mjs');
      const { startServer } = await import('../tools/qa/serve.mjs');
      h.server = await startServer({ root: join(root, 'public') });
      h.chrome = await openBrowser({ label: 'quest-offer-over-tip', waitMs: 30 * 60_000 });
    });
    after(async () => {
      await h.chrome?.close();
      await h.server?.stop();
    });

    it('no tip shows through the open offer, and it is back once the offer closes', { timeout: 180_000 }, async () => {
      const ctx = await h.chrome.browser.newContext({ ...devices['iPhone 15 Pro'] });
      try {
        // A phone plays the game here, not the phone page (as tests/img-balance-icon-878.test.js).
        await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* none */ } });
        const page = await ctx.newPage();
        page.setDefaultTimeout(15000);
        await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&hstip=1&questoffer=now`);
        await page.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
        await page.waitForFunction(() => { const d = document.getElementById('quest-dialogue'); return d && !d.hidden && d.getClientRects().length; }, null, { timeout: 60_000 });
        await page.waitForTimeout(1000);
        const open = await page.evaluate(() => {
          const tip = document.getElementById('home-screen-tip');
          const card = document.querySelector('#quest-dialogue .quest-dialogue-bubble') || document.querySelector('#quest-dialogue .quest-dialogue-card');
          const t = tip.getBoundingClientRect();
          const c = card.getBoundingClientRect();
          const overlap = Math.max(0, Math.min(t.right, c.right) - Math.max(t.left, c.left)) * Math.max(0, Math.min(t.bottom, c.bottom) - Math.max(t.top, c.top));
          return { tip: Boolean(tip), shown: getComputedStyle(tip).visibility !== 'hidden', overlap };
        });
        assert.ok(open.tip, 'the tip is on the page');
        assert.ok(open.overlap > 0, 'the offer lies over the tip (the repro)');
        assert.equal(open.shown, false, 'the tip shows through the open offer');
        await page.evaluate(() => {
          // The rock's offer closes by its cross ("Not right now", the familiar look's fam-close).
          const b = [...document.querySelectorAll('#quest-dialogue button')].find((x) => x.getClientRects().length && /not right now/i.test(`${x.textContent} ${x.getAttribute('aria-label') || ''}`));
          b.click();
        });
        await page.waitForFunction(() => document.getElementById('quest-dialogue')?.hidden, null, { timeout: 10_000 });
        const shut = await page.evaluate(() => getComputedStyle(document.getElementById('home-screen-tip')).visibility);
        assert.equal(shut, 'visible', 'the tip is back once the offer closes');
      } finally {
        await ctx.close();
      }
    });
  });
});
