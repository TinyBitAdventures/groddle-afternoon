/**
 * groupadmin (Austin 2026-12-10: "Managing a group should be simpler... make it easier for folks to do that
 * themselves. Maybe management from the website side?"). The site's rules (groddle-afternoon-site
 * src/Groups.php, src/GroupPages.php) run on a throwaway MariaDB database by
 * tests/fixtures/groups/group-admin.php:
 * - the root fix: a group's administrator is always stored. A group left with none (its founder left
 *   before leave() promoted anyone) has its heir written once, so naming an officer never moves the role
 *   (before, membersOf worked the administrator out on every read, and an officer ranked first);
 * - the hand-over (setMember role admin; Glitch's admin_set_member_role, group.js:796-840, let level 1
 *   make another level 1; one administrator is the remake's): the administrator becomes an officer;
 * - the website's Manage page, /chat/groups/<id>/, and the group chat's Manage link.
 * The game's pieces (Menu > Groups, the Social drawer) are in tests/group-admin-game.test.js.
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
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
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

const ADA = 960;
const BEA = 961;
const DI = 963;
const OFFICER_LINE = "Officers can take currants out of the group bank, change the crest, choose where the hopper's batches go, open the hall, start its upgrades, open a vote for its Giant, name the Library's bays, release a member's shop box, answer people who ask to join, and choose who decorates. Only the administrator renames the group, names officers and removes members.";

describe('groupadmin: the administrator is stored, handed over, and managed from the website (throwaway database)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/groups/group-admin.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 120000, maxBuffer: 16 * 1024 * 1024 }).toString());
  });

  it('naming an officer in a group with no stored administrator leaves the administrator where it was', () => {
    assert.deepEqual(r.root.before, [[BEA, 'member'], [DI, 'member']], 'the founder left; nobody was promoted');
    assert.equal(r.root.named.status, 200);
    assert.deepEqual(r.root.named.rows, [[BEA, 'admin'], [DI, 'officer']], 'Bea, the heir, is written as administrator; Di is an officer, not the administrator');
    assert.deepEqual(r.root.named.people, [[BEA, 'admin'], [DI, 'officer']]);
    assert.deepEqual(r.root.afterRead, [[BEA, 'admin'], [DI, 'officer']], 'the next read keeps Bea');
    assert.equal(r.root.admins, 1);
  });

  it('the heir is written once, the first time the group is read, and reading again changes nothing', () => {
    assert.deepEqual(r.root.readTwice.first, [[BEA, 'admin'], [DI, 'member']]);
    assert.deepEqual(r.root.readTwice.again, r.root.readTwice.first);
    assert.equal(r.root.readTwice.admins, 1);
  });

  it('an older group whose longest officer is the heir gets that officer, and it stays when they name another', () => {
    assert.deepEqual(r.root.officerHeir, [[DI, 'admin'], [BEA, 'member']], 'get_promote_candidate: an officer before a member who joined first');
    assert.deepEqual(r.root.officerHeirRows, [[BEA, 'member'], [DI, 'admin']], 'written');
    assert.deepEqual(r.root.officerHeirAfter, [[BEA, 'officer'], [DI, 'admin']]);
  });

  it('the hand-over is the members route with role admin; only the administrator, to another member', () => {
    assert.deepEqual(r.handover.route, { method: 'PUT', path: '/groddle/v1/groups/{id:\\d+}/members/{uid:\\d+}', access: 'SignedIn' });
    for (const k of ['member', 'officer']) assert.deepEqual([r.handover[k].status, r.handover[k].code], [403, 'groddle_group_not_admin'], k);
    assert.equal(r.handover.member.message, "Only the group's administrator can hand the role over.");
    assert.deepEqual([r.handover.self.status, r.handover.self.code], [400, 'groddle_group_role']);
    assert.deepEqual([r.handover.outsider.status, r.handover.outsider.code], [404, 'groddle_group_not_member']);
    assert.deepEqual([r.handover.withDecorate.status, r.handover.withDecorate.code], [400, 'groddle_group_invalid']);
    assert.deepEqual(r.handover.unchanged, [[ADA, 'admin'], [BEA, 'member'], [DI, 'officer']], 'nothing moved');
  });

  it('handing over makes them the administrator and the old one an officer: one administrator', () => {
    const ok = r.handover.ok;
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.handedOver, { id: BEA, name: 'Zz Bea' });
    assert.deepEqual(ok.rows, [[ADA, 'officer'], [BEA, 'admin'], [DI, 'officer']]);
    assert.deepEqual(ok.people, [[BEA, 'admin'], [ADA, 'officer'], [DI, 'officer']], 'the answer is the group after');
    assert.equal(ok.admins, 1);
    assert.deepEqual([r.handover.adaEdits, r.handover.beaEdits], [403, 200], 'the new administrator edits; the old one no longer');
    assert.equal(r.handover.adaAgain, 'groddle_group_not_admin');
    assert.deepEqual(r.handover.lists, { ada: 'officer', bea: 'admin', beaHeir: { id: ADA, name: 'Zz Ada' } }, 'the groups list says so, and names the new heir');
  });

  it('a leaving administrator still promotes the longest-standing officer', () => {
    assert.deepEqual(r.handover.leave.promoted, { id: ADA, name: 'Zz Ada' });
    assert.deepEqual(r.handover.leave.rows, [[ADA, 'admin'], [DI, 'officer']]);
  });

  it('the Manage page is /chat/groups/<id>/ with form posts beside it', () => {
    assert.deepEqual(r.web.routes, [
      ['GET', '/chat/groups/{id:\\d+}'],
      ['GET', '/chat/groups/{id:\\d+}/'],
      ['POST', '/chat/groups/{id:\\d+}/edit/'],
      ['POST', '/chat/groups/{id:\\d+}/mode/'],
      ['POST', '/chat/groups/{id:\\d+}/requests/{uid:\\d+}/'],
      ['POST', '/chat/groups/{id:\\d+}/members/{uid:\\d+}/'],
      ['POST', '/chat/groups/{id:\\d+}/members/{uid:\\d+}/remove/'],
      ['POST', '/chat/groups/{id:\\d+}/removed/{uid:\\d+}/'],
      ['POST', '/chat/groups/{id:\\d+}/leave/'],
      ['POST', '/chat/groups/{id:\\d+}/join/'],
    ]);
    const ext = readFileSync(join(SITE_DIR, 'src/Extension.php'), 'utf8');
    const at = (s) => ext.indexOf(s);
    assert.ok(at('new GroupPages($minn)') > 0 && at('new GroupPages($minn)') < at('new CommunityPages($minn)'), 'registered before the boards, so /chat/groups/ is never a board');
  });

  it('members only: signed out it asks you to sign in; an outsider and a missing group are the site\'s 404', () => {
    assert.deepEqual(r.web.signedOut, { status: 200, words: true, leak: false });
    assert.equal(r.web.outsider, 404, 'a private group is missing to anyone outside it');
    assert.equal(r.web.missing, 404);
  });

  it('the administrator sees the roles and is offered rename, officers and the hand-over, with the officer line', () => {
    const a = r.web.admin;
    assert.equal(a.status, 200);
    assert.deepEqual(a.people, [
      { id: ADA, role: 'admin', acts: [] },
      { id: DI, role: 'officer', acts: ['Make member', "Make administrator | Make Zz Di the group's administrator? You'll become an officer."] },
      { id: BEA, role: 'member', acts: ['Make officer', "Make administrator | Make Zz Bea the group's administrator? You'll become an officer."] },
    ]);
    assert.equal(a.edit, true);
    assert.equal(a.officerLine, OFFICER_LINE);
    assert.equal(a.leave, 'Leave Web Club? Zz Di becomes its administrator.', 'the heir named');
    assert.equal(a.note, 'Group · Private · 3 members');
    assert.ok(a.chat && a.railMarked && a.noindex && a.script);
    // Not 'chan': chat-app.js opens a chat into the pane on a 'chan' page, which would cover this one.
    assert.equal(a.active, 'group');
  });

  it('a member sees the roles and Leave, nothing else', () => {
    const m = r.web.member;
    assert.equal(m.status, 200);
    assert.ok(m.people.every((p) => p.acts.length === 0));
    assert.deepEqual(m.people.map((p) => p.role), ['admin', 'officer', 'member']);
    assert.equal(m.edit, false);
    assert.equal(m.officerLine, false);
    assert.equal(m.leave, 'Leave Web Club?');
  });

  it('the question before a hand-over or a leave names the person, and is drawn only for what you may do', () => {
    const a = r.web.ask;
    assert.equal(a.adminHandOver.text, "Make Zz Bea the group's administrator? You'll become an officer.");
    assert.match(a.adminHandOver.action, new RegExp(`^/chat/groups/${r.web.id}/members/${BEA}/$`));
    assert.equal(a.adminHandOver.confirm, true);
    assert.equal(a.adminSelf, null);
    assert.equal(a.adminOutsider, null);
    assert.equal(a.memberHandOver, null);
    assert.equal(a.adminLeave.text, 'Leave Web Club? Zz Di becomes its administrator.');
    assert.equal(a.memberLeave.text, 'Leave Web Club?');
  });

  it('the forms: a stale nonce is refused; the administrator saves, names and unnames officers; members are refused', () => {
    const p = r.web.posts;
    assert.deepEqual([p.badNonce.status, p.badNonce.row], [403, 'The first words.']);
    assert.ok(p.badNonce.said);
    assert.equal(p.edit.status, 303);
    assert.equal(p.edit.location, `/chat/groups/${r.web.id}/?said=saved`);
    assert.deepEqual(p.edit.row, { name: 'Web Club', description: 'Made on the website' });
    assert.deepEqual([p.memberEdits.status, p.memberEdits.said], [403, "Only the group's administrator can change it."]);
    assert.equal(p.officer.location, `/chat/groups/${r.web.id}/?said=officer-${BEA}`);
    assert.deepEqual(p.officerRows, [[ADA, 'admin'], [BEA, 'officer'], [DI, 'officer']]);
    assert.equal(p.unofficer.location, `/chat/groups/${r.web.id}/?said=member-${BEA}`);
    assert.equal(r.web.saidOfficer, 'Zz Bea is an officer now.');
  });

  it('a hand-over or a leave posted without its yes goes back to the question; with it, it happens', () => {
    const p = r.web.posts;
    assert.equal(p.unasked.location, `/chat/groups/${r.web.id}/?ask=admin-${BEA}`);
    assert.deepEqual(p.unaskedRows, [[ADA, 'admin'], [BEA, 'member'], [DI, 'officer']], 'nothing moved');
    assert.equal(r.web.handedOver.location, `/chat/groups/${r.web.id}/?said=admin-${BEA}`);
    assert.deepEqual(r.web.handedOver.rows, [[ADA, 'officer'], [BEA, 'admin'], [DI, 'officer']]);
    assert.equal(r.web.handedOver.said, "Zz Bea is the group's administrator now.");
    assert.equal(r.web.adaAfter.edit, false, 'the old administrator is offered nothing now');
    assert.ok(r.web.adaAfter.people.every((x) => x.acts.length === 0));
    assert.equal(r.web.leaveUnasked.location, `/chat/groups/${r.web.id}/?ask=leave`);
    assert.deepEqual([r.web.left.status, r.web.left.location], [303, '/chat/']);
    assert.deepEqual(r.web.left.rows, [[ADA, 'officer'], [BEA, 'admin']]);
    assert.equal(r.web.left.page, 404, 'gone from the group, the page is missing to them');
  });

  it('a group\'s chat on /chat/ has Manage beside Who\'s around; a channel does not', () => {
    assert.equal(r.chatManage.group, `/chat/groups/${r.web.id}/`);
    assert.equal(r.chatManage.global, false);
    const app = readFileSync(join(SITE_DIR, 'community/chat-app.js'), 'utf8');
    assert.match(app, /if \(group\) acts\.append\(el\('a', \{ class: 'cx-chip', href: `\/chat\/groups\/\$\{groupOf\(c\.key\)\}\/`, 'data-cx-manage': '' \}, 'Manage'\)\);/, 'the chat app draws it too when it opens a group');
  });
});

describe('groupadmin: the site\'s words and scripts (no database)', { skip: !HAS_SITE && 'no site repo' }, () => {
  const site = (p) => readFileSync(join(SITE_DIR, p), 'utf8');

  it('the officer line and the hand-over question are the game\'s words', async () => {
    const { GROUP_TEXT } = await import('../public/js/groups.js?v=6e197b84');
    assert.equal(GROUP_TEXT.officerLine, OFFICER_LINE);
    assert.ok(site('src/Groups.php').includes(`public const OFFICER_LINE = "${OFFICER_LINE}";`));
    assert.equal(GROUP_TEXT.handOverAsk('Zz Bea'), "Make Zz Bea the group's administrator? You'll become an officer.");
    assert.ok(site('src/Groups.php').includes('return "Make {$name} the group\'s administrator? You\'ll become " . ($officers ? \'an officer.\' : \'a member.\');'));
  });

  it('the officer line says only what officers may truly do: each check that lets an officer by', () => {
    // Every "Only the group's administrator and officers can ..." refusal is named in the line.
    const words = { 'take currants out of the bank': 'take currants out of the group bank', 'change the crest': 'change the crest', "choose where the hopper's batches go": "choose where the hopper's batches go", 'open the hall': 'open the hall', 'start an upgrade': 'start its upgrades', 'open a vote for its Giant': 'open a vote for its Giant', 'choose who decorates': 'choose who decorates', 'answer requests': 'answer people who ask to join', "release a member's box": "release a member's shop box" };
    const all = ['src/HallExtras.php', 'src/HallSocial.php', 'src/HallShrine.php', 'src/Groups.php'].map(site).join('\n');
    const found = [...all.matchAll(/Only the group's administrator and officers can ([^."]+)\./g)].map((m) => m[1]);
    assert.ok(found.length >= 7, found.join(' / '));
    for (const f of found) assert.ok(words[f] && OFFICER_LINE.includes(words[f]), `the line says "${f}"`);
  });

  it('the page script takes the forms over through the REST routes, asking first with the page\'s words', async () => {
    const js = site('community/group-manage.js');
    assert.match(js, /run\(`groups\/\$\{gid\}`, 'PUT'/);
    assert.match(js, /run\(`groups\/\$\{gid\}\/members\/\$\{uid\}`, 'PUT', \{ role: 'admin' \}/);
    assert.match(js, /run\(`groups\/\$\{gid\}\/members`, 'DELETE'/);
    assert.match(js, /if \(!ask\(link\.dataset\.gmConfirm \|\| ''\)\) return;/);
    assert.match(site('community/community.js'), /import\(`\.\/group-manage\.js\$\{v\}`\)/);
    assert.ok(Number(site('src/CommunityPages.php').match(/ASSET_KEY = 'community-(\d+)'/)?.[1]) >= 29, 'community.js, chat-app.js and community.css changed (community-29 or later)');
  });

  it('the Manage page\'s styles use the shared tokens only (both themes come from them)', () => {
    const css = site('community/community.css');
    const block = css.slice(css.indexOf('/* Managing a group'));
    assert.ok(block.length > 100);
    assert.doesNotMatch(block, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i, 'no raw colours');
  });
});
