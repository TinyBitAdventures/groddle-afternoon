/**
 * Glitchmas Cards and the cracker's jokes and fun facts, each copy with its own words (R63, 2026-12-13).
 * Pure: features/seasons-feature.js runs it; the words ride on each copy as js/tools.js copy tags
 * (js/copy-tags.js kinds `card` and `line`), so the pack, its bags, the ground, a cabinet, a Moving Box, a
 * house floor, a gift, a trade, a letter, an auction and a reload all carry them, as Glitch kept them on
 * the item itself.
 *
 * Glitch (glitch-GameServerJS items/glitchmas_card.js, parent_classes note):
 *  - onCreate 272-285: each card picks one of four poems (include/glitchmas_2011.js getPoemChoices), its
 *    title "Merry Glitchmas!", its contents the poem and a picture (which_poem, 0-3).
 *  - Sign 157-193 (only while nobody has: conditions 171-176; is_single): readNote 340-366 makes the
 *    signer its last_editor and opens the card; the signer alone may change its title and body
 *    (onInputBoxResponse 287-306: last_editor only, title at most 150 characters, body 1000; no quill, as a
 *    plain note needs). Write on is never offered (conditions 121-124, state null).
 *  - Read 195-230 (only once signed): the title, the body through utils.filter_chat, "Signed by" the
 *    signer and when (NoteDialog.as setAuthor 324-330: "Signed" for signed_by), the Edit button only for
 *    the signer (NoteDialog.as 273-279).
 *  - takeable: give, drop, pick up (not off a greeting street, note canPickup 368-374).
 *
 * Between players a signed card travels as { poem, key }: its words wait at the site under that key with
 * the signer the site saw sign it (groddle-afternoon-site src/GlitchmasCards.php, POST and GET
 * groddle/v1/glitchmas-cards), as a Book's do (js/book-travel.js). Online the game publishes a card when
 * it is signed or changed (the paths to another player wait the moment before: js/kept-with-you.js), and
 * a card that arrives as a key reads its words from the site once and keeps them. Solo a card keeps its
 * whole words and never needs a key.
 */

import { COPY_TAG_RULES, cardAwaitsWords, cleanCardStore, cleanCardTravel, cleanNoteText } from './copy-tags.js?v=4037894c';
import { filterText } from './word-filter.js?v=bbb92ee0';

export const CARD_CLASS = 'glitchmas_card';
export const JOKE_CLASSES = Object.freeze(['glitchmas_cracker_joke', 'glitchmas_cracker_factoid']);
export const CARD_LIMITS = COPY_TAG_RULES.card;

export const CARD_TEXT = Object.freeze({
  kicker: 'Glitchmas Card',
  signTip: 'Sign your name (and add a personal message if you want)', // glitchmas_card.js 167
  readTip: 'Who is it from? What does it say?', // glitchmas_card.js 204
  signed: 'You signed the Glitchmas Card. Mail it to someone nice.',
  byYou: 'Signed by you',
  by: (name) => `Signed by ${name}`,
  opening: 'Opening the card...',
  missing: "That card's words could not be read just now. Try again in a moment.",
  notYours: 'Only the one who signed it can change it.',
  wait: 'Wait a moment, your Glitchmas Card is getting ready to travel.',
});

/** How long the game waits before asking the site again after it did not answer (ms). */
export const CARD_TRAVEL_RETRY_MS = 15000;

const writerId = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n < 1e15 ? n : 0;
};

/** A poem's place, picked as onCreate's choose_one([0,1,2,3]). */
export function randomPoem(poems, rng = Math.random) {
  const n = Math.max(1, poems?.length || CARD_LIMITS.poems);
  return Math.floor(rng() * n) % n;
}

/** A new card's words: its own poem, unsigned. */
export function newCardTag(poems, rng = Math.random) {
  return { poem: randomPoem(poems, rng) };
}

/**
 * A card copy's words as kept: signed (whole words), a key waiting for its words, or unsigned with its
 * poem. Null for none (an older copy, or one a path dropped): the caller gives it a poem of its own.
 */
export function cardTagOf(tag) {
  return cleanCardStore(tag) || cleanCardTravel(tag);
}

/** Whether a card copy is signed (its words here, or waiting at the site under its key). */
export function isSigned(tag) {
  return Boolean(cleanCardStore(tag) || cardAwaitsWords(tag));
}

/** Whether this copy is yours to change (Glitch: only its last_editor, glitchmas_card.js 292). */
export function signedByMe(tag) {
  return cleanCardStore(tag)?.by === 'player';
}

/**
 * What the card shows: { title, body, byline, signed, mine, waits }. An unsigned card shows its poem; a
 * signed one its own words and signer; one that waits for its words (a key alone) says so.
 */
export function cardView(tag, poems = []) {
  const t = cardTagOf(tag);
  const poem = poems[t?.poem ?? 0] || poems[0] || { title: 'Merry Glitchmas!', contents: '' };
  if (cardAwaitsWords(t)) return { title: poem.title, body: '', byline: '', signed: true, mine: false, waits: true };
  const words = cleanCardStore(t);
  if (!words) return { title: poem.title, body: poem.contents, byline: '', signed: false, mine: false, waits: false };
  const when = words.at ? new Date(words.at).toLocaleDateString() : '';
  const who = words.by === 'player' ? CARD_TEXT.byYou : CARD_TEXT.by(words.name || 'Someone');
  // Read shows the body through the chat filter (readNote 356); the words were filtered as they were kept.
  return { title: words.title, body: filterText(words.body), byline: `${who}${when ? ` · ${when}` : ''}`, signed: true, mine: words.by === 'player', waits: false };
}

/**
 * A card once signed or changed by you: its title and body as onInputBoxResponse keeps them (at most 150
 * and 1000 characters; the word filter), you its signer, now its time. Its key goes: new words, new record.
 */
export function signTag(tag, { title, body, at = Date.now() } = {}, poems = []) {
  const t = cardTagOf(tag);
  const poem = t?.poem ?? 0;
  const p = poems[poem] || {};
  return cleanCardStore({
    poem,
    title: title == null ? p.title || '' : title,
    body: body == null ? p.contents || '' : body,
    by: 'player',
    at,
  });
}

/** A new publish op (the site settles the same op once). */
export function cardOp(rand = Math.random) {
  let s = '';
  for (let i = 0; i < 16; i += 1) s += Math.floor(rand() * 16).toString(16);
  return `gc-${s}`;
}

/** What the site takes to keep a card's words (GlitchmasCards::publish), or null. */
export function publishBody(tag) {
  const w = cleanCardStore(tag);
  return w && w.by === 'player' && !w.key ? { poem: w.poem, title: w.title, body: w.body } : null;
}

/**
 * A card's words as the site answers them ({ key, poem, title, body, signer: { id, name }, at }) as the
 * pack keeps them: yours when the signer is you (`me`), else the signer's, with their name.
 */
export function cardFromSite(record, me = 0) {
  if (!record || typeof record !== 'object') return null;
  const id = writerId(record.signer?.id);
  if (!id || typeof record.key !== 'string') return null;
  const mine = writerId(me) === id;
  return cleanCardStore({
    poem: record.poem,
    title: record.title,
    body: record.body,
    by: mine ? 'player' : `player:${id}`,
    ...(mine ? {} : { name: cleanNoteText(record.signer?.name, CARD_LIMITS.name, false) || 'Someone' }),
    at: Number(record.at) > 0 ? Number(record.at) * 1000 : undefined,
    key: record.key,
  });
}

/**
 * Your own card once the site keeps it: the same words, signer and time, now with its key. Its words stay
 * the ones on the copy (the site's record of them, seconds and trimming aside, is what others read), so
 * an open card and a change made while it was publishing still find their copy.
 */
export function keyedCard(tag, key) {
  const words = cleanCardStore(tag);
  if (!words || words.by !== 'player' || typeof key !== 'string') return null;
  return cleanCardStore({ ...words, key });
}

/** Whether a card copy's words still need a key before they can travel: signed by you, no key yet. */
export function cardNeedsKey(tag) {
  return publishBody(tag) != null;
}

/**
 * The next thing to do for the pack's cards online (their words in pack order): { kind: 'fetch' |
 * 'publish', at, tag } for the first copy that waits for its words or needs a key, skipping those
 * `skip(tag)` says to leave for now; null when every copy is ready.
 */
export function nextCardTask(tags = [], skip = () => false) {
  const list = Array.isArray(tags) ? tags : [];
  for (let at = 0; at < list.length; at += 1) {
    const tag = list[at];
    if (tag == null || skip(tag)) continue;
    if (cardAwaitsWords(tag)) return { kind: 'fetch', at, tag };
    if (cardNeedsKey(tag)) return { kind: 'publish', at, tag };
  }
  return null;
}

/** The place one copy now holds in pack order, found again by its words (the pack may have moved), or -1. */
export function findCopy(tags, tag) {
  const want = JSON.stringify(tag ?? null);
  return (Array.isArray(tags) ? tags : []).findIndex((t) => JSON.stringify(t ?? null) === want);
}

/**
 * The card copy that had `tag`, wherever it is now: the same words, or the same words since given a key
 * (the site kept them while its card was open), or -1.
 */
export function findCard(tags, tag) {
  const at = findCopy(tags, tag);
  if (at >= 0) return at;
  const bare = (t) => {
    const w = cleanCardStore(t);
    if (!w) return null;
    const { key: _key, ...rest } = w;
    return JSON.stringify(rest);
  };
  const want = bare(tag);
  return want == null ? -1 : (Array.isArray(tags) ? tags : []).findIndex((t) => bare(t) === want);
}

/**
 * An older save's card rows (the seasons slice's `cards`, one per card in the pack, in no copy's keeping:
 * { poem, message, signed, from }) as copy words: an unsigned row keeps its poem; a signed one was signed
 * by its holder (a card that came from another player arrived blank then), its poem with the message under
 * it, as the old Read showed it.
 */
export function cardTagFromOldRow(row, poems = []) {
  if (!row || typeof row !== 'object') return null;
  const poem = Number.isInteger(row.poem) && row.poem >= 0 && row.poem < CARD_LIMITS.poems ? row.poem : 0;
  if (!row.signed) return { poem };
  const p = poems[poem] || {};
  const message = typeof row.message === 'string' ? row.message.trim() : '';
  return signTag({ poem }, { title: p.title || '', body: `${p.contents || ''}${message ? `\n\n${message}` : ''}`, at: 0 }, poems);
}

// —— The cracker's jokes and fun facts (`line`) ——

/** A joke's or fun fact's words from its place in its class's list: { title, body } (as js/seasons.js crackerNoteOf). */
export function lineWords(cls, tag, lists) {
  const list = cls === 'glitchmas_cracker_joke' ? lists.crackerJokes : lists.crackerFactoids;
  if (!Array.isArray(list) || !list.length) return null;
  const i = Number.isInteger(tag?.i) ? tag.i % list.length : 0;
  if (cls === 'glitchmas_cracker_joke') return { title: list[i].question, body: list[i].answer };
  return { title: 'Fun Fact', body: list[i] };
}

/** A new joke or fun fact: its own place in its list, picked once (onCreate choose_one). */
export function newLineTag(cls, lists, rng = Math.random) {
  const list = cls === 'glitchmas_cracker_joke' ? lists.crackerJokes : lists.crackerFactoids;
  const n = Math.max(1, list?.length || 1);
  return { i: Math.floor(rng() * n) % n };
}

/** An older save's joke row ({ cls, title, body }) as its place in the list, or null when it is not one of them. */
export function lineTagFromOldRow(row, lists) {
  if (!row || !JOKE_CLASSES.includes(row.cls)) return null;
  const joke = row.cls === 'glitchmas_cracker_joke';
  const list = joke ? lists.crackerJokes : lists.crackerFactoids;
  const i = (list || []).findIndex((x) => (joke ? x.question === row.title && x.answer === row.body : x === row.body));
  return i >= 0 ? { i } : null;
}
