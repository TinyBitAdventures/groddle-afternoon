/**
 * I588: how many players have read a Book, for those who wrote in it (the site keeps and tells the number:
 * groddle-afternoon-site src/BookReaders.php). Ours: Glitch's notes counted no readers.
 *
 * bookLeafShown is called for every leaf the reader shows (js/book-view.js onLeaf): the first page of a Book
 * the site keeps tells the site you read it, once a visit (the site counts you once, ever); the cover shows
 * the writers' line under how many pages it has.
 */

import { BOOK_TEXT, readersLine } from './books.js?v=a5500ec0';

/** The Books told of in this visit, by key. */
const told = new Set();

/** Tells the site you turned to the Book's first page; a call that did not get there is tried again next time. */
export function tellRead(acc, key) {
  if (!acc?.book || !key || told.has(key)) return false;
  told.add(key);
  Promise.resolve(acc.book(key, true)).catch(() => told.delete(key));
  return true;
}

/** The writers' line on the cover: what the site said of its readers, and who can see it. */
export function readersNote(readers, doc = globalThis.document) {
  const line = readersLine(readers);
  if (!line || !doc) return null;
  const box = doc.createElement('div');
  box.className = 'book-readers';
  box.dataset.bookReaders = String(readers.count ?? 'few');
  const b = doc.createElement('strong');
  b.textContent = line;
  const small = doc.createElement('span');
  small.textContent = BOOK_TEXT.readersNote;
  box.append(b, small);
  return box;
}

/**
 * A leaf of the reader is on screen: `at` 0 the cover, 1 the first page. `book` its words, `readers` what
 * js/books.js bookReaders read from the site's record.
 */
export function bookLeafShown({ at, view, book, readers, acc }) {
  if (at > 0) {
    tellRead(acc, book?.key);
    return;
  }
  const note = readersNote(readers);
  const body = note && view?.querySelector?.('.note-body');
  body?.after?.(note);
}

/** Tests: a new visit. */
export function _resetTold() {
  told.clear();
}
