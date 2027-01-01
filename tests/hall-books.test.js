/**
 * Books and a Group Hall's Bookcase and charter wall (lane hallbooks1203, idea I270; ours, inventions
 * hall-books and hall-charter). Players running clubs asked to publish little papers again, keep a
 * reading room, give members titles and list their members' publications.
 *
 * - js/books.js: written notes bound into a Book (title, author line from the notes' own writers,
 *   pages in the order picked), read page by page; its words kept whole wherever it is kept
 *   (js/copy-tags.js `book`, js/tools.js, js/whole-stack.js), word-filtered; no tradeable class.
 * - js/features/hall-books-feature.js: Bind from the pack's Note, Read from the pack, the Bookcase and
 *   the charter wall on each open hall's street, their windows (js/book-view.js) driven against a
 *   made-up site.
 * - The site (groddle-afternoon-site src/HallLibrary.php) on a throwaway database
 *   (tests/fixtures/hall-books/hall-library.php): members only, shelving with each page's writer
 *   checked, taking out logged, titles from the administrators, the charter's publications, reports,
 *   a copied page kept a copy and a Book taken out and unbound ending its record (callfixes).
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/hall-books.test.js
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { BOOK_CLASS, BOOK_ITEM, BOOK_LIMITS, BOOK_TEXT, authorLine, bindBook, bookFromSite, bookReportable, pageFromNote, readerLeaves, shelvePayload } from '../public/js/books.js?v=fba540f4';
import { COPY_TAG_JSON_MAX, COPY_TAG_RULES, cleanCopyTagOf } from '../public/js/copy-tags.js?v=4883dc8f';
import { arrivedCopyTag, bindToolInventory, copyTags, createToolConditionState, leavingCopyTag, setCopyTag } from '../public/js/tools.js?v=b7d8e78e';
import { addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { wholeStack } from '../public/js/whole-stack.js?v=504c2e5e';
import { BOOKCASE_ART, CHARTER_ART, HALL_BOOK_PLACES, HALL_BOOKS_TEXT, charterDate, charterRows, cleanMemberTitle, hallBooksJob, libraryRows, shelfSpots } from '../public/js/group-hall-books.js?v=83167c6e';
import { HALL_LAYOUT, DOON_LAYOUT, HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=e3313d1f';
import { OPEN_HALL_STREETS, floorYAt, setHallFeatures } from '../public/js/group-hall-lot.js?v=12bd1d08';
import { carriedNoteList, giveCarriedNote, streetFurnitureFeature } from '../public/js/features/street-furniture-feature.js?v=882d7ec4';
import { demoAccount, hallBooksFeature as feature, packBooks } from '../public/js/features/hall-books-feature.js?v=8882e3db';
import { FEATURES } from '../public/js/features/index.js?v=9bfe479d';
import { FakeEl, fakePixi } from './fake-scene.js';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

// The group hall work is held back for players (js/group-hall-lot.js HALL_FEATURES, Austin 2026-12-02); these tests turn it on.
setHallFeatures(true);

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

const ME = 'player';
const note = (title, body, lastEditor = ME, extra = {}) => ({ title, body, lastEditor, lastEdited: 1700000000, ...extra });

// —— A small DOM: FakeEl with parents, so js/note-view.js can mount and close its windows ——
class El extends FakeEl {
  appendChild(kid) {
    if (kid && typeof kid === 'object') kid.parentElement = this;
    this.children.push(kid);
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
    baseURI: 'https://groddle.localhost/play/online/',
    createElement: (t) => new El(t),
    head,
    body,
    getElementById: (id) => head.all().concat(body.all()).find((e) => e.attrs?.id === id) || null,
    addEventListener() {},
    removeEventListener() {},
  };
  globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
}
const text = (el) => (el ? [el.textContent, ...el.children.map((c) => (c instanceof FakeEl ? text(c) : ''))].join(' ') : '');
const modal = () => body.children.find((c) => /glitch-modal/.test(c.attrs?.class || c.className || ''));
const all = () => body.all();
const button = (label) => all().find((e) => e.tagName === 'BUTTON' && e.textContent === label);
const byAttr = (k, v) => all().find((e) => e.attrs?.[k] === v || e.dataset?.[k] === v);

function engineFor({ mode = 'solo', tsid = 'GA5101HF7F429V5', platforms = [], owner = null, params = {} } = {}) {
  const inv = {};
  const toolState = createToolConditionState();
  bindToolInventory(toolState, inv);
  addItem(inv, 'quill', 1);
  const log = [];
  const targets = [];
  const data = {};
  return {
    mode,
    inv,
    toolState,
    learnedSkills: ['penmanship_1'],
    log,
    data,
    targets,
    streetTsid: tsid,
    dropTsid: tsid,
    platforms,
    PIXI: fakePixi,
    entityLayer: new (fakePixi.Container)(),
    playerLabel: 'Zz Ada',
    refreshPack: () => {},
    toast: (t) => log.push(t),
    pushActivity: (t) => log.push(t),
    setData: (k, v) => { data[k] = v; },
    save: () => log.push('saved'),
    updateHud: () => {},
    param: (k) => params[k] ?? null,
    query: (hook) => (hook === 'realtimeClient' ? { me: { id: 940 }, state: 'online' } : hook === 'groupHallOwner' ? owner : null),
    register: (t) => { targets.push(t); return t; },
    unregister: (t) => { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); },
    transientInstance: () => false,
  };
}

afterEach(() => {
  feature._reset();
  streetFurnitureFeature.restore({});
});

describe('a Book (js/books.js)', () => {
  it('binds written notes in the order picked: a title, the notes\' own writers, pages', () => {
    const notes = [
      note('Roots', 'Roots go down.'),
      note('Moss', 'Moss grows on the north side.', 'player:943', { authorName: 'Zz Di' }),
      note('Leaves', 'Leaves go up.'),
    ];
    const out = bindBook([notes[1], notes[0], notes[2]], 'Groddle Botany', { now: 1700000000000 });
    assert.equal(out.ok, true);
    assert.equal(out.book.title, 'Groddle Botany');
    assert.deepEqual(out.book.pages.map((p) => p.title), ['Moss', 'Roots', 'Leaves'], 'the order picked');
    assert.deepEqual(out.book.pages.map((p) => p.by), ['player:943', 'player', 'player']);
    assert.equal(out.book.pages[0].name, 'Zz Di', 'a page another player wrote keeps their name, never the binder\'s');
    assert.equal(authorLine(out.book), 'Zz Di and you');
    assert.equal(authorLine(out.book, 'Zz Ada'), 'Zz Di and Zz Ada');
  });

  it('a blank title takes the first page\'s; blank notes are no pages; a street note\'s own words are a page nobody signed', () => {
    const street = { initialTitle: 'Lost', initialText: 'Have you seen my\\npiggy?', lastEditor: '' };
    const out = bindBook([note('', ''), street], '  ');
    assert.equal(out.ok, true);
    assert.equal(out.book.title, 'Lost');
    assert.deepEqual(out.book.pages, [{ title: 'Lost', body: 'Have you seen my\npiggy?', by: '' }]);
    assert.equal(authorLine(out.book), '');
    assert.equal(readerLeaves(out.book)[1].byline, BOOK_TEXT.unsigned);
  });

  it('refuses no notes, more than ten pages, and words too long to keep on one copy', () => {
    assert.deepEqual(bindBook([]), { ok: false, error: BOOK_TEXT.pickOne });
    const eleven = Array.from({ length: 11 }, (_, i) => note(`P${i}`, 'x'));
    assert.deepEqual(bindBook(eleven), { ok: false, error: BOOK_TEXT.tooMany(10) });
    assert.equal(BOOK_LIMITS.pages, 10);
    // Ten full notes fit (the most a copy keeps grew for them); quote marks double once escaped.
    const full = Array.from({ length: 10 }, (_, i) => note(`${'T'.repeat(140)}${i}`, 'w'.repeat(1000)));
    assert.equal(bindBook(full).ok, true);
    const quoted = Array.from({ length: 10 }, (_, i) => note(`Q${i}`, '"'.repeat(1000)));
    assert.deepEqual(bindBook(quoted), { ok: false, error: BOOK_TEXT.tooLong });
  });

  it('its words pass the word filter, as a note\'s do when shared', () => {
    const out = bindBook([note('Oh fuck', 'A fuck of a day.')], 'fuck');
    assert.equal(out.book.title, '#!@$');
    assert.deepEqual([out.book.pages[0].title, out.book.pages[0].body], ['Oh #!@$', 'A #!@$ of a day.']);
  });

  it('reads cover first, then each page with who wrote it, in plain words', () => {
    const { book } = bindBook([note('One', 'First.'), note('Two', 'Second.', 'player:7', { authorName: 'Bo' })], 'Two Papers');
    const leaves = readerLeaves(book, 'Ada');
    assert.deepEqual(leaves.map((l) => l.kicker), ['Book · Cover', 'Book · Page 1 of 2', 'Book · Page 2 of 2']);
    assert.equal(leaves[0].title, 'Two Papers');
    assert.equal(leaves[0].body, 'By Ada and Bo\n2 pages');
    assert.deepEqual(leaves.slice(1).map((l) => l.byline), ['Written by Ada', 'Written by Bo']);
    for (const t of [...Object.values(BOOK_TEXT).filter((v) => typeof v === 'string'), ...leaves.flatMap((l) => [l.kicker, l.body, l.byline])]) {
      assert.ok(!t.includes('—'), t);
      assert.ok(!/\bwe\b|the team/i.test(t), t);
    }
  });

  it('goes to a Bookcase naming each page\'s writer by id (0: yours), and comes back keeping who wrote what', () => {
    const { book } = bindBook([note('One', 'First.'), note('Two', 'Second.', 'player:943', { authorName: 'Zz Di' })], 'Two');
    assert.deepEqual(shelvePayload(book), { title: 'Two', pages: [{ title: 'One', body: 'First.', author: 0 }, { title: 'Two', body: 'Second.', author: 943 }], cover: 'blue' });
    const site = { key: '00000000000000a1', title: 'Two', pages: [{ title: 'One', body: 'First.', author: { id: 940, name: 'Zz Ada' } }, { title: 'Two', body: 'Second.', author: { id: 943, name: 'Zz Di' } }] };
    const mine = bookFromSite(site, 940);
    assert.deepEqual(mine.pages.map((p) => p.by), ['player', 'player:943'], 'the page I wrote is mine again');
    assert.equal(mine.key, '00000000000000a1');
    assert.deepEqual(shelvePayload(mine).key, '00000000000000a1');
    assert.equal(bookReportable(mine), true, 'kept by the site, and somebody else wrote a page');
    assert.equal(bookReportable(book), false, 'never on a Bookcase');
    assert.equal(bookReportable(bookFromSite({ ...site, pages: [site.pages[0]] }, 940)), false, 'all mine');
  });
});

describe('a Book keeps its words wherever you keep it (js/copy-tags.js, js/tools.js, js/whole-stack.js)', () => {
  const big = bindBook(Array.from({ length: 10 }, (_, i) => note(`Chapter ${i + 1}`, `${'Every word stays. '.repeat(55)}`.slice(0, 990))), 'A Long Book').book;

  it('is a class that keeps words on its copy, one to a stack, never sold or donated, traded as its key (Austin 2026-12-12)', () => {
    assert.equal(BOOK_ITEM.stackMax, 1);
    assert.equal(BOOK_ITEM.sellable, false);
    assert.equal(BOOK_ITEM.donatable, false);
    const trade = JSON.parse(read('public/assets/content/trade-items.json'));
    assert.equal(JSON.stringify(trade).includes(`"${BOOK_CLASS}"`), true, 'a tradeable class: a Book goes everywhere a normal item goes');
    assert.equal(Object.hasOwn(COPY_TAG_RULES, 'book'), true, 'the server and the site clean a Book\'s words to its key');
  });

  it('a long Book (more than the 6000 characters a copy kept before) survives the pack, a drop and a pickup, a cabinet', () => {
    assert.ok(JSON.stringify(big).length > 6000, 'longer than a copy could keep before');
    assert.ok(JSON.stringify(big).length <= COPY_TAG_JSON_MAX);
    const inv = {};
    const state = createToolConditionState();
    bindToolInventory(state, inv);
    addItem(inv, BOOK_CLASS, 1);
    assert.equal(setCopyTag(state, BOOK_CLASS, 0, big), true);
    assert.deepEqual(copyTags(state, BOOK_CLASS)[0], big, 'the pack');
    // A drop, a cabinet slot, a bag's row, a Moving Box row: one stack copied whole.
    const stack = wholeStack({ classTsid: BOOK_CLASS, count: 1, tags: copyTags(state, BOOK_CLASS) });
    assert.deepEqual(stack.tags[0], big, 'the stack');
    // And back into the pack (a pickup takes the copy's words through arrivedCopyTag).
    assert.deepEqual(arrivedCopyTag(BOOK_CLASS, stack.tags[0]), big, 'back in the pack');
    assert.deepEqual(cleanCopyTagOf('book', big), big, 'clean words clean to themselves');
  });

  it('keeps nothing that is not a Book\'s words', () => {
    assert.equal(cleanCopyTagOf('book', { title: 'x', pages: [] }), null);
    assert.equal(cleanCopyTagOf('book', 'a string'), null);
    const odd = cleanCopyTagOf('book', { key: 'NOTHEX', title: '<b>T</b>', pages: [{ title: 'p', body: 'b', by: 'someone', name: 'X' }, { title: 'q', body: 'c', by: 'player:5' }] });
    assert.deepEqual(odd, { title: '<b>T</b>', pages: [{ title: 'p', body: 'b', by: '' }, { title: 'q', body: 'c', by: 'player:5', name: 'Someone' }] });
  });

  it('with no key leaves whole (solo keeping); the server and the site keep only a key, so online it waits for one', () => {
    const inv = {};
    const state = createToolConditionState();
    bindToolInventory(state, inv);
    addItem(inv, BOOK_CLASS, 1);
    setCopyTag(state, BOOK_CLASS, 0, big);
    // leavingCopyTag cleans as the copy's words would travel; the trade, mail and auction windows never offer a Book.
    assert.deepEqual(leavingCopyTag(state, BOOK_CLASS, 1), big);
  });
});

describe('Bind and Read from the pack (features/hall-books-feature.js)', () => {
  it('is registered with the other features', () => {
    assert.ok(FEATURES.some((f) => f.id === feature.id));
  });

  it('a Note offers Bind into a book; binding takes the picked notes and makes one Book with their words', () => {
    dom();
    const engine = engineFor();
    giveCarriedNote(engine, note('Roots', 'Roots go down.'));
    giveCarriedNote(engine, note('Moss', 'Moss grows north.', 'player:943', { authorName: 'Zz Di' }));
    giveCarriedNote(engine, note('', ''));
    const [verb] = feature.packVerbs('note', engine);
    assert.deepEqual([verb.id, verb.label, verb.enabled], ['bind_book', 'Bind into a book', true]);
    assert.equal(feature.runPackVerb('note', 'bind_book', engine), true);
    const notes = all().filter((e) => e.attrs?.['data-note']);
    assert.deepEqual(notes.map((n) => text(n).trim()), ['Moss', 'Roots'].reverse().map((t) => t), 'the written notes only');
    // Pick Moss first, then Roots.
    notes[1].fire('click');
    notes[0].fire('click');
    const title = byAttr('id', 'book-bind-title');
    assert.equal(title.value, 'Moss', 'the first page\'s title until one is typed');
    title.value = 'Field Notes';
    title.fire('input');
    all().find((e) => e.tagName === 'FORM').fire('submit');
    assert.equal(countItem(engine.inv, BOOK_CLASS), 1);
    assert.equal(countItem(engine.inv, 'note'), 1, 'the blank note stays');
    assert.equal(carriedNoteList(engine).length, 1);
    const [book] = packBooks(engine);
    assert.equal(book.title, 'Field Notes');
    assert.deepEqual(book.pages.map((p) => [p.title, p.by]), [['Moss', 'player:943'], ['Roots', 'player']]);
    assert.ok(engine.log.includes('You bound your notes into a book: Field Notes.'));
    assert.deepEqual(feature.itemDisplayName(BOOK_CLASS, 0, engine), { label: 'Field Notes', kind: 'Book', one: true, wrap: true });
  });

  it('with no written note, Bind is greyed and says why', () => {
    const engine = engineFor();
    giveCarriedNote(engine, note('', ''));
    const [verb] = feature.packVerbs('note', engine);
    assert.deepEqual([verb.enabled, verb.reason], [false, BOOK_TEXT.bindNone]);
  });

  it('a Book reads page by page: the cover, Next, Previous', () => {
    dom();
    const engine = engineFor();
    giveCarriedNote(engine, note('One', 'First.'));
    giveCarriedNote(engine, note('Two', 'Second.'));
    feature.runPackVerb('note', 'bind_book', engine);
    for (const n of all().filter((e) => e.attrs?.['data-note'])) n.fire('click');
    all().find((e) => e.tagName === 'FORM').fire('submit');
    const [verb] = feature.packVerbs(BOOK_CLASS, engine);
    assert.deepEqual([verb.id, verb.enabled, verb.primary], ['read_book', true, true]);
    feature.runPackVerb(BOOK_CLASS, 'read_book', engine);
    assert.equal(modal().dataset.bookLeaf, '0');
    assert.match(text(modal()), /By you/);
    assert.equal(button(BOOK_TEXT.prev), undefined, 'no page before the cover');
    assert.equal(button(BOOK_TEXT.report), undefined, 'solo: nothing to report to');
    button(BOOK_TEXT.next).fire('click');
    assert.equal(modal().dataset.bookLeaf, '1');
    assert.match(text(modal()), /Page 1 of 2.*One.*First\..*Written by you/s);
    button(BOOK_TEXT.next).fire('click');
    assert.equal(button(BOOK_TEXT.next), undefined, 'the last page');
    button(BOOK_TEXT.prev).fire('click');
    assert.equal(modal().dataset.bookLeaf, '1');
  });
});

describe('the Bookcase and the charter wall on a hall\'s street (js/group-hall-books.js)', () => {
  const street = (tsid) => JSON.parse(read(`public/assets/streets/${tsid}.json`));

  it('stand only on the open halls\' streets', () => {
    for (const job of OPEN_HALL_STREETS) assert.equal(hallBooksJob(HALL_STREET_JOBS[job].tsid), job);
    assert.equal(hallBooksJob('GLI32N0F1UD114O'), '', 'the lot\'s street');
    assert.equal(hallBooksJob('GA5101HF7F429V5'), '');
    assert.deepEqual(Object.keys(HALL_BOOK_PLACES).sort(), [...OPEN_HALL_STREETS].sort(), 'a place for each open hall');
  });

  it('each stands on its street\'s floor, nearly level, clear of the hut, its ladder and the signpost', () => {
    const layouts = { 692: HALL_LAYOUT, 697: DOON_LAYOUT, ...Object.fromEntries(Object.entries(HALL_STREET_JOBS).filter(([, r]) => r.compose).map(([j, r]) => [j, r.layout])) };
    for (const [job, place] of Object.entries(HALL_BOOK_PLACES)) {
      const s = street(HALL_STREET_JOBS[job].tsid);
      const L = layouts[job];
      const hut = { l: L.hut.x - L.hut.w / 2, r: L.hut.x + L.hut.w / 2 };
      const ladder = L.hut.x + L.ladder.dx;
      for (const [name, at, w] of [['bookcase', place.bookcase, BOOKCASE_ART.w], ['charter', place.charter, CHARTER_ART.w]]) {
        const y = floorYAt(s.platforms, at.x, at.y);
        assert.ok(Math.abs(y - at.y) <= 3, `${job} ${name}: on the floor (${y} vs ${at.y})`);
        const l = floorYAt(s.platforms, at.x - w / 2, y);
        const r = floorYAt(s.platforms, at.x + w / 2, y);
        assert.ok(Math.abs(l - y) < 20 && Math.abs(r - y) < 20, `${job} ${name}: its width stands on ground, nearly level`);
        assert.ok(at.x + w / 2 < hut.l || at.x - w / 2 > hut.r, `${job} ${name}: clear of the hut`);
        assert.ok(Math.abs(at.x - ladder) > w / 2 + 30, `${job} ${name}: clear of the ladder`);
        // Room between it and the signpost for a player arriving by it (meadow-1's charter stands 113 px off it, where the request board stood).
        for (const sign of s.signposts) assert.ok(Math.abs(at.x - sign.x) - w / 2 - (Number(sign.w) || 150) / 2 > 100, `${job} ${name}: clear of the signpost`);
        assert.ok(Math.abs(at.x - L.arrive.x) > w / 2, `${job} ${name}: clear of where you arrive`);
      }
    }
  });

  it('the art is Tiny Speck\'s: the Bookcase furniture and the wide blank sign, shipped', () => {
    assert.ok(existsSync(join(root, 'public', BOOKCASE_ART.url)));
    assert.ok(existsSync(join(root, 'public', CHARTER_ART.url)));
    assert.ok(existsSync(join(root, 'public/assets/sprites/icons/book.webp')) && existsSync(join(root, 'public/assets/sprites/icons/book@3x.webp')));
    assert.equal(spawnSync(process.execPath, [join(root, 'tools/book-art/build.mjs'), '--check'], { encoding: 'utf8' }).status, 0, 'tools/book-art/build.mjs --check');
  });

  it('shows Books on its shelves, as many as fit', () => {
    assert.equal(shelfSpots(2).length, 2);
    assert.equal(shelfSpots(99).length, shelfSpots(1000).length);
    assert.ok(shelfSpots(99).length >= 12);
  });

  it('the rows and words the windows show', () => {
    assert.equal(charterDate('2026-11-26T12:30:00Z'), '26 November 2026');
    assert.equal(charterDate(null), '');
    const lib = libraryRows({ group: { id: 1, name: 'Zz Scholars' }, capacity: 60, books: [{ key: '00000000000000a1', title: 'Two', authors: [{ id: 1, name: 'Ada' }, { id: 2, name: 'Bo' }, { id: 3, name: 'Cy' }], pages: 3 }, { key: 'bad', title: 'x' }], log: [{ what: 'took', title: 'Two', who: { id: 2, name: 'Bo' } }, { what: 'shelved', title: 'Two', who: { id: 1, name: 'Ada' } }] });
    assert.deepEqual(lib.books.map((b) => [b.title, b.by, b.pages]), [['Two', 'Ada, Bo and Cy', 3]]);
    assert.deepEqual(lib.log, ['Bo took out Two', 'Ada shelved Two']);
    const ch = charterRows({ group: { name: 'Zz Scholars', founded: '2026-11-20T10:00:00Z', founder: { id: 1, name: 'Ada' } }, builtAt: '2026-11-26T12:30:00Z', upgrades: [], members: [{ id: 1, name: 'Ada', role: 'admin', title: '', books: [] }, { id: 2, name: 'Bo', role: 'member', title: 'Provost', books: [{ key: 'k', title: 'Two' }] }], admin: true });
    assert.equal(ch.founded, 'Founded by Ada on 20 November 2026');
    assert.equal(ch.built, 'Hall built on 26 November 2026');
    assert.deepEqual(ch.members.map((m) => [m.name, m.admin, m.title, m.books]), [['Ada', true, '', []], ['Bo', false, 'Provost', ['Two']]]);
    assert.equal(cleanMemberTitle('  <i>Grand</i>\nArchivist of the Northern Reaches  '), '<i>Grand</i> Archivist o', 'as the site cleans it (LedgerGift::text): < and > as written, one line, 24 characters');
    for (const t of Object.values(HALL_BOOKS_TEXT).map((v) => (typeof v === 'function' ? v('A', 'B') : v))) {
      assert.ok(!t.includes('—'), t);
      assert.ok(!/\bwe\b|the team/i.test(t), t);
    }
  });

  it('a hall\'s street draws both; solo they say halls are online; any other street has none', () => {
    const s = street('GA51318ODPB2UF7');
    // The game walks in screen space (x - bounds.l, y - bounds.t): each foot on the floor there, said in world px.
    const screen = s.platforms.map((p) => ({ ...p, x1: p.x1 + 3000, x2: p.x2 + 3000, y1: p.y1 + 1000, y2: p.y2 + 1000 }));
    const solo = engineFor({ tsid: s.tsid, platforms: screen });
    feature.onStreetEnter(s, solo);
    assert.deepEqual(feature._state().job, '692');
    assert.deepEqual(solo.targets.map((t) => t.classId), ['hall_bookcase', 'hall_charter_wall']);
    // #1432: Archimedes Acres's Bookcase relocated off the sloping dirt cliff rim (440) onto the flat lower-right meadow (2480).
    assert.equal(solo.data.hallBooksAt, `2480,${Math.round(floorYAt(s.platforms, 2480, -55))}|-900,${Math.round(floorYAt(s.platforms, -900, -258))}`);
    assert.deepEqual(solo.targets.map((t) => [t.sprite.x, Math.round(t.sprite.y)]), [[5480, Math.round(floorYAt(screen, 5480, 945))], [2100, Math.round(floorYAt(screen, 2100, 742))]]);
    feature.runVerb(solo.targets[0], 'browse', solo);
    assert.deepEqual(solo.log, [HALL_BOOKS_TEXT.solo]);
    feature.onStreetClear(solo);
    assert.equal(solo.targets.length, 0);
    const other = engineFor();
    feature.onStreetEnter(street('GA5101HF7F429V5'), other);
    assert.equal(other.targets.length, 0);
  });
});

describe('two members at one Bookcase (a made-up site, the feature\'s windows)', () => {
  const s = JSON.parse(read('public/assets/streets/GA51318ODPB2UF7.json'));
  // One site shared by both: Ada's and Bea's pages each go to the same made-up bookcase.
  const site = demoAccount({ groupName: 'Zz Scholars', me: { id: 940, name: 'Zz Ada' } });

  it('Ada shelves a Book she bound; Bea browses, reads it page by page, takes it out; the log says who', async () => {
    dom();
    const ada = engineFor({ mode: 'multiplayer', tsid: s.tsid, platforms: s.platforms, owner: { owned: true, group: { id: 9, name: 'Zz Scholars' } } });
    feature._setAccount(site);
    feature.onStreetEnter(s, ada);
    await wait(5);
    assert.equal(ada.data.hallBooksShelf, '2', 'the shelves show the Books already there');
    giveCarriedNote(ada, note('Roots', 'Roots go down.'));
    feature.runPackVerb('note', 'bind_book', ada);
    all().find((e) => e.attrs?.['data-note']).fire('click');
    all().find((e) => e.tagName === 'FORM').fire('submit');
    assert.equal(countItem(ada.inv, BOOK_CLASS), 1);
    feature.runVerb(ada.targets[0], 'browse', ada);
    await wait(5);
    assert.match(text(modal()), /Zz Scholars's Bookcase/);
    assert.match(text(modal()), /Bookcase · 2\/60/);
    byAttr('bookShelve', '').fire('click');
    await wait(10);
    assert.equal(countItem(ada.inv, BOOK_CLASS), 0, 'it left Ada\'s pack');
    assert.match(text(modal()), /You put Roots on the shelf\./);
    assert.match(text(modal()), /Bookcase · 3\/60/);
    assert.match(text(modal()), /Zz Ada shelved Roots/);
    assert.equal(ada.data.hallBooksShelf, '3');
    assert.ok(ada.log.includes('saved'), 'saved at once');
    feature.onStreetClear(ada);

    // Bea, another member, on the same street.
    dom();
    const bea = engineFor({ mode: 'multiplayer', tsid: s.tsid, platforms: s.platforms });
    feature.onStreetEnter(s, bea);
    feature.runVerb(bea.targets[0], 'browse', bea);
    await wait(5);
    const key = all().find((e) => e.attrs?.['data-book-key'] && /Roots/.test(text(e))).attrs['data-book-key'];
    byAttr('bookRead', key).fire('click');
    await wait(5);
    assert.equal(modal().dataset.bookLeaf, '0');
    assert.match(text(modal()), /Roots.*By Zz Ada/s, 'the cover names its writer');
    button(BOOK_TEXT.next).fire('click');
    assert.match(text(modal()), /Roots go down\..*Written by Zz Ada/s);
    feature.runVerb(bea.targets[0], 'browse', bea);
    await wait(5);
    byAttr('bookTake', key).fire('click');
    await wait(10);
    assert.equal(countItem(bea.inv, BOOK_CLASS), 1, 'in Bea\'s pack now');
    assert.equal(packBooks(bea)[0].title, 'Roots');
    assert.match(text(modal()), /You took Roots out\./);
    assert.match(text(modal()), /Zz Ada took out Roots/, 'who took what is logged (this made-up site calls everyone by the one name it has)');
    assert.doesNotMatch(text(modal()).replace(/took out Roots|shelved Roots|took Roots out|put Roots/g, ''), /\bRoots\b/, 'off the shelf');
  });

  it('the charter wall: the group, its founder, the hall\'s date, members with titles and what they wrote; an administrator gives a title', async () => {
    dom();
    const ada = engineFor({ mode: 'multiplayer', tsid: s.tsid, platforms: s.platforms, owner: { owned: true, group: { id: 9, name: 'Zz Scholars' } } });
    feature._setAccount(site);
    feature.onStreetEnter(s, ada);
    feature.onTick(16, 0, ada);
    assert.equal(feature._state().charter.name, 'Zz Scholars', 'the group\'s name on the sign');
    feature.runVerb(ada.targets[1], 'read_charter', ada);
    await wait(5);
    const t = text(modal());
    assert.match(t, /Zz Scholars/);
    assert.match(t, /Founded by Mabbie Grendel on 20 November 2026/);
    assert.match(t, /Hall built on 26 November 2026/);
    assert.match(t, /No upgrades finished yet\./);
    assert.match(t, /Tinker Pot.*Archivist.*Wrote: A History of Groddle, Field Notes on Moss/s);
    const input = all().find((e) => e.tagName === 'INPUT' && /Zz Ada/.test(e.attrs['aria-label'] || ''));
    input.value = 'Provost of Moss <b>';
    all().find((e) => e.tagName === 'FORM' && e.children.includes(input)).fire('submit');
    await wait(5);
    assert.match(text(modal()), /Zz Ada is now Provost of Moss <b>\./);
  });
});

// —— The site (src/HallLibrary.php) on a throwaway database ——
function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const t = readFileSync(cfg, 'utf8');
  const def = (k) => t.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || (HAS_SITE && !existsSync(join(SITE_DIR, 'src/HallLibrary.php')) && 'the site has no HallLibrary.php (set GRODDLE_SITE_DIR to the hallbooks1203 site)')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site keeps the Bookcase and the charter (HallLibrary.php, a throwaway database)', { skip: skipDb }, () => {
  let r;
  const ADA = 940;
  const BEA = 941;
  const DI = 943;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/hall-books/hall-library.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });

  it('members only; a hall not built has no bookcase', () => {
    assert.equal(r.outsider.status, 403);
    assert.equal(r.outsider.message, 'Only its members can use what is in this hall.');
    assert.equal(r.unbuilt.status, 404);
    assert.deepEqual([r.empty.status, r.empty.body.books, r.empty.body.capacity, r.empty.body.group.name], [200, [], 60, 'Zz Scholars']);
    for (const k of ['outsiderShelve', 'readCy', 'charterCy', 'reportCy']) assert.equal(r[k].status, 403, k);
  });

  it('shelving keeps the words, word-filtered, and each page\'s writer only when their very words reached the shelver', () => {
    const ada = r.ada.body.book;
    assert.equal(r.ada.body.status, 'shelved');
    assert.deepEqual(ada.pages.map((p) => [p.title, p.author.id]), [['Roots', ADA], ['Leaves', ADA]], 'a page claiming Bea wrote it never reached Ada: Ada\'s; the blank page is no page');
    assert.equal(ada.pages[0].body, 'Roots go down.\nMostly.');
    const bea = r.bea.body.book;
    assert.equal(bea.title, '<b>Field</b> #!@$ notes', 'cleaned and filtered as a note\'s title');
    assert.deepEqual(bea.pages.map((p) => [p.title, p.author.name]), [['On moss', 'Zz Di'], ['Mine', 'Zz Bea'], ['Fake', 'Zz Bea']], 'Di\'s gift is Di\'s; a made-up writer falls back to the shelver');
    assert.deepEqual(bea.authors.map((a) => a.id), [DI, BEA]);
    assert.equal(r.adaAgain.body.book.key, ada.key, 'the same op again is the same Book');
    // Lane bookcraft (I428): the cover colour is kept beside the words; none sent is blue.
    assert.deepEqual([ada.cover, bea.cover], ['blue', 'plum']);
    assert.equal(r.adaAgain.body.book.title, 'Groddle Botany');
    assert.deepEqual([r.blank.status, r.blank.body.why], [409, 'empty']);
    assert.equal(r.bad.status, 400);
  });

  it('lists its Books by title and author, and logs each shelving and taking out', () => {
    const listed = r.listed.body.books.map((b) => [b.title, b.authors.map((a) => a.name), b.pages, b.cover]);
    assert.deepEqual(listed.sort(), [['Groddle Botany', ['Zz Ada'], 2, 'blue'], ['<b>Field</b> #!@$ notes', ['Zz Di', 'Zz Bea'], 3, 'plum']].sort());
    assert.deepEqual(r.afterTake.body.books.map((b) => b.title), ['<b>Field</b> #!@$ notes'], 'a Book taken out is off the shelf');
    assert.deepEqual(r.afterTake.body.log.map((l) => [l.what, l.title, l.who.name]), [['took', 'Groddle Botany', 'Zz Bea'], ['shelved', '<b>Field</b> #!@$ notes', 'Zz Bea'], ['shelved', 'Groddle Botany', 'Zz Ada']]);
  });

  it('the first to take a Book out has it; the same taker again is answered as before; anyone else hears it is gone', () => {
    assert.deepEqual([r.takeBea.status, r.takeBea.body.status, r.takeBea.body.book.title], [200, 'taken', 'Groddle Botany']);
    assert.equal(r.takeBea.body.book.pages.length, 2, 'with its pages');
    assert.equal(r.takeBeaAgain.body.status, 'taken');
    assert.deepEqual([r.takeDi.status, r.takeDi.body.why, r.takeDi.body.text], [409, 'gone', 'Someone else took that book out.']);
    assert.equal(r.readDi.status, 200);
  });

  it('a Book taken out comes back with the words and writers the site kept; another key is a new Book', () => {
    const back = r.back.body.book;
    assert.equal(back.key, r.ada.body.book.key);
    assert.equal(back.title, 'Groddle Botany');
    assert.deepEqual(back.pages.map((p) => [p.title, p.author.name]), [['Roots', 'Zz Ada'], ['Leaves', 'Zz Ada']]);
    assert.equal(back.shelvedBy.name, 'Zz Bea');
    assert.equal(back.cover, 'navy', 'a Book taken out comes back in the cover its holder gave it (I428)');
    assert.equal(r.notHers.body.book.cover, 'blue', 'a colour not in the list is blue');
    // I428: the picture on it: the shelver's, by item; an address is none; an older game leaves it, '' takes it off.
    assert.deepEqual([r.ada.body.book.pic, r.bea.body.book.pic, back.pic, r.notHers.body.book.pic], ['', 'cherry', 'mountain_lantern', '']);
    assert.deepEqual([r.picOlder, r.picOff], ['mountain_lantern', '']);
    assert.notEqual(r.notHers.body.book.key, r.bea.body.book.key);
    assert.deepEqual(r.notHers.body.book.authors.map((a) => a.name), ['Zz Di']);
  });

  it('the charter: founder, founding and hall dates, members (administrators first) with titles and their publications', () => {
    const c = r.charter.body;
    assert.deepEqual([c.group.name, c.group.founder.name, c.group.founded, c.builtAt, c.upgrades], ['Zz Scholars', 'Zz Ada', '2026-11-20T10:00:00Z', '2026-11-26T12:30:00Z', []]);
    assert.deepEqual(c.members.map((m) => [m.name, m.role, m.title]), [['Zz Ada', 'admin', ''], ['Zz Bea', 'member', 'Provost of the Grand Uni'], ['Zz Di', 'member', '#!@$ <i>Archivist</i>']]);
    assert.deepEqual(c.members[0].books.map((b) => b.title), ['Groddle Botany'], 'on the shelf or out, it is still hers');
    assert.deepEqual(c.members[2].books.map((b) => b.title).sort(), ['<b>Field</b> #!@$ notes', 'Copy'], 'Di wrote a page of each');
    assert.equal(c.admin, false, 'Di is no administrator');
  });

  it('the charter lists the hall\'s finished upgrades with their dates, as the realtime server keeps them', () => {
    assert.equal(r.charterUpgrades.status, 200);
    assert.deepEqual(r.charterUpgrades.body.upgrades, [
      { id: 'garden', label: 'Community Garden', at: '2026-11-28T09:00:00Z' },
      { id: 'mining', label: 'Mining Area', at: '2026-11-30T15:45:00Z' },
    ], 'oldest first; one finished before this hall was built and an unknown one are left out');
    // The charter asks the server for the upgrades once (and, with the hall goals on since v0.100.0, for the fulfilled requests).
    const upgradesAsked = r.charterAsked.filter((o) => /[?&]call=hall_upgrades\b/.test(o.url));
    assert.equal(upgradesAsked.length, 1);
    assert.deepEqual(upgradesAsked[0].body, { job: '692' });
    assert.ok(r.charterAsked.every((o) => /[?&]call=hall_(upgrades|goals)\b/.test(o.url)), JSON.stringify(r.charterAsked.map((o) => o.url)));
    const rows = charterRows(r.charterUpgrades.body);
    assert.deepEqual(rows.upgrades, ['Community Garden, finished on 28 November 2026', 'Mining Area, finished on 30 November 2026']);
  });

  it('titles: the administrators give them; a member cannot; only to members; short and filtered', () => {
    assert.equal(r.titleAda.status, 200);
    assert.equal(r.titleBea.status, 403);
    assert.equal(r.titleBea.message, 'Only the group\'s administrators can give titles.');
    assert.equal(r.titleOutsider.status, 404);
    assert.deepEqual(r.titleClear.body.members.find((m) => m.id === DI).title, '');
  });

  it('a member reports a Book once; the ticket has every page and who wrote it', () => {
    assert.deepEqual([r.report.status, r.report.body.status], [201, 'reported']);
    assert.deepEqual(r.reportAgain.body, { status: 'already' });
    assert.match(r.ticket, /^Reporting a book in Zz Scholars's Group Hall/);
    assert.match(r.ticket, /Page 1: On moss \(written by Zz Di\)\nMoss grows on the north side\./);
    assert.match(r.ticket, /Why: Not nice\./);
  });

  it('a copied page stays a copy on the shelf: its copier the shelver, or another only when their very words reached them (callfixes)', () => {
    const pages = r.copied.body.book.pages;
    assert.deepEqual(pages.map((p) => [p.title, p.author.id, p.copier?.id ?? 0]), [['Lost', DI, DI], ['Claimed', DI, DI], ['Plain', DI, 0]], 'a made-up copier falls back to the shelver, as a writer does; a page no copy has none');
    assert.deepEqual(r.copiedTaken.body.book.pages.map((p) => p.copier?.name ?? ''), ['Zz Di', 'Zz Di', '']);
    // Taken out, as the game keeps it: still a copy (js/books.js bookFromSite).
    assert.deepEqual(bookFromSite(r.copiedTaken.body.book, BEA).pages.map((p) => [p.copiedBy || '', p.copierName || '']), [['player:943', 'Zz Di'], ['player:943', 'Zz Di'], ['', '']]);
  });

  it('a Book taken out and unbound ends its record: only its taker, never one on a shelf; no dead entry is left (callfixes)', () => {
    assert.deepEqual([r.unbindShelved.status, r.unbindShelved.body.why], [409, 'kept'], 'a Book on a shelf stays');
    assert.equal(r.unbindKeptShelved, 'shelved');
    assert.deepEqual([r.unbindOther.status, r.unbindOther.body.why, r.unbindOther.body.text], [409, 'kept', 'That book is not out with you.'], 'out with Bea, not Di');
    assert.deepEqual([r.unbindTaker.status, r.unbindTaker.body], [200, { status: 'ended' }]);
    assert.deepEqual([r.unbindAgain.status, r.unbindAgain.body], [200, { status: 'ended' }], 'asked again (a retry): already ended');
    assert.equal(r.unbindLeft, 0, 'its row is gone');
    assert.equal(r.unbindRead.status, 404);
    assert.equal(r.unbindLibrary.body.books.some((b) => b.title === 'Copies'), false);
    assert.deepEqual(r.unbindCharter.body.members.find((m) => m.id === DI).books.map((b) => b.title).sort(), ['<b>Field</b> #!@$ notes', 'Copy'], 'no longer listed among Di\'s publications');
  });

  it('its tables are declared under the site\'s own names', () => {
    const manifest = JSON.parse(readFileSync(join(SITE_DIR, 'minn.json'), 'utf8'));
    for (const t of ['groddle_hall_books', 'groddle_hall_book_log', 'groddle_hall_book_reports', 'groddle_group_titles']) assert.ok(manifest.tables[t], t);
    assert.ok(manifest.tables.groddle_hall_book_log.includes('UNIQUE KEY op (op)'), 'one shelving an op');
  });
});
