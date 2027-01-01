/**
 * Links in chat lines (Austin 2026-11-04: "https://groddleafternoon.com/contribute/ shows as plain
 * text"). Glitch made the addresses in a chat line links (StringUtil.as linkify 66-90, called for chat
 * lines in RightSideManager.as 319 and the feed in FeedChatElement.as 228): http://, https:// and
 * www. forms, opened in a new window, with a trailing ? ! or . left out of the link. Speech bubbles
 * over avatars were never linked (ChatBubble), and they are not here either (drawn on the canvas).
 *
 * The remake's rules, safety first:
 * - Only http: and https: links. Bare www.<host> and groddleafternoon.com forms become https://.
 *   Nothing else is ever a link (javascript:, data:, file:, mailto: and the rest stay words), and an
 *   address glued to a word or a scheme ("xhttps://", "javascript:https://") is not one either.
 * - An address with a user name or password ("https://groddleafternoon.com@elsewhere.net") stays
 *   words: the part before the @ is what fools a reader.
 * - Trailing punctuation is left out (. , ! ? ; : quotes, and a ) or ] the address did not open).
 * - At most LINK_MAX characters; a longer address stays words.
 * - The DOM is built with text nodes and textContent only, never HTML from the line.
 * - Every link opens in a new tab (target _blank, rel "noopener noreferrer nofollow ugc"). A link to
 *   this game's own site opens at once; any other first asks, naming the real host the link goes to
 *   ("This link goes to example.com. Open it?"), so the words of a line cannot pass one site off as
 *   another (the host is the browser's own reading of the address, punycode for look-alike letters).
 *
 * Links to an item or a place (Glitch's client links, js/chat-game-links.js) are drawn here too: a
 * line's `!##TS##!item|...!##TS##!` is an <a data-game-link> named by the game, which the game follows.
 *
 * Bold and italic words (I1291, js/chat-style.js): *word* and **word** are drawn as <em> and <strong>, their stars
 * left out, links and all; the line itself is never changed.
 *
 * linkSegments(text) is the pure part (tests/chat-links.test.js); appendLinkedText(parent, text)
 * draws a line; bindChatLinks(root) answers clicks on the links under root.
 */

import { gameLinkSegments, hasGameLink, readGameLink, routeLinkText } from './chat-game-links.js?v=f6935cd8';
import { appendEmojiText, hasChatEmoji } from './chat-emojis.js?v=f26b0728';
import { mentionSegments } from './chat-mentions.js?v=3adc784d';
import { OPAQUE, chatBlocks, styleRanges } from './chat-style.js?v=6bae024a';
import { SNAP_CARDS_MAX, SNAP_OPEN_EVENT, SNAP_TEXT, readSnapLink, snapCardElement, snapCardLoader, snapHostsFor, watchSnapCard } from './snap-links.js?v=c4348ddc';
export { plainEmojis } from './chat-emojis.js?v=f26b0728'; // the same previews
export { callsMe, noteName, setMyName } from './chat-mentions.js?v=3adc784d'; // the website's names, in the one copy this file reads
export { SPOILER_WORD, coverSpoilers, quoteOf, spoilerCommand, withoutBoldMarks, withoutQuotes } from './chat-style.js?v=6bae024a'; // the website's one-line previews (community/chat-app.js)
export { expandChatLinks, gameLinkWords } from './chat-game-links.js?v=f6935cd8'; // the website's edit box
import { VIDEO_OPEN_EVENT, takeVideos, videoCardElement } from './chat-video.js?v=b3914998';
export { appendPostSnaps } from './snap-links.js?v=c4348ddc'; // the site's board posts

/** The event a click on a link to an item or a place sends (features/chat-game-links-feature.js follows it). */
export const GAME_LINK_EVENT = 'groddle:chat-game-link';
/** The event a click on an in-game #event=<code> invite link sends (features/host-event-feature.js opens it in place). */
export const EVENT_LINK_EVENT = 'groddle:chat-event-link';

/** The longest address that becomes a link. */
export const LINK_MAX = 400;
export const LINK_REL = 'noopener noreferrer nofollow ugc';
/** The game's own site: links here open without asking. */
export const HOME_HOSTS = Object.freeze(['groddleafternoon.com', 'www.groddleafternoon.com']);
/** The local copy (dev only: it is a home host only while the page itself is served from it). */
export const DEV_HOSTS = Object.freeze(['groddle.localhost']);

/** The characters an address may hold (RFC 3986's, ASCII only). */
const URL_CHARS = "A-Za-z0-9\\-._~:/?#\\[\\]@!$&'()*+,;=%";
/**
 * A candidate: a scheme, a www. or the bare home host, at the start or after a character that is not
 * part of a word, an address or a scheme, then address characters.
 */
const CANDIDATE = new RegExp(`(^|[^A-Za-z0-9_@.\\-/:%+])((?:https?:\\/\\/|www\\.|groddleafternoon\\.com(?![A-Za-z0-9-]))[${URL_CHARS}]*)`, 'gi');
const TRAILING = new Set(['.', ',', '!', '?', ';', ':', "'", '"', '*']);
const HOST_OK = /^(?:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})|localhost|\d{1,3}(?:\.\d{1,3}){3})$/;

const count = (s, ch) => s.split(ch).length - 1;

/** PURE: the address without the punctuation after it ("site.com)." in "(see site.com)." is "site.com"). */
export function trimTrailing(raw) {
  let s = String(raw || '');
  for (;;) {
    const c = s.at(-1);
    if (c === undefined) break;
    if (TRAILING.has(c)) s = s.slice(0, -1);
    else if (c === ')' && count(s, ')') > count(s, '(')) s = s.slice(0, -1);
    else if (c === ']' && count(s, ']') > count(s, '[')) s = s.slice(0, -1);
    else break;
  }
  return s;
}

/**
 * PURE: what an address is as a link, or null when it may not be one:
 * { href (the browser's reading, https:// added to a bare form), host (what the confirm names), home }.
 * `homeHosts`: the hosts that open without asking.
 */
export function readLink(raw, { homeHosts = HOME_HOSTS } = {}) {
  const typed = String(raw || '');
  if (!typed || typed.length > LINK_MAX) return null;
  const scheme = /^(https?):\/\//i.exec(typed);
  const bare = !scheme;
  if (bare && !/^(?:www\.|groddleafternoon\.com(?![A-Za-z0-9-]))/i.test(typed)) return null;
  let u;
  try {
    u = new URL(bare ? `https://${typed}` : typed);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  const hostname = u.hostname.toLowerCase();
  if (!HOST_OK.test(hostname)) return null;
  // A bare form names its host itself: "groddleafternoon.com.example" is not the home host, so it stays words.
  if (bare && !/^www\./i.test(typed) && hostname !== 'groddleafternoon.com') return null;
  const home = homeHosts.includes(hostname);
  return { href: u.href, host: u.host.toLowerCase(), home };
}

/**
 * PURE: a line cut into words and links, in order: [{ text }] and [{ text, href, host, home }]
 * (`text` is what was typed, shown as it was). Words that are next to each other are one piece.
 */
export function linkSegments(text, { homeHosts = HOME_HOSTS } = {}) {
  const s = String(text ?? '');
  const out = [];
  const words = (w) => {
    if (!w) return;
    const last = out.at(-1);
    if (last && !last.href) last.text += w;
    else out.push({ text: w });
  };
  let at = 0;
  CANDIDATE.lastIndex = 0;
  for (let m = CANDIDATE.exec(s); m; m = CANDIDATE.exec(s)) {
    const start = m.index + m[1].length;
    const raw = trimTrailing(m[2]);
    const link = raw ? readLink(raw, { homeHosts }) : null;
    if (!link) {
      // Not a link: look again just after the start (a later scheme inside it gets its turn).
      CANDIDATE.lastIndex = start + 1;
      continue;
    }
    words(s.slice(at, start));
    out.push({ text: raw, ...link });
    at = start + raw.length;
    CANDIDATE.lastIndex = at;
  }
  words(s.slice(at));
  return out;
}

/** The hosts that open without asking on this page: the live site's, and the local copy's while it is the page's own. */
export function homeHostsFor(pageHost = globalThis.location?.hostname || '') {
  const h = String(pageHost || '').toLowerCase();
  return DEV_HOSTS.includes(h) ? [...HOME_HOSTS, h] : [...HOME_HOSTS];
}

/** PURE: the Host an Event invite code in a home-site URL's #event=<code> hash, or '' for anything else. */
export function readEventLink(href, { homeHosts = HOME_HOSTS } = {}) {
  let u;
  try {
    u = new URL(String(href || ''));
  } catch {
    return '';
  }
  if ((u.protocol !== 'http:' && u.protocol !== 'https:') || !homeHosts.includes(u.hostname.toLowerCase())) return '';
  const m = /^#event=([A-Za-z0-9]{4,12})$/i.exec(u.hash || '');
  return m ? m[1].toUpperCase() : '';
}

/** PURE: the confirm's words for a link to another site. */
export function leaveText(host) {
  return `This link goes to ${host}. Open it?`;
}

/**
 * Appends a chat line's words to `parent`, its addresses as links (text nodes and textContent only).
 * A link to one of this site's Snaps (js/snap-links.js) also draws the Snap's card after the words, in
 * one [data-snap-cards] holder (at most SNAP_CARDS_MAX); `snaps: false` leaves them plain links. So does a video
 * alone on its line (js/chat-video.js); one with words beside it is a link.
 * `styles: false` leaves the marks round bold and italic words as typed (words that are no chat line: a report, a notice).
 * Returns the number of links made.
 */
export function appendLinkedText(parent, text, { doc = globalThis.document, homeHosts = homeHostsFor(), gameLabel = gameLinkLabel, snaps = true, styles = true, snapHosts = snapHostsFor() } = {}) {
  const found = snaps ? [] : null;
  const n = drawLinked(parent, text, { doc, homeHosts, gameLabel, snapHosts, found, styles });
  if (found?.length) appendSnapCards(parent, found, doc);
  return n;
}

/** The Snaps' cards under a line's words, each Snap once. */
function appendSnapCards(parent, found, doc) {
  const box = doc.createElement('span');
  box.setAttribute('class', 'chat-snap-cards');
  box.setAttribute('data-snap-cards', '');
  const seen = new Set();
  for (const one of found) {
    if (one.video) {
      box.append(videoCardElement(doc, one, { rel: LINK_REL }));
      continue;
    }
    const { snap, href } = one;
    if (seen.has(snap.key) || seen.size >= SNAP_CARDS_MAX) continue;
    seen.add(snap.key);
    const loader = snapCardLoader();
    const card = snapCardElement(doc, snap, { href, loader });
    box.append(card);
    watchSnapCard(card, { doc, loader });
  }
  parent.append(box);
}

/** PURE: whether only spaces and Snap links are left of a line's pieces from `i` on (the cards stand for those). */
const restIsSnaps = (segs, i, hosts) => segs.slice(i).every((s) => !s.game && (s.href ? Boolean(readSnapLink(s.href, { hosts })) : !String(s.text).trim()));

/**
 * W526: the place a typed "[Snullin Ballin in Nottis]" names, as the link's markup makes it ({ hubId, tsid }), or null
 * (set once by features/chat-game-links-feature.js). The website has no street names here, and draws the words.
 */
let placeFinder = null;
export function setPlaceFinder(fn) {
  placeFinder = typeof fn === 'function' ? fn : null;
}
/** Square brackets that are not the words of a [link](address). */
const BRACKETED = /\[([^[\]\n]{3,80})\](?!\()/g;

/** A piece of words cut at the places named in it; `typed` is what stands there in code. */
function typedPlaces(seg) {
  if (!placeFinder || seg.href || !seg.text.includes('[')) return [seg];
  const out = [];
  let at = 0;
  for (const m of seg.text.matchAll(BRACKETED)) {
    const place = placeFinder(m[1]);
    const link = place && readGameLink('location', `${place.hubId}#${place.tsid}`);
    if (!link) continue;
    if (m.index > at) out.push({ ...seg, text: seg.text.slice(at, m.index) });
    out.push({ text: m[1], game: { text: m[1], link }, typed: m[0] });
    at = m.index + m[0].length;
  }
  if (!at) return [seg];
  if (at < seg.text.length) out.push({ ...seg, text: seg.text.slice(at) });
  return out;
}

/** A line's pieces in order: words, addresses (linkSegments) and links to an item or a place ({ text, game }). */
function linePieces(text, homeHosts) {
  const words = (s) => linkSegments(s, { homeHosts }).flatMap(typedPlaces);
  if (!hasGameLink(text)) return words(text);
  return gameLinkSegments(text).flatMap((seg) => {
    if (!seg.link) return words(seg.text);
    const game = seg.link.kind === 'route' ? knownRoute(seg) : seg;
    return [game ? { text: game.text, game } : { text: seg.typed }];
  });
}

/** I1336: [words](address), as the boards have it: the link reads the words. An address as the words stays as typed, so none hides another. */
function namedLinks(segs) {
  const out = segs.map((seg) => ({ ...seg }));
  for (let i = 1; i + 1 < out.length; i += 1) {
    const [a, link, b] = [out[i - 1], out[i], out[i + 1]];
    if (!link.href || a.href || a.game || b.href || b.game) continue;
    const m = /(^|[\s("'])\[([^[\]\n]{1,200})\]\($/.exec(a.text);
    if (!m || !m[2].trim() || !/^\)(?=$|\s|[.,!?;:)"']+(?:\s|$))/.test(b.text)) continue;
    // The start of a piece that is not the start of the message follows a link.
    if (!m[1] && i > 1) continue;
    a.text = a.text.slice(0, m.index + m[1].length);
    link.words = m[2];
    b.text = b.text.slice(1);
  }
  return out.filter((seg) => seg.href || seg.game || seg.text);
}

/** A link with words of its own, back as it was typed (a code block shows everything so). */
const asTyped = (seg) => (seg.words ? [{ text: `[${seg.words}](` }, { ...seg, words: '' }, { text: ')' }] : [seg]);

const isLink = (seg) => Boolean(seg.href || seg.game);
/** The pieces as one string, each link one character of it. */
const flatten = (segs) => segs.map((seg) => (isLink(seg) ? OPAQUE : seg.text)).join('');

/** The pieces of flatten(segs) from `from` to `to`. */
function piecesBetween(segs, from, to) {
  const out = [];
  let base = 0;
  for (const seg of segs) {
    const end = base + (isLink(seg) ? OPAQUE.length : seg.text.length);
    const [a, b] = [Math.max(from, base), Math.min(to, end)];
    if (a < b) out.push(isLink(seg) ? seg : { ...seg, text: seg.text.slice(a - base, b - base) });
    base = end;
  }
  return out;
}

/** I1291: the pieces cut where bold or italic starts and ends, the marks left out; a link keeps whole ({ ...piece, bold, italic }). */
function styledPieces(segs) {
  const ranges = styleRanges(flatten(segs));
  if (!ranges) return segs;
  const out = [];
  let base = 0;
  for (const seg of segs) {
    const end = base + (isLink(seg) ? OPAQUE.length : seg.text.length);
    for (const r of ranges) {
      const from = Math.max(r.from, base);
      const to = Math.min(r.to, end);
      if (from < to) out.push({ ...seg, bold: r.bold, italic: r.italic, struck: r.struck, code: r.code, spoiler: r.spoiler, ...(isLink(seg) ? {} : { text: seg.text.slice(from - base, to - base) }) });
    }
    base = end;
  }
  return out;
}

const STYLE_TAGS = Object.freeze([['bold', 'strong'], ['italic', 'em'], ['struck', 'del'], ['code', 'code']]);

function drawLinked(line, text, opts) {
  if (!opts.styles) return drawPieces(line, linePieces(text, opts.homeHosts), opts);
  let all = namedLinks(linePieces(text, opts.homeHosts));
  let taken = 0;
  if (opts.found) {
    const videos = [];
    all = takeVideos(all, videos);
    taken = videos.length;
    opts.found.push(...videos);
    if (!all.length) return taken;
  }
  const blocks = chatBlocks(flatten(all));
  if (!blocks) return taken + drawPieces(line, styledPieces(all), opts);
  const { doc } = opts;
  let n = taken;
  const block = (tag, kind, into = line) => {
    const el = doc.createElement(tag);
    if (kind) el.setAttribute('class', `chat-block chat-${kind}`);
    into.append(el);
    return el;
  };
  for (const { kind, lines } of blocks) {
    if (kind === 'ul' || kind === 'ol') {
      const list = block(kind, 'list');
      for (const l of lines) {
        const item = block('li', '', list);
        if (l.n != null) item.setAttribute('value', String(l.n));
        n += drawPieces(item, styledPieces(piecesBetween(all, l.from, l.to)), opts);
      }
      continue;
    }
    // Lines next to each other in the message: one stretch of it, its breaks kept.
    const into = kind === 'text' ? line : kind === 'code' ? block('code', '', block('pre', 'code')) : block('blockquote', 'quote');
    lines.forEach((l, i) => {
      if (i) into.append(doc.createTextNode('\n'));
      const pieces = piecesBetween(all, l.from, l.to);
      n += drawPieces(into, kind === 'code' ? pieces.flatMap(asTyped).map((seg) => ({ ...seg, plain: true })) : styledPieces(pieces), opts);
    });
  }
  return n;
}

/** Plain words, the pictures and (in a chat line) the names called in them. */
function drawWords(parent, words, doc, names) {
  for (const seg of names ? mentionSegments(words) : [{ text: words }]) {
    if (seg.name) {
      const el = doc.createElement('span');
      el.setAttribute('class', `chat-call${seg.mine ? ' is-me' : ''}`);
      el.textContent = seg.text;
      parent.append(el);
    } else if (hasChatEmoji(seg.text)) appendEmojiText(parent, seg.text, { doc });
    else parent.append(doc.createTextNode(seg.text));
  }
}

export const SPOILER_TEXT = Object.freeze({ cover: 'Spoiler', label: 'Spoiler. Press to show it' });

/**
 * I587: a covered spoiler: a dark bar that says so. A press, Enter or Space shows the words, for this reader and
 * until the line is drawn anew. While covered the words are not drawn at all: no reader, selection or link finds them.
 */
function spoilerBox(doc) {
  const box = doc.createElement('span');
  const words = doc.createElement('span');
  for (const [k, v] of [['class', 'chat-spoiler'], ['data-spoiler', 'covered'], ['role', 'button'], ['tabindex', '0'], ['aria-label', SPOILER_TEXT.label], ['title', SPOILER_TEXT.label], ['data-cover', SPOILER_TEXT.cover]]) box.setAttribute(k, v);
  words.setAttribute('class', 'chat-spoiler-words');
  box.append(words);
  const show = (e) => {
    if (box.getAttribute('data-spoiler') !== 'covered' || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault?.();
    e.stopPropagation?.();
    box.setAttribute('data-spoiler', 'shown');
    for (const k of ['role', 'aria-label', 'title']) box.removeAttribute(k);
    box.setAttribute('tabindex', '-1');
  };
  box.addEventListener('click', show);
  box.addEventListener('keydown', show);
  return { box, words };
}

function drawPieces(line, segs, { doc, homeHosts, gameLabel, snapHosts, found: cards, styles }) {
  let n = 0;
  let cover = null; // the spoiler open now: { of, words }
  let box = null; // the elements of the style open now, for the pieces next to each other
  for (let i = 0; i < segs.length; i += 1) {
    const seg = segs[i];
    if ((seg.spoiler ?? null) !== (cover?.of ?? null)) {
      cover = null;
      box = null;
      if (seg.spoiler != null) {
        const s = spoilerBox(doc);
        line.append(s.box);
        cover = { of: seg.spoiler, words: s.words };
      }
    }
    // A Snap's card would show what the bar covers.
    const found = cover ? null : cards;
    const tags = STYLE_TAGS.filter(([k]) => seg[k]).map(([, tag]) => tag);
    const style = tags.join(' ');
    if (style && box?.style !== style) {
      box = { style, into: cover?.words || line };
      for (const tag of tags) {
        const el = doc.createElement(tag);
        box.into.append(el);
        box.into = el;
      }
    } else if (!style) box = null;
    const parent = box?.into || cover?.words || line;
    // Links to an item or a place (js/chat-game-links.js): their wire text is drawn as the link.
    if (seg.game && seg.typed && (seg.code || seg.plain)) {
      parent.append(doc.createTextNode(seg.typed));
      continue;
    }
    if (seg.game) {
      parent.append(gameLinkElement(doc, seg.game, gameLabel));
      n += 1;
      continue;
    }
    if (!seg.href) {
      // The spaces before the Snap links that end the line go with them.
      const tail = found && segs.slice(i + 1).some((x) => x.href) && restIsSnaps(segs, i + 1, snapHosts);
      const words = tail ? seg.text.replace(/\s+$/, '') : seg.text;
      if (words) {
        if (seg.code || seg.plain) parent.append(doc.createTextNode(words)); // code reads as typed
        else drawWords(parent, words, doc, styles);
      }
      continue;
    }
    const snap = found ? readSnapLink(seg.href, { hosts: snapHosts }) : null;
    if (snap) {
      found.push({ snap, href: seg.href });
      n += 1;
      // At the end of the line the card stands for the address; in the middle it reads "snap".
      if (restIsSnaps(segs, i + 1, snapHosts)) continue;
      const a = doc.createElement('a');
      a.setAttribute('href', seg.href);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', LINK_REL);
      a.setAttribute('class', 'chat-link');
      a.setAttribute('data-chat-link', seg.home ? 'home' : 'away');
      a.setAttribute('data-host', seg.host);
      a.setAttribute('data-snap-link', snap.key);
      a.setAttribute('title', seg.text);
      a.textContent = SNAP_TEXT.inLine;
      parent.append(a);
      continue;
    }
    const eventCode = seg.home ? readEventLink(seg.href, { homeHosts }) : '';
    const a = doc.createElement('a');
    a.setAttribute('href', seg.href);
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', LINK_REL);
    a.setAttribute('class', 'chat-link');
    a.setAttribute('data-chat-link', seg.home ? 'home' : 'away');
    a.setAttribute('data-host', seg.host);
    if (eventCode) {
      a.setAttribute('data-event-link', eventCode);
      a.setAttribute('title', 'Join event');
    } else if (!seg.home) {
      a.setAttribute('title', `Opens ${seg.host}`);
    }
    a.textContent = seg.words || seg.text;
    parent.append(a);
    n += 1;
  }
  return n;
}

/**
 * How a link to an item or a place is named: the game's own name where it knows it (set once by the
 * game, setGameLinkLabels), else the label the line carries.
 */
let gameNames = null;
export function setGameLinkLabels(fn) {
  gameNames = typeof fn === 'function' ? fn : null;
}
function gameLinkLabel(link, fallback) {
  try {
    return (gameNames && gameNames(link)) || fallback;
  } catch {
    return fallback;
  }
}

/**
 * I1371: which of a route's streets the game can name (set once by features/map-routes-feature.js); the website's chat has
 * no streets to look in and draws the route as it came.
 */
let streetNamer = null;
export function setRouteStreetNames(fn) {
  streetNamer = typeof fn === 'function' ? fn : null;
}
/** A route's piece with the streets the game knows, an old code named by its first and last; null when it knows none. */
function knownRoute(seg) {
  if (!streetNamer) return seg;
  const known = seg.link.stops.map((t) => [t, streetNamer(t)]).filter(([, label]) => label);
  if (!known.length) return null;
  const stops = known.map(([t]) => t);
  const ends = [...new Set([known[0][1], known.at(-1)[1]])].join(' to ');
  return { ...seg, link: { kind: 'route', id: stops.join(','), stops }, text: routeLinkText(seg.name || ends, stops.length) };
}

/** A link to an item or a place: an <a> the game follows (bindChatLinks), never the browser. */
function gameLinkElement(doc, seg, gameLabel) {
  const a = doc.createElement('a');
  a.setAttribute('href', '#');
  a.setAttribute('role', 'link');
  a.setAttribute('class', 'chat-link chat-game-link');
  a.setAttribute('data-game-link', seg.link.kind);
  a.setAttribute('data-game-id', seg.link.id);
  a.setAttribute('title', GAME_LINK_TIPS[seg.link.kind] || '');
  if (seg.link.kind === 'route') a.setAttribute('data-game-name', seg.name);
  a.textContent = seg.link.kind === 'route' ? seg.text : gameLabel(seg.link, seg.text);
  return a;
}

/** The tips on links to items and places (ours: what a click does). */
export const GAME_LINK_TIPS = Object.freeze({ item: 'Get info', location: 'Show on the map', race_accept: 'Accept race challenge', route: 'See the route' });

/**
 * Makes the addresses in `root`'s text links, in place (an Activity entry that repeats what someone
 * said, drawn from the game's own markup): only its text nodes are read and split, never its HTML,
 * and text already inside a link is left alone. Returns the number of links made.
 */
export function linkifyTextNodes(root, { doc = globalThis.document, homeHosts = homeHostsFor(), snapHosts = snapHostsFor() } = {}) {
  let n = 0;
  const walk = (node) => {
    for (const child of [...(node.childNodes || [])]) {
      if (child.nodeType === 3) {
        const text = child.nodeValue || '';
        const hasUrl = /https?:\/\/|www\.|groddleafternoon\.com/i.test(text);
        const hasEmoji = hasChatEmoji(text);
        if (!hasUrl && !hasEmoji) continue;
        const holder = doc.createElement('span');
        const made = appendLinkedText(holder, text, { doc, homeHosts, snapHosts, styles: false });
        if (!made && !hasEmoji) continue;
        n += made;
        child.replaceWith(...holder.childNodes);
      } else if (child.nodeType === 1 && child.tagName !== 'A' && child.tagName !== 'BUTTON') walk(child);
    }
  };
  walk(root);
  return n;
}

let asking = null;

/** The confirm for a link to another site, if one is up. */
export function closeLinkConfirm() {
  const box = asking;
  asking = null;
  box?.cleanup?.();
  box?.node?.remove?.();
}

function placeNear(box, link, win) {
  const r = link.getBoundingClientRect?.();
  const vw = win.innerWidth || 0;
  const vh = win.innerHeight || 0;
  const bw = box.offsetWidth || 260;
  const bh = box.offsetHeight || 90;
  let left = r ? r.left : 12;
  let top = r ? r.bottom + 6 : 12;
  if (left + bw > vw - 8) left = Math.max(8, vw - bw - 8);
  if (top + bh > vh - 8 && r) top = Math.max(8, r.top - bh - 6);
  box.style.left = `${Math.round(left)}px`;
  box.style.top = `${Math.round(top)}px`;
}

/**
 * The small confirm beside a link to another site. Its Open is itself a link to the same address
 * (so the browser opens it as any link, never as a pop-up); Cancel, Escape or a click elsewhere close it.
 */
export function openLinkConfirm(link, { doc = globalThis.document, win = globalThis, keys = false } = {}) {
  closeLinkConfirm();
  const href = link.getAttribute('href');
  const host = link.getAttribute('data-host');
  if (!href || !host) return null;
  const node = doc.createElement('div');
  node.className = 'chat-link-confirm';
  node.setAttribute('role', 'alertdialog');
  node.setAttribute('aria-modal', 'false');
  node.setAttribute('data-chat-link-confirm', '');
  const id = `chat-link-confirm-${Date.now().toString(36)}`;
  const p = doc.createElement('p');
  p.id = id;
  p.className = 'chat-link-confirm-text';
  // The host on its own, so it reads apart from the words around it.
  p.append(doc.createTextNode('This link goes to '));
  const b = doc.createElement('b');
  b.textContent = host;
  p.append(b, doc.createTextNode('. Open it?'));
  node.setAttribute('aria-labelledby', id);
  const row = doc.createElement('div');
  row.className = 'chat-link-confirm-row';
  const open = doc.createElement('a');
  open.className = 'chat-link-confirm-open';
  open.setAttribute('href', href);
  open.setAttribute('target', '_blank');
  open.setAttribute('rel', LINK_REL);
  open.setAttribute('data-chat-link-open', '');
  open.textContent = 'Open';
  const cancel = doc.createElement('button');
  cancel.type = 'button';
  cancel.className = 'chat-link-confirm-cancel';
  cancel.setAttribute('data-chat-link-cancel', '');
  cancel.textContent = 'Cancel';
  row.append(open, cancel);
  node.append(p, row);
  (doc.getElementById('game-root') || doc.body).append(node);
  placeNear(node, link, win);
  const back = () => {
    if (keys) link.focus?.({ preventScroll: true });
  };
  open.addEventListener('click', () => {
    // The browser follows the link (a new tab); the confirm goes.
    win.setTimeout?.(() => closeLinkConfirm(), 0);
  });
  cancel.addEventListener('click', () => {
    closeLinkConfirm();
    back();
  });
  // Keys in the confirm stay in it (they never walk the avatar); Escape closes it.
  node.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      closeLinkConfirm();
      back();
    }
  });
  const onDocKey = (e) => {
    if (e.key !== 'Escape' || node.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    closeLinkConfirm();
  };
  const onDocDown = (e) => {
    if (node.contains(e.target) || e.target === link) return;
    closeLinkConfirm();
  };
  doc.addEventListener('keydown', onDocKey, true);
  doc.addEventListener('pointerdown', onDocDown, true);
  asking = {
    node,
    link,
    cleanup: () => {
      doc.removeEventListener('keydown', onDocKey, true);
      doc.removeEventListener('pointerdown', onDocDown, true);
    },
  };
  if (keys) open.focus?.({ preventScroll: true });
  return node;
}

/** Whether the confirm is up (for `link`, when given). */
export function linkConfirmOpen(link = null) {
  return Boolean(asking?.node && asking.node.isConnected !== false && (!link || asking.link === link));
}

/**
 * Answers clicks on chat links under `root`: a link home opens as it is (a new tab); a link anywhere
 * else is held for the confirm, from a click, a middle click, a modified click or Enter.
 */
export function bindChatLinks(root, { doc = globalThis.document, win = globalThis } = {}) {
  if (!root?.addEventListener) return false;
  const hold = (e) => {
    // A Snap's card or short link (js/snap-links.js): a plain click opens the Snap over the game when the
    // game answers the event (features/chat-snaps-feature.js); otherwise, and for a modified or middle
    // click, the browser opens its page in a new tab as any link.
    const sn = e.target?.closest?.('a[data-snap-card], a[data-snap-link]');
    if (sn && root.contains(sn)) {
      if (sn.getAttribute('href') == null) {
        // A Snap that is not available: nothing to open.
        e.preventDefault();
        return;
      }
      const plain = e.type === 'click' && (e.button ?? 0) === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
      if (!plain) {
        if (sn.getAttribute('data-snap-card') != null || sn.getAttribute('data-chat-link') === 'home') return;
      } else {
        const key = sn.getAttribute('data-snap-card') || sn.getAttribute('data-snap-link');
        const Ev = win.CustomEvent || globalThis.CustomEvent;
        const asked = new Ev(SNAP_OPEN_EVENT, { cancelable: true, detail: { key, link: sn, keys: e.detail === 0 } });
        if (win.dispatchEvent?.(asked) === false || asked.defaultPrevented) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (sn.getAttribute('data-snap-card') != null || sn.getAttribute('data-chat-link') === 'home') return;
      }
    }
    // A video's card (js/chat-video.js): a plain press plays it over the game, or in the boards' pop-up on the website
    // (which hears the same press further up). A modified press, or nobody to answer, opens it on YouTube as the card says.
    const vid = e.target?.closest?.('a[data-video]');
    if (vid && root.contains(vid)) {
      const plain = e.type === 'click' && (e.button ?? 0) === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
      if (!plain) return;
      const video = { id: vid.getAttribute('data-video'), start: Number(vid.getAttribute('data-video-start')) || 0 };
      const Ev = win.CustomEvent || globalThis.CustomEvent;
      const asked = new Ev(VIDEO_OPEN_EVENT, { cancelable: true, detail: { video, title: vid.getAttribute('data-video-title') || '', link: vid } });
      if (win.dispatchEvent?.(asked) === false || asked.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    // A link to an item or a place (js/chat-game-links.js): the game opens it (features/chat-game-links-feature.js).
    const g = e.target?.closest?.('a[data-game-link]');
    if (g && root.contains(g)) {
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'click') {
        const detail = { kind: g.getAttribute('data-game-link'), id: g.getAttribute('data-game-id'), label: g.textContent, name: g.getAttribute('data-game-name') || '', link: g, keys: e.detail === 0 };
        win.dispatchEvent?.(new (win.CustomEvent || globalThis.CustomEvent)(GAME_LINK_EVENT, { detail }));
      }
      return;
    }
    // An in-game Host an Event invite link (#event=<code>): a plain click opens the invite card in place
    // when the game answers the event (features/host-event-feature.js), avoiding a new tab that forces
    // re-login and kicks the original tab.
    const ev = e.target?.closest?.('a[data-event-link]');
    if (ev && root.contains(ev)) {
      const code = ev.getAttribute('data-event-link');
      const plain = e.type === 'click' && (e.button ?? 0) === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
      if (plain && code) {
        const Ev = win.CustomEvent || globalThis.CustomEvent;
        const asked = new Ev(EVENT_LINK_EVENT, { cancelable: true, detail: { code, link: ev, keys: e.detail === 0 } });
        if (win.dispatchEvent?.(asked) === false || asked.defaultPrevented) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }
      if (ev.getAttribute('data-chat-link') === 'home') return;
    }
    const a = e.target?.closest?.('a[data-chat-link]');
    if (!a || !root.contains(a)) return;
    // A link home, and anything that is not a chat link of ours, the browser follows.
    if (a.getAttribute('data-chat-link') === 'home') return;
    e.preventDefault();
    e.stopPropagation();
    if (linkConfirmOpen(a)) return;
    openLinkConfirm(a, { doc, win, keys: e.type === 'click' && e.detail === 0 });
  };
  root.addEventListener('click', hold);
  // A middle click opens a tab without a click event: hold it too.
  root.addEventListener('auxclick', (e) => {
    if (e.button === 1) hold(e);
  });
  // A press on a link never takes the keyboard from the world (as the drawer's other buttons).
  root.addEventListener('pointerdown', (e) => {
    if (e.button === 0 && e.target?.closest?.('a[data-chat-link], a[data-game-link], a[data-snap-card], a[data-video]')) e.preventDefault?.();
  });
  return true;
}
