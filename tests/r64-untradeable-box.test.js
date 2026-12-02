/**
 * A Storage Display Box can't sell what may not trade (Austin 2026-12-01: "Stop new sales; leave the item
 * in the box"). The site's cabinet path asked Economy::tradeable (LedgerBoxes::cabinetMove), the box's
 * buy did not, so a box put on sale while its class still traded (the Greeter Twig, untradeable since
 * 2026-12-01) kept selling it. The buy now refuses with the box's own line and leaves the item where it is,
 * and the box is no longer listed for sale (G1353: LedgerBoxes::shown, BoxSellers::find).
 * Runs on a throwaway MariaDB database (tests/fixtures/home-storage/untradeable-box.php).
 * Run: node --test tests/r64-untradeable-box.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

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
const skip = (!existsSync(join(SITE_DIR, 'src/LedgerBoxes.php')) && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('a Storage Display Box never sells an untradeable item (LedgerBoxes::buy)', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/home-storage/untradeable-box.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
    assert.deepEqual(r.tradeable, [false, true]);
    assert.equal(r.stockBefore, 1, 'the box shows the Twig in stock (its ledger row from before)');
  });

  it('the buy is refused and nothing moves: the Twig stays in the box, the buyer keeps their currants', () => {
    assert.deepEqual(r.buyTwig, { status: 'refused', why: 'untradeable', text: 'Oops, that store is no longer selling.' });
    assert.deepEqual([r.after.buyerTwig, r.after.ownerTwig, r.after.buyerCurrants, r.after.stock, r.after.ops], [0, 1, 100, 1, 0]);
    assert.deepEqual([r.after.box.class_tsid, Number(r.after.box.selling)], ['greeter_twig', 1], 'the box itself is left as the owner set it');
  });

  it('G1353: a visitor\'s house view and Find Sellers leave the Twig out; the apple box is still listed', () => {
    assert.deepEqual(r.shown, [{ uid: 6, class: 'apple', price: 3, stock: 2 }]);
    assert.deepEqual(r.sellersTwig, { class: 'greeter_twig', page: 1, per: 10, total: 0, more: false, sellers: [] });
  });

  it('a tradeable box still sells', () => {
    assert.equal(r.buyApple.status, 'settled');
    assert.equal(r.buyerApples, 1);
  });
});
