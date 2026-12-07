/**
 * Austin 2026-12-07 ("legacy = once"): a Tower floor started before R70 refunds its owner's start
 * the old way at its one cancel. The site counts, once per player, the floor each stored save shows
 * being built with what the owner had put in alone (groddle-afternoon-site src/HomeStreet.php
 * snapshotTowerLegacy, bin/tower-legacy.php) and names it in that floor's token, never more than the
 * save shows (legacyGot); the realtime server marks the floor at its cancel (home_projects.go
 * TowerLegacy, TestTowerFloorLegacyStartRefundsOnce). tests/fixtures/home-tower/legacy.php runs the
 * site's half on a throwaway MariaDB database.
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/home-tower-legacy-once.test.js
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

describe('legacy = once: a Tower floor from before R70 names its start once (HomeStreet)', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/home-tower/legacy.php'), engine, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_tlegacy_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
  });

  it('counts the floor being built once, with the owner\'s start', () => {
    assert.equal(r.job, 't7-3');
    assert.deepEqual(r.before, {});
    assert.deepEqual(r.snapshot, { players: 2, counted: 2, floors: 1, dryRun: false });
    assert.deepEqual(r.named, { r1706: 6, r1707: 40 });
  });

  it('names no more than was counted, nor than the save shows, and only for that floor', () => {
    assert.deepEqual(r.saveSaysMore, { r1706: 6, r1707: 40 });
    assert.deepEqual(r.saveSaysLess, { r1706: 2 });
    assert.deepEqual(r.otherFloor, {});
    assert.deepEqual(r.visitor, {});
  });

  it('a second count adds nothing, a floor started since included', () => {
    assert.deepEqual(r.again, { players: 2, counted: 0, floors: 0, dryRun: false });
    assert.deepEqual(r.visitorAgain, {});
  });
});
