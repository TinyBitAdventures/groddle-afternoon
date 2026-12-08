/**
 * Lane hallrules (Austin 2026-12-08), the Group Halls' rules for v0.100.0:
 *   1. Hire a hand for a hall's tool work online (both phases): the server credits the units and the
 *      ledger takes the base cost in currants (groddle-afternoon-server group_hall_hire.go). Ours, not
 *      Glitch's (inventions hall-hire-online).
 *   2. Phase 1 running out mails everything back, the claim's currants too, once (LedgerHall expire).
 *   3. A hall whose group has no members left says so for 7 days, then frees its lot, and what is in it
 *      goes to the last member by mail (Groups::hallAfterGroupEnds, LedgerHall release).
 * The two-player runs of each, with a clock that moves, are the server's (group_hall_rules_test.go);
 * here are the game's words and wiring, and the site's side on a throwaway MariaDB database
 * (tests/fixtures/hall-rules/hall-rules.php, test_groddle_hallrules_<hex>, dropped at the end).
 *
 * Run: GRODDLE_SITE_DIR=<site> GRODDLE_SERVER_DIR=<server> node --test tests/hallrules.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { GAME_DIR, HAS_SERVER, HAS_SITE, SERVER_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { OWNED_TEXT, lotOwner, orphanDays, ownerLabel, setHallFeatures } from '../public/js/group-hall-lot.js?v=71d6b44b';
import { HALL_CLAIM_TEXT, HALL_TEXT, hallFromServer, mergeHalls, mpHireQuote } from '../public/js/street-jobs-mp.js?v=56b2b2aa';
import { GROUP_TEXT } from '../public/js/groups.js?v=4f932938';
import { normalizeStreetJobState, phaseRequirements } from '../public/js/street-jobs.js?v=6f50b45c';

setHallFeatures(true);

const feature = readFileSync(join(GAME_DIR, 'public/js/features/street-jobs-feature.js'), 'utf8');
const getStreetJobCatalog = () => JSON.parse(readFileSync(join(GAME_DIR, 'public/assets/content/street-jobs.json'), 'utf8'));

describe('hallrules: hire a hand online for a hall', () => {
  it('quotes what is left of a work step, less what is being counted, at its base cost', () => {
    const req = { id: 'r1024', type: 'work', need: 2, got: 0, baseCost: 14, done: false };
    assert.deepEqual(mpHireQuote(req), { ok: true, req, units: 2, cost: 28 });
    assert.deepEqual(mpHireQuote(req, 1), { ok: true, req, units: 1, cost: 14 });
    assert.equal(mpHireQuote(req, 2).ok, false, 'all of it being counted');
    assert.equal(mpHireQuote({ ...req, done: true }).ok, false);
    assert.equal(mpHireQuote({ ...req, type: 'item' }).ok, false);
    assert.equal(mpHireQuote(null).ok, false);
  });

  it('quotes the hall\'s own steps in both phases as the server prices them (Need x Cost)', () => {
    const cat = getStreetJobCatalog();
    mergeHalls(cat);
    const state = normalizeStreetJobState({});
    for (const phase of [0, 1]) {
      const work = phaseRequirements(state, cat, '694', phase).filter((r) => r.type === 'work');
      assert.ok(work.length, `phase ${phase + 1} has tool work`);
      for (const r of work) assert.equal(mpHireQuote(r).cost, r.need * r.baseCost, r.id);
    }
  });

  it('the board offers it on a shared hall only, sends project_hire with the quote as its most, and says so', () => {
    assert.match(feature, /const isHall = \(jobId\) => jobDef\(catalog, jobId\)\?\.kind === 'hall';/);
    assert.match(feature, /if \(check\.canHire && \(!shared\(jobId\) \|\| isHall\(jobId\)\)\)/);
    assert.match(feature, /s\.client\.send\('project_hire', \{ job: wireOf\(jobId\), req: rid, max: quote\.cost \}\)/);
    assert.match(feature, /msg\.hire === true \? HALL_TEXT\.hired\(n0\(msg\.units\), n0\(msg\.currants\)\)/);
    assert.equal(HALL_TEXT.hired(2, 1400), 'You hired a hand for 2 units of work (1,400 currants).');
  });
});

describe('hallrules: phase 1 running out mails everything back', () => {
  it('the claim window says so', () => {
    assert.equal(HALL_CLAIM_TEXT.clock(180, 1), "Phase 1 must be finished within 3 hours of the claim. If it isn't, the project starts over and everything put in, the claim's currants too, goes back by mail.");
  });
});

describe('hallrules: a hall with no members', () => {
  const jobs = (hall) => ({ 692: { hall } });
  const rows = [{ jobId: '692', status: 'done' }];
  const cat = (() => {
    const c = getStreetJobCatalog();
    mergeHalls(c);
    return c;
  })();

  it('the server row carries when its group ended and when its lot frees', () => {
    const h = hallFromServer({ owned: true, group: { id: 3, name: 'Walk Club' }, orphan: 1_000_000, frees: 1_000_000 + 7 * 86_400_000 }, 500);
    assert.equal(h.orphan, 999_500);
    assert.equal(h.frees, 999_500 + 7 * 86_400_000);
    assert.equal('orphan' in hallFromServer({ owned: true, group: { id: 3, name: 'Walk Club' } }), false, 'a hall with members has none');
  });

  it('the lot says "This hall has no members", and when it frees', () => {
    const owner = lotOwner(rows, cat, jobs({ owned: true, group: { id: 3, name: 'Walk Club' }, orphan: 1, frees: 3 * 86_400_000 }));
    assert.deepEqual(owner, { jobId: '692', group: 'Walk Club', orphan: true, frees: 3 * 86_400_000 });
    assert.equal(ownerLabel(owner), 'This hall has no members');
    assert.equal(ownerLabel({ group: 'Walk Club' }), OWNED_TEXT.name('Walk Club'));
    assert.equal(OWNED_TEXT.orphanFrees(orphanDays(3 * 86_400_000, 0)), 'Its lot is free for a new claim in 3 days.');
    assert.equal(OWNED_TEXT.orphanFrees(orphanDays(1000, 0)), 'Its lot is free for a new claim in 1 day.');
    assert.equal(orphanDays(0, 5000), 1, 'never 0 days');
    // Its door is shut and its sign says so.
    assert.match(feature, /if \(lot\.orphan\) return \[\{ \.\.\.ownedVerb\(\{ group: lot\.owner \}\), enabled: false/);
    assert.match(feature, /const signName = owner\.orphan \? OWNED_TEXT\.orphan : owner\.group;/);
  });

  it('the last member\'s confirm says what happens, without an em-dash', () => {
    const text = GROUP_TEXT.leaveLastConfirm('Walk Club', { hall: { street: 'Gregarious Grange' } });
    assert.equal(text, 'Leave Walk Club? You are its last member, so the group ends. Its Group Hall on Gregarious Grange will say it has no members for 7 days, then its lot is free for a new claim. Anything left in the hall comes to you by mail then.');
    for (const s of [text, OWNED_TEXT.orphan, OWNED_TEXT.orphanFrees(2), HALL_CLAIM_TEXT.clock(180, 2), HALL_TEXT.hired(1, 1)]) assert.ok(!s.includes('—'), s);
  });
});

describe('hallrules: the server keeps the rules', { skip: !HAS_SERVER && 'no server repo' }, () => {
  it('the mail back and the 7 days are there, with their two-player tests', () => {
    const go = readFileSync(join(SERVER_DIR, 'group_hall_rules.go'), 'utf8');
    assert.match(go, /hallOrphanGrace\s+= 7 \* 24 \* time\.Hour/);
    assert.match(go, /hallTextNoMembers\s+= "This hall has no members\."/);
    const tests = readFileSync(join(SERVER_DIR, 'group_hall_rules_test.go'), 'utf8');
    for (const t of ['TestHallClaimRunsOutMailsEveryoneTheirThingsOnce', 'TestHallWithNoMembersIsFreedAfterSevenDays']) assert.match(tests, new RegExp(`func ${t}\\(`));
  });
  it('hire is there, in its own file, with its two-player tests', () => {
    assert.match(readFileSync(join(SERVER_DIR, 'projects.go'), 'utf8'), /r\.Handle\("project_hire", m\.hire\)/);
    const tests = readFileSync(join(SERVER_DIR, 'group_hall_hire_test.go'), 'utf8');
    for (const t of ['TestHallHireAHandBetweenTwoPlayers', 'TestHallHireInTheSecondPhase']) assert.match(tests, new RegExp(`func ${t}\\(`));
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
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const hasRules = HAS_SITE && existsSync(join(SITE_DIR, 'src/LedgerHall.php')) && readFileSync(join(SITE_DIR, 'src/LedgerHall.php'), 'utf8').includes('REFUNDS');
const skipDb = (!HAS_SITE && 'no site repo')
  || (!hasRules && 'the site has no hall refunds (lane hallrules)')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

const ADA = 930;

describe('hallrules: the site mails back once and frees a hall with no members (throwaway database)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/hall-rules/hall-rules.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_hallrules_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
  });

  it('a claim that ran out mails each contributor what they gave, the claimer\'s claim currants too, once', () => {
    assert.equal(r.unsigned, 401);
    assert.equal(r.badBack, 400, 'a back list that is not one is refused');
    assert.equal(r.expire.body.status, 'settled');
    assert.equal(r.expireAgain.body.status, 'settled');
    assert.equal(r.expiredRow, 'expired');
    const got = (mail) => mail.map((m) => [m.class_tsid, m.count, m.currants, m.from_id, m.status]);
    assert.deepEqual(got(r.mailCy), [['', 0, 200, 0, 'sent'], ['hard_bubble', 2, 0, 0, 'sent'], ['plank', 4, 0, 0, 'sent']]);
    assert.deepEqual(got(r.mailDi), [['', 0, 33, 0, 'sent'], ['earth', 3, 0, 0, 'sent']], 'an outsider\'s too');
    assert.deepEqual(r.subjects, ['Back from a Group Hall']);
    assert.equal(r.mailDiAfterBack, 3, 'a late give back once, asked twice');
    assert.deepEqual(r.refunds.map((x) => [x.op, x.letters]), [['expire', 5], ['back', 1]]);
    for (const t of r.texts) assert.ok(t.length <= 300 && !t.includes('—'), t);
  });

  it('the last member leaving marks the hall (its row) with no members and tells the realtime server', () => {
    assert.deepEqual(r.checkBefore, { status: 'settled', orphan: 0 });
    assert.deepEqual(r.releaseWithMembers, { status: 409, body: { status: 'refused', why: 'members' } });
    assert.equal(r.leaveBea, 200);
    assert.equal(r.rowAfterBea.orphan_at, null, 'not while a member is left');
    assert.equal(r.leaveAda, 200);
    assert.deepEqual(r.rowAfterAda, { status: 'built', orphan: true, last: ADA });
    assert.equal(r.openAfterBea, true, 'open while a member is left');
    assert.equal(r.openAfterAda, null, 'its open house ends with the group');
    assert.equal(r.orphanCalls.length, 1);
    assert.deepEqual({ ...r.orphanCalls[0].body, at: 0 }, { job: '692', claim: 'job-g-sun-1', at: 0 });
    assert.equal(r.checkAfter.orphan, r.orphanCalls[0].body.at);
    assert.equal(r.hallOfGone, null);
    assert.equal(r.hallOfReused, null, 'a group made later with the same id never takes it back');
    assert.equal(r.edGroupHall, null);
  });

  it('released, what was in the hall goes to the last member by mail, once, and the hall\'s rows are emptied', () => {
    assert.equal(r.release.body.status, 'settled');
    assert.equal(r.releaseAgain.body.status, 'settled');
    assert.equal(r.releasedRow, 'released');
    // The placed chair and the painting in storage, the cabinet's apples and plums, box 4's ginger and
    // takings, the hopper's planks and 120 fuel as 3 Fuel Cells (a part cell rounded up), the bank's 500,
    // the book on the shelf. Not the hall's starter kit.
    assert.deepEqual(r.releasedMail.items, { apple: 5, book: 1, fuel_cell: 3, furniture_chair: 1, furniture_painting: 1, ginger: 1, plank: 6, plum: 2 });
    assert.equal(r.releasedMail.currants, 507);
    assert.equal(r.releasedMail.letters, 9);
    // The book goes with its words, as a Book copy keeps them (js/books.js bookFromSite), and is Ada's out.
    assert.deepEqual(JSON.parse(r.releasedBook.tag), { title: 'Club Songs', pages: [{ title: 'First', body: 'la la', by: 'player:931', name: 'Zz Bea' }, { title: 'Second', body: 'da da', by: '' }], key: '00000000000000a1' });
    assert.deepEqual(r.bookRows.map((b) => [b.book_key, b.status, b.taker_id]), [['00000000000000a1', 'taken', ADA], ['00000000000000b2', 'taken', 931]], 'a book already out stays its taker\'s');
    assert.equal(r.releasedSubject, "Your Group Hall's things");
    assert.deepEqual(r.releasedLeft, { social: 0, boxes: 0, pool: 0, bank: 0 });
    assert.ok(!Object.keys(r.releasedMail.items).some((c) => c.startsWith('hall_furniture_')));
  });
});
