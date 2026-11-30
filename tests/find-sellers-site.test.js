/**
 * Find Sellers (systems audit 2026-11-29: C-client-ui.md, E-records.md M3):
 * the site's search over players' Storage Display Boxes
 * (groddle-afternoon-site src/BoxSellers.php, GET groddle/v1/homes/sellers)
 * answers only boxes on a floor of the owner's Tower (Austin 2026-11-29: the
 * Tower was public, locations/tower.js is_public, and the sellers tab listed
 * "availability in towers", blog 2012-11-01; the house is private), set to
 * sell and holding the item now, with the count left and the price the site
 * keeps, cheapest first (SDBItemInfo.as parseMultiple sorts on
 * price_per_unit), paged, with the owner's character name and the Tower
 * floor's street, and leaves out owners a visit would refuse (blocking the
 * caller, no house, in the tutorial), retired characters and suspended
 * accounts. A Tower box sells to a visitor through the same ledger purchase
 * as a house box (LedgerBoxes::buy), keyed TOWER_UID_BASE x (floor + 1) + id. Glitch: glitch-client port/GetInfoDialog.as 340-356 and 811-820,
 * api/APICall.as 653-655 (economy.bestSDBs), view/ui/ItemSaleUI.as 67-121.
 *
 * tests/fixtures/box-sellers/sellers.php runs the site's classes on a MariaDB
 * database it makes for the run and drops. Without the site, the engine, php
 * or a database it skips.
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/find-sellers-site.test.js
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

const names = (page) => page.sellers.map((s) => s.owner.name);

describe('Find Sellers: the site searches the boxes set to sell (BoxSellers)', { skip }, () => {
  let r;
  before(() => {
    const out = execFileSync(PHP, [join(root, 'tests/fixtures/box-sellers/sellers.php'), engine, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString();
    r = JSON.parse(out);
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_sellers_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
    assert.equal(r.pendingBuy.status, 'settled');
  });

  it('a Tower box sells to a visitor through the ledger, apart from the house box with the same piece id', () => {
    assert.deepEqual(r.pendingBuy, { status: 'settled', class: 'apple', uid: 1000001, n: 2, price: 7, total: 14, stock: 3 });
    assert.equal(r.afterTowerBuy.buyer.currants, 486);
    assert.equal(r.afterTowerBuy.buyer.items.apple, 2);
    assert.deepEqual([r.houseBox.status, r.houseBox.uid, r.houseBox.price, r.houseBox.stock], ['settled', 1, 1, 49]);
    assert.deepEqual([r.towerBox.status, r.towerBox.uid, r.towerBox.price, r.towerBox.stock], ['settled', 2000001, 12, 5]);
    assert.equal(r.wrongPrice.why, 'price', 'the Tower box keeps its own price');
    assert.deepEqual(r.mine3.map((b) => [b.uid, b.stock]), [[1, 49], [2000001, 5], [2000002, 3], [2000003, 2]]);
    // The owner, offline, loads: each purchase came out of its own box, the Tower's from its floor.
    assert.deepEqual(r.caughtUp3, { house: 49, tower1: 5 });
  });

  it('lists only boxes selling the item that hold it now, cheapest first, with the count left and the site\'s price', () => {
    assert.deepEqual(r.apple.sellers, [
      { owner: { id: 4, name: 'Cheap Apples' }, you: false, uid: 3000005, floor: 2, qty: 10, price: 3, street: 'TOWER_4_2' },
      // 5 in the box, 2 bought that the owner's save has not taken out yet.
      { owner: { id: 12, name: 'Pending Buy' }, you: false, uid: 1000001, floor: 0, qty: 3, price: 7, street: 'TOWER_12_0' },
      { owner: { id: 2, name: 'Searcher' }, you: true, uid: 1000001, floor: 0, qty: 4, price: 9, street: 'TOWER_2_0' },
      // 6 less the one bought.
      { owner: { id: 3, name: 'Plum Seller' }, you: false, uid: 2000001, floor: 1, qty: 5, price: 12, street: 'TOWER_3_1' },
    ]);
    assert.equal(r.apple.total, 4);
    assert.equal(r.apple.more, false);
  });

  it('lists Tower boxes only: not a box inside the house (the cheapest here), an empty one, one not selling, a Tower gone or a floor it lacks, nor owners a visit would refuse', () => {
    const shown = names(r.apple);
    for (const gone of ['Sold Out', 'House Only', 'Taken Down', 'Lost Floor', 'Blocks You', 'In Tutorial', 'No House', 'Retired', 'Suspended']) assert.ok(!shown.includes(gone), gone);
    assert.ok(!r.apple.sellers.some((s) => s.uid < 1000000), 'no house box, though Plum Seller\'s sells at 1');
    assert.ok(!r.apple.sellers.some((s) => s.owner.id === 3 && s.uid === 2000003), 'a box with apples that is not selling');
    // Blocking is the caller's own business: someone the owner does not block sees their box.
    assert.deepEqual(r.asOther, ['Blocks You', 'Cheap Apples', 'Pending Buy', 'Searcher', 'Plum Seller']);
  });

  it('pages, cheapest first', () => {
    assert.deepEqual(names(r.applePage1of2), ['Cheap Apples', 'Pending Buy']);
    assert.equal(r.applePage1of2.more, true);
    assert.deepEqual(names(r.applePage2), ['Searcher', 'Plum Seller']);
    assert.equal(r.applePage2.more, false);
    assert.equal(r.applePage2.page, 2);
    assert.equal(r.applePage2.total, 4);
  });

  it('answers per item, and nobody for an item nobody sells', () => {
    assert.deepEqual(r.plum.sellers.map((s) => [s.owner.name, s.qty, s.price, s.street]), [['Plum Seller', 3, 5, 'TOWER_3_1']]);
    assert.deepEqual(r.nobody, { class: 'cherry', page: 1, per: 10, total: 0, more: false, sellers: [] });
  });

  it('the route is signed in only, checks the class and is registered', () => {
    const php = readFileSync(join(SITE_DIR, 'src/BoxSellers.php'), 'utf8');
    assert.match(php, /#\[Route\(Method::Get, self::ROUTE, policy: new Policy\(Access::SignedIn\)\)\]/);
    assert.match(php, /ROUTE = '\/groddle\/v1\/homes\/sellers'/);
    assert.match(php, /preg_match\('\/\^\[a-z0-9_\]\{1,64\}\$\/', \$class\)/);
    assert.match(readFileSync(join(SITE_DIR, 'src/Extension.php'), 'utf8'), /new BoxSellers\(\$minn\)/);
    // Only these leave the site: no save, house or account detail.
    assert.match(php, /'owner' => \['id' => \$owner, 'name' => \(string\) \$r\['name'\]\],\n\s+'you' => \$owner === \$me,\n\s+'uid' => \$uid,\n\s+'floor' => \$floor,\n\s+'qty' => \$qty,\n\s+'price' => \(int\) \$r\['price'\],\n\s+'street' => 'TOWER_' \. \$owner \. '_' \. \$floor,\n\s+\];/);
  });
});
