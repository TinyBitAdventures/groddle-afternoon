/**
 * Snap cards in chat (ours, Austin 2026-12-13: the Social drawer's Global chat was full of bare Snap
 * links, https://groddleafternoon.com/players/<name>/snaps/<id>/; Glitch's chat showed every link as
 * text, StringUtil.as linkify). A chat line holding a link to a Snap's page on this site draws a small
 * card under its words: the Snap's picture, its caption and who took it. A click on the card opens the
 * Snap over the game (js/ui/chat-snap-viewer.js, features/chat-snaps-feature.js).
 *
 * The rules:
 * - Only this site's own Snaps: a link whose host is the page's own (groddleafternoon.com and
 *   www.groddleafternoon.com stand for each other) and whose path is a Snap's page,
 *   /players/<slug>/snaps/<id>/ (the trailing slash, a query and a fragment are allowed). Every other
 *   link stays as js/chat-links.js draws it. Nothing is ever fetched from anywhere else, and a card
 *   only ever shows a picture from the site's own Snap route (isSnapUrl), never an address from a line.
 * - What a card shows comes from the site's groddle/v1/snaps/cards (src/SnapCards.php), under the
 *   Snap page's own rule: a Snap the reader can't open on the site (private, deleted, hidden by
 *   moderators, a block either way) answers null, and its card says "Snap not available", with no
 *   picture and no link.
 * - Lazily: a card asks only once it is in view (IntersectionObserver), cards asking together go in one
 *   call of up to SNAP_BATCH_MAX, at most SNAP_FETCH_MAX calls at once, and each Snap is asked once a
 *   session (kept in memory; a failed call may be tried again after SNAP_RETRY_MS). A chat with 30 links
 *   makes three calls, one after another, never 30.
 * - The words: a line that is only the link shows only the card; a link at the end of a line is left
 *   out of the words (the card stands for it); a link in the middle of a line reads "snap" (a short
 *   link to the same page). At most SNAP_CARDS_MAX cards a line.
 *
 * - A ready card is opened by the game itself (data-opens-here, as the picture lightbox's links), so the
 *   Home Screen app's page viewer (js/site-pages.js, #741) leaves its click to the Snap viewer.
 *
 * QA hooks: [data-snap-cards], a[data-snap-card="<slug>/<id>"] with data-snap-state
 * loading|ready|gone|error, a[data-snap-link] (the short link in a line's words).
 */

import { OPENS_HERE_ATTR } from './site-pages.js?v=639cc988';

export const SNAP_CARDS_MAX = 4;
export const SNAP_BATCH_MAX = 12;
export const SNAP_FETCH_MAX = 2;
export const SNAP_RETRY_MS = 30000;
/** Cards asking within this many ms of each other go in one call. */
export const SNAP_BATCH_WAIT_MS = 40;
/** Snaps kept in memory (the oldest go first). */
export const SNAP_CACHE_MAX = 400;

/** The event a plain click on a ready Snap card or link sends (features/chat-snaps-feature.js opens the viewer and cancels it). */
export const SNAP_OPEN_EVENT = 'groddle:chat-snap-open';

export const SNAP_TEXT = Object.freeze({
  snap: 'Snap',
  inLine: 'snap',
  loading: 'Loading the snap',
  gone: 'Snap not available',
  failed: 'Open the snap page',
  by: (name) => `by ${name}`,
  label: (caption, name) => `Snap${caption ? `: ${caption}` : ''}${name ? `, by ${name}` : ''}`,
  embedHint: 'Paste a Groddle Snap link to embed it inline.',
});

/** Characters an address may hold in note/book text (RFC 3986 ASCII, matching js/chat-links.js). */
const EMBED_URL_CHARS = "A-Za-z0-9\\-._~:/?#\\[\\]@!$&'()*+,;=%";
const EMBED_CANDIDATE = new RegExp(`(^|[^A-Za-z0-9_@.\\-/:%+])((?:https?:\\/\\/|www\\.|groddleafternoon\\.com(?![A-Za-z0-9-]))[${EMBED_URL_CHARS}]*)`, 'gi');
const EMBED_TRAILING = new Set(['.', ',', '!', '?', ';', ':', "'", '"', '*']);
const EMBED_LINK_MAX = 400;
const countChar = (s, ch) => s.split(ch).length - 1;

function trimEmbedTrailing(raw) {
  let s = String(raw || '');
  for (;;) {
    const c = s.at(-1);
    if (c === undefined) break;
    if (EMBED_TRAILING.has(c)) s = s.slice(0, -1);
    else if (c === ')' && countChar(s, ')') > countChar(s, '(')) s = s.slice(0, -1);
    else if (c === ']' && countChar(s, ']') > countChar(s, '[')) s = s.slice(0, -1);
    else break;
  }
  return s;
}

/**
 * PURE (#1440 / I269): splits note or book page text into plain text segments and allowlisted
 * Groddle Snap embeds in document order: [{ text }] and [{ text, href, snap }].
 * Non-Groddle URLs, arbitrary image URLs, javascript:/data: schemes, userinfo URLs, raw HTML,
 * and Snap URLs past `max` all remain plain text.
 */
export function snapEmbedSegments(text, { hosts = snapHostsFor(), max = SNAP_CARDS_MAX } = {}) {
  const s = String(text ?? '');
  if (!s) return [];
  const cap = Math.max(0, Math.floor(Number(max) || 0));
  if (!hosts?.length || cap <= 0) return [{ text: s }];
  const out = [];
  const pushText = (chunk) => {
    if (!chunk) return;
    const last = out.at(-1);
    if (last && !last.snap) last.text += chunk;
    else out.push({ text: chunk });
  };
  let at = 0;
  let embeds = 0;
  EMBED_CANDIDATE.lastIndex = 0;
  for (let m = EMBED_CANDIDATE.exec(s); m; m = EMBED_CANDIDATE.exec(s)) {
    if (embeds >= cap) break;
    const start = m.index + m[1].length;
    const raw = trimEmbedTrailing(m[2]);
    let match = null;
    if (raw && raw.length <= EMBED_LINK_MAX) {
      const hasScheme = /^https?:\/\//i.test(raw);
      const bareOk = !hasScheme && /^(?:www\.|groddleafternoon\.com(?![A-Za-z0-9-]))/i.test(raw);
      if (hasScheme || bareOk) {
        const href = hasScheme ? raw : `https://${raw}`;
        const snap = readSnapLink(href, { hosts });
        if (snap) {
          try {
            match = { snap, href: new URL(href).href };
          } catch {
            match = null;
          }
        }
      }
    }
    if (!match) {
      EMBED_CANDIDATE.lastIndex = start + 1;
      continue;
    }
    pushText(s.slice(at, start));
    out.push({ text: raw, href: match.href, snap: match.snap });
    embeds += 1;
    at = start + raw.length;
    EMBED_CANDIDATE.lastIndex = at;
  }
  pushText(s.slice(at));
  return out;
}

/** The home site's two hosts: a Snap link to either is the same Snap. */
const HOME = Object.freeze(['groddleafternoon.com', 'www.groddleafternoon.com']);

/** A Snap page's path: /players/<slug>/snaps/<id>/ (the site's PlayerPages snapPage, SnapCards KEY). */
const SNAP_PATH = /^\/players\/([a-z0-9][a-z0-9.-]{0,80})\/snaps\/([1-9]\d{0,11})\/?$/;

/** The site's own picture route for a Snap (js/snaps.js isSnapUrl, the same rule). */
const SNAP_PICTURE = /^\/players\/\d{1,12}\/snaps\/\d{1,12}\/(?:small|picture)(?:\?v=[0-9a-f]{8})?$/;
const SNAP_PAGE = /^\/players\/[a-z0-9][a-z0-9.-]{0,80}\/snaps\/\d{1,12}\/$/;

/** PURE: the hosts whose Snap links this page draws as cards: the page's own (the home site's two together). */
export function snapHostsFor(pageHost = globalThis.location?.host || '') {
  const h = String(pageHost || '').toLowerCase();
  if (!h) return [];
  return HOME.includes(h) ? [...HOME] : [h];
}

/**
 * PURE: a link (an absolute address, as js/chat-links.js readLink gives) as a Snap of this site:
 * { key: "<slug>/<id>", slug, id, page: "/players/<slug>/snaps/<id>/" }, or null.
 */
export function readSnapLink(href, { hosts = snapHostsFor() } = {}) {
  let u;
  try {
    u = new URL(String(href || ''));
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password) return null;
  if (!hosts.includes(u.host.toLowerCase())) return null;
  const m = SNAP_PATH.exec(u.pathname);
  if (!m) return null;
  const slug = m[1];
  const id = Number(m[2]);
  return { key: `${slug}/${id}`, slug, id, page: `/players/${slug}/snaps/${id}/` };
}

/** PURE: whether an address is the site's own Snap picture route (small or picture), the only picture a card shows. */
export function isSnapPicture(url) {
  return SNAP_PICTURE.test(String(url || ''));
}

/**
 * PURE: the site's answer for one Snap made safe to draw: { caption, line, name, small, picture, page,
 * width, height, mine, shown, hidden }, or null (not available, or anything not from the site's routes).
 */
export function cleanCard(card) {
  if (!card || typeof card !== 'object') return null;
  if (!isSnapPicture(card.small) || !isSnapPicture(card.picture) || !SNAP_PAGE.test(String(card.page || ''))) return null;
  const n = (v) => Math.max(0, Math.min(20000, Math.floor(Number(v) || 0)));
  return {
    caption: String(card.caption || '').slice(0, 500),
    line: String(card.line || '').slice(0, 300),
    name: String(card.owner?.name || '').slice(0, 80),
    small: card.small,
    picture: card.picture,
    page: card.page,
    width: n(card.width),
    height: n(card.height),
    mine: card.mine === true,
    shown: card.shown !== false,
    hidden: card.hidden === true,
  };
}

/* ------------------------------------------------------------------ */
/* Asking the site                                                      */
/* ------------------------------------------------------------------ */

/**
 * Where the site starts: the page's <base> (the play pages' is the site root), else the root of its host. A page of the
 * site itself (/chat/) has no <base>, and its own address asked /chat/wp-json/ (Austin 2026-12-27: its cards had no picture).
 */
export function siteBase(doc = globalThis.document, loc = globalThis.location) {
  if (!doc || !loc?.origin || doc.querySelector?.('base[href]')) return doc?.baseURI || loc?.href || '';
  return `${loc.origin}/`;
}

/** The site's cards route, from where the site starts. */
export function cardsUrl(keys, base = siteBase()) {
  const u = new URL('wp-json/groddle/v1/snaps/cards', base);
  u.searchParams.set('s', keys.join(','));
  return u.href;
}

/**
 * The default call: same origin, with the multiplayer page's REST nonce when it has one (so a player's
 * own private Snap shows them its card, as its page does); a nonce gone stale is asked again without
 * one (the public view). { "<slug>/<id>": card | null }.
 */
export async function fetchSnapCards(keys, { fetchFn = globalThis.fetch?.bind(globalThis), base, nonce = globalThis.GRODDLE_MP_BOOT?.nonce || '' } = {}) {
  if (!fetchFn) throw new Error('no fetch');
  const url = cardsUrl(keys, base);
  const ask = (withNonce) => fetchFn(url, { credentials: 'same-origin', headers: withNonce ? { 'X-WP-Nonce': withNonce } : {} });
  let res = await ask(nonce);
  if (res.status === 403 && nonce) res = await ask('');
  if (!res.ok) throw new Error(`snap cards ${res.status}`);
  const data = await res.json();
  return data && typeof data.cards === 'object' && data.cards ? data.cards : {};
}

/**
 * The loader: get(key) answers { state: 'ready', card } or { state: 'gone' } (or { state: 'error' }
 * when the site could not be asked), each Snap asked once. Keys asked within SNAP_BATCH_WAIT_MS go in
 * one call of up to batchMax; at most maxInflight calls run at once, the rest wait their turn.
 */
export function createSnapCardLoader({
  fetchCards = (keys) => fetchSnapCards(keys),
  batchMax = SNAP_BATCH_MAX,
  maxInflight = SNAP_FETCH_MAX,
  waitMs = SNAP_BATCH_WAIT_MS,
  retryMs = SNAP_RETRY_MS,
  cacheMax = SNAP_CACHE_MAX,
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
} = {}) {
  const known = new Map(); // key -> { state, card?, at }
  const pending = new Map(); // key -> [resolve]
  const queue = []; // keys waiting for a call
  let inflight = 0;
  let timer = null;
  let calls = 0;

  const keep = (key, entry) => {
    known.delete(key);
    known.set(key, entry);
    while (known.size > cacheMax) known.delete(known.keys().next().value);
  };
  const settle = (key, entry) => {
    keep(key, entry);
    const waiting = pending.get(key) || [];
    pending.delete(key);
    for (const done of waiting) done(entry);
  };

  function pump() {
    timer = null;
    while (inflight < maxInflight && queue.length) {
      const keys = queue.splice(0, batchMax);
      inflight += 1;
      calls += 1;
      Promise.resolve()
        .then(() => fetchCards(keys))
        .then((answer) => {
          for (const key of keys) {
            const card = cleanCard(answer?.[key]);
            settle(key, card ? { state: 'ready', card, at: now() } : { state: 'gone', at: now() });
          }
        }, () => {
          for (const key of keys) settle(key, { state: 'error', at: now() });
        })
        .finally(() => {
          inflight -= 1;
          if (queue.length && !timer) pump();
        });
    }
  }

  /** What is known of a Snap now, or null (an error old enough to try again is not known). */
  function peek(key) {
    const e = known.get(key);
    if (!e) return null;
    if (e.state === 'error' && now() - e.at >= retryMs) return null;
    return e;
  }

  function get(key) {
    const e = peek(key);
    if (e) return Promise.resolve(e);
    return new Promise((resolve) => {
      const waiting = pending.get(key);
      if (waiting) {
        waiting.push(resolve);
        return;
      }
      pending.set(key, [resolve]);
      queue.push(key);
      if (!timer) timer = setTimer(pump, waitMs);
    });
  }

  return {
    get,
    peek,
    get calls() { return calls; },
    get inflight() { return inflight; },
    /** Tests. */
    forget() { known.clear(); },
  };
}

let sharedLoader = null;
/** The page's one loader (tests may set their own with setSnapCardLoader). */
export function snapCardLoader() {
  return (sharedLoader ||= createSnapCardLoader());
}
export function setSnapCardLoader(loader) {
  sharedLoader = loader || null;
}

/* ------------------------------------------------------------------ */
/* The cards                                                            */
/* ------------------------------------------------------------------ */

function node(doc, tag, cls, text) {
  const n = doc.createElement(tag);
  if (cls) n.setAttribute('class', cls);
  if (text) n.textContent = text;
  return n;
}

/** A Snap's card, waiting for the site (filled at once when the Snap is known already). */
export function snapCardElement(doc, snap, { href, loader = null, inline = false } = {}) {
  const a = node(doc, 'a', inline ? 'chat-snap-card note-snap-card' : 'chat-snap-card');
  a.setAttribute('href', href);
  a.setAttribute('target', '_blank');
  a.setAttribute('rel', 'noopener');
  a.setAttribute('data-snap-card', snap.key);
  if (inline) a.setAttribute('data-snap-inline', '');
  a.setAttribute('data-snap-state', 'loading');
  a.setAttribute('title', SNAP_TEXT.snap);
  const pic = node(doc, 'span', 'chat-snap-card-pic');
  pic.setAttribute('aria-hidden', 'true');
  const words = node(doc, 'span', 'chat-snap-card-words');
  words.append(node(doc, 'span', 'chat-snap-card-caption', SNAP_TEXT.snap), node(doc, 'span', 'chat-snap-card-meta', SNAP_TEXT.loading));
  a.append(pic, words);
  const known = loader?.peek?.(snap.key);
  if (known) fillSnapCard(a, known, { doc });
  return a;
}

/** Draws what is known of a Snap into its card: ready (picture, caption, by whom), gone, or an error (a plain link). */
export function fillSnapCard(a, entry, { doc = a.ownerDocument || globalThis.document } = {}) {
  const inline = a.getAttribute('data-snap-inline') != null;
  const effective = inline && entry?.state === 'ready' && entry.card?.hidden ? { state: 'gone' } : entry;
  const state = effective?.state || 'loading';
  if (a.getAttribute('data-snap-state') === state && state !== 'ready') return a;
  const [pic, words] = a.children || [];
  const caption = words?.children?.[0];
  const meta = words?.children?.[1];
  a.setAttribute('data-snap-state', state);
  if (state === 'ready') {
    const c = effective.card;
    const img = pic?.children?.[0] || node(doc, 'img', 'chat-snap-card-img');
    img.setAttribute('alt', '');
    img.setAttribute('loading', 'lazy');
    img.setAttribute('decoding', 'async');
    // A board post's card (appendPostSnaps) shows the whole picture, in its own shape.
    const large = a.getAttribute('data-snap-large') != null;
    const src = large ? c.picture : c.small;
    if (large && c.width && c.height) img.setAttribute('style', `aspect-ratio: ${c.width} / ${c.height}`);
    if (img.getAttribute('src') !== src) img.setAttribute('src', src);
    if (!pic.children?.length) pic.append(img);
    if (caption) caption.textContent = c.caption || SNAP_TEXT.snap;
    if (meta) meta.textContent = c.name ? SNAP_TEXT.by(c.name) : '';
    a.setAttribute('title', c.line || SNAP_TEXT.snap);
    a.setAttribute('aria-label', SNAP_TEXT.label(c.caption, c.name));
    // #741: the game opens a ready Snap over itself, so the Home Screen app's page viewer leaves it be (js/site-pages.js).
    a.setAttribute(OPENS_HERE_ATTR, '');
    return a;
  }
  if (state === 'gone') {
    // Never its picture, and no link: the page would not open for this reader either.
    pic?.replaceChildren?.();
    a.removeAttribute('href');
    a.removeAttribute('target');
    a.removeAttribute(OPENS_HERE_ATTR);
    a.setAttribute('aria-disabled', 'true');
    a.removeAttribute('title');
    a.setAttribute('aria-label', SNAP_TEXT.gone);
    if (caption) caption.textContent = SNAP_TEXT.gone;
    if (meta) meta.textContent = '';
    return a;
  }
  if (state === 'error') {
    // The site did not answer: the card stays a link to the Snap's page.
    if (caption) caption.textContent = SNAP_TEXT.snap;
    if (meta) meta.textContent = SNAP_TEXT.failed;
  }
  return a;
}

/** Fills every card of `key` on the page with what is known. */
export function fillSnapCards(doc, key, entry) {
  for (const a of doc.querySelectorAll?.('a[data-snap-card]') || []) {
    if (a.getAttribute('data-snap-card') === key) fillSnapCard(a, entry, { doc });
  }
}

const watchers = new WeakMap(); // document -> IntersectionObserver

/**
 * Asks for a card's Snap once the card is in view (or at once with no IntersectionObserver when
 * `eager`); every card of that Snap on the page is filled when the answer comes. Without an
 * IntersectionObserver (tests, an old browser) and not eager, the card stays a plain link.
 */
export function watchSnapCard(a, { doc = a.ownerDocument || globalThis.document, loader = snapCardLoader(), eager = false } = {}) {
  const key = a.getAttribute('data-snap-card');
  if (!key || loader.peek(key)?.state === 'ready' || loader.peek(key)?.state === 'gone') return false;
  const apply = (entry) => {
    fillSnapCard(a, entry, { doc });
    fillSnapCards(doc, key, entry);
  };
  const ask = () => loader.get(key).then(apply);
  const IO = doc?.defaultView?.IntersectionObserver;
  if (!IO) {
    if (eager) ask();
    return eager;
  }
  let io = watchers.get(doc);
  if (!io) {
    io = new IO((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        const k = e.target.getAttribute('data-snap-card');
        if (k) loader.get(k).then((entry) => {
          fillSnapCard(e.target, entry, { doc });
          fillSnapCards(doc, k, entry);
        });
      }
    }, { rootMargin: '160px 0px' });
    watchers.set(doc, io);
  }
  io.observe(a);
  return true;
}

/**
 * The Snaps linked in a post on the site's boards (Austin 2026-12-27; groddle-afternoon-site community/community.js): each
 * post body under `root`, once, gets a large card for each of its Snap links (SNAP_CARDS_MAX a post, each Snap once),
 * right after the paragraph that has it. A bare address goes, as the card stands for it, and its line with it when nothing
 * else is on it; a link with words of its own stays. A quote or code keeps plain links. How many cards were made.
 */
export function appendPostSnaps(root, { doc = root?.ownerDocument || globalThis.document, hosts = snapHostsFor(), loader = snapCardLoader(), eager = true } = {}) {
  let made = 0;
  for (const body of root?.querySelectorAll?.('[data-post-body]:not([data-snaps-drawn])') || []) {
    body.setAttribute('data-snaps-drawn', '');
    const seen = new Set();
    const after = new Map(); // block -> the last card put after it
    for (const a of [...body.querySelectorAll('a[data-chat-link="home"]')]) {
      const href = a.getAttribute('href');
      const snap = readSnapLink(href, { hosts });
      if (!snap || a.closest('blockquote, pre, code')) continue;
      if (!seen.has(snap.key) && seen.size >= SNAP_CARDS_MAX) continue;
      const block = [...body.children].find((x) => x.contains(a));
      if (!block) continue;
      if (/^(?:https?:\/\/|www\.)/i.test(a.textContent.trim()) || a.textContent.trim().startsWith('groddleafternoon.com/')) {
        // Its line's break goes with it.
        const alone = (n, side) => { let x = n[side]; while (x && x.nodeType === 3 && !x.textContent.trim()) x = x[side]; return x; };
        const [before, next] = [alone(a, 'previousSibling'), alone(a, 'nextSibling')];
        if (next?.tagName === 'BR' && (!before || before.tagName === 'BR')) next.remove();
        else if (!next && before?.tagName === 'BR') before.remove();
        a.remove();
      }
      if (!seen.has(snap.key)) {
        seen.add(snap.key);
        const card = snapCardElement(doc, snap, { href });
        card.setAttribute('data-snap-large', '');
        (after.get(block) || block).after(card);
        after.set(block, card);
        const known = loader.peek(snap.key);
        if (known) fillSnapCard(card, known, { doc });
        else watchSnapCard(card, { doc, loader, eager });
        made += 1;
      }
      if (after.has(block) && !block.textContent.trim() && !block.querySelector('img, svg')) block.remove();
    }
  }
  return made;
}

/**
 * #1440 / I269: Renders note or book page text into `parent` using safe DOM APIs only.
 * Plain text renders identically (`textContent`); allowlisted Groddle Snap URLs render inline
 * right where they appear as live Snap cards backed by `wp-json/groddle/v1/snaps/cards`.
 * Returns the number of Snap embeds rendered.
 */
export function appendSnapRichText(
  parent,
  text,
  {
    doc = parent?.ownerDocument || globalThis.document,
    hosts = snapHostsFor(doc?.defaultView?.location?.host || globalThis.location?.host || ''),
    loader = snapCardLoader(),
    max = SNAP_CARDS_MAX,
    eager = true,
  } = {},
) {
  const s = String(text ?? '');
  const segs = snapEmbedSegments(s, { hosts, max });
  const hasSnaps = segs.some((seg) => Boolean(seg.snap));
  if (!hasSnaps) {
    if (!parent.children?.length && !parent.childNodes?.length) {
      parent.textContent = s;
    } else if (s) {
      const piece = doc?.createTextNode ? doc.createTextNode(s) : node(doc, 'span', 'note-snap-text', s);
      if (parent.append) parent.append(piece);
      else parent.appendChild?.(piece);
    }
    return 0;
  }
  let count = 0;
  for (let i = 0; i < segs.length; i += 1) {
    const seg = segs[i];
    if (!seg.snap) {
      let chunk = seg.text;
      if (segs[i - 1]?.snap) chunk = chunk.replace(/^\r?\n/, '');
      if (segs[i + 1]?.snap) chunk = chunk.replace(/\r?\n$/, '');
      if (chunk) {
        const piece = doc?.createTextNode ? doc.createTextNode(chunk) : node(doc, 'span', 'note-snap-text', chunk);
        if (parent.append) parent.append(piece);
        else parent.appendChild?.(piece);
      }
      continue;
    }
    const card = snapCardElement(doc, seg.snap, { href: seg.href, loader, inline: true });
    if (parent.append) parent.append(card);
    else parent.appendChild?.(card);
    watchSnapCard(card, { doc, loader, eager });
    count += 1;
  }
  return count;
}

/**
 * #1440 / I269: Handles clicks on embedded `a[data-snap-card]` elements inside a note or book card,
 * matching chat Snap cards (`SNAP_OPEN_EVENT` for plain clicks, new-tab fallback on modified clicks,
 * no-op on unavailable/moderated cards).
 */
export function bindSnapCardClicks(root, { win = root?.ownerDocument?.defaultView || globalThis } = {}) {
  if (!root?.addEventListener) return false;
  root.addEventListener('click', (e) => {
    const sn = e.target?.closest?.('a[data-snap-card]');
    if (!sn || (root.contains && !root.contains(sn))) return;
    if (sn.getAttribute('href') == null) {
      e.preventDefault?.();
      return;
    }
    const plain = (e.button ?? 0) === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
    if (!plain) return;
    const key = sn.getAttribute('data-snap-card');
    const Ev = win?.CustomEvent || globalThis.CustomEvent;
    if (!key || !Ev) return;
    const asked = new Ev(SNAP_OPEN_EVENT, { cancelable: true, detail: { key, link: sn, keys: e.detail === 0 } });
    if (win?.dispatchEvent?.(asked) === false || asked.defaultPrevented) {
      e.preventDefault?.();
      e.stopPropagation?.();
    }
  });
  return true;
}
