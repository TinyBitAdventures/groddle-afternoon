/**
 * #1528 Keep back (Austin 2026-12-18, pick A; ours: Glitch's set_selling_price asked only the
 * price, GSJS items/bag_furniture_sdb.js 219-263). The owner of a Storage Display Box sets, beside
 * the price, how many of the stack stay unsold; buyers see, find and buy only the rest, and the site
 * (groddle-afternoon-site src/LedgerBoxes.php, src/BoxSellers.php) enforces it: two buyers racing,
 * a buy for more than is for sale and a buy after the owner raised the Keep back never reach the
 * kept ones, and nothing is lost or made. A stack that drops below the Keep back keeps it all.
 *
 * tests/fixtures/home-storage/sdb-keep-back.php runs the site's classes on a MariaDB database it
 * makes for the run (test_groddle_keep_<hex>) and drops; the race runs in two processes. The
 * database is the local Cove one by default (GRODDLE_TEST_MYSQL="host user password" overrides);
 * without the site, the engine, php or a database it skips.
 *
 * The game's side (js/home-storage.js sdbKept / sdbForSaleCount / setSdbPrice keep, the pricer's
 * Keep back field in js/ui/storage-windows.js) is checked at the end without PHP.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { parseSdbKeep, sdbForSaleCount, sdbKept, sdbStoreItem, setSdbPrice, STORAGE_TEXT } from '../public/js/home-storage.js?v=63f4b787';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const engine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');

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

const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('#1528 Keep back: the site sells only what is past it (LedgerBoxes, BoxSellers)', { skip }, () => {
  let r;
  before(() => {
    const site = process.env.GRODDLE_KEEP_SITE || SITE_DIR;
    const out = execFileSync(PHP, [join(root, 'tests/fixtures/home-storage/sdb-keep-back.php'), engine, site, 'run', db.host, db.user, db.pass], { timeout: 90000 }).toString();
    r = JSON.parse(out);
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_keep_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
  });

  it('0 by default: the owner sees no keep and a buyer sees the whole stack', () => {
    assert.deepEqual(r.noKeep.mine, { uid: 4, class: 'apple', price: 12, selling: true, income: 0, stock: 10 });
    assert.equal(r.noKeep.shown.stock, 10);
  });

  it('the owner sees the Keep back beside the price; a buyer sees the stack less it', () => {
    assert.deepEqual(r.keep4.mine, { uid: 4, class: 'apple', price: 12, selling: true, income: 0, stock: 10, keep: 4 });
    assert.deepEqual(r.keep4.shown, { uid: 4, class: 'apple', price: 12, stock: 6 });
  });

  it('a new price that names no keep leaves it; a negative one is 0; more than the stack is the stack', () => {
    assert.equal(r.repriced.mine.keep, 4);
    assert.equal(r.repriced.row, 4);
    assert.equal(r.negative, 0);
    assert.equal(r.plumsAllKept.row, 3, 'capped to the 3 plums');
    assert.equal(r.plumsAllKept.mine.keep, 3);
    assert.equal(r.plumsAllKept.mine.selling, true, 'still priced for the owner');
    assert.equal(r.plumsAllKept.shown, null, 'everything kept: not for sale to a buyer');
    assert.equal(r.plumsAllKept.buy.status, 'refused');
    assert.equal(r.plumsAllKept.buy.text, 'Oops, that store is no longer selling.');
  });

  it('a buy for more than is for sale is cut to it (as sellItem cuts to the stock), never into the kept ones', () => {
    assert.deepEqual(r.buyMore, { status: 'settled', class: 'apple', uid: 4, n: 6, price: 12, total: 72, stock: 0 });
    assert.equal(r.buyAgain.again, true);
    assert.equal(r.buyAgain.n, 6, 'asked again it answers the same');
    assert.equal(r.buyAgain.stock, 0);
    assert.equal(r.buyKept.status, 'refused');
    assert.equal(r.buyKept.why, 'gone');
    const { ledger, before: was } = r.afterKept;
    assert.equal(ledger[10].items.apple, 6);
    assert.equal(ledger[10].currants, was[10].currants - 72);
    assert.equal(ledger[7].items.apple, was[7].items.apple - 6);
    assert.deepEqual(r.afterKept.mine, { uid: 4, class: 'apple', price: 12, selling: true, income: 72, stock: 4, keep: 4 }, 'the kept 4 stay, the box keeps its price');
    assert.equal(r.afterKept.shown, null);
  });

  it('Find Sellers counts only what is for sale; a buy after the owner raised the Keep back gets only what is left', () => {
    assert.deepEqual(r.sellersBefore.map((s) => [s.uid, s.qty]), [[1000001, 4]]);
    assert.deepEqual(r.sellersRaised.map((s) => [s.uid, s.qty]), [[1000001, 1]]);
    assert.equal(r.buyRaised.status, 'settled');
    assert.equal(r.buyRaised.n, 1);
    assert.equal(r.buyRaised.total, 3);
    assert.equal(r.buyRaised.stock, 0);
    assert.equal(r.buyRaisedAgain.status, 'refused');
    assert.deepEqual(r.sellersAfter, [], 'all kept: not a seller');
  });

  it('a box of tools keeps its newest; a buyer is shown and buys exactly the oldest', () => {
    assert.equal(r.tools.shown.stock, 2);
    assert.deepEqual(r.tools.shown.points, [40, null]);
    assert.equal(r.tools.shown.keys.length, 2);
    assert.equal(r.tools.keysMatch, true, 'the keys of the first copies do not change');
    // A buy naming the kept pick too (its key, a stale store) is refused: the box no longer starts with those.
    assert.equal(r.toolsKeptKey.status, 'refused');
    assert.equal(r.toolsKeptKey.why, 'changed');
    assert.equal(r.toolsBuy.status, 'settled');
    assert.equal(r.toolsBuy.n, 2);
    assert.deepEqual(r.toolsBuy.points, [40, null]);
    assert.equal(r.toolsBuy.stock, 0);
    assert.equal(r.toolsAfter.status, 'refused', 'the kept pick is not for sale');
  });

  it('two buyers race for the one plum past the Keep back: one gets it, the other is refused, the kept two stay', () => {
    const settled = r.race.filter((x) => x.status === 'settled');
    const refused = r.race.filter((x) => x.status === 'refused');
    assert.equal(settled.length, 1, JSON.stringify(r.race));
    assert.equal(refused.length, 1, JSON.stringify(r.race));
    assert.equal(settled[0].n, 1);
    const l = r.afterRace.ledger;
    assert.equal(l[7].items.plum, 2);
    assert.equal((l[9].items.plum || 0) + (l[10].items.plum || 0), 1);
    assert.equal(r.afterRace.mine.stock, 2);
    assert.equal(r.afterRace.mine.keep, 2);
    assert.equal(r.afterRace.shown, null);
  });

  it('the stack dropping below the Keep back keeps it all; a new price stores the clamp; more put in sells past it', () => {
    const c = r.cherries;
    assert.equal(c.six.mine.keep, 4);
    assert.equal(c.six.shown.stock, 2);
    assert.equal(c.three.mine.stock, 3);
    assert.equal(c.three.mine.keep, 3, 'clamped to the stack');
    assert.equal(c.three.shown, null);
    assert.equal(c.three.buy.status, 'refused');
    assert.equal(c.repriced, 3);
    // Put back (the ledger still holds all six): the three past the Keep back are for sale again.
    assert.equal(c.eight.mine.stock, 6);
    assert.equal(c.eight.mine.keep, 3);
    assert.equal(c.eight.shown.stock, 3);
  });

  it('the owner loads: each sale came out of its box and the kept ones are still there; nothing made or lost', () => {
    assert.equal(r.caughtUp[4].count, 4);
    assert.equal(r.caughtUp[6].count, 2);
    assert.equal(r.caughtUp.tower.count, 4);
    assert.equal(r.caughtUp[9].count, 1);
    assert.deepEqual(r.caughtUp[9].points, [7], 'the newest pick, kept');
    const s = r.seeded;
    const f = r.final;
    for (const cls of ['apple', 'plum', 'pick']) {
      const sum = (x) => [7, 9, 10].reduce((a, id) => a + (x[id].items[cls] || 0), 0);
      assert.equal(sum(f), sum(s), `${cls}: none made or lost`);
    }
    const spent = (s[9].currants - f[9].currants) + (s[10].currants - f[10].currants);
    assert.equal(spent, r.income, 'every currant spent waits on a box');
    for (const id of [7, 9, 10]) for (const n of Object.values(f[id].items)) assert.ok(n >= 0);
  });
});

describe('#1528 Keep back: the game side (js/home-storage.js)', () => {
  it('kept is 0 to the stack; for sale is the rest', () => {
    const box = { classTsid: 'bag_furniture_sdb', display: { classTsid: 'apple', count: 10 }, selling: true, price: 12, keep: 4 };
    assert.equal(sdbKept(box), 4);
    assert.equal(sdbForSaleCount(box), 6);
    assert.equal(sdbStoreItem(box).count, 6);
    box.display.count = 3;
    assert.equal(sdbKept(box), 3, 'the stack dropped below it: all kept');
    assert.equal(sdbForSaleCount(box), 0);
    assert.equal(sdbStoreItem(box), null, 'nothing for sale');
    assert.equal(sdbKept({ display: { count: 5 }, keep: -2 }), 0);
    assert.equal(sdbKept({ display: { count: 5 } }), 0);
    assert.equal(sdbForSaleCount({ display: { count: 1 }, keep: 2 }, 5), 3, 'a stack from the site');
  });

  it('setSdbPrice keeps the Keep back on the row, capped to the stack; none named leaves it', () => {
    const box = { classTsid: 'bag_furniture_sdb', display: { classTsid: 'apple', count: 5 } };
    assert.deepEqual(setSdbPrice(box, 12, { keep: 9 }), { ok: true, selling: true, price: 12, keep: 5 });
    assert.equal(box.keep, 5);
    setSdbPrice(box, 13);
    assert.equal(box.keep, 5);
    setSdbPrice(box, 13, { keep: 0 });
    assert.equal('keep' in box, false, '0 is the default, kept off the row');
  });

  it('parseSdbKeep reads digits only (blank is 0)', () => {
    assert.equal(parseSdbKeep(''), 0);
    assert.equal(parseSdbKeep(' 7 '), 7);
    assert.equal(parseSdbKeep('-3'), 3);
    assert.equal(parseSdbKeep('abc'), 0);
    assert.equal(parseSdbKeep('12345678'), 1000000, 'seven digits, as the price, never past a box count');
  });

  it('words: plain, no dashes', () => {
    for (const t of [STORAGE_TEXT.keepBack, STORAGE_TEXT.keepHelp, STORAGE_TEXT.forSaleOfStack(6, 10), STORAGE_TEXT.allKept]) {
      assert.equal(typeof t, 'string');
      assert.doesNotMatch(t, /[–—]/);
    }
  });
});
