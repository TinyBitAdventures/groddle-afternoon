/**
 * I1425: a group's longer About text on its page on the website (groddle-afternoon-site src/GroupAbout.php): written by
 * its administrator alone, kept and drawn as a board post is, read by whoever may read the group, reported like a post,
 * taken down by staff, gone with the group. Done by tests/fixtures/groups/group-about.php.
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { dbSkip, engineDir, runFixture } from './php-db.js';

describe('a group\'s About text (throwaway MariaDB)', { skip: dbSkip }, () => {
  let out;
  before(() => { out = runFixture('groups/group-about.php', [engineDir, SITE_DIR, `${GAME_DIR}/public`]); });

  it('runs', () => assert.equal(out.error, undefined, out.error));

  it('with none, the page shows the description once, and its administrator is asked to write more', () => {
    const [admin, member, outside] = out.before;
    assert.deepEqual([admin.text, admin.edit, admin.report, admin.short], [null, true, false, 2], 'the bar and its form');
    for (const p of [member, outside]) assert.deepEqual([p.text, p.edit, p.report, p.short], [null, false, true, 1]);
  });

  it('the administrator writes it, and everybody who sees the group reads it formatted, the description over it', () => {
    assert.deepEqual([out.save.status, out.save.to, out.save.text], [303, '/chat/groups/11/?said=saved', out.typed]);
    for (const p of out.after) {
      assert.match(p.text, /<strong>House rules<\/strong><\/p><ul><li>Be kind<\/li>/);
      assert.ok(p.short >= 1);
    }
    assert.deepEqual(out.after.map((p) => [p.edit, p.report, p.down]), [[true, false, false], [false, true, false], [false, true, false], [false, false, true]]);
  });

  it('no HTML and no script link gets through; links out carry a post\'s marks', () => {
    const { text } = out.after[2];
    assert.doesNotMatch(text, /<script|<img|href="javascript/i);
    assert.match(text, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    for (const a of text.match(/<a [^>]*>/g)) assert.match(a, /rel="noopener noreferrer nofollow ugc"/);
  });

  it('the forms show only to those who may use them', () => {
    const [edit, memberEdits, report, adminReports, signedOut] = out.asks;
    assert.equal(edit.form, true);
    assert.equal(memberEdits.form, false);
    assert.equal(report.why, true);
    assert.equal(adminReports.why, false);
    assert.deepEqual([signedOut.text, signedOut.short], [null, 0]);
  });

  it('nobody else can change it, and a refused change is kept in the form', () => {
    const r = out.refused;
    assert.deepEqual(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.status])), { officer: 403, member: 403, outside: 403, signedOut: 401, nonce: 403, others: 403, long: 400, staffWrites: 403, list: 400 });
    for (const [who, v] of Object.entries(r)) assert.equal(v.text, out.typed, `${who} changed nothing`);
    assert.ok(r.long.kept && r.nonce.kept);
    assert.match(r.long.said, /4,000/);
  });

  it('the word filter reads it as it reads a post', () => {
    assert.equal(out.swear[0], out.swear[1]);
    assert.doesNotMatch(out.swear[0], /fuck/);
  });

  it('a private group\'s is missing to anybody outside, like a group that is not there', () => {
    const [page, save, report, noSave, noReport, member] = out.private;
    assert.deepEqual([page.status, save, report], ['miss', noSave, noReport]);
    assert.equal(noSave, 'miss');
    assert.equal(member, '<p>The secret handshake</p>');
  });

  it('a report is one ticket with the words as they were; new words can be reported again', () => {
    const r = out.reports;
    assert.deepEqual([r.first.to, r.again.to, r.changed.to], ['/chat/groups/11/?said=reported', '/chat/groups/11/?said=already', '/chat/groups/11/?said=reported']);
    assert.deepEqual([r.own.status, r.nonce.status, r.out.status], [409, 403, 401]);
    assert.equal(out.tickets.length, 1);
    assert.equal(out.tickets[0][1], 'Reporting a group: Piggy Route');
    assert.ok(out.tickets[0][2].endsWith(`About the group:\n${out.typed}`));
    assert.deepEqual(out.saidReport, ['Reported. Thank you: the team will read it.', '']);
    assert.equal(out.sign, 201, 'the hall\'s sign in the game reports as before');
  });

  it('staff can take it down, changes are slowed, and it ends with the group', () => {
    assert.deepEqual([out.down.to, out.down.text], ['/chat/groups/11/?said=cleared', '']);
    assert.deepEqual(out.often, [429, 429, ''], 'taking it down is never slowed');
    assert.deepEqual(out.ended, [[1, 1, 0], 0]);
  });

  it('its table is only added to the site, and nothing else reads it', () => {
    const { tables } = JSON.parse(readFileSync(join(SITE_DIR, 'minn.json'), 'utf8'));
    assert.deepEqual(tables.groddle_group_about, ['group_id bigint(20) unsigned NOT NULL', 'body text NOT NULL', 'updated_by bigint(20) unsigned NOT NULL', 'updated_at datetime NOT NULL', 'PRIMARY KEY  (group_id)']);
  });
});
