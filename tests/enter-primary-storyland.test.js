/**
 * ENTERKEY (Austin 2026-12-01, on live, desktop ~2000x1300, Storyland's "Act I · scene 1 of 3 / The
 * Greedy Street Spirit" card with one blue Continue): "These popups, the enter key does progress the
 * dialogs", read as: it does not. On v0.87.0 Enter and Space did nothing on that card (nor on any
 * conversation, offer or prompt in the quest card): game.js's key handler stopped at an open quest card
 * and the Continue button never had the focus, the act's wall button being pressed on the street.
 * Glitch: Enter made a card's focused choice, the first by default (ChoicesDialog.as _enterHandler
 * 1050-1054, default choice 804-815; QuestConversationUI.as enterKeyHandler 417-428).
 *
 * Always: the pure rules (js/ui/enter-primary.js) and the marks on each card.
 * With Playwright: Chrome at 1352x802, Modern and Classic: Enter and Space answer Storyland's act card
 * with no jump and no menu, a held Enter answers it once (js/key-repeat.js drops its repeats), and the
 * What's new window's Got it takes Enter.
 * Run: node --test tests/enter-primary-storyland.test.js
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const load = (p) => (existsSync(join(root, p)) ? import(pathToFileURL(join(root, p)).href) : Promise.resolve(null));

describe('ENTERKEY: one helper presses a card\'s primary button (js/ui/enter-primary.js)', () => {
  it('a plain first Enter, or Space; never typed in a field, a repeat, a modified key or an input method', async () => {
    const m = await load('public/js/ui/enter-primary.js');
    assert.ok(m, 'js/ui/enter-primary.js exists');
    const key = (o) => ({ type: 'keydown', target: { matches: () => false }, ...o });
    assert.equal(m.enterPrimaryKey(key({ key: 'Enter' })), 'enter');
    assert.equal(m.enterPrimaryKey(key({ key: ' ' })), 'space');
    assert.equal(m.enterPrimaryKey(key({ key: 'Enter', repeat: true })), null, 'a held key never presses again');
    for (const mod of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey']) assert.equal(m.enterPrimaryKey(key({ key: 'Enter', [mod]: true })), null, mod);
    assert.equal(m.enterPrimaryKey(key({ key: 'Enter', isComposing: true })), null);
    assert.equal(m.enterPrimaryKey(key({ key: 'Enter', target: { matches: (s) => s.includes('input') } })), null, 'the chat box keeps its Enter');
    assert.equal(m.enterPrimaryKey(key({ key: 'e' })), null);
  });

  it('every card wears the mark on its safe primary only', () => {
    const game = read('public/game.js');
    // The quest card: every page answers Enter (DIALOGENTER, tests/dialog-enter-bubble-tree.test.js): a talk's
    // answer, an offer's accept, a one-button card's Continue; a yes/no prompt starts on its way out.
    assert.match(game, /next\.toggleAttribute\(ENTER_PRIMARY, enter\.primary === 'next'\);/);
    assert.match(game, /if \(wasHidden\) armEnterCard\(modal\);/);
    assert.match(game, /installEnterPrimary\(window\);/);
    // Make's finished pane: Done (or back), never Make more.
    assert.match(game, /data-mr-done data-enter-primary>Done</);
    assert.doesNotMatch(game, /data-mr-more[^>]*data-enter-primary/);
    assert.match(read('public/js/ui/whats-new-window.js'), /'data-whats-new-done': '', 'data-enter-primary': ''/);
    const qi = read('public/js/features/quest-instances-feature.js');
    assert.match(qi, /const primaryAt = Math\.max\(0, opts\.findIndex\(\(o\) => o\.current\)\);/);
    assert.match(qi, /b\.setAttribute\(i === primaryAt \? ENTER_PRIMARY : ENTER_CHOICE, ''\);/);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('in Chrome at 1352x802: Storyland\'s act card and What\'s new', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'enter-primary-storyland test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  for (const ui of ['modern', 'classic']) {
    it(`${ui}: Enter and Space answer the act card once, with no jump or menu; What\'s new takes Enter`, { timeout: 180_000 }, async () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      const ctx = await chrome.browser.newContext({ viewport: { width: 1352, height: 802 } });
      const tab = await ctx.newPage();
      const errors = [];
      tab.on('pageerror', (e) => errors.push(e.message));
      await tab.goto(`${base}/play/?autostart=1&questoffer=off&resetgame=1&questdemo=greedy&greedyfx=0&ui=${ui}`);
      await tab.waitForFunction(() => document.querySelector('canvas')?.dataset?.greedyStoryStatus && window.groddleQA?.snapshot, null, { timeout: 60_000 });
      await tab.waitForTimeout(2000);
      const card = () => tab.evaluate(() => {
        const s = window.groddleQA.snapshot();
        return {
          open: document.getElementById('quest-dialogue')?.hidden === false,
          kicker: document.getElementById('quest-dialogue-kicker')?.textContent || '',
          steps: document.querySelector('canvas').dataset.greedyStorySteps,
          vy: s.player.vy,
          y: s.player.y,
          menu: s.menu,
        };
      });
      // Walk to the act's wall button and click it, as a player does.
      const pressAct = async () => {
        const btn = (await tab.evaluate(() => window.groddleQA.snapshot())).interactables.find((i) => i.classId === 'greedy_story_button');
        for (let i = 0; i < 100; i++) {
          const px = await tab.evaluate(() => window.groddleQA.snapshot().player.x);
          if (Math.abs(px - btn.x) < 40) break;
          const dir = btn.x > px ? 'ArrowRight' : 'ArrowLeft';
          await tab.keyboard.down(dir);
          await tab.waitForTimeout(80);
          await tab.keyboard.up(dir);
        }
        await tab.waitForTimeout(300);
        const b = (await tab.evaluate(() => window.groddleQA.snapshot())).interactables.find((i) => i.classId === 'greedy_story_button');
        await tab.mouse.click(b.page.x, b.page.y);
        await tab.waitForFunction(() => document.getElementById('quest-dialogue')?.hidden === false, null, { timeout: 8000 });
        // Past the card's opening gate (ENTER_ARM_MS).
        await tab.waitForTimeout(700);
      };
      await pressAct();
      const first = await card();
      assert.equal(first.kicker, 'Act I · scene 1 of 3');
      await tab.keyboard.press('Enter');
      await tab.waitForTimeout(400);
      const afterEnter = await card();
      assert.equal(afterEnter.open, false, `Enter answers the card (${JSON.stringify(afterEnter)})`);
      assert.equal(afterEnter.menu, '', 'and opens no verb menu');
      assert.equal(afterEnter.steps, '1,0,0,0,0', 'one scene, not two');

      await pressAct();
      assert.equal((await card()).kicker, 'Act I · scene 2 of 3');
      const yBefore = (await card()).y;
      await tab.keyboard.press(' ');
      await tab.waitForTimeout(400);
      const afterSpace = await card();
      assert.equal(afterSpace.open, false, 'Space answers a one-button card');
      assert.ok(Math.abs(afterSpace.y - yBefore) < 2 && Math.abs(afterSpace.vy) < 0.01, 'and the avatar does not jump');

      await pressAct();
      assert.equal((await card()).kicker, 'Act I · scene 3 of 3');
      for (let i = 0; i < 8; i++) await tab.keyboard.down('Enter');
      await tab.keyboard.up('Enter');
      await tab.waitForTimeout(500);
      const held = await card();
      assert.equal(held.open, false, 'a held Enter answers the card');
      assert.equal(held.steps, '3,0,0,0,0', 'once: no second press of the act button through its menu');
      assert.equal(held.menu, '');

      // What's new: Got it takes Enter (the window opens on its heading), on an ordinary street.
      await tab.goto(`${base}/play/?autostart=1&questoffer=off&resetgame=1&ui=${ui}`);
      await tab.waitForFunction(() => window.groddleQA?.snapshot && document.getElementById('overlay')?.classList.contains('hidden') && !document.body.classList.contains('is-booting'), null, { timeout: 60_000 });
      await tab.waitForTimeout(2500);
      await tab.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click(); });
      await tab.evaluate(() => document.getElementById('whats-new-btn')?.click());
      const wnOpen = () => tab.evaluate(() => { const s = document.getElementById('whats-new-shade'); return Boolean(s && !s.hidden && s.getClientRects().length); });
      await tab.waitForFunction(() => { const s = document.getElementById('whats-new-shade'); return s && !s.hidden; }, null, { timeout: 8000 });
      await tab.waitForTimeout(500);
      await tab.keyboard.press('Enter');
      await tab.waitForTimeout(400);
      assert.equal(await wnOpen(), false, 'Enter is Got it');
      await ctx.close();
      assert.deepEqual(errors, []);
    });
  }
});
