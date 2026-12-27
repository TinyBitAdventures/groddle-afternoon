/**
 * #1551 Lab tested (Austin 2026-12-18, "Credit results, not time": "extra points for testing out lab
 * features, like maybe 4 points"). A credited report that tested a Testers' Lab feature is worth
 * ReportCredits::LAB_BONUS (4) more, on top of the cap of 8, and only once Austin's credit gave it
 * more than 0. Every sum of points (a login's Lab points, the board's totals, the honor roll) goes
 * through ReportCredits::worthSql, so the Lab tier the realtime ticket signs rises with it.
 *
 * The site (groddle-afternoon-site): src/ReportCredits.php (labTested, worth, worthSql, input's
 * lab_tested, put, labTestedBackfill), src/TesterLab.php (the backfill's admin GET and POST),
 * console/console.js (creditWorth, creditWords, creditBody). The php parts run
 * tests/fixtures/minn-accounts/report-credits-lab-tested-1551.php: pure, and against a throwaway
 * database on the local MariaDB (Cove's groddle.localhost credentials, or GRODDLE_TEST_MYSQL).
 *
 * Run: node --test tests/report-credits-lab-tested-1551.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { HAS_SITE, SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const ENGINE = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const FIXTURE = join(root, 'tests/fixtures/minn-accounts/report-credits-lab-tested-1551.php');
const src = (p) => readFileSync(sitePath(p), 'utf8');
const noEngine = !existsSync(join(ENGINE, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)';
const skipPhp = skipWithoutSite || (!HAS_PHP && 'no php') || noEngine;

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
const skipDb = skipPhp || (!db && 'no database') || (!reachable && 'database not reachable');

describe('#1551 Lab tested: the source keeps one rule for every sum', { skip: skipWithoutSite }, () => {
  it('declares a 4 point bonus on top of the cap and sums every credit at its worth', () => {
    const php = src('src/ReportCredits.php');
    assert.match(php, /public const LAB_BONUS = 4;/);
    assert.match(php, /public const CAP = 8;/, 'the cap for the change itself is unchanged');
    assert.match(php, /public const LAB_STREETS = \['GIFTESTERSLAB01', 'LAB_TESTERS', 'LCLIMBLAB000001'\];/);
    assert.doesNotMatch(php, /SUM\(c\.points\)/, 'no sum of points skips the bonus');
    assert.equal((php.match(/SUM\(' \. self::worthSql\(\) \. '\)/g) || []).length, 4, 'loginPoints, the honor roll (twice) and totals');
    assert.match(php, /REPLACE INTO ' \. \$this->db->table\(self::TABLE\) \. ' \(ticket_id, player_user_id, points, kind, reason, refs, scored_by, scored_at, lab_tested\)/);
  });

  it('the backfill routes are administrators only, its GET reads only and its POST runs once', () => {
    const php = src('src/TesterLab.php');
    assert.match(php, /public const LAB_TESTED_ROUTE = '\/groddle\/v1\/admin\/tester-lab\/lab-tested';/);
    assert.match(php, /#\[Route\(Method::Get, self::LAB_TESTED_ROUTE, policy: new Policy\(Access::Cap, Team::CAP\)\)\]\n {4}public function labTestedPreview/);
    assert.match(php, /#\[Route\(Method::Post, self::LAB_TESTED_ROUTE, policy: new Policy\(Access::Cap, Team::CAP\)\)\]\n {4}public function labTestedBackfill/);
    const preview = php.slice(php.indexOf('public function labTestedPreview'), php.indexOf('public function labTestedBackfill'));
    assert.match(preview, /labTestedBackfill\(false\)/);
    assert.doesNotMatch(preview, /setOption|recordAction|labTestedBackfill\(true\)/);
  });

  it('the console shows a credit at its worth and sends lab_tested only when it is known', async () => {
    const mod = HAS_SITE ? await import(pathToFileURL(sitePath('console/console.js')).href) : {};
    assert.equal(mod.CREDIT_LAB_BONUS, 4);
    assert.equal(mod.creditWorth({ points: 3, labTested: true }), 7);
    assert.equal(mod.creditWorth({ points: 0, labTested: true }), 0);
    assert.equal(mod.creditWorth({ points: 8, labTested: true }), 12);
    assert.equal(mod.creditWorth({ points: 3 }), 3);
    assert.equal(mod.creditWords({ points: 3, kind: 'bug_fixed', labTested: true, by: 'admin' }), '7 points (3 + 4 Lab tested), Bug fixed');
    assert.equal(mod.creditWords({ points: 0, kind: 'none', labTested: true }), '0 points, No change');
    assert.equal(mod.creditWords({ points: 4, kind: 'bug_fixed', by: 'agent' }), '4 points, Bug fixed, by the agent');
    assert.equal('lab_tested' in mod.creditBody({ kind: 'bug_fixed', reason: 'x' }), false);
    assert.equal(mod.creditBody({ kind: 'bug_fixed', reason: 'x', labTested: true }).lab_tested, true);
    assert.equal(mod.creditBody({ kind: 'bug_fixed', reason: 'x', labTested: false }).lab_tested, false);
    assert.equal(mod.logWords({ kind: 'lab_tested', player: null, detail: { marked: 9 }, delivery: 'stored' }), 'marked 9 scored reports Lab tested (+4 each)');
    assert.doesNotMatch(src('console/console.js').slice(0, 20000), /Lab tested.*[–—]/);
  });
});

describe('#1551 Lab tested: the rules (php, no database)', { skip: skipPhp }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [FIXTURE, ENGINE, SITE_DIR, 'pure'], { encoding: 'utf8' }));
  });

  it('tells a report from the Lab by its context: the Lab streets, Lab panels and the map maker', () => {
    for (const k of ['labSolo', 'labRealtimeOnly', 'labMp', 'climbLab', 'climbPanels', 'showroom', 'visitShowroom', 'mapDraft', 'mapPlay', 'mapMaker']) assert.equal(r.labTested[k], true, k);
    for (const k of ['plainStreet', 'home', 'wordShowroomNoColon', 'hallLibrary', 'oldKeyring', 'keyRing', 'supportPage', 'otherLabLookalike', 'notStrings', 'empty']) assert.equal(r.labTested[k], false, k);
  });

  it('adds the bonus only to a report that earned points, on top of the cap', () => {
    assert.equal(r.bonus, 4);
    assert.deepEqual(r.worth, { bug3Lab: 7, bug3: 3, none0Lab: 0, cap8Lab: 12, clue1Lab: 5 });
    assert.equal(r.worthSql, '(c.points + CASE WHEN c.points > 0 AND c.lab_tested = 1 THEN 4 ELSE 0 END)');
  });

  it('takes lab_tested as true, false or left out, and keeps the cap on typed points', () => {
    const i = r.inputs;
    assert.equal(i.labTrue.ok.lab_tested, true);
    assert.equal(i.labFalse.ok.lab_tested, false);
    assert.equal(i.labAbsent.ok.lab_tested, null);
    assert.equal(i.labNull.ok.lab_tested, null);
    assert.deepEqual([i.labString.code, i.labString.status], ['groddle_credit_lab', 400]);
    assert.deepEqual([i.labInt.code, i.labInt.status], ['groddle_credit_lab', 400]);
    assert.deepEqual([i.overCap.code, i.overCap.status], ['groddle_credit_points', 400]);
  });

  it('reads a credit with its flag and worth', () => {
    assert.deepEqual([r.out.lab.labTested, r.out.lab.worth, r.out.lab.points], [true, 7, 3]);
    assert.deepEqual([r.out.labNone.labTested, r.out.labNone.worth], [true, 0]);
    assert.deepEqual([r.out.noColumn.labTested, r.out.noColumn.worth], [false, 2]);
  });
});

describe('#1551 Lab tested: scoring, Lab tiers, the board and the backfill (php, throwaway database)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, FIXTURE, ENGINE, SITE_DIR, 'db', db.host, db.user, db.pass], { encoding: 'utf8', timeout: 90000 }));
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true, 'throwaway database dropped');
  });

  it('a first score Austin ticks Lab tested earns the bonus, and it lifts a login into the Lab', () => {
    assert.deepEqual(r.ada.before, { points: 22, labPoints: 22, tier: 0, eligible: false, linkedMain: 0 });
    assert.equal(r.ada.flag104, 1);
    assert.deepEqual(r.ada.after, { points: 29, labPoints: 29, tier: 1, eligible: true, linkedMain: 0 });
    assert.deepEqual([r.ada.credit104.points, r.ada.credit104.labTested, r.ada.credit104.worth], [3, true, 7]);
    assert.deepEqual(r.ada.rescoreKeeps, [1, 30], 're-scoring without saying keeps the flag');
  });

  it('Austin clearing or ticking the flag sticks', () => {
    assert.deepEqual(r.ada.cleared, [0, 25]);
    assert.equal(r.ada.clearedStays, 0, 'a later score without the flag keeps it cleared, and the backfill cannot run again');
    assert.deepEqual(r.ada.ticked, [1, 30], 'a Lab feature reported from the Hall Library, ticked by hand: 1 + 4');
  });

  it('a Lab report that changed nothing earns no bonus', () => {
    assert.equal(r.bo.flag220, 1);
    assert.deepEqual(r.bo.access, { points: 98, labPoints: 98, tier: 1, eligible: true, linkedMain: 0 });
  });

  it('the backfill previews without writing, marks once, and the bonus reaches the honor roll and the board', () => {
    assert.equal(r.preview.bonus, 4);
    assert.deepEqual(r.preview.reports, [{ ticket: 430, player: 30, points: 2, worth: 6 }, { ticket: 431, player: 30, points: 0, worth: 0 }]);
    assert.equal(r.preview.appliedAt, null);
    assert.equal(r.previewWrites, 0, 'the GET marks nothing');
    assert.deepEqual(r.applied.reports, r.preview.reports);
    assert.equal(r.applied.text, 'Marked 2 reports Lab tested.');
    assert.deepEqual(r.again, []);
    assert.deepEqual(r.againPost, { code: 'groddle_lab_tested_done', status: 409 });
    assert.equal(r.appliedAtAfter, true);
    assert.deepEqual([r.cy.before.tier, r.cy.before.labPoints, r.cy.architectsBefore], [4, 996, []]);
    assert.deepEqual([r.cy.after.tier, r.cy.after.labPoints], [5, 1000]);
    assert.deepEqual(r.cy.architectsAfter, [{ id: 30, name: 'Cy', points: 1000 }]);
    assert.deepEqual(r.totals, [
      { id: 10, points: 30, reports: 5 },
      { id: 20, points: 98, reports: 14 },
      { id: 30, points: 1000, reports: 126 },
      { id: 40, points: 5, reports: 1 },
      { id: 50, points: 10, reports: 2 },
    ]);
    assert.deepEqual(JSON.parse(r.logged), { marked: 2, tickets: [430, 431] });
  });
});
