/**
 * Runs a site fixture (tests/fixtures/**.php) on a throwaway MariaDB database: the server and user
 * are Cove's groddle.localhost ones (or GRODDLE_TEST_MYSQL="host user pass"), and the fixture makes
 * its own test_groddle_* database and drops it. dbSkip says why these can't run here, or is false.
 *
 *   runFixture('profiles/page-buttons.php', [engineDir, SITE_DIR, ...ownArgs], after?)
 *     calls php <fixture> ...ownArgs <host> <user> <pass> ...after and reads the JSON it prints
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { GAME_DIR, HAS_SITE } from '../tools/repos.mjs';
import { PHP } from './php.js';

export const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');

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
  return def('DB_HOST') && def('DB_USER') ? { host: def('DB_HOST'), user: def('DB_USER'), pass: def('DB_PASSWORD') || '' } : null;
}

const phpArgs = [[], ['-d', 'extension=mysqli']].find((args) => spawnSync(PHP, [...args, '-r', 'exit(function_exists("mysqli_report") ? 0 : 1);']).status === 0) ?? null;
const db = mysql();
const reachable = Boolean(db && phpArgs) && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;

export const dbSkip = (!HAS_SITE && 'no site repo')
  || (!phpArgs && 'no php with mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

export function runFixture(name, before, after = []) {
  return JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures', name), ...before, db.host, db.user, db.pass, ...after], { timeout: 90000, maxBuffer: 1 << 26 }).toString());
}
