/**
 * Lane hallrules (Austin 2026-12-08), the Group Halls' rules for v0.100.0:
 *   1. Phase 1 running out mails everything back, the claim's currants too, once (LedgerHall expire).
 *   2. A hall whose group has no members left says so for 7 days, then frees its lot, and what is in it
 *      goes to the last member by mail (Groups::hallAfterGroupEnds, LedgerHall release).
 * The two-player runs of each, with a clock that moves, are the server's (group_hall_rules_test.go);
 * Tool work needs a member with the skill: no Hire a hand for a hall (Glitch had none for street or
 * hall projects; Austin 2026-12-08 left it out). Here are the game's words and wiring, and the site's
 * side on a throwaway MariaDB database (tests/fixtures/hall-rules/hall-rules.php,
 * test_groddle_hallrules_<hex>, dropped at the end).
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
import { OWNED_TEXT, lotOwner, orphanDays, ownerLabel, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { HALL_CLAIM_TEXT, hallFromServer, mergeHalls } from '../public/js/street-jobs-mp.js?v=afa4c4b8';
import { GROUP_TEXT } from '../public/js/groups.js?v=34e3e76a';

setHallFeatures(true);

const feature = readFileSync(join(GAME_DIR, 'public/js/features/street-jobs-feature.js'), 'utf8');
const getStreetJobCatalog = () => JSON.parse(readFileSync(join(GAME_DIR, 'public/assets/content/street-jobs.json'), 'utf8'));

describe('hallrules: tool work needs a member with the skill', () => {
  it('a shared project, a hall too, offers no Hire a hand and sends no hire', () => {
    assert.match(feature, /if \(check\.canHire && !shared\(jobId\)\)/);
    assert.match(feature, /function doHire\(engine, jobId, rid\) \{\n  if \(shared\(jobId\)\) return false;/);
    assert.doesNotMatch(feature, /project_hire|mpHire|isHall\(/);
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
    for (const s of [text, OWNED_TEXT.orphan, OWNED_TEXT.orphanFrees(2), HALL_CLAIM_TEXT.clock(180, 2)]) assert.ok(!s.includes('—'), s);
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
  it('takes no hire for a hall', () => {
    assert.doesNotMatch(readFileSync(join(SERVER_DIR, 'projects.go'), 'utf8'), /project_hire/);
    assert.equal(existsSync(join(SERVER_DIR, 'group_hall_hire.go')), false);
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
    assert.ok(r.mailCy.every((m) => m.text === 'The Group Hall for Late Ones ran out of time before it was finished, so here is what you gave back.'));
    assert.ok(r.mailDi.every((m) => m.text === 'The Group Hall for Late Ones ran out of time before it was finished, so here is what you gave back.'));
    assert.deepEqual(r.subjects, ['Back from a Group Hall']);
    assert.equal(r.mailDiAfterBack, 3, 'a late give back once, asked twice');
    assert.ok(r.backTextsDi.includes('A Group Hall you put things into ran out of time before it was finished, so here is what you gave back.'), 'op back without a group falls back cleanly');
    // #1308: expired private group hall names the group for members, masks it as "a private group" for non-members.
    assert.equal(r.expirePrivate.body.status, 'settled');
    assert.ok(r.mailPrivMember.length === 2 && r.mailPrivMember.every((m) => m.text === 'The Group Hall for Quiet Ones ran out of time before it was finished, so here is what you gave back.'));
    assert.ok(r.mailPrivOutsider.length === 1 && r.mailPrivOutsider[0].text === 'The Group Hall for a private group ran out of time before it was finished, so here is what you gave back.');
    assert.ok(!r.mailPrivOutsider[0].text.includes('Quiet Ones'), 'never leak private group name to non-members');
    assert.deepEqual(r.privSubjects, ['Back from a Group Hall']);
    assert.deepEqual(r.refunds.map((x) => [x.op, x.letters]), [['expire', 5], ['back', 1], ['expire', 3]]);
    for (const t of r.texts) assert.ok(t.length <= 300 && !/[—–]/.test(t), t);
  });

  it('the last member leaving marks the hall (its row) with no members and tells the realtime server', () => {
    assert.deepEqual({ ...r.checkBefore, group: { ...r.checkBefore.group, id: 0 } }, { status: 'settled', orphan: 0, group: { id: 0, name: 'Sunday Club', private: false } }, 'and the group as it is now');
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
    assert.equal(r.checkAfter.group.name, '', 'a group that ended has no name to give, and the server keeps the one it has');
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
    // The book goes as its site key alone (books: a Book travels as {key}, its words read from the site), and is Ada's out.
    assert.deepEqual(JSON.parse(r.releasedBook.tag), { key: '00000000000000a1' });
    assert.equal(r.releasedBook.text, 'The Group Hall for Sunday Club had no members for 7 days, so its lot is free for a new claim. Here is what was in it.');
    assert.deepEqual(r.bookRows.map((b) => [b.book_key, b.status, b.taker_id]), [['00000000000000a1', 'taken', ADA], ['00000000000000b2', 'taken', 931]], 'a book already out stays its taker\'s');
    assert.equal(r.releasedSubject, "Your Group Hall's things");
    assert.deepEqual(r.releasedLeft, { social: 0, boxes: 0, pool: 0, bank: 0 });
    assert.ok(!Object.keys(r.releasedMail.items).some((c) => c.startsWith('hall_furniture_')));
    // #1559: nor any copy of the kit the phantom-kit bug made (the fixture's hall holds 2 benches, 3 lecterns, 2 globes, 2 lamps).
    assert.ok(!Object.keys(r.releasedMail.items).some((c) => c.startsWith('hall_furniture_') || c.startsWith('library_furniture_')), JSON.stringify(r.releasedMail.items));
  });
});
