/**
 * I588: how many players have read a Book, on its cover, for those who wrote in it and nobody else
 * (js/book-readers.js, js/books.js; groddle-afternoon-site src/BookReaders.php, src/Books.php).
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { before, beforeEach, describe, it } from 'node:test';

import { _resetTold, bookLeafShown, readersNote, tellRead } from '../public/js/book-readers.js?v=76fcf48c';
import { BOOK_TEXT, bookReaders, readersLine } from '../public/js/books.js?v=a5500ec0';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const KEY = '0123456789abcdef';

describe('the cover\'s line', () => {
  it('a number, or not many yet; nothing when the site said nothing', () => {
    assert.equal(readersLine(bookReaders({ key: KEY, readers: 23 })), 'Read by 23 players');
    assert.equal(readersLine(bookReaders({ key: KEY, readers: null })), 'Not many readers yet.');
    assert.equal(bookReaders({ key: KEY }), null);
    assert.equal(bookReaders(null), null);
    assert.equal(readersLine(null), '');
    assert.deepEqual(bookReaders({ readers: 'many' }), { count: null });
  });

  it('says who can see it, with no dashes', () => {
    const doc = { createElement: (tag) => ({ tag, dataset: {}, children: [], textContent: '', append(...k) { this.children.push(...k); } }) };
    const box = readersNote({ count: 23 }, doc);
    assert.deepEqual(box.children.map((c) => c.textContent), ['Read by 23 players', BOOK_TEXT.readersNote]);
    assert.equal(readersNote(null, doc), null);
    for (const w of [BOOK_TEXT.fewReaders, BOOK_TEXT.readersNote, BOOK_TEXT.readBy(5)]) assert.doesNotMatch(w, /[\u2013\u2014]/);
  });
});

describe('telling the site a Book was read', () => {
  beforeEach(() => _resetTold());
  const account = (fail = false) => {
    const asked = [];
    return { asked, book: async (key, read) => { asked.push([key, read]); if (fail) throw new Error('no'); return {}; } };
  };

  it('at its first page, once a visit; never for the cover or a Book the site does not keep', () => {
    const acc = account();
    bookLeafShown({ at: 0, view: null, book: { key: KEY }, readers: null, acc });
    assert.deepEqual(acc.asked, []);
    bookLeafShown({ at: 1, view: null, book: { key: KEY }, readers: null, acc });
    bookLeafShown({ at: 2, view: null, book: { key: KEY }, readers: null, acc });
    bookLeafShown({ at: 1, view: null, book: {}, readers: null, acc });
    bookLeafShown({ at: 1, view: null, book: { key: 'f'.repeat(16) }, readers: null, acc: null });
    assert.deepEqual(acc.asked, [[KEY, true]]);
  });

  it('the Book\'s reader is what calls it: every leaf it shows, with the site\'s own answer', () => {
    const src = (f) => readFileSync(join(GAME_DIR, 'public/js', f), 'utf8');
    assert.match(src('book-view.js'), /opts\.onLeaf\?\.\(at, view\)/);
    const f = src('features/hall-books-feature.js');
    assert.match(f, /onLeaf: leafShown\(engine, view\)/);
    assert.match(f, /view\.readers = bookReaders\(r\)/);
    assert.match(src('minn-account.js'), /read \? '\/read' : ''/);
  });

  it('a call that failed is tried again', async () => {
    const acc = account(true);
    assert.equal(tellRead(acc, KEY), true);
    await new Promise((r) => setImmediate(r));
    assert.equal(tellRead(acc, KEY), true);
  });
});

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site counts readers, on a throwaway database', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/hall-books/book-readers-i588.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a Book opens as before while the table is not there', () => {
    assert.deepEqual(r.noTable, { status: 200, told: 'nothing' });
  });

  it('each player once, by login, and never a writer; every answer is the same', () => {
    for (const a of r.answers) assert.deepEqual(a, { status: 200, body: { status: 'read' } });
    assert.equal(r['after one'], 1);
    assert.equal(r['after alternates'], 1);
    assert.equal(r.missing, 404);
  });

  it('under five is only "not many"; from five the writers read the number, and nobody else, administrators included', () => {
    assert.deepEqual(r.four, { kept: 4, writer: null });
    assert.deepEqual(r.five, { ada: 5, bea: 5, reader: 'nothing', cy: 'nothing' });
    assert.equal(r.admin, 'nothing');
  });

  it('what is kept is scrambled, with no id, name or time, and differs from Book to Book', () => {
    assert.deepEqual(r.marks, { columns: ['book_key', 'reader'], hex: true, shared: [], plain: false });
  });

  it('a reader who then writes in it leaves the count', () => {
    assert.deepEqual(r['became a writer'], [null, null]);
  });

  it('an unbound Book loses its marks, and only its own', () => {
    assert.deepEqual(r.unbound, ['ended', 0, 1]);
  });

  it('telling it over and over is slowed down', () => {
    assert.equal(r.slowed, 429);
  });
});
