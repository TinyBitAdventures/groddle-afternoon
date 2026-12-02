/**
 * Books (lane hallbooks1203, idea I270; ours, inventions: hall-books): written notes bound into one
 * item, a Book, with a title, an author line made from the notes' own writers, and the notes as its
 * pages in the order they were picked. Pure (no DOM, no engine): features/hall-books-feature.js binds
 * them from the pack, reads them page by page and shelves them on a Group Hall's Bookcase.
 *
 * Glitch had no books a player could make. What a Book keeps is what a Note kept, page by page: its
 * title, its contents and its last_editor (GameServerJS items/note.js 228-260, the remake's
 * js/street-furniture.js noteWords), so a page names the player who wrote it, never the one binding
 * it. A Book is one to a stack (stackmax 1) and keeps its words on its copy (js/tools.js `book`,
 * js/copy-tags.js BOOK_RULES), so it goes whole wherever you keep it: the pack, the ground, a cabinet,
 * a bag, a Moving Box (js/whole-stack.js). It is no tradeable class (not in GameServerJS, so not in the
 * trade table): the Bookcase is the way a Book reaches another player, and there the site keeps its
 * words, word-filtered, and checks each page's writer (groddle-afternoon-site src/HallLibrary.php).
 *
 * Art: Tiny Speck's own book, the k04_book_01_blue deco from the giant's living room (Eesti, CC0
 * tinyspeck/glitch-locations), trimmed and scaled to a pack icon by tools/book-art/build.mjs. No
 * glitch-items or OGA item is a book.
 */

import { BOOK_RULES, COPY_TAG_JSON_MAX, cleanCopyTagOf } from './copy-tags.js?v=93c2fa98';

export const BOOK_CLASS = 'book';

/** The icon (1x 48 x 24, and its 3x beside it), from the k04_book_01_blue deco. */
export const BOOK_ART = Object.freeze({ icon: 'assets/sprites/icons/book.webp', w: 48, h: 24 });

export const BOOK_ITEM = Object.freeze({
  classTsid: BOOK_CLASS,
  label: 'Book',
  namePlural: 'Books',
  desc: 'Notes bound into a book, page after page. Shelve it in your Group Hall\'s Bookcase for the others to read.',
  baseCost: 0,
  stackMax: 1,
  sellable: false,
  donatable: false,
  icon: BOOK_ART.icon,
});

export const BOOK_LIMITS = BOOK_RULES;

export const BOOK_TEXT = Object.freeze({
  bindVerb: 'Bind into a book',
  bindTip: 'Bind written notes into a book',
  bindNone: 'You have no written notes to bind.',
  bindHead: 'Bind a book',
  bindKicker: 'Your written notes',
  bindHint: (max) => `Pick the notes in the order of their pages, up to ${max}.`,
  titleLabel: 'Title',
  bindButton: 'Bind',
  pickOne: 'Pick at least one note.',
  tooMany: (max) => `A book holds ${max} pages at most.`,
  tooLong: 'That\'s too much for one book. Leave a note or two out.',
  bound: (title) => `You bound your notes into a book: ${title}.`,
  readVerb: 'Read',
  readTip: 'Read it, page by page',
  kicker: 'Book',
  cover: 'Cover',
  page: (i, n) => `Page ${i} of ${n}`,
  pages: (n) => (n === 1 ? '1 page' : `${n} pages`),
  by: (line) => `By ${line}`,
  writtenBy: (name) => `Written by ${name}`,
  unsigned: 'Nobody signed this page.',
  prev: 'Previous page',
  next: 'Next page',
  report: 'Report',
  reportTitle: 'Report this book?',
  reportLabel: 'Why? (optional)',
  reportHint: 'The administrators read the whole book and who wrote each page.',
  reportSend: 'Send report',
  reported: 'Thanks. The administrators will look at it.',
  reportedAlready: 'You have already reported this book.',
  reportFailed: 'That report didn\'t send. Try again in a moment.',
  you: 'you',
});

const BY_OTHER = /^player:(\d{1,15})$/;

/** A Book's words as its copy keeps them (js/copy-tags.js cleanBook), or null. */
export function cleanBookWords(words) {
  return cleanCopyTagOf('book', words);
}

/**
 * One page from a note as the pack keeps it (js/street-furniture.js normalizeNote): its title and
 * words (a street note's own words when it has them, as it reads), and its writer, last_editor
 * ('player' yours, 'player:<id>' another's with their name, '' nobody's).
 */
export function pageFromNote(note = {}) {
  const title = String(note.initialTitle || note.title || '');
  const body = note.initialText ? String(note.initialText).replace(/\\n/g, '\n') : String(note.body || '');
  const by = typeof note.lastEditor === 'string' && (note.lastEditor === 'player' || BY_OTHER.test(note.lastEditor)) ? note.lastEditor : '';
  const page = { title, body, by };
  if (by.startsWith('player:')) page.name = String(note.authorName || 'Someone');
  return page;
}

/** Whether a carried note has words to bind (a blank one has none). */
export function noteHasWords(note = {}) {
  const p = pageFromNote(note);
  return Boolean(p.title.trim() || p.body.trim());
}

/**
 * Bind notes into a Book: `picked` the notes in page order (pack notes as normalizeNote keeps them),
 * `title` the Book's (its first page's when blank). { ok: true, book } or { ok: false, error }.
 */
export function bindBook(picked = [], title = '', { now = Date.now() } = {}) {
  const notes = (Array.isArray(picked) ? picked : []).filter(noteHasWords);
  if (!notes.length) return { ok: false, error: BOOK_TEXT.pickOne };
  if (notes.length > BOOK_LIMITS.pages) return { ok: false, error: BOOK_TEXT.tooMany(BOOK_LIMITS.pages) };
  const book = cleanBookWords({ title, pages: notes.map(pageFromNote), boundAt: now });
  if (!book) return { ok: false, error: BOOK_TEXT.pickOne };
  if (JSON.stringify(book).length > COPY_TAG_JSON_MAX) return { ok: false, error: BOOK_TEXT.tooLong };
  return { ok: true, book };
}

/** A page's writer's name: `me` for yours, the name kept for another's, '' for nobody's. */
export function pageWriter(page = {}, me = BOOK_TEXT.you) {
  if (page.by === 'player') return me;
  if (BY_OTHER.test(String(page.by || ''))) return String(page.name || 'Someone');
  return '';
}

/** The Book's writers in page order, each once: [{ by, name }]. */
export function bookWriters(book = {}, me = BOOK_TEXT.you) {
  const seen = new Set();
  const out = [];
  for (const p of Array.isArray(book.pages) ? book.pages : []) {
    const name = pageWriter(p, me);
    if (!name || seen.has(p.by)) continue;
    seen.add(p.by);
    out.push({ by: p.by, name });
  }
  return out;
}

/** "Ada, Bo and you" (the author line), '' when no page is signed. */
export function authorLine(book = {}, me = BOOK_TEXT.you) {
  const names = bookWriters(book, me).map((w) => w.name);
  if (names.length <= 1) return names[0] || '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * The reader's leaves: the cover (title, author line, page count), then each page with its writer.
 * [{ kicker, title, body, byline, page }], page 0 for the cover.
 */
export function readerLeaves(book = {}, me = BOOK_TEXT.you) {
  const pages = Array.isArray(book.pages) ? book.pages : [];
  const line = authorLine(book, me);
  const leaves = [{
    kicker: `${BOOK_TEXT.kicker} · ${BOOK_TEXT.cover}`,
    title: String(book.title || ''),
    body: [line ? BOOK_TEXT.by(line) : '', BOOK_TEXT.pages(pages.length)].filter(Boolean).join('\n'),
    byline: '',
    page: 0,
  }];
  pages.forEach((p, i) => {
    const who = pageWriter(p, me);
    leaves.push({
      kicker: `${BOOK_TEXT.kicker} · ${BOOK_TEXT.page(i + 1, pages.length)}`,
      title: p.title || String(book.title || ''),
      body: p.body,
      byline: who ? BOOK_TEXT.writtenBy(who) : BOOK_TEXT.unsigned,
      page: i + 1,
    });
  });
  return leaves;
}

/** The Book as the site takes it to a Bookcase (HallLibrary shelve): each page's writer an id, 0 for yours or nobody's. */
export function shelvePayload(book = {}) {
  const out = {
    title: String(book.title || ''),
    pages: (Array.isArray(book.pages) ? book.pages : []).map((p) => {
      const m = BY_OTHER.exec(String(p.by || ''));
      return { title: String(p.title || ''), body: String(p.body || ''), author: m ? Number(m[1]) : 0 };
    }),
  };
  if (book.key) out.key = book.key;
  return out;
}

/**
 * A Book as the site answers it (HallLibrary Book: pages with author { id, name } or null) as the
 * pack keeps it: a page `me` wrote is yours ('player'), another's 'player:<id>' with the name.
 */
export function bookFromSite(site = {}, me = 0) {
  const pages = (Array.isArray(site.pages) ? site.pages : []).map((p) => {
    const id = Number(p?.author?.id) || 0;
    const page = { title: p?.title, body: p?.body, by: id > 0 ? (id === Number(me) ? 'player' : `player:${id}`) : '' };
    if (page.by.startsWith('player:')) page.name = String(p.author.name || 'Someone');
    return page;
  });
  return cleanBookWords({ key: site.key, title: site.title, pages });
}

/** Whether a Book may be reported: one the site keeps (it has been on a Bookcase) and somebody else wrote a page of. */
export function bookReportable(book = {}) {
  return Boolean(book?.key) && (Array.isArray(book.pages) ? book.pages : []).some((p) => p.by !== 'player');
}
