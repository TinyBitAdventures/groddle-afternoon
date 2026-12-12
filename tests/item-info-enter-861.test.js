/**
 * #861 review (2026-12-01, the fixed build): a new item's card (the Get Info window, js/ui/item-info-window.js)
 * took only Escape. Enter went to the street under it: the player, standing at the Machine Room door, walked
 * through it and the card stayed up in the new room. Glitch's GetInfoDialog was a Dialog: Enter made its
 * default choice (OK), and the avatar's keys were held while it was up (TSMainView.blur, stopAvatarKeyControl).
 *
 * Now the card's OK wears the shared Enter mark (js/ui/enter-primary.js), so Enter is OK wherever the focus
 * is (Back on a batch card included), and game.js keeps every other key off the street while it is up:
 * Space does not jump, the arrows do not walk, E opens no menu.
 *
 * Always: the marks. With Playwright: Chrome at 1352x802, focus on the body, standing at a door.
 * Run: node --test tests/item-info-enter-861.test.js
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/**
 * inputBlockReason (game.js; since #1209, 227204ea20a, gameplayInputBlocked is Boolean(inputBlockReason())),
 * run with every check it asks closed but the ones named in `open` ('isVogOpen', 'itemInfoWindow.isOpen', ...).
 */
function inputBlockReasonWith(game, open = []) {
  assert.match(game, /function gameplayInputBlocked\(\) \{\s*return Boolean\(inputBlockReason\(\)\);\s*\}/);
  const body = game.match(/function inputBlockReason\(\) \{[\s\S]*?\n\}/)[0];
  const asked = (k) => typeof k === 'string' && (/^is[A-Z]/.test(k) || k === 'avatarHeldByScene' || k === 'itemInfoWindow');
  const scope = new Proxy({}, {
    has: (_, k) => asked(k),
    get: (_, k) => {
      if (!asked(k)) return undefined;
      if (k === 'itemInfoWindow') return { isOpen: () => open.includes('itemInfoWindow.isOpen') };
      return () => open.includes(k);
    },
  });
  return new Function('scope', `with (scope) { ${body}; return inputBlockReason(); }`)(scope);
}

describe('#861 review: the new item card takes Enter and holds the street keys', () => {
  it('OK wears the Enter mark, the card arms as it opens, and game.js holds the keys under it', () => {
    const win = read('public/js/ui/item-info-window.js');
    assert.match(win, /data-item-info-ok data-enter-primary>/);
    assert.match(win, /armEnterCard\(root\);/);
    const game = read('public/game.js');
    assert.equal(inputBlockReasonWith(game, ['itemInfoWindow.isOpen']), 'item info', 'gameplayInputBlocked holds the avatar');
    assert.equal(inputBlockReasonWith(game), '');
    assert.match(game, /if \(itemInfoWindow\.isOpen\(\)\) \{\n[^\n]*\n\s*keys\.delete\(e\.key\);\n\s*return;/, 'the key handler stops there');
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('in Chrome at 1352x802: Enter closes the card and the street stays put', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'item-info-enter-861 test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  for (const mode of ['1', 'batch']) {
    it(`discoverydemo=${mode}: Space, arrows and E do nothing; Enter is OK`, { timeout: 120_000 }, async () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      const ctx = await chrome.browser.newContext({ viewport: { width: 1352, height: 802 } });
      const tab = await ctx.newPage();
      const errors = [];
      tab.on('pageerror', (e) => errors.push(e.message));
      // Gregarious Grange, standing at its hall door (Enter there is the door's Enter).
      await tab.goto(`${base}/play/?autostart=1&questoffer=off&resetgame=1&doordemo=GLI32G3NUTD100I&doorindex=0&discoverydemo=${mode}`);
      await tab.waitForFunction(() => {
        const el = document.getElementById('item-info');
        return el && !el.hidden && window.groddleQA?.snapshot;
      }, null, { timeout: 60_000 });
      await tab.waitForTimeout(800);
      const look = () => tab.evaluate(() => {
        const s = window.groddleQA.snapshot();
        const el = document.getElementById('item-info');
        return {
          open: Boolean(el && !el.hidden),
          back: Boolean(el?.querySelector('[data-item-info-back]')),
          cls: el?.dataset.itemInfo || '',
          street: s.street?.tsid || s.street,
          x: Math.round(s.player.x),
          y: Math.round(s.player.y),
          vy: s.player.vy,
          menu: s.menu,
        };
      });
      // The reviewer's case: nothing in the card has the focus.
      await tab.evaluate(() => document.activeElement?.blur?.());
      const before = await look();
      assert.equal(before.open, true);
      // #1198 (1c80e02414b, Austin 2026-12-11, as Glitch did): a batch is a card per item, each with its own OK, none behind Back.
      assert.equal(before.back, false, 'no card behind Back');

      await tab.keyboard.press(' ');
      await tab.keyboard.down('ArrowRight');
      await tab.waitForTimeout(500);
      await tab.keyboard.up('ArrowRight');
      await tab.keyboard.press('e');
      await tab.waitForTimeout(300);
      const held = await look();
      assert.equal(held.open, true, 'the card stays up');
      assert.equal(held.menu, '', 'E opens no menu under it');
      assert.ok(Math.abs(held.x - before.x) <= 2, `the arrows do not walk (${before.x} -> ${held.x})`);
      assert.ok(Math.abs(held.y - before.y) <= 2, `Space does not jump (${before.y} -> ${held.y})`);

      // Enter is each card's OK: a batch's next card comes up in its turn (a new item), the last leaves the street.
      const seen = [before.cls];
      let after = before;
      for (let i = 0; i < (mode === 'batch' ? 3 : 1); i += 1) {
        await tab.evaluate(() => document.activeElement?.blur?.());
        await tab.keyboard.press('Enter');
        await tab.waitForTimeout(1200);
        after = await look();
        if (!after.open) break;
        assert.ok(!seen.includes(after.cls), `Enter closes its own card only, and the next is a new item (${seen.join(', ')} -> ${after.cls})`);
        assert.equal(after.back, false, 'no card behind Back');
        seen.push(after.cls);
      }
      if (mode === 'batch') assert.equal(seen.length, 3, `three new items, three cards (${seen.join(', ')})`);
      assert.equal(after.open, false, `Enter is OK (${JSON.stringify(after)})`);
      assert.equal(after.street, before.street, 'and the door behind is not entered');
      assert.equal(after.menu, '', 'nor its menu opened');
      await ctx.close();
      assert.deepEqual(errors, []);
    });
  }
});
