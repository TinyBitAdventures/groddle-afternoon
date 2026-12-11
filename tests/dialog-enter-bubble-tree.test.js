/**
 * DIALOGENTER (Austin 2026-12-11, live, desktop Chrome ~1400 wide, Modern): "Some conversations like this
 * one don't advance with the 'enter' key. Can that be fixed?" His picture: a Bubble Tree's talk card on
 * Louise Pasture ("One Tree Claims To Know the Unknowable", one blue answer, a Close under it). Enter did
 * nothing: the quest card gave Enter only to a card with one button (game.js renderQuestDialogueBeat,
 * `offerCard || oneChoice`), and a tree's talk has a second, Close (conversations-feature startConversation).
 *
 * Glitch: Enter made the focused choice, the first by default (tinyspeck/glitch-client, CC0: ChoicesDialog.as
 * default choice 804-815, _enterHandler 1050-1054); the arrows moved the focus and wrapped (1415-1418,
 * _focusNextChoice / _focusPrevChoice 1078-1092); Escape made the cancel choice or closed (1472-1497).
 *
 * Always: the pure rules (js/ui/enter-primary.js questCardEnter, enterMoveKey) and the talk marks.
 * With Playwright, Chrome at 1386x832, Modern and Classic (one browser lock per skin): on Louise Pasture
 * the Bubble Tree's talk pages with Enter only, a held Enter turns one page, the arrows move the ring to
 * Close and back, Enter on the last page finishes the talk; the Fruit Tree's talk closes on Escape.
 * Run: node --test tests/dialog-enter-bubble-tree.test.js
 * (GRODDLE_PUBLIC_ROOT=<a checkout's public/> runs the browser part against another tree, e.g. main.)
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const enter = await import(pathToFileURL(join(root, 'public/js/ui/enter-primary.js')).href);
const { CONVERSATIONS } = await import(pathToFileURL(join(root, 'public/js/conversations-data.js')).href);

const STREET = 'GLIFIG7BP8G1MU9'; // Louise Pasture: two Bubble Trees, three Fruit Trees (street-ecology.json)
const BUBBLE = 'one_tree_claims_to_know_the_unknowable_2'; // trant_bubble.js 710-778, five pages
const FRUIT = 'brief_thoughts_of_the_fruit_tree_1';

describe('DIALOGENTER: the rule for the quest card (js/ui/enter-primary.js)', () => {
  it('a talk with a Close starts on its answer; a yes/no prompt on its way out; an offer on its accept', () => {
    assert.deepEqual(enter.questCardEnter({ mode: 'script', talk: true, cancelShown: true }), { primary: 'next' }, 'the Bubble Tree: Enter answers');
    assert.deepEqual(enter.questCardEnter({ mode: 'script', cancelShown: false }), { primary: 'next' }, 'one button: Continue');
    assert.deepEqual(enter.questCardEnter({ mode: 'offer', cancelShown: true }), { primary: 'next' }, 'an offer: accept');
    assert.deepEqual(enter.questCardEnter({ mode: 'script', offer: true, cancelShown: true }), { primary: 'next' });
    assert.deepEqual(enter.questCardEnter({ mode: 'script', cancelShown: true }), { primary: 'cancel' }, 'Set free? Enter is No until the ring moves');
    assert.deepEqual(enter.questCardEnter({ mode: 'script', talk: true, danger: true, cancelShown: true }), { primary: 'cancel' }, 'selling a home: Keep it');
  });

  it('the arrows and Tab move the ring; never typed in a field, never with Ctrl, Alt or Cmd', () => {
    const key = (o) => ({ type: 'keydown', target: { matches: () => false }, ...o });
    assert.equal(enter.enterMoveKey(key({ key: 'ArrowRight' })), 1);
    assert.equal(enter.enterMoveKey(key({ key: 'ArrowDown' })), 1);
    assert.equal(enter.enterMoveKey(key({ key: 'ArrowLeft' })), -1);
    assert.equal(enter.enterMoveKey(key({ key: 'ArrowUp' })), -1);
    assert.equal(enter.enterMoveKey(key({ key: 'Tab' })), 1);
    assert.equal(enter.enterMoveKey(key({ key: 'Tab', shiftKey: true })), -1);
    assert.equal(enter.enterMoveKey(key({ key: 'ArrowRight', shiftKey: true })), 0);
    assert.equal(enter.enterMoveKey(key({ key: 'ArrowRight', repeat: true })), 0, 'a held walk key never spins the ring');
    for (const mod of ['ctrlKey', 'metaKey', 'altKey']) assert.equal(enter.enterMoveKey(key({ key: 'ArrowRight', [mod]: true })), 0, mod);
    assert.equal(enter.enterMoveKey(key({ key: 'ArrowLeft', target: { matches: (s) => s.includes('input') } })), 0, 'the chat box keeps its arrows');
    assert.equal(enter.enterMoveKey(key({ key: '1' })), 0, 'no number keys: no Glitch conversation took them');
  });

  it('trees, rocks and the other tellers, Street Spirits and the vendor chats are talks', () => {
    assert.match(read('public/js/features/conversations-feature.js'), /cancelLabel: 'Close',\n\s+\/\/ DIALOGENTER[^\n]*\n\s+talk: true,/);
    assert.match(read('public/js/features/street-spirits-feature.js'), /cancelLabel: 'Close',\n\s+\/\/ DIALOGENTER[^\n]*\n\s+talk: true,/);
    assert.equal((read('public/js/features/vendor-npcs-feature.js').match(/talk: true,/g) || []).length, 2);
    const game = read('public/game.js');
    assert.match(game, /talk: questDialogueState\.talk === true,/);
    assert.match(game, /next\.toggleAttribute\(ENTER_PRIMARY, enter\.primary === 'next'\);/);
    assert.match(game, /cancel\.toggleAttribute\(ENTER_CHOICE, enter\.primary !== 'cancel'\);/);
    assert.match(game, /resetEnterHighlight\(modal\);/);
    assert.ok(CONVERSATIONS[BUBBLE]?.tellers.includes('trant_bubble') && CONVERSATIONS[BUBBLE].steps.length === 5);
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('in Chrome at 1386x832: the Bubble Tree talks with Enter only', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  const pub = process.env.GRODDLE_PUBLIC_ROOT || join(root, 'public');
  const pages = CONVERSATIONS[BUBBLE].steps.map((s) => s.text);
  const pageOf = (copy) => pages.findIndex((t) => copy.replace(/\s+/g, ' ').trim().startsWith(t.replace(/\s+/g, ' ').trim().slice(0, 24)));

  for (const ui of ['modern', 'classic']) {
    it(`${ui}: Enter pages through, a held Enter turns one page, the arrows move the ring, Escape closes`, { timeout: LOCK_WAIT_MS + 240_000 }, async () => {
      const { openBrowser } = await import('../tools/qa/browser.mjs');
      const { startServer } = await import('../tools/qa/serve.mjs');
      const server = await startServer({ root: pub });
      const chrome = await openBrowser({ label: `dialog-enter ${ui}`, waitMs: LOCK_WAIT_MS });
      try {
        const base = `http://127.0.0.1:${server.address().port}`;
        const ctx = await chrome.browser.newContext({ viewport: { width: 1386, height: 832 } });
        const tab = await ctx.newPage();
        const errors = [];
        tab.on('pageerror', (e) => errors.push(e.message));
        const card = () => tab.evaluate(() => {
          const m = document.getElementById('quest-dialogue');
          const c = document.querySelector('canvas')?.dataset || {};
          const lit = m?.querySelector('[data-enter-highlight]');
          return {
            open: m?.hidden === false,
            kicker: document.getElementById('quest-dialogue-kicker')?.textContent || '',
            copy: document.getElementById('quest-dialogue-copy')?.textContent || '',
            lit: lit ? lit.id : '',
            ring: lit ? getComputedStyle(lit).outlineStyle : '',
            active: c.convoActive || '',
            last: c.convoLast || '',
            completed: c.convoCompleted || '',
          };
        });
        const talk = async (id) => {
          await tab.goto(`${base}/play/?autostart=1&questoffer=off&resetgame=1&streetdemo=${STREET}&convodemo=${id}&convoautoplay=talk&ui=${ui}`);
          await tab.waitForFunction(() => document.getElementById('quest-dialogue')?.hidden === false, null, { timeout: 90_000 });
          // Past the card's opening gate (ENTER_ARM_MS).
          await tab.waitForTimeout(700);
        };

        await talk(BUBBLE);
        const first = await card();
        assert.equal(first.kicker, 'Bubble Tree', JSON.stringify(first));
        assert.equal(pageOf(first.copy), 0, first.copy);
        await tab.keyboard.press('Enter');
        await tab.waitForTimeout(300);
        const second = await card();
        assert.equal(pageOf(second.copy), 1, `Enter answers the Bubble Tree (${JSON.stringify(second)})`);
        assert.equal(first.lit, 'quest-dialogue-next', 'the first page rings its answer');
        assert.equal(second.lit, 'quest-dialogue-next', 'the answer wears the ring');
        assert.equal(second.ring, 'solid', 'a visible ring');

        for (let i = 0; i < 8; i++) await tab.keyboard.down('Enter');
        await tab.keyboard.up('Enter');
        await tab.waitForTimeout(300);
        assert.equal(pageOf((await card()).copy), 2, 'a held Enter turns one page, not five');

        await tab.keyboard.press('ArrowRight');
        assert.equal((await card()).lit, 'quest-dialogue-cancel', 'the arrow moves the ring to Close');
        await tab.keyboard.press('ArrowRight');
        assert.equal((await card()).lit, 'quest-dialogue-next', 'and wraps');
        await tab.keyboard.press('Enter');
        await tab.waitForTimeout(300);
        assert.equal(pageOf((await card()).copy), 3);
        assert.equal((await card()).lit, 'quest-dialogue-next', 'a new page starts on the answer');
        await tab.keyboard.press('Enter');
        await tab.waitForTimeout(300);
        assert.equal(pageOf((await card()).copy), 4);
        await tab.keyboard.press('Enter');
        await tab.waitForTimeout(800);
        const done = await card();
        assert.equal(done.open, false, `the last Enter ends the talk (${JSON.stringify(done)})`);
        assert.ok(done.completed.split(',').includes(BUBBLE), done.completed);

        await talk(FRUIT);
        assert.equal((await card()).kicker, 'Fruit Tree');
        await tab.keyboard.press('Escape');
        await tab.waitForTimeout(800);
        const shut = await card();
        assert.equal(shut.open, false, 'Escape closes the talk');
        assert.equal(shut.last, `closed:${FRUIT}`);
        await ctx.close();
        assert.deepEqual(errors, []);
      } finally {
        await chrome.close();
        await server.stop();
      }
    });
  }
});
