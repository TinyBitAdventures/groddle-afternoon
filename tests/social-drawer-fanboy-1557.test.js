/**
 * #1557: with Brave's opt-in Social media blocker (Fanboy's Social) or Annoying distractions blocker
 * (Fanboy's Annoyances) on, the Social drawer showed no head, no tabs and no log: those lists hide
 * ##.social-head, ##.social-tabs, ###social-view and ##.social-badge on every site, and the drawer's only
 * collapse control on a desktop (the arrow, data-social-collapse) sat in the head. At 1440 px and wider
 * the drawer starts open, so it could not be shut. The four are .sd-head, .sd-tabs, #sd-view and
 * .sd-badge now (js/ui/social-drawer.js, style.css, css/classic.css).
 *
 * The browser check loads the game with the four rules that hid the drawer injected as
 * `display: none !important`, as Brave injects them, at 1457x834 in both skins, and checks the drawer's
 * head, tabs, log and collapse arrow have boxes and the arrow still folds the drawer.
 * Every other list rule is checked against every game name by tests/social-adblock-classes.test.js (hashed fixture).
 * Run: GRODDLE_BROWSER_LOCK=$HOME/.cache/groddle/locks/browser node --test tests/social-drawer-fanboy-1557.test.js
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');

/** The four rules (Fanboy Social, Fanboy Annoyances) that hid the drawer's head, tabs, log and badges. */
const BLOCKED = ['.social-head', '.social-tabs', '#social-view', '.social-badge'];
const blockerCss = () => `${BLOCKED.join(', ')} { display: none !important; }`;

describe('#1557: the static names are not on the lists', () => {
  it('the drawer draws .sd-head, .sd-tabs, #sd-view and .sd-badge, and the arrow is in the head', () => {
    const js = readFileSync(join(root, 'public/js/ui/social-drawer.js'), 'utf8');
    assert.match(js, /const head = el\('div', \{ class: 'sd-head' \}\);/);
    assert.match(js, /class: 'sd-tabs', role: 'tablist'/);
    assert.match(js, /id: 'sd-view', class: 'sd-view', role: 'tabpanel'/);
    assert.match(js, /class: 'sd-badge', 'aria-hidden': 'true'/);
    assert.match(js, /head\.append\(title, pollBtn, findBtn, collapseBtn\);/);
    for (const s of BLOCKED) assert.doesNotMatch(js, new RegExp(`['"]${s.slice(1)}['"]`), `${s} still drawn`);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1557: in Chrome with the lists on, the open drawer can still be folded', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'social-drawer-fanboy-1557 test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  for (const ui of ['modern', 'classic']) {
    it(`${ui}: head, tabs and log have boxes; on Modern the collapse arrow shows and folds the drawer`, { timeout: 120_000 }, async () => {
      const ctx = await chrome.browser.newContext({ viewport: { width: 1457, height: 834 } });
      await ctx.addInitScript((css) => {
        document.addEventListener('DOMContentLoaded', () => {
          const s = document.createElement('style');
          s.textContent = css;
          document.documentElement.append(s);
        });
      }, blockerCss());
      const tab = await ctx.newPage();
      await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&questoffer=off&hstip=0&ui=${ui}`);
      await tab.waitForFunction(() => document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 40_000 });
      await tab.waitForSelector('#local-chat-dock.social-drawer', { timeout: 20_000 });
      await tab.waitForTimeout(1500);
      const box = () => tab.evaluate(() => {
        const dock = document.getElementById('local-chat-dock');
        const seen = (sel) => { const n = dock.querySelector(sel); return n ? n.getClientRects().length > 0 : null; };
        return {
          ui: document.documentElement.dataset.ui,
          open: dock.classList.contains('is-open'),
          // Solo has one tab, so its tab row is [hidden]; it only has to have a box when it is not.
          head: seen('.sd-head'), view: seen('#sd-view'), tabs: dock.querySelector('[data-social-tabs]').hidden || seen('[data-social-tabs]'),
          collapse: seen('[data-social-collapse]'),
        };
      });
      const before = await box();
      if (process.env.SHOT_DIR) await tab.screenshot({ path: join(process.env.SHOT_DIR, `fanboy-1557-${ui}.png`) });
      assert.equal(before.ui, ui);
      assert.equal(before.head, true, `head: ${JSON.stringify(before)}`);
      assert.equal(before.view, true, `log: ${JSON.stringify(before)}`);
      assert.equal(before.tabs, true, `tabs: ${JSON.stringify(before)}`);
      // Classic's pane has no fold at 1313 px and wider (css/classic.css hides the arrow there).
      if (ui === 'modern') {
        assert.equal(before.open, true, `starts open at 1457 px: ${JSON.stringify(before)}`);
        assert.equal(before.collapse, true, `collapse arrow: ${JSON.stringify(before)}`);
        await tab.click('[data-social-collapse]');
        await tab.waitForTimeout(400);
        assert.equal((await box()).open, false, 'the arrow folds the drawer');
      }
      await ctx.close();
    });
  }
});
