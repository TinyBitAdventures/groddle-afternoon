/**
 * Snaps from chat lines, opened over the game (ours, Austin 2026-12-13; js/snap-links.js draws the cards,
 * js/ui/chat-snap-viewer.js is the viewer). A plain click on a Snap's card or its short link in a line
 * sends SNAP_OPEN_EVENT (js/chat-links.js bindChatLinks); this answers it with the viewer, on the Snaps
 * the same chat shows, when the Snap is known (its card ready). A Snap not asked for yet (a card scrolled
 * past before it was seen) holds the click, is asked for, and opens when it comes back ready within
 * SNAP_LATE_MS. A Snap that is not available, or a site that did not answer, is left to the link itself
 * (nothing, or its page in a new tab).
 *
 * QA: canvas data `chatSnapOpen` ("<slug>/<id>" while it is open, '' after), window.groddleChatSnaps
 * { open(key), close(), state() }.
 */

import { SNAP_OPEN_EVENT, fillSnapCards, snapCardLoader } from '../snap-links.js?v=c4348ddc';
import { chatSnapGallery, chatSnapViewer, openChatSnapViewer } from '../ui/chat-snap-viewer.js?v=e8ccb48a';

export const CHAT_SNAPS_FEATURE_ID = 'chat-snaps';

/** How long a click on a Snap not known yet still opens it when the answer comes. */
export const SNAP_LATE_MS = 5000;

/** Where a card's gallery comes from: the chat or note/book card it is in, else the page. */
const CHAT_SCOPE = '[data-social-log], [role="log"], .note-card, ul, ol';

/**
 * Answers a click on the Snap `key`: opens it when ready, or holds the click and asks for a Snap not
 * known yet. True when the click was taken (the link must not open its page).
 */
export function clickChatSnap(key, { link = null, keys = false, doc = globalThis.document, loader = snapCardLoader(), setData = () => {}, now = () => Date.now() } = {}) {
  if (openChatSnap(key, { link, keys, doc, loader, setData })) return true;
  if (loader.peek(key)) return false; // gone, or an error not old enough to ask again
  const asked = now();
  loader.get(key).then((entry) => {
    fillSnapCards(doc, key, entry);
    if (entry?.state !== 'ready' || now() - asked > SNAP_LATE_MS || chatSnapViewer()?.open) return;
    if (link && link.isConnected === false) return;
    openChatSnap(key, { link, keys, doc, loader, setData });
  });
  return true;
}

/**
 * Opens the viewer on the Snap `key`, among the Snaps of the chat `link` is in. True when it opened.
 */
export function openChatSnap(key, { link = null, keys = false, doc = globalThis.document, loader = snapCardLoader(), setData = () => {} } = {}) {
  const known = loader.peek(key);
  if (known?.state !== 'ready') return false;
  if (link?.getAttribute?.('data-snap-inline') != null && known.card?.hidden) return false;
  const scope = link?.closest?.(CHAT_SCOPE) || doc;
  let list = chatSnapGallery(scope, (k) => loader.peek(k));
  let index = list.findIndex((x) => x.key === key);
  if (index < 0) {
    list = [{ key, card: known.card }];
    index = 0;
  }
  const v = openChatSnapViewer({
    list,
    index,
    opener: link,
    keys,
    doc,
    onChange: (k) => setData('chatSnapOpen', k),
    onClose: () => setData('chatSnapOpen', ''),
  });
  return Boolean(v);
}

let bound = null;

export const chatSnapsFeature = {
  id: CHAT_SNAPS_FEATURE_ID,

  init(engine) {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const setData = (k, v) => engine?.setData?.(k, v);
    if (bound) window.removeEventListener(SNAP_OPEN_EVENT, bound);
    bound = (e) => {
      const { key, link, keys } = e.detail || {};
      if (key && clickChatSnap(key, { link, keys, setData })) e.preventDefault();
    };
    window.addEventListener(SNAP_OPEN_EVENT, bound);
    globalThis.groddleChatSnaps = {
      open: (key) => openChatSnap(key, { link: document.querySelector?.(`a[data-snap-card="${String(key).replace(/["\\]/g, '')}"]`), setData }),
      close: () => chatSnapViewer()?.close(),
      state: () => {
        const v = chatSnapViewer();
        return { open: Boolean(v?.open), key: v?.open ? v.key : '', index: v?.index ?? -1, count: v?.count ?? 0, calls: snapCardLoader().calls };
      },
    };
  },
};
