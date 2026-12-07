/**
 * Austin 2026-12-07 ("legacy = once"): a machine picked up before R70, which nothing recorded, is
 * set down whole and comes apart as before, once (groddle-afternoon-site src/HomeMachines.php
 * snapshotLegacy, legacyOnce; bin/machine-legacy.php). The stored saves are counted once per player
 * (the save's count less machines still recorded as picked up and whole sets in the bank); each
 * counted machine is used up as it is set down, so it comes apart for its parts once, and running
 * the count again adds nothing. tests/fixtures/home-machines/legacy-once.php runs it on a throwaway
 * MariaDB database (as tests/home-machines-parts-once.test.js).
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/home-machines-legacy-once.test.js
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

describe('legacy = once: a machine from before R70 comes apart as before, once (HomeMachines)', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/home-machines/legacy-once.php'), engine, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });
  const set = { blockmaker_engine: 1, fuelmaker_case: 1, fuelmaker_core: 1, machine_stand: 1 };

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_mlegacy_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
  });

  it('counts each player once, less what the bank already covers', () => {
    assert.deepEqual(r.uncounted, {}, 'not counted yet: nothing back');
    assert.deepEqual(r.snapshot, { players: 2, counted: 2, machines: 2, dryRun: false });
    assert.deepEqual(r.counted, [{ '*': 0, fuelmaker: 2 }, { '*': 0 }]);
    assert.deepEqual(r.again, { players: 2, counted: 0, machines: 0, dryRun: false }, 'a second run adds nothing');
    assert.deepEqual(r.countedAgain, { '*': 0, fuelmaker: 2 });
  });

  it('each counted machine comes apart for its parts once, and no more', () => {
    assert.equal(r.first[0], 'settled');
    assert.deepEqual(r.first[1], { '*': 0, fuelmaker: 1 });
    assert.deepEqual(r.firstApart, set);
    assert.deepEqual(r.secondApart, set);
    assert.deepEqual(r.thirdApart, {});
    assert.deepEqual(r.left, { '*': 0, fuelmaker: 0 });
    assert.deepEqual(r.ledger, { blockmaker_engine: 2, fuelmaker_case: 2, fuelmaker_core: 2, machine_stand: 2 });
  });

  it('picked up and set down again before it comes apart, it is still that one machine', () => {
    assert.deepEqual(r.retaken, ['settled', 'settled', { '*': 0, fuelmaker: 0 }]);
    assert.deepEqual(r.retakenApart, set);
    assert.deepEqual(r.afterApart, {});
  });

  it('adds no waiting to setting one down', () => {
    const ms = [...r.placeMs].sort((a, b) => a - b);
    assert.ok(ms[Math.floor(ms.length / 2)] < 100);
  });
});
