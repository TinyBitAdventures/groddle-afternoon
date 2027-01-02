/**
 * Book craft (lane bookcraft, Austin's ruling 2026-12-11 on reports #1182 and #1183; ideas I428, I429,
 * I430; inventions hall-books and made-sprites book_cover_*):
 *
 * - I430 (#1183 "I have written a WHOLE BOOK and found a typo"): Unbind on a Book you hold gives back
 *   its pages as notes in page order, each with its own title, words and writer; refused before
 *   anything is taken when the pack has no room for them.
 * - I429 (#1182 "copy whole books"): Copy on a Book makes a new Book with the same pages and cover, one
 *   Paper and one Quill use a page, by Copy on a note's rule (I202); refused whole, before anything is
 *   taken, without Penpersonship, a working Quill, enough Paper or room in the pack.
 * - I428 (#1182 "change the colors of the book covers"): nine cover colours (Tiny Speck's blue book and
 *   eight repainted from it by tools/book-art/build.mjs), picked when binding and changed on a Book you
 *   hold, kept on the copy and by the site, and drawn wherever a Book is drawn.
 *
 * Run: node --test tests/books-craft-1182-1183.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BOOK_CLASS, BOOK_COVERS, BOOK_COVER_LABELS, BOOK_TEXT, bindBook, bookCover, bookFromSite, bookIcon, copyBook, copyBookVerb, copyIcon, notesFromBook, shelvePayload, unbindBookVerb } from '../public/js/books.js?v=730647c1';
import { BOOK_COVER_DEFAULT, cleanCopyTagOf } from '../public/js/copy-tags.js?v=d8bf1c61';
import { NOTE_TEXT, copyNote, noteWriteVerb, normalizeNote } from '../public/js/street-furniture.js?v=a86fa6fa';
import { bindToolInventory, copyTags, createToolConditionState, getToolCondition, normalizeToolConditionState, setCopyTag } from '../public/js/tools.js?v=ea13537f';
import { addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { wholeStack } from '../public/js/whole-stack.js?v=63caa1fd';
import { libraryRows } from '../public/js/group-hall-books.js?v=1b98dea7';
import { hiresIconUrl } from '../public/js/icon-hires.js?v=06107dec';
import { carriedNoteList, giveCarriedNote, streetFurnitureFeature } from '../public/js/features/street-furniture-feature.js?v=e43f4e2f';
import { demoAccount, hallBooksFeature as feature, packBooks } from '../public/js/features/hall-books-feature.js?v=966814c5';
import { COVER_COLOURS, COVER_KEY, OUT, coverWeight, rgbToOklab } from '../tools/book-art/build.mjs';
import { imageSize } from '../tools/image-size.mjs';
import { FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');

const ME = 'player';
const note = (title, body, lastEditor = ME, extra = {}) => ({ title, body, lastEditor, lastEdited: 1700000000, ...extra });

// —— A small DOM (as tests/hall-books.test.js): FakeEl with parents, so the windows mount and close ——
class El extends FakeEl {
  appendChild(kid) {
    if (kid && typeof kid === 'object') kid.parentElement = this;
    this.children.push(kid);
    return kid;
  }
  prepend(kid) {
    if (kid && typeof kid === 'object') kid.parentElement = this;
    this.children.unshift(kid);
    return kid;
  }
  removeChild(kid) {
    this.children = this.children.filter((c) => c !== kid);
    if (kid) kid.parentElement = null;
    return kid;
  }
  set innerHTML(_v) {
    this.children = [];
  }
  get innerHTML() {
    return '';
  }
}
let body = null;
globalThis.PIXI = fakePixi;
function dom() {
  body = new El('body');
  const head = new El('head');
  globalThis.document = {
    baseURI: 'https://groddle.localhost/play/',
    createElement: (t) => new El(t),
    head,
    body,
    getElementById: (id) => head.all().concat(body.all()).find((e) => e.attrs?.id === id) || null,
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
}
const all = () => body.all();
const byAttr = (k, v) => all().find((e) => e.attrs?.[k] === v);

/**
 * A pack: `slots` free slots for anything (bags-feature packRoom, judged on the pack as it will be:
 * every stack takes a slot, as Notes and Books do, one to a stack; Paper 250 to a stack).
 */
function engineFor({ slots = 16, learned = ['penmanship_1'], quill = true, paper = 0 } = {}) {
  const inv = {};
  const toolState = createToolConditionState();
  bindToolInventory(toolState, inv);
  if (quill) addItem(inv, 'quill', 1);
  if (paper) addItem(inv, 'paper', paper);
  const log = [];
  const used = (v) => Object.entries(v).reduce((n, [cls, c]) => n + (c > 0 ? (cls === 'paper' ? Math.ceil(c / 250) : c) : 0), 0);
  return {
    mode: 'solo',
    inv,
    toolState,
    learnedSkills: learned,
    log,
    refreshPack: () => {},
    toast: (t) => log.push(`toast:${t}`),
    pushActivity: (t) => log.push(t),
    setData: () => {},
    save: () => log.push('saved'),
    updateHud: () => {},
    playSound: () => {},
    param: () => null,
    query: (hook, cls, count, ctx) => {
      if (hook !== 'packRoom') return null;
      const free = Math.max(0, slots - used(ctx?.inv || inv));
      return Math.min(count, free);
    },
  };
}

/** Bind these notes into a Book in the pack through the window (with a cover colour picked there). */
function bindInPack(engine, notes, title, cover = null) {
  dom();
  const before = new Set(carriedNoteList(engine).map((n) => n.id));
  for (const n of notes) giveCarriedNote(engine, n);
  feature.runPackVerb('note', 'bind_book', engine);
  // The new notes, in the order given (the window lists the newest first).
  const ids = carriedNoteList(engine).map((n) => n.id).filter((id) => !before.has(id));
  for (const id of ids) all().find((e) => e.attrs?.['data-note'] === id).fire('click');
  const t = byAttr('id', 'book-bind-title');
  t.value = title;
  t.fire('input');
  if (cover) byAttr('data-book-cover', cover).fire('click');
  all().find((e) => e.tagName === 'FORM').fire('submit');
  return packBooks(engine).at(-1);
}

afterEach(() => {
  feature._reset();
  streetFurnitureFeature.restore({});
});

const THREE = () => [
  note('Roots', 'Roots go down.'),
  note('Moss', 'Moss grows north.', 'player:943', { authorName: 'Zz Di' }),
  note('Leaves', 'Leaves go up, mostyl.'),
];

describe('I430: Unbind gives the pages back as notes (#1183)', () => {
  it('in page order, each with its own title, words and writer, as before binding', () => {
    const { book } = bindBook(THREE(), 'Groddle Botany', { cover: 'plum' });
    const notes = notesFromBook(book);
    assert.deepEqual(notes, [
      { title: 'Roots', body: 'Roots go down.', lastEditor: 'player' },
      { title: 'Moss', body: 'Moss grows north.', lastEditor: 'player:943', authorName: 'Zz Di' },
      { title: 'Leaves', body: 'Leaves go up, mostyl.', lastEditor: 'player' },
    ]);
    // A page nobody signed comes back as a note nobody wrote.
    const street = bindBook([{ initialTitle: 'Lost', initialText: 'My piggy?', lastEditor: '' }], 'Lost').book;
    assert.deepEqual(notesFromBook(street), [{ title: 'Lost', body: 'My piggy?' }]);
    for (const n of notes) assert.equal(Object.hasOwn(n, 'cover'), false, 'a note has no cover colour');
  });

  it('from the pack: the Book goes, the notes arrive after the others; only your own pages can be written on again', () => {
    const engine = engineFor();
    giveCarriedNote(engine, note('Shopping', 'Eggs.'));
    bindInPack(engine, THREE(), 'Groddle Botany', 'navy');
    assert.equal(countItem(engine.inv, BOOK_CLASS), 1);
    assert.equal(carriedNoteList(engine).length, 1, 'the note not picked stays');
    const verbs = feature.packVerbs(BOOK_CLASS, engine);
    assert.deepEqual(verbs.map((v) => v.label), ['Read', 'Copy', 'Unbind', 'Cover']);
    const unbind = verbs.find((v) => v.id === 'unbind_book');
    assert.deepEqual([unbind.enabled, unbind.reason], [true, '']);
    assert.equal(feature.runPackVerb(BOOK_CLASS, 'unbind_book', engine), true);
    assert.equal(countItem(engine.inv, BOOK_CLASS), 0, 'the Book is gone');
    const notes = carriedNoteList(engine);
    assert.deepEqual(notes.map((n) => n.title), ['Shopping', 'Roots', 'Moss', 'Leaves'], 'in page order, after the note already held');
    assert.deepEqual(notes.slice(1).map((n) => [n.lastEditor, n.authorName || '']), [['player', ''], ['player:943', 'Zz Di'], ['player', '']]);
    assert.equal(countItem(engine.inv, 'note'), 4);
    assert.ok(engine.log.includes('You unbound Groddle Botany: its 3 pages are notes in your pack again.'));
    // Note's own rules decide who may change a note (items/note.js write_on; js/street-furniture.js noteWriteVerb).
    const ctx = { learned: ['penmanship_1'], quillWorking: true, playerId: ME };
    assert.equal(noteWriteVerb(normalizeNote(notes[3]), ctx)?.enabled, true, 'my page with the typo: Write on');
    assert.equal(noteWriteVerb(normalizeNote(notes[2]), ctx), null, 'Di\'s page: not mine to write on');
  });

  it('fix the typo and bind again: the new Book has the corrected page, the writers as they were', () => {
    const engine = engineFor();
    bindInPack(engine, THREE(), 'Groddle Botany');
    feature.runPackVerb(BOOK_CLASS, 'unbind_book', engine);
    // As Write on saves a pack note: its copy keeps the new words.
    const at = carriedNoteList(engine).findIndex((n) => n.title === 'Leaves');
    assert.ok(at >= 0);
    setCopyTag(engine.toolState, 'note', at, { ...carriedNoteList(engine)[at], body: 'Leaves go up, mostly.' });
    dom();
    feature.runPackVerb('note', 'bind_book', engine);
    for (const n of all().filter((e) => e.attrs?.['data-note'])) n.fire('click');
    all().find((e) => e.tagName === 'FORM').fire('submit');
    const [again] = packBooks(engine);
    assert.deepEqual(again.pages.map((p) => [p.title, p.body, p.by]), [['Roots', 'Roots go down.', 'player'], ['Moss', 'Moss grows north.', 'player:943'], ['Leaves', 'Leaves go up, mostly.', 'player']]);
  });

  it('refused, before anything is taken, when the pack has no room for the pages', () => {
    const engine = engineFor({ slots: 4 });
    bindInPack(engine, THREE(), 'Groddle Botany');
    // The quill and the Book take 2 of 4 slots; three notes need three once the Book is gone: one short.
    addItem(engine.inv, 'apple', 1);
    const unbind = feature.packVerbs(BOOK_CLASS, engine).find((v) => v.id === 'unbind_book');
    assert.deepEqual([unbind.enabled, unbind.reason], [false, NOTE_TEXT.bagFull]);
    assert.equal(feature.runPackVerb(BOOK_CLASS, 'unbind_book', engine), true);
    assert.ok(engine.log.includes(`toast:${NOTE_TEXT.bagFull}`));
    assert.equal(countItem(engine.inv, BOOK_CLASS), 1, 'the Book stays');
    assert.equal(carriedNoteList(engine).length, 0, 'no note came out');
    assert.equal(packBooks(engine)[0].pages.length, 3, 'with every page');
    // The Book's own slot counts: exactly enough room unbinds.
    const fits = engineFor({ slots: 4 });
    bindInPack(fits, THREE(), 'Groddle Botany');
    assert.equal(feature.packVerbs(BOOK_CLASS, fits).find((v) => v.id === 'unbind_book').enabled, true);
    assert.deepEqual(unbindBookVerb(null), { id: 'unbind_book', label: 'Unbind', tooltip: BOOK_TEXT.unbindTip, enabled: false, reason: NOTE_TEXT.blank });
  });
});

describe('I429: Copy a whole Book, a sheet of Paper and a Quill use a page (#1182, by I202\'s rule)', () => {
  const book = () => bindBook(THREE(), 'Groddle Botany', { cover: 'forest' }).book;
  const ok = { learned: ['penmanship_1'], quillWorking: true, paper: 3, packFull: false };

  it('asks what Copy on a note asks, in its words, and a sheet for every page', () => {
    assert.equal(copyBookVerb(book(), { ...ok, learned: [] }).reason, NOTE_TEXT.paperNeedPenmanship);
    assert.equal(copyBookVerb(book(), { ...ok, quillWorking: false }).reason, NOTE_TEXT.needQuill);
    assert.equal(copyBookVerb(book(), { ...ok, paper: 2 }).reason, 'You need 3 sheets of Paper to copy this book.', 'a Book longer than the Paper carried is refused whole');
    assert.equal(copyBookVerb(bindBook([note('One', 'x')], 'One').book, { ...ok, paper: 0 }).reason, NOTE_TEXT.copyNeedPaper, 'one page: Copy on a note\'s own line');
    assert.equal(copyBookVerb(book(), { ...ok, packFull: true }).reason, NOTE_TEXT.bagFull);
    assert.deepEqual([copyBookVerb(book(), ok).enabled, copyBookVerb(book(), ok).pages], [true, 3]);
  });

  it('the copy: same title, pages, writers and cover, a new Book (no site key); costs a Paper and a Quill use a page', () => {
    const kept = { ...book(), key: '00000000000000a1' };
    const out = copyBook(kept, ok, { now: 1800000000000 });
    assert.equal(out.ok, true);
    assert.deepEqual(out.costs, { paper: 3, quillWear: 3 });
    assert.deepEqual(out.book.pages.map(({ copiedBy, ...p }) => p), kept.pages, 'the same pages and writers');
    assert.deepEqual(out.book.pages.map((p) => p.copiedBy), ['player', 'player', 'player'], 'each page marked copied by you, as Copy on a note marks its copy (callfixes)');
    assert.deepEqual([out.book.title, out.book.cover, out.book.key, out.book.boundAt], ['Groddle Botany', 'forest', undefined, 1800000000000]);
  });

  it('from the pack: takes the Paper and the Quill wear, the original stays; refused before anything is taken', () => {
    const engine = engineFor({ paper: 2 });
    bindInPack(engine, THREE(), 'Groddle Botany', 'ochre');
    const quillBefore = getToolCondition(engine.toolState, 'quill').remaining;
    // Two sheets for three pages: refused, nothing taken.
    let copy = feature.packVerbs(BOOK_CLASS, engine).find((v) => v.id === 'copy_book');
    assert.deepEqual([copy.enabled, copy.reason], [false, 'You need 3 sheets of Paper to copy this book.']);
    feature.runPackVerb(BOOK_CLASS, 'copy_book', engine);
    assert.deepEqual([countItem(engine.inv, 'paper'), countItem(engine.inv, BOOK_CLASS), getToolCondition(engine.toolState, 'quill').remaining], [2, 1, quillBefore]);
    // A third sheet: copied.
    addItem(engine.inv, 'paper', 1);
    copy = feature.packVerbs(BOOK_CLASS, engine).find((v) => v.id === 'copy_book');
    assert.equal(copy.enabled, true);
    feature.runPackVerb(BOOK_CLASS, 'copy_book', engine);
    assert.equal(countItem(engine.inv, 'paper'), 0, 'three sheets');
    assert.equal(getToolCondition(engine.toolState, 'quill').remaining, quillBefore - 3, 'three Quill uses');
    const [first, second] = packBooks(engine);
    assert.equal(countItem(engine.inv, BOOK_CLASS), 2);
    assert.deepEqual(second.pages.map(({ copiedBy, ...p }) => p), first.pages);
    assert.deepEqual([second.title, bookCover(second)], ['Groddle Botany', 'ochre']);
    assert.ok(engine.log.includes('You copied a book onto 3 sheets of Paper: Groddle Botany.'));
  });

  it('refused with the full-pack line when there is no room for the new Book once the Paper is used', () => {
    // Quill, Book, Paper: 3 of 3 slots; three sheets of a stack of five leave the Paper's slot taken.
    const engine = engineFor({ slots: 3, paper: 5 });
    bindInPack(engine, THREE(), 'Groddle Botany');
    const copy = feature.packVerbs(BOOK_CLASS, engine).find((v) => v.id === 'copy_book');
    assert.deepEqual([copy.enabled, copy.reason], [false, NOTE_TEXT.bagFull]);
    feature.runPackVerb(BOOK_CLASS, 'copy_book', engine);
    assert.deepEqual([countItem(engine.inv, 'paper'), countItem(engine.inv, BOOK_CLASS)], [5, 1]);
    // The last sheets free their own slot (as Copy on a note: paper.js 118-120).
    const last = engineFor({ slots: 3, paper: 3 });
    bindInPack(last, THREE(), 'Groddle Botany');
    assert.equal(feature.packVerbs(BOOK_CLASS, last).find((v) => v.id === 'copy_book').enabled, true);
  });
});

describe('I428: cover colours, kept through bind, copy, unbind, shelve and save (#1182)', () => {
  it('nine colours, blue (Tiny Speck\'s book) first and the default; anything else is blue', () => {
    assert.deepEqual(BOOK_COVERS, ['blue', 'burgundy', 'forest', 'navy', 'ochre', 'plum', 'teal', 'cream', 'chestnut']);
    assert.equal(BOOK_COVER_DEFAULT, 'blue');
    assert.deepEqual(Object.keys(BOOK_COVER_LABELS), [...BOOK_COVERS]);
    assert.equal(bookCover({}), 'blue', 'a Book bound before covers is blue');
    assert.equal(bookCover({ cover: 'magenta' }), 'blue');
    const words = { title: 'T', pages: [{ title: 'p', body: 'b', by: 'player' }] };
    assert.deepEqual(cleanCopyTagOf('book', { ...words, cover: 'plum' }).cover, 'plum');
    assert.equal(Object.hasOwn(cleanCopyTagOf('book', { ...words, cover: 'blue' }), 'cover'), false, 'blue keeps no field: older Books\' words are unchanged');
    assert.equal(Object.hasOwn(cleanCopyTagOf('book', { ...words, cover: '<b>' }), 'cover'), false);
  });

  it('picked in the Bind window (a radio group of the covers), kept on the copy and through a save, a drop and a pickup', () => {
    const engine = engineFor();
    const book = bindInPack(engine, THREE(), 'Groddle Botany', 'teal');
    assert.equal(book.cover, 'teal');
    const picker = all().find((e) => e.attrs?.role === 'radiogroup');
    assert.ok(!picker || picker.attrs['aria-label'] === 'Cover colour');
    // The save: the tool state as JSON and back.
    const saved = normalizeToolConditionState(JSON.parse(JSON.stringify(engine.toolState)));
    assert.equal(saved.condition.book.tags[0].cover, 'teal');
    // A drop, a cabinet slot, a Moving Box row: one stack copied whole.
    assert.equal(wholeStack({ classTsid: BOOK_CLASS, count: 1, tags: copyTags(engine.toolState, BOOK_CLASS) }).tags[0].cover, 'teal');
  });

  it('a copy keeps it; unbinding leaves it with the Book (notes have no colour)', () => {
    const engine = engineFor({ paper: 3 });
    bindInPack(engine, THREE(), 'Groddle Botany', 'cream');
    feature.runPackVerb(BOOK_CLASS, 'copy_book', engine);
    assert.deepEqual(packBooks(engine).map(bookCover), ['cream', 'cream']);
    feature.runPackVerb(BOOK_CLASS, 'unbind_book', engine, { copy: 1 });
    assert.equal(countItem(engine.inv, BOOK_CLASS), 1);
    for (const n of carriedNoteList(engine)) assert.equal(n.cover, undefined);
  });

  it('Cover colour on a Book you hold changes it and nothing else (its words and its site key stay)', () => {
    const engine = engineFor();
    bindInPack(engine, THREE(), 'Groddle Botany');
    const before = packBooks(engine)[0];
    setCopyTag(engine.toolState, BOOK_CLASS, 0, { ...before, key: '00000000000000a1' });
    dom();
    feature.runPackVerb(BOOK_CLASS, 'book_cover', engine);
    byAttr('data-book-cover', 'chestnut').fire('click');
    all().find((e) => e.dataset?.bookCoverDone === '').fire('click');
    const after = packBooks(engine)[0];
    assert.deepEqual([after.cover, after.key, after.pages], ['chestnut', '00000000000000a1', before.pages]);
    assert.ok(engine.log.includes('Groddle Botany has a chestnut cover now.'));
  });

  it('goes to the Bookcase and back with it (the site keeps the colour; the made-up site here)', async () => {
    const { book } = bindBook(THREE(), 'Groddle Botany', { cover: 'burgundy' });
    assert.equal(shelvePayload(book).cover, 'burgundy');
    assert.equal(shelvePayload({ ...book, cover: undefined }).cover, 'blue');
    const site = demoAccount();
    const shelved = await site.shelveHallBook(692, { book: shelvePayload(book) });
    const listed = libraryRows(await site.hallLibrary(692)).books.find((b) => b.key === shelved.book.key);
    assert.equal(listed.cover, 'burgundy', 'the Bookcase lists it in its colour');
    const taken = await site.takeHallBook(692, shelved.book.key);
    assert.equal(bookFromSite(taken.book, 1).cover, 'burgundy', 'taken out, it is still burgundy');
    assert.equal(bookFromSite({ ...taken.book, cover: undefined }, 1).cover, undefined, 'a site answer with none is blue');
  });
});

describe('I428: the covers\' art and where a Book is drawn', () => {
  it('tools/book-art/build.mjs --check: nine covers at 1x and 3x, each the file it built', () => {
    const run = spawnSync(process.execPath, [join(root, 'tools/book-art/build.mjs'), '--check'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(Object.keys(COVER_COLOURS), BOOK_COVERS.slice(1));
    assert.equal(OUT.length, 18);
    for (const o of OUT) {
      const size = imageSize(readFileSync(join(root, 'public', o.path)));
      assert.deepEqual([size.w, size.h], [o.w, o.h], o.path);
    }
  });

  it('repaints only the cover: the pages\' paper and the gilt bands are outside its mask', () => {
    const lab = (hex) => rgbToOklab(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
    assert.equal(coverWeight(...lab('#d9c6a8')), 0, 'the page edges');
    assert.equal(coverWeight(...lab('#e3a23b')), 0, 'the gilt bands');
    assert.equal(coverWeight(...lab('#46a6ae')), 1, 'the blue cloth');
    assert.equal(COVER_KEY.hue, 200);
  });

  it('every surface that draws a Book draws its cover: the pack, the ground and tops, a cabinet, a display box, the pickers, the Bookcase', () => {
    assert.equal(bookIcon({}), 'assets/sprites/icons/book.webp');
    assert.equal(bookIcon('navy'), 'assets/sprites/books/book-navy.webp');
    assert.equal(copyIcon(BOOK_CLASS, { cover: 'plum' }), 'assets/sprites/books/book-plum.webp');
    assert.equal(copyIcon('note', { cover: 'plum' }), null, 'other classes keep their catalog icon');
    assert.equal(hiresIconUrl('assets/sprites/books/book-plum.webp'), 'assets/sprites/books/book-plum@3x.webp');
    for (const c of BOOK_COVERS) assert.ok(existsSync(join(root, 'public', hiresIconUrl(bookIcon(c)))), c);
    const src = (rel) => readFileSync(join(root, rel), 'utf8');
    assert.match(src('public/game.js'), /const own = rank >= 0 \? copyIcon\(slot\.cls, copyTag\(toolState, slot\.cls, rank\)\)/, 'the pack row');
    assert.match(src('public/game.js'), /copyIcon\(stack\.classTsid, Array\.isArray\(stack\.tags\)/, 'a stack on the ground, a shelf or a top');
    assert.match(src('public/js/features/home-storage-feature.js'), /copyIcon\(cls, Array\.isArray\(slot\?\.tags\)/, 'a cabinet slot');
    assert.match(src('public/js/features/homes-feature.js'), /copyIcon\(cls, Array\.isArray\(item\.display\?\.tags\)/, 'a Display Box');
    assert.match(src('public/js/copy-picks.js'), /copyIcon\(row\.c, p\.t\)/, 'the mail and Butler pickers');
    // #1646 (Amythien): the Butler's leave list, gift wrapping, a trade's slots and an auction listing drew every Book blue.
    assert.match(src('public/js/features/neighbours-mp-feature.js'), /copyIcon\(st\.c, st\.pick\?\.t\)/, 'the Butler\'s leave list');
    assert.match(src('public/js/features/gifts-feature.js'), /iconFor\(t\.c, t\.t\)/, 'the gift picker');
    assert.match(src('public/js/features/gifts-feature.js'), /icon\(it\.c, it\.t\)/, 'a gift box\'s contents');
    assert.match(src('public/js/features/trade-feature.js'), /iconFor\(it\.c, it\.t\)/, 'a trade slot');
    assert.match(src('public/js/features/auctions-feature.js'), /iconFor\(a\.c, a\.t\)/, 'an auction listing');
    for (const f of ['gifts', 'trade', 'auctions']) assert.match(src(`public/js/features/${f}-feature.js`), /copyIcon\(c, t\) \|\| ITEM_CATALOG\[c\]\?\.icon/, f);
  });

  it('the Bookcase window shows each Book in its cover', () => {
    dom();
    const rows = libraryRows({ books: [{ key: '00000000000000a1', title: 'A', authors: [], pages: 1, cover: 'navy' }, { key: '00000000000000a2', title: 'B', authors: [], pages: 1 }], capacity: 60 });
    assert.deepEqual(rows.books.map((b) => b.cover), ['navy', 'blue']);
  });
});

describe('callfixes (Austin 2026-12-11): a copy stays a copy through binding, unbinding, copying and the Bookcase', () => {
  const ctx = { learned: ['penmanship_1'], quillWorking: true, playerId: ME, paper: 5 };
  // A street note nobody wrote, copied onto Paper (I202): its copy can't be written on.
  const STREET = { initialTitle: 'Lost', initialText: 'Have you seen my\\npiggy?', lastEditor: '' };
  const copied = () => copyNote(STREET, ctx).note;
  const writable = (n) => noteWriteVerb(normalizeNote(n), ctx) !== null;

  it('a copy of an unsigned note, bound and unbound from the pack, still can\'t be written on', () => {
    assert.equal(writable(copied()), false, 'before binding (I202)');
    const engine = engineFor();
    bindInPack(engine, [copied(), note('Mine', 'My own words.')], 'Lost and Found');
    const [book] = packBooks(engine);
    assert.deepEqual(book.pages.map((p) => [p.title, p.by, p.copiedBy || '']), [['Lost', '', 'player'], ['Mine', 'player', '']], 'the page keeps its copied mark');
    feature.runPackVerb(BOOK_CLASS, 'unbind_book', engine);
    const [lost, mine] = carriedNoteList(engine);
    assert.equal(lost.copiedBy, 'player');
    assert.equal(writable(lost), false, 'unbound, the copy still can\'t be written on');
    assert.equal(writable(mine), true, 'my own page can');
    // And bound again, it is still a copy.
    const again = bindBook([lost], 'Again').book;
    assert.equal(again.pages[0].copiedBy, 'player');
  });

  it('a copy of another\'s note keeps who copied it and who wrote it; a copy of your own note is yours to change', () => {
    const di = copyNote(note('Moss', 'Moss grows north.', 'player:943', { authorName: 'Zz Di' }), ctx).note;
    const own = copyNote(note('Roots', 'Roots go down.'), ctx).note;
    const notes = notesFromBook(bindBook([di, own], 'Copies').book);
    assert.deepEqual(notes.map((n) => [n.lastEditor || '', n.authorName || '', n.copiedBy || '']), [['player:943', 'Zz Di', 'player'], ['player', '', 'player']]);
    assert.deepEqual(notes.map(writable), [false, true], 'as the notes were before binding');
    // Another player's copy (online): the copier's name goes with the page.
    const theirs = { ...copied(), copiedBy: 'player:944', copierName: 'Zz Eve' };
    const page = bindBook([theirs], 'Theirs').book.pages[0];
    assert.deepEqual([page.copiedBy, page.copierName], ['player:944', 'Zz Eve']);
    assert.deepEqual(notesFromBook({ title: 'T', pages: [page] }).map((n) => [n.copiedBy, n.copierName]), [['player:944', 'Zz Eve']]);
    // Kept wherever a Book is kept (copy-tags), and nothing that is not a writer's shape.
    assert.deepEqual(cleanCopyTagOf('book', { title: 'T', pages: [{ title: 'a', body: 'b', by: '', copiedBy: 'someone' }] }).pages[0], { title: 'a', body: 'b', by: '' });
  });

  it('a copied Book\'s unsigned pages, unbound, can\'t be written on (Copy on a Book marks every page, as Copy on a note does)', () => {
    const engine = engineFor({ paper: 3 });
    bindInPack(engine, [{ ...STREET }, note('Mine', 'Mine.')], 'Found');
    feature.runPackVerb(BOOK_CLASS, 'copy_book', engine);
    assert.equal(countItem(engine.inv, BOOK_CLASS), 2);
    feature.runPackVerb(BOOK_CLASS, 'unbind_book', engine, { copy: 1 });
    const notes = carriedNoteList(engine);
    assert.deepEqual(notes.map((n) => [n.title, n.copiedBy || '']), [['Lost', 'player'], ['Mine', 'player']]);
    assert.deepEqual(notes.map(writable), [false, true], 'the street page is a copy of nobody\'s note; my page is mine');
  });

  it('a copied page stays a copy on the Bookcase and taken out again (the made-up site)', async () => {
    const { book } = bindBook([copied(), note('Mine', 'Mine.')], 'Lost and Found');
    const payload = shelvePayload(book);
    assert.deepEqual(payload.pages.map((p) => p.copier), [0, undefined], 'the copier as a writer is sent: an id, 0 for you');
    const site = demoAccount({ me: { id: 940, name: 'Zz Ada' } });
    const shelved = await site.shelveHallBook(692, { book: payload });
    const taken = await site.takeHallBook(692, shelved.book.key);
    const back = bookFromSite(taken.book, 940);
    assert.deepEqual(back.pages.map((p) => p.copiedBy || ''), ['player', ''], 'the copied page is still marked copied');
    assert.equal(notesFromBook(back)[0].copiedBy, 'player');
    const other = bookFromSite({ ...taken.book, pages: [{ ...taken.book.pages[0], copier: { id: 944, name: 'Zz Eve' } }] }, 940);
    assert.deepEqual([other.pages[0].copiedBy, other.pages[0].copierName], ['player:944', 'Zz Eve']);
  });

  it('unbinding a Book taken out of a Bookcase ends the site\'s record of it (no entry left marked taken)', async () => {
    const site = demoAccount({ me: { id: 940, name: 'Zz Ada' } });
    feature._setAccount(site);
    const engine = { ...engineFor(), mode: 'multiplayer' };
    const { key } = (await site.hallLibrary(692)).books[0];
    const taken = await site.takeHallBook(692, key);
    // As takeShelved gives it: the Book in the pack with its site key.
    addItem(engine.inv, BOOK_CLASS, 1);
    setCopyTag(engine.toolState, BOOK_CLASS, 0, bookFromSite(taken.book, 940));
    assert.equal(packBooks(engine)[0].key, key);
    assert.equal(site._has(key), true, 'taken out: the site keeps it, marked taken');
    assert.equal(feature.runPackVerb(BOOK_CLASS, 'unbind_book', engine), true);
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(site._has(key), false, 'unbound: its record is gone');
    assert.equal(feature._state().last, `ended:${key}`);
    // A copy of a Book has no key, so unbinding it asks the site nothing.
    const asked = [];
    feature._setAccount({ unbindHallBook: async (k) => asked.push(k) });
    const copy = engineFor({ paper: 3 });
    copy.mode = 'multiplayer';
    addItem(copy.inv, BOOK_CLASS, 1);
    setCopyTag(copy.toolState, BOOK_CLASS, 0, { ...bindBook(THREE(), 'G').book, key: '00000000000000a1' });
    feature.runPackVerb(BOOK_CLASS, 'copy_book', copy);
    assert.equal(packBooks(copy)[1].key, undefined, 'the copy has no site key');
    feature.runPackVerb(BOOK_CLASS, 'unbind_book', copy, { copy: 1 });
    await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(asked, [], 'unbinding the copy leaves the original\'s record alone');
  });
});
