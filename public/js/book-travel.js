/**
 * A Book between players (Austin 2026-12-12: "I think we need to expand books to work everywhere like
 * normal items", reversing #1201 #1207). Pure: features/hall-books-feature.js runs it.
 *
 * Every path that moves a copy to another player (a drop on a shared street, a house or Tower floor, a
 * gift, a trade, a letter, an auction, a Storage Display Box sale, a visitor's look at a shelf) carries
 * that copy's words as its "t" through one cleaner, js/copy-tags.js cleanCopyTagOf, checked again by the
 * realtime server (copytags.go) and the site (CopyTags.php). A Book's words are up to ten notes long with
 * a writer on each page, so its carried form is its site key alone, { key, cover?, pic? }: the one helper is
 * that cleaner's `book` kind, and no path can drop a page or a writer on the way (R63).
 *
 * So a Book needs a key before it travels. Online the game publishes each Book of the pack that has none
 * (POST groddle/v1/books, groddle-afternoon-site src/Books.php): the site keeps its words, word-filtered,
 * with each page's writer found as a Bookcase finds it (yours, another's whose words reached you, or the
 * writer on the record of the Book it was copied from), and answers them with the key, which the copy
 * keeps beside its words. A Book that arrives as a key alone (bookAwaitsWords) reads its words from the
 * site (GET groddle/v1/books/{key}) and keeps them, so it reads anywhere after, solo-style. Solo nothing
 * changes: a Book there never leaves its player.
 */

import { BOOK_CLASS, bookFromSite, cleanBookWords, shelvePayload } from './books.js?v=f2ac25be';
import { bookAwaitsWords } from './copy-tags.js?v=feb6da36';

export { bookAwaitsWords };

/** How long the game waits before asking again after the site did not answer (ms). */
export const BOOK_TRAVEL_RETRY_MS = 15000;

/** A new publish op (the site settles the same op once: Books::publish). */
export function bookOp(rand = Math.random) {
  let s = '';
  for (let i = 0; i < 16; i += 1) s += Math.floor(rand() * 16).toString(16);
  return `bk-${s}`;
}

/** Whether a Book copy's words still need a key to travel: whole words, and no key yet. */
export function bookNeedsKey(tag) {
  const w = cleanBookWords(tag);
  return Boolean(w && !w.key);
}

/** What the site takes to publish a Book (Books::publish): its words as a Bookcase takes them, and where it was copied from. */
export function publishBody(tag) {
  const w = cleanBookWords(tag);
  return w ? shelvePayload(w) : null;
}

/**
 * The next thing to do for the pack's Book copies (their words in pack order): { kind: 'fetch' | 'publish',
 * at, tag } for the first copy that waits for its words or needs a key, skipping those `skip(tag)` says to
 * leave for now; null when every copy is ready.
 */
export function nextBookTask(tags = [], skip = () => false) {
  const list = Array.isArray(tags) ? tags : [];
  for (let at = 0; at < list.length; at += 1) {
    const tag = list[at];
    if (skip(tag)) continue;
    if (bookAwaitsWords(tag)) return { kind: 'fetch', at, tag };
    if (bookNeedsKey(tag)) return { kind: 'publish', at, tag };
  }
  return null;
}

/**
 * A copy's words once the site answered (a publish or a read): the site's words and writers, as the pack
 * keeps them (books.js bookFromSite, `me` this character's id), under its key; the cover colour, its
 * picture and binding time stay the copy's own (its holder may change the cover, I428).
 */
export function wordsFromRecord(record, me, own = null) {
  const site = bookFromSite(record, me);
  if (!site || !site.key) return null;
  const cover = own && typeof own === 'object' && typeof own.cover === 'string' ? own.cover : undefined;
  const boundAt = own && typeof own === 'object' ? own.boundAt : undefined;
  return cleanBookWords({ ...site, ...(cover ? { cover } : { cover: undefined }), pic: own && typeof own === 'object' ? own.pic : undefined, ...(boundAt ? { boundAt } : {}) });
}

/** The place one copy now holds in pack order, found again by its words (the pack may have moved meanwhile), or -1. */
export function findCopy(tags, tag) {
  const want = JSON.stringify(tag ?? null);
  return (Array.isArray(tags) ? tags : []).findIndex((t) => JSON.stringify(t ?? null) === want);
}

export { BOOK_CLASS };
