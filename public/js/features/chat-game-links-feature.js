/**
 * Links to items and places in chat (rules and the source in js/chat-game-links.js; drawing in
 * js/chat-links.js appendLinkedText).
 *
 * - An item's card in the pack has "Create link for chat" (GetInfoDialog.as 166-180, onChatClick
 *   882-905): "[Apple]" goes into the chat box, which opens and takes the keyboard. The Map's street
 *   menu has "Create Link for Chat" for a street (InteractionMenuController.as 160-166, game.js
 *   openMapStreetMenu through engine.insertChatLink / chatLinkForStreet).
 * - Sending (the chat box's form, before anything else reads it): each "[label]" a link was asked for
 *   becomes the link's wire text, for Local, the party, Global, the channels and groups. Not in an IM:
 *   a link asked for with an IM open goes to Local, and an IM's words go as typed.
 * - A click on a link in chat (js/chat-links.js bindChatLinks sends groddle:chat-game-link): an item
 *   opens its Get Info window (engine.openItemInfo, or a feature answering showItemInfo), else its Encyclopedia
 *   page; a place opens the Map on its region with the street found (game.js openLocationLink, as a
 *   quest's place link does: TSLinkedTextField.as 141-162); a route shows its card (I1371, map-routes-feature openSharedRoute).
 *
 * QA: canvas chatLinkMade (the last link put in the box: kind:id), chatLinkSent (links in the last line
 * sent), chatLinkOpened (kind:id of the last one clicked).
 */

import { ITEM_CATALOG } from '../inventory.js?v=f2b875a0';
import { IM_PREFIX } from '../player-im.js?v=3c7b9619';
import {
  GAME_LINK_TEXT,
  GAME_LINK_WRAP,
  expandChatLinks,
  forgetChatLinks,
  gameLinkSegments,
  itemChatLink,
  locationChatLink,
  pendingChatLinks,
  readGameLink,
  rememberChatLink,
  routeChatLink,
} from '../chat-game-links.js?v=da4855c4';
import { CHAT_MAX_CHARS } from '../ui/chat-input.js?v=d93172fe';
import { GAME_LINK_EVENT } from '../chat-links.js?v=abc82c0a';

export const CHAT_GAME_LINKS_FEATURE_ID = 'chat-game-links';
const VERB_ID = 'chat_link';

let engineRef = null;
let bound = false;

/** The chat boxes a link can go into: the drawer's, and Classic's Local Chat field. */
const CHAT_BOXES = '#local-chat-input, .classic-lower-input';

/** True while the chat on show is an IM (IMs carry no links, js/chat-game-links.js). */
export function showingIm(social) {
  return String(social?.showing || '').startsWith(IM_PREFIX);
}

/**
 * Put a link's "[label]" in the chat box and remember it (InputField.as setLinkText 350-360), the
 * drawer open on a chat that takes it (getChatToFocus): the box that has the keyboard if it is one, else
 * the drawer's. With an IM on show, Local takes it. Returns the box, or null.
 */
export function insertChatLink(link, { doc = globalThis.document, social = engineRef?.social } = {}) {
  if (!link?.display || !link?.markup || !doc) return null;
  if (showingIm(social)) social?.select?.('local');
  const active = doc.activeElement;
  let box = active?.matches?.(CHAT_BOXES) && !showingIm(social) ? active : null;
  if (!box) {
    social?.revealInput?.();
    box = doc.getElementById('local-chat-input');
  }
  if (!box) return null;
  const now = String(box.value || '');
  const gap = now && !/\s$/.test(now) ? ' ' : '';
  box.value = `${now}${gap}${link.display}`;
  rememberChatLink(link);
  box.focus?.({ preventScroll: true });
  const end = box.value.length;
  box.setSelectionRange?.(end, end);
  return box;
}

/** An item's link, named as the catalog names it. */
export function chatLinkForItem(classTsid) {
  const label = ITEM_CATALOG[classTsid]?.label || '';
  return itemChatLink(classTsid, label);
}

/** The words to send: each asked-for "[label]" as its link (none in an IM). */
export function expandForSend(text, social = engineRef?.social) {
  if (showingIm(social)) return { text: String(text ?? ''), used: 0 };
  return expandChatLinks(text, pendingChatLinks(), { max: CHAT_MAX_CHARS });
}

/** I1371: a copied link pasted in the chat box reads "[Route: Meadow round]" there, as one the game put there itself; an IM keeps what was pasted. */
export function onPaste(e, social = engineRef?.social) {
  const box = e?.target?.closest?.(CHAT_BOXES);
  const text = e?.clipboardData?.getData?.('text/plain') || '';
  if (!box || !text.includes(GAME_LINK_WRAP) || showingIm(social) || typeof box.setRangeText !== 'function') return;
  const links = [];
  const words = gameLinkSegments(text).map((seg) => {
    const link = seg.link?.kind === 'route' && seg.name ? routeChatLink(seg.link.stops, seg.name) : null;
    if (link) links.push(link);
    return link?.display || (seg.link ? null : seg.text);
  });
  if (!links.length || words.includes(null)) return;
  e.preventDefault();
  box.setRangeText(words.join(''), box.selectionStart ?? box.value.length, box.selectionEnd ?? box.value.length, 'end');
  for (const link of links) rememberChatLink(link);
  box.dispatchEvent(new Event('input', { bubbles: true }));
}

function onSubmit(e) {
  const form = e?.target;
  if (!form || form.id !== 'local-chat-form') return;
  const input = globalThis.document?.getElementById?.('local-chat-input');
  if (!input) return;
  const pending = pendingChatLinks();
  if (!pending.length) return;
  const out = expandForSend(input.value);
  if (out.used) input.value = out.text;
  engineRef?.setData?.('chatLinkSent', String(out.used));
  forgetChatLinks();
}

/** A link clicked in chat: an item's Get Info (or its Encyclopedia page), a place on the Map. */
export function followChatLink(engine, detail) {
  const link = readGameLink(detail?.kind, detail?.id);
  if (!link || !engine) return false;
  engine.setData?.('chatLinkOpened', `${link.kind}:${link.id}`);
  if (link.kind === 'item') {
    // TSLinkedTextField.as 88-91: showItemInfo. A Get Info window answers showItemInfo; else the page.
    if (engine.query?.('showItemInfo', link.id, engine)) return true;
    // The Get Info window (game.js openItemInfo, lane sys-getinfo) for any item the game knows.
    if (ITEM_CATALOG[link.id] && typeof engine.openItemInfo === 'function') {
      engine.openItemInfo(link.id);
      return true;
    }
    const name = ITEM_CATALOG[link.id]?.label || String(detail?.label || link.id);
    engine.openEncyclopedia?.({ id: link.id, name });
    return true;
  }
  if (link.kind === 'route') {
    // I1371: the route's card; nothing of yours changes until a button in it is pressed.
    return Boolean(engine.query?.('openSharedRoute', { stops: link.stops, name: detail?.name || '', link: detail?.link || null, keys: detail?.keys === true }, engine));
  }
  if (link.kind === 'race_accept') {
    return Boolean(engine.query?.('acceptRaceChallenge', Number(link.id), engine));
  }
  return Boolean(engine.openLocationLink?.(`location|${link.id}`));
}

function bind(engine) {
  if (bound || typeof window === 'undefined') return;
  bound = true;
  // In the capture phase on the window: before the drawer, the groups, the party and the game read the box.
  window.addEventListener('submit', onSubmit, true);
  window.addEventListener('paste', (e) => onPaste(e), true);
  window.addEventListener(GAME_LINK_EVENT, (e) => followChatLink(engineRef || engine, e.detail));
  // The box emptied by hand: the links asked for go too (InputField.as 388-392).
  globalThis.document?.addEventListener?.('input', (e) => {
    if (e.target?.matches?.(CHAT_BOXES) && !String(e.target.value || '').trim()) forgetChatLinks();
  });
}

export const chatGameLinksFeature = {
  id: CHAT_GAME_LINKS_FEATURE_ID,

  init(engine) {
    engineRef = engine;
    bind(engine);
  },

  /** The pack card's "Create link for chat" (GetInfoDialog.as 166-180). */
  packVerbs(classTsid) {
    if (!chatLinkForItem(classTsid)) return [];
    return [{ id: VERB_ID, label: GAME_LINK_TEXT.itemVerb, tooltip: GAME_LINK_TEXT.itemTip, enabled: true, reason: '' }];
  },

  runPackVerb(classTsid, verbId, engine) {
    if (verbId !== VERB_ID) return null;
    const link = chatLinkForItem(classTsid);
    const box = insertChatLink(link, { social: engine?.social });
    if (box) engine?.setData?.('chatLinkMade', `item:${classTsid}`);
    return Boolean(box);
  },

  /** game.js openMapStreetMenu: a street's link, named "<street> in <region>" (InteractionMenuController.as 465). */
  chatLinkForStreet(street) {
    if (!street?.tsid || !street?.hubId) return null;
    return locationChatLink(street.hubId, street.tsid, street.label, street.hubName || '');
  },

  /** game.js openMapStreetMenu: put a street's link in the chat box. */
  insertStreetChatLink(street, engine) {
    const link = this.chatLinkForStreet(street);
    const box = insertChatLink(link, { social: engine?.social });
    if (box) engine?.setData?.('chatLinkMade', `location:${street.hubId}#${street.tsid}`);
    return Boolean(box);
  },

  /** Tests. */
  _reset() {
    forgetChatLinks();
  },
};
