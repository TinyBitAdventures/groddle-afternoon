/**
 * SEVERAL SCORES IN ONE REPORT (Austin 2026-12-30: "an individual report might actually be 3 or 4 separate items
 * that all need to be scored separately"), shown on the reports themselves: the console's Reports (a report's
 * points on its row, its things under its title) and the player's own Reports window in the game.
 * Site: src/ReportCredits.php, src/AdminReportCredits.php, src/AdminTickets.php, src/Tickets.php, console/console.js.
 * Game: js/reports.js (creditPoints, creditTotal, creditWords), js/ui/reports-sheet.js. The agent's proposals:
 * tools/reports/credits.mjs "scores".
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { proposalProblems } from '../tools/reports/credits.mjs';
import { CREDIT_KIND_WORDS, creditPoints, creditTotal, creditWords } from '../public/js/reports.js?v=97de2026';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const ENGINE = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const FIXTURE = join(root, 'tests/fixtures/minn-accounts/report-credit-items.php');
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

describe('several scores in one report: the routes (php, throwaway database)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, FIXTURE, ENGINE, SITE_DIR, db.host, db.user, db.pass], { encoding: 'utf8', timeout: 90000 }));
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true, 'throwaway database dropped');
  });

  it('scores each thing on its own and keeps the report as their sum', () => {
    assert.deepEqual(r.first.credit, [3, 0, 3, 'bug_fixed', 'A gift keeps the repair']);
    assert.deepEqual(r.four.items.map((i) => [i[0], i[1], i[2]]), [['bug_fixed', 3, false], ['improvement_shipped', 2, false], ['bug_fixed', 3, true], ['', 0, false]]);
    assert.deepEqual(r.four.credit.slice(0, 3), [8, 1, 12], '3 + 2 + 3, and 4 for the one that tested the Lab');
    assert.deepEqual(r.four.total, { points: 12, reports: 1 }, 'one report on the board, however many things');
    assert.deepEqual(r.dropLab.credit.slice(0, 3), [5, 0, 5]);
    assert.equal(r.dropLab.text, 'Removed. That takes 7 back.');
    assert.equal(r.dropAgain.status, 409);
  });

  it('a thing written down but not scored keeps the report on the Not scored list', () => {
    assert.deepEqual(r.unscoredWaiting, [1, [700]]);
    assert.equal(r.unscoredAfter, 0);
    assert.deepEqual(r.listNone, [703, 702]);
    assert.deepEqual(r.listScored, [703, 701, 700]);
    assert.deepEqual(r.listAll, { 700: { points: 5, scored: 3, items: 3, lab: false }, 701: { points: 10, scored: 2, items: 2, lab: true }, 702: null, 703: { points: 5, scored: 2, items: 20, lab: false } });
  });

  it('an old score is one item with its own points, and stays when others join it', () => {
    assert.equal(r.oldRows, 0);
    assert.equal(r.oldId, 0);
    assert.deepEqual(r.old.items, [['bug_fixed', 5, true, 'Three things at once', false]]);
    assert.deepEqual(r.oldJoined.credit.slice(0, 3), [6, 1, 10]);
    assert.equal(r.oldStale.status, 409, 'its id 0 is gone once it is stored: a page from before is told');
    assert.deepEqual(r.oldChanged.items, [['safety_fix', 5, false, 'Kept saves safe', true]]);
    assert.deepEqual([r.oldGone.items, r.oldGone.credit], [[], null]);
  });

  it('refuses what would lose or cross scores', () => {
    assert.deepEqual(r.putRefused, { code: 'groddle_credit_items', status: 409 }, 'one score for the whole report');
    assert.equal(r.agentAgain.status, 409, 'the agent never writes over a score');
    assert.deepEqual(r.crossed.map((c) => c.status), [409, 409], "another report's item");
    assert.deepEqual(r.badItems.map((b) => b.status), [400, 400, 400, 400, 404, 400, 400]);
    assert.deepEqual(r.full, [{ code: 'groddle_credit_items_max', status: 409 }, 20]);
  });

  it('the player reads their own points, and a line only when it is shown to them', () => {
    assert.deepEqual(r.mineFour, { points: 12, items: [
      { points: 3, kind: 'bug_fixed', text: 'A gift keeps the repair', lab: false },
      { points: 2, kind: 'improvement_shipped', text: 'The Map remembers', lab: false },
      { points: 7, kind: 'bug_fixed', text: 'The loom asks for wool', lab: true },
    ] }, 'what still waits is not in it');
    assert.equal(r.mineNone, 3, 'nor what changed nothing');
    assert.deepEqual(r.mineOld, { points: 9, items: [{ points: 9, kind: 'bug_fixed', text: null, lab: true }] }, 'an old line was the team\'s');
    assert.deepEqual(r.agent.items.map((i) => i[4]), [false, false]);
    assert.deepEqual(r.mineList, [{ 700: { points: 5 }, 701: { points: 10 }, 702: null }, { points: 15, reports: 2 }]);
    assert.equal(r.notMine.status, 404);
  });

  it('the board and the Lab add up the same, and the log says what was given and taken back', () => {
    assert.deepEqual(r.totals, [[10, 15, 2], [20, 5, 1]]);
    assert.equal(r.loginPoints, 15);
    assert.equal(r.log.filter((l) => l.removed).length, 1);
    assert.ok(r.log.every((l) => l.kind), 'a thing only written down is not a score');
  });
});

describe('several scores in one report: the console', { skip: skipWithoutSite }, async () => {
  const mod = skipWithoutSite ? {} : await import(pathToFileURL(sitePath('console/console.js')).href);

  it('adds up the items, and says how many wait', () => {
    const fix = { kind: 'bug_fixed', points: 3, labTested: false };
    assert.deepEqual(mod.creditTally([]), { points: 0, scored: 0, waiting: 0, line: 'Not scored yet' });
    assert.equal(mod.creditTally([fix]).line, 'Bug fixed');
    assert.deepEqual(mod.creditTally([fix, { ...fix, labTested: true }, { kind: '', points: 0 }]), { points: 10, scored: 2, waiting: 1, line: '2 of 3 items scored' });
  });

  it("marks a report's row: its points, how many wait, or that it needs scoring", () => {
    assert.equal(mod.creditMark({ status: 'open', credit: null }), null);
    assert.equal(mod.creditMark({ status: 'closed', credit: null }).kind, 'todo');
    assert.deepEqual(mod.creditMark({ status: 'closed', credit: { points: 12, scored: 3, items: 4, lab: true } }), { text: '12', note: '3 of 4', kind: 'scored', label: '12 points, 3 of 4 items scored' });
    assert.equal(mod.creditMark({ status: 'closed', credit: { points: 7, scored: 1, items: 1, lab: true } }).kind, 'lab');
    assert.equal(mod.creditMark({ status: 'closed', credit: { points: 0, scored: 1, items: 1, lab: false } }).kind, 'zero');
  });

  it('sends one item: no kind to score it later, an old score keeping its own points', () => {
    assert.deepEqual(mod.creditItemBody({ reason: ' The mail sound ' }), { reason: 'The mail sound', refs: [], lab_tested: false, shown: true });
    assert.equal(mod.creditItemBody({ kind: 'bug_fixed', reason: 'x' }).points, 3);
    assert.equal(mod.creditItemBody({ kind: 'bug_fixed', reason: 'x', was: { kind: 'bug_fixed', points: 5 } }).points, 5);
    assert.equal(mod.creditItemBody({ kind: 'safety_fix', reason: 'x', was: { kind: 'bug_fixed', points: 6 } }).points, 5);
    assert.equal(mod.ticketsParams({ status: 'closed', credit: 'none' }), 'status=closed&credit=none');
    assert.equal(mod.ticketsParams({ credit: 'x' }), 'status=all');
    assert.match(mod.logWords({ kind: 'credit', player: { name: 'Ada' }, detail: { subject: 'Pigs', points: 3, kind: 'bug_fixed', removed: true }, delivery: 'stored' }), /^took back a score on Ada's report “Pigs”/);
  });
});

describe("several scores in one report: the player's Reports window", () => {
  it('says what a report earned and for what', () => {
    const w = creditWords({ points: 9, items: [{ points: 7, kind: 'bug_fixed', text: 'The loom asks for wool', lab: true }, { points: 2, kind: 'improvement_shipped', text: null, lab: false }] });
    assert.deepEqual(w, { points: '+9 points', thanks: 'Thank you! This report led to 2 changes.', lines: [{ points: '+7', text: 'Bug fixed, tested in the Lab: The loom asks for wool' }, { points: '+2', text: 'Improvement' }] });
    assert.equal(creditWords({ points: 1, items: [{ points: 1, kind: 'partial_or_clue' }] }).thanks, 'Thank you! This report helped.');
    assert.equal(creditWords({ points: 3, items: [{ points: 3, kind: 'bug_fixed' }] }).thanks, 'Thank you! This report led to a change.');
    for (const none of [null, undefined, {}, { points: 0, items: [] }, { points: 3 }]) assert.equal(creditWords(none), null);
    assert.equal(creditPoints({ credit: { points: 4 } }), 4);
    assert.equal(creditPoints({}), 0, 'a site from before says nothing');
    assert.deepEqual(creditTotal({ points: 41, reports: 13 }), { points: '41 points', after: '. 13 of them led to a change.' });
    assert.equal(creditTotal({ points: 0, reports: 0 }), null);
    for (const t of Object.values(CREDIT_KIND_WORDS)) assert.doesNotMatch(t, /[–—]/);
  });

  it('draws it from text only, after the messages (a thread opens at its newest), and nothing when nothing was earned', () => {
    const js = readFileSync(join(root, 'public/js/ui/reports-sheet.js'), 'utf8');
    assert.match(js, /threadView\.append\(threadHead, msgs, threadRead, creditCard, closedNote,/);
    assert.match(js, /creditCard\.hidden = !w;/);
    assert.match(js, /creditLine\.hidden = !total;/);
    const card = js.slice(js.indexOf('const drawCredit = '), js.indexOf('threadView.append(threadHead, msgs'));
    assert.doesNotMatch(card, /innerHTML|insertAdjacentHTML/);
  });
});

describe("the agent's proposals, thing by thing (tools/reports/credits.mjs)", () => {
  const p = (over) => ({ ticket: 12, player: { id: 500, name: 'Gus' }, points: 5, scores: [{ kind: 'bug_fixed', reason: 'Fixed', refs: ['v1'] }, { kind: 'improvement_shipped', reason: 'Shipped', refs: ['v1'] }], ...over });
  it('checks each, and that the points are their sum', () => {
    assert.deepEqual(proposalProblems(p()), []);
    assert.match(proposalProblems(p({ points: 4 })).join(), /not the sum of its scores \(5\)/);
    assert.match(proposalProblems(p({ scores: [{ kind: 'bug_fixed', reason: '', refs: [] }], points: 3 })).join(), /scores 1: no reason.*scores 1: a change with no refs/);
    assert.match(proposalProblems(p({ scores: [], points: 0 })).join(), /1 to 20/);
  });
});
