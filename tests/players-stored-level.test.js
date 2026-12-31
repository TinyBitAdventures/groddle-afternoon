/**
 * The Players page was slow (Austin 2026-11-28: "/players/ and filters seems to be slow to load";
 * live 4-6 s to first byte, the homepage 0.33 s). PlayerPages index() listed players at level 5+
 * by reading the level out of each save's nested JSON (Profiles::levelSql) in SQL, and every view
 * did that three or four times over every save (about half a megabyte each): the total, the
 * filtered count, the home-street count and the list, and the Level sort again.
 *
 * Now the saves table keeps the level in its own indexed column (minn.json 0.5.64), written with
 * every save write (MultiplayerSave::levelOf), filled once for saves stored before it on the
 * first view that needs it (MultiplayerSave::fillLevels, no manual step), and the three counts
 * are one query. The old expression stays only as the fallback where the column may be empty
 * (Profiles::storedLevelSql: CharacterRoutes, Community, ContributeCredits, Moderation, AdminConsole).
 *
 * - the site (groddle-afternoon-site): minn.json, src/MultiplayerSave.php, src/Profiles.php,
 *   src/PlayerPages.php and every other writer of a save's data
 * - on a throwaway database (tests/fixtures/profiles/players-stored-level.php): who is listed and
 *   in what order is the same as the old expression gave, for each sort, filters and page 2; the
 *   backfill; the page reads the column, not the JSON; the save route stores the level
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/players-stored-level.test.js
 */
import assert from 'node:assert/strict';
import { describe, it, before } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { GAME_DIR, HAS_SITE, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const site = (rel) => readFileSync(join(SITE_DIR, rel), 'utf8');
const slice = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to));

describe('the stored level (site repo code)', { skip: skipWithoutSite }, () => {
  it('the saves table declares an indexed level column, additively', () => {
    const manifest = JSON.parse(site('minn.json'));
    const cols = manifest.tables.groddle_mp_saves;
    assert.ok(cols.includes('level smallint(5) unsigned DEFAULT NULL'), 'NULL until filled: a save from before the column');
    assert.ok(cols.includes('KEY level (level)'));
    for (const col of ['user_id', 'data', 'version', 'updated_at', 'writer', 'seq']) assert.ok(cols.some((l) => l.startsWith(`${col} `)), col);
    const [a, b, c] = manifest.version.split('.').map(Number);
    assert.ok(a > 0 || b > 5 || (b === 5 && c >= 64), `the table version moves on (${manifest.version}), so the engine adds the column`);
  });

  it('the Players page and buddy list never read the level out of the save JSON per row', () => {
    const pages = site('src/PlayerPages.php');
    const index = slice(pages, 'public function index(', 'private function visit(');
    assert.doesNotMatch(index, /levelSql\(|JSON_EXTRACT/);
    assert.match(index, /MultiplayerSave::fillLevels\(\$db\);\n\s+\$listed = "JOIN \{\$saves\} s ON s\.user_id = c\.user_id AND s\.level >= " \. Profiles::LISTED_LEVEL;/);
    assert.match(index, /\$level = 's\.level';/);
    const buddies = slice(pages, 'private function buddies(', 'private function skillCatalog(');
    assert.doesNotMatch(buddies, /levelSql\(|JSON_EXTRACT/);
    assert.match(buddies, /MultiplayerSave::fillLevels\(\$db\);/);
  });

  it('counts everyone, the filtered and the home streets in one query', () => {
    const index = slice(site('src/PlayerPages.php'), 'public function index(', 'private function visit(');
    assert.doesNotMatch(index, /SELECT COUNT\(\*\) \{\$from\}/, 'no count query of its own per number');
    assert.match(index, /SELECT COUNT\(\*\) AS everyone, SUM\(CASE WHEN \{\$match\} THEN 1 ELSE 0 END\) AS matching, SUM\(CASE WHEN p\.home_at IS NOT NULL THEN 1 ELSE 0 END\) AS streets \{\$from\}/);
  });

  it('every write of a save\'s data writes its level in the same statement', () => {
    let writes = 0;
    for (const f of readdirSync(join(SITE_DIR, 'src')).filter((n) => n.endsWith('.php'))) {
      const src = site(`src/${f}`);
      for (const m of src.matchAll(/(UPDATE \{\$(?:table|saves)\} SET data = \?[^"]*"|INSERT[^"]*INTO \{\$table\} \(user_id, data[^"]*")/g)) {
        writes++;
        assert.match(m[0], /level/, `${f}: ${m[0]}`);
      }
    }
    assert.ok(writes >= 9, `found ${writes} save writes`);
    assert.doesNotMatch(readdirSync(join(SITE_DIR, 'bin')).map((f) => site(`bin/${f}`)).join('\n'), /SET data = /, 'no script writes a save behind the column\'s back');
  });

  it('the old expression stays only as a fallback where the column may be empty', () => {
    for (const f of ['CharacterRoutes.php', 'Community.php', 'ContributeCredits.php', 'Moderation.php', 'AdminConsole.php']) {
      const src = site(`src/${f}`);
      assert.doesNotMatch(src, /Profiles::levelSql\(/, f);
      assert.match(src, /Profiles::storedLevelSql\('s'\)/, f);
    }
    assert.match(site('src/Profiles.php'), /return "COALESCE\(\{\$alias\}\.level, " \. self::levelSql\(\$alias\) \. '\)';/);
  });

  it('PHP lint', { skip: phpSkip() }, () => {
    const files = ['MultiplayerSave', 'Profiles', 'PlayerPages', 'AdminTeleport', 'GardenPayout', 'PatchPayout', 'HouseFloors', 'CharacterRoutes', 'Community', 'ContributeCredits', 'Moderation', 'AdminConsole'].map((n) => join(SITE_DIR, `src/${n}.php`));
    for (const f of [...files, join(GAME_DIR, 'tests/fixtures/profiles/players-stored-level.php')]) {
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
  const has = (args) => spawnSync(PHP, [...args, '-r', 'exit(function_exists("mysqli_report") ? 0 : 1);']).status === 0;
  if (has([])) return [];
  if (has(['-d', 'extension=mysqli'])) return ['-d', 'extension=mysqli'];
  return null;
})();
const db = mysql();
const reachable = db && phpArgs && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || (!phpArgs && 'no php with mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the stored level on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/profiles/players-stored-level.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('lists the same players in the same order as the old expression did, for each sort, filter and page', () => {
    assert.ok(Object.keys(r.old).length >= 10);
    for (const [k, old] of Object.entries(r.old)) {
      assert.deepEqual(r.new[k], old, k);
    }
    const perPage = Number(site('src/PlayerPages.php').match(/public const PER_PAGE = (\d+);/)?.[1]);
    assert.ok(perPage > 0, 'PlayerPages::PER_PAGE');
    assert.equal(r.old.newest.ids.length, perPage, 'a full first page');
    assert.ok(r.old['level page 2'].ids.length > 0, 'and a second one');
    assert.notDeepEqual(r.old.level.ids, r.old.newest.ids);
  });

  it('fills the level of saves stored before the column on the first view, as the old expression read it; then none', () => {
    assert.equal(r['empty before'], 120);
    assert.equal(r['empty after first view'], 0);
    assert.deepEqual(r['stored vs old'], [], 'every stored level equals the JSON level (0 where the save names none)');
    assert.equal(r['second fill'], 0);
  });

  it('the page reads the stored level, not the save JSON', () => {
    assert.deepEqual(r['column read'], { 'json high': 8, 'json low': r['column read']['json low'], 'high listed': false, 'low first': true });
    assert.ok(r['column read']['json low'] < 5);
  });

  it('the fallback reads the JSON for a row whose column is empty', () => {
    assert.deepEqual(r.fallback, [8, 8]);
  });

  it('the save route stores the level with the first write and every one after', () => {
    assert.deepEqual(r.route, { first: [1, 6], second: [2, 7] });
    assert.deepEqual(r.levelOf, [0, 12, 0, 0, 999]);
  });
});
