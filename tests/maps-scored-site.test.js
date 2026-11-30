/**
 * COMMUNITY MAPS, OPEN TO SCORED PLAYERS (Austin 2026-11-29: "open it for anyone who's received any
 * scoring"): the map maker lets in a player whose login has a report credit worth more than 0 points
 * (the Contribute page's testers board, groddle-afternoon-site src/ReportCredits.php), counted across
 * the login's characters (src/Logins.php), besides the players on groddle_maps_testers and the
 * administrators; groddle_maps_enabled off still shuts everyone out, and a map key follows its
 * player's standing at every call. The site's half: PlayerMaps::letIn, PlayerMaps::scored,
 * PlayerMaps::NOT_ALLOWED (what /maps/make/ tells a player not let in yet).
 *
 * - Source checks: one query for the credits, the words in Austin's voice with no em dash.
 * - On a throwaway MariaDB database (tests/fixtures/maps/maps-scored.php): who gets in, the page, a
 *   key through a credit given and taken back, the gate off.
 *
 * Run: GRODDLE_SITE_DIR=<site worktree> node --test tests/maps-scored-site.test.js (MariaDB as
 * tests/maps-phase-a-site.test.js finds it).
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const HAS_SCORED = existsSync(join(SITE_DIR, 'src/PlayerMaps.php')) && readFileSync(join(SITE_DIR, 'src/PlayerMaps.php'), 'utf8').includes('function scored(');
const site = (f) => readFileSync(join(SITE_DIR, f), 'utf8');
const NOT_SCORED = 'this site\'s map maker is for listed testers only (lane maptesters)';

describe('the map maker\'s gate counts report credits, in the site\'s source', { skip: !HAS_SCORED && NOT_SCORED }, () => {
  it('php -l: the changed files parse', { skip: !HAS_PHP && 'no php' }, () => {
    for (const f of ['PlayerMaps', 'MapsPages', 'MapKeys']) {
      const r = spawnSync(PHP, ['-l', join(SITE_DIR, 'src', `${f}.php`)], { encoding: 'utf8' });
      assert.equal(r.status, 0, `${f}: ${r.stdout}${r.stderr}`);
    }
  });

  it('allowedUser asks letIn first; scored is one query on the credits\' (player_user_id, points) key', () => {
    const p = site('src/PlayerMaps.php');
    const allowed = p.slice(p.indexOf('public static function allowedUser('), p.indexOf('public static function letIn('));
    assert.match(allowed, /if \(!self::letIn\(\$minn, \$id\)\) \{\s*return 'not_allowed';/);
    const scored = p.slice(p.indexOf('public static function scored('), p.indexOf('* A player\'s art name as kept'));
    assert.equal((scored.match(/\$db->(value|row|rows|execute)\(/g) || []).length, 1, 'one query');
    assert.match(scored, /c\.points > 0/);
    assert.match(scored, /ReportCredits::EXCLUDED/);
    const manifest = JSON.parse(site('minn.json'));
    assert.ok(manifest.tables.groddle_report_credits.includes('KEY player_points (player_user_id,points)'));
    assert.ok(manifest.tables.groddle_character_logins.includes('KEY login_id (login_id)'));
  });

  it('a player not let in is told how to get in, in Austin\'s words, by every refusal and the page', () => {
    const p = site('src/PlayerMaps.php');
    const words = p.match(/public const NOT_ALLOWED = '((?:[^'\\]|\\.)*)';/)?.[1].replace(/\\'/g, '\'');
    assert.ok(words, 'NOT_ALLOWED');
    assert.match(words, /^I've opened the map maker/);
    assert.match(words, /report/);
    assert.ok(!words.includes('—') && !words.includes('–'), 'no em or en dash');
    assert.match(p, /throw new RestError\('maps_not_allowed', self::NOT_ALLOWED, 403\)/);
    assert.match(site('src/MapKeys.php'), /throw new RestError\('maps_not_allowed', PlayerMaps::NOT_ALLOWED, 403\)/);
    assert.match(site('src/MapsPages.php'), /'notAllowed' => PlayerMaps::NOT_ALLOWED,\n\s*'suspended'/);
    for (const f of ['src/PlayerMaps.php', 'src/MapsPages.php', 'src/MapKeys.php']) assert.doesNotMatch(site(f), /with a few testers for now/, f);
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
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
// Only a site with no map maker at all skips: one that has it but lets in listed testers only fails here.
const skipDb = (!existsSync(join(SITE_DIR, 'src/PlayerMaps.php')) && 'this site has no PlayerMaps.php')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the map maker for scored players, on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/maps/maps-scored.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 120000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  const IN = [true, null, [200, null]];
  const OUT = [false, 'not_allowed', [403, 'maps_not_allowed']];

  it('a player with a credit worth points gets in and makes a map; a 0-point credit or none does not', () => {
    assert.deepEqual(r.scored.scored, IN);
    assert.deepEqual(r.scored.scoredCreate, [201, null]);
    assert.deepEqual(r.scored.zero, OUT);
    assert.deepEqual(r.scored.nobody, OUT);
    assert.deepEqual([r.scored.nobodyCreate.status, r.scored.nobodyCreate.code, r.scored.nobodyCreate.message], [403, 'maps_not_allowed', r.page.words]);
  });

  it('counted across the login: the login\'s own character and every alt of a login with a scored alt get in', () => {
    assert.deepEqual(r.scored.alt, IN, 'the scored alt');
    assert.deepEqual(r.scored.main, IN, 'its login\'s first character');
    assert.deepEqual(r.scored.alt2, IN, 'another alt of the same login');
    assert.deepEqual(r.scored.altCreate, [201, null]);
  });

  it('a listed tester and an administrator still get in; an account the board leaves out does not by its credits', () => {
    assert.deepEqual(r.scored.listed, IN);
    assert.deepEqual(r.scored.root, IN);
    assert.deepEqual(r.scored.excluded, OUT);
    // PlayerMaps::scored for SCORED, ZERO, NOBODY, MAIN, ALT, ALT2, LISTED, ROOT, 54, 0.
    assert.deepEqual(r.scored.helper, [true, false, false, true, true, true, false, false, false, false]);
  });

  it('/maps/make/: the maker for a scored player; the way in, word for word, for one not let in yet', () => {
    assert.deepEqual(r.page.scored, [200, true]);
    assert.deepEqual(r.page.nobody, [200, true, false]);
  });

  it('a key follows its player: refused before a credit, works once scored, stops when the credit is taken back, works again', () => {
    assert.deepEqual(r.key, {
      before: [403, 'maps_not_allowed'], made: 201, on: [200, null],
      takenBack: [403, 'maps_not_allowed'], sessionTakenBack: [403, 'maps_not_allowed'], scoredAgain: [200, null],
    });
  });

  it('groddle_maps_enabled off shuts everyone out: scored, alts, listed, administrators, keys and the page', () => {
    assert.deepEqual(r.off, {
      scored: [404, 'maps_disabled'], alt: [404, 'maps_disabled'], listed: [404, 'maps_disabled'],
      root: [404, 'maps_disabled'], key: [404, 'maps_disabled'], page: [404, 'route_miss'],
    });
  });
});

describe('the map maker page says what the site says to a player not yet in', () => {
  it('player-mode.js notAllowedWords matches PlayerMaps::NOT_ALLOWED', { skip: !HAS_SCORED && NOT_SCORED }, async () => {
    const { notAllowedWords } = await import('../public/js/builder/player-mode.js?v=45eb1024');
    const m = /NOT_ALLOWED = '((?:[^'\\]|\\.)*)';/.exec(site('src/PlayerMaps.php'));
    assert.ok(m, 'PlayerMaps::NOT_ALLOWED');
    const words = m[1].replace(/\\'/g, "'");
    assert.equal(notAllowedWords({ enabled: true, allowed: false, reason: 'not_allowed' }), words);
    assert.doesNotMatch(readFileSync(join(GAME_DIR, 'public/js/builder/player-mode.js'), 'utf8'), /with a few testers/);
  });
});
