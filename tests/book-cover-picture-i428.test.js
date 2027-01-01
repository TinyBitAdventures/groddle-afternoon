/**
 * I428 (the smaller version, Austin 2026-12-29): a picture on a Book's cover, any item's the Encyclopedia shows.
 * The Book keeps the item's class id alone, checked against the game's own list on the copy, by the site
 * (tests/hall-books.test.js) and by the realtime server (tests/fixtures/copy-tag-vectors.json, both of theirs),
 * so no path can name a file or an address. The pack and the shelves draw the Book as before.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BOOK_CLASS, BOOK_COVERS, BOOK_TEXT, bindBook, bookFromSite, bookPic, copyBook, copyIcon, readerLeaves, shelvePayload } from '../public/js/books.js?v=19bce10a';
import { COPY_TAG_RULES, cleanBookTravel, cleanCopyTagOf } from '../public/js/copy-tags.js?v=4883dc8f';
import { BOOK_PICTURES, BOOK_PICTURE_ART } from '../public/js/book-pictures-data.js?v=0422827c';
import { wordsFromRecord } from '../public/js/book-travel.js?v=1d7e4d33';
import { libraryRows } from '../public/js/group-hall-books.js?v=b5b118da';
import { BOOK_CLOTH, PICTURES_SHOWN, bookFront, coverPicturePicker, coverPictures, pictureName, pictureUrl } from '../public/js/ui/book-front.js?v=fd8c1708';
import { openBookReader, openBookcaseView } from '../public/js/book-view.js?v=44122f34';
import { giveBook, hallBooksFeature as feature, packBooks } from '../public/js/features/hall-books-feature.js?v=2614b286';
import { bindToolInventory, createToolConditionState, normalizeToolConditionState } from '../public/js/tools.js?v=4c56dd02';
import { addItem } from '../public/js/inventory.js?v=f2b875a0';
import { bookPicturesModule } from '../tools/build-book-pictures.mjs';
import { serverPath, sitePath, skipWithoutServer, skipWithoutSite } from '../tools/repos.mjs';
import { FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const KEY = '0123456789abcdef';
const WORDS = { title: 'Moss', pages: [{ title: 'North', body: 'Moss grows there.', by: 'player' }] };
const BAD = ['assets/sprites/icons/cherry.webp', '../cherry', 'https://example.com/a.png', 'data:image/png;base64,AA', 'Cherry', 'no_such_item', 'constructor', '', null, 7, ['cherry'], { id: 'cherry' }];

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


afterEach(() => feature._reset());

/** A pack with one Book in it. */
function withBook(words) {
  const engine = engineFor();
  assert.ok(giveBook(engine, words));
  return engine;
}

describe('the pictures there are', () => {
  it('are the Encyclopedia\'s items with a picture, each a file of the game with a name', () => {
    const { entries } = JSON.parse(readFileSync(join(root, 'public/encyclopedia/search.json'), 'utf8'));
    assert.equal(readFileSync(join(root, 'public/js/book-pictures-data.js'), 'utf8'), bookPicturesModule(entries), 'node tools/build-book-pictures.mjs');
    assert.ok(BOOK_PICTURES.length > 900);
    for (const id of BOOK_PICTURES) {
      assert.match(id, /^[a-z0-9_]{1,64}$/);
      assert.ok(existsSync(join(root, 'public', pictureUrl(id))), id);
      assert.ok(pictureName(id), id);
    }
    assert.equal(Object.keys(BOOK_PICTURE_ART).length < 10, true);
    assert.equal(new Set(coverPictures().map((p) => p.label)).size, BOOK_PICTURES.length, 'no two share a name');
  });

  it('the site has the same list', { skip: skipWithoutSite }, () => {
    assert.deepEqual(JSON.parse(readFileSync(sitePath('data', 'economy.json'), 'utf8')).tags.book, JSON.parse(JSON.stringify(COPY_TAG_RULES.book)));
  });

  it('the realtime server has the same list', { skip: skipWithoutServer }, () => {
    assert.deepEqual(JSON.parse(readFileSync(serverPath('data', 'trade.json'), 'utf8')).tags.book, JSON.parse(JSON.stringify(COPY_TAG_RULES.book)));
  });
});

describe('a Book keeps an item, never a file', () => {
  it('on its copy, as it travels, and from the site', () => {
    for (const pic of BAD) {
      assert.equal(bookPic({ pic }), '');
      assert.equal('pic' in cleanCopyTagOf('book', { ...WORDS, pic }), false);
      assert.equal('pic' in cleanBookTravel({ key: KEY, pic }), false);
      assert.equal(pictureUrl(pic), '');
    }
    assert.equal(cleanCopyTagOf('book', { ...WORDS, pic: 'cherry' }).pic, 'cherry');
    assert.deepEqual(cleanBookTravel({ ...WORDS, key: KEY, cover: 'plum', pic: 'cherry' }), { key: KEY, cover: 'plum', pic: 'cherry' });
    assert.deepEqual(cleanBookTravel({ key: KEY, pic: 'cherry' }, { covers: BOOK_COVERS }), { key: KEY, pic: 'cherry' }, 'a trade table from before pictures');
  });

  it('a Book from before pictures is unchanged, and a save keeps one', () => {
    assert.deepEqual(cleanCopyTagOf('book', WORDS), { title: 'Moss', pages: WORDS.pages });
    assert.deepEqual(readerLeaves(WORDS)[0].front, undefined);
    const engine = withBook({ ...WORDS, pic: 'cherry' });
    assert.equal(normalizeToolConditionState(JSON.parse(JSON.stringify(engine.toolState))).condition.book.tags[0].pic, 'cherry');
  });

  it('goes with a Copy, to the Bookcase and back; one taken off is said to the site', () => {
    const { book } = bindBook([{ title: 'North', body: 'Moss.', lastEditor: 'player' }], 'Moss', { pic: 'cherry' });
    assert.equal(book.pic, 'cherry');
    assert.equal(copyBook(book, { learned: ['penmanship_1'], quillWorking: true, paper: 1 }).book.pic, 'cherry');
    assert.equal(shelvePayload(book).pic, 'cherry');
    assert.equal('pic' in shelvePayload(WORDS), false);
    assert.equal(shelvePayload({ ...WORDS, key: KEY }).pic, '');
    const record = { key: KEY, title: 'Moss', pages: [{ title: 'North', body: 'Moss.', author: { id: 1 } }], pic: 'cherry' };
    assert.equal(bookFromSite(record, 1).pic, 'cherry');
    assert.equal(wordsFromRecord(record, 1, { key: KEY, pic: 'apple' }).pic, 'apple', "the copy's own cover stays");
    assert.equal(wordsFromRecord(record, 1, { key: KEY }).pic, undefined);
    assert.deepEqual(libraryRows({ books: [record, { ...record, pic: '../x' }] }).books.map((b) => b.pic), ['cherry', '']);
  });
});

describe('where it shows', () => {
  it('on the cover page and a shelf\'s row, not in the pack', () => {
    dom();
    openBookReader({ leaves: readerLeaves({ ...WORDS, cover: 'plum', pic: 'cherry' }) });
    let front = all().find((e) => e.attrs?.['data-book-front'] === 'cherry');
    assert.equal(front.attrs['aria-label'], 'On the cover: Cherry');
    assert.ok(front.attrs.style.includes(BOOK_CLOTH.plum[0]));
    assert.equal(front.all().find((e) => e.tagName === 'IMG').attrs.src, 'assets/sprites/icons/cherry.webp');
    openBookReader({ leaves: readerLeaves({ ...WORDS, pic: 'cherry' }), at: 1 });
    assert.equal(byAttr('data-book-front', 'cherry'), undefined, 'only the cover page');
    dom();
    openBookcaseView({ rows: { books: [{ key: KEY, title: 'Moss', cover: 'plum', pic: 'cherry', pages: 1 }, { key: KEY, title: 'Fern', cover: 'plum', pic: '', pages: 1 }], log: [], capacity: 60 } });
    front = all().filter((e) => e.attrs?.['data-book-front'] != null);
    assert.equal(front.length, 1);
    assert.equal(copyIcon(BOOK_CLASS, { cover: 'plum', pic: 'cherry' }), 'assets/sprites/books/book-plum.webp', 'the pack and the ground');
    for (const c of BOOK_COVERS) assert.ok(BOOK_CLOTH[c], c);
    assert.doesNotMatch(readFileSync(join(root, 'public/js/ui/book-front.js'), 'utf8'), /innerHTML/);
    assert.equal(bookFront({ pic: 'x' }).all().some((e) => e.tagName === 'IMG'), false);
  });

  it('picked by search under Cover colour, and taken off again', () => {
    dom();
    const p = coverPicturePicker({ cover: 'teal' });
    const find = (k, v = '') => p.node.all().find((e) => e.attrs?.[k] === v);
    find('data-book-pic-choose').fire('click');
    const tiles = () => p.node.all().filter((e) => e.attrs?.['data-book-pic']);
    assert.equal(tiles().length, PICTURES_SHOWN);
    const search = find('data-book-pic-search');
    search.value = 'lantern';
    search.fire('input');
    assert.ok(tiles().some((t) => t.attrs['data-book-pic'] === 'mountain_lantern'));
    search.value = 'cherry';
    search.fire('input');
    search.fire('keydown', { key: 'Enter' });
    assert.ok(p.value(), 'Enter takes the first match');
    find('data-book-pic', 'cherry').fire('click');
    assert.equal(p.value(), 'cherry');
    find('data-book-pic-off').fire('click');
    assert.equal(p.value(), '');
  });

  it('Cover on a Book you hold sets it, and its words and key stay', () => {
    dom();
    const engine = withBook({ ...WORDS, key: KEY, cover: 'plum' });
    feature.runPackVerb(BOOK_CLASS, 'book_cover', engine);
    byAttr('data-book-pic-choose', '').fire('click');
    const search = byAttr('data-book-pic-search', '');
    search.value = 'cherry';
    search.fire('input');
    byAttr('data-book-pic', 'cherry').fire('click');
    all().find((e) => e.dataset?.bookCoverDone === '').fire('click');
    assert.deepEqual(packBooks(engine)[0], { title: 'Moss', pages: WORDS.pages, key: KEY, cover: 'plum', pic: 'cherry' });
    assert.ok(engine.log.includes('Moss has a picture on its cover now: Cherry.'), engine.log.join('; '));
  });

  it('words: plain, no dashes', () => {
    for (const [k, v] of Object.entries(BOOK_TEXT)) if (k.startsWith('pic')) assert.doesNotMatch(typeof v === 'function' ? v(3, 'x') : v, /[\u2013\u2014]|Glitch/);
  });
});
