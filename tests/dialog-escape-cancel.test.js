/**
 * callfixes (Austin 2026-12-11, after the DIALOGENTER work): Escape on a card that has a Cancel closed it
 * without running its cancel step. The quest card's Escape (game.js, closeQuestDialogue dismiss) hid the card
 * and skipped onCancel, so a modal yes/no prompt's No never answered (its onChoice waited for good), an offer
 * was never declined and a talk's Close step never ran.
 *
 * Glitch: Escape pressed the card's way out (tinyspeck/glitch-client, CC0: ChoicesDialog.as _escKeyHandler
 * 1472-1497 made the cancel choice, else no choice; QuestConversationUI.as escKeyHandler 410-414 pressed its
 * close button, hide()).
 *
 * Now every card the shared Enter helper knows (js/ui/enter-primary.js) marks its way out with
 * `data-enter-cancel`, and Escape clicks it: exactly what the click does, the cancel step included.
 *
 * Always: the helper's rule on a small page, and each kind of card marks the right control.
 * With Playwright, Chrome at 1386x832: each kind of quest card and quest room card answers Escape as its
 * Cancel or Close does.
 * Run: node --test tests/dialog-escape-cancel.test.js
 * (GRODDLE_PUBLIC_ROOT=<a checkout's public/> runs the browser part against another tree.)
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const enter = await import(pathToFileURL(join(root, 'public/js/ui/enter-primary.js')).href);

// —— A small page: elements with attributes, a parent, and the few lookups the helper makes ——
class Node {
  constructor(tag, attrs = {}, kids = []) {
    this.tagName = tag.toUpperCase();
    this.attrs = { ...attrs };
    this.children = [];
    this.parentElement = null;
    this.hidden = false;
    this.disabled = false;
    this.clicks = 0;
    for (const k of kids) this.append(k);
  }
  append(k) {
    k.parentElement = this;
    this.children.push(k);
  }
  all() {
    return this.children.flatMap((c) => [c, ...c.all()]);
  }
  hasAttribute(k) { return Object.hasOwn(this.attrs, k); }
  getAttribute(k) { return this.hasAttribute(k) ? this.attrs[k] : null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  getClientRects() { return this.hidden ? [] : [{}]; }
  get isConnected() { return true; }
  get ownerDocument() { return null; }
  /** Attribute selectors ([a], [a], ...) and the card selector, which here is any element marked data-card. */
  matches(sel) {
    if (sel === enter.ENTER_CARD_SELECTOR) return this.hasAttribute('data-card');
    if (/input|textarea|select/.test(sel) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(this.tagName)) return true;
    return sel.split(',').some((one) => {
      const m = /^\s*\[([\w-]+)\]\s*$/.exec(one);
      return m ? this.hasAttribute(m[1]) : false;
    });
  }
  closest(sel) {
    for (let n = this; n; n = n.parentElement) if (n.matches(sel)) return n;
    return null;
  }
  querySelectorAll(sel) {
    return this.all().filter((n) => n.matches(sel));
  }
  contains(n) {
    for (let x = n; x; x = x.parentElement) if (x === this) return true;
    return false;
  }
  click() { this.clicks += 1; }
}

function page(...cards) {
  const body = new Node('body', {}, cards);
  return {
    body,
    activeElement: body,
    querySelectorAll: (sel) => body.querySelectorAll(sel),
  };
}
const esc = (extra = {}) => ({ type: 'keydown', key: 'Escape', target: null, ...extra });

describe('callfixes: Escape clicks the card\'s marked way out (js/ui/enter-primary.js)', () => {
  it('the marked control of the topmost card, shown and pressable; none marked is the card\'s own Escape', () => {
    const yes = new Node('button', { [enter.ENTER_PRIMARY]: '' });
    const no = new Node('button', { [enter.ENTER_CHOICE]: '' });
    const card = new Node('div', { 'data-card': '' }, [yes, no]);
    const doc = page(card);
    assert.equal(enter.enterEscapeTarget(esc(), { doc }), null, 'nothing marked: the card\'s own Escape and the game\'s go on');
    enter.setEnterCancel(card, no);
    assert.equal(enter.enterEscapeTarget(esc(), { doc }), no);
    assert.equal(enter.enterCancelButton(card), no);
    // One per card: marking another takes it off the first.
    enter.setEnterCancel(card, yes);
    assert.deepEqual([yes.hasAttribute(enter.ENTER_CANCEL), no.hasAttribute(enter.ENTER_CANCEL)], [true, false]);
    enter.setEnterCancel(card, no);
    no.hidden = true;
    assert.equal(enter.enterEscapeTarget(esc(), { doc }), null, 'a hidden way out is none');
    no.hidden = false;
    no.disabled = true;
    assert.equal(enter.enterEscapeTarget(esc(), { doc }), null, 'nor a disabled one');
    no.disabled = false;
    enter.setEnterCancel(card, null);
    assert.equal(enter.enterCancelButton(card), null, 'null marks none');
  });

  it('a plain Escape only: never typed in a field, never with a modifier, never another key', () => {
    const no = new Node('button', { [enter.ENTER_CANCEL]: '' });
    const field = new Node('input');
    const doc = page(new Node('div', { 'data-card': '' }, [no, field]));
    assert.equal(enter.enterEscapeTarget(esc(), { doc }), no);
    assert.equal(enter.enterEscapeTarget(esc({ target: field }), { doc }), null, 'the chat box keeps its Escape');
    for (const k of ['shiftKey', 'ctrlKey', 'altKey', 'metaKey', 'isComposing']) assert.equal(enter.enterEscapeTarget(esc({ [k]: true }), { doc }), null, k);
    assert.equal(enter.enterEscapeTarget(esc({ key: 'Enter' }), { doc }), null);
    assert.equal(enter.enterEscapeTarget(esc({ type: 'keyup' }), { doc }), null);
  });

  it('installed ahead of the game\'s keys: Escape clicks the way out once and goes no further; a held one presses once', () => {
    const no = new Node('button', { [enter.ENTER_CANCEL]: '' });
    const doc = page(new Node('div', { 'data-card': '' }, [no]));
    const listeners = [];
    const win = { document: doc, addEventListener: (type, fn, capture) => listeners.push({ type, fn, capture }) };
    assert.equal(enter.installEnterPrimary(win), true);
    assert.deepEqual(listeners.map((l) => [l.type, l.capture]), [['keydown', true]]);
    const fire = (extra = {}) => {
      const ev = { ...esc(extra), stopped: false, prevented: false, preventDefault() { this.prevented = true; }, stopImmediatePropagation() { this.stopped = true; } };
      listeners[0].fn(ev);
      return ev;
    };
    const ev = fire();
    assert.equal(no.clicks, 1);
    assert.deepEqual([ev.prevented, ev.stopped], [true, true], 'the game\'s own Escape never also runs');
    const held = fire({ repeat: true });
    assert.equal(no.clicks, 1, 'a repeat is eaten, not pressed again');
    assert.equal(held.stopped, true);
  });
});

describe('callfixes: every kind of card marks the control its Cancel or Close is', () => {
  it('the quest card: its X where it shows (an emergency\'s dismiss, the Quests dialog\'s close), else Cancel', () => {
    const game = read('public/game.js');
    assert.match(game, /setEnterCancel\(modal, closeX && !closeX\.hidden \? closeX : cancel && !cancel\.hidden \? cancel : null\);\n\s*const wasHidden = modal\.hidden;/);
    // Cancel and the X run the cancel step; the Escape branch's own close is left for a card with neither.
    assert.match(game, /getElementById\('quest-dialogue-cancel'\)\?\.addEventListener\('click', \(\) =>\n\s*closeQuestDialogue\(\{ cancel: true \}\)/);
  });

  it('a quest room\'s card: its cancel choice on the page that shows it, else a conversation\'s X', () => {
    const src = read('public/js/features/quest-instances-feature.js');
    assert.match(src, /if \(last && cancel !== undefined && opt\.value !== undefined && opt\.value === cancel && !wayOut\) wayOut = b;/);
    assert.match(src, /setEnterCancel\(dialog\.modal, wayOut \|\| \(cancel === undefined && look === 'conversation' \? dialog\.close : null\)\);/);
  });

  it('the party card: the choice marked cancel', () => {
    assert.match(read('public/js/features/party-spaces-feature.js'), /if \(b === m\.cancel\) wayOut = btn;\n\s*\}\n[^\n]*\n\s*setEnterCancel\(m\.el, wayOut\);/);
  });

  it('the Rube\'s trade: No thanks, or OK', () => {
    const src = read('public/js/features/rube-feature.js');
    assert.match(src, /data-rube="no" data-enter-cancel>/);
    assert.match(src, /data-rube="ok" data-enter-cancel>OK/);
  });

  it('Get Info, What\'s new and the Rook museum\'s lesson pages: their close X', () => {
    assert.match(read('public/js/ui/item-info-window.js'), /data-item-info-close data-enter-cancel aria-label="Close \(Esc\)">/);
    assert.match(read('public/js/ui/whats-new-window.js'), /class: 'wn-close', [^\n]*'data-enter-cancel': ''/);
    for (const f of ['public/play/index.html', 'public/play/online/index.html']) {
      assert.match(read(f), /id="rook-museum-exhibit-close" class="rook-museum-exhibit-close" aria-label="Close" data-enter-cancel>/, f);
    }
  });
});

let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('in Chrome at 1386x832: Escape does what each card\'s Cancel or Close does', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  const pub = process.env.GRODDLE_PUBLIC_ROOT || join(root, 'public');
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'dialog-escape-cancel test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: pub });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('modern: a prompt\'s No, an offer\'s decline, a talk\'s Close, a quest room\'s Never mind and X; an emergency is dismissed unanswered', { timeout: 120_000 }, async () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const ctx = await chrome.browser.newContext({ viewport: { width: 1386, height: 832 } });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    try {
      await tab.goto(`${base}/play/?autostart=1&questoffer=off&resetgame=1&ui=modern`);
      await tab.waitForFunction(() => window.groddleQA?.escapeCard && window.groddleQA?.snapshot()?.street, null, { timeout: 60_000 });
      await tab.waitForTimeout(1500);
      const run = async (kind) => {
        const id = await tab.evaluate((k) => window.groddleQA.escapeCard(k), kind);
        await tab.waitForFunction((i) => document.getElementById(i)?.hidden === false, id, { timeout: 8000 });
        // Past the card's opening gate (ENTER_ARM_MS), as a player reads it.
        await tab.waitForTimeout(500);
        const way = await tab.evaluate((i) => document.querySelector(`#${i} [data-enter-cancel]`)?.textContent?.trim() || document.querySelector(`#${i} [data-enter-cancel]`)?.getAttribute('aria-label') || '', id);
        await tab.keyboard.press('Escape');
        await tab.waitForTimeout(400);
        return tab.evaluate((i) => ({ open: document.getElementById(i)?.hidden === false, said: document.querySelector('canvas')?.dataset.qaCard ?? null }), id).then((r) => ({ ...r, way }));
      };
      const prompt = await run('prompt');
      assert.deepEqual(prompt, { open: false, said: 'chose:no', way: 'No' }, 'a yes/no prompt: Escape is its No');
      const offer = await run('offer');
      assert.deepEqual([offer.open, offer.said], [false, 'declined'], `an offer: Escape declines, as its X and Not right now do (${JSON.stringify(offer)})`);
      const urgent = await run('urgent');
      assert.deepEqual([urgent.open, urgent.said], [false, ''], 'an emergency: dismissed unanswered (ticket 21), as its X does');
      const talk = await run('talk');
      assert.deepEqual(talk, { open: false, said: 'closed', way: 'Close' }, 'a talk: Escape is its Close, its step run');
      const qi = await run('qi');
      assert.deepEqual(qi, { open: false, said: 'chose:cancel', way: 'Never mind' }, 'a quest room\'s choices: Escape is Never mind');
      const qitalk = await run('qitalk');
      assert.deepEqual([qitalk.open, qitalk.said], [false, 'chose:null'], 'a quest room\'s conversation: its X, no choice');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close().catch(() => {});
    }
  });
});
