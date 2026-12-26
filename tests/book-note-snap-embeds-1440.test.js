/**
 * #1440 / I269: Inline Snap embeds inside Group Library books and Notes via allowlisted
 * Groddle Snap URLs (js/snap-links.js, js/note-view.js, js/book-view.js, js/books.js,
 * js/features/chat-snaps-feature.js, js/ui/chat-snap-viewer.js, js/features/hall-goals-feature.js).
 *
 * Covers:
 * - Allowlisted Groddle Snap URL parsing & inline rendering in Notes and Group Library books
 * - Preservation of plain-text notes and books (identical rendering, zero extra DOM)
 * - Strict XSS & security rejection of non-Groddle, malicious, javascript:, data:, HTML, and arbitrary image URLs
 * - Moderation & privacy safety: hidden/deleted/moderated Snaps show "Snap not available" with no image and no link
 * - Click behavior: opens the shared Snap viewer scoped to the note/book card; Escape closes viewer before note/book
 * - Authoring UX hints in Note editor and Book bind editor (no em-dashes or en-dashes)
 *
 * Run: node --test tests/book-note-snap-embeds-1440.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  SNAP_CARDS_MAX,
  SNAP_OPEN_EVENT,
  SNAP_TEXT,
  appendSnapRichText,
  cleanCard,
  createSnapCardLoader,
  setSnapCardLoader,
  snapEmbedSegments,
  snapHostsFor,
} from '../public/js/snap-links.js?v=413ce5e8';
import { closeNoteView, noteViewOpen, openNoteView } from '../public/js/note-view.js?v=309ed2ae';
import { openBindView, openBookReader } from '../public/js/book-view.js?v=a4d79097';
import { BOOK_TEXT, bindBook, readerLeaves } from '../public/js/books.js?v=a5500ec0';
import { clickChatSnap, openChatSnap } from '../public/js/features/chat-snaps-feature.js?v=24a87818';
import { chatSnapGallery, chatSnapViewer } from '../public/js/ui/chat-snap-viewer.js?v=e8ccb48a';
import { FakeEl, page } from './social-fake-dom.js';

const LIVE = snapHostsFor('groddleafternoon.com');

const siteCard = (id, more = {}) => ({
  id,
  small: `/players/7/snaps/${id}/small`,
  picture: `/players/7/snaps/${id}/picture`,
  width: 640,
  height: 360,
  caption: `Snap caption ${id}`,
  line: 'Hechey Track, Groddle Forest · December 18, 2026 · by Zz Flask',
  owner: { name: 'Zz Flask', page: '/players/zz-flask/' },
  at: '2026-12-18T10:00:00Z',
  page: `/players/zz-flask/snaps/${id}/`,
  mine: false,
  shown: true,
  hidden: false,
  ...more,
});

class DomEl extends FakeEl {
  constructor(tag, doc) {
    super(tag);
    this.ownerDocument = doc;
  }
  appendChild(kid) {
    this.append(kid);
    return kid;
  }
  set innerHTML(_v) {
    this.children = [];
  }
  get innerHTML() {
    return '';
  }
}

function setupDom({ host = 'groddleafternoon.com' } = {}) {
  const { doc } = page();
  const winListeners = {};
  const win = {
    location: { host, href: `https://${host}/play/online/` },
    CustomEvent: globalThis.CustomEvent,
    navigator: { clipboard: { writeText: async () => {} } },
    addEventListener(type, fn) { (winListeners[type] ||= []).push(fn); },
    removeEventListener(type, fn) {
      if (!winListeners[type]) return;
      winListeners[type] = winListeners[type].filter((f) => f !== fn);
    },
    dispatchEvent(e) {
      for (const fn of [...(winListeners[e.type] || [])]) fn(e);
      return !e.defaultPrevented;
    },
  };
  doc.baseURI = `https://${host}/play/online/`;
  doc.defaultView = win;
  doc.createElement = (t) => new DomEl(t, doc);
  doc.head = new DomEl('head', doc);
  doc.body = new DomEl('body', doc);
  doc.removeEventListener = (type, fn) => {
    if (!doc.listeners[type]) return;
    doc.listeners[type] = doc.listeners[type].filter((f) => f !== fn);
  };
  doc.dispatch = (type, init = {}) => {
    const e = { type, defaultPrevented: false, stopped: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...init };
    for (const fn of [...(doc.listeners[type] || [])]) {
      if (!e.stopped) fn(e);
    }
    return e;
  };
  doc.querySelector = (sel) => doc.body.querySelector(sel);
  doc.querySelectorAll = (sel) => doc.body.querySelectorAll(sel);
  doc.getElementById = (id) => doc.body.all().find((n) => n.id === id) || doc.head.all().find((n) => n.id === id) || null;
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.location = win.location;
  globalThis.requestAnimationFrame = (fn) => fn();
  return { doc, win };
}

function fakeLoader(map) {
  const calls = [];
  const loader = createSnapCardLoader({
    fetchCards: async (keys) => {
      calls.push([...keys]);
      return Object.fromEntries(keys.map((k) => [k, Object.hasOwn(map, k) ? map[k] : null]));
    },
    waitMs: 0,
    setTimer: (fn) => setTimeout(fn, 0),
  });
  return { loader, calls };
}

const flush = () => new Promise((r) => setTimeout(r, 15));

afterEach(() => {
  chatSnapViewer()?.close?.({ focus: false });
  closeNoteView({ silent: true });
  setSnapCardLoader(null);
});

describe('allowlisted Groddle Snap URL parsing (snapEmbedSegments)', () => {
  it('parses allowlisted Groddle Snap URLs in document order across supported forms', () => {
    const text = [
      'Before',
      'https://groddleafternoon.com/players/zz-flask/snaps/416/',
      'Middle (www.groddleafternoon.com/players/kid-time.57/snaps/415).',
      'Bare groddleafternoon.com/players/zz-ada/snaps/9?from=book#top!',
      'After',
    ].join('\n');
    const segs = snapEmbedSegments(text, { hosts: LIVE });
    const snaps = segs.filter((s) => s.snap);
    assert.deepEqual(
      snaps.map((s) => s.snap.key),
      ['zz-flask/416', 'kid-time.57/415', 'zz-ada/9'],
    );
    assert.equal(snaps[0].href, 'https://groddleafternoon.com/players/zz-flask/snaps/416/');
    assert.equal(snaps[1].href, 'https://www.groddleafternoon.com/players/kid-time.57/snaps/415');
    assert.equal(snaps[2].href, 'https://groddleafternoon.com/players/zz-ada/snaps/9?from=book#top');
    // Surrounding text and trimmed punctuation stay intact.
    assert.ok(segs[0].text.includes('Before'));
    assert.ok(segs[2].text.includes('Middle ('));
    assert.ok(segs[4].text.startsWith(').'));
    assert.ok(segs[6].text.startsWith('!'));
  });

  it('caps inline Snap embeds at SNAP_CARDS_MAX and leaves extra URLs as plain text', () => {
    const u = (n) => `https://groddleafternoon.com/players/zz-flask/snaps/${n}/`;
    const text = [1, 2, 3, 4, 5, 6].map(u).join('\n');
    const segs = snapEmbedSegments(text, { hosts: LIVE });
    const snaps = segs.filter((s) => s.snap);
    assert.equal(snaps.length, SNAP_CARDS_MAX);
    assert.deepEqual(snaps.map((s) => s.snap.key), ['zz-flask/1', 'zz-flask/2', 'zz-flask/3', 'zz-flask/4']);
    const tail = segs.at(-1);
    assert.ok(!tail.snap && tail.text.includes(u(5)) && tail.text.includes(u(6)));
  });

  it('rejects non-Groddle, arbitrary image, spoofed, and malicious URLs', () => {
    const badInputs = [
      'https://evil.example/players/zz-flask/snaps/416/',
      'https://evil.example/photo.jpg',
      'https://imgur.com/a/fake.png',
      'https://groddleafternoon.com.evil.example/players/zz-flask/snaps/416/',
      'https://groddleafternoon.com@evil.example/players/zz-flask/snaps/416/',
      'https://user:pass@groddleafternoon.com/players/zz-flask/snaps/416/',
      'javascript:alert(1)',
      'javascript:https://groddleafternoon.com/players/zz-flask/snaps/416/',
      'data:image/svg+xml,<svg onload=alert(1)>',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'https://groddleafternoon.com/players/7/snaps/416/picture',
      'https://groddleafternoon.com/players/zz-flask/snaps/0/',
      'https://groddleafternoon.com/players/zz-flask/snaps/04/',
      'https://groddleafternoon.com/players/Zz-Flask/snaps/416/',
      'https://groddleafternoon.com/contribute/',
      'https://groddleafternoon.com/players/zz-flask/',
      '<img src="https://evil.example/x.jpg" onerror="alert(1)">',
      '<a href="javascript:alert(1)">click me</a>',
      'xhttps://groddleafternoon.com/players/zz-flask/snaps/416/',
    ];
    for (const bad of badInputs) {
      const segs = snapEmbedSegments(bad, { hosts: LIVE });
      assert.equal(segs.filter((s) => s.snap).length, 0, `must reject: ${bad}`);
      assert.equal(segs.map((s) => s.text).join(''), bad, `plain text preserved: ${bad}`);
    }
    // Live URL on a local dev host is rejected by host allowlist.
    const localHosts = snapHostsFor('groddle.localhost');
    assert.equal(
      snapEmbedSegments('https://groddleafternoon.com/players/zz-flask/snaps/416/', { hosts: localHosts }).filter((s) => s.snap).length,
      0,
    );
  });
});

describe('inline Snap rendering in Notes and Group Library books', () => {
  it('renders plain-text notes identically with no extra DOM elements', () => {
    const { doc } = setupDom();
    const wrap = openNoteView({
      kicker: 'Note · on the ground',
      title: 'Moss Field Notes',
      body: 'Moss grows on the north side.\nNothing else to see here.',
      snapHosts: LIVE,
    });
    const bodyEl = wrap.querySelector('.note-body');
    assert.equal(bodyEl.textContent, 'Moss grows on the north side.\nNothing else to see here.');
    assert.equal(bodyEl.children.length, 0);
    assert.equal(doc.querySelectorAll('a[data-snap-card]').length, 0);
  });

  it('renders an inline Snap embed inside a Note and loads it through the live card endpoint', async () => {
    setupDom();
    const { loader, calls } = fakeLoader({ 'zz-flask/416': siteCard(416) });
    const wrap = openNoteView({
      kicker: 'Note · on the ground',
      title: 'Our Garden',
      body: 'Look at our garden!\nhttps://groddleafternoon.com/players/zz-flask/snaps/416/\nStop by anytime.',
      snapHosts: LIVE,
      snapLoader: loader,
    });
    const bodyEl = wrap.querySelector('.note-body');
    const cards = bodyEl.querySelectorAll('a[data-snap-card]');
    assert.equal(cards.length, 1);
    assert.equal(cards[0].getAttribute('data-snap-card'), 'zz-flask/416');
    assert.equal(cards[0].getAttribute('data-snap-inline'), '');
    await flush();
    assert.deepEqual(calls, [['zz-flask/416']]);
    assert.equal(cards[0].getAttribute('data-snap-state'), 'ready');
    const img = cards[0].querySelector('img');
    assert.ok(img, 'ready inline Snap renders thumbnail image');
    assert.equal(img.getAttribute('src'), '/players/7/snaps/416/small');
    assert.equal(cards[0].querySelector('.chat-snap-card-caption').textContent, 'Snap caption 416');
    assert.equal(cards[0].querySelector('.chat-snap-card-meta').textContent, 'by Zz Flask');
    assert.equal(cards[0].getAttribute('data-opens-here'), '');
    // Verify text before and after stayed in document order around the card.
    assert.equal(bodyEl.children[0].textContent, 'Look at our garden!');
    assert.equal(bodyEl.children[1], cards[0]);
    assert.equal(bodyEl.children[2].textContent, 'Stop by anytime.');
  });

  it('renders inline Snap embeds inside Group Library book pages while keeping cover plain text', async () => {
    setupDom();
    const { loader, calls } = fakeLoader({
      'zz-flask/501': siteCard(501, { caption: 'Hall Opening' }),
      'zz-flask/502': siteCard(502, { caption: 'Reading Room' }),
    });
    const bound = bindBook(
      [
        {
          title: 'Chapter 1',
          body: 'Opening day!\nhttps://groddleafternoon.com/players/zz-flask/snaps/501/\nAnd the library:\nhttps://www.groddleafternoon.com/players/zz-flask/snaps/502/',
          lastEditor: 'player',
        },
      ],
      'Chronicle of Groddle',
    );
    assert.equal(bound.ok, true);
    const leaves = readerLeaves(bound.book, 'Zz Ada');

    // Cover (page 0) has no embeds.
    const coverView = openBookReader({ leaves, at: 0, snapHosts: LIVE, snapLoader: loader });
    assert.equal(coverView.querySelectorAll('a[data-snap-card]').length, 0);

    // Page 1 renders both inline Snap embeds.
    const pageView = openBookReader({ leaves, at: 1, snapHosts: LIVE, snapLoader: loader });
    const cards = pageView.querySelectorAll('a[data-snap-card]');
    assert.equal(cards.length, 2);
    await flush();
    assert.deepEqual(calls, [['zz-flask/501', 'zz-flask/502']]);
    assert.equal(cards[0].getAttribute('data-snap-state'), 'ready');
    assert.equal(cards[0].querySelector('img').getAttribute('src'), '/players/7/snaps/501/small');
    assert.equal(cards[0].querySelector('.chat-snap-card-caption').textContent, 'Hall Opening');
    assert.equal(cards[1].getAttribute('data-snap-state'), 'ready');
    assert.equal(cards[1].querySelector('img').getAttribute('src'), '/players/7/snaps/502/small');
    assert.equal(cards[1].querySelector('.chat-snap-card-caption').textContent, 'Reading Room');
  });

  it('never injects HTML or external images from untrusted note/book text or tampered card responses', async () => {
    setupDom();
    const { loader } = fakeLoader({
      'zz-flask/600': siteCard(600, { small: 'https://evil.example/evil.jpg', picture: 'https://evil.example/evil.jpg' }),
    });
    const payload = [
      '<img src="https://evil.example/a.jpg" onerror="alert(1)">',
      '<script>alert(1)</script>',
      'https://evil.example/pic.png',
      'javascript:alert(1)',
      'https://groddleafternoon.com/players/zz-flask/snaps/600/',
    ].join('\n');
    const wrap = openNoteView({
      kicker: 'Book · Page 1 of 1',
      title: 'Untrusted',
      body: payload,
      snapHosts: LIVE,
      snapLoader: loader,
    });
    await flush();
    const bodyEl = wrap.querySelector('.note-body');
    assert.equal(bodyEl.querySelectorAll('script').length, 0);
    assert.equal(bodyEl.querySelectorAll('img').length, 0, 'tampered external image URL is rejected by cleanCard');
    const cards = bodyEl.querySelectorAll('a[data-snap-card]');
    assert.equal(cards.length, 1);
    assert.equal(cards[0].getAttribute('data-snap-state'), 'gone');
    assert.equal(cards[0].getAttribute('href'), null);
    assert.ok(bodyEl.textContent.includes('<img src="https://evil.example/a.jpg" onerror="alert(1)">'));
    assert.ok(bodyEl.textContent.includes('https://evil.example/pic.png'));
  });
});

describe('moderation and privacy safety for inline Snap embeds', () => {
  it('shows unavailable card with no image and no link when SnapCards returns null (hidden/deleted/private/blocked)', async () => {
    setupDom();
    const { loader } = fakeLoader({ 'zz-flask/700': null });
    const wrap = openNoteView({
      kicker: 'Book · Page 1 of 1',
      title: 'Moderated Entry',
      body: 'Memory:\nhttps://groddleafternoon.com/players/zz-flask/snaps/700/',
      snapHosts: LIVE,
      snapLoader: loader,
    });
    await flush();
    const card = wrap.querySelector('a[data-snap-card]');
    assert.ok(card);
    assert.equal(card.getAttribute('data-snap-state'), 'gone');
    assert.equal(card.querySelector('img'), null);
    assert.equal(card.getAttribute('href'), null);
    assert.equal(card.getAttribute('target'), null);
    assert.equal(card.getAttribute('aria-disabled'), 'true');
    assert.equal(card.querySelector('.chat-snap-card-caption').textContent, SNAP_TEXT.gone);
  });

  it('does not render moderated-hidden Snaps inline even when API includes hidden:true for owner', async () => {
    const { doc } = setupDom();
    const { loader } = fakeLoader({
      'zz-flask/701': siteCard(701, { mine: true, shown: false, hidden: true }),
    });
    const wrap = openNoteView({
      kicker: 'Note · in your pack',
      title: 'My Hidden Snap',
      body: 'https://groddleafternoon.com/players/zz-flask/snaps/701/',
      snapHosts: LIVE,
      snapLoader: loader,
    });
    await flush();
    const card = wrap.querySelector('a[data-snap-card]');
    assert.equal(card.getAttribute('data-snap-state'), 'gone');
    assert.equal(card.querySelector('img'), null);
    assert.equal(card.getAttribute('href'), null);
    assert.equal(card.getAttribute('aria-disabled'), 'true');
    assert.equal(card.querySelector('.chat-snap-card-caption').textContent, SNAP_TEXT.gone);
    // Gallery and viewer refuse to open a hidden inline Snap card.
    assert.deepEqual(chatSnapGallery(wrap.querySelector('.note-card'), (k) => loader.peek(k)), []);
    assert.equal(openChatSnap('zz-flask/701', { link: card, doc, loader }), false);
  });

  it('clicking a ready inline Snap opens the Snap viewer over the note/book, and Escape closes viewer first', async () => {
    const { doc, win } = setupDom();
    const { loader } = fakeLoader({
      'zz-flask/801': siteCard(801, { caption: 'First Snap' }),
      'zz-flask/802': siteCard(802, { caption: 'Second Snap' }),
    });
    setSnapCardLoader(loader);
    win.addEventListener(SNAP_OPEN_EVENT, (e) => {
      const { key, link, keys } = e.detail || {};
      if (key && clickChatSnap(key, { link, keys, doc, loader })) e.preventDefault();
    });

    // Put an unrelated chat Snap on the page to ensure the note/book card scopes its own gallery.
    const chatBox = doc.createElement('div');
    chatBox.setAttribute('data-social-log', '');
    appendSnapRichText(chatBox, 'https://groddleafternoon.com/players/zz-flask/snaps/999/', { doc, hosts: LIVE, loader });
    doc.body.appendChild(chatBox);

    const wrap = openNoteView({
      kicker: 'Book · Page 1 of 1',
      title: 'Photo Album',
      body: 'One:\nhttps://groddleafternoon.com/players/zz-flask/snaps/801/\nTwo:\nhttps://groddleafternoon.com/players/zz-flask/snaps/802/',
      snapHosts: LIVE,
      snapLoader: loader,
    });
    await flush();

    const cards = wrap.querySelectorAll('a[data-snap-card]');
    assert.equal(cards.length, 2);
    const clickEv = cards[0].dispatch('click', { button: 0, detail: 1 });
    assert.equal(clickEv.defaultPrevented, true, 'plain click opens in-game Snap viewer');
    const viewer = chatSnapViewer();
    assert.ok(viewer?.open, 'Snap viewer opened');
    assert.equal(viewer.key, 'zz-flask/801');
    assert.equal(viewer.count, 2, 'gallery scoped to the two Snaps in the note/book card');

    // Escape closes the Snap viewer first, keeping the note/book modal open underneath.
    doc.dispatch('keydown', { key: 'Escape', target: viewer.root });
    assert.equal(noteViewOpen(), true, 'note/book stays open while viewer handles Escape');
    viewer.close({ focus: false });
    assert.equal(chatSnapViewer(), null);

    // Second Escape closes the note/book modal itself.
    doc.dispatch('keydown', { key: 'Escape', target: doc.body });
    assert.equal(noteViewOpen(), false);
  });

  it('clicking an unavailable Snap does nothing; modified click leaves link to open in a new tab', async () => {
    const { win } = setupDom();
    const { loader } = fakeLoader({
      'zz-flask/810': null,
      'zz-flask/811': siteCard(811),
    });
    const events = [];
    win.addEventListener(SNAP_OPEN_EVENT, (e) => {
      events.push(e.detail?.key);
      e.preventDefault();
    });
    const wrap = openNoteView({
      kicker: 'Note',
      title: 'Clicks',
      body: 'https://groddleafternoon.com/players/zz-flask/snaps/810/\nhttps://groddleafternoon.com/players/zz-flask/snaps/811/',
      snapHosts: LIVE,
      snapLoader: loader,
    });
    await flush();
    const [goneCard, readyCard] = wrap.querySelectorAll('a[data-snap-card]');

    // Unavailable card: prevents default, never dispatches SNAP_OPEN_EVENT.
    const goneEv = goneCard.dispatch('click', { button: 0 });
    assert.equal(goneEv.defaultPrevented, true);
    assert.deepEqual(events, []);

    // Modified Ctrl+click on ready card: does NOT intercept, leaves new-tab link intact.
    const ctrlEv = readyCard.dispatch('click', { button: 0, ctrlKey: true });
    assert.equal(ctrlEv.defaultPrevented, false);
    assert.deepEqual(events, []);
    assert.equal(readyCard.getAttribute('target'), '_blank');
    assert.equal(readyCard.getAttribute('rel'), 'noopener');
  });
});

describe('authoring UX hints in Note editor and Book editor', () => {
  it('shows a concise, unobtrusive Snap embed hint in the Note editor with no em-dashes or en-dashes', () => {
    setupDom();
    const wrap = openNoteView({
      kicker: 'Paper',
      title: '',
      body: '',
      editable: true,
      startEdit: true,
    });
    const hint = wrap.querySelector('[data-snap-embed-hint]');
    assert.ok(hint, 'Note editor includes Snap embed hint');
    assert.match(hint.textContent, /Groddle Snap/i);
    assert.ok(!/[—–]/.test(hint.textContent), 'no em-dash or en-dash in Note hint');
    assert.ok(!/\bwe\b|the team/i.test(hint.textContent));
  });

  it('shows a concise, unobtrusive Snap embed hint in the Group Library Book bind editor with no em-dashes or en-dashes', () => {
    setupDom();
    const wrap = openBindView({
      notes: [{ id: 'n1', title: 'Page One' }],
      max: 10,
    });
    const hint = wrap.querySelector('[data-book-snap-hint]');
    assert.ok(hint, 'Book bind editor includes Snap embed hint');
    assert.equal(hint.textContent, BOOK_TEXT.snapEmbedHint);
    assert.match(hint.textContent, /Groddle Snap/i);
    assert.ok(!/[—–]/.test(hint.textContent), 'no em-dash or en-dash in Book hint');
    assert.ok(!/\bwe\b|the team/i.test(hint.textContent));
  });

  it('wires Group Hall board notes to appendSnapRichText and SNAP_TEXT.embedHint', () => {
    const src = readFileSync(join(import.meta.dirname, '..', 'public/js/features/hall-goals-feature.js'), 'utf8');
    assert.match(src, /appendSnapRichText\(/);
    assert.match(src, /SNAP_TEXT\.embedHint/);
  });
});
