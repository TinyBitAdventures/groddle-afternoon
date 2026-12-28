/** Runs guests.php (or tower.php) on a throwaway MariaDB database (tests/hall-free-box-i447.test.js, tests/hall-guestbook-i414.test.js, tests/tower-guestbook.test.js). */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { GAME_DIR, HAS_SITE, SITE_DIR } from '../../../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from '../../php.js';

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const def = (k) => readFileSync(cfg, 'utf8').match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  return def('DB_HOST') && def('DB_USER') ? { host: def('DB_HOST'), user: def('DB_USER'), pass: def('DB_PASSWORD') || '' } : null;
}

const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const ini = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['extension=mysqli'] : [];
const args = ini.flatMap((e) => ['-d', e]);
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...args, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;

export const skip = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

export const runGuests = (part, file = 'guests.php') => JSON.parse(execFileSync(PHP, [...args, join(GAME_DIR, 'tests/fixtures/hall-guests', file), engineDir, SITE_DIR, db.host, db.user, db.pass, part], { timeout: 90000, maxBuffer: 1 << 26, env: { ...process.env, HALL_GUESTS_INI: ini.join(' ') } }).toString());
