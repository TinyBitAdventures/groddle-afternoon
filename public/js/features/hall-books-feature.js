/**
 * Books and a Group Hall's Bookcase and charter wall (lane hallbooks1203, idea I270; ours, inventions:
 * hall-books, hall-charter). Rules and words in js/books.js and js/group-hall-books.js; the windows in
 * js/book-view.js; the site keeps the shelves, the log and the titles (groddle-afternoon-site
 * src/HallLibrary.php).
 *
 * - Bind: the pack's Note offers "Bind into a book": pick written notes in page order, give a title,
 *   and they become one Book (the notes go). Anywhere, solo or online.
 * - Read: a Book in the pack (or lying on the ground, yours or shared, or on a shelf of the home you
 *   visit) reads page by page, a cover first, each page with who wrote it. One the site keeps and
 *   somebody else wrote a page of can be Reported, as a note on the shared ground can.
 * - Travel (Austin 2026-12-12: a Book goes everywhere a normal item goes): online, each Book of the pack
 *   with no site key is published (js/book-travel.js; groddle-afternoon-site src/Books.php), and one that
 *   came as a key alone reads its words from the site, so every path carries a Book as its key
 *   (js/copy-tags.js `book`). Until a Book has its key, the paths to another player say BOOK_WAIT
 *   (js/kept-with-you.js setBookWait).
 * - The Bookcase on a hall's street (only halls in js/group-hall-lot.js OPEN_HALL_STREETS; the hall
 *   is members only): browse its Books by title and author, read them, take one out (the first has
 *   it; who took what is logged and shown), shelve one of yours. Online only; the site checks the
 *   membership on every call.
 * - The charter wall beside the hut: the group's name, founder and founding date, when the hall was
 *   built, its finished upgrades, and each member with their title and the Books they wrote. The
 *   group's administrators give titles there.
 *
 * QA (solo, the street only, a made-up bookcase in this page):
 *   ?autostart=1&questoffer=off&streetdemo=GA51318ODPB2UF7&streetx=2100&streety=745&hallbooksdemo=1
 *   &hallbooksautoplay=bookcase|charter|read|bind opens that window (hallBooksAutoplay: its step log). Canvas data: hallBooks (the hall
 *   job here, else ''), hallBooksLast (the last thing done), hallBooksShelf (Books drawn on the shelves),
 *   hallBooksAt (bookcase x,y|charter x,y in the street's world px, where they stand on its floor), books (Books in the pack).
 */

import { asWritten } from '../html-text.js?v=4835aba1';
import { autoplayLog } from '../autoplay-log.js?v=55bb4823';
import { ITEM_CATALOG, addItem, countItem, ensureItem, removeItem } from '../inventory.js?v=f2b875a0';
import { copyForVerb, copyTags, setCopyTag, takeToolCopy, canUseTool, useToolCondition } from '../tools.js?v=b7d8e78e';
import { NOTE_CLASS, noteContent, PAPER_CLASS, PENMANSHIP_SKILL, QUILL_CLASS } from '../street-furniture.js?v=5276c1a4';
import { carriedNoteList, takeCarriedNote, giveCarriedNote } from './street-furniture-feature.js?v=8b6fbff5';
import { BOOK_ART, BOOK_CLASS, BOOK_ITEM, BOOK_LIMITS, BOOK_TEXT, bindBook, bookFromSite, bookReportable, cleanBookWords, noteHasWords, readerLeaves, shelvePayload, BOOK_COVER_LABELS, bookCover, bookPic, bookIcon, copyBook, copyBookVerb, notesFromBook, unbindBookVerb, bookLock, editBookPage, lockMarkText, lockVerb, lockedOut, pageEditVerb, bookReaders } from '../books.js?v=fba540f4';
import { bookLeafShown } from '../book-readers.js?v=a5b6d806';
import { BOOKCASE_ART, BOOKCASE_CLASS, CHARTER_ART, CHARTER_CLASS, charterPlateStyle, HALL_BOOK_PLACES, HALL_BOOKS_TEXT, SHELF_BOOK_W, charterRows, cleanMemberTitle, hallBooksJob, libraryRows, shelfSpots } from '../group-hall-books.js?v=6c695e74';
import { bookReaderAt, closeBookView, openBindView, openBookPicker, openBookReader, openBookReport, openBookcaseView, openCharterView, openCoverView } from '../book-view.js?v=8e5f6c9a';
import { pictureName } from '../ui/book-front.js?v=0dc97e3b';
import { createMinnAccount } from '../minn-account.js?v=d29d2312';
import { textureFromUrl } from '../textures.js?v=fd83a729';
import { floorYAt } from '../group-hall-lot.js?v=69600f67';
import { itemZ } from '../item-bands.js?v=ef8603a4';
import { WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { ownGroundRows } from '../ground-stacks.js?v=22792362';
import { BOOK_TRAVEL_RETRY_MS, bookAwaitsWords, bookNeedsKey, bookOp, findCopy, nextBookTask, publishBody, wordsFromRecord } from '../book-travel.js?v=406ff9dc';
import { BOOK_WAIT, setBookWait } from '../kept-with-you.js?v=62cbfd95';
import { HALL_DEMO_GROUP, hallDemo, hallDemoLevel } from '../hall-demo.js?v=f443da5e';
import { hallOwnerOf } from '../group-hall-street.js?v=22ed396c';

export const HALL_BOOKS_FEATURE_ID = 'hall-books';

const BOOK_READ_GROUND = 'book_read';

let account = null;
let pieces = null; // { job, bookcase: { root, art, shelf, target, x, y }, charter: { root, plate, target, x, y } }
let shelfCount = 0;
let last = '';
let demo = null; // QA: a made-up bookcase in this page (hallbooksdemo)
let engineRef = null;

function ensureItems() {
  ensureItem(BOOK_CLASS, { ...BOOK_ITEM });
}
ensureItems();

const mp = (engine) => engine?.mode === 'multiplayer';

/** Your id online (0 solo). */
function myId(engine) {
  // QA (solo, a pretend account in this page): that account's own id, so its Book's lock reads as yours.
  if (!mp(engine) && demo?.me?.id) return Number(demo.me.id) || 0;
  const c = mp(engine) ? engine.query?.('realtimeClient') : null;
  return Number(c?.me?.id || globalThis.GRODDLE_MP_BOOT?.player?.id) || 0;
}

/** What a page you wrote calls you: your name online, "you" solo. */
function meName(engine) {
  return mp(engine) ? String(engine.playerLabel || BOOK_TEXT.you) : BOOK_TEXT.you;
}

function siteAccount(engine) {
  // The hall demo (js/hall-demo.js): its made-up shelves, the same ones from the street and the Library.
  if (!demo && engine?.mode !== 'multiplayer' && hallDemo()) demo = hallDemoAccount();
  if (demo) return demo;
  if (!mp(engine)) return null;
  if (!account && typeof document !== 'undefined') account = createMinnAccount({ baseUri: document.baseURI, nonce: globalThis.GRODDLE_MP_BOOT?.nonce || '' });
  return account;
}

function publish(engine) {
  engine?.setData?.('hallBooks', pieces?.job || '');
  engine?.setData?.('hallBooksLast', last);
  engine?.setData?.('hallBooksShelf', String(shelfCount));
  engine?.setData?.('hallBookcase', pieces ? (pieces.bookcase.root?.visible === false ? 'annex' : 'shown') : '');
  engine?.setData?.('hallBooksAt', pieces ? `${Math.round(pieces.bookcase.x)},${Math.round(pieces.bookcase.y)}|${Math.round(pieces.charter.x)},${Math.round(pieces.charter.y)}` : '');
  engine?.setData?.('books', String(engine?.inv ? countItem(engine.inv, BOOK_CLASS) : 0));
}

// ---------------------------------------------------------------------------
// A Book between players (js/book-travel.js)
// ---------------------------------------------------------------------------

const travel = { busy: false, at: 0, later: new Map() };
const TRAVEL_EVERY_MS = 1000;

/** The pack's Book copies' words as kept (not cleaned: a copy waiting for its words is a key alone). */
function packBookTags(engine) {
  if (!engine?.toolState || !engine.inv || countItem(engine.inv, BOOK_CLASS) <= 0) return [];
  return copyTags(engine.toolState, BOOK_CLASS);
}

/** Online, the line the paths to another player say while a Book of the pack has no key yet ('' once none waits). */
function bookWaitLine() {
  const engine = engineRef;
  if (!mp(engine)) return '';
  return packBookTags(engine).some(bookNeedsKey) ? BOOK_WAIT : '';
}
setBookWait(bookWaitLine);

/** Puts a copy's new words back on the copy that had `was`, wherever it is in the pack now. */
function settleCopy(engine, was, next) {
  const at = findCopy(packBookTags(engine), was);
  if (at < 0 || !next || !engine.toolState) return false;
  setCopyTag(engine.toolState, BOOK_CLASS, at, next);
  engine.refreshPack?.();
  engine.save?.();
  return true;
}

/** One step for the pack's Books online, at most one call at a time and a second apart: publish one, or read one's words. */
function tendBookTravel(engine, now = Date.now()) {
  if (!mp(engine) || travel.busy || now - travel.at < TRAVEL_EVERY_MS) return;
  travel.at = now;
  const site = siteAccount(engine);
  if (!site?.publishBook || !site?.book) return;
  const key = (t) => JSON.stringify(t ?? null);
  const task = nextBookTask(packBookTags(engine), (t) => (travel.later.get(key(t)) || 0) > now);
  if (!task) return;
  travel.busy = true;
  const done = (ok, why = '') => {
    travel.busy = false;
    if (!ok) travel.later.set(key(task.tag), now + BOOK_TRAVEL_RETRY_MS);
    last = ok ? `${task.kind}:ok` : `${task.kind}:${why || 'failed'}`;
    publish(engine);
  };
  const call = task.kind === 'publish'
    ? site.publishBook({ op: bookOp(), book: publishBody(task.tag) }).then((out) => (out?.status === 'published' ? out.book : null))
    : site.book(task.tag.key);
  Promise.resolve(call).then((record) => {
    const next = record ? wordsFromRecord(record, myId(engine), task.kind === 'publish' ? cleanBookWords(task.tag) : task.tag) : null;
    done(Boolean(next) && settleCopy(engine, task.tag, next), next ? 'moved' : 'empty');
  }, (err) => done(false, String(err?.data?.why || err?.status || 'offline')));
}

/** A Book's words to read: as kept, or, for a copy that came as a key alone, read from the site first. */
async function bookToRead(engine, tag) {
  const words = cleanBookWords(tag);
  if (words || !bookAwaitsWords(tag)) return { words, record: null };
  const site = siteAccount(engine);
  if (!site?.book) return { words: null, record: null };
  try {
    // #1545: the site's answer goes to the reader too (its lock), so it is asked once.
    const record = await site.book(tag.key);
    return { words: wordsFromRecord(record, myId(engine), tag), record };
  } catch {
    return { words: null, record: null };
  }
}

// ---------------------------------------------------------------------------
// Books in the pack
// ---------------------------------------------------------------------------

/** Every Book copy's words in pack order (null for a copy with none). */
export function packBooks(engine) {
  if (!engine?.toolState || !engine.inv || countItem(engine.inv, BOOK_CLASS) <= 0) return [];
  return copyTags(engine.toolState, BOOK_CLASS).map((t) => cleanBookWords(t));
}

/** A new Book in the pack with these words (the newest copy, last in pack order). */
export function giveBook(engine, words) {
  const book = cleanBookWords(words);
  if (!book || !engine?.inv) return false;
  addItem(engine.inv, BOOK_CLASS, 1);
  if (engine.toolState) setCopyTag(engine.toolState, BOOK_CLASS, countItem(engine.inv, BOOK_CLASS) - 1, book);
  engine.refreshPack?.();
  return true;
}

/** One Book copy out of the pack (that copy, with its words). */
export function takePackBook(engine, copy) {
  return takeBook(engine, copy);
}

function takeBook(engine, copy) {
  if (!engine?.inv || countItem(engine.inv, BOOK_CLASS) <= copy) return false;
  // #1530: remove the chosen Book's physical pack slot alongside its copy tag so another Book in another bag never shifts.
  engine.query?.('packTakeUnit', BOOK_CLASS, copy, 1, engine);
  if (engine.toolState) takeToolCopy(engine.toolState, BOOK_CLASS, { copy });
  removeItem(engine.inv, BOOK_CLASS, 1);
  engine.refreshPack?.();
  return true;
}

/** The written notes in the pack, as the binding window lists them. */
function bindableNotes(engine) {
  return carriedNoteList(engine).filter(noteHasWords);
}

function openBind(engine) {
  const notes = bindableNotes(engine);
  if (!notes.length) {
    engine.toast?.(BOOK_TEXT.bindNone, 2400);
    return;
  }
  openBindView({
    notes: notes.map((n) => ({ id: n.id, title: noteContent(n).title })),
    max: BOOK_LIMITS.pages,
    onBind: (ids, title, cover, pic) => {
      const picked = ids.map((id) => notes.find((n) => n.id === id)).filter(Boolean);
      const out = bindBook(picked, title, { cover, pic });
      if (!out.ok) return out.error;
      for (const n of picked) takeCarriedNote(engine, n.id);
      giveBook(engine, out.book);
      last = `bound:${out.book.pages.length}:${bookCover(out.book)}`;
      engine.pushActivity?.(BOOK_TEXT.bound(out.book.title));
      engine.save?.();
      publish(engine);
      return true;
    },
  });
  last = 'bind';
  publish(engine);
}

/** The Book copy a pack verb is about (the one picked, else the first) and its words. */
function heldBook(engine, copy = null) {
  const at = Math.max(0, copyForVerb(engine?.toolState, BOOK_CLASS, copy ?? null));
  return { at, words: packBooks(engine)[at] || null, tag: packBookTags(engine)[at] ?? null };
}

/** Whether the pack has no room for `count` of a class once `inv` changes (bags-feature packRoom). */
function noRoomFor(engine, classTsid, count, inv) {
  if (typeof engine?.query !== 'function') return false;
  const room = engine.query('packRoom', classTsid, count, { inv });
  return typeof room === 'number' && room < count;
}

/** Unbind's check: the pages as notes, once the Book is gone (I430). */
function unbindCtx(engine) {
  const inv = { ...engine.inv, [BOOK_CLASS]: Math.max(0, countItem(engine.inv, BOOK_CLASS) - 1) };
  return (words) => ({ packFull: Boolean(words) && noRoomFor(engine, NOTE_CLASS, words.pages.length, inv) });
}

/** Copy's check (I429): as Copy on a note (street-furniture-feature copyCtx), a sheet and a Quill use a page. */
function copyCtx(engine, words) {
  const paper = countItem(engine.inv, PAPER_CLASS);
  const pages = words ? words.pages.length : 0;
  const inv = { ...engine.inv, [PAPER_CLASS]: Math.max(0, paper - pages) };
  return {
    learned: engine.learnedSkills || [],
    quillWorking: countItem(engine.inv, QUILL_CLASS) > 0 && canUseTool(engine.toolState, QUILL_CLASS, 1).ok,
    paper,
    packFull: pages > 0 && paper >= pages && noRoomFor(engine, BOOK_CLASS, 1, inv),
  };
}

/**
 * I430 (#1183): Unbind a Book you hold. Its pages come back as notes in page order, each with its own
 * title, words and writer; the Book is gone. Refused before anything is taken when the pack has no room.
 * #1545: a Book the site keeps asks the site first whether its binder locked it (GET books/{key}); a
 * locked Book stays bound for anyone but its binder, and one the site can't be asked about stays bound
 * until it can. That path answers a Promise of whether it unbound.
 */
const unbinding = new Set();
export function unbindHeldBook(engine, copy = null) {
  const { at, words, tag } = heldBook(engine, copy);
  if (!unbindAllowed(engine, words)) return false;
  const site = words.key ? siteAccount(engine) : null;
  if (!site?.book) return finishUnbind(engine, at, words);
  if (unbinding.has(words.key)) return false;
  unbinding.add(words.key);
  last = 'unbind:asking';
  publish(engine);
  const refuse = (text, why) => {
    engine.toast?.(text, 2800);
    last = `unbind:${why}`;
    publish(engine);
    return false;
  };
  return Promise.resolve(site.book(words.key)).then(
    (record) => (lockedOut(bookLock(record, myId(engine))) ? refuse(BOOK_TEXT.lockedNo, 'locked') : true),
    // No record (404): nothing keeps it locked. Anything else: the site could not say, so it stays bound.
    (err) => (Number(err?.status) === 404 ? true : refuse(BOOK_TEXT.unbindOffline, 'offline')),
  ).then((go) => {
    if (!go) return false;
    // The pack may have changed while the site answered: the same copy, found again by its words.
    const now = findCopy(packBookTags(engine), tag);
    const again = now >= 0 ? cleanBookWords(packBookTags(engine)[now]) : null;
    return again && unbindAllowed(engine, again) ? finishUnbind(engine, now, again) : false;
  }).finally(() => unbinding.delete(words.key));
}

/** Unbind's own check (I430: words, and room for its pages as notes); says why not. */
function unbindAllowed(engine, words) {
  const verb = unbindBookVerb(words, unbindCtx(engine)(words));
  if (verb.enabled) return true;
  engine.toast?.(verb.reason, 2400);
  last = 'unbind:refused';
  publish(engine);
  return false;
}

function finishUnbind(engine, at, words) {
  const notes = notesFromBook(words);
  if (!takeBook(engine, at)) return false;
  for (const note of notes) giveCarriedNote(engine, note);
  engine.pushActivity?.(BOOK_TEXT.unbound(words.title, notes.length));
  engine.playSound?.('CRAFT_DONE', { volume: 0.5 });
  last = `unbound:${notes.length}`;
  engine.updateHud?.();
  engine.save?.();
  publish(engine);
  if (words.key) endShelfRecord(engine, words.key);
  return true;
}

/**
 * A Book taken out of a hall's Bookcase and now unbound is no more (callfixes, Austin 2026-12-11): the
 * site ends its record (HallLibrary unbind), so the library keeps no entry marked taken for good. The
 * unbinding never waits on it; a site that does not answer leaves the record as it was. Only the one who
 * took it out ends it (the site says "kept" to anyone else, and to a Book on a shelf).
 */
async function endShelfRecord(engine, key) {
  const site = siteAccount(engine);
  if (!site?.unbindHallBook) return;
  try {
    const out = await site.unbindHallBook(key);
    last = out?.status === 'ended' ? `ended:${key}` : `kept:${key}`;
  } catch (err) {
    last = err?.data?.why === 'kept' ? `kept:${key}` : `end-failed:${key}`;
  }
  publish(engine);
}

/**
 * I429 (#1182): Copy a Book you hold onto Paper: a new Book with the same pages, writers and cover,
 * one Paper and one Quill use a page. Refused whole, before anything is taken, without enough Paper.
 */
export function copyHeldBook(engine, copy = null) {
  const { words } = heldBook(engine, copy);
  const out = copyBook(words, copyCtx(engine, words));
  if (!out.ok) {
    engine.toast?.(out.error, 2600);
    last = 'copy:refused';
    publish(engine);
    return false;
  }
  removeItem(engine.inv, PAPER_CLASS, out.costs.paper);
  const wear = useToolCondition(engine.toolState, QUILL_CLASS, out.costs.quillWear);
  giveBook(engine, out.book);
  engine.pushActivity?.(BOOK_TEXT.copied(out.book.title, out.costs.paper));
  if (wear?.msg) engine.pushActivity?.(wear.msg);
  engine.playSound?.('CRAFT_DONE', { volume: 0.5 });
  last = `copied:${out.book.pages.length}`;
  engine.updateHud?.();
  engine.save?.();
  publish(engine);
  return true;
}

/** I428: change the cover of a Book you hold, its colour and picture (its words stay as they are; the site key too). */
export function recolourHeldBook(engine, copy = null, cover = null, pic = undefined) {
  const { at, words } = heldBook(engine, copy);
  if (!words) return false;
  const set = (next, nextPic = bookPic(words)) => {
    const book = cleanBookWords({ ...words, cover: next, pic: nextPic });
    if (!book || !engine.toolState) return false;
    setCopyTag(engine.toolState, BOOK_CLASS, at, book);
    engine.refreshPack?.();
    const picked = bookPic(book);
    if (picked === bookPic(words) || bookCover(book) !== bookCover(words)) engine.pushActivity?.(BOOK_TEXT.coverSet(book.title, BOOK_COVER_LABELS[bookCover(book)]));
    if (picked !== bookPic(words)) engine.pushActivity?.(BOOK_TEXT.picSet(book.title, picked ? pictureName(picked) : ''));
    last = `cover:${bookCover(book)}${picked ? `:${picked}` : ''}`;
    engine.save?.();
    publish(engine);
    return true;
  };
  if (cover) return set(cover, pic);
  openCoverView({ title: words.title, cover: bookCover(words), pic: bookPic(words), onPick: (next, nextPic) => (next === bookCover(words) && nextPic === bookPic(words) ? true : set(next, nextPic) || '') });
  last = 'cover';
  publish(engine);
  return true;
}

/**
 * Read a Book's words, cover first; Report when it is reportable and you are online.
 * #1545: `held` { tag } for a Book of your pack (its copy's words as kept, found again by them): each
 * page you may change has Edit, in place. A Book the site keeps shows its lock (`record`, a site answer
 * already in hand, else asked for: GET books/{key}), and its binder has Lock or Unlock on the cover.
 */
export function readBook(engine, words, { at = 0, onClose, held = null, record = null } = {}) {
  const book = cleanBookWords(words);
  if (!book) return false;
  const acc = siteAccount(engine);
  const view = { book, held, onClose, lock: record ? bookLock(record, myId(engine)) : null, readers: bookReaders(record) };
  renderReader(engine, view, at);
  if (!record && book.key && acc?.book) {
    Promise.resolve(acc.book(book.key)).then((r) => {
      const lock = bookLock(r, myId(engine));
      if (!lock || view.book.key !== book.key) return;
      view.lock = lock;
      view.readers = bookReaders(r);
      const open = bookReaderAt(book.key);
      if (open >= 0) renderReader(engine, view, open);
    }, () => {});
  }
  last = `read:${book.key || 'pack'}`;
  publish(engine);
  return true;
}

/** I588: the leaf shown: the first page tells the site it is read, the cover shows its writers how many have (js/book-readers.js). */
const leafShown = (engine, view) => (at, el) => bookLeafShown({ at, view: el, book: view.book, readers: view.readers, acc: siteAccount(engine) });

/** Edit's check for one page of the Book read (js/books.js pageEditVerb). */
function editCtx(engine, view) {
  return {
    learned: engine.learnedSkills || [],
    quillWorking: countItem(engine.inv, QUILL_CLASS) > 0 && canUseTool(engine.toolState, QUILL_CLASS, 1).ok,
    locked: lockedOut(view.lock),
    // Online, a Book with no site key yet (about to be published), or a copy still waiting for its words: after.
    waiting: (mp(engine) && !view.book.key) || !cleanBookWords(view.held?.tag),
  };
}

function renderReader(engine, view, at = 0) {
  const { book } = view;
  const acc = siteAccount(engine);
  const report = acc && bookReportable(book) ? () => reportBook(engine, book) : null;
  const ctx = view.held ? editCtx(engine, view) : null;
  const leaves = readerLeaves(book, meName(engine)).map((leaf) => {
    if (!ctx || leaf.page < 1) return leaf;
    const verb = pageEditVerb(book, leaf.page - 1, ctx);
    const page = book.pages[leaf.page - 1];
    return verb ? { ...leaf, edit: { ...verb, title: page.title, body: page.body } } : leaf;
  });
  const toggle = book.key && acc?.lockBook ? lockVerb(view.lock) : null;
  openBookReader({
    leaves,
    at,
    key: book.key || '',
    report,
    onClose: view.onClose,
    onLeaf: leafShown(engine, view),
    lock: lockMarkText(view.lock),
    lockAction: toggle ? { label: toggle.label, tooltip: toggle.tooltip, onClick: () => setLock(engine, view, toggle.locked) } : null,
    onEdit: view.held ? (n, title, body) => savePage(engine, view, n - 1, title, body) : null,
  });
}

/**
 * #1545: save page `index` of a Book of your pack, edited in place. A Book the site keeps is changed
 * there first (POST books/{key}/pages/{n}: the site checks the page is yours and the lock) and the copy
 * takes the site's words; one it does not keep (solo) changes on its copy. One Quill use, as Write on.
 * Nothing is made: the same Book, the same pages. true once saved (the reader opens again at that
 * page), else the error.
 */
async function savePage(engine, view, index, title, body) {
  const found = () => findCopy(packBookTags(engine), view.held?.tag);
  let at = found();
  const words = at >= 0 ? cleanBookWords(packBookTags(engine)[at]) : null;
  if (!words) return BOOK_TEXT.editGone;
  const out = editBookPage(words, index, { title, body }, editCtx(engine, { ...view, book: words }));
  if (!out.ok) return out.error;
  let next = out.book;
  if (!out.unchanged && words.key) {
    const site = siteAccount(engine);
    if (!site?.editBookPage) return BOOK_TEXT.editFailed;
    let answer;
    try {
      answer = await site.editBookPage(words.key, index + 1, { title: out.title, body: out.body });
    } catch (err) {
      if (err?.data?.why === 'locked') view.lock = { by: null, mine: false, ...(view.lock || {}), locked: true };
      return err?.data?.text || err?.message || BOOK_TEXT.editFailed;
    }
    if (answer?.status === 'refused') return answer.text || BOOK_TEXT.editFailed;
    const lock = bookLock(answer?.book, myId(engine));
    if (lock) view.lock = lock;
    next = answer?.book ? wordsFromRecord(answer.book, myId(engine), words) : null;
    if (!next) return BOOK_TEXT.editFailed;
    at = found();
    if (at < 0) return BOOK_TEXT.editGone;
  }
  if (!out.unchanged) {
    setCopyTag(engine.toolState, BOOK_CLASS, at, next);
    const wear = useToolCondition(engine.toolState, QUILL_CLASS, out.costs.quillWear);
    engine.pushActivity?.(BOOK_TEXT.edited(next.pages[index]?.title || '', next.title));
    if (wear?.msg) engine.pushActivity?.(wear.msg);
    engine.refreshPack?.();
    engine.updateHud?.();
    engine.save?.();
  }
  view.book = next;
  view.held = { tag: packBookTags(engine)[at] ?? next };
  last = out.unchanged ? `edit:unchanged:${index + 1}` : `edited:${index + 1}`;
  publish(engine);
  renderReader(engine, view, index + 1);
  return true;
}

/** #1545: its binder locks or unlocks a Book the site keeps (POST books/{key}/lock; the site refuses anyone else). */
async function setLock(engine, view, locked) {
  const site = siteAccount(engine);
  const key = view.book.key;
  if (!site?.lockBook || !key) return false;
  let ok = false;
  try {
    const answer = await site.lockBook(key, locked);
    const lock = answer?.status === 'refused' ? null : bookLock(answer?.book, myId(engine));
    if (lock) {
      view.lock = lock;
      ok = true;
      engine.pushActivity?.(lock.locked ? BOOK_TEXT.locked(view.book.title) : BOOK_TEXT.unlocked(view.book.title));
    } else {
      engine.toast?.(answer?.text || BOOK_TEXT.lockFailed, 2800);
    }
  } catch (err) {
    engine.toast?.(err?.data?.text || err?.message || BOOK_TEXT.lockFailed, 2800);
  }
  last = ok ? `${view.lock.locked ? 'locked' : 'unlocked'}:${key}` : `lock:failed:${key}`;
  publish(engine);
  const open = bookReaderAt(key);
  if (open >= 0) renderReader(engine, view, open);
  return ok;
}

function reportBook(engine, book) {
  openBookReport({
    kicker: `${BOOK_TEXT.kicker} · ${book.title}`,
    title: BOOK_TEXT.reportTitle,
    label: BOOK_TEXT.reportLabel,
    hint: BOOK_TEXT.reportHint,
    send: BOOK_TEXT.reportSend,
    onBack: () => readBook(engine, book),
    onSend: async (why) => {
      try {
        const out = await siteAccount(engine).reportHallBook(book.key, why);
        engine.toast?.(out?.status === 'already' ? BOOK_TEXT.reportedAlready : BOOK_TEXT.reported, 2600);
        last = `report:${book.key}`;
        publish(engine);
        return { ok: true };
      } catch (err) {
        return { ok: false, text: err?.message || BOOK_TEXT.reportFailed };
      }
    },
  });
}

// ---------------------------------------------------------------------------
// The Bookcase and the charter wall
// ---------------------------------------------------------------------------

function canUseHall(engine) {
  if (demo) return true;
  if (!mp(engine)) {
    engine.toast?.(HALL_BOOKS_TEXT.solo, 2600);
    return false;
  }
  return true;
}

const newOp = () => {
  const bytes = new Uint8Array(8);
  globalThis.crypto?.getRandomValues?.(bytes);
  if (!bytes.some(Boolean)) for (let i = 0; i < 8; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return `hb-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
};

export async function openBookcase(engine, { note = '' } = {}) {
  const job = pieces?.job;
  if (!job || !canUseHall(engine)) return false;
  let data;
  try {
    data = await siteAccount(engine).hallLibrary(job);
  } catch (err) {
    engine.toast?.(err?.message || HALL_BOOKS_TEXT.failed, 3000);
    last = 'bookcase:failed';
    publish(engine);
    return false;
  }
  const rows = libraryRows(data);
  drawShelf(engine, rows.books);
  const mine = packBooks(engine).filter(Boolean);
  const full = rows.capacity > 0 && rows.books.length >= rows.capacity;
  openBookcaseView({
    title: rows.group.name ? HALL_BOOKS_TEXT.bookcaseOf(rows.group.name) : HALL_BOOKS_TEXT.bookcase,
    rows,
    note,
    shelveEnabled: mine.length > 0 && !full,
    shelveReason: full ? HALL_BOOKS_TEXT.full : mine.length ? '' : HALL_BOOKS_TEXT.shelveNone,
    onRead: (key) => readShelved(engine, key),
    onTake: (key) => takeShelved(engine, key),
    onShelve: () => pickToShelve(engine),
  });
  last = `bookcase:${rows.books.length}`;
  // Hall Monitor (ours, Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 2): features/hall-tour-feature.js.
  engine.query?.('hallTourDid', 'bookcase', { job }, engine);
  publish(engine);
  return true;
}

async function readShelved(engine, key) {
  try {
    const record = await siteAccount(engine).hallBook(key);
    const book = bookFromSite(record, myId(engine));
    if (book) readBook(engine, book, { onClose: null, record });
    // Hall Monitor (ours, Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 2): features/hall-tour-feature.js.
    if (book) engine.query?.('hallTourDid', 'read', { job: pieces?.job }, engine);
  } catch (err) {
    engine.toast?.(err?.message || HALL_BOOKS_TEXT.failed, 3000);
  }
}

async function takeShelved(engine, key) {
  const job = pieces?.job;
  if (!job) return;
  let out;
  try {
    out = await siteAccount(engine).takeHallBook(job, key);
  } catch (err) {
    await openBookcase(engine, { note: err?.data?.text || err?.message || HALL_BOOKS_TEXT.failed });
    return;
  }
  const book = out?.status === 'taken' ? bookFromSite(out.book, myId(engine)) : null;
  if (!book) {
    await openBookcase(engine, { note: out?.text || HALL_BOOKS_TEXT.failed });
    return;
  }
  giveBook(engine, book);
  engine.save?.();
  engine.pushActivity?.(HALL_BOOKS_TEXT.took(asWritten(book.title)));
  last = `took:${key}`;
  await openBookcase(engine, { note: HALL_BOOKS_TEXT.took(book.title) });
}

function pickToShelve(engine) {
  const books = packBooks(engine).map((b, copy) => (b ? { copy, title: b.title, cover: bookCover(b) } : null)).filter(Boolean);
  if (!books.length) return;
  if (books.length === 1) {
    shelve(engine, books[0].copy);
    return;
  }
  openBookPicker({ books, onPick: (copy) => shelve(engine, copy), onClose: () => openBookcase(engine) });
}

async function shelve(engine, copy) {
  const job = pieces?.job;
  const words = packBooks(engine)[copy];
  if (!job || !words) return;
  let out;
  try {
    out = await siteAccount(engine).shelveHallBook(job, { op: newOp(), book: shelvePayload(words) });
  } catch (err) {
    await openBookcase(engine, { note: err?.data?.text || err?.message || HALL_BOOKS_TEXT.failed });
    return;
  }
  if (out?.status !== 'shelved') {
    await openBookcase(engine, { note: out?.text || HALL_BOOKS_TEXT.failed });
    return;
  }
  // The copy that went: the same words (the pack may have moved while the site answered).
  const want = JSON.stringify(words);
  const at = packBooks(engine).findIndex((b) => JSON.stringify(b) === want);
  if (at >= 0) takeBook(engine, at);
  engine.save?.();
  engine.pushActivity?.(HALL_BOOKS_TEXT.shelved(out.book?.title || words.title));
  last = `shelved:${out.book?.key || ''}`;
  // Hall Monitor (ours, Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 2): features/hall-tour-feature.js.
  engine.query?.('hallTourDid', 'shelve', { job }, engine);
  await openBookcase(engine, { note: HALL_BOOKS_TEXT.shelved(out.book?.title || words.title) });
}

export async function openCharter(engine, { note = '' } = {}) {
  const job = pieces?.job;
  if (!job || !canUseHall(engine)) return false;
  let data;
  try {
    data = await siteAccount(engine).hallCharter(job);
  } catch (err) {
    engine.toast?.(err?.message || HALL_BOOKS_TEXT.charterFailed, 3000);
    last = 'charter:failed';
    publish(engine);
    return false;
  }
  showCharter(engine, data, note);
  return true;
}

function showCharter(engine, data, note = '') {
  const rows = charterRows(data);
  openCharterView({
    rows,
    note,
    onTitle: async (memberId, title) => {
      const clean = cleanMemberTitle(title);
      try {
        const next = await siteAccount(engine).setHallTitle(pieces?.job, memberId, clean);
        const member = charterRows(next).members.find((m) => m.id === memberId);
        last = `title:${memberId}`;
        showCharter(engine, next, HALL_BOOKS_TEXT.titleSaved(member?.name || '', member?.title || ''));
      } catch (err) {
        showCharter(engine, data, err?.message || HALL_BOOKS_TEXT.charterFailed);
      }
      publish(engine);
    },
  });
  last = `charter:${rows.members.length}`;
  publish(engine);
}

// ---------------------------------------------------------------------------
// The pieces on the hall's street
// ---------------------------------------------------------------------------

function clearPieces(engine) {
  if (!pieces) return;
  for (const p of [pieces.bookcase, pieces.charter]) {
    if (p.target) engine?.unregister?.(p.target);
    if (p.root && !p.root.destroyed) p.root.destroy({ children: true });
  }
  pieces = null;
  shelfCount = 0;
}

/** The Books drawn on the shelves: `n` of them (as many as fit), lying on the boards; or the Bookcase's Books, each in its own cover (I428). */
function drawShelf(engine, n) {
  const covers = Array.isArray(n) ? n.map((b) => bookCover(b)) : [];
  shelfCount = Array.isArray(n) ? n.length : Math.max(0, Math.floor(Number(n) || 0));
  const shelf = pieces?.bookcase?.shelf;
  const PIXI = engine?.PIXI;
  if (!shelf || shelf.destroyed || !PIXI) return;
  shelf.removeChildren().forEach((c) => c.destroy());
  const h = (SHELF_BOOK_W * BOOK_ART.h) / BOOK_ART.w;
  shelfSpots(shelfCount).forEach((spot, i) => {
    const b = new PIXI.Sprite(textureFromUrl(bookIcon(covers[i])));
    // Scaled, not sized: a sprite sized before its picture loads keeps the wrong size.
    b.scale.set(SHELF_BOOK_W / BOOK_ART.w);
    b.x = spot.x - SHELF_BOOK_W / 2;
    b.y = spot.y - h;
    shelf.addChild(b);
  });
  publish(engine);
}

/**
 * Lane library408: once hall `job`'s Library is built its Annex stands where the Bookcase stood
 * (features/hall-library-feature.js hallBookcaseHidden), and the Bookcase's Books are read in the Library's
 * first bay: the Bookcase is put away (drawn and offered again should that change).
 */
function syncBookcase(engine) {
  const b = pieces?.bookcase;
  if (!b?.root || b.root.destroyed) return;
  const hidden = engine.query?.('hallBookcaseHidden', pieces.job, engine) === true;
  if (hidden && b.root.visible) {
    b.root.visible = false;
    if (b.target) engine.unregister?.(b.target);
    b.target = null;
    last = 'bookcase:annex';
    publish(engine);
  } else if (!hidden && !b.root.visible) {
    b.root.visible = true;
    b.target = engine.register({ featureId: HALL_BOOKS_FEATURE_ID, classId: BOOKCASE_CLASS, label: HALL_BOOKS_TEXT.bookcase, subtitle: HALL_BOOKS_TEXT.bookcaseSub, sprite: b.root, hallPiece: 'bookcase' });
    publish(engine);
  }
}

function charterName(engine, job) {
  return String(hallOwnerOf(engine, job)?.group?.name || '');
}

function spawnPieces(engine, job, street) {
  const { PIXI } = engine;
  if (!PIXI || !engine.entityLayer) return;
  const place = HALL_BOOK_PLACES[job];
  // The places are the street's world px; the game draws and walks in screen space (x - bounds.l, y - bounds.t).
  const dx = -(Number(street?.bounds?.l) || 0);
  const dy = -(Number(street?.bounds?.t) || 0);
  const at = (p) => ({ x: p.x + dx, y: floorYAt(engine.platforms, p.x + dx, p.y + dy) });
  // The Bookcase: Tiny Speck's furniture_bookcase, its foot on the floor, Books on its boards.
  const b = at(place.bookcase);
  const bookcase = new PIXI.Container();
  bookcase.label = 'hall-bookcase';
  // The @3x file draws at its 1x size (js/textures.js reads the resolution from the name).
  const art = new PIXI.Sprite(textureFromUrl(BOOKCASE_ART.url));
  art.x = -BOOKCASE_ART.w / 2;
  art.y = -BOOKCASE_ART.h;
  const shelf = new PIXI.Container();
  shelf.label = 'hall-bookcase-books';
  bookcase.addChild(art, shelf);
  bookcase.x = b.x;
  bookcase.y = b.y;
  bookcase.zIndex = itemZ('furniture_bookcase');
  bookcase._worldHitW = BOOKCASE_ART.w;
  bookcase._worldHitH = BOOKCASE_ART.h;
  // The charter wall: the hall's charter (ours), the group's name on its plate.
  const c = at(place.charter);
  const charter = new PIXI.Container();
  charter.label = 'hall-charter-wall';
  const sign = new PIXI.Sprite(textureFromUrl(CHARTER_ART.url));
  sign.scale.set(CHARTER_ART.scale);
  sign.x = -CHARTER_ART.w / 2;
  sign.y = -CHARTER_ART.h;
  const board = CHARTER_ART.board;
  const plate = new PIXI.Text({ text: '', style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 13, fontWeight: '700', fill: 0x4a2e14, align: 'center', wordWrap: false, wordWrapWidth: board.w - 6, lineHeight: 12, padding: 2 } });
  plate.resolution = 3;
  plate.anchor?.set(0.5, 0.5);
  plate.x = board.x + board.w / 2;
  plate.y = board.y + board.h / 2;
  charter.addChild(sign, plate);
  charter.x = c.x;
  charter.y = c.y;
  charter.zIndex = itemZ('furniture_bookcase');
  charter._worldHitW = CHARTER_ART.w;
  charter._worldHitH = CHARTER_ART.h;
  engine.entityLayer.addChild(bookcase, charter);
  const bookcaseTarget = engine.register({ featureId: HALL_BOOKS_FEATURE_ID, classId: BOOKCASE_CLASS, label: HALL_BOOKS_TEXT.bookcase, subtitle: HALL_BOOKS_TEXT.bookcaseSub, sprite: bookcase, hallPiece: 'bookcase' });
  const charterTarget = engine.register({ featureId: HALL_BOOKS_FEATURE_ID, classId: CHARTER_CLASS, label: HALL_BOOKS_TEXT.charter, subtitle: '', sprite: charter, hallPiece: 'charter' });
  pieces = {
    job,
    bookcase: { root: bookcase, art, shelf, target: bookcaseTarget, x: b.x - dx, y: b.y - dy },
    charter: { root: charter, plate, target: charterTarget, x: c.x - dx, y: c.y - dy, name: null },
  };
  nameCharter(engine);
}

/** The group's name on the charter wall (the hall's owner row can come after the street). */
function nameCharter(engine) {
  const ch = pieces?.charter;
  if (!ch || ch.plate.destroyed) return;
  const name = demo ? demo.groupName : charterName(engine, pieces.job);
  if (name === ch.name) return;
  ch.name = name;
  // The parchment says what it is; its plate carries the group's name.
  const look = charterPlateStyle(name || HALL_BOOKS_TEXT.charter);
  if (ch.plate.style) {
    ch.plate.style.fontSize = look.fontSize;
    ch.plate.style.wordWrap = look.wrap;
  }
  ch.plate.text = name || HALL_BOOKS_TEXT.charter;
  if (ch.target) ch.target.subtitle = name ? HALL_BOOKS_TEXT.charterSub(name) : '';
}

/** On arrival online, the Books on the shelves (drawn from the site's count). */
async function fillShelf(engine, job) {
  const acc = siteAccount(engine);
  if (!acc) return;
  try {
    const data = await acc.hallLibrary(job);
    if (pieces?.job === job) drawShelf(engine, libraryRows(data).books);
  } catch {
    // Not a member, offline: the shelves stay bare until the bookcase is opened.
  }
}

// ---------------------------------------------------------------------------
// QA: a made-up bookcase in this page (solo, hallbooksdemo)
// ---------------------------------------------------------------------------

/** An account-shaped stand-in kept in this page (QA only; tests pass their own through _setAccount). */
export function demoAccount({ groupName = 'Zz Historical Society', me = { id: 1, name: 'You' }, founderId = 2, upgrades = [], officer = false, library = false } = {}) {
  const people = { 1: me, 2: { id: 2, name: 'Mabbie Grendel' }, 3: { id: 3, name: 'Tinker Pot' } };
  let n = 0;
  const key = () => (n += 1).toString(16).padStart(16, '0');
  const books = [
    { key: key(), title: 'A History of Groddle', pages: [{ title: 'Before the Giants', body: 'Nobody remembers. That is the first lesson of history.', author: people[2] }, { title: 'After', body: 'Then there were piggies.', author: people[3] }], shelvedBy: people[2], cover: 'burgundy', pic: 'mountain_lantern' },
    { key: key(), title: 'Field Notes on Moss', pages: [{ title: 'North', body: 'Moss grows on the north side, mostly.', author: people[3] }], shelvedBy: people[3], cover: 'forest' },
  ];
  const log = [{ what: 'shelved', title: 'Field Notes on Moss', who: people[3], at: '2026-12-01T10:00:00Z' }, { what: 'shelved', title: 'A History of Groddle', who: people[2], at: '2026-12-01T09:00:00Z' }];
  const titles = { 2: 'Provost', 3: 'Archivist' };
  const card = (b, withText = false) => ({
    key: b.key,
    title: b.title,
    authors: [...new Map(b.pages.map((p) => [p.author.id, p.author])).values()],
    pages: b.pages.length,
    blurb: String(b.pages.find((p) => String(p?.body || '').trim())?.body || b.pages[0]?.title || '').split(/\r?\n/)[0].trim().slice(0, 120),
    shelvedBy: b.shelvedBy,
    cover: b.cover || 'blue',
    pic: b.pic || '',
    bay: b.bay || 1,
    ...(withText ? { pageTexts: b.pages.map((p) => ({ title: p.title || '', body: p.body || '' })) } : {}),
  });
  // #1545: a record as the site's Book answers it: its pages, its lock and who bound it.
  const full = (b) => ({ ...card(b), pages: b.pages, locked: Boolean(b.locked), boundBy: b.binder || b.shelvedBy || null });
  const refused = (why, text) => Object.assign(new Error(text), { status: 409, data: { status: 'refused', why, text } });
  // Lane library408: the Library's three bays of sixty (the Bookcase's Books are the first), named by officers.
  const bayNames = { 1: '', 2: '', 3: '' };
  const inBay = (bay) => books.filter((b) => !b.out && (b.bay || 1) === bay).length;
  const bays = () => [1, 2, 3].map((bay) => ({ bay, name: bayNames[bay], count: inBay(bay) }));
  const charter = () => ({
    group: { id: 9, name: groupName, founded: '2026-11-20T10:00:00Z', founder: people[founderId] },
    builtAt: '2026-11-26T12:30:00Z',
    upgrades: upgrades.map((u) => ({ ...u })),
    members: [people[2], people[1], people[3]].map((p) => ({ id: p.id, name: p.name, role: p.id === founderId ? 'admin' : 'member', title: titles[p.id] || '', books: books.filter((b) => b.pages.some((pg) => pg.author.id === p.id)).map((b) => ({ key: b.key, title: b.title })) })),
    admin: true,
  });
  return {
    groupName,
    me,
    async hallLibrary(_job, opts = {}) {
      const withText = Boolean(opts?.catalog);
      return { group: { id: 9, name: groupName }, admin: false, officer, capacity: 60, books: books.filter((b) => !b.out).map((b) => card(b, withText)), log, bays: bays() };
    },
    async nameHallBay(_job, bay, name = '') {
      if (!officer) throw Object.assign(new Error("Only the group's administrator and officers can name the bays."), { status: 403 });
      bayNames[bay] = String(name || '').trim().slice(0, 24);
      return { bays: bays() };
    },
    /** QA: fill bay `bay` with `n` made-up Books (screenshots of full shelves). */
    _fill(bay, n, covers = ['burgundy', 'forest', 'navy', 'ochre', 'plum', 'teal', 'cream', 'chestnut', 'blue']) {
      for (let i = 0; i < n && inBay(bay) < 60; i += 1) books.push({ key: key(), title: `Volume ${books.length + 1}`, pages: [{ title: 'One', body: 'Once upon a time.', author: people[(i % 3) + 1] }], shelvedBy: people[(i % 3) + 1], cover: covers[i % covers.length], bay });
    },
    async hallBook(k) {
      const b = books.find((x) => x.key === k);
      if (!b) throw Object.assign(new Error('That book is not in any bookcase.'), { status: 404 });
      return full(b);
    },
    /** #1545 (Books.php): GET books/{key}, POST books, POST books/{key}/lock, POST books/{key}/pages/{n}. */
    async book(k) {
      const b = books.find((x) => x.key === k);
      if (!b) throw Object.assign(new Error('That book is no more.'), { status: 404 });
      return full(b);
    },
    async publishBook({ book }) {
      const pages = book.pages.map((p) => ({ title: p.title, body: p.body, author: p.author && people[p.author] ? people[p.author] : me }));
      const b = { key: key(), title: book.title || pages[0].title, pages, shelvedBy: me, binder: me, cover: book.cover || 'blue', pic: book.pic || '', out: true };
      books.push(b);
      return { status: 'published', book: full(b) };
    },
    async lockBook(k, locked) {
      const b = books.find((x) => x.key === k);
      if (!b) throw Object.assign(new Error('That book is no more.'), { status: 404 });
      if ((b.binder || b.shelvedBy)?.id !== me.id) throw refused('not-binder', 'Only the one who bound this book can lock it.');
      b.locked = Boolean(locked);
      return { status: b.locked ? 'locked' : 'unlocked', book: full(b) };
    },
    async editBookPage(k, n, { title = '', body = '' } = {}) {
      const b = books.find((x) => x.key === k);
      if (!b) throw Object.assign(new Error('That book is no more.'), { status: 404 });
      if (b.locked && (b.binder || b.shelvedBy)?.id !== me.id) throw refused('locked', BOOK_TEXT.lockedNo);
      const page = b.pages[n - 1];
      if (!page || page.author?.id !== me.id) throw refused('not-yours', BOOK_TEXT.editNotYours);
      Object.assign(page, { title, body });
      return { status: 'edited', book: full(b) };
    },
    async takeHallBook(_job, k) {
      const b = books.find((x) => x.key === k && !x.out);
      if (!b) return { status: 'refused', why: 'gone', text: HALL_BOOKS_TEXT.gone };
      b.out = true;
      log.unshift({ what: 'took', title: b.title, who: me });
      return { status: 'taken', book: full(b) };
    },
    async shelveHallBook(_job, { book, bay = 0 }) {
      const into = bay || 1;
      if (bay > 1 && !library) return { status: 'refused', why: 'library', text: 'This hall has no Library yet, so its books go in the Bookcase.' };
      if (inBay(into) >= 60) return { status: 'refused', why: 'full', text: bay ? 'That bay is full. Shelve it in another bay, or take a book out first.' : HALL_BOOKS_TEXT.full };
      const pages = book.pages.map((p) => ({ title: p.title, body: p.body, author: p.author && people[p.author] ? people[p.author] : me, ...(Object.hasOwn(p, 'copier') ? { copier: me } : {}) }));
      const b = { key: book.key && books.some((x) => x.key === book.key) ? book.key : key(), title: book.title || pages[0].title, pages, shelvedBy: me, cover: book.cover || 'blue', pic: book.pic || '', bay: into };
      const at = books.findIndex((x) => x.key === b.key);
      if (at >= 0) Object.assign(books[at], { out: false, cover: b.cover, pic: b.pic, bay: into });
      else books.unshift(b);
      log.unshift({ what: 'shelved', title: b.title, who: me });
      return { status: 'shelved', book: { ...card(b), pages: b.pages } };
    },
    async reportHallBook() {
      return { status: 'reported', ticket: 1 };
    },
    async unbindHallBook(k) {
      const at = books.findIndex((x) => x.key === k);
      if (at < 0) return { status: 'ended' };
      if (books[at].locked && (books[at].binder || books[at].shelvedBy)?.id !== me.id) return { status: 'refused', why: 'locked', text: BOOK_TEXT.lockedNo };
      if (!books[at].out) return { status: 'refused', why: 'kept', text: 'That book is not out with you.' };
      books.splice(at, 1);
      return { status: 'ended' };
    },
    /** QA (#1545): another of its pretend players bound this Book (its pages stay their writers'), and their lock. */
    _rebind(k, id) {
      const b = books.find((x) => x.key === k);
      if (!b || !people[id]) return null;
      b.binder = people[id];
      return people[id];
    },
    _lock(k, locked = true) {
      const b = books.find((x) => x.key === k);
      if (b) b.locked = locked;
    },
    /** Tests: whether the QA account still keeps a record of this key. */
    _has(k) {
      return books.some((x) => x.key === k);
    },
    async hallCharter() {
      return charter();
    },
    async setHallTitle(_job, id, title) {
      if (title) titles[id] = title;
      else delete titles[id];
      return charter();
    },
  };
}

/** The hall demo's account (js/hall-demo.js): you founded its group; its finished upgrades on the wall. */
function hallDemoAccount() {
  const hall = hallDemo();
  const level = hallDemoLevel(hall.stage);
  const upgrades = [{ id: 'garden', label: 'Community Garden', at: '2026-12-02T15:00:00Z' }, { id: 'mining', label: 'Mining Area', at: '2026-12-04T18:00:00Z' }].slice(0, level);
  if (hall.library === 'built') upgrades.push({ id: 'library', label: 'Library', at: '2026-12-10T12:00:00Z' });
  const a = demoAccount({ groupName: HALL_DEMO_GROUP.name, founderId: hall.role === 'admin' ? 1 : 2, upgrades, officer: hall.role === 'admin' || hall.role === 'officer', library: hall.library === 'built' });
  // A Library well read: its first bay nearly full, its second begun.
  if (hall.library === 'built') {
    a._fill(1, 44);
    a._fill(2, 17);
  }
  return a;
}

function demoStart(engine) {
  const mode = engine.param?.('hallbooksdemo');
  if (!pieces || demo) return;
  const hall = engine.mode !== 'multiplayer' ? hallDemo() : null;
  if (!mode && !hall) return;
  demo = hall ? hallDemoAccount() : demoAccount();
  nameCharter(engine);
  drawShelf(engine, [{ cover: 'burgundy' }, { cover: 'forest' }]);
  const auto = engine.param?.('hallbooksautoplay');
  if (!auto) return;
  // Each mode opens one window; its step holds when the window says it opened (`last`).
  const opened = { bookcase: /^bookcase:\d/, charter: /^charter:\d/, read: /^read:/, bind: /^bind$/ };
  if (!opened[auto]) return;
  const log = autoplayLog([auto]);
  setTimeout(async () => {
    if (auto === 'bookcase') await openBookcase(engine);
    else if (auto === 'charter') await openCharter(engine);
    else if (auto === 'read') await readShelved(engine, '0000000000000001');
    else openBind(engine);
    log.step(auto, opened[auto].test(last));
    engine.setData?.('hallBooksAutoplay', log.finish(auto));
  }, 600);
}

// ---------------------------------------------------------------------------
// QA: book craft in solo (bookcraftdemo, lane bookcraft I428-I430)
// ---------------------------------------------------------------------------

/**
 * ?bookcraftdemo=1 (solo, once a page): Penpersonship, a Quill, Paper (&bookcraftpaper=<n>, default 8)
 * and three written notes in the pack (two of yours, one with a typo, and one Zz Di wrote);
 * bookcraftdemo=paper gives the Paper and the Quill and no notes, to write them on Paper first.
 * &bookcraftautoplay=bind|read|copy|unbind|cover then does that step on the first Book (bind: opens
 * the Bind window). Canvas data hallBooksLast says what was done.
 * #1545: bookcraftautoplay=edit binds the two notes of yours and opens the first page's Edit in place;
 * bookcraftdemo=locked binds them, keeps them at a pretend site (this page's demoAccount) and locks the
 * Book as its binder (its cover, with the lock mark and Unlock); bookcraftdemo=lockedby gives the Book
 * as another player bound and locked it (its first page: the lock mark naming them, Edit off).
 */
let craftDemo = false;
function bookCraftDemo(engine) {
  const mode = engine.param?.('bookcraftdemo');
  if (craftDemo || !mode || mp(engine)) return;
  craftDemo = true;
  setTimeout(() => {
    if (!(engine.learnedSkills || []).includes(PENMANSHIP_SKILL)) engine.grantSkill?.(PENMANSHIP_SKILL);
    if (countItem(engine.inv, QUILL_CLASS) < 1) addItem(engine.inv, QUILL_CLASS, 1);
    addItem(engine.inv, PAPER_CLASS, Math.max(0, Math.min(250, Math.floor(Number(engine.param?.('bookcraftpaper') ?? 8)) || 0)));
    if (mode !== 'paper') {
      giveCarriedNote(engine, { title: 'Roots', body: 'Roots go down, into the dark, where the Rubes keep their secrets.', lastEditor: 'player', lastEdited: Math.floor(Date.now() / 1000) });
      giveCarriedNote(engine, { title: 'Moss', body: 'Moss grows on the north side, mostly.', lastEditor: 'player:943', authorName: 'Zz Di' });
      giveCarriedNote(engine, { title: 'Leaves', body: 'Leaves go up, mostyl, toward the light.', lastEditor: 'player', lastEdited: Math.floor(Date.now() / 1000) });
    }
    engine.refreshPack?.();
    engine.updateHud?.();
    last = 'bookcraft:ready';
    publish(engine);
    if (mode === 'locked' || mode === 'lockedby') {
      lockDemo(engine, mode);
      return;
    }
    const auto = engine.param?.('bookcraftautoplay');
    if (!auto) return;
    setTimeout(() => {
      if (auto === 'bind') openBind(engine);
      else if (auto === 'read') readBook(engine, packBooks(engine)[0]);
      else if (auto === 'copy') copyHeldBook(engine, 0);
      else if (auto === 'unbind') unbindHeldBook(engine, 0);
      else if (auto === 'cover') recolourHeldBook(engine, 0);
      else if (auto === 'edit') editDemo(engine);
    }, 400);
  }, 300);
}

/** QA (#1545): bind the notes of yours and open the first page's Edit in place. */
function editDemo(engine) {
  const mine = bindableNotes(engine).filter((n) => n.lastEditor === 'player');
  const out = bindBook(mine, 'Groddle Botany', { cover: 'forest' });
  if (!out.ok) return;
  for (const n of mine) takeCarriedNote(engine, n.id);
  giveBook(engine, out.book);
  const at = countItem(engine.inv, BOOK_CLASS) - 1;
  readBook(engine, packBooks(engine)[at], { at: 1, held: { tag: packBookTags(engine)[at] } });
  setTimeout(() => {
    const b = typeof document !== 'undefined' ? document.querySelector?.('[data-book-edit]') : null;
    b?.click?.();
    last = b ? 'edit:open' : 'edit:none';
    publish(engine);
  }, 200);
}

/** QA (#1545): a Book a pretend site keeps, locked by you (locked) or by another player (lockedby), read on its cover. */
async function lockDemo(engine, mode) {
  demo = demoAccount();
  const mine = bindableNotes(engine).filter((n) => n.lastEditor === 'player');
  const out = bindBook(mine, 'Groddle Botany', { cover: 'forest' });
  if (!out.ok) return;
  for (const n of mine) takeCarriedNote(engine, n.id);
  const record = (await demo.publishBook({ book: shelvePayload(out.book) })).book;
  if (mode === 'lockedby') {
    const other = demo._rebind(record.key, 2);
    record.boundBy = other;
  }
  await (mode === 'lockedby' ? demo._lock(record.key) : demo.lockBook(record.key, true));
  giveBook(engine, wordsFromRecord(await demo.book(record.key), myId(engine), out.book));
  engine.refreshPack?.();
  const at = countItem(engine.inv, BOOK_CLASS) - 1;
  readBook(engine, packBooks(engine)[at], { at: mode === 'lockedby' ? 1 : 0, held: { tag: packBookTags(engine)[at] } });
}

// ---------------------------------------------------------------------------

export const hallBooksFeature = {
  id: HALL_BOOKS_FEATURE_ID,

  onStreetEnter(street, engine) {
    engineRef = engine;
    ensureItems();
    clearPieces(engine);
    const job = hallBooksJob(street?.tsid);
    if (job && !engine.transientInstance?.()) {
      spawnPieces(engine, job, street);
      demoStart(engine);
      if (!demo && mp(engine)) fillShelf(engine, job);
    }
    bookCraftDemo(engine);
    publish(engine);
  },

  onStreetClear(engine) {
    clearPieces(engine);
    publish(engine);
  },

  onTick(_dtMs, _now, engine) {
    if (engine) engineRef = engine;
    tendBookTravel(engine);
    if (pieces) {
      nameCharter(engine);
      syncBookcase(engine);
    }
  },

  /** Lane library408 (features/hall-library-feature.js): the account the Library's bays read and shelve through. */
  hallBooksAccount(engine) {
    return siteAccount(engine);
  },

  verbsFor(target) {
    if (target?.featureId !== HALL_BOOKS_FEATURE_ID) return null;
    if (target.hallPiece === 'bookcase') return [{ id: 'browse', label: HALL_BOOKS_TEXT.browse, tooltip: HALL_BOOKS_TEXT.bookcaseSub, enabled: true, durationMs: 0 }];
    if (target.hallPiece === 'charter') return [{ id: 'read_charter', label: HALL_BOOKS_TEXT.read, tooltip: HALL_BOOKS_TEXT.charter, enabled: true, durationMs: 0 }];
    return null;
  },

  runVerb(target, verbId, engine) {
    if (target?.featureId !== HALL_BOOKS_FEATURE_ID) return false;
    if (verbId === 'browse') openBookcase(engine);
    else if (verbId === 'read_charter') openCharter(engine);
    return true;
  },

  packVerbs(classTsid, engine, opts = {}) {
    if (classTsid === NOTE_CLASS) {
      const any = bindableNotes(engine).length > 0;
      return [{ id: 'bind_book', label: BOOK_TEXT.bindVerb, tooltip: BOOK_TEXT.bindTip, enabled: any, reason: any ? '' : BOOK_TEXT.bindNone }];
    }
    if (classTsid === BOOK_CLASS) {
      const { words, tag } = heldBook(engine, opts.copy);
      const copy = copyBookVerb(words, copyCtx(engine, words));
      const unbind = unbindBookVerb(words, unbindCtx(engine)(words));
      // A Book that came as its key alone reads once its words come from the site (tendBookTravel).
      const readable = Boolean(words) || (mp(engine) && bookAwaitsWords(tag));
      return [
        { id: 'read_book', label: BOOK_TEXT.readVerb, tooltip: BOOK_TEXT.readTip, enabled: readable, reason: readable ? '' : 'It is blank :(', primary: readable },
        { id: copy.id, label: copy.label, tooltip: copy.tooltip, enabled: copy.enabled, reason: copy.reason },
        { id: unbind.id, label: unbind.label, tooltip: unbind.tooltip, enabled: unbind.enabled, reason: unbind.reason },
        { id: 'book_cover', label: BOOK_TEXT.coverVerb, tooltip: BOOK_TEXT.coverTip, enabled: Boolean(words), reason: words ? '' : 'It is blank :(' },
      ];
    }
    return [];
  },

  runPackVerb(classTsid, verbId, engine, opts = {}) {
    if (classTsid === NOTE_CLASS && verbId === 'bind_book') {
      openBind(engine);
      return true;
    }
    if (classTsid === BOOK_CLASS && verbId === 'read_book') {
      const { words, tag } = heldBook(engine, opts.copy);
      if (words) readBook(engine, words, { held: { tag } });
      else bookToRead(engine, tag).then(({ words: w, record }) => (w ? readBook(engine, w, { held: { tag }, record }) : engine.toast?.(BOOK_TEXT.unreadable, 2400)));
      return true;
    }
    if (classTsid === BOOK_CLASS && verbId === 'copy_book') {
      copyHeldBook(engine, opts.copy);
      return true;
    }
    if (classTsid === BOOK_CLASS && verbId === 'unbind_book') {
      unbindHeldBook(engine, opts.copy);
      return true;
    }
    if (classTsid === BOOK_CLASS && verbId === 'book_cover') {
      recolourHeldBook(engine, opts.copy);
      return true;
    }
    return false;
  },

  /** A Book goes by its title, in the pack and on the ground (as a note does). */
  itemDisplayName(classTsid, copy = null, engine = null, tag = undefined) {
    if (classTsid !== BOOK_CLASS) return null;
    let book = null;
    if (tag !== undefined) book = cleanBookWords(tag);
    else {
      const eng = engine || engineRef;
      if (!eng?.toolState) return null;
      book = packBooks(eng)[Math.max(0, copyForVerb(eng.toolState, BOOK_CLASS, copy))] || null;
    }
    return book?.title ? { label: book.title, kind: 'Book', one: true, wrap: true } : null;
  },

  /**
   * A Book lying on the ground reads there too: your own, one on shared ground, one the owner set on a
   * shelf of the home you visit (Austin 2026-12-12; those come as a key, their words read from the site).
   */
  decorateVerbs(target, verbs, engine) {
    if (!Array.isArray(verbs) || target?.classId !== 'dropped_item' || target.state?.classTsid !== BOOK_CLASS) return null;
    const tag = groundBook(target, engine);
    const ok = Boolean(cleanBookWords(tag)) || bookAwaitsWords(tag);
    return [...verbs, { id: BOOK_READ_GROUND, label: 'read', tooltip: BOOK_TEXT.readTip, enabled: ok, reason: ok ? '' : 'It is blank :(', sort: 14, energy: 0, durationMs: 0 }];
  },

  runVerbOverride(target, verbId, engine) {
    if (verbId !== BOOK_READ_GROUND || target?.state?.classTsid !== BOOK_CLASS) return null;
    const tag = groundBook(target, engine);
    const words = cleanBookWords(tag);
    if (words) readBook(engine, words);
    else bookToRead(engine, tag).then(({ words: w, record }) => (w ? readBook(engine, w, { record }) : engine.toast?.(BOOK_TEXT.unreadable, 2400)));
    return true;
  },

  restore(_slice, engine) {
    engineRef = engine;
    ensureItems();
  },

  /** Tests: one step of a Book's travel now (js/book-travel.js), and what it did. */
  _tendBookTravel(engine, now) {
    tendBookTravel(engine, now);
  },
  _travel() {
    return { busy: travel.busy, last, wait: bookWaitLine() };
  },

  /** Tests: the site account (a fake), the pieces and the state. */
  _setAccount(a) {
    account = a;
  },
  _state() {
    return { job: pieces?.job || '', shelf: shelfCount, last, bookcase: pieces ? { x: pieces.bookcase.x, y: pieces.bookcase.y, shown: pieces.bookcase.root?.visible !== false, target: Boolean(pieces.bookcase.target) } : null, charter: pieces ? { x: pieces.charter.x, y: pieces.charter.y, name: pieces.charter.name } : null };
  },
  _reset() {
    account = null;
    travel.busy = false;
    travel.at = 0;
    travel.later.clear();
    pieces = null;
    shelfCount = 0;
    last = '';
    demo = null;
    craftDemo = false;
    closeBookView({ silent: true });
  },
};

/** A Book on the ground's words as kept: your own ground's row, else the stack's own (shared, or a visited home's shelf). */
function groundBook(target, engine) {
  const id = target.state?.id || target.worldItemId;
  const record = ownGroundRows(engine, engine?.dropTsid).find((r) => r.id === id && r.classTsid === BOOK_CLASS);
  if (record && Array.isArray(record.tags)) return record.tags[0] ?? null;
  return Array.isArray(target.state?.tags) ? target.state.tags[0] ?? null : null;
}

// Keep the catalog row's words even when ITEM_CATALOG was rebuilt before this module ran.
if (!ITEM_CATALOG[BOOK_CLASS]) ensureItems();
