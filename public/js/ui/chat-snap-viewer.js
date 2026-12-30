/**
 * A Snap from a chat line, over the game (ours, Austin 2026-12-13: "turn the links to snapshots into
 * automatic thumbnails which open up directly in game", js/snap-links.js). It wears the album viewer's
 * look (features/snaps-feature.js .snap-viewer, G1240): the Snap on a dark scrim, fitted to the screen
 * and never larger than its own size (a cropped Snap is small), its caption, where, when and by whom,
 * and three actions:
 * - Open in a new tab: the Snap's page on the site (rel noopener); "Open over the game" in the Home Screen
 *   app, whose page viewer takes it (js/site-pages.js, #741).
 * - Copy link: the page's full address (by hand from a field where the clipboard says no).
 * - Back to the game, on a phone or tablet, where the thumb is (#2117: with no browser round it a × under the clock was no way out).
 * - Close: the x, Escape, a click on the scrim beside the picture, or the phone's Back.
 * Previous and Next (the arrow keys, a swipe) go between the Snaps whose cards the same chat shows.
 *
 * While it is open every key stays in it (nothing walks, jumps or reaches the chat behind), as the
 * album viewer and the picture lightbox (js/ui/picture-lightbox.js); a key that lands elsewhere is
 * taken before the game's own keys hear it. Focus goes back the shared way (js/ui/focus-return.js):
 * to the card after a keyboard open, otherwise to the world.
 *
 * QA hooks: [data-chat-snap-viewer] (data-key, data-index, data-count), [data-chat-snap-img],
 * [data-chat-snap-caption], [data-chat-snap-meta], [data-chat-snap-state], [data-chat-snap-tab],
 * [data-chat-snap-copy], [data-chat-snap-close], [data-chat-snap-step="prev|next"], [data-chat-snap-msg].
 */

import { focusBack } from './focus-return.js?v=da190597';
import { sitePageWhere } from '../site-pages.js?v=639cc988';

export const CHAT_SNAP_TEXT = Object.freeze({
  viewer: 'Snap',
  /** #741: "Open in a new tab", or "Open over the game" in the Home Screen app (js/site-pages.js sitePageWhere). */
  open: (href, win) => `Open ${sitePageWhere(href, win)}`,
  copyLink: 'Copy link',
  copied: 'Link copied.',
  copyFailed: 'Copy the link from here:',
  close: 'Close (Esc)',
  back: 'Back to the game',
  prev: 'Previous snap',
  next: 'Next snap',
  position: (n, of) => `${n} of ${of}`,
  // The owner's own Snap that nobody else sees (its page says the same).
  privateNote: 'Only you can see this snap.',
  hiddenNote: 'Moderators hid this snap. Only you can see it.',
});

/** A swipe across the picture at least this long (px) goes to the next or previous Snap. */
export const CHAT_SNAP_SWIPE = 50;

/** PURE: the Snap `dir` away from `index` in a list of `count`, or -1 at either end. */
export function chatSnapStep(count, index, dir) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const i = Math.floor(Number(index));
  if (!n || !Number.isFinite(i) || i < 0 || i >= n) return -1;
  const to = i + (dir < 0 ? -1 : 1);
  return to >= 0 && to < n ? to : -1;
}

/** PURE: the line under the caption: where, when and by whom (the site's), and "2 of 5" in a gallery. */
export function chatSnapMeta(card, index, count) {
  return [card?.line || '', count > 1 ? CHAT_SNAP_TEXT.position(index + 1, count) : ''].filter(Boolean).join(' · ');
}

/** PURE: the owner's own note for a Snap only they can see, else ''. */
export function chatSnapNote(card) {
  if (!card?.mine) return '';
  if (card.hidden) return CHAT_SNAP_TEXT.hiddenNote;
  return card.shown ? '' : CHAT_SNAP_TEXT.privateNote;
}

/**
 * PURE (given a lookup): the Snaps a chat shows, in order, each once: [{ key, card }] for the cards
 * under `scope` whose Snap is ready. `peek(key)` is the loader's.
 */
export function chatSnapGallery(scope, peek) {
  const out = [];
  const seen = new Set();
  for (const a of scope?.querySelectorAll?.('a[data-snap-card]') || []) {
    const key = a.getAttribute('data-snap-card');
    if (!key || seen.has(key)) continue;
    const e = peek(key);
    if (e?.state !== 'ready') continue;
    if (a.getAttribute('data-snap-inline') != null && e.card?.hidden) continue;
    seen.add(key);
    out.push({ key, card: e.card });
  }
  return out;
}

function el(doc, tag, attrs = {}, text = '') {
  const n = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true) n.setAttribute(k, '');
    else if (v !== false && v != null) n.setAttribute(k, String(v));
  }
  if (text) n.textContent = text;
  return n;
}

let current = null;

/** The viewer open now, or null. */
export function chatSnapViewer() {
  return current;
}

/**
 * Opens the viewer on `list[index]` ({ key, card } from chatSnapGallery). `opener` is the card or link
 * clicked; `keys` says it was opened from the keyboard. Returns the viewer: { root, close, step, index }.
 */
export function openChatSnapViewer({ list, index = 0, opener = null, keys = false, doc = globalThis.document, win = doc?.defaultView || globalThis.window, host = null, onChange = () => {}, onClose = () => {} } = {}) {
  const snaps = (Array.isArray(list) ? list : []).filter((x) => x?.card);
  if (!snaps.length || !doc) return null;
  // A second open replaces the first, keeping its Back entry.
  const hist = win?.history;
  const reuse = Boolean(current?.open && hist?.state?.chatSnapViewer);
  current?.close({ focus: false, keepHistory: reuse });
  const T = CHAT_SNAP_TEXT;
  const root = el(doc, 'div', { class: 'snap-viewer chat-snap-viewer', role: 'dialog', 'aria-modal': 'true', 'aria-label': T.viewer, tabindex: '-1', 'data-chat-snap-viewer': '' });
  const x = el(doc, 'button', { type: 'button', class: 'snap-viewer-x', 'aria-label': T.close, title: T.close, 'data-chat-snap-close': '' }, '×');
  const stage = el(doc, 'div', { class: 'snap-viewer-stage' });
  const img = el(doc, 'img', { class: 'snap-viewer-img', alt: '', draggable: 'false', decoding: 'async', 'data-chat-snap-img': '' });
  const prev = el(doc, 'button', { type: 'button', class: 'snap-viewer-step', 'aria-label': T.prev, title: T.prev, 'data-chat-snap-step': 'prev', 'data-snap-step': 'prev' }, '‹');
  const next = el(doc, 'button', { type: 'button', class: 'snap-viewer-step', 'aria-label': T.next, title: T.next, 'data-chat-snap-step': 'next', 'data-snap-step': 'next' }, '›');
  stage.append(img);
  if (snaps.length > 1) stage.append(prev, next);
  const info = el(doc, 'div', { class: 'snap-viewer-info' });
  const caption = el(doc, 'p', { class: 'snap-viewer-caption', 'data-chat-snap-caption': '' });
  const meta = el(doc, 'p', { class: 'snap-viewer-meta', 'data-chat-snap-meta': '' });
  const note = el(doc, 'p', { class: 'snap-viewer-state', 'data-chat-snap-state': '' });
  const actions = el(doc, 'div', { class: 'snap-viewer-actions' });
  const tab = el(doc, 'a', { class: 'snap-viewer-btn', target: '_blank', rel: 'noopener', 'data-chat-snap-tab': '' });
  const copy = el(doc, 'button', { type: 'button', class: 'snap-viewer-btn', 'data-chat-snap-copy': '' }, T.copyLink);
  const back = el(doc, 'button', { type: 'button', class: 'snap-viewer-btn snap-viewer-back', 'data-chat-snap-back': '' }, T.back);
  actions.append(back, tab, copy);
  const msg = el(doc, 'p', { class: 'snap-viewer-msg', role: 'status', 'aria-live': 'polite', 'data-chat-snap-msg': '' });
  info.append(caption, meta, note, actions, msg);
  root.append(x, stage, info);

  let at = Math.max(0, Math.min(snaps.length - 1, Math.floor(Number(index) || 0)));
  let open = true;
  const pageUrl = (card) => {
    try {
      return new URL(card.page, doc.baseURI || win?.location?.href).href;
    } catch {
      return '';
    }
  };

  function draw() {
    const { key, card } = snaps[at];
    img.setAttribute('src', card.picture);
    if (card.width > 0 && card.height > 0) {
      img.setAttribute('width', String(card.width));
      img.setAttribute('height', String(card.height));
    } else {
      img.removeAttribute('width');
      img.removeAttribute('height');
    }
    img.setAttribute('alt', card.caption || T.viewer);
    caption.textContent = card.caption || '';
    caption.hidden = !card.caption;
    meta.textContent = chatSnapMeta(card, at, snaps.length);
    note.textContent = chatSnapNote(card);
    note.hidden = !note.textContent;
    tab.setAttribute('href', pageUrl(card));
    tab.textContent = T.open(pageUrl(card), win);
    msg.replaceChildren();
    prev.disabled = chatSnapStep(snaps.length, at, -1) < 0;
    next.disabled = chatSnapStep(snaps.length, at, 1) < 0;
    root.setAttribute('data-key', key);
    root.setAttribute('data-index', String(at));
    root.setAttribute('data-count', String(snaps.length));
    onChange(key, at);
  }

  function step(dir) {
    const to = chatSnapStep(snaps.length, at, dir);
    if (to < 0) return at;
    at = to;
    draw();
    return at;
  }

  async function copyLink() {
    const url = pageUrl(snaps[at].card);
    if (!url) return false;
    try {
      await win.navigator.clipboard.writeText(url);
      msg.replaceChildren(doc.createTextNode(T.copied));
      return true;
    } catch {
      const field = el(doc, 'input', { type: 'text', readonly: true, value: url, 'aria-label': T.copyLink, 'data-chat-snap-share': '' });
      msg.replaceChildren(doc.createTextNode(T.copyFailed), field);
      field.focus?.();
      field.select?.();
      return false;
    }
  }

  const focusables = () => [x, ...(snaps.length > 1 ? [prev, next] : []), ...(back.getClientRects?.().length ? [back] : []), tab, copy, ...msg.querySelectorAll('input')].filter((n) => !n.disabled && !n.hidden);

  // Keys in the viewer stay in it.
  root.addEventListener('keydown', (e) => {
    e.stopPropagation();
    const k = e.key;
    if (k === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (k === 'Tab') {
      const all = focusables();
      if (!all.length) return;
      e.preventDefault();
      const i = all.indexOf(doc.activeElement);
      const to = e.shiftKey ? (i <= 0 ? all.length - 1 : i - 1) : (i < 0 || i === all.length - 1 ? 0 : i + 1);
      all[to].focus?.();
      return;
    }
    if (e.target?.tagName === 'INPUT') return;
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      e.preventDefault();
      step(k === 'ArrowLeft' ? -1 : 1);
      return;
    }
    // Space and the other arrows on the viewer itself move nothing behind it.
    if ((k === ' ' || k === 'ArrowUp' || k === 'ArrowDown') && e.target === root) e.preventDefault();
  });
  root.addEventListener('keyup', (e) => e.stopPropagation());
  // A key that lands outside it (focus taken elsewhere) is taken before the game's keys hear it.
  const guard = (e) => {
    if (!open || root.contains(e.target)) return;
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    e.preventDefault();
    root.focus?.({ preventScroll: true });
  };
  win?.addEventListener?.('keydown', guard, true);
  // Presses in it never reach the street or the drawer behind.
  root.addEventListener('pointerdown', (e) => e.stopPropagation());

  // A swipe across the picture goes between the Snaps.
  let swipe = null;
  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || snaps.length < 2) return;
    swipe = { x: e.clientX, y: e.clientY };
  });
  stage.addEventListener('pointerup', (e) => {
    if (!swipe) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > CHAT_SNAP_SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  });
  stage.addEventListener('pointercancel', () => { swipe = null; });
  // A click on the scrim beside the picture closes it.
  stage.addEventListener('click', (e) => { if (e.target === stage) close(); });
  root.addEventListener('click', (e) => { if (e.target === root || e.target === info) close(); });
  x.addEventListener('click', () => close());
  back.addEventListener('click', () => close());
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  copy.addEventListener('click', () => { copyLink(); });

  // The phone's Back closes it (one history entry while it is open, taken back as it closes).
  let pushed = false;
  const onPop = () => {
    pushed = false;
    close();
  };
  try {
    if (reuse) {
      pushed = true;
      win.addEventListener('popstate', onPop);
    } else if (hist?.pushState) {
      hist.pushState({ ...(hist.state && typeof hist.state === 'object' ? hist.state : {}), chatSnapViewer: true }, '');
      pushed = true;
      win.addEventListener('popstate', onPop);
    }
  } catch { /* no history here: Back leaves the page as before */ }

  function close({ focus = true, keepHistory = false } = {}) {
    if (!open) return;
    open = false;
    root.remove();
    win?.removeEventListener?.('keydown', guard, true);
    win?.removeEventListener?.('popstate', onPop);
    if (pushed && !keepHistory && hist?.state?.chatSnapViewer) {
      pushed = false;
      try { hist.back(); } catch { /* nothing to take back */ }
    }
    if (current === api) current = null;
    if (focus) {
      if (keys && opener?.isConnected !== false && typeof opener?.focus === 'function') opener.focus({ preventScroll: true });
      else focusBack(opener?.isConnected ? opener : null, { doc });
    }
    onClose();
  }

  const api = {
    root,
    close,
    step,
    copyLink,
    get open() { return open; },
    get index() { return at; },
    get count() { return snaps.length; },
    get key() { return snaps[at].key; },
  };
  current = api;
  (host || doc.body).append(root);
  draw();
  root.focus?.({ preventScroll: true });
  return api;
}
