/**
 * #1694: a group hall's Bulletin Board had no Close button, only Escape or a click outside. Its card came
 * to mountNoteView (js/note-view.js) without one and nothing asked for it; the Library's Card Catalog and
 * the Mystery Seed's card were the same. mountNoteView now gives any card without a Close or Cancel a
 * Close row at its foot, in sight while the words scroll (#1589).
 *
 * Run: node --test tests/note-view-close-1694.test.js (Chrome; GRODDLE_TEST_PURE=1 skips that part)
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Just enough of an element for note-view.js. */
class Node {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.attrs = {};
    this.on = {};
    this.style = {};
    this.className = '';
    this.textContent = '';
    this.hidden = false;
    this.parentElement = null;
    this.classList = { contains: (c) => this.className.split(' ').includes(c) };
  }

  setAttribute(k, v) { this.attrs[k] = String(v); }

  appendChild(n) {
    n.parentElement?.removeChild(n);
    n.parentElement = this;
    this.children.push(n);
    return n;
  }

  removeChild(n) {
    this.children = this.children.filter((c) => c !== n);
    n.parentElement = null;
  }

  addEventListener(type, fn) { this.on[type] = fn; }

  buttons() { return this.children.flatMap((c) => (c.tagName === 'BUTTON' ? [c] : c.buttons())); }
}

describe('#1694 every card in the note window has a way out (pure)', () => {
  let view;
  const had = globalThis.document;
  before(async () => {
    const body = new Node('body');
    globalThis.document = {
      body,
      head: new Node('head'),
      createElement: (t) => new Node(t),
      getElementById: () => null,
      addEventListener() {},
      removeEventListener() {},
      querySelector: () => null,
    };
    view = await import('../public/js/note-view.js?v=309ed2ae');
  });
  after(() => {
    view.closeNoteView();
    globalThis.document = had;
  });

  const cardWith = (...labels) => {
    const card = new Node('div');
    card.className = 'note-card';
    for (const label of labels) {
      const b = new Node('button');
      b.textContent = label;
      card.appendChild(b);
    }
    return card;
  };
  const labels = (card) => card.buttons().map((b) => b.textContent);

  it('a card without one gets a Close as its last row, and it closes the window', () => {
    let closed = 0;
    const card = cardWith('Post note', 'End vote');
    view.mountNoteView(card, { label: 'Board', onClose: () => { closed += 1; } });
    assert.deepEqual(labels(card), ['Post note', 'End vote', 'Close']);
    assert.equal(card.children.at(-1).className, 'note-actions', 'the row the stylesheet pins to the foot');
    assert.equal(view.noteViewOpen(), true);
    card.buttons().at(-1).on.click();
    assert.equal(view.noteViewOpen(), false);
    assert.equal(closed, 1);
  });

  it('a card with its own Close or Cancel is left alone, and mounting a card twice adds one row', () => {
    for (const own of ['Close', 'Cancel']) {
      const card = cardWith('Save', own);
      view.mountNoteView(card);
      assert.deepEqual(labels(card), ['Save', own]);
    }
    const card = cardWith('Read');
    view.mountNoteView(card);
    view.mountNoteView(card);
    assert.deepEqual(labels(card), ['Read', 'Close']);
  });

  it('a Close in a hidden part, or one that ends a vote, is not a way out', () => {
    const card = cardWith('Close vote');
    const tab = cardWith('Cancel');
    tab.hidden = true;
    card.appendChild(tab);
    view.mountNoteView(card);
    assert.deepEqual(labels(card), ['Close vote', 'Cancel', 'Close']);
  });

  it('a motion\'s button says End vote', () => {
    const src = readFileSync(join(root, 'public/js/features/hall-goals-feature.js'), 'utf8');
    assert.match(src, /'data-hall-motion-close': String\(m\.id\) \}, HALL_GOALS_TEXT\.motionsCloseVote\)/);
    assert.match(readFileSync(join(root, 'public/js/hall-goals.js'), 'utf8'), /motionsCloseVote: 'End vote'/);
  });
});

let chromium = null;
if (process.env.GRODDLE_TEST_PURE !== '1') {
  try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }
}

describe('#1694 in Chrome: one Close in sight without scrolling', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  const DESK = { width: 1386, height: 832 };
  const PHONE = { width: 390, height: 844 };
  let server = null;
  let chrome = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'note-view-close-1694 test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  async function open(query, viewport = DESK) {
    const ctx = await chrome.browser.newContext({ viewport });
    await ctx.addInitScript(() => localStorage.setItem('groddle-play-device', 'qa-game'));
    const tab = await ctx.newPage();
    await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&questoffer=off&halldemo=mansion${query}`, { waitUntil: 'load' });
    return { ctx, tab };
  }

  /** The card's Close and Cancel buttons that a player can see, and whether a press there lands on one. */
  async function oneWayOut(tab, what) {
    const seen = await tab.evaluate(() => {
      const card = document.querySelector('.note-view .note-card');
      const box = card.getBoundingClientRect();
      return [...card.querySelectorAll('button')].filter((b) => /^(Close|Cancel)$/.test(b.textContent) && b.getClientRects().length).map((b) => {
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { text: b.textContent, inCard: r.top >= box.top && r.bottom <= box.bottom + 0.5 && r.bottom <= innerHeight, pressed: hit === b };
      });
    });
    assert.deepEqual(seen, [{ text: 'Close', inCard: true, pressed: true }], what);
  }

  async function closes(tab) {
    await tab.click('.note-view .note-card > .note-actions:last-child button:text-is("Close")');
    assert.equal(await tab.locator('.note-view').count(), 0, 'Close closes the window');
  }

  for (const [name, viewport] of [['1386 x 832', DESK], ['390 x 844', PHONE]]) {
    it(`the hall's Bulletin Board at ${name}: both tabs, and after each redraw`, { timeout: 120_000 }, async () => {
      const { ctx, tab } = await open('&hallstart=street&hallgoalsopen=board', viewport);
      try {
        await tab.waitForSelector('[data-hall-board-panel="bulletin"] .hall-board-note-body', { timeout: 60_000 });
        await oneWayOut(tab, 'Bulletin');
        await tab.fill('.note-view [data-hall-board-panel="bulletin"] textarea', 'Tea at noon');
        await tab.click('.note-view button:text-is("Post note")');
        await tab.waitForSelector('.hall-board-note-body:text-is("Tea at noon")');
        await oneWayOut(tab, 'after a note is posted');
        await tab.click('[data-hall-board-tab="votes"]');
        await oneWayOut(tab, 'Motions & Votes');
        await tab.click('[data-hall-motion-close]:text-is("End vote")');
        await tab.waitForSelector('[data-hall-motion-close]', { state: 'detached' });
        await oneWayOut(tab, 'after a vote ends');
        await closes(tab);
      } finally {
        await ctx.close();
      }
    });
  }

  it('the Mystery Seed\'s card', { timeout: 120_000 }, async () => {
    const { ctx, tab } = await open('&hallstart=street&hallseed=sprout&hallgoalsopen=seed');
    try {
      await tab.waitForSelector('.note-view [data-hall-goal-seed]', { timeout: 60_000 });
      await oneWayOut(tab, 'seed');
      await closes(tab);
    } finally {
      await ctx.close();
    }
  });

  it('the Library\'s Card Catalog, searched too; a bay keeps the one Close it had', { timeout: 120_000 }, async () => {
    const { ctx, tab } = await open('&halllib=built&hallstart=library');
    try {
      await tab.waitForFunction(() => globalThis.groddleHallLibrary, null, { timeout: 60_000 });
      await tab.evaluate(() => globalThis.groddleHallLibrary.openCardCatalog());
      await tab.waitForSelector('.note-view [data-catalog-book]');
      await oneWayOut(tab, 'catalog');
      await tab.fill('[data-catalog-search]', 'zzzz');
      await tab.waitForSelector('[data-catalog-no-match]');
      await oneWayOut(tab, 'catalog with no match');
      await closes(tab);
      await tab.evaluate(() => { globalThis.groddleHallLibrary.openBay(1); });
      await tab.waitForSelector('.note-view .book-shelf');
      await oneWayOut(tab, 'bay');
    } finally {
      await ctx.close();
    }
  });
});
