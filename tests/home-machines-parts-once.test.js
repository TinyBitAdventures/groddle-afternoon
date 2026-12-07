/**
 * R70: an assembled machine set down on a home street is made of what was recorded for it, once,
 * and taken apart it gives back only that (groddle-afternoon-site src/HomeMachines.php backing,
 * apart). The records: one picked up whole (its own tank), what building one in the pack took (the
 * ledger's bank of built things, LedgerMath::built), or its parts in the ledger when the stored save
 * shows none of the class yet. Nothing recorded, it still goes down at once, at a new machine's
 * tank, and comes apart for nothing. tests/fixtures/home-machines/parts-once.php runs it on a
 * throwaway MariaDB database (as tests/home-machines-ledger.test.js).
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/home-machines-parts-once.test.js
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
const hasPhp = HAS_PHP;

/** The database to make the throwaway one on: GRODDLE_TEST_MYSQL, else the local groddle.localhost's wp-config. */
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
const reachable = db && hasPhp && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('R70: a machine set down is made of what was recorded for it, once (HomeMachines)', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/home-machines/parts-once.php'), engine, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });
  const set = { blockmaker_engine: 1, fuelmaker_case: 1, fuelmaker_core: 1, machine_stand: 1 };

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_mparts_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
  });

  it('with nothing recorded it still goes down, at a new machine\'s tank, and comes apart for nothing', () => {
    assert.deepEqual(r.bare, ['settled', 50], 'no budget pays for a fuller tank');
    assert.deepEqual(r.bareApart, {});
    assert.deepEqual(r.bareLedger, {});
  });

  it('built in the pack: the bank is used once, and taking it apart gives the parts back once', () => {
    assert.deepEqual(r.banked, ['settled', 50, {}]);
    assert.deepEqual(r.second, ['settled', {}]);
    assert.deepEqual(r.bankApart, set);
    assert.deepEqual(r.secondApart, {});
    assert.deepEqual(r.bankLedger, set);
  });

  it('built since the last save: its parts leave the ledger when it goes down and come back when it comes apart', () => {
    assert.deepEqual(r.ledgerBefore, set);
    assert.deepEqual(r.fromLedger, ['settled', {}]);
    assert.equal(r.fromLedgerAgain, 'settled');
    assert.deepEqual(r.ledgerApart, set);
    assert.deepEqual(r.ledgerAfter, set);
  });

  it('picked up whole: it goes down again with its own tank, and once in the pack it joins the bank', () => {
    assert.deepEqual(r.retaken, ['settled', 'settled', 130, {}]);
    assert.deepEqual(r.kept, { 'm:fuelmaker|blockmaker_engine': 1, 'm:fuelmaker|fuelmaker_case': 1, 'm:fuelmaker|fuelmaker_core': 1, 'm:fuelmaker|machine_stand': 1 });
    assert.deepEqual(r.keptPlaced, ['settled', {}]);
    assert.deepEqual(r.keptApart, set);
  });

  it('setting one down stays quick', () => {
    assert.ok(r.placeMs.length >= 6);
    assert.ok(Math.max(...r.placeMs) < 500, `place took ${r.placeMs.join(', ')} ms`);
  });
});
