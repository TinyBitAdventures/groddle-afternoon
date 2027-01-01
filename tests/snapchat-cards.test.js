/**
 * Snap cards in chat (ours, Austin 2026-12-13: the Social drawer's Global chat was full of bare Snap
 * links; Glitch's chat showed every link as text). A link to one of this site's Snaps draws a card under
 * the line's words (js/snap-links.js, through js/chat-links.js), filled from the site's
 * groddle/v1/snaps/cards (src/SnapCards.php) under the Snap page's own rule, and a click opens the Snap
 * over the game (js/ui/chat-snap-viewer.js, features/chat-snaps-feature.js).
 *
 * - Which links are Snaps: this site's own host (www or not), /players/<slug>/snaps/<id>/ with or
 *   without its slash, a query or a fragment; nothing else, and never another site.
 * - The line's words and its cards; a Snap the reader can't open is a plain "Snap not available".
 * - Asking the site: in view only, batches of 12, two calls at most at once, each Snap once.
 * - The click, the viewer (actions, keys kept, Escape and Back close it) and the styles.
 * - The site's route on a throwaway MariaDB database (tests/fixtures/snaps/snap-cards-route.php).
 *
 * Run: node --test tests/snapchat-cards.test.js (GRODDLE_SITE_DIR for a site worktree).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { appendLinkedText, bindChatLinks, HOME_HOSTS } from '../public/js/chat-links.js?v=b4b1e070';
import {
  SNAP_BATCH_MAX, SNAP_CARDS_MAX, SNAP_FETCH_MAX, SNAP_OPEN_EVENT, SNAP_TEXT,
  cardsUrl, cleanCard, createSnapCardLoader, fillSnapCard, isSnapPicture, readSnapLink, setSnapCardLoader, snapCardElement, snapHostsFor,
} from '../public/js/snap-links.js?v=c4348ddc';
import { CHAT_SNAP_TEXT, chatSnapGallery, chatSnapMeta, chatSnapViewer, chatSnapNote, chatSnapStep, openChatSnapViewer } from '../public/js/ui/chat-snap-viewer.js?v=9fd7df49';
import { SNAP_LATE_MS, clickChatSnap } from '../public/js/features/chat-snaps-feature.js?v=bc948165';
import { FakeEl, page } from './social-fake-dom.js';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const read = (p) => readFileSync(join(GAME_DIR, p), 'utf8');
const LIVE = snapHostsFor('groddleafternoon.com');

/** A site card as SnapCards answers it. */
const siteCard = (id, more = {}) => ({
  id,
  small: `/players/7/snaps/${id}/small`,
  picture: `/players/7/snaps/${id}/picture`,
  width: 640,
  height: 360,
  caption: `Caption ${id}`,
  line: 'Hechey Track, Groddle Forest · December 12, 2026 · by Zz Flask',
  owner: { name: 'Zz Flask', page: '/players/zz-flask/' },
  at: '2026-12-12T10:00:00Z',
  page: `/players/zz-flask/snaps/${id}/`,
  mine: false,
  shown: true,
  hidden: false,
  ...more,
});

/** A loader whose answers are in hand (no timers, no network). */
function readyLoader(answers) {
  const known = new Map(Object.entries(answers).map(([k, v]) => [k, v ? { state: 'ready', card: cleanCard(v) } : { state: 'gone' }]));
  return { peek: (k) => known.get(k) || null, get: (k) => Promise.resolve(known.get(k) || { state: 'gone' }), calls: 0 };
}

describe('which links are Snaps', () => {
  it('this site\'s Snap pages: www or not, with or without the slash, a query or a fragment', () => {
    for (const href of [
      'https://groddleafternoon.com/players/zz-flask/snaps/416/',
      'https://groddleafternoon.com/players/zz-flask/snaps/416',
      'https://www.groddleafternoon.com/players/zz-flask/snaps/416/',
      'https://groddleafternoon.com/players/zz-flask/snaps/416/?from=chat',
      'https://groddleafternoon.com/players/zz-flask/snaps/416/#top',
      'http://groddleafternoon.com/players/zz-flask/snaps/416/',
      'https://GroddleAfternoon.com/players/zz-flask/snaps/416/',
    ]) {
      assert.deepEqual(readSnapLink(href, { hosts: LIVE }), { key: 'zz-flask/416', slug: 'zz-flask', id: 416, page: '/players/zz-flask/snaps/416/' }, href);
    }
    assert.equal(readSnapLink('https://groddleafternoon.com/players/kid-time.57/snaps/415/', { hosts: LIVE }).key, 'kid-time.57/415');
  });

  it('nothing else: other pages, other routes, other sites and look-alikes stay plain links', () => {
    for (const href of [
      'https://groddleafternoon.com/players/zz-flask/',
      'https://groddleafternoon.com/players/zz-flask/snaps/',
      'https://groddleafternoon.com/players/7/snaps/416/picture',
      'https://groddleafternoon.com/players/zz-flask/snaps/416/download',
      'https://groddleafternoon.com/players/zz-flask/snaps/0/',
      'https://groddleafternoon.com/players/zz-flask/snaps/04/',
      'https://groddleafternoon.com/players/Zz-Flask/snaps/416/',
      'https://groddleafternoon.com/contribute/',
      'https://example.com/players/zz-flask/snaps/416/',
      'https://groddleafternoon.com.evil.example/players/zz-flask/snaps/416/',
      'https://user@groddleafternoon.com/players/zz-flask/snaps/416/',
      'javascript:alert(1)',
      'not a url',
    ]) {
      assert.equal(readSnapLink(href, { hosts: LIVE }), null, href);
    }
  });

  it('the page\'s own host: the live site\'s two together, the local copy\'s alone (a live link is not a local Snap)', () => {
    assert.deepEqual(snapHostsFor('groddleafternoon.com'), ['groddleafternoon.com', 'www.groddleafternoon.com']);
    assert.deepEqual(snapHostsFor('www.groddleafternoon.com'), ['groddleafternoon.com', 'www.groddleafternoon.com']);
    const local = snapHostsFor('groddle.localhost');
    assert.deepEqual(local, ['groddle.localhost']);
    assert.equal(readSnapLink('https://groddle.localhost/players/zz-ada/snaps/3/', { hosts: local }).key, 'zz-ada/3');
    assert.equal(readSnapLink('https://groddleafternoon.com/players/zz-ada/snaps/3/', { hosts: local }), null);
    assert.deepEqual(snapHostsFor(''), []);
  });

  it('a card shows only the site\'s own picture routes, never an address from a line', () => {
    assert.ok(isSnapPicture('/players/7/snaps/416/small'));
    assert.ok(isSnapPicture('/players/7/snaps/416/picture?v=0123abcd'));
    for (const bad of ['https://evil.example/x.jpg', '/wp-content/uploads/groddle-snaps/a.jpg', '//evil.example/players/7/snaps/1/small', '/players/7/snaps/416/original', 'data:image/png;base64,AA']) {
      assert.equal(isSnapPicture(bad), false, bad);
    }
    assert.equal(cleanCard(siteCard(1, { small: 'https://evil.example/x.jpg' })), null);
    assert.equal(cleanCard(siteCard(1, { page: 'https://evil.example/' })), null);
    assert.equal(cleanCard(null), null);
    assert.deepEqual(cleanCard(siteCard(2)), {
      caption: 'Caption 2', line: 'Hechey Track, Groddle Forest · December 12, 2026 · by Zz Flask', name: 'Zz Flask',
      small: '/players/7/snaps/2/small', picture: '/players/7/snaps/2/picture', page: '/players/zz-flask/snaps/2/',
      width: 640, height: 360, mine: false, shown: true, hidden: false,
    });
  });
});

describe('a chat line with Snap links', () => {
  const draw = (text, opts = {}) => {
    const { doc } = page();
    const p = new FakeEl('p');
    appendLinkedText(p, text, { doc, homeHosts: HOME_HOSTS, snapHosts: LIVE, ...opts });
    const words = p.children.filter((c) => !(c instanceof FakeEl && c.getAttribute('data-snap-cards') !== null)).map((c) => c.textContent).join('');
    const cards = p.querySelectorAll('a[data-snap-card]');
    return { p, words, cards, links: p.querySelectorAll('a[data-chat-link]') };
  };

  it('a line that is only the link shows only its card', () => {
    const { words, cards, links } = draw('https://groddleafternoon.com/players/zz-flask/snaps/416/');
    assert.equal(words, '');
    assert.equal(links.length, 0);
    assert.equal(cards.length, 1);
    const a = cards[0];
    assert.equal(a.getAttribute('data-snap-card'), 'zz-flask/416');
    assert.equal(a.getAttribute('href'), 'https://groddleafternoon.com/players/zz-flask/snaps/416/');
    assert.equal(a.getAttribute('target'), '_blank');
    assert.equal(a.getAttribute('rel'), 'noopener');
    assert.equal(a.getAttribute('data-snap-state'), 'loading');
    assert.equal(a.querySelector('img'), null, 'no picture until the site says it may show');
  });

  it('words then the link: the words stay, the card stands for the address', () => {
    const { words, cards } = draw("but it's ok: https://groddleafternoon.com/players/zz-flask/snaps/417/");
    assert.equal(words, "but it's ok:");
    assert.equal(cards.length, 1);
  });

  it('a link in the middle reads "snap", a short link to the same page', () => {
    const { words, cards, links } = draw('look www.groddleafternoon.com/players/zz-flask/snaps/418 so pretty');
    assert.equal(words, 'look snap so pretty');
    assert.equal(links.length, 1);
    assert.equal(links[0].getAttribute('data-snap-link'), 'zz-flask/418');
    assert.equal(links[0].getAttribute('href'), 'https://www.groddleafternoon.com/players/zz-flask/snaps/418');
    assert.equal(links[0].textContent, SNAP_TEXT.inLine);
    assert.equal(cards.length, 1);
  });

  it('several Snaps: one card each, the same Snap once, at most four', () => {
    const u = (n) => `https://groddleafternoon.com/players/zz-flask/snaps/${n}/`;
    const two = draw(`${u(1)} ${u(2)} ${u(1)}`);
    assert.equal(two.words.trim(), '');
    assert.deepEqual(two.cards.map((c) => c.getAttribute('data-snap-card')), ['zz-flask/1', 'zz-flask/2']);
    const many = draw([1, 2, 3, 4, 5, 6].map(u).join(' '));
    assert.equal(many.cards.length, SNAP_CARDS_MAX);
  });

  it('other links stay exactly as they were: other pages, other sites, and Snaps of another host', () => {
    const { words, cards, links } = draw('see https://groddleafternoon.com/contribute/ and https://example.com/players/zz-flask/snaps/1/');
    assert.equal(cards.length, 0);
    assert.equal(words, 'see https://groddleafternoon.com/contribute/ and https://example.com/players/zz-flask/snaps/1/');
    assert.deepEqual(links.map((a) => a.getAttribute('data-chat-link')), ['home', 'away']);
    const local = draw('https://groddleafternoon.com/players/zz-flask/snaps/1/', { snapHosts: snapHostsFor('groddle.localhost') });
    assert.equal(local.cards.length, 0, 'the local copy never draws a live Snap from its own database');
    assert.equal(local.links.length, 1);
    const off = draw('https://groddleafternoon.com/players/zz-flask/snaps/1/', { snaps: false });
    assert.equal(off.cards.length, 0);
    assert.equal(off.words, 'https://groddleafternoon.com/players/zz-flask/snaps/1/');
  });

  it('a ready card: the small picture from the site\'s route, the caption, by whom', () => {
    const { doc } = page();
    const { cards } = draw('https://groddleafternoon.com/players/zz-flask/snaps/5/');
    fillSnapCard(cards[0], { state: 'ready', card: cleanCard(siteCard(5)) }, { doc });
    const a = cards[0];
    assert.equal(a.getAttribute('data-snap-state'), 'ready');
    assert.equal(a.querySelector('img').getAttribute('src'), '/players/7/snaps/5/small');
    assert.equal(a.querySelector('.chat-snap-card-caption').textContent, 'Caption 5');
    assert.equal(a.querySelector('.chat-snap-card-meta').textContent, 'by Zz Flask');
    assert.equal(a.getAttribute('aria-label'), 'Snap: Caption 5, by Zz Flask');
    assert.equal(a.getAttribute('data-opens-here'), '', '#741: the game opens it, not the Home Screen app\'s page viewer');
  });

  it('privacy: a Snap the reader can\'t open is a plain "Snap not available", with no picture and no link', () => {
    const { doc } = page();
    const { cards } = draw('https://groddleafternoon.com/players/zz-flask/snaps/6/');
    fillSnapCard(cards[0], { state: 'gone' }, { doc });
    const a = cards[0];
    assert.equal(a.getAttribute('data-snap-state'), 'gone');
    assert.equal(a.querySelector('img'), null);
    assert.equal(a.getAttribute('href'), null);
    assert.equal(a.getAttribute('aria-disabled'), 'true');
    assert.equal(a.querySelector('.chat-snap-card-caption').textContent, SNAP_TEXT.gone);
    assert.equal(SNAP_TEXT.gone, 'Snap not available');
    // Drawn again later (a redraw), it is filled at once from what is known, still with no picture.
    setSnapCardLoader(readyLoader({ 'zz-flask/6': null }));
    try {
      const again = draw('https://groddleafternoon.com/players/zz-flask/snaps/6/').cards[0];
      assert.equal(again.getAttribute('data-snap-state'), 'gone');
      assert.equal(again.querySelector('img'), null);
    } finally {
      setSnapCardLoader(null);
    }
  });
});

describe('asking the site', () => {
  function harness({ fail = () => false } = {}) {
    const calls = [];
    const timers = [];
    const releases = [];
    const loader = createSnapCardLoader({
      fetchCards: (keys) => {
        calls.push(keys);
        return new Promise((resolve, reject) => releases.push(() => (fail(keys) ? reject(new Error('down')) : resolve(Object.fromEntries(keys.map((k) => [k, k.endsWith('/13') ? null : siteCard(Number(k.split('/')[1]))]))))));
      },
      setTimer: (fn) => timers.push(fn),
    });
    const tick = () => { while (timers.length) timers.shift()(); };
    const settle = async () => { await new Promise((r) => setImmediate(r)); };
    const releaseAll = async () => {
      while (releases.length) {
        releases.shift()();
        await settle();
        tick();
      }
      await settle();
    };
    return { loader, calls, tick, releaseAll, releases };
  }

  it('30 Snaps: three calls of at most 12, never more than two at once, each Snap once', async () => {
    const h = harness();
    const keys = Array.from({ length: 30 }, (_, i) => `zz-flask/${i + 1}`);
    const answers = keys.map((k) => h.loader.get(k));
    h.loader.get('zz-flask/1');
    h.tick();
    await new Promise((r) => setImmediate(r));
    assert.equal(h.calls.length, SNAP_FETCH_MAX, 'two calls start; the third waits');
    assert.deepEqual(h.calls.map((c) => c.length), [SNAP_BATCH_MAX, SNAP_BATCH_MAX]);
    await h.releaseAll();
    assert.equal(h.calls.length, 3);
    assert.deepEqual(h.calls.map((c) => c.length), [12, 12, 6]);
    assert.equal(new Set(h.calls.flat()).size, 30);
    const got = await Promise.all(answers);
    assert.equal(got[0].state, 'ready');
    assert.equal(got[12].state, 'gone', 'null from the site: not available');
    // Known now: asked again, no call.
    assert.equal((await h.loader.get('zz-flask/2')).state, 'ready');
    assert.equal(h.calls.length, 3);
    assert.equal(h.loader.peek('zz-flask/13').state, 'gone');
  });

  it('a call that fails: an error, tried again only after a while', async () => {
    let t = 0;
    const calls = [];
    const loader = createSnapCardLoader({ fetchCards: (keys) => { calls.push(keys); return Promise.reject(new Error('down')); }, setTimer: (fn) => fn(), now: () => t, retryMs: 1000 });
    assert.equal((await loader.get('zz-a/1')).state, 'error');
    assert.equal((await loader.get('zz-a/1')).state, 'error');
    assert.equal(calls.length, 1);
    t = 1000;
    await loader.get('zz-a/1');
    assert.equal(calls.length, 2);
  });

  it('the call: the site\'s cards route from the page\'s base, the nonce, then without it when stale', async () => {
    assert.equal(cardsUrl(['zz-a/1', 'zz-b.9/2'], 'https://groddle.localhost/'), 'https://groddle.localhost/wp-json/groddle/v1/snaps/cards?s=zz-a%2F1%2Czz-b.9%2F2');
    const { fetchSnapCards } = await import('../public/js/snap-links.js?v=c4348ddc');
    const seen = [];
    const fetchFn = async (url, init) => {
      seen.push(init.headers['X-WP-Nonce'] || '');
      if (init.headers['X-WP-Nonce']) return { status: 403, ok: false, json: async () => ({}) };
      return { status: 200, ok: true, json: async () => ({ cards: { 'zz-a/1': null } }) };
    };
    assert.deepEqual(await fetchSnapCards(['zz-a/1'], { fetchFn, base: 'https://groddle.localhost/', nonce: 'abcdef0123' }), { 'zz-a/1': null });
    assert.deepEqual(seen, ['abcdef0123', '']);
  });
});

describe('a click on a card', () => {
  function chat(answers) {
    const t = page();
    const log = new FakeEl('div');
    log.setAttribute('data-social-log', 'global');
    t.game.append(log);
    setSnapCardLoader(readyLoader(answers));
    const line = (text) => {
      const p = new FakeEl('p');
      log.append(p);
      appendLinkedText(p, text, { doc: t.doc, homeHosts: HOME_HOSTS, snapHosts: LIVE });
      return p;
    };
    const events = [];
    const win = { CustomEvent: globalThis.CustomEvent, dispatchEvent: (e) => { events.push(e); return true; } };
    bindChatLinks(t.game, { doc: t.doc, win });
    return { ...t, log, line, events, win };
  }

  it('a plain click on a ready card asks the game; the game opening it keeps the browser from the link', () => {
    const c = chat({ 'zz-flask/1': siteCard(1) });
    try {
      const card = c.line('https://groddleafternoon.com/players/zz-flask/snaps/1/').querySelector('a[data-snap-card]');
      assert.equal(card.getAttribute('data-snap-state'), 'ready');
      let e = card.dispatch('click', { detail: 1, button: 0 });
      assert.equal(c.events.length, 1);
      assert.equal(c.events[0].type, SNAP_OPEN_EVENT);
      assert.equal(c.events[0].detail.key, 'zz-flask/1');
      assert.equal(e.defaultPrevented, false, 'nobody answered: the browser opens its page');
      c.win.dispatchEvent = (ev) => { ev.preventDefault(); return false; };
      e = card.dispatch('click', { detail: 1, button: 0 });
      assert.equal(e.defaultPrevented, true, 'the viewer opened: the link is not followed');
      // Cmd-click or a middle click: the browser's new tab, no viewer.
      const events = [];
      c.win.dispatchEvent = (ev) => { events.push(ev); return true; };
      assert.equal(card.dispatch('click', { detail: 1, button: 0, metaKey: true }).defaultPrevented, false);
      assert.equal(card.dispatch('auxclick', { button: 1 }).defaultPrevented, false);
      assert.equal(events.length, 0);
    } finally {
      setSnapCardLoader(null);
    }
  });

  it('a card that is not available opens nothing', () => {
    const c = chat({ 'zz-flask/2': null });
    try {
      const card = c.line('https://groddleafternoon.com/players/zz-flask/snaps/2/').querySelector('a[data-snap-card]');
      assert.equal(card.dispatch('click', { detail: 1, button: 0 }).defaultPrevented, true);
      assert.equal(c.events.length, 0);
    } finally {
      setSnapCardLoader(null);
    }
  });

  it('the gallery is the ready Snaps of the same chat, in order, each once', () => {
    const c = chat({ 'zz-flask/1': siteCard(1), 'zz-flask/2': null, 'zz-flask/3': siteCard(3) });
    try {
      const u = (n) => `https://groddleafternoon.com/players/zz-flask/snaps/${n}/`;
      c.line(u(1));
      c.line(`${u(2)} ${u(3)}`);
      c.line(u(1));
      const loader = readyLoader({ 'zz-flask/1': siteCard(1), 'zz-flask/2': null, 'zz-flask/3': siteCard(3) });
      assert.deepEqual(chatSnapGallery(c.log, loader.peek).map((x) => x.key), ['zz-flask/1', 'zz-flask/3']);
    } finally {
      setSnapCardLoader(null);
    }
  });
});

describe('the viewer', () => {
  it('pure parts: steps stop at the ends; the line under the caption; the owner\'s own note', () => {
    assert.equal(chatSnapStep(3, 0, -1), -1);
    assert.equal(chatSnapStep(3, 0, 1), 1);
    assert.equal(chatSnapStep(3, 2, 1), -1);
    assert.equal(chatSnapStep(0, 0, 1), -1);
    const card = cleanCard(siteCard(1));
    assert.equal(chatSnapMeta(card, 0, 1), 'Hechey Track, Groddle Forest · December 12, 2026 · by Zz Flask');
    assert.equal(chatSnapMeta(card, 1, 3), 'Hechey Track, Groddle Forest · December 12, 2026 · by Zz Flask · 2 of 3');
    assert.equal(chatSnapNote(card), '');
    assert.equal(chatSnapNote(cleanCard(siteCard(1, { mine: true, shown: false }))), CHAT_SNAP_TEXT.privateNote);
    assert.equal(chatSnapNote(cleanCard(siteCard(1, { mine: true, shown: false, hidden: true }))), CHAT_SNAP_TEXT.hiddenNote);
    for (const s of Object.values(CHAT_SNAP_TEXT).filter((v) => typeof v === 'string')) assert.doesNotMatch(s, /—/, 'no em-dashes');
    for (const s of Object.values(SNAP_TEXT).filter((v) => typeof v === 'string')) assert.doesNotMatch(s, /—/, 'no em-dashes');
  });

  function viewer(n = 2) {
    const t = page();
    const listeners = {};
    const history = { state: null, pushed: 0, backs: 0, pushState(s) { this.state = s; this.pushed += 1; }, back() { this.backs += 1; this.state = null; } };
    const copied = [];
    const win = {
      history,
      navigator: { clipboard: { writeText: async (s) => { copied.push(s); } } },
      location: { href: 'https://groddleafternoon.com/play/online/' },
      addEventListener(type, fn, cap) { (listeners[type] ||= []).push({ fn, cap }); },
      removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((l) => l.fn !== fn); },
    };
    t.doc.baseURI = 'https://groddleafternoon.com/';
    globalThis.document = t.doc;
    const list = Array.from({ length: n }, (_, i) => ({ key: `zz-flask/${i + 1}`, card: cleanCard(siteCard(i + 1)) }));
    const opener = new FakeEl('a');
    t.game.append(opener);
    const v = openChatSnapViewer({ list, index: 0, opener, keys: true, doc: t.doc, win });
    return { ...t, v, win, listeners, history, copied, opener };
  }

  it('the Snap whole, its caption and line, Open in a new tab (its page, rel noopener) and Copy link', async () => {
    const { v, doc, copied } = viewer(2);
    const root = doc.body.querySelector('[data-chat-snap-viewer]');
    assert.ok(root);
    assert.equal(root.getAttribute('role'), 'dialog');
    assert.equal(root.getAttribute('aria-modal'), 'true');
    assert.equal(root.querySelector('[data-chat-snap-img]').getAttribute('src'), '/players/7/snaps/1/picture');
    assert.equal(root.querySelector('[data-chat-snap-img]').getAttribute('width'), '640');
    assert.equal(root.querySelector('[data-chat-snap-step="next"]').getAttribute('data-snap-step'), 'next', 'placed as the album places it');
    assert.equal(root.querySelector('[data-chat-snap-caption]').textContent, 'Caption 1');
    assert.match(root.querySelector('[data-chat-snap-meta]').textContent, /by Zz Flask · 1 of 2$/);
    const tab = root.querySelector('[data-chat-snap-tab]');
    assert.equal(tab.textContent, 'Open in a new tab', 'outside the Home Screen app');
    assert.equal(tab.getAttribute('href'), 'https://groddleafternoon.com/players/zz-flask/snaps/1/');
    assert.equal(tab.getAttribute('target'), '_blank');
    assert.equal(tab.getAttribute('rel'), 'noopener');
    assert.equal(await v.copyLink(), true);
    assert.deepEqual(copied, ['https://groddleafternoon.com/players/zz-flask/snaps/1/']);
    assert.equal(root.querySelector('[data-chat-snap-msg]').textContent, 'Link copied.');
    v.close();
  });

  it('every key stays in it: arrows go between the chat\'s Snaps, Escape closes', () => {
    const { v, doc, history, opener } = viewer(3);
    const root = doc.body.querySelector('[data-chat-snap-viewer]');
    for (const key of ['a', 'd', 'w', ' ', 'ArrowUp', 'e', 'q']) {
      const e = root.dispatch('keydown', { key });
      assert.equal(e.stopped, true, `${key} never reaches the game`);
    }
    root.dispatch('keydown', { key: 'ArrowRight' });
    assert.equal(v.index, 1);
    assert.equal(root.getAttribute('data-key'), 'zz-flask/2');
    root.dispatch('keydown', { key: 'ArrowRight' });
    root.dispatch('keydown', { key: 'ArrowRight' });
    assert.equal(v.index, 2, 'stops at the last');
    root.dispatch('keydown', { key: 'ArrowLeft' });
    assert.equal(v.index, 1);
    assert.equal(history.pushed, 1, 'one Back entry while open');
    const esc = root.dispatch('keydown', { key: 'Escape' });
    assert.equal(esc.defaultPrevented, true);
    assert.equal(v.open, false);
    assert.equal(doc.body.querySelector('[data-chat-snap-viewer]'), null);
    assert.equal(history.backs, 1, 'its Back entry is taken back');
    assert.equal(doc.activeElement, opener, 'a keyboard open gives focus back to the card');
  });

  it('a key that lands outside it is taken before the game hears it; the phone\'s Back closes it', () => {
    const { v, listeners, history } = viewer(1);
    const guard = listeners.keydown.find((l) => l.cap).fn;
    const outside = new FakeEl('canvas');
    const e = { key: 'a', target: outside, stopped: false, defaultPrevented: false, stopPropagation() { this.stopped = true; }, preventDefault() { this.defaultPrevented = true; } };
    guard(e);
    assert.equal(e.stopped, true);
    assert.equal(v.open, true);
    history.state = null; // Back took its entry
    listeners.popstate[0].fn();
    assert.equal(v.open, false);
    assert.equal(history.backs, 0, 'Back already took it');
    assert.equal((listeners.keydown || []).length, 0, 'the guard goes with it');
  });

  it('the x and a click on the scrim close it', () => {
    const a = viewer(1);
    a.doc.body.querySelector('[data-chat-snap-close]').click();
    assert.equal(a.v.open, false);
    const b = viewer(1);
    const stage = b.doc.body.querySelector('.snap-viewer-stage');
    stage.dispatch('click');
    assert.equal(b.v.open, false);
  });
});

describe('a click on a Snap not asked for yet', () => {
  /** A loader that answers when told: a card scrolled past before it was ever seen. */
  function lateLoader(answer) {
    let known = null;
    let settle = null;
    return {
      peek: () => known,
      get: () => new Promise((r) => { settle = () => { known = answer; r(answer); }; }),
      answer: () => settle?.(),
      calls: 0,
    };
  }
  function scene(answer, t0 = 0) {
    const t = page();
    t.doc.querySelectorAll = (sel) => t.doc.body.querySelectorAll(sel);
    globalThis.document = t.doc;
    const loader = lateLoader(answer);
    const a = snapCardElement(t.doc, { key: 'zz-flask/1' }, { href: 'https://groddleafternoon.com/players/zz-flask/snaps/1/', loader });
    t.game.append(a);
    let clock = t0;
    const took = clickChatSnap('zz-flask/1', { link: a, doc: t.doc, loader, now: () => clock });
    return { ...t, a, loader, took, later: (ms) => { clock += ms; } };
  }
  const tick = () => new Promise((r) => setImmediate(r));

  it('holds the click, asks, fills the card and opens the viewer when it comes back ready', async () => {
    const s = scene({ state: 'ready', card: cleanCard(siteCard(1)) });
    assert.equal(s.took, true, 'the link does not open its page');
    assert.equal(s.doc.body.querySelector('[data-chat-snap-viewer]'), null);
    s.loader.answer();
    await tick();
    assert.equal(s.a.getAttribute('data-snap-state'), 'ready');
    const root = s.doc.body.querySelector('[data-chat-snap-viewer]');
    assert.ok(root, 'the viewer opened');
    assert.equal(root.querySelector('[data-chat-snap-img]').getAttribute('src'), '/players/7/snaps/1/picture');
    chatSnapViewer().close();
    assert.ok(!chatSnapViewer()?.open, 'closed');
  });

  it('a Snap that comes back not available never opens; a slow answer opens nothing late', async () => {
    const gone = scene({ state: 'gone' });
    gone.loader.answer();
    await tick();
    assert.equal(gone.a.getAttribute('data-snap-state'), 'gone');
    assert.equal(gone.doc.body.querySelector('[data-chat-snap-viewer]'), null);
    const quick = scene({ state: 'ready', card: cleanCard(siteCard(1)) });
    quick.later(SNAP_LATE_MS - 1);
    quick.loader.answer();
    await tick();
    assert.ok(quick.doc.body.querySelector('[data-chat-snap-viewer]'), 'in time still opens');
    chatSnapViewer().close();
    const slow = scene({ state: 'ready', card: cleanCard(siteCard(1)) });
    slow.later(SNAP_LATE_MS + 1);
    slow.loader.answer();
    await tick();
    assert.equal(slow.a.getAttribute('data-snap-state'), 'ready', 'the card still fills');
    assert.equal(slow.doc.body.querySelector('[data-chat-snap-viewer]'), null);
  });
});

describe('wired in', () => {
  it('the feature answers the click, registered with the others', () => {
    const idx = read('public/js/features/index.js');
    assert.match(idx, /import \{ chatSnapsFeature \} from '\.\/chat-snaps-feature\.js\?v=[0-9a-f]{8}'; FEATURES\.push\(chatSnapsFeature\);/);
    const f = read('public/js/features/chat-snaps-feature.js');
    assert.match(f, /window\.addEventListener\(SNAP_OPEN_EVENT, bound\)/);
  });

  it('styles from tokens: the card in Modern and Classic, the viewer the album viewer\'s', () => {
    const css = read('public/style.css');
    assert.match(css, /\.chat-snap-card \{[^}]*width: 17rem;[^}]*max-width: 100%;/);
    assert.match(css, /\.chat-snap-card-pic \{[^}]*height: 3\.625rem;/, 'one height whatever its state');
    assert.match(css, /\.chat-snap-card\[data-snap-state="gone"\] \{/);
    assert.match(read('public/css/classic.css'), /:root\[data-ui="classic"\] \.chat-snap-card \{/);
    // The viewer wears .snap-viewer (features/snaps-feature.js STYLE): fitted, never larger than the Snap.
    assert.match(read('public/js/features/snaps-feature.js'), /\.snap-viewer-img \{ display: block; max-width: 100%; max-height: 100%; width: auto; height: auto;/);
  });

  it('the site\'s route: public, read-only, 12 at most, registered', { skip: !existsSync(join(SITE_DIR, 'src/SnapCards.php')) && 'no site repo' }, () => {
    const src = readFileSync(join(SITE_DIR, 'src/SnapCards.php'), 'utf8');
    assert.match(src, /#\[Route\(Method::Get, '\/groddle\/v1\/snaps\/cards', policy: new Policy\(Access::Public\)\)\]/);
    assert.match(src, /public const MAX = 12;/);
    assert.match(src, /Snaps::viewable\(\$db, \$reader, \$row\) \|\| PlayerPages::shown\(\$db, \$uid, \$reader\) === null/);
    assert.match(readFileSync(join(SITE_DIR, 'src/Extension.php'), 'utf8'), /new SnapCards\(\$minn\)/);
  });
});

/* ------------------------------------------------------------------ */
/* The site's route on a throwaway database                            */
/* ------------------------------------------------------------------ */

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!existsSync(join(SITE_DIR, 'src/SnapCards.php')) && 'no site repo with SnapCards')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site\'s Snap cards route on a throwaway database', { skip: skipDb }, () => {
  let r;
  const get = () => (r ||= JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/snaps/snap-cards-route.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 90000 }).toString()));

  it('ran on its own database and dropped it', () => {
    assert.equal(get().error, undefined, get().error);
    assert.equal(get().dropped, true);
  });

  it('a public Snap\'s card for anyone: the site\'s picture routes, its line, its page; kept by the reader alone', () => {
    const { bea, signedOut, ids } = get();
    const key = `zz-ada/${ids.public}`;
    for (const who of [bea, signedOut]) {
      assert.equal(who.status, 200);
      assert.equal(who.cache, 'private, max-age=60');
      const c = who.cards[key];
      assert.equal(c.caption, 'Ada public');
      assert.equal(c.small, `/players/920/snaps/${ids.public}/small`);
      assert.equal(c.picture, `/players/920/snaps/${ids.public}/picture`);
      assert.equal(c.page, `/players/zz-ada/snaps/${ids.public}/`);
      assert.equal(c.owner.name, 'Zz Ada');
      assert.match(c.line, / · by Zz Ada$/);
      assert.equal(c.mine, false);
      assert.ok(isSnapPicture(c.small) && isSnapPicture(c.picture));
      assert.doesNotMatch(who.raw, /wp-content|groddle-snaps|\.jpg/, 'never a file\'s name or address');
    }
  });

  it('privacy as the Snap page: private, hidden, the wrong owner, a block, an unlisted player or no such Snap are all null', () => {
    const { bea, signedOut, cy, ids } = get();
    for (const who of [bea, signedOut]) {
      for (const key of [`zz-ada/${ids.private}`, `zz-ada/${ids.hidden}`, `zz-bea/${ids.public}`, `zz-dee/${ids.dee}`, `zz-nobody/${ids.bea}`, 'zz-ada/999999']) {
        assert.ok(key in who.cards, key);
        assert.equal(who.cards[key], null, key);
      }
    }
    for (const v of Object.values(cy.cards)) assert.equal(v, null, 'a block either way: nothing');
  });

  it('the owner sees their own as on its page: private and hidden marked', () => {
    const { ada, dee, ids } = get();
    assert.equal(ada.cards[`zz-ada/${ids.public}`].mine, true);
    assert.deepEqual([ada.cards[`zz-ada/${ids.private}`].shown, ada.cards[`zz-ada/${ids.private}`].hidden], [false, false]);
    assert.deepEqual([ada.cards[`zz-ada/${ids.hidden}`].shown, ada.cards[`zz-ada/${ids.hidden}`].hidden], [false, true]);
    assert.equal(chatSnapNote(cleanCard(ada.cards[`zz-ada/${ids.private}`])), CHAT_SNAP_TEXT.privateNote);
    assert.equal(dee.cards[`zz-dee/${ids.dee}`].mine, true, 'below the listed level: still the owner\'s own');
  });

  it('the paths it reads: a numbered path finds its player; junk is dropped; each once; 12 at most', () => {
    const { numbered, junk, many, keys, empty, ids } = get();
    assert.equal(numbered.cards[`zz-ada.920/${ids.public}`].page, `/players/zz-ada/snaps/${ids.public}/`);
    assert.deepEqual(Object.keys(junk.cards), [`zz-ada/${ids.public}`]);
    assert.equal(many, 12);
    assert.deepEqual(keys, { 'a/1': ['a', 1], 'b/2': ['b', 2] });
    assert.match(empty.raw, /^\{"cards":\{\}\}$/, 'an object, never a list');
  });
});
