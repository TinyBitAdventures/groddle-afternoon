/**
 * v0.115.0 red-team finding on #1551 Lab tested: the +4 Lab bonus is Austin's call alone.
 *
 * The game sends a report's context, so a player can write a Lab street (LAB_TESTERS) or a Lab panel
 * (climblab:x) into it. ReportCredits::put used to read a first score's lab_tested from that context
 * when the save left it out, while the console's Credit box showed the box unticked and left it out:
 * crediting the report without touching the box quietly added LAB_BONUS. Now a first score without an
 * explicit true is not Lab tested; the credit GET only suggests the tick (labSuggested), the Credit box
 * pre-ticks it from that and always sends lab_tested, so Austin sees the tick and confirms by saving.
 *
 * The site (groddle-afternoon-site): src/ReportCredits.php (put, labSuggested),
 * src/AdminReportCredits.php (the GET's labSuggested), console/console.js (the Credit box). The php
 * part runs tests/fixtures/minn-accounts/report-credits-lab-tested-1551.php against a throwaway
 * database on the local MariaDB (Cove's groddle.localhost credentials, or GRODDLE_TEST_MYSQL).
 *
 * Run: node --test tests/report-credits-lab-bonus-admin-only.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const ENGINE = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const FIXTURE = join(root, 'tests/fixtures/minn-accounts/report-credits-lab-tested-1551.php');
const src = (p) => readFileSync(sitePath(p), 'utf8');
const noEngine = !existsSync(join(ENGINE, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)';

function mysql() {
  const env = process.env.GRODDLE_TEST_MYSQL;
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => (text.match(new RegExp(`define\\(\\s*'${k}'\\s*,\\s*'([^']*)'`)) || [])[1];
  return def('DB_HOST') && def('DB_USER') ? { host: def('DB_HOST'), user: def('DB_USER'), pass: def('DB_PASSWORD') || '' } : null;
}
const db = mysql();
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = skipWithoutSite || (!HAS_PHP && 'no php') || noEngine || (!db && 'no database') || (!reachable && 'database not reachable');

describe('Lab bonus is admin only: a player-written Lab context earns nothing by itself (php, throwaway database)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, FIXTURE, ENGINE, SITE_DIR, 'db', db.host, db.user, db.pass], { encoding: 'utf8', timeout: 90000 }));
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true, 'throwaway database dropped');
  });

  it('a first score that leaves lab_tested out (or null) is not Lab tested, even from a Lab street with a Lab panel', () => {
    assert.deepEqual(r.forged.firstScores, [0, 0, 6], 'two bug fixes at 3 points each, no bonus');
    assert.equal(r.forged.access.tier, 0);
    assert.equal(r.forged.rescore, 0, 're-scoring without saying keeps it unticked');
    assert.equal(r.forged.get601After, false);
  });

  it('the context only suggests the tick', () => {
    assert.deepEqual(r.forged.suggested, [true, true, false, false]);
  });

  it('the credit GET carries labSuggested for the Credit box to pre-tick', () => {
    assert.deepEqual(r.forged.get601, { labSuggested: true, credit: null });
    assert.deepEqual(r.forged.get603, { labSuggested: false, credit: null });
  });

  it("Austin's explicit tick is what earns the bonus", () => {
    assert.deepEqual(r.forged.ticked, [1, 10], '3 + 4 and 3');
  });
});

describe('Lab bonus is admin only: the Credit box pre-ticks from the hint and always sends the box', { skip: skipWithoutSite }, () => {
  const js = src('console/console.js');
  const box = js.slice(js.indexOf("// == A report's credit"), js.indexOf('// == Credits tab =='));

  it('pre-ticks a first score from labSuggested, an existing credit from its own flag', () => {
    assert.match(box, /name: 'lab_tested', checked: isNew \? first && credit\.answer\.labSuggested === true : item\.labTested === true/);
    assert.match(box, /const first = isNew && !credit\.answer\.items\.length;/);
  });

  it('sends lab_tested, true or false, on every save', () => {
    assert.match(box, /labTested: lab\.checked/);
    assert.doesNotMatch(box, /labTouched|creditExists/);
  });

  it('put() no longer reads the context for a first score', () => {
    const php = src('src/ReportCredits.php');
    const at = php.indexOf('public function put(');
    const put = php.slice(at, php.indexOf('\n    }\n', at));
    assert.doesNotMatch(put, /contextSaysLab|labSuggested|labTested\(|contextOf/);
  });

  it('the console asset key moved on so browsers fetch the new Credit box', () => {
    assert.doesNotMatch(src('src/AdminConsolePage.php'), /ASSET_KEY = 'skin-29'/);
  });
});
