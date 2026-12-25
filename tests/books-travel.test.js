/**
 * Austin 2026-12-12: "I think we need to expand books to work everywhere like normal items" (reversing
 * the v0.105.0 rule of #1201 #1207; #1248: an extra copy of your own Book back on your home Bookcase).
 *
 * A Book travels as its site key alone ({ key, cover? }: js/copy-tags.js `book`, the one carried form
 * on every path), its words kept at the site (groddle-afternoon-site src/Books.php):
 * - The game: online each Book of the pack with no key is published, and one that came as a key reads
 *   its words from the site (js/book-travel.js, features/hall-books-feature.js); until it has its key
 *   every way to another player says BOOK_WAIT. A drop, a gift, a trade, a letter, an auction, a parcel
 *   carry the key; whoever gets it reads the same words. A visitor sees and reads one on your shelf.
 * - The site, on a throwaway database (tests/fixtures/hall-books/book-travel.php): publishing with each
 *   page's writer checked, reading by key, every path's carried form, a house floor and a visitor's
 *   view, the ledger's value, transforms and one-time seed, and the Bookcase keeping the same record.
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/books-travel.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { FakeEl, fakePixi } from './fake-scene.js';
import { BOOK_CLASS, bindBook, copyBook, shelvePayload } from '../public/js/books.js?v=86e602b5';
import { bookAwaitsWords, cleanCopyTagOf } from '../public/js/copy-tags.js?v=0824b483';
import { arrivedCopyTag, bindToolInventory, copyTags, createToolConditionState, leavingCopyTag, setCopyTag } from '../public/js/tools.js?v=bcb5bbee';
import { leavingWire, receiveWire } from '../public/js/copy-picks.js?v=c302aa6b';
import { addItem } from '../public/js/inventory.js?v=f2b875a0';
import { BOOK_WAIT, keptLine } from '../public/js/kept-with-you.js?v=62cbfd95';
import { bookNeedsKey, bookOp, findCopy, nextBookTask, publishBody, wordsFromRecord } from '../public/js/book-travel.js?v=57a97e2f';
import { hallBooksFeature as feature } from '../public/js/features/hall-books-feature.js?v=4fa25d0b';
import { normalizeOwnerStacks, ownerStacksFor } from '../public/js/neighbours-mp.js?v=d03e6f67';
import { normalizeGroundStack, shareReason } from '../public/js/drops-mp.js?v=83d46875';
import { giveReason } from '../public/js/gifts.js?v=efa86d5e';
import { untradeableReason } from '../public/js/trade.js?v=30b17edd';
import { mailAttachSlots } from '../public/js/mailbox.js?v=4d01dc78';
import { auctionable } from '../public/js/auctions.js?v=69b680f6';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const root = join(import.meta.dirname, '..');
const table = JSON.parse(readFileSync(join(root, 'public/assets/content/trade-items.json'), 'utf8'));
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const KEY = '0123456789abcdef';
const ADA = 940;
const BEA = 941;
const note = (title, body, lastEditor = 'player') => ({ title, body, lastEditor, lastEdited: 1700000000 });

// —— A small DOM, so the reader window can open ——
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
globalThis.PIXI = fakePixi;
function dom() {
  const body = new El('body');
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

/** A player's game: its pack, online unless `mode` says solo. */
function engineFor({ mode = 'multiplayer', me = ADA } = {}) {
  const inv = {};
  const toolState = createToolConditionState();
  bindToolInventory(toolState, inv);
  const data = {};
  const log = [];
  return {
    mode,
    inv,
    toolState,
    data,
    log,
    learnedSkills: ['penmanship_1'],
    refreshPack: () => {},
    save: () => log.push('saved'),
    toast: (t) => log.push(t),
    setData: (k, v) => { data[k] = v; },
    query: (hook) => (hook === 'realtimeClient' ? { me: { id: me }, state: 'online' } : null),
  };
}
function giveBook(engine, words) {
  addItem(engine.inv, BOOK_CLASS, 1);
  setCopyTag(engine.toolState, BOOK_CLASS, copyTags(engine.toolState, BOOK_CLASS).length - 1, words);
}

/** The site as Books.php answers: publishing keeps the words under a key; reading answers them. */
function fakeSite(by = ADA) {
  const kept = new Map();
  const calls = [];
  let n = 0;
  const record = (key, book, from) => ({
    key,
    title: book.title,
    cover: book.cover || 'blue',
    pages: book.pages.map((p) => ({ title: p.title, body: p.body, author: { id: p.author || by, name: p.author ? `Zz ${p.author}` : 'Zz Ada' } })),
    ...(from ? { from } : {}),
  });
  return {
    kept,
    calls,
    async publishBook({ op, book }) {
      calls.push(['publish', op, book]);
      const key = `${'a'.repeat(15)}${(n += 1).toString(16)}`;
      kept.set(key, record(key, book, book.from));
      return { status: 'published', book: kept.get(key) };
    },
    async book(key) {
      calls.push(['book', key]);
      if (!kept.has(key)) throw Object.assign(new Error('gone'), { status: 404 });
      return kept.get(key);
    },
  };
}

afterEach(() => {
  feature._reset();
});

describe('a Book\'s carried form (js/copy-tags.js `book`, js/tools.js, js/copy-picks.js)', () => {
  const words = { key: KEY, title: 'Groddle Botany', cover: 'plum', pages: [{ title: 'Roots', body: 'Roots go down.', by: 'player' }, { title: 'Moss', body: 'North.', by: 'player:943', name: 'Zz Di' }] };

  it('leaves as its key and cover, never its pages; arrives as that; waits for its words', () => {
    const engine = engineFor();
    giveBook(engine, words);
    assert.deepEqual(copyTags(engine.toolState, BOOK_CLASS)[0], words, 'the pack keeps its whole words');
    const out = leavingCopyTag(engine.toolState, BOOK_CLASS, 1);
    assert.deepEqual(out, { key: KEY, cover: 'plum' });
    assert.deepEqual(leavingWire(engine.toolState, BOOK_CLASS, null, 1).t, { key: KEY, cover: 'plum' }, 'gift, trade, mail, auction, parcel: the same wire');
    assert.ok(JSON.stringify(out).length < 64, 'far under one realtime frame (8 KB)');
    const there = engineFor({ me: BEA });
    addItem(there.inv, BOOK_CLASS, 1);
    assert.equal(receiveWire(there.toolState, BOOK_CLASS, { t: out }, 1), true);
    const got = copyTags(there.toolState, BOOK_CLASS)[0];
    assert.deepEqual(got, { key: KEY, cover: 'plum' });
    assert.equal(bookAwaitsWords(got), true);
    assert.deepEqual(arrivedCopyTag(BOOK_CLASS, { ...words, pages: [{ title: 'Made up', body: 'x', by: 'player' }] }), { key: KEY, cover: 'plum' }, 'made-up pages never arrive');
  });

  it('a Book with no key keeps its whole words in its holder\'s own keeping (solo: the Butler, a Gift Box)', () => {
    const { key, ...keyless } = words;
    assert.deepEqual(cleanCopyTagOf('book', keyless), keyless);
    assert.equal(bookNeedsKey(keyless), true);
    assert.equal(bookNeedsKey(words), false);
    assert.equal(bookAwaitsWords(keyless), false);
  });

  it('on the shared ground: the stack shows its key and cover to everyone, and whoever picks it up gets them', () => {
    const s = normalizeGroundStack({ id: 'drop-00000000000000a1', c: BOOK_CLASS, n: 1, x: 10, y: -20, t: { key: KEY, cover: 'plum', pages: [] }, by: { id: ADA, name: 'Zz Ada' } }, 'LA5101HF7F429V5', BEA);
    assert.deepEqual(s.t, { key: KEY, cover: 'plum' });
    assert.deepEqual(s.tags, [{ key: KEY, cover: 'plum' }]);
  });
});

describe('the pure steps (js/book-travel.js)', () => {
  it('finds the next Book to publish or read, skipping what waits', () => {
    const keyless = { title: 'T', pages: [{ title: 'a', body: 'b', by: 'player' }] };
    assert.equal(nextBookTask([]), null);
    assert.equal(nextBookTask([{ ...keyless, key: KEY }]), null, 'ready');
    assert.deepEqual(nextBookTask([{ ...keyless, key: KEY }, keyless]), { kind: 'publish', at: 1, tag: keyless });
    assert.deepEqual(nextBookTask([{ key: KEY }, keyless]), { kind: 'fetch', at: 0, tag: { key: KEY } });
    assert.deepEqual(nextBookTask([{ key: KEY }, keyless], (t) => t.key === KEY), { kind: 'publish', at: 1, tag: keyless });
    assert.match(bookOp(), /^bk-[0-9a-f]{16}$/);
    assert.deepEqual(publishBody({ ...keyless, from: KEY }), { ...shelvePayload(keyless), from: KEY });
    assert.equal(findCopy([keyless, { key: KEY }], { key: KEY }), 1);
  });

  it('the site\'s words come back under its key, with the holder\'s own cover', () => {
    const site = { key: KEY, title: 'T', cover: 'blue', pages: [{ title: 'a', body: 'b', author: { id: ADA, name: 'Zz Ada' } }, { title: 'c', body: 'd', author: null }] };
    assert.deepEqual(wordsFromRecord(site, BEA, { key: KEY, cover: 'teal' }), { key: KEY, title: 'T', cover: 'teal', pages: [{ title: 'a', body: 'b', by: `player:${ADA}`, name: 'Zz Ada' }, { title: 'c', body: 'd', by: '' }] });
    assert.deepEqual(wordsFromRecord(site, ADA, { key: KEY }).pages[0].by, 'player');
    assert.equal(wordsFromRecord({ title: 'no key' }, ADA), null);
  });
});

describe('online, features/hall-books-feature.js publishes and reads (the one loop)', () => {
  const bound = () => bindBook([note('Roots', 'Roots go down.'), note('Leaves', 'Leaves go up.')], 'Groddle Botany', { cover: 'plum' }).book;

  it('a new Book waits a moment (every path says BOOK_WAIT), is published, then goes anywhere with its key', async () => {
    const engine = engineFor();
    const site = fakeSite();
    feature._setAccount(site);
    giveBook(engine, bound());
    feature.restore({}, engine);
    assert.equal(keptLine(BOOK_CLASS), BOOK_WAIT);
    assert.equal(giveReason(BOOK_CLASS, table, []), BOOK_WAIT);
    assert.equal(untradeableReason(BOOK_CLASS, table), BOOK_WAIT);
    assert.equal(auctionable(BOOK_CLASS, table), false);
    assert.deepEqual(mailAttachSlots([{ classTsid: BOOK_CLASS, count: 1 }]), []);
    assert.equal(shareReason(BOOK_CLASS, table, { street: 'LA5101HF7F429V5' }), 'kept');
    feature.onTick(16, 0, engine);
    await wait(5);
    assert.equal(site.calls.length, 1);
    const [, op, body] = site.calls[0];
    assert.match(op, /^bk-[0-9a-f]{16}$/);
    assert.deepEqual(body.pages.map((p) => [p.title, p.author]), [['Roots', 0], ['Leaves', 0]]);
    const held = copyTags(engine.toolState, BOOK_CLASS)[0];
    assert.match(held.key, /^[0-9a-f]{16}$/);
    assert.equal(held.cover, 'plum');
    assert.deepEqual(held.pages.map((p) => p.by), ['player', 'player']);
    assert.equal(engine.data.hallBooksLast, 'publish:ok');
    assert.equal(keptLine(BOOK_CLASS), '');
    assert.equal(giveReason(BOOK_CLASS, table, []), '');
    assert.equal(untradeableReason(BOOK_CLASS, table), '');
    assert.equal(auctionable(BOOK_CLASS, table), true);
    assert.deepEqual(mailAttachSlots([{ classTsid: BOOK_CLASS, count: 1 }]).map((s) => s.classTsid), [BOOK_CLASS]);
    assert.equal(shareReason(BOOK_CLASS, table, { street: 'LA5101HF7F429V5' }), '');
    assert.deepEqual(leavingCopyTag(engine.toolState, BOOK_CLASS, 1), { key: held.key, cover: 'plum' });
    // Nothing more to do: no more calls.
    feature._reset();
    feature._setAccount(site);
    feature.onTick(16, 0, engine);
    await wait(5);
    assert.equal(site.calls.length, 1);
  });

  it('#1248: an extra copy of your own Book goes back on your home shelf (a drop on your own home street, online)', async () => {
    const engine = engineFor();
    const site = fakeSite();
    feature._setAccount(site);
    giveBook(engine, bound());
    feature.restore({}, engine);
    feature.onTick(16, 0, engine);
    await wait(5);
    const original = copyTags(engine.toolState, BOOK_CLASS)[0];
    // Copy it (Copy verb: a new Book naming the one it came from).
    const extra = copyBook(original, { learned: ['penmanship_1'], quillWorking: true, paper: 5 }).book;
    assert.equal(extra.from, original.key);
    assert.equal(extra.key, undefined);
    giveBook(engine, extra);
    assert.equal(keptLine(BOOK_CLASS), BOOK_WAIT, 'before v0.106.x: "Books stay with you" for good; now only this moment');
    feature._reset();
    feature._setAccount(site);
    feature.restore({}, engine);
    feature.onTick(16, 0, engine);
    await wait(5);
    assert.equal(site.calls.at(-1)[2].from, original.key, 'the site finds its pages\' writers on the original');
    const copies = copyTags(engine.toolState, BOOK_CLASS);
    assert.equal(copies.length, 2);
    assert.notEqual(copies[1].key, original.key, 'a Book of its own');
    assert.equal(keptLine(BOOK_CLASS), '');
    // Your own home street (and a shelf in your house, a piece of furniture there): the drop is allowed and shared.
    assert.equal(shareReason(BOOK_CLASS, table, { street: `HOME_${ADA}`, ownHome: true }), '');
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    const block = game.slice(game.indexOf('function packDropBlockReason('), game.indexOf('function leavingToolPoints('));
    assert.match(block, /if \(engine\.mode === 'multiplayer' && keptLine\(classTsid\)\) return keptLine\(classTsid\);/, 'the only Book refusal left is the wait');
  });

  it('a Book that came as its key reads its words from the site once, then keeps them (its own cover stands)', async () => {
    const ada = engineFor();
    const site = fakeSite();
    feature._setAccount(site);
    giveBook(ada, bound());
    feature.restore({}, ada);
    feature.onTick(16, 0, ada);
    await wait(5);
    const wire = leavingWire(ada.toolState, BOOK_CLASS, null, 1);
    feature._reset();
    // Bea gets it (a gift, a letter, a trade, a pickup: the same wire).
    const bea = engineFor({ me: BEA });
    feature._setAccount(site);
    addItem(bea.inv, BOOK_CLASS, 1);
    receiveWire(bea.toolState, BOOK_CLASS, wire, 1);
    feature.restore({}, bea);
    assert.equal(keptLine(BOOK_CLASS), '', 'a Book with its key may go on at once');
    const verbs = feature.packVerbs(BOOK_CLASS, bea, {});
    assert.equal(verbs.find((v) => v.id === 'read_book').enabled, true);
    feature.onTick(16, 0, bea);
    await wait(5);
    const got = copyTags(bea.toolState, BOOK_CLASS)[0];
    assert.equal(got.key, wire.t.key);
    assert.equal(got.title, 'Groddle Botany');
    assert.equal(got.cover, 'plum');
    assert.deepEqual(got.pages.map((p) => [p.title, p.body, p.by, p.name]), [['Roots', 'Roots go down.', `player:${ADA}`, 'Zz Ada'], ['Leaves', 'Leaves go up.', `player:${ADA}`, 'Zz Ada']], 'the same words, Ada\'s');
    assert.equal(bea.data.hallBooksLast, 'fetch:ok');
  });

  it('when the site does not answer, the Book waits and the loop asks again later (no storm)', async () => {
    const bea = engineFor({ me: BEA });
    const site = fakeSite();
    feature._setAccount(site);
    addItem(bea.inv, BOOK_CLASS, 1);
    receiveWire(bea.toolState, BOOK_CLASS, { t: { key: KEY } }, 1);
    feature.restore({}, bea);
    feature.onTick(16, 0, bea);
    await wait(5);
    assert.equal(bea.data.hallBooksLast, 'fetch:404');
    assert.deepEqual(copyTags(bea.toolState, BOOK_CLASS)[0], { key: KEY }, 'still its key: nothing lost');
    feature._tendBookTravel(bea, Date.now() + 2000);
    await wait(5);
    assert.equal(site.calls.length, 1, 'not again for a while');
  });

  it('solo nothing changes: no site, no wait', async () => {
    const engine = engineFor({ mode: 'solo' });
    const site = fakeSite();
    feature._setAccount(site);
    giveBook(engine, bound());
    feature.restore({}, engine);
    assert.equal(keptLine(BOOK_CLASS), '');
    feature.onTick(16, 0, engine);
    await wait(5);
    assert.equal(site.calls.length, 0);
  });
});

describe('a visitor sees a Book on your shelf and reads it (js/neighbours-mp.js, features/hall-books-feature.js)', () => {
  it('the owner\'s stacks keep a Book\'s key (only a Book\'s), drawn with its cover, read from the site', async () => {
    dom();
    const rows = normalizeOwnerStacks([
      { id: 'world-item-9', place: 'house', c: BOOK_CLASS, n: 1, x: 100, y: 620, on: 4, t: { key: KEY, cover: 'plum', pages: [] } },
      { id: 'world-item-10', place: 'house', c: 'note', n: 1, x: 120, y: 620, on: 4, t: { title: 'secret' } },
    ]);
    assert.deepEqual(rows[0].t, { key: KEY, cover: 'plum' });
    assert.equal(rows[1].t, undefined, 'another class\'s words stay the owner\'s');
    const stacks = ownerStacksFor({ owner: { id: ADA, name: 'Zz Ada' }, stacks: rows }, 'interior', { roomX: 0 });
    assert.deepEqual(stacks[0].tags, [{ key: KEY, cover: 'plum' }]);
    const bea = engineFor({ me: BEA });
    const site = fakeSite();
    site.kept.set(KEY, { key: KEY, title: 'Groddle Botany', cover: 'plum', pages: [{ title: 'Roots', body: 'Roots go down.', author: { id: ADA, name: 'Zz Ada' } }] });
    feature._setAccount(site);
    feature.restore({}, bea);
    const target = { classId: 'dropped_item', worldItemId: stacks[0].id, state: { id: stacks[0].id, classTsid: BOOK_CLASS, count: 1, tags: stacks[0].tags } };
    const verbs = feature.decorateVerbs(target, [], bea);
    assert.equal(verbs.find((v) => v.label === 'read').enabled, true);
    assert.equal(feature.runVerbOverride(target, verbs.find((v) => v.label === 'read').id, bea), true);
    await wait(5);
    assert.deepEqual(site.calls, [['book', KEY]]);
    assert.equal(bea.data.hallBooksLast, `read:${KEY}`);
  });

  it('game.js hands a one-copy stack\'s words to the target (so shared ground and shelves can be read)', () => {
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /\.\.\.\(Number\(stack\.count\) === 1 && Array\.isArray\(stack\.tags\) && stack\.tags\[0\] != null \? \{ tags: \[stack\.tags\[0\]\] \} : \{\}\),/);
  });
});

// —— The site (src/Books.php and every path's carried form) on a throwaway database ——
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
  || (HAS_SITE && !existsSync(join(SITE_DIR, 'src/Books.php')) && 'the site has no Books.php (set GRODDLE_SITE_DIR to the books site)')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site keeps a Book\'s words under its key (Books.php, a throwaway database)', { skip: skipDb }, () => {
  let r;
  const SADA = 960;
  const SBEA = 961;
  const authorIds = (a) => a.body.book.pages.map((p) => p.author?.id ?? 0);
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/hall-books/book-travel.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });

  it('ran clean and dropped its database', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('publishes once: words kept word-filtered, each page\'s writer checked, the same op or key answers the same record', () => {
    assert.equal(r.ada.body.status, 'published');
    assert.match(r.ada.body.book.key, /^[0-9a-f]{16}$/);
    assert.deepEqual(r.ada.body.book.pages.map((p) => p.title), ['Roots', 'Leaves'], 'the blank page is no page');
    assert.deepEqual(r.adaAuthors, [SADA, SADA], 'a page claiming Bea wrote it never reached Ada: Ada\'s');
    assert.deepEqual(r.adaRow, { status: 'out', group_id: 0, job_id: '', poster_id: SADA, taker_id: SADA, cover: 'plum' });
    assert.equal(r.adaAgain.body.book.key, r.ada.body.book.key);
    assert.equal(r.adaAgain.body.book.title, 'Groddle Botany');
    assert.equal(r.adaSameKey.body.book.title, 'Groddle Botany', 'a known key: the site\'s words stand');
    assert.deepEqual([r.blank.status, r.blank.body.why], [409, 'empty']);
    assert.equal(r.badOp.status, 400);
  });

  it('a copy names the Book it came from: its writers stay the original\'s; a claim without one is the publisher\'s', () => {
    assert.deepEqual(r.beaCopyAuthors, [SADA]);
    assert.equal(r.beaCopy.body.book.pages[0].copier.id, SBEA);
    assert.notEqual(r.beaCopy.body.book.key, r.ada.body.book.key);
    assert.deepEqual(r.beaClaimAuthors, [SBEA]);
    assert.deepEqual(authorIds(r.beaClaim), [SBEA]);
  });

  it('anyone signed in reads it by key; a made-up or removed one is no more', () => {
    assert.equal(r.readCy.status, 200);
    assert.equal(r.readCy.body.title, 'Groddle Botany');
    assert.deepEqual([r.readUnknown.status, r.readRemoved.status], [404, 404]);
  });

  it('every path carries the key and cover alone; no key carries nothing (mail, gift, drop, parcel)', () => {
    const k = r.ada.body.book.key;
    const carried = JSON.stringify({ key: k, cover: 'plum' });
    assert.deepEqual(r.json, [carried, null, null]);
    assert.equal(r.mail.item.t, carried);
    assert.equal(r.mailKeyless.item.t, undefined);
    assert.equal(r.postage, 3, 'a Book has no base cost: the least postage');
    assert.deepEqual(r.gift.items[0].t, { key: k, cover: 'plum' });
    assert.equal(r.drop.t, carried);
    assert.equal(r.parcel.tag, carried);
  });

  it('a house floor: a published Book moves to the shared floor with its key; one with none stays in the save', () => {
    assert.deepEqual(r.stays, ['', 'words']);
    assert.deepEqual(r.floorMoves, [{ c: 'book', t: JSON.stringify({ key: r.ada.body.book.key, cover: 'plum' }) }]);
    assert.deepEqual(r.floorKept, { words: 1 });
  });

  it('a visitor sees a Book on the owner\'s shelf with its key; a note there keeps its words', () => {
    assert.deepEqual(r.visitor[0].t, { key: r.ada.body.book.key, cover: 'plum' });
    assert.equal(r.visitor[0].on, 4);
    assert.equal(r.visitor[1].t, undefined);
  });

  it('the ledger: a Book is worth a Note\'s 4 x 0.9; Bind, Copy and Unbind are transforms; held Books are credited once', () => {
    assert.equal(r.value, 4);
    assert.deepEqual(r.transforms, [
      { s: 'bind:book', i: { note: 1 }, o: { book: 1 } },
      { s: 'copy:book', i: { paper: 1 }, o: { book: 1 } },
      { s: 'unbind:book', i: { book: 1 }, o: { note: 10 } },
    ]);
    assert.deepEqual(r.seed, { first: 40, mark: true, again: 0 });
  });

  it('a published Book shelved on a Bookcase is the same record, and taken out keeps its key', () => {
    assert.equal(r.shelve.body.status, 'shelved');
    assert.equal(r.shelve.body.book.key, r.ada.body.book.key);
    assert.deepEqual(r.shelvedRow, { status: 'shelved', group_id: r.shelvedRow.group_id, job_id: '692', title: 'Groddle Botany' });
    assert.equal(r.take.body.status, 'taken');
    assert.equal(r.take.body.book.key, r.ada.body.book.key);
    assert.deepEqual(r.takenRow, { status: 'taken', taker_id: SBEA });
    assert.equal(r.readAfter.status, 200);
    assert.equal(r.books, 3, 'no record made or lost by shelving');
  });
});
