/**
 * Runs mail-inbox.php (this folder) on a throwaway MariaDB database and gives its JSON, for the tests of
 * the site's letters (tests/mail-inbox-web.test.js, tests/mail-full-recovery-1884.test.js). `skipDb` says
 * why it can't run here, or is false.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SITE_DIR, skipWithoutSite } from '../../../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from '../../php.js';

const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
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
export const skipDb = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

export function runMailFixture(staticRoot = '') {
  return JSON.parse(execFileSync(PHP, [join(import.meta.dirname, 'mail-inbox.php'), engineDir, SITE_DIR, db.host, db.user, db.pass, staticRoot], { timeout: 120000, maxBuffer: 16 * 1024 * 1024 }).toString());
}

/** Another fixture that takes the same arguments (engine, site, host, user, password), on a throwaway database of its own. */
export function runDbFixture(file, ...more) {
  return JSON.parse(execFileSync(PHP, [file, engineDir, SITE_DIR, db.host, db.user, db.pass, ...more], { timeout: 120000, maxBuffer: 16 * 1024 * 1024 }).toString());
}
