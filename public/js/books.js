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
 * a bag, a Moving Box (js/whole-stack.js).
 *
 * Online a Book goes everywhere a normal item goes (Austin 2026-12-12, reversing #1201 #1207): dropped on
 * shared ground or a home's floor, set on a shelf, given, traded, mailed, auctioned. It is a tradeable
 * class the remake adds to the trade table (tools/build-realtime-trade.mjs), and its words travel as its
 * site key alone (js/copy-tags.js `book`, js/book-travel.js): the site keeps them, word-filtered, with
 * each page's writer checked once (groddle-afternoon-site src/Books.php, src/HallLibrary.php), and a
 * Bookcase shelves the same record.
 *
 * Art: Tiny Speck's own book, the k04_book_01_blue deco from the giant's living room (Eesti, CC0
 * tinyspeck/glitch-locations), trimmed and scaled to a pack icon by tools/book-art/build.mjs. No
 * glitch-items or OGA item is a book.
 */

import { BOOK_COVERS, BOOK_COVER_DEFAULT, BOOK_RULES, COPY_TAG_JSON_MAX, cleanBookCover, cleanBookPic, cleanBookStore } from './copy-tags.js?v=4883dc8f';
import { NOTE_TEXT, PENMANSHIP_SKILL, editNote, noteWriteVerb } from './street-furniture.js?v=c2c8a09f';

export const BOOK_CLASS = 'book';

/** The icon (1x 48 x 24, and its 3x beside it), from the k04_book_01_blue deco. */
export const BOOK_ART = Object.freeze({ icon: 'assets/sprites/icons/book.webp', w: 48, h: 24 });

/**
 * Cover colours (I428, #1182; inventions: hall-books): the blue book is Tiny Speck's, the other eight
 * the same picture with its cover repainted at build time (tools/book-art/build.mjs, book-<id>.webp).
 * A Book keeps its colour on its copy (`cover`, js/copy-tags.js BOOK_COVERS); none is blue.
 */
export { BOOK_COVERS, BOOK_COVER_DEFAULT };
export const BOOK_COVER_LABELS = Object.freeze({
  blue: 'Blue',
  burgundy: 'Burgundy',
  forest: 'Forest green',
  navy: 'Navy',
  ochre: 'Ochre',
  plum: 'Plum',
  teal: 'Teal',
  cream: 'Cream',
  chestnut: 'Chestnut',
});

/** A Book's cover colour (its words, or a colour id): one of BOOK_COVERS, blue when it has none. */
export function bookCover(words) {
  return cleanBookCover(typeof words === 'string' ? words : words?.cover);
}

/** The icon of a cover colour (a Book's words, or a colour id): book.webp for blue, book-<id>.webp for the rest. */
export function bookIcon(words) {
  const cover = bookCover(words);
  return cover === BOOK_COVER_DEFAULT ? BOOK_ART.icon : `assets/sprites/books/book-${cover}.webp`;
}

/** I428: the item pictured on a Book's cover (its words, or a class id), '' for none. */
export function bookPic(words) {
  return cleanBookPic(typeof words === 'string' ? words : words?.pic);
}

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
  snapEmbedHint: 'Paste a Groddle Snap link in a note to embed it inline on that page.',
  // I588: how many have read it, on the cover, for the players who wrote in it.
  readBy: (n) => `Read by ${n.toLocaleString('en-US')} players`,
  fewReaders: 'Not many readers yet.',
  readersNote: 'Only the writers of this book see this.',
  titleLabel: 'Title',
  bindButton: 'Bind',
  pickOne: 'Pick at least one note.',
  tooMany: (max) => `A book holds ${max} pages at most.`,
  tooLong: 'That\'s too much for one book. Leave a note or two out.',
  bound: (title) => `You bound your notes into a book: ${title}.`,
  readVerb: 'Read',
  readTip: 'Read it, page by page',
  // Ours (2026-12-12): a Book that came as its key alone, while the site does not answer with its words.
  unreadable: "That book's pages can't be reached right now. Try again in a moment.",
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
  // I428: the cover colour, picked when binding and changed later on a Book you hold.
  coverLabel: 'Cover colour',
  coverVerb: 'Cover',
  coverTip: 'Change the colour of its cover, or the picture on it',
  coverHead: 'Cover',
  coverButton: 'Done',
  coverSet: (title, colour) => `${title} has a ${colour.toLowerCase()} cover now.`,
  // I428: a picture on it, any item's in the Encyclopedia.
  picLabel: 'Cover picture',
  picNone: 'No picture',
  picChoose: 'Choose a picture',
  picChange: 'Change it',
  picRemove: 'Take it off',
  picSearch: 'Search items by name',
  picMore: (n) => `${n.toLocaleString('en-US')} more. Type a name to find one.`,
  picNoMatch: 'Nothing by that name.',
  picOn: (name) => `On the cover: ${name}`,
  picSet: (title, name) => (name ? `${title} has a picture on its cover now: ${name}.` : `${title} has no picture on its cover now.`),
  // I430, #1183: Unbind gives the pages back as notes.
  unbindVerb: 'Unbind',
  unbindTip: 'Take the pages out again as notes, to change one and bind it again',
  unbound: (title, n) => `You unbound ${title}: ${n === 1 ? 'its page is a note' : `its ${n} pages are notes`} in your pack again.`,
  // I429, #1182: Copy makes a new Book, one Paper and one Quill use a page (as Copy on a note, I202).
  copyVerb: 'Copy',
  copyTip: 'Copy it onto Paper, a sheet for each page',
  copyNeedPaper: (n) => (n === 1 ? NOTE_TEXT.copyNeedPaper : `You need ${n} sheets of Paper to copy this book.`),
  copied: (title, n) => `You copied a book onto ${n === 1 ? 'a sheet' : `${n} sheets`} of Paper: ${title}.`,
  // #1545 (Austin 2026-12-18, pick A): Edit a page in the book view, and its binder's Lock.
  editVerb: 'Edit',
  editTip: 'Change this page, right here in the book',
  editTitle: 'Title',
  editBody: 'What it says',
  editSave: 'Save',
  editCancel: 'Cancel',
  editNotYours: 'That page is not yours to change.',
  editBlank: 'A page needs a title or some words. Unbind the book to take a page out.',
  editWait: 'This book is still getting ready to travel. Try again in a moment.',
  editGone: "That book isn't in your pack any more.",
  editFailed: "That page didn't save. Try again in a moment.",
  edited: (page, title) => `You changed ${page ? `"${page}"` : 'a page'} in ${title}.`,
  lockVerb: 'Lock',
  lockTip: 'Lock it: only you can change its pages or unbind it then',
  unlockVerb: 'Unlock',
  unlockTip: 'Unlock it: the others who wrote in it may change their pages, and whoever holds it may unbind it',
  lockedMine: 'Locked. Only you can change its pages or unbind it.',
  lockedBy: (name) => `Locked by ${name || 'the one who bound it'}. Only they can change its pages or unbind it.`,
  lockedNo: 'This book is locked. Only the one who bound it can change it or unbind it.',
  locked: (title) => `You locked ${title}.`,
  unlocked: (title) => `You unlocked ${title}.`,
  lockFailed: "That book's lock didn't change. Try again in a moment.",
  unbindOffline: "That book can't be reached right now, so it stays bound. Try again in a moment.",
});

const BY_OTHER = /^player:(\d{1,15})$/;

/** A Book's words as its copy keeps them (js/copy-tags.js cleanBookStore), or null. */
export function cleanBookWords(words) {
  return cleanBookStore(words);
}

/**
 * One page from a note as the pack keeps it (js/street-furniture.js normalizeNote): its title and
 * words (a street note's own words when it has them, as it reads), and its writer, last_editor
 * ('player' yours, 'player:<id>' another's with their name, '' nobody's), and on a copy who copied it.
 */
export function pageFromNote(note = {}) {
  const title = String(note.initialTitle || note.title || '');
  const body = note.initialText ? String(note.initialText).replace(/\\n/g, '\n') : String(note.body || '');
  const by = typeof note.lastEditor === 'string' && (note.lastEditor === 'player' || BY_OTHER.test(note.lastEditor)) ? note.lastEditor : '';
  const page = { title, body, by };
  if (by.startsWith('player:')) page.name = String(note.authorName || 'Someone');
  // A copied note's mark goes with its page (callfixes, Austin 2026-12-11): unbound, it is a copy again,
  // which Write on refuses (js/street-furniture.js noteWriteVerb).
  const copiedBy = typeof note.copiedBy === 'string' && (note.copiedBy === 'player' || BY_OTHER.test(note.copiedBy)) ? note.copiedBy : '';
  if (copiedBy) {
    page.copiedBy = copiedBy;
    if (copiedBy.startsWith('player:')) page.copierName = String(note.copierName || 'Someone');
  }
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
export function bindBook(picked = [], title = '', { now = Date.now(), cover = BOOK_COVER_DEFAULT, pic = '' } = {}) {
  const notes = (Array.isArray(picked) ? picked : []).filter(noteHasWords);
  if (!notes.length) return { ok: false, error: BOOK_TEXT.pickOne };
  if (notes.length > BOOK_LIMITS.pages) return { ok: false, error: BOOK_TEXT.tooMany(BOOK_LIMITS.pages) };
  const book = cleanBookWords({ title, pages: notes.map(pageFromNote), boundAt: now, cover: bookCover(cover), pic: bookPic(pic) });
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
 * [{ kicker, title, body, byline, page }], page 0 for the cover (I428: with its picture, front { cover, pic }).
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
    ...(bookPic(book) ? { front: { cover: bookCover(book), pic: bookPic(book) } } : {}),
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

/** The Book as the site takes it to a Bookcase (HallLibrary shelve): each page's writer an id, 0 for yours or nobody's; a copied page's copier likewise. */
export function shelvePayload(book = {}) {
  const out = {
    title: String(book.title || ''),
    pages: (Array.isArray(book.pages) ? book.pages : []).map((p) => {
      const m = BY_OTHER.exec(String(p.by || ''));
      const page = { title: String(p.title || ''), body: String(p.body || ''), author: m ? Number(m[1]) : 0 };
      // A copied page stays a copy on the shelf (callfixes): its copier an id, 0 for you.
      if (p.copiedBy) {
        const c = BY_OTHER.exec(String(p.copiedBy));
        page.copier = c ? Number(c[1]) : 0;
      }
      return page;
    }),
  };
  if (book.key) out.key = book.key;
  if (book.from) out.from = book.from;
  // I428: the cover colour goes with it (the site keeps it beside the words; blue when none).
  out.cover = bookCover(book);
  // Its picture too; a Book the site already keeps says when it has none, so one taken off goes there as well.
  if (bookPic(book) || out.key) out.pic = bookPic(book);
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
    // A copied page (callfixes): the site names its copier as it names a writer.
    const copier = Number(p?.copier?.id) || 0;
    if (copier > 0) {
      page.copiedBy = copier === Number(me) ? 'player' : `player:${copier}`;
      if (page.copiedBy.startsWith('player:')) page.copierName = String(p.copier.name || 'Someone');
    }
    return page;
  });
  return cleanBookWords({ key: site.key, title: site.title, pages, cover: site.cover, pic: site.pic });
}

/** Whether a Book may be reported: one the site keeps (it has been on a Bookcase) and somebody else wrote a page of. */
export function bookReportable(book = {}) {
  return Boolean(book?.key) && (Array.isArray(book.pages) ? book.pages : []).some((p) => p.by !== 'player');
}

/**
 * I430 (#1183, Austin 2026-12-11): a Book unbound gives back its pages as notes, in page order, each
 * with its own title, words and writer as the page kept them (lastEditor 'player' yours, 'player:<id>'
 * another's with their name, none for nobody's), and a copied page its copied mark. They are notes
 * like any other: Write on follows note.js (js/street-furniture.js noteWriteVerb), so only a page you
 * wrote (and did not copy from another's or nobody's) can be changed. The cover
 * colour and the site's key go with the Book.
 */
export function notesFromBook(words) {
  const book = cleanBookWords(words);
  if (!book) return [];
  return book.pages.map((p) => {
    const note = { title: p.title, body: p.body };
    if (p.by) note.lastEditor = p.by;
    if (p.by.startsWith('player:')) note.authorName = p.name || 'Someone';
    // A copy stays a copy (callfixes, Austin 2026-12-11): a copied page of a note nobody wrote, or
    // another's, is still not yours to write on once unbound.
    if (p.copiedBy) note.copiedBy = p.copiedBy;
    if (p.copierName) note.copierName = p.copierName;
    return note;
  });
}

/**
 * Unbind on a Book you hold. Anyone holding a Book may unbind it (a shelved Book is safe: it has to be
 * taken down first, by the Bookcase's rules), unless its binder locked it (#1545: the site says so, and
 * features/hall-books-feature.js unbindHeldBook asks it first). `packFull`: the pack has no room for its pages as notes
 * once the Book is gone; refused before anything is taken, with Copy's line (paper.js 118-120).
 */
export function unbindBookVerb(words, { packFull = false } = {}) {
  const book = cleanBookWords(words);
  let reason = '';
  if (!book) reason = NOTE_TEXT.blank;
  else if (packFull) reason = NOTE_TEXT.bagFull;
  return { id: 'unbind_book', label: BOOK_TEXT.unbindVerb, tooltip: BOOK_TEXT.unbindTip, enabled: !reason, reason };
}

/**
 * Copy on a Book (I429, #1182): Copy on a note's rule (I202, js/street-furniture.js noteCopyVerb) a
 * page at a time. It asks Penpersonship and a working Quill with the same words, and a sheet of Paper
 * for every page: a Book longer than the Paper carried is refused whole (no part copy), before
 * anything is taken. ctx: learned, quillWorking, paper (Paper held), packFull (no room for the new
 * Book once its Paper is used).
 */
export function copyBookVerb(words, ctx = {}) {
  const book = cleanBookWords(words);
  const pages = book ? book.pages.length : 0;
  const learned = Array.isArray(ctx.learned) ? ctx.learned : [];
  let reason = '';
  if (!book) reason = NOTE_TEXT.blank;
  else if (!learned.includes(PENMANSHIP_SKILL)) reason = NOTE_TEXT.paperNeedPenmanship;
  else if (!ctx.quillWorking) reason = NOTE_TEXT.needQuill;
  else if (!(Math.floor(Number(ctx.paper) || 0) >= pages)) reason = BOOK_TEXT.copyNeedPaper(pages);
  else if (ctx.packFull) reason = NOTE_TEXT.bagFull;
  return { id: 'copy_book', label: BOOK_TEXT.copyVerb, tooltip: BOOK_TEXT.copyTip, enabled: !reason, reason, pages };
}

/**
 * The copy: a new Book with the same title, pages (titles, words, writers) and cover, bound now. It is
 * a new Book, so it has no site key (the Bookcase keeps it as a book of its own), but it names the record it
 * was copied from (`from`), so the site can tell its pages' writers are the original's. Each page is marked
 * copied by the player, as Copy on a note marks its copy (copyNote, I202; callfixes), so unbound it is
 * a copy. Costs one Paper and one Quill use a page.
 */
export function copyBook(words, ctx = {}, { now = Date.now() } = {}) {
  const verb = copyBookVerb(words, ctx);
  if (!verb.enabled) return { ok: false, error: verb.reason };
  const { key, ...rest } = cleanBookWords(words);
  const copier = typeof ctx.playerId === 'string' && BY_OTHER.test(ctx.playerId) ? ctx.playerId : 'player';
  const pages = rest.pages.map(({ copiedBy, copierName, ...p }) => ({ ...p, copiedBy: copier }));
  const book = cleanBookWords({ ...rest, ...(key ? { from: key } : {}), pages, boundAt: now });
  return { ok: true, book, costs: { paper: verb.pages, quillWear: verb.pages } };
}

/**
 * I428 / #2176: the icon one copy is drawn with, where a stack's words are at hand (the pack, the ground, a
 * shelf or table top, a cabinet, a display box, the pickers): a Book's cover colour, or an imbued
 * Teleportation Script's green seal; null for every other class or un-imbued script (its catalog icon stands).
 */
export function copyIcon(classTsid, tag) {
  if (classTsid === BOOK_CLASS) return bookIcon(tag && typeof tag === 'object' ? tag : null);
  if (classTsid === 'teleportation_script' && tag && typeof tag === 'object' && tag.imbued === true) {
    return 'assets/sprites/icons/teleportation_script_imbued.webp';
  }
  return null;
}

// ---------------------------------------------------------------------------
// #1545: edit a page in place, and the binder's Lock (Austin 2026-12-18, pick A; ours, inventions: hall-books)
// ---------------------------------------------------------------------------

/** A page as the note it was (notesFromBook's shape), for Write on's rules. */
function pageAsNote(p = {}) {
  const note = { title: String(p.title || ''), body: String(p.body || '') };
  if (p.by) note.lastEditor = p.by;
  if (p.copiedBy) note.copiedBy = p.copiedBy;
  return note;
}

/**
 * Edit on page `index` (0-based) of a Book you hold: today's edit path (Unbind, Write on the note, Bind
 * again) in one step, so it asks what Write on asks (js/street-furniture.js noteWriteVerb: a page you
 * wrote, or one nobody signed and you did not copy; Penpersonship and a working Quill). null when the
 * page is not yours (no Edit at all, as Write on). ctx: learned, quillWorking; locked (its binder
 * locked it and you are not its binder), waiting (online, the Book has no site key yet).
 */
export function pageEditVerb(words, index, ctx = {}) {
  const book = cleanBookWords(words);
  const page = book?.pages?.[index];
  if (!page) return null;
  const write = noteWriteVerb(pageAsNote(page), { learned: ctx.learned, quillWorking: ctx.quillWorking });
  if (!write) return null;
  let reason = '';
  if (ctx.locked) reason = BOOK_TEXT.lockedNo;
  else if (ctx.waiting) reason = BOOK_TEXT.editWait;
  else reason = write.reason;
  return { id: 'edit_page', label: BOOK_TEXT.editVerb, tooltip: BOOK_TEXT.editTip, enabled: !reason, reason };
}

/**
 * The edit: page `index` with its new title and words, cleaned as Write on cleans a note (editNote:
 * NOTE_LIMITS, the word filter) and again as a Book's copy keeps it; the page becomes yours. A page
 * left with no words is refused (it would drop out of the Book), and so is a Book that would no longer
 * fit its copy. The Book stays one Book with the same pages in the same order: nothing is made.
 * { ok, book, page, title, body, costs: { quillWear } } (unchanged: true and no cost when nothing changed),
 * or { ok: false, error }.
 */
export function editBookPage(words, index, text = {}, ctx = {}) {
  const verb = pageEditVerb(words, index, ctx);
  if (!verb) return { ok: false, error: BOOK_TEXT.editNotYours };
  if (!verb.enabled) return { ok: false, error: verb.reason };
  const book = cleanBookWords(words);
  const was = book.pages[index];
  const edited = editNote(pageAsNote(was), { title: text.title ?? '', body: text.body ?? '' }, { learned: ctx.learned, quillWorking: ctx.quillWorking, nowS: ctx.nowS });
  if (!edited.ok) return { ok: false, error: edited.error };
  const title = String(edited.note.title || '');
  const body = String(edited.note.body || '');
  if (!title.trim() && !body.trim()) return { ok: false, error: BOOK_TEXT.editBlank };
  if (edited.unchanged) return { ok: true, unchanged: true, book, page: index, title, body, costs: { quillWear: 0 } };
  const { name, ...rest } = was;
  const page = { ...rest, title, body, by: 'player' };
  const next = cleanBookWords({ ...book, pages: book.pages.map((p, i) => (i === index ? page : p)) });
  if (!next || next.pages.length !== book.pages.length) return { ok: false, error: BOOK_TEXT.editBlank };
  if (JSON.stringify(next).length > COPY_TAG_JSON_MAX) return { ok: false, error: BOOK_TEXT.tooLong };
  return { ok: true, book: next, page: index, title: next.pages[index].title, body: next.pages[index].body, costs: { quillWear: 1 } };
}

/**
 * A Book's lock as the site answers it (Books / HallLibrary Book: locked, boundBy { id, name }), `me`
 * this character's id: { locked, by, mine } (mine: you bound it, so Lock and Unlock are yours), or null
 * when the site said nothing of it.
 */
export function bookLock(record, me = 0) {
  if (!record || typeof record !== 'object' || !('locked' in record)) return null;
  const id = Number(record.boundBy?.id) || 0;
  const by = id > 0 ? { id, name: String(record.boundBy?.name || 'Someone') } : null;
  return { locked: record.locked === true, by, mine: id > 0 && id === Number(me) };
}

/** The lock mark's words (its tooltip), '' when the Book is not locked. */
export function lockMarkText(lock) {
  if (!lock?.locked) return '';
  return lock.mine ? BOOK_TEXT.lockedMine : BOOK_TEXT.lockedBy(lock.by?.name || '');
}

/**
 * I588: the site's word on a Book's readers (BookReaders): { count } with count null while there are only a
 * few, or null when it said nothing: you did not write in it, or an older site. The site decides who is told.
 */
export function bookReaders(record) {
  if (!record || typeof record !== 'object' || !('readers' in record)) return null;
  const n = Number(record.readers);
  return { count: record.readers !== null && Number.isFinite(n) && n > 0 ? Math.floor(n) : null };
}

/** The cover's line about its readers, '' for anyone the site told nothing. */
export function readersLine(readers) {
  if (!readers) return '';
  return readers.count ? BOOK_TEXT.readBy(readers.count) : BOOK_TEXT.fewReaders;
}

/** Lock or Unlock, for the Book's binder only (null for anyone else, and while the site has not said). */
export function lockVerb(lock) {
  if (!lock?.mine) return null;
  return lock.locked
    ? { id: 'unlock_book', label: BOOK_TEXT.unlockVerb, tooltip: BOOK_TEXT.unlockTip, locked: false }
    : { id: 'lock_book', label: BOOK_TEXT.lockVerb, tooltip: BOOK_TEXT.lockTip, locked: true };
}

/** Whether a Book's lock keeps you out (locked, and you did not bind it). */
export function lockedOut(lock) {
  return Boolean(lock?.locked && !lock.mine);
}
