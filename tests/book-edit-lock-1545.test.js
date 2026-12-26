/**
 * #1545 (Austin 2026-12-18, pick A): "Edit pages in the book view, and an author-only Lock. The author
 * edits a page in place. A locked book can't be unbound or edited by anyone else, and the book shows that
 * it is locked."
 *
 * - Edit (js/books.js pageEditVerb, editBookPage): a page of a Book you hold that Write on would let you
 *   change (a page you wrote, Penpersonship, a working Quill) has Edit in the reader; it turns into a
 *   title field and a text field in place, Save and Cancel; cleaned as Write on cleans a note; one Quill
 *   use; the Book stays one Book with the same pages (nothing made).
 * - Lock: the Book's binder (the site's binderOf) locks or unlocks it; locked, the site refuses page
 *   edits and unbinding to everyone else wherever the Book goes, and the reader shows a small padlock
 *   with its words as the tooltip.
 * - The site on a throwaway database (tests/fixtures/hall-books/book-lock-1545.php): every refusal.
 *
 * Run: node --test tests/book-edit-lock-1545.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { BOOK_CLASS, BOOK_TEXT, bindBook, bookLock, editBookPage, lockMarkText, lockVerb, lockedOut, pageEditVerb } from '../public/js/books.js?v=a5500ec0';
import { NOTE_TEXT } from '../public/js/street-furniture.js?v=dd98b77c';
import { bindToolInventory, copyTags, createToolConditionState, getToolCondition, setCopyTag } from '../public/js/tools.js?v=0ee68ad3';
import { addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { hallBooksFeature as feature, packBooks, unbindHeldBook } from '../public/js/features/hall-books-feature.js?v=8140505a';
import { FakeEl, fakePixi } from './fake-scene.js';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const ADA = 940;
const BEA = 941;

// —— A small DOM (as tests/books-craft-1182-1183.test.js) ——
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
const byData = (k) => all().find((e) => e.dataset && Object.hasOwn(e.dataset, k));
const byAttr = (k, v) => all().find((e) => e.attrs?.[k] === v);
const leaf = () => all().find((e) => e.dataset?.bookLeaf !== undefined)?.dataset.bookLeaf;
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));

function engineFor({ mode = 'solo', me = ADA, learned = ['penmanship_1'], quill = true } = {}) {
  const inv = {};
  const toolState = createToolConditionState();
  bindToolInventory(toolState, inv);
  if (quill) addItem(inv, 'quill', 1);
  const log = [];
  return {
    mode,
    inv,
    toolState,
    learnedSkills: learned,
    playerLabel: 'Zz Ada',
    log,
    refreshPack: () => {},
    toast: (t) => log.push(`toast:${t}`),
    pushActivity: (t) => log.push(t),
    setData: () => {},
    save: () => log.push('saved'),
    updateHud: () => {},
    playSound: () => {},
    param: () => null,
    query: (hook) => (hook === 'realtimeClient' ? { me: { id: me } } : hook === 'packRoom' ? 99 : null),
  };
}

const note = (title, text, lastEditor = 'player', extra = {}) => ({ title, body: text, lastEditor, lastEdited: 1700000000, ...extra });
const BOTANY = () => bindBook([note('Roots', 'Roots go down.'), note('Moss', 'Moss grows north.', 'player:943', { authorName: 'Zz Di' }), note('Leaves', 'Leaves go up, mostyl.')], 'Groddle Botany', { cover: 'forest' }).book;
const PEN = { learned: ['penmanship_1'], quillWorking: true };

function hold(engine, words) {
  addItem(engine.inv, BOOK_CLASS, 1);
  setCopyTag(engine.toolState, BOOK_CLASS, countItem(engine.inv, BOOK_CLASS) - 1, words);
}

/** A site as Books.php answers: one record, its binder and lock; every call noted. */
function fakeSite({ key = '00000000000000c1', binder = ADA, locked = false, words = BOTANY(), down = false } = {}) {
  const calls = [];
  const pages = words.pages.map((p) => ({ title: p.title, body: p.body, author: p.by === 'player' ? { id: ADA, name: 'Zz Ada' } : { id: 943, name: 'Zz Di' } }));
  const rec = { key, title: words.title, cover: 'forest', locked, binder };
  const out = () => ({ key, title: rec.title, cover: rec.cover, pages: pages.map((p) => ({ ...p })), locked: rec.locked, boundBy: { id: rec.binder, name: rec.binder === ADA ? 'Zz Ada' : 'Zz Bea' } });
  const refuse = (why, text) => Object.assign(new Error(text), { status: 409, data: { status: 'refused', why, text } });
  return {
    calls,
    rec,
    me: ADA,
    async book(k) {
      calls.push(['book', k]);
      if (down) throw Object.assign(new Error('The Groddle site is not answering'), { status: 0 });
      if (k !== key) throw Object.assign(new Error('That book is no more.'), { status: 404 });
      return out();
    },
    async lockBook(k, l) {
      calls.push(['lock', k, l]);
      if (rec.binder !== this.me) throw refuse('not-binder', 'Only the one who bound this book can lock it.');
      rec.locked = l;
      return { status: l ? 'locked' : 'unlocked', book: out() };
    },
    async editBookPage(k, n, w) {
      calls.push(['edit', k, n, w]);
      if (rec.locked && rec.binder !== this.me) throw refuse('locked', BOOK_TEXT.lockedNo);
      if (pages[n - 1]?.author?.id !== this.me) throw refuse('not-yours', BOOK_TEXT.editNotYours);
      Object.assign(pages[n - 1], w);
      return { status: 'edited', book: out() };
    },
    async unbindHallBook(k) {
      calls.push(['unbind', k]);
      return { status: 'refused', why: 'kept' };
    },
  };
}

afterEach(() => {
  feature._reset();
});

describe('the rules (js/books.js)', () => {
  it('Edit is Write on\'s: your own page with a pen; another\'s page has none; locked or not yet published says why', () => {
    const book = BOTANY();
    assert.deepEqual(pageEditVerb(book, 0, PEN), { id: 'edit_page', label: 'Edit', tooltip: BOOK_TEXT.editTip, enabled: true, reason: '' });
    assert.equal(pageEditVerb(book, 1, PEN), null, 'Zz Di wrote page 2: no Edit for you');
    assert.equal(pageEditVerb(book, 9, PEN), null, 'no such page');
    assert.equal(pageEditVerb(book, 0, { learned: [], quillWorking: true }).reason, NOTE_TEXT.needPenmanship);
    assert.equal(pageEditVerb(book, 0, { learned: ['penmanship_1'], quillWorking: false }).reason, NOTE_TEXT.needQuill);
    assert.equal(pageEditVerb(book, 0, { ...PEN, locked: true }).reason, BOOK_TEXT.lockedNo);
    assert.equal(pageEditVerb(book, 0, { ...PEN, waiting: true }).reason, BOOK_TEXT.editWait);
    // A copied page of another's (callfixes) stays not yours, as its note would.
    const copied = { ...book, pages: [{ ...book.pages[1], copiedBy: 'player' }, ...book.pages.slice(1)] };
    assert.equal(pageEditVerb(copied, 0, PEN), null);
  });

  it('the edit changes that one page in place: cleaned as a note, yours, the rest as it was; nothing added or dropped', () => {
    const book = { ...BOTANY(), key: '00000000000000c1', boundAt: 5 };
    const out = editBookPage(book, 2, { title: 'Leaves', body: 'Leaves go up, mostly.' }, PEN);
    assert.equal(out.ok, true);
    assert.equal(out.book.pages.length, 3);
    assert.deepEqual(out.book.pages.map((p) => p.body), ['Roots go down.', 'Moss grows north.', 'Leaves go up, mostly.']);
    assert.deepEqual(out.book.pages.map((p) => p.by), ['player', 'player:943', 'player']);
    assert.deepEqual([out.book.key, out.book.cover, out.book.boundAt, out.book.title], ['00000000000000c1', 'forest', 5, 'Groddle Botany']);
    assert.deepEqual(out.costs, { quillWear: 1 });
    const long = editBookPage(book, 0, { title: 'T'.repeat(400), body: 'b'.repeat(3000) }, PEN);
    assert.deepEqual([long.book.pages[0].title.length, long.book.pages[0].body.length], [150, 1000], 'a note\'s limits');
    assert.deepEqual(editBookPage(book, 0, { title: 'Roots', body: 'Roots go down.' }, PEN).costs, { quillWear: 0 }, 'unchanged costs nothing');
    assert.equal(editBookPage(book, 0, { title: 'Roots', body: 'Roots go down.' }, PEN).unchanged, true);
    assert.deepEqual(editBookPage(book, 0, { title: ' ', body: '' }, PEN), { ok: false, error: BOOK_TEXT.editBlank });
    assert.deepEqual(editBookPage(book, 1, { title: 'Mine', body: 'Now.' }, PEN), { ok: false, error: BOOK_TEXT.editNotYours });
    assert.deepEqual(editBookPage(book, 0, { title: 'X', body: 'Y' }, { ...PEN, locked: true }), { ok: false, error: BOOK_TEXT.lockedNo });
  });

  it('the lock: its binder alone has Lock and Unlock; the mark says who locked it; locked out is anyone else', () => {
    const mine = bookLock({ locked: true, boundBy: { id: ADA, name: 'Zz Ada' } }, ADA);
    const theirs = bookLock({ locked: true, boundBy: { id: BEA, name: 'Zz Bea' } }, ADA);
    assert.deepEqual(mine, { locked: true, by: { id: ADA, name: 'Zz Ada' }, mine: true });
    assert.equal(bookLock({ title: 'no word of a lock' }, ADA), null);
    assert.equal(lockVerb(mine).label, 'Unlock');
    assert.equal(lockVerb({ ...mine, locked: false }).label, 'Lock');
    assert.equal(lockVerb(theirs), null);
    assert.equal(lockVerb(null), null);
    assert.equal(lockMarkText(mine), BOOK_TEXT.lockedMine);
    assert.equal(lockMarkText(theirs), 'Locked by Zz Bea. Only they can change its pages or unbind it.');
    assert.equal(lockMarkText({ ...theirs, locked: false }), '');
    assert.deepEqual([lockedOut(mine), lockedOut(theirs), lockedOut(null)], [false, true, false]);
  });

  it('player words: no em or en dashes; the windows write text only (no innerHTML in book-view.js)', () => {
    for (const [k, v] of Object.entries(BOOK_TEXT)) {
      const s = typeof v === 'function' ? v('Zz', 'Groddle Botany') : v;
      assert.doesNotMatch(String(s), /[–—]/, k);
    }
    assert.doesNotMatch(readFileSync(join(root, 'public/js/book-view.js'), 'utf8'), /innerHTML/);
  });
});

describe('the reader: Edit in place (solo, a Book of your pack)', () => {
  it('Edit turns the page into fields; Save changes the copy, one Quill use, back on the same page; the Book stays one Book', async () => {
    dom();
    const engine = engineFor();
    hold(engine, BOTANY());
    const wear = getToolCondition(engine.toolState, 'quill').remaining;
    feature.runPackVerb(BOOK_CLASS, 'read_book', engine);
    assert.equal(byData('bookEdit'), undefined, 'the cover has no Edit');
    all().find((e) => e.textContent === BOOK_TEXT.next).fire('click');
    assert.equal(leaf(), '1');
    const edit = byData('bookEdit');
    assert.ok(edit, 'page 1 is yours: Edit');
    edit.fire('click');
    const form = byAttr('data-book-page-edit', '1');
    assert.ok(form, 'the page is a form now, in the same window');
    const title = byAttr('id', 'book-page-title');
    const text = byAttr('id', 'book-page-body');
    assert.deepEqual([title.value, text.value, title.attrs.maxlength, text.attrs.maxlength], ['Roots', 'Roots go down.', '150', '1000']);
    text.value = 'Roots go down, into the dark.';
    form.fire('submit');
    await tick();
    assert.equal(packBooks(engine)[0].pages[0].body, 'Roots go down, into the dark.');
    assert.equal(packBooks(engine)[0].pages.length, 3);
    assert.deepEqual([countItem(engine.inv, BOOK_CLASS), countItem(engine.inv, 'note')], [1, 0], 'no page made, no note made');
    assert.equal(getToolCondition(engine.toolState, 'quill').remaining, wear - 1, 'one Quill use, as Write on');
    assert.ok(engine.log.includes('You changed "Roots" in Groddle Botany.'));
    assert.equal(leaf(), '1', 'back on the page it was');
    assert.equal(byAttr('data-book-page-edit', '1'), undefined);
  });

  it('page 2 (Zz Di\'s) has no Edit; Cancel leaves the page as it was; no pen, Edit is off with why', () => {
    dom();
    const engine = engineFor({ learned: [] });
    hold(engine, BOTANY());
    feature.runPackVerb(BOOK_CLASS, 'read_book', engine);
    all().find((e) => e.textContent === BOOK_TEXT.next).fire('click');
    const off = byData('bookEdit');
    assert.equal(off.attrs['data-why-off'], NOTE_TEXT.needPenmanship, 'off, and says why');
    off.fire('click');
    assert.equal(byAttr('data-book-page-edit', '1'), undefined, 'an off Edit opens nothing');
    dom();
    engine.learnedSkills = ['penmanship_1'];
    feature.runPackVerb(BOOK_CLASS, 'read_book', engine);
    all().find((e) => e.textContent === BOOK_TEXT.next).fire('click');
    all().find((e) => e.textContent === BOOK_TEXT.next).fire('click');
    assert.equal(leaf(), '2');
    assert.equal(byData('bookEdit'), undefined, 'not yours: no Edit');
    all().find((e) => e.textContent === BOOK_TEXT.prev).fire('click');
    byData('bookEdit').fire('click');
    byAttr('id', 'book-page-body').value = 'Something else.';
    byData('bookEditCancel').fire('click');
    assert.equal(leaf(), '1');
    assert.equal(packBooks(engine)[0].pages[0].body, 'Roots go down.');
  });

  it('a Book on the ground or a shelf reads without Edit (only a Book you hold changes)', () => {
    dom();
    const engine = engineFor();
    const words = BOTANY();
    // readBook without held, as the ground and the Bookcase call it.
    feature.runVerbOverride({ state: { classTsid: BOOK_CLASS, tags: [words] } }, 'book_read', engine);
    all().find((e) => e.textContent === BOOK_TEXT.next).fire('click');
    assert.equal(byData('bookEdit'), undefined);
  });
});

describe('online: the site keeps the lock (a fake Books.php)', () => {
  const keyed = () => ({ ...BOTANY(), key: '00000000000000c1' });

  it('its binder sees Lock on the cover; locking shows the padlock with its words', async () => {
    dom();
    const site = fakeSite();
    feature._setAccount(site);
    const engine = engineFor({ mode: 'multiplayer' });
    hold(engine, keyed());
    feature.runPackVerb(BOOK_CLASS, 'read_book', engine);
    await tick();
    const toggle = byData('bookLockToggle');
    assert.equal(toggle?.textContent, 'Lock');
    assert.equal(byAttr('data-book-lock', ''), undefined, 'not locked: no mark');
    toggle.fire('click');
    await tick();
    assert.deepEqual(site.calls.find((c) => c[0] === 'lock'), ['lock', '00000000000000c1', true]);
    const mark = byAttr('data-book-lock', '');
    assert.ok(mark, 'the padlock');
    assert.equal(mark.attrs.title, BOOK_TEXT.lockedMine);
    assert.equal(mark.attrs['aria-label'], BOOK_TEXT.lockedMine);
    assert.equal(byData('bookLockToggle').textContent, 'Unlock');
    assert.ok(engine.log.includes('You locked Groddle Botany.'));
  });

  it('locked by another: no Lock for you, the mark names them, Edit is off and the site refuses it anyway', async () => {
    dom();
    const site = fakeSite({ binder: BEA, locked: true });
    feature._setAccount(site);
    const engine = engineFor({ mode: 'multiplayer' });
    hold(engine, keyed());
    feature.runPackVerb(BOOK_CLASS, 'read_book', engine);
    await tick();
    assert.equal(byData('bookLockToggle'), undefined, 'only its binder locks or unlocks');
    assert.equal(byAttr('data-book-lock', '').attrs.title, 'Locked by Zz Bea. Only they can change its pages or unbind it.');
    all().find((e) => e.textContent === BOOK_TEXT.next).fire('click');
    assert.equal(byAttr('data-book-lock', '').attrs.title, 'Locked by Zz Bea. Only they can change its pages or unbind it.', 'on every page');
    assert.equal(byData('bookEdit').attrs['data-why-off'], BOOK_TEXT.lockedNo, 'your own page: Edit is there, off, and says why');
  });

  it('unlocked, your page saves at the site first and the copy takes its words; a site refusal changes nothing', async () => {
    dom();
    const site = fakeSite();
    feature._setAccount(site);
    const engine = engineFor({ mode: 'multiplayer' });
    hold(engine, keyed());
    feature.runPackVerb(BOOK_CLASS, 'read_book', engine);
    await tick();
    all().find((e) => e.textContent === BOOK_TEXT.next).fire('click');
    byData('bookEdit').fire('click');
    byAttr('id', 'book-page-body').value = 'Roots go deep.';
    byAttr('data-book-page-edit', '1').fire('submit');
    await tick();
    assert.deepEqual(site.calls.find((c) => c[0] === 'edit'), ['edit', '00000000000000c1', 1, { title: 'Roots', body: 'Roots go deep.' }]);
    assert.equal(packBooks(engine)[0].pages[0].body, 'Roots go deep.');
    assert.equal(packBooks(engine)[0].key, '00000000000000c1', 'the same Book, the same key');
    // The site refuses (its binder locked it meanwhile): the copy stays, no Quill use.
    site.rec.binder = BEA;
    site.rec.locked = true;
    const before = JSON.stringify(copyTags(engine.toolState, BOOK_CLASS));
    const wear = getToolCondition(engine.toolState, 'quill').remaining;
    byData('bookEdit').fire('click');
    byAttr('id', 'book-page-body').value = 'Sneaky.';
    byAttr('data-book-page-edit', '1').fire('submit');
    await tick();
    assert.equal(JSON.stringify(copyTags(engine.toolState, BOOK_CLASS)), before);
    assert.equal(getToolCondition(engine.toolState, 'quill').remaining, wear);
    assert.equal(byAttr('data-book-page-edit', '1').children.find((c) => c.attrs?.role === 'status').textContent, BOOK_TEXT.lockedNo);
  });

  it('a Book with no key yet online: Edit waits for it (so no second record is published)', async () => {
    dom();
    feature._setAccount(fakeSite());
    const engine = engineFor({ mode: 'multiplayer' });
    hold(engine, BOTANY());
    feature.runPackVerb(BOOK_CLASS, 'read_book', engine);
    all().find((e) => e.textContent === BOOK_TEXT.next).fire('click');
    assert.equal(byData('bookEdit').attrs['data-why-off'], BOOK_TEXT.editWait);
  });

  it('Unbind asks the site first: locked by another, it stays bound; its binder unbinds; the site down, it stays bound', async () => {
    const run = async (opts) => {
      const site = fakeSite(opts);
      feature._reset();
      feature._setAccount(site);
      const engine = engineFor({ mode: 'multiplayer' });
      hold(engine, keyed());
      const out = await unbindHeldBook(engine, 0);
      return { out, books: countItem(engine.inv, BOOK_CLASS), notes: countItem(engine.inv, 'note'), log: engine.log, last: feature._travel().last, calls: site.calls };
    };
    const theirs = await run({ binder: BEA, locked: true });
    assert.deepEqual([theirs.out, theirs.books, theirs.notes, theirs.last], [false, 1, 0, 'unbind:locked']);
    assert.ok(theirs.log.includes(`toast:${BOOK_TEXT.lockedNo}`));
    const mine = await run({ binder: ADA, locked: true });
    assert.deepEqual([mine.out, mine.books, mine.notes], [true, 0, 3]);
    const open = await run({ binder: BEA, locked: false });
    assert.deepEqual([open.out, open.books, open.notes], [true, 0, 3]);
    const down = await run({ down: true });
    assert.deepEqual([down.out, down.books, down.notes, down.last], [false, 1, 0, 'unbind:offline']);
    const gone = await run({ key: 'ffffffffffffffff' });
    assert.deepEqual([gone.out, gone.books, gone.notes], [true, 0, 3], 'no record (404): nothing keeps it locked');
  });

  it('two Unbinds at once unbind once (no pages twice)', async () => {
    const site = fakeSite();
    feature._setAccount(site);
    const engine = engineFor({ mode: 'multiplayer' });
    hold(engine, keyed());
    const [a, b] = await Promise.all([unbindHeldBook(engine, 0), unbindHeldBook(engine, 0)]);
    assert.deepEqual([a, b], [true, false]);
    assert.deepEqual([countItem(engine.inv, BOOK_CLASS), countItem(engine.inv, 'note')], [0, 3]);
  });
});

// —— The site (src/Books.php lock / editPage, src/HallLibrary.php unbound) on a throwaway database ——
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
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site refuses edits and unbinding of a locked Book to all but its binder (a throwaway database)', { skip: skipDb }, () => {
  let r;
  const SADA = 960;
  const SBEA = 961;
  const said = (a) => [a.status, a.said ?? a.why];
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/hall-books/book-lock-1545.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });

  it('ran clean and dropped its database', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('who binds it may lock it: the publisher is its binder; nobody else, and a bad body is no lock', () => {
    assert.deepEqual([r.made.boundBy, r.made.locked, r.made.row.binder_id, r.made.row.locked], [SADA, false, SADA, 0]);
    assert.deepEqual(said(r.lockBea), [409, 'refused']);
    assert.equal(r.lockBea.why, 'not-binder');
    assert.equal(r.lockCy.why, 'not-binder');
    assert.equal(r.lockBad.status, 400);
    assert.deepEqual([r.lockAda.status, r.lockAda.said, r.lockAda.locked], [200, 'locked', true]);
    assert.deepEqual(r.readLocked, { locked: true, boundBy: SADA }, 'anyone reading it sees the lock and its binder');
  });

  it('locked: another writer may not change their page nor unbind it; its binder changes their own page only', () => {
    assert.deepEqual([r.editBeaLocked.status, r.editBeaLocked.why], [409, 'locked']);
    assert.deepEqual([r.unbindBeaLocked.status, r.unbindBeaLocked.why], [409, 'locked']);
    assert.deepEqual([r.editAda.status, r.editAda.said], [200, 'edited']);
    assert.deepEqual(r.afterAda.authors, [SADA, SBEA], 'every page keeps its writer');
    assert.equal(r.afterAda.titles[0], '<b>Roots</b>', 'cleaned as publishing cleans a page (< and > as written)');
    assert.equal(r.afterAda.len, 1000, 'a note\'s length');
    assert.equal(r.afterAda.row.page_count, 2, 'no page added or dropped');
    assert.equal(r.editAdaSame.said, 'unchanged');
    assert.deepEqual([r.editAdaOthers.status, r.editAdaOthers.why], [409, 'not-yours'], 'the binder does not write on another\'s page');
    assert.deepEqual([r.editBlank.status, r.editBlank.why], [409, 'blank']);
    assert.deepEqual(r.editNoPage, [400, 400, 400]);
    assert.equal(r.editMissing, 404);
  });

  it('moving it keeps the lock: published again with its key, shelved by another, taken out by another', () => {
    assert.deepEqual([r.republish.status, r.republish.locked], [200, true]);
    assert.equal(r.shelve, 'shelved');
    assert.deepEqual([r.afterShelve.binder_id, r.afterShelve.locked], [SADA, 1], 'the shelver is not its binder');
    assert.equal(r.editShelved.why, 'shelved', 'on a shelf nobody changes it');
    assert.equal(r.take, 'taken');
    assert.equal(r.editBeaTaken.why, 'locked');
    assert.equal(r.editAdaTaken.why, 'kept', 'out with Bea: not changed under her');
    assert.equal(r.unbindBeaTaken.why, 'locked', 'taken out by Bea, still not hers to unbind');
    assert.deepEqual([r.stillThere.status, r.stillThere.taker_id, r.stillThere.locked], ['taken', SBEA, 1]);
  });

  it('unlocked by its binder (only): the other writer changes their page, and the taker unbinds it as before', () => {
    assert.equal(r.unlockBea.why, 'not-binder');
    assert.deepEqual([r.unlockAda.said, r.unlockAda.locked], ['unlocked', false]);
    assert.equal(r.editBeaOpen.said, 'edited');
    assert.deepEqual(r.afterBea.bodies[1], 'Leaves go up, mostly.');
    assert.deepEqual(r.afterBea.authors, [SADA, SBEA]);
    assert.deepEqual(r.unbindBeaOpen.said, 'ended');
    assert.equal(r.gone, null);
  });

  it('a record from before binder_id: its first publish names its binder; a copy is its copier\'s own, unlocked Book', () => {
    assert.equal(r.legacy.boundBy, SBEA);
    assert.equal(r.legacy.lockAda.why, 'not-binder');
    assert.equal(r.legacy.lockBea.said, 'locked');
    assert.deepEqual([r.legacy.row.binder_id, r.legacy.row.locked], [SBEA, 1], 'kept on the record from then on');
    assert.deepEqual([r.copy.boundBy, r.copy.locked, r.copy.author], [SBEA, false, SADA]);
    assert.equal(r.copy.editBea.why, 'not-yours', 'a copied page stays its writer\'s');
    assert.deepEqual(r.removed, [404, 404]);
  });
});
