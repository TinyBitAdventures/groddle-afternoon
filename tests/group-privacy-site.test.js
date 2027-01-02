/**
 * I461: a group's administrator makes it private or public again. The site's part (groddle-afternoon-site
 * src/Groups.php edit and src/GroupPages.php mode) runs on a throwaway MariaDB database through
 * tests/fixtures/groups/group-mode.php: what a player outside the group gets from every way in once it is
 * private, the question before going public, and the realtime server told until it hears. The game's form is
 * in tests/group-privacy.test.js, the server's hall sign in the server repo's group_mode_test.go.
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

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
const hasPhp = HAS_PHP;
// A PHP that has mysqli as a module only (Arch's) gets it loaded.
const phpArgs = hasPhp && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && hasPhp && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

import { privacyLine, publicAsk, PRIVACY_TEXT } from '../public/js/group-privacy.js?v=fc87e4ae';

const SECRET = 'A Private Group';

describe('I461: who can join a group, on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    const run = spawnSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/groups/group-mode.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000, maxBuffer: 16 * 1024 * 1024, encoding: 'utf8' });
    // Not execFileSync: its error prints the whole command, the database password with it.
    assert.equal(run.status, 0, run.stderr.split('\n').slice(0, 6).join('\n'));
    r = JSON.parse(run.stdout);
  });

  it('only the administrator changes it, to public or private; a refusal changes and tells nothing', () => {
    assert.equal(r.refused.member.status, 403);
    assert.equal(r.refused.outsider.status, 403);
    for (const k of ['bad', 'list']) assert.equal(r.refused[k].message, 'A group is public, by request or private.', k);
    assert.equal(r.refused.same.status, 400, 'already so');
    assert.deepEqual([r.refused.mode, r.refused.calls], ['public', 0]);
  });

  it('going private: a player outside it no longer finds, reads, joins or sees the name of the group', () => {
    const { cy } = r.before;
    assert.deepEqual([cy.findAll.includes('Sunday Club'), cy.findName, cy.show.status, cy.hall], [true, ['Sunday Club'], 200, 'Sunday Club'], 'before');
    assert.deepEqual([r.private.status, r.private.mode, r.private.people], [200, 'private', 2]);
    const after = r.after.cy;
    assert.equal(after.findAll.includes('Sunday Club'), false, 'Find Groups');
    assert.deepEqual(after.findName, [], 'search by its name');
    assert.equal(after.show.status, 404, 'its card');
    assert.equal(after.page, 404, 'its web page');
    assert.equal(after.hall, SECRET, 'its hall');
    assert.deepEqual([r.after.cyJoins.status, r.after.cyJoins.code], [404, 'groddle_group_missing'], 'joining by its id');
  });

  it('members keep everything, and an invitation already sent still works', () => {
    assert.deepEqual([r.after.bea.show.status, r.after.bea.page, r.after.bea.hall], [200, 200, 'Sunday Club']);
    assert.deepEqual([r.after.di.show.status, r.after.di.invites], [200, ['Sunday Club']]);
    assert.equal(r.diJoins, 200);
  });

  it('the realtime server hears one call, with the name, the privacy and who changed it', () => {
    assert.deepEqual(r.private.calls, [{ call: 'group_mode', body: { group: r.group, name: 'Sunday Club', private: true, by: 'Zz Ada' } }]);
  });

  it('going public needs the yes, in the route as on the page', () => {
    assert.deepEqual([r.unconfirmed.status, r.unconfirmed.code, r.unconfirmed.message, r.unconfirmed.mode], [409, 'groddle_group_confirm', publicAsk('Sunday Club'), 'private']);
    assert.deepEqual([r.web.unasked.status, r.web.unasked.location, r.web.unaskedMode], [303, `/chat/groups/${r.group}/?ask=public`, 'private']);
    assert.equal(r.web.ask, publicAsk('Sunday Club'));
    assert.deepEqual([r.web.yes.status, r.web.yes.location, r.web.yesMode], [303, `/chat/groups/${r.group}/?said=public`, 'public']);
  });

  it('the Manage page: the administrator only, with what will happen, and never a form the page script takes for Leave', () => {
    assert.match(r.web.admin, /^Who can join Private: by invitation\. If you make it public: anyone can find the group and join it\./);
    assert.match(r.web.adminPublic, /^Who can join Public: anyone can join\. If you make it by request: anyone can find the group and ask to join\. .* Make it by request If you make it private: your 3 members stay\. Your hall's sign will read "A Private Group" to everyone else/);
    assert.equal(r.web.member, null);
    assert.equal(r.web.memberAsk, false);
    assert.equal(r.web.askTaken, false);
    assert.deepEqual([r.web.badNonce, r.web.memberPosts, r.web.outsiderPosts, r.web.heldMode], [403, 403, 404, 'private']);
    assert.deepEqual([r.web.back.location, r.web.backMode, r.web.twice, r.web.said], [`/chat/groups/${r.group}/?said=private`, 'private', `/chat/groups/${r.group}/?said=private`, true]);
  });

  it('a server that did not hear is told again, quietly, at most once a minute, until it does', () => {
    assert.deepEqual([r.down.status, r.down.mode, r.down.kept], [200, 'public', [r.group]], 'the change is kept');
    assert.equal(r.down.tooSoon, 0);
    assert.deepEqual(r.down.again, [{ call: 'group_mode', body: { group: r.group, name: 'Sunday Zebras', private: false, quiet: true } }], 'a group that is gone is passed over');
    assert.equal(r.down.calls, 1);
    assert.ok(!r.down.left);
  });

  it('by request (I804): anyone finds it, nobody walks in, and asking tells its administrator once', () => {
    const q = r.requests;
    assert.deepEqual([q.mode.status, q.mode.mode], [200, 'request']);
    assert.deepEqual(q.modeCalls, [{ call: 'group_mode', body: { group: r.group, name: 'Sunday Zebras', private: false, request: true, by: 'Zz Ada' } }]);
    assert.deepEqual([q.found, q.show, q.joins.status, q.joins.code], [['request'], 200, 403, 'groddle_group_by_request']);
    assert.deepEqual([q.ask, q.asking, q.askAgain], [201, [r.group], 201]);
    assert.deepEqual(q.askCalls, [{ call: 'group_request', body: { what: 'asked', players: [920], group: r.group, name: 'Sunday Zebras', by: 'Zz Cy' } }], 'asked twice, told once');
  });

  it('its administrator sees who asks, a member does not, and only administrators and officers answer', () => {
    const q = r.requests;
    assert.deepEqual([q.adaSees, q.beaSees, q.officerSees], [['Zz Cy'], null, ['Zz Cy']]);
    assert.deepEqual([q.memberAnswers, q.selfAnswers], [403, 403]);
    assert.deepEqual([q.webAda, q.webBea], [true, false], 'on the Manage page too');
  });

  it('declined, they are not told, and may ask again after two weeks; one that nobody answered runs out too', () => {
    const q = r.requests;
    assert.deepEqual([q.declined, q.declinedCalls, q.afterDecline], [200, 0, []]);
    assert.deepEqual([q.tooSoon.status, q.tooSoon.code], [409, 'groddle_group_declined']);
    assert.match(q.tooSoon.message, /^That group said no for now\. You can ask again after [A-Z][a-z]+ \d+\.$/);
    assert.deepEqual([q.takeBackKeepsNo, q.later, q.ranOut], [409, 201, null]);
  });

  it('accepted, they are in and hear it; a second answer finds nothing; blocks and public groups', () => {
    const q = r.requests;
    assert.deepEqual([q.accepted.status, q.accepted.who, q.isMember, q.acceptAgain], [200, 'Zz Cy', true, 404]);
    assert.deepEqual(q.acceptCalls, [{ call: 'group_request', body: { what: 'accepted', players: [922], group: r.group, name: 'Sunday Zebras', by: 'Zz Ada' } }, { call: 'group_member', body: { what: 'joined', group: r.group, player: 922, name: 'Zz Cy' } }]);
    assert.deepEqual([q.blocked, q.privateAsk], [403, 404], 'a private group is still missing');
    assert.deepEqual([q.web.yes, q.webMember], [`/chat/groups/${r.group}/?said=accepted-923`, true]);
  });

  it('the game and the website say the same words', () => {
    assert.equal(r.text.ask, publicAsk('Sunday Club'));
    assert.equal(r.text.yes, PRIVACY_TEXT.yes);
    assert.deepEqual(r.text.lines, [privacyLine({ members: 14, hall: {} }, 'private'), privacyLine({ members: 1 }, 'private'), privacyLine({ hall: {} }, 'public'), privacyLine({}, 'public'), privacyLine({ hall: {} }, 'request'), privacyLine({}, 'request')]);
    for (const t of [r.text.ask, ...r.text.lines]) assert.doesNotMatch(t, /[\u2013\u2014]/);
  });
});
