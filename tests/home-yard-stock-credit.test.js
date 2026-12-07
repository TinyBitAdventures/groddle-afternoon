/**
 * R70: what a visitor takes from a home's rock or resource node is credited while the site's own
 * record of it has stock (groddle-afternoon-site src/HomeYard.php stockBacked): a fresh rock to its
 * last chunk, then again once it has come back by its own time; a node once it has regrown by its
 * shortest regrow time. The owner's stored save still decides whether the act happens, and the
 * visitor's game still shows what it took; what the record does not back is the visitor's next
 * save's to show, as any other gain. tests/fixtures/home-yard/stock-credit.php runs it on a
 * throwaway MariaDB database (as tests/home-machines-ledger.test.js).
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/home-yard-stock-credit.test.js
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

describe('R70: a home rock or node credits a visitor by the site record of its stock (HomeYard)', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/home-yard/stock-credit.php'), engine, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_ystock_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
  });

  it('a fresh rock credits every swing to its last chunk', () => {
    const [mined, took, credited] = r.fresh;
    assert.equal(mined, true);
    assert.ok(took >= 50, `took ${took}`);
    assert.equal(credited, took);
  });

  it('a rock the site saw mined out credits nothing until it has come back, though the swings still land', () => {
    const [mined, took, credited] = r.saveSaysWhole;
    assert.equal(mined, true, 'every swing settled, its chunks shown');
    assert.ok(took >= 50);
    assert.equal(credited, 0);
    assert.equal(r.respawned[0], true);
    assert.equal(r.respawned[2], r.respawned[1], 'come back by its own time: credited again');
  });

  it('a node credits once ready by the record, and regrown by its shortest time', () => {
    assert.deepEqual(r.barnacle, ['settled', 1, 1]);
    assert.deepEqual(r.barnacleSaveSaysReady, ['settled', 1, 0]);
    assert.equal(r.barnacleSaveSaysUsed, 'not_ready', 'the stored save still decides whether it may happen');
    assert.deepEqual(r.barnacleRegrown, ['settled', 1, 1]);
  });

  it('adds no waiting to an act', () => {
    const ms = [...r.actMs].sort((a, b) => a - b);
    assert.ok(ms[Math.floor(ms.length / 2)] < 100, `median ${ms[Math.floor(ms.length / 2)]} ms`);
  });
});
