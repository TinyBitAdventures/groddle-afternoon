/**
 * Leaderboards on the Players page (systems audit 2026-11-29, A-player-modules.md row "Leaderboards";
 * Austin: "Could this similar be an evolved /players/ page?"). Glitch ranked players on its website
 * (glitch.com/leaderboards/xp/, /achievements/, /travellers/; Wayback 2011-09-30): Rank, the player
 * with their avatar and "Level N", the count; equal counts shared a rank (1, 2, 2, 4); paged to the
 * end. The five numbers are GSJS players/inc_admin.js 936-951 admin_get_leaderboards (xp, currants,
 * locations visited, badges less the eight "ascended" ones, quests completed), staff left out (938).
 *
 * - the site (groddle-afternoon-site): src/Leaderboards.php, the board view in src/PlayerPages.php
 *   index() (?board=xp|badges|streets|currants|quests), table groddle_leaderboard (minn.json), style.css
 * - on a throwaway database (tests/fixtures/profiles/leaderboards.php): each board's order, ranks and
 *   counts; who is left out; paging with a tie across the page; the kept numbers refreshed only every
 *   Leaderboards::REFRESH seconds from saves whose version changed, and the ledger's currants
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/players-leaderboards.test.js
 */
import assert from 'node:assert/strict';
import { describe, it, before } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { GAME_DIR, HAS_SITE, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const site = (rel) => readFileSync(join(SITE_DIR, rel), 'utf8');
const has = (rel) => existsSync(join(SITE_DIR, rel));

describe('the leaderboards\' code (site repo)', { skip: skipWithoutSite }, () => {
  it('five boards from the five numbers Glitch\'s server gave, staff and the ascended badges left out', () => {
    assert.ok(has('src/Leaderboards.php'), 'src/Leaderboards.php');
    const src = site('src/Leaderboards.php');
    for (const key of ['xp', 'badges', 'streets', 'currants', 'quests']) assert.match(src, new RegExp(`'${key}' => \\['`), key);
    assert.match(src, /'xp' => \['Top XP'/);
    assert.match(src, /public const LEADERBOARDLESS = \['ascended', 'ascended_level11', 'ascended_level23', 'ascended_level31', 'ascended_level41', 'ascended_level61', 'ascended_level83', 'ascended_level101'\];/, 'inc_achievements.js 691');
    assert.match(src, /'manage_options'/, 'administrators off the boards (inc_admin.js 938 is_god, is_help)');
    assert.match(src, /locations_visited/, 'streets from the counter Glitch read');
    assert.match(src, /Ledger::TABLE/, 'currants from the ledger');
  });

  it('kept in a table and refreshed at most every REFRESH seconds, not worked out per view', () => {
    const manifest = JSON.parse(site('minn.json'));
    const t = manifest.tables.groddle_leaderboard;
    assert.ok(t, 'groddle_leaderboard declared');
    for (const col of ['user_id', 'version', 'xp', 'currants', 'streets', 'badges', 'quests', 'staff']) assert.ok(t.some((c) => c.startsWith(`${col} `)), col);
    assert.ok(t.includes('PRIMARY KEY  (user_id)'));
    const src = site('src/Leaderboards.php');
    assert.match(src, /public const REFRESH = 600;/);
    assert.match(src, /b\.version <> s\.version/, 'only saves whose version changed are read again');
  });

  it('the board view hangs off the Players page and uses its listing rules (no new route)', () => {
    const pages = site('src/PlayerPages.php');
    const index = pages.slice(pages.indexOf('public function index('), pages.indexOf('private function visit('));
    assert.match(index, /\$board = Leaderboards::boardOf\(\$request->query\('board'\)\);/);
    assert.ok(index.indexOf('Leaderboards::boardOf') > index.indexOf('AdminConsole::bannedSql'), 'after the listed, retired and suspended rules');
    assert.match(index, /return \$this->board\(\$board, \$from,/);
    assert.match(pages, /Leaderboards::refresh\(\$db, \$this->minn->site, \$now\);/);
    assert.doesNotMatch(pages, /#\[Route\([^)]*leaderboard/i);
  });

  it('light and dark from the report\'s tokens, phone first, and the script swaps boards like the rest of the page', () => {
    const css = site('style.css');
    assert.match(css, /\.board-row a \{ display: grid;/);
    assert.match(css, /@media \(max-width: 380px\) \{\n\s+\.board-row a/);
    const block = css.slice(css.indexOf('/* The leaderboards'), css.indexOf('.profile-top {'));
    assert.doesNotMatch(block, /#[0-9a-f]{3,8}\b|rgb\(/i, 'no raw colours: tokens only');
    for (const token of ['--surface', '--border', '--fg', '--muted', '--sun', '--sky', '--plum']) assert.ok(block.includes(`var(${token}`), token);
  });

  it('runs no WordPress function and shows no account detail', () => {
    const src = site('src/Leaderboards.php');
    assert.doesNotMatch(src, /\b(?:get_option|wp_[a-z_]+|current_user_can|get_current_user_id|esc_[a-z]+|\$wpdb)\s*\(/);
    assert.doesNotMatch(src, /user_email|user_login|display_name/);
  });

  it('no em dashes and no "Glitch" in what the page says', () => {
    const src = site('src/Leaderboards.php');
    const words = [...src.matchAll(/'xp' => \[[^\n]+|'badges' => \[[^\n]+|'streets' => \[[^\n]+|'currants' => \[[^\n]+|'quests' => \[[^\n]+/g)].map((m) => m[0]).join('\n');
    assert.ok(words.length > 100);
    assert.doesNotMatch(words, /—|Glitch/);
  });

  it('PHP lint', { skip: phpSkip() }, () => {
    for (const f of [join(SITE_DIR, 'src/Leaderboards.php'), join(SITE_DIR, 'src/PlayerPages.php'), join(GAME_DIR, 'tests/fixtures/profiles/leaderboards.php')]) {
      if (!existsSync(f)) assert.fail(`missing ${f}`);
      const r = spawnSync(PHP, ['-l', f], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stdout + r.stderr);
    }
  });
});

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
const phpArgs = (() => {
  const ok = (args) => spawnSync(PHP, [...args, '-r', 'exit(function_exists("mysqli_report") ? 0 : 1);']).status === 0;
  if (ok([])) return [];
  if (ok(['-d', 'extension=mysqli'])) return ['-d', 'extension=mysqli'];
  return null;
})();
const db = mysql();
const reachable = db && phpArgs && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || (!phpArgs && 'no php with mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the leaderboards on a throwaway database', { skip: skipDb }, () => {
  let r;
  const who = (rows) => rows.map((x) => x.who);
  const ranked = (rows) => rows.slice(0, 4).map((x) => [x.who, x.rank, x.count]);
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/profiles/leaderboards.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('every board answers, titled, signed out', () => {
    assert.deepEqual(r.status, { xp: 200, badges: 200, streets: 200, currants: 200, quests: 200 });
    assert.deepEqual(r.title, { xp: 'Top XP', badges: 'Most badges', streets: 'Top travellers', currants: 'Most currants', quests: 'Most quests' });
  });

  it('highest first; equal counts share a rank and the next skips (1, 2, 2, 4); ties go by name', () => {
    assert.deepEqual(ranked(r.boards.xp), [['zz-bea', 1, 90000], ['zz-ada', 2, 40000], ['zz-cy', 2, 40000], ['zz-ivy', 4, 1000]]);
    assert.deepEqual(ranked(r.boards.streets), [['zz-ivy', 1, 5], ['zz-ada', 2, 2], ['zz-bea', 2, 2], ['zz-cy', 4, 1]], 'a street visited twice counts once');
    assert.deepEqual(ranked(r.boards.badges), [['zz-bea', 1, 4], ['zz-ada', 2, 2], ['zz-ivy', 3, 1]], 'the ascended badges never count');
    assert.deepEqual(ranked(r.boards.quests), [['zz-ada', 1, 2], ['zz-bea', 1, 2], ['zz-ivy', 3, 1]]);
  });

  it('currants are the ledger\'s, the save\'s only where the ledger has no row', () => {
    assert.deepEqual(ranked(r.boards.currants), [['zz-bea', 1, 1200], ['zz-ada', 2, 500], ['zz-cy', 3, 300]], 'Bea\'s save says 99,999; Cy has no ledger row');
  });

  it('only the Players page\'s listed players: never below level 5, suspended, retired, staff, or with none of the count', () => {
    const everyone = new Set(Object.values(r.boards).flatMap(who));
    for (const out of ['zz-dee', 'zz-fin', 'zz-gus', 'zz-hal']) assert.ok(!everyone.has(out), out);
    assert.ok(!who(r.boards.currants).includes('zz-ivy'), 'no currants, not on Most currants');
    assert.ok(!who(r.boards.badges).includes('zz-cy'));
    assert.equal(r.leaks, false, 'no email, login, id or role');
  });

  it('each row is the profile link, with the level and the count\'s word', () => {
    const bea = r.boards.xp[0];
    assert.equal(bea.href, '/players/zz-bea/');
    assert.equal(bea.level, 12);
    assert.equal(bea.unit, 'XP');
    assert.equal(r.boards.badges.find((x) => x.who === 'zz-ivy').unit, 'badge');
    assert.equal(r.boards.streets[0].unit, 'streets');
  });

  it('paged 50 at a time; a tie across the page keeps its rank on the next page', () => {
    assert.equal(r.ranked.xp, '54 characters ranked');
    assert.deepEqual(r['xp page 1'], { rows: 50, start: 1, next: '/players/?board=xp&page=2' });
    assert.equal(r['xp page 2'].start, 51);
    assert.equal(r['xp page 2'].prev, '/players/?board=xp');
    assert.deepEqual(r['xp page 2'].rows.map((x) => [x.rank, x.count]), [[5, 10], [5, 10], [5, 10], [5, 10]], 'the fifty 10-XP players all rank 5');
    assert.equal(r.boards.xp[49].rank, 5);
    assert.equal(r['xp page 9'], 4, 'a page past the end is the last page');
  });

  it('the Players list stays the default, with every board one click away; the boards link back to the list', () => {
    assert.ok(r.list.cards > 0, 'cards on /players/');
    assert.equal(r.list['board rows'], 0);
    assert.deepEqual(r.list.boards, [['/players/?board=xp', 'Top XP'], ['/players/?board=badges', 'Most badges'], ['/players/?board=streets', 'Top travellers'], ['/players/?board=currants', 'Most currants'], ['/players/?board=quests', 'Most quests']]);
    assert.equal(r.list['unknown board'], r.list.cards, 'an unknown board is the list');
    assert.deepEqual(r.navs['boards on a board'][0], ['current', 'Top XP']);
    assert.deepEqual(r.navs['list sorts on a board'].map((x) => x[0]), ['/players/', '/players/?sort=level', '/players/?sort=age', '/players/?sort=name'], 'signed out: no Recently played');
    assert.match(r['board about'], /update every 10 minutes\.$/);
    assert.equal(r.script, true);
  });

  it('signed in, the same board', () => {
    assert.deepEqual(r['signed in'], who(r.boards.streets));
  });

  it('kept numbers: a change shows after REFRESH, only saves with a new version are read, the ledger is read again, a gone save leaves', () => {
    assert.equal(r['kept rows'], 57, 'every save at level 5 and up (Ada, Bea, Cy, Ivy, Fin, Gus, Hal and the 50), filtered when read; Dee is never read');
    assert.equal(r['refreshed at set'], true);
    assert.deepEqual(r['before refresh'].streets.slice(0, 1), [['zz-ivy', 5]], 'within REFRESH: the kept numbers');
    assert.deepEqual(r['before refresh'].currants, ['zz-bea', 'zz-ada', 'zz-cy']);
    assert.deepEqual(r['after refresh'].streets.slice(0, 1), [['zz-ivy', 60]], 'a new save version is read');
    assert.ok(r['after refresh'].streets.some(([w, n]) => w === 'zz-cy' && n === 1), 'a save rewritten under the same version is not read again');
    assert.deepEqual(r['after refresh'].currants, ['zz-ada', 'zz-bea', 'zz-cy'], 'the ledger\'s new currants');
    assert.equal(r['reads when nothing changed'], 0);
    assert.equal(r['reads when fresh'], 0);
    assert.equal(r.gone, false);
  });

  it('the helpers', () => {
    assert.deepEqual(r.ranks, [[1, 2, 2, 4], [4, 4, 53], []]);
    assert.deepEqual(r.stats, [{ xp: 0, currants: 0, streets: 0, badges: 0, quests: 0 }, { xp: 12, currants: 0, streets: 0, badges: 1, quests: 0 }]);
    assert.deepEqual(r.due, [true, false, true, true]);
    assert.deepEqual(r.href, ['/players/?board=xp', '/players/?board=quests&page=3', null, null, 1, 4]);
  });
});
