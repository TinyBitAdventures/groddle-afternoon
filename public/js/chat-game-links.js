/**
 * Links to an item or a place in chat (systems audit 2026-11-29, E-records.md M4 "Create Link for Chat").
 *
 * Glitch (blog 2011-04-09 and 2011-06-01; glitch-client): an item's Get Info window had "Create link for
 * chat" (port/GetInfoDialog.as 166-180, onChatClick 882-905), a Ctrl+click on a pack item did the same
 * (pack/PackContainerView.as 390-398), and a street on the hub map had "Create Link for Chat" ("Insert a
 * link to this location in chat", control/InteractionMenuController.as 160-166, 459-466), greyed where
 * the street was no destination. Each put "[label]" in the chat box (view/ui/chat/InputField.as
 * setLinkText 350-360); sending turned it into a client link, `!##TS##!<type>|<id>|<label>!##TS##!`
 * (port/RightSideManager.as CLIENT_LINK_WRAP 76, createClientLink 1332-1347), and every client drew that
 * as an underlined link (parseClientLink 1349-1376) in chat and in the speech bubble. A click on one
 * (view/ui/TSLinkedTextField.as 88-162): an item opened its Get Info (showItemInfo); a place,
 * `location|<hub>#<street>`, opened the hub map on that region with the street flashed.
 *
 * Here the same wire text, for the two link types the verbs make:
 *   item      `!##TS##!item|<class>|<label>!##TS##!`               label: the item's name
 *   location  `!##TS##!location|<hub>#<street>|<label>!##TS##!`   label: "<street> in <region>"
 *   route     `!##TS##!route|<street>,<street>|Route: <name>!##TS##!`   (I1371, ours) a route shared from the Map
 * A route's name is its player's own words, so it goes in the line as plain words, where the server's word filter
 * reads it. The old share code (`groddle-route:v1:<streets>|<name in percent codes>`) is a link too, but never shows
 * its name: the filter cannot read one written so. How many stops is counted here, never taken from the line.
 * Only these shapes become links; anything else between the wraps is shown as its label as words
 * (a link of any other type, a forged one, one cut short by the line's length). The label drawn is the
 * game's own name for the item or street where it knows it, so a link's words cannot pass one thing off
 * as another; the label in the line is only a fallback.
 *
 * Where links are made: every chat, IMs too (W526, Austin 2027-01-01; they went to Local instead until then):
 * the drawer's box, the second one of the large Social and Classic's Local Chat field. A place typed by hand as
 * "[<street> in <region>]" is drawn as its link where the game is there to know the name (js/chat-links.js
 * setPlaceFinder). A box that shows a line again (an edit, a quote) shows "[label]", never the wire text (gameLinkWords).
 *
 * Pure parts are tested in tests/chat-game-links.test.js; js/chat-links.js draws the segments,
 * features/chat-game-links-feature.js makes and follows them.
 */

export const GAME_LINK_WRAP = '!##TS##!';
export const GAME_LINK_KINDS = Object.freeze(['item', 'location', 'race_accept', 'route']);
/** The longest label a link carries (an item's name, or a street and its region). */
export const GAME_LINK_LABEL_MAX = 80;

export const GAME_LINK_TEXT = Object.freeze({
  // GetInfoDialog.as 168; InteractionMenuController.as 162-163.
  itemVerb: 'Create link for chat',
  itemTip: 'Insert a link to this item in chat',
  placeVerb: 'Create Link for Chat',
  placeTip: 'Insert a link to this location in chat',
  placeNoNav: 'This location does not allow navigation',
});

const ITEM_ID = /^[a-z0-9_]{1,64}$/;
const PLACE_ID = /^(\d{1,4})#([GL][A-Z0-9]{8,20})$/;
const RACE_ACCEPT_ID = /^\d{1,12}$/;
const ROUTE_STOP = /^[GL][A-Z0-9]{8,20}$/;
/** The most stops a route has and the longest name (js/map-routes.js ROUTE_MAX_STOPS, ROUTE_NAME_MAX_LEN). */
export const ROUTE_LINK_STOPS = 8;
export const ROUTE_LINK_NAME_MAX = 48;
const ROUTE_WORD = 'Route: ';
/** The Map's old share code in a line; its name (percent codes) is read past, not shown. */
const OLD_ROUTE = /groddle-route:(?:v1:)?([A-Z0-9,]{9,700})(?:\|[A-Za-z0-9\-_.!~*'()%]*)?/gi;
const WRAPPED = /!##TS##!([^!]{0,200}?)!##TS##!/g;

/** A label as a link carries it: one line, no bar or wrap, at most GAME_LINK_LABEL_MAX characters. */
export function cleanLinkLabel(label) {
  return String(label ?? '')
    .split(GAME_LINK_WRAP).join(' ')
    .replace(/[|!\u0000-\u001f\u007f\u2028\u2029]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, GAME_LINK_LABEL_MAX)
    .trim();
}

/** PURE: a route link's streets, as G ids: what is no street id is left out, two the same in a row are one, ROUTE_LINK_STOPS at most. */
export function readRouteStops(id) {
  const out = [];
  for (const raw of String(id || '').slice(0, 700).split(',')) {
    const t = raw.trim().toUpperCase();
    const g = ROUTE_STOP.test(t) ? `G${t.slice(1)}` : '';
    if (g && g !== out.at(-1)) out.push(g);
  }
  return out.slice(0, ROUTE_LINK_STOPS);
}

/** PURE: how a route's link reads: "Route: Meadow round (6 stops)". */
export function routeLinkText(name, n) {
  return `${name ? `${ROUTE_WORD}${name}` : 'Route'} (${n} ${n === 1 ? 'stop' : 'stops'})`;
}

/** PURE: a route's link: { display: "[Route: Meadow round]", markup }, or null. */
export function routeChatLink(stops, name) {
  const words = cleanLinkLabel(name).slice(0, ROUTE_LINK_NAME_MAX).trim();
  const markup = words ? gameLinkMarkup('route', (stops || []).join(','), `${ROUTE_WORD}${words}`) : '';
  return markup ? { display: `[${ROUTE_WORD}${words}]`, markup } : null;
}

/** PURE: a link's kind and id as the game reads them, or null for anything else. */
export function readGameLink(kind, id) {
  const k = String(kind || '');
  const v = String(id || '');
  if (k === 'item' && ITEM_ID.test(v)) return { kind: 'item', id: v };
  if (k === 'race_accept' && RACE_ACCEPT_ID.test(v)) return { kind: 'race_accept', id: v };
  if (k === 'route') {
    const stops = readRouteStops(v);
    return stops.length ? { kind: 'route', id: stops.join(','), stops } : null;
  }
  const m = k === 'location' ? PLACE_ID.exec(v) : null;
  if (m) return { kind: 'location', id: `${m[1]}#G${m[2].slice(1)}`, hubId: m[1], tsid: `G${m[2].slice(1)}` };
  return null;
}

/** PURE: the wire text of a link (empty when the kind or id is not an item or a place). */
export function gameLinkMarkup(kind, id, label) {
  const link = readGameLink(kind, id);
  const words = cleanLinkLabel(label);
  if (!link || !words) return '';
  return `${GAME_LINK_WRAP}${link.kind}|${link.id}|${words}${GAME_LINK_WRAP}`;
}

/** PURE: wire markup for a clickable Local Chat race challenge Accept? link. */
export function raceAcceptChatLink(fromId, label = 'Accept?') {
  return gameLinkMarkup('race_accept', String(fromId || ''), label);
}

/**
 * PURE: a line cut into words and links, in order: [{ text }] and [{ text, link: { kind, id, hubId,
 * tsid } }] (`text` is the label in the line). Something wrapped that is not one of our links is its
 * label as words (or nothing, with no label: parseClientLink's ''). A route's piece also has `name` (its words, '' for
 * an old code) and `typed` (what stands there when the game knows none of its streets). Words next to each other are one piece.
 */
export function gameLinkSegments(text) {
  const s = String(text ?? '');
  const out = [];
  const words = (w) => {
    if (!w) return;
    const last = out.at(-1);
    if (last && !last.link) last.text += w;
    else out.push({ text: w });
  };
  const typed = (w) => {
    let from = 0;
    for (const m of w.matchAll(OLD_ROUTE)) {
      const link = readGameLink('route', m[1]);
      if (!link) continue;
      // Punctuation after the code belongs to the sentence.
      const raw = m[0].replace(/[.!'),]+$/, '');
      words(w.slice(from, m.index));
      out.push({ text: routeLinkText('', link.stops.length), link, name: '', typed: raw });
      from = m.index + raw.length;
    }
    words(w.slice(from));
  };
  let at = 0;
  WRAPPED.lastIndex = 0;
  for (let m = WRAPPED.exec(s); m; m = WRAPPED.exec(s)) {
    typed(s.slice(at, m.index));
    const parts = m[1].split('|');
    const label = cleanLinkLabel(parts.length >= 3 ? parts.slice(2).join(' ') : '');
    const link = parts.length >= 3 ? readGameLink(parts[0], parts[1]) : null;
    if (link?.kind === 'route' && label) {
      const name = (label.startsWith(ROUTE_WORD) ? label.slice(ROUTE_WORD.length) : label).slice(0, ROUTE_LINK_NAME_MAX).trim();
      out.push({ text: routeLinkText(name, link.stops.length), link, name, typed: label });
    } else if (link && label) out.push({ text: label, link });
    else words(label);
    at = m.index + m[0].length;
  }
  typed(s.slice(at));
  return out;
}

/** PURE: whether a line holds a link's wrap, or a route's old code, at all (a cheap test before cutting it up). */
export function hasGameLink(text) {
  const s = String(text ?? '');
  return s.includes(GAME_LINK_WRAP) || /groddle-route:/i.test(s);
}

/** PURE: the line with each link as its label (the speech bubble over the speaker, a log in words). */
export function plainGameLinks(text) {
  if (!hasGameLink(text)) return String(text ?? '');
  return gameLinkSegments(text).map((seg) => seg.text).join('');
}

/**
 * PURE: a sent line as its box had it, to edit or quote it: { text, links }, each link its "[label]" and `links` what
 * expandChatLinks needs to put them back.
 */
export function gameLinkWords(text) {
  const links = [];
  const words = String(text ?? '').replace(WRAPPED, (markup, inner) => {
    const [kind, id, ...rest] = inner.split('|');
    const label = cleanLinkLabel(rest.join(' '));
    if (!label) return '';
    if (!readGameLink(kind, id)) return label;
    links.push({ display: `[${label}]`, markup });
    return `[${label}]`;
  });
  return { text: words, links };
}

/** PURE: an item's link: { display: "[Apple]", markup }, or null. */
export function itemChatLink(classTsid, label) {
  const words = cleanLinkLabel(label);
  const markup = gameLinkMarkup('item', classTsid, words);
  return markup ? { display: `[${words}]`, markup } : null;
}

/** PURE: a street's link: { display: "[Hechey Track in Groddle Forest]", markup }, or null. */
export function locationChatLink(hubId, tsid, streetLabel, hubLabel = '') {
  const street = cleanLinkLabel(streetLabel);
  const hub = cleanLinkLabel(hubLabel);
  const words = cleanLinkLabel(hub ? `${street} in ${hub}` : street);
  const markup = gameLinkMarkup('location', `${hubId}#${tsid}`, words);
  return markup ? { display: `[${words}]`, markup } : null;
}

/**
 * PURE: what the chat box holds, with each "[label]" a link was asked for turned into its wire text
 * (InputField.as text 315-333: the first time it appears, any letter case). A link that would carry the
 * line past `max` characters stays "[label]". Returns { text, used, left }: the links turned, and the ones not.
 */
export function expandChatLinks(text, pending, { max = 1000 } = {}) {
  let out = String(text ?? '');
  let used = 0;
  const left = [];
  for (const p of Array.isArray(pending) ? pending : []) {
    if (!p?.display || !p?.markup) continue;
    const i = out.toLowerCase().indexOf(p.display.toLowerCase());
    if (i < 0) {
      left.push(p);
      continue;
    }
    const next = out.slice(0, i) + p.markup + out.slice(i + p.display.length);
    if (next.length > max) {
      left.push(p);
      continue;
    }
    out = next;
    used += 1;
  }
  return { text: out, used, left };
}

// ---------------------------------------------------------------------------
// The links asked for and not yet sent (the chat box's display_txts / client_links)
// ---------------------------------------------------------------------------

let pending = [];

/** The links asked for since the last line went (a copy). */
export function pendingChatLinks() {
  return pending.slice();
}

/** Remember a link put in the chat box (newest last; one entry per display). */
export function rememberChatLink(link) {
  if (!link?.display || !link?.markup) return;
  pending = pending.filter((p) => p.display !== link.display);
  pending.push({ display: link.display, markup: link.markup });
  if (pending.length > 20) pending.splice(0, pending.length - 20);
}

/** Forget them (InputField.as 344-347), all but the ones in `keep`: two chats can each hold a line not sent yet. */
export function forgetChatLinks(keep = []) {
  pending = keep.slice();
}
